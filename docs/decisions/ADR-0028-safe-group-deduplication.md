# ADR-0028 — Safe exact duplicate pruning during group expansion

**Status:** Accepted  
**Date:** 2026-11-29

## Context

Group expansion preserves defaults followed by composition and use-site declarations. This ordering
is needed for distinct CSS values, fallback chains, `!important`, conditions and shorthand/longhand
interactions. It can also emit an identical declaration more than once when the same declaration is
repeated across a group composition or at the use site.

## Decision

1. Pruning applies only inside the complete declaration sequence produced by one group use site. It
   does not rewrite unrelated declarations authored directly in the surrounding rule.
2. Two declarations are exact duplicates only when their authored property, base value, importance,
   and full ordered variant chains (aliases, values and per-segment importance) match exactly.
3. Keep the last copy, and remove an earlier copy only when every intervening declaration is in a
   disjoint, known property family. The family classifier used by the cascade-safe merge pass treats
   `all`, `var()` and unknown vendor properties as barriers. Same-family shorthands/longhands also
   block pruning, preserving fallback order.
4. Do not prune declarations containing compile-time `$` references or block comments. References
   may resolve differently by authored module; comments carry source information. Different values,
   conditions, variants and `!important` states are never collapsed.

## Consequences

- Exact, safe repeats in expanded groups emit once, with the most-derived source span retained.
- Distinct repeated properties remain as authored and continue to rely on the native CSS cascade.
- Group-free sources and declarations outside group expansion remain byte-identical.
- The property-family classifier is intentionally conservative: uncertain interactions prevent
  pruning rather than risking a cascade change.
