import { useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Link2, Paperclip, Pencil, Plus } from "lucide-react";
import { api, apiUpload, ApiError, API_BASE } from "../lib/api";
import { ASSET_STATUS, AssetDetail, CONDITION, FREQ_LABEL, WarrantyBadge, fmtDate, money } from "../lib/household";
import { PriorityBadge, StateBadge, fmt, type Attach, type TimelineItem } from "../lib/incidents";
import { Avatar, Button, Card, EmptyState, ErrorNote, Modal, Spinner, cx } from "../components/ui";
import AssetForm from "../components/AssetForm";

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
    <dt className="shrink-0 text-muted">{label}</dt>
    <dd className="min-w-0 text-right">{children}</dd>
  </div>
);

function describe(t: TimelineItem): ReactNode {
  const d = t.details;
  switch (t.action) {
    case "created": return `added this asset`;
    case "updated": return <>updated {Object.entries(d).map(([k, c]: [string, any]) => <span key={k} className="mr-2 inline-block"><b className="font-medium">{k.replace(/_/g, " ")}</b>: {String(c.from ?? "none")} → {String(c.to ?? "none")}</span>)}</>;
    case "incident_linked": return <>linked incident <Link className="font-mono text-xs text-accent" to={`/incidents/${d.incident}`}>{d.incident}</Link></>;
    case "schedule_added": return <>added maintenance <Link className="font-mono text-xs text-accent" to={`/maintenance/${d.schedule}`}>{d.schedule}</Link> {d.name}</>;
    case "maintenance_done": return <>completed maintenance “{d.name}”</>;
    case "maintenance_skipped": return <>skipped maintenance “{d.name}”</>;
    case "attachment_added": return <>attached <b className="font-medium">{d.file}</b></>;
    default: return t.action;
  }
}

