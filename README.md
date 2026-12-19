# ExifForge

Clean, inspect, and rewrite photo EXIF metadata right in your browser. Everything runs offline on your machine — no uploads, no servers, no tracking, and no build step needed.

## Why use it?

Photos carry a lot of hidden info: the camera model, lens settings, editing software tags, thumbnails, and exact GPS coordinates. ExifForge strips all of that out cleanly, lets you pick realistic camera and location metadata (or clone it from another photo you own), and rebuilds the file directly in memory.

It opens in **Light** mode by default, and you can switch to **Dark** from the top bar; ExifForge remembers your choice on that device. It ships with self-hosted **Instrument Serif**, **DM Sans**, and **JetBrains Mono** fonts so the app stays completely offline with zero third-party requests.

## How to use it

The home screen gives you a quick, private start: choose a photo, drag one in, or try the built-in lake sample. You can also paste an image from your clipboard or press **O** to open the file picker. Your original stays untouched; ExifForge works on a fresh copy. From there, move left-to-right through four steps:

1. **Clean up** — ExifForge immediately removes EXIF, GPS, XMP, IPTC, ICC profiles, Photoshop blocks, comments, and embedded thumbnails, then shows you exactly what was cleared. The sample photo includes clearly fake test metadata so you can explore the cleanup safely. Batch Mode handles up to 20 photos at once.
2. **Edit details** — Pick a camera or phone profile (23 built-in models with 52 matched lenses), choose a city or click anywhere on the offline map to drop a GPS pin, and tweak individual tags if you want. You can also turn on:
   - **Photo Finish Pipeline** — Balances center vs. edge sensor noise, adds a subtle radial vignette, normalizes JPEG compression at Q92, and embeds a standard sRGB color profile.
   - **Forensic Resistance** — Recompresses JPEG at Q94, strips the JFIF header, randomizes sub-second timestamps, and applies a ±1px crop.
   - **Reference Photo** — Drop in a real photo to copy its camera, lens, exposure, and location settings.
   - **Presets** — Save your favorite device + location setups locally so you can reuse them in one click.
3. **Preview** — Drag the before/after slider to compare pixels, inspect the regenerated `160x120` thumbnail and MakerNote hex preview, and browse the searchable metadata table. Hover `?` next to any tag to see what it means, edit values inline, or copy them.
4. **Export** — Choose **JPEG**, **PNG**, or **WEBP**, pick a quality level and filename (or let it suggest a camera-style name), check the size/metadata summary, and download — or grab everything at once as a ZIP file when working in a batch.

## Supported formats

- **JPEG** — Full binary strip and write (lossless rebuild by default when you leave quality at 95% with Photo Finish and Forensic Mode off). Supports `APP1 EXIF`, `APP2` sRGB ICC profile, and an embedded `160x120` thumbnail.
- **PNG** — Strips old chunks and writes fresh `eXIf` plus standard `tEXt` metadata keys.
- **WEBP** — Updates `VP8X` flags and embeds a clean `EXIF` chunk.
- **HEIC / HEIF** — Detects the container automatically. If your browser can't decode HEIC offline natively (most non-Safari browsers), it lets you know clearly so you can export to JPEG/PNG/WEBP first.

## What's built in

- **23 devices** across Apple, Samsung, Google, OnePlus, Xiaomi, Huawei, Canon, Nikon, Sony, Fujifilm, Panasonic, OM System, and Leica
- **52 matched lenses** with realistic focal length and aperture limits
- **12 city presets** (New York, London, Tokyo, Paris, Sydney, Dubai, Seoul, Berlin, São Paulo, Toronto, Singapore, and Mumbai) with UTC-synced timestamps and neighborhood jitter
- **Built-in physics check** that flags mismatched shutter/aperture/ISO (`EV100`), out-of-range focal lengths, or off-sync GPS timestamps
- **Recent history** (last 10 exports) and **saved presets**, stored only in your browser's `localStorage`

## Run it yourself

Because it's plain HTML, CSS, and JavaScript with zero dependencies, you have two easy options:

**Option 1 — Local server (recommended)**
```bash
python3 -m http.server 8080
```
Open `http://127.0.0.1:8080` in your browser.

**Option 2 — Open the file directly**
Double-click `index.html`. If your browser restricts Web Workers on `file://`, ExifForge automatically falls back to running on the main thread.

## Host on GitHub Pages

1. Push the files to your GitHub repo (`.nojekyll` is already included).
2. Go to **Settings -> Pages**.
3. Under **Build and deployment**, pick **Deploy from a branch**, select `main` and `/ (root)`, and save.

## Project layout

- `index.html` — Page structure and the four workflow tabs
- `assets/` — Self-hosted fonts with SIL OFL licenses, the favicon, and the local lake sample photo
- `css/` — Theme tokens (dark + light modes), layout, and the welcome-screen styling
- `js/data.js` — Cameras, lenses, city presets, tooltips, and software marker patterns
- `js/exif-engine.js` — Binary reader, stripper, TIFF/EXIF/GPS/MakerNote writer, and ICC injector
- `js/metadata-generator.js` — Realistic exposure, timestamp, serial number, and validation logic
- `js/photo-finish.js` — Noise harmonization, vignette falloff, single-pass Q92 encode, and embedded sRGB ICC profile
- `js/map-renderer.js` — Offline Canvas world/region map (adapts to dark and light themes)
- `js/zip-builder.js` — Uncompressed ZIP creator for batch downloads
- `js/worker.js` — Background Web Worker for parsing and rebuilding images
- `js/app.js` — Connects the UI, theme switcher, drag-and-drop, presets, and history

## Privacy

Nothing is uploaded anywhere. There are no external fonts, scripts, APIs, or analytics. Only your theme preference, saved presets, and history metadata stay in browser `localStorage` — actual image bytes stay in memory until you download or close the tab.
