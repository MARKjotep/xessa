# Masterplan — CSSX package resolution for `@use`

**Status:** Implemented; focused acceptance verified. The full suite after T003 reports five
remaining host/watch failures. See `.ai/reports/T003.md`.
**Scope:** Resolve installed npm packages that expose `.cssx` modules through the existing `@use` graph.

## Goal

Allow a project to consume a reusable CSSX design-system package with source imports such as:

```cssx
@use "@acme/design-system/button" styles;
```

The import should participate in the existing module graph: token and group visibility, optional
rule merging, cascade order, diagnostics, dependency tracking, and editor navigation should work as
they do for relative `.cssx` imports.

## Current foundation

- `@use` currently resolves a relative path from the importing file. The compiler rejects workspace
  escapes and canonical symlink escapes ([ADR-0007](../docs/decisions/ADR-0007-workspace-root-and-containment.md)).
- `@use "…" styles` merges rules and exposes the imported module's groups and transitive style
  dependencies ([ADR-0014](../docs/decisions/ADR-0014-rule-merge-imports.md),
  [usage guide](../docs/usage.md#28-imports-and-rule-merging-styles)).
- Group composition is already supported inside group definitions; normal selectors and nested
  selectors remain the place for designed component rules ([ADR-0025](../docs/decisions/ADR-0025-group-composition.md)).
- The graph is filesystem-independent and operates through `ModuleHost`; the Node/Bun host is the
  default adapter ([graph resolver](../packages/compiler/src/resolver/graph.ts),
  [host contract](../packages/compiler/src/types/options.ts)). Existing user changes in `AGENTS.md`,
  the deletion of `opencode.jsonc`, and `.ai/START-PROMPTS.md` are outside this plan.

## Requirements

1. Keep all current relative imports byte-for-byte and behaviorally compatible.
2. Accept scoped and unscoped npm package specifiers, with an optional package subpath.
3. Resolve only locally installed packages; do not access a registry, run package scripts, or load
   executable package code.
4. Search `node_modules` ancestors from the importing file up to the configured workspace root.
   Do not search outside that root.
5. Treat the resolved `.cssx` file as an ordinary graph module so token-only and `styles` behavior,
   groups, composition, cycles, source spans, class maps, and dependency reporting remain consistent.
6. Preserve lexical and canonical workspace containment checks, including symlink checks, before a
   package source enters the graph.
7. Keep resolution deterministic and host-injected. Prefer the existing `ModuleHost` operations;
   add a host API only if the implementation demonstrates a capability the current contract cannot
   express.
8. Report package-resolution failures as `XESSA2001` at the importing `@use` span, with actionable
   messages and the same recovery behavior as existing unresolved imports.

## Proposed public contract

### Import syntax

Keep the existing string form and modifiers. A package import can be token-only or rule-bearing:

```cssx
@use "@acme/design-system/tokens" as ds;
@use "@acme/design-system/button" styles;
```

The `as` alias continues to namespace token references. It does not create a group namespace;
groups keep their existing unqualified visibility rules.

### Package entry points — recommendation to confirm before implementation

Use `package.json` `exports` as the package's public boundary. For v1, support root and exact
subpath entries whose selected target is a `.cssx` file. Prefer an `xessa` conditional target when
present, then `default`; reject a selected target that is not `.cssx`. If `exports` is present, do
not bypass it to read an unexported file. When `exports` is absent, permit an explicit `.cssx`
subpath inside the package directory; require the root entry to be declared explicitly.

Example dual-purpose package:

```json
{
  "exports": {
    ".": {
      "xessa": "./src/index.cssx",
      "default": "./dist/index.js"
    },
    "./button": {
      "xessa": "./src/button.cssx",
      "default": "./dist/button.js"
    }
  }
}
```

This gives CSSX a stable package entry while retaining ordinary JavaScript exports. The exact
`exports` subset (including whether to support wildcard subpaths and arrays in v1) must be settled
in an ADR before implementation. The recommendation is exact keys, string targets, and conditional
objects with only `xessa` and `default`; defer wildcard mappings and arrays until there is a concrete
package that needs them.

### Resolution and safety

- Classify relative specifiers (`./`, `../`) through the existing resolver; classify bare specifiers
  as package requests. Reject absolute paths, malformed scoped names, empty package names, and
  traversal segments in package subpaths.
- Resolve the closest matching `node_modules/<package>` while walking importer ancestors, stopping
  at `workspaceRoot`.
- Resolve root/subpath through the package export map when one exists. For a package without an
  export map, accept only explicit `.cssx` subpaths. Do not infer JS `main`, `module`, or `types`
  fields as CSSX sources.
- Canonicalize the selected target, then apply the existing workspace-containment policy. Symlinked
  packages whose canonical target escapes the workspace remain rejected.
- Do not add network fetching, install behavior, Yarn Plug'n'Play, arbitrary Node condition
  evaluation, package script execution, or non-CSSX imports in this milestone.

## Data flow and code areas

1. `packages/compiler/src/resolver/graph.ts` distinguishes relative and bare package specifiers,
   resolves the package target, and passes the resulting canonical file through the existing
   load/cache/parse/graph path.
2. `packages/compiler/src/resolver/paths.ts` gains pure helpers for parsing package names,
   validating subpaths, and building candidate paths. It remains independent of Node APIs.
3. Package manifest reads use the injected `ModuleHost.readFile` and `fileExists`; package CSSX
   reads use the existing graph loader. Keep parsing and diagnostic spans attached to the original
   `@use` item.
4. `packages/compiler/src/index.ts` dependency recording, `packages/language-service/src/`, and
   `packages/vscode/src/` are audited so package modules appear in dependency tracking and use the
   same graph resolution for diagnostics, navigation, completion, and refresh behavior.
5. `SPECIFICATION.md`, `docs/usage.md`, `docs/known-limitations.md`, relevant ADRs, compiler/CLI
   package READMEs, and a small package fixture/example document the stable author and consumer
   contract.

## Milestones and dependencies

### M0 — Freeze the package contract (approved)

- Use existing `@use` string syntax for scoped/unscoped package names and optional subpaths.
- Use `package.json` `exports`; prefer an `xessa` condition, then `default`, require `.cssx` targets,
  and never bypass exports. Support exact keys, direct string targets, and conditional objects with
  `xessa`/`default`; defer wildcard mappings and arrays.
- Record the decision in a new ADR; update grammar/spec only if the source-level syntax needs a
  change (the proposed syntax reuses the existing string specifier and needs no grammar change).
- Acceptance: examples for root, subpath, scoped name, token-only import, and `styles` import are
  unambiguous; unsupported export forms and security boundaries are specified.

### M1 — Implement compiler package resolution

**Status:** Implemented and covered by focused resolver tests.

- Add pure specifier classification and package-name/subpath validation.
- Find package candidates only within the workspace and resolve the approved manifest entry form.
- Integrate the target with canonicalization, containment, graph caching, cycles, and deterministic
  `XESSA2001` diagnostics.
- Acceptance: resolver tests cover scoped/unscoped names, nearest package selection, root/subpath,
  both `styles` modes, exported/unexported paths, malformed manifests, missing files, traversal,
  symlink escape, package cycles, repeated imports, and preservation of relative-import behavior.

### M2 — Integrate editor and dependency behavior

**Status:** Implemented and covered by focused analysis/invalidation tests. The CLI exposes package
manifest watch dependencies; a full CLI watch event run remains unverified because the existing
watch tests time out in this environment.

- Confirm the language service and VS Code use the same compiler graph and package-aware host
  behavior; update adapters only where required.
- Ensure imported package files participate in dependency lists, watch refreshes, diagnostics,
  Go to Definition, Find All References, rename scope, and group/keyframe visibility according to
  existing rules.
- Acceptance: targeted language-service tests verify navigation and refresh through a package
  import; no unsupported editor behavior is claimed.

### M3 — Document and demonstrate package consumption

**Status:** Implemented; the package-consumer fixture builds successfully.

- Add a minimal package fixture with `package.json`, source `.cssx`, and a consumer entry.
- Document package author setup, installation, import syntax, `styles`, exports limitations,
  workspace containment, package manager support, and diagnostics.
- Acceptance: the fixture builds from its consumer workspace using the repository CLI and produces
  the expected merged CSS/class map; docs distinguish local package resolution from registry
  installation.

## Validation plan

Use the project commands already declared in `package.json`:

- Target resolver/compiler tests: `bun test tests/compiler/resolver.test.ts tests/compiler/modules.test.ts`
- Target language-service tests: select the affected existing test files after implementation
- Type checks: `bun run typecheck`
- Lint: `bun run lint`
- Full suite at integration: `bun test` (or `bun run verify` for typecheck + lint + tests)
- CLI package fixture build: run the fixture's documented repository CLI command

Validation must distinguish package-specific acceptance from the existing runner/host failures.
The implementation run passed targeted package tests, typecheck, lint, and the consumer fixture;
the full suite reported five failures documented in `.ai/reports/T001.md`.

## Risks and controls

| Risk | Control |
|---|---|
| Package lookup escapes the intended workspace through traversal or symlinks | Validate specifier segments and check both lexical and canonical paths against `workspaceRoot`. |
| Resolver accidentally bypasses package encapsulation | When `exports` exists, resolve only declared public entries; report blocked subpaths. |
| Node's full exports algorithm becomes a large compatibility surface | Ship an explicitly documented subset first; reject unsupported forms instead of guessing. |
| Package source paths break source maps or dependency watchers | Keep canonical package paths as graph identities and verify projected dependency/source paths in integration tests. |
| Editor imports diverge from CLI imports | Reuse the compiler graph and validate the language-service host path before declaring support. |
| Local package-manager layouts differ | Support conventional `node_modules` within the workspace; document PnP and outside-workspace symlinks as unsupported for v1. |

## Non-goals

- Installing packages or contacting npm from Xessa.
- Resolving JavaScript, CSS, Sass, or other executable/source formats through `@use`.
- Replacing relative imports, changing group namespace rules, or changing cascade semantics.
- Publishing a design-system package as part of this compiler feature.
- Implementing complete Node.js package resolution, Yarn PnP, network imports, or arbitrary conditions.

## Ready implementation task

See [T001](tasks/T001.md) for the active implementation task.

## Proposed milestone — Manual themes and selector-local runtime properties

**Status:** Implemented and root-validated. [T008](tasks/T008.md) defines the compiler
contract. [T009](tasks/T009.md) applies it to the portfolio example after T008.

### Current behavior

[`parser/statements.ts`](../packages/compiler/src/parser/statements.ts) parses top-level
`@runtime` definitions. [`parser/rule.ts`](../packages/compiler/src/parser/rule.ts) dispatches
at-keywords in a rule body to the at-rule parser. An in-memory compile at `7f66455` confirmed that
`@runtime.canvas: gold;` and `@runtime.canvas-ex {}` pass through as native at-rules,
`@runtime { … }` inside a rule is interpreted as a media alias, and `$canvas: gold;` currently
leaks the authored property text into CSS.

[`resolver/scopes.ts`](../packages/compiler/src/resolver/scopes.ts) collects runtime definitions.
[`variables/substitute.ts`](../packages/compiler/src/variables/substitute.ts) resolves namespaced
reads in their authoring module. [`variables/runtime.ts`](../packages/compiler/src/variables/runtime.ts)
emits the base and media-specific `:root` rules after resolving same-name providers in merge order.
The portfolio already offers Auto, Light and Dark, but its script reads the CSSOM and copies
custom-property values onto the root element.

### Public contract

- Top-level `@runtime` defines values and their automatic media variants. On the right of a
  declaration, `$theme.canvas` still reads the active custom property through `var(--pf-canvas)`
  for a build with prefix `pf`. `var($theme.canvas, fallback)` continues to resolve the bare name.
- In an ordinary style rule, a whole property name of the form `$canvas` or `$theme.canvas`
  resolves a runtime token using the authoring module and the consuming build's effective prefix.
  It emits the native custom property inside the same selector and condition. The right side
  follows the usual CSSX value rules. Require a semicolon for this form, including on a final
  declaration. No interpolation within property names.
- A reference used only as a property name borrows the name. It contributes no runtime
  definition or root-emission dependency. With two namespaces that resolve to the same CSS
  property, a target-only reference must never change the root winner under ADR-0016. Existing
  root registration from definitions and value reads continues to apply. A namespaced token
  referenced only on the left can therefore have a local value without a generated root value.
- Resolve the left-hand token by member, because one `@use` namespace can contain both
  `@variables` and `@runtime` tokens. Only a token resolved as runtime can supply the property
  name. A compile-time member produces `XESSA2001` at the left-hand reference, for example
  `"$theme.spacing" is defined in @variables. Only @runtime tokens can be used as property names.`
  Unknown references keep their existing resolution diagnostics. Drop the affected declaration
  and keep compiling the rest of the rule. Compile-time tokens still expand normally on the right.
  Keep this form out of token definition blocks, group blocks, keyframes and descriptor blocks.
  Reserve no `@runtime.*` rule-body syntax.

```cssx
/* theme.cssx */
@variables {
  light-canvas: #f8f6f1;
  dark-canvas: #25201e;
}

@runtime {
  canvas: $light-canvas @dark $dark-canvas;
}
```

```cssx
/* Entry or a style-bearing module, using the existing import namespace. */
@use "./theme.cssx" as theme;

html[data-theme="light"] {
  color-scheme: light;
  $theme.canvas: $theme.light-canvas;
}

html[data-theme="dark"] {
  color-scheme: dark;
  $theme.canvas: $theme.dark-canvas;
}

.card {
  background: $theme.canvas;
}

.hello {
  $theme.canvas: gold;
}
```

For a build with prefix `pf`, the last rule emits `.pf-hello { --pf-canvas: gold;
background: var(--pf-canvas); }`. The direct reference uses the local value for that element
and inherits into its descendants. A sibling keeps the root value. An alias that already
resolved `var(--pf-canvas)` on an ancestor inherits its computed value, so components that
need this local shadow should use a direct reference or declare their alias in the same scope.

The explicit light/dark selectors match the root element and outrank generated `:root`
declarations in the same origin, layer and importance, including when an automatic media
query matches. With the attribute missing or set to `auto`, the generated base and system
media rules decide. `color-scheme` also sets the browser's native control appearance in a
forced mode. It does not change `prefers-color-scheme`. Existing component media modifiers
and mixed conditions such as `@md+dark` continue to use the actual media environment. For a
property explicitly bound by a manual root selector, that selector's value wins over a
normal root media variant for that same property. Keep each palette literal once in
`@variables`; the runtime base and `@dark` values and manual selector values reuse those
compile-time tokens. Auto follows the system media query. Explicit attributes select their
palette independent of the system scheme. Use native `--pf-canvas:` on the left when the
prefix is fixed and compiler changes are unnecessary.

### Implementation and acceptance

Reuse the declaration parser, authored spans, resolver and runtime name helper. Resolve the
property during substitution, retaining its selector, condition, importance and source location.
Keep the runtime emitter's provider ordering and rule generation. The compiler task documents the
syntax and verifies existing output, collision behavior, nesting and errors. The example task
replaces CSSOM copying with CSS selectors and verifies the browser matrix for both system
schemes, switching back to Auto, inheritance, siblings and unaffected media conditions.

Baseline at `7f66455`: 134 targeted compiler tests passed. The targeted Playwright command
exited before running tests because its local server could not bind on port 4319. The cause was
not established. See the tasks for the exact commands to run at implementation.
