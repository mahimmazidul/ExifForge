importScripts("data.js", "exif-engine.js");

self.onmessage = function (ev) {
  const msg = ev.data || {};
  const id = msg.id;
  try {
    if (msg.type === "ping") {
      self.postMessage({ id, type: "pong", ok: true });
      return;
    }

    if (msg.type === "analyze") {
      const result = self.ExifEngine.analyzeImage(msg.buffer, self.ExifData.AI_SOFTWARE_PATTERNS);
      const copyClean = result.cleanBytes.slice();
      self.postMessage({
        id,
        ok: true,
        result: {
          format: result.format,
          brand: result.brand || "",
          width: result.width,
          height: result.height,
          originalSize: result.originalSize,
          cleanSize: result.cleanSize,
          cleanBytes: copyClean.buffer,
          strippedEntries: result.strippedEntries,
          segmentsRemoved: result.segmentsRemoved,
          fingerprints: result.fingerprints,
          parsedExif: result.parsedExif
        }
      }, [copyClean.buffer]);
      return;
    }

    if (msg.type === "inject") {
      const targetFmt = msg.targetFormat;
      const sourceBytes = new Uint8Array(msg.sourceBuffer);
      const thumbBytes = msg.thumbnailBuffer ? new Uint8Array(msg.thumbnailBuffer) : null;
      const device = self.ExifData.findDevice(msg.meta._deviceId);
      const built = self.ExifEngine.buildExifTiff(msg.meta, device, thumbBytes);
      let outputBytes;

      if (targetFmt === "png") {
        const textMeta = {
          Make: msg.meta.Make || "",
          Model: msg.meta.Model || "",
          Software: msg.meta.Software || "",
          "Creation Time": msg.meta.DateTimeOriginal || "",
          LensModel: msg.meta.LensModel || "",
          ExposureTime: msg.meta.ExposureTime || "",
          FNumber: `f/${msg.meta.FNumber || ""}`,
          ISO: msg.meta.ISOSpeedRatings || "",
          GPSPosition: `${msg.meta.GPSLatitude || ""}, ${msg.meta.GPSLongitude || ""}`
        };
        outputBytes = self.ExifEngine.injectPng(sourceBytes, built.tiff, textMeta);
      } else if (targetFmt === "webp") {
        outputBytes = self.ExifEngine.injectWebp(sourceBytes, built.tiff);
      } else {
        const iccBytes = msg.iccProfileBuffer ? new Uint8Array(msg.iccProfileBuffer) : null;
        outputBytes = self.ExifEngine.injectJpeg(sourceBytes, built.tiff, iccBytes);
      }

      const outCopy = outputBytes.slice();
      const tiffCopy = built.tiff.slice();
      self.postMessage({
        id,
        ok: true,
        result: {
          outputBuffer: outCopy.buffer,
          tiffBuffer: tiffCopy.buffer,
          makerNoteLength: built.makerNoteLength,
          makerNoteHeader: built.makerNoteHeader,
          byteOrder: msg.meta._byteOrder || device.byteOrder
        }
      }, [outCopy.buffer, tiffCopy.buffer]);
      return;
    }

    self.postMessage({ id, ok: false, error: "Unsupported worker task." });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
  }
};
