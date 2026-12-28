// The helper scripts' drop to PUID:PGID (scripts/drop-root.mjs): started as
// root with FLOWPLAN_DROP_ROOT=1 (the published image), a helper script
// continues as PUID:PGID (default 1000:1000) before it writes anything;
// elsewhere it does nothing. The entrypoint tests that belonged with this
// went with the Docker files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dropRoot = await import("../scripts/drop-root.mjs");

test("drop-root: PUID:PGID as the entrypoint (default 1000:1000, PGID defaults to PUID, 0 refused)", () => {
  assert.deepEqual(dropRoot.dropRootTarget({}), { uid: 1000, gid: 1000 });
  assert.deepEqual(dropRoot.dropRootTarget({ PUID: "1001" }), { uid: 1001, gid: 1001 });
  assert.deepEqual(dropRoot.dropRootTarget({ PUID: "1001", PGID: "1002" }), { uid: 1001, gid: 1002 });
  const invalid: Record<string, string>[] = [{ PUID: "0" }, { PGID: "0" }, { PUID: "abc" }, { PUID: "-5" }, { PUID: "00" }];
  for (const env of invalid) assert.match(String(dropRoot.dropRootTarget(env).error), /other than 0/, JSON.stringify(env));
});

test("every script the image runs by hand imports drop-root first", () => {
  for (const file of ["scripts/move.mjs", "scripts/db-migrate.mjs", "scripts/db-search-rebuild.mjs", "scripts/db-schema.mjs"]) {
    const source = readFileSync(file, "utf8");
    const firstImport = source.match(/^import .*$/m)?.[0];
    assert.equal(firstImport, 'import "./drop-root.mjs";', file);
  }
  // decrypt.mjs also works copied alone: a guarded import before any file access.
  const decrypt = readFileSync("scripts/decrypt.mjs", "utf8");
  assert.ok(decrypt.indexOf('import(new URL("./drop-root.mjs"') < decrypt.indexOf("statSync(source)"));
});

test("drop-root as root in the image: continues as PUID:PGID and hands the data folder over; elsewhere nothing", { skip: process.getuid?.() !== 0 && "needs root" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "flowplan-drop-root-"));
  try {
    const data = join(dir, "data");
    mkdirSync(data);
    chmodSync(dir, 0o755);
    const probe = `import "${join(process.cwd(), "scripts/drop-root.mjs")}"; console.log(process.getuid() + ":" + process.getgid() + ":" + process.getgroups().filter((g) => g !== process.getgid()).length);`;
    const go = (env: Record<string, string>) =>
      spawnSync(process.execPath, ["--input-type=module", "-e", probe], { encoding: "utf8", env: { NODE_ENV: "production", PATH: process.env.PATH, FLOWPLAN_DATA_DIR: data, ...env } });
    const dropped = go({ FLOWPLAN_DROP_ROOT: "1", PUID: "1001", PGID: "1002" });
    assert.equal(dropped.status, 0, dropped.stderr);
    assert.equal(dropped.stdout.trim(), "1001:1002:0");
    assert.equal(`${statSync(data).uid}:${statSync(data).gid}`, "1001:1002");
    assert.equal(go({ FLOWPLAN_DROP_ROOT: "1" }).stdout.trim(), "1000:1000:0");
    assert.equal(go({}).stdout.trim().split(":").slice(0, 2).join(":"), "0:0", "outside the image: unchanged");
    const refused = go({ FLOWPLAN_DROP_ROOT: "1", PUID: "0" });
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /other than 0/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
