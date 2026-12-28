// The person's "Whiteboard-Fläche" (#399, lib/whiteboard-canvas-pref.ts),
// kept in users.whiteboard_canvas (NULL: never chosen, the default – the
// canvas follows the colour scheme – applies).
import { run } from "./db";
import { whiteboardCanvasOf, whiteboardCanvasSchema } from "./whiteboard-canvas-pref";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userWhiteboardCanvas(userId: string) {
  return whiteboardCanvasOf((await userRow<{ whiteboard_canvas: string | null }>(userId))?.whiteboard_canvas);
}
export async function setUserWhiteboardCanvas(user: Identity, input: unknown) {
  const whiteboardCanvas = whiteboardCanvasSchema.parse(input);
  await run("UPDATE users SET whiteboard_canvas=? WHERE id=?", whiteboardCanvas, user.id);
  return { whiteboardCanvas };
}
