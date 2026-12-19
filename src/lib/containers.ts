import { be32, concat, crc32, latin1, le32, startsWith, u16, u32, u32le, utf8 } from "./bytes";
import { parseTiff, summarize, type ExifSummary, type GpsFix, type Group, type Tag } from "./exif-read";

export type Format = "jpeg" | "png" | "webp" | "heic" | "avif" | "gif" | "bmp" | "unknown";

export function detectFormat(b: Uint8Array): Format {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (startsWith(b, 0, "\x89PNG\r\n\x1a\n")) return "png";
  if (startsWith(b, 0, "RIFF") && startsWith(b, 8, "WEBP")) return "webp";
  if (startsWith(b, 0, "GIF8")) return "gif";
  if (startsWith(b, 4, "ftyp")) {
    const brand = latin1(b, 8, 12);
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand)) return "heic";
    if (brand === "avif" || brand === "avis") return "avif";
  }
  if (b[0] === 0x42 && b[1] === 0x4d) return "bmp";
  return "unknown";
}

/* ======================= JPEG ======================= */

export interface JSeg {
  marker: number;
  start: number;
  end: number;
  body: number;
}

export function walkJpeg(b: Uint8Array) {
  const segs: JSeg[] = [];
  let i = 2;
  let scanStart = -1;
  let end = b.length;
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01 || m === 0x00) {
      i += 2;
      continue;
    }
    if (m === 0xd9) {
      end = i + 2;
      break;
    }
    const len = u16(b, i + 2);
    if (m === 0xda) {
      scanStart = i;
      let j = i + 2 + len;
      for (;;) {
        while (
          j + 1 < b.length &&
          !(b[j] === 0xff && b[j + 1] !== 0x00 && b[j + 1] !== 0xff && !(b[j + 1] >= 0xd0 && b[j + 1] <= 0xd7))
        )
          j++;
        if (j + 1 >= b.length) {
          end = b.length;
          break;
        }
        if (b[j + 1] === 0xd9) {
          end = j + 2;
          break;
        }
        j += 2 + u16(b, j + 2);
      }
      break;
    }
    segs.push({ marker: m, start: i, end: Math.min(i + 2 + len, b.length), body: i + 4 });
    i += 2 + len;
  }
  return { segs, scanStart, end };
}

export function app1Exif(tiff: Uint8Array): Uint8Array {
  const len = 2 + 6 + tiff.length;
  const head = new Uint8Array([0xff, 0xe1, (len >> 8) & 255, len & 255, 0x45, 0x78, 0x69, 0x66, 0, 0]);
  return concat([head, tiff]);
}

function cleanJfif(b: Uint8Array, s: JSeg) {
  return startsWith(b, s.body, "JFIF\0") && b[s.body + 12] === 0 && b[s.body + 13] === 0;
}

export function rebuildJpeg(b: Uint8Array, opt: { keepIcc: boolean; exif: Uint8Array | null }): Uint8Array {
  const w = walkJpeg(b);
  if (w.scanStart < 0) throw new Error("This JPEG looks damaged.");
  const out: Uint8Array[] = [new Uint8Array([0xff, 0xd8])];
  if (opt.exif) out.push(app1Exif(opt.exif));
  for (const s of w.segs) {
    const m = s.marker;
    if (m >= 0xe0 && m <= 0xef) {
      if (m === 0xe0 && !opt.exif && cleanJfif(b, s)) out.push(b.subarray(s.start, s.end));
      else if (m === 0xe2 && opt.keepIcc && startsWith(b, s.body, "ICC_PROFILE\0")) out.push(b.subarray(s.start, s.end));
      else if (m === 0xee && startsWith(b, s.body, "Adobe")) out.push(b.subarray(s.start, s.end));
      continue;
    }
    if (m === 0xfe) continue;
    out.push(b.subarray(s.start, s.end));
  }
  out.push(b.subarray(w.scanStart, w.end));
  return concat(out);
}

/* ======================= PNG ======================= */

interface PChunk {
  type: string;
  start: number;
  data: number;
  len: number;
  end: number;
}

export function walkPng(b: Uint8Array): PChunk[] {
  const out: PChunk[] = [];
  let i = 8;
  while (i + 12 <= b.length) {
    const len = u32(b, i);
    const type = latin1(b, i + 4, i + 8);
    const end = i + 12 + len;
    if (end > b.length) break;
    out.push({ type, start: i, data: i + 8, len, end });
    i = end;
    if (type === "IEND") break;
  }
  return out;
}

