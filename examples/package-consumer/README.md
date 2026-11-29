# Installed CSSX package consumer

This fixture shows a package installed under `node_modules` with a root token entry and an exact
CSSX subpath export. Its `xessa` conditions select CSSX source files while `default` remains a
JavaScript entry for other tools.

Build it from the repository root:

```sh
bun packages/cli/src/index.ts build --config examples/package-consumer/xessa.config.json
```

The generated stylesheet merges the package button rules before `.page`; the package's `brand`
token is available through `$kit.brand`. The fixture package is checked in locally, so the example
does not fetch or install anything.
