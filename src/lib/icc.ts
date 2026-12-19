import { be32, concat, utf8 } from "./bytes";

/* Minimal ICC v2.1 matrix/TRC sRGB profile, D50-adapted. */

const s15 = (v: number) => Math.round(v * 65536);

function xyzTag(x: number, y: number, z: number): Uint8Array {
  return concat([utf8.encode("XYZ "), new Uint8Array(4), be32(s15(x)), be32(s15(y)), be32(s15(z))]);
}

function curvTag(gamma: number): Uint8Array {
  const g = Math.round(gamma * 256);
  return concat([utf8.encode("curv"), new Uint8Array(4), be32(1), new Uint8Array([g >> 8, g & 255])]);
}

function descTag(text: string): Uint8Array {
  const ascii = utf8.encode(`${text}\0`);
  // ASCII block, then empty Unicode block, empty ScriptCode block and the 67-byte Mac description.
  return concat([utf8.encode("desc"), new Uint8Array(4), be32(ascii.length), ascii, new Uint8Array(4 + 4 + 2 + 1 + 67)]);
}

export function buildSRgbProfile(): Uint8Array {
  const tags: [string, Uint8Array][] = [
    ["desc", descTag("sRGB IEC61966-2.1")],
    ["wtpt", xyzTag(0.9642, 1.0, 0.8249)],
    ["rXYZ", xyzTag(0.436, 0.2225, 0.0139)],
    ["gXYZ", xyzTag(0.3851, 0.7169, 0.0971)],
    ["bXYZ", xyzTag(0.1431, 0.0606, 0.7141)],
    ["rTRC", curvTag(2.2)],
    ["gTRC", curvTag(2.2)],
    ["bTRC", curvTag(2.2)],
  ];

  const headerSize = 128;
  const tableSize = 4 + tags.length * 12;
  const align = (n: number) => n + ((4 - (n % 4)) % 4);

  let off = headerSize + tableSize;
  const placed = tags.map(([sig, data]) => {
    const start = off;
    off = align(off + data.length);
    return { sig, data, start };
  });

  const header = new Uint8Array(headerSize);
  header.set(be32(off), 0);
  header.set(be32(0x02100000), 8);
  header.set(utf8.encode("mntr"), 12);
  header.set(utf8.encode("RGB "), 16);
  header.set(utf8.encode("XYZ "), 20);
  const now = new Date();
  header.set([now.getUTCFullYear() >> 8 & 255, now.getUTCFullYear() & 255, now.getUTCMonth() + 1, now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds(), 0], 24);
  header.set(utf8.encode("acsp"), 36);
  header.set(be32(s15(0.9642)), 68);
  header.set(be32(s15(1.0)), 72);
  header.set(be32(s15(0.8249)), 76);

  const table = new Uint8Array(tableSize);
  table.set(be32(placed.length), 0);
  placed.forEach((t, i) => {
    const p = 4 + i * 12;
    table.set(utf8.encode(t.sig), p);
    table.set(be32(t.start), p + 4);
    table.set(be32(t.data.length), p + 8);
  });

  const body = new Uint8Array(off);
  body.set(header, 0);
  body.set(table, headerSize);
  for (const t of placed) body.set(t.data, t.start);
  return body;
}
