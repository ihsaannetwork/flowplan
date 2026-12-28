// Choosing a theme (#1): it applies in the tab at once, from the themes the
// tab knows, and is saved behind it. Saves go one after the other and only
// the latest choice is sent; the server's answer settles what applies. A
// refused save returns to the last confirmed theme.
import { customFontId } from "./theme-fonts";
import { BUILTIN_THEMES, DEFAULT_THEME_ID, resolveTheme, themeBackground, type ThemeEntry } from "./ui-theme";
import type { BootTheme } from "./ui-themes-server";
import type { ThemeFont } from "./workspace-theme";

type Known = { entry: ThemeEntry; fonts: ThemeFont[] };
const known = new Map<string, Known>(BUILTIN_THEMES.map((entry) => [entry.id, { entry, fonts: [] }]));
// Themes a list in this tab has loaded (the settings' themes).
export function rememberThemes(entries: readonly ThemeEntry[], fonts: readonly ThemeFont[] = []) {
  for (const entry of entries) {
    const used = new Set(Object.values(entry.theme?.tokens.fonts ?? {}).map((ref) => customFontId(ref as string)));
    known.set(entry.id, { entry, fonts: fonts.filter((f) => used.has(f.id)) });
  }
}

// What applies once `choice` is saved, or null when the tab does not have
// that theme (the server's answer then applies it).
export function localBootTheme(current: BootTheme, choice: string | null): BootTheme | null {
  const wanted = choice ?? current.workspaceDefault ?? DEFAULT_THEME_ID;
  if (!known.has(wanted)) return null;
  const { entry, source } = resolveTheme(choice, current.workspaceDefault, [...known.values()].map((k) => k.entry));
  return { ...current, choice, id: entry.id, source, theme: entry.theme, background: themeBackground(entry.theme), fonts: known.get(entry.id)?.fonts ?? [] };
}

export function themeChooser<R extends BootTheme>(input: {
  current: () => BootTheme;
  apply: (theme: BootTheme) => void;
  send: (choice: string | null) => Promise<R>;
}) {
  let latest = 0,
    pending = 0;
  let confirmed: BootTheme | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  return {
    busy: () => pending > 0,
    choose(choice: string | null): Promise<R | undefined> {
      const mine = ++latest;
      const before = input.current();
      // The theme being left can be chosen again without asking.
      if (before.theme) known.set(before.id, { entry: known.get(before.id)?.entry ?? { id: before.id, scope: before.source === "workspace" ? "workspace" : "user", theme: before.theme }, fonts: before.fonts });
      if (!pending) confirmed = before;
      pending++;
      const local = localBootTheme(before, choice);
      if (local) input.apply(local);
      const saved = queue.then(async () => {
        try {
          // Overtaken before it was sent: the later choice is what counts.
          if (mine !== latest) return undefined;
          const result = await input.send(choice);
          confirmed = result;
          if (mine === latest) input.apply(result);
          return result;
        } catch (error) {
          if (mine !== latest) return undefined;
          input.apply(confirmed!);
          throw error;
        } finally {
          pending--;
        }
      });
      queue = saved.catch(() => {});
      return saved;
    },
  };
}