export function pngChunk(type: string, data: Uint8Array) {
  const t = utf8.encode(type);
  const body = concat([t, data]);
  return concat([be32(data.length), body, be32(crc32(body))]);
}

const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "sBIT", "bKGD", "hIST", "pHYs", "acTL", "fcTL", "fdAT", "cICP", "mDCV", "cLLI"]);

export function rebuildPng(b: Uint8Array, opt: { keepIcc: boolean; exif: Uint8Array | null }): Uint8Array {
  const chunks = walkPng(b);
  const out: Uint8Array[] = [b.subarray(0, 8)];
  for (const c of chunks) {
    if (PNG_KEEP.has(c.type) || (c.type === "iCCP" && opt.keepIcc)) out.push(b.subarray(c.start, c.end));
    if (c.type === "IHDR" && opt.exif) out.push(pngChunk("eXIf", opt.exif));
  }
  return concat(out);
}

/* ======================= WebP ======================= */

interface WChunk {
  id: string;
  start: number;
  data: number;
  size: number;
  end: number;
}

export function walkWebp(b: Uint8Array): WChunk[] {
  const out: WChunk[] = [];
  let i = 12;
  while (i + 8 <= b.length) {
    const id = latin1(b, i, i + 4);
    const size = u32le(b, i + 4);
    const end = Math.min(i + 8 + size + (size & 1), b.length);
    out.push({ id, start: i, data: i + 8, size, end });
    i = end;
  }
  return out;
}

export function webpChunk(id: string, data: Uint8Array) {
  return concat([utf8.encode(id), le32(data.length), data, data.length & 1 ? new Uint8Array(1) : new Uint8Array(0)]);
}

export function rebuildWebp(
  b: Uint8Array,
  opt: { keepIcc: boolean; exif: Uint8Array | null; width: number; height: number },
): Uint8Array {
  const chunks = walkWebp(b);
  const vp8x = chunks.find((c) => c.id === "VP8X");
  const icc = chunks.find((c) => c.id === "ICCP");
  const rest = chunks.filter((c) => !["VP8X", "ICCP", "EXIF", "XMP "].includes(c.id));
  const parts: Uint8Array[] = [];

  let flags = vp8x ? b[vp8x.data] : 0;
  let w = opt.width;
  let h = opt.height;
  if (vp8x) {
    w = (b[vp8x.data + 4] | (b[vp8x.data + 5] << 8) | (b[vp8x.data + 6] << 16)) + 1;
    h = (b[vp8x.data + 7] | (b[vp8x.data + 8] << 8) | (b[vp8x.data + 9] << 16)) + 1;
  } else {
    const l = rest.find((c) => c.id === "VP8L");
    if (rest.some((c) => c.id === "ALPH") || (l && ((u32le(b, l.data + 1) >>> 28) & 1))) flags |= 0x10;
  }
  flags &= ~(0x08 | 0x04 | 0x20);
  const keepIcc = !!(icc && opt.keepIcc);
  if (keepIcc) flags |= 0x20;
  if (opt.exif) flags |= 0x08;

  const needsExt = !!vp8x || !!opt.exif;
  if (needsExt) {
    const d = new Uint8Array(10);
    d[0] = flags;
    d[4] = (w - 1) & 255;
    d[5] = ((w - 1) >> 8) & 255;
    d[6] = ((w - 1) >> 16) & 255;
    d[7] = (h - 1) & 255;
    d[8] = ((h - 1) >> 8) & 255;
    d[9] = ((h - 1) >> 16) & 255;
    parts.push(webpChunk("VP8X", d));
  }
  if (keepIcc && icc) parts.push(b.subarray(icc.start, icc.end));
  for (const c of rest) parts.push(b.subarray(c.start, c.end));
  if (opt.exif) parts.push(webpChunk("EXIF", opt.exif));

  const body = concat([utf8.encode("WEBP"), ...parts]);
  return concat([utf8.encode("RIFF"), le32(body.length), body]);
}

/* ======================= reading ======================= */

export interface Block {
  id: string;
  kind: "thumbnail" | "makernote" | "xmp" | "iptc" | "icc" | "comment" | "c2pa" | "trailer" | "other";
  label: string;
  bytes: number;
  detail?: string;
  risk?: boolean;
}

