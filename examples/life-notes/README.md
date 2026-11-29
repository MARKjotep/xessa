# Small Hours — life notes

A small editorial blog built around one constraint: every reusable component style is a declaration
group in `src/groups.cssx`. The consuming stylesheet, `src/blog.cssx`, imports that single group
library and applies the groups to the page's components. It includes a responsive masthead, illustrated
feature story, five-entry journal grid, pull quote, newsletter panel and footer.

The five fictional entries are about attention, solitude, beginning again, making room and finding
home in an ordinary day. The illustrations are inline SVG in `index.html`, so the example has no
external image or font dependency.

## Build and view

From the repository root:

```sh
(cd examples/life-notes && bun ../../packages/cli/src/index.ts build)
```

Then serve the example folder and open the local page:

```sh
(cd examples/life-notes && python3 -m http.server 4173)
# open http://127.0.0.1:4173/
```

The generated stylesheet and class map are committed under `generated/`. Rebuilding rewrites them
from the CSSX sources.

## Group library

`src/groups.cssx` defines the entire style vocabulary in one place: foundational surface, pill,
eyebrow, body-copy and display-copy groups; page shell and masthead groups; hero, story-card, cover,
metadata, category and author groups; buttons, quote, newsletter, footer and accessibility helpers.
Several components compose foundational groups, such as `button-outline`, `story-card`, `story-title`,
`category` and `newsletter-panel`. The entry then uses those definitions through ordinary `@group`
use sites and adds local layout, colors, breakpoints and interaction states.

The example uses native CSS pseudo-classes such as `:hover`, `:focus-visible` and `:focus-within`,
the documented built-in `@sm`/`@md` breakpoints, and `@reduced` for reduced-motion preferences. Group
definitions remain declarations-only; all selectors and responsive behavior belong to the consuming
stylesheet.
