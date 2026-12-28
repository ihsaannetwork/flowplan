// What an open editor without a live channel asks every 1.8 s (#3): the
// stored document's generation and state, after the same access checks as
// opening the page or record. The whole page answer (comments, versions,
// files, backlinks) is not built for it.
import { notePresence } from "./page-presence";
import { one } from "./db";
import { isEncryptedPage } from "./e2ee-server";
import { HttpError } from "./auth";
import { pageLock } from "./journal-extras";
import { requirePage } from "./permissions";
import { ensureRowDocument, requireRow } from "./row-documents";
import type { Identity } from "./types";

export type DocumentState = { generation: string; state: string | null };
const base64 = (state: Uint8Array | null | undefined) => (state ? Buffer.from(state).toString("base64") : null);

export async function documentState(user: Identity, pageId: string, rowId: string | null): Promise<DocumentState> {
  if (rowId) {
    const { row } = await requireRow(user, pageId, rowId);
    const doc = await ensureRowDocument(row);
    return { generation: doc.generation, state: base64(doc.state) };
  }
  const page = await requirePage(user, pageId);
  if (page.kind !== "document") throw new HttpError(400, "Kein Dokument.");
  // Locked or encrypted: nothing of the content. Generation "1" as the page
  // answer gives it then, so the editor loads the page anew and shows why.
  if ((await pageLock(user, page)) || (await isEncryptedPage(page))) return { generation: "1", state: null };
  await notePresence(pageId, user.id);
  const doc = await one<{ state: Uint8Array | null; generation: string }>("SELECT state,generation FROM documents WHERE page_id=?", pageId);
  return { generation: doc?.generation || "1", state: base64(doc?.state) };
}
