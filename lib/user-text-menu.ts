// The person's "Menü bei Textauswahl" (#200, lib/text-menu-pref.ts), kept in
// users.text_menu (NULL: never chosen, the default applies).
import { run } from "./db";
import { textMenuPrefOf, textMenuPrefSchema } from "./text-menu-pref";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userTextMenu(userId: string) {
  return textMenuPrefOf((await userRow<{ text_menu: string | null }>(userId))?.text_menu);
}
export async function setUserTextMenu(user: Identity, input: unknown) {
  const textMenu = textMenuPrefSchema.parse(input);
  await run("UPDATE users SET text_menu=? WHERE id=?", textMenu, user.id);
  return { textMenu };
}
