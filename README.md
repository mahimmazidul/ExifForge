# ExifForge

Offline, browser-only image metadata utility for stripping, inspecting, editing, and writing EXIF metadata with zero dependencies and zero network requests.

Built with vanilla HTML5, CSS3, and JavaScript. Deployable directly to GitHub Pages with no build step.

**Live local preview:** `python3 -m http.server 8080` then open `http://127.0.0.1:8080`.

---

## Overview

ExifForge runs entirely inside the browser using `DataView`, `ArrayBuffer`, Canvas, `localStorage`, and a Web Worker (with automatic main-thread fallback on `file://`). Images never leave the device: there are no `fetch()` calls, no WebSockets, no analytics, and no external CDNs.

The interface follows a flat matte darkroom layout with four workflow tabs:

1. **Strip** — Drag-and-drop intake (single or batch up to 20 files), automatic binary metadata purging, software/AI marker detection, purged-field log, and a built-in demo photo generator.
2. **Inject** — Camera/phone profile picker, matched lens and color profile controls, interactive offline world/region GPS map, Photo Finish Pipeline, Forensic Resistance Mode, reference-photo EXIF cloning, local presets, manual tag overrides, and physics validation.
3. **Preview** — Before/after split-view slider, regenerated `160x120` IFD1 JPEG thumbnail preview, raw MakerNote hex dump, and a searchable, filterable, collapsible metadata table with tooltips, inline editing, and one-click copy.
4. **Export** — Output format selection (`JPEG`, `PNG`, `WEBP`), quality slider (`60–100`), camera-style filename suggestion, estimated size and metadata delta summary, clipboard copy, single-file download, and pure-JS ZIP export for batch queues.

---

## Features

