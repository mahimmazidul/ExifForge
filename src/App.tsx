import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ExportPanel } from "@/components/ExportPanel";
import { RewritePanel } from "@/components/RewritePanel";
import { Stage } from "@/components/Stage";
import { StripPanel } from "@/components/StripPanel";
import { Welcome } from "@/components/Welcome";
import { Button, IconButton, IconMoon, IconPlus, IconSun, Kbd, Logo } from "@/components/ui";
import { build, canGoLossless, type Target } from "@/lib/build";
import { clearHistory, loadHistory, pushHistory, sessionBlobs, type HistoryEntry } from "@/lib/history";
import { defaultSettings, suggestFilename, toFields, type Settings } from "@/lib/profile";
import { makeSample } from "@/lib/sample";
import { baseName, download, useBuild, useItems } from "@/lib/store";
import { buildZip } from "@/lib/zip";
import { cn } from "@/utils/cn";

type Step = "strip" | "rewrite" | "export";
const STEPS: { id: Step; n: string; label: string }[] = [
  { id: "strip", n: "01", label: "Strip" },
  { id: "rewrite", n: "02", label: "Rewrite" },
  { id: "export", n: "03", label: "Export" },
];

const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "-").trim() || "photo";

export default function App() {
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number>(0);
  const notify = useCallback((m: string) => {
    setNotice(m);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3600);
  }, []);

  const { items, activeId, setActiveId, add, remove, clear } = useItems(notify);
  const [step, setStep] = useState<Step>("strip");
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [names, setNames] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const [theme, setTheme] = useState<"light" | "dark">(() => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"));
  const fileInput = useRef<HTMLInputElement>(null);
  const prevStep = useRef<Step>("strip");

  const active = items.find((i) => i.id === activeId) ?? items[0];
  const hasItems = items.length > 0;
  const [roll, setRoll] = useState(0);

  /**
   * The suggested filename is memoised so it stays stable while you look at it;
   * it only changes when the device, the date or the "New Name" button say so.
   */
  const suggested = useMemo(() => {
    if (!active) return "";
    const claimsCamera = settings.sections.device && !!settings.profile.deviceId;
    return claimsCamera ? suggestFilename(settings.profile) : `${baseName(active.name)}-clean`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, active?.name, settings.profile.deviceId, settings.profile.date, settings.sections.device, roll]);

  /* ---------- builds ---------- */
  const lossless = !!active?.src && canGoLossless(active.src);
  const stripped = useBuild(active?.src, lossless ? { target: "original", quality: 0.92, keepIcc: settings.keepIcc, fields: null } : null, 0);
  const fields = useMemo(() => toFields(settings), [settings]);
  const targetFor = useCallback((src: NonNullable<typeof active>["src"]): Target => (settings.target === "original" && src && !canGoLossless(src) ? "jpeg" : settings.target), [settings.target]);
  const built = useBuild(
    active?.src,
    step === "export" && active?.src ? { target: targetFor(active.src), quality: settings.quality / 100, keepIcc: settings.keepIcc, fields, finish: settings.finish, forensic: settings.forensic } : null,
    220,
  );

  /* ---------- theme ---------- */
  const flipTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    const apply = () => {
      document.documentElement.dataset.theme = next;
      flushSync(() => setTheme(next));
      try {
        localStorage.setItem("exifforge.theme", next);
      } catch {
        /* ignore */
      }
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) doc.startViewTransition(apply);
    else apply();
  };

  /* ---------- global input: keyboard, paste, drop ---------- */
  const openPicker = useCallback(() => fileInput.current?.click(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      if (e.key === "o" || e.key === "O") {
        e.preventDefault();
        openPicker();
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        add(files);
      }
    };
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      setDragging(true);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      add(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [add, openPicker]);

  const loadSample = async () => {
    setSampleBusy(true);
    try {
      add([await makeSample()]);
    } catch {
      notify("Couldn't build the sample photo.");
    } finally {
      setSampleBusy(false);
    }
  };

  const startOver = () => {
    clear();
    setStep("strip");
    setNames({});
    setSettings((s) => ({ ...defaultSettings(), keepIcc: s.keepIcc }));
  };

  /* ---------- export ---------- */
  const cameraStyle = settings.sections.device && !!settings.profile.deviceId;
  // Every photo in a batch gets the camera's own naming convention, not just the one on screen.
  const nameFor = (id: string, name: string) => safe(names[id] ?? (id === active?.id ? suggested : cameraStyle ? suggestFilename(settings.profile) : `${baseName(name)}-clean`));

  const rollName = () => {
    if (active) {
      setNames((n) => {
        const c = { ...n };
        delete c[active.id];
        return c;
      });
    }
    setRoll((r) => r + 1);
  };

  const openHistory = (h: HistoryEntry) => {
    const blob = sessionBlobs.get(h.id);
    if (blob) {
      download(blob, `${h.name}.${h.ext}`);
      notify(`Re-downloaded ${h.name}.${h.ext}`);
      return;
    }
    if (h.setup) {
      setSettings((s) => ({ ...s, profile: { ...s.profile, ...h.setup!.profile }, sections: h.setup!.sections }));
      notify(`Loaded the setup that produced ${h.name}.${h.ext}.`);
      return;
    }
    notify("That export is no longer available.");
  };

  const doDownload = async (all: boolean) => {
    if (!active) return;
    if (!all) {
      const r = built.result;
      if (!r) return;
      const file = `${nameFor(active.id, active.name)}.${r.ext}`;
      const blob = new Blob([r.bytes as BlobPart], { type: r.mime });
      download(blob, file);
      const entry = pushHistory({ name: file.replace(/\.[^.]+$/, ""), ext: r.ext, bytes: r.bytes.length, setup: { profile: settings.profile, sections: settings.sections } });
      sessionBlobs.set(entry[0].id, blob);
      setHistory(entry);
      return;
    }
    const list = items.filter((i) => i.status === "ready" && i.src);
    setProgress({ done: 0, total: list.length });
    try {
      const files: { name: string; data: Uint8Array }[] = [];
      const used = new Set<string>();
      for (const it of list) {
        const r = await build(it.src!, { target: targetFor(it.src), quality: settings.quality / 100, keepIcc: settings.keepIcc, fields, finish: settings.finish, forensic: settings.forensic });
        const stem = nameFor(it.id, it.name);
        let nm = `${stem}.${r.ext}`;
        for (let k = 2; used.has(nm.toLowerCase()); k++) nm = `${stem} (${k}).${r.ext}`;
        used.add(nm.toLowerCase());
        files.push({ name: nm, data: r.bytes });
        setProgress({ done: files.length, total: list.length });
        await new Promise((res) => setTimeout(res, 0));
      }
      const zip = buildZip(files);
      download(zip, "exifforge-batch.zip");
      const entry = pushHistory({ name: "exifforge-batch", ext: "zip", bytes: zip.size, setup: { profile: settings.profile, sections: settings.sections } });
      sessionBlobs.set(entry[0].id, zip);
      setHistory(entry);
      notify(`Saved ${files.length} clean photos.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setProgress(null);
    }
  };

  /* ---------- step transitions ---------- */
  const go = (s: Step) => {
    prevStep.current = step;
    setStep(s);
  };
  const dir = STEPS.findIndex((s) => s.id === step) >= STEPS.findIndex((s) => s.id === prevStep.current) ? 1 : -1;
  const activeSections = Object.values(settings.sections).filter(Boolean).length;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full flex-col">
        <header className={cn("flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4 transition-colors duration-700 sm:px-6", hasItems ? "border-line" : "border-transparent")}>
          <div className="flex items-center gap-2.5">
            <Logo size={22} />
            <span className="text-[15px] font-semibold tracking-[-0.02em]">ExifForge</span>
          </div>
          <div className="flex items-center gap-1">
            <AnimatePresence initial={false}>
              {hasItems && (
                <motion.div key="actions" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={openPicker}>
                    <IconPlus size={14} />
                    <span className="hidden sm:inline">Add photos</span>
                    <span className="hidden sm:inline-flex">
                      <Kbd>O</Kbd>
                    </span>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={startOver}>
                    Start over
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
            <IconButton label={theme === "light" ? "Switch to dark" : "Switch to light"} onClick={flipTheme}>
              {theme === "light" ? <IconMoon size={17} /> : <IconSun size={17} />}
            </IconButton>
          </div>
        </header>

        <AnimatePresence mode="wait" initial={false}>
          {!hasItems ? (
            <motion.main key="welcome" className="min-h-0 flex-1 overflow-y-auto" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
              <Welcome onPick={openPicker} onSample={loadSample} busy={sampleBusy} />
            </motion.main>
          ) : (
            <motion.main key="work" className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
              <Stage items={items} active={active} onSelect={setActiveId} onRemove={remove} onAdd={openPicker} />
              <aside className="flex shrink-0 flex-col border-t border-line bg-panel lg:min-h-0 lg:w-[440px] lg:border-l lg:border-t-0 xl:w-[470px]">
                <nav className="sticky top-0 z-20 flex shrink-0 border-b border-line bg-panel" role="tablist">
                  {STEPS.map((s) => {
                    const on = s.id === step;
                    return (
                      <button key={s.id} role="tab" aria-selected={on} onClick={() => go(s.id)} className={cn("relative flex h-12 flex-1 items-center justify-center gap-2 text-[13.5px] font-medium transition-colors duration-300", on ? "text-ink" : "text-mute hover:text-ink")}>
                        <span className="font-mono text-[10.5px] text-faint">{s.n}</span>
                        {s.label}
                        {s.id === "rewrite" && activeSections > 0 && <span className="num flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink px-1 font-mono text-[10.5px] text-on-ink">{activeSections}</span>}
                        {on && <motion.span layoutId="tab-line" className="absolute inset-x-0 -bottom-px h-[2px] bg-ink" transition={{ type: "spring", stiffness: 500, damping: 42 }} />}
                      </button>
                    );
                  })}
                </nav>
                <div className="flex min-h-0 flex-1 flex-col lg:overflow-y-auto">
                  {active && (
                    <motion.div key={`${step}-${step === "strip" ? active.id : ""}`} className="flex flex-1 flex-col" initial={{ opacity: 0, x: dir * 14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
                      {step === "strip" && <StripPanel key={active.id} item={active} settings={settings} onKeepIcc={(v) => setSettings((s) => ({ ...s, keepIcc: v }))} stripped={stripped} onNext={() => go("rewrite")} onSkip={() => go("export")} />}
                      {step === "rewrite" && <RewritePanel settings={settings} setSettings={setSettings} notify={notify} onBack={() => go("strip")} onNext={() => go("export")} />}
                      {step === "export" && active.status === "ready" && (
                        <ExportPanel items={items} active={active} settings={settings} setSettings={setSettings} built={built} name={names[active.id] ?? suggested}
                        onName={(v) => setNames((n) => ({ ...n, [active.id]: v }))}
                        progress={progress}
                        history={history}
                        onClearHistory={() => setHistory(clearHistory())}
                        onHistoryClick={openHistory}
                        onRollName={rollName}
                        canSuggest={settings.sections.device && !!settings.profile.deviceId}
                        notify={notify}
                        onBack={() => go("rewrite")}
                        onDownload={doDownload}
                      />
                      )}
                      {step === "export" && active.status !== "ready" && <p className="p-6 text-sm text-mute">{active.status === "error" ? active.error : "Reading the photo…"}</p>}
                    </motion.div>
                  )}
                </div>
              </aside>
            </motion.main>
          )}
        </AnimatePresence>

        <input
          ref={fileInput}
          type="file"
          multiple
          accept="image/*,.heic,.heif,.avif"
          hidden
          onChange={(e) => {
            add(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />

        <AnimatePresence>
          {notice && (
            <motion.div key={notice} role="status" initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2">
              <div className="rounded-full bg-ink px-5 py-2.5 text-[13px] font-medium text-on-ink shadow-[0_12px_40px_-8px_rgba(0,0,0,0.4)]">{notice}</div>
            </motion.div>
          )}
          {dragging && (
            <motion.div key="drop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="pointer-events-none fixed inset-0 z-40 bg-bg/80 p-4">
              <div className="flex h-full items-center justify-center rounded-3xl border-2 border-ink">
                <p className="text-2xl font-semibold tracking-[-0.02em]">Drop to {hasItems ? "add" : "open"}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
