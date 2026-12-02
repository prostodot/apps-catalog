import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../../apps-plugins/bin/prosto-manifest.mjs", import.meta.url));
const schema = new URL("../catalog.schema.json", import.meta.url);
const official = JSON.parse(await readFile(new URL("../catalog.json", import.meta.url)));

function validate(path, ...args) {
  return spawnSync(process.execPath, [cli, "validate-catalog", path, ...args], { encoding: "utf8" });
}

async function source(t) {
  const directory = await mkdtemp(join(tmpdir(), "prosto-catalog-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await copyFile(schema, join(directory, "catalog.schema.json"));
  const path = join(directory, "catalog.json");
  return {
    directory,
    async validate(catalog) {
      await writeFile(path, JSON.stringify(catalog));
      return validate(path);
    },
  };
}

test("refuses a duplicate ID even when entries have different titles", async (t) => {
  const upload = await source(t);
  const entry = official.apps[0];
  const result = await upload.validate({
    ...official,
    apps: [entry, { ...entry, title: "Другое название" }],
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /apps\[1\]\.id.*prostoNotes.*повтор/);
});

test("validates the official catalog and its published manifests", () => {
  const result = validate(fileURLToPath(new URL("../catalog.json", import.meta.url)));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), `Проверено приложений: ${official.apps.length}`);
});

test("publishes installable sales and weather widget pages in the Web source", async () => {
  const source = new URL("../web-widgets.json", import.meta.url);
  const result = validate(fileURLToPath(source));
  assert.equal(result.status, 0, result.stderr);
  const { apps } = JSON.parse(await readFile(source));
  assert.deepEqual(apps.map(({ id }) => id), ["sales_dashboard", "open_meteo_dashboard"]);
  for (const { manifest } of apps) {
    const app = JSON.parse(await readFile(new URL(manifest, source)));
    assert.ok(Object.values(app.pages).every(({ items }) => items.length > 0));
    assert.ok(!official.apps.some(({ id }) => id === app.id));
  }
});

test("validates an external source against the published schema and resolves a manifest path with a query", async (t) => {
  const upload = await source(t);
  const entry = official.apps[0];
  const manifest = new URL(`../${entry.manifest}`, import.meta.url);
  await mkdir(join(upload.directory, "manifests"));
  await copyFile(manifest, join(upload.directory, entry.manifest));
  const index = join(upload.directory, "catalog.json");
  await rm(join(upload.directory, "catalog.schema.json"));
  await writeFile(index, JSON.stringify({
    ...official,
    apps: [{ ...entry, manifest: `./${entry.manifest}?v=1` }],
  }));
  const result = validate(index, "--schema", fileURLToPath(schema));
  assert.equal(result.status, 0, result.stderr);
});

test("reports the catalog entry for a missing, invalid, oversized or mismatched manifest", async (t) => {
  const upload = await source(t);
  const entry = official.apps[0];
  const catalog = { ...official, apps: [entry] };
  const path = join(upload.directory, entry.manifest);
  const missing = await upload.validate(catalog);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /apps\[0\]\.manifest.*ENOENT/);

  await mkdir(join(upload.directory, "manifests"));
  await writeFile(path, "{}");
  const invalid = await upload.validate(catalog);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /apps\[0\]\.manifest/);

  await writeFile(path, " ".repeat(1024 * 1024 + 1));
  const oversized = await upload.validate(catalog);
  assert.equal(oversized.status, 1);
  assert.match(oversized.stderr, /apps\[0\]\.manifest.*превышает 1 МиБ/);

  const manifest = JSON.parse(await readFile(new URL(`../${entry.manifest}`, import.meta.url)));
  await writeFile(path, JSON.stringify({ ...manifest, id: "anotherApp" }));
  const mismatch = await upload.validate(catalog);
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /apps\[0\]\.manifest.*anotherApp.*prostoNotes/);
});
