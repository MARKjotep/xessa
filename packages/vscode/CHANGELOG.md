# Changelog — Xessa for VS Code

## 0.1.8 — 2026-12-12

- CSSX declarations keep their normal highlighting when a quoted value or an inline block comment
  contains braces. Nested selectors still receive selector highlighting.
- Toggle Line Comment completes its edit before the command returns and only applies to CSSX
  editors. Other languages keep their normal comment shortcut.

## 0.1.7 — 2026-12-05

- Runtime token property declarations are colored orange: `@runtime` names and `$token:` /
  `$ns.member:` property overrides carry `variable.other.declared.runtime.xessa`, and the extension
  contributes `#D18616` for that scope through `configurationDefaults`, so they separate from common
  property names. A user `editor.tokenColorCustomizations` rule still wins.
- Local VSIX patch release; Marketplace publication remains a separate step.

## 0.1.6 — 2026-12-01

- Highlight runtime token property declarations such as `$theme.canvas:` with variable scopes.
- Color `:root` with selector names in selectors such as `:root[data-theme="light"]`.
- Local VSIX patch release; Marketplace publication remains a separate step.

## 0.1.5 — 2026-11-30

- `@use` resolves non-package imports through TypeScript `paths` and `baseUrl` settings.
- Pseudo-class highlighting accepts selectors such as `button:focus-visible`.
- Vendor-prefixed pseudo-elements such as `body::-webkit-scrollbar` receive pseudo-element scopes.
- Local VSIX patch release; Marketplace publication remains a separate step.

## 0.1.4 — 2026-11-29

- Replacing a group member name preserves the existing group block.
- Nested `@group` composition names inside definitions receive group syntax highlighting.
- Cmd+/ line comments now agree with compiler behavior: `//` lines are ignored by compilation and
  kept by formatting.
- Cmd+/ keeps a trailing group or selector closing brace outside the line comment.
- Auto-format keeps adjacent group use sites together inside selector bodies and group definitions,
  preserves top-level group spacing, and prints empty groups as `@group.name {}`.
- The `styles` clause in `@use` is highlighted, and imported keyframe references are documented and
  highlighted as `$keyframes.<name>`.
- Multiline selector lists keep selector colors on every line.
- Patch release for group-composition editor fixes.

## 0.1.3 — 2026-11-29

- Package imports resolve through the compiler module graph for token, group and keyframe editor
  features; package manifest changes refresh open CSSX documents.
- Local VSIX patch release for CSSX package resolution; Marketplace publication remains deferred.

## 0.1.2 — 2026-11-28

- Composed group defaults flow into use sites; hover and derived-definition labels show the
  effective defaults and composition sites are labelled separately.
- Definition, references and rename follow composition sites, and definition/references cover
  `@group.<name>` and `@keyframes <name>` declarations, their references and exact `animation-name`
  values; keyframe rename works from the `animation-name` value.
- `@group`, `$keyframes.` and imported `$alias.` completions reopen the member list immediately, and
  `@lg+` continues a media alias chain.
- No compiler, CLI or dependency change; local VSIX only, Marketplace publication still deferred.

## 0.1.1 — 2026-11-28

- `@group` use sites show the overridden default as a dim italic `// <default>` ghost after the
  declaration; the new `xessa.editor.groupOverrideHints` setting picks `always` (default),
  `inside` or `off`. Ghosts are decoration-only and never modify the document.
- `var($runtimeToken, fallback)` now names the emitted custom property, so runtime tokens complete,
  hover and diagnose in the editor like any other token.
- Retired the chick mascot: the app icon is now the X/S monogram, and `.cssx` files use the transparent
  Xessa main-logo file icon in both light and dark themes.

## 0.1.0 — 2026-11-25

First MVP release candidate.

- Marketplace identity: unscoped `xessa` name, `0.1.0`, X/S monogram app icon and `.cssx` file icons
  for light and dark themes.
- Registers the `xessa` language and `.cssx` files with a standalone TextMate grammar and language
  configuration (comments, brackets, auto-closing pairs, indentation).
- Diagnostics from a tolerant parse plus an in-memory compile, debounced at 150 ms with stale-version
  discard; XESSA codes with exact spans.
- Completions for properties, values, media aliases (built-in, project and `@media-types`), `$` tokens
  and namespace members, `@setup` keys, `@use` paths, selectors and pseudo-classes.
- Hover for token values, media conditions and generated class names; definition, references,
  single-file token rename, color provider and outline.
- Commands: Compile File, Build Project, Preview Compiled CSS, Open Generated CSS, Open Class Map,
  Check Project; status bar and `Xessa` output channel.
- Multi-root nearest-config resolution, workspace-trust respect, and compile-on-save **off by
  default** (`xessa.compileOnSave`).
- Preview compiles in memory to a read-only `xessa-preview:` document and never writes.
- Known gaps: property hover is empty and property/value completion lists are curated (no CSS
  language-service projection); cross-module rename and class rename across JSX are refused; source
  maps are not emitted yet.
