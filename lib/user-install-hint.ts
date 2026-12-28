// The person's "App installieren" hint (#1374, lib/install-hint.ts), kept in
// users.install_hint: how often it was closed (NULL = never).
import { run } from "./db";
import { installHintCount, installHintStepSchema, nextInstallHintCount } from "./install-hint";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userInstallHint(userId: string) {
  return installHintCount((await userRow<{ install_hint: number | null }>(userId))?.install_hint);
}
export async function setUserInstallHint(user: Identity, input: unknown) {
  const step = installHintStepSchema.parse(input);
  const installHint = nextInstallHintCount(await userInstallHint(user.id), step);
  await run("UPDATE users SET install_hint=? WHERE id=?", installHint || null, user.id);
  return { installHint };
}
