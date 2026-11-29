# ADR-0026 — Resolve installed CSSX packages through `@use`

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

CSSX modules are currently imported with workspace-contained relative paths. Reusable design
systems need a stable way to expose source modules to consumer projects while keeping the compiler
filesystem-injected, deterministic and safe to use in editor processes.

## Decision

`@use` keeps its existing string syntax. Relative strings retain their current behavior. A bare
specifier names a locally installed npm package and may include a package subpath:

```cssx
@use "@acme/design-system" as ds;
@use "@acme/design-system/button" styles;
```

Resolution searches `node_modules` directories from the importing file's directory to the
configured workspace root, choosing the nearest installed package. It never searches above that
root, accesses a registry, runs package scripts or evaluates package code. Scoped package names
use `@scope/name`; malformed names and empty, dot or traversal subpath segments are errors.

When `package.json` has `exports`, it is authoritative. Root and exact subpath entries are
supported. A direct string target or a condition object is accepted; `xessa` is selected before
`default`. Missing conditions, arrays, wildcard maps and unexported paths are rejected. Targets
must be relative package paths ending in `.cssx`; JavaScript `main`, `module` and `types` fields
are never used as fallbacks. When `exports` is absent, an explicit `.cssx` subpath is allowed, but
a package-root import is rejected because no root entry was declared.

The selected file is canonicalized and must remain inside both its package and the workspace.
Resolved files use the ordinary module graph, cache, cycle checks, token/group visibility,
`styles` merge, diagnostics, dependency tracking and editor navigation. Package resolution errors
use `XESSA2001` at the importing `@use` statement.

## Consequences

- Package authors can publish CSSX source beside JavaScript exports using the `xessa` condition.
- Consumers install packages through their package manager; Xessa itself performs only local reads.
- Yarn Plug'n'Play, registry resolution, arbitrary Node conditions, wildcard export maps, arrays,
  and imports whose selected target is not `.cssx` remain unsupported.
- Symlinked package sources whose canonical path leaves the workspace are rejected.
