import { useMemo, useState } from "react";
import { fmtBytes } from "@/lib/bytes";
import { canGoLossless, type Target } from "@/lib/build";
import { GROUP_ORDER, type Group, type Tag } from "@/lib/exif-read";
import type { Settings } from "@/lib/profile";
import type { BuildState, Item } from "@/lib/store";
import { sessionBlobs, sinceLabel, type HistoryEntry } from "@/lib/history";
import { tooltipFor } from "@/lib/tooltips";
import { cn } from "@/utils/cn";
import { Kicker, PanelBody, PanelFooter } from "./panel";
import { Button, Field, IconBack, IconCheck, IconDownload, IconInfo, IconSearch, IconWarn, Input, Segmented, Slider } from "./ui";
import { AnimatePresence, motion } from "motion/react";

interface Props {
  items: Item[];
  active: Item;
  settings: Settings;
  setSettings: (u: (s: Settings) => Settings) => void;
  built: BuildState;
  name: string;
  onName: (v: string) => void;
  progress: { done: number; total: number } | null;
  history: HistoryEntry[];
  onClearHistory: () => void;
  onHistoryClick: (h: HistoryEntry) => void;
  onRollName: () => void;
  canSuggest: boolean;
  notify: (m: string) => void;
  onBack: () => void;
  onDownload: (all: boolean) => void;
}

