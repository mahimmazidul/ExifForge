import { CITIES, DEVICES, findDevice, type City, type Device, type Lens } from "./catalog";
import type { Target } from "./build";
import type { ExifFields } from "./exif-write";
import { parseShutter } from "./exif-write";
import type { ExifSummary } from "./exif-read";

export interface Sections {
  device: boolean;
  exposure: boolean;
  time: boolean;
  location: boolean;
  credit: boolean;
}

export interface Profile {
  deviceId: string;
  lensId: string;
  make: string;
  model: string;
  software: string;
  lensMake: string;
  lensModel: string;
  iso: string;
  shutter: string;
  aperture: string;
  focal: string;
  focal35: string;
  /** datetime-local, wall-clock at the place of capture */
  date: string;
  lat: string;
  lon: string;
  place: string;
  tzName: string;
  artist: string;
  copyright: string;
}

export interface Settings {
  sections: Sections;
  profile: Profile;
  keepIcc: boolean;
  target: Target;
  quality: number;
  finish: boolean;
  forensic: boolean;
}

export const SECTION_KEYS: (keyof Sections)[] = ["device", "exposure", "time", "location", "credit"];

export const emptyProfile = (): Profile => ({
  deviceId: "",
  lensId: "",
  make: "",
  model: "",
  software: "",
  lensMake: "",
  lensModel: "",
  iso: "",
  shutter: "",
  aperture: "",
  focal: "",
  focal35: "",
  date: "",
  lat: "",
  lon: "",
  place: "",
  tzName: "",
  artist: "",
  copyright: "",
});

export const defaultSettings = (): Settings => ({
  sections: { device: false, exposure: false, time: false, location: false, credit: false },
  profile: emptyProfile(),
  keepIcc: true,
  target: "original",
  quality: 92,
  finish: false,
  forensic: false,
});

/* ---------- time zones ---------- */

function zoneOffset(tz: string, utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(new Date(utcMs));
  const g = (t: string) => +parts.find((p) => p.type === t)!.value;
  const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"), g("second"));
  return Math.round((asUtc - utcMs) / 60000);
}

export function offsetForLocal(tz: string, y: number, mo: number, d: number, h: number, mi: number, s: number) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const first = zoneOffset(tz, guess);
  return zoneOffset(tz, guess - first * 60000);
}

export function parseLocal(date: string) {
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return { y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5], s: m[6] ? +m[6] : 0 };
}

export function currentLocalInput(): string {
  const d = new Date();
  d.setSeconds(0, 0);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
}

export function utcLabel(min: number) {
  const sign = min < 0 ? "−" : "+";
  const a = Math.abs(min);
  const h = Math.floor(a / 60);
  const m = a % 60;
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}

export function resolveOffset(s: Settings): number {
  const loc = parseLocal(s.profile.date);
  const lon = parseFloat(s.profile.lon);
  if (s.sections.location && loc && s.profile.tzName) {
    try {
      return offsetForLocal(s.profile.tzName, loc.y, loc.mo, loc.d, loc.h, loc.mi, loc.s);
    } catch {
      /* fall through */
    }
  }
  if (s.sections.location && isFinite(lon)) return Math.round(lon / 15) * 60;
  return -new Date().getTimezoneOffset();
}

/* ---------- settings → EXIF ---------- */

export function validCoord(lat: string, lon: string) {
  const a = parseFloat(lat);
  const o = parseFloat(lon);
  if (!isFinite(a) || !isFinite(o) || Math.abs(a) > 90 || Math.abs(o) > 180) return null;
  return { lat: a, lon: o };
}

export function lensFor(p: Profile): { device: Device | null; lens: Lens | null } {
  const device = findDevice(p.deviceId);
  const lens = device?.lenses.find((l) => l.id === p.lensId) ?? null;
  return { device, lens };
}

