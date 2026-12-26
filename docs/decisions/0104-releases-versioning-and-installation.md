# ADR 0104: Releases, Versioning, and Toolchain Installation

- **Date:** 2026-12-26
- **Status:** Proposed
- **Builds on:** [ADR 0004](0004-consumer-dependencies-and-sync.md), [ADR 0008](0008-build-run-dev.md), [ADR 0034](0034-windows-as-built.md), [ADR 0053](0053-scripts-in-bun.md), [ADR 0054](0054-compatibility-matrix.md), [ADR 0074](0074-core-and-optional-modules.md)
- **Amends:** [ADR 0004](0004-consumer-dependencies-and-sync.md), [ADR 0053](0053-scripts-in-bun.md)
- **Extends:** [ADR 0008](0008-build-run-dev.md)

## Open questions

1. **Public archive hosting (`precogg/sausage` is currently private):** Anonymous `curl` to `github.com/precogg/sausage` returns HTTP 404 today, which blocks external users and unauthenticated installs. Where should public release archives (`sausage-vX.Y.Z-<target>.*` and `SHA256SUMS.txt`) be hosted?
   - Option A: Make `precogg/sausage` public before cutting `v0.0.1` (matching Blood's `anomalyco/blood` layout directly).
   - Option B: Publish release archives and `SHA256SUMS.txt` to a public releases-only repo (e.g. `precogg/sausage-releases`) while keeping source private.
   - Option C: Serve release archives, `SHA256SUMS.txt`, and manifests directly from `sausage.precogg.com` (e.g. Cloudflare R2 behind `sausage.precogg.com/releases/vX.Y.Z/`).
   *(Recommended: Option A if open-sourcing for `v0.0.1`, otherwise Option B so archives keep independent GitHub Releases + `sausage.precogg.com` manifests without exposing private source.)*
2. **Publishing `sausage.precogg.com` static release files (`stable.json`, `versions/vX.Y.Z.json`, `install.sh`, `install.ps1`):** Automate deployment from `.github/workflows/release.yml` (e.g. Cloudflare Pages / R2 or GitHub Pages behind `sausage.precogg.com`), or upload manually per release? *(Recommended: automate publishing from `release.yml` as the final step after archive verification so manifests and archives never drift.)*
3. **Optional native libraries in release archives (`voice` / `libopus`):** Bundle `libopus` (~1 MB) inside every platform's release archive so `packages/voice_native` ([ADR 0075](0075-voice-comms.md)) works out of the box without CMake/C++, or ship it as a separate downloadable component? *(Recommended: bundle `libopus` in the release archive; ~1 MB is negligible next to SDL3 and Jolt and avoids split-download failures, while `dxc` stays opt-in via `SAUSAGE_DXC` or `<SAUSAGE_DIR>/tools/dxc/`.)*
4. **Linux `glibc` build container baseline:** Build official `linux-x86_64` releases in a pinned Debian 11 (`glibc 2.31`) or Debian 12 (`glibc 2.36`) container with Clang 16+ (note GitHub's `ubuntu-22.04` ships Clang 13–15 by default and is retiring)? *(Recommended: pinned Debian 12 container with Clang 16+ for initial `0.0.1`, lowering to Debian 11 / `glibc 2.31` if users target older distros.)*
5. **Shell profile edits in `install.sh`:** Print `export PATH="$HOME/.sausage/bin:$PATH"` without touching shell dotfiles (matching Blood's `README.md`), or edit `~/.bashrc`/`~/.zshrc` by default? *(Recommended: print the `export PATH` line without editing dotfiles by default, with an opt-in `--modify-path` flag.)*
6. **Bootstrap installer exception to [ADR 0053](0053-scripts-in-bun.md) and `AGENTS.md` Hard Invariant 8:** Grant a narrow exception permitting `tools/install/install.sh` (POSIX `sh`) and `tools/install/install.ps1` (PowerShell) because end users run them before Bun or Blood is installed (amending ADR 0053 and `AGENTS.md` upon acceptance)? *(Recommended: yes.)*

## Context

### Current state in Sausage

Today Sausage can only be used from a local source checkout:

- **No engine version or `--version` flag:** All 51 `packages/*/package.blood` files carry placeholder `version: "0.1.0"`, there are no Git tags or release workflows, and [packages/cli/src/main.blood](../../packages/cli/src/main.blood) has no `--version` / `-V` flag.
- **Checkout-only engine discovery:** [packages/cli/src/project.blood](../../packages/cli/src/project.blood) accepts only `[engine] path = "..."` in `sausage.toml`. [packages/cli/src/sync.blood](../../packages/cli/src/sync.blood) (`resolve_engine_root`) checks `--engine`, `$SAUSAGE_HOME`, and `[engine] path`, failing with `sync.no_engine_source` otherwise — so even `sausage new hello` fails unless pointed at a checkout.
- **Native build toolchain required on every machine:** Every user must install Bun, CMake, Ninja, and a C/C++ compiler and run `bun tools/build_deps.ts` ([tools/build_deps.ts](../../tools/build_deps.ts)) to compile SDL3, JoltPhysics, ENet, libsodium, and (with `--with voice`) libopus.
- **Complete engine-root footprint today:** Auditing every read from `engine_root` in `packages/cli/src/` ([sync.blood](../../packages/cli/src/sync.blood), [closure.blood](../../packages/cli/src/closure.blood), [scaffold.blood](../../packages/cli/src/scaffold.blood), [assets.blood](../../packages/cli/src/assets.blood), [licenses.blood](../../packages/cli/src/licenses.blood), [build.blood](../../packages/cli/src/build.blood), [modules.blood](../../packages/cli/src/modules.blood), [dev.blood](../../packages/cli/src/dev.blood)) shows `sausage` reads seven things from an engine root:
  1. `workspace.blood` (read by `pin_of` for the required Blood `toolchain` version) and `package.lock` (copied by `seed_package_lock` into new games).
  2. `packages/<name>/` (all engine packages except `cli` and `cook`, minus engine `*_tests.blood`), including `packages/core/licenses/`, `packages/render/src/shaders_gen.blood` (read by `engine_formats` in [assets.blood](../../packages/cli/src/assets.blood)), `packages/render/licenses/`, and `packages/runner/font/` (with its OFL notice).
  3. `packages/cli/templates/game/` — copied wholesale by `sausage new` ([scaffold.blood](../../packages/cli/src/scaffold.blood)), **including** the starter's own test files (`app/src/keep_tests.blood`, `sim/src/round_tests.blood`, `tests/src/play_tests.blood`).
  4. `shaders/` (built-in WGSL shaders read by `cook_setup`).
  5. Prebuilt static native libraries, C headers/sources (`stb_vorbis.c`), and third-party license texts for Ring 2 packages (`sdl3`, `audio`, `jolt`, `net`, `voice_native`; `steam` loads Valve's `steam_api` at runtime and has no static archive). Currently `libSDL3.a` (~6.6 MB) plus SDL3's `include/SDL3/` headers (~4.4 MB) are duplicated 3× across `packages/{sdl3,audio,voice_native}/vendor/` (~48 MB total across all 5 packages vs. ~26 MB deduplicated).
  6. Optional DXC path `<engine_root>/.local/dxc/` (fallback when `SAUSAGE_DXC` is unset, [assets.blood](../../packages/cli/src/assets.blood)).
  7. Checkout-assumed remediation advice in [modules.blood](../../packages/cli/src/modules.blood), [build.blood](../../packages/cli/src/build.blood), [licenses.blood](../../packages/cli/src/licenses.blood), and [assets.blood](../../packages/cli/src/assets.blood) (telling users to run `bun tools/build_deps.ts` or `bun tools/build_shaders.ts`) and required `cmake` in `sausage doctor` ([main.blood](../../packages/cli/src/main.blood)).
- **Ring 1 and Blood `0.0.24` constraints:** `packages/cli` is Ring 1 (zero `allow_ffi`). Blood `0.0.24` provides `std.sys.Process.self_path()`, `std.sys.Fs.lock()`, `std.sys.Fs.symlink()`, `std.sys.AtomicFile`, `std.sys.Stdio.is_tty()`, `std.sys.Signals`, and `std.sys.spawn_io` inside `std.sys.Host` (note `std.sys.exec_replace` requires `std.sys.ProcSys`, which is outside `Host`). Blood's `UPGRADE.md` explicitly warns that `std.crypto`, `pkg/tls`, and `pkg/http/tls` are unaudited and not for production. Additionally, Blood `0.0.24` refuses `workspace.blood` pins older than itself (`0.0.23` exits 2 as older than the minimum allowed checkout pin) unless overridden with `BLOOD_TOOLCHAIN=<ver>`, which succeeds when that version is installed.
- **Existing pre-release legal gate:** [ADR 0074](0074-core-and-optional-modules.md) records the user's decision (2026-12-25) that a lawyer reviews the complete license list before the first public release.

### External precedent & developer pain points

- **Blood ([github.com/anomalyco/blood](https://github.com/anomalyco/blood)):** Installs to `~/.blood/` on POSIX (`default -> toolchains/vX.Y.Z`, `bin/blood -> ../default/blood`, `toolchains/vX.Y.Z/`, `.default.lock`, `.install-X.Y.Z.lock`, `.archive-sha256`, `.source-repo`, `share/migrations/{UPGRADE.md,api-diff.txt}`, `share/skill/`) and `%LOCALAPPDATA%\Programs\Blood\` on Windows; caches live in `~/.cache/blood/`. `blood` self-dispatches to the version pinned by `workspace.blood` (`toolchain: "X.Y.Z"`), prompting interactively if missing and refusing in non-TTY, CI, and coding-agent environments unless `BLOOD_TOOLCHAIN_AUTO=1`. `blood update` is strictly on-demand, fetches `stable.json` (sending only `User-Agent` and `If-None-Match`), downloads from GitHub Releases, requires both SHA-256 digests to match, and inspects archive entries prior to extraction in [install.sh](https://github.com/anomalyco/blood/blob/v0.0.24/tools/install/install.sh).
  - *Sausage adopts:* Blood's directory structure, `toolchain` / `update` verb grammar, env-var model, self-dispatching binary, on-demand updates, dual SHA-256 verification, pre-extraction archive inspection, and `share/{migrations,skill}/` layout — under Sausage's **own** root (`~/.sausage/`), never writing inside `~/.blood/`.
  - *Deliberate differences from Blood:* (1) Sausage adds `sausage toolchain uninstall <ver>`; (2) Sausage does **not** enforce a minimum-pin floor blocking older installed Sausage toolchains (game repos legitimately stay on older engine releases side by side); (3) Sausage supports `toolchain install|default|use|uninstall` on Windows from Slice 3 via `default.txt` instead of symlinks; (4) Sausage uses `SAUSAGE_DIR` for the install root because `SAUSAGE_HOME` already means local engine checkout path ([ADR 0004](0004-consumer-dependencies-and-sync.md), `tools/compat.ts`).
- **Go `GOTOOLCHAIN` ([go.dev/doc/toolchain](https://go.dev/doc/toolchain)):** Go 1.21+ defaults to `GOTOOLCHAIN=auto`, automatically downloading toolchains when `go.mod` names a newer version, and documents `GOTOOLCHAIN=local` to disable surprise network fetches in controlled/offline CI builds (practitioner dissatisfaction with unexpected CI downloads is widely reported in Go issue discussions, though not systematically surveyed here — thin evidence).
  - *Sausage rejects:* silent auto-downloads in non-interactive runs; follows Blood's prompt-in-TTY / refuse-in-CI-and-agents rule unless `SAUSAGE_TOOLCHAIN_AUTO=1`.
- **Rustup ([rust-lang.github.io/rustup](https://rust-lang.github.io/rustup/)):** Uses per-project pins and avoids requiring Windows Developer Mode by falling back from symlinks when unprivileged accounts cannot create them.
  - *Sausage adopts:* zero symlink requirement on Windows (`default.txt` + copied/rename-aside `bin\sausage.exe`), while keeping one root (`~/.sausage/`) instead of Rustup's two (`~/.rustup` + `~/.cargo`).
- **Godot ([docs.godotengine.org](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html)):** Separates the editor executable from per-version export templates, which third-party managers (`fgvm`, `GodotEnv`) must coordinate separately for headless exports.
  - *Sausage rejects:* split host-build downloads. Each Sausage release archive is self-contained for building, running, testing, and shipping games on its host platform.
- **Unity CLI ([docs.unity3d.com/hub/manual/HubCLI.html](https://docs.unity3d.com/hub/manual/HubCLI.html)):** Documented evolution from desktop Hub headless invocation to a standalone CLI with structured output, predictable exit codes, and documented OS/`glibc` requirements.
  - *Sausage adopts:* standalone CLI, zero login, zero background updates, `--json` and deterministic exit codes everywhere, explicit OS/`glibc` floor.
- **macOS Gatekeeper & Notarization ([developer.apple.com](https://developer.apple.com/documentation/security/notarizing_macos_software_before_distribution)):** Browser downloads receive `com.apple.quarantine` and require Developer ID signing (`--options runtime`) plus notarization (`xcrun notarytool`), while `curl` downloads omit quarantine.
  - *Thin evidence:* macOS builds are not yet proven in [compat/checks.toml](../../compat/checks.toml); this ADR specifies macOS archive naming and paths to match POSIX/Blood and defers Apple signing/notarization until `macos-arm64` joins the release matrix.

## Decision

### Classification & Hard Invariants (`AGENTS.md`)

- **Ring:** **Ring 1** (`packages/cli`, zero `allow_ffi`). Filesystem, locking, symlink, TTY detection, signal-forwarding process dispatch, and atomic file writes use `std.sys` services in `std.sys.Host`. HTTPS downloads, SHA-256 hashing, and archive inspection/extraction invoke system `curl`, `sha256sum`/`shasum`/`Get-FileHash`, and `tar` (`%SystemRoot%\System32\tar.exe` on Windows) via `std.sys.Process` so `packages/cli` never relies on Blood's unaudited `pkg/tls` or `std.crypto` at the installation trust boundary and never enables `allow_ffi`. Release scripts live in `tools/` (Bun TypeScript, [ADR 0053](0053-scripts-in-bun.md)). Only `tools/install/install.sh` and `tools/install/install.ps1` are POSIX `sh` / PowerShell (Open Question 6; if accepted, amends ADR 0053 and `AGENTS.md` Hard Invariant 8).
- **Module tier ([ADR 0074](0074-core-and-optional-modules.md)):** **Dev / CLI** (`packages/cli` never links into a game's `app/` binary).
- **Reload tier ([ARCHITECTURE.md](../ARCHITECTURE.md)):** **Outside game hot-reload.** Engine-version mismatches across reloads are actively enforced (`hot.other_engine` and `dev.other_engine`, §4 below).
- **Hard Invariants:** Zero game-specific concepts; strict Ring 1 isolation; Postel's Law + `core.Diagnostic` (`code`, `path`, `field`, `expected`, `actual`, `did_you_mean`, `fix`); `--json` on every version/toolchain/update verb; ship builds link zero toolchain-management code.

### 1. Versioning & Blood Coupling

- **Pre-1.0 SemVer starting at `0.0.1`:** No backward-compatibility guarantee before `1.0.0` (matching Blood's `0.0.x` cadence).
- **Tag vs. manifest spelling:** Git tags are `vX.Y.Z` (e.g. `v0.0.1`). Manifests (`sausage.toml`, `package.blood`, `stable.json`, `.sausage-version`) store bare `X.Y.Z` without `v`. CLI subcommands (`sausage toolchain install|default|use|uninstall`) accept `vX.Y.Z` shorthand and normalize to `X.Y.Z`; `sausage.toml` rejects a leading `v` with a `core.Diagnostic` fix hint (`version = "0.0.1"`).
- **Single source of truth:** Root `VERSION` file holds `X.Y.Z`. `bun tools/release.ts bump X.Y.Z` updates `VERSION`, `packages/cli/src/version.blood` (`ENGINE_VERSION` and `BLOOD_TOOLCHAIN`), and `version: "X.Y.Z"` in every `packages/*/package.blood`. `bun tools/release.ts check` (and unit tests in `packages/cli`) fail if `VERSION`, `version.blood`, root `workspace.blood` `toolchain`, `package.lock` `.Blood` dependency tags, `packages/core/licenses/blood.txt`, or any `packages/*/package.blood` disagree.
- **Coupled Blood pin & side-by-side Blood invocation:** Every Sausage release `X.Y.Z` ships its `workspace.blood` pinning one Blood version `B` (e.g. `0.0.24`).
  - `sausage --version` / `-V` reports both: `sausage 0.0.1 (blood 0.0.24)` for an installed release (detected via sibling `.sausage-version`), or `sausage 0.0.1-dev (blood 0.0.24)` for a source-checkout build. With `--json`, it returns `{"ok":true,"version":"0.0.1","dev":false,"blood_toolchain":"0.0.24","target":"linux-x86_64","toolchain_root":"...","project_pin":...}`.
  - **Bypassing Blood's older-checkout-pin floor:** Because Blood `0.0.24` rejects a `workspace.blood` pinned to `0.0.23` unless `BLOOD_TOOLCHAIN` is set, `blood_command` in [packages/cli/src/main.blood](../../packages/cli/src/main.blood) checks the target workspace's `workspace.blood` pin; when that pin equals the running Sausage release's `BLOOD_TOOLCHAIN` (and the caller did not already set `BLOOD_TOOLCHAIN`), `sausage` sets `BLOOD_TOOLCHAIN=<B>` in the child Blood environment. That lets an older Sausage release keep building side by side after a newer Blood becomes the machine default, as long as Blood `<B>` remains installed.

### 2. Directory Layout & Deduplicated `vendor/`

Sausage owns **`~/.sausage/`** on POSIX and **`%LOCALAPPDATA%\Programs\Sausage\`** on Windows. Sausage **never** writes into `~/.blood/` or `~/.blood/bin/`.

**Install-root discovery:** When `SAUSAGE_DIR` is set, it is the install root. Otherwise, if the resolved `self_path()` is `<root>/toolchains/v<ver>/sausage[.exe]` or `<root>/bin/sausage[.exe]`, `<root>` is the install root (so `install.sh --dir /custom/path` works permanently without exporting `SAUSAGE_DIR`). Otherwise it defaults to `~/.sausage` (POSIX) or `%LOCALAPPDATA%\Programs\Sausage` (Windows). If `SAUSAGE_HOME` points at an install root (a directory with `toolchains/` and `bin/` rather than `packages/core/package.blood`), fail with a diagnostic suggesting `SAUSAGE_DIR`.

Caches live in **`$XDG_CACHE_HOME/sausage`** (default `~/.cache/sausage/`) on POSIX (mode `0700`; refused with a `chmod go-w` fix hint if group/world-writable, matching Blood `0.0.23`) and **`%LOCALAPPDATA%\sausage\cache\`** on Windows.

```text
POSIX: ~/.sausage/                           Windows: %LOCALAPPDATA%\Programs\Sausage\
├── default -> toolchains/v0.0.1             ├── default.txt          ("0.0.1")
├── .default.lock                            ├── .default.lock
├── bin/                                     ├── bin\
│   └── sausage -> ../default/sausage        │   └── sausage.exe      (self-dispatching CLI)
└── toolchains/                              └── toolchains\
    ├── .install-0.0.1.lock                      ├── .install-0.0.1.lock
    └── v0.0.1/                                  └── v0.0.1\
        ├── sausage                                  ├── sausage.exe
        ├── .sausage-version   ("0.0.1")             ├── .sausage-version
        ├── .archive-sha256    (mode 0600)           ├── .archive-sha256
        ├── .source-repo       (mode 0600)           ├── .source-repo
        ├── workspace.blood    (Blood pin)           ├── workspace.blood
        ├── package.lock                             ├── package.lock
        ├── LICENSE-MIT                              ├── LICENSE-MIT
        ├── LICENSE-APACHE                           ├── LICENSE-APACHE
        ├── THIRD_PARTY_NOTICES.md                   ├── THIRD_PARTY_NOTICES.md
        ├── packages/          (Ring 0/1/2 + core/licenses + render/licenses + runner/font;
        │                       cli/templates/game/** copied wholesale WITH its tests;
        │                       engine *_tests.blood excluded)
        ├── vendor/            (deduplicated files + packages.json; zero symlinks in archive)
        ├── shaders/           (built-in WGSL shaders)
        └── share/
            ├── migrations/
            │   └── UPGRADE.md
            └── skill/         (SKILL.md, .version, guide exports)
```

**Canonical deduplicated `vendor/packages.json` (`schema_version: 1`):**
To eliminate ~22 MB of duplicated `libSDL3.a` + `include/SDL3/` files across `sdl3`, `audio`, and `voice_native` without putting symlinks or hardlinks in archives (which break stock Windows extraction), `tools/release.ts` stores each unique native file once under `<toolchain>/vendor/files/` (deduplicated by content path/hash; collision-checked during packaging) and writes `<toolchain>/vendor/packages.json`:

```json
{
  "schema_version": 1,
  "packages": {
    "audio": [
      { "src": "files/lib/libSDL3.a", "dst": "lib/libSDL3.a" },
      { "src": "files/include/SDL3/SDL.h", "dst": "include/SDL3/SDL.h" },
      { "src": "files/include/stb_vorbis.c", "dst": "include/stb_vorbis.c" },
      { "src": "files/licenses/SDL3.txt", "dst": "licenses/SDL3.txt" },
      { "src": "files/licenses/stb_vorbis.txt", "dst": "licenses/stb_vorbis.txt" }
    ]
  }
}
```

- Every `src` and `dst` must be a normalized relative POSIX path without `..` or leading `/`, and duplicate `dst` entries within a package are rejected.
- In [packages/cli/src/sync.blood](../../packages/cli/src/sync.blood), `link_vendor` checks `<engine_root>/packages/<name>/vendor/` first (source checkouts, unchanged) and falls back to `<engine_root>/vendor/packages.json` (installed toolchains), reconciling `.sausage/packages/<name>/vendor/` **exactly** (removing stale files and empty directories on both POSIX symlinks and Windows copies — fixing existing `copy_vendor` stale-file retention when switching releases or between checkout and installed layouts).
- **Source-aware remediation & DXC:** `missing_archive` ([build.blood](../../packages/cli/src/build.blood)), `licenses_of` ([licenses.blood](../../packages/cli/src/licenses.blood)), `builds` ([modules.blood](../../packages/cli/src/modules.blood)), and `driver_without_code` ([assets.blood](../../packages/cli/src/assets.blood)) check whether `engine_root` is an installed toolchain (`.sausage-version` present). In installed toolchains, damaged/missing archives recommend `sausage toolchain install <ver> --force` instead of `bun tools/build_deps.ts`. `find_dxc` checks `SAUSAGE_DXC`, then `<SAUSAGE_DIR>/tools/dxc/`, then `<engine_root>/.local/dxc/`.

### 3. Project Manifest (`sausage.toml`) & `sausage new`

Extend `[engine]` in [packages/cli/src/project.blood](../../packages/cli/src/project.blood) to accept either `version` or `path` (amending [ADR 0004](0004-consumer-dependencies-and-sync.md)'s Git-URL pinning clause upon acceptance):

```toml
# Standard game repo (pinned release):
[engine]
version = "0.0.1"

# Local engine co-development / in-repo games (e.g. games/ragball, examples/*):
[engine]
path = "../sausage"
```

- **Mutually exclusive:** Setting both `version` and `path` fails with `project.engine_both` (`fix`: keep one; use `--engine <path>` or `SAUSAGE_HOME` for temporary local overrides).
- **Unpinned project:** Omitting `[engine]` (or both keys) uses the default installed toolchain and emits a `sync.unpinned_engine` warning during `sausage sync`.
- **`sausage new <target>` ([scaffold.blood](../../packages/cli/src/scaffold.blood)):**
  - From an **installed toolchain** (with no `--engine` and no `SAUSAGE_HOME`): writes `[engine] version = "<ENGINE_VERSION>"` in `sausage.toml` and `toolchain: "<BLOOD_TOOLCHAIN>"` in `workspace.blood`.
  - With `--engine <path>`, `SAUSAGE_HOME`, or from a **source checkout** (`build/sausage`): writes `[engine] path = "<relative-or-abs-path>"` as today.
- **`sausage.lock`:** Stays strictly the staged package list (`packages = [...]`) so transient `--engine` invocations never cause tracked `sausage.lock` diffs.

### 4. Single-Pass Invocation Resolution, Verb Classes & Hot-Reload Enforcement

Every `sausage` invocation resolves a single `Invocation { project_dir, engine_root, selection_source, executable }` before running any verb:

#### Verb classes (explicit across all 27 verbs, adding `toolchain` and `update` to `VERBS` in [command.blood](../../packages/cli/src/command.blood))

1. **Always non-dispatching (run in the invoked binary):** `toolchain`, `update`, `--version` / `-V`, `doctor`, `guide`, `help`, and `dev --stop`. They never fail because the current directory's `sausage.toml` pins an uninstalled release. (`--version` and `doctor` still read any enclosing `sausage.toml` read-only to report the project's pin and whether it is installed.)
2. **Operand-scoped / standalone verbs:**
   - `new <target>`: never inherits an unrelated enclosing `sausage.toml`; resolves from `--engine` > `SAUSAGE_HOME` > `SAUSAGE_TOOLCHAIN` > default/invoked binary.
   - `sync [DIR]`: resolves `project_dir` from explicit `DIR` (defaulting to walking up from cwd) **before** dispatch, so `sausage sync ../other-game` uses `../other-game/sausage.toml`, not cwd's.
   - `font`, `tape` (except `tape video`), `pack` (except `pack plan`): run directly in the invoked binary (no project required).
3. **Project-scoped verbs:** `check`, `test`, `cook`, `edit`, `pack plan`, `build`, `run`, `dev` (except `--stop`), `editor`, `loop`, `ask`, `look`, `dvr`, `tape video`, `perf`, `audio`, `x` (preserving `x`'s `--` boundary and game command arguments), `request`, `pad`, `host`. Walk up from cwd to the nearest `sausage.toml` to determine `project_dir` once; normalize any user-supplied relative file paths (e.g. `-o`, `edit look OUT.png`) against the original cwd, then execute both `maybe_auto_sync` and the verb against `project_dir` so subfolder invocations never split-brain.

#### Precedence table (both `executable` and `engine_root` defined for every row)

| Priority | Trigger | `executable` | `engine_root` |
|---|---|---|---|
| 1 | `--engine <path>` or `SAUSAGE_HOME=<path>` | Invoked binary (no dispatch) | `<path>` (checked against `ENGINE_VERSION` below) |
| 2 | `SAUSAGE_TOOLCHAIN=local` | Invoked binary (no dispatch) | `[engine] path` if set; else own toolchain/checkout root; on Windows `bin\sausage.exe`, `default.txt`'s toolchain dir |
| 3 | `SAUSAGE_TOOLCHAIN=<X.Y.Z>` | `<root>/toolchains/v<X.Y.Z>/sausage[.exe]` | `<root>/toolchains/v<X.Y.Z>` |
| 4a | `project_dir/sausage.toml` has `[engine] path` | Invoked binary (no dispatch) | Resolved `[engine] path` (checked against `ENGINE_VERSION` below) |
| 4b | `project_dir/sausage.toml` has `[engine] version = "X.Y.Z"` | `<root>/toolchains/v<X.Y.Z>/sausage[.exe]` | `<root>/toolchains/v<X.Y.Z>` |
| 5 | No pin (or standalone verb) | If invoked from `<root>/bin/sausage.exe` on Windows, `<root>/toolchains/v<default>/sausage.exe`; else invoked binary | Own toolchain dir (if `.sausage-version` beside exe), else `<root>/toolchains/v<default>` (if installed), else source checkout root (if `<repo>/packages/core/package.blood` above exe) |

- **Checkout-vs-CLI version mismatch guard:** Whenever `engine_root` is a source checkout (has `VERSION` and no `.sausage-version`), compare `<engine_root>/VERSION` with the running binary's `ENGINE_VERSION`. On mismatch, fail with `toolchain.version_mismatch` naming `<engine_root>/build/sausage` (`fix: build and run <engine_root>/build/sausage, or run 'blood build packages/cli -o build/sausage' in <engine_root>`).
- **Self-dispatch loop guard & signal forwarding:** Compare canonicalized target `executable` against `std.sys.Fs.resolve(std.sys.Process.self_path()?)`: if equal, run in-process (no environment variable needed, so nothing can leak to nested child processes). When spawning a different toolchain binary, invoke it via the signal-forwarding `run_tool` loop ([packages/cli/src/command.blood](../../packages/cli/src/command.blood)) so `SIGINT`/`SIGTERM`/`SIGHUP` are forwarded and the dispatched child is never orphaned.
- **Missing pinned version behavior (no silent CI/agent downloads):**
  - If `SAUSAGE_OFFLINE=1`, `--offline`, or `SAUSAGE_TOOLCHAIN_AUTO=0`: fail (exit `3`, code `toolchain.not_installed`, `fix: "run 'sausage toolchain install <X.Y.Z>'"`).
  - Else if `SAUSAGE_TOOLCHAIN_AUTO=1`: install `<X.Y.Z>`, then dispatch.
  - Else if `std.sys.Stdio.is_tty(0)` and `std.sys.Stdio.is_tty(2)` **and** no CI/agent environment variable is set (`CI`, `GITHUB_ACTIONS`, `GITLAB_CI`, `BUILDKITE`, `JENKINS_URL`, `CLAUDECODE`, `CODEX_CI`, `CURSOR_AGENT`, `ANTIGRAVITY_AGENT`, `OPENCODE`, `AGENT`): prompt on stderr (`Sausage <X.Y.Z> is required by sausage.toml. Install now? [y/N]`); install on `y`/`yes`, else exit `3`.
  - Else (non-TTY, CI, or coding agent): fail (exit `3`, code `toolchain.not_installed`, `fix: "run 'sausage toolchain install <X.Y.Z>' (or set SAUSAGE_TOOLCHAIN_AUTO=1)"`).
- **Enforced `sausage dev` restart boundary:**
  - Export `sausage_game_engine` from the generated dev glue ([glue.blood](../../packages/cli/src/glue.blood)) beside `sausage_game_blood`, and pass `--engine-version <id>` to the runner. `packages/host` refuses any library whose engine version differs from the runner's (`hot.other_engine`, `fix: "restart sausage dev"`), keeping the running build alive.
  - `dev.blood` captures the initial resolved engine identity at startup; if `sausage.toml`'s `[engine]` changes while watching, `dev` emits `dev.other_engine` and refuses further reloads until restarted.
  - `sync.blood` refuses a full sync from a different engine version while `.sausage/dev/` holds an active dev session lock (`sync.dev_running`, `fix: "stop sausage dev first (`sausage dev --stop`)"`).

### 5. CLI Surface, Blood Migration & Offline Propagation

| Command | Behavior |
|---|---|
| `sausage --version` / `-V` | Print invoked Sausage version, its Blood pin, and any enclosing project pin (`--json` supported). |
| `sausage toolchain install <ver> [--force] [--offline]` | Download, verify, and atomically install `v<ver>`. Idempotent if valid (`--offline` exits `2`; `--json` supported). Checks whether required Blood `<B>` is installed and prints platform-specific next steps (`blood toolchain install <B>` on POSIX; Blood's [Windows bootstrap guide](https://github.com/anomalyco/blood/blob/v0.0.24/docs/windows-bootstrap.md#install-it) on Windows; or Blood's installer if `blood` is missing — never modifies `~/.blood/`). |
| `sausage toolchain list` | List installed versions (`*` marks active, `(default)` marks default; `--json` supported). |
| `sausage toolchain default <ver>` | Switch default to installed `<ver>` under `.default.lock` (atomic symlink swap on POSIX; `default.txt` + rename-aside `bin\sausage.exe` refresh on Windows). |
| `sausage toolchain use <ver> [--replace-path]` | Comment-preserving edit setting `[engine] version = "<ver>"` in `sausage.toml`. Refuses if `[engine] path` is set unless `--replace-path` is passed. If the target release pins a different Blood version `<B>` than `workspace.blood`, prints the exact migration sequence (`blood toolchain install <B>` / Windows bootstrap, `blood toolchain use <B>`, `sausage sync`, `blood pkg update`, preserving game-owned deps in `package.lock`). |
| `sausage toolchain uninstall <ver>` | Remove `<root>/toolchains/v<ver>/`. Refuses to remove the current default (user must switch `default` to another installed version first so `bin/sausage` is never left dangling). On Windows, refuses if `v<ver>\sausage.exe` is currently running. |
| `sausage update [--check] [--offline]` | On-demand check against `SAUSAGE_RELEASE_URL` (`https://sausage.precogg.com/release/stable.json`). `--check` exits `0` (current or newer), `1` (update available), or `2` (error/offline). Without `--check`: refuses to downgrade if current default is already newer than `stable.json` (matching `blood update`); otherwise installs latest, updates default, prints `share/migrations/UPGRADE.md` path and any Blood upgrade command, and **never** edits `sausage.toml`. |
| `sausage doctor` | Reports Sausage version, project pin (if any), required vs. active Blood version, `curl`/`tar` (optional for offline builds, required for `toolchain install`/`update`), and marks `cmake` required **only** inside an engine source checkout (optional for installed game devs). |

**Environment variables:** `SAUSAGE_DIR` (install root), `SAUSAGE_HOME` (engine source checkout path), `SAUSAGE_TOOLCHAIN` (`X.Y.Z` or `local`), `SAUSAGE_TOOLCHAIN_AUTO` (`1`/`0`), `SAUSAGE_OFFLINE` (`1`), `SAUSAGE_RELEASE_URL` (override `stable.json` URL), `SAUSAGE_TOOLCHAIN_REPO` (override archive GitHub repo `owner/repo`).

**Offline propagation:** Whenever `SAUSAGE_OFFLINE=1` or `--offline` is active, `sausage` refuses all its own network calls **and** passes `BLOOD_OFFLINE=1` to all managed Blood subprocesses (`blood_command` in [main.blood](../../packages/cli/src/main.blood)) plus `--offline` to `blood pkg fetch` ([licenses.blood](../../packages/cli/src/licenses.blood)). Arbitrary user game code/tests are outside this scope.

### 6. Hosting, Manifest Schema, Trust Boundary & Atomic Transactions

- **Manifest URLs:**
  - Latest stable: `https://sausage.precogg.com/release/stable.json` (override: `SAUSAGE_RELEASE_URL`).
  - Immutable per-version manifest: `https://sausage.precogg.com/release/versions/v<X.Y.Z>.json` (derived from the same base URL as `SAUSAGE_RELEASE_URL`).
  - Bootstrap scripts: `https://sausage.precogg.com/install.sh` and `https://sausage.precogg.com/install.ps1`.
  - Future domain migration (e.g. `sausage.dev`) is a single URL constant + HTTP 301 redirect.
- **Archive names:** `sausage-v<X.Y.Z>-<target>.<ext>` (`linux-x86_64`, `windows-x86_64` initially; `macos-arm64`, `linux-arm64` once proven in [compat/checks.toml](../../compat/checks.toml); `.tar.gz` on POSIX, `.zip` on Windows), alongside `SHA256SUMS.txt` and `UPGRADE.md`.
- **`stable.json` & `versions/v<X.Y.Z>.json` schema (`schema_version: 1`):** Note there is **no** `"repo"` field (matching Blood's live `stable.json`), so a compromised manifest cannot redirect verification to an attacker's repository.

```json
{
  "schema_version": 1,
  "sequence": 1,
  "version": "0.0.1",
  "blood_toolchain": "0.0.24",
  "tag": "v0.0.1",
  "released_at": "2026-12-27T00:00:00Z",
  "notes_url": "https://github.com/precogg/sausage/releases/tag/v0.0.1",
  "revoked_versions": [],
  "targets": {
    "linux-x86_64": {
      "file": "sausage-v0.0.1-linux-x86_64.tar.gz",
      "sha256": "<64-lowercase-hex>",
      "size": 24117248
    }
  }
}
```

#### Verification matrix (fail-closed)

| Flow | Metadata sources fetched | Archive download URL | Required digest checks | Failure policy |
|---|---|---|---|---|
| `sausage update` | `stable.json` (`sausage.precogg.com`) + `SHA256SUMS.txt` (release host) | Constructed from compiled-in/env release host + `v<ver>` + `<file>` (never trusted from arbitrary manifest URL) | Archive SHA-256 must equal **both** `stable.json` and `SHA256SUMS.txt`; reject if `version` is in `revoked_versions` | Fail closed on missing, unreachable, malformed, duplicate, or conflicting digests |
| `sausage toolchain install <ver>` (latest, historical, or auto-install) | `versions/v<ver>.json` (`sausage.precogg.com`) + `SHA256SUMS.txt` (release host) | Constructed from compiled-in/env release host + `v<ver>` + `<file>` | Archive SHA-256 must equal **both** `versions/v<ver>.json` and `SHA256SUMS.txt` | Fail closed on missing, unreachable, malformed, or conflicting digests |
| `install.sh` / `install.ps1` | Same (`stable.json` for latest; `versions/v<ver>.json` for `-Version`/`--version`) + `SHA256SUMS.txt` | Constructed from release host + `v<ver>` + `<file>` | Same dual SHA-256 check via `sha256sum`/`shasum -a 256` (POSIX) or `Get-FileHash -Algorithm SHA256` (Windows) | Fail closed; delete staging temp dir |
| Overridden `SAUSAGE_RELEASE_URL` / `SAUSAGE_TOOLCHAIN_REPO` | Overridden manifest URL + `SHA256SUMS.txt` at `<repo>` (or sibling to overridden `SAUSAGE_RELEASE_URL` when `SAUSAGE_TOOLCHAIN_REPO` is unset) | Constructed from overridden repo/origin + `v<ver>` + `<file>` | Same dual SHA-256 check | Fail closed |

*Shared-publisher trust boundary:* Because one GitHub Actions workflow publishes both the release host and `sausage.precogg.com`, dual digests guard against single-host tampering, partial uploads, CDN drift, and truncation, but not against compromise of the CI publisher itself; offline/Sigstore release signing is a future hardening step.

#### Transport, hashing, pre-extraction validation & atomic filesystem transactions

1. **HTTPS transport via system `curl`:** Always pass `-q` as the **first** argument (ignore `~/.curlrc`), `--proto =https --proto-redir =https --tlsv1.2 --max-redirs 5 --connect-timeout 15 --max-time 300 --max-filesize 268435456 -sS -w '\n%{http_code}'`. Check HTTP status explicitly (`200` ok; `304` Not Modified on ETag; anything else fails). Initial download URLs are constructed strictly from compiled-in/env host + expected `v<ver>` + expected `<file>`; HTTPS redirects to GitHub's documented asset CDN hosts (`objects.githubusercontent.com`, `release-assets.githubusercontent.com`) or the same host are followed while the verified SHA-256 digest authenticates the payload. Insecure `http://127.0.0.1` / `file://` transport is permitted **only** via test-only transport injection (never enabled in release binaries). Only `User-Agent: sausage/<ver> (<target>)` and `If-None-Match` are sent.
2. **Digest verification via system tools:** `packages/cli` computes archive SHA-256 via `sha256sum` (Linux), `shasum -a 256` (macOS), or PowerShell `Get-FileHash -Algorithm SHA256` (Windows) via `std.sys.Process` — matching the bootstrap installers and avoiding Blood's unaudited `std.crypto` at the security boundary.
3. **Pre-extraction archive inspection (identical in `packages/cli`, `install.sh`, and `install.ps1`):** Before extracting a single byte, inspect the full member table (`tar -tzvf` on POSIX; PowerShell `[System.IO.Compression.ZipFile]::OpenRead` or `%SystemRoot%\System32\tar.exe -tvf` on Windows — always invoking `%SystemRoot%\System32\tar.exe` by full path so Git for Windows' GNU `tar` is never picked). Permit **regular files and directories only**; reject symlinks, hardlinks, device nodes, FIFOs, setuid/setgid modes, absolute paths, Windows drive letters, `..` components, NUL/control characters, case-insensitive duplicate destinations, member count > 20,000, or total uncompressed size > 512 MiB. Then extract into private `toolchains/.staging-<ver>-<pid>/` (mode `0700`), verify `.sausage-version == <ver>` and `sausage[.exe]` presence, and write `.archive-sha256` + `.source-repo` (mode `0600`).
4. **Lock ordering & atomic transactions:** Whenever both locks are needed, **always** acquire `.default.lock` before `.install-<ver>.lock` (via `std.sys.Fs.lock`).
   - **First install:** Hold `.install-<ver>.lock`, commit via single atomic rename `.staging-<ver>-<pid>/` → `toolchains/v<ver>/`.
   - **Forced reinstall (`--force`):** Hold `.default.lock` (if target is default) then `.install-<ver>.lock`. On Windows, refuse if `toolchains/v<ver>/sausage.exe` is running. Rename existing `toolchains/v<ver>/` → `toolchains/.trash-<ver>-<pid>/`, rename staging → `toolchains/v<ver>/`; on rename failure roll back `.trash` → `toolchains/v<ver>/`; on success remove `.trash` (sweeping any leftover `.trash-*`/`.staging-*` dirs from crashed runs on subsequent installs).
   - **Default switch:** Hold `.default.lock`. On POSIX: create temp symlink `.default.<pid> -> toolchains/v<ver>` and atomically rename over `default`. On Windows: write `default.txt` via `AtomicFile`, then refresh `bin\sausage.exe` via unique rename-aside (`bin\sausage.exe` → `bin\sausage.<pid>.old`, copy new → `bin\sausage.<pid>.next` → rename to `bin\sausage.exe`, sweeping stale `bin\sausage.*.old` on startup). Because `default.txt` is atomic and `bin\sausage.exe` dispatches from `default.txt`, an interrupted `.exe` copy still routes to the new default.
   - **Uninstall:** Hold `.default.lock` then `.install-<ver>.lock`; refuse if `<ver>` is the current default (or running on Windows); rename `toolchains/v<ver>/` → `.trash-<ver>-<pid>/`, then delete `.trash`.

### 7. Bootstrap Installers, Packaging & Pre-Release Gate

- **POSIX (`tools/install/install.sh`):**
  ```sh
  tmp=$(mktemp -d) &&
    curl -q --proto '=https' --tlsv1.2 -fsSL https://sausage.precogg.com/install.sh -o "$tmp/install.sh" &&
    sh "$tmp/install.sh" &&
    rm -rf "$tmp"
  export PATH="$HOME/.sausage/bin:$PATH"
  ```
- **Windows (`tools/install/install.ps1`, PowerShell 5.1+ / 7+):** Uses `$ErrorActionPreference = 'Stop'`, native `-Version`, `-Dir`, `-ModifyPath` parameters, checks `$LASTEXITCODE` on every external command, and runs fail-closed:
  ```powershell
  $ErrorActionPreference = 'Stop'
  $p = Join-Path $env:TEMP "sausage-install-$PID.ps1"
  Invoke-WebRequest -UseBasicParsing https://sausage.precogg.com/install.ps1 -OutFile $p
  powershell -ExecutionPolicy Bypass -File $p
  Remove-Item $p
  ```
- **Release packager (`tools/release.ts`, Bun TypeScript):**
  - `bump <X.Y.Z>` / `check`: keeps `VERSION`, `packages/cli/src/version.blood`, `packages/*/package.blood`, `workspace.blood`, `package.lock`, and `packages/core/licenses/blood.txt` aligned.
  - `package [--target T] [--out DIR]`: builds `packages/cli` (`--release`), builds deduplicated `vendor/files/` + `vendor/packages.json`, copies `packages/` (excluding engine `*_tests.blood`) + complete `packages/cli/templates/game/**` (preserving all starter tests) + `shaders/` + `LICENSE-MIT`, `LICENSE-APACHE`, `THIRD_PARTY_NOTICES.md` + `share/migrations/UPGRADE.md` + `share/skill/`, and writes deterministic archives (`mtime=0` for `.tar.gz`, `1980-01-01T00:00:00Z` for `.zip`).
  - `verify <archive>`: creates an isolated `SAUSAGE_DIR` with the real production layout (`toolchains/v<ver>/`, `default`/`default.txt`, `bin/sausage[.exe]`), clears `SAUSAGE_HOME`/`SAUSAGE_TOOLCHAIN`, sets `SAUSAGE_OFFLINE=1` and `SAUSAGE_TOOLCHAIN_AUTO=0`, and runs every command through `<isolated>/bin/sausage`:
    1. Asserts `--version --json`, `sync --json` (`engine_root`), and staged `vendor/` targets all point inside the isolated archive.
    2. Runs `sausage new smoke`, compares its file list against a source checkout's `sausage new` (verifying all starter tests survived), and runs `sausage check`, `sausage test`, `sausage pack plan`, and `sausage build --release`.
    3. Verifies a fixture game exercising Jolt, `net`, `voice_native`, `packages/runner/font/` (with OFL notice), and a headless `sausage dev` reload cycle.
    4. On Linux, checks shipped `.a` undefined symbols against the target `glibc` floor (rejecting newer symbols like `__isoc23_*` or `_dl_find_object` when targeting older glibc) and links + launches the built smoke binary inside a clean container at the documented `glibc` floor.
- **Linux build environment:** Pinned Debian 12 (or Debian 11) container with Clang 16+ and explicit SDL3 build headers (`libx11-dev`, `libxext-dev`, `libxrandr-dev`, `libxcursor-dev`, `libxi-dev`, `libxfixes-dev`, `libxkbcommon-dev`, `libwayland-dev`, `wayland-protocols`, `libegl-dev`, `libdrm-dev`, `libgbm-dev`, `libasound2-dev`, `libpulse-dev`, `libdbus-1-dev`, `libudev-dev`, `pkg-config`).
- **GitHub Actions (`.github/workflows/release.yml`) & Legal Gate:**
  - Triggers on `v*` tags (asserting `tag == "v" + VERSION`) and `workflow_dispatch` dry-runs.
  - Serializes `stable.json` publication (`concurrency: group: release-stable`).
  - Runs the `AGENTS.md` full verification suite (`blood check`, `blood lint`, `blood test`, `bun tools/check_adrs.ts --main`, `games/ragball` tests, `examples/dev_proof`) before releasing.
  - Uploads immutable versioned assets and `SHA256SUMS.txt` first, re-downloads and verifies their SHA-256 via an unauthenticated fetch, and publishes `versions/v<ver>.json` then `stable.json` last.
  - **Pre-publication legal gate ([ADR 0074](0074-core-and-optional-modules.md)):** Dry-run packaging and internal testing may run immediately, but **first public publication** is gated on the user's already-decided lawyer review covering the full license/notice set — explicitly including standalone redistribution of static native archives (Linux `libstdc++.a`/`libgcc_eh.a` under the GCC Runtime Library Exception, SDL3, Jolt, ENet, libsodium, stb_vorbis, libopus, the runner font OFL notice, and the CLI's own Blood notices).

## Rollout

| Slice | Scope / files | Needs | Acceptance proof | State |
| --- | --- | --- | --- | --- |
| 1 | Version source of truth (`VERSION`, `packages/cli/src/version.blood`, align `packages/*/package.blood` to `0.0.1`), `sausage --version` / `-V` (`--json`), `VERBS`/`help`/`guide` updates, and `bun tools/release.ts bump\|check` | User accepts ADR 0104 | `blood test packages/cli -k version:`; `bun tools/release.ts check` passes (including `package.lock` and `blood.txt` parity); `sausage --version --json` reports `0.0.1` and pinned Blood version | planned |
| 2 | `[engine] version` in [project.blood](../../packages/cli/src/project.blood), `vendor/packages.json` exact reconciliation in [sync.blood](../../packages/cli/src/sync.blood), source-aware diagnostics & `SAUSAGE_DXC` ([build.blood](../../packages/cli/src/build.blood), [licenses.blood](../../packages/cli/src/licenses.blood), [modules.blood](../../packages/cli/src/modules.blood), [assets.blood](../../packages/cli/src/assets.blood)), `sausage new` writing `[engine] version` ([scaffold.blood](../../packages/cli/src/scaffold.blood)), single-pass invocation & subfolder resolution, self-dispatch via `run_tool` + `BLOOD_TOOLCHAIN` passthrough + checkout version-mismatch check + injectable installer hook, and `hot.other_engine` / `dev.other_engine` / `sync.dev_running` enforcement ([glue.blood](../../packages/cli/src/glue.blood), [dev.blood](../../packages/cli/src/dev.blood), `packages/host`) | Slice 1 | `blood test packages/cli -k toolchain:`; tests cover precedence table, `path`+`version` mutual exclusion, checkout mismatch, `sync DIR` & subfolder resolution, `x --` forwarding, SIGTERM signal forwarding (no orphan), `vendor/packages.json` stale-file cleanup & ship licenses, two-Blood-version invocation, `SAUSAGE_OFFLINE` propagating `BLOOD_OFFLINE=1`, non-TTY/CI/agent refusal, spaces/non-ASCII install paths, and `examples/dev_proof` scenario proving `hot.other_engine` + `dev --stop` across two Sausage versions sharing one Blood pin | planned |
| 3 | `sausage toolchain install\|list\|default\|use\|uninstall`, `sausage update [--check] [--offline]`, `sausage doctor` updates, missing-pin interactive prompt & `SAUSAGE_TOOLCHAIN_AUTO=1` wired to real installer; `curl` transport (`-q`, HTTPS-only, redirect/status handling), system SHA-256 verification, pre-extraction member inspection (`%SystemRoot%\System32\tar.exe` on Windows), lock ordering & separate atomic install/`--force`/default/uninstall transactions | Slice 2 | `blood test packages/cli -k update:` against test-only fixture transport covering valid install, `0.0.1` → `0.0.2` upgrade, no-downgrade rule, dual-digest mismatch, revoked version, malformed checksum, symlink/hardlink/`..`/duplicate/size-cap archive rejection (leaving surrounding files untouched), concurrent install lock, `--force` rollback, default-uninstall refusal, `toolchain use` comment-preserving edit & Blood migration notice, Windows `default.txt` + rename-aside recovery, TTY prompt via `Stdio.Capture`, CI/agent env refusal even with TTY, `--check` exits (`0`/`1`/`2`), and `--offline`; add `compat/checks.toml` entry `toolchain-install` with `env.SAUSAGE_HOME = ""` | planned |
| 4 | Release packager & clean-room verifier (`tools/release.ts package\|verify`), `share/skill/` & `share/migrations/UPGRADE.md` generation, bootstrap installers (`tools/install/install.sh`, `tools/install/install.ps1`), pinned Linux build container, `.github/workflows/release.yml`, `sausage.precogg.com` deploy, and ADR 0004/0053/`AGENTS.md` amendments | Slice 3 (plus ADR 0074 lawyer license review before first public publication) | `bun tools/release.ts package && bun tools/release.ts verify <archive>` passes in isolated `SAUSAGE_DIR` with `SAUSAGE_HOME` unset (starter file-list parity, all starter tests, Jolt/net/voice/font/pack-plan/headless-dev fixtures, and clean Linux `glibc`-floor link+run); `install.sh` and `install.ps1` pass end-to-end against local archive fixture; anonymous unauthenticated download verified against published release URLs; `compat/checks.toml` entries `release-package` and `install-script` (with `env.SAUSAGE_HOME = ""`) pass | planned |

## Alternatives considered

- **Installing into `~/.blood/sausage/` and `~/.blood/bin/sausage`:** Rejected. `~/.blood/` is owned by `anomalyco/blood`, which already enforces directory checks (refusing group-writable cache dirs) and could add uninstall/cleanup passes that delete foreign files. Blood also uses `%LOCALAPPDATA%\Programs\Blood\` on Windows, so squatting gives no cross-platform uniformity. Owning `~/.sausage/` with identical internal layout preserves muscle memory without colliding with upstream.
- **Separate proxy binary (like `rustup`):** Rejected. Adds a second binary to build, version, and upgrade; Blood's self-dispatching model gives per-project switching with one executable.
- **Using Blood's `pkg/http/tls` or `std.crypto` for installer verification:** Rejected. Blood `0.0.24`'s `UPGRADE.md` explicitly warns both `std.crypto` and `pkg/tls` are unaudited and not for production. Invoking system `curl`, `sha256sum`/`shasum`/`Get-FileHash`, and `tar` via `std.sys.Process` uses OS-maintained crypto/TLS while keeping `packages/cli` Ring 1.
- **Compiling native deps on every user's machine from source tarballs:** Rejected. Forces game devs to install Bun, CMake, Ninja, and a C/C++ compiler and wait minutes per toolchain install. Shipping deduplicated prebuilt static archives (~26 MB unpacked, ~12–15 MB compressed) makes `sausage new && sausage run` work with only Blood + Clang.
- **Separate downloadable native packs per module (Godot export-template style):** Rejected. Causes missing-template failures in CI and version-skew bugs. Bundling host native static archives keeps one atomic artifact per platform per release.

## Limits & risks

- **Pre-mortem — Private repo blocks anonymous downloads:** Shipping `install.sh` pointing at private `precogg/sausage` causes 404 for every external user. *Mitigation:* Resolve Open Question 1 before Slice 4 and gate publication on an unauthenticated download check.
- **Pre-mortem — `sausage.precogg.com` and archive host drift:** Updating `stable.json` before archives finish uploading (or concurrent tags racing) breaks dual-digest checks. *Mitigation:* Serialize `stable.json` publication, upload immutable assets first, verify published bytes match digests, then advance `versions/v<ver>.json` and `stable.json` last.
- **Pre-mortem — Newer Blood blocks older Sausage game repos:** Installing Blood `0.0.25` as default causes Blood to refuse `workspace.blood` pinned to `0.0.24`. *Mitigation:* `blood_command` passes `BLOOD_TOOLCHAIN=<B>` when the project pin matches the active Sausage release's Blood version, proven by a two-Blood-version test in Slice 2.
- **Pre-mortem — `glibc` mismatch on older Linux distributions:** A `linux-x86_64` archive built on a newer glibc leaks `__isoc23_*` or `_dl_find_object` references inside static `.a` archives and fails when a user links a game. *Mitigation:* Build in a pinned older-glibc container with Clang 16+, check `.a` undefined symbols, and link+run a game inside a clean container at the documented `glibc` floor during `verify`.
- **Pre-mortem — Windows `sausage.exe` locked during self-update or reinstall:** Overwriting a running `.exe` fails with `ACCESS_DENIED`. *Mitigation:* `default.txt` decouples default selection from the executable; `bin\sausage.exe` updates use unique rename-aside (`sausage.<pid>.old`); `--force` reinstall refuses to overwrite the currently running version.
- **Pre-mortem — Partial/corrupted toolchain install on crash or malicious archive:** A killed install or hostile archive could corrupt toolchains or escape staging. *Mitigation:* Pre-extraction member validation (files/dirs only, containment, count/size caps), private `0700` staging dir, ordered `.default.lock` → `.install-<ver>.lock`, atomic commit/rollback transactions.
- **Known boundaries:** Cross-compilation of games for another OS is out of scope for this ADR (each release archive targets host builds; cross-target `vendor/` bundles can be added later without changing this layout). macOS signing/notarization is deferred until `macos-arm64` is proven in [compat/checks.toml](../../compat/checks.toml). Public release is gated on the [ADR 0074](0074-core-and-optional-modules.md) lawyer license review.

## As built
