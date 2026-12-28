// The bundler changes of the Cloudflare Workers build (next.config.ts,
// FLOWPLAN_CLOUDFLARE=1, `next build --webpack`): modules that need SQLite,
// native code or a deferred feature are replaced on the server side.
import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import type { NextConfig } from "next";
import { CATALOG_ASSETS } from "../lib/cloudflare/catalog-assets";
import { deferredAddress } from "../lib/cloudflare/deferred";

export const cloudflareExternalExclusions = ["node:sqlite", "tesseract.js", "ssh2", "pdfjs-dist"];

export const cloudflareWebpack: NonNullable<NextConfig["webpack"]> = (config, { isServer, webpack }) => {
  const root = process.cwd();
  const stub = (name: string) => resolve(root, "lib/cloudflare/stubs", name);
  // The same alias as turbopack.resolveAlias in next.config.ts.
  config.resolve.alias["@hocuspocus/provider"] = resolve(root, "lib/no-hocuspocus.ts");
  if (!isServer) {
    config.plugins.push(catalogAssets(webpack, root));
    return config;
  }
  config.module.rules.push({ resourceQuery: /^\?flowplan-gzip$/, type: "javascript/auto", use: resolve(root, "cloudflare/gzip-json-loader.cjs") });
  // What proxy.ts loads on demand, replaced: the originals bring the whole
  // server into the proxy, which the Worker holds as a second copy. Only
  // imports from files in the root folder (proxy.ts) are meant.
  const proxy = (name: string) => resolve(root, "lib/cloudflare/proxy", name);
  const proxyModules = new Map<string, string>([
    ...["security-events", "custom-domains", "instance-settings", "plugin-origins"].map((name): [string, string] => [`./lib/${name}`, proxy(name)]),
    ...["caldav", "carddav", "proxy-auth", "mail-client-config", "marketplace-config", "office-server", "appointments/store"].map((name): [string, string] => [`./lib/${name}`, proxy("unavailable")]),
  ]);
  const apiRoute = resolve(root, "app/api/[...path]");
  const modules = new Map([
    [resolve(root, "lib/db-driver/sqlite"), stub("sqlite-driver.ts")],
    [resolve(root, "lib/sharp-module"), stub("sharp-module.ts")],
    [resolve(root, "lib/catalog-loaders"), resolve(root, "lib/cloudflare/catalog-loaders")],
    [resolve(root, "lib/ai/help-docs"), `${resolve(root, "lib/ai/help-docs.json")}?flowplan-gzip`],
  ]);
  const packages: [RegExp, string][] = [
    [/^node:sqlite$/, stub("node-sqlite.ts")],
    [/^sharp$/, stub("sharp.cjs")],
    [/^(tesseract\.js|ssh2|pdfjs-dist)(\/.*)?$/, stub("empty.cjs")],
    // Code is highlighted in the browser only; no grammar belongs in the Worker.
    [/^@shikijs\/langs\//, stub("empty.cjs")],
  ];
  config.plugins.push(
    new webpack.NormalModuleReplacementPlugin(/.*/, (data: { request: string; context: string }) => {
      const request = data.request;
      const path = request.startsWith(".") ? resolve(data.context, request) : request.startsWith("@/") ? resolve(root, request.slice(2)) : null;
      let replacement = path ? modules.get(path) : packages.find(([pattern]) => pattern.test(request))?.[1];
      if (data.context === root) replacement = proxyModules.get(request) ?? replacement;
      // Handlers of addresses that answer 501 before they are reached.
      else if (data.context === apiRoute && path && request.endsWith("/handler") && deferredAddress(relative(resolve(root, "app/api"), path).split(sep).slice(0, -1).join("/")))
        replacement = stub("empty.cjs");
      if (replacement) data.request = replacement;
    }),
  );
  // No worker threads: `new Worker(new URL(…))` is not to be bundled.
  config.module.parser = { ...config.module.parser, javascript: { ...config.module.parser?.javascript, worker: false } };
  return config;
};

// The language catalogues as static files (lib/cloudflare/catalog-loaders.ts).
function catalogAssets(webpack: Parameters<NonNullable<NextConfig["webpack"]>>[1]["webpack"], root: string) {
  const files = ["es", "fr", "hi", "pl", "pt", "zh", "ru", "zh-Hant"].map((name) => [name, `locales/${name}.json`]);
  files.push(["en-US", "locales/generated/en-US.json"], ["short-texts", "locales/generated/short-texts.json"]);
  return {
    apply(compiler: InstanceType<typeof webpack.Compiler>) {
      compiler.hooks.thisCompilation.tap("FlowplanCatalogs", (compilation: InstanceType<typeof webpack.Compilation>) => {
        compilation.hooks.processAssets.tap({ name: "FlowplanCatalogs", stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL }, () => {
          for (const [name, file] of files) compilation.emitAsset(`static/${CATALOG_ASSETS}/${name}.json`, new webpack.sources.RawSource(readFileSync(resolve(root, file))));
        });
      });
    },
  };
}
