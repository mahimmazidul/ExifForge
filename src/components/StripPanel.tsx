import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { fmtBytes } from "@/lib/bytes";
import { countFields } from "@/lib/containers";
import { canGoLossless } from "@/lib/build";
import { GROUP_ORDER, type Group, type Tag } from "@/lib/exif-read";
import type { Settings } from "@/lib/profile";
import type { BuildState, Item } from "@/lib/store";
import { cn } from "@/utils/cn";
import { Kicker, PanelBody, PanelFooter } from "./panel";
import { Button, Count, IconArrow, IconCheck, IconChevron, IconEye, IconEyeOff, IconInfo, IconButton, Toggle } from "./ui";

interface Props {
  item: Item;
  settings: Settings;
  onKeepIcc: (v: boolean) => void;
  stripped: BuildState;
  onNext: () => void;
  onSkip: () => void;
}

function Redacted({ children, on, delay }: { children: string; on: boolean; delay: number }) {
  return (
    <span className="redact min-w-0 justify-self-start" data-on={on}>
      <span className="block truncate">{children}</span>
      <span className="bar" style={{ ["--d" as string]: `${delay}ms` }} />
    </span>
  );
}

function Row({ tag, on, i }: { tag: Tag; on: boolean; i: number }) {
  return (
    <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)] items-center gap-3 py-[7px] text-[13px]">
      <span className="flex min-w-0 items-center gap-2 text-mute">
        {tag.risk && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
        <span className="truncate">{tag.label}</span>
      </span>
      <span className="font-mono text-[12.5px]">
        <Redacted on={on} delay={Math.min(i * 45, 1100)}>
          {tag.value}
        </Redacted>
      </span>
    </div>
  );
}

