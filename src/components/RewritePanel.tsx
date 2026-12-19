import { AnimatePresence, motion } from "motion/react";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { CITIES, DEVICES, findDevice } from "@/lib/catalog";
import { readReport } from "@/lib/containers";
import {
  check,
  cityProfile,
  currentLocalInput,
  deviceProfile,
  lensFor,
  lensProfile,
  loadPresets,
  pinProfile,
  profileFromSummary,
  randomSetup,
  resolveOffset,
  savePresets,
  suggestExposure,
  utcLabel,
  validCoord,
  type Preset,
  type Profile,
  type Sections,
  type Settings,
} from "@/lib/profile";
import { cn } from "@/utils/cn";
import { MapPicker } from "./MapPicker";
import { Picker } from "./Picker";
import { Kicker, PanelBody, PanelFooter } from "./panel";
import { Button, Field, IconArrow, IconBack, IconDice, IconImage, IconInfo, IconPlus, IconWarn, IconX, Input, Toggle } from "./ui";

interface Props {
  settings: Settings;
  setSettings: (u: (s: Settings) => Settings) => void;
  notify: (m: string) => void;
  onBack: () => void;
  onNext: () => void;
}

function Section({ title, summary, on, onToggle, children }: { title: string; summary: string; on: boolean; onToggle: (v: boolean) => void; children: ReactNode }) {
  return (
    <div className={cn("rounded-2xl border bg-raised transition-[border-color] duration-500 ease-out-quint", on ? "border-line-strong" : "border-line")}>
      <div className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5" onClick={() => onToggle(!on)}>
        <div className="min-w-0">
          <div className="text-sm font-medium">{title}</div>
          <div className="truncate text-xs text-mute">{summary}</div>
        </div>
        <span onClick={(e) => e.stopPropagation()}>
          <Toggle checked={on} onChange={onToggle} label={`Write ${title.toLowerCase()}`} />
        </span>
      </div>
      <AnimatePresence initial={false}>
        {on && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
            <div className="space-y-3.5 px-4 pb-4 pt-1">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ToggleRow({ title, summary, on, onChange }: { title: string; summary: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className={cn("flex w-full items-start justify-between gap-4 rounded-2xl border bg-raised px-4 py-3.5 text-left transition-[border-color] duration-500 ease-out-quint hover:border-ink", on ? "border-line-strong" : "border-line")}>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-mute">{summary}</span>
      </span>
      <span className={cn("relative mt-1 h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-300 ease-out-quint", on ? "bg-ink" : "bg-line-strong")}>
        <span className={cn("absolute left-[3px] top-[3px] h-4 w-4 rounded-full transition-transform duration-300 ease-out-quint", on ? "translate-x-4 bg-on-ink" : "translate-x-0 bg-raised")} />
      </span>
    </button>
  );
}

export function RewritePanel({ settings, setSettings, notify, onBack, onNext }: Props) {
  const { profile: p, sections } = settings;
  const refInput = useRef<HTMLInputElement>(null);
  const [presets, setPresets] = useState<Preset[]>(loadPresets);
  const [naming, setNaming] = useState(false);
  const [presetName, setPresetName] = useState("");

  const patch = useCallback((x: Partial<Profile>) => setSettings((s) => ({ ...s, profile: { ...s.profile, ...x } })), [setSettings]);
  const toggle = (k: keyof Sections) => (v: boolean) => setSettings((s) => ({ ...s, sections: { ...s.sections, [k]: v } }));
  const set = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement>) => patch({ [k]: e.target.value });

  const { device, lens } = lensFor(p);
  const notes = useMemo(() => check(settings), [settings]);
  const coord = validCoord(p.lat, p.lon);

  const onPick = useCallback((lat: number, lon: number) => {
    setSettings((s) => ({ ...s, profile: { ...s.profile, ...pinProfile(lat, lon) } }));
  }, [setSettings]);

  const deviceOptions = useMemo(
    () => DEVICES.map((d) => ({ value: d.id, label: d.name, sub: `${d.make} · ${d.model}`, group: d.kind === "phone" ? "Phones" : "Cameras" })),
    [],
  );

  const readReference = async (file: File) => {
    try {
      const rep = readReport(new Uint8Array(await file.arrayBuffer()));
      if (!rep.summary) return notify("No camera metadata found in that photo.");
      const { profile, sections: sec } = profileFromSummary(rep.summary);
      const n = Object.keys(sec).length;
      if (!n) return notify("No camera metadata found in that photo.");
      setSettings((s) => ({ ...s, profile: { ...s.profile, ...profile }, sections: { ...s.sections, ...sec } as Sections }));
      notify(`Copied ${n} section${n > 1 ? "s" : ""} from ${file.name}.`);
    } catch {
      notify("Couldn't read that photo.");
    }
  };

  const savePreset = () => {
    const name = presetName.trim();
    if (!name) return setNaming(false);
    const next = [...presets, { id: `${Date.now()}`, name, sections: settings.sections, profile: settings.profile }];
    setPresets(next);
    savePresets(next);
    setNaming(false);
    setPresetName("");
  };
  const removePreset = (id: string) => {
    const next = presets.filter((x) => x.id !== id);
    setPresets(next);
    savePresets(next);
  };
  const anyOn = Object.values(sections).some(Boolean);

  const sum = {
    device: sections.device && (p.model || p.make) ? [p.make, p.model].filter(Boolean).join(" ") : "Camera, lens and software",
    exposure: sections.exposure && (p.shutter || p.aperture || p.iso) ? [p.shutter && `${p.shutter}`, p.aperture && `ƒ/${p.aperture}`, p.iso && `ISO ${p.iso}`].filter(Boolean).join("  ") : "Shutter, aperture, ISO, focal length",
    time: sections.time && p.date ? p.date.replace("T", "  ") : "When it was taken",
    location: sections.location && coord ? `${p.place ? p.place + " · " : ""}${coord.lat.toFixed(3)}, ${coord.lon.toFixed(3)}` : "Where it was taken",
    credit: sections.credit && (p.artist || p.copyright) ? p.artist || p.copyright : "Artist and copyright",
  };

  return (
    <>
      <PanelBody className="pb-3">
        <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">Write back only what you choose.</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-mute">Every section is off. Turn one on and the exported file gets fresh values instead of the originals.</p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => refInput.current?.click()}>
            <IconImage size={14} />
            Copy from a photo
          </Button>
          <input ref={refInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) readReference(f); }} />
          {presets.map((pr) => (
            <span key={pr.id} className="group relative">
              <button
                type="button"
                onClick={() => {
                  setSettings((s) => ({ ...s, sections: pr.sections, profile: pr.profile }));
                  notify(`Loaded “${pr.name}”.`);
                }}
                className="h-8 rounded-lg border border-line-strong bg-bg px-3 pr-3 text-[13px] transition-[transform,border-color,padding] duration-300 ease-out-quint hover:border-ink active:scale-95 group-hover:pr-7"
              >
                {pr.name}
              </button>
              <button type="button" aria-label={`Delete ${pr.name}`} onClick={() => removePreset(pr.id)} className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-faint opacity-0 transition-all duration-300 hover:text-ink group-hover:opacity-100">
                <IconX size={11} />
              </button>
            </span>
          ))}
          <Button size="sm" variant="secondary" onClick={() => {
            const r = randomSetup();
            setSettings((v) => ({ ...v, profile: { ...v.profile, ...r.profile }, sections: r.sections }));
            notify("Random setup applied.");
          }}>
            <IconDice size={13} />
            Random
          </Button>
          {naming ? (
            <form onSubmit={(e) => { e.preventDefault(); savePreset(); }} className="flex items-center gap-1">
              <input autoFocus value={presetName} onChange={(e) => setPresetName(e.target.value)} onBlur={() => !presetName && setNaming(false)} placeholder="Name this setup" className="h-8 w-36 rounded-lg border border-ink bg-raised px-2.5 text-[13px] outline-none" />
            </form>
          ) : (
            <Button size="sm" variant="ghost" disabled={!anyOn} onClick={() => setNaming(true)} title={anyOn ? "Save these settings" : "Turn on a section first"}>
              <IconPlus size={13} />
              Save setup
            </Button>
          )}
        </div>
      </PanelBody>

      <div className="space-y-2.5 px-5 pb-5 sm:px-6">
        {/* DEVICE */}
        <Section title="Device & lens" summary={sum.device} on={sections.device} onToggle={toggle("device")}>
          <Field label="Device">
            <Picker value={p.deviceId} options={deviceOptions} placeholder="Choose a device" onChange={(id) => { const d = findDevice(id); if (d) patch(deviceProfile(d)); }} />
          </Field>
          {device ? (
            <Field label="Lens">
              <Picker
                value={p.lensId}
                searchable={false}
                options={device.lenses.map((l) => ({ value: l.id, label: l.name, sub: l.fmin === l.fmax ? `${l.fmin} mm · ƒ/${l.amin}` : `${l.fmin}–${l.fmax} mm · ƒ/${l.amin}${l.amax !== l.amin ? `–${l.amax}` : ""}` }))}
                placeholder="Choose a lens"
                onChange={(id) => { const l = device.lenses.find((x) => x.id === id); if (l) patch(lensProfile(l)); }}
              />
            </Field>
          ) : (
            <Field label="Lens model">
              <Input value={p.lensModel} onChange={set("lensModel")} placeholder="Optional" />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Make">
              <Input value={p.make} onChange={set("make")} />
            </Field>
            <Field label="Model">
              <Input value={p.model} onChange={set("model")} />
            </Field>
          </div>
          <Field label="Software">
            <Input value={p.software} onChange={set("software")} placeholder="Optional" />
          </Field>
        </Section>

        {/* EXPOSURE */}
        <Section title="Exposure" summary={sum.exposure} on={sections.exposure} onToggle={toggle("exposure")}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Shutter" hint="s">
              <Input mono value={p.shutter} onChange={set("shutter")} placeholder="1/250" inputMode="text" />
            </Field>
            <Field label="Aperture" hint="ƒ/">
              <Input mono value={p.aperture} onChange={set("aperture")} placeholder="1.8" inputMode="decimal" />
            </Field>
            <Field label="ISO">
              <Input mono value={p.iso} onChange={set("iso")} placeholder="100" inputMode="numeric" />
            </Field>
            <Field label="Focal length" hint="mm">
              <Input mono value={p.focal} onChange={set("focal")} placeholder="24" inputMode="decimal" />
            </Field>
            <Field label="35mm equivalent" hint="mm">
              <Input mono value={p.focal35} onChange={set("focal35")} placeholder="24" inputMode="numeric" />
            </Field>
            <div className="flex items-end">
              <Button size="md" className="w-full" onClick={() => patch(suggestExposure(p))}>
                <IconDice size={14} />
                Suggest
              </Button>
            </div>
          </div>
          {lens && <p className="text-xs text-mute">Suggestions stay inside what {lens.name.split(" ").slice(0, 4).join(" ")} can do.</p>}
        </Section>

        {/* TIME */}
        <Section title="Date & time" summary={sum.time} on={sections.time} onToggle={toggle("time")}>
          <Field label="Taken" hint={`local time · ${utcLabel(resolveOffset(settings))}`}>
            <div className="flex gap-2">
              <Input type="datetime-local" step={1} value={p.date} onChange={set("date")} className="font-mono text-[13px]" />
              <Button onClick={() => patch({ date: currentLocalInput() })}>Now</Button>
            </div>
          </Field>
        </Section>

        {/* LOCATION */}
        <Section title="Location" summary={sum.location} on={sections.location} onToggle={toggle("location")}>
          <MapPicker lat={coord?.lat ?? null} lon={coord?.lon ?? null} onPick={onPick} />
          <div className="flex flex-wrap gap-1.5">
            {CITIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => patch(cityProfile(c))}
                className={cn("h-7 rounded-full border px-2.5 text-xs transition-[transform,background-color,border-color,color] duration-300 ease-out-quint active:scale-95", p.place === c.name ? "border-ink bg-ink text-on-ink" : "border-line-strong text-mute hover:border-ink hover:text-ink")}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Latitude">
              <Input mono value={p.lat} onChange={(e) => patch({ lat: e.target.value, place: "", tzName: "" })} placeholder="40.71280" inputMode="decimal" />
            </Field>
            <Field label="Longitude">
              <Input mono value={p.lon} onChange={(e) => patch({ lon: e.target.value, place: "", tzName: "" })} placeholder="-74.00600" inputMode="decimal" />
            </Field>
          </div>
        </Section>

        {/* CREDIT */}
        <Section title="Credit" summary={sum.credit} on={sections.credit} onToggle={toggle("credit")}>
          <Field label="Artist">
            <Input value={p.artist} onChange={set("artist")} placeholder="Name" />
          </Field>
          <Field label="Copyright">
            <Input value={p.copyright} onChange={set("copyright")} placeholder="© Year Name" />
          </Field>
        </Section>
      </div>

      <div className="px-5 pb-5 sm:px-6">
        <Kicker className="mb-2">Processing · changes pixels</Kicker>
        <div className="space-y-2">
          <ToggleRow
            title="Photo Finish pipeline"
            summary="Balances grain between the centre and the edges, adds a soft vignette, re-encodes at Q92 and tags the file sRGB."
            on={settings.finish}
            onChange={(v) => setSettings((s) => ({ ...s, finish: v }))}
          />
          <ToggleRow
            title="Forensic Resistance"
            summary="Re-encodes at Q94, randomises the sub-second timestamps and nudges the frame by a pixel."
            on={settings.forensic}
            onChange={(v) => setSettings((s) => ({ ...s, forensic: v }))}
          />
        </div>
        {(settings.finish || settings.forensic) && (
          <p className="mt-2.5 text-xs leading-relaxed text-mute">
            Both re-encode the image, so pixels change and the file is rebuilt even on <span className="font-mono">Original</span> format.
          </p>
        )}
      </div>

      <AnimatePresence initial={false}>
        {notes.length > 0 && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
            <div className="px-5 pb-5 sm:px-6">
              <Kicker className="mb-2">Sanity check</Kicker>
              <ul className="space-y-1.5">
                {notes.map((n, i) => (
                  <li key={n.text + i} className={cn("flex items-start gap-2 text-[13px]", n.level === "warn" ? "text-ink" : "text-mute")}>
                    {n.level === "warn" ? <IconWarn size={14} className="mt-[3px] shrink-0 text-accent" /> : <IconInfo size={14} className="mt-[3px] shrink-0" />}
                    {n.text}
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <PanelFooter>
        <Button variant="ghost" onClick={onBack}>
          <IconBack size={15} />
          Back
        </Button>
        <Button variant="primary" className="flex-1" onClick={onNext}>
          {anyOn ? "Review & export" : "Skip, export clean"}
          <IconArrow size={15} />
        </Button>
      </PanelFooter>
    </>
  );
}
