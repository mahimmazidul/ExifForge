(function (root) {
  const SRGB_ICC_B64 = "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";
  let cachedIcc = null;

  function getSrgbIccBytes() {
    if (cachedIcc) return cachedIcc;
    if (typeof atob === "function") {
      const bin = atob(SRGB_ICC_B64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      cachedIcc = out;
      return out;
    }
    return new Uint8Array(0);
  }

  function median9(arr) {
    let a0 = arr[0], a1 = arr[1], a2 = arr[2], a3 = arr[3], a4 = arr[4];
    let a5 = arr[5], a6 = arr[6], a7 = arr[7], a8 = arr[8];
    let t;
    if (a1 > a2) { t = a1; a1 = a2; a2 = t; } if (a4 > a5) { t = a4; a4 = a5; a5 = t; }
    if (a7 > a8) { t = a7; a7 = a8; a8 = t; } if (a0 > a1) { t = a0; a0 = a1; a1 = t; }
    if (a3 > a4) { t = a3; a3 = a4; a4 = t; } if (a6 > a7) { t = a6; a6 = a7; a7 = t; }
    if (a1 > a2) { t = a1; a1 = a2; a2 = t; } if (a4 > a5) { t = a4; a4 = a5; a5 = t; }
    if (a7 > a8) { t = a7; a7 = a8; a8 = t; } if (a0 > a3) { t = a0; a0 = a3; a3 = t; }
    if (a5 > a8) { t = a5; a5 = a8; a8 = t; } if (a4 > a7) { t = a4; a4 = a7; a7 = t; }
    if (a3 > a6) { t = a3; a3 = a6; a6 = t; } if (a1 > a4) { t = a1; a1 = a4; a4 = t; }
    if (a2 > a5) { t = a2; a2 = a5; a5 = t; } if (a4 > a7) { t = a4; a4 = a7; a7 = t; }
    if (a4 > a2) { t = a4; a4 = a2; a2 = t; } if (a6 > a4) { t = a6; a6 = a4; a4 = t; }
    if (a4 > a2) { t = a4; a4 = a2; a2 = t; }
    return a4;
  }

  function boxBlurPlane(src, dst, w, h, radius) {
    const win = radius * 2 + 1;
    const inv = 1 / win;
    const tmp = new Float32Array(w * h);

    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let i = -radius; i <= radius; i++) {
        const x = i < 0 ? 0 : i >= w ? w - 1 : i;
        sum += src[row + x];
      }
      for (let x = 0; x < w; x++) {
        tmp[row + x] = sum * inv;
        const xSub = x - radius;
        const xAdd = x + radius + 1;
        sum -= src[row + (xSub < 0 ? 0 : xSub)];
        sum += src[row + (xAdd >= w ? w - 1 : xAdd)];
      }
    }

    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let i = -radius; i <= radius; i++) {
        const y = i < 0 ? 0 : i >= h ? h - 1 : i;
        sum += tmp[y * w + x];
      }
      for (let y = 0; y < h; y++) {
        dst[y * w + x] = sum * inv;
        const ySub = y - radius;
        const yAdd = y + radius + 1;
        sum -= tmp[(ySub < 0 ? 0 : ySub) * w + x];
        sum += tmp[(yAdd >= h ? h - 1 : yAdd) * w + x];
      }
    }
  }

  function measureNoiseStats(rgba, w, h) {
    const n = w * h;
    const gray = new Float32Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      gray[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    }

    const residual = new Float32Array(n);
    const win = new Float32Array(9);
    for (let y = 0; y < h; y++) {
      const ym = y > 0 ? y - 1 : 0;
      const yp = y < h - 1 ? y + 1 : h - 1;
      for (let x = 0; x < w; x++) {
        const xm = x > 0 ? x - 1 : 0;
        const xp = x < w - 1 ? x + 1 : w - 1;
        win[0] = gray[ym * w + xm];
        win[1] = gray[ym * w + x];
        win[2] = gray[ym * w + xp];
        win[3] = gray[y * w + xm];
        win[4] = gray[y * w + x];
        win[5] = gray[y * w + xp];
        win[6] = gray[yp * w + xm];
        win[7] = gray[yp * w + x];
        win[8] = gray[yp * w + xp];
        residual[y * w + x] = Math.abs(gray[y * w + x] - median9(win));
      }
    }

    const localSd = new Float32Array(n);
    boxBlurPlane(residual, localSd, w, h, 7);

    const cy0 = Math.floor(h * 0.30);
    const cy1 = Math.max(cy0 + 1, Math.floor(h * 0.72));
    const cx0 = Math.floor(w * 0.30);
    const cx1 = Math.max(cx0 + 1, Math.floor(w * 0.70));
    let cSum = 0;
    let cCnt = 0;
    for (let y = cy0; y < cy1; y++) {
      const row = y * w;
      for (let x = cx0; x < cx1; x++) {
        cSum += localSd[row + x];
        cCnt++;
      }
    }

    const ey0 = Math.floor(h * 0.02);
    const ey1 = Math.max(ey0 + 1, Math.floor(h * 0.14));
    const ex0 = Math.floor(w * 0.05);
    const ex1 = Math.max(ex0 + 1, Math.floor(w * 0.25));
    let eSum = 0;
    let eCnt = 0;
    for (let y = ey0; y < ey1; y++) {
      const row = y * w;
      for (let x = ex0; x < ex1; x++) {
        eSum += localSd[row + x];
        eCnt++;
      }
    }

    const centerSd = cCnt ? cSum / cCnt : 0;
    const edgeSd = eCnt ? eSum / eCnt : 0;
    const ratio = centerSd / Math.max(edgeSd, 1e-6);
    return { ratio, centerSd, edgeSd };
  }

  function buildGaussianKernel(sigma) {
    if (sigma <= 0.05) return null;
    const radius = Math.max(1, Math.ceil(sigma * 3));
    const size = radius * 2 + 1;
    const k = new Float32Array(size);
    const denom = 2 * sigma * sigma;
    let sum = 0;
    for (let i = -radius; i <= radius; i++) {
      const v = Math.exp(-(i * i) / denom);
      k[i + radius] = v;
      sum += v;
    }
    for (let i = 0; i < size; i++) k[i] /= sum;
    return { radius, k };
  }

  function gaussianBlurRgb(rgba, w, h, sigma) {
    const len = w * h * 3;
    const out = new Float32Array(len);
    const kernel = buildGaussianKernel(sigma);
    if (!kernel) {
      for (let i = 0, p = 0; i < len; i += 3, p += 4) {
        out[i] = rgba[p];
        out[i + 1] = rgba[p + 1];
        out[i + 2] = rgba[p + 2];
      }
      return out;
    }

    const { radius, k } = kernel;
    const tmp = new Float32Array(len);

    for (let y = 0; y < h; y++) {
      const rowOff = y * w * 3;
      const srcRow = y * w * 4;
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0;
        for (let i = -radius; i <= radius; i++) {
          const sx = x + i < 0 ? 0 : x + i >= w ? w - 1 : x + i;
          const wt = k[i + radius];
          const p = srcRow + sx * 4;
          r += rgba[p] * wt;
          g += rgba[p + 1] * wt;
          b += rgba[p + 2] * wt;
        }
        const dst = rowOff + x * 3;
        tmp[dst] = r;
        tmp[dst + 1] = g;
        tmp[dst + 2] = b;
      }
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0;
        for (let i = -radius; i <= radius; i++) {
          const sy = y + i < 0 ? 0 : y + i >= h ? h - 1 : y + i;
          const wt = k[i + radius];
          const p = (sy * w + x) * 3;
          r += tmp[p] * wt;
          g += tmp[p + 1] * wt;
          b += tmp[p + 2] * wt;
        }
        const dst = (y * w + x) * 3;
        out[dst] = r;
        out[dst + 1] = g;
        out[dst + 2] = b;
      }
    }

    return out;
  }

  function buildVignetteMask(w, h, strength) {
    const mask = new Float32Array(w * h);
    if (!strength || strength <= 0) {
      mask.fill(1);
      return mask;
    }
    const cx = w / 2;
    const cy = h / 2;
    const invDiag = 1 / Math.SQRT2;
    for (let y = 0; y < h; y++) {
      const dy = (y - cy) / cy;
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / cx;
        const r = Math.sqrt(dx * dx + dy * dy) * invDiag;
        const clamped = r < 0 ? 0 : r > 1 ? 1 : r;
        mask[row + x] = 1 - strength * clamped * clamped;
      }
    }
    return mask;
  }

  function boxMullerNext(rng) {
    let u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function createGrainField(w, h) {
    const big = w * h > 1500000;
    if (!big) {
      const field = new Float32Array(w * h * 3);
      for (let i = 0; i < field.length; i++) {
        field[i] = boxMullerNext(Math.random);
      }
      return field;
    }
    const sw = Math.max(1, Math.floor(w / 2));
    const sh = Math.max(1, Math.floor(h / 2));
    const small = new Float32Array(sw * sh * 3);
    for (let i = 0; i < small.length; i++) {
      small[i] = boxMullerNext(Math.random);
    }
    const out = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) {
      const sy = Math.min(sh - 1, Math.floor(y / 2));
      for (let x = 0; x < w; x++) {
        const sx = Math.min(sw - 1, Math.floor(x / 2));
        const sp = (sy * sw + sx) * 3;
        const dp = (y * w + x) * 3;
        out[dp] = small[sp];
        out[dp + 1] = small[sp + 1];
        out[dp + 2] = small[sp + 2];
      }
    }
    return out;
  }

  function composeCandidate(baseRgb, mask, grainField, w, h, grainStrength) {
    const out = new Uint8ClampedArray(w * h * 4);
    const n = w * h;
    for (let i = 0; i < n; i++) {
      const p3 = i * 3;
      const p4 = i * 4;
      const m = mask[i];
      const r0 = baseRgb[p3] * m;
      const g0 = baseRgb[p3 + 1] * m;
      const b0 = baseRgb[p3 + 2] * m;
      const luma = (r0 + g0 + b0) / 3;
      const falloff = 1.25 - 0.5 * (luma / 255);
      const scale = grainStrength * falloff;
      out[p4] = Math.min(255, Math.max(0, Math.round(r0 + grainField[p3] * scale)));
      out[p4 + 1] = Math.min(255, Math.max(0, Math.round(g0 + grainField[p3 + 1] * scale)));
      out[p4 + 2] = Math.min(255, Math.max(0, Math.round(b0 + grainField[p3 + 2] * scale)));
      out[p4 + 3] = 255;
    }
    return out;
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
  }

  async function decodeBlobToRgba(blob, w, h) {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h).data;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function analyzeImageElement(imgEl) {
    const maxEdge = 960;
    const nw = imgEl.naturalWidth || imgEl.width;
    const nh = imgEl.naturalHeight || imgEl.height;
    const scale = Math.min(1, maxEdge / Math.max(nw, nh));
    const w = Math.max(32, Math.round(nw * scale));
    const h = Math.max(32, Math.round(nh * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.drawImage(imgEl, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    return measureNoiseStats(data, w, h);
  }

  async function renderFinish(imgEl, options) {
    const opts = options || {};
    const nw = imgEl.naturalWidth || imgEl.width;
    const nh = imgEl.naturalHeight || imgEl.height;
    const dx = opts.cropOnePx ? (Math.random() < 0.5 ? 1 : 0) : 0;
    const dy = opts.cropOnePx ? (Math.random() < 0.5 ? 1 : 0) : 0;
    const outW = Math.max(16, nw - (opts.cropOnePx ? (1 + (Math.random() < 0.5 ? 1 : 0)) : 0));
    const outH = Math.max(16, nh - (opts.cropOnePx ? (1 + (Math.random() < 0.5 ? 1 : 0)) : 0));
    const vignetteStrength = opts.vignetteStrength !== undefined ? opts.vignetteStrength : 0.10;
    const quality = opts.quality !== undefined ? opts.quality : 0.92;
    const targetMime = opts.format === "png" ? "image/png" : opts.format === "webp" ? "image/webp" : "image/jpeg";
    const auto = opts.autoHarmonize !== false;

    const scoreMax = 960;
    const scoreScale = Math.min(1, scoreMax / Math.max(outW, outH));
    const sw = Math.max(32, Math.round(outW * scoreScale));
    const sh = Math.max(32, Math.round(outH * scoreScale));

    const scoreCanvas = document.createElement("canvas");
    scoreCanvas.width = sw;
    scoreCanvas.height = sh;
    const sctx = scoreCanvas.getContext("2d");
    sctx.drawImage(imgEl, dx, dy, outW, outH, 0, 0, sw, sh);
    const origScoreRgba = sctx.getImageData(0, 0, sw, sh).data;
    const beforeStats = measureNoiseStats(origScoreRgba, sw, sh);

    let bestSigma = opts.sigma !== undefined ? opts.sigma : 0.7;
    let bestGrain = opts.grain !== undefined ? opts.grain : 1.2;
    let afterStats = beforeStats;
    let scoreBlob = null;

    if (auto) {
      const isLarge = outW * outH > 7000000;
      const sigmas = isLarge ? [0.7, 1.4] : [0.7, 1.0, 1.4, 1.8];
      const grains = isLarge ? [1.2, 2.2] : [0.8, 1.2, 1.6, 2.2];
      const mask = buildVignetteMask(sw, sh, vignetteStrength);
      const grainField = createGrainField(sw, sh);
      let bestErr = Infinity;

      for (let si = 0; si < sigmas.length; si++) {
        const sigma = sigmas[si];
        const baseRgb = gaussianBlurRgb(origScoreRgba, sw, sh, sigma);
        for (let gi = 0; gi < grains.length; gi++) {
          const grain = grains[gi];
          const px = composeCandidate(baseRgb, mask, grainField, sw, sh, grain);
          sctx.putImageData(new ImageData(px, sw, sh), 0, 0);
          const candBlob = await canvasToBlob(scoreCanvas, targetMime, quality);
          const backRgba = await decodeBlobToRgba(candBlob, sw, sh);
          const st = measureNoiseStats(backRgba, sw, sh);
          const err = Math.abs(Math.log(Math.max(st.ratio, 1e-6)));
          if (err < bestErr) {
            bestErr = err;
            bestSigma = sigma;
            bestGrain = grain;
            afterStats = st;
            scoreBlob = candBlob;
          }
        }
      }
    }

    if (scoreScale >= 0.999 && auto && scoreBlob) {
      return {
        buffer: await scoreBlob.arrayBuffer(),
        beforeRatio: beforeStats.ratio,
        afterRatio: afterStats.ratio,
        centerSd: afterStats.centerSd,
        edgeSd: afterStats.edgeSd,
        bestSigma,
        bestGrain,
        vignetteStrength,
        quality,
        width: outW,
        height: outH
      };
    }

    const fullCanvas = document.createElement("canvas");
    fullCanvas.width = outW;
    fullCanvas.height = outH;
    const fctx = fullCanvas.getContext("2d");
    fctx.drawImage(imgEl, dx, dy, outW, outH, 0, 0, outW, outH);
    const fullRgba = fctx.getImageData(0, 0, outW, outH).data;
    const fullBase = gaussianBlurRgb(fullRgba, outW, outH, bestSigma);
    const fullMask = buildVignetteMask(outW, outH, vignetteStrength);
    const fullGrain = createGrainField(outW, outH);
    const finalPx = composeCandidate(fullBase, fullMask, fullGrain, outW, outH, bestGrain);
    fctx.putImageData(new ImageData(finalPx, outW, outH), 0, 0);
    const finalBlob = await canvasToBlob(fullCanvas, targetMime, quality);

    if (!auto) {
      const backRgba = await decodeBlobToRgba(finalBlob, sw, sh);
      afterStats = measureNoiseStats(backRgba, sw, sh);
    }

    return {
      buffer: await finalBlob.arrayBuffer(),
      beforeRatio: beforeStats.ratio,
      afterRatio: afterStats.ratio,
      centerSd: afterStats.centerSd,
      edgeSd: afterStats.edgeSd,
      bestSigma,
      bestGrain,
      vignetteStrength,
      quality,
      width: outW,
      height: outH
    };
  }

  root.PhotoFinish = {
    getSrgbIccBytes,
    measureNoiseStats,
    analyzeImageElement,
    renderFinish
  };
})(typeof self !== "undefined" ? self : window);
