import { useEffect, useRef, useState } from "react";
import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import land110 from "world-atlas/land-110m.json";
import { CITIES } from "@/lib/catalog";
import { fmtCoord } from "@/lib/exif-read";
import { IconMinus, IconPlus } from "./ui";

type Ring = [number, number][];

let ringsCache: Ring[] | null = null;
function getRings(): Ring[] {
  if (ringsCache) return ringsCache;
  const topo = land110 as unknown as Topology;
  const fc = feature(topo, topo.objects.land as never) as unknown as {
    features?: { geometry: Geo }[];
    geometry?: Geo;
  };
  type Geo = { type: string; coordinates: unknown };
  const geoms: Geo[] = fc.features ? fc.features.map((f) => f.geometry) : fc.geometry ? [fc.geometry] : [];
  const rings: Ring[] = [];
  for (const g of geoms) {
    if (g.type === "Polygon") for (const r of g.coordinates as Ring[]) rings.push(r);
    else if (g.type === "MultiPolygon") for (const p of g.coordinates as Ring[][]) for (const r of p) rings.push(r);
  }
  ringsCache = rings;
  return rings;
}

interface View {
  cx: number;
  cy: number;
  z: number;
}

interface Props {
  lat: number | null;
  lon: number | null;
  onPick: (lat: number, lon: number) => void;
}