export function toFields(s: Settings): ExifFields | null {
  const f: ExifFields = {};
  const p = s.profile;
  const sec = s.sections;
  let any = false;
  const set = <K extends keyof ExifFields>(k: K, v: ExifFields[K] | undefined | "") => {
    if (v === undefined || v === "" || (typeof v === "number" && !isFinite(v))) return;
    f[k] = v as ExifFields[K];
    any = true;
  };

  if (sec.device) {
    set("make", p.make.trim());
    set("model", p.model.trim());
    set("software", p.software.trim());
    set("lensMake", p.lensMake.trim());
    set("lensModel", p.lensModel.trim());
    const { lens } = lensFor(p);
    if (lens && p.lensModel === lens.name) set("lensSpec", [lens.fmin, lens.fmax, lens.amin, lens.amax]);
  }
  if (sec.exposure) {
    const iso = parseInt(p.iso, 10);
    if (iso > 0) set("iso", iso);
    const sh = parseShutter(p.shutter);
    if (sh) set("exposure", sh);
    const ap = parseFloat(p.aperture);
    if (ap > 0) set("fNumber", ap);
    const fl = parseFloat(p.focal);
    if (fl > 0) set("focal", fl);
    const f35 = parseFloat(p.focal35);
    if (f35 > 0) set("focal35", f35);
  }
  const local = sec.time ? parseLocal(p.date) : null;
  if (local) set("local", { ...local, offsetMin: resolveOffset(s) });
  if (sec.location) {
    const c = validCoord(p.lat, p.lon);
    if (c) set("gps", c);
  }
  if (sec.credit) {
    set("artist", p.artist.trim());
    set("copyright", p.copyright.trim());
  }
  return any ? f : null;
}

/* ---------- sanity checks ---------- */

export interface Note {
  level: "warn" | "info";
  text: string;
}

export function evOf(aperture: number, shutter: [number, number], iso: number) {
  const t = shutter[0] / shutter[1];
  return Math.log2((aperture * aperture) / t) - Math.log2(iso / 100);
}

export function check(s: Settings): Note[] {
  const notes: Note[] = [];
  const p = s.profile;
  const { device, lens } = lensFor(p);
  if (s.sections.exposure) {
    const ap = parseFloat(p.aperture);
    const iso = parseInt(p.iso, 10);
    const sh = parseShutter(p.shutter);
    const fl = parseFloat(p.focal);
    if (p.shutter && !sh) notes.push({ level: "warn", text: "Shutter speed isn't readable. Try 1/250 or 0.5." });
    if (ap > 0 && iso > 0 && sh) {
      const ev = evOf(ap, sh, iso);
      if (ev > 17) notes.push({ level: "warn", text: `Exposure works out to EV ${ev.toFixed(1)}, brighter than sun on snow.` });
      else if (ev < -4) notes.push({ level: "warn", text: `Exposure works out to EV ${ev.toFixed(1)}, darker than a moonlit night.` });
      else notes.push({ level: "info", text: `Exposure works out to EV ${ev.toFixed(1)} at ISO 100.` });
    }
    if (lens && ap > 0 && ap < Math.min(lens.amin, lens.amax) - 0.05) notes.push({ level: "warn", text: `ƒ/${ap} is wider than this lens opens (ƒ/${Math.min(lens.amin, lens.amax)}).` });
    if (lens && fl > 0 && (fl < lens.fmin - 0.06 || fl > lens.fmax + 0.06))
      notes.push({ level: "warn", text: `${fl} mm is outside this lens's ${lens.fmin === lens.fmax ? `${lens.fmin} mm` : `${lens.fmin}–${lens.fmax} mm`} range.` });
    if (device && iso > 0 && (iso < device.iso[0] || iso > device.iso[1])) notes.push({ level: "warn", text: `ISO ${iso} is outside the ${device.model} range (${device.iso[0]}–${device.iso[1]}).` });
  }
  if (s.sections.time) {
    const l = parseLocal(p.date);
    if (!l) notes.push({ level: "warn", text: "Pick a date to write." });
    else if (Date.UTC(l.y, l.mo - 1, l.d, l.h, l.mi) > Date.now() + 864e5) notes.push({ level: "warn", text: "That date is in the future." });
  }
  if (s.sections.location) {
    if (!validCoord(p.lat, p.lon)) notes.push({ level: "warn", text: "Drop a pin or enter coordinates to write a location." });
    else if (s.sections.time && parseLocal(p.date)) notes.push({ level: "info", text: `Time is written as local time at the pin, ${utcLabel(resolveOffset(s))}.` });
  }
  if (s.sections.device && !p.make && !p.model) notes.push({ level: "warn", text: "Choose a device to write." });
  return notes;
}

