# Installed CSSX package consumer

This fixture shows an installed package and a local CSSX module resolved through a TypeScript path
alias. The package has a root token entry and an exact CSSX subpath export; its `xessa` conditions
select CSSX source files while `default` remains a JavaScript entry for other tools. The
`@/local-tokens.cssx` import resolves through `tsconfig.json`'s `@/*` mapping.

Build it from the repository root. Rebuild the compiler first so the CLI picks up the current
`tsconfig` alias resolver:

```sh
bun run --cwd packages/compiler build
bun packages/cli/src/index.ts build --config examples/package-consumer/xessa.config.json
```

The generated stylesheet merges the package button rules before `.page`; the package's `brand`
token is available through `$kit.brand`, and the local module's `surface` and `accent` tokens are
available through `$local`. The fixture package is checked in locally, so the example does not
fetch or install anything.
