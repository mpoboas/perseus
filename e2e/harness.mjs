// Shared helpers for the end-to-end tests: build a fixture repository, start the production
// executable with an isolated app-data directory, and attach Playwright to its WebView2 over
// the DevTools protocol. Nothing here touches the user's real profiles or recents.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach } from "node:test";
import { chromium } from "playwright-core";

export const EXE = process.env.PERSEUS_EXE ?? resolve("target/release/perseus.exe");

// One global Git configuration for the fixtures and the app alike, so the tests do not depend on
// the machine's: a CI runner has no identity (every commit the app made failed there) and turns
// on core.autocrlf, while a developer's own settings could change what the app shows. The empty
// credential.helper drops the ones the system set up: Git for Windows brings Git Credential Manager,
// which git would ask before Perseus and which has kept a fetch waiting on CI.
const GLOBAL_GITCONFIG = join(mkdtempSync(join(tmpdir(), "perseus-e2e-git-")), "gitconfig");
writeFileSync(
  GLOBAL_GITCONFIG,
  [
    "[user]",
    "\tname = E2E",
    "\temail = e2e@example.com",
    "[commit]",
    "\tgpgsign = false",
    "[tag]",
    "\tgpgsign = false",
    "[core]",
    "\tautocrlf = false",
    "[init]",
    "\tdefaultBranch = main",
    "[credential]",
    "\thelper =",
    "",
  ].join("\n"),
);
process.env.GIT_CONFIG_GLOBAL = GLOBAL_GITCONFIG;

// A picture of the app after every test, so a failure on CI can be seen and not only guessed at.
// CI uploads the folder when the job fails.
const SHOTS = resolve(process.env.E2E_SCREENSHOTS ?? "e2e-screenshots");
let currentPage = null;
afterEach(async (t) => {
  if (!currentPage || currentPage.isClosed()) return;
  mkdirSync(SHOTS, { recursive: true });
  const name = `${t.fullName ?? t.name}`.replace(/[^\w.-]+/g, "_").slice(0, 150);
  await currentPage.screenshot({ path: join(SHOTS, `${name}.png`), timeout: 5000 }).catch(() => undefined);
  // A diff left open by a failed test covers the graph, and every later test would fail with it.
  const close = currentPage.getByRole("button", { name: "Close diff" });
  if (await close.isVisible().catch(() => false)) await close.click().catch(() => undefined);
});

export function git(cwd, ...args) {
  return execFileSync(
    "git",
    ["-c", "user.name=E2E", "-c", "user.email=e2e@example.com", "-c", "commit.gpgsign=false", ...args],
    { cwd, encoding: "utf8" },
  );
}

/** main: a, b, merge of topic (t1); a tag. */
export function makeFixture(root) {
  const dir = join(root, "fixture");
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q", "-b", "main");
  const commit = (name, body = name) => {
    writeFileSync(join(dir, `${name}.txt`), `${body}\n`);
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", `Add ${name}`);
  };
  commit("a");
  git(dir, "switch", "-q", "-c", "topic");
  commit("t1");
  git(dir, "switch", "-q", "main");
  commit("b");
  git(dir, "merge", "-q", "--no-ff", "-m", "Merge topic", "topic");
  git(dir, "tag", "v1");
  return dir;
}

export function scratchDir(prefix) {
  return mkdtempSync(join(tmpdir(), prefix));
}

/**
 * Starts the app and returns `{ page, root, appdata, consoleErrors, stop }`. `args` are command-line
 * arguments (a `perseus-app://` link), `profiles` the contents of profiles.json to start with and `env`
 * more environment variables for the app.
 */
