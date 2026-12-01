"use client";

import { Term } from "@/components/term-info";
import { type ReactNode, useState } from "react";
import { Card, CardBody, CardHeader, Input, Label, Select } from "@/components/ui";
import { CATALOG } from "@/lib/engine/simulate/catalog";
import {
  clampField,
  clampQps,
  ENUM_FIELDS,
  type EnumField,
  FIELD_GROUPS,
  NUMBER_FIELDS,
  type NumberField,
  type PresetKey,
  PRESET_INFO,
  PRESETS,
  QPS_MAX,
  type SimInputs,
} from "@/lib/engine/simulate/inputs";

/**
 * One form field laid out on its parent's grid rows (label, control, hint), so controls in
 * the same row line up even when a neighbour's label wraps or only one of them has a hint.
 * The parent grid must have no row gap; the field's bottom padding spaces the rows.
 */
function Field({ id, label, term, hint, children }: { id: string; label: ReactNode; term?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="row-span-3 grid min-w-0 grid-rows-subgrid pb-3">
      <div className="self-end">
        <Label htmlFor={id} term={term}>{label}</Label>
      </div>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Two-column grid for `Field`s. Its reduced bottom padding offsets the last row's own. */
const FIELD_GRID = "grid grid-cols-2 gap-x-3 pb-1";

interface NumberInputProps {
  id: string;
  label: string;
  unit?: string;
  hint?: string;
  step: number;
  min: number;
  max: number;
  value: number | null;
  placeholder?: string;
  optional?: boolean;
  slider?: NumberField["slider"];
  normalize: (n: number) => number;
  onChange: (v: number | null) => void;
}

/** Keeps the raw text while focused, so partial input like "1." isn't clobbered by clamping. */
function NumberInput({ id, label, unit, hint, step, min, max, value, placeholder, optional, slider, normalize, onChange }: NumberInputProps) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : value === null ? "" : String(value);
  // "Monthly active users (users)" says the same thing twice.
  const showUnit = unit && unit !== "users";
  return (
    <Field
      id={id}
      hint={hint}
      term={unit === "q/s" ? "Queries per second" : label}
      label={
        <>
          {label}
          {showUnit ? <span className="font-normal text-faint"> ({unit})</span> : null}
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <Input
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          max={max}
          placeholder={placeholder}
          value={shown}
          onFocus={() => {
            setText(value === null ? "" : String(value));
            setFocused(true);
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            const raw = e.target.value;
            setText(raw);
            if (raw.trim() === "") {
              if (optional) onChange(null);
              return;
            }
            const n = Number(raw);
            if (Number.isFinite(n)) onChange(normalize(n));
          }}
        />
        {slider ? <RangeSlider label={label} slider={slider} value={value} onChange={(n) => onChange(normalize(n))} /> : null}
      </div>
    </Field>
  );
}

/** Slider over a practical range; log-scaled ranges map position to value exponentially. */
function RangeSlider({ label, slider, value, onChange }: { label: string; slider: NonNullable<NumberField["slider"]>; value: number | null; onChange: (n: number) => void }) {
  const { min, max, step, log } = slider;
  const toPos = (v: number) => {
    const c = Math.min(max, Math.max(min, v));
    return log ? (Math.log(c) - Math.log(min)) / (Math.log(max) - Math.log(min)) : (c - min) / (max - min);
  };
  const fromPos = (p: number) => {
    const raw = log ? Math.exp(Math.log(min) + p * (Math.log(max) - Math.log(min))) : min + p * (max - min);
    if (log) {
      // Round to 2 significant figures so log sliders land on tidy numbers.
      const mag = 10 ** (Math.floor(Math.log10(raw)) - 1);
      return Math.min(max, Math.max(min, Math.round(raw / mag) * mag));
    }
    return Math.min(max, Math.max(min, Math.round(raw / step) * step));
  };
  return (
    <input
      type="range"
      aria-label={`${label} slider`}
      className="h-4 w-full cursor-pointer accent-accent"
      min={0}
      max={1000}
      step={1}
      value={Math.round(toPos(value ?? min) * 1000)}
      onChange={(e) => onChange(Number(fromPos(Number(e.target.value) / 1000).toFixed(6)))}
    />
  );
}

function FieldInput({ field, inputs, onChange }: { field: NumberField; inputs: SimInputs; onChange: (next: SimInputs) => void }) {
  return (
    <NumberInput
      id={`sim-${field.url}`}
      label={field.label}
      unit={field.unit}
      hint={field.hint}
      step={field.step}
      min={field.min}
      max={field.max}
      value={inputs[field.name]}
      optional={field.optional}
      slider={field.slider}
      normalize={(n) => clampField(field, n)}
      onChange={(v) => onChange({ ...inputs, [field.name]: v } as SimInputs)}
    />
  );
}

function EnumInput({
  field,
  inputs,
  onChange,
  disabled,
  hint,
  value,
}: {
  field: EnumField;
  inputs: SimInputs;
  onChange: (next: SimInputs) => void;
  disabled?: boolean;
  hint?: string;
  /** Shown instead of the stored value, e.g. while another choice pins this one. */
  value?: string;
}) {
  const id = `sim-${field.url}`;
  return (
    <Field id={id} label={field.label} hint={hint}>
      <Select
        id={id}
        value={value ?? inputs[field.name]}
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange({ ...inputs, [field.name]: e.target.value } as SimInputs)}
      >
        {field.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Stack choices that apply to every plan on the comparison page. */
const ROUTING_FIELDS = new Set<string>(["compute", "cache", "host", "fileStore"]);

/** The stack, grouped by what each service does. */
const STACK_CATEGORIES: { label: string; fields: string[] }[] = [
  { label: "Database & backend", fields: ["supabase", "compute", "firebase", "db"] },
  { label: "Hosting", fields: ["vercel", "seats", "cloudflare", "host"] },
  { label: "Cache", fields: ["cache"] },
  { label: "File storage", fields: ["fileStore"] },
];

export function SimulatorForm({
  inputs,
  edited,
  onChange,
  onPreset,
  stackFields = "all",
}: {
  inputs: SimInputs;
  edited: boolean;
  onChange: (next: SimInputs) => void;
  onPreset: (preset: PresetKey) => void;
  /** "routing": only choices that apply to every plan, for the plan comparison. */
  stackFields?: "all" | "routing";
}) {
  const [stackTab, setStackTab] = useState("supabase");
  const seats = NUMBER_FIELDS.find((f) => f.name === "seats")!;
  const routing = stackFields === "routing";
  // Only the sizes the current plan can use: Free runs on its single size, everything else on the paid ones.
  const planSizes = CATALOG.compute.filter((c) => (inputs.supabase === "free" ? c.key === CATALOG.freeCompute : c.key !== CATALOG.freeCompute));
  // The comparison prices both Free (Nano) and the paid sizes, so it lists capacity for every size.
  const capacitySizes = routing ? CATALOG.compute : planSizes;
  const bothBackends = inputs.supabase !== "off" && inputs.firebase !== "off";
  // Compute is pinned while it can't change the price; the comparison prices every plan, so it never pins.
  // With Firebase holding the database and files on Supabase, Supabase is priced at its smallest size
  // for the plan. With files elsewhere too, Supabase isn't priced at all, so compute stays editable.
  const filesOnly = !routing && bothBackends && inputs.db === "firebase" && inputs.fileStore === "supabase";
  const freeCompute = !routing && inputs.supabase === "free";
  const pinnedCompute = filesOnly || freeCompute ? planSizes[0].key : undefined;
  const computeHint = filesOnly ? "Supabase only stores files" : freeCompute ? "Free uses Nano" : undefined;
  const stack = ENUM_FIELDS.filter((f) => (routing ? ROUTING_FIELDS.has(f.name) : f.name !== "db" || bothBackends));
  const tabs = STACK_CATEGORIES.map((c) => ({
    ...c,
    key: c.fields[0],
    fields: c.fields.filter((n) => (n === "seats" ? routing || inputs.vercel === "pro" : stack.some((f) => f.name === n))),
  })).filter((c) => c.fields.length > 0);
  const activeTab = tabs.find((t) => t.key === stackTab) ?? tabs[0];
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title="Starting point"
          actions={
            edited ? (
              <button type="button" onClick={() => onPreset(inputs.preset)} className="text-xs font-medium text-accent hover:underline">
                Reset to preset
              </button>
            ) : null
          }
        />
        <CardBody>
          <Label htmlFor="sim-preset">Preset</Label>
          <Select id="sim-preset" value={inputs.preset} onChange={(e) => onPreset(e.target.value as PresetKey)}>
            {PRESETS.map((p) => (
              <option key={p} value={p}>
                {PRESET_INFO[p].label}
              </option>
            ))}
          </Select>
          <p className="mt-1.5 text-xs text-muted">{PRESET_INFO[inputs.preset].description}</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={routing ? "Routing" : "Stack"}
          description={routing ? "Every plan is compared, so there's no plan to pick. These choices apply to all of them." : "Turn on the services you use."}
        />
        <div role="tablist" aria-label="Stack category" className="flex gap-1 overflow-x-auto border-b border-border px-2">
          {tabs.map((t) => (
            <button
              key={t.label}
              type="button"
              role="tab"
              id={`stack-tab-${t.key}`}
              aria-selected={t.key === activeTab.key}
              aria-controls="stack-panel"
              onClick={() => setStackTab(t.key)}
              className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                t.key === activeTab.key ? "border-accent text-text" : "border-transparent text-muted hover:text-text"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <CardBody className={FIELD_GRID}>
          <div id="stack-panel" role="tabpanel" aria-labelledby={`stack-tab-${activeTab.key}`} className="contents">
            {activeTab.fields.map((name) => {
              if (name === "seats") return <FieldInput key={name} field={seats} inputs={inputs} onChange={onChange} />;
              const f = stack.find((e) => e.name === name);
              return f ? (
                <EnumInput
                  key={f.name}
                  field={f}
                  inputs={inputs}
                  onChange={onChange}
                  disabled={f.name === "compute" && pinnedCompute !== undefined}
                  hint={f.name === "compute" ? computeHint : undefined}
                  value={f.name === "compute" ? pinnedCompute : undefined}
                />
              ) : null;
            })}
          </div>
        </CardBody>
      </Card>

      {FIELD_GROUPS.filter((g) => g.key !== "assumptions").map((group) => (
        <Card key={group.key}>
          <CardHeader title={group.label} />
          <CardBody className={FIELD_GRID}>
            {NUMBER_FIELDS.filter((f) => f.group === group.key).map((f) => (
              <FieldInput key={f.name} field={f} inputs={inputs} onChange={onChange} />
            ))}
          </CardBody>
        </Card>
      ))}

      <Card>
        <details>
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-text">Assumptions</summary>
          <div className={`${FIELD_GRID} border-t border-border p-4`}>
            {NUMBER_FIELDS.filter((f) => f.group === "assumptions").map((f) => (
              <FieldInput key={f.name} field={f} inputs={inputs} onChange={onChange} />
            ))}
            <p className="col-span-2 mt-2 mb-3 text-xs text-muted">
              <Term>Planning capacity</Term> per compute size, in queries/sec. Supabase doesn&apos;t publish these figures; they&apos;re rules of thumb you can tune to your own queries.
            </p>
            {capacitySizes.map((size) => (
              <NumberInput
                key={size.key}
                id={`sim-qps-${size.key}`}
                label={size.label}
                unit="q/s"
                step={1}
                min={1}
                max={QPS_MAX}
                placeholder={String(size.planningQps)}
                value={inputs.planningQps[size.key] ?? null}
                optional
                normalize={clampQps}
                onChange={(v) => {
                  const planningQps = { ...inputs.planningQps };
                  if (v === null) delete planningQps[size.key];
                  else planningQps[size.key] = v;
                  onChange({ ...inputs, planningQps });
                }}
              />
            ))}
          </div>
        </details>
      </Card>
    </div>
  );
}
