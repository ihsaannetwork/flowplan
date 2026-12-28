import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { renderShareImage, shareImageResponse, SHARE_IMAGE_SIZE } from "@/lib/share-image";

// The preview image for links to the app (sign-in, templates), drawn once
// by the build, in the design of every IHSAAN Workspace site (#1547).
// The picture is a screenshot of this app's home page (1360x850).
export const alt = "IHSAAN Workspace: open-source workspace";
export const size = SHARE_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image() {
  const picture = await readFile(join(process.cwd(), "assets/share/app-light.webp")).catch(() => null);
  // The Cloudflare Workers build has no sharp, which frames the picture.
  return shareImageResponse(await renderShareImage({ title: "Everything you work on.", text: "Documents, databases, whiteboards and a journal. Open source.", meta: "Open-source workspace", picture: process.env.FLOWPLAN_CLOUDFLARE === "1" ? null : picture }));
}
