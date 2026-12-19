import { detectFormat, embedIcc, extractIcc } from "./containers";
import { buildSRgbProfile } from "./icc";

const MIME = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

export interface PassOptions {
  fmt: "jpeg" | "png" | "webp";
  /** 0–1 */
  quality: number;
  finish: boolean;
  forensic: boolean;
  keepIcc: boolean;
}

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Photo Finish: measure how grainy the centre is against the edges, then lift the
 * quieter side so noise reads evenly across the frame, and fall off gently at the corners.
 */
function finishPass(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const rnd = mulberry32(seed);
  const G = 9;

  const lum = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  };

  const grid = new Array<number>(G * G).fill(-1);
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      const x = Math.round(((gx + 0.5) / G) * (w - 1));
      const y = Math.round(((gy + 0.5) / G) * (h - 1));
      if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) continue;
      const c = lum(x, y);
      let s = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          s += Math.abs(c - lum(x + dx, y + dy));
        }
      grid[gy * G + gx] = s / 8;
    }
  }

  const isInner = (gx: number, gy: number) => gx >= 3 && gx <= 5 && gy >= 3 && gy <= 5;
  let inner = 0;
  let innerN = 0;
  let outer = 0;
  let outerN = 0;
  for (let gy = 0; gy < G; gy++)
    for (let gx = 0; gx < G; gx++) {
      const v = grid[gy * G + gx];
      if (v < 0) continue;
      if (isInner(gx, gy)) {
        inner += v;
        innerN++;
      } else {
        outer += v;
        outerN++;
      }
    }
  inner = innerN ? inner / innerN : 0;
  outer = outerN ? outer / outerN : 0;

  const diff = inner - outer;
  // Below this the difference is invisible, so leave the pixels alone.
  const sigma = Math.abs(diff) > 0.4 ? Math.min(3.2, Math.abs(diff) * 0.55) : 0;
  const quietOuter = diff > 0;

  const cx = w / 2;
  const cy = h / 2;
  const maxR = Math.hypot(cx, cy) || 1;
  const VIG = 0.085;

  for (let y = 0; y < h; y++) {
    const ny = (y - cy) / maxR;
    const gy = Math.min(G - 1, Math.max(0, Math.floor((y / h) * G)));
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const nx = (x - cx) / maxR;
      const v = 1 - VIG * (nx * nx + ny * ny);
      let add = 0;
      if (sigma > 0) {
        const gx = Math.min(G - 1, Math.max(0, Math.floor((x / w) * G)));
        const quietHere = quietOuter ? !isInner(gx, gy) : isInner(gx, gy);
        if (quietHere) add = (rnd() + rnd() - 1) * sigma * 2.4;
      }
      d[i] = clamp(d[i] * v + add);
      d[i + 1] = clamp(d[i + 1] * v + add);
      d[i + 2] = clamp(d[i + 2] * v + add);
    }
  }
  ctx.putImageData(img, 0, 0);
}

export interface ProcessResult {
  bytes: Uint8Array;
  width: number;
  height: number;
  icc: Uint8Array | null;
}

/**
 * Re-render the photo through a canvas. Runs Photo Finish (noise + vignette),
 * Forensic Resistance (±1px crop), and re-encodes at the quality those need.
 */
export async function renderProcessed(blob: Blob, source: Uint8Array, opt: PassOptions): Promise<ProcessResult> {
  const sourceIcc = opt.keepIcc ? extractIcc(source) : null;
  const bmp = await createImageBitmap(blob);
  const W = bmp.width;
  const H = bmp.height;

  const base = document.createElement("canvas");
  base.width = W;
  base.height = H;
  const bctx = base.getContext("2d", { willReadFrequently: true });
  if (!bctx) throw new Error("Canvas isn't available in this browser.");
  if (opt.fmt === "jpeg") {
    bctx.fillStyle = "#fff";
    bctx.fillRect(0, 0, W, H);
  }
  bctx.drawImage(bmp, 0, 0);
  bmp.close();

  let canvas = base;
  if (opt.forensic && W > 8 && H > 8) {
    const c2 = document.createElement("canvas");
    c2.width = W - 1;
    c2.height = H - 1;
    const ox = Math.random() < 0.5 ? 0 : 1;
    const oy = Math.random() < 0.5 ? 0 : 1;
    c2.getContext("2d")?.drawImage(base, ox, oy, W - 1, H - 1, 0, 0, W - 1, H - 1);
    base.width = base.height = 0;
    canvas = c2;
  }

  if (opt.finish) {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas isn't available in this browser.");
    finishPass(ctx, canvas.width, canvas.height, (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  }

  const quality = opt.forensic ? 0.94 : opt.finish ? 0.92 : opt.quality;
  const width = canvas.width;
  const height = canvas.height;
  const encoded: Blob | null = await new Promise((res) => canvas.toBlob(res, MIME[opt.fmt], opt.fmt === "png" ? undefined : quality));
  canvas.width = canvas.height = 0;
  if (!encoded) throw new Error("Couldn't encode the image.");

  const bytes = new Uint8Array(await encoded.arrayBuffer());
  if (detectFormat(bytes) !== opt.fmt) throw new Error(`This browser can't write ${opt.fmt.toUpperCase()} files. Pick another format.`);

  const icc = opt.keepIcc ? (sourceIcc ?? (opt.finish ? buildSRgbProfile() : null)) : null;
  if (icc) return { bytes: await embedIcc(bytes, icc, width, height), width, height, icc };

  return { bytes, width, height, icc: null };
}
