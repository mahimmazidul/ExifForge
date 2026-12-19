(function (root) {
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes, start, end) {
    let c = 0xffffffff;
    const s = start || 0;
    const e = end !== undefined ? end : bytes.length;
    for (let i = s; i < e; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  const TYPE_SIZES = {
    1: 1,
    2: 1,
    3: 2,
    4: 4,
    5: 8,
    6: 1,
    7: 1,
    8: 2,
    9: 4,
    10: 8,
    11: 4,
    12: 8
  };

  const IFD0_NAMES = {
    0x0100: "ImageWidth",
    0x0101: "ImageLength",
    0x0102: "BitsPerSample",
    0x0103: "Compression",
    0x010e: "ImageDescription",
    0x010f: "Make",
    0x0110: "Model",
    0x0112: "Orientation",
    0x011a: "XResolution",
    0x011b: "YResolution",
    0x0128: "ResolutionUnit",
    0x0131: "Software",
    0x0132: "DateTime",
    0x013b: "Artist",
    0x013c: "HostComputer",
    0x0213: "YCbCrPositioning",
    0x8298: "Copyright",
    0x8769: "ExifIFDPointer",
    0x8825: "GPSInfoIFDPointer"
  };

  const EXIF_NAMES = {
    0x829a: "ExposureTime",
    0x829d: "FNumber",
    0x8822: "ExposureProgram",
    0x8827: "ISOSpeedRatings",
    0x8830: "SensitivityType",
    0x8832: "RecommendedExposureIndex",
    0x9000: "ExifVersion",
    0x9003: "DateTimeOriginal",
    0x9004: "DateTimeDigitized",
    0x9010: "OffsetTime",
    0x9011: "OffsetTimeOriginal",
    0x9012: "OffsetTimeDigitized",
    0x9101: "ComponentsConfiguration",
    0x9102: "CompressedBitsPerPixel",
    0x9201: "ShutterSpeedValue",
    0x9202: "ApertureValue",
    0x9203: "BrightnessValue",
    0x9204: "ExposureBiasValue",
    0x9205: "MaxApertureValue",
    0x9206: "SubjectDistance",
    0x9207: "MeteringMode",
    0x9208: "LightSource",
    0x9209: "Flash",
    0x920a: "FocalLength",
    0x9214: "SubjectArea",
    0x927c: "MakerNote",
    0x9286: "UserComment",
    0x9290: "SubSecTime",
    0x9291: "SubSecTimeOriginal",
    0x9292: "SubSecTimeDigitized",
    0xa000: "FlashpixVersion",
    0xa001: "ColorSpace",
    0xa002: "PixelXDimension",
    0xa003: "PixelYDimension",
    0xa005: "InteroperabilityIFDPointer",
    0xa217: "SensingMethod",
    0xa300: "FileSource",
    0xa301: "SceneType",
    0xa401: "CustomRendered",
    0xa402: "ExposureMode",
    0xa403: "WhiteBalance",
    0xa404: "DigitalZoomRatio",
    0xa405: "FocalLengthIn35mmFilm",
    0xa406: "SceneCaptureType",
    0xa408: "Contrast",
    0xa409: "Saturation",
    0xa40a: "Sharpness",
    0xa40c: "SubjectDistanceRange",
    0xa430: "CameraOwnerName",
    0xa431: "BodySerialNumber",
    0xa432: "LensSpecification",
    0xa433: "LensMake",
    0xa434: "LensModel",
    0xa435: "LensSerialNumber",
    0xa500: "Gamma"
  };

  const GPS_NAMES = {
    0x0000: "GPSVersionID",
    0x0001: "GPSLatitudeRef",
    0x0002: "GPSLatitude",
    0x0003: "GPSLongitudeRef",
    0x0004: "GPSLongitude",
    0x0005: "GPSAltitudeRef",
    0x0006: "GPSAltitude",
    0x0007: "GPSTimeStamp",
    0x000a: "GPSMeasureMode",
    0x000b: "GPSDOP",
    0x000c: "GPSSpeedRef",
    0x000d: "GPSSpeed",
    0x0010: "GPSImgDirectionRef",
    0x0011: "GPSImgDirection",
    0x0012: "GPSMapDatum",
    0x001b: "GPSProcessingMethod",
    0x001d: "GPSDateStamp"
  };

  const IPTC_NAMES = {
    5: "IPTC:ObjectName",
    25: "IPTC:Keywords",
    55: "IPTC:DateCreated",
    60: "IPTC:TimeCreated",
    80: "IPTC:ByLine",
    85: "IPTC:ByLineTitle",
    90: "IPTC:City",
    95: "IPTC:ProvinceState",
    101: "IPTC:Country",
    105: "IPTC:Headline",
    110: "IPTC:Credit",
    115: "IPTC:Source",
    116: "IPTC:CopyrightNotice",
    120: "IPTC:CaptionAbstract",
    122: "IPTC:WriterEditor"
  };

  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder("utf-8", { fatal: false });

  function bytesToAscii(bytes, start, length) {
    let out = "";
    const end = Math.min(bytes.length, start + length);
    for (let i = start; i < end; i++) {
      const b = bytes[i];
      if (b === 0) break;
      out += String.fromCharCode(b);
    }
    return out;
  }

  function asciiToBytes(str, includeNull) {
    const out = new Uint8Array(str.length + (includeNull ? 1 : 0));
    for (let i = 0; i < str.length; i++) {
      out[i] = str.charCodeAt(i) & 0x7f;
    }
    if (includeNull) out[str.length] = 0;
    return out;
  }

  function concatBytes(parts) {
    let total = 0;
    for (let i = 0; i < parts.length; i++) total += parts[i].length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (let i = 0; i < parts.length; i++) {
      out.set(parts[i], offset);
      offset += parts[i].length;
    }
    return out;
  }

  function detectFormat(bytes) {
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return "jpeg";
    }
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
    ) {
      return "png";
    }
    if (
      bytes.length >= 12 &&
      bytesToAscii(bytes, 0, 4) === "RIFF" &&
      bytesToAscii(bytes, 8, 4) === "WEBP"
    ) {
      return "webp";
    }
    if (bytes.length >= 12 && bytesToAscii(bytes, 4, 4) === "ftyp") {
      const brand = bytesToAscii(bytes, 8, 4).toLowerCase();
      if (/^(heic|heix|hevc|hevx|heim|heis|hevm|hevs|mif1|msf1)$/.test(brand)) {
        return "heic";
      }
    }
    return "unknown";
  }

  function scanFingerprints(text, patterns) {
    if (!text || !patterns) return [];
    const hits = [];
    for (let i = 0; i < patterns.length; i++) {
      if (patterns[i].regex.test(text)) {
        hits.push(patterns[i].name);
      }
    }
    return hits;
  }

  function readTiffValue(view, bytes, entryOffset, le, type, count, tiffStart, tiffEnd) {
    const unit = TYPE_SIZES[type];
    if (!unit || count <= 0 || count > 262144) return null;
    const total = unit * count;
    const valOffset = total <= 4 ? entryOffset + 8 : tiffStart + view.getUint32(entryOffset + 8, le);
    if (valOffset < tiffStart || valOffset + total > tiffEnd) return null;

    if (type === 2) {
      return textDecoder.decode(bytes.subarray(valOffset, valOffset + count)).replace(/\0+$/g, "").trim();
    }
    if (type === 7) {
      return bytes.subarray(valOffset, valOffset + count);
    }
    if (type === 1) {
      if (count === 1) return bytes[valOffset];
      return Array.from(bytes.subarray(valOffset, valOffset + count));
    }
    if (type === 3) {
      if (count === 1) return view.getUint16(valOffset, le);
      const arr = [];
      for (let i = 0; i < count; i++) arr.push(view.getUint16(valOffset + i * 2, le));
      return arr;
    }
    if (type === 4) {
      if (count === 1) return view.getUint32(valOffset, le);
      const arr = [];
      for (let i = 0; i < count; i++) arr.push(view.getUint32(valOffset + i * 4, le));
      return arr;
    }
    if (type === 5) {
      const readR = (off) => {
        const n = view.getUint32(off, le);
        const d = view.getUint32(off + 4, le);
        return d ? n / d : 0;
      };
      if (count === 1) {
        return { n: view.getUint32(valOffset, le), d: view.getUint32(valOffset + 4, le), val: readR(valOffset) };
      }
      const arr = [];
      for (let i = 0; i < count; i++) {
        arr.push({ n: view.getUint32(valOffset + i * 8, le), d: view.getUint32(valOffset + i * 8 + 4, le), val: readR(valOffset + i * 8) });
      }
      return arr;
    }
    if (type === 10) {
      const readSR = (off) => {
        const n = view.getInt32(off, le);
        const d = view.getInt32(off + 4, le);
        return d ? n / d : 0;
      };
      if (count === 1) {
        return { n: view.getInt32(valOffset, le), d: view.getInt32(valOffset + 4, le), val: readSR(valOffset) };
      }
      const arr = [];
      for (let i = 0; i < count; i++) {
        arr.push({ n: view.getInt32(valOffset + i * 8, le), d: view.getInt32(valOffset + i * 8 + 4, le), val: readSR(valOffset + i * 8) });
      }
      return arr;
    }
    return null;
  }

  function decodeMakerNoteMeta(raw) {
    if (!raw || raw.length < 16) return {};
    const out = {};
    const marker = bytesToAscii(raw, 0, Math.min(raw.length, 24));
    const idx = marker.indexOf("EFX");
    let pos = -1;
    for (let i = 0; i < raw.length - 8; i++) {
      if (raw[i] === 0x45 && raw[i + 1] === 0x46 && raw[i + 2] === 0x58 && raw[i + 3] === 0x31) {
        pos = i + 4;
        break;
      }
    }
    if (pos < 0 || idx === -2) return out;
    const jsonLen = (raw[pos] << 8) | raw[pos + 1];
    pos += 2;
    if (jsonLen > 0 && pos + jsonLen <= raw.length) {
      try {
        const parsed = JSON.parse(textDecoder.decode(raw.subarray(pos, pos + jsonLen)));
        if (parsed && typeof parsed === "object") return parsed;
      } catch (e) {
        return out;
      }
    }
    return out;
  }

  function formatExifReadValue(name, v) {
    if (v === null || v === undefined) return "";
    if (name === "MakerNote" && v instanceof Uint8Array) {
      const hdr = bytesToAscii(v, 0, 12).replace(/[^\x20-\x7e]/g, ".");
      return `${hdr} (${v.length} bytes)`;
    }
    if (name === "ExifVersion" || name === "FlashpixVersion") {
      if (v instanceof Uint8Array) return bytesToAscii(v, 0, v.length);
    }
    if (name === "ComponentsConfiguration" && v instanceof Uint8Array) {
      const map = { 0: "-", 1: "Y", 2: "Cb", 3: "Cr", 4: "R", 5: "G", 6: "B" };
      return Array.from(v).map((c) => map[c] || c).join("");
    }
    if (name === "FileSource" && v instanceof Uint8Array) {
      return v[0] === 3 ? "Digital Still Camera (3)" : String(v[0]);
    }
    if (name === "SceneType" && v instanceof Uint8Array) {
      return v[0] === 1 ? "Directly photographed (1)" : String(v[0]);
    }
    if (name === "GPSProcessingMethod" && v instanceof Uint8Array) {
      return textDecoder.decode(v.subarray(8)).replace(/\0+/g, "").trim() || "GPS";
    }
    if (v instanceof Uint8Array) {
      return `${v.length} bytes`;
    }
    if (typeof v === "object" && !Array.isArray(v) && v.n !== undefined && v.d !== undefined) {
      if (name === "ExposureTime") {
        if (v.val > 0 && v.val < 0.9) return `1/${Math.round(1 / v.val)}`;
        return `${Number(v.val.toFixed(2))}s`;
      }
      if (name === "FNumber") return `f/${Number(v.val.toFixed(2))}`;
      if (name === "FocalLength") return `${Number(v.val.toFixed(2))} mm`;
      if (name === "ExposureBiasValue") {
        const s = v.val > 0 ? "+" : "";
        return `${s}${v.val.toFixed(2)} EV`;
      }
      return String(Number(v.val.toFixed(4)));
    }
    if (Array.isArray(v)) {
      if (v.length && typeof v[0] === "object" && v[0].n !== undefined) {
        if (name === "GPSLatitude" || name === "GPSLongitude") {
          const d = v[0].val;
          const m = v[1].val;
          const s = v[2].val;
          return `${Math.round(d)}° ${Math.round(m)}' ${s.toFixed(2)}"`;
        }
        if (name === "GPSTimeStamp") {
          const pad = (x) => String(Math.floor(x)).padStart(2, "0");
          return `${pad(v[0].val)}:${pad(v[1].val)}:${pad(v[2].val)}`;
        }
        return v.map((x) => Number(x.val.toFixed(2))).join(", ");
      }
      return v.join(", ");
    }
    return String(v);
  }

  function parseTiffBlock(bytes, tiffStart, tiffLength) {
    const result = {
      byteOrder: "II",
      tags: {},
      raw: {},
      hasThumbnail: false,
      thumbnailLength: 0,
      makerNoteMeta: {}
    };
    const tiffEnd = Math.min(bytes.length, tiffStart + tiffLength);
    if (tiffEnd - tiffStart < 8) return result;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const bom = bytesToAscii(bytes, tiffStart, 2);
    if (bom !== "II" && bom !== "MM") return result;
    const le = bom === "II";
    result.byteOrder = bom;
    if (view.getUint16(tiffStart + 2, le) !== 42) return result;

    const firstIfdRel = view.getUint32(tiffStart + 4, le);
    const readIfd = (ifdRel, nameMap, groupName) => {
      const off = tiffStart + ifdRel;
      if (ifdRel === 0 || off + 2 > tiffEnd) return { nextIfd: 0, pointers: {} };
      const count = view.getUint16(off, le);
      const pointers = {};
      for (let i = 0; i < count; i++) {
        const entryOff = off + 2 + i * 12;
        if (entryOff + 12 > tiffEnd) break;
        const tag = view.getUint16(entryOff, le);
        const type = view.getUint16(entryOff + 2, le);
        const num = view.getUint32(entryOff + 4, le);
        const val = readTiffValue(view, bytes, entryOff, le, type, num, tiffStart, tiffEnd);
        const tagName = nameMap[tag];
        if (tag === 0x8769 && groupName === "IFD0") {
          pointers.exif = typeof val === "number" ? val : 0;
        } else if (tag === 0x8825 && groupName === "IFD0") {
          pointers.gps = typeof val === "number" ? val : 0;
        } else if (tag === 0xa005 && groupName === "ExifIFD") {
          pointers.interop = typeof val === "number" ? val : 0;
        }
        if (tag === 0x927c && val instanceof Uint8Array) {
          result.makerNoteMeta = decodeMakerNoteMeta(val);
        }
        if (tag === 0x0202 && groupName === "IFD1" && typeof val === "number") {
          result.hasThumbnail = val > 0;
          result.thumbnailLength = val;
        }
        if (tagName && val !== null && tagName !== "ExifIFDPointer" && tagName !== "GPSInfoIFDPointer" && tagName !== "InteroperabilityIFDPointer") {
          result.raw[tagName] = val;
          result.tags[tagName] = {
            group: groupName,
            tag,
            value: formatExifReadValue(tagName, val)
          };
        }
      }
      const nextOff = off + 2 + count * 12;
      const nextIfd = nextOff + 4 <= tiffEnd ? view.getUint32(nextOff, le) : 0;
      return { nextIfd, pointers };
    };

    const ifd0 = readIfd(firstIfdRel, IFD0_NAMES, "IFD0");
    if (ifd0.pointers.exif) {
      readIfd(ifd0.pointers.exif, EXIF_NAMES, "ExifIFD");
    }
    if (ifd0.pointers.gps) {
      readIfd(ifd0.pointers.gps, GPS_NAMES, "GPSIFD");
    }
    if (ifd0.nextIfd) {
      readIfd(ifd0.nextIfd, { 0x0103: "ThumbCompression", 0x0201: "JPEGInterchangeFormat", 0x0202: "JPEGInterchangeFormatLength" }, "IFD1");
    }
    return result;
  }

  function parseXmpString(xmp) {
    const found = {};
    const patterns = [
      ["XMP:CreatorTool", /xmp:CreatorTool=["']([^"']+)["']|<xmp:CreatorTool>([^<]+)<\/xmp:CreatorTool>/i],
      ["XMP:CreateDate", /xmp:CreateDate=["']([^"']+)["']|<xmp:CreateDate>([^<]+)<\/xmp:CreateDate>/i],
      ["XMP:ModifyDate", /xmp:ModifyDate=["']([^"']+)["']|<xmp:ModifyDate>([^<]+)<\/xmp:ModifyDate>/i],
      ["XMP:DigitalSourceType", /DigitalSourceType=["']([^"']+)["']/i],
      ["XMP:Credit", /photoshop:Credit=["']([^"']+)["']|<photoshop:Credit>([^<]+)<\/photoshop:Credit>/i],
      ["XMP:SoftwareAgent", /stEvt:softwareAgent=["']([^"']+)["']/i],
      ["XMP:Lens", /aux:Lens=["']([^"']+)["']|<aux:Lens>([^<]+)<\/aux:Lens>/i],
      ["XMP:SerialNumber", /aux:SerialNumber=["']([^"']+)["']|<aux:SerialNumber>([^<]+)<\/aux:SerialNumber>/i],
      ["XMP:Creator", /<dc:creator>\s*<rdf:Seq>\s*<rdf:li>([^<]+)<\/rdf:li>/i],
      ["XMP:Description", /<dc:description>\s*<rdf:Alt>\s*<rdf:li[^>]*>([^<]+)<\/rdf:li>/i]
    ];
    for (let i = 0; i < patterns.length; i++) {
      const m = xmp.match(patterns[i][1]);
      if (m) {
        const val = (m[1] || m[2] || "").trim();
        if (val) found[patterns[i][0]] = val;
      }
    }
    return found;
  }

  function parseIptcBlock(bytes, start, end) {
    const items = {};
    let i = start;
    while (i + 5 <= end) {
      if (bytes[i] === 0x1c && bytes[i + 1] === 0x02) {
        const tag = bytes[i + 2];
        const len = (bytes[i + 3] << 8) | bytes[i + 4];
        if (len > 0 && i + 5 + len <= end) {
          const name = IPTC_NAMES[tag] || `IPTC:Tag${tag}`;
          const val = textDecoder.decode(bytes.subarray(i + 5, i + 5 + len)).trim();
          if (val) items[name] = val;
          i += 5 + len;
          continue;
        }
      }
      i++;
    }
    return items;
  }

  function parseJpegDimensions(bytes) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) break;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const len = (bytes[offset] << 8) | bytes[offset + 1];
      if (len < 2 || offset + len > bytes.length) break;
      if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7)) {
        const h = (bytes[offset + 3] << 8) | bytes[offset + 4];
        const w = (bytes[offset + 5] << 8) | bytes[offset + 6];
        return { width: w, height: h };
      }
      offset += len;
    }
    return { width: 0, height: 0 };
  }

  function stripJpegBytes(bytes) {
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      return bytes;
    }
    const kept = [new Uint8Array([0xff, 0xd8])];
    let offset = 2;
    while (offset < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) break;
      const marker = bytes[offset++];
      if (marker === 0xd9) {
        kept.push(new Uint8Array([0xff, 0xd9]));
        break;
      }
      if (marker === 0xda) {
        kept.push(new Uint8Array([0xff, 0xda]));
        const rest = bytes.subarray(offset);
        if (rest.length >= 2 && rest[rest.length - 2] === 0xff && rest[rest.length - 1] === 0xd9) {
          kept.push(rest);
        } else {
          let eoi = rest.length;
          for (let k = rest.length - 2; k >= 0; k--) {
            if (rest[k] === 0xff && rest[k + 1] === 0xd9) {
              eoi = k + 2;
              break;
            }
          }
          kept.push(rest.subarray(0, eoi));
          if (eoi === rest.length && (rest.length < 2 || rest[rest.length - 2] !== 0xff || rest[rest.length - 1] !== 0xd9)) {
            kept.push(new Uint8Array([0xff, 0xd9]));
          }
        }
        break;
      }
      if (offset + 2 > bytes.length) break;
      const len = (bytes[offset] << 8) | bytes[offset + 1];
      if (len < 2 || offset + len > bytes.length) break;
      const isApp = marker >= 0xe0 && marker <= 0xef;
      const isCom = marker === 0xfe;
      if (!isApp && !isCom) {
        const seg = new Uint8Array(2 + len);
        seg[0] = 0xff;
        seg[1] = marker;
        seg.set(bytes.subarray(offset, offset + len), 2);
        kept.push(seg);
      }
      offset += len;
    }
    return concatBytes(kept);
  }

  function analyzeJpeg(bytes, patterns) {
    const dims = parseJpegDimensions(bytes);
    const strippedEntries = [];
    const segmentsRemoved = [];
    const fingerprints = new Set();
    let parsedExif = null;
    let rawTiff = null;
    const scanText = (txt) => {
      const hits = scanFingerprints(txt, patterns);
      hits.forEach((h) => fingerprints.add(h));
    };

    let offset = 2;
    while (offset + 2 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) break;
      const marker = bytes[offset++];
      if (marker === 0xda || marker === 0xd9) break;
      if (offset + 2 > bytes.length) break;
      const len = (bytes[offset] << 8) | bytes[offset + 1];
      if (len < 2 || offset + len > bytes.length) break;
      const payloadStart = offset + 2;
      const payloadEnd = offset + len;

      if (marker === 0xe0) {
        const sig = bytesToAscii(bytes, payloadStart, 5);
        segmentsRemoved.push({ type: "APP0 (JFIF)", bytes: len + 2 });
        strippedEntries.push({ category: "Geometry", field: `JFIF:${sig || "APP0"}`, value: `${len} bytes header removed`, status: "stripped" });
      } else if (marker === 0xe1) {
        const exifSig = bytesToAscii(bytes, payloadStart, 6);
        const xmpSig = bytesToAscii(bytes, payloadStart, 29);
        if (exifSig === "Exif" && bytes[payloadStart + 4] === 0 && bytes[payloadStart + 5] === 0) {
          segmentsRemoved.push({ type: "APP1 (EXIF)", bytes: len + 2 });
          const tiffStart = payloadStart + 6;
          const tiffLen = payloadEnd - tiffStart;
          if (tiffLen > 8) {
            rawTiff = bytes.slice(tiffStart, payloadEnd);
            parsedExif = parseTiffBlock(bytes, tiffStart, tiffLen);
            Object.entries(parsedExif.tags).forEach(([k, info]) => {
              const cat = info.group === "GPSIFD" ? "GPS" : categorizeField(k);
              strippedEntries.push({ category: cat, field: k, value: info.value, status: "stripped" });
              scanText(`${k} ${info.value}`);
            });
            if (parsedExif.hasThumbnail) {
              strippedEntries.push({ category: "Geometry", field: "EmbeddedThumbnail", value: `${parsedExif.thumbnailLength} bytes JPEG thumbnail`, status: "stripped" });
            }
          }
        } else if (xmpSig.indexOf("http://ns.adobe.com/xap/1.0/") === 0) {
          segmentsRemoved.push({ type: "APP1 (XMP)", bytes: len + 2 });
          const xmpText = textDecoder.decode(bytes.subarray(payloadStart + 29, payloadEnd));
          scanText(xmpText);
          const xmpFields = parseXmpString(xmpText);
          const keys = Object.keys(xmpFields);
          if (keys.length) {
            keys.forEach((k) => {
              strippedEntries.push({ category: "Processing", field: k, value: xmpFields[k], status: "stripped" });
            });
          } else {
            strippedEntries.push({ category: "Processing", field: "XMP:Packet", value: `${len - 29} bytes XMP block`, status: "stripped" });
          }
        } else {
          segmentsRemoved.push({ type: "APP1 (Vendor)", bytes: len + 2 });
          strippedEntries.push({ category: "Processing", field: "APP1:Extension", value: `${len} bytes`, status: "stripped" });
        }
      } else if (marker === 0xe2) {
        const iccSig = bytesToAscii(bytes, payloadStart, 12);
        const label = iccSig.indexOf("ICC_PROFILE") === 0 ? "APP2 (ICC Profile)" : "APP2 (MPF/FPXR)";
        segmentsRemoved.push({ type: label, bytes: len + 2 });
        strippedEntries.push({ category: "Processing", field: label === "APP2 (ICC Profile)" ? "ICC_Profile" : "APP2:MPF", value: `${len} bytes color/frame block`, status: "stripped" });
      } else if (marker === 0xed) {
        segmentsRemoved.push({ type: "APP13 (Photoshop/IPTC)", bytes: len + 2 });
        const psText = textDecoder.decode(bytes.subarray(payloadStart, Math.min(payloadEnd, payloadStart + 24)));
        scanText(psText);
        const iptc = parseIptcBlock(bytes, payloadStart, payloadEnd);
        const iptcKeys = Object.keys(iptc);
        if (iptcKeys.length) {
          iptcKeys.forEach((k) => {
            strippedEntries.push({ category: "Device", field: k, value: iptc[k], status: "stripped" });
            scanText(iptc[k]);
          });
        } else {
          strippedEntries.push({ category: "Processing", field: "Photoshop:IRB", value: `${len} bytes 8BIM block`, status: "stripped" });
        }
      } else if (marker === 0xee) {
        segmentsRemoved.push({ type: "APP14 (Adobe)", bytes: len + 2 });
        strippedEntries.push({ category: "Processing", field: "APP14:Adobe", value: `${len} bytes transform marker`, status: "stripped" });
      } else if (marker >= 0xe3 && marker <= 0xef) {
        segmentsRemoved.push({ type: `APP${marker - 0xe0}`, bytes: len + 2 });
        const txt = textDecoder.decode(bytes.subarray(payloadStart, Math.min(payloadEnd, payloadStart + 512)));
        scanText(txt);
        strippedEntries.push({ category: "Processing", field: `APP${marker - 0xe0}:Marker`, value: `${len} bytes metadata`, status: "stripped" });
      } else if (marker === 0xfe) {
        segmentsRemoved.push({ type: "COM (Comment)", bytes: len + 2 });
        const comTxt = textDecoder.decode(bytes.subarray(payloadStart, payloadEnd)).replace(/\0+/g, "").trim();
        scanText(comTxt);
        strippedEntries.push({ category: "Processing", field: "JPEG:Comment", value: comTxt.slice(0, 180) || `${len} bytes comment`, status: "stripped" });
      }
      offset += len;
    }

    const cleanBytes = stripJpegBytes(bytes);
    return {
      format: "jpeg",
      width: dims.width,
      height: dims.height,
      originalSize: bytes.length,
      cleanSize: cleanBytes.length,
      cleanBytes,
      strippedEntries,
      segmentsRemoved,
      fingerprints: Array.from(fingerprints),
      parsedExif,
      rawTiff
    };
  }

  function makePngChunk(typeStr, dataBytes) {
    const len = dataBytes.length;
    const out = new Uint8Array(12 + len);
    const view = new DataView(out.buffer);
    view.setUint32(0, len, false);
    for (let i = 0; i < 4; i++) out[4 + i] = typeStr.charCodeAt(i);
    if (len > 0) out.set(dataBytes, 8);
    const crc = crc32(out, 4, 8 + len);
    view.setUint32(8 + len, crc, false);
    return out;
  }

  function analyzePng(bytes, patterns) {
    const keepTypes = new Set(["IHDR", "PLTE", "tRNS", "IDAT", "IEND", "acTL", "fcTL", "fdAT"]);
    const keptChunks = [bytes.subarray(0, 8)];
    const strippedEntries = [];
    const segmentsRemoved = [];
    const fingerprints = new Set();
    let width = 0;
    let height = 0;
    let parsedExif = null;
    let rawTiff = null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 8;

    while (offset + 12 <= bytes.length) {
      const len = view.getUint32(offset, false);
      if (offset + 12 + len > bytes.length) break;
      const type = bytesToAscii(bytes, offset + 4, 4);
      const dataStart = offset + 8;
      const dataEnd = dataStart + len;

      if (type === "IHDR" && len >= 8) {
        width = view.getUint32(dataStart, false);
        height = view.getUint32(dataStart + 4, false);
      }

      if (keepTypes.has(type)) {
        keptChunks.push(bytes.subarray(offset, dataEnd + 4));
      } else {
        segmentsRemoved.push({ type: `PNG:${type}`, bytes: len + 12 });
        if (type === "eXIf" && len > 8) {
          rawTiff = bytes.slice(dataStart, dataEnd);
          parsedExif = parseTiffBlock(bytes, dataStart, len);
          Object.entries(parsedExif.tags).forEach(([k, info]) => {
            const cat = info.group === "GPSIFD" ? "GPS" : categorizeField(k);
            strippedEntries.push({ category: cat, field: k, value: info.value, status: "stripped" });
            scanFingerprints(`${k} ${info.value}`, patterns).forEach((h) => fingerprints.add(h));
          });
        } else if (type === "tEXt") {
          const rawTxt = textDecoder.decode(bytes.subarray(dataStart, dataEnd));
          const nul = rawTxt.indexOf("\0");
          const k = nul >= 0 ? rawTxt.slice(0, nul) : "tEXt";
          const v = nul >= 0 ? rawTxt.slice(nul + 1) : rawTxt;
          strippedEntries.push({ category: "Processing", field: `PNG:${k}`, value: v.slice(0, 180), status: "stripped" });
          scanFingerprints(`${k} ${v}`, patterns).forEach((h) => fingerprints.add(h));
        } else if (type === "iTXt") {
          const rawTxt = textDecoder.decode(bytes.subarray(dataStart, dataEnd));
          const nul = rawTxt.indexOf("\0");
          const k = nul >= 0 ? rawTxt.slice(0, nul) : "iTXt";
          const snippet = rawTxt.replace(/\0+/g, " ").trim().slice(0, 180);
          strippedEntries.push({ category: "Processing", field: `PNG:${k}`, value: snippet, status: "stripped" });
          scanFingerprints(rawTxt, patterns).forEach((h) => fingerprints.add(h));
          const xmpFields = parseXmpString(rawTxt);
          Object.entries(xmpFields).forEach(([xk, xv]) => {
            strippedEntries.push({ category: "Processing", field: xk, value: xv, status: "stripped" });
          });
        } else if (type === "iCCP") {
          strippedEntries.push({ category: "Processing", field: "PNG:iCCP", value: `${len} bytes ICC profile`, status: "stripped" });
        } else if (type === "tIME" && len === 7) {
          const yr = view.getUint16(dataStart, false);
          const mo = String(bytes[dataStart + 2]).padStart(2, "0");
          const dy = String(bytes[dataStart + 3]).padStart(2, "0");
          const hr = String(bytes[dataStart + 4]).padStart(2, "0");
          const mn = String(bytes[dataStart + 5]).padStart(2, "0");
          const sc = String(bytes[dataStart + 6]).padStart(2, "0");
          strippedEntries.push({ category: "Timestamps", field: "PNG:tIME", value: `${yr}:${mo}:${dy} ${hr}:${mn}:${sc}`, status: "stripped" });
        } else {
          strippedEntries.push({ category: "Processing", field: `PNG:${type}`, value: `${len} bytes chunk`, status: "stripped" });
        }
      }
      offset = dataEnd + 4;
    }

    const cleanBytes = concatBytes(keptChunks);
    return {
      format: "png",
      width,
      height,
      originalSize: bytes.length,
      cleanSize: cleanBytes.length,
      cleanBytes,
      strippedEntries,
      segmentsRemoved,
      fingerprints: Array.from(fingerprints),
      parsedExif,
      rawTiff
    };
  }

  function injectPng(cleanPngBytes, tiffBytes, textMeta) {
    const view = new DataView(cleanPngBytes.buffer, cleanPngBytes.byteOffset, cleanPngBytes.byteLength);
    const outParts = [cleanPngBytes.subarray(0, 8)];
    let offset = 8;
    let inserted = false;

    const buildMetaChunks = () => {
      const list = [];
      if (tiffBytes && tiffBytes.length > 0) {
        list.push(makePngChunk("eXIf", tiffBytes));
      }
      const entries = Object.entries(textMeta || {});
      for (let i = 0; i < entries.length; i++) {
        const key = String(entries[i][0]).replace(/[^\x20-\x7e]/g, "").slice(0, 70);
        const val = String(entries[i][1] ?? "").replace(/\0/g, "");
        if (!key || !val) continue;
        const payload = concatBytes([asciiToBytes(key, true), textEncoder.encode(val)]);
        list.push(makePngChunk("tEXt", payload));
      }
      return list;
    };

    while (offset + 12 <= cleanPngBytes.length) {
      const len = view.getUint32(offset, false);
      if (offset + 12 + len > cleanPngBytes.length) break;
      const type = bytesToAscii(cleanPngBytes, offset + 4, 4);
      const chunkBytes = cleanPngBytes.subarray(offset, offset + 12 + len);
      if (!inserted && type === "IDAT") {
        buildMetaChunks().forEach((c) => outParts.push(c));
        inserted = true;
      }
      if (type !== "eXIf" && type !== "tEXt" && type !== "iTXt" && type !== "zTXt" && type !== "iCCP" && type !== "tIME") {
        outParts.push(chunkBytes);
      }
      offset += 12 + len;
    }
    return concatBytes(outParts);
  }

  function parseWebpDims(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const cc = bytesToAscii(bytes, offset, 4);
      const size = view.getUint32(offset + 4, true);
      const dataStart = offset + 8;
      if (cc === "VP8X" && size >= 10 && dataStart + 10 <= bytes.length) {
        const w = 1 + (bytes[dataStart + 4] | (bytes[dataStart + 5] << 8) | (bytes[dataStart + 6] << 16));
        const h = 1 + (bytes[dataStart + 7] | (bytes[dataStart + 8] << 8) | (bytes[dataStart + 9] << 16));
        return { width: w, height: h };
      }
      if (cc === "VP8L" && size >= 5 && bytes[dataStart] === 0x2f) {
        const bits = view.getUint32(dataStart + 1, true);
        return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
      }
      if (cc === "VP8 " && size >= 10 && bytes[dataStart + 3] === 0x9d && bytes[dataStart + 4] === 0x01 && bytes[dataStart + 5] === 0x2a) {
        return {
          width: view.getUint16(dataStart + 6, true) & 0x3fff,
          height: view.getUint16(dataStart + 8, true) & 0x3fff
        };
      }
      offset += 8 + size + (size & 1);
    }
    return { width: 0, height: 0 };
  }

  function buildWebpChunk(fourCC, data) {
    const pad = data.length & 1;
    const out = new Uint8Array(8 + data.length + pad);
    for (let i = 0; i < 4; i++) out[i] = fourCC.charCodeAt(i);
    const view = new DataView(out.buffer);
    view.setUint32(4, data.length, true);
    out.set(data, 8);
    return out;
  }

  function analyzeWebp(bytes, patterns) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const dims = parseWebpDims(bytes);
    const strippedEntries = [];
    const segmentsRemoved = [];
    const fingerprints = new Set();
    const keptChunks = [];
    let parsedExif = null;
    let rawTiff = null;
    let offset = 12;

    while (offset + 8 <= bytes.length) {
      const cc = bytesToAscii(bytes, offset, 4);
      const size = view.getUint32(offset + 4, true);
      const dataStart = offset + 8;
      const dataEnd = Math.min(bytes.length, dataStart + size);
      if (cc === "EXIF") {
        segmentsRemoved.push({ type: "WEBP:EXIF", bytes: size + 8 });
        let tiffStart = dataStart;
        if (bytesToAscii(bytes, dataStart, 6) === "Exif" && bytes[dataStart + 4] === 0 && bytes[dataStart + 5] === 0) tiffStart += 6;
        const tiffLen = dataEnd - tiffStart;
        if (tiffLen > 8) {
          rawTiff = bytes.slice(tiffStart, dataEnd);
          parsedExif = parseTiffBlock(bytes, tiffStart, tiffLen);
          Object.entries(parsedExif.tags).forEach(([k, info]) => {
            const cat = info.group === "GPSIFD" ? "GPS" : categorizeField(k);
            strippedEntries.push({ category: cat, field: k, value: info.value, status: "stripped" });
            scanFingerprints(`${k} ${info.value}`, patterns).forEach((h) => fingerprints.add(h));
          });
        }
      } else if (cc === "XMP ") {
        segmentsRemoved.push({ type: "WEBP:XMP", bytes: size + 8 });
        const xmpText = textDecoder.decode(bytes.subarray(dataStart, dataEnd));
        scanFingerprints(xmpText, patterns).forEach((h) => fingerprints.add(h));
        const xmpFields = parseXmpString(xmpText);
        if (Object.keys(xmpFields).length) {
          Object.entries(xmpFields).forEach(([k, v]) => {
            strippedEntries.push({ category: "Processing", field: k, value: v, status: "stripped" });
          });
        } else {
          strippedEntries.push({ category: "Processing", field: "WEBP:XMP", value: `${size} bytes XMP packet`, status: "stripped" });
        }
      } else if (cc === "ICCP") {
        segmentsRemoved.push({ type: "WEBP:ICCP", bytes: size + 8 });
        strippedEntries.push({ category: "Processing", field: "WEBP:ICCP", value: `${size} bytes ICC profile`, status: "stripped" });
      } else if (cc === "VP8X" && size >= 10) {
        const copy = bytes.slice(dataStart, dataEnd);
        copy[0] = copy[0] & ~(0x20 | 0x08 | 0x04);
        keptChunks.push(buildWebpChunk("VP8X", copy));
      } else {
        keptChunks.push(buildWebpChunk(cc, bytes.subarray(dataStart, dataEnd)));
      }
      offset += 8 + size + (size & 1);
    }

    const body = concatBytes(keptChunks);
    const hdr = new Uint8Array(12);
    hdr.set(asciiToBytes("RIFF", false), 0);
    new DataView(hdr.buffer).setUint32(4, body.length + 4, true);
    hdr.set(asciiToBytes("WEBP", false), 8);
    const cleanBytes = concatBytes([hdr, body]);
    return {
      format: "webp",
      width: dims.width,
      height: dims.height,
      originalSize: bytes.length,
      cleanSize: cleanBytes.length,
      cleanBytes,
      strippedEntries,
      segmentsRemoved,
      fingerprints: Array.from(fingerprints),
      parsedExif,
      rawTiff
    };
  }

  function injectWebp(cleanWebpBytes, tiffBytes) {
    const view = new DataView(cleanWebpBytes.buffer, cleanWebpBytes.byteOffset, cleanWebpBytes.byteLength);
    const dims = parseWebpDims(cleanWebpBytes);
    const chunks = [];
    let hasVp8x = false;
    let offset = 12;
    while (offset + 8 <= cleanWebpBytes.length) {
      const cc = bytesToAscii(cleanWebpBytes, offset, 4);
      const size = view.getUint32(offset + 4, true);
      const dataStart = offset + 8;
      const dataEnd = Math.min(cleanWebpBytes.length, dataStart + size);
      if (cc === "EXIF" || cc === "XMP " || cc === "ICCP") {
        offset += 8 + size + (size & 1);
        continue;
      }
      if (cc === "VP8X" && size >= 10) {
        hasVp8x = true;
        const vp8x = cleanWebpBytes.slice(dataStart, dataEnd);
        vp8x[0] = (vp8x[0] & ~(0x20 | 0x04)) | 0x08;
        chunks.push(buildWebpChunk("VP8X", vp8x));
      } else {
        chunks.push(buildWebpChunk(cc, cleanWebpBytes.subarray(dataStart, dataEnd)));
      }
      offset += 8 + size + (size & 1);
    }

    if (!hasVp8x) {
      const vp8x = new Uint8Array(10);
      vp8x[0] = 0x08;
      const w = Math.max(0, (dims.width || 1) - 1);
      const h = Math.max(0, (dims.height || 1) - 1);
      vp8x[4] = w & 0xff;
      vp8x[5] = (w >>> 8) & 0xff;
      vp8x[6] = (w >>> 16) & 0xff;
      vp8x[7] = h & 0xff;
      vp8x[8] = (h >>> 8) & 0xff;
      vp8x[9] = (h >>> 16) & 0xff;
      chunks.unshift(buildWebpChunk("VP8X", vp8x));
    }

    if (tiffBytes && tiffBytes.length > 0) {
      chunks.push(buildWebpChunk("EXIF", tiffBytes));
    }

    const body = concatBytes(chunks);
    const hdr = new Uint8Array(12);
    hdr.set(asciiToBytes("RIFF", false), 0);
    new DataView(hdr.buffer).setUint32(4, body.length + 4, true);
    hdr.set(asciiToBytes("WEBP", false), 8);
    return concatBytes([hdr, body]);
  }

  function categorizeField(name) {
    if (/^(Make|Model|Software|HostComputer|CameraSerialNumber|BodySerialNumber|LensMake|LensModel|LensSerialNumber|LensSpecification)/.test(name)) return "Device";
    if (/^(FNumber|ExposureTime|ISOSpeedRatings|ExposureBiasValue|MeteringMode|ExposureProgram|ExposureMode|SceneCaptureType|ShutterSpeedValue|ApertureValue|BrightnessValue)/.test(name)) return "Exposure";
    if (/^(FocalLength|FocalLengthIn35mmFilm|SubjectDistance|SubjectDistanceRange|MaxApertureValue|FocusMode|AFPoint)/.test(name)) return "Focus";
    if (/^GPS/.test(name)) return "GPS";
    if (/DateTime|SubSec|OffsetTime/.test(name)) return "Timestamps";
    if (/^(ImageWidth|ImageLength|XResolution|YResolution|ResolutionUnit|Orientation|BitsPerSample|Compression|PixelXDimension|PixelYDimension|YCbCrPositioning|CompressedBitsPerPixel)/.test(name)) return "Geometry";
    if (/^(SensitivityType|RecommendedExposureIndex|NoiseReductionApplied|FilmSimulation|CreativeStyle|PictureStyle|PictureControl|MakerNote)/.test(name)) return "Sensor";
    return "Processing";
  }

  function analyzeImage(arrayBuffer, patterns) {
    const bytes = new Uint8Array(arrayBuffer);
    const format = detectFormat(bytes);
    if (format === "jpeg") return analyzeJpeg(bytes, patterns);
    if (format === "png") return analyzePng(bytes, patterns);
    if (format === "webp") return analyzeWebp(bytes, patterns);
    if (format === "heic") {
      return {
        format: "heic",
        brand: bytesToAscii(bytes, 8, 4),
        width: 0,
        height: 0,
        originalSize: bytes.length,
        cleanSize: bytes.length,
        cleanBytes: bytes,
        strippedEntries: [],
        segmentsRemoved: [],
        fingerprints: [],
        parsedExif: null,
        rawTiff: null
      };
    }
    return {
      format: "unknown",
      width: 0,
      height: 0,
      originalSize: bytes.length,
      cleanSize: bytes.length,
      cleanBytes: bytes,
      strippedEntries: [],
      segmentsRemoved: [],
      fingerprints: [],
      parsedExif: null,
      rawTiff: null
    };
  }

  function parseExposureRational(str) {
    if (typeof str === "number" && str > 0) {
      return str < 1 ? { n: 1, d: Math.max(1, Math.round(1 / str)), num: str } : { n: Math.round(str * 100), d: 100, num: str };
    }
    const s = String(str || "1/250").replace(/s$/i, "").trim();
    const frac = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (frac) {
      const n = Number(frac[1]);
      const d = Number(frac[2]);
      if (d > 0) return { n: Math.round(n), d: Math.round(d), num: n / d };
    }
    const val = parseFloat(s);
    if (val > 0) {
      if (val < 1) return { n: 1, d: Math.max(1, Math.round(1 / val)), num: val };
      return { n: Math.round(val * 100), d: 100, num: val };
    }
    return { n: 1, d: 250, num: 1 / 250 };
  }

  function toRational(num, scale) {
    const sc = scale || 1000;
    const v = Number(num);
    if (!isFinite(v)) return { n: 0, d: 1 };
    return { n: Math.max(0, Math.round(v * sc)), d: sc };
  }

  function toSRational(num, scale) {
    const sc = scale || 1000;
    const v = Number(num);
    if (!isFinite(v)) return { n: 0, d: 1 };
    return { n: Math.round(v * sc), d: sc };
  }

  function decimalToDmsRationals(dec) {
    const abs = Math.abs(Number(dec) || 0);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = (minFloat - min) * 60;
    return [
      { n: deg, d: 1 },
      { n: min, d: 1 },
      { n: Math.round(sec * 10000), d: 10000 }
    ];
  }

  function buildMakerNote(spec, metaFields) {
    const headerStr = (spec && spec.header) ? spec.header : "ExifForge\0";
    const targetLen = (spec && spec.length) ? spec.length : 640;
    const headerBytes = new Uint8Array(headerStr.length);
    for (let i = 0; i < headerStr.length; i++) headerBytes[i] = headerStr.charCodeAt(i) & 0xff;
    const payload = {
      nr: metaFields.NoiseReductionApplied || "No",
      fm: metaFields.FocusMode || "Single AF",
      af: metaFields.AFPoint || "Center",
      ct: Number(metaFields.ColorTemperature) || 5500,
      sn: metaFields.CameraSerialNumber || ""
    };
    if (metaFields.FilmSimulation) payload.fs = metaFields.FilmSimulation;
    if (metaFields.CreativeStyle) payload.cs = metaFields.CreativeStyle;
    if (metaFields.PictureStyle) payload.ps = metaFields.PictureStyle;
    if (metaFields.PictureControl) payload.pc = metaFields.PictureControl;
    const jsonBytes = textEncoder.encode(JSON.stringify(payload));
    const finalLen = Math.max(targetLen, headerBytes.length + 10 + jsonBytes.length);
    const out = new Uint8Array(finalLen);
    out.set(headerBytes, 0);
    let pos = headerBytes.length;
    out[pos++] = 0x45;
    out[pos++] = 0x46;
    out[pos++] = 0x58;
    out[pos++] = 0x31;
    out[pos++] = (jsonBytes.length >>> 8) & 0xff;
    out[pos++] = jsonBytes.length & 0xff;
    out.set(jsonBytes, pos);
    pos += jsonBytes.length;
    let seed = (metaFields.SubSecTimeOriginal ? parseInt(metaFields.SubSecTimeOriginal, 10) : 733) + finalLen * 31;
    for (let i = pos; i < finalLen; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      out[i] = (seed >>> 24) & 0xff;
    }
    return out;
  }

  function encodeEntryData(entry, le) {
    const { type, value } = entry;
    if (type === 2) {
      const b = asciiToBytes(String(value ?? ""), true);
      return { count: b.length, bytes: b };
    }
    if (type === 7) {
      const b = value instanceof Uint8Array ? value : new Uint8Array(value);
      return { count: b.length, bytes: b };
    }
    if (type === 1) {
      const arr = Array.isArray(value) ? value : [value];
      return { count: arr.length, bytes: new Uint8Array(arr.map((x) => x & 0xff)) };
    }
    if (type === 3) {
      const arr = Array.isArray(value) ? value : [value];
      const b = new Uint8Array(arr.length * 2);
      const v = new DataView(b.buffer);
      arr.forEach((x, idx) => v.setUint16(idx * 2, x & 0xffff, le));
      return { count: arr.length, bytes: b };
    }
    if (type === 4) {
      const arr = Array.isArray(value) ? value : [value];
      const b = new Uint8Array(arr.length * 4);
      const v = new DataView(b.buffer);
      arr.forEach((x, idx) => v.setUint32(idx * 4, x >>> 0, le));
      return { count: arr.length, bytes: b };
    }
    if (type === 5) {
      const arr = Array.isArray(value) ? value : [value];
      const b = new Uint8Array(arr.length * 8);
      const v = new DataView(b.buffer);
      arr.forEach((x, idx) => {
        v.setUint32(idx * 8, Math.max(0, x.n) >>> 0, le);
        v.setUint32(idx * 8 + 4, Math.max(1, x.d) >>> 0, le);
      });
      return { count: arr.length, bytes: b };
    }
    if (type === 10) {
      const arr = Array.isArray(value) ? value : [value];
      const b = new Uint8Array(arr.length * 8);
      const v = new DataView(b.buffer);
      arr.forEach((x, idx) => {
        v.setInt32(idx * 8, x.n | 0, le);
        v.setInt32(idx * 8 + 4, (x.d || 1) | 0, le);
      });
      return { count: arr.length, bytes: b };
    }
    return { count: 0, bytes: new Uint8Array(0) };
  }

  function serializeTiff(groups, byteOrder, thumbnailBytes) {
    const le = byteOrder === "II";
    const prepare = (entries) => entries
      .filter((e) => e && e.value !== null && e.value !== undefined)
      .sort((a, b) => a.tag - b.tag)
      .map((e) => {
        const enc = encodeEntryData(e, le);
        return { tag: e.tag, type: e.type, count: enc.count, bytes: enc.bytes };
      });

    const hasThumb = thumbnailBytes && thumbnailBytes.length > 0;
    const ifd0Entries = prepare(groups.ifd0);
    const exifEntries = prepare(groups.exif);
    const gpsEntries = prepare(groups.gps);
    const interopEntries = prepare(groups.interop);
    const ifd1Entries = hasThumb ? prepare(groups.ifd1) : [];

    const ifdSize = (arr) => 2 + arr.length * 12 + 4;
    const align2 = (n) => (n & 1) ? n + 1 : n;

    let cursor = 8;
    const ifd0Off = cursor;
    cursor += ifdSize(ifd0Entries);
    const exifOff = exifEntries.length ? cursor : 0;
    if (exifEntries.length) cursor += ifdSize(exifEntries);
    const gpsOff = gpsEntries.length ? cursor : 0;
    if (gpsEntries.length) cursor += ifdSize(gpsEntries);
    const interopOff = interopEntries.length ? cursor : 0;
    if (interopEntries.length) cursor += ifdSize(interopEntries);
    const ifd1Off = ifd1Entries.length ? cursor : 0;
    if (ifd1Entries.length) cursor += ifdSize(ifd1Entries);

    const dataChunks = [];
    const dataStart = cursor;

    const placeOverflow = (entries) => entries.map((e) => {
      if (e.bytes.length <= 4) return { ...e, offset: null };
      const rel = cursor;
      dataChunks.push(e.bytes);
      cursor += e.bytes.length;
      if (cursor & 1) {
        dataChunks.push(new Uint8Array([0]));
        cursor += 1;
      }
      return { ...e, offset: rel };
    });

    const ifd0Placed = placeOverflow(ifd0Entries);
    const exifPlaced = placeOverflow(exifEntries);
    const gpsPlaced = placeOverflow(gpsEntries);
    const interopPlaced = placeOverflow(interopEntries);
    const ifd1Placed = placeOverflow(ifd1Entries);

    let thumbOff = 0;
    if (hasThumb) {
      cursor = align2(cursor);
      thumbOff = cursor;
      if ((thumbOff - dataStart) > dataChunks.reduce((s, c) => s + c.length, 0)) {
        dataChunks.push(new Uint8Array([0]));
      }
      dataChunks.push(thumbnailBytes);
      cursor += thumbnailBytes.length;
    }

    const totalBuf = new Uint8Array(cursor);
    const view = new DataView(totalBuf.buffer);
    totalBuf[0] = le ? 0x49 : 0x4d;
    totalBuf[1] = le ? 0x49 : 0x4d;
    view.setUint16(2, 42, le);
    view.setUint32(4, ifd0Off, le);

    const writeIfd = (off, placed, nextIfdOff, pointerOverrides) => {
      if (!off || !placed.length) return;
      view.setUint16(off, placed.length, le);
      for (let i = 0; i < placed.length; i++) {
        const e = placed[i];
        const eOff = off + 2 + i * 12;
        view.setUint16(eOff, e.tag, le);
        view.setUint16(eOff + 2, e.type, le);
        view.setUint32(eOff + 4, e.count, le);
        if (pointerOverrides && pointerOverrides[e.tag] !== undefined) {
          view.setUint32(eOff + 8, pointerOverrides[e.tag], le);
        } else if (e.offset !== null) {
          view.setUint32(eOff + 8, e.offset, le);
        } else {
          totalBuf.set(e.bytes, eOff + 8);
        }
      }
      view.setUint32(off + 2 + placed.length * 12, nextIfdOff || 0, le);
    };

    writeIfd(ifd0Off, ifd0Placed, ifd1Off, { 0x8769: exifOff, 0x8825: gpsOff });
    writeIfd(exifOff, exifPlaced, 0, { 0xa005: interopOff });
    writeIfd(gpsOff, gpsPlaced, 0, null);
    writeIfd(interopOff, interopPlaced, 0, null);
    writeIfd(ifd1Off, ifd1Placed, 0, { 0x0201: thumbOff, 0x0202: hasThumb ? thumbnailBytes.length : 0 });

    let dataPos = dataStart;
    for (let i = 0; i < dataChunks.length; i++) {
      totalBuf.set(dataChunks[i], dataPos);
      dataPos += dataChunks[i].length;
    }
    return totalBuf;
  }

  function mapEnums(m) {
    const progMap = { Manual: 1, "Program AE": 2, Program: 2, "Aperture Priority": 3, "Shutter Priority": 4 };
    const meterMap = { "Center-weighted": 2, Spot: 3, "Multi-segment": 5 };
    const expModeMap = { Auto: 0, Manual: 1 };
    const sceneMap = { Standard: 0, Landscape: 1, Portrait: 2, Night: 3 };
    const wbMap = { Auto: 0, Manual: 1 };
    const contrastMap = { Normal: 0, Soft: 1, Hard: 2 };
    const satMap = { Normal: 0, Low: 1, High: 2 };
    const sharpMap = { Normal: 0, Soft: 1, Low: 1, Hard: 2 };
    const rangeMap = { Macro: 1, Close: 2, Distant: 3 };
    const customMap = { Normal: 0, Custom: 1, HDR: 3 };
    const lightMap = { Unknown: 0, Daylight: 1, Fluorescent: 2, Tungsten: 3, Flash: 4, "Fine Weather": 9, Cloudy: 10, Shade: 11, D65: 21 };
    const flashMap = { "No Flash": 0, "Fired": 9, "No Flash, Compulsory": 16, "Auto, Did not fire": 24, "Auto, Fired": 25 };
    return {
      exposureProgram: progMap[m.ExposureProgram] || 2,
      meteringMode: meterMap[m.MeteringMode] || 5,
      exposureMode: expModeMap[m.ExposureMode] ?? 0,
      sceneCapture: sceneMap[m.SceneCaptureType] ?? 0,
      whiteBalance: wbMap[m.WhiteBalance] ?? 0,
      contrast: contrastMap[m.Contrast] ?? 0,
      saturation: satMap[m.Saturation] ?? 0,
      sharpness: sharpMap[m.Sharpness] ?? 0,
      distanceRange: rangeMap[m.SubjectDistanceRange] || 3,
      customRendered: customMap[m.CustomRendered] ?? 0,
      lightSource: lightMap[m.LightSource] ?? 1,
      flash: flashMap[m.Flash] ?? 16
    };
  }

  function buildExifTiff(meta, deviceSpec, thumbnailBytes) {
    const byteOrder = meta._byteOrder || (deviceSpec && deviceSpec.byteOrder) || "II";
    const en = mapEnums(meta);
    const exp = parseExposureRational(meta.ExposureTime);
    const fNum = Math.max(0.7, parseFloat(meta.FNumber) || 1.8);
    const iso = Math.max(25, Math.min(65535, Math.round(Number(meta.ISOSpeedRatings) || 100)));
    const fl = Math.max(1, parseFloat(meta.FocalLength) || 24);
    const evBias = parseFloat(meta.ExposureBiasValue) || 0;
    const apexTv = exp.num > 0 ? -Math.log2(exp.num) : 0;
    const apexAv = 2 * Math.log2(fNum);
    const ev100 = Math.log2((fNum * fNum) / Math.max(0.00001, exp.num)) - Math.log2(iso / 100);
    const apexBv = ev100 - 3;
    const lensMinFl = parseFloat(meta._lensMinFocal) || fl;
    const lensMaxFl = parseFloat(meta._lensMaxFocal) || fl;
    const lensMinF = parseFloat(meta._lensMinF) || fNum;
    const lensMaxF = parseFloat(meta._lensMaxF) || fNum;
    const maxApApex = 2 * Math.log2(Math.max(0.7, lensMinF));
    const bps = Math.round(Number(meta.BitsPerSample) || 8);
    const dpi = Math.round(Number(meta.XResolution) || 72);
    const isAdobe = String(meta.ColorSpace).toLowerCase().includes("adobe");
    const makerSpec = (deviceSpec && deviceSpec.makerNote) || { header: "ExifForge\0", length: 640 };

    let cleanThumb = null;
    if (thumbnailBytes && thumbnailBytes.length > 4) {
      cleanThumb = stripJpegBytes(thumbnailBytes);
    }

    let makerNoteBytes = buildMakerNote(makerSpec, meta);
    const buildGroups = (mnBytes, useThumb) => {
      const ifd0 = [
        { tag: 0x0100, type: 4, value: Math.round(Number(meta.ImageWidth) || 4000) },
        { tag: 0x0101, type: 4, value: Math.round(Number(meta.ImageLength) || 3000) },
        { tag: 0x0102, type: 3, value: [bps, bps, bps] },
        { tag: 0x0103, type: 3, value: Number(meta.Compression) || 6 },
        { tag: 0x010f, type: 2, value: meta.Make || "Apple" },
        { tag: 0x0110, type: 2, value: meta.Model || "iPhone 15 Pro Max" },
        { tag: 0x0112, type: 3, value: Number(meta.Orientation) || 1 },
        { tag: 0x011a, type: 5, value: { n: dpi, d: 1 } },
        { tag: 0x011b, type: 5, value: { n: dpi, d: 1 } },
        { tag: 0x0128, type: 3, value: 2 },
        { tag: 0x0131, type: 2, value: meta.Software || "17.2" },
        { tag: 0x0132, type: 2, value: meta.DateTime || meta.DateTimeOriginal },
        { tag: 0x0213, type: 3, value: Number(meta.YCbCrPositioning) || 1 },
        { tag: 0x8769, type: 4, value: 0 },
        { tag: 0x8825, type: 4, value: 0 }
      ];
      if (meta.HostComputer) {
        ifd0.push({ tag: 0x013c, type: 2, value: meta.HostComputer });
      }

      const exif = [
        { tag: 0x829a, type: 5, value: { n: exp.n, d: exp.d } },
        { tag: 0x829d, type: 5, value: toRational(fNum, 100) },
        { tag: 0x8822, type: 3, value: en.exposureProgram },
        { tag: 0x8827, type: 3, value: iso },
        { tag: 0x8830, type: 3, value: 2 },
        { tag: 0x8832, type: 4, value: iso },
        { tag: 0x9000, type: 7, value: asciiToBytes(String(meta.ExifVersion || "0232").slice(0, 4), false) },
        { tag: 0x9003, type: 2, value: meta.DateTimeOriginal },
        { tag: 0x9004, type: 2, value: meta.DateTimeDigitized || meta.DateTimeOriginal },
        { tag: 0x9010, type: 2, value: meta.OffsetTime || meta.OffsetTimeOriginal || "+00:00" },
        { tag: 0x9011, type: 2, value: meta.OffsetTimeOriginal || "+00:00" },
        { tag: 0x9012, type: 2, value: meta.OffsetTimeDigitized || meta.OffsetTimeOriginal || "+00:00" },
        { tag: 0x9101, type: 7, value: new Uint8Array([1, 2, 3, 0]) },
        { tag: 0x9102, type: 5, value: toRational(parseFloat(meta.CompressedBitsPerPixel) || 4.0, 100) },
        { tag: 0x9201, type: 10, value: toSRational(apexTv, 1000) },
        { tag: 0x9202, type: 10, value: toSRational(apexAv, 1000) },
        { tag: 0x9203, type: 10, value: toSRational(apexBv, 1000) },
        { tag: 0x9204, type: 10, value: toSRational(evBias, 100) },
        { tag: 0x9205, type: 5, value: toRational(maxApApex, 1000) },
        { tag: 0x9206, type: 5, value: toRational(parseFloat(meta.SubjectDistance) || 3.2, 100) },
        { tag: 0x9207, type: 3, value: en.meteringMode },
        { tag: 0x9208, type: 3, value: en.lightSource },
        { tag: 0x9209, type: 3, value: en.flash },
        { tag: 0x920a, type: 5, value: toRational(fl, 100) },
        { tag: 0x9214, type: 3, value: [Math.round((Number(meta.ImageWidth) || 4000) / 2), Math.round((Number(meta.ImageLength) || 3000) / 2), Math.round((Number(meta.ImageWidth) || 4000) / 3), Math.round((Number(meta.ImageLength) || 3000) / 3)] },
        { tag: 0x927c, type: 7, value: mnBytes },
        { tag: 0x9290, type: 2, value: String(meta.SubSecTime || meta.SubSecTimeOriginal || "000") },
        { tag: 0x9291, type: 2, value: String(meta.SubSecTimeOriginal || "000") },
        { tag: 0x9292, type: 2, value: String(meta.SubSecTimeDigitized || meta.SubSecTimeOriginal || "000") },
        { tag: 0xa000, type: 7, value: asciiToBytes(String(meta.FlashpixVersion || "0100").slice(0, 4), false) },
        { tag: 0xa001, type: 3, value: isAdobe ? 65535 : 1 },
        { tag: 0xa002, type: 4, value: Math.round(Number(meta.PixelXDimension || meta.ImageWidth) || 4000) },
        { tag: 0xa003, type: 4, value: Math.round(Number(meta.PixelYDimension || meta.ImageLength) || 3000) },
        { tag: 0xa005, type: 4, value: 0 },
        { tag: 0xa217, type: 3, value: 2 },
        { tag: 0xa300, type: 7, value: new Uint8Array([3]) },
        { tag: 0xa301, type: 7, value: new Uint8Array([1]) },
        { tag: 0xa401, type: 3, value: en.customRendered },
        { tag: 0xa402, type: 3, value: en.exposureMode },
        { tag: 0xa403, type: 3, value: en.whiteBalance },
        { tag: 0xa404, type: 5, value: toRational(parseFloat(meta.DigitalZoomRatio) || 1.0, 100) },
        { tag: 0xa405, type: 3, value: Math.round(Number(meta.FocalLengthIn35mmFilm) || fl) },
        { tag: 0xa406, type: 3, value: en.sceneCapture },
        { tag: 0xa408, type: 3, value: en.contrast },
        { tag: 0xa409, type: 3, value: en.saturation },
        { tag: 0xa40a, type: 3, value: en.sharpness },
        { tag: 0xa40c, type: 3, value: en.distanceRange },
        { tag: 0xa432, type: 5, value: [toRational(lensMinFl, 100), toRational(lensMaxFl, 100), toRational(lensMinF, 100), toRational(lensMaxF, 100)] },
        { tag: 0xa433, type: 2, value: meta.LensMake || meta.Make },
        { tag: 0xa434, type: 2, value: meta.LensModel || "" },
        { tag: 0xa500, type: 5, value: toRational(parseFloat(meta.Gamma) || 2.2, 10) }
      ];

      if (meta.BodySerialNumber) {
        exif.push({ tag: 0xa431, type: 2, value: String(meta.BodySerialNumber) });
      }
      if (meta.LensSerialNumber) {
        exif.push({ tag: 0xa435, type: 2, value: String(meta.LensSerialNumber) });
      }

      const lat = parseFloat(meta._lat);
      const lon = parseFloat(meta._lon);
      const alt = parseFloat(meta.GPSAltitude);
      const gpsTimeParts = String(meta.GPSTimeStamp || "12:00:00").split(":").map((x) => parseFloat(x) || 0);
      const gpsMethod = String(meta.GPSProcessingMethod || "GPS");
      const methodBytes = concatBytes([asciiToBytes("ASCII\0\0\0", false), asciiToBytes(gpsMethod, false)]);
      const gps = [
        { tag: 0x0000, type: 1, value: [2, 3, 0, 0] },
        { tag: 0x0001, type: 2, value: lat < 0 ? "S" : "N" },
        { tag: 0x0002, type: 5, value: decimalToDmsRationals(lat) },
        { tag: 0x0003, type: 2, value: lon < 0 ? "W" : "E" },
        { tag: 0x0004, type: 5, value: decimalToDmsRationals(lon) },
        { tag: 0x0005, type: 1, value: [alt < 0 ? 1 : 0] },
        { tag: 0x0006, type: 5, value: toRational(Math.abs(alt || 0), 100) },
        { tag: 0x0007, type: 5, value: [{ n: Math.floor(gpsTimeParts[0]), d: 1 }, { n: Math.floor(gpsTimeParts[1]), d: 1 }, { n: Math.round(gpsTimeParts[2]), d: 1 }] },
        { tag: 0x000a, type: 2, value: String(meta.GPSMeasureMode || "3").charAt(0) },
        { tag: 0x000b, type: 5, value: toRational(parseFloat(meta.GPSDOP) || 1.8, 100) },
        { tag: 0x000c, type: 2, value: "K" },
        { tag: 0x000d, type: 5, value: toRational(parseFloat(meta.GPSSpeed) || 0, 100) },
        { tag: 0x0010, type: 2, value: "M" },
        { tag: 0x0011, type: 5, value: toRational(parseFloat(meta.GPSImgDirection) || 0, 100) },
        { tag: 0x0012, type: 2, value: "WGS-84" },
        { tag: 0x001b, type: 7, value: methodBytes },
        { tag: 0x001d, type: 2, value: meta.GPSDateStamp || String(meta.DateTimeOriginal || "").slice(0, 10) }
      ];

      const interop = [
        { tag: 0x0001, type: 2, value: isAdobe ? "R03" : "R98" },
        { tag: 0x0002, type: 7, value: asciiToBytes("0100", false) }
      ];

      const ifd1 = useThumb ? [
        { tag: 0x0103, type: 3, value: 6 },
        { tag: 0x0112, type: 3, value: Number(meta.Orientation) || 1 },
        { tag: 0x011a, type: 5, value: { n: 72, d: 1 } },
        { tag: 0x011b, type: 5, value: { n: 72, d: 1 } },
        { tag: 0x0128, type: 3, value: 2 },
        { tag: 0x0201, type: 4, value: 0 },
        { tag: 0x0202, type: 4, value: cleanThumb.length }
      ] : [];

      return { ifd0, exif, gps, interop, ifd1 };
    };

    let tiff = serializeTiff(buildGroups(makerNoteBytes, Boolean(cleanThumb)), byteOrder, cleanThumb);
    if (tiff.length > 65000 && cleanThumb) {
      tiff = serializeTiff(buildGroups(makerNoteBytes, false), byteOrder, null);
    }
    if (tiff.length > 65000) {
      makerNoteBytes = makerNoteBytes.subarray(0, 256);
      tiff = serializeTiff(buildGroups(makerNoteBytes, false), byteOrder, null);
    }
    return { tiff, makerNoteLength: makerNoteBytes.length, makerNoteHeader: bytesToAscii(makerNoteBytes, 0, Math.min(16, makerNoteBytes.length)) };
  }

  function injectJpeg(cleanJpegBytes, tiffBytes, iccProfileBytes) {
    if (cleanJpegBytes.length < 4 || cleanJpegBytes[0] !== 0xff || cleanJpegBytes[1] !== 0xd8) {
      return cleanJpegBytes;
    }
    const pure = stripJpegBytes(cleanJpegBytes);
    const app1PayloadLen = 6 + tiffBytes.length;
    const segLen = app1PayloadLen + 2;
    const app1 = new Uint8Array(2 + segLen);
    app1[0] = 0xff;
    app1[1] = 0xe1;
    app1[2] = (segLen >>> 8) & 0xff;
    app1[3] = segLen & 0xff;
    app1.set(asciiToBytes("Exif\0\0", false), 4);
    app1.set(tiffBytes, 10);
    const parts = [pure.subarray(0, 2), app1];
    if (iccProfileBytes && iccProfileBytes.length > 0 && iccProfileBytes.length <= 65000) {
      const sig = asciiToBytes("ICC_PROFILE\0", false);
      const iccLen = sig.length + 2 + iccProfileBytes.length + 2;
      const app2 = new Uint8Array(2 + iccLen);
      app2[0] = 0xff;
      app2[1] = 0xe2;
      app2[2] = (iccLen >>> 8) & 0xff;
      app2[3] = iccLen & 0xff;
      app2.set(sig, 4);
      app2[16] = 1;
      app2[17] = 1;
      app2.set(iccProfileBytes, 18);
      parts.push(app2);
    }
    parts.push(pure.subarray(2));
    return concatBytes(parts);
  }

  function hexPreview(bytes, maxLen) {
    const slice = bytes.subarray(0, Math.min(bytes.length, maxLen || 64));
    const lines = [];
    for (let i = 0; i < slice.length; i += 16) {
      const chunk = slice.subarray(i, i + 16);
      const addr = i.toString(16).padStart(4, "0");
      const hex = Array.from(chunk).map((b) => b.toString(16).padStart(2, "0")).join(" ").padEnd(47, " ");
      const asc = Array.from(chunk).map((b) => (b >= 32 && b <= 126) ? String.fromCharCode(b) : ".").join("");
      lines.push(`${addr}  ${hex}  ${asc}`);
    }
    return lines.join("\n");
  }

  root.ExifEngine = {
    crc32,
    detectFormat,
    analyzeImage,
    stripJpegBytes,
    parseTiffBlock,
    buildExifTiff,
    injectJpeg,
    injectPng,
    injectWebp,
    categorizeField,
    hexPreview,
    bytesToAscii,
    asciiToBytes,
    concatBytes,
    makePngChunk
  };
})(typeof self !== "undefined" ? self : window);