export default function AssetDetailPage() {
  const { number = "" } = useParams();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [uploadErr, setUploadErr] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const q = useQuery({ queryKey: ["asset", number], queryFn: () => api<AssetDetail>(`/assets/${number}`) });
  const tl = useQuery({ queryKey: ["asset", number, "activity"], queryFn: () => api<TimelineItem[]>(`/assets/${number}/activity`) });
  const att = useQuery({ queryKey: ["asset", number, "attachments"], queryFn: () => api<Attach[]>(`/assets/${number}/attachments`) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["asset", number] }); qc.invalidateQueries({ queryKey: ["assets"] }); };
  const patch = useMutation({ mutationFn: (b: object) => api(`/assets/${number}`, { method: "PATCH", body: b }), onSuccess: () => { setEdit(false); refresh(); } });
  const upload = useMutation({ mutationFn: (f: File) => apiUpload(`/assets/${number}/attachments`, f), onSuccess: () => { setUploadErr(""); refresh(); }, onError: (e) => setUploadErr((e as Error).message) });

  if (q.isLoading) return <div className="h-64"><Spinner /></div>;
  if (q.isError) {
    const nf = q.error instanceof ApiError && q.error.status === 404;
    return <div><Link to="/assets" className="mb-3 inline-flex items-center gap-1 text-[15px] font-medium text-accent"><ChevronLeft className="size-4" />Assets</Link>{nf ? <EmptyState icon={Link2} title="Asset not found" text={`There is no asset ${number}.`} /> : <ErrorNote message={(q.error as Error).message} />}</div>;
  }
  const a = q.data!;
  const openIncidents = a.incidents.filter((i) => ["new", "in_progress", "on_hold"].includes(i.state)).length;
  const pillLink = "lifeops-button inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface2 px-4 text-sm font-medium text-ink transition hover:border-muted/60";

  return (
    <div>
      <Link to="/assets" className="mb-3 inline-flex items-center gap-1 text-[15px] font-medium text-accent"><ChevronLeft className="size-4" />Assets</Link>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[13px] text-muted">{a.number}</span>
            <span className="rounded-full border border-line bg-surface2 px-2.5 py-0.5 text-[11px] font-medium">{ASSET_STATUS[a.status]}</span>
            <WarrantyBadge a={a} />
          </div>
          <h1 className="lifeops-detail-title mt-1.5">{a.name}</h1>
          <p className="mt-1 text-[13px] text-muted">{[a.category?.name, a.manufacturer, a.model].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="w-full">
          <div className="flex flex-wrap gap-2">
            <Link to={`/incidents?new=1`} className={pillLink}>Report incident</Link>
            <Link to={`/maintenance?new=1&asset=${a.number}`} className={pillLink}><Plus className="size-4" />Schedule maintenance</Link>
            <Button className="rounded-full" onClick={() => setEdit(true)}><Pencil className="size-4" />Edit</Button>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title={`Incidents (${a.incidents.length})`} action={openIncidents > 0 ? <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-[11px] font-medium text-danger">{openIncidents} open</span> : undefined} className="[&>div]:p-0">
            {a.incidents.length ? (
              <ul className="divide-y divide-line">
                {a.incidents.map((i) => (
                  <li key={i.number}>
                    <Link to={`/incidents/${i.number}`} className="flex items-center gap-3 px-5 py-3.5 text-sm transition hover:bg-surface2/40">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{i.short_description}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-accent">{i.number}</span>
                          <PriorityBadge p={i.priority} />
                          <StateBadge s={i.state} />
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted/50" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 py-8 text-center text-sm text-muted">No incidents have been reported for this asset.</p>}
          </Card>

          <Card title="Maintenance" className="[&>div]:p-0">
            {a.schedules.length > 0 && (
              <ul className="divide-y divide-line border-b border-line">
                {a.schedules.map((s) => (
                  <li key={s.number}>
                    <Link to={`/maintenance/${s.number}`} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm transition hover:bg-surface2/40">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{s.name}</span>
                        <span className="mt-0.5 block text-[12px] text-muted"><span className="mr-1.5 font-mono text-[11px] text-accent">{s.number}</span>{FREQ_LABEL(s.frequency, s.interval)}</span>
                      </span>
                      <span className={cx("shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium", s.is_active ? "bg-success/10 text-success" : "bg-surface2 text-muted")}>{s.is_active ? `Next ${fmtDate(s.next_due)}` : "Inactive"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {a.records.length ? (
              <ul className="divide-y divide-line">
                {a.records.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.schedule_name ?? "Maintenance"}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-[12px] text-muted">
                        <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-medium", r.outcome === "skipped" ? "bg-warning/10 text-warning" : "bg-success/10 text-success")}>{r.outcome === "skipped" ? "Skipped" : "Done"}</span>
                        {r.completed_by?.full_name}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] text-muted">{fmt(r.completed_at)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 py-8 text-center text-sm text-muted">{a.schedules.length ? "No maintenance has been completed yet." : "No maintenance is scheduled for this asset."}</p>}
          </Card>

          <Card title="History">
            {tl.isLoading ? <div className="h-16"><Spinner /></div> : tl.isError ? <ErrorNote message="Could not load history" /> : (tl.data ?? []).length ? (
              <ol>{[...(tl.data ?? [])].reverse().map((t) => (
                <li key={t.id} className="relative pb-5 pl-7 last:pb-0 before:absolute before:left-[5px] before:top-1.5 before:size-[7px] before:rounded-full before:bg-accent/70 after:absolute after:left-[8px] after:top-4 after:bottom-0 after:w-px after:bg-line last:after:hidden">
                  <p className="text-sm leading-snug"><b className="font-medium">{t.user_name ?? "System"}</b> <span className="text-muted">{describe(t)}</span></p>
                  <p className="mt-0.5 text-[11px] text-muted/70">{fmt(t.created_at)}</p>
                </li>
              ))}</ol>
            ) : <p className="text-sm text-muted">No history yet.</p>}
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Details">
            <dl className="-my-1 divide-y divide-line">
              <Row label="Owner">{a.owner ? <span className="inline-flex items-center gap-2"><Avatar name={a.owner.full_name} src={a.owner.avatar_url} size={20} />{a.owner.full_name}</span> : "Shared"}</Row>
              <Row label="Location">{a.location || "—"}</Row>
              <Row label="Condition">{CONDITION[a.condition]}</Row>
              <Row label="Serial number"><span className="font-mono text-xs">{a.serial_number || "—"}</span></Row>
              <Row label="Purchased">{fmtDate(a.purchase_date)}</Row>
              <Row label="Price">{money(a.purchase_price)}</Row>
              <Row label="Warranty ends">{fmtDate(a.warranty_expires)}</Row>
              <Row label="Added">{fmt(a.created_at)}</Row>
            </dl>
            {a.notes && <p className="mt-4 whitespace-pre-wrap border-t border-line pt-4 text-sm leading-relaxed">{a.notes}</p>}
          </Card>

          <Card title="Documents" action={<><input ref={file} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} /><Button variant="ghost" className="rounded-full" busy={upload.isPending} onClick={() => file.current?.click()}><Paperclip className="size-4" />Add</Button></>}>
            {uploadErr && <div className="mb-3"><ErrorNote message={uploadErr} /></div>}
            {att.data?.length ? <ul className="space-y-2">{att.data.map((f) => <li key={f.id}><a href={`${API_BASE}/attachments/${f.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-sm transition hover:border-muted/60 hover:bg-surface2/40"><span className="truncate">{f.name}</span><Download className="size-3.5 shrink-0 text-muted" /></a></li>)}</ul> : <p className="text-sm text-muted">Receipts, manuals and warranty cards. Photos, PDFs and text files up to 10 MB.</p>}
          </Card>
        </div>
      </div>

      {edit && <Modal wide title={`Edit ${a.number}`} onClose={() => setEdit(false)}><AssetForm initial={a} submitLabel="Save changes" busy={patch.isPending} error={patch.isError ? (patch.error as Error).message : undefined} onSubmit={(b) => patch.mutate(b)} onCancel={() => setEdit(false)} /></Modal>}
    </div>
  );
}
