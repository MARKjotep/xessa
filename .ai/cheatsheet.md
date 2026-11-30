# Xessa command cheat sheet

Run these commands from the repository root unless a command changes directory.

## Build an example

Use the source CLI while developing:

```sh
cd examples/portfolio
bun ../../packages/cli/src/index.ts build
```

Or use the installed CLI from an example folder:

```sh
cd examples/portfolio
xessa build
```

The project CLI discovers `.cssx` files under that example's package boundary. Other useful
commands from an example folder:

```sh
xessa check
xessa watch
xessa format --check
```

## Open an example in a VS Code Extension Development Host

Build the extension, then launch a separate VS Code window with the extension loaded from this
checkout and the example folder as the workspace:

```sh
bun run --cwd packages/vscode build
code --new-window \
  --extensionDevelopmentPath="$PWD/packages/vscode" \
  "$PWD/examples/portfolio"
```

Use another path under `examples/` to open a different sample. After changing the extension
grammar or code, rebuild it and restart the development host.

## Package and install a VSIX

Build and package the local extension:

```sh
bun run --cwd packages/vscode build
cd packages/vscode
bunx @vscode/vsce package --no-dependencies
cd ../..
```

Install the resulting VSIX into your regular VS Code profile:

```sh
code --install-extension packages/vscode/xessaa-0.1.5.vsix --force
```

The filename uses the extension's current manifest version. Check
`packages/vscode/package.json` if the version has changed. You can also use **Extensions → … →
Install from VSIX**.

## Validate a release

Run the complete release gate before publishing. It verifies the code, browser suite, package
contents, example builds and VSIX packaging. It does not publish:

```sh
bun run release:check
```

Check the versions and CLI's exact compiler dependency pin in
`packages/compiler/package.json`, `packages/cli/package.json`, and `packages/vscode/package.json`.
The compiler and CLI versions must match. Confirm npm authentication with `npm whoami`.

## Publish compiler and CLI to npm

Publish the compiler first, then the CLI that depends on it:

```sh
npm publish --workspace @xessa/compiler --access public
npm publish --workspace @xessa/cli --access public
```

Each version can be published only once. Before publishing, confirm that the intended version has
not already been released, the CLI pins that exact compiler version, and `bun run release:check`
passes. The unscoped repository package `xessa` is private and is not published.

Confirm the published versions and CLI dependency afterward:

```sh
npm view @xessa/compiler version
npm view @xessa/cli version dependencies
```