export async function launch({ recents = [], port = 9444, args = [], profiles = null, env: extraEnv = {} } = {}) {
  const root = scratchDir("perseus-e2e-");
  const appdata = join(root, "appdata");
  mkdirSync(join(appdata, "dev.perseus.app"), { recursive: true });
  writeFileSync(
    join(appdata, "dev.perseus.app", "recents.json"),
    JSON.stringify(recents.map((r) => ({ ...r, last_opened: Math.floor(Date.now() / 1000) }))),
  );

  // Without this the first launch fills the screen, and the tests count on the configured size.
  writeFileSync(
    join(appdata, "dev.perseus.app", "window.json"),
    JSON.stringify({ normal: { x: 0, y: 0, width: 1280, height: 800 }, maximized: false, fullscreen: false }),
  );

  if (profiles) writeFileSync(join(appdata, "dev.perseus.app", "profiles.json"), JSON.stringify(profiles));

  const child = spawn(EXE, args, {
    env: {
      ...process.env,
      PERSEUS_DATA_DIR: join(appdata, "dev.perseus.app"),
      // Its own browser profile too: panel sizes and collapsed sections must not leak in from real use.
      WEBVIEW2_USER_DATA_FOLDER: join(root, "webview"),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
      ...extraEnv,
    },
    // No pipes: WebView2's processes inherit them and outlive the app, and an open pipe keeps
    // the test process alive after the last test (a CI run once waited six hours on one).
    stdio: "ignore",
  });
  let exit = null;
  child.on("exit", (code, signal) => (exit = signal ?? code));
  child.on("error", (e) => (exit = e.message));

  // The first launch on a fresh CI machine starts WebView2 cold, which once took longer than the
  // 20 s this used to wait. An app that has exited is not waited for.
  const deadline = Date.now() + 90_000;
  let browser;
  while (!browser && exit === null && Date.now() < deadline) {
    try {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 15_000 });
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  if (!browser) {
    // Before the kill: whether WebView2 started at all, and with which arguments.
    let processes = "";
    if (process.platform === "win32") {
      try {
        processes = execFileSync(
          "powershell",
          [
            "-NoProfile",
            "-Command",
            "Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'perseus|msedgewebview2' } | " +
              "Format-List ProcessId,ParentProcessId,Name,CommandLine | Out-String -Width 4000",
          ],
          { encoding: "utf8" },
        ).slice(0, 6000);
      } catch (e) {
        processes = `(could not list: ${e.message})`;
      }
    }
    killTree(child);
    const crashLog = join(appdata, "dev.perseus.app", "perseus.log");
    const details = [
      `exe: ${EXE}`,
      `exit: ${exit ?? "still running"}`,
      processes && `processes:\n${processes}`,
      existsSync(crashLog) && `crash log:\n${readFileSync(crashLog, "utf8").slice(-4000)}`,
    ].filter(Boolean);
    throw new Error(`could not attach to the app's WebView2\n${details.join("\n")}`);
  }
  let page;
  while (!page && exit === null && Date.now() < deadline) {
    page = browser
      .contexts()
      .flatMap((c) => c.pages())
      .find((p) => p.url().includes("tauri.localhost"));
    if (!page) await new Promise((r) => setTimeout(r, 200));
  }
  if (!page) throw new Error("the app window did not appear");

  // The window's configured size, whatever the screen: CI's is 1024×768, which squeezes the
  // layout (controls the tests use end up clipped) in a way no one sees on a real machine.
  await page.setViewportSize({ width: 1280, height: 800 });
  currentPage = page;
  const consoleErrors = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));

  return {
    page,
    root,
    appdata: join(appdata, "dev.perseus.app"),
    consoleErrors,
    async stop() {
      if (currentPage === page) currentPage = null;
      await browser.close().catch(() => undefined);
      killTree(child);
      // The WebView2 processes outlive the app for a moment and share one user-data folder:
      // wait until the debug port is gone before the next launch can start.
      for (let i = 0; i < 50; i++) {
        const alive = await fetch(`http://127.0.0.1:${port}/json`).then(() => true, () => false);
        if (!alive) break;
        await new Promise((r) => setTimeout(r, 200));
      }
      await new Promise((r) => setTimeout(r, 500));
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/** Kills the app and the WebView2 processes it started, which `child.kill()` alone leaves behind. */
function killTree(child) {
  if (process.platform === "win32" && child.pid) {
    try {
      execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      // Already gone.
    }
  }
  child.kill();
}

/** Waits until the graph reports uncommitted changes (the working-tree row's accessible name says how many files). */
export async function waitForChanges(page, timeout = 30000) {
  await page.locator('[aria-label^="Uncommitted changes:"]').waitFor({ state: "attached", timeout });
}

/** Selects the working-tree row at the top of the graph, which shows the staging view. */
export async function openWorkingTree(page) {
  await waitForChanges(page);
  const { x, y } = await rowPoint(page, 0);
  await page.mouse.click(x, y);
  await page.locator(".changes").waitFor();
}

/** Center of display row `i` of the graph (row 0 is the working-tree row when `wip` is set). */
export async function rowPoint(page, i) {
  const box = await page.locator(".graph-scroller").boundingBox();
  const ROW_H = 28;
  // Inside the graph whatever its width: CI's screen is 1024×768, where the graph is only about
  // 400 px wide and a fixed `+ 400` landed on the splitter beside it.
  return { x: box.x + Math.min(400, box.width * 0.7), y: box.y + i * ROW_H + ROW_H / 2 };
}
