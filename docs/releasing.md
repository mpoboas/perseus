# Releasing Perseus

What can be done from the repository is automated in `.github/workflows/ci.yml`. The steps that
need the owner's accounts, money or keys are listed separately so nothing is mistaken for done.

## What CI already does

- `security`: `cargo deny` and `pnpm audit` on every push and weekly.
- `check` (Windows, macOS, Linux): `pnpm build`, Vitest, `cargo fmt`, `clippy -D warnings`, `cargo test`.
- `windows-build`: unsigned NSIS installer, then the end-to-end tests (`pnpm e2e`) against the
  production executable; the installer is uploaded as an artifact. The NSIS installer registers the
  `perseus-app://` address for the installing user (from `plugins.deep-link` in `tauri.conf.json`). Nobody has
  yet run an installer built here to confirm that, so check *Settings → General → Links* and opening a link
  after the first install.
- `other-bundles`: `.dmg` (macOS, ad-hoc signed) and `.AppImage` / `.deb` (Linux) as artifacts. A green job
  means "it builds", not "it was run". Locally, `pnpm tauri build` on a Mac makes `Perseus.app` and the `.dmg`
  (`src-tauri/tauri.macos.conf.json` sets the targets, the icon, the minimum system version, 12, and the ad-hoc
  signature); the `.app` was launched and opened its window, the `.dmg` was built but not opened on a clean Mac.
  The Linux bundles have not been run.

## Publishing a release

`.github/workflows/release.yml` runs when a tag `vX.Y.Z` is pushed. It checks that the tag matches
the version in `package.json`, `tauri.conf.json` and `src-tauri/Cargo.toml` and that `CHANGELOG.md`
has a section for it, builds the Windows installer (`.exe`), a universal macOS disk image (Apple
silicon and Intel) and the Linux `.AppImage` / `.deb`, and publishes them as a GitHub release whose
notes are that CHANGELOG section plus the download and first-launch instructions. The OAuth client
IDs come from the repository variables `PERSEUS_GITHUB_CLIENT_ID` and `PERSEUS_GITLAB_CLIENT_ID`
(*Settings → Secrets and variables → Actions → Variables*); without them the app offers only a token.

### Automatic updates

Installed copies (0.2.0 and later) update themselves through Tauri's updater
(`tauri-plugin-updater`). Shortly after start-up and every six hours, unless turned off in
*Settings → General → Updates*, the app fetches
`https://github.com/mpoboas/perseus/releases/latest/download/latest.json` (`plugins.updater` in
`tauri.conf.json`). When the version there is newer it shows "Perseus X.Y.Z is available — Restart to
update"; that button downloads the bundle, checks its signature against `plugins.updater.pubkey`,
installs it and relaunches. *Check for updates* is also in the command palette and in Settings. The
check and install run in Rust (`check_update` / `install_update`), so the isolation allowlist still
lets through app commands only.

The release workflow makes this work:

- The build job passes `--config src-tauri/tauri.release.conf.json`, which turns on
  `bundle.createUpdaterArtifacts`, and signs the updater bundles with the repository secrets
  `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. It is not on in
  `tauri.conf.json` itself, so CI and local builds need no key.
- It uploads each bundle with its `.sig`: `Perseus_X.Y.Z_x64-setup.exe` (Windows), the universal
  `Perseus.app.tar.gz` (renamed `Perseus_X.Y.Z_universal.app.tar.gz`, serving both Mac architectures),
  the `.AppImage`, and the `.deb` when it is signed.
- The publish job runs `scripts/updater-manifest.mjs`, which writes `latest.json` (version, the
  CHANGELOG section as notes, `pub_date`, and a URL and signature for `darwin-aarch64`,
  `darwin-x86_64`, `windows-x86_64` and `linux-x86_64`, plus the installer-specific keys) and fails if
  one of those four has no signed bundle. `latest.json` is attached to the release, so
  `releases/latest/download/latest.json` always points at the newest one.

The updater key pair was made with `pnpm tauri signer generate`. The private key and its password
live outside the repository (with the owner, backed up) and in the two secrets above; the public key
is in `tauri.conf.json`. **Losing the private key means existing installs can never update again**:
a new key needs a new public key in the app, which users would have to install by hand. Draft or
pre-release GitHub releases are not "latest", so they are not offered to anyone.

To try an update end to end: install the previous release, bump the version, add its CHANGELOG
section, merge, tag and push; within a few seconds of starting, the old install should offer the new
version (or use *Check for updates*).

For a universal macOS build locally: `rustup target add x86_64-apple-darwin`, then
`pnpm tauri build --target universal-apple-darwin --bundles dmg`. `scripts/prepare-helper.mjs`
builds the helpers for both architectures and joins them with `lipo`.

## Release checklist

1. All CI jobs green on `main`.
2. Bump the version in `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` (and the
   crates that carry one) to the same number.
3. Write the version's section of `CHANGELOG.md` from `git log <last-tag>..HEAD --format=%s`; it
   becomes the release notes. Commit subjects are the detailed changelog, one line each.
4. Download the three artifacts and run them on clean machines: install, open a repository, fetch,
   commit, push over HTTPS and SSH, uninstall.
5. Tag `vX.Y.Z` and push the tag: the release workflow builds and publishes everything.

## Owner-only items (not done)

| Item | Why it is blocked |
|---|---|
| **Windows code signing** (Authenticode certificate or Azure Trusted Signing) | Needs a paid identity; unsigned installers trigger SmartScreen |
| **macOS signing and notarization** | Needs an Apple Developer account (Developer ID certificate, app-specific password or API key) |
| **Publishing the repository** | The `birth` branch is local; where and when to publish (public or private first) is the owner's call |
| **Name and branding check** | Bundle identifier `dev.perseus.app` is a placeholder; trademark and domain were not checked |
| **Hands-on macOS and Linux verification** | macOS: built, tests pass, release app launched; installing from the `.dmg` on a clean machine, the Keychain prompts, opening a link, and a long session are still to be done. Linux needs the hardware: keychain backends (Secret Service may be missing), WebKit canvas rendering and HiDPI are unverified |
| **Screen-reader pass** | The audit in `docs/accessibility.md` is done (contrast, keyboard, names, a list for the graph); it needs a person with VoiceOver / NVDA |
| **More translation** | The catalogue and Portuguese exist for the first screens (`docs/localisation.md`); the dialogs are still English |

## Opening an unsigned macOS build

Until the app is signed with a Developer ID and notarized, macOS shows "cannot be opened because the developer
cannot be verified". Right-click `Perseus.app` → Open → Open, once. Say so in the release notes.

## Signing secrets

When certificates exist, store them only as GitHub Actions secrets (never in the repository) and
sign in the release job, not in the per-push builds. The updater private key is already
stored that way (see *Automatic updates*); keep the owner's backup current.