export interface Report {
  format: Format;
  size: number;
  tags: Tag[];
  blocks: Block[];
  gps: GpsFix | null;
  orientation: number;
  summary: ExifSummary | null;
  note?: string;
}

const IPTC_MAP: Record<number, [string, Group]> = {
  5: ["Object name", "Identity"],
  25: ["Keywords", "Identity"],
  55: ["Date created", "Time"],
  80: ["By-line", "Identity"],
  90: ["City", "Location"],
  92: ["Sublocation", "Location"],
  95: ["State", "Location"],
  101: ["Country", "Location"],
  110: ["Credit", "Identity"],
  115: ["Source", "Identity"],
  116: ["Copyright", "Identity"],
  120: ["Caption", "Identity"],
};

function parseIptc(b: Uint8Array, start: number, end: number): Tag[] {
  const tags: Tag[] = [];
  let i = start + 14; // "Photoshop 3.0\0"
  const dec = new TextDecoder("utf-8");
  while (i + 12 <= end && startsWith(b, i, "8BIM")) {
    const id = u16(b, i + 4);
    const nameLen = b[i + 6];
    let p = i + 7 + nameLen;
    if ((1 + nameLen) % 2) p++;
    const size = u32(b, p);
    p += 4;
    if (id === 0x0404) {
      let q = p;
      while (q + 5 <= p + size && b[q] === 0x1c) {
        const rec = b[q + 1];
        const ds = b[q + 2];
        const l = u16(b, q + 3);
        const m = rec === 2 ? IPTC_MAP[ds] : undefined;
        if (m) {
          const val = dec.decode(b.subarray(q + 5, q + 5 + l)).trim();
          if (val)
            tags.push({
              id: `iptc-${ds}-${q}`,
              group: m[1],
              label: `${m[0]} (IPTC)`,
              value: val,
              risk: m[1] !== "Time",
              soft: false,
            });
        }
        q += 5 + l;
      }
    }
    i = p + size + (size % 2);
  }
  return tags;
}

const XMP_FIELDS: [string, string, Group][] = [
  ["xmp:CreatorTool", "Creator tool (XMP)", "Software"],
  ["xmp:CreateDate", "Created (XMP)", "Time"],
  ["photoshop:City", "City (XMP)", "Location"],
  ["photoshop:State", "State (XMP)", "Location"],
  ["photoshop:Country", "Country (XMP)", "Location"],
  ["exif:GPSLatitude", "Latitude (XMP)", "Location"],
  ["exif:GPSLongitude", "Longitude (XMP)", "Location"],
  ["aux:SerialNumber", "Serial number (XMP)", "Identity"],
  ["aux:Lens", "Lens (XMP)", "Device"],
  ["dc:creator", "Creator (XMP)", "Identity"],
  ["dc:rights", "Rights (XMP)", "Identity"],
  ["xmpMM:DocumentID", "Document ID (XMP)", "Identity"],
];

function xmpGet(text: string, name: string): string {
  const esc = name.replace(":", "\\:");
  const a = text.match(new RegExp(`${esc}="([^"]*)"`));
  if (a) return a[1];
  const b = text.match(new RegExp(`<${esc}>\\s*([^<\\s][^<]*)</${esc}>`));
  if (b) return b[1].trim();
  const c = text.match(new RegExp(`<${esc}>[\\s\\S]*?<rdf:li[^>]*>([^<]*)<`));
  return c ? c[1].trim() : "";
}

function parseXmp(text: string, n: number): Tag[] {
  const out: Tag[] = [];
  for (const [key, label, group] of XMP_FIELDS) {
    const v = xmpGet(text, key);
    if (v) out.push({ id: `xmp-${key}-${n}`, group, label, value: v, risk: group === "Location" || group === "Identity", soft: false });
  }
  return out;
}

function iccName(b: Uint8Array, start: number, end: number): string {
  try {
    const base = start;
    const n = u32(b, base + 128);
    for (let i = 0; i < Math.min(n, 64); i++) {
      const e = base + 132 + i * 12;
      if (latin1(b, e, e + 4) !== "desc") continue;
      const off = base + u32(b, e + 4);
      if (off + 12 > end) return "";
      const type = latin1(b, off, off + 4);
      if (type === "desc") {
        const len = u32(b, off + 8);
        return latin1(b, off + 12, off + 12 + Math.max(0, len - 1));
      }
      if (type === "mluc") {
        const l = u32(b, off + 20);
        const o = u32(b, off + 24);
        let s = "";
        for (let k = 0; k + 1 < l; k += 2) s += String.fromCharCode(u16(b, off + o + k));
        return s;
      }
    }
  } catch {
    /* ignore */
  }
  return "";
}

