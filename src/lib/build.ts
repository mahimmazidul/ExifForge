import { rebuildJpeg, rebuildPng, rebuildWebp, readReport, detectFormat, type Report } from "./containers";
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

async function encode(src: Source, fmt: "jpeg" | "png" | "webp", quality: number) {
  const bmp = await createImageBitmap(src.blob);
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas isn't available in this browser.");
  if (fmt === "jpeg") {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(bmp, 0, 0);
  const { width, height } = bmp;
  bmp.close();
  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, MIME[fmt], fmt === "png" ? undefined : quality));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("Couldn't encode the image.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (detectFormat(bytes) !== fmt) throw new Error(`This browser can't write ${fmt.toUpperCase()} files. Pick another format.`);
  return { bytes, width, height };
}

export async function build(src: Source, opt: BuildOptions): Promise<BuildResult> {
  const lossless = opt.target === "original" && canGoLossless(src);
  const fmt = (lossless ? src.report.format : opt.target === "original" ? "jpeg" : opt.target) as "jpeg" | "png" | "webp";

  let bytes = src.bytes;
  let orientation = src.report.orientation;
  let w = src.width;
  let h = src.height;
  if (!lossless) {
    const enc = await encode(src, fmt, opt.quality);
    bytes = enc.bytes;
    w = enc.width;
    h = enc.height;
    orientation = 1;
  } else if (orientation >= 5) {
    [w, h] = [h, w];
  }

  let tiff: Uint8Array | null = null;
  if (opt.fields) tiff = buildTiff({ ...opt.fields, orientation, width: w, height: h });
  else if (orientation > 1 && fmt !== "png") tiff = buildTiff({ orientation });

  const keepIcc = lossless && opt.keepIcc;
  const out =
    fmt === "jpeg"
      ? rebuildJpeg(bytes, { keepIcc, exif: tiff })
      : fmt === "png"
        ? rebuildPng(bytes, { keepIcc, exif: tiff })
        : rebuildWebp(bytes, { keepIcc, exif: tiff, width: w, height: h });

  return { bytes: out, mime: MIME[fmt], ext: EXT[fmt], reencoded: !lossless, report: readReport(out) };
}
