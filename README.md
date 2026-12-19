# ExifForge

Clean, inspect, and rewrite photo EXIF metadata right in your browser. Everything runs offline in your tab — no uploads, no servers, no tracking.

## Why use it?

Photos carry a lot of hidden info: the camera model, lens settings, editing software tags, thumbnails, and exact GPS coordinates. ExifForge strips all of that out cleanly, lets you pick realistic camera and location metadata (or clone it from another photo you own), and rebuilds the file directly in memory.

It opens in **Light** mode by default, and you can switch to **Dark** from the top bar; ExifForge remembers your choice on that device. **Instrument Sans** and **JetBrains Mono** are bundled and self-hosted (both under the SIL Open Font License), so the app makes zero third-party requests.

## How to use it

The home screen gives you a quick, private start: choose a photo, drag one in, paste from the clipboard, or press **O** to open the file picker. There's also a built-in lake sample carrying obviously fake metadata, so you can explore the cleanup safely. Your original stays untouched; ExifForge works on a fresh copy. From there, three steps:

1. **Strip** — EXIF, GPS, XMP, IPTC, Photoshop blocks, comments, embedded thumbnails and trailing data are removed, and every cleared field is listed. A verification line re-reads the cleaned file, so you can see that nothing identifying survived. Batch Mode handles up to 20 photos at once.
   The colour profile is kept by default, because dropping it shifts colours on wide-gamut photos — turn it off on this step if you'd rather it go.

2. **Rewrite** — every section is off by default; you turn on only what should be written back:
   * **Device & lens** — 12 built-in devices across Apple, Samsung, Google, Canon, Nikon, Sony, Fujifilm, Panasonic, OM System, Leica and Ricoh, with 31 matched lenses
   * **Exposure** — shutter, aperture, ISO and focal length, with a suggestion button that stays inside the chosen lens's limits
   * **Date & time** — written as local time at the pin, and converted to UTC for the GPS tags
   * **Location** — click anywhere on the offline map to drop a pin, or pick one of 12 city presets
   * **Credit** — artist and copyright

   You can also **copy from a photo** to clone its camera, lens, exposure and location, and save your favourite setups as presets in `localStorage`. **Random** fills every section at once with a setup that holds together: a body, a lens that actually fits it, a city, a time in that city's own zone, and an exposure that lens can produce.

   A built-in physics check flags mismatched shutter/aperture/ISO (`EV100`), focal lengths or apertures outside the chosen lens's range, ISO outside the body's range, and dates in the future.

   Two options change the pixels rather than the tags, so they always re-encode even when the format is set to Original:

   * **Photo Finish pipeline** — balances grain between the centre and the edges, adds a soft vignette, re-encodes at Q92 and tags the file sRGB
   * **Forensic Resistance** — re-encodes at Q94, randomises the sub-second timestamps and nudges the frame by a pixel

3. **Export** — read back from the actual output file, not from your settings. Search the tags, click `?` on any row for what that field means, and click a value to copy it. Filenames are suggested in the chosen camera's own convention (`DSC01234`, `L1001234`, `PXL_20260502_061252123`, `IMG_1995`…) with a **New Name** button to roll another. Your last ten exports are listed underneath: click one to re-download it in this session, or to reload the setup that produced it. Keep the original format or convert to **JPEG**, **PNG** or **WebP**, pick a quality and filename, check the size, and download — or grab the whole batch as a ZIP.

## Supported formats

* **JPEG** — full binary strip and rebuild. Lossless by default when you keep the original format: the pixels are untouched and only the metadata is rewritten. Writes an `APP1 EXIF` segment.
* **PNG** — strips old chunks and writes a fresh `eXIf` chunk.
* **WEBP** — updates `VP8X` flags and embeds a clean `EXIF` chunk.
* **HEIC / HEIF** — detected automatically. If your browser can't decode it offline (most non-Safari browsers), ExifForge tells you clearly so you can convert first.

## Run it yourself

Requires Node 20.19+ (or 22.12+).

```
npm install
npm run dev      # dev server
npm run build    # writes dist/index.html
```

`dist/index.html` is a single self-contained file — HTML, CSS, JavaScript and fonts all inlined. Open it by double-clicking, serve it with `python3 -m http.server`, or drop it on any static host. There is no server-side code and no build-time network access.

## Deploy

Pushes to `main` build and deploy to GitHub Pages automatically via `.github/workflows/deploy.yml`.

## Project layout

* `index.html` — Vite entry
* `src/lib/containers.ts` — JPEG/PNG/WebP parsers and rebuilders, XMP/IPTC/ICC readers
* `src/lib/exif-read.ts` — TIFF/EXIF reader and tag dictionary
* `src/lib/exif-write.ts` — TIFF/EXIF/GPS writer
* `src/lib/build.ts` — strip, re-encode and rebuild pipeline
* `src/lib/profile.ts` — device and city presets, timezone maths, sanity checks
* `src/lib/processing.ts` — Photo Finish and Forensic Resistance canvas pass
* `src/lib/icc.ts` — minimal sRGB profile used when a file has none
* `src/lib/history.ts` — recent exports, kept in `localStorage`
* `src/lib/zip.ts` — store-only ZIP builder for batch downloads
* `src/components/` — the three-step UI, offline map and searchable pickers

## Privacy

Nothing is uploaded anywhere. There are no external fonts, scripts, APIs or analytics. Only your theme preference and saved presets stay in your browser's `localStorage` — actual image bytes stay in memory until you download or close the tab.
