// The person's "Ton bei neuen Benachrichtigungen" (#401,
// lib/notification-sound.ts), kept in users.notification_sound (NULL: never
// chosen, the default – "soft" – applies).
import { run } from "./db";
import { notificationSoundOf, notificationSoundSchema } from "./notification-sound";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userNotificationSound(userId: string) {
  return notificationSoundOf((await userRow<{ notification_sound: string | null }>(userId))?.notification_sound);
}
export async function setUserNotificationSound(user: Identity, input: unknown) {
  const notificationSound = notificationSoundSchema.parse(input);
  await run("UPDATE users SET notification_sound=? WHERE id=?", notificationSound, user.id);
  return { notificationSound };
}
