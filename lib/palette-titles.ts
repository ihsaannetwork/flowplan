// Title hits the quick search can show before the server has answered: over
// the pages the person already sees (the bootstrap's list, which is filtered
// by access). The server's search stays the answer for ranking, full text,
// records, comments, files and every filter; its result replaces these.
//
// Left out on purpose, because the server may hide them for reasons the
// browser does not know: journals and everything below them (a journal can
// have a PIN), end-to-end encrypted spaces, synced blocks and workflows.
import { pageAliases } from "./aliases";
import { foldDiacritics } from "./diacritics";
import { searchWords } from "./search-words";
import type { SearchKind, SearchResult, SearchSort } from "./search-index";
import type { Page, Space } from "./types";

export const TITLE_HITS = 8;

// Operators, `#tag` and `name:value` mean more than a title: only the server
// reads them.
const OPERATORS = /#|\||\p{L}:\S|(?:^|\s)(?:OR|NOT)(?:\s|$)|(?:^|\s)-\S/u;

export function titleHits(
  query: string,
  pages: readonly Page[],
  spaces: readonly (Space & { encrypted?: number; encrypt_titles?: number })[],
  filters: { kind: SearchKind; space: string; sort: SearchSort },
): SearchResult[] {
  if (!query.trim() || query.startsWith(">") || filters.sort !== "relevance" || OPERATORS.test(query)) return [];
  if (!["all", "document", "database", "whiteboard"].includes(filters.kind)) return [];
  const { phrase, terms } = searchWords(query.slice(0, 200));
  const wanted = terms.map((term) => foldDiacritics(term)),
    whole = foldDiacritics(phrase);
  if (!wanted.length) return [];
  const byId = new Map(pages.map((page) => [page.id, page]));
  const closedSpaces = new Set(spaces.filter((s) => s.encrypted || s.encrypt_titles || s.deleted_at).map((s) => s.id));
  const inJournal = (page: Page) => {
    for (let at: Page | undefined = page, depth = 0; at && depth < 64; at = at.parent_id ? byId.get(at.parent_id) : undefined, depth++)
      if (at.kind === "journal" || at.journal_date) return true;
    return false;
  };
  const found: { score: number; updated: string; result: SearchResult }[] = [];
  for (const page of pages) {
    if (page.deleted_at || page.archived_at || page.synced || page.kind === "workflow") continue;
    if (closedSpaces.has(page.space_id) || (filters.space && page.space_id !== filters.space)) continue;
    const kind = page.kind === "database" || page.kind === "whiteboard" ? page.kind : "document";
    if (filters.kind !== "all" && kind !== filters.kind) continue;
    const title = foldDiacritics(page.title),
      aliases = pageAliases(page);
    const names = [title, ...aliases.map((alias) => foldDiacritics(alias))];
    if (!wanted.every((term) => names.some((name) => name.includes(term))) || inJournal(page)) continue;
    const score = title === whole ? 0 : title.startsWith(whole) ? 1 : title.includes(whole) ? 2 : wanted.every((term) => title.includes(term)) ? 3 : 4;
    const alias = score === 4 ? aliases.find((name) => wanted.some((term) => foldDiacritics(name).includes(term))) : undefined;
    found.push({
      score,
      updated: page.updated_at,
      result: { id: page.id, title: page.title, icon: page.icon, space_id: page.space_id, kind, snippet: "", updatedAt: page.updated_at, ...(alias ? { alias } : {}) },
    });
  }
  return found
    .sort((a, b) => a.score - b.score || b.updated.localeCompare(a.updated))
    .slice(0, TITLE_HITS)
    .map((hit) => hit.result);
}
