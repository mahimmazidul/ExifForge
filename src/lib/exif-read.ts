import { latin1 } from "./bytes";

export type Group = "Location" | "Identity" | "Device" | "Time" | "Capture" | "Software" | "Other";
export const GROUP_ORDER: Group[] = ["Location", "Identity", "Device", "Time", "Capture", "Software", "Other"];

export type IfdName = "IFD0" | "Exif" | "GPS" | "IFD1" | "Interop";

export interface RawEntry {
  ifd: IfdName;
  tag: number;
  type: number;
  count: number;
  nums: number[];
  str: string;
  raw: Uint8Array;
}

export interface ParsedTiff {
  entries: RawEntry[];
  thumbLen: number;
  makerNoteLen: number;
}

export interface Tag {
  id: string;
  group: Group;
  label: string;
  value: string;
  /** can identify a person, place or device */
  risk: boolean;
  /** structural field, listed in aggregate only */
  soft: boolean;
}

const TYPE_SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

export function parseTiff(u8: Uint8Array): ParsedTiff | null {
  if (u8.length < 12) return null;
  const bo = String.fromCharCode(u8[0], u8[1]);
  const le = bo === "II";
  if (!le && bo !== "MM") return null;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint16(2, le) !== 42) return null;

  const entries: RawEntry[] = [];
  const seen = new Set<number>();
  let thumbLen = 0;
  let makerNoteLen = 0;

  const readIfd = (off: number, ifd: IfdName, depth = 0): number => {
    if (off < 8 || off + 2 > u8.length || seen.has(off) || depth > 4) return 0;
    seen.add(off);
    const n = dv.getUint16(off, le);
    for (let i = 0; i < n; i++) {
      const p = off + 2 + i * 12;
      if (p + 12 > u8.length) break;
      const tag = dv.getUint16(p, le);
      const type = dv.getUint16(p + 2, le);
      const count = dv.getUint32(p + 4, le);
      const unit = TYPE_SIZE[type] ?? 0;
      const size = unit * count;
      if (!unit || size > u8.length) continue;
      const dataOff = size <= 4 ? p + 8 : dv.getUint32(p + 8, le);
      if (dataOff + size > u8.length) continue;
      const raw = u8.subarray(dataOff, dataOff + size);
      const rdv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      const nums: number[] = [];
      let str = "";
      const lim = Math.min(count, 64);
      switch (type) {
        case 2: {
          let end = raw.length;
          const z = raw.indexOf(0);
          if (z >= 0) end = z;
          str = new TextDecoder("utf-8").decode(raw.subarray(0, end)).trim();
          break;
        }
        case 1:
        case 7:
          for (let k = 0; k < Math.min(raw.length, 64); k++) nums.push(raw[k]);
          break;
        case 6:
          for (let k = 0; k < lim; k++) nums.push(rdv.getInt8(k));
          break;
        case 3:
          for (let k = 0; k < lim; k++) nums.push(rdv.getUint16(k * 2, le));
          break;
        case 8:
          for (let k = 0; k < lim; k++) nums.push(rdv.getInt16(k * 2, le));
          break;
        case 4:
          for (let k = 0; k < lim; k++) nums.push(rdv.getUint32(k * 4, le));
          break;
        case 9:
          for (let k = 0; k < lim; k++) nums.push(rdv.getInt32(k * 4, le));
          break;
        case 5:
          for (let k = 0; k < lim; k++) {
            const d = rdv.getUint32(k * 8 + 4, le);
            nums.push(d ? rdv.getUint32(k * 8, le) / d : 0);
          }
          break;
        case 10:
          for (let k = 0; k < lim; k++) {
            const d = rdv.getInt32(k * 8 + 4, le);
            nums.push(d ? rdv.getInt32(k * 8, le) / d : 0);
          }
          break;
        case 11:
          for (let k = 0; k < lim; k++) nums.push(rdv.getFloat32(k * 4, le));
          break;
        case 12:
          for (let k = 0; k < lim; k++) nums.push(rdv.getFloat64(k * 8, le));
          break;
      }
      entries.push({ ifd, tag, type, count, nums, str, raw });

      if (ifd === "IFD0" && tag === 0x8769) readIfd(nums[0], "Exif", depth + 1);
      else if (ifd === "IFD0" && tag === 0x8825) readIfd(nums[0], "GPS", depth + 1);
      else if (ifd === "Exif" && tag === 0xa005) readIfd(nums[0], "Interop", depth + 1);
      else if (ifd === "Exif" && tag === 0x927c) makerNoteLen = raw.length;
      else if (ifd === "IFD1" && tag === 0x0202) thumbLen = nums[0] || 0;
    }
    const nextPos = off + 2 + n * 12;
    return nextPos + 4 <= u8.length ? dv.getUint32(nextPos, le) : 0;
  };

  const next = readIfd(dv.getUint32(4, le), "IFD0");
  if (next) readIfd(next, "IFD1");
  return { entries, thumbLen, makerNoteLen };
}