function emptyReport(format: Format, size: number, note?: string): Report {
  return { format, size, tags: [], blocks: [], gps: null, orientation: 1, summary: null, note };
}

function fromTiff(tiff: Uint8Array, r: Report, bid: string) {
  const parsed = parseTiff(tiff);
  if (!parsed) return;
  const s = summarize(parsed);
  r.summary = s;
  r.tags.push(...s.tags);
  r.gps = s.gps;
  r.orientation = s.orientation;
  if (parsed.thumbLen > 0) r.blocks.push({ id: `${bid}-thumb`, kind: "thumbnail", label: "Embedded thumbnail", bytes: parsed.thumbLen, detail: "A small copy of the original image", risk: true });
  if (parsed.makerNoteLen > 0) r.blocks.push({ id: `${bid}-mn`, kind: "makernote", label: "MakerNote", bytes: parsed.makerNoteLen, detail: "Vendor-private block" });
}

export function readReport(b: Uint8Array): Report {
  const format = detectFormat(b);
  const r = emptyReport(format, b.length);
  try {
    if (format === "jpeg") readJpeg(b, r);
    else if (format === "png") readPng(b, r);
    else if (format === "webp") readWebp(b, r);
    else if (format === "heic") r.note = "HEIC metadata can't be listed here. Re-encoding drops all of it.";
    else r.note = "Metadata in this format isn't listed. Re-encoding drops all of it.";
  } catch {
    r.note = "Some metadata couldn't be read.";
  }
  return r;
}

function readJpeg(b: Uint8Array, r: Report) {
  const w = walkJpeg(b);
  let xmpBytes = 0;
  let xmpText = "";
  let iccBytes = 0;
  let iccStart = -1;
  let iccEnd = 0;
  let n = 0;
  for (const s of w.segs) {
    n++;
    const m = s.marker;
    const len = s.end - s.start;
    if (m === 0xe1 && startsWith(b, s.body, "Exif\0\0")) fromTiff(b.subarray(s.body + 6, s.end), r, `e${n}`);
    else if (m === 0xe1 && startsWith(b, s.body, "http://ns.adobe.com/xap/1.0/\0")) {
      xmpBytes += len;
      xmpText += new TextDecoder().decode(b.subarray(s.body + 29, s.end));
    } else if (m === 0xe1 && startsWith(b, s.body, "http://ns.adobe.com/xmp/extension/")) xmpBytes += len;
    else if (m === 0xe2 && startsWith(b, s.body, "ICC_PROFILE\0")) {
      if (iccStart < 0) iccStart = s.body + 14;
      iccEnd = s.end;
      iccBytes += len;
    } else if (m === 0xe2 && startsWith(b, s.body, "MPF\0")) r.blocks.push({ id: `mpf${n}`, kind: "other", label: "Multi-picture index", bytes: len, detail: "Points at extra embedded images" });
    else if (m === 0xed && startsWith(b, s.body, "Photoshop 3.0\0")) {
      r.blocks.push({ id: `ps${n}`, kind: "iptc", label: "Photoshop / IPTC", bytes: len, detail: "Captions, keywords, bylines" });
      r.tags.push(...parseIptc(b, s.body, s.end));
    } else if (m === 0xeb) r.blocks.push({ id: `c2${n}`, kind: "c2pa", label: "Content credentials (JUMBF)", bytes: len, detail: "Provenance manifest", risk: true });
    else if (m === 0xfe) {
      const text = latin1(b, s.body, s.end).replace(/\0/g, "").trim();
      r.blocks.push({ id: `com${n}`, kind: "comment", label: "Comment", bytes: len, detail: text.slice(0, 80), risk: true });
    } else if (m === 0xe0 && startsWith(b, s.body, "JFXX")) r.blocks.push({ id: `jfxx${n}`, kind: "thumbnail", label: "JFIF thumbnail", bytes: len });
    else if (m >= 0xe1 && m <= 0xef && m !== 0xee && m !== 0xe2) r.blocks.push({ id: `app${n}`, kind: "other", label: `APP${m - 0xe0} segment`, bytes: len, detail: latin1(b, s.body, Math.min(s.body + 24, s.end)).replace(/[^\x20-\x7e]/g, "") });
  }
  if (xmpBytes) {
    r.blocks.push({ id: "xmp", kind: "xmp", label: "XMP packet", bytes: xmpBytes, detail: "Editing history, tool names, ratings" });
    r.tags.push(...parseXmp(xmpText, 0));
  }
  if (iccBytes) r.blocks.push({ id: "icc", kind: "icc", label: "Colour profile", bytes: iccBytes, detail: iccName(b, iccStart, iccEnd) || "ICC profile" });
  const trailer = b.length - w.end;
  if (trailer > 16) r.blocks.push({ id: "trailer", kind: "trailer", label: "Data after image end", bytes: trailer, detail: "Often a hidden second image or video", risk: true });
}

