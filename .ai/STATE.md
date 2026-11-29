# Execution state

- **Current objective:** Prepare and publish patch versions for nested group composition support and
  related VS Code editor fixes.
- **Architecture / public contracts:** Nested `@group` composition is supported in definitions;
  use-site group bodies remain declarations only. Group completion avoids a duplicate block when `{}`
  already follows the cursor.
- **Baseline / revision:** Previous implementation commit `9fb807d` is pushed to `main`. Current patch
  candidates: compiler `0.1.6`, CLI `0.1.6` (pinned to compiler `0.1.6`), VS Code extension `0.1.4`.
- **Tasks:** Release patch implementation | VERIFIED | root; commit and push | DONE at `e161e59`;
  publish npm and Marketplace artifacts | BLOCKED pending account authentication.
- **Verification:** `bun run release:check` passed: 1,457 unit tests, 2 opt-in soak skips, 0 failures;
  96 browser tests; compiler/CLI builds; all nine examples; package dry runs; VSIX packaging. VS Code
  host test passed 15 scenarios and 1,006 assertions. One prior run had a transient zero-change-event
  performance assertion; the isolated rerun and complete gate both passed.
- **Fixture launcher diagnosis:** Sandboxed Launch Services access aborts the cached macOS Code app
  before JavaScript starts. The host test now uses a separate probe profile and runs the fixture host
  with an isolated user-data/extensions profile. UI fixture lookups now use extension manifest name
  `xessaa`.
- **Publish results:** npm compiler and CLI `0.1.6` remain unpublished (registry returned 404 after npm
  required an OTP); VSIX Marketplace publish was rejected because the configured PAT lacks publisher
  authorization. No credentials or OTP were stored in the repository.
- **Next:** Refresh npm publish authorization and the Marketplace PAT for publisher `xessa`, then
  publish compiler, CLI, and VSIX in dependency order and record registry/Marketplace state.
