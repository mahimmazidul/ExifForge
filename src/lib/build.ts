import { rebuildJpeg, rebuildPng, rebuildWebp, readReport, type Report } from "./containers";
import { renderProcessed } from "./processing";
import { buildTiff, type ExifFields } from "./exif-write";

export type Target = "original" | "jpeg" | "png" | "webp";

export interface Source {
  blob: Blob;
  bytes: Uint8Array;
  report: Report;
  width: number;
  height: number;
}

export interface BuildOptions {
  target: Target;
  /** 0.5 – 1 */
  quality: number;
  keepIcc: boolean;
  fields: ExifFields | null;
  /** Photo Finish pipeline: balance sensor noise, add a vignette, re-encode at Q92, tag sRGB */
  finish?: boolean;
  /** Forensic Resistance: re-encode at Q94, randomise sub-second, ±1px crop */
  forensic?: boolean;
}

export interface BuildResult {
  bytes: Uint8Array;
  mime: string;
  ext: string;
  reencoded: boolean;
  report: Report;
}

const MIME = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
const EXT = { jpeg: "jpg", png: "png", webp: "webp" } as const;

export function canGoLossless(src: Source) {
  return ["jpeg", "png", "webp"].includes(src.report.format);
}

export async function build(src: Source, opt: BuildOptions): Promise<BuildResult> {
  const finish = !!opt.finish;
  const forensic = !!opt.forensic;
  // Photo Finish and Forensic Resistance both change pixels, so they always re-encode.
  const lossless = opt.target === "original" && canGoLossless(src) && !finish && !forensic;
  const fmt = (lossless ? src.report.format : opt.target === "original" ? "jpeg" : opt.target) as "jpeg" | "png" | "webp";

  let bytes = src.bytes;
  let orientation = src.report.orientation;
  let w = src.width;
  let h = src.height;

  if (lossless) {
    if (orientation >= 5) [w, h] = [h, w];
  } else {
    const pass = await renderProcessed(src.blob, src.bytes, { fmt, quality: opt.quality, finish, forensic, keepIcc: opt.keepIcc });
    bytes = pass.bytes;
    w = pass.width;
    h = pass.height;
    orientation = 1;
  }

  let fields = opt.fields;
  if (fields && forensic && fields.local) {
    // Forensic Resistance randomises the sub-second part of the timestamps.
    const subSec = String(Math.floor(Math.random() * 980) + 10).padStart(3, "0");
    fields = { ...fields, extras: { ...(fields.extras ?? {}), subSec } };
  }

  let tiff: Uint8Array | null = null;
  if (fields) tiff = buildTiff({ ...fields, orientation, width: w, height: h });
  else if (orientation > 1 && fmt !== "png") tiff = buildTiff({ orientation });

  // The lossless path keeps whatever profile the original had. The processed path
  // already wrote its profile, so it must not be stripped on the way through.
  const keepIcc = lossless ? opt.keepIcc : true;
  const out =
    fmt === "jpeg"
      ? rebuildJpeg(bytes, { keepIcc, exif: tiff })
      : fmt === "png"
        ? rebuildPng(bytes, { keepIcc, exif: tiff })
        : rebuildWebp(bytes, { keepIcc, exif: tiff, width: w, height: h });

  return { bytes: out, mime: MIME[fmt], ext: EXT[fmt], reencoded: !lossless, report: readReport(out) };
}
