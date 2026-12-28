// Attachments on Cloudflare Workers: straight between the request and the R2
// binding, no local file and no upload queue (docs/cloudflare-workers.md).
// The object's key is the file's content key, as in the uploads folder.
// Objects are not encrypted with FLOWPLAN_ENCRYPTION_KEY (R2 encrypts at rest).
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { HttpError } from "../auth";
import { claimFileId } from "../client-ids";
import { audit, id, one, run, transaction } from "../db";
import { FILE_CACHE_CONTROL, fileTag } from "../file-response";
import { storePlaceholder } from "../image-placeholders";
import { isPlainView, viewFromParams } from "../image-view";
import { enforceQuota } from "../instance-ops";
import { imageMimes } from "../page-appearance";
import { photoFormat, photoPlan } from "../photo-metadata";
import { readFormData, limitedRequest } from "../request-body";
import type { Identity } from "../types";
import { uploadTarget, uploadTooLarge } from "../upload-request";
import { sanitizeFileName, stripLocation, uploadMime } from "../upload-safety";
import { enforceUserStorage, maxUploadMbFor } from "../user-limits";
import { r2Files } from "./context";

// The whole request is held in memory, so the limit is far below the
// instance's own.
const MAX_MB = 25;

// Photos lose their location before they are stored, as on Node.js.
function withoutLocation(data: Buffer, mime: string): Buffer {
  if (mime === "image/jpeg" || mime === "image/png") return stripLocation(data, mime);
  if (!photoFormat(data.subarray(0, 64 * 1024))) return data;
  const plan = photoPlan({ size: data.length, read: (at, length) => data.subarray(at, at + length) });
  if (!plan) return data;
  return Buffer.concat(plan.ranges.map((r) => (Buffer.isBuffer(r) ? r : data.subarray(r[0], r[1]))));
}

// POST /api/upload: attachments, covers and comment attachments of a page.
export async function cloudflareUpload(req: Request, user: Identity) {
  const maxMb = Math.min(MAX_MB, await maxUploadMbFor(user));
  const tooLarge = () => uploadTooLarge(maxMb, user);
  const length = req.headers.get("content-length");
  if (length && Number(length) > maxMb * 1024 * 1024 + 1024 * 1024) throw tooLarge();
  const form = await readFormData(limitedRequest(req, maxMb * 1024 * 1024 + 1024 * 1024));
  const fields = new Map<string, string>();
  let sent: File | null = null;
  for (const [name, value] of form.entries()) {
    if (typeof value === "string") fields.set(name, value);
    else sent ??= value;
  }
  const purpose = fields.get("purpose") ?? null;
  if (purpose !== null && purpose !== "cover" && purpose !== "comment") throw new HttpError(501, "Diese Funktion ist auf dieser Instanz nicht verfügbar.");
  const { p, encrypted } = await uploadTarget(user, fields);
  if (encrypted || p.kind === "folder") throw new HttpError(501, "Diese Funktion ist auf dieser Instanz nicht verfügbar.");
  if (!sent) throw new HttpError(400, "Datei fehlt.");
  if (sent.size > maxMb * 1024 * 1024) throw tooLarge();
  await enforceQuota(p.workspace_id, sent.size);
  await enforceUserStorage(user, sent.size);
  if (purpose === "cover" && !imageMimes.includes(sent.type as (typeof imageMimes)[number])) throw new HttpError(400, "Bitte PNG, JPEG, GIF, WebP oder AVIF verwenden.");
  const claimed = fields.has("fileId") ? await claimFileId(user, p.id, z.uuid().parse(fields.get("fileId"))) : null;
  if (claimed?.existing) return { id: claimed.id, url: `/api/files/${claimed.id}`, name: claimed.existing.name, mime: claimed.existing.mime };
  const fid = claimed?.id ?? id();
  const original = Buffer.from(await sent.arrayBuffer());
  const mime = uploadMime(sent.type, sent.name, original.subarray(0, 64 * 1024));
  const data = withoutLocation(original, mime);
  const name = sanitizeFileName(sent.name);
  // Always a key of its own, never changed once written: the database queues
  // an object for deletion only for rows with a content_key, and two sends of
  // one id at once cannot overwrite or delete each other's object.
  const key = randomUUID();
  const answer = { id: fid, url: `/api/files/${fid}`, name, mime };
  await r2Files().put(key, data);
  let committing = false;
  try {
    await transaction(async () => {
      // The rights again: they may have changed while the file arrived.
      await uploadTarget(user, fields);
      await enforceQuota(p.workspace_id, data.length);
      await enforceUserStorage(user, data.length);
      await run("INSERT INTO files(id,page_id,name,mime,size,created_by,sha256,content_key) VALUES(?,?,?,?,?,?,?,?)", fid, p.id, name, mime, data.length, user.id, createHash("sha256").update(data).digest("hex"), key);
      await audit(user.id, "file.upload", p.id, name);
      committing = true;
    }, user);
  } catch (error) {
    // Before the commit nothing was stored. From the commit on its answer may
    // be lost: then the object stays (at worst unused), never a row without it.
    if (!committing) await r2Files().delete(key).catch(() => {});
    else if (await one("SELECT 1 FROM files WHERE id=? AND content_key=?", fid, key).catch(() => null)) return answer;
    // The same id stored by a send running at the same time.
    const other = claimed ? await claimFileId(user, p.id, fid).catch(() => null) : null;
    if (other?.existing) return { id: fid, url: answer.url, name: other.existing.name, mime: other.existing.mime };
    throw error;
  }
  // Stored: a failed placeholder does not fail the upload.
  await storePlaceholder(fid, null, key).catch((error) => console.error("Placeholder not stored", error));
  return answer;
}

