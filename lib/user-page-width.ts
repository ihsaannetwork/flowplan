// The person's "Seiten in voller Breite anzeigen" (#257,
// lib/page-width-pref.ts), kept in users.full_width_pages (NULL: never
// chosen, the default – off – applies).
import { run } from "./db";
import { fullWidthPagesOf, fullWidthPagesSchema } from "./page-width-pref";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userFullWidthPages(userId: string) {
  return fullWidthPagesOf((await userRow<{ full_width_pages: number | null }>(userId))?.full_width_pages);
}
export async function setUserFullWidthPages(user: Identity, input: unknown) {
  const fullWidthPages = fullWidthPagesSchema.parse(input);
  await run("UPDATE users SET full_width_pages=? WHERE id=?", fullWidthPages ? 1 : 0, user.id);
  return { fullWidthPages };
}
