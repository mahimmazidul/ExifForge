import { useCallback, useEffect, useRef, useState } from "react";
import { build, type BuildOptions, type BuildResult, type Source } from "./build";
import { readReport } from "./containers";

export const MAX_ITEMS = 20;

export interface Item {
  id: string;
  name: string;
  size: number;
  url: string;
  status: "loading" | "ready" | "error";
  error?: string;
  src?: Source;
}

let counter = 0;
const uid = () => `p${Date.now().toString(36)}${(counter++).toString(36)}`;

const IMAGE_RE = /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i;

export function isImageFile(f: File) {
  return f.type.startsWith("image/") || IMAGE_RE.test(f.name);
}

function decodeSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("decode"));
    img.src = url;
  });
}

export function useItems(onNotice: (msg: string) => void) {
  const [items, setItems] = useState<Item[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const ref = useRef<Item[]>([]);

  const patch = useCallback((id: string, p: Partial<Item>) => {
    ref.current = ref.current.map((i) => (i.id === id ? { ...i, ...p } : i));
    setItems(ref.current);
  }, []);

  const load = useCallback(
    async (file: File, id: string, url: string) => {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const report = readReport(bytes);
        const { width, height } = await decodeSize(url);
        patch(id, { status: "ready", src: { blob: file, bytes, report, width, height } });
      } catch {
        const heic = /\.(heic|heif)$/i.test(file.name) || /heic|heif/.test(file.type);
        patch(id, {
          status: "error",
          error: heic ? "This browser can't open HEIC files. Convert the photo to JPEG first, or try Safari." : "This file couldn't be opened as an image.",
        });
      }
    },
    [patch],
  );

  const add = useCallback(
    (incoming: File[]) => {
      const imgs = incoming.filter(isImageFile);
      if (!imgs.length) {
        if (incoming.length) onNotice("That doesn't look like an image.");
        return;
      }
      const room = MAX_ITEMS - ref.current.length;
      const take = imgs.slice(0, Math.max(0, room));
      if (imgs.length > take.length) onNotice(`A batch holds ${MAX_ITEMS} photos. Extra files were skipped.`);
      if (!take.length) return;
      const fresh: Item[] = take.map((f) => ({ id: uid(), name: f.name || "pasted-image.png", size: f.size, url: URL.createObjectURL(f), status: "loading" }));
      const wasEmpty = ref.current.length === 0;
      ref.current = [...ref.current, ...fresh];
      setItems(ref.current);
      if (wasEmpty) setActiveId(fresh[0].id);
      take.forEach((f, i) => load(f, fresh[i].id, fresh[i].url));
    },
    [load, onNotice],
  );

  const remove = useCallback((id: string) => {
    const target = ref.current.find((i) => i.id === id);
    if (target) URL.revokeObjectURL(target.url);
    ref.current = ref.current.filter((i) => i.id !== id);
    setItems(ref.current);
    setActiveId((a) => (a === id ? (ref.current[0]?.id ?? null) : a));
  }, []);

  const clear = useCallback(() => {
    ref.current.forEach((i) => URL.revokeObjectURL(i.url));
    ref.current = [];
    setItems([]);
    setActiveId(null);
  }, []);

  return { items, activeId, setActiveId, add, remove, clear };
}

export interface BuildState {
  result: BuildResult | null;
  busy: boolean;
  error: string | null;
}

/** Debounced build that keeps the previous result on screen while the next one renders. */
export function useBuild(src: Source | undefined, opt: BuildOptions | null, delay = 120): BuildState {
  const [state, setState] = useState<BuildState>({ result: null, busy: false, error: null });
  const key = JSON.stringify(opt);
  const srcRef = useRef(src);
  srcRef.current = src;

  useEffect(() => {
    if (!src || !opt) {
      setState({ result: null, busy: false, error: null });
      return;
    }
    let dead = false;
    setState((s) => ({ ...s, busy: true, error: null }));
    const t = setTimeout(async () => {
      try {
        const r = await build(src, opt);
        if (!dead) setState({ result: r, busy: false, error: null });
      } catch (e) {
        if (!dead) setState((s) => ({ ...s, busy: false, error: e instanceof Error ? e.message : "Something went wrong." }));
      }
    }, delay);
    return () => {
      dead = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, key, delay]);

  return state;
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function baseName(name: string) {
  return name.replace(/\.[^.]+$/, "");
}
