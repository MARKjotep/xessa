# ADR-0027 — CSSX source line comments

**Status:** Accepted  
**Date:** 2026-11-29

## Context

The VS Code language configuration already uses `//` for its line-comment command, and the TextMate
grammar scopes it as a comment. The compiler lexer did not recognize it, however, so a toggled-off
declaration could still reach CSS output as ordinary tokens. CSS itself accepts `/* … */`, not
TypeScript-style `//` comments.

## Decision

1. `//` starts a CSSX source comment at the beginning of a line or immediately after whitespace and
   continues to the next line break. The boundary matches the editor grammar and leaves URL schemes
   such as `https://` intact.
2. The lexer emits a distinct line-comment token. The parser treats it as trivia, so commented code
   has no AST or CSS effect.
3. The formatter preserves line comments as standalone source lines. CSS compilation omits them;
   they are never copied into generated CSS.
4. Block comments retain their existing behavior. Strings and `url(...)` remain opaque to comment
   scanning.

## Consequences

- Cmd+/ can keep inserting `//` for selected CSSX lines; the compiler now agrees with the editor.
- A line comment can comment out a declaration, selector, or directive line without producing CSS.
- Inline trailing comments work after whitespace. `https://` is not mistaken for a comment because
  its slashes immediately follow the scheme colon.
- The parser and formatter preserve source offsets; emitted artifacts continue to contain CSS syntax
  only.
