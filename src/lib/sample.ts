import { concat, utf8 } from "./bytes";
import { buildTiff } from "./exif-write";
import { rebuildJpeg } from "./containers";

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ridge(rand: () => number, w: number, base: number, amp: number, rough: number) {
  const n = 256;
  const pts = new Float32Array(n + 1);
  pts[0] = rand() * 0.5;
  pts[n] = rand() * 0.5;
  let step = n;
  let a = 1;
  while (step > 1) {
    const half = step / 2;
    for (let i = half; i < n; i += step) pts[i] = (pts[i - half] + pts[i + half]) / 2 + (rand() - 0.5) * a;
    a *= rough;
    step = half;
  }
  return Array.from(pts, (v, i) => [(i / n) * w, base - v * amp] as const);
}

function segment(marker: number, id: string, body: Uint8Array) {
  const payload = concat([utf8.encode(id), body]);
  const len = payload.length + 2;
  return concat([new Uint8Array([0xff, marker, len >> 8, len & 255]), payload]);
}

/** A procedurally drawn lake scene carrying obviously fake metadata. */
export async function makeSample(): Promise<File> {
  const W = 1600;
  const H = 1067;
  const rand = rng(7);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const horizon = H * 0.6;

  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#5f7fa6");
  sky.addColorStop(0.55, "#c9b9a6");
  sky.addColorStop(1, "#f3cf9e");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, horizon);

  const sun = g.createRadialGradient(W * 0.7, horizon * 0.82, 0, W * 0.7, horizon * 0.82, W * 0.5);
  sun.addColorStop(0, "rgba(255,244,214,.95)");
  sun.addColorStop(0.12, "rgba(255,226,170,.55)");
  sun.addColorStop(1, "rgba(255,200,140,0)");
  g.fillStyle = sun;
  g.fillRect(0, 0, W, horizon);

  const layers = [
    { base: horizon - 8, amp: 300, rough: 0.55, color: "#8d93a3", fade: 0.55 },
    { base: horizon - 2, amp: 240, rough: 0.52, color: "#5f6a82", fade: 0.7 },
    { base: horizon + 2, amp: 160, rough: 0.5, color: "#33415a", fade: 0.9 },
  ].map((l) => ({ ...l, pts: ridge(rand, W, l.base, l.amp, l.rough) }));

  const drawMountains = (flip: boolean) => {
    for (const l of layers) {
      g.beginPath();
      g.moveTo(0, horizon + 4);
      for (const [x, y] of l.pts) g.lineTo(x, flip ? 2 * horizon - y : y);
      g.lineTo(W, horizon + 4);
      g.closePath();
      g.fillStyle = l.color;
      g.globalAlpha = flip ? l.fade * 0.55 : 1;
      g.fill();
    }
    g.globalAlpha = 1;
  };
  drawMountains(false);

  const lake = g.createLinearGradient(0, horizon, 0, H);
  lake.addColorStop(0, "#d7b995");
  lake.addColorStop(0.25, "#6d7f9a");
  lake.addColorStop(1, "#1f2c42");
  g.fillStyle = lake;
  g.fillRect(0, horizon + 3, W, H - horizon);
  g.save();
  g.beginPath();
  g.rect(0, horizon + 3, W, H - horizon);
  g.clip();
  g.globalCompositeOperation = "multiply";
  drawMountains(true);
  g.restore();

  for (let i = 0; i < 520; i++) {
    const y = horizon + 6 + Math.pow(rand(), 1.6) * (H - horizon);
    const x = rand() * W;
    const len = 30 + rand() * 160 * (1 + (y - horizon) / 200);
    g.fillStyle = rand() > 0.5 ? "rgba(255,235,205,.18)" : "rgba(10,20,40,.2)";
    g.fillRect(x, y, len, 1 + (y - horizon) / 220);
  }

  g.fillStyle = "#101a26";
  for (let i = 0; i < 46; i++) {
    const x = rand() * W * 0.34;
    const hh = 60 + rand() * 170;
    const y = H - 20 - rand() * 90;
    const ww = hh * 0.22;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + ww, y);
    g.lineTo(x + ww / 2, y - hh);
    g.closePath();
    g.fill();
  }
  g.fillRect(0, H - 40, W * 0.38, 40);

  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 9;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,.28)");
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);

  const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/jpeg", 0.9));
  const raw = new Uint8Array(await blob.arrayBuffer());

  const tiff = buildTiff({
    width: W,
    height: H,
    make: "FAKECAM",
    model: "Test Camera TC-1",
    software: "ExifForge sample 1.0",
    artist: "Sample Person (fake)",
    copyright: "No rights reserved. Test data.",
    lensMake: "FAKECAM",
    lensModel: "Fake 24mm f/2.8 Test Lens",
    lensSpec: [24, 24, 2.8, 2.8],
    local: { y: 2023, mo: 7, d: 9, h: 7, mi: 41, s: 12, offsetMin: -360 },
    iso: 100,
    exposure: [1, 250],
    fNumber: 8,
    focal: 24,
    focal35: 24,
    gps: { lat: 51.4254, lon: -116.1773 },
    extras: {
      bodySerial: "TEST-000123",
      ownerName: "Sample Person",
      lensSerial: "LS-0042",
      uniqueId: "00000000TESTIMAGE0000000000001",
      comment: "Fake metadata added so you can watch it disappear.",
    },
  });
  const withExif = rebuildJpeg(raw, { keepIcc: false, exif: tiff });
  const xmp = segment(
    0xe1,
    "http://ns.adobe.com/xap/1.0/\0",
    utf8.encode(
      `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" xmp:CreatorTool="Fake Editor 4.2" xmp:CreateDate="2023-07-09T07:41:12" photoshop:City="Lake Louise" photoshop:Country="Canada"/></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`,
    ),
  );
  const com = segment(0xfe, "", utf8.encode("Sample photo. Every tag in here is invented."));
  const out = concat([withExif.subarray(0, 2), xmp, com, withExif.subarray(2)]);
  return new File([out as BlobPart], "lake-sample.jpg", { type: "image/jpeg", lastModified: Date.now() });
}
