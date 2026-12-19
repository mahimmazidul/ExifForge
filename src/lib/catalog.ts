// Reference data: devices, lenses and city presets. Everything is local.

export interface Lens {
  id: string;
  name: string; // written to LensModel
  make?: string;
  fmin: number;
  fmax: number;
  /** widest aperture at the short end */
  amin: number;
  /** widest aperture at the long end */
  amax: number;
  /** 35mm-equivalent multiplier, defaults to the device's */
  crop?: number;
}

export type NamingKey = "iphone" | "canon" | "sony" | "nikon" | "fuji" | "leica" | "panasonic" | "om" | "pixel" | "galaxy" | "generic";

export interface Device {
  id: string;
  name: string;
  /** drives the camera-style export filename */
  naming: NamingKey;
  /** bodies whose files default to AdobeRGB get an underscore prefix */
  adobeRgb?: boolean;
  make: string;
  model: string;
  kind: "phone" | "camera";
  software?: string;
  crop: number;
  iso: [number, number];
  lenses: Lens[];
}

const fixed = (id: string, name: string, f: number, a: number, crop: number, make?: string): Lens => ({
  id,
  name,
  make,
  fmin: f,
  fmax: f,
  amin: a,
  amax: a,
  crop,
});

export const DEVICES: Device[] = [
  {
    id: "iphone15pro",
    naming: "iphone",
    name: "Apple iPhone 15 Pro",
    make: "Apple",
    model: "iPhone 15 Pro",
    kind: "phone",
    software: "17.5.1",
    crop: 1,
    iso: [50, 6400],
    lenses: [
      fixed("ip15p-main", "iPhone 15 Pro back triple camera 6.765mm f/1.78", 6.765, 1.78, 3.55, "Apple"),
      fixed("ip15p-uw", "iPhone 15 Pro back triple camera 2.22mm f/2.2", 2.22, 2.2, 5.86, "Apple"),
      fixed("ip15p-tele", "iPhone 15 Pro back triple camera 9mm f/2.8", 9, 2.8, 8.55, "Apple"),
    ],
  },
  {
    id: "iphone13",
    naming: "iphone",
    name: "Apple iPhone 13",
    make: "Apple",
    model: "iPhone 13",
    kind: "phone",
    software: "16.6",
    crop: 1,
    iso: [32, 3200],
    lenses: [
      fixed("ip13-main", "iPhone 13 back dual wide camera 5.1mm f/1.6", 5.1, 1.6, 5.1, "Apple"),
      fixed("ip13-uw", "iPhone 13 back dual wide camera 1.57mm f/2.4", 1.57, 2.4, 8.3, "Apple"),
    ],
  },
  {
    id: "s24u",
    naming: "galaxy",
    name: "Samsung Galaxy S24 Ultra",
    make: "samsung",
    model: "SM-S928B",
    kind: "phone",
    software: "S928BXXU2AXC5",
    crop: 1,
    iso: [50, 3200],
    lenses: [
      fixed("s24u-main", "Galaxy S24 Ultra main camera 6.3mm f/1.7", 6.3, 1.7, 3.65),
      fixed("s24u-uw", "Galaxy S24 Ultra ultrawide 2.2mm f/2.2", 2.2, 2.2, 5.9),
      fixed("s24u-tele", "Galaxy S24 Ultra telephoto 6.7mm f/2.4", 6.7, 2.4, 10.4),
    ],
  },
  {
    id: "pixel8pro",
    naming: "pixel",
    name: "Google Pixel 8 Pro",
    make: "Google",
    model: "Pixel 8 Pro",
    kind: "phone",
    software: "HDR+ 1.0.6103",
    crop: 1,
    iso: [50, 3200],
    lenses: [
      fixed("p8p-main", "Pixel 8 Pro back camera 6.9mm f/1.68", 6.9, 1.68, 3.6),
      fixed("p8p-uw", "Pixel 8 Pro back camera 2.0mm f/1.95", 2.0, 1.95, 6.5),
      fixed("p8p-tele", "Pixel 8 Pro back camera 11.9mm f/2.8", 11.9, 2.8, 9.5),
    ],
  },
  {
    id: "eosr6ii",
    naming: "canon",
    adobeRgb: true,
    name: "Canon EOS R6 Mark II",
    make: "Canon",
    model: "Canon EOS R6m2",
    kind: "camera",
    software: "Firmware Version 1.3.0",
    crop: 1,
    iso: [100, 102400],
    lenses: [
      { id: "rf2470", name: "RF24-70mm F2.8 L IS USM", make: "Canon", fmin: 24, fmax: 70, amin: 2.8, amax: 2.8 },
      { id: "rf50", name: "RF50mm F1.8 STM", make: "Canon", fmin: 50, fmax: 50, amin: 1.8, amax: 1.8 },
      { id: "rf70200", name: "RF70-200mm F2.8 L IS USM", make: "Canon", fmin: 70, fmax: 200, amin: 2.8, amax: 2.8 },
      { id: "rf35", name: "RF35mm F1.8 MACRO IS STM", make: "Canon", fmin: 35, fmax: 35, amin: 1.8, amax: 1.8 },
    ],
  },
  {
    id: "z6ii",
    naming: "nikon",
    adobeRgb: true,
    name: "Nikon Z6 II",
    make: "NIKON CORPORATION",
    model: "NIKON Z 6_2",
    kind: "camera",
    software: "Ver.01.40",
    crop: 1,
    iso: [100, 51200],
    lenses: [
      { id: "z2470", name: "NIKKOR Z 24-70mm f/4 S", make: "NIKON", fmin: 24, fmax: 70, amin: 4, amax: 4 },
      { id: "z50", name: "NIKKOR Z 50mm f/1.8 S", make: "NIKON", fmin: 50, fmax: 50, amin: 1.8, amax: 1.8 },
      { id: "z70200", name: "NIKKOR Z 70-200mm f/2.8 VR S", make: "NIKON", fmin: 70, fmax: 200, amin: 2.8, amax: 2.8 },
    ],
  },
  {
    id: "a7iv",
    naming: "sony",
    name: "Sony α7 IV",
    make: "SONY",
    model: "ILCE-7M4",
    kind: "camera",
    software: "ILCE-7M4 v3.00",
    crop: 1,
    iso: [100, 51200],
    lenses: [
      { id: "fe2470", name: "FE 24-70mm F2.8 GM II", make: "Sony", fmin: 24, fmax: 70, amin: 2.8, amax: 2.8 },
      { id: "fe50", name: "FE 50mm F1.8", make: "Sony", fmin: 50, fmax: 50, amin: 1.8, amax: 1.8 },
      { id: "fe85", name: "FE 85mm F1.4 GM", make: "Sony", fmin: 85, fmax: 85, amin: 1.4, amax: 1.4 },
      { id: "fe1635", name: "FE 16-35mm F2.8 GM", make: "Sony", fmin: 16, fmax: 35, amin: 2.8, amax: 2.8 },
    ],
  },
  {
    id: "xt5",
    naming: "fuji",
    name: "Fujifilm X-T5",
    make: "FUJIFILM",
    model: "X-T5",
    kind: "camera",
    software: "Ver1.10",
    crop: 1.5,
    iso: [125, 12800],
    lenses: [
      { id: "xf23", name: "XF23mmF2 R WR", make: "FUJIFILM", fmin: 23, fmax: 23, amin: 2, amax: 2 },
      { id: "xf35", name: "XF35mmF1.4 R", make: "FUJIFILM", fmin: 35, fmax: 35, amin: 1.4, amax: 1.4 },
      { id: "xf1655", name: "XF16-55mmF2.8 R LM WR", make: "FUJIFILM", fmin: 16, fmax: 55, amin: 2.8, amax: 2.8 },
    ],
  },
  {
    id: "s5ii",
    naming: "panasonic",
    name: "Panasonic Lumix S5 II",
    make: "Panasonic",
    model: "DC-S5M2",
    kind: "camera",
    software: "Ver.2.0",
    crop: 1,
    iso: [100, 51200],
    lenses: [
      { id: "ls2060", name: "LUMIX S 20-60mm F3.5-5.6", make: "Panasonic", fmin: 20, fmax: 60, amin: 3.5, amax: 5.6 },
      { id: "ls50", name: "LUMIX S 50mm F1.8", make: "Panasonic", fmin: 50, fmax: 50, amin: 1.8, amax: 1.8 },
    ],
  },
  {
    id: "om1",
    naming: "om",
    name: "OM System OM-1",
    make: "OM Digital Solutions",
    model: "OM-1",
    kind: "camera",
    software: "Version 1.6",
    crop: 2,
    iso: [200, 25600],
    lenses: [
      { id: "mz1240", name: "M.Zuiko Digital ED 12-40mm F2.8 PRO II", make: "OM Digital Solutions", fmin: 12, fmax: 40, amin: 2.8, amax: 2.8 },
      { id: "mz45", name: "M.Zuiko Digital 45mm F1.2 PRO", make: "OM Digital Solutions", fmin: 45, fmax: 45, amin: 1.2, amax: 1.2 },
    ],
  },
  {
    id: "q3",
    naming: "leica",
    name: "Leica Q3",
    make: "LEICA CAMERA AG",
    model: "LEICA Q3",
    kind: "camera",
    software: "2.1.0",
    crop: 1,
    iso: [50, 100000],
    lenses: [{ id: "q3-28", name: "Leica Summilux 28 f/1.7 ASPH.", make: "Leica", fmin: 28, fmax: 28, amin: 1.7, amax: 1.7 }],
  },
  {
    id: "grIII",
    naming: "generic",
    name: "Ricoh GR III",
    make: "RICOH IMAGING COMPANY, LTD.",
    model: "RICOH GR III",
    kind: "camera",
    software: "Version 1.80",
    crop: 1.53,
    iso: [100, 102400],
    lenses: [{ id: "gr-183", name: "GR LENS 18.3mm F2.8", make: "RICOH", fmin: 18.3, fmax: 18.3, amin: 2.8, amax: 2.8 }],
  },
];