/* ---------- tag dictionary ---------- */

interface Def {
  n: string;
  g: Group;
  risk?: boolean;
  soft?: boolean;
  hide?: boolean;
}

const D0: Record<number, Def> = {
  0x010e: { n: "Image description", g: "Identity", risk: true },
  0x010f: { n: "Make", g: "Device" },
  0x0110: { n: "Model", g: "Device" },
  0x0112: { n: "Orientation", g: "Other", soft: true },
  0x011a: { n: "X resolution", g: "Other", soft: true },
  0x011b: { n: "Y resolution", g: "Other", soft: true },
  0x0128: { n: "Resolution unit", g: "Other", soft: true },
  0x0131: { n: "Software", g: "Software" },
  0x0132: { n: "Modified", g: "Time" },
  0x013b: { n: "Artist", g: "Identity", risk: true },
  0x0213: { n: "YCbCr positioning", g: "Other", soft: true },
  0x8298: { n: "Copyright", g: "Identity", risk: true },
  0x9c9b: { n: "Title (Windows)", g: "Identity", risk: true },
  0x9c9c: { n: "Comment (Windows)", g: "Identity", risk: true },
  0x9c9d: { n: "Author (Windows)", g: "Identity", risk: true },
  0x9c9e: { n: "Keywords (Windows)", g: "Identity", risk: true },
  0x9c9f: { n: "Subject (Windows)", g: "Identity", risk: true },
  0xc4a5: { n: "PrintIM", g: "Other", soft: true },
  0x8769: { n: "", g: "Other", hide: true },
  0x8825: { n: "", g: "Other", hide: true },
};

