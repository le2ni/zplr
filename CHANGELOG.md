# Changelog

All notable changes follow Keep a Changelog. ZPLr uses semantic versioning from 0.3.0 onward.

## [Unreleased]

## [0.3.2] - 2026-12-17

### Fixed

- Fixed white gaps where glyph strokes overlap in fonts such as Roboto Black ([#6](https://github.com/le2ni/zplr/issues/6)).

### Security

- Updated the Vite development dependency from 8.3.5 to 8.3.8 to address [GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7).
- Updated the editor to [Nuxt 4.6.4](https://github.com/nuxt/nuxt/releases/tag/v4.6.4) and patched the transitive `semver` and `terser` dependencies in the build toolchain.

## [0.3.1] - 2026-12-13

### Added

- The web editor now supports offline use after the first visit, self-contained label sharing links, and 90° rotation of selected fields.

### Changed

- Standalone builds now open the editor at the site root. The landing page is maintained separately.
- Updated the editor and build dependencies to resolve high and critical audit findings.

### Fixed

- Preserved barcode height across width-only `^BY` updates so QR codes on subsequent labels match the printer's vertical position ([#3](https://github.com/le2ni/zplr/issues/3)).
- Fixed browser imports of `zplr` so bundlers that honor the `browser` condition use the web entry point and avoid Node-only dependencies.
- Corrected `^A` font metrics for proportional resident fonts and character handling for uppercase-only Font H.
- Implemented persistent `^JM` half-density rendering and corrected `^SF` serialization after field decoding.
- Corrected `^FT` continuation, rotated resident-font baselines, block/graphic/barcode anchors, and inherited `^FW` justification.
- Kept combining clusters intact during text flow and wrapping using native `Intl.Segmenter` when available, honored `^PA` default glyph selection, and consumed complete `^TB` literal-angle escapes.
- Added Adam7 and 16-bit PNG download decoding and prevented overlapping reversed-box edges from canceling each other.
- Preserved license and attribution documents in the static website build and verified that npm packages include them.

The remaining firmware-specific gaps are recorded in the [rendering audit](./ZPLdocs.md#rendering-audit--october-3-2026) and command capability catalog.

## [0.3.0] - 2026-07-27

### Added

- Stable job APIs: `renderZpl`, `renderZplPNG`, `createRenderSession`, and `parseDocument` on Node-default, Node, and web entry points.
- UTF-16 source navigation with `findCommandAtOffset` and source-linked raster navigation with `findHighlightRegionAtPoint`.
- Required Node/browser canvases, packed one-bit rasters, stable diagnostic documentation, resource limits, font providers, and FIFO virtual-printer sessions.
- Pinned October 10, 2025 command catalog with capability smoke coverage, category-specific semantic/raster evidence, and raster-neutral device-command verification.
- Seeded malformed-input and resource-limit fuzzing, package/API snapshots, tarball consumers, bundle budgets, and cross-browser playground gates.

### Changed

- `zplr` is now the Node-default alias; ESM on Node 22/24 and evergreen browsers is the supported runtime baseline.
- Command capability lookup requires a full identity such as `^FO` or `~DG`.
- Rendering now has one canonical parser → interpreter → packed-raster → platform-canvas pipeline.
- Raster output now follows physical-printer captures for graphic primitives, QR/Aztec/CODABLOCK/GS1 and postal barcode geometry, interpretation lines, unit conversion, and resident-font metrics. Font 0 uses the bundled open-source TeX Gyre Heros Condensed Bold substitute.
- Syntax and semantic failures plus safety limits resolve through diagnostics; documented parameter defaults remain silent, while operational host-adapter and user-callback/provider failures reject.

### Removed

- The 0.2 command-class renderer, legacy `parse`/`render`, top-level `renderDocument`, `parseAndRender*`, advanced render helpers, index-based browser helpers, and legacy command/context types.
- The `dpi` option, `zpl-ii-2006` alias, prefixless capability lookup, and dependencies used only by the superseded Canvas pipeline.

## [0.2.0] - 2025-10-11

- Last release carrying the compatibility command-object API.
