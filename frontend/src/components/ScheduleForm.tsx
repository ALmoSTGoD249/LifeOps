import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, ErrorNote, Field, SelectField, TextArea } from "./ui";
import { FREQS } from "../lib/tasks";
import { PRIORITY_LABEL, useMembers } from "../lib/incidents";
import { Schedule, useAssetOptions } from "../lib/household";

const toLocal = (iso: string | null) => { if (!iso) return ""; const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "Z"); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export default function ScheduleForm({ initial, presetAsset, busy, error, submitLabel, onSubmit, onCancel }: { initial?: Schedule; presetAsset?: string; busy: boolean; error?: string; submitLabel: string; onSubmit: (b: object) => void; onCancel: () => void }) {
  const assets = useAssetOptions().data ?? [];
  const members = useMembers().data ?? [];
  const [v, setV] = useState({ name: initial?.name ?? "", description: initial?.description ?? "", asset: initial?.asset?.number ?? presetAsset ?? "", frequency: initial?.frequency ?? "monthly", interval: initial?.interval ?? 1,
    due: toLocal(initial?.next_due ?? null), lead: initial?.lead_days ?? 3, fromCompletion: initial?.from_completion ?? false, priority: initial?.priority ?? 3, assignee: initial?.assigned_to?.id ?? "", active: initial?.is_active ?? true,
    checklist: (initial?.checklist ?? []).join("\n") });
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((p) => ({ ...p, [k]: val }));
  const nameErr = touched && v.name.trim().length < 2 ? "Enter at least 2 characters" : undefined;
  const dueErr = touched && !v.due ? "Choose when it is next due" : undefined;
  const errorRef = useRef<HTMLFormElement>(null);
  const errorAnimation = useRef<Animation | null>(null);
  useEffect(() => {
    errorAnimation.current?.cancel();
    errorAnimation.current = null;
    if ((!nameErr && !dueErr) || !errorRef.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = errorRef.current.animate(
      [{ transform: "translateX(0)" }, { transform: "translateX(-3px)" }, { transform: "translateX(3px)" }, { transform: "translateX(0)" }],
      { duration: 180, easing: "ease-out", fill: "both" },
    );
    errorAnimation.current = animation;
    return () => animation.cancel();
  }, [nameErr, dueErr]);
  const submit = (e: FormEvent) => {
    e.preventDefault(); setTouched(true);
    if (v.name.trim().length < 2 || !v.due) return;
    const due = new Date(v.due).toISOString();
    onSubmit({ name: v.name.trim(), description: v.description, asset_number: v.asset || null, frequency: v.frequency, interval: v.interval, lead_days: v.lead, from_completion: v.fromCompletion, priority: v.priority,
      assigned_to_id: v.assignee || null, is_active: v.active, checklist: v.checklist.split("\n").map((s) => s.trim()).filter(Boolean), ...(initial ? { next_due: due } : { first_due: due }) });
  };
  const sectionTitle = "text-[11px] font-semibold uppercase tracking-[0.08em] text-muted";
  return (
    <form ref={errorRef} onSubmit={submit} className="space-y-5">
      <section aria-labelledby="schedule-form-basics" className="space-y-3">
        <h3 id="schedule-form-basics" className={sectionTitle}>Schedule</h3>
        <Field label="Name" required maxLength={200} autoFocus value={v.name} error={nameErr} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Replace water purifier filter" />
        <TextArea label="Description" value={v.description} onChange={(e) => set("description", e.target.value)} />
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Asset" value={v.asset} onChange={(e) => set("asset", e.target.value)}><option value="">None</option>{assets.map((a) => <option key={a.number} value={a.number}>{a.number} {a.name}</option>)}</SelectField>
          <SelectField label="Assigned to" value={v.assignee} onChange={(e) => set("assignee", e.target.value)}><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</SelectField>
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Repeats" value={v.frequency} onChange={(e) => set("frequency", e.target.value)}>{FREQS.map((f) => <option key={f} value={f}>{f[0].toUpperCase() + f.slice(1)}</option>)}</SelectField>
            <Field label="Every" type="number" min={1} max={60} value={v.interval} onChange={(e) => set("interval", Math.max(1, Number(e.target.value) || 1))} />
          </div>
          <Field label={initial ? "Next due" : "First due"} type="datetime-local" value={v.due} error={dueErr} onChange={(e) => set("due", e.target.value)} />
          <Field label="Create the task this many days before" type="number" min={0} max={90} value={v.lead} onChange={(e) => set("lead", Math.max(0, Number(e.target.value) || 0))} />
          <SelectField label="Priority" value={v.priority} onChange={(e) => set("priority", Number(e.target.value))}>{[1, 2, 3, 4].map((p) => <option key={p} value={p}>P{p} {PRIORITY_LABEL[p]}</option>)}</SelectField>
        </div>
      </section>

      <section aria-labelledby="schedule-form-checklist" className="space-y-3 border-t border-line pt-4">
        <h3 id="schedule-form-checklist" className={sectionTitle}>Checklist</h3>
        <TextArea label="Checklist (one item per line, copied onto every task)" value={v.checklist} onChange={(e) => set("checklist", e.target.value)} />
      </section>

      <section aria-labelledby="schedule-form-options" className="space-y-2 border-t border-line pt-4">
        <h3 id="schedule-form-options" className={sectionTitle}>Options</h3>
        <label className="flex items-start gap-3 rounded-xl border border-line bg-surface2/40 p-3 text-sm">
          <input className="toggle-squash mt-0.5" type="checkbox" checked={v.fromCompletion} onChange={(e) => set("fromCompletion", e.target.checked)} />
          <span>Count the next due date from when it is completed, not from the old due date</span>
        </label>
        <label className="flex items-center gap-3 rounded-xl border border-line bg-surface2/40 p-3 text-sm">
          <input className="toggle-squash" type="checkbox" checked={v.active} onChange={(e) => set("active", e.target.checked)} />
          <span>Active</span>
        </label>
      </section>

      {error && <ErrorNote message={error} />}

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" className="rounded-full" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" className="rounded-full" busy={busy}>{submitLabel}</Button>
      </div>
    </form>
  );
}
