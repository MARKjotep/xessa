# Release checklist (v0.1)

This page records what `bun run release:check` validates, how to publish, and the remaining manual
steps for the package owners.

**Current CLI release:** `xessa@0.1.9` is the unscoped CLI candidate, pending registry approval.
It depends on the existing `@xessa/compiler@0.1.9`. The scoped CLI `@xessa/cli@0.1.9` remains
available. The root is private as `xessa-workspace`; the VS Code extension is separate.

Source files use the `.cssx` extension; the language ID, packages, CLI command and diagnostics stay
Xessa ([ADR-0013](decisions/ADR-0013-cssx-file-extension.md)).

## Aggregate gate

```sh
bun run release:check
```

It runs, in order:

1. `bun run verify` — typecheck, Biome and the full unit/integration/extension-provider suite.
2. `bun run test:browser` — Playwright computed-style gate (Chromium required; Firefox/WebKit when
   installed).
3. `bun run --cwd packages/compiler build` and `bun run --cwd packages/cli build` — emit `dist`.
4. Package metadata assertion: compiler/CLI/extension names, versions (`0.1.9`, `0.1.9`, `0.1.7`),
   licences, entry points, the CLI's exact `@xessa/compiler` dependency pin, extension icon and the
   `xessa` language contribution with `.cssx` files.
5. `npm pack --dry-run --json --workspace @xessa/compiler` and `xessa` — assert the tarballs
   contain `package.json`, `README.md`, `LICENSE` and `dist/**`. The compiler tarball must also
   contain `SPECIFICATION.md` and the `docs/` tree (including `docs/decisions/`), generated from the
   repository at pack time by `scripts/sync-package-docs.mjs`.
6. Build all ten examples through the CLI (`basic`, `responsive`, `variables`, `jsx`,
   `custom-output`, `overrides`, `groups`, `portfolio`, `modules`, `package-consumer`). Each example uses
   `--config examples/<name>/xessa.config.json` only when that file exists; config-less examples run
   `xessa build` from the example directory, which discovers the default `**/*.cssx` scope under the
   example's own `package.json` boundary ([ADR-0023](decisions/ADR-0023-zero-config-defaults.md)).
7. `bun run --cwd packages/vscode build` and `bunx @vscode/vsce package --no-dependencies` in
   `packages/vscode`; the gate fails if packaging fails, and the produced `xessaa-<version>.vsix` is
   the release artifact.

Each sub-result is printed. `release:check` does not publish anything and does not commit.

## Publish the CLI

Build both workspaces and pack only the CLI artifact. Compiler `0.1.9` already exists on npm;
do not publish it again. Do not publish the root, the old scoped CLI or the extension for this move.

```sh
bun run --cwd packages/compiler build
bun run --cwd packages/cli build
npm pack --workspace xessa --ignore-scripts
npm stage publish ./xessa-0.1.9.tgz --tag latest
```

Review and approve that stage with npm two-factor authentication. If npm rejects the unscoped
name under its name-similarity rules, keep the scoped package available and resolve the name
with npm Support before promoting the unscoped release.

## Post-release checks

From a clean directory, verify the registry integrity against the reviewed tarball, then run
`npm view xessa@0.1.9 dependencies dist.integrity`, `npx xessa@0.1.9 --version`, and
`bunx xessa@0.1.9 --version`. Confirm a simple `.cssx` file compiles to CSS and a class map.

### 0.1.2 registry audit (2026-11-27)

| Check | Result |
|---|---|
| `npm view @xessa/compiler version` | `0.1.2` (`latest`), published `2026-11-27T06:48:43Z`, **436 files**, `gitHead 2e2febe` |
| `npm view @xessa/cli version` | `0.1.2` (`latest`), published `2026-11-27T06:46:27Z`, **89 files**, `gitHead 2e2febe`, dependency `@xessa/compiler: 0.1.2` |
| `npm view xessa version` | **404** — unscoped root stays private/unpublished |
| Clean install (`npm i @xessa/cli@0.1.2` in a fresh directory) | 2 packages, 0 vulnerabilities; `npx @xessa/cli --version` → `0.1.2`; `bunx @xessa/cli@0.1.2 --version` → `0.1.2` |
| Installed compiler payload | `node_modules/@xessa/compiler/package.json` `0.1.2`; `SPECIFICATION.md`, `docs/grammar.md` and `docs/decisions/ADR-*.md` present |
| Smoke build | `npx @xessa/cli build` on a one-file `.cssx` emitted `generated/styles/button.css` + `generated/maps/button.map.js` (`.ui-button` rule) with exit 0 |