const DE: Record<number, Def> = {
  0x829a: { n: "Exposure time", g: "Capture" },
  0x829d: { n: "Aperture", g: "Capture" },
  0x8822: { n: "Exposure program", g: "Capture" },
  0x8827: { n: "ISO", g: "Capture" },
  0x8830: { n: "Sensitivity type", g: "Other", soft: true },
  0x8832: { n: "Recommended exposure index", g: "Capture" },
  0x9000: { n: "Exif version", g: "Other", soft: true },
  0x9003: { n: "Date taken", g: "Time" },
  0x9004: { n: "Date digitized", g: "Time" },
  0x9010: { n: "Offset time", g: "Time" },
  0x9011: { n: "Offset time (original)", g: "Time" },
  0x9012: { n: "Offset time (digitized)", g: "Time" },
  0x9101: { n: "Components", g: "Other", soft: true },
  0x9102: { n: "Compressed bits per pixel", g: "Other", soft: true },
  0x9201: { n: "Shutter speed value", g: "Capture" },
  0x9202: { n: "Aperture value", g: "Capture" },
  0x9203: { n: "Brightness", g: "Capture" },
  0x9204: { n: "Exposure bias", g: "Capture" },
  0x9205: { n: "Max aperture", g: "Capture" },
  0x9206: { n: "Subject distance", g: "Capture" },
  0x9207: { n: "Metering mode", g: "Capture" },
  0x9208: { n: "Light source", g: "Capture" },
  0x9209: { n: "Flash", g: "Capture" },
  0x920a: { n: "Focal length", g: "Capture" },
  0x9214: { n: "Subject area", g: "Capture" },
  0x927c: { n: "", g: "Other", hide: true },
  0x9286: { n: "User comment", g: "Identity", risk: true },
  0x9290: { n: "Sub-second", g: "Time" },
  0x9291: { n: "Sub-second (original)", g: "Time" },
  0x9292: { n: "Sub-second (digitized)", g: "Time" },
  0xa000: { n: "Flashpix version", g: "Other", soft: true },
  0xa001: { n: "Colour space", g: "Other", soft: true },
  0xa002: { n: "Pixel width", g: "Other", soft: true },
  0xa003: { n: "Pixel height", g: "Other", soft: true },
  0xa005: { n: "", g: "Other", hide: true },
  0xa217: { n: "Sensing method", g: "Other", soft: true },
  0xa300: { n: "File source", g: "Other", soft: true },
  0xa301: { n: "Scene type", g: "Other", soft: true },
  0xa401: { n: "Custom rendered", g: "Capture" },
  0xa402: { n: "Exposure mode", g: "Capture" },
  0xa403: { n: "White balance", g: "Capture" },
  0xa404: { n: "Digital zoom", g: "Capture" },
  0xa405: { n: "Focal length (35mm eq.)", g: "Capture" },
  0xa406: { n: "Scene capture type", g: "Capture" },
  0xa407: { n: "Gain control", g: "Capture" },
  0xa408: { n: "Contrast", g: "Capture" },
  0xa409: { n: "Saturation", g: "Capture" },
  0xa40a: { n: "Sharpness", g: "Capture" },
  0xa40c: { n: "Subject distance range", g: "Capture" },
  0xa420: { n: "Image unique ID", g: "Identity", risk: true },
  0xa430: { n: "Owner name", g: "Identity", risk: true },
  0xa431: { n: "Body serial number", g: "Identity", risk: true },
  0xa432: { n: "Lens specification", g: "Device" },
  0xa433: { n: "Lens make", g: "Device" },
  0xa434: { n: "Lens model", g: "Device" },
  0xa435: { n: "Lens serial number", g: "Identity", risk: true },
  0xa460: { n: "Composite image", g: "Software" },
  0xa500: { n: "Gamma", g: "Other", soft: true },
};

const DG: Record<number, Def> = {
  0x00: { n: "GPS version", g: "Location", soft: true },
  0x01: { n: "", g: "Location", hide: true },
  0x02: { n: "Latitude", g: "Location", risk: true },
  0x03: { n: "", g: "Location", hide: true },
  0x04: { n: "Longitude", g: "Location", risk: true },
  0x05: { n: "", g: "Location", hide: true },
  0x06: { n: "Altitude", g: "Location", risk: true },
  0x07: { n: "GPS time (UTC)", g: "Location", risk: true },
  0x08: { n: "Satellites", g: "Location", risk: true },
  0x09: { n: "GPS status", g: "Location", risk: true },
  0x0a: { n: "Measure mode", g: "Location", risk: true },
  0x0b: { n: "GPS precision", g: "Location", risk: true },
  0x0c: { n: "", g: "Location", hide: true },
  0x0d: { n: "Speed", g: "Location", risk: true },
  0x0e: { n: "", g: "Location", hide: true },
  0x0f: { n: "Track", g: "Location", risk: true },
  0x10: { n: "", g: "Location", hide: true },
  0x11: { n: "Heading", g: "Location", risk: true },
  0x12: { n: "Map datum", g: "Location", risk: true },
  0x1b: { n: "Processing method", g: "Location", risk: true },
  0x1c: { n: "Area information", g: "Location", risk: true },
  0x1d: { n: "GPS date", g: "Location", risk: true },
  0x1f: { n: "Positioning error", g: "Location", risk: true },
};

const PROGRAM = ["Not defined", "Manual", "Normal", "Aperture priority", "Shutter priority", "Creative", "Action", "Portrait", "Landscape"];
const METERING = ["Unknown", "Average", "Center-weighted", "Spot", "Multi-spot", "Pattern", "Partial"];

