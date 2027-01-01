// End-to-end tests for the signed-in account: browsing its repositories, cloning
// and creating a repository that is published at once. GitHub is played by a small server on
// this machine (the app only talks to it because the tests redirect it, see `test_origin` in
// account_commands.rs), and every "remote" is a bare repository in a temporary folder, so nothing
// here touches a real account.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { git, launch, makeFixture, scratchDir } from "./harness.mjs";

const bare = (root, name) => {
  const dir = join(root, `${name}.git`);
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q", "--bare", "-b", "main");
  return dir;
};

/** A GitHub that knows `acme/widgets` (private) and `tester/own`, and creates what it is asked to. */
function fakeGitHub({ widgets, created }) {
  const calls = [];
  const repo = (full, url, isPrivate) => ({
    full_name: full,
    owner: { login: full.split("/")[0] },
    name: full.split("/")[1],
    description: `${full} on the fake host`,
    private: isPrivate,
    fork: false,
    clone_url: url,
    ssh_url: "",
    html_url: `https://example.test/${full}`,
  });
  const server = http.createServer((req, res) => {
    let text = "";
    req.on("data", (c) => (text += c));
    req.on("end", () => {
      const path = new URL(req.url, "http://fake").pathname;
      const body = text ? JSON.parse(text) : null;
      calls.push({ method: req.method, path, body });
      const send = (code, value) => {
        res.writeHead(code, { "content-type": "application/json" });
        res.end(JSON.stringify(value));
      };
      const key = `${req.method} ${path}`;
      if (key === "GET /api/v3/user/repos") return send(200, [repo("acme/widgets", widgets, true), repo("tester/own", widgets, false)]);
      if (key === "GET /api/v3/repos/acme/widgets") return send(200, repo("acme/widgets", widgets, true));
      if (key === "GET /api/v3/user") return send(200, { login: "tester" });
      if (key === "GET /api/v3/user/orgs") return send(200, [{ login: "acme" }]);
      if (key === "POST /api/v3/user/repos" || key === "POST /api/v3/orgs/acme/repos") {
        if (body.name === "taken") return send(422, { message: "name already exists on this account" });
        const owner = path.includes("/orgs/") ? "acme" : "tester";
        return send(201, repo(`${owner}/${body.name}`, created, body.private));
      }
      send(404, { message: `no route for ${key}` });
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ calls, origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })),
  );
}

