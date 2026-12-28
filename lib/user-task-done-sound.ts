// The person's "Ton beim Abhaken von Aufgaben" (#960,
// lib/task-done-sound.ts), kept in users.task_done_sound (NULL: never
// chosen, the default – on – applies).
import { run } from "./db";
import { taskDoneSoundOf } from "./task-done-sound";
import { taskDoneSoundSchema } from "./task-done-sound-schema";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userTaskDoneSound(userId: string) {
  return taskDoneSoundOf((await userRow<{ task_done_sound: number | null }>(userId))?.task_done_sound);
}
export async function setUserTaskDoneSound(user: Identity, input: unknown) {
  const taskDoneSound = taskDoneSoundSchema.parse(input);
  await run("UPDATE users SET task_done_sound=? WHERE id=?", taskDoneSound ? 1 : 0, user.id);
  return { taskDoneSound };
}