/* ---------- helpers ---------- */

const SHUTTERS = [8000, 6400, 5000, 4000, 3200, 2500, 2000, 1600, 1250, 1000, 800, 640, 500, 400, 320, 250, 200, 160, 125, 100, 80, 60, 50, 40, 30, 25, 20, 15, 13, 10, 8, 6, 5, 4];

/** A plausible daylight exposure for the chosen lens. */
export function suggestExposure(p: Profile): Partial<Profile> {
  const { device, lens } = lensFor(p);
  const focal = lens ? (lens.fmin === lens.fmax ? lens.fmin : lens.fmin + (lens.fmax - lens.fmin) * Math.random()) : parseFloat(p.focal) || 35;
  const f = lens ? Math.max(lens.amin, lens.fmin === lens.fmax ? lens.amin : lens.amin) : parseFloat(p.aperture) || 5.6;
  const isCamera = device?.kind === "camera";
  const aperture = isCamera ? Math.max(f, [4, 5.6, 8][Math.floor(Math.random() * 3)]) : f;
  const iso = device ? Math.max(device.iso[0], isCamera ? 100 : device.iso[0]) : 100;
  const ev = 12 + Math.random() * 3;
  const t = (aperture * aperture) / (Math.pow(2, ev) * (iso / 100));
  const target = Math.log(1 / t);
  let best = SHUTTERS[0];
  for (const d of SHUTTERS) if (Math.abs(Math.log(d) - target) < Math.abs(Math.log(best) - target)) best = d;
  const rounded = lens && lens.fmin === lens.fmax ? lens.fmin : Math.round(focal * 10) / 10;
  const out: Partial<Profile> = {
    iso: String(iso),
    shutter: `1/${best}`,
    aperture: String(+aperture.toFixed(2)),
    focal: String(rounded),
  };
  if (device && lens) out.focal35 = String(Math.round(rounded * (lens.crop ?? device.crop)));
  return out;
}

export function cityProfile(c: City): Partial<Profile> {
  const jitter = () => (Math.random() - 0.5) * 0.02;
  return {
    lat: (c.lat + jitter()).toFixed(5),
    lon: (c.lon + jitter()).toFixed(5),
    place: c.name,
    tzName: c.tz,
  };
}

export function pinProfile(lat: number, lon: number): Partial<Profile> {
  const near = CITIES.find((c) => Math.abs(c.lat - lat) < 0.4 && Math.abs(c.lon - lon) < 0.5);
  return { lat: lat.toFixed(5), lon: lon.toFixed(5), place: near ? near.name : "", tzName: near ? near.tz : "" };
}

export function deviceProfile(d: Device): Partial<Profile> {
  const lens = d.lenses[0];
  return {
    deviceId: d.id,
    lensId: lens.id,
    make: d.make,
    model: d.model,
    software: d.software ?? "",
    lensMake: lens.make ?? "",
    lensModel: lens.name,
  };
}

export function lensProfile(l: Lens): Partial<Profile> {
  return { lensId: l.id, lensMake: l.make ?? "", lensModel: l.name };
}

/** Fill a profile from a reference photo's metadata. */
export function profileFromSummary(sum: ExifSummary): { profile: Partial<Profile>; sections: Partial<Sections> } {
  const profile: Partial<Profile> = {};
  const sections: Partial<Sections> = {};
  const dev = DEVICES.find((d) => d.model.toLowerCase() === sum.model.toLowerCase());
  if (sum.make || sum.model) {
    Object.assign(profile, { make: sum.make, model: sum.model, software: sum.software, lensMake: sum.lensMake, lensModel: sum.lensModel, deviceId: dev?.id ?? "", lensId: dev?.lenses.find((l) => l.name === sum.lensModel)?.id ?? "" });
    sections.device = true;
  }
  if (sum.iso || sum.exposureTime || sum.fNumber || sum.focal) {
    const t = sum.exposureTime;
    Object.assign(profile, {
      iso: sum.iso ? String(sum.iso) : "",
      shutter: t ? (t < 1 ? `1/${Math.round(1 / t)}` : String(t)) : "",
      aperture: sum.fNumber ? String(+sum.fNumber.toFixed(2)) : "",
      focal: sum.focal ? String(+sum.focal.toFixed(2)) : "",
      focal35: sum.focal35 ? String(sum.focal35) : "",
    });
    sections.exposure = true;
  }
  const m = sum.date.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  if (m) {
    profile.date = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
    sections.time = true;
  }
  if (sum.gps) {
    Object.assign(profile, pinProfile(sum.gps.lat, sum.gps.lon));
    sections.location = true;
  }
  if (sum.artist || sum.copyright) {
    profile.artist = sum.artist;
    profile.copyright = sum.copyright;
    sections.credit = true;
  }
  return { profile, sections };
}

