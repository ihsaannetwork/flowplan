// The person's "Textgröße" (#857, lib/text-size-pref.ts), kept in
// users.text_size (NULL: never chosen, the default – normal – applies).
import { run } from "./db";
import { DEFAULT_TEXT_SIZE, textSizeOf, textSizeSchema } from "./text-size-pref";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userTextSize(userId: string) {
  return textSizeOf((await userRow<{ text_size: string | null }>(userId))?.text_size);
}
export async function setUserTextSize(user: Identity, input: unknown) {
  const textSize = textSizeSchema.parse(input);
  await run("UPDATE users SET text_size=? WHERE id=?", textSize === DEFAULT_TEXT_SIZE ? null : textSize, user.id);
  return { textSize };
}