export function StripPanel({ item, settings, onKeepIcc, stripped, onNext, onSkip }: Props) {
  const report = item.src?.report;
  const [on, setOn] = useState(false);
  const [techOpen, setTechOpen] = useState(false);

  useEffect(() => {
    if (!report) return;
    const t = setTimeout(() => setOn(true), 650);
    return () => clearTimeout(t);
  }, [report]);

  const { groups, soft, blocks } = useMemo(() => {
    const g = new Map<Group, Tag[]>();
    const s: Tag[] = [];
    for (const t of report?.tags ?? []) {
      if (t.soft) s.push(t);
      else g.set(t.group, [...(g.get(t.group) ?? []), t]);
    }
    return { groups: GROUP_ORDER.filter((k) => g.has(k)).map((k) => [k, g.get(k)!] as const), soft: s, blocks: report?.blocks ?? [] };
  }, [report]);

  if (item.status === "loading" || !report) {
    return (
      <PanelBody>
        <div className="space-y-3">
          {[60, 100, 80, 90, 70].map((w, i) => (
            <div key={i} className="h-4 animate-pulse rounded bg-line" style={{ width: `${w}%`, animationDelay: `${i * 80}ms` }} />
          ))}
        </div>
      </PanelBody>
    );
  }

  const total = countFields(report);
  const out = stripped.result;
  const left = out ? out.report.tags.filter((t) => !t.soft).length + out.report.blocks.filter((b) => b.kind !== "icc").length : null;
  const saved = out ? item.size - out.bytes.length : 0;
  let idx = 0;

  return (
    <>
      <PanelBody className="pb-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-baseline gap-2.5">
              {total > 0 ? (
                <>
                  <Count value={total} className="text-[64px] font-semibold leading-[0.9] tracking-[-0.045em]" />
                  <span className="text-[15px] text-mute">fields cleared</span>
                </>
              ) : (
                <span className="text-[28px] font-semibold tracking-[-0.03em]">Already clean</span>
              )}
            </div>
            <p className="mt-3 max-w-[34ch] text-[13px] leading-relaxed text-mute">
              {total > 0 ? "Everything below is removed from the copy you export. Your original file isn't touched." : "No location, device or author data was found in this file."}
            </p>
          </div>
          {total > 0 && (
            <IconButton label={on ? "Show values" : "Hide values"} onClick={() => setOn((v) => !v)} className="-mr-2 -mt-1">
              {on ? <IconEyeOff /> : <IconEye />}
            </IconButton>
          )}
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-line bg-raised px-3.5 py-3 text-[13px]">
          <span className={cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-colors duration-500", left === 0 ? "bg-ink text-on-ink" : "bg-line text-faint")}>{left === 0 && <IconCheck size={10} strokeWidth={2.4} />}</span>
          <span className="text-mute">
            {left === null ? (
              item.src && !canGoLossless(item.src) ? (
                "This format is re-encoded on export, which drops everything listed here."
              ) : (
                "Re-reading the cleaned file…"
              )
            ) : left === 0 ? (
              <>
                Re-read the cleaned file: nothing identifying is left.
                {saved > 0 && <span className="num text-ink"> {fmtBytes(saved)} lighter.</span>}
              </>
            ) : (
              <>{left} fields could not be removed from this file.</>
            )}
            {report.orientation > 1 && report.format !== "png" && <span className="block text-xs text-faint">Rotation is kept so the photo still opens upright.</span>}
          </span>
        </div>
        {report.note && (
          <div className="mt-3 flex items-start gap-2.5 text-[13px] text-mute">
            <IconInfo size={15} className="mt-0.5 shrink-0" />
            {report.note}
          </div>
        )}
      </PanelBody>

      {(groups.length > 0 || blocks.length > 0) && (
        <div className="border-t border-line px-5 pb-6 sm:px-6">
          {groups.map(([name, tags]) => (
            <section key={name} className="pt-5">
              <Kicker right={<span className="num font-mono text-[11px]">{tags.length}</span>}>{name}</Kicker>
              <div className="mt-1.5 divide-y divide-line/70">
                {tags.map((t) => (
                  <Row key={t.id} tag={t} on={on} i={idx++} />
                ))}
              </div>
            </section>
          ))}

          {blocks.length > 0 && (
            <section className="pt-5">
              <Kicker right={<span className="num font-mono text-[11px]">{blocks.length}</span>}>Embedded data</Kicker>
              <div className="mt-1.5 divide-y divide-line/70">
                {blocks.map((b) => {
                  const icc = b.kind === "icc";
                  return (
                    <div key={b.id} className="flex items-start justify-between gap-4 py-[9px] text-[13px]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {b.risk && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
                          <span className="truncate text-mute">{b.label}</span>
                        </div>
                        {b.detail && (
                          <div className="mt-0.5 font-mono text-[11.5px] text-faint">
                            <Redacted on={on && !icc} delay={Math.min(idx++ * 45, 1100)}>
                              {b.detail}
                            </Redacted>
                          </div>
                        )}
                        {icc && <div className="mt-1 text-xs text-faint">Keeping it preserves colour on wide-gamut photos.</div>}
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="num font-mono text-[12px] text-faint">{fmtBytes(b.bytes)}</span>
                        {icc && (
                          <div className="flex items-center gap-2">
                            <span className="w-9 text-right text-xs text-mute">{settings.keepIcc ? "Keep" : "Drop"}</span>
                            <Toggle checked={settings.keepIcc} onChange={onKeepIcc} label="Keep colour profile" />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {soft.length > 0 && (
            <section className="pt-5">
              <button type="button" onClick={() => setTechOpen((v) => !v)} className="group flex w-full items-center justify-between text-left text-[13px] text-mute transition-colors hover:text-ink">
                <span>
                  Plus {soft.length} structural field{soft.length > 1 ? "s" : ""} <span className="text-faint">(versions, resolution, colour space)</span>
                </span>
                <IconChevron size={14} className={cn("transition-transform duration-300 ease-out-quint", techOpen && "rotate-180")} />
              </button>
              <AnimatePresence initial={false}>
                {techOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                    <div className="mt-2 divide-y divide-line/70">
                      {soft.map((t) => (
                        <div key={t.id} className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)] gap-3 py-1.5 text-[12.5px]">
                          <span className="truncate text-faint">{t.label}</span>
                          <span className="truncate font-mono text-[12px] text-mute">{t.value}</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          )}
        </div>
      )}

      <PanelFooter>
        <Button variant="primary" className="flex-1" onClick={onNext}>
          Rewrite metadata
          <IconArrow size={15} />
        </Button>
        <Button variant="ghost" onClick={onSkip}>
          Skip to export
        </Button>
      </PanelFooter>
    </>
  );
}
