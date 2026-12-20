# Release checklist (v0.1)

This page records what `bun run release:check` validates, how to publish, and the remaining manual
steps for the package owners.

The **`@xessa/cli@0.1.11`** patch adds manifest-aware output reporting and a no-clobber guard.
The compiler dependency stays pinned to `@xessa/compiler@0.1.9`. The private root and VS Code
extension `xessa.xessaa@0.1.8` retain their versions. Only the CLI tarball is in scope for this patch.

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
4. Package metadata assertion: compiler/CLI/extension names, versions (`0.1.9`, `0.1.11`, `0.1.8`),
   licences, entry points, the CLI's exact `@xessa/compiler` dependency pin, extension icon and the
   `xessa` language contribution with `.cssx` files.
5. `npm pack --dry-run --json --workspace @xessa/compiler` and `@xessa/cli` — assert the tarballs
   contain `package.json`, `README.md`, `LICENSE` and `dist/**`; the CLI must also include its config schema. The compiler tarball must also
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

## Manual release steps

1. Run the aggregate gate above, then pack and inspect the CLI from the repository root.

   ```sh
   mkdir -p dist/release
   npm pack --workspace @xessa/cli --pack-destination dist/release
   tar -xzOf dist/release/xessa-cli-0.1.11.tgz package/package.json
   ```

2. Verify the CLI version is `0.1.11`, the compiler pin is exactly `0.1.9`, and the packaged
   CLI passes the preview and guard checks below in a disposable project.
3. When publication is authorized, confirm the version is still available and publish the
   reviewed archive with `npm publish ./dist/release/xessa-cli-0.1.11.tgz --access public`.
   The compiler and Marketplace extension have separate release cycles.

## Post-release checks

From a clean environment with no workspace symlinks:

```sh
npm view @xessa/compiler@0.1.9 version
npm view @xessa/cli@0.1.11 version
cd "$(mktemp -d)"
npm init -y
npm install @xessa/cli@0.1.11
npx @xessa/cli --version             # 0.1.11
```

In a disposable project, build a CSSX rule, append a comment to the generated CSS and run
`xessa build --dry-run --output-status --json`. Expect `modified` and the source path in `owner`.
Run `xessa build --no-clobber` and confirm exit 1 with unchanged CSS and manifest bytes.
Restore the generated CSS, edit the source and confirm the guarded build succeeds.

- The unscoped `xessa` package is not published; `npx @xessa/cli` resolves the CLI package, and after
  installing `@xessa/cli` the local `xessa` bin is available in the project.
- Run the [usage guide](usage.md) quick start end to end with `xessa build`/`check`/`format --check`.
- Record actual outputs in `.ai/reports/`; never claim a publish before it succeeds.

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
| Repository root | private workspace package `xessa`, `0.1.1` (not published; npm rejected the unscoped name as too similar) |
| `@xessa/compiler` | `0.1.9` pinned compiler for this candidate |
| `@xessa/cli` | `0.1.11` candidate, pins published `@xessa/compiler@0.1.9` |
| VS Code extension | marketplace `name: xessaa`, `version: 0.1.8` (unchanged), publisher `xessa`, `icon: media/icon.png`, language `xessa` with `.cssx` |
| Language service | `@xessa/language-service` `0.1.0`, `private: true` (internal editor service, not an npm artifact) |
| Diagnostics | `XESSA####` (unchanged) |

## Root package

The repository root is a **private, unpublished workspace package** (`"private": true`). npm rejected
the unscoped `xessa` name under its name-similarity policy, so the root declares no `bin`, `files` or
`publishConfig` and has no publish step. The old root pointer stub and root `.npmignore` were removed
with the abandoned root tarball.

The CLI is **`@xessa/cli`** (`bin.xessa` → `dist/index.js`); the local `xessa` command comes from that
package after installing it. The root has no dependencies and no build step.

## Extension packaging (vsce)

`vsce` requires an unscoped lowercase extension `name` (`^[a-z0-9][a-z0-9-]*$`). The manifest is
named `xessaa`; `displayName` is `Xessa CSS`. The extension also ships `LICENSE` and the Xessa brand
assets (`icon.png`, `media/icon.png`, `media/file-icon.png`).
`packages/vscode/.vscodeignore` excludes `src/`, `test/` and `tsconfig.json`; the VSIX carries the
runtime payload (`out/`, `dist/`, `syntaxes/`, `media/`, `language-configuration.json`).

Historical packaging example for extension 0.1.2

```text
$ cd packages/vscode && bunx @vscode/vsce package --no-dependencies
DONE  Packaged: packages/vscode/xessa-0.1.2.vsix (17 files, 231.8 KB)
```

The `*.vsix` pattern is gitignored.

## Tarball contents

`release:check` asserts each package tarball contains `package.json`, `README.md`, `LICENSE` and
`dist/**`; the compiler tarball additionally ships `SPECIFICATION.md` and the full `docs/` tree,
generated from the repository at pack time. Package-level `README.md` and `LICENSE` copies exist so
npm tarballs are self-describing. Only the two scoped packages are packed; the private root has no
tarball.

Historical package inventory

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
