import { concat, utf8 } from "./bytes";

export interface ExifFields {
  orientation?: number;
  width?: number;
  height?: number;
  make?: string;
  model?: string;
  software?: string;
  artist?: string;
  copyright?: string;
  lensMake?: string;
  lensModel?: string;
  lensSpec?: [number, number, number, number];
  /** wall-clock time at the place of capture */
  local?: { y: number; mo: number; d: number; h: number; mi: number; s: number; offsetMin: number };
  iso?: number;
  exposure?: [number, number];
  fNumber?: number;
  focal?: number;
  focal35?: number;
  gps?: { lat: number; lon: number };
  extras?: { bodySerial?: string; ownerName?: string; lensSerial?: string; uniqueId?: string; comment?: string; subSec?: string };
}

interface Entry {
  tag: number;
  type: number;
  count: number;
  data: Uint8Array;
}

const asc = (tag: number, s: string): Entry => {
  const d = utf8.encode(s);
  const o = new Uint8Array(d.length + 1);
  o.set(d);
  return { tag, type: 2, count: o.length, data: o };
};
const short = (tag: number, v: number[]): Entry => {
  const d = new Uint8Array(v.length * 2);
  const dv = new DataView(d.buffer);
  v.forEach((x, i) => dv.setUint16(i * 2, x, true));
  return { tag, type: 3, count: v.length, data: d };
};
const long = (tag: number, v: number[]): Entry => {
  const d = new Uint8Array(v.length * 4);
  const dv = new DataView(d.buffer);
  v.forEach((x, i) => dv.setUint32(i * 4, x, true));
  return { tag, type: 4, count: v.length, data: d };
};
const rat = (tag: number, v: [number, number][], signed = false): Entry => {
  const d = new Uint8Array(v.length * 8);
  const dv = new DataView(d.buffer);
  v.forEach(([n, m], i) => {
    if (signed) {
      dv.setInt32(i * 8, n, true);
      dv.setInt32(i * 8 + 4, m, true);
    } else {
      dv.setUint32(i * 8, n, true);
      dv.setUint32(i * 8 + 4, m, true);
    }
  });
  return { tag, type: signed ? 10 : 5, count: v.length, data: d };
};
const bytes = (tag: number, v: number[] | Uint8Array, type = 7): Entry => {
  const d = Uint8Array.from(v);
  return { tag, type, count: d.length, data: d };
};

const ifdSize = (es: Entry[]) => {
  let s = 2 + es.length * 12 + 4;
  for (const e of es) if (e.data.length > 4) s += e.data.length + (e.data.length & 1);
  return s;
};

function writeIfd(es: Entry[], start: number): Uint8Array {
  es.sort((a, b) => a.tag - b.tag);
  const out = new Uint8Array(ifdSize(es));
  const dv = new DataView(out.buffer);
  dv.setUint16(0, es.length, true);
  let dp = 2 + es.length * 12 + 4;
  es.forEach((e, i) => {
    const p = 2 + i * 12;
    dv.setUint16(p, e.tag, true);
    dv.setUint16(p + 2, e.type, true);
    dv.setUint32(p + 4, e.count, true);
    if (e.data.length <= 4) out.set(e.data, p + 8);
    else {
      dv.setUint32(p + 8, start + dp, true);
      out.set(e.data, dp);
      dp += e.data.length + (e.data.length & 1);
    }
  });
  return out;
}

const pad = (n: number, l = 2) => String(n).padStart(l, "0");

