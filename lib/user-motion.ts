// The person's "Animationen" (#260, lib/motion-pref.ts), kept in users.motion
// (NULL: never chosen, the default – normal – applies).
import { run } from "./db";
import { motionPrefOf } from "./motion-pref";
import { motionPrefSchema } from "./motion-pref-schema";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userMotion(userId: string) {
  return motionPrefOf((await userRow<{ motion: string | null }>(userId))?.motion);
}
export async function setUserMotion(user: Identity, input: unknown) {
  const motion = motionPrefSchema.parse(input);
  await run("UPDATE users SET motion=? WHERE id=?", motion, user.id);
  return { motion };
}
