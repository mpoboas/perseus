// Writes `latest.json`, the file installed copies of Perseus read to find an update
// (`plugins.updater.endpoints` in src-tauri/tauri.conf.json). The release workflow runs it on the
// downloaded build outputs; see docs/releasing.md.
//
//   node scripts/updater-manifest.mjs <dir> <version> <notes.md> <owner/repo> > latest.json
//
// Every updater bundle in <dir> needs its `.sig` next to it (Tauri writes one when
// TAURI_SIGNING_PRIVATE_KEY is set). The universal macOS bundle serves both Mac architectures.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** Which updater targets a bundle serves, by its file name. */
const KINDS = [
  { test: (n) => n.endsWith(".app.tar.gz"), targets: ["darwin-aarch64", "darwin-x86_64", "darwin-aarch64-app", "darwin-x86_64-app"] },
  { test: (n) => n.endsWith("-setup.exe"), targets: ["windows-x86_64", "windows-x86_64-nsis"] },
  { test: (n) => n.endsWith(".AppImage"), targets: ["linux-x86_64", "linux-x86_64-appimage"] },
  // A .deb install looks for its own entry first; without it, it would be offered the AppImage.
  { test: (n) => n.endsWith(".deb"), targets: ["linux-x86_64-deb"] },
];

/** Targets every release must serve. */
export const REQUIRED = ["darwin-aarch64", "darwin-x86_64", "windows-x86_64", "linux-x86_64"];

/**
 * @param {{ version: string, notes: string, pubDate: string, repo: string,
 *           files: { name: string, signature: string }[] }} input
 */
export function buildManifest({ version, notes, pubDate, repo, files }) {
  const platforms = {};
  for (const { name, signature } of files) {
    const kind = KINDS.find((k) => k.test(name));
    if (!kind) continue;
    const url = `https://github.com/${repo}/releases/download/v${version}/${encodeURIComponent(name)}`;
    for (const target of kind.targets) {
      if (platforms[target]) throw new Error(`two bundles for ${target}: ${name}`);
      platforms[target] = { signature: signature.trim(), url };
    }
  }
  const missing = REQUIRED.filter((t) => !platforms[t]);
  if (missing.length) throw new Error(`no signed bundle for ${missing.join(", ")}`);
  return { version, notes: notes.trim(), pub_date: pubDate, platforms };
}

/** The signed bundles in `dir`: each file that has a `<file>.sig` beside it. */
function signedFiles(dir) {
  const names = new Set(readdirSync(dir));
  return [...names]
    .filter((n) => names.has(`${n}.sig`))
    .map((name) => ({ name, signature: readFileSync(join(dir, `${name}.sig`), "utf8") }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [dir, version, notesFile, repo] = process.argv.slice(2);
  if (!dir || !version || !notesFile || !repo) {
    console.error("usage: updater-manifest.mjs <dir> <version> <notes.md> <owner/repo>");
    process.exit(2);
  }
  const manifest = buildManifest({
    version,
    notes: readFileSync(notesFile, "utf8"),
    pubDate: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    repo,
    files: signedFiles(dir),
  });
  process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`);
}
