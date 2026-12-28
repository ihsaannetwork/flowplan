// The person's postpone options of My tasks (#1031, lib/postpone-options.ts),
// kept in users.postpone_options (NULL: the defaults).
import { run } from "./db";
import { isDefaultPostponeOptions, postponeOptionsOf, postponeOptionsSchema } from "./postpone-options";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userPostponeOptions(userId: string) {
  return postponeOptionsOf((await userRow<{ postpone_options: string | null }>(userId))?.postpone_options);
}
// The command `profile.postponeOptions`: the whole list (null: the defaults).
export async function setUserPostponeOptions(user: Identity, input: unknown) {
  const parsed = postponeOptionsSchema.parse(input);
  const options = postponeOptionsOf(parsed);
  await run("UPDATE users SET postpone_options=? WHERE id=?", parsed && !isDefaultPostponeOptions(options) ? JSON.stringify(options) : null, user.id);
  return { postponeOptions: options };
}
