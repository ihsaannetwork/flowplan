// The person's "Schriftart" (#512, lib/personal-font.ts), kept in
// users.ui_font (NULL: never chosen or "Standard" – the workspace's
// interface font or Flowplan's own applies).
import { run } from "./db";
import { personalFontOf, personalFontSchema } from "./personal-font";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userFont(userId: string) {
  return personalFontOf((await userRow<{ ui_font: string | null }>(userId))?.ui_font);
}
export async function setUserFont(user: Identity, input: unknown) {
  const font = personalFontSchema.parse(input);
  await run("UPDATE users SET ui_font=? WHERE id=?", font, user.id);
  return { font };
}
