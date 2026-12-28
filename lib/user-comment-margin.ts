// The person's "Textkommentare: am Rand / unter dem Dokument" (#387,
// lib/comment-margin-pref.ts), kept in users.comment_margin (NULL: never
// chosen, the default – the margin – applies).
import { run } from "./db";
import { commentMarginOf, commentMarginSchema } from "./comment-margin-pref";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userCommentMargin(userId: string) {
  return commentMarginOf((await userRow<{ comment_margin: number | null }>(userId))?.comment_margin);
}
export async function setUserCommentMargin(user: Identity, input: unknown) {
  const commentMargin = commentMarginSchema.parse(input);
  await run("UPDATE users SET comment_margin=? WHERE id=?", commentMargin ? 1 : 0, user.id);
  return { commentMargin };
}
