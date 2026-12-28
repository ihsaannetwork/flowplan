// The Workers build of lib/catalog-loaders.ts: the catalogues are static
// assets (written by cloudflare/next-webpack.ts), not part of the Worker,
// which they would not fit into.
import type { Catalog, ShortTexts } from "../i18n-catalogs";
import { CATALOG_ASSETS } from "./catalog-assets";
import { assetFiles } from "./context";

async function asset<T>(name: string): Promise<{ default: T }> {
  const response = await assetFiles().fetch(new URL(`/_next/static/${CATALOG_ASSETS}/${name}.json`, "https://assets.local"));
  if (!response.ok) throw new Error(`Catalogue "${name}" is not in the assets (${response.status}).`);
  return { default: (await response.json()) as T };
}

export const catalogLoaders: Record<string, () => Promise<{ default: Catalog }>> = Object.fromEntries(
  ["es", "fr", "hi", "pl", "pt", "zh", "ru", "zh-Hant", "en-US"].map((name) => [name, () => asset<Catalog>(name)]),
);

export const shortTextsLoader = () => asset<ShortTexts>("short-texts");