describe("Perseus using the signed-in account", () => {
  let app;
  let page;
  let host;
  let root;

  /** The folder the dialogs start in (the one used last, which the app keeps in its data folder). */
  const startIn = (name) => {
    const dir = join(root, name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(app.appdata, "last-folder.txt"), dir);
    return dir;
  };

  /** Runs a palette command once its entry is listed (typing and Enter alone can beat the filtering). */
  const palette = async (query, entry) => {
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox", { name: "Search commands" }).fill(query);
    await page.getByRole("option", { name: entry }).first().waitFor();
    await page.keyboard.press("Enter");
  };

  /** Closes the open dialog and waits until it has gone, so its focus hand-back cannot land on what comes next. */
  const closeDialog = async () => {
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
  };

  before(async () => {
    root = scratchDir("perseus-account-");
    const source = makeFixture(join(root, "src"));
    const widgets = bare(root, "widgets");
    git(source, "push", "-q", widgets, "main");
    host = await fakeGitHub({ widgets, created: bare(root, "created") });
    app = await launch({ port: 9456, env: { PERSEUS_TEST_HOST_ORIGIN: host.origin } });
    page = app.page;
  });

  after(async () => {
    host?.close();
    await app?.stop();
  });

  it("lists the account's repositories under their owners and filters them as you type", async () => {
    startIn("clones");
    await page.getByRole("button", { name: "Clone a repository" }).click();
    await page.getByRole("tab", { name: "GitHub.com" }).click();
    await page.getByLabel("Repository to clone").click();
    const list = page.getByRole("listbox", { name: "Repositories" });
    await list.getByRole("group", { name: "acme" }).getByRole("option", { name: /widgets/ }).waitFor();
    await list.getByRole("group", { name: "tester" }).getByRole("option", { name: /own/ }).waitFor();

    await page.getByLabel("Repository to clone").fill("own");
    await list.getByRole("option", { name: /widgets/ }).waitFor({ state: "detached" });
    await list.getByRole("option", { name: /own/ }).waitFor();
    await page.getByLabel("Repository to clone").fill("");
    await page.keyboard.press("Escape");
    await list.waitFor({ state: "detached" });
    await page.getByRole("dialog").waitFor();
  });

  it("clones a repository of the account into the chosen folder", async () => {
    await page.getByLabel("Repository to clone").click();
    await page.getByRole("option", { name: /widgets/ }).click();
    assert.equal(await page.getByLabel("Full path").getAttribute("placeholder"), "widgets", "the folder is named after it");
    await page.getByRole("button", { name: "Clone the repo" }).click();
    await page.locator(".repo-tab", { hasText: "widgets" }).waitFor({ timeout: 30000 });
    const clone = join(root, "clones", "widgets");
    assert.ok(existsSync(join(clone, "a.txt")), "the files are there");
    assert.equal(git(clone, "remote").trim(), "origin", "a plain clone has just origin");
  });

  it("clones into a folder with another name", async () => {
    startIn("again");
    await page.getByRole("button", { name: "Switch repository" }).click();
    await page.getByRole("button", { name: "Clone a repository…" }).click();
    await page.getByRole("tab", { name: "GitHub.com" }).click();
    await page.getByLabel("Repository to clone").fill("widg");
    await page.keyboard.press("Enter");
    await page.getByLabel("Full path").fill("my copy");
    await page.getByRole("button", { name: "Clone the repo" }).click();
    await page.locator(".repo-tab", { hasText: "my copy" }).waitFor({ timeout: 30000 });
    assert.ok(existsSync(join(root, "again", "my copy", "a.txt")), "the files are in the folder named");
  });

  it("creates a local repository with a README", async () => {
    const parent = startIn("created-here");
    await palette("create a new repository", /Create a new repository/);
    await page.getByLabel("Name", { exact: true }).fill("notes");
    await page.getByLabel("Description (optional)").fill("Things to remember");
    await page.getByRole("button", { name: "Create the repository" }).click();
    await page.locator(".repo-tab", { hasText: "notes" }).waitFor({ timeout: 30000 });

    const dir = join(parent, "notes");
    assert.equal(git(dir, "log", "--format=%s").trim(), "Initial commit");
    assert.match(readFileSync(join(dir, "README.md"), "utf8").replace(/\r\n/g, "\n"), /^# notes\n\nThings to remember\n$/);
    assert.equal(git(dir, "remote").trim(), "", "nothing was published");
  });

  it("creates a repository in an organization and publishes its first commit", async () => {
    const parent = startIn("published");
    await palette("create a new repository", /Create a new repository/);
    await page.getByRole("tab", { name: "GitHub.com" }).click();
    await page.getByLabel("Owner").selectOption("acme");
    await page.getByLabel("Name", { exact: true }).fill("shipped");
    await page.getByRole("button", { name: "Create and publish to GitHub.com" }).click();
    await page.getByText("Published shipped").waitFor({ timeout: 30000 });

    const creates = host.calls.filter((c) => c.method === "POST" && c.path === "/api/v3/orgs/acme/repos");
    assert.equal(creates.length, 1, "created in the organization");
    assert.deepEqual(creates[0].body, { name: "shipped", description: "", private: true, auto_init: false });

    const dir = join(parent, "shipped");
    assert.equal(git(dir, "remote", "get-url", "origin").trim(), join(root, "created.git"));
    assert.equal(git(dir, "rev-parse", "--abbrev-ref", "main@{upstream}").trim(), "origin/main");
    assert.equal(git(join(root, "created.git"), "log", "--format=%s", "main").trim(), "Initial commit", "the first commit is on the host");
  });

  it("keeps the repository and says so when the host refuses to create it", async () => {
    const parent = startIn("refused");
    await palette("create a new repository", /Create a new repository/);
    await page.getByRole("tab", { name: "GitHub.com" }).click();
    await page.getByLabel("Name", { exact: true }).fill("taken");
    await page.getByRole("button", { name: "Create and publish to GitHub.com" }).click();
    await page.getByText("Created taken, with a problem").waitFor({ timeout: 30000 });
    await page.getByText(/name already exists on this account/).waitFor();
    assert.ok(existsSync(join(parent, "taken", ".git")), "the local repository is there and open");
    await page.locator(".repo-tab", { hasText: "taken" }).waitFor();
  });

  it("will not publish under a name the host would refuse", async () => {
    startIn("badnames");
    await palette("create a new repository", /Create a new repository/);
    await page.getByRole("tab", { name: "GitHub.com" }).click();
    await page.getByLabel("Name", { exact: true }).fill("my project");
    await page.getByText(/no spaces/).waitFor();
    assert.equal(await page.getByRole("button", { name: "Create and publish to GitHub.com" }).isDisabled(), true);
    await page.getByRole("tab", { name: "Local only" }).click();
    assert.equal(await page.getByRole("button", { name: "Create the repository" }).isDisabled(), false, "a local folder may have a space");
    await closeDialog();
  });
});