const MAX_Z = 40;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function MapPicker({ lat, lon, onPick }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  const view = useRef<View>({ cx: 10, cy: 22, z: 1 });
  const target = useRef<View>({ cx: 10, cy: 22, z: 1 });
  const pin = useRef<{ lat: number; lon: number } | null>(null);
  const dropAt = useRef(0);
  const raf = useRef(0);
  const picked = useRef<string>("");
  const [hint, setHint] = useState(true);
  const [readout, setReadout] = useState("");

  const ppd = (v: View) => (size.current.w / 360) * v.z;

  const constrain = (v: View) => {
    const { w, h } = size.current;
    const p = ppd(v);
    const hx = w / 2 / p;
    const hy = h / 2 / p;
    v.cx = hx >= 180 ? 0 : clamp(v.cx, -180 + hx, 180 - hx);
    v.cy = hy >= 90 ? 0 : clamp(v.cy, -90 + hy, 90 - hy);
    return v;
  };

  const draw = () => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h, dpr } = size.current;
    const v = view.current;
    const p = ppd(v);
    const cs = getComputedStyle(document.documentElement);
    const col = (n: string) => cs.getPropertyValue(n).trim();
    const X = (lo: number) => w / 2 + (lo - v.cx) * p;
    const Y = (la: number) => h / 2 - (la - v.cy) * p;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = col("--raised");
    ctx.fillRect(0, 0, w, h);

    // graticule
    const step = v.z < 3 ? 30 : v.z < 10 ? 10 : 5;
    ctx.lineWidth = 1;
    ctx.strokeStyle = col("--line");
    ctx.beginPath();
    for (let lo = -180; lo <= 180; lo += step) {
      const x = Math.round(X(lo)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let la = -90; la <= 90; la += step) {
      const y = Math.round(Y(la)) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // land
    ctx.beginPath();
    for (const ring of getRings()) {
      for (let i = 0; i < ring.length; i++) {
        const x = X(ring[i][0]);
        const y = Y(ring[i][1]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fillStyle = col("--land");
    ctx.fill("evenodd");
    ctx.strokeStyle = col("--land-line");
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // cities
    ctx.font = "500 10px 'JetBrains Mono', monospace";
    ctx.textBaseline = "middle";
    for (const city of CITIES) {
      const x = X(city.lon);
      const y = Y(city.lat);
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
      ctx.fillStyle = col("--faint");
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
      if (v.z >= 2.4) {
        ctx.fillStyle = col("--mute");
        ctx.fillText(city.name, x + 10, y);
      }
    }

    // pin
    const pn = pin.current;
    if (pn) {
      const x = X(pn.lon);
      const y = Y(pn.lat);
      const t = clamp((performance.now() - dropAt.current) / 420, 0, 1);
      const e = 1 - Math.pow(1 - t, 4);
      const oy = (1 - e) * -16;
      ctx.globalAlpha = e;
      ctx.fillStyle = col("--accent");
      ctx.globalAlpha = 0.18 * e;
      ctx.beginPath();
      ctx.arc(x, y, 14 * e, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = e;
      ctx.fillStyle = col("--accent");
      ctx.beginPath();
      ctx.arc(x, y + oy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col("--raised");
      ctx.beginPath();
      ctx.arc(x, y + oy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  };

  const tick = () => {
    raf.current = 0;
    const v = view.current;
    const t = target.current;
    const k = 0.2;
    // zoom in log space so it feels even
    const lz = Math.log(v.z) + (Math.log(t.z) - Math.log(v.z)) * k;
    v.z = Math.exp(lz);
    v.cx += (t.cx - v.cx) * k;
    v.cy += (t.cy - v.cy) * k;
    constrain(v);
    draw();
    const moving = Math.abs(t.cx - v.cx) > 0.001 / v.z || Math.abs(t.cy - v.cy) > 0.001 / v.z || Math.abs(Math.log(t.z) - Math.log(v.z)) > 0.001 || performance.now() - dropAt.current < 460;
    if (moving) raf.current = requestAnimationFrame(tick);
    else {
      v.cx = t.cx;
      v.cy = t.cy;
      v.z = t.z;
      draw();
    }
  };
  const kick = () => {
    if (!raf.current) raf.current = requestAnimationFrame(tick);
  };

  // sizing
  useEffect(() => {
    const el = wrap.current;
    const c = canvas.current;
    if (!el || !c) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size.current = { w: r.width, h: r.height, dpr };
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      constrain(view.current);
      constrain(target.current);
      draw();
    });
    ro.observe(el);
    const mo = new MutationObserver(draw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      ro.disconnect();
      mo.disconnect();
      cancelAnimationFrame(raf.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // react to external lat/lon changes
  useEffect(() => {
    if (lat === null || lon === null) {
      pin.current = null;
      picked.current = "";
      draw();
      return;
    }
    const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
    const had = !!pin.current;
    pin.current = { lat, lon };
    if (key !== picked.current) {
      dropAt.current = performance.now();
      const z = Math.max(target.current.z, 4);
      target.current = constrain({ cx: lon, cy: lat, z });
      picked.current = key;
      setHint(false);
    } else if (!had) dropAt.current = performance.now();
    kick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lat, lon]);

  // pointer + wheel
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let down: { x: number; y: number; cx: number; cy: number; moved: boolean; id: number } | null = null;

    const geoAt = (x: number, y: number, v: View) => {
      const p = ppd(v);
      const { w, h } = size.current;
      return { lon: v.cx + (x - w / 2) / p, lat: v.cy - (y - h / 2) / p };
    };

    const zoomAt = (x: number, y: number, factor: number) => {
      const t = target.current;
      const g = geoAt(x, y, t);
      const nz = clamp(t.z * factor, 1, MAX_Z);
      const { w, h } = size.current;
      const np = (w / 360) * nz;
      target.current = constrain({ z: nz, cx: g.lon - (x - w / 2) / np, cy: g.lat + (y - h / 2) / np });
      kick();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)));
    };
    const onDown = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      down = { x: e.clientX, y: e.clientY, cx: target.current.cx, cy: target.current.cy, moved: false, id: e.pointerId };
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (down) {
        const dx = e.clientX - down.x;
        const dy = e.clientY - down.y;
        if (!down.moved && Math.hypot(dx, dy) > 4) down.moved = true;
        if (down.moved) {
          const p = ppd(target.current);
          target.current = constrain({ ...target.current, cx: down.cx - dx / p, cy: down.cy + dy / p });
          view.current.cx = target.current.cx;
          view.current.cy = target.current.cy;
          draw();
        }
      }
      const g = geoAt(x, y, view.current);
      if (Math.abs(g.lat) <= 90 && Math.abs(g.lon) <= 180) setReadout(`${fmtCoord(g.lat, "lat")}  ${fmtCoord(g.lon, "lon")}`);
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const wasClick = !down.moved;
      down = null;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (wasClick) {
        const r = el.getBoundingClientRect();
        const g = geoAt(e.clientX - r.left, e.clientY - r.top, view.current);
        if (Math.abs(g.lat) > 90 || Math.abs(g.lon) > 180) return;
        picked.current = `${g.lat.toFixed(5)},${g.lon.toFixed(5)}`;
        pin.current = { lat: g.lat, lon: g.lon };
        dropAt.current = performance.now();
        setHint(false);
        kick();
        onPick(+g.lat.toFixed(5), +g.lon.toFixed(5));
      }
    };
    const onDbl = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, 2.2);
    };
    const onLeave = () => setReadout("");

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("dblclick", onDbl);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("dblclick", onDbl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onPick]);

  const zoom = (f: number) => {
    const { w, h } = size.current;
    const t = target.current;
    const nz = clamp(t.z * f, 1, MAX_Z);
    target.current = constrain({ ...t, z: nz });
    void w;
    void h;
    kick();
  };

  return (
    <div ref={wrap} className="relative h-[220px] w-full overflow-hidden rounded-xl border border-line-strong bg-raised">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full cursor-crosshair touch-none" />
      <div className={`pointer-events-none absolute left-3 top-3 rounded-md bg-ink px-2 py-1 font-mono text-[10.5px] text-on-ink transition-all duration-500 ease-out-quint ${hint ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"}`}>Click to drop a pin</div>
      <div className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-[10.5px] text-mute">{readout}</div>
      <div className="absolute bottom-2 right-2 flex overflow-hidden rounded-lg border border-line-strong bg-raised">
        <button type="button" aria-label="Zoom in" onClick={() => zoom(2)} className="flex h-7 w-7 items-center justify-center text-mute transition-colors hover:bg-ink/[0.07] hover:text-ink active:scale-90">
          <IconPlus size={13} />
        </button>
        <span className="w-px bg-line-strong" />
        <button type="button" aria-label="Zoom out" onClick={() => zoom(0.5)} className="flex h-7 w-7 items-center justify-center text-mute transition-colors hover:bg-ink/[0.07] hover:text-ink active:scale-90">
          <IconMinus size={13} />
        </button>
      </div>
    </div>
  );
}
