import { animate, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SVGProps } from "react";
import { cn } from "@/utils/cn";

/* ---------------- icons ---------------- */

type IconProps = SVGProps<SVGSVGElement> & { size?: number };
const Svg = ({ size = 16, children, ...p }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
    {children}
  </svg>
);
export const IconPlus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 3v10M3 8h10" />
  </Svg>
);
export const IconX = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </Svg>
);
export const IconCheck = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 8.5l3 3 6-7" />
  </Svg>
);
export const IconChevron = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 6l4 4 4-4" />
  </Svg>
);
export const IconArrow = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 8h10M9 4l4 4-4 4" />
  </Svg>
);
export const IconBack = (p: IconProps) => (
  <Svg {...p}>
    <path d="M13 8H3M7 4L3 8l4 4" />
  </Svg>
);
export const IconDownload = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 2.5v8M4.5 7.5L8 11l3.5-3.5M3 13.5h10" />
  </Svg>
);
export const IconSun = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="8" cy="8" r="2.8" />
    <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" />
  </Svg>
);
export const IconMoon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M13.2 9.6A5.6 5.6 0 016.4 2.8a5.6 5.6 0 106.8 6.8z" />
  </Svg>
);
export const IconEye = (p: IconProps) => (
  <Svg {...p}>
    <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
    <circle cx="8" cy="8" r="1.8" />
  </Svg>
);
export const IconEyeOff = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 2l12 12M6.3 3.8A6.4 6.4 0 018 3.5c4 0 6.5 4.5 6.5 4.5a11 11 0 01-1.9 2.5M9.7 12.2A6.4 6.4 0 018 12.5C4 12.5 1.5 8 1.5 8a11 11 0 012-2.6" />
  </Svg>
);
export const IconSearch = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="7" cy="7" r="4.2" />
    <path d="M10.2 10.2L13.5 13.5" />
  </Svg>
);
export const IconWarn = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 2.5l6 10.5H2L8 2.5zM8 6.8v2.8M8 11.4v.1" />
  </Svg>
);
export const IconInfo = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 7.4v3.4M8 5.2v.1" />
  </Svg>
);
export const IconMinus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 8h10" />
  </Svg>
);
export const IconDice = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" />
    <path d="M5.6 5.6v.1M10.4 5.6v.1M8 8v.1M5.6 10.4v.1M10.4 10.4v.1" />
  </Svg>
);
export const IconImage = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2" y="2.5" width="12" height="11" rx="2" />
    <path d="M2.5 11l3.2-3.2 2.6 2.6 1.6-1.6 3.6 3.6" />
  </Svg>
);
export const IconTrash = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />
  </Svg>
);

export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
      <rect x="1.5" y="1.5" width="17" height="17" rx="4.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5.5 6.6h9M5.5 13.4h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="5" y="8.8" width="10" height="2.5" rx=".7" fill="currentColor" />
    </svg>
  );
}

/* ---------------- buttons ---------------- */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
};

const base =
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-[transform,background-color,color,border-color,opacity,box-shadow] duration-300 ease-out-quint active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40";

export function Button({ variant = "secondary", size = "md", className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={cn(
        base,
        size === "sm" && "h-8 rounded-lg px-3 text-[13px]",
        size === "md" && "h-10 rounded-[10px] px-4 text-sm",
        size === "lg" && "h-12 rounded-xl px-6 text-[15px]",
        variant === "primary" && "bg-ink text-on-ink hover:opacity-85",
        variant === "secondary" && "border border-line-strong bg-raised hover:border-ink",
        variant === "ghost" && "text-mute hover:bg-ink/[0.06] hover:text-ink",
        className,
      )}
    />
  );
}

export function IconButton({ className, label, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...p}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-lg text-mute transition-[transform,background-color,color] duration-300 ease-out-quint hover:bg-ink/[0.07] hover:text-ink active:scale-90",
        className,
      )}
    />
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-line-strong bg-raised px-1 font-mono text-[10.5px] text-mute">{children}</kbd>;
}

/* ---------------- toggle ---------------- */

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-300 ease-out-quint active:scale-95", checked ? "bg-ink" : "bg-line-strong")}
    >
      <span
        className={cn("absolute left-[3px] top-[3px] h-4 w-4 rounded-full shadow-sm transition-transform duration-300 ease-out-quint", checked ? "translate-x-4 bg-on-ink" : "translate-x-0 bg-raised")}
      />
    </button>
  );
}

/* ---------------- segmented ---------------- */

export function Segmented<T extends string>({ value, options, onChange, className }: { value: T; options: { value: T; label: string; disabled?: boolean }[]; onChange: (v: T) => void; className?: string }) {
  const id = useId();
  return (
    <div role="radiogroup" className={cn("grid gap-0.5 rounded-[10px] border border-line bg-bg p-0.5", className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cn("relative h-8 rounded-lg text-[13px] font-medium transition-colors duration-300 disabled:opacity-35", on ? "text-ink" : "text-mute hover:text-ink")}
          >
            {on && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-lg border border-line-strong bg-raised shadow-[0_1px_2px_rgba(0,0,0,0.06)]" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- fields ---------------- */

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 flex items-baseline justify-between text-xs text-mute">
        <span>{label}</span>
        {hint && <span className="font-mono text-[10.5px] text-faint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function Input({ mono, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { mono?: boolean }) {
  return (
    <input
      {...p}
      className={cn(
        "h-10 w-full rounded-[10px] border border-line-strong bg-raised px-3 text-sm outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-faint hover:border-faint focus:border-ink",
        mono && "font-mono text-[13px]",
        className,
      )}
    />
  );
}

export function Slider({ value, min, max, step = 1, onChange }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} style={{ ["--fill" as string]: `${((value - min) / (max - min)) * 100}%` }} />;
}

/* ---------------- count-up ---------------- */

export function Count({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const from = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = String(value);
      return;
    }
    const c = animate(from.current, value, {
      duration: 1.1,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        el.textContent = String(Math.round(v));
        from.current = v;
      },
    });
    return () => c.stop();
  }, [value, reduce]);
  return (
    <span ref={ref} className={cn("num", className)}>
      0
    </span>
  );
}
