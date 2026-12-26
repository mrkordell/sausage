# ADR 0104: Releases, Versioning, and Toolchain Installation

- **Date:** 2026-12-26
- **Status:** Proposed
- **Builds on:** [ADR 0004](0004-consumer-dependencies-and-sync.md), [ADR 0008](0008-build-run-dev.md), [ADR 0034](0034-windows-as-built.md), [ADR 0053](0053-scripts-in-bun.md), [ADR 0054](0054-compatibility-matrix.md), [ADR 0074](0074-core-and-optional-modules.md)
- **Extends:** [ADR 0004](0004-consumer-dependencies-and-sync.md), [ADR 0008](0008-build-run-dev.md)

## Open questions

1. **Publishing `sausage.precogg.com` release files (`stable.json`, `install.sh`, `install.ps1`):** Publish them automatically from `.github/workflows/release.yml` (e.g., Cloudflare Pages / R2 or GitHub Pages behind `sausage.precogg.com`), or upload `stable.json` manually per release? *(Recommended: automate publishing from `release.yml` so GitHub Releases and `sausage.precogg.com/release/stable.json` never drift.)*
2. **Optional native libraries in release archives (`voice` / `libopus`):** Bundle `libopus` (~1 MB) inside every platform's release archive so `packages/voice_native` ([ADR 0075](0075-voice-comms.md)) works out of the box without CMake/C++, or ship it as a separate downloadable component? *(Recommended: bundle `libopus` in the release archive; ~1 MB is negligible next to SDL3 and Jolt and prevents split-download mismatches, while `dxc` stays opt-in via `tools/get_dxc.ts`.)*
3. **Linux `glibc` baseline for official `linux-x86_64` releases:** Build official Linux releases on `ubuntu-22.04` (`glibc 2.35`) or in a Debian 11 / `glibc 2.31` container (closer to Blood's `glibc 2.27+` floor)? *(Recommended: build on `ubuntu-22.04` initially for simplicity on GitHub-hosted runners, document the `glibc` floor in `README.md` and `UPGRADE.md`, and lower it to a `glibc 2.31` container if users hit older distros.)*
4. **Shell profile edits in `install.sh`:** Print `export PATH="$HOME/.sausage/bin:$PATH"` without touching shell dotfiles (matching Blood's `README.md`), or edit `~/.bashrc`/`~/.zshrc` by default? *(Recommended: print the `export PATH` line without editing dotfiles by default, with an opt-in `--modify-path` flag.)*

## Context

### Current state in Sausage

Today Sausage can only be used from a local source checkout:

- **No engine version or `--version` flag:** All 51 `packages/*/package.blood` files carry placeholder `version: "0.1.0"`, there are no Git tags or release workflows, and [packages/cli/src/main.blood](../../packages/cli/src/main.blood) has no `--version` / `-V` flag.
- **Checkout-only engine discovery:** [packages/cli/src/project.blood](../../packages/cli/src/project.blood) accepts only `[engine] path = "..."` in `sausage.toml`. [packages/cli/src/sync.blood](../../packages/cli/src/sync.blood) (`resolve_engine_root`) checks `--engine`, `$SAUSAGE_HOME`, and `[engine] path`, failing with `sync.no_engine_source` otherwise — so even `sausage new hello` fails unless pointed at a checkout.
- **Native build toolchain required on every machine:** Every user must install Bun, CMake, Ninja, and a C/C++ compiler and run `bun tools/build_deps.ts` ([tools/build_deps.ts](../../tools/build_deps.ts)) to compile SDL3, JoltPhysics, ENet, libsodium, and (with `--with voice`) libopus.
- **Exact engine-root footprint today:** Auditing every read from `engine_root` in `packages/cli/src/` ([sync.blood](../../packages/cli/src/sync.blood), [closure.blood](../../packages/cli/src/closure.blood), [scaffold.blood](../../packages/cli/src/scaffold.blood), [assets.blood](../../packages/cli/src/assets.blood), [licenses.blood](../../packages/cli/src/licenses.blood), [build.blood](../../packages/cli/src/build.blood)) shows `sausage` needs only five things from an engine root:
  1. `workspace.blood` (read by `pin_of` for the required Blood `toolchain` version) and `package.lock` (copied by `seed_package_lock` into new games).
  2. `packages/<name>/` (all engine packages except `cli` and `cook`, minus `*_tests.blood`), plus `packages/core/licenses/`.
  3. `packages/cli/templates/game/` (copied by `sausage new`).
  4. `shaders/` (built-in WGSL shaders read by `cook_setup`).
  5. Prebuilt static native libraries, C headers, and third-party license texts for Ring 2 packages (`sdl3`, `audio`, `jolt`, `net`, `voice_native`). Currently `libSDL3.a` (~11 MB) is duplicated 3× across `packages/{sdl3,audio,voice_native}/vendor/lib/` (~48 MB total across all 5 packages vs. ~26 MB deduplicated).
- **Ring 1 constraint on `packages/cli`:** `packages/cli` is Ring 1 (zero `allow_ffi`). Blood `0.0.24` provides `std.sys.Process.self_path()`, `std.sys.Fs.lock()`, `std.sys.Fs.symlink()`, `std.sys.AtomicFile`, `std.sys.Stdio.is_tty()`, `std.sys.run_raw_inherit()`, and `std.crypto.Sha256` inside Ring 1, while Blood's own `UPGRADE.md` explicitly warns that Blood's `pkg/tls` / `pkg/http/tls` are unaudited and not for production.

### External precedent & developer pain points

- **Blood ([github.com/anomalyco/blood](https://github.com/anomalyco/blood)):** Installs to `~/.blood/` on POSIX (`default -> toolchains/vX.Y.Z`, `bin/blood -> ../default/blood`, `toolchains/vX.Y.Z/`, `.default.lock`, `.install-X.Y.Z.lock`, `.archive-sha256`, `.source-repo`, `share/migrations/{UPGRADE.md,api-diff.txt}`, `share/skill/`) and `%LOCALAPPDATA%\Programs\Blood\` on Windows; caches live in `~/.cache/blood/`. Instead of a separate proxy binary, `blood` self-dispatches to the version pinned by `workspace.blood` (`toolchain: "X.Y.Z"`), prompting interactively if missing and refusing in CI/agents unless `BLOOD_TOOLCHAIN_AUTO=1`. `blood update` is strictly on-demand, fetches a `stable.json` manifest (sending only `User-Agent` and `If-None-Match`), downloads from GitHub Releases, and requires both SHA-256 digests to match. Its README uses `curl -fsSLO ... && sh install.sh` rather than `curl | sh`.
  - *Sausage adopts:* Blood's directory structure, command grammar (`toolchain install|list|default|use`, `update --check --offline`), env-var conventions, self-dispatching binary, on-demand updates, dual SHA-256 verification, and `share/{migrations,skill}/` layout — under Sausage's **own** root (`~/.sausage/`), never squatting inside `~/.blood/`.
- **Go `GOTOOLCHAIN=auto` ([go.dev/doc/toolchain](https://go.dev/doc/toolchain)):** Developers widely complained about Go 1.21+ silently downloading toolchains during builds in air-gapped CI, proxy/checksum conflicts, and surprise version bumps from transitive deps.
  - *Sausage rejects:* silent auto-downloads in non-interactive runs; follows Blood's prompt-in-TTY / refuse-in-CI rule unless `SAUSAGE_TOOLCHAIN_AUTO=1`.
- **Rustup ([rust-lang.github.io/rustup](https://rust-lang.github.io/rustup/)):** Proven per-project pinning and atomic installs. On Windows, standard user accounts cannot create symlinks unless Developer Mode is enabled, so `rustup` falls back gracefully instead of failing.
  - *Sausage adopts:* zero symlink requirement on Windows (`default.txt` + copied/rename-aside `bin\sausage.exe` + self-dispatch), giving Windows full `toolchain install|default|use` support without Developer Mode.
- **Godot ([docs.godotengine.org](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html)):** Third-party version managers (`fgvm`/`gdvm`, `GodotEnv`) routinely trip over Godot splitting the editor binary from separately downloaded export templates, causing headless CI failures and version mismatches.
  - *Sausage rejects:* split host-build downloads. Each Sausage release archive is self-contained for building, running, testing, and shipping games on its host platform.
- **Unity Hub → standalone Unity CLI ([docs.unity3d.com/hub/manual/HubCLI.html](https://docs.unity3d.com/hub/manual/HubCLI.html)):** Developers hated headless desktop-Hub hacks, mandatory logins, background auto-updates breaking CI runners, and undocumented `glibc` floors; Unity eventually had to ship a standalone native CLI with JSON output and predictable exit codes.
  - *Sausage adopts:* standalone CLI, zero login, zero background updates, `--json` and deterministic exit codes everywhere, explicit OS/`glibc` floor.
- **macOS Gatekeeper & Notarization ([developer.apple.com](https://developer.apple.com/documentation/security/notarizing_macos_software_before_distribution)):** `curl`-downloaded archives do not carry `com.apple.quarantine` and run unsigned, whereas browser-downloaded archives are blocked until Developer ID signed (`--options runtime`) and notarized (`xcrun notarytool`).
  - *Thin evidence:* macOS builds are not yet proven in [compat/checks.toml](../../compat/checks.toml); this ADR designs macOS archive naming and install paths to match Linux/Blood, and defers Apple signing/notarization until `macos-arm64` is added to the release matrix.

## Decision

### Classification & Hard Invariants (`AGENTS.md`)

- **Ring:** **Ring 1** (`packages/cli`, zero `allow_ffi`). Filesystem, locking, symlink, TTY detection, process dispatch, and SHA-256 verification use Blood's `std.sys` and `std.crypto.Sha256`. HTTPS transport and archive extraction invoke system `curl` and `tar` via `std.sys.Process` so `packages/cli` never links unaudited TLS or FFI. Release build/bump/verify scripts live in `tools/` (TypeScript on Bun, [ADR 0053](0053-scripts-in-bun.md)). Only the end-user bootstrap installers (`tools/install/install.sh` and `tools/install/install.ps1`) use POSIX `sh` and PowerShell, because users run them before Bun or Blood is installed.
- **Module tier ([ADR 0074](0074-core-and-optional-modules.md)):** **Dev / CLI** (`packages/cli` never links into a game's `app/` binary).
- **Reload tier ([ARCHITECTURE.md](../ARCHITECTURE.md)):** **Outside game hot-reload.** Changing `[engine] version` in `sausage.toml` while `sausage dev` runs requires restarting `sausage dev` (matching Blood's `hot.other_blood` rule in [ADR 0008](0008-build-run-dev.md)).
- **Hard Invariants:** Zero game-specific concepts; strict Ring 1 isolation; Postel's Law + `core.Diagnostic` with `code`/`path`/`field`/`expected`/`actual`/`did_you_mean`/`fix`; `--json` on every version/toolchain/update verb; ship builds never touch toolchain management code.

### 1. Versioning & Blood Coupling

- **Pre-1.0 SemVer starting at `0.0.1`:** No backward-compatibility guarantee before `1.0.0` (matching Blood's `0.0.x` cadence).
- **Tag vs. manifest spelling:** Git tags are `vX.Y.Z` (e.g. `v0.0.1`). Manifests (`sausage.toml`, `package.blood`, `stable.json`, `sausage.lock`, `.sausage-version`) store bare `X.Y.Z` without `v`. CLI commands (`sausage toolchain install|default|use`) accept `vX.Y.Z` shorthand and normalize to `X.Y.Z` (Postel's Law); `sausage.toml` rejects a leading `v` with a structured `core.Diagnostic` fix hint (`version = "0.0.1"`), matching Blood's `workspace.blood` rule.
- **One lockstep version:** A root `VERSION` file is the single source of truth. `bun tools/release.ts bump X.Y.Z` updates `VERSION`, `packages/cli/src/version.blood` (`ENGINE_VERSION` and `BLOOD_TOOLCHAIN`), and `version: "X.Y.Z"` in every `packages/*/package.blood`. `bun tools/release.ts check` (and unit tests in `packages/cli`) fail if `VERSION`, `version.blood`, `workspace.blood`'s `toolchain`, `packages/core/licenses/blood.txt`, or any `packages/*/package.blood` disagree.
- **Coupled Blood pin:** Every Sausage release `X.Y.Z` is built against and ships the `workspace.blood` pin of one Blood version `B` (e.g. `0.0.24`). `sausage --version` / `-V` reports both:
  - Installed release binary (detected by sibling `.sausage-version`): `sausage 0.0.1 (blood 0.0.24)`
  - Local source checkout build (no `.sausage-version`): `sausage 0.0.1-dev (blood 0.0.24)`
  - With `--json`: `{"ok":true,"version":"0.0.1","dev":false,"blood_toolchain":"0.0.24","target":"linux-x86_64","toolchain_root":"..."}`.

### 2. Directory Layout (Own Root, Blood-Identical Structure)

Sausage owns **`~/.sausage/`** on POSIX (`%LOCALAPPDATA%\Programs\Sausage\` on Windows), overridable by **`SAUSAGE_DIR`**. Sausage **never** writes into `~/.blood/` or `~/.blood/bin/` (upstream owns `~/.blood/` and tightens layout/permission checks across releases).

Caches (temporary downloads, `stable.json` ETag) live in **`~/.cache/sausage/`** (respecting `$XDG_CACHE_HOME/sausage`) on POSIX and **`%LOCALAPPDATA%\sausage\cache\`** on Windows, created mode `0700` on POSIX (refused with a `chmod go-w` fix hint if group/world-writable, matching Blood `0.0.23`).

```text
POSIX: ~/.sausage/                           Windows: %LOCALAPPDATA%\Programs\Sausage\
├── default -> toolchains/v0.0.1             ├── default.txt          ("0.0.1")
├── .default.lock                            ├── .default.lock
├── bin/                                     ├── bin\
│   └── sausage -> ../default/sausage        │   └── sausage.exe      (self-dispatching copy)
└── toolchains/                              └── toolchains\
    ├── .install-0.0.1.lock                      ├── .install-0.0.1.lock
    └── v0.0.1/                                  └── v0.0.1\
        ├── sausage                                  ├── sausage.exe
        ├── .sausage-version  ("0.0.1")              ├── .sausage-version
        ├── .archive-sha256   (mode 0600)            ├── .archive-sha256
        ├── .source-repo      ("precogg/sausage")    ├── .source-repo
        ├── workspace.blood   (Blood toolchain pin)  ├── workspace.blood
        ├── package.lock                             ├── package.lock
        ├── LICENSE                                  ├── LICENSE
        ├── THIRD-PARTY-NOTICES.md                   ├── THIRD-PARTY-NOTICES.md
        ├── packages/         (Ring 0/1/2 + cli/templates/game + core/licenses; no *_tests.blood)
        ├── vendor/           (deduplicated lib/, include/, licenses/, packages.json)
        ├── shaders/          (built-in WGSL shaders)
        └── share/
            ├── migrations/
            │   └── UPGRADE.md
            └── skill/        (SKILL.md, .version, guide exports)
```

**Deduplicated `vendor/` inside release archives:** Instead of duplicating `libSDL3.a` (~11 MB) across `sdl3`, `audio`, and `voice_native` or embedding symlinks/hardlinks inside archives (which break stock Windows extraction), `tools/release.ts` stores each native static archive, header tree, and license file **once** under `<toolchain>/vendor/{lib,include,licenses}/` and writes `<toolchain>/vendor/packages.json` mapping each Ring 2 package to its exact files (generated directly from the staged `packages/*/vendor/` trees). In [packages/cli/src/sync.blood](../../packages/cli/src/sync.blood), `link_vendor` uses `<engine_root>/packages/<name>/vendor/` when present (local checkouts, unchanged) and falls back to `<engine_root>/vendor/packages.json` (installed toolchains), symlinking each file on POSIX or copying on Windows into `.sausage/packages/<name>/vendor/`. Existing license checks ([licenses.blood](../../packages/cli/src/licenses.blood)) and archive checks ([build.blood](../../packages/cli/src/build.blood)) work unchanged.

### 3. Project Manifest (`sausage.toml`), Lockfile (`sausage.lock`), and `sausage new`

Extend `[engine]` in [packages/cli/src/project.blood](../../packages/cli/src/project.blood) to accept either `version` or `path`:

```toml
# Standard game repo (pinned release):
[engine]
version = "0.0.1"

# Local engine co-development / in-repo games (e.g. games/ragball, examples/*):
[engine]
path = "../sausage"
```

- **Mutually exclusive:** Setting both `version` and `path` fails with `project.engine_both` (`fix`: keep one; use `--engine <path>` or `SAUSAGE_HOME` for temporary local overrides).
- **Unpinned project:** Omitting `[engine]` (or both keys) uses the machine's default installed toolchain and emits a `sync.unpinned_engine` warning during `sausage sync` (parallel to `sync.other_toolchain` for Blood).
- **`sausage new <dir>` ([scaffold.blood](../../packages/cli/src/scaffold.blood)):**
  - When invoked from an **installed toolchain** (with no `--engine` and no `SAUSAGE_HOME`): writes `[engine] version = "<ENGINE_VERSION>"` in `sausage.toml` and `toolchain: "<BLOOD_TOOLCHAIN>"` in `workspace.blood`.
  - When invoked with `--engine <path>`, `SAUSAGE_HOME`, or from a **source checkout** (`build/sausage`): writes `[engine] path = "<relative-or-abs-path>"` as today, preserving `examples/dev_proof` and monorepo workflows.
- **`sausage.lock`:** Continues recording `packages = [...]` and adds `engine_version = "0.0.1"` (when synced from a release toolchain) and `blood_toolchain = "0.0.24"`, remaining readable by older lockfile parsers.

### 4. Self-Dispatching Version Resolution & Overrides

Before dispatching to verb handlers, `sausage` resolves which binary and `engine_root` should run:

- **Non-dispatching management verbs:** `sausage toolchain ...` and `sausage update ...` always execute in the invoked binary — they **never** dispatch to a project's pinned version and therefore never fail just because the current directory's `sausage.toml` pins an uninstalled release. (On Windows, `bin\sausage.exe` is itself the full CLI binary, so management verbs work directly there too.)
- **Precedence for all other verbs** (`new`, `sync`, `check`, `test`, `build`, `run`, `dev`, `editor`, `cook`, `edit`, `pack`, `dvr`, `tape`, `loop`, `look`, `ask`, `request`, `pad`, `host`, `x`, `guide`, `doctor`, `--version` / `-V`):
  1. **Explicit local checkout (`--engine <path>` or `SAUSAGE_HOME=<path>`):** No version dispatch; `engine_root` is that path.
  2. **`SAUSAGE_TOOLCHAIN=local`:** Disables pinning; runs in the invoked binary, using `[engine] path` if set, else the binary's own toolchain/checkout root.
  3. **`SAUSAGE_TOOLCHAIN=<X.Y.Z>`:** Dispatches to `<SAUSAGE_DIR>/toolchains/v<X.Y.Z>/sausage[.exe]`.
  4. **Nearest `sausage.toml`** (walking up from cwd to filesystem root):
     - `[engine] path`: no version dispatch; `engine_root` is resolved relative to that `sausage.toml`'s directory.
     - `[engine] version = "X.Y.Z"`: dispatches to `<SAUSAGE_DIR>/toolchains/v<X.Y.Z>/sausage[.exe]`.
  5. **Default:** If running inside an installed toolchain (`dirname(resolve(self_path()))` has `.sausage-version`), use that toolchain as `engine_root`. If invoked from Windows `<SAUSAGE_DIR>\bin\sausage.exe`, read `default.txt` and dispatch to `<SAUSAGE_DIR>\toolchains\v<default>\sausage.exe`. If invoked from a source checkout (e.g. `<repo>/build/sausage`), use `<repo>` as `engine_root`.

- **Loop protection without poisoning child projects:** When `sausage` spawns a target toolchain binary via `std.sys.run_raw_inherit`, it sets `SAUSAGE_TOOLCHAIN_ACTIVE=<target_exe_canonical_path>`. On startup, a binary only skips re-dispatch when `SAUSAGE_TOOLCHAIN_ACTIVE` equals its own resolved `self_path()` (and strips `SAUSAGE_TOOLCHAIN_ACTIVE` when spawning downstream child commands like `sausage x` or `blood`). That prevents infinite self-exec loops without causing the outer-pin leak that `BLOOD_TOOLCHAIN_ACTIVE` creates for nested workspaces (see [main.blood](../../packages/cli/src/main.blood)).
- **Missing pinned version behavior (no silent CI downloads):**
  - If `SAUSAGE_OFFLINE=1`, `--offline`, or `SAUSAGE_TOOLCHAIN_AUTO=0`: fail immediately (exit `3`, code `toolchain.not_installed`) with `fix: "run 'sausage toolchain install <X.Y.Z>'"`.
  - Else if `SAUSAGE_TOOLCHAIN_AUTO=1`: install `<X.Y.Z>` automatically, then dispatch.
  - Else if both stdin (`0`) and stderr (`2`) are TTYs (`std.sys.Stdio.is_tty`): prompt on stderr (`Sausage <X.Y.Z> is required by sausage.toml. Install now? [y/N]`); install on `y`/`yes`, otherwise exit `3`.
  - Else (non-TTY: CI, coding agents, pipes): fail (exit `3`, code `toolchain.not_installed`) with `fix: "run 'sausage toolchain install <X.Y.Z>' (or set SAUSAGE_TOOLCHAIN_AUTO=1)"`.

### 5. CLI Surface (`toolchain` and `update`)

Mirrors Blood's exact verbs, flags, and exit codes:

| Command | Behavior |
|---|---|
| `sausage --version` / `-V` | Print active Sausage version and its pinned Blood version (`--json` supported). |
| `sausage toolchain install <ver>` | Download, verify, and atomically install `v<ver>` into `<SAUSAGE_DIR>/toolchains/v<ver>/`. Idempotent if already valid (`--force` to reinstall; `--offline` exits `2`). Checks whether the required Blood version is installed and prints `blood toolchain install <B>` if missing (never modifies `~/.blood/`). |
| `sausage toolchain list` | List installed versions (`*` marks active, `(default)` marks default; `--json` supported). |
| `sausage toolchain default <ver>` | Point default (`default` symlink on POSIX; `default.txt` + rename-aside `bin\sausage.exe` update on Windows) to installed `<ver>` under `.default.lock`. |
| `sausage toolchain use <ver>` | Comment-preserving edit setting `[engine] version = "<ver>"` in `sausage.toml`. Refuses if `[engine] path` is set unless `--replace-path` is passed (protects monorepo checkouts). |
| `sausage toolchain uninstall <ver>` | Remove `<SAUSAGE_DIR>/toolchains/v<ver>/` under `.install-<ver>.lock` + `.default.lock`. Refuses to remove the current default unless `--force` or another default is selected. |
| `sausage update [--check] [--offline]` | On-demand check against `SAUSAGE_RELEASE_URL` (default `https://sausage.precogg.com/release/stable.json`). `--check` exits `0` (current or newer), `1` (update available), or `2` (error / offline). Without `--check`, installs the latest stable version, updates default, prints `share/migrations/UPGRADE.md` path (and Blood upgrade command if Blood's pin changed), and **never** edits `sausage.toml`. |
| `sausage doctor` | Extended to report active Sausage version, required vs. active Blood version, and `curl`/`tar` availability (optional for offline builds, required for `toolchain install` / `update`). |

**Environment variables (exact Blood parallels):**
- `SAUSAGE_DIR`: override install root (default `~/.sausage` / `%LOCALAPPDATA%\Programs\Sausage`).
- `SAUSAGE_HOME`: override engine source checkout path (existing).
- `SAUSAGE_TOOLCHAIN`: `X.Y.Z` overrides pin; `local` disables pinning.
- `SAUSAGE_TOOLCHAIN_AUTO`: `1` allows non-interactive auto-install of a missing pin; `0` disables prompting.
- `SAUSAGE_OFFLINE`: `1` disables all network access.
- `SAUSAGE_RELEASE_URL`: override `https://sausage.precogg.com/release/stable.json`.
- `SAUSAGE_TOOLCHAIN_REPO`: override GitHub repository for release downloads (default `precogg/sausage`).

### 6. Hosting, Manifest Schema & Trust Boundary

- **Hosting:**
  - Stable release manifest: **`https://sausage.precogg.com/release/stable.json`** (and bootstrap scripts at `https://sausage.precogg.com/install.sh` and `https://sausage.precogg.com/install.ps1`; migrating later to a future domain such as `sausage.dev` is a single URL constant + HTTP 301 redirect).
  - Release archives and checksums: **GitHub Releases** on `precogg/sausage` (`vX.Y.Z` tags).
- **Archive names:** `sausage-v<X.Y.Z>-<target>.<ext>` where `<target>` is `linux-x86_64`, `windows-x86_64` (initial proven platforms), and later `macos-arm64`, `linux-arm64` as proven in [compat/checks.toml](../../compat/checks.toml); `<ext>` is `tar.gz` on POSIX and `zip` on Windows. Each GitHub Release also attaches `SHA256SUMS.txt` and `UPGRADE.md`.
- **`stable.json` schema (`schema_version: 1`):**

```json
{
  "schema_version": 1,
  "version": "0.0.1",
  "blood_toolchain": "0.0.24",
  "tag": "v0.0.1",
  "repo": "precogg/sausage",
  "released_at": "2026-12-27T00:00:00Z",
  "notes_url": "https://github.com/precogg/sausage/releases/tag/v0.0.1",
  "targets": {
    "linux-x86_64": {
      "file": "sausage-v0.0.1-linux-x86_64.tar.gz",
      "url": "https://github.com/precogg/sausage/releases/download/v0.0.1/sausage-v0.0.1-linux-x86_64.tar.gz",
      "sha256": "<64-lowercase-hex>",
      "size": 24117248
    }
  }
}
```

- **Security & integrity guarantees:**
  1. **HTTPS-only transport via system `curl`:** Invoked with `--proto =https --tlsv1.2 -fsSL` (TLS 1.2+, fail on HTTP errors). Only when `SAUSAGE_ALLOW_INSECURE_TEST_URL=1` is set in tests may `http://127.0.0.1` or `file://` be used.
  2. **Origin binding:** Archive URLs in `stable.json` must start with `https://github.com/<repo>/releases/download/v<ver>/` (or the same origin as an explicitly overridden `SAUSAGE_RELEASE_URL`). Arbitrary third-party download URLs are rejected.
  3. **Dual SHA-256 verification:** `sausage update` fetches `stable.json` from `sausage.precogg.com` and `SHA256SUMS.txt` from GitHub Releases, requires the target's digest to match **both**, and verifies the downloaded archive bytes using `std.crypto.Sha256` (validated against NIST SHA-256 vectors in tests) before touching extraction. `sausage toolchain install X.Y.Z` verifies against `SHA256SUMS.txt` (and cross-checks `stable.json` when `X.Y.Z == stable.version`).
  4. **Safe atomic extraction & locking:** Acquire `.install-<ver>.lock` via `std.sys.Fs.lock(.ExclusiveNonBlocking)` (or blocking wait with clear message). Extract into a private staging folder `toolchains/.staging-<ver>-<pid>/` (mode `0700`) using system `tar` (`tar -xzf` on POSIX; built-in Windows 10/11 `bsdtar` `tar -xf` for `.zip` or PowerShell `Expand-Archive` in `install.ps1`). Before committing, walk the extracted tree and reject any symlink or path escaping the staging root (Zip-Slip protection), verify `.sausage-version` matches `<ver>`, write `.archive-sha256` and `.source-repo` (`0600`), then atomically rename staging → `toolchains/v<ver>/`. On any failure, remove staging and leave existing toolchains untouched.
  5. **No background network calls & minimal headers:** Only `User-Agent: sausage/<ver> (<target>)` and `If-None-Match` are sent, strictly on explicit user action.

### 7. Bootstrap Installers & Release Pipeline

- **POSIX (`tools/install/install.sh`):**
  ```sh
  curl -fsSLO https://sausage.precogg.com/install.sh && sh install.sh
  export PATH="$HOME/.sausage/bin:$PATH"
  ```
- **Windows (`tools/install/install.ps1`):**
  ```powershell
  irm https://sausage.precogg.com/install.ps1 -OutFile install.ps1; .\install.ps1
  ```
  Both accept `--version X.Y.Z`, `--dir PATH`, `--modify-path` / `--no-modify-path`, verify SHA-256 (`sha256sum`/`shasum -a 256` on POSIX, `Get-FileHash -Algorithm SHA256` on Windows), perform the same atomic staging install + `default` update, and print whether Blood `<B>` is installed (with the exact `blood toolchain install <B>` command if missing).
- **Release script (`tools/release.ts`, Bun TypeScript):**
  - `bun tools/release.ts bump <X.Y.Z>` — updates `VERSION`, `packages/cli/src/version.blood`, and all `packages/*/package.blood`.
  - `bun tools/release.ts check` — verifies all version files, Blood pin, and `packages/core/licenses/blood.txt` are in sync.
  - `bun tools/release.ts package [--target T] [--out DIR]` — builds `packages/cli` (`--release`), deduplicates `vendor/` + emits `vendor/packages.json`, generates `share/skill/` from `sausage guide`, copies `share/migrations/UPGRADE.md`, and creates a deterministic-timestamp (`mtime=0`) archive + SHA-256.
  - `bun tools/release.ts verify <archive>` — clean-room end-to-end proof: unpacks into a fresh temp directory outside the repo with `SAUSAGE_HOME` unset, runs `<unpacked>/sausage --version`, `sausage new smoke`, `sausage check`, `sausage test`, and `sausage build --release`.
- **GitHub Actions (`.github/workflows/release.yml`):** Triggers on `v*` tag push (plus `workflow_dispatch` dry-run). Matrix builds `linux-x86_64` and `windows-x86_64`, runs `bun tools/build_deps.ts --all`, `bun tools/release.ts check`, `package`, and `verify` on each runner, assembles `SHA256SUMS.txt` and `stable.json`, publishes the GitHub Release on `precogg/sausage`, and updates `sausage.precogg.com`.

## Rollout

| Slice | Scope / files | Needs | Acceptance proof | State |
| --- | --- | --- | --- | --- |
| 1 | Version source of truth (`VERSION`, `packages/cli/src/version.blood`, align `packages/*/package.blood` to `0.0.1`), `sausage --version` / `-V` (`--json`), and `bun tools/release.ts bump\|check` | User accepts ADR 0104 | `blood test packages/cli -k version:`; `bun tools/release.ts check` passes; `sausage --version --json` reports `0.0.1` and pinned Blood version | planned |
| 2 | `[engine] version` in `sausage.toml` ([project.blood](../../packages/cli/src/project.blood)), deduplicated `vendor/packages.json` fallback in [sync.blood](../../packages/cli/src/sync.blood), installed-toolchain self-root discovery & `sausage new` writing `[engine] version` ([scaffold.blood](../../packages/cli/src/scaffold.blood)), `sausage.lock` version fields, self-dispatching pin switch & env vars (`SAUSAGE_DIR`, `SAUSAGE_TOOLCHAIN`, `SAUSAGE_TOOLCHAIN_AUTO`, `SAUSAGE_OFFLINE`) | Slice 1 | `blood test packages/cli -k toolchain:`; tests cover precedence (`--engine` > `SAUSAGE_HOME` > `SAUSAGE_TOOLCHAIN` > `sausage.toml`), mutual exclusion of `path`+`version`, non-TTY refusal, TTY prompt via `Stdio.Capture`, loop guard across nested project dirs, and `vendor/packages.json` sync + ship license check | planned |
| 3 | `sausage toolchain install\|list\|default\|use\|uninstall`, `sausage update [--check] [--offline]`, and `sausage doctor` extensions in `packages/cli/src/`; dual SHA-256 verification, origin binding, Zip-Slip rejection, `.install-*.lock` / `.default.lock` atomic installs, Windows `default.txt` + rename-aside `bin\sausage.exe` | Slice 2 | `blood test packages/cli -k update:` against a local test HTTP/file fixture covering valid install, dual-digest mismatch rejection, bad origin rejection, symlink-escape rejection, concurrent install lock, interrupted staging cleanup, `--check` exit codes (`0`/`1`/`2`), and `--offline`; add `compat/checks.toml` entry `toolchain-install` | planned |
| 4 | Release packager & clean-room verifier (`tools/release.ts package\|verify`), `share/skill/` & `share/migrations/UPGRADE.md` generation, bootstrap installers (`tools/install/install.sh`, `tools/install/install.ps1`), and `.github/workflows/release.yml` + `sausage.precogg.com` publish | Slice 3 | `bun tools/release.ts package && bun tools/release.ts verify <archive>` passes in a clean temp directory with `SAUSAGE_HOME` unset; `install.sh` tested end-to-end against local archive server on Linux (and `install.ps1` on Windows); `compat/checks.toml` entries `release-package` and `install-script` pass | planned |

## Alternatives considered

- **Installing into `~/.blood/sausage/` and `~/.blood/bin/sausage`:** Rejected. `~/.blood/` is owned by `anomalyco/blood`, which already enforces directory checks (e.g. refusing group-writable cache dirs) and could add uninstall/cleanup passes that delete foreign files. Blood also uses `%LOCALAPPDATA%\Programs\Blood\` on Windows, so squatting gives no cross-platform uniformity. Owning `~/.sausage/` with identical internal layout preserves all muscle memory without colliding with upstream.
- **Separate proxy binary (like `rustup`):** Rejected. Adds a second binary to build, version, and upgrade. Blood's self-dispatching binary is simpler and gives identical per-project switching with one executable.
- **Using Blood's `pkg/http/tls` directly in `packages/cli`:** Rejected. Blood `0.0.24` explicitly warns its TLS implementation is unaudited and not for production. Invoking system `curl` via `std.sys.Process` uses the OS/system TLS stack and certificate store while keeping `packages/cli` Ring 1 (zero `allow_ffi`).
- **Downloading raw source tarballs and compiling native deps on the user's machine:** Rejected. Forces every game developer to install Bun, CMake, Ninja, and a C/C++ compiler and wait minutes per toolchain install. Shipping deduplicated prebuilt static archives (~26 MB unpacked, ~12–15 MB compressed) makes `sausage new && sausage run` work in seconds with only Blood + Clang.
- **Separate downloadable native packs per module (Godot export-template style):** Rejected. Causes missing-template failures in CI and version-skew bugs. Bundling all host native static archives (including `libopus`) keeps one atomic artifact per platform per release.

## Limits & risks

- **Pre-mortem — `sausage.precogg.com` and GitHub Release drift:** If a tag publishes to GitHub Releases without updating `stable.json` (or `stable.json` updates before assets finish uploading), `sausage update` fails dual-digest verification. *Mitigation:* `release.yml` uploads all platform archives and `SHA256SUMS.txt` first, verifies every release asset URL returns HTTP 200, and publishes `stable.json` as the final atomic step.
- **Pre-mortem — Blood version skew breaks newly installed Sausage:** A user installs Sausage `0.0.1` (requiring Blood `0.0.24`) while their machine only has Blood `0.0.23` (or no Blood), and hits a cryptic compiler error. *Mitigation:* `install.sh`, `install.ps1`, `sausage toolchain install`, `sausage update`, and `sausage doctor` explicitly check the required Blood version and print the exact `blood toolchain install <B>` command; `sausage sync` continues emitting `sync.other_toolchain`.
- **Pre-mortem — Windows `sausage.exe` locked during self-update or `default` switch:** Overwriting a running `.exe` fails with `ACCESS_DENIED` on Windows. *Mitigation:* `default.txt` decouples version selection from the binary; when updating `bin\sausage.exe`, rename the running binary aside to `sausage.exe.old`, move the new binary into place, and remove `.old` on the next invocation.
- **Pre-mortem — `glibc` mismatch on older Linux distributions:** A `linux-x86_64` archive built on a newer Ubuntu fails on older distros with `GLIBC_2.38 not found`. *Mitigation:* Build releases on `ubuntu-22.04` (or a pinned older container), statically link `libstdc++.a` and `libgcc_eh.a` (already done in [tools/build_deps.ts](../../tools/build_deps.ts)), and check the highest `GLIBC_*` symbol version in `tools/release.ts verify`.
- **Pre-mortem — Partial/corrupted toolchain install left behind on crash or full disk:** A killed install leaves a half-extracted `toolchains/vX.Y.Z/` directory that breaks dispatch. *Mitigation:* Always extract into `toolchains/.staging-<ver>-<pid>/` under `.install-<ver>.lock`, validate `.sausage-version`, and commit via single atomic directory rename.
- **Known boundaries:** Cross-compilation of games for another OS (e.g., building a Windows game from Linux) is out of scope for this ADR — each release archive targets host builds; cross-target `vendor/` bundles can be added as optional components later without changing this layout. macOS code signing/notarization is deferred until `macos-arm64` is proven in [compat/checks.toml](../../compat/checks.toml).

## As built
