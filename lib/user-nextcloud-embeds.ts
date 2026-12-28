// The person's "Nextcloud-Einbettungen immer laden" (#1274,
// lib/nextcloud-embeds-pref.ts), kept in users.nextcloud_embeds (NULL: never
// chosen, the default – show the card first – applies).
import { run } from "./db";
import { nextcloudEmbedsAutoOf, nextcloudEmbedsAutoSchema } from "./nextcloud-embeds-pref";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userNextcloudEmbedsAuto(userId: string) {
  return nextcloudEmbedsAutoOf((await userRow<{ nextcloud_embeds: number | null }>(userId))?.nextcloud_embeds);
}
export async function setUserNextcloudEmbedsAuto(user: Identity, input: unknown) {
  const nextcloudEmbedsAuto = nextcloudEmbedsAutoSchema.parse(input);
  await run("UPDATE users SET nextcloud_embeds=? WHERE id=?", nextcloudEmbedsAuto ? 1 : 0, user.id);
  return { nextcloudEmbedsAuto };
}
