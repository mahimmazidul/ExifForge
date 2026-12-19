import { AnimatePresence, motion } from "motion/react";
import { fmtBytes } from "@/lib/bytes";
import { MAX_ITEMS, type Item } from "@/lib/store";
import { cn } from "@/utils/cn";
import { IconPlus, IconWarn, IconX } from "./ui";

interface Props {
  items: Item[];
  active: Item | undefined;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
}

export function Stage({ items, active, onSelect, onRemove, onAdd }: Props) {
  const src = active?.src;
  return (
    <section className="dots relative flex h-[42vh] min-h-[280px] shrink-0 flex-col bg-stage lg:h-auto lg:min-h-0 lg:flex-1">
      <div className="relative min-h-0 flex-1 p-5 sm:p-8 lg:p-12">
        <AnimatePresence mode="popLayout" initial={false}>
          {active && (
            <motion.div
              key={active.id}
              className="flex h-full w-full items-center justify-center"
              initial={{ opacity: 0, scale: 0.985, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.99 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              {active.status === "error" ? (
                <div className="max-w-sm rounded-2xl border border-line-strong bg-raised p-6 text-center">
                  <IconWarn size={20} className="mx-auto mb-3 text-accent" />
                  <p className="text-sm text-mute">{active.error}</p>
                </div>
              ) : (
                <img src={active.url} alt={active.name} draggable={false} className="max-h-full max-w-full rounded-[6px] object-contain shadow-[0_2px_4px_rgba(0,0,0,0.08),0_30px_60px_-30px_rgba(0,0,0,0.45)]" />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {active && (
        <div className="flex items-center justify-between gap-4 px-5 pb-3 font-mono text-[11.5px] text-mute sm:px-8 lg:px-12">
          <span className="min-w-0 truncate text-ink">{active.name}</span>
          <span className="num flex shrink-0 items-center gap-3">
            {src && (
              <>
                <span>
                  {src.width} × {src.height}
                </span>
                <span className="hidden sm:inline">{src.report.format.toUpperCase()}</span>
              </>
            )}
            <span>{fmtBytes(active.size)}</span>
          </span>
        </div>
      )}

      {items.length > 1 && (
        <div className="border-t border-line/80 px-4 py-3 sm:px-6 lg:px-10">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1">
            <AnimatePresence initial={false}>
              {items.map((it) => {
                const on = it.id === active?.id;
                return (
                  <motion.div key={it.id} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="group relative shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelect(it.id)}
                      aria-label={`Select ${it.name}`}
                      className={cn("block h-14 w-14 overflow-hidden rounded-lg border bg-raised transition-[transform,opacity,box-shadow] duration-300 ease-out-quint active:scale-95", on ? "border-ink opacity-100 shadow-[0_0_0_2px_var(--stage),0_0_0_3.5px_var(--ink)]" : "border-line-strong opacity-60 hover:opacity-100")}
                    >
                      {it.status === "error" ? <span className="flex h-full items-center justify-center text-accent"><IconWarn size={16} /></span> : <img src={it.url} alt="" draggable={false} className="h-full w-full object-cover" />}
                    </button>
                    {it.src?.report.gps && <span title="Contains GPS" className="pointer-events-none absolute left-1 top-1 h-2 w-2 rounded-full bg-accent ring-2 ring-raised" />}
                    <button
                      type="button"
                      aria-label={`Remove ${it.name}`}
                      onClick={() => onRemove(it.id)}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 scale-75 items-center justify-center rounded-full bg-ink text-on-ink opacity-0 transition-all duration-300 ease-out-quint hover:scale-110 group-hover:scale-100 group-hover:opacity-100 focus-visible:scale-100 focus-visible:opacity-100"
                    >
                      <IconX size={10} strokeWidth={2} />
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
            {items.length < MAX_ITEMS && (
              <button type="button" onClick={onAdd} aria-label="Add photos" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-line-strong text-mute transition-[transform,color,border-color] duration-300 ease-out-quint hover:border-ink hover:text-ink active:scale-95">
                <IconPlus size={16} />
              </button>
            )}
            <span className="num ml-auto shrink-0 pl-3 font-mono text-[11px] text-faint">
              {items.length}/{MAX_ITEMS}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