function dmsToDec(n: number[], ref: string): number | null {
  if (n.length < 3) return null;
  const v = n[0] + n[1] / 60 + n[2] / 3600;
  if (!isFinite(v)) return null;
  return /^[SW]/i.test(ref) ? -v : v;
}

export function fmtCoord(v: number, axis: "lat" | "lon") {
  const hemi = axis === "lat" ? (v >= 0 ? "N" : "S") : v >= 0 ? "E" : "W";
  return `${Math.abs(v).toFixed(5)}° ${hemi}`;
}

function fmtShutter(t: number) {
  if (!t) return "—";
  if (t >= 1) return `${+t.toFixed(1)} s`;
  return `1/${Math.round(1 / t)} s`;
}

function utf16(raw: Uint8Array) {
  let s = "";
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const c = raw[i] | (raw[i + 1] << 8);
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
}

function userComment(raw: Uint8Array) {
  if (raw.length <= 8) return "";
  const head = latin1(raw, 0, 8);
  const body = raw.subarray(8);
  if (head.startsWith("UNICODE")) return new TextDecoder("utf-16le").decode(body).replace(/\0+$/, "");
  return latin1(body).replace(/\0+$/, "").trim();
}

function fmtValue(ifd: IfdName, e: RawEntry): string {
  const n = e.nums;
  if (e.type === 2) return e.str;
  if (ifd === "IFD0" && e.tag >= 0x9c9b && e.tag <= 0x9c9f) return utf16(e.raw);
  if (ifd === "Exif") {
    switch (e.tag) {
      case 0x829a:
        return fmtShutter(n[0]);
      case 0x829d:
        return `ƒ/${+n[0].toFixed(2)}`;
      case 0x920a:
        return `${+n[0].toFixed(2)} mm`;
      case 0xa405:
        return `${n[0]} mm`;
      case 0x8822:
        return PROGRAM[n[0]] ?? String(n[0]);
      case 0x9207:
        return METERING[n[0]] ?? String(n[0]);
      case 0x9209:
        return n[0] & 1 ? "Fired" : "Did not fire";
      case 0x9201:
        return fmtShutter(Math.pow(2, -n[0]));
      case 0x9202:
      case 0x9205:
        return `ƒ/${+Math.pow(2, n[0] / 2).toFixed(2)}`;
      case 0x9204:
        return `${n[0] > 0 ? "+" : ""}${+n[0].toFixed(2)} EV`;
      case 0x9206:
        return `${+n[0].toFixed(1)} m`;
      case 0x9286:
        return userComment(e.raw);
      case 0xa403:
        return n[0] === 0 ? "Auto" : "Manual";
      case 0xa402:
        return ["Auto", "Manual", "Auto bracket"][n[0]] ?? String(n[0]);
      case 0xa432:
        if (n.length < 4) return "";
        return `${n[0] === n[1] ? +n[0].toFixed(2) : `${+n[0].toFixed(1)}–${+n[1].toFixed(1)}`} mm  ƒ/${n[2] === n[3] ? +n[2].toFixed(2) : `${+n[2].toFixed(1)}–${+n[3].toFixed(1)}`}`;
      case 0xa420:
        return e.str || latin1(e.raw).replace(/\0/g, "");
      case 0x9000:
      case 0xa000:
        return latin1(e.raw);
      case 0x9101:
        return n.join(" ");
      case 0xa406:
        return ["Standard", "Landscape", "Portrait", "Night"][n[0]] ?? String(n[0]);
      case 0xa001:
        return n[0] === 1 ? "sRGB" : "Uncalibrated";
      case 0xa301:
      case 0xa300:
        return String(n[0]);
    }
  }
  if (e.type === 7 || e.type === 1) {
    if (e.raw.length > 16) return `${e.raw.length} bytes`;
    return n.join(" ");
  }
  if (n.length === 0) return "";
  if (n.length > 6) return `${n.slice(0, 6).map((x) => +x.toFixed(3)).join(", ")}…`;
  return n.map((x) => (Number.isInteger(x) ? x : +x.toFixed(4))).join(", ");
}