// The answer for a file whose read permission the caller has checked.
export async function cloudflareFileResponse(req: Request, file: { id: string; name: string; mime: string; content_key?: string | null }) {
  // A cropped picture must never go out whole, and nothing here can crop.
  if (!isPlainView(viewFromParams(new URL(req.url, "http://localhost").searchParams))) throw new HttpError(501, "Diese Funktion ist auf dieser Instanz nicht verfügbar.");
  const key = file.content_key || file.id;
  const bucket = r2Files();
  const stored = await bucket.head(key);
  if (!stored) throw new HttpError(404, "Datei fehlt.");
  const { size } = stored;
  const tag = fileTag(file, { size, mtimeMs: stored.uploaded.getTime() }, "");
  const inline = /^(image\/(png|jpeg|gif|webp|avif)|video\/(mp4|webm)|audio\/(mpeg|ogg|wav|mp4|webm))$/.test(file.mime);
  const headers: Record<string, string> = {
    "Content-Type": inline ? file.mime : "application/octet-stream",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    "Cache-Control": FILE_CACHE_CONTROL,
    ETag: tag,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Accept-Ranges": "bytes",
  };
  if (req.headers.get("if-none-match")?.split(",").some((t) => t.trim().replace(/^W\//, "") === tag)) return new Response(null, { status: 304, headers });
  let start = 0,
    end = size - 1,
    status = 200;
  const range = req.headers.get("range");
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m && (m[1] || m[2])) {
      if (!m[1]) start = Math.max(0, size - Number(m[2]));
      else {
        start = Number(m[1]);
        if (m[2]) end = Math.min(Number(m[2]), size - 1);
      }
    }
    if (!m || (!m[1] && !m[2]) || start >= size || end < start) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
    status = 206;
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Content-Length"] = String(Math.max(0, end - start + 1));
  if (req.method === "HEAD") return new Response(null, { status, headers });
  if (end < start) return new Response(new Uint8Array(0), { status, headers });
  const object = await bucket.get(key, status === 206 ? { range: { offset: start, length: end - start + 1 } } : undefined);
  if (!object) throw new HttpError(404, "Datei fehlt.");
  return new Response(object.body, { status, headers });
}
