import { useState } from "react";
import { cn } from "@/utils/cn";
import { Button, IconArrow, IconImage, Kbd } from "./ui";

const SPECIMEN: [string, string][] = [
  ["Make", "Apple"],
  ["Model", "iPhone 15 Pro"],
  ["Lens", "iPhone 15 Pro back triple camera 6.765mm f/1.78"],
  ["Taken", "2024-08-14 18:42:07 −04:00"],
  ["GPS latitude", "47.60621° N"],
  ["GPS longitude", "122.33207° W"],
  ["Altitude", "22.4 m"],
  ["Body serial", "F2LXK3QH9T"],
  ["Owner", "J. Marlowe"],
  ["Software", "17.5.1"],
];

export function Welcome({ onPick, onSample, busy }: { onPick: () => void; onSample: () => void; busy: boolean }) {
  const [hot, setHot] = useState(false);
  return (
    <div className="mx-auto grid min-h-full w-full max-w-[1240px] items-center gap-12 px-6 pb-16 pt-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-20 lg:px-10">
      <div>
        <p className="rise mb-6 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-mute" style={{ ["--d" as string]: "0.05s" }}>
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          Runs in this tab · nothing is uploaded
        </p>
        <h1 className="rise max-w-[11ch] text-[clamp(2.75rem,6.4vw,5rem)] font-semibold leading-[0.98] tracking-[-0.035em]" style={{ ["--d" as string]: "0.1s" }}>
          Photos carry more than pixels.
        </h1>
        <p className="rise mt-6 max-w-[46ch] text-[17px] leading-relaxed text-mute" style={{ ["--d" as string]: "0.18s" }}>
          ExifForge strips the location, device, time and author details out of your JPEG, PNG and WebP files. Then you can write back only what you choose.
        </p>

        <div className="rise mt-10" style={{ ["--d" as string]: "0.26s" }}>
          <button
            type="button"
            onClick={onPick}
            onDragEnter={() => setHot(true)}
            onDragLeave={() => setHot(false)}
            onDrop={() => setHot(false)}
            className={cn(
              "group flex w-full max-w-[520px] items-center gap-5 rounded-2xl border bg-raised p-5 text-left transition-[transform,border-color,box-shadow] duration-500 ease-out-quint hover:border-ink active:scale-[0.99]",
              hot ? "scale-[1.015] border-ink shadow-[0_20px_50px_-20px_rgba(0,0,0,0.35)]" : "border-line-strong",
            )}
          >
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-ink text-on-ink transition-transform duration-500 ease-out-quint group-hover:-translate-y-0.5">
              <IconImage size={22} />
            </span>
            <span className="min-w-0">
              <span className="block text-[17px] font-semibold tracking-tight">Choose photos</span>
              <span className="mt-0.5 block text-[13px] text-mute">
                <span className="sm:hidden">Pick from your library or files</span>
                <span className="hidden sm:inline">
                  Drop anywhere, paste, or press <Kbd>O</Kbd>
                </span>
              </span>
            </span>
            <IconArrow size={18} className="ml-auto shrink-0 text-faint transition-all duration-500 ease-out-quint group-hover:translate-x-1 group-hover:text-ink" />
          </button>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 text-[13px] text-mute">
            <Button variant="ghost" size="sm" onClick={onSample} disabled={busy} className="-ml-3">
              Try a sample photo
            </Button>
            <span className="text-faint">·</span>
            <span className="font-mono text-[11.5px]">JPEG PNG WebP · up to 20 at once</span>
          </div>
        </div>
      </div>

      <div className="rise hidden md:block" style={{ ["--d" as string]: "0.35s" }} aria-hidden>
        <div className="overflow-hidden rounded-2xl border border-line-strong bg-raised shadow-[0_30px_70px_-40px_rgba(0,0,0,0.35)]">
          <div className="flex items-center justify-between border-b border-line px-5 py-3 font-mono text-[11.5px] text-mute">
            <span>IMG_4821.HEIC</span>
            <span>3.8 MB</span>
          </div>
          <div className="space-y-px px-5 py-4 font-mono text-[12.5px]">
            {SPECIMEN.map(([k, v], i) => (
              <div key={k} className="grid grid-cols-[112px_1fr] items-center gap-3 py-[5px]">
                <span className="text-faint">{k}</span>
                <span className="redact min-w-0">
                  <span className="block truncate">{v}</span>
                  <span className="bar specimen-bar" style={{ ["--d" as string]: `${0.9 + i * 0.11}s` }} />
                </span>
              </div>
            ))}
          </div>
          <div className="border-t border-line px-5 py-3 font-mono text-[11.5px] text-faint">Sample readout, not your data</div>
        </div>
      </div>
    </div>
  );
}