export interface GpsFix {
  lat: number;
  lon: number;
}

export interface ExifSummary {
  tags: Tag[];
  gps: GpsFix | null;
  orientation: number;
  make: string;
  model: string;
  lensModel: string;
  lensMake: string;
  software: string;
  iso: number | null;
  exposureTime: number | null;
  fNumber: number | null;
  focal: number | null;
  focal35: number | null;
  date: string; // "YYYY:MM:DD HH:MM:SS"
  offset: string;
  artist: string;
  copyright: string;
}

export function summarize(t: ParsedTiff): ExifSummary {
  const tags: Tag[] = [];
  const get = (ifd: IfdName, tag: number) => t.entries.find((e) => e.ifd === ifd && e.tag === tag);
  const s = (ifd: IfdName, tag: number) => get(ifd, tag)?.str ?? "";
  const num = (ifd: IfdName, tag: number) => {
    const v = get(ifd, tag)?.nums[0];
    return v === undefined || !isFinite(v) ? null : v;
  };

  let gps: GpsFix | null = null;
  const latE = get("GPS", 2);
  const lonE = get("GPS", 4);
  if (latE && lonE) {
    const lat = dmsToDec(latE.nums, s("GPS", 1));
    const lon = dmsToDec(lonE.nums, s("GPS", 3));
    if (lat !== null && lon !== null) gps = { lat, lon };
  }

  for (const e of t.entries) {
    if (e.ifd === "IFD1" || e.ifd === "Interop") continue;
    const table = e.ifd === "IFD0" ? D0 : e.ifd === "Exif" ? DE : DG;
    const def = table[e.tag];
    if (def?.hide) continue;
    let value: string;
    if (e.ifd === "GPS" && e.tag === 2 && gps) value = fmtCoord(gps.lat, "lat");
    else if (e.ifd === "GPS" && e.tag === 4 && gps) value = fmtCoord(gps.lon, "lon");
    else if (e.ifd === "GPS" && e.tag === 6) value = `${+e.nums[0].toFixed(1)} m${num("GPS", 5) === 1 ? " below sea level" : ""}`;
    else if (e.ifd === "GPS" && e.tag === 7) value = e.nums.slice(0, 3).map((x) => String(Math.round(x)).padStart(2, "0")).join(":");
    else if (e.ifd === "GPS" && (e.tag === 0x11 || e.tag === 0x0f)) value = `${+e.nums[0].toFixed(1)}°`;
    else value = fmtValue(e.ifd, e);
    if (!value && !def) continue;
    tags.push({
      id: `${e.ifd}-${e.tag.toString(16)}`,
      group: def?.g ?? (e.ifd === "GPS" ? "Location" : "Other"),
      label: def?.n || `Tag 0x${e.tag.toString(16).toUpperCase().padStart(4, "0")}`,
      value: value || "(empty)",
      risk: !!def?.risk || e.ifd === "GPS",
      soft: !!def?.soft || (!def && e.ifd !== "GPS"),
    });
  }

  const dateRaw = s("Exif", 0x9003) || s("Exif", 0x9004) || s("IFD0", 0x0132);
  const orient = num("IFD0", 0x0112) ?? 1;
  return {
    tags,
    gps,
    orientation: orient >= 1 && orient <= 8 ? orient : 1,
    make: s("IFD0", 0x010f),
    model: s("IFD0", 0x0110),
    lensModel: s("Exif", 0xa434),
    lensMake: s("Exif", 0xa433),
    software: s("IFD0", 0x0131),
    iso: num("Exif", 0x8827),
    exposureTime: num("Exif", 0x829a),
    fNumber: num("Exif", 0x829d),
    focal: num("Exif", 0x920a),
    focal35: num("Exif", 0xa405),
    date: dateRaw,
    offset: s("Exif", 0x9011) || s("Exif", 0x9010),
    artist: s("IFD0", 0x013b),
    copyright: s("IFD0", 0x8298),
  };
}
