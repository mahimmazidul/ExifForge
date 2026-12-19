(function (root) {
  const SHUTTER_DENOMS = [32000, 16000, 12000, 10000, 8000, 6400, 5000, 4000, 3200, 2500, 2000, 1600, 1250, 1000, 800, 640, 500, 400, 320, 250, 200, 160, 125, 100, 80, 60, 50, 40, 30, 25, 20, 15, 10, 8, 6, 4, 2, 1];
  const APERTURE_STOPS = [1.2, 1.4, 1.6, 1.63, 1.68, 1.7, 1.78, 1.8, 1.85, 2.0, 2.2, 2.5, 2.8, 3.2, 3.5, 4.0, 4.5, 5.0, 5.6, 6.3, 7.1, 8.0, 9.0, 10, 11, 13, 14, 16, 18, 20, 22];
  const ISO_STOPS = [40, 50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000, 25600, 32000, 51200, 64000, 102400];

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function randInt(min, max) {
    return Math.floor(rand(min, max + 1));
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function pad(n, len) {
    return String(Math.floor(Math.abs(n))).padStart(len || 2, "0");
  }

  function formatExifDate(date) {
    return `${date.getFullYear()}:${pad(date.getMonth() + 1)}:${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  function parseOffsetMinutes(offsetStr) {
    const m = String(offsetStr || "+00:00").trim().match(/^([+-])(\d{1,2}):(\d{2})$/);
    if (!m) return 0;
    const sign = m[1] === "-" ? -1 : 1;
    return sign * (parseInt(m[2], 10) * 60 + parseInt(m[3], 10));
  }

  function parseExifDateComponents(dtStr) {
    const m = String(dtStr || "").trim().match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
    if (!m) return null;
    return {
      y: parseInt(m[1], 10),
      mo: parseInt(m[2], 10),
      d: parseInt(m[3], 10),
      h: parseInt(m[4], 10),
      mi: parseInt(m[5], 10),
      s: parseInt(m[6], 10)
    };
  }

  function localExifToUtc(dtStr, offsetStr) {
    const c = parseExifDateComponents(dtStr);
    if (!c) return { gpsDate: "2025:06:15", gpsTime: "12:00:00", utcMs: 0 };
    const offsetMin = parseOffsetMinutes(offsetStr);
    const localAsUtcMs = Date.UTC(c.y, c.mo - 1, c.d, c.h, c.mi, c.s);
    const utcMs = localAsUtcMs - offsetMin * 60000;
    const u = new Date(utcMs);
    return {
      gpsDate: `${u.getUTCFullYear()}:${pad(u.getUTCMonth() + 1)}:${pad(u.getUTCDate())}`,
      gpsTime: `${pad(u.getUTCHours())}:${pad(u.getUTCMinutes())}:${pad(u.getUTCSeconds())}`,
      utcMs
    };
  }

  function formatDms(dec, posChar, negChar) {
    const ref = dec < 0 ? negChar : posChar;
    const abs = Math.abs(Number(dec) || 0);
    const deg = Math.floor(abs);
    const mFull = (abs - deg) * 60;
    const min = Math.floor(mFull);
    const sec = (mFull - min) * 60;
    return `${deg}° ${min}' ${sec.toFixed(2)}" ${ref}`;
  }

  function parseShutterSeconds(val) {
    const s = String(val || "1/250").replace(/s$/i, "").trim();
    const frac = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (frac && Number(frac[2]) > 0) return Number(frac[1]) / Number(frac[2]);
    const n = parseFloat(s);
    return n > 0 ? n : 1 / 250;
  }

  function formatShutter(seconds) {
    if (seconds >= 0.8) {
      return `${Number(seconds.toFixed(1))}s`;
    }
    const targetDenom = 1 / seconds;
    let best = SHUTTER_DENOMS[0];
    let bestDiff = Math.abs(best - targetDenom);
    for (let i = 1; i < SHUTTER_DENOMS.length; i++) {
      const diff = Math.abs(SHUTTER_DENOMS[i] - targetDenom);
      if (diff < bestDiff) {
        best = SHUTTER_DENOMS[i];
        bestDiff = diff;
      }
    }
    return `1/${best}`;
  }

  function generateSerial(type) {
    if (!type || type === "omit") return "";
    const digits = "0123456789";
    const alnum = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    const makeStr = (len, pool) => {
      let out = "";
      for (let i = 0; i < len; i++) out += pool[randInt(0, pool.length - 1)];
      return out;
    };
    if (type === "canon_10") return `${randInt(1, 3)}${makeStr(9, digits)}`;
    if (type === "nikon_10") return `${randInt(2, 9)}${makeStr(9, alnum)}`;
    if (type === "sony_7") return `${makeStr(1, "ABCDEFGHJKLMNP")}${makeStr(6, alnum)}`;
    if (type === "fuji_8") return `${randInt(2, 4)}${makeStr(7, alnum)}`;
    if (type === "leica_7") return `${randInt(5, 6)}${makeStr(6, digits)}`;
    return makeStr(10, alnum);
  }

  function generateLensSerial(lens, device) {
    if (!device || device.category === "smartphone") return "";
    if (lens.make === "Canon") return `${randInt(10, 99)}${pad(randInt(0, 99999999), 8)}`;
    if (lens.make === "NIKON") return `${randInt(20000000, 69999999)}`;
    if (lens.make === "Sony") return `${randInt(1800000, 9999999)}`;
    return String(randInt(10000000, 99999999));
  }

  function getOffsetForCityDate(city, date) {
    const m = date.getMonth();
    const isNorthSummer = m >= 2 && m <= 9;
    const isSouthSummer = m >= 9 || m <= 2;
    if (city.id === "sydney") return isSouthSummer ? city.dstOffset : city.offset;
    return isNorthSummer ? city.dstOffset : city.offset;
  }

  function pickCoordinates(city, customCoords) {
    if (customCoords && isFinite(customCoords.lat) && isFinite(customCoords.lon)) {
      return {
        lat: Number(customCoords.lat.toFixed(6)),
        lon: Number(customCoords.lon.toFixed(6)),
        alt: isFinite(customCoords.alt) ? Number(customCoords.alt.toFixed(1)) : randInt(city.altitudeRange[0], city.altitudeRange[1])
      };
    }
    const cluster = pick(city.clusters);
    const lat = cluster.lat + rand(-0.014, 0.014);
    const lon = cluster.lon + rand(-0.016, 0.016);
    const alt = rand(city.altitudeRange[0], city.altitudeRange[1]);
    return {
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
      alt: Number(alt.toFixed(1))
    };
  }

  function suggestFilename(device, format, dateStr, colorSpace) {
    const ext = format === "png" ? "png" : format === "webp" ? "webp" : "jpg";
    const dt = parseExifDateComponents(dateStr) || { y: 2025, mo: 6, d: 15, h: 14, mi: 22, s: 10 };
    const compact = `${dt.y}${pad(dt.mo)}${pad(dt.d)}_${pad(dt.h)}${pad(dt.mi)}${pad(dt.s)}`;
    if (device.filter === "iPhone") return `IMG_${randInt(1000, 9999)}.${ext}`;
    if (device.filter === "Canon") return `${colorSpace === "AdobeRGB" ? "_MG_" : "IMG_"}${randInt(1000, 9999)}.${ext}`;
    if (device.filter === "Sony") return `DSC0${randInt(1000, 9999)}.${ext}`;
    if (device.filter === "Nikon") return `${colorSpace === "AdobeRGB" ? "_DSC" : "DSC_"}${randInt(1000, 9999)}.${ext}`;
    if (device.filter === "Fujifilm") return `DSCF${randInt(1000, 9999)}.${ext}`;
    if (device.filter === "Leica") return `L100${randInt(1000, 9999)}.${ext}`;
    if (device.filter === "Panasonic") return `P10${randInt(10000, 99999)}.${ext}`;
    if (device.filter === "OM System") return `P${pad(dt.mo)}${pad(dt.d)}${randInt(1000, 9999)}.${ext}`;
    if (device.id.indexOf("pixel") === 0) return `PXL_${compact}${pad(randInt(0, 999), 3)}.${ext}`;
    if (device.id.indexOf("galaxy") === 0) return `${compact}.${ext}`;
    return `IMG_${compact}.${ext}`;
  }

  function generateProfile(options) {
    const data = root.ExifData;
    const device = options.device || data.DEVICE_PROFILES[0];
    const matchedLenses = data.getLensesForDevice(device);
    const lens = (options.lens && matchedLenses.some((l) => l.id === options.lens.id)) ? options.lens : matchedLenses[0];
    const city = options.city || data.CITY_PRESETS[0];

    const now = Date.now();
    const pastOffsetMs = randInt(1, 700) * 86400000;
    const baseDate = new Date(now - pastOffsetMs);
    const hour = randInt(7, 20);
    baseDate.setHours(hour, randInt(0, 59), randInt(0, 59), 0);

    const dateTimeOriginal = formatExifDate(baseDate);
    const modDate = new Date(baseDate.getTime() + randInt(1, 8) * 1000);
    const dateTimeMod = formatExifDate(modDate);
    const subSec = pad(randInt(12, 989), 3);
    const offsetStr = getOffsetForCityDate(city, baseDate);
    const utc = localExifToUtc(dateTimeOriginal, offsetStr);

    let sceneType = "Standard";
    let sceneEv100 = 13;
    let lightSource = "Daylight";
    let kelvin = randInt(5100, 5800);
    if (hour >= 19 || hour <= 7) {
      sceneType = Math.random() < 0.45 ? "Night" : "Standard";
      sceneEv100 = sceneType === "Night" ? rand(4.5, 6.5) : rand(9.0, 11.5);
      lightSource = sceneType === "Night" ? "Tungsten" : "Cloudy";
      kelvin = sceneType === "Night" ? randInt(3200, 4200) : randInt(4200, 5000);
    } else if (hour >= 16) {
      sceneType = pick(["Landscape", "Portrait", "Standard"]);
      sceneEv100 = rand(11.2, 13.0);
      lightSource = "Fine Weather";
      kelvin = randInt(4300, 5000);
    } else {
      sceneType = pick(["Standard", "Landscape", "Portrait"]);
      sceneEv100 = rand(12.8, 14.8);
      lightSource = pick(["Daylight", "Fine Weather", "Cloudy"]);
      kelvin = lightSource === "Cloudy" ? randInt(5800, 6500) : randInt(5100, 5650);
    }

    const allowedApertures = APERTURE_STOPS.filter((a) => a >= lens.minF - 0.001 && a <= lens.maxF + 0.001);
    if (!allowedApertures.length) allowedApertures.push(lens.minF);
    let fNumber = lens.minF;
    if (allowedApertures.length > 1) {
      if (sceneType === "Portrait") {
        fNumber = pick(allowedApertures.slice(0, Math.max(1, Math.floor(allowedApertures.length * 0.4))));
      } else if (sceneType === "Landscape") {
        const mid = allowedApertures.filter((a) => a >= 4.0 && a <= 11.0);
        fNumber = mid.length ? pick(mid) : pick(allowedApertures);
      } else {
        const pref = allowedApertures.filter((a) => a >= lens.minF && a <= Math.min(8.0, lens.maxF));
        fNumber = pref.length ? pick(pref) : pick(allowedApertures);
      }
    }

    const isoPool = ISO_STOPS.filter((v) => {
      if (v < device.isoRange[0] || v > device.isoRange[1]) return false;
      if (sceneEv100 >= 12) return v <= (device.category === "smartphone" ? 250 : 800);
      if (sceneEv100 >= 9) return v >= 100 && v <= 1600;
      return v >= 400 && v <= Math.min(device.isoRange[1], device.category === "smartphone" ? 3200 : 12800);
    });
    const iso = isoPool.length ? pick(isoPool) : device.isoRange[0];

    const biasChoices = [-0.67, -0.33, 0, 0, 0, 0.33, 0.67];
    const exposureBias = device.category === "smartphone" ? 0 : pick(biasChoices);
    const idealShutter = (fNumber * fNumber) / Math.pow(2, sceneEv100 + Math.log2(iso / 100) + exposureBias);
    const clampedShutter = Math.max(device.maxShutter, Math.min(device.minShutter, idealShutter));
    const exposureTime = formatShutter(clampedShutter);
    const actualShutter = parseShutterSeconds(exposureTime);
    const ev100Computed = Math.log2((fNumber * fNumber) / actualShutter) - Math.log2(iso / 100);
    const apexTv = -Math.log2(actualShutter);
    const apexAv = 2 * Math.log2(fNumber);
    const apexBv = ev100Computed - 3;

    const focalLength = pick(lens.focalChoices || [lens.minFocal]);
    const eq35 = lens.equivOverride ? lens.equivOverride : Math.round(focalLength * device.cropFactor);
    const maxApApex = Number((2 * Math.log2(lens.minF)).toFixed(2));
    const subjectDist = sceneType === "Portrait" ? Number(rand(0.9, 2.8).toFixed(2)) : sceneType === "Landscape" ? Number(rand(6.5, 15.0).toFixed(2)) : Number(rand(1.8, 7.5).toFixed(2));
    const distRange = subjectDist < 1 ? "Macro" : subjectDist <= 3 ? "Close" : "Distant";

    const flash = sceneEv100 <= 6.0 && Math.random() < 0.25 ? "Auto, Fired" : (device.category === "smartphone" ? "Auto, Did not fire" : "No Flash, Compulsory");
    const metering = pick(["Multi-segment", "Multi-segment", "Center-weighted", "Spot"]);
    const expProgram = device.category === "smartphone" ? "Program AE" : pick(["Aperture Priority", "Manual", "Program AE", "Shutter Priority"]);
    const expMode = expProgram === "Manual" ? "Manual" : "Auto";
    const wbMode = Math.random() < 0.78 ? "Auto" : "Manual";
    const digitalZoom = device.category === "smartphone" && Math.random() < 0.2 ? pick([1.5, 2.0]) : 1.0;

    const coords = pickCoordinates(city, options.customCoords);
    const software = pick(device.softwareOptions);
    const bodySerial = generateSerial(device.serialType);
    const lensSerial = generateLensSerial(lens, device);
    const orientation = Math.random() < 0.08 ? 6 : 1;
    const bpp = Number(rand(device.compressedBpp[0], device.compressedBpp[1]).toFixed(2));
    const noiseReduction = device.category === "smartphone" ? (iso >= 200 ? "Yes" : "Auto") : (iso >= 1600 ? "Yes" : "No");
    const styleValue = options.styleOverride || (device.styleOptions && device.styleOptions.length ? pick(device.styleOptions) : "");
    const focusMode = device.filter === "Leica" && device.id === "leica_m11" ? "Manual" : pick(["Single AF", "Continuous AF"]);
    const afPoint = device.category === "smartphone" ? pick(["Face Detection", "Auto Touch AF", "Multi-Zone"]) : (device.id === "leica_m11" ? "Rangefinder" : pick(["Eye-AF", "Face Detection", "Center", "Zone AF"]));

    const meta = {
      Make: device.make,
      Model: device.model,
      Software: software,
      HostComputer: device.hostComputer || "",
      CameraSerialNumber: bodySerial,
      BodySerialNumber: bodySerial,
      LensMake: lens.make,
      LensModel: lens.model,
      LensSerialNumber: lensSerial,
      LensSpecification: `${lens.minFocal}-${lens.maxFocal}mm f/${lens.minF}-${lens.maxF}`,
      FNumber: String(fNumber),
      ExposureTime: exposureTime,
      ISOSpeedRatings: String(iso),
      ExposureBiasValue: `${exposureBias >= 0 ? "+" : ""}${exposureBias.toFixed(2)}`,
      MeteringMode: metering,
      ExposureProgram: expProgram,
      ExposureMode: expMode,
      SceneCaptureType: sceneType,
      ShutterSpeedValue: apexTv.toFixed(3),
      ApertureValue: apexAv.toFixed(3),
      BrightnessValue: apexBv.toFixed(3),
      FocalLength: String(focalLength),
      FocalLengthIn35mmFilm: String(eq35),
      SubjectDistance: `${subjectDist} m`,
      SubjectDistanceRange: distRange,
      MaxApertureValue: String(maxApApex),
      FocusMode: focusMode,
      AFPoint: afPoint,
      WhiteBalance: wbMode,
      ColorTemperature: `${kelvin} K`,
      ColorSpace: device.colorSpace,
      Contrast: device.contrastDefault,
      Saturation: device.saturationDefault,
      Sharpness: device.sharpnessDefault,
      DigitalZoomRatio: digitalZoom.toFixed(1),
      SceneType: "Directly photographed (1)",
      CustomRendered: device.customRendered,
      Gamma: String(device.gamma),
      LightSource: lightSource,
      Flash: flash,
      SensitivityType: "Recommended Exposure Index (2)",
      RecommendedExposureIndex: String(iso),
      NoiseReductionApplied: noiseReduction,
      MakerNote: `${device.makerNote.brand} header (${device.makerNote.length} bytes)`,
      DateTimeOriginal: dateTimeOriginal,
      DateTimeDigitized: dateTimeOriginal,
      DateTime: dateTimeMod,
      SubSecTimeOriginal: subSec,
      SubSecTimeDigitized: subSec,
      SubSecTime: subSec,
      OffsetTimeOriginal: offsetStr,
      OffsetTimeDigitized: offsetStr,
      OffsetTime: offsetStr,
      GPSLatitude: formatDms(coords.lat, "N", "S"),
      GPSLatitudeRef: coords.lat < 0 ? "S" : "N",
      GPSLongitude: formatDms(coords.lon, "E", "W"),
      GPSLongitudeRef: coords.lon < 0 ? "W" : "E",
      GPSAltitude: `${coords.alt} m`,
      GPSAltitudeRef: coords.alt < 0 ? "1 (Below Sea Level)" : "0 (Above Sea Level)",
      GPSTimeStamp: utc.gpsTime,
      GPSDateStamp: utc.gpsDate,
      GPSImgDirection: `${randInt(0, 359)}°`,
      GPSImgDirectionRef: "M (Magnetic)",
      GPSSpeed: "0.0 km/h",
      GPSSpeedRef: "K",
      GPSProcessingMethod: device.gpsMethod,
      GPSMeasureMode: "3 (3D Fix)",
      GPSDOP: rand(1.1, 3.8).toFixed(2),
      ImageWidth: String(device.width),
      ImageLength: String(device.height),
      XResolution: String(device.dpi),
      YResolution: String(device.dpi),
      ResolutionUnit: "Inch (2)",
      Orientation: String(orientation),
      BitsPerSample: String(device.bitsPerSample),
      Compression: "6 (JPEG)",
      PixelXDimension: String(device.width),
      PixelYDimension: String(device.height),
      InteroperabilityIndex: device.colorSpace === "AdobeRGB" ? "R03" : "R98",
      ExifVersion: "0232",
      FlashpixVersion: "0100",
      ComponentsConfiguration: "YCbCr",
      YCbCrPositioning: String(device.yCbCrPositioning),
      CompressedBitsPerPixel: String(bpp),
      FileSource: "Digital Still Camera (3)",
      _lat: coords.lat,
      _lon: coords.lon,
      _deviceId: device.id,
      _lensId: lens.id,
      _cityId: city.id,
      _byteOrder: device.byteOrder,
      _lensMinFocal: lens.minFocal,
      _lensMaxFocal: lens.maxFocal,
      _lensMinF: lens.minF,
      _lensMaxF: lens.maxF,
      _sceneEv100: Number(sceneEv100.toFixed(2)),
      _ev100Computed: Number(ev100Computed.toFixed(2)),
      _modifiedFields: []
    };

    if (device.styleTag && styleValue) {
      meta[device.styleTag] = styleValue;
    }

    if (!bodySerial) {
      delete meta.CameraSerialNumber;
      delete meta.BodySerialNumber;
    }
    if (!lensSerial) {
      delete meta.LensSerialNumber;
    }
    if (!device.hostComputer) {
      delete meta.HostComputer;
    }

    return meta;
  }

  function validateProfile(meta, device, lens) {
    const checks = [];
    const fNum = parseFloat(meta.FNumber) || 1.8;
    const shutter = parseShutterSeconds(meta.ExposureTime);
    const iso = parseFloat(meta.ISOSpeedRatings) || 100;
    const ev100 = Math.log2((fNum * fNum) / Math.max(0.00001, shutter)) - Math.log2(iso / 100);
    const scene = meta.SceneCaptureType || "Standard";
    const expected = scene === "Night" ? [1, 8.5] : [8.5, 16.5];
    const evOk = ev100 >= expected[0] && ev100 <= expected[1];
    checks.push({
      id: "ev_triangle",
      label: "Exposure Triangle Physics",
      status: evOk ? "pass" : "warn",
      detail: `EV₁₀₀ = ${ev100.toFixed(2)} (${scene} realistic band: ${expected[0]}–${expected[1]} EV).`
    });

    if (lens) {
      const fl = parseFloat(meta.FocalLength) || lens.minFocal;
      const flOk = fl >= lens.minFocal - 0.1 && fl <= lens.maxFocal + 0.1;
      checks.push({
        id: "focal_range",
        label: "Focal Length vs Lens Spec",
        status: flOk ? "pass" : "warn",
        detail: `${fl}mm against ${lens.model} range (${lens.minFocal}–${lens.maxFocal}mm).`
      });
      const apOk = fNum >= lens.minF - 0.05 && fNum <= lens.maxF + 0.05;
      checks.push({
        id: "aperture_range",
        label: "Aperture vs Lens Range",
        status: apOk ? "pass" : "warn",
        detail: `f/${fNum} against ${lens.model} physical stops (f/${lens.minF}–f/${lens.maxF}).`
      });
    }

    const utcCheck = localExifToUtc(meta.DateTimeOriginal, meta.OffsetTimeOriginal);
    const timeMatch = utcCheck.gpsTime === meta.GPSTimeStamp && utcCheck.gpsDate === meta.GPSDateStamp;
    checks.push({
      id: "gps_utc_sync",
      label: "GPS UTC Timestamp Sync",
      status: timeMatch ? "pass" : "warn",
      detail: timeMatch
        ? `UTC ${meta.GPSDateStamp} ${meta.GPSTimeStamp} matches ${meta.DateTimeOriginal} (${meta.OffsetTimeOriginal}).`
        : `Expected UTC ${utcCheck.gpsDate} ${utcCheck.gpsTime}, got ${meta.GPSDateStamp} ${meta.GPSTimeStamp}.`
    });

    if (device) {
      const isoOk = iso >= device.isoRange[0] * 0.8 && iso <= device.isoRange[1] * 1.2;
      checks.push({
        id: "iso_sensor",
        label: "ISO vs Sensor Native Range",
        status: isoOk ? "pass" : "warn",
        detail: `ISO ${iso} checked against ${device.displayName} (${device.isoRange[0]}–${device.isoRange[1]}).`
      });
    }

    return {
      allPass: checks.every((c) => c.status === "pass"),
      warningCount: checks.filter((c) => c.status === "warn").length,
      ev100: Number(ev100.toFixed(2)),
      checks
    };
  }

  function applyReferenceExif(analysis, fallbackDevice, fallbackLens, fallbackCity) {
    const base = generateProfile({ device: fallbackDevice, lens: fallbackLens, city: fallbackCity });
    if (!analysis || !analysis.parsedExif) return base;
    const raw = analysis.parsedExif.raw || {};
    const tags = analysis.parsedExif.tags || {};
    const mn = analysis.parsedExif.makerNoteMeta || {};

    const directStr = ["Make", "Model", "Software", "HostComputer", "LensMake", "LensModel", "BodySerialNumber", "LensSerialNumber", "DateTimeOriginal", "DateTimeDigitized", "DateTime", "SubSecTimeOriginal", "SubSecTimeDigitized", "SubSecTime", "OffsetTimeOriginal", "OffsetTimeDigitized", "OffsetTime", "GPSDateStamp"];
    directStr.forEach((k) => {
      if (tags[k] && tags[k].value) base[k] = tags[k].value;
    });
    if (raw.FNumber && raw.FNumber.val) base.FNumber = String(Number(raw.FNumber.val.toFixed(2)));
    if (tags.ExposureTime && tags.ExposureTime.value) base.ExposureTime = tags.ExposureTime.value;
    if (raw.ISOSpeedRatings) base.ISOSpeedRatings = String(Array.isArray(raw.ISOSpeedRatings) ? raw.ISOSpeedRatings[0] : raw.ISOSpeedRatings);
    if (raw.FocalLength && raw.FocalLength.val) base.FocalLength = String(Number(raw.FocalLength.val.toFixed(2)));
    if (raw.FocalLengthIn35mmFilm) base.FocalLengthIn35mmFilm = String(raw.FocalLengthIn35mmFilm);
    if (raw.ImageWidth) base.ImageWidth = String(raw.ImageWidth);
    if (raw.ImageLength) base.ImageLength = String(raw.ImageLength);
    if (raw.XResolution && raw.XResolution.val) base.XResolution = String(Math.round(raw.XResolution.val));
    if (raw.YResolution && raw.YResolution.val) base.YResolution = String(Math.round(raw.YResolution.val));
    if (raw.Orientation) base.Orientation = String(raw.Orientation);
    if (raw.GPSLatitude && Array.isArray(raw.GPSLatitude) && raw.GPSLatitude.length === 3) {
      const sign = raw.GPSLatitudeRef === "S" ? -1 : 1;
      const lat = sign * (raw.GPSLatitude[0].val + raw.GPSLatitude[1].val / 60 + raw.GPSLatitude[2].val / 3600);
      base._lat = Number(lat.toFixed(6));
      base.GPSLatitude = formatDms(base._lat, "N", "S");
      base.GPSLatitudeRef = sign < 0 ? "S" : "N";
    }
    if (raw.GPSLongitude && Array.isArray(raw.GPSLongitude) && raw.GPSLongitude.length === 3) {
      const sign = raw.GPSLongitudeRef === "W" ? -1 : 1;
      const lon = sign * (raw.GPSLongitude[0].val + raw.GPSLongitude[1].val / 60 + raw.GPSLongitude[2].val / 3600);
      base._lon = Number(lon.toFixed(6));
      base.GPSLongitude = formatDms(base._lon, "E", "W");
      base.GPSLongitudeRef = sign < 0 ? "W" : "E";
    }
    if (raw.GPSAltitude && raw.GPSAltitude.val !== undefined) {
      base.GPSAltitude = `${raw.GPSAltitude.val.toFixed(1)} m`;
    }
    if (tags.GPSTimeStamp && tags.GPSTimeStamp.value) base.GPSTimeStamp = tags.GPSTimeStamp.value;
    if (mn.nr) base.NoiseReductionApplied = mn.nr;
    if (mn.fm) base.FocusMode = mn.fm;
    if (mn.af) base.AFPoint = mn.af;
    if (mn.ct) base.ColorTemperature = `${mn.ct} K`;
    if (mn.fs) base.FilmSimulation = mn.fs;
    if (mn.cs) base.CreativeStyle = mn.cs;
    if (mn.ps) base.PictureStyle = mn.ps;
    if (mn.pc) base.PictureControl = mn.pc;
    base._byteOrder = analysis.parsedExif.byteOrder || base._byteOrder;
    return base;
  }

  function metadataToRows(meta, categoryMap) {
    const rows = [];
    const order = ["Device", "Exposure", "Focus", "GPS", "Timestamps", "Processing", "Sensor", "Geometry"];
    const modSet = new Set(meta._modifiedFields || []);
    Object.keys(meta).forEach((key) => {
      if (key.charAt(0) === "_") return;
      const val = meta[key];
      if (val === undefined || val === null || val === "") return;
      const cat = categoryMap ? categoryMap(key) : "Processing";
      rows.push({
        category: order.includes(cat) ? cat : "Processing",
        field: key,
        value: String(val),
        status: modSet.has(key) ? "modified" : "injected"
      });
    });
    rows.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
    return rows;
  }

  root.MetadataGenerator = {
    generateProfile,
    validateProfile,
    localExifToUtc,
    formatExifDate,
    formatDms,
    parseShutterSeconds,
    formatShutter,
    suggestFilename,
    applyReferenceExif,
    metadataToRows,
    ISO_STOPS,
    APERTURE_STOPS
  };
})(typeof self !== "undefined" ? self : window);
