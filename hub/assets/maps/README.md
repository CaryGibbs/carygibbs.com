# Country maps and outlines

Made Dec 2026 from Natural Earth 1:50m country boundaries (public domain) via the
world-atlas package (ISC licence, see LICENSE-world-atlas.txt).

- world.svg: every country as a path with its ISO code as the id (Natural Earth projection,
  1000 x 520). pics.js draws a zoomed view with `<use href="world.svg#code">`.
- outlines/{code}.svg: each country on its own, equal-area projection centred on it.
- ../../map-meta.js: each country's box and centre on world.svg.

The Worker's CH_MAPS list must match these codes.
