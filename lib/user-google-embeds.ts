// The person's "Google-Einbettungen immer laden" (#1095,
// lib/google-embeds-pref.ts), kept in users.google_embeds (NULL: never
// chosen, the default – show the card first – applies).
import { run } from "./db";
import { googleEmbedsAutoOf, googleEmbedsAutoSchema } from "./google-embeds-pref";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userGoogleEmbedsAuto(userId: string) {
  return googleEmbedsAutoOf((await userRow<{ google_embeds: number | null }>(userId))?.google_embeds);
}
export async function setUserGoogleEmbedsAuto(user: Identity, input: unknown) {
  const googleEmbedsAuto = googleEmbedsAutoSchema.parse(input);
  await run("UPDATE users SET google_embeds=? WHERE id=?", googleEmbedsAuto ? 1 : 0, user.id);
  return { googleEmbedsAuto };
}