Full evidence: `.ai/reports/XESSA-0.1.2-PUBLISHED.md`. The published 0.1.2 tarball READMEs were packed
from `2e2febe` and still say "release-ready, not yet published"; this is cosmetic and is deferred to a
future `0.1.3` docs patch — **do not republish 0.1.2**.

## Versions, names and identity

| Artifact | Value |
|---|---|
| Repository root | `xessa-workspace` (private, never published) |
| CLI | `xessa@0.1.9` (candidate), `bin.xessa` → `dist/index.js` |
| Compiler | Existing `@xessa/compiler@0.1.9` dependency and standalone API |
| Prior CLI | Existing `@xessa/cli@0.1.9`; unchanged |
| VS Code | `xessaa@0.1.7` under publisher `xessa`; not part of this npm release |
| Language service | Private, internal editor implementation |
| Diagnostics | `XESSA####` (unchanged) |

## Extension packaging (vsce)

`vsce` requires an unscoped lowercase extension `name` (`^[a-z0-9][a-z0-9-]*$`). The manifest is
named `xessaa`; `displayName` is `Xessa CSS`. The extension also ships `LICENSE` and the Xessa brand
assets (`icon.png`, `media/icon.png`, `media/file-icon.png`).
`packages/vscode/.vscodeignore` excludes `src/`, `test/` and `tsconfig.json`; the VSIX carries the
runtime payload (`out/`, `dist/`, `syntaxes/`, `media/`, `language-configuration.json`).

Recorded output of the packaging step:

```text
$ cd packages/vscode && bunx @vscode/vsce package --no-dependencies
DONE  Packaged: packages/vscode/xessa-0.1.2.vsix (17 files, 231.8 KB)
```

The `*.vsix` pattern is gitignored.

## Tarball contents

`release:check` asserts each package tarball contains `package.json`, `README.md`, `LICENSE` and
`dist/**`; the compiler tarball additionally ships `SPECIFICATION.md` and the full `docs/` tree,
generated from the repository at pack time. Package-level `README.md` and `LICENSE` copies exist so
npm tarballs are self-describing. Only the CLI and compiler are packable; the private root has no
tarball.

| Artifact | Version | Files | Payload |
|---|---|---|---|
| `xessa-compiler-0.1.2.tgz` | `0.1.2` | **436** | `dist/**`, `src/**`, `package.json`, `README.md`, `LICENSE`, `SPECIFICATION.md`, `docs/**` (generated at pack time) |
| `xessa-cli-0.1.2.tgz` | `0.1.2` | **89** | `dist/**`, `src/**`, `package.json`, `README.md`, `LICENSE`; packed dependency `@xessa/compiler: 0.1.2` |
| `xessa-0.1.0.vsix` | `0.1.0` | **17** / 225.99 KB | `out/`, `dist/`, `syntaxes/`, `media/`, `language-configuration.json`, `LICENSE`, `README.md` |

The published 0.1.1 compiler tarball predates the packaged docs (403 files); 0.1.2 is the first
release whose compiler tarball carries the specification and docs (436 files). Do not republish 0.1.1.

The prepared `0.1.4` pack dry-runs are `xessa-compiler-0.1.4.tgz` (437 files — 0.1.2 plus
`docs/decisions/ADR-0025-group-composition.md`) and `xessa-cli-0.1.4.tgz` (89 files).

## Framework note

The extension-host smoke suite depends on `@vscode/test-electron 2.5.2`. On macOS with VS Code
1.147.0, the package's default launcher resolution looks for `…/MacOS/Electron`, but VS Code 1.147
ships only `…/MacOS/Code`. The repository test orchestrator resolves the executable itself and
passes `vscodeExecutablePath`.

## Failure rules

- **Published versions are immutable.** Never `npm unpublish` or withdraw. A bad release is
  superseded by a new version, never removed.
- If one package succeeds and the next fails, record exactly what shipped where and retry the
  remaining package.
- If the failure is auth/transient, retry the same version. If code must change in an
  already-published package, bump that package (and the CLI, whose dependency is pinned to the
  published compiler version).
- Record the outcome, version and any partial state in `.ai/reports/` immediately.

## Rollback

Artifacts are generated deterministically. To revert a bad build, restore the previous source and run
`xessa build` again; last-good outputs are retained on errors. `xessa clean` removes only
manifest-owned files that have not been edited. Publishing cannot be rolled back — use a new version.
