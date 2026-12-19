// Smoke check: `node check.mjs`. Fails if the manifest points at a missing file,
// a script has a syntax error, or popup.js asks for an element id popup.html lacks.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const scripts = [manifest.background.service_worker, ...manifest.content_scripts.flatMap((c) => c.js), "popup/popup.js"];
const files = [...scripts, manifest.action.default_popup, ...Object.values(manifest.icons)];

for (const f of files) assert(existsSync(f), `missing file: ${f}`);
for (const f of scripts) execFileSync(process.execPath, ["--check", f]);

const html = readFileSync("popup/popup.html", "utf8");
for (const [, id] of readFileSync("popup/popup.js", "utf8").matchAll(/\$\("([\w-]+)"\)/g)) {
  assert(html.includes(`id="${id}"`), `popup.html has no #${id}`);
}
assert(!/https?:\/\//.test(html.replace(/xmlns="[^"]*"/g, "")), "popup.html loads a remote resource");

console.log("ok");
