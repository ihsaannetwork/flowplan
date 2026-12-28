// The person's "Unterseiten-Liste" (#1283) and "Seitenkommentare" (#1282,
// lib/page-layout-prefs.ts), kept in users.subpage_list and
// users.page_comments (NULL: never chosen, the default applies).
import { run } from "./db";
import {
  DEFAULT_PAGE_COMMENTS,
  DEFAULT_SUBPAGE_LIST,
  pageCommentsOf,
  pageCommentsSchema,
  subpageListOf,
  subpageListSchema,
} from "./page-layout-prefs";
import type { Identity } from "./types";
import { userRow } from "./user-row";

export async function userPageLayout(userId: string) {
  const row = await userRow<{ subpage_list: string | null; page_comments: string | null }>(userId);
  return { subpageList: subpageListOf(row?.subpage_list), pageComments: pageCommentsOf(row?.page_comments) };
}
// The default is stored as NULL: a later change of the default reaches
// everyone who never chose.
export async function setUserSubpageList(user: Identity, input: unknown) {
  const subpageList = subpageListSchema.parse(input);
  await run("UPDATE users SET subpage_list=? WHERE id=?", subpageList === DEFAULT_SUBPAGE_LIST ? null : subpageList, user.id);
  return { subpageList };
}
export async function setUserPageComments(user: Identity, input: unknown) {
  const pageComments = pageCommentsSchema.parse(input);
  await run("UPDATE users SET page_comments=? WHERE id=?", pageComments === DEFAULT_PAGE_COMMENTS ? null : pageComments, user.id);
  return { pageComments };
}
