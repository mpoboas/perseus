// Builds the credential helper and copies it where Tauri's `externalBin` expects it:
//
//   src-tauri/binaries/perseus-credential-helper-<target-triple>[.exe]
//
// Tauri then ships it next to the main executable (the app looks for it there) and, in
// development, copies it beside the debug build. Run automatically by beforeDevCommand and
// beforeBuildCommand; run it by hand once before `cargo test` on a fresh checkout.
//
//   node scripts/prepare-helper.mjs [debug|release]
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const profile = process.argv[2] === "release" ? "release" : "debug";
const host = /host: (\S+)/.exec(execFileSync("rustc", ["-vV"], { encoding: "utf8" }))?.[1];
if (!host) throw new Error("could not determine the Rust host target triple");
// Tauri passes the target of `tauri build --target …` to this script; a plain build is for the host.
const target = process.env.TAURI_ENV_TARGET_TRIPLE || host;
const exe = target.includes("windows") ? ".exe" : "";
const programs = ["perseus-credential-helper", "perseus-askpass"];

/** Builds the helpers for one target and returns the folder they land in. */
function build(triple) {
  const cross = triple !== host;
  execFileSync(
    "cargo",
    [
      "build",
      ...(profile === "release" ? ["--release"] : []),
      ...(cross ? ["--target", triple] : []),
      ...programs.flatMap((p) => ["-p", p]),
    ],
    { stdio: "inherit" },
  );
  return cross ? join("target", triple, profile) : join("target", profile);
}

mkdirSync("src-tauri/binaries", { recursive: true });
if (target === "universal-apple-darwin") {
  // A universal app needs universal helpers: both architectures joined into one file.
  // Tauri also builds each architecture on its own first, and each of those wants its own copy.
  const arches = ["aarch64-apple-darwin", "x86_64-apple-darwin"];
  const dirs = arches.map(build);
  for (const program of programs) {
    arches.forEach((arch, i) => copyFileSync(join(dirs[i], program), join("src-tauri", "binaries", `${program}-${arch}`)));
    const out = join("src-tauri", "binaries", `${program}-${target}`);
    execFileSync("lipo", ["-create", "-output", out, ...dirs.map((d) => join(d, program))], { stdio: "inherit" });
    console.log(`prepared ${out} (${profile}, universal)`);
  }
} else {
  const dir = build(target);
  for (const program of programs) {
    const out = join("src-tauri", "binaries", `${program}-${target}${exe}`);
    copyFileSync(join(dir, `${program}${exe}`), out);
    console.log(`prepared ${out} (${profile})`);
  }
}