export function ExportPanel({ items, active, settings, setSettings, built, name, onName, progress, history, onClearHistory, onHistoryClick, onRollName, canSuggest, notify, onBack, onDownload }: Props) {
  const [query, setQuery] = useState("");
  const [openTip, setOpenTip] = useState<string | null>(null);
  const src = active.src;
  const lossless = !!src && canGoLossless(src);
  const target: Target = settings.target === "original" && !lossless ? "jpeg" : settings.target;
  const res = built.result;
  const ready = items.filter((i) => i.status === "ready");
  const batch = ready.length > 1;

  const groups = useMemo(() => {
    const g = new Map<Group, Tag[]>();
    for (const t of res?.report.tags ?? []) if (!t.soft) g.set(t.group, [...(g.get(t.group) ?? []), t]);
    return GROUP_ORDER.filter((k) => g.has(k)).map((k) => [k, g.get(k)!] as const);
  }, [res]);

  const needle = query.trim().toLowerCase();
  const shown = useMemo(() => {
    if (!needle) return groups;
    return groups.map(([g, tags]) => [g, tags.filter((t) => `${t.label} ${t.value}`.toLowerCase().includes(needle))] as const).filter(([, tags]) => tags.length > 0);
  }, [groups, needle]);

  const copyTag = async (t: Tag) => {
    try {
      await navigator.clipboard.writeText(t.value);
      notify(`Copied ${t.label}`);
    } catch {
      notify("Clipboard permission denied by browser");
    }
  };

  const count = groups.reduce((n, [, t]) => n + t.length, 0);
  const ext = res?.ext ?? (target === "original" ? (src?.report.format === "jpeg" ? "jpg" : src?.report.format) : target === "jpeg" ? "jpg" : target);
  const delta = res && active.size ? ((res.bytes.length - active.size) / active.size) * 100 : 0;
  const lossy = target === "jpeg" || target === "webp";
  const processing = settings.finish || settings.forensic;
  const busy = !!progress;

  return (
    <>
      <PanelBody className="pb-3">
        <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">What the file will say.</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-mute">Read back from the actual output, not from your settings.</p>

        <div className="relative mt-5">
          <IconSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tags and values" className="h-9 pl-9 text-[13px]" />
        </div>

        <div className={cn("mt-2 rounded-2xl border border-line bg-raised transition-opacity duration-300", built.busy && "opacity-60")}>
          {!res ? (
            <div className="space-y-2.5 p-4">
              {[70, 50, 85].map((w, i) => (
                <div key={i} className="h-4 animate-pulse rounded bg-line" style={{ width: `${w}%` }} />
              ))}
            </div>
          ) : count === 0 ? (
            <div className="flex items-center gap-3 px-4 py-4 text-sm">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-on-ink">
                <IconCheck size={13} strokeWidth={2.2} />
              </span>
              <div>
                <div className="font-medium">Clean</div>
                <div className="text-xs text-mute">No metadata fields in the exported file.</div>
              </div>
            </div>
          ) : (
            <div className="max-h-[300px] divide-y divide-line overflow-y-auto">
              {shown.length === 0 && <div className="px-4 py-8 text-center text-[13px] text-mute">No tag matches “{query}”.</div>}
              {shown.map(([g, tags]) => (
                <div key={g} className="px-4 py-3">
                  <Kicker>{g}</Kicker>
                  <div className="mt-1.5">
                    {tags.map((t) => {
                      const open = openTip === t.id;
                      return (
                        <div key={t.id} className="py-1">
                          <div className="grid grid-cols-[16px_minmax(0,0.8fr)_minmax(0,1.25fr)] items-center gap-2 text-[13px]">
                            <button
                              type="button"
                              aria-label={`What does ${t.label} mean?`}
                              aria-expanded={open}
                              onClick={() => setOpenTip(open ? null : t.id)}
                              className={cn("flex h-4 w-4 items-center justify-center rounded-full border font-mono text-[9.5px] leading-none transition-colors duration-200", open ? "border-ink bg-ink text-on-ink" : "border-line-strong text-faint hover:border-ink hover:text-ink")}
                            >
                              ?
                            </button>
                            <span className="truncate text-mute">{t.label}</span>
                            <button type="button" onClick={() => copyTag(t)} title="Click to copy" className="truncate rounded text-left font-mono text-[12.5px] transition-colors hover:text-ink">
                              {t.value}
                            </button>
                          </div>
                          <AnimatePresence initial={false}>
                            {open && (
                              <motion.p
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                                className="overflow-hidden pl-[24px] text-[12.5px] leading-relaxed text-mute"
                              >
                                <span className="block pb-1 pt-1.5">{tooltipFor(t.label)}</span>
                              </motion.p>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {built.error && (
          <p className="mt-3 flex items-start gap-2 text-[13px]">
            <IconWarn size={15} className="mt-0.5 shrink-0 text-accent" />
            {built.error}
          </p>
        )}
      </PanelBody>

      <div className="space-y-5 border-t border-line px-5 py-5 sm:px-6">
        <Field label="Format">
          <Segmented
            value={target}
            onChange={(v) => setSettings((s) => ({ ...s, target: v }))}
            options={[
              { value: "original", label: "Original", disabled: !lossless },
              { value: "jpeg", label: "JPEG" },
              { value: "png", label: "PNG" },
              { value: "webp", label: "WebP" },
            ]}
          />
          <p className="mt-2 flex items-start gap-2 text-xs text-mute">
            <IconInfo size={13} className="mt-px shrink-0" />
            {processing && target === "original"
              ? "Photo Finish / Forensic Resistance re-render the pixels, then the metadata is rebuilt."
              : target === "original"
                ? "Pixels stay exactly as they were. Only the metadata is rebuilt."
                : "The image is decoded and encoded again, so pixels are recompressed."}
          </p>
        </Field>

        {lossy && (
          <Field label="Quality" hint={processing ? (settings.forensic ? "pinned 94" : "pinned 92") : `${settings.quality}%`}>
            <Slider value={processing ? (settings.forensic ? 94 : 92) : settings.quality} min={50} max={100} onChange={(v) => setSettings((s) => ({ ...s, quality: v }))} />
          </Field>
        )}

        <Field label="File name" hint={batch ? "this photo" : canSuggest ? "camera style" : undefined}>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input value={name} onChange={(e) => onName(e.target.value)} className="pr-14 font-mono text-[13px]" spellCheck={false} />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[12px] text-faint">.{ext}</span>
            </div>
            <Button variant="secondary" onClick={onRollName} disabled={!canSuggest} className="shrink-0 px-3" title="Suggest a new camera filename">
              New Name
            </Button>
          </div>
        </Field>

        {history.length > 0 && (
          <div>
            <Kicker
              right={
                <button type="button" onClick={onClearHistory} className="text-faint transition-colors hover:text-ink">
                  Clear
                </button>
              }
            >
              Recent exports
            </Kicker>
            <ul className="mt-1.5 divide-y divide-line">
              {history.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => onHistoryClick(h)}
                    title={sessionBlobs.has(h.id) ? "Click to re-download" : "Click to load the setup that produced it"}
                    className="flex w-full items-center justify-between gap-3 rounded-lg py-2 px-1 text-left transition-colors duration-200 hover:bg-ink/[0.05]"
                  >
                    <span className="min-w-0 truncate font-mono text-[12.5px]">
                      {h.name}.{h.ext}
                    </span>
                    <span className="num flex shrink-0 items-center gap-3 font-mono text-[12px] text-faint">
                      <span>{fmtBytes(h.bytes)}</span>
                      <span>{sinceLabel(h.at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="num flex items-center justify-between rounded-xl bg-bg px-4 py-3 font-mono text-[12.5px]">
          <span className="text-mute">{fmtBytes(active.size)}</span>
          <span className="text-faint">→</span>
          <span>
            {res ? fmtBytes(res.bytes.length) : "…"}
            {res && Math.abs(delta) >= 0.1 && <span className="ml-2 text-mute">{delta > 0 ? "+" : "−"}{Math.abs(delta).toFixed(1)}%</span>}
          </span>
        </div>
      </div>

      <PanelFooter>
        <Button variant="ghost" onClick={onBack} disabled={busy}>
          <IconBack size={15} />
        </Button>
        {batch ? (
          <>
            <Button onClick={() => onDownload(false)} disabled={busy || !res}>
              This photo
            </Button>
            <Button variant="primary" className="flex-1" onClick={() => onDownload(true)} disabled={busy || !res}>
              <IconDownload size={15} />
              {progress ? `Preparing ${progress.done}/${progress.total}` : `ZIP · ${ready.length} photos`}
            </Button>
          </>
        ) : (
          <Button variant="primary" className="flex-1" onClick={() => onDownload(false)} disabled={busy || !res || !!built.error}>
            <IconDownload size={15} />
            {res ? `Download · ${fmtBytes(res.bytes.length)}` : "Preparing…"}
          </Button>
        )}
      </PanelFooter>
    </>
  );
}