/* ---------- random ---------- */

function pick<T>(a: T[]): T {
  return a[Math.floor(Math.random() * a.length)];
}

/** A random wall-clock time in the last ~16 months, expressed in the given zone. */
function randomLocalString(tz: string): string {
  const now = Date.now();
  const start = now - 500 * 864e5;
  const t = start + Math.random() * (now - start);
  let parts: Record<string, string> = {};
  try {
    const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    parts = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  } catch {
    const d = new Date(t);
    const p = (n: number) => String(n).padStart(2, "0");
    parts = { year: String(d.getFullYear()), month: p(d.getMonth() + 1), day: p(d.getDate()), hour: p(d.getHours()), minute: p(d.getMinutes()), second: p(d.getSeconds()) };
  }
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

/**
 * A complete, self-consistent setup: random body, a lens that fits it, a city,
 * a time in that city's zone and an exposure the lens can actually produce.
 * Credit is deliberately left off — inventing an author is a different decision.
 */
export function randomSetup(): { profile: Partial<Profile>; sections: Sections } {
  const device = pick(DEVICES);
  const lens = pick(device.lenses);
  const city = pick(CITIES);

  const base: Partial<Profile> = {
    ...deviceProfile(device),
    ...lensProfile(lens),
    ...cityProfile(city),
    date: randomLocalString(city.tz),
  };
  const exposure = suggestExposure({ ...emptyProfile(), ...base } as Profile);

  return {
    profile: { ...base, ...exposure },
    sections: { device: true, exposure: true, time: true, location: true, credit: false },
  };
}

/* ---------- camera-style filenames ---------- */

const pad2 = (n: number) => String(n).padStart(2, "0");
const randInt = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));

/** Mirrors the original suggestFilename(): each brand writes its own file naming convention. */
export function suggestFilename(p: Profile): string {
  const { device } = lensFor(p);
  const dt = parseLocal(p.date) ?? (() => {
    const d = new Date();
    return { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds() };
  })();
  const compact = `${dt.y}${pad2(dt.mo)}${pad2(dt.d)}_${pad2(dt.h)}${pad2(dt.mi)}${pad2(dt.s)}`;
  const rgb = device?.adobeRgb ? true : false;

  switch (device?.naming) {
    case "iphone":
      return `IMG_${randInt(1000, 9999)}`;
    case "canon":
      return `${rgb ? "_MG_" : "IMG_"}${randInt(1000, 9999)}`;
    case "sony":
      return `DSC0${randInt(1000, 9999)}`;
    case "nikon":
      return `${rgb ? "_DSC" : "DSC_"}${randInt(1000, 9999)}`;
    case "fuji":
      return `DSCF${randInt(1000, 9999)}`;
    case "leica":
      return `L100${randInt(1000, 9999)}`;
    case "panasonic":
      return `P10${randInt(10000, 99999)}`;
    case "om":
      return `P${pad2(dt.mo)}${pad2(dt.d)}${randInt(1000, 9999)}`;
    case "pixel":
      return `PXL_${compact}${String(randInt(0, 999)).padStart(3, "0")}`;
    case "galaxy":
      return compact;
    default:
      return `IMG_${compact}`;
  }
}

/* ---------- presets ---------- */

export interface Preset {
  id: string;
  name: string;
  sections: Sections;
  profile: Profile;
}

const KEY = "exifforge.presets.v1";

export function loadPresets(): Preset[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}
export function savePresets(p: Preset[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}
