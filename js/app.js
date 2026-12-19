(function () {
  const Data = window.ExifData;
  const Engine = window.ExifEngine;
  const Gen = window.MetadataGenerator;
  const Zip = window.ZipBuilder;
  const Finish = window.PhotoFinish;
  const MapMod = window.MapRenderer;

  const PRESETS_KEY = "exifforge_presets_v1";
  const HISTORY_KEY = "exifforge_history_v1";
  const THEME_KEY = "exifforge_theme_v1";
  const MAX_BATCH = 20;
  const MAX_HISTORY = 10;

  const ICON_COPY = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const ICON_EDIT = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  const ICON_CHECK = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="20 6 9 17 4 12"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const ICON_CHEVRON = '<svg class="accordion-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>';

  const state = {
    activeTab: "strip",
    batchMode: false,
    items: [],
    activeIndex: 0,
    deviceFilter: "All",
    selectedDeviceId: Data.DEVICE_PROFILES[0].id,
    selectedLensId: Data.DEVICE_PROFILES[0].lenses[0],
    selectedCityId: Data.CITY_PRESETS[0].id,
    selectedStyle: "",
    customCoords: null,
    forensicMode: false,
    finishMode: false,
    finishAuto: true,
    finishVignette: 10,
    finishEmbedIcc: true,
    manualOverrideOpen: false,
    referenceInfo: null,
    currentMeta: null,
    validation: null,
    exportFormat: "jpeg",
    exportQuality: 95,
    exportFilename: "IMG_4821.jpg",
    metaSearch: "",
    metaFilter: "all",
    editingField: null,
    accordionsExpanded: false,
    splitPct: 50,
    presets: [],
    history: [],
    sessionBlobs: new Map()
  };

  let mapController = null;
  let counterAnimId = null;

  function createWorkerClient() {
    let worker = null;
    let seq = 0;
    const pending = new Map();
    const canSpawn = location.protocol === "http:" || location.protocol === "https:";
    if (canSpawn && typeof Worker !== "undefined") {
      try {
        worker = new Worker("js/worker.js");
        worker.onmessage = (ev) => {
          const msg = ev.data || {};
          const entry = pending.get(msg.id);
          if (!entry) return;
          pending.delete(msg.id);
          if (msg.ok) entry.resolve(msg.result);
          else entry.reject(new Error(msg.error || "Worker error"));
        };
        worker.onerror = () => {
          pending.forEach((entry) => entry.reject(new Error("Worker crashed")));
          pending.clear();
          worker = null;
        };
      } catch (e) {
        worker = null;
      }
    }

    function runFallback(msg) {
      return new Promise((resolve, reject) => {
        setTimeout(() => {
          try {
            if (msg.type === "analyze") {
              const res = Engine.analyzeImage(msg.buffer, Data.AI_SOFTWARE_PATTERNS);
              resolve({
                format: res.format,
                brand: res.brand || "",
                width: res.width,
                height: res.height,
                originalSize: res.originalSize,
                cleanSize: res.cleanSize,
                cleanBytes: res.cleanBytes.slice().buffer,
                strippedEntries: res.strippedEntries,
                segmentsRemoved: res.segmentsRemoved,
                fingerprints: res.fingerprints,
                parsedExif: res.parsedExif
              });
            } else if (msg.type === "inject") {
              const src = new Uint8Array(msg.sourceBuffer);
              const thumb = msg.thumbnailBuffer ? new Uint8Array(msg.thumbnailBuffer) : null;
              const device = Data.findDevice(msg.meta._deviceId);
              const built = Engine.buildExifTiff(msg.meta, device, thumb);
              let outputBytes;
              if (msg.targetFormat === "png") {
                outputBytes = Engine.injectPng(src, built.tiff, {
                  Make: msg.meta.Make || "",
                  Model: msg.meta.Model || "",
                  Software: msg.meta.Software || "",
                  "Creation Time": msg.meta.DateTimeOriginal || "",
                  LensModel: msg.meta.LensModel || "",
                  ExposureTime: msg.meta.ExposureTime || "",
                  FNumber: `f/${msg.meta.FNumber || ""}`,
                  ISO: msg.meta.ISOSpeedRatings || "",
                  GPSPosition: `${msg.meta.GPSLatitude || ""}, ${msg.meta.GPSLongitude || ""}`
                });
              } else if (msg.targetFormat === "webp") {
                outputBytes = Engine.injectWebp(src, built.tiff);
              } else {
                const iccBytes = msg.iccProfileBuffer ? new Uint8Array(msg.iccProfileBuffer) : null;
                outputBytes = Engine.injectJpeg(src, built.tiff, iccBytes);
              }
              resolve({
                outputBuffer: outputBytes.slice().buffer,
                tiffBuffer: built.tiff.slice().buffer,
                makerNoteLength: built.makerNoteLength,
                makerNoteHeader: built.makerNoteHeader,
                byteOrder: msg.meta._byteOrder || device.byteOrder
              });
            } else {
              reject(new Error("Unknown task"));
            }
          } catch (err) {
            reject(err);
          }
        }, 0);
      });
    }

    return {
      call(msg, transferables) {
        if (!worker) return runFallback(msg);
        return new Promise((resolve, reject) => {
          const id = ++seq;
          pending.set(id, { resolve, reject });
          worker.postMessage({ ...msg, id }, transferables || []);
        });
      }
    };
  }

  const workerClient = createWorkerClient();

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1048576).toFixed(2)} MB`;
  }

  function showToast(message, type) {
    const stack = $("toastStack");
    while (stack.children.length >= 2) {
      stack.firstElementChild.remove();
    }
    const kind = type || "success";
    const tag = kind === "error" ? "[ERR]" : kind === "warning" ? "[WARN]" : "[OK]";
    const el = document.createElement("div");
    el.className = `toast is-${kind}`;
    el.setAttribute("role", "status");
    el.innerHTML = `<span class="toast-tag" aria-hidden="true">${tag}</span><div class="toast-body">${escapeHtml(message)}</div><button type="button" class="btn-icon" aria-label="Dismiss notification">${ICON_X}</button>`;
    const closeBtn = el.querySelector("button");
    const remove = () => {
      if (el.classList.contains("is-leaving")) return;
      el.classList.add("is-leaving");
      setTimeout(() => el.remove(), 210);
    };
    closeBtn.addEventListener("click", remove);
    stack.appendChild(el);
    setTimeout(remove, 4200);
  }

  async function copyText(text, label) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      showToast(`Copied ${label || "value"} to clipboard`, "success");
    } catch (e) {
      showToast("Clipboard permission denied by browser", "warning");
    }
  }

  function animateCounter(el, target) {
    if (counterAnimId) cancelAnimationFrame(counterAnimId);
    const start = performance.now();
    const dur = 680;
    const step = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(target * eased));
      if (p < 1) counterAnimId = requestAnimationFrame(step);
    };
    counterAnimId = requestAnimationFrame(step);
  }

  function loadStorage() {
    try {
      const p = JSON.parse(localStorage.getItem(PRESETS_KEY) || "[]");
      if (Array.isArray(p)) state.presets = p;
    } catch (e) {
      state.presets = [];
    }
    try {
      const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      if (Array.isArray(h)) state.history = h.slice(0, MAX_HISTORY);
    } catch (e) {
      state.history = [];
    }
  }

  function savePresets() {
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(state.presets));
    } catch (e) {
      showToast("Could not save presets to localStorage", "warning");
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history.slice(0, MAX_HISTORY)));
    } catch (e) {
      state.history = state.history.slice(0, 4);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
      } catch (err) {
        return;
      }
    }
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.body.dataset.activeTab = tabName;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("is-active", panel.id === `panel-${tabName}`);
    });
    if (tabName === "inject" && mapController) {
      setTimeout(() => mapController.draw(), 30);
    }
    if (tabName === "preview") {
      renderPreviewTab();
    }
    if (tabName === "export") {
      renderExportSummary();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function getActiveItem() {
    return state.items[state.activeIndex] || null;
  }

  function getSelectedDevice() {
    return Data.findDevice(state.selectedDeviceId);
  }

  function getSelectedLens() {
    const dev = getSelectedDevice();
    const list = Data.getLensesForDevice(dev);
    return list.find((l) => l.id === state.selectedLensId) || list[0];
  }

  function getSelectedCity() {
    return Data.findCity(state.selectedCityId);
  }

  function regenerateMeta(keepCoords) {
    const dev = getSelectedDevice();
    const lens = getSelectedLens();
    const city = getSelectedCity();
    const meta = Gen.generateProfile({
      device: dev,
      lens,
      city,
      styleOverride: state.selectedStyle || undefined,
      customCoords: keepCoords ? state.customCoords : null
    });
    state.currentMeta = meta;
    if (!keepCoords) {
      state.customCoords = { lat: meta._lat, lon: meta._lon, alt: parseFloat(meta.GPSAltitude) || 20 };
    }
    if (state.forensicMode) {
      const sub = String(Math.floor(Math.random() * 980) + 10).padStart(3, "0");
      meta.SubSecTimeOriginal = sub;
      meta.SubSecTimeDigitized = sub;
      meta.SubSecTime = sub;
    }
    state.exportFilename = Gen.suggestFilename(dev, state.exportFormat, meta.DateTimeOriginal, meta.ColorSpace);
    $("exportFilenameInput").value = state.exportFilename;
    syncLocationInputs();
    runValidation();
    if (state.manualOverrideOpen) renderManualOverrideForm();
    updateInjectBadges();
    updateFooterTelemetry();
  }

  function updateInjectBadges() {
    const dev = getSelectedDevice();
    const lens = getSelectedLens();
    $("injectProfileChip").textContent = `${dev.displayName} · ${lens ? lens.model.split(" ").slice(0, 3).join(" ") : ""}`;
    const fb = $("forensicBadge");
    if (state.forensicMode) {
      fb.textContent = "Forensic Resistance ON";
      fb.className = "badge badge-modified";
      $("forensicStatusText").textContent = "Status: Active (Q94 recompress, strip JFIF, ±1px crop, random SubSec)";
    } else {
      fb.textContent = "Standard Mode";
      fb.className = "badge badge-original";
      $("forensicStatusText").textContent = "Status: Disabled (lossless binary rebuild when JPEG input)";
    }
    const fpt = $("finishParamsText");
    if (fpt) {
      fpt.textContent = state.finishMode
        ? `Active: Q92 single-pass${state.finishEmbedIcc ? " + sRGB ICC (2.6 KB)" : ""}, vignette ${state.finishVignette}%`
        : "Output profile: disabled";
    }
  }

  function syncLocationInputs() {
    if (!state.customCoords) return;
    $("inputLat").value = Number(state.customCoords.lat).toFixed(4);
    $("inputLon").value = Number(state.customCoords.lon).toFixed(4);
    const city = getSelectedCity();
    const meta = state.currentMeta || {};
    $("mapHudCoords").textContent = `${Math.abs(state.customCoords.lat).toFixed(4)}° ${state.customCoords.lat < 0 ? "S" : "N"}, ${Math.abs(state.customCoords.lon).toFixed(4)}° ${state.customCoords.lon < 0 ? "W" : "E"}`;
    $("mapHudMeta").textContent = `Alt ${meta.GPSAltitude || "20 m"} · UTC ${meta.OffsetTimeOriginal || city.offset}`;
    if (mapController) {
      const heading = parseFloat(meta.GPSImgDirection) || 0;
      mapController.update({
        lat: state.customCoords.lat,
        lon: state.customCoords.lon,
        heading,
        label: state.customCoords.custom ? "Custom Pin" : city.name
      });
    }
  }

  function runValidation() {
    if (!state.currentMeta) return;
    const dev = getSelectedDevice();
    const lens = getSelectedLens();
    state.validation = Gen.validateProfile(state.currentMeta, dev, lens);
    renderValidator();
    updateFooterTelemetry();
  }

  function renderValidator() {
    const container = $("validatorList");
    if (!state.validation) {
      container.innerHTML = "";
      return;
    }
    container.innerHTML = state.validation.checks.map((c) => {
      const badgeCls = c.status === "pass" ? "badge-injected" : "badge-modified";
      const badgeTxt = c.status === "pass" ? "Pass" : "Warn";
      return `<div class="validator-item is-${c.status}">
        <div>
          <strong>${escapeHtml(c.label)}</strong>
          <div class="text-muted mono" style="font-size:11px;margin-top:2px;">${escapeHtml(c.detail)}</div>
        </div>
        <span class="badge ${badgeCls}">${badgeTxt}</span>
      </div>`;
    }).join("");
  }

  function updateFooterTelemetry() {
    const item = getActiveItem();
    const pill = $("activeFilePill");
    if (!item) {
      pill.innerHTML = '<span class="badge badge-original">Ready</span><strong>Ready when you are</strong>';
      $("footSizeDelta").textContent = "— → —";
      $("footMetaDelta").textContent = "0 → 0";
    } else {
      const afterSize = item.outputBuffer ? formatBytes(item.outputBuffer.byteLength) : formatBytes(item.analysis.cleanSize);
      const afterCount = state.currentMeta ? Gen.metadataToRows(state.currentMeta, Engine.categorizeField).length : 0;
      const beforeCount = item.analysis.strippedEntries.length;
      const tagBadge = item.outputBuffer
        ? '<span class="badge badge-injected">Injected</span>'
        : '<span class="badge badge-stripped">Stripped</span>';
      pill.innerHTML = `${tagBadge}<strong>${escapeHtml(item.name)}</strong>`;
      $("footSizeDelta").textContent = `${formatBytes(item.analysis.originalSize)} → ${afterSize}`;
      $("footMetaDelta").textContent = `${beforeCount} → ${afterCount}`;
    }
    const fp = $("footPhysicsBadge");
    if (state.validation) {
      if (state.validation.allPass) {
        fp.textContent = `Pass (EV₁₀₀ ${state.validation.ev100})`;
        fp.className = "badge badge-injected";
      } else {
        fp.textContent = `${state.validation.warningCount} Warning`;
        fp.className = "badge badge-modified";
      }
    }
  }

  function renderDeviceFilters() {
    const filters = ["All", "iPhone", "Android", "Canon", "Sony", "Nikon", "Fujifilm", "Leica", "Panasonic", "OM System"];
    const wrap = $("deviceFilterPills");
    wrap.innerHTML = filters.map((f) => `<button type="button" class="pill-btn ${state.deviceFilter === f ? "is-active" : ""}" data-device-filter="${escapeHtml(f)}">${escapeHtml(f)}</button>`).join("");
    wrap.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.deviceFilter = btn.dataset.deviceFilter;
        renderDeviceFilters();
        renderDeviceGrid();
      });
    });
  }

  function shortSensorLabel(sensor) {
    if (/Full Frame/i.test(sensor)) return "Full Frame";
    if (/Micro Four Thirds/i.test(sensor)) return "MFT 2.0×";
    if (/APS-C/i.test(sensor)) return "APS-C 1.5×";
    return sensor.split(" ")[0];
  }

  function renderDeviceGrid() {
    const grid = $("deviceGrid");
    const list = state.deviceFilter === "All"
      ? Data.DEVICE_PROFILES
      : Data.DEVICE_PROFILES.filter((d) => d.filter === state.deviceFilter);
    grid.innerHTML = list.map((d) => {
      const sel = d.id === state.selectedDeviceId ? "is-selected" : "";
      return `<button type="button" class="device-card ${sel}" data-device-id="${escapeHtml(d.id)}" aria-pressed="${d.id === state.selectedDeviceId ? "true" : "false"}">
        <div class="device-row-main">
          <span class="device-name">${escapeHtml(d.displayName)}</span>
          <span class="device-make">${escapeHtml(d.filter)}</span>
        </div>
        <div class="device-specs">${escapeHtml(d.megapixels)} &middot; ${escapeHtml(shortSensorLabel(d.sensor))} &middot; ${escapeHtml(d.apertureLabel)}</div>
        <span class="device-year">${d.year}</span>
      </button>`;
    }).join("");

    grid.querySelectorAll(".device-card").forEach((card) => {
      card.addEventListener("click", () => selectDevice(card.dataset.deviceId));
    });
  }

  function selectDevice(deviceId) {
    const dev = Data.findDevice(deviceId);
    state.selectedDeviceId = dev.id;
    const lenses = Data.getLensesForDevice(dev);
    state.selectedLensId = lenses[0] ? lenses[0].id : "";
    state.selectedStyle = (dev.styleOptions && dev.styleOptions[0]) || "";
    renderDeviceGrid();
    renderLensAndStyleControls();
    regenerateMeta(true);
    markItemsNeedRebuild();
    showToast(`Profile set to ${dev.displayName}`, "success");
  }

  function renderLensAndStyleControls() {
    const dev = getSelectedDevice();
    const lenses = Data.getLensesForDevice(dev);
    const lensSel = $("lensSelect");
    lensSel.innerHTML = lenses.map((l) => `<option value="${escapeHtml(l.id)}" ${l.id === state.selectedLensId ? "selected" : ""}>${escapeHtml(l.make)} ${escapeHtml(l.model)}</option>`).join("");

    const styleWrap = $("styleSelectWrap");
    const styleSel = $("styleSelect");
    const styleLbl = $("styleSelectLabel");
    if (dev.styleTag && dev.styleOptions && dev.styleOptions.length) {
      styleWrap.style.opacity = "1";
      styleSel.disabled = false;
      styleLbl.textContent = dev.styleTag.replace(/([a-z])([A-Z])/g, "$1 $2");
      styleSel.innerHTML = dev.styleOptions.map((o) => `<option value="${escapeHtml(o)}" ${o === state.selectedStyle ? "selected" : ""}>${escapeHtml(o)}</option>`).join("");
    } else {
      styleWrap.style.opacity = "0.55";
      styleSel.disabled = true;
      styleLbl.textContent = "Color Pipeline";
      styleSel.innerHTML = `<option>${escapeHtml(dev.pipeline)}</option>`;
    }
  }

  function renderCityOptions() {
    const sel = $("citySelect");
    sel.innerHTML = Data.CITY_PRESETS.map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === state.selectedCityId ? "selected" : ""}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}, ${escapeHtml(c.country)} (${c.offset})</option>`).join("");
  }

  function markItemsNeedRebuild() {
    state.items.forEach((it) => {
      it.stale = Boolean(it.outputBuffer);
    });
  }

  function renderStrippedAccordion(entries) {
    const wrap = $("strippedAccordion");
    if (!entries.length) {
      wrap.innerHTML = `<div class="empty-state">
        <h3>Zero legacy metadata found</h3>
        <p>This binary was already clean or contained no APP/XMP/IPTC/EXIF markers.</p>
      </div>`;
      return;
    }
    const groups = {};
    entries.forEach((e) => {
      const g = e.category || "Processing";
      if (!groups[g]) groups[g] = [];
      groups[g].push(e);
    });
    wrap.innerHTML = Object.entries(groups).map(([group, rows], idx) => {
      const openCls = idx < 2 ? "is-open" : "";
      const trs = rows.map((r) => `<tr>
        <td class="meta-key-cell">
          <div class="meta-key-wrap">
            <span class="meta-key">${escapeHtml(r.field)}</span>
            <span class="tooltip-host" tabindex="0">
              <span class="tooltip-icon">?</span>
              <span class="tooltip-bubble">${escapeHtml(Data.getTooltip(r.field.replace(/^.*:/, "")))}</span>
            </span>
          </div>
        </td>
        <td class="meta-val-cell is-stripped">${escapeHtml(r.value)}</td>
        <td class="meta-actions-cell">
          <div class="meta-actions-wrap">
            <span class="badge badge-stripped">Stripped</span>
            <button type="button" class="btn-icon copy-btn" data-copy-val="${escapeHtml(r.value)}" data-copy-key="${escapeHtml(r.field)}" title="Copy value" aria-label="Copy ${escapeHtml(r.field)}">${ICON_COPY}</button>
          </div>
        </td>
      </tr>`).join("");
      return `<div class="accordion-item ${openCls}">
        <button class="accordion-trigger" type="button" aria-expanded="${idx < 2 ? "true" : "false"}">
          <span class="accordion-trigger-left">${escapeHtml(group)} <span class="badge badge-stripped">${rows.length}</span></span>
          ${ICON_CHEVRON}
        </button>
        <div class="accordion-body"><div class="accordion-inner"><div class="accordion-content">
          <table class="meta-table"><tbody>${trs}</tbody></table>
        </div></div></div>
      </div>`;
    }).join("");
    bindAccordionTriggers(wrap);
    bindCopyButtons(wrap);
  }

  function bindAccordionTriggers(rootEl) {
    rootEl.querySelectorAll(".accordion-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = btn.closest(".accordion-item");
        const isOpen = item.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      });
    });
  }

  function bindCopyButtons(rootEl) {
    rootEl.querySelectorAll(".copy-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        copyText(btn.dataset.copyVal || "", btn.dataset.copyKey || "field");
      });
    });
  }

  function renderBatchLists() {
    const isMulti = state.items.length > 1;
    $("batchIntakePanel").classList.toggle("hidden", !isMulti);
    $("batchExportWrap").classList.toggle("hidden", !isMulti);
    $("downloadBtnText").textContent = isMulti ? `Download All ${state.items.length} Images as ZIP` : "Download Processed Image";
    if (!isMulti) return;

    $("batchCountBadge").textContent = `${state.items.length} / ${MAX_BATCH} queued`;
    $("batchIntakeList").innerHTML = state.items.map((it, idx) => `<div class="batch-item">
      <img class="batch-thumb" src="${it.previewUrl}" alt="${escapeHtml(it.name)}">
      <div class="batch-meta">
        <div class="batch-name">${escapeHtml(it.name)}</div>
        <div class="batch-sub">${formatBytes(it.analysis.originalSize)} · ${it.analysis.strippedEntries.length} tags stripped</div>
      </div>
      <button type="button" class="btn btn-sm ${idx === state.activeIndex ? "btn-primary" : "btn-ghost"}" data-select-item="${idx}">${idx === state.activeIndex ? "Active" : "Inspect"}</button>
    </div>`).join("");

    $("batchIntakeList").querySelectorAll("[data-select-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeIndex = Number(btn.dataset.selectItem);
        renderStripResults();
        renderPreviewTab();
        renderExportSummary();
      });
    });

    $("batchExportList").innerHTML = state.items.map((it, idx) => `<div class="batch-item">
      <img class="batch-thumb" src="${it.thumbDataUrl || it.previewUrl}" alt="${escapeHtml(it.name)}">
      <div class="batch-meta">
        <div class="batch-name">${escapeHtml(it.outputFilename || it.name)}</div>
        <div class="batch-sub">${it.outputBlob ? `${formatBytes(it.outputBlob.size)} · Ready` : "Pending inject"}</div>
      </div>
      <button type="button" class="btn btn-sm" data-dl-item="${idx}" ${it.outputBlob ? "" : "disabled"}>Save</button>
    </div>`).join("");

    $("batchExportList").querySelectorAll("[data-dl-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = state.items[Number(btn.dataset.dlItem)];
        if (it && it.outputBlob) triggerDownload(it.outputBlob, it.outputFilename || it.name);
      });
    });
  }

  function renderStripResults() {
    const item = getActiveItem();
    if (!item) {
      $("stripResultsWrap").classList.add("hidden");
      return;
    }
    $("stripResultsWrap").classList.remove("hidden");
    const a = item.analysis;
    const stageImg = $("workflowStageImg");
    stageImg.src = item.cleanPreviewUrl;
    stageImg.alt = `Current photo: ${item.name}`;
    $("workflowStageName").textContent = item.name;
    $("workflowStageFormat").textContent = a.format.toUpperCase();
    $("workflowStageDimensions").textContent = `${a.width || "?"} × ${a.height || "?"} px · original stays on this device`;
    $("workflowStageSize").textContent = formatBytes(a.originalSize);
    const stageQueue = $("workflowStageQueue");
    if (state.items.length > 1) {
      stageQueue.classList.remove("hidden");
      stageQueue.innerHTML = state.items.map((it, idx) => `<button type="button" class="stage-queue-item ${idx === state.activeIndex ? "is-active" : ""}" data-stage-select="${idx}" aria-pressed="${idx === state.activeIndex}"><img src="${it.cleanPreviewUrl}" alt=""><span>${escapeHtml(it.name)}</span><small>${formatBytes(it.analysis.originalSize)}</small></button>`).join("");
      stageQueue.querySelectorAll("[data-stage-select]").forEach((btn) => btn.addEventListener("click", () => {
        state.activeIndex = Number(btn.dataset.stageSelect);
        renderStripResults();
        renderPreviewTab();
        renderExportSummary();
        updateFooterTelemetry();
      }));
    } else {
      stageQueue.classList.add("hidden");
      stageQueue.innerHTML = "";
    }
    animateCounter($("statStrippedCount"), a.strippedEntries.length);
    $("statOrigSize").textContent = formatBytes(a.originalSize);
    $("statOrigFormat").textContent = `${a.format.toUpperCase()} · ${a.width || "?"}×${a.height || "?"}`;
    $("statCleanSize").textContent = formatBytes(a.cleanSize);
    const saved = Math.max(0, a.originalSize - a.cleanSize);
    $("statBytesSaved").textContent = `${formatBytes(saved)} removed`;
    $("statFingerprints").textContent = String(a.fingerprints.length);
    $("strippedSegmentsSummary").textContent = `${a.segmentsRemoved.length} binary segments purged · ${a.strippedEntries.length} fields`;
    $("scanPreviewImg").src = item.previewUrl;

    const fpBanner = $("fingerprintBanner");
    if (a.fingerprints.length) {
      fpBanner.classList.remove("hidden");
      $("fingerprintChips").innerHTML = a.fingerprints.map((fp) => `<span class="fingerprint-chip">${escapeHtml(fp)}</span>`).join("");
    } else {
      fpBanner.classList.add("hidden");
    }

    renderStrippedAccordion(a.strippedEntries);
    renderBatchLists();
    updateFooterTelemetry();
  }

  function readFileAsBuffer(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(new Error(`Unable to read ${file.name}`));
      fr.readAsArrayBuffer(file);
    });
  }

  async function decodeImageElement(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Browser could not decode image pixels."));
        el.src = url;
      });
      return { img, url };
    } catch (e) {
      URL.revokeObjectURL(url);
      throw e;
    }
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    $("intakeError").classList.add("hidden");

    const allowed = state.batchMode ? files.slice(0, MAX_BATCH) : [files[0]];
    if (state.batchMode && files.length > MAX_BATCH) {
      showToast(`Batch limit is ${MAX_BATCH} images. Processing first ${MAX_BATCH}.`, "warning");
    }

    $("stripSkeleton").classList.remove("hidden");
    $("scanStage").classList.add("is-scanning");
    $("scanLine").classList.remove("hidden");
    $("scanStatusLabel").textContent = "Scanning binary segments in Web Worker...";

    const newItems = [];
    for (let i = 0; i < allowed.length; i++) {
      const file = allowed[i];
      try {
        const rawBuf = await readFileAsBuffer(file);
        const analysis = await workerClient.call({ type: "analyze", buffer: rawBuf }, [rawBuf]);

        if (analysis.format === "unknown") {
          throw new Error(`"${file.name}" is not a recognized JPEG, PNG, WEBP, or HEIC binary.`);
        }

        let mime = analysis.format === "png" ? "image/png" : analysis.format === "webp" ? "image/webp" : analysis.format === "heic" ? "image/heic" : "image/jpeg";
        const previewBlob = new Blob([analysis.cleanBytes], { type: mime });
        let decoded;
        try {
          decoded = await decodeImageElement(previewBlob);
        } catch (decErr) {
          if (analysis.format === "heic") {
            throw new Error(`Detected HEIC container (brand "${analysis.brand}"), but this browser cannot decode HEIC pixels offline without native OS support. Export the image as JPEG/PNG/WEBP on your device or open ExifForge in Safari.`);
          }
          throw decErr;
        }

        if (analysis.format === "heic") {
          const conv = await canvasConvert(decoded.img, "jpeg", 0.95, false);
          analysis.cleanBytes = conv.buffer;
          analysis.cleanSize = conv.buffer.byteLength;
          analysis.format = "jpeg";
        }

        if (!analysis.width) analysis.width = decoded.img.naturalWidth;
        if (!analysis.height) analysis.height = decoded.img.naturalHeight;

        const origPreviewUrl = URL.createObjectURL(file);
        newItems.push({
          id: `${Date.now()}_${i}`,
          name: file.name,
          origFormat: analysis.format,
          analysis,
          previewUrl: origPreviewUrl,
          cleanPreviewUrl: decoded.url,
          imgEl: decoded.img,
          outputBuffer: null,
          outputBlob: null,
          outputUrl: null,
          outputFormat: state.exportFormat,
          outputFilename: "",
          thumbDataUrl: "",
          makerNoteHeader: "",
          makerNoteLength: 0,
          byteOrder: "II",
          stale: false
        });
      } catch (err) {
        $("intakeError").classList.remove("hidden");
        $("intakeErrorText").textContent = err.message || "Failed to parse image file.";
        showToast(err.message || "Image load failed", "error");
      }
    }

    $("stripSkeleton").classList.add("hidden");

    if (newItems.length) {
      document.body.classList.add("has-photo");
      if (!state.batchMode) {
        revokeItemUrls(state.items);
        state.items = newItems;
        state.activeIndex = 0;
      } else {
        state.items = state.items.concat(newItems).slice(0, MAX_BATCH);
        state.activeIndex = state.items.length - newItems.length;
      }
      state.exportFormat = getActiveItem().origFormat === "png" ? "png" : getActiveItem().origFormat === "webp" ? "webp" : "jpeg";
      syncFormatButtons();
      regenerateMeta(true);
      renderStripResults();
      setTimeout(() => {
        $("scanStage").classList.remove("is-scanning");
        $("scanLine").classList.add("hidden");
        $("scanStatusLabel").textContent = "Clean binary reconstructed · zero legacy tags";
      }, 650);
      const active = getActiveItem();
      showToast(`Stripped ${active.analysis.strippedEntries.length} metadata fields from ${newItems.length > 1 ? `${newItems.length} images` : active.name}`, "success");
    } else {
      $("scanStage").classList.remove("is-scanning");
      $("scanLine").classList.add("hidden");
    }
  }

  function revokeItemUrls(list) {
    list.forEach((it) => {
      if (it.previewUrl && it.previewUrl.startsWith("blob:")) URL.revokeObjectURL(it.previewUrl);
      if (it.cleanPreviewUrl && it.cleanPreviewUrl.startsWith("blob:")) URL.revokeObjectURL(it.cleanPreviewUrl);
      if (it.outputUrl && it.outputUrl.startsWith("blob:")) URL.revokeObjectURL(it.outputUrl);
    });
  }

  function canvasConvert(imgEl, format, quality, microCrop) {
    return new Promise((resolve, reject) => {
      const w = imgEl.naturalWidth || imgEl.width;
      const h = imgEl.naturalHeight || imgEl.height;
      const trimX = microCrop && w > 8 ? 1 : 0;
      const trimY = microCrop && h > 8 ? 1 : 0;
      const outW = Math.max(1, w - trimX * 2);
      const outH = Math.max(1, h - trimY * 2);
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(imgEl, trimX, trimY, outW, outH, 0, 0, outW, outH);
      const mime = format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error("Canvas encoding failed"));
        blob.arrayBuffer().then((buffer) => resolve({ buffer, width: outW, height: outH })).catch(reject);
      }, mime, quality);
    });
  }

  async function generateThumbnail(imgEl) {
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 120;
    const ctx = canvas.getContext("2d");
    const sw = imgEl.naturalWidth || imgEl.width;
    const sh = imgEl.naturalHeight || imgEl.height;
    const targetRatio = 160 / 120;
    const srcRatio = sw / sh;
    let sx = 0, sy = 0, cw = sw, ch = sh;
    if (srcRatio > targetRatio) {
      cw = sh * targetRatio;
      sx = (sw - cw) / 2;
    } else {
      ch = sw / targetRatio;
      sy = (sh - ch) / 2;
    }
    ctx.drawImage(imgEl, sx, sy, cw, ch, 0, 0, 160, 120);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.72));
    const buffer = await blob.arrayBuffer();
    return { buffer, dataUrl };
  }

  function setProgress(pct, label) {
    $("injectProgressCard").classList.remove("hidden");
    $("injectProgressPct").textContent = `${Math.round(pct)}%`;
    $("injectProgressStage").textContent = label;
    $("injectProgressFill").style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }

  async function runInjectionPipeline(opts) {
    const stayOnTab = Boolean(opts && opts.stayOnTab);
    if (!state.items.length) {
      showToast("Upload a photo or click Load Demo first", "warning");
      switchTab("strip");
      return false;
    }
    if (!state.currentMeta) regenerateMeta(true);

    const btn = $("btnRunInject");
    btn.disabled = true;
    const dev = getSelectedDevice();
    const lens = getSelectedLens();
    const city = getSelectedCity();

    try {
      const stages = [
        [14, "Verifying stripped binary container..."],
        [32, `Generating ${dev.makerNote.brand} MakerNote (${dev.makerNote.length} bytes)...`],
        [52, "Computing UTC GPS coordinates & timezone rollover..."],
        [72, "Rendering fresh 160×120 embedded EXIF thumbnail..."],
        [88, "Assembling sorted TIFF IFDs & rebuilding binary..."],
        [100, "Running Exposure Triangle physics check..."]
      ];

      for (let i = 0; i < state.items.length; i++) {
        const item = state.items[i];
        setProgress(stages[0][0], `[${i + 1}/${state.items.length}] ${stages[0][1]}`);
        const itemMeta = JSON.parse(JSON.stringify(state.currentMeta));
        if (i > 0 || state.forensicMode) {
          const sub = String(Math.floor(Math.random() * 980) + 10).padStart(3, "0");
          itemMeta.SubSecTimeOriginal = sub;
          itemMeta.SubSecTimeDigitized = sub;
          itemMeta.SubSecTime = sub;
        }
        if (i > 0) {
          const jitterLat = Number((Number(itemMeta._lat) + (Math.random() - 0.5) * 0.008).toFixed(6));
          const jitterLon = Number((Number(itemMeta._lon) + (Math.random() - 0.5) * 0.008).toFixed(6));
          itemMeta._lat = jitterLat;
          itemMeta._lon = jitterLon;
          itemMeta.GPSLatitude = Gen.formatDms(jitterLat, "N", "S");
          itemMeta.GPSLongitude = Gen.formatDms(jitterLon, "E", "W");
        }

        if (state.finishMode) {
          const sub = String(Math.floor(Math.random() * 899999) + 100000);
          itemMeta.SubSecTimeOriginal = sub;
          itemMeta.SubSecTimeDigitized = sub;
          itemMeta.SubSecTime = sub;
        }
        setProgress(stages[1][0], `[${i + 1}/${state.items.length}] ${stages[1][1]}`);
        const needReencode = state.finishMode || state.forensicMode || item.origFormat !== state.exportFormat || (state.exportFormat === "jpeg" && state.exportQuality !== 95);
        let srcBuffer;
        let usedCrop = false;
        let finishStats = null;
        let iccBuffer = null;

        if (state.finishMode && Finish) {
          setProgress(34, `[${i + 1}/${state.items.length}] Harmonizing noise, falloff & single-pass encode...`);
          usedCrop = state.forensicMode;
          const finishOut = await Finish.renderFinish(item.imgEl, {
            autoHarmonize: state.finishAuto,
            vignetteStrength: state.finishVignette / 100,
            quality: state.exportFormat === "jpeg" ? 0.92 : state.exportQuality / 100,
            cropOnePx: usedCrop,
            format: state.exportFormat
          });
          srcBuffer = finishOut.buffer;
          finishStats = finishOut;
          if (state.finishEmbedIcc && state.exportFormat === "jpeg") {
            const icc = Finish.getSrgbIccBytes();
            if (icc && icc.length) iccBuffer = icc.slice().buffer;
          }
          $("finishRatioText").textContent = `Center/Edge ratio: ${finishOut.beforeRatio.toFixed(2)} → ${finishOut.afterRatio.toFixed(2)} (sigma=${finishOut.bestSigma}, grain=${finishOut.bestGrain})`;
        } else if (needReencode) {
          const q = state.forensicMode && state.exportFormat === "jpeg" ? 0.94 : state.exportQuality / 100;
          usedCrop = state.forensicMode;
          const conv = await canvasConvert(item.imgEl, state.exportFormat, q, usedCrop);
          srcBuffer = conv.buffer;
        } else {
          srcBuffer = item.analysis.cleanBytes instanceof ArrayBuffer
            ? item.analysis.cleanBytes.slice(0)
            : new Uint8Array(item.analysis.cleanBytes).slice().buffer;
        }

        setProgress(stages[3][0], `[${i + 1}/${state.items.length}] ${stages[3][1]}`);
        const thumb = await generateThumbnail(item.imgEl);

        setProgress(stages[4][0], `[${i + 1}/${state.items.length}] ${stages[4][1]}`);
        const transferables = [srcBuffer, thumb.buffer];
        if (iccBuffer) transferables.push(iccBuffer);
        const res = await workerClient.call({
          type: "inject",
          targetFormat: state.exportFormat,
          sourceBuffer: srcBuffer,
          thumbnailBuffer: thumb.buffer,
          iccProfileBuffer: iccBuffer,
          meta: itemMeta
        }, transferables);

        if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
        const outMime = state.exportFormat === "png" ? "image/png" : state.exportFormat === "webp" ? "image/webp" : "image/jpeg";
        const outBlob = new Blob([res.outputBuffer], { type: outMime });
        const suggested = i === 0 && state.items.length === 1
          ? normalizeFilename(state.exportFilename, state.exportFormat)
          : Gen.suggestFilename(dev, state.exportFormat, itemMeta.DateTimeOriginal, itemMeta.ColorSpace);

        item.outputBuffer = res.outputBuffer;
        item.tiffBuffer = res.tiffBuffer;
        item.outputBlob = outBlob;
        item.outputUrl = URL.createObjectURL(outBlob);
        item.outputFormat = state.exportFormat;
        item.outputFilename = suggested;
        item.thumbDataUrl = thumb.dataUrl;
        item.makerNoteHeader = res.makerNoteHeader;
        item.makerNoteLength = res.makerNoteLength;
        item.byteOrder = res.byteOrder;
        item.usedReencode = needReencode;
        item.usedCrop = usedCrop;
        item.usedFinish = Boolean(finishStats);
        item.finishStats = finishStats;
        item.iccEmbedded = Boolean(iccBuffer);
        item.stale = false;
        item.appliedMeta = itemMeta;
        item.appliedDevice = dev.displayName;
        item.appliedCity = city.name;
        item.appliedLens = lens ? lens.model : "";

        pushHistoryItem(item, itemMeta);
      }

      setProgress(stages[5][0], "Binary rebuilt & physics check complete");
      runValidation();
      renderPreviewTab();
      renderExportSummary();
      renderBatchLists();
      updateFooterTelemetry();
      if (stayOnTab) {
        $("injectProgressCard").classList.add("hidden");
        return true;
      }
      showToast(
        state.validation && !state.validation.allPass
          ? `Injected ${dev.displayName} metadata with ${state.validation.warningCount} physics warning(s)`
          : `Injected ${dev.displayName} metadata into ${state.items.length} image(s)`,
        state.validation && !state.validation.allPass ? "warning" : "success"
      );
      setTimeout(() => {
        $("injectProgressCard").classList.add("hidden");
        switchTab("preview");
      }, 420);
      return true;
    } catch (err) {
      showToast(err.message || "Injection failed", "error");
      $("injectProgressCard").classList.add("hidden");
      return false;
    } finally {
      btn.disabled = false;
    }
  }

  function normalizeFilename(name, format) {
    const ext = format === "png" ? "png" : format === "webp" ? "webp" : "jpg";
    const clean = String(name || "IMG_0001").trim().replace(/[<>:"/\\|?*]+/g, "_").replace(/\.(jpe?g|png|webp|heic)$/i, "");
    return `${clean || "IMG_0001"}.${ext}`;
  }

  function pushHistoryItem(item, meta) {
    const entryId = `h_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    state.sessionBlobs.set(entryId, { blob: item.outputBlob, filename: item.outputFilename });
    state.history.unshift({
      id: entryId,
      name: item.outputFilename,
      device: getSelectedDevice().displayName,
      deviceId: state.selectedDeviceId,
      cityId: state.selectedCityId,
      thumb: item.thumbDataUrl,
      sizeBefore: item.analysis.originalSize,
      sizeAfter: item.outputBlob.size,
      strippedCount: item.analysis.strippedEntries.length,
      injectedCount: Gen.metadataToRows(meta, Engine.categorizeField).length,
      ts: Date.now()
    });
    state.history = state.history.slice(0, MAX_HISTORY);
    saveHistory();
    renderHistoryStrip();
  }

  function renderHistoryStrip() {
    const wrap = $("historyScroll");
    $("historyCountBadge").textContent = `${state.history.length} / ${MAX_HISTORY}`;
    if (!state.history.length) {
      wrap.innerHTML = `<div class="text-muted" style="font-size:12px;padding:12px 4px;">Processed photos will appear here for instant one-click re-download.</div>`;
      return;
    }
    wrap.innerHTML = state.history.map((h) => {
      const hasBlob = state.sessionBlobs.has(h.id);
      return `<button type="button" class="history-card" data-history-id="${escapeHtml(h.id)}" title="${hasBlob ? "Click to re-download" : "Click to reload device profile"}">
        <img src="${h.thumb}" alt="${escapeHtml(h.name)}">
        <div class="history-name">${escapeHtml(h.name)}</div>
        <div class="history-device">${escapeHtml(h.device)}</div>
        <div class="history-foot">
          <span>${formatBytes(h.sizeAfter)}</span>
          <span class="badge ${hasBlob ? "badge-injected" : "badge-original"}">${hasBlob ? "save" : "profile"}</span>
        </div>
      </button>`;
    }).join("");

    wrap.querySelectorAll(".history-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.historyId;
        const stored = state.sessionBlobs.get(id);
        if (stored) {
          triggerDownload(stored.blob, stored.filename);
          showToast(`Re-downloading ${stored.filename}`, "success");
          return;
        }
        const entry = state.history.find((x) => x.id === id);
        if (entry) {
          state.selectedCityId = entry.cityId || state.selectedCityId;
          renderCityOptions();
          selectDevice(entry.deviceId || state.selectedDeviceId);
        }
      });
    });
  }

  function renderPreviewTab() {
    const item = getActiveItem();
    const hasItem = Boolean(item);
    $("compareEmpty").classList.toggle("hidden", hasItem);
    $("compareHudLeft").classList.toggle("hidden", !hasItem);
    $("compareHudRight").classList.toggle("hidden", !hasItem);
    $("compareDivider").classList.toggle("hidden", !hasItem);

    if (hasItem) {
      $("compareBeforeImg").src = item.previewUrl;
      $("compareAfterImg").src = item.outputUrl || item.cleanPreviewUrl;
      $("compareHudLeftLine").textContent = `${formatBytes(item.analysis.originalSize)} · ${item.analysis.strippedEntries.length} tags`;
      const outSize = item.outputBlob ? item.outputBlob.size : item.analysis.cleanSize;
      const injCount = state.currentMeta ? Gen.metadataToRows(state.currentMeta, Engine.categorizeField).length : 0;
      $("compareHudRightLine").textContent = `${formatBytes(outSize)} · ${injCount} tags · ${getSelectedDevice().displayName}`;
      $("compareCropBadge").textContent = item.usedCrop ? "Forensic ±1px Micro-Crop" : (item.outputBlob ? "Pure Rebuilt Output" : "Cleaned Pixels");
      applySplit(state.splitPct);

      if (item.thumbDataUrl) {
        $("thumbPreviewImg").src = item.thumbDataUrl;
        $("thumbMetaText").textContent = `Embedded in IFD1 · ${item.outputFormat.toUpperCase()} · ${item.byteOrder}`;
      } else {
        $("thumbPreviewImg").src = item.cleanPreviewUrl;
        $("thumbMetaText").textContent = "Run Inject to embed fresh 160×120 thumb";
      }

      if (item.tiffBuffer) {
        const parsed = Engine.parseTiffBlock(new Uint8Array(item.tiffBuffer), 0, item.tiffBuffer.byteLength);
        const mn = parsed.raw.MakerNote;
        $("makerNoteBadge").textContent = `${item.byteOrder} · ${item.makerNoteLength} B`;
        $("makerNoteHex").textContent = mn instanceof Uint8Array
          ? Engine.hexPreview(mn, 80)
          : Engine.hexPreview(new Uint8Array(item.tiffBuffer), 80);
      } else {
        $("makerNoteBadge").textContent = `${getSelectedDevice().byteOrder} · pending`;
        $("makerNoteHex").textContent = "0000  -- -- -- -- -- -- -- --  -- -- -- -- -- -- -- --  Click Inject to build TIFF";
      }
    }

    renderPreviewMetadataTable();
  }

  function renderPreviewMetadataTable() {
    const wrap = $("previewMetaAccordions");
    const item = getActiveItem();
    const injectedRows = state.currentMeta ? Gen.metadataToRows(state.currentMeta, Engine.categorizeField) : [];
    const strippedRows = item ? item.analysis.strippedEntries.map((s) => ({
      category: s.category || "Processing",
      field: s.field,
      value: s.value,
      status: "stripped"
    })) : [];

    let combined = [];
    if (state.metaFilter === "all") combined = [...injectedRows, ...strippedRows];
    else if (state.metaFilter === "injected") combined = injectedRows;
    else combined = strippedRows;

    const q = state.metaSearch.trim().toLowerCase();
    if (q) {
      combined = combined.filter((r) =>
        r.field.toLowerCase().includes(q) ||
        String(r.value).toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    }

    if (!combined.length) {
      wrap.innerHTML = `<div class="empty-state"><h3>No matching metadata fields</h3><p>Try clearing the search query or switching the status filter.</p></div>`;
      return;
    }

    const order = ["Device", "Exposure", "Focus", "GPS", "Timestamps", "Processing", "Sensor", "Geometry"];
    const groups = {};
    combined.forEach((r) => {
      if (!groups[r.category]) groups[r.category] = [];
      groups[r.category].push(r);
    });

    wrap.innerHTML = order.filter((g) => groups[g] && groups[g].length).map((group) => {
      const rows = groups[group];
      const trs = rows.map((r) => {
        const isEditing = state.editingField === r.field && r.status !== "stripped";
        const valClass = r.status === "stripped" ? "is-stripped" : r.status === "modified" ? "is-modified" : "is-injected";
        const badgeClass = r.status === "stripped" ? "badge-stripped" : r.status === "modified" ? "badge-modified" : "badge-injected";
        const badgeLabel = r.status === "stripped" ? "Stripped" : r.status === "modified" ? "Modified" : "Injected";

        const valHtml = isEditing
          ? `<div class="row-inline" style="flex-wrap:nowrap;">
              <input class="inline-edit-input" data-edit-input="${escapeHtml(r.field)}" value="${escapeHtml(r.value)}">
              <button type="button" class="btn-icon save-edit-btn" data-save-field="${escapeHtml(r.field)}" title="Save">${ICON_CHECK}</button>
              <button type="button" class="btn-icon cancel-edit-btn" title="Cancel">${ICON_X}</button>
            </div>`
          : escapeHtml(r.value);

        const editBtn = r.status !== "stripped"
          ? `<button type="button" class="btn-icon edit-btn" data-edit-field="${escapeHtml(r.field)}" title="Edit value inline" aria-label="Edit ${escapeHtml(r.field)}">${ICON_EDIT}</button>`
          : "";

        return `<tr>
          <td class="meta-key-cell">
            <div class="meta-key-wrap">
              <span class="meta-key">${escapeHtml(r.field)}</span>
              <span class="tooltip-host" tabindex="0">
                <span class="tooltip-icon">?</span>
                <span class="tooltip-bubble">${escapeHtml(Data.getTooltip(r.field.replace(/^.*:/, "")))}</span>
              </span>
            </div>
          </td>
          <td class="meta-val-cell ${valClass}">${valHtml}</td>
          <td class="meta-actions-cell">
            <div class="meta-actions-wrap">
              <span class="badge ${badgeClass}">${badgeLabel}</span>
              ${editBtn}
              <button type="button" class="btn-icon copy-btn" data-copy-val="${escapeHtml(r.value)}" data-copy-key="${escapeHtml(r.field)}" title="Copy value" aria-label="Copy ${escapeHtml(r.field)}">${ICON_COPY}</button>
            </div>
          </td>
        </tr>`;
      }).join("");

      const defaultOpen = state.accordionsExpanded || Boolean(q) || group === "Device" || group === "Exposure";
      return `<div class="accordion-item ${defaultOpen ? "is-open" : ""}">
        <button class="accordion-trigger" type="button" aria-expanded="${defaultOpen ? "true" : "false"}">
          <span class="accordion-trigger-left">${escapeHtml(group)} <span class="badge badge-original">${rows.length}</span></span>
          ${ICON_CHEVRON}
        </button>
        <div class="accordion-body"><div class="accordion-inner"><div class="accordion-content">
          <table class="meta-table"><tbody>${trs}</tbody></table>
        </div></div></div>
      </div>`;
    }).join("");

    bindAccordionTriggers(wrap);
    bindCopyButtons(wrap);

    wrap.querySelectorAll(".edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.editingField = btn.dataset.editField;
        renderPreviewMetadataTable();
        const inp = wrap.querySelector(`[data-edit-input="${CSS.escape(state.editingField)}"]`);
        if (inp) { inp.focus(); inp.select(); }
      });
    });

    wrap.querySelectorAll(".cancel-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.editingField = null;
        renderPreviewMetadataTable();
      });
    });

    const commitEdit = (field, newVal) => {
      if (!state.currentMeta) return;
      state.currentMeta[field] = newVal;
      if (!state.currentMeta._modifiedFields.includes(field)) {
        state.currentMeta._modifiedFields.push(field);
      }
      if (field === "DateTimeOriginal" || field === "OffsetTimeOriginal") {
        const utc = Gen.localExifToUtc(state.currentMeta.DateTimeOriginal, state.currentMeta.OffsetTimeOriginal);
        state.currentMeta.GPSTimeStamp = utc.gpsTime;
        state.currentMeta.GPSDateStamp = utc.gpsDate;
      }
      state.editingField = null;
      markItemsNeedRebuild();
      runValidation();
      renderPreviewMetadataTable();
      showToast(`Updated ${field} (re-run Inject to write to binary)`, "warning");
    };

    wrap.querySelectorAll(".save-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const field = btn.dataset.saveField;
        const inp = wrap.querySelector(`[data-edit-input="${CSS.escape(field)}"]`);
        if (inp) commitEdit(field, inp.value.trim());
      });
    });

    wrap.querySelectorAll(".inline-edit-input").forEach((inp) => {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          commitEdit(inp.dataset.editInput, inp.value.trim());
        } else if (e.key === "Escape") {
          state.editingField = null;
          renderPreviewMetadataTable();
        }
      });
    });
  }

  function applySplit(pct) {
    state.splitPct = Math.max(0, Math.min(100, pct));
    $("compareAfterLayer").style.clipPath = `inset(0 0 0 ${state.splitPct}%)`;
    $("compareDivider").style.left = `${state.splitPct}%`;
    $("compareHandle").setAttribute("aria-valuenow", String(Math.round(state.splitPct)));
  }

  function setupSplitSlider() {
    const vp = $("compareViewport");
    const handle = $("compareHandle");
    let dragging = false;

    const updateFromClientX = (clientX) => {
      const rect = vp.getBoundingClientRect();
      if (!rect.width) return;
      applySplit(((clientX - rect.left) / rect.width) * 100);
    };

    vp.addEventListener("pointerdown", (e) => {
      if (!getActiveItem()) return;
      dragging = true;
      updateFromClientX(e.clientX);
    });
    window.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      updateFromClientX(e.clientX);
    });
    window.addEventListener("pointerup", () => { dragging = false; });

    handle.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); applySplit(state.splitPct - 4); }
      if (e.key === "ArrowRight") { e.preventDefault(); applySplit(state.splitPct + 4); }
    });
  }

  function renderManualOverrideForm() {
    const wrap = $("manualOverrideAccordions");
    const m = state.currentMeta;
    if (!m) return;
    const dev = getSelectedDevice();
    const lens = getSelectedLens();
    const apertureChoices = Gen.APERTURE_STOPS.filter((a) => a >= lens.minF - 0.01 && a <= lens.maxF + 0.01);
    if (!apertureChoices.length) apertureChoices.push(lens.minF);
    const isoChoices = Gen.ISO_STOPS.filter((i) => i >= dev.isoRange[0] && i <= dev.isoRange[1]);
    const isoIdx = Math.max(0, isoChoices.indexOf(Number(m.ISOSpeedRatings)));
    const biasNum = parseFloat(m.ExposureBiasValue) || 0;
    const kelvinNum = parseInt(m.ColorTemperature, 10) || 5500;
    const dtVal = String(m.DateTimeOriginal || "2025:06:15 14:20:00").replace(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}).*$/, "$1-$2-$3T$4:$5");

    const sections = [
      {
        title: "Exposure Triangle",
        html: `<div class="override-grid">
          <div class="floating-field">
            <select class="floating-select is-mono" data-ov="FNumber">${apertureChoices.map((a) => `<option value="${a}" ${Number(m.FNumber) === a ? "selected" : ""}>f/${a}</option>`).join("")}</select>
            <label class="floating-label">Aperture (FNumber)</label>
          </div>
          <div class="floating-field">
            <input class="floating-input is-mono" data-ov="ExposureTime" value="${escapeHtml(m.ExposureTime)}">
            <label class="floating-label">Shutter Speed</label>
          </div>
          <div class="range-wrap">
            <div class="range-header"><span class="range-label">ISO Sensitivity</span><span id="ovIsoVal" class="range-value">ISO ${escapeHtml(m.ISOSpeedRatings)}</span></div>
            <input id="ovIsoSlider" class="styled-range" type="range" min="0" max="${Math.max(0, isoChoices.length - 1)}" value="${isoIdx}">
          </div>
          <div class="range-wrap">
            <div class="range-header"><span class="range-label">Exposure Bias</span><span id="ovBiasVal" class="range-value">${escapeHtml(m.ExposureBiasValue)} EV</span></div>
            <input id="ovBiasSlider" class="styled-range" type="range" min="-2" max="2" step="0.33" value="${biasNum}">
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="MeteringMode">${["Multi-segment", "Center-weighted", "Spot"].map((x) => `<option ${m.MeteringMode === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">Metering Mode</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="ExposureProgram">${["Manual", "Aperture Priority", "Shutter Priority", "Program AE"].map((x) => `<option ${m.ExposureProgram === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">Exposure Program</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="SceneCaptureType">${["Standard", "Landscape", "Portrait", "Night"].map((x) => `<option ${m.SceneCaptureType === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">Scene Type</label>
          </div>
        </div>`
      },
      {
        title: "Focus & Processing",
        html: `<div class="override-grid">
          <div class="floating-field">
            <input class="floating-input is-mono" type="number" step="0.1" data-ov="FocalLength" value="${escapeHtml(m.FocalLength)}">
            <label class="floating-label">Focal Length (mm)</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="FocusMode">${["Single AF", "Continuous AF", "Manual"].map((x) => `<option ${m.FocusMode === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">Focus Mode</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="AFPoint">${["Eye-AF", "Face Detection", "Center", "Zone AF", "Auto Touch AF", "Rangefinder"].map((x) => `<option ${m.AFPoint === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">AF Point</label>
          </div>
          <div class="range-wrap">
            <div class="range-header"><span class="range-label">Color Temperature</span><span id="ovKelvinVal" class="range-value">${kelvinNum} K</span></div>
            <input id="ovKelvinSlider" class="styled-range" type="range" min="3200" max="6500" step="100" value="${kelvinNum}">
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="WhiteBalance">${["Auto", "Manual"].map((x) => `<option ${m.WhiteBalance === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">White Balance</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="ColorSpace">${["sRGB", "AdobeRGB"].map((x) => `<option ${m.ColorSpace === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">Color Space</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="Flash">${["No Flash, Compulsory", "No Flash", "Auto, Did not fire", "Auto, Fired", "Fired"].map((x) => `<option ${m.Flash === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">Flash</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="LightSource">${["Daylight", "Fine Weather", "Cloudy", "Shade", "Fluorescent", "Tungsten", "Flash"].map((x) => `<option ${m.LightSource === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">Light Source</label>
          </div>
        </div>`
      },
      {
        title: "Timestamps, Device & Geometry",
        html: `<div class="override-grid">
          <div class="floating-field">
            <input id="ovDatePicker" class="floating-input is-mono" type="datetime-local" value="${dtVal}">
            <label class="floating-label">Capture Date &amp; Time</label>
          </div>
          <div class="floating-field">
            <input class="floating-input is-mono" data-ov="OffsetTimeOriginal" value="${escapeHtml(m.OffsetTimeOriginal)}">
            <label class="floating-label">UTC Offset (+HH:MM)</label>
          </div>
          <div class="floating-field">
            <input class="floating-input is-mono" data-ov="Software" value="${escapeHtml(m.Software)}">
            <label class="floating-label">Software / Firmware</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="Orientation"><option value="1" ${String(m.Orientation) === "1" ? "selected" : ""}>1 (Normal)</option><option value="6" ${String(m.Orientation) === "6" ? "selected" : ""}>6 (Rotate 90° CW)</option></select>
            <label class="floating-label">Orientation</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="Contrast">${["Soft", "Normal", "Hard"].map((x) => `<option ${m.Contrast === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">Contrast</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="Saturation">${["Low", "Normal", "High"].map((x) => `<option ${m.Saturation === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">Saturation</label>
          </div>
          <div class="floating-field">
            <select class="floating-select" data-ov="Sharpness">${["Soft", "Normal", "Hard"].map((x) => `<option ${m.Sharpness === x ? "selected" : ""}>${x}</option>`).join("")}</select>
            <label class="floating-label">Sharpness</label>
          </div>
          <div class="floating-field">
            <input class="floating-input is-mono" data-ov="GPSAltitude" value="${escapeHtml(m.GPSAltitude)}">
            <label class="floating-label">GPS Altitude</label>
          </div>
        </div>`
      }
    ];

    wrap.innerHTML = sections.map((s, idx) => `<div class="accordion-item ${idx === 0 ? "is-open" : ""}">
      <button class="accordion-trigger" type="button" aria-expanded="${idx === 0 ? "true" : "false"}">
        <span>${escapeHtml(s.title)}</span>${ICON_CHEVRON}
      </button>
      <div class="accordion-body"><div class="accordion-inner"><div class="accordion-content" style="padding-top:12px;">${s.html}</div></div></div>
    </div>`).join("");

    bindAccordionTriggers(wrap);

    const markMod = (k) => {
      if (!m._modifiedFields.includes(k)) m._modifiedFields.push(k);
      markItemsNeedRebuild();
      runValidation();
    };

    wrap.querySelectorAll("[data-ov]").forEach((el) => {
      el.addEventListener("change", () => {
        const key = el.dataset.ov;
        m[key] = el.value;
        if (key === "FocalLength") {
          m.FocalLengthIn35mmFilm = String(Math.round((parseFloat(el.value) || lens.minFocal) * dev.cropFactor));
        }
        if (key === "ColorSpace") {
          m.InteroperabilityIndex = el.value === "AdobeRGB" ? "R03" : "R98";
        }
        if (key === "OffsetTimeOriginal") {
          m.OffsetTimeDigitized = el.value;
          m.OffsetTime = el.value;
          const utc = Gen.localExifToUtc(m.DateTimeOriginal, el.value);
          m.GPSTimeStamp = utc.gpsTime;
          m.GPSDateStamp = utc.gpsDate;
          syncLocationInputs();
        }
        markMod(key);
      });
    });

    const isoSlider = $("ovIsoSlider");
    if (isoSlider) {
      isoSlider.addEventListener("input", () => {
        const v = isoChoices[Number(isoSlider.value)] || 100;
        m.ISOSpeedRatings = String(v);
        m.RecommendedExposureIndex = String(v);
        $("ovIsoVal").textContent = `ISO ${v}`;
        markMod("ISOSpeedRatings");
      });
    }

    const biasSlider = $("ovBiasSlider");
    if (biasSlider) {
      biasSlider.addEventListener("input", () => {
        const v = Number(biasSlider.value);
        m.ExposureBiasValue = `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
        $("ovBiasVal").textContent = `${m.ExposureBiasValue} EV`;
        markMod("ExposureBiasValue");
      });
    }

    const kelvinSlider = $("ovKelvinSlider");
    if (kelvinSlider) {
      kelvinSlider.addEventListener("input", () => {
        const v = Number(kelvinSlider.value);
        m.ColorTemperature = `${v} K`;
        $("ovKelvinVal").textContent = `${v} K`;
        markMod("ColorTemperature");
      });
    }

    const datePicker = $("ovDatePicker");
    if (datePicker) {
      datePicker.addEventListener("change", () => {
        if (!datePicker.value) return;
        const formatted = datePicker.value.replace(/-/g, ":").replace("T", " ") + ":15";
        m.DateTimeOriginal = formatted;
        m.DateTimeDigitized = formatted;
        m.DateTime = formatted;
        const utc = Gen.localExifToUtc(formatted, m.OffsetTimeOriginal);
        m.GPSTimeStamp = utc.gpsTime;
        m.GPSDateStamp = utc.gpsDate;
        markMod("DateTimeOriginal");
      });
    }
  }

  function renderPresets() {
    const list = $("presetList");
    if (!state.presets.length) {
      list.innerHTML = `<div class="text-dim" style="font-size:11px;">No saved presets yet.</div>`;
      return;
    }
    list.innerHTML = state.presets.map((p, idx) => `<div class="preset-row">
      <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;">${escapeHtml(p.name)}</span>
      <div class="row-inline" style="gap:4px;flex-wrap:nowrap;">
        <button type="button" class="btn btn-sm" style="padding:3px 8px;font-size:11px;" data-load-preset="${idx}">Load</button>
        <button type="button" class="btn-icon" data-del-preset="${idx}" aria-label="Delete preset">${ICON_X}</button>
      </div>
    </div>`).join("");

    list.querySelectorAll("[data-load-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = state.presets[Number(btn.dataset.loadPreset)];
        if (!p) return;
        state.selectedDeviceId = p.deviceId;
        state.selectedLensId = p.lensId;
        state.selectedCityId = p.cityId;
        state.selectedStyle = p.style || "";
        state.forensicMode = Boolean(p.forensicMode);
        $("forensicToggle").checked = state.forensicMode;
        state.customCoords = p.coords || null;
        renderCityOptions();
        renderDeviceGrid();
        renderLensAndStyleControls();
        regenerateMeta(Boolean(p.coords));
        showToast(`Loaded preset "${p.name}"`, "success");
      });
    });

    list.querySelectorAll("[data-del-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.presets.splice(Number(btn.dataset.delPreset), 1);
        savePresets();
        renderPresets();
      });
    });
  }

  function syncFormatButtons() {
    document.querySelectorAll("#exportFormatSeg .seg-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.format === state.exportFormat);
    });
    const isJpeg = state.exportFormat === "jpeg";
    $("qualityWrap").style.opacity = isJpeg ? "1" : "0.45";
    $("qualitySlider").disabled = !isJpeg;
    updateRebuildHint();
  }

  function updateRebuildHint() {
    const item = getActiveItem();
    const isLossless = item && item.origFormat === "jpeg" && state.exportFormat === "jpeg" && !state.forensicMode && !state.finishMode && state.exportQuality === 95;
    $("rebuildModeHint").textContent = state.finishMode
      ? `Photo Finish Q92${state.finishEmbedIcc ? " + sRGB ICC" : ""}`
      : isLossless
        ? "Binary Rebuild (Lossless)"
        : state.forensicMode
          ? "Forensic Q94 + ±1px Crop"
          : `Canvas Re-encode (${state.exportFormat.toUpperCase()})`;
  }

  function renderExportSummary() {
    const item = getActiveItem();
    const dev = getSelectedDevice();
    $("sumDevice").textContent = dev.displayName;
    updateRebuildHint();

    const ready = item && Boolean(item.outputBlob);
    $("btnDownloadExport").disabled = !ready;
    $("btnCopyImage").disabled = !ready;

    if (!item) {
      $("sumPipeline").textContent = "Awaiting image";
      $("sumEstSize").textContent = "—";
      $("sumSizeDelta").textContent = "—";
      $("sumMetaDelta").textContent = "—";
      $("sumByteOrder").textContent = dev.byteOrder;
      $("sumMakerNote").textContent = `${dev.makerNote.brand} (${dev.makerNote.length} B)`;
      $("sumThumb").textContent = "160 × 120 JPEG";
      $("sumIcc").textContent = state.finishMode && state.finishEmbedIcc ? "sRGB IEC61966-2.1" : "None";
      $("sumNoiseRatio").textContent = "—";
      $("sumPhysics").textContent = state.validation ? (state.validation.allPass ? "Pass" : "Warn") : "—";
      return;
    }

    const qFactor = state.exportFormat === "png" ? 2.1 : state.exportFormat === "webp" ? 0.72 : (0.55 + (state.exportQuality / 100) * 0.55);
    const estSize = ready && item.outputFormat === state.exportFormat && !item.stale
      ? item.outputBlob.size
      : Math.round(item.analysis.cleanSize * qFactor + 12000);
    const afterCount = state.currentMeta ? Gen.metadataToRows(state.currentMeta, Engine.categorizeField).length : 0;

    $("sumPipeline").textContent = ready
      ? (item.usedFinish ? "Photo Finish Q92" : item.usedReencode ? (item.usedCrop ? "Forensic Re-encode" : "Canvas Re-encode") : "Lossless Binary")
      : "Pending Inject";
    $("sumEstSize").textContent = formatBytes(estSize);
    $("sumSizeDelta").textContent = `${formatBytes(item.analysis.originalSize)} → ${formatBytes(estSize)}`;
    $("sumMetaDelta").textContent = `${item.analysis.strippedEntries.length} stripped → ${afterCount} injected`;
    $("sumByteOrder").textContent = `${item.byteOrder || dev.byteOrder} (${(item.byteOrder || dev.byteOrder) === "MM" ? "Big-Endian" : "Little-Endian"})`;
    $("sumMakerNote").textContent = `${item.makerNoteLength || dev.makerNote.length} bytes`;
    $("sumThumb").textContent = ready ? "160 × 120 Embedded" : "Queued";
    $("sumIcc").textContent = ready ? (item.iccEmbedded ? "sRGB (2,576 B)" : "Stripped") : (state.finishMode && state.finishEmbedIcc ? "Queued" : "Off");
    $("sumNoiseRatio").textContent = item.finishStats
      ? `${item.finishStats.beforeRatio.toFixed(2)} → ${item.finishStats.afterRatio.toFixed(2)}`
      : "—";
    $("sumPhysics").textContent = state.validation ? (state.validation.allPass ? "All Checks Pass" : `${state.validation.warningCount} Warning(s)`) : "—";
    renderBatchLists();
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function buildAndDownloadZip() {
    if (!state.items.length) {
      showToast("Upload photos first before downloading ZIP", "warning");
      return;
    }
    const needsRebuild = state.items.some((it) => it.stale || !it.outputBlob);
    if (needsRebuild) {
      showToast("Rebuilding output for current export settings...", "success");
      const ok = await runInjectionPipeline({ stayOnTab: true });
      if (!ok) return;
    }
    const readyItems = state.items.filter((it) => it.outputBlob);
    if (!readyItems.length) {
      showToast("Inject metadata first before downloading ZIP", "warning");
      return;
    }
    const files = [];
    for (let i = 0; i < readyItems.length; i++) {
      const data = new Uint8Array(await readyItems[i].outputBlob.arrayBuffer());
      files.push({ name: readyItems[i].outputFilename || `image_${i + 1}.jpg`, data });
    }
    const zipBlob = Zip.buildZip(files);
    triggerDownload(zipBlob, `ExifForge_Batch_${files.length}.zip`);
    showToast(`Downloaded ZIP containing ${files.length} images`, "success");
  }

  async function copyOutputImageToClipboard() {
    const item = getActiveItem();
    if (!item) {
      showToast("Load and process an image first", "warning");
      return;
    }
    const copyBtn = $("btnCopyImage");
    if (item.stale || !item.outputBlob) {
      if (copyBtn) { copyBtn.disabled = true; copyBtn.textContent = "Rebuilding..."; }
      const ok = await runInjectionPipeline({ stayOnTab: true });
      if (copyBtn) { copyBtn.disabled = false; copyBtn.textContent = "Copy to Clipboard"; }
      if (!ok) return;
    }
    if (!item.outputUrl) return;
    try {
      const imgObj = await decodeImageElement(item.outputBlob);
      const canvas = document.createElement("canvas");
      canvas.width = imgObj.img.naturalWidth;
      canvas.height = imgObj.img.naturalHeight;
      canvas.getContext("2d").drawImage(imgObj.img, 0, 0);
      URL.revokeObjectURL(imgObj.url);
      const pngBlob = await new Promise((r) => canvas.toBlob(r, "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
      showToast("Processed image copied to clipboard", "success");
    } catch (err) {
      showToast("Clipboard image copy not supported in this context", "warning");
    }
  }

  function resetAll() {
    document.body.classList.remove("has-photo");
    $("workflowStageImg").removeAttribute("src");
    $("workflowStageName").textContent = "No photo selected";
    $("workflowStageFormat").textContent = "LOCAL";
    $("workflowStageDimensions").textContent = "Your original stays on this device.";
    $("workflowStageSize").textContent = "";
    $("workflowStageQueue").innerHTML = "";
    $("workflowStageQueue").classList.add("hidden");
    revokeItemUrls(state.items);
    state.items = [];
    state.activeIndex = 0;
    state.editingField = null;
    state.referenceInfo = null;
    $("refSummary").textContent = "No reference photo active";
    $("refBadge").textContent = "Optional";
    $("refBadge").className = "badge badge-original";
    $("btnClearRef").classList.add("hidden");
    $("intakeError").classList.add("hidden");
    $("fileInput").value = "";
    const ratioEl = $("finishRatioText");
    if (ratioEl) ratioEl.textContent = "Center/Edge ratio: pending analysis";
    const fnEl = $("exportFilenameInput");
    if (fnEl) fnEl.value = "";
    renderStripResults();
    renderPreviewTab();
    renderExportSummary();
    updateFooterTelemetry();
    switchTab("strip");
    showToast("Workspace reset cleanly", "success");
  }

  async function createDemoPhotoFile() {
    const sampleImage = document.querySelector(".sample-image-button img");
    await sampleImage.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 674;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(sampleImage, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.92));
    const baseBytes = Engine.stripJpegBytes(new Uint8Array(await blob.arrayBuffer()));

    const dirtyMeta = Gen.generateProfile({
      device: Data.findDevice("iphone_13"),
      lens: Data.findLens("iphone_13_main"),
      city: Data.findCity("london")
    });
    dirtyMeta.Make = "Adobe AI Studio";
    dirtyMeta.Model = "Firefly Synth Engine v3";
    dirtyMeta.Software = "Adobe Photoshop 25.9 (Macintosh)";
    dirtyMeta.BodySerialNumber = "DEMO-99201488";
    const tiffRes = Engine.buildExifTiff(dirtyMeta, Data.findDevice("iphone_13"), null);

    const makeSeg = (marker, payload) => {
      const len = payload.length + 2;
      const out = new Uint8Array(2 + len);
      out[0] = 0xff;
      out[1] = marker;
      out[2] = (len >>> 8) & 0xff;
      out[3] = len & 0xff;
      out.set(payload, 4);
      return out;
    };

    const jfif = makeSeg(0xe0, new Uint8Array([0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00]));
    const exif = makeSeg(0xe1, Engine.concatBytes([Engine.asciiToBytes("Exif\0\0", false), tiffRes.tiff]));
    const xmpBody = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmp:CreatorTool="Midjourney v6.1" photoshop:Credit="Adobe Firefly Content Credentials" aux:SerialNumber="MJ-SECRET-7712" DigitalSourceType="trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta>';
    const xmp = makeSeg(0xe1, Engine.concatBytes([Engine.asciiToBytes("http://ns.adobe.com/xap/1.0/\0", false), new TextEncoder().encode(xmpBody)]));
    const icc = makeSeg(0xe2, Engine.concatBytes([Engine.asciiToBytes("ICC_PROFILE\0", false), new Uint8Array([1, 1, 0, 0, 1, 2, 3, 4])]));
    const iptcPayload = new Uint8Array([0x1c, 0x02, 0x50, 0x00, 0x0c, ...new TextEncoder().encode("DALL-E Agent"), 0x1c, 0x02, 0x5a, 0x00, 0x06, ...new TextEncoder().encode("London")]);
    const app13 = makeSeg(0xed, Engine.concatBytes([Engine.asciiToBytes("Photoshop 3.0\0", false), iptcPayload]));
    const com = makeSeg(0xfe, new TextEncoder().encode("parameters: twilight alpine lake, Steps: 32, CFG scale: 7.0, Sampler: DPM++ 2M, Stable Diffusion XL, negative prompt: watermark"));

    const finalBytes = Engine.concatBytes([baseBytes.subarray(0, 2), jfif, exif, xmp, icc, app13, com, baseBytes.subarray(2)]);
    return new File([finalBytes], "lake_reflections_sample.jpg", { type: "image/jpeg" });
  }

  async function handleReferencePhoto(file) {
    if (!file) return;
    try {
      const buf = await readFileAsBuffer(file);
      const analysis = await workerClient.call({ type: "analyze", buffer: buf }, [buf]);
      if (!analysis.parsedExif) {
        showToast("Reference photo contains no readable EXIF tags", "warning");
        return;
      }
      const refMeta = Gen.applyReferenceExif(analysis, getSelectedDevice(), getSelectedLens(), getSelectedCity());
      state.referenceInfo = { name: file.name, make: refMeta.Make, model: refMeta.Model };
      state.currentMeta = refMeta;
      state.customCoords = { lat: refMeta._lat, lon: refMeta._lon, alt: parseFloat(refMeta.GPSAltitude) || 20, custom: true };
      $("refBadge").textContent = "Active";
      $("refBadge").className = "badge badge-injected";
      $("btnClearRef").classList.remove("hidden");
      $("refSummary").textContent = `Cloned from ${refMeta.Make} ${refMeta.Model} (${file.name})`;
      syncLocationInputs();
      runValidation();
      if (state.manualOverrideOpen) renderManualOverrideForm();
      markItemsNeedRebuild();
      showToast(`Cloned full EXIF profile from ${refMeta.Make} ${refMeta.Model}`, "success");
    } catch (err) {
      showToast(err.message || "Reference EXIF extraction failed", "error");
    }
  }

  function bindEvents() {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
      btn.addEventListener("keydown", (e) => {
        const tabs = ["strip", "inject", "preview", "export"];
        const idx = tabs.indexOf(btn.dataset.tab);
        if (e.key === "ArrowRight") {
          e.preventDefault();
          const next = tabs[(idx + 1) % tabs.length];
          switchTab(next);
          $(`tab-${next}`).focus();
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
          switchTab(prev);
          $(`tab-${prev}`).focus();
        }
      });
    });

    const dz = $("dropzone");
    const fi = $("fileInput");
    dz.addEventListener("click", (e) => {
      if (e.target.closest("#btnDemoInline, #btnSelectFile")) return;
      fi.click();
    });
    dz.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fi.click();
      }
    });
    $("btnSelectFile").addEventListener("click", (e) => {
      e.stopPropagation();
      fi.click();
    });
    fi.addEventListener("change", () => {
      handleFiles(fi.files);
      fi.value = "";
    });
    document.addEventListener("paste", (e) => {
      const target = e.target;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const clipboard = e.clipboardData;
      if (!clipboard) return;
      const files = Array.from(clipboard.files || []);
      if (!files.length && clipboard.items) {
        for (const item of clipboard.items) {
          if (item.kind === "file") {
            const file = item.getAsFile();
            if (file) files.push(file);
          }
        }
      }
      if (files.length) {
        e.preventDefault();
        handleFiles(files);
      }
    });
    document.addEventListener("keydown", (e) => {
      const target = e.target;
      if (e.key.toLowerCase() !== "o" || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      e.preventDefault();
      fi.click();
    });
    ["dragenter", "dragover"].forEach((ev) => {
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach((ev) => {
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.remove("is-dragover");
      });
    });
    dz.addEventListener("drop", (e) => {
      if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
    });

    $("batchModeToggle").addEventListener("change", (e) => {
      state.batchMode = e.target.checked;
      fi.multiple = state.batchMode;
      showToast(state.batchMode ? "Batch Mode enabled (up to 20 images)" : "Single Image Mode enabled", "success");
    });

    const launchDemo = async () => {
      const f = await createDemoPhotoFile();
      handleFiles([f]);
    };
    $("btnDemoInline").addEventListener("click", (e) => { e.stopPropagation(); launchDemo(); });
    $("btnHeaderDemo").addEventListener("click", launchDemo);
    $("btnHeaderAddPhotos").addEventListener("click", () => $("fileInput").click());
    $("btnSampleTry").addEventListener("click", launchDemo);
    $("btnSampleTryCaption").addEventListener("click", launchDemo);
    $("btnThemeToggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      applyTheme(next);
    });
    $("btnHeaderReset").addEventListener("click", resetAll);
    $("btnProcessAnother").addEventListener("click", resetAll);
    $("btnGoToInject").addEventListener("click", () => switchTab("inject"));
    $("btnClearBatch").addEventListener("click", resetAll);

    $("btnRandomDevice").addEventListener("click", () => {
      const pool = Data.DEVICE_PROFILES.filter((d) => d.id !== state.selectedDeviceId);
      const picked = pool[Math.floor(Math.random() * pool.length)];
      state.deviceFilter = "All";
      renderDeviceFilters();
      selectDevice(picked.id);
    });

    $("lensSelect").addEventListener("change", (e) => {
      state.selectedLensId = e.target.value;
      regenerateMeta(true);
      markItemsNeedRebuild();
    });

    $("styleSelect").addEventListener("change", (e) => {
      state.selectedStyle = e.target.value;
      const dev = getSelectedDevice();
      if (state.currentMeta && dev.styleTag) {
        state.currentMeta[dev.styleTag] = e.target.value;
        markItemsNeedRebuild();
        runValidation();
      }
    });

    $("citySelect").addEventListener("change", (e) => {
      state.selectedCityId = e.target.value;
      state.customCoords = null;
      regenerateMeta(false);
      markItemsNeedRebuild();
    });

    $("btnRandomLocation").addEventListener("click", () => {
      const pool = Data.CITY_PRESETS.filter((c) => c.id !== state.selectedCityId);
      const picked = pool[Math.floor(Math.random() * pool.length)];
      state.selectedCityId = picked.id;
      state.customCoords = null;
      renderCityOptions();
      regenerateMeta(false);
      markItemsNeedRebuild();
      showToast(`Location set to ${picked.name}, ${picked.code}`, "success");
    });

    const onCoordInput = () => {
      const lat = parseFloat($("inputLat").value);
      const lon = parseFloat($("inputLon").value);
      if (!isFinite(lat) || !isFinite(lon)) return;
      state.customCoords = { lat: Math.max(-85, Math.min(85, lat)), lon: Math.max(-180, Math.min(180, lon)), alt: state.customCoords ? state.customCoords.alt : 20, custom: true };
      if (state.currentMeta) {
        state.currentMeta._lat = state.customCoords.lat;
        state.currentMeta._lon = state.customCoords.lon;
        state.currentMeta.GPSLatitude = Gen.formatDms(state.customCoords.lat, "N", "S");
        state.currentMeta.GPSLatitudeRef = state.customCoords.lat < 0 ? "S" : "N";
        state.currentMeta.GPSLongitude = Gen.formatDms(state.customCoords.lon, "E", "W");
        state.currentMeta.GPSLongitudeRef = state.customCoords.lon < 0 ? "W" : "E";
      }
      syncLocationInputs();
      markItemsNeedRebuild();
    };
    $("inputLat").addEventListener("change", onCoordInput);
    $("inputLon").addEventListener("change", onCoordInput);

    document.querySelectorAll(".map-zoom-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".map-zoom-btn").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        if (mapController) mapController.setZoom(btn.dataset.mapZoom);
      });
    });

    $("forensicToggle").addEventListener("change", (e) => {
      state.forensicMode = e.target.checked;
      updateInjectBadges();
      updateRebuildHint();
      markItemsNeedRebuild();
      showToast(state.forensicMode ? "Forensic Resistance Mode enabled (Q94 + ±1px crop)" : "Forensic Resistance Mode disabled", state.forensicMode ? "warning" : "success");
    });

    $("finishToggle").addEventListener("change", (e) => {
      state.finishMode = e.target.checked;
      updateInjectBadges();
      updateRebuildHint();
      markItemsNeedRebuild();
      showToast(state.finishMode ? "Photo Finish pipeline enabled (noise + vignette + Q92)" : "Photo Finish pipeline disabled", "success");
    });

    $("finishAutoToggle").addEventListener("change", (e) => {
      state.finishAuto = e.target.checked;
      markItemsNeedRebuild();
    });

    $("finishVignetteSlider").addEventListener("input", (e) => {
      state.finishVignette = Number(e.target.value);
      $("finishVignetteVal").textContent = `${state.finishVignette}%`;
      updateInjectBadges();
      markItemsNeedRebuild();
    });

    $("finishIccToggle").addEventListener("change", (e) => {
      state.finishEmbedIcc = e.target.checked;
      updateInjectBadges();
      updateRebuildHint();
      markItemsNeedRebuild();
    });

    $("btnLoadRef").addEventListener("click", () => $("refFileInput").click());
    $("refFileInput").addEventListener("change", (e) => {
      handleReferencePhoto(e.target.files[0]);
      e.target.value = "";
    });
    $("btnClearRef").addEventListener("click", () => {
      state.referenceInfo = null;
      $("refBadge").textContent = "Optional";
      $("refBadge").className = "badge badge-original";
      $("btnClearRef").classList.add("hidden");
      $("refSummary").textContent = "No reference photo active";
      regenerateMeta(true);
    });

    $("btnSavePreset").addEventListener("click", () => {
      const name = $("presetNameInput").value.trim() || `${getSelectedDevice().displayName} @ ${getSelectedCity().name}`;
      state.presets.unshift({
        name,
        deviceId: state.selectedDeviceId,
        lensId: state.selectedLensId,
        cityId: state.selectedCityId,
        style: state.selectedStyle,
        forensicMode: state.forensicMode,
        coords: state.customCoords
      });
      state.presets = state.presets.slice(0, 12);
      savePresets();
      renderPresets();
      $("presetNameInput").value = "";
      showToast(`Saved preset "${name}"`, "success");
    });

    $("manualOverrideToggle").addEventListener("change", (e) => {
      state.manualOverrideOpen = e.target.checked;
      $("manualOverrideBody").classList.toggle("hidden", !state.manualOverrideOpen);
      if (state.manualOverrideOpen) renderManualOverrideForm();
    });

    $("btnRegenerateMeta").addEventListener("click", () => {
      regenerateMeta(true);
      markItemsNeedRebuild();
      showToast("Regenerated realistic coherent EXIF profile", "success");
    });

    $("btnValidateMeta").addEventListener("click", () => {
      runValidation();
      showToast(
        state.validation.allPass ? "All exposure, optics & UTC physics checks passed" : `${state.validation.warningCount} consistency warning(s) flagged`,
        state.validation.allPass ? "success" : "warning"
      );
    });

    $("btnRunInject").addEventListener("click", () => { runInjectionPipeline(); });

    $("metaSearchInput").addEventListener("input", (e) => {
      state.metaSearch = e.target.value;
      renderPreviewMetadataTable();
    });

    document.querySelectorAll("#metaFilterSeg .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#metaFilterSeg .seg-btn").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.metaFilter = btn.dataset.filter;
        renderPreviewMetadataTable();
      });
    });

    $("btnToggleAccordions").addEventListener("click", () => {
      state.accordionsExpanded = !state.accordionsExpanded;
      $("btnToggleAccordions").textContent = state.accordionsExpanded ? "Collapse All" : "Expand All";
      renderPreviewMetadataTable();
    });

    document.querySelectorAll("#exportFormatSeg .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.exportFormat = btn.dataset.format;
        state.exportFilename = normalizeFilename($("exportFilenameInput").value, state.exportFormat);
        $("exportFilenameInput").value = state.exportFilename;
        syncFormatButtons();
        renderExportSummary();
        markItemsNeedRebuild();
      });
    });

    $("qualitySlider").addEventListener("input", (e) => {
      state.exportQuality = Number(e.target.value);
      $("qualityValueLabel").textContent = `${state.exportQuality}%`;
      updateRebuildHint();
      renderExportSummary();
      markItemsNeedRebuild();
    });

    $("exportFilenameInput").addEventListener("input", (e) => {
      state.exportFilename = e.target.value;
    });

    $("btnRefreshFilename").addEventListener("click", () => {
      if (!state.currentMeta) regenerateMeta(false);
      state.exportFilename = Gen.suggestFilename(getSelectedDevice(), state.exportFormat, state.currentMeta.DateTimeOriginal, state.currentMeta.ColorSpace);
      $("exportFilenameInput").value = state.exportFilename;
    });

    $("btnDownloadExport").addEventListener("click", async () => {
      if (state.items.length > 1) {
        buildAndDownloadZip();
        return;
      }
      const item = getActiveItem();
      if (!item) {
        showToast("Load a photo or click Load Demo first", "warning");
        switchTab("strip");
        return;
      }
      const dlBtn = $("btnDownloadExport");
      const dlText = $("downloadBtnText");
      if (item.stale || !item.outputBlob || item.outputFormat !== state.exportFormat) {
        const prev = dlText ? dlText.textContent : "";
        dlBtn.disabled = true;
        if (dlText) dlText.textContent = "Rebuilding output...";
        const ok = await runInjectionPipeline({ stayOnTab: true });
        dlBtn.disabled = false;
        if (dlText) dlText.textContent = prev || "Download Processed Image";
        if (!ok) return;
      }
      const fn = normalizeFilename($("exportFilenameInput").value || item.outputFilename, item.outputFormat || state.exportFormat);
      triggerDownload(item.outputBlob, fn);
      showToast(`Downloaded ${fn}`, "success");
    });

    $("btnDownloadZip").addEventListener("click", buildAndDownloadZip);
    $("btnCopyImage").addEventListener("click", copyOutputImageToClipboard);

    $("btnClearHistory").addEventListener("click", () => {
      state.history = [];
      state.sessionBlobs.clear();
      saveHistory();
      renderHistoryStrip();
      showToast("Session history cleared", "success");
    });

    window.addEventListener("resize", () => {
      if (mapController && state.activeTab === "inject") mapController.draw();
    });
  }

  function applyTheme(theme) {
    const resolved = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = resolved;
    const btn = $("btnThemeToggle");
    if (btn) btn.textContent = resolved === "light" ? "Dark mode" : "Light mode";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", resolved === "light" ? "#efeeea" : "#0c0c0b");
    try {
      localStorage.setItem(THEME_KEY, resolved);
    } catch (e) {}
    if (mapController) mapController.draw();
  }

  function init() {
    applyTheme(document.documentElement.dataset.theme || "dark");
    loadStorage();
    renderDeviceFilters();
    renderDeviceGrid();
    renderLensAndStyleControls();
    renderCityOptions();
    renderPresets();
    renderHistoryStrip();

    mapController = MapMod.createMapController($("gpsMapCanvas"), {
      lat: 40.7549,
      lon: -73.9721,
      heading: 0,
      label: "New York",
      onPick(coords) {
        state.customCoords = { ...coords, alt: state.customCoords ? state.customCoords.alt : 20, custom: true };
        $("inputLat").value = coords.lat.toFixed(4);
        $("inputLon").value = coords.lon.toFixed(4);
        if (state.currentMeta) {
          state.currentMeta._lat = coords.lat;
          state.currentMeta._lon = coords.lon;
          state.currentMeta.GPSLatitude = Gen.formatDms(coords.lat, "N", "S");
          state.currentMeta.GPSLatitudeRef = coords.lat < 0 ? "S" : "N";
          state.currentMeta.GPSLongitude = Gen.formatDms(coords.lon, "E", "W");
          state.currentMeta.GPSLongitudeRef = coords.lon < 0 ? "W" : "E";
        }
        syncLocationInputs();
        markItemsNeedRebuild();
        showToast(`GPS pin moved to ${coords.lat.toFixed(3)}, ${coords.lon.toFixed(3)}`, "success");
      }
    });

    regenerateMeta(false);
    setupSplitSlider();
    syncFormatButtons();
    bindEvents();
    renderPreviewMetadataTable();
    renderExportSummary();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
