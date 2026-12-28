// Writes the Build Output that `cf deploy --prebuilt` uploads
// (docs/cloudflare-workers.md): the bundled Worker, the static assets and the
// settings of wrangler.jsonc, below .cloudflare/output/v1/. Run after
// `opennextjs-cloudflare build`:
//
//   node cloudflare/cf-output.mjs
//
// The server is a module of its own, loaded by the first request: as one
// module with the rest it takes longer to start than Workers allow (1 s).
// Wrangler only bundles here (as `cf` itself does); it uploads nothing.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const openNext = join(root, ".open-next");
const temporary = join(openNext, "cf-bundle");

// Not a literal, so the bundler leaves the import of the other module alone.
const SERVER = 'await import("./server-functions/default/handler.mjs")';
const entry = readFileSync(join(openNext, "worker.js"), "utf8");
if (!entry.includes(SERVER)) throw new Error("OpenNext's worker.js no longer imports the server as expected.");
writeFileSync(join(openNext, "cf-main.js"), entry.replace(SERVER, 'await import(["./server", "handler.js"].join("-"))'));
writeFileSync(join(openNext, "cf-server.js"), 'export { handler } from "./server-functions/default/handler.mjs";\nexport default {};\n');

function bundle(name) {
  const out = join(temporary, name);
  execFileSync(join(root, "node_modules/.bin/wrangler"), ["deploy", join(".open-next", `cf-${name}.js`), "--dry-run", "--minify", "--outdir", out], {
    env: { ...process.env, OPEN_NEXT_DEPLOY: "true", WRANGLER_SEND_METRICS: "false" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  return out;
}
rmSync(temporary, { recursive: true, force: true });
const bundles = [["worker.js", "main", bundle("main")], ["server-handler.js", "server", bundle("server")]];

// wrangler.jsonc has comments on lines of their own only.
const config = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""));

const env = { ASSETS: { type: "assets" } };
for (const { binding, id } of config.hyperdrive || []) env[binding] = { type: "hyperdrive", id };
for (const { binding, bucket_name } of config.r2_buckets || []) env[binding] = { type: "r2", name: bucket_name };
for (const [name, value] of Object.entries(config.vars || {})) env[name] = { type: "text", value: String(value) };
// Values come from `cf deploy --secrets-file`, never from this folder.
for (const name of ["FLOWPLAN_SETUP_TOKEN", "FLOWPLAN_SECRETS_KEY"]) env[name] = { type: "secret" };

const output = join(root, ".cloudflare/output/v1");
const worker = join(output, "workers/default");
rmSync(output, { recursive: true, force: true });
mkdirSync(join(worker, "bundle"), { recursive: true });
const modules = {};
for (const [name, source, folder] of bundles) {
  cpSync(join(folder, `cf-${source}.js`), join(worker, "bundle", name));
  modules[name] = { type: "esm" };
  for (const file of readdirSync(folder)) {
    const type = file.endsWith(".wasm") ? "wasm" : file.endsWith(".bin") ? "data" : null;
    if (!type) continue;
    cpSync(join(folder, file), join(worker, "bundle", file));
    modules[file] = { type };
  }
}
cpSync(join(root, config.assets.directory), join(worker, "assets"), { recursive: true, dereference: true });

writeFileSync(join(output, "config.json"), JSON.stringify({ buildContext: { isPreview: false } }));
writeFileSync(
  join(worker, "worker.config.json"),
  JSON.stringify({
    name: config.name,
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags,
    assets: {},
    workersDev: true,
    previewUrls: false,
    observability: { enabled: true },
    env,
    manifest: { type: "complete", mainModule: "worker.js", modules },
  }),
);
console.log(`Build Output for ${config.name}: modules ${Object.keys(modules).join(", ")}; bindings ${Object.keys(env).join(", ")}.`);
