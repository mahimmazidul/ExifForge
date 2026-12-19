# ExifForge

Offline-first, zero-dependency Photo EXIF Metadata Utility built with vanilla HTML5, CSS3, and JavaScript. Deployable directly to GitHub Pages with no build step.

## Features

- Pure binary metadata stripping and writing in the browser (`APP0`–`APP15`/`COM`, PNG `eXIf`/`tEXt`, WEBP `VP8X`/`EXIF`, TIFF `II`/`MM`, MakerNote headers, regenerated `160x120` IFD1 thumbnail)
- 23 calibrated camera and smartphone profiles with matched lenses, brand filtering, and 12 city GPS clusters with offset-synced UTC timestamps
- **Photo Finish Pipeline** (`js/photo-finish.js`): center/edge local noise ratio measurement, Gaussian blur + luminance-weighted sensor grain harmonization, continuous radial vignette falloff, single-pass Q92 baseline JPEG re-encode, and embedded `sRGB IEC61966-2.1` ICC profile (`APP2`, 2,576 B)
- Physics validator (`EV100`, lens focal/aperture bounds, ISO range, UTC timestamp sync), Forensic Resistance Mode (`Q94`, strip JFIF, random SubSecTime, ±1px crop), Reference Photo cloning, batch queue up to 20 images with ZIP export, local presets, and history strip
- Flat matte darkroom UI with zero gradients, zero emojis, zero nested card boxes, and zero external network requests

## Structure

- `index.html` — Application shell and tabbed workflow (`Strip`, `Inject`, `Preview`, `Export`)
- `assets/favicon.svg` — Flat monochrome vector icon
- `css/tokens.css` — Flat darkroom design tokens
- `css/layout.css` — Responsive grid, sticky underline tab bar, hairline footer telemetry
- `css/components.css` — Boxless controls, underline inputs, hairline-divided lists, accordions, split slider, toasts
- `js/data.js` — Device profiles, matched lenses, city clusters, tooltips, software fingerprint patterns
- `js/exif-engine.js` — Pure binary parser, stripper, TIFF/EXIF/GPS/MakerNote writer, and `APP2 ICC_PROFILE` injector
- `js/metadata-generator.js` — Exposure Triangle generator, UTC GPS sync, serial formats, validator, reference photo adapter
- `js/photo-finish.js` — Noise harmonization, radial vignette falloff, single-pass JPEG encode, embedded sRGB ICC bytes
- `js/zip-builder.js` — Pure-JS uncompressed ZIP STORE builder
- `js/map-renderer.js` — Offline Canvas vector map picker
- `js/worker.js` — Web Worker wrapper with main-thread fallback
- `js/app.js` — UI controller, drag-drop intake, preview table, inline edit/copy, presets, history, demo generator

## Deploy to GitHub Pages

1. Push the repository root to GitHub (`.nojekyll` is included).
2. Open **Settings -> Pages -> Deploy from a branch**, select `main` / `/ (root)`.
3. Serve locally anytime with `python3 -m http.server 8080`.
