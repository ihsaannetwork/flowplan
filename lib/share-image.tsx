// The preview image a messenger or social network shows for a shared link
// (flowplan#1547): the IHSAAN blue ground, the page's title and a picture
// of it. The same file is in every IHSAAN Workspace site, change it
// everywhere together.
//
// `next/og` asks Google Fonts and a CDN for characters its fonts lack, with
// the text in the address. Nothing of a title may leave the server that way,
// so drawable() lets through only what the fonts here can draw.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { BRAND_BADGE_D, BRAND_MARK_TRANSFORM, BRAND_MARK_VIEWBOX, BRAND_MOUNTAIN_D } from "./brand-mark-path";

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

export type ShareImage = {
  // After the wordmark in the head: "Docs", "Marketplace"; none on the website.
  site?: string;
  title: string;
  text?: string;
  // The line at the bottom: the section, the kind of a template, an address.
  meta?: string;
  // A picture of the page (any format sharp reads), shown from its top left.
  picture?: Buffer | null;
};

// Latin with its accents, digits, and the punctuation the fonts have.
const DRAWABLE = /[^\u0020-\u007e\u00a0-\u017f\u2013\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026\u20ac]/gu;
const PICTOGRAPH = /[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}]/gu;

// The text without emoji; null when the fonts cannot draw it (Cyrillic,
// Chinese …) or nothing is left.
export function drawable(text: string | null | undefined) {
  const plain = String(text ?? "").normalize("NFC").replace(PICTOGRAPH, "").replace(/\s+/g, " ").trim();
  if (!plain || plain.replace(DRAWABLE, "").length !== plain.length) return null;
  return plain;
}

const cut = (text: string, max: number) => {
  if (text.length <= max) return text;
  const short = text.slice(0, max - 1);
  const space = short.lastIndexOf(" ");
  return `${short.slice(0, space > max * 0.6 ? space : undefined).replace(/[\s,;:–—-]+$/, "")}…`;
};
// As large as the text allows: its length for the lines, its longest word
// for the column's width.
const COLUMN = 500;
export function titleSize(title: string) {
  const byLength = title.length <= 14 ? 100 : title.length <= 26 ? 78 : title.length <= 44 ? 62 : 50;
  const longest = Math.max(...title.split(/[\s-]+/).map((word) => word.length));
  return Math.max(34, Math.min(byLength, Math.floor(COLUMN / (longest * 0.6))));
}

let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }[]> | null = null;
// Poppins, the brand typeface (docs/IHSAAN-DESIGN.md §3; assets/share,
// OFL licence in public/fonts/LICENSE-Poppins.txt). next/og's fontkit
// reads no WOFF2, so the full TTFs serve both subsets here.
const loadFonts = () =>
  (fonts ??= Promise.all(
    (["regular", "bold"] as const).map(async (weight) => ({
      name: "Poppins",
      data: await readFile(join(process.cwd(), "assets/share", `poppins-${weight}.ttf`)),
      weight: weight === "bold" ? (700 as const) : (400 as const),
      style: "normal" as const,
    })),
  ).catch((error) => {
    fonts = null;
    throw error;
  }));

const svg = (viewBox: string, content: string) =>
  `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${content}</svg>`).toString("base64")}`;
// The IHSAAN mark in its dark-ground variant (lib/brand-mark-path.ts):
// white badge, IHSAAN Blue mountain, at full strength, as the brand
// rules require (no opacity on the logo).
const MARK_CONTENT = `<path d="${BRAND_BADGE_D}" fill="#fff" transform="${BRAND_MARK_TRANSFORM}"/><path d="${BRAND_MOUNTAIN_D}" fill="#0a3463" transform="${BRAND_MARK_TRANSFORM}"/>`;
const MARK = svg(BRAND_MARK_VIEWBOX, MARK_CONTENT);
// Without a picture: the mark, large and cropped by the canvas edge.
const STACK = MARK;

// The white wordmark as artwork (public/brand/, docs/IHSAAN-DESIGN.md §4),
// drawn once and kept: the webp source as a PNG.
let wordmark: Promise<string | null> | null = null;
const loadWordmark = () =>
  (wordmark ??= (async () => {
    try {
      const png = await sharp(join(process.cwd(), "public/brand/ihsaan-wordmark-white.webp")).png().toBuffer();
      return `data:image/png;base64,${png.toString("base64")}`;
    } catch {
      return null;
    }
  })());

async function framed(picture: Buffer) {
  try {
    const png = await sharp(picture, { limitInputPixels: 40_000_000 })
      .resize(1408, 880, { fit: "cover", position: "left top" })
      .flatten({ background: "#f6f4f0" })
      .png({ compressionLevel: 3 })
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function renderShareImage(input: ShareImage): Promise<Buffer> {
  const title = cut(drawable(input.title) ?? "Flowplan", 90);
  const text = drawable(input.text);
  const meta = drawable(input.meta);
  const picture = input.picture ? await framed(input.picture) : null;
  const wordmarkImg = await loadWordmark();
  const response = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", overflow: "hidden", background: "linear-gradient(135deg, #0a3463, #061629)", color: "#fff", fontFamily: "Poppins" }}>
        {picture ? (
          <img src={picture} width={704} height={440} alt="" style={{ position: "absolute", left: 630, top: 116, borderRadius: 16, transform: "rotate(-4deg)", boxShadow: "0 34px 80px rgba(4, 16, 31, 0.45)" }} />
        ) : (
          <img src={STACK} width={560} height={560} alt="" style={{ position: "absolute", left: 660, top: 35 }} />
        )}
        <div style={{ position: "absolute", left: 64, top: 56, bottom: 56, width: COLUMN, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 32 }}>
            {wordmarkImg ? (
              <img src={wordmarkImg} width={184} height={40} alt="" />
            ) : (
              <span style={{ fontWeight: 700, letterSpacing: -0.6 }}>IHSAAN</span>
            )}
            {input.site ? <span style={{ marginLeft: 12, color: "#e1d7eb" }}>{input.site}</span> : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: titleSize(title), fontWeight: 700, letterSpacing: titleSize(title) * -0.035, lineHeight: 1.02 }}>{title}</div>
            {text ? <div style={{ marginTop: 22, fontSize: 30, lineHeight: 1.32, color: "#e1d7eb" }}>{cut(text, title.length > 44 ? 60 : 96)}</div> : null}
          </div>
          <div style={{ display: "flex", minHeight: 32, fontSize: 25, fontWeight: 700 }}>{meta ? cut(meta, 38) : ""}</div>
        </div>
      </div>
    ),
    { ...SHARE_IMAGE_SIZE, fonts: await loadFonts() },
  );
  return Buffer.from(await response.arrayBuffer());
}

// The same page is asked for by many messengers at once: a few finished
// images stay in memory, and one that is being drawn is drawn once.
const KEPT = 60;
const kept = new Map<string, Promise<Buffer>>();
export function keptShareImage(key: string, input: () => ShareImage | Promise<ShareImage>) {
  const known = kept.get(key);
  if (known) return known;
  const drawn = Promise.resolve().then(input).then(renderShareImage);
  kept.set(key, drawn);
  drawn.catch(() => kept.delete(key));
  if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
  return drawn;
}

export const shareImageResponse = (image: Buffer) =>
  new Response(new Uint8Array(image), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