### Metadata Stripping & Binary Rebuilding
- Parses and strips JPEG `APP0` (JFIF), `APP1` (EXIF/XMP), `APP2` (ICC/MPF/FPXR), `APP13` (Photoshop IRB/IPTC), other `APP` segments, and `COM` markers directly from the byte stream.
- Strips PNG `eXIf`, `tEXt`, `zTXt`, `iTXt`, and `iCCP` chunks, and WEBP `EXIF`, `XMP `, and `ICCP` chunks.
- Scans stripped payloads against 12 software and AI generator fingerprint patterns and reports purged matches.
- Writes sorted TIFF IFDs in device-accurate byte order (`MM` big-endian or `II` little-endian) with:
  - `ExifVersion` (`0232`), `FlashpixVersion` (`0100`), Interoperability index (`R98` / `R03`)
  - Manufacturer-formatted `MakerNote` header blocks and byte lengths (`EFX1` format)
  - Regenerated `160x120` JPEG thumbnail in IFD1 (dropped automatically if the TIFF block would exceed JPEG's 65 KB APP1 limit)
  - `SubjectArea` (`0x9214`), `LightSource` (including `D65` / `21`), `Flash`, `SensingMethod`, `FileSource`, `SceneType`, `CustomRendered`, `WhiteBalance`, `DigitalZoomRatio`, `MaxApertureValue`, `SubjectDistance`, `GPSMapDatum` (`WGS-84`), and `GPSProcessingMethod`
  - Optional `APP2 ICC_PROFILE` (`0xFFE2`) embedding for JPEG outputs
- Omits Apple serial numbers and phone `HostComputer` fields where real devices omit them.

### Photo Finish Pipeline (`js/photo-finish.js`)
Optional post-processing stage designed to normalize visual and encoding characteristics alongside metadata updates:
- **Center/Edge noise ratio analysis**: computes local residual variance via a 3x3 median filter and 15x15 box average, comparing the center region (`30–72%`, `30–70%`) against the upper-left corner (`2–14%`, `5–25%`).
- **Auto noise harmonization**: evaluates candidate pairs of Gaussian blur `sigma` (`0.7, 1.0, 1.4, 1.8`, or `0.7, 1.4` above 7 MP) and luminance-weighted Box-Muller grain (`0.8, 1.2, 1.6, 2.2`, or `1.2, 2.2` above 7 MP; `falloff = 1.25 - 0.5 * luma / 255`), re-encodes each candidate, and picks the pair minimizing `|log(center/edge ratio)|`.
- **Radial vignette falloff**: smooth quadratic edge dropoff (`1 - strength * clamp(r / sqrt(2), 0, 1)^2`), configurable from `0%` to `25%` (default `10%`).
- **Single-pass baseline JPEG encode at Q92** with an embedded **sRGB IEC61966-2.1 ICC profile** (2,576 bytes, inlined as base64 in `js/photo-finish.js` so no network or `file://` fetch is needed).
- Switches `SubSecTime` / `SubSecTimeOriginal` / `SubSecTimeDigitized` to 6-digit values when active and records `before -> after` noise ratio and ICC status in the Export summary.

### Forensic Resistance Mode
Separate toggle from Photo Finish (can be used independently or combined):
- Recompresses JPEG output at `Q94`
- Strips JFIF `APP0` header
- Applies a `±1px` micro-crop to alter perceptual hashes
- Randomizes `SubSecTime` tags

### Device, Lens & Location Profiles (`js/data.js`)
- **23 hardcoded device profiles** (10 smartphones, 11 mirrorless, 2 DSLR), filterable across `All`, `iPhone`, `Android`, `Canon`, `Sony`, `Nikon`, `Fujifilm`, `Leica`, `Panasonic`, and `OM System`:
  - Phones: iPhone 15 Pro Max, iPhone 14 Pro, iPhone 13, Samsung Galaxy S24 Ultra, Samsung Galaxy S23, Google Pixel 8 Pro, Google Pixel 7, OnePlus 12, Xiaomi 14 Ultra, Huawei P60 Pro
  - Cameras: Canon EOS R5, Canon EOS 5D Mark IV, Nikon Z9, Nikon D850, Sony α7R V, Sony α7 IV, Sony α6700, Fujifilm X-T5, Fujifilm X100VI, Panasonic Lumix S5 II, OM System OM-1 Mark II, Leica M11, Leica Q3
- **52 matched lenses** in `LENS_CATALOG` with physical focal length and aperture bounds, plus manufacturer-specific color profiles (`FilmSimulation`, `CreativeStyle`, `PictureStyle`, `PictureControl`).
- **12 city GPS clusters** with neighborhood jitter and offset-synced UTC timestamps: New York (`US`), London (`GB`), Tokyo (`JP`), Paris (`FR`), Sydney (`AU`), Dubai (`AE`), Seoul (`KR`), Berlin (`DE`), São Paulo (`BR`), Toronto (`CA`), Singapore (`SG`), and Mumbai (`IN`).
- **Offline vector map**: Canvas world/region map with click-to-pin coordinates, heading indicator, and manual latitude/longitude inputs.
- **90 field tooltips** explaining EXIF, GPS, TIFF, and MakerNote tags in the metadata table.

### Validation, Cloning, Presets & Batch
- **Physics Validator**: verifies Exposure Triangle `EV100`, focal length against lens range, aperture against lens stops, ISO against sensor native range, and GPS UTC timestamp sync against local offset.
- **Reference Photo Cloning**: reads a real JPEG/PNG/WEBP image locally and copies its device, lens, GPS, timestamps, and exposure parameters onto the target image.
- **Presets & History**: stores user presets under `localStorage` key `exifforge_presets_v1` and the last 10 processed items under `exifforge_history_v1`.
- **Batch Queue & ZIP**: processes up to 20 images with slight per-image GPS and timestamp jitter, then exports all results in a single uncompressed ZIP (`STORE` method) generated inline by `js/zip-builder.js`.

---

## Supported Formats

| Format | Read / Strip | Write / Inject | Notes |
| --- | --- | --- | --- |
| JPEG (`.jpg`, `.jpeg`) | Yes | Yes | Lossless binary rebuild by default (when Q=95 and Photo Finish/Forensic are off); supports `APP1 EXIF`, `APP2 ICC_PROFILE`, and IFD1 thumbnail. |
| PNG (`.png`) | Yes | Yes | Writes `eXIf` chunk plus `tEXt` metadata keys (`Make`, `Model`, `Software`, `Creation Time`, `LensModel`, `ExposureTime`, `FNumber`, `ISO`, `GPSPosition`). |
| WEBP (`.webp`) | Yes | Yes | Rebuilds `VP8X` flags and embeds `EXIF` chunk. |
| HEIC / HEIF (`.heic`, `.heif`) | Container detection | Browser-dependent | Detects ISO BMFF `ftyp` brands (`heic`, `heix`, `hevc`, `hevx`, `heim`, `heis`, `hevm`, `hevs`, `mif1`, `msf1`); browsers without native HEIC decoding display a clear conversion notice. |

---

## Project Structure

```text
.
├── .gitignore
├── .nojekyll
├── README.md
├── index.html
├── assets/
│   └── favicon.svg
├── css/
│   ├── tokens.css
│   ├── layout.css
│   └── components.css
└── js/
    ├── app.js
    ├── data.js
    ├── exif-engine.js
    ├── map-renderer.js
    ├── metadata-generator.js
    ├── photo-finish.js
    ├── worker.js
    └── zip-builder.js
```

| Path | Lines | Role |
| --- | ---: | --- |
| `index.html` | 605 | Application shell, tabbed panels (`Strip`, `Inject`, `Preview`, `Export`), footer telemetry, toast stack |
| `assets/favicon.svg` | 7 | Flat monochrome lens icon |
| `css/tokens.css` | 27 | Matte charcoal palette, hairline rules, typography, and spacing variables |
| `css/layout.css` | 382 | Responsive grids, sticky underline navigation, history strip, footer |
| `css/components.css` | 1560 | Boxless controls, underline inputs, hairline-divided device list, accordions, tooltips, split slider, toasts |
| `js/data.js` | 1291 | `ExifData`: 23 devices, 52 lenses, 12 city presets, 12 AI/software patterns, 90 tooltips |
| `js/exif-engine.js` | 1532 | `ExifEngine`: CRC32, binary parser/stripper, TIFF `II`/`MM` serializer, MakerNote builder, `APP2 ICC_PROFILE` writer |
| `js/metadata-generator.js` | 530 | `MetadataGenerator`: physics-coherent exposure generation, UTC sync, serial formats, filenames, validator, reference adapter |
| `js/photo-finish.js` | 445 | `PhotoFinish`: noise ratio analyzer, blur/grain harmonizer, radial vignette, single-pass encode, inline sRGB ICC profile |
| `js/map-renderer.js` | 188 | `MapRenderer`: offline Canvas world/region map and click-to-pin controller |
| `js/zip-builder.js` | 83 | `ZipBuilder`: pure-JS uncompressed ZIP STORE archive creator |
| `js/worker.js` | 78 | Web Worker handling off-thread `analyze` and `inject` tasks |
| `js/app.js` | 2174 | UI state controller, drag-drop intake, demo generator, split compare, inline edit/copy, presets, history |

---

## Local Usage

Serve the directory over HTTP (recommended so the Web Worker loads in all browsers):

```bash
python3 -m http.server 8080
```

Then open `http://127.0.0.1:8080`.

Opening `index.html` directly via `file://` also works; when a browser blocks Web Workers on `file://`, `js/app.js` automatically falls back to running `ExifEngine` on the main thread.

---

## Deploy to GitHub Pages

1. Push the repository contents to GitHub (`.nojekyll` is already included so GitHub Pages skips Jekyll processing).
2. Go to **Settings -> Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, and save.
4. Once built, the app is live at `https://<username>.github.io/<repo>/`.

---

## Privacy & Limitations

- **Offline only**: no remote scripts, stylesheets, fonts, images, APIs, or telemetry.
- **Persistence**: only user-created presets and the recent history strip metadata are saved to browser `localStorage`; exported blobs remain in memory until downloaded or cleared.
- **JPEG APP1 size limit**: if a large MakerNote plus IFD1 thumbnail exceeds 65 KB, the writer drops the thumbnail (and trims the MakerNote if still over limit) to keep the APP1 segment valid.
- **MakerNote compatibility**: MakerNote blocks carry manufacturer headers and structured metadata bytes for testing and profile realism rather than proprietary undocumented vendor binary tables.