export function fmtOffset(min: number) {
  const sign = min < 0 ? "-" : "+";
  const a = Math.abs(min);
  return `${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

function dms(v: number): [number, number][] {
  const a = Math.abs(v);
  const d = Math.floor(a);
  const mFloat = (a - d) * 60;
  const m = Math.floor(mFloat);
  const s = (mFloat - m) * 60;
  return [
    [d, 1],
    [m, 1],
    [Math.round(s * 10000), 10000],
  ];
}

const apex = (v: number): [number, number] => [Math.round(v * 1000), 1000];

export function buildTiff(f: ExifFields): Uint8Array {
  const ifd0: Entry[] = [];
  const ex: Entry[] = [];
  const gp: Entry[] = [];

  if (f.make) ifd0.push(asc(0x010f, f.make));
  if (f.model) ifd0.push(asc(0x0110, f.model));
  ifd0.push(short(0x0112, [f.orientation ?? 1]));
  if (f.software) ifd0.push(asc(0x0131, f.software));
  if (f.artist) ifd0.push(asc(0x013b, f.artist));
  if (f.copyright) ifd0.push(asc(0x8298, f.copyright));

  if (f.local) {
    const { y, mo, d, h, mi, s, offsetMin } = f.local;
    const stamp = `${pad(y, 4)}:${pad(mo)}:${pad(d)} ${pad(h)}:${pad(mi)}:${pad(s)}`;
    ifd0.push(asc(0x0132, stamp));
    ex.push(asc(0x9003, stamp), asc(0x9004, stamp));
    const off = fmtOffset(offsetMin);
    ex.push(asc(0x9010, off), asc(0x9011, off), asc(0x9012, off));
    if (f.gps) {
      const utc = new Date(Date.UTC(y, mo - 1, d, h, mi, s) - offsetMin * 60000);
      gp.push(rat(0x07, [[utc.getUTCHours(), 1], [utc.getUTCMinutes(), 1], [utc.getUTCSeconds(), 1]]));
      gp.push(asc(0x1d, `${pad(utc.getUTCFullYear(), 4)}:${pad(utc.getUTCMonth() + 1)}:${pad(utc.getUTCDate())}`));
    }
  }

  if (f.exposure) {
    ex.push(rat(0x829a, [f.exposure]));
    ex.push(rat(0x9201, [apex(-Math.log2(f.exposure[0] / f.exposure[1]))], true));
    ex.push(short(0x8822, [2]));
    ex.push(short(0x9207, [5]));
    ex.push(short(0x9209, [16]));
  }
  if (f.fNumber) {
    ex.push(rat(0x829d, [[Math.round(f.fNumber * 100), 100]]));
    ex.push(rat(0x9202, [apex(2 * Math.log2(f.fNumber))]));
  }
  if (f.iso) ex.push(short(0x8827, [Math.min(65535, Math.round(f.iso))]));
  if (f.focal) ex.push(rat(0x920a, [[Math.round(f.focal * 100), 100]]));
  if (f.focal35) ex.push(short(0xa405, [Math.round(f.focal35)]));
  if (f.lensSpec) ex.push(rat(0xa432, f.lensSpec.map((x) => [Math.round(x * 1000), 1000] as [number, number])));
  if (f.lensMake) ex.push(asc(0xa433, f.lensMake));
  if (f.lensModel) ex.push(asc(0xa434, f.lensModel));

  const x = f.extras;
  if (x?.ownerName) ex.push(asc(0xa430, x.ownerName));
  if (x?.bodySerial) ex.push(asc(0xa431, x.bodySerial));
  if (x?.lensSerial) ex.push(asc(0xa435, x.lensSerial));
  if (x?.uniqueId) ex.push(asc(0xa420, x.uniqueId));
  if (x?.comment) ex.push(bytes(0x9286, concat([utf8.encode("ASCII\0\0\0"), utf8.encode(x.comment)])));
  if (x?.subSec) {
    ex.push(asc(0x9290, x.subSec), asc(0x9291, x.subSec), asc(0x9292, x.subSec));
  }

  if (f.gps) {
    gp.push(bytes(0x00, [2, 3, 0, 0], 1));
    gp.push(asc(0x01, f.gps.lat >= 0 ? "N" : "S"), rat(0x02, dms(f.gps.lat)));
    gp.push(asc(0x03, f.gps.lon >= 0 ? "E" : "W"), rat(0x04, dms(f.gps.lon)));
    gp.push(asc(0x12, "WGS-84"));
  }

  const hasEx = ex.length > 0;
  if (hasEx) {
    ex.push(bytes(0x9000, utf8.encode("0232")));
    ex.push(bytes(0x9101, [1, 2, 3, 0]));
    ex.push(bytes(0xa000, utf8.encode("0100")));
    ex.push(short(0xa001, [1]));
    if (f.width && f.height) ex.push(long(0xa002, [f.width]), long(0xa003, [f.height]));
    ex.push(short(0xa402, [0]), short(0xa403, [0]), short(0xa406, [0]));
  }
  const hasGps = gp.length > 0;
  const pEx = long(0x8769, [0]);
  const pGp = long(0x8825, [0]);
  if (hasEx) ifd0.push(pEx);
  if (hasGps) ifd0.push(pGp);

  const s0 = ifdSize(ifd0);
  const offEx = 8 + s0;
  const offGp = offEx + (hasEx ? ifdSize(ex) : 0);
  new DataView(pEx.data.buffer).setUint32(0, offEx, true);
  new DataView(pGp.data.buffer).setUint32(0, offGp, true);

  return concat([
    new Uint8Array([0x49, 0x49, 42, 0, 8, 0, 0, 0]),
    writeIfd(ifd0, 8),
    hasEx ? writeIfd(ex, offEx) : new Uint8Array(0),
    hasGps ? writeIfd(gp, offGp) : new Uint8Array(0),
  ]);
}

/** Parse "1/250", "0.5", "2" into a rational. */
export function parseShutter(s: string): [number, number] | null {
  const t = s.trim().replace(/s$/i, "").trim();
  const frac = t.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (frac) {
    let a = parseFloat(frac[1]);
    let b = parseFloat(frac[2]);
    if (!(a > 0 && b > 0)) return null;
    if (!Number.isInteger(a) || !Number.isInteger(b)) {
      a = Math.round(a * 10);
      b = Math.round(b * 10);
    }
    const g = (x: number, y: number): number => (y ? g(y, x % y) : x);
    const d = g(a, b) || 1;
    return [a / d, b / d];
  }
  const n = parseFloat(t);
  if (!isFinite(n) || n <= 0) return null;
  if (n < 1) return [1, Math.round(1 / n)];
  return [Math.round(n * 10), 10];
}