function readPng(b: Uint8Array, r: Report) {
  const chunks = walkPng(b);
  const dec = new TextDecoder("utf-8");
  let n = 0;
  for (const c of chunks) {
    n++;
    const body = b.subarray(c.data, c.data + c.len);
    if (c.type === "eXIf") fromTiff(body, r, `e${n}`);
    else if (c.type === "tEXt" || c.type === "iTXt" || c.type === "zTXt") {
      const z = body.indexOf(0);
      const key = latin1(body, 0, z < 0 ? body.length : z);
      let value = "";
      if (c.type === "tEXt") value = latin1(body, z + 1);
      else if (c.type === "iTXt") {
        if (body[z + 1] === 1) value = "(compressed)";
        else {
          let p = z + 3;
          for (let k = 0; k < 2; k++) {
            const nz = body.indexOf(0, p);
            p = nz < 0 ? body.length : nz + 1;
          }
          value = dec.decode(body.subarray(p));
        }
      } else value = "(compressed)";
      if (key === "XML:com.adobe.xmp") {
        r.blocks.push({ id: `xmp${n}`, kind: "xmp", label: "XMP packet", bytes: c.len, detail: "Editing history, tool names, ratings" });
        r.tags.push(...parseXmp(value, n));
        continue;
      }
      const g: Group = /^(author|copyright|description|title|comment|source|disclaimer)$/i.test(key) ? "Identity" : /^software$/i.test(key) ? "Software" : /time|date/i.test(key) ? "Time" : "Other";
      r.tags.push({ id: `png-${n}`, group: g, label: `${key} (PNG text)`, value: value.slice(0, 160) || "(empty)", risk: g === "Identity", soft: false });
    } else if (c.type === "tIME" && c.len === 7) {
      const p = (x: number) => String(x).padStart(2, "0");
      r.tags.push({ id: `time${n}`, group: "Time", label: "Last modified (PNG)", value: `${u16(body, 0)}-${p(body[2])}-${p(body[3])} ${p(body[4])}:${p(body[5])}:${p(body[6])}`, risk: false, soft: false });
    } else if (c.type === "iCCP") {
      r.blocks.push({ id: "icc", kind: "icc", label: "Colour profile", bytes: c.len, detail: latin1(body, 0, Math.max(0, body.indexOf(0))) || "ICC profile" });
    }
  }
  const last = chunks[chunks.length - 1];
  if (last && last.type === "IEND" && b.length - last.end > 16) r.blocks.push({ id: "trailer", kind: "trailer", label: "Data after image end", bytes: b.length - last.end, risk: true });
}

function readWebp(b: Uint8Array, r: Report) {
  for (const c of walkWebp(b)) {
    if (c.id === "EXIF") {
      const off = startsWith(b, c.data, "Exif\0\0") ? 6 : 0;
      fromTiff(b.subarray(c.data + off, c.data + c.size), r, "e");
    } else if (c.id === "XMP ") {
      r.blocks.push({ id: "xmp", kind: "xmp", label: "XMP packet", bytes: c.size, detail: "Editing history, tool names, ratings" });
      r.tags.push(...parseXmp(new TextDecoder().decode(b.subarray(c.data, c.data + c.size)), 0));
    } else if (c.id === "ICCP") {
      r.blocks.push({ id: "icc", kind: "icc", label: "Colour profile", bytes: c.size, detail: iccName(b, c.data, c.data + c.size) || "ICC profile" });
    }
  }
}

/** How many removable fields a report contains (structural tags excluded). */
export function countFields(r: Report) {
  return r.tags.filter((t) => !t.soft).length + r.blocks.filter((x) => x.kind !== "icc").length;
}

/* ------------------------- ICC profiles ------------------------- */