export function findDevice(id: string | null | undefined) {
  return DEVICES.find((d) => d.id === id) ?? null;
}
export function lensEquiv(d: Device, l: Lens, focal: number) {
  return Math.round(focal * (l.crop ?? d.crop));
}

export interface City {
  id: string;
  name: string;
  lat: number;
  lon: number;
  tz: string;
}

export const CITIES: City[] = [
  { id: "nyc", name: "New York", lat: 40.7128, lon: -74.006, tz: "America/New_York" },
  { id: "lon", name: "London", lat: 51.5074, lon: -0.1278, tz: "Europe/London" },
  { id: "tyo", name: "Tokyo", lat: 35.6762, lon: 139.6503, tz: "Asia/Tokyo" },
  { id: "par", name: "Paris", lat: 48.8566, lon: 2.3522, tz: "Europe/Paris" },
  { id: "syd", name: "Sydney", lat: -33.8688, lon: 151.2093, tz: "Australia/Sydney" },
  { id: "dxb", name: "Dubai", lat: 25.2048, lon: 55.2708, tz: "Asia/Dubai" },
  { id: "sel", name: "Seoul", lat: 37.5665, lon: 126.978, tz: "Asia/Seoul" },
  { id: "ber", name: "Berlin", lat: 52.52, lon: 13.405, tz: "Europe/Berlin" },
  { id: "sao", name: "São Paulo", lat: -23.5505, lon: -46.6333, tz: "America/Sao_Paulo" },
  { id: "yto", name: "Toronto", lat: 43.6532, lon: -79.3832, tz: "America/Toronto" },
  { id: "sin", name: "Singapore", lat: 1.3521, lon: 103.8198, tz: "Asia/Singapore" },
  { id: "bom", name: "Mumbai", lat: 19.076, lon: 72.8777, tz: "Asia/Kolkata" },
];
