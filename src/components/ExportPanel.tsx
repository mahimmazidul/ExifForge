import { useMemo } from "react";
import { fmtBytes } from "@/lib/bytes";
import { canGoLossless, type Target } from "@/lib/build";
import { GROUP_ORDER, type Group, type Tag } from "@/lib/exif-read";
import type { Settings } from "@/lib/profile";
import type { BuildState, Item } from "@/lib/store";
import { sinceLabel, type HistoryEntry } from "@/lib/history";
import { cn } from "@/utils/cn";
import { Kicker, PanelBody, PanelFooter } from "./panel";
import { Button, Field, IconBack, IconCheck, IconDownload, IconInfo, IconWarn, Input, Segmented, Slider } from "./ui";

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
  onBack: () => void;
  onDownload: (all: boolean) => void;
}

export function ExportPanel({ items, active, settings, setSettings, built, name, onName, progress, history, onClearHistory, onBack, onDownload }: Props) {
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

        <div className={cn("mt-5 rounded-2xl border border-line bg-raised transition-opacity duration-300", built.busy && "opacity-60")}>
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
            <div className="max-h-[280px] divide-y divide-line overflow-y-auto">
              {groups.map(([g, tags]) => (
                <div key={g} className="px-4 py-3">
                  <Kicker>{g}</Kicker>
                  <div className="mt-1.5 space-y-0.5">
                    {tags.map((t) => (
                      <div key={t.id} className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)] gap-3 py-[3px] text-[13px]">
                        <span className="truncate text-mute">{t.label}</span>
                        <span className="truncate font-mono text-[12.5px]" title={t.value}>
                          {t.value}
                        </span>
                      </div>
                    ))}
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

        <Field label="File name" hint={batch ? "this photo" : undefined}>
          <div className="relative">
            <Input value={name} onChange={(e) => onName(e.target.value)} className="pr-14 font-mono text-[13px]" spellCheck={false} />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[12px] text-faint">.{ext}</span>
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
                <li key={h.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate font-mono text-[12.5px]" title={`${h.name}.${h.ext}`}>
                    {h.name}.{h.ext}
                  </span>
                  <span className="num flex shrink-0 items-center gap-3 font-mono text-[12px] text-faint">
                    <span>{fmtBytes(h.bytes)}</span>
                    <span>{sinceLabel(h.at)}</span>
                  </span>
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