export function extractIcc(b: Uint8Array): Uint8Array | null {
  const format = detectFormat(b);
  try {
    if (format === "jpeg") {
      for (const seg of walkJpeg(b).segs)
        if (seg.marker === 0xe2 && startsWith(b, seg.body, "ICC_PROFILE\0")) return b.subarray(seg.body + 14, seg.end);
    } else if (format === "png") {
      for (const c of walkPng(b)) if (c.type === "iCCP") return b.subarray(c.data, c.data + c.len);
    } else if (format === "webp") {
      for (const c of walkWebp(b)) if (c.id === "ICCP") return b.subarray(c.data, c.data + c.size);
    }
  } catch {
    return null;
  }
  return null;
}

const ICC_MAX = 65519;

function jpegIccSegments(icc: Uint8Array): Uint8Array[] {
  const total = Math.max(1, Math.ceil(icc.length / ICC_MAX));
  const out: Uint8Array[] = [];
  for (let i = 0; i < total; i++) {
    const part = icc.subarray(i * ICC_MAX, Math.min((i + 1) * ICC_MAX, icc.length));
    const payload = concat([utf8.encode("ICC_PROFILE\0"), new Uint8Array([i + 1, total]), part]);
    const len = payload.length + 2;
    out.push(concat([new Uint8Array([0xff, 0xe2, (len >> 8) & 255, len & 255]), payload]));
  }
  return out;
}

function embedIccJpeg(b: Uint8Array, icc: Uint8Array): Uint8Array {
  const w = walkJpeg(b);
  const out: Uint8Array[] = [new Uint8Array([0xff, 0xd8]), ...jpegIccSegments(icc)];
  for (const seg of w.segs) {
    if (seg.marker === 0xe2 && startsWith(b, seg.body, "ICC_PROFILE\0")) continue;
    out.push(b.subarray(seg.start, seg.end));
  }
  out.push(b.subarray(w.scanStart, w.end));
  return concat(out);
}

async function embedIccPng(b: Uint8Array, icc: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream("deflate");
  const stream = new Blob([icc as BlobPart]).stream().pipeThrough(cs);
  const comp = new Uint8Array(await new Response(stream).arrayBuffer());
  const chunk = pngChunk("iCCP", concat([utf8.encode("ICC profile\0"), new Uint8Array([0]), comp]));
  const out: Uint8Array[] = [b.subarray(0, 8)];
  let placed = false;
  for (const c of walkPng(b)) {
    if (c.type === "iCCP") continue;
    out.push(b.subarray(c.start, c.end));
    if (c.type === "IHDR" && !placed) {
      out.push(chunk);
      placed = true;
    }
  }
  return concat(out);
}

function embedIccWebp(b: Uint8Array, icc: Uint8Array, width: number, height: number): Uint8Array {
  const chunks = walkWebp(b);
  const vp8x = chunks.find((c) => c.id === "VP8X");
  const rest = chunks.filter((c) => !["VP8X", "ICCP"].includes(c.id));
  const parts: Uint8Array[] = [];

  if (vp8x) {
    const d = new Uint8Array(10);
    d[0] = b[vp8x.data] | 0x20;
    d.set(b.subarray(vp8x.data + 1, vp8x.data + 10), 1);
    parts.push(webpChunk("VP8X", d));
  } else {
    const d = new Uint8Array(10);
    d[0] = 0x20;
    const w = Math.max(1, width) - 1;
    const h = Math.max(1, height) - 1;
    d[4] = w & 255;
    d[5] = (w >> 8) & 255;
    d[6] = (w >> 16) & 255;
    d[7] = h & 255;
    d[8] = (h >> 8) & 255;
    d[9] = (h >> 16) & 255;
    parts.push(webpChunk("VP8X", d));
  }
  parts.push(webpChunk("ICCP", icc));
  for (const c of rest) parts.push(b.subarray(c.start, c.end));

  const body = concat([utf8.encode("WEBP"), ...parts]);
  return concat([utf8.encode("RIFF"), le32(body.length), body]);
}

/** Attach an ICC profile to an already-encoded image, replacing any existing one. */
export async function embedIcc(b: Uint8Array, icc: Uint8Array, width: number, height: number): Promise<Uint8Array> {
  const format = detectFormat(b);
  if (format === "jpeg") return embedIccJpeg(b, icc);
  if (format === "png") return embedIccPng(b, icc);
  if (format === "webp") return embedIccWebp(b, icc, width, height);
  return b;
}
