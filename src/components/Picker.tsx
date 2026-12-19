import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/utils/cn";
import { IconCheck, IconChevron, IconSearch } from "./ui";

export interface PickerOption {
  value: string;
  label: string;
  sub?: string;
  group?: string;
}

interface Props {
  value: string;
  options: PickerOption[];
  onChange: (v: string) => void;
  placeholder: string;
  searchable?: boolean;
  disabled?: boolean;
}

export function Picker({ value, options, onChange, placeholder, searchable = true, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const [rect, setRect] = useState<{ left: number; width: number; top: number; bottom: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => (o.label + " " + (o.sub ?? "") + " " + (o.group ?? "")).toLowerCase().includes(s)) : options;
  }, [q, options]);

  const current = options.find((o) => o.value === value);

  const measure = () => {
    const r = trigger.current?.getBoundingClientRect();
    if (r) setRect({ left: r.left, width: r.width, top: r.top, bottom: r.bottom });
  };

  const openIt = () => {
    if (disabled) return;
    measure();
    setQ("");
    setHi(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  const pick = (v: string) => {
    onChange(v);
    close();
  };

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (pop.current?.contains(t) || trigger.current?.contains(t)) return;
      setOpen(false);
    };
    const scroll = (e: Event) => {
      if (pop.current?.contains(e.target as Node)) return;
      const r = trigger.current?.getBoundingClientRect();
      if (!r || r.bottom < 0 || r.top > window.innerHeight) setOpen(false);
      else setRect({ left: r.left, width: r.width, top: r.top, bottom: r.bottom });
    };
    document.addEventListener("pointerdown", down);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", measure);
    return () => {
      document.removeEventListener("pointerdown", down);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", measure);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: "nearest" });
  }, [hi, open]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((h) => Math.min(filtered.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => Math.max(0, h - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = filtered[hi];
      if (o) pick(o.value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  const below = rect ? window.innerHeight - rect.bottom : 0;
  const flip = rect ? below < 300 && rect.top > below : false;
  const maxH = rect ? Math.min(320, Math.max(160, (flip ? rect.top : below) - 16)) : 320;

  let lastGroup: string | undefined;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        onClick={() => (open ? close() : openIt())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            openIt();
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-[10px] border bg-raised px-3 text-left text-sm transition-[border-color] duration-200 hover:border-faint disabled:opacity-40",
          open ? "border-ink" : "border-line-strong",
        )}
      >
        <span className={cn("truncate", !current && "text-faint")}>{current?.label ?? placeholder}</span>
        <IconChevron className={cn("shrink-0 text-faint transition-transform duration-300 ease-out-quint", open && "rotate-180")} size={14} />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && rect && (
            <motion.div
              ref={pop}
              role="listbox"
              initial={{ opacity: 0, y: flip ? 6 : -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: flip ? 4 : -4, scale: 0.985, transition: { duration: 0.12 } }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              style={{
                position: "fixed",
                left: rect.left,
                width: Math.max(rect.width, 240),
                [flip ? "bottom" : "top"]: flip ? window.innerHeight - rect.top + 6 : rect.bottom + 6,
                transformOrigin: flip ? "bottom" : "top",
                zIndex: 60,
              }}
              className="overflow-hidden rounded-xl border border-line-strong bg-raised shadow-[0_18px_50px_-12px_rgba(0,0,0,0.28)]"
              onKeyDown={onKey}
            >
              {searchable && (
                <div className="flex items-center gap-2 border-b border-line px-3">
                  <IconSearch size={14} className="text-faint" />
                  <input
                    autoFocus
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setHi(0);
                    }}
                    placeholder="Search"
                    className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-faint"
                  />
                </div>
              )}
              <div ref={list} className="overflow-y-auto p-1" style={{ maxHeight: maxH - (searchable ? 41 : 0) }} tabIndex={searchable ? -1 : 0} autoFocus={!searchable}>
                {filtered.length === 0 && <div className="px-3 py-6 text-center text-[13px] text-mute">Nothing matches “{q}”</div>}
                {filtered.map((o, i) => {
                  const head = o.group && o.group !== lastGroup ? o.group : null;
                  lastGroup = o.group;
                  return (
                    <div key={o.value}>
                      {head && <div className="px-2.5 pb-1 pt-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-faint">{head}</div>}
                      <button
                        type="button"
                        role="option"
                        aria-selected={o.value === value}
                        data-i={i}
                        onMouseMove={() => setHi(i)}
                        onClick={() => pick(o.value)}
                        className={cn("flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors duration-100", i === hi && "bg-ink/[0.07]")}
                      >
                        <span className="min-w-0">
                          <span className="block truncate">{o.label}</span>
                          {o.sub && <span className="block truncate text-xs text-mute">{o.sub}</span>}
                        </span>
                        {o.value === value && <IconCheck size={14} className="shrink-0" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
