// The person's "Formatierungsleiste" (#235, lib/toolbar-pref.ts), kept in
// users.formatting_toolbar (NULL or "theme": never chosen).
import { run } from "./db";
import { formattingToolbarSchema, storedFormattingToolbar } from "./toolbar-pref";
import type { Identity } from "./types";
import { userRow } from "./user-row";

// `themeDefault`: the active theme's switch, for people who never chose.
export async function userFormattingToolbar(userId: string, themeDefault?: "always" | "on-demand") {
  const stored = (await userRow<{ formatting_toolbar: string | null }>(userId))?.formatting_toolbar;
  return storedFormattingToolbar(stored, themeDefault);
}
export async function setUserFormattingToolbar(user: Identity, input: unknown) {
  const formattingToolbar = formattingToolbarSchema.parse(input);
  await run("UPDATE users SET formatting_toolbar=? WHERE id=?", formattingToolbar, user.id);
  return { formattingToolbar };
}
