// Who may use the instance with Google sign-in, as in the IHSAAN member
// portal's admin: admins and members named in the server settings
// (OIDC_ADMIN_EMAILS, OIDC_ALLOWED_EMAILS), plus those the administrators add
// under Settings → Instance → Sign-in & SSO. The list is on once the server
// settings name anyone; without them nothing changes.
import { z } from "zod";
import { adminGroup, HttpError } from "./auth";
import { all, one, run } from "./db";

export type AccessRole = "admin" | "member";
export type AccessEntry = { email: string; role: AccessRole };

const emails = (value: string | undefined) =>
  (value || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

export const serverAccess = () => ({ admins: emails(process.env.OIDC_ADMIN_EMAILS), members: emails(process.env.OIDC_ALLOWED_EMAILS) });

export function allowlistOn() {
  const { admins, members } = serverAccess();
  return admins.length + members.length > 0;
}

// The entries added in the app: a row of their own each in instance_settings,
// so two saves never undo each other and saving other settings leaves them.
const KEY = "signInAccess:";

export async function addedAccess(): Promise<AccessEntry[]> {
  const rows = await all<{ key: string; value: string }>("SELECT key,value FROM instance_settings WHERE key LIKE ? ORDER BY key", `${KEY}%`);
  return rows.map((row) => ({ email: row.key.slice(KEY.length), role: JSON.parse(row.value) as AccessRole }));
}

const change = z.object({ email: z.string().trim().toLowerCase().max(200).pipe(z.email()), role: z.enum(["admin", "member"]).nullable() });

// Removing or demoting signs the person out, so no session keeps the old rights.
const signOut = (email: string) => run("DELETE FROM sessions WHERE user_id IN (SELECT user_id FROM user_identities WHERE lower(email)=?)", email);

// Adds or changes one entry; role null removes it.
export async function changeAccess(input: unknown) {
  const { email, role } = change.parse(input);
  if (!role) {
    await signOut(email);
    await run("DELETE FROM instance_settings WHERE key=?", KEY + email);
    return { email, role };
  }
  const { admins, members } = serverAccess();
  // It would be hidden behind the fixed one, and count once that one is gone.
  if (admins.includes(email) || members.includes(email)) throw new HttpError(409, "Diese Adresse ist schon in den Servereinstellungen festgelegt.");
  if (role === "member" && (await accessRole(email)) === "admin") await signOut(email);
  await run("INSERT INTO instance_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", KEY + email, JSON.stringify(role));
  return { email, role };
}

// null: not on the list. The server settings win over the list in the app.
async function accessRole(email: string): Promise<AccessRole | null> {
  const address = email.trim().toLowerCase();
  if (!address) return null;
  const { admins, members } = serverAccess();
  if (admins.includes(address)) return "admin";
  if (members.includes(address)) return "member";
  const row = await one<{ value: string }>("SELECT value FROM instance_settings WHERE key=?", KEY + address);
  return row ? (JSON.parse(row.value) as AccessRole) : null;
}

// The admin group exactly when the role says admin.
function grant(role: AccessRole | null, groups: string[]) {
  if (!role) return null;
  const others = groups.filter((group) => group !== adminGroup());
  return role === "admin" ? [...others, adminGroup()] : others;
}

// At the sign-in: the groups for the address the provider vouches for; null
// when the list refuses it. Unchanged while the list is off.
export async function accessGroups(email: string, groups: string[]): Promise<string[] | null> {
  return allowlistOn() ? grant(await accessRole(email), groups) : groups;
}

const issuer = (value: string | undefined) => (value || "").replace(/\/+$/, "");

// Every request after that, whatever it carries (session, device, API or DAV
// password): judged by the Google identities of the account, not by its
// e-mail field, so an account that never signed in with Google gets nothing.
export async function accountGroups(userId: string, groups: string[]): Promise<string[] | null> {
  if (!allowlistOn()) return groups;
  const identities = await all<{ issuer: string; email: string }>("SELECT issuer,email FROM user_identities WHERE user_id=?", userId);
  let role: AccessRole | null = null;
  for (const identity of identities) {
    if (issuer(identity.issuer) !== issuer(process.env.OIDC_ISSUER)) continue;
    const next = await accessRole(identity.email);
    if (next === "admin" || !role) role = next;
  }
  return grant(role, groups);
}

export const hasAccess = async (userId: string) => !!(await accountGroups(userId, []));

export const googleSignIn = () => process.env.OIDC_ISSUER === "https://accounts.google.com";
