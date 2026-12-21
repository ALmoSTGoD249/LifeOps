import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, Link2, Pencil } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { FREQ_LABEL, MRecord, Schedule, ScheduleBadge, fmtDate } from "../lib/household";
import { PriorityBadge, fmt, type TimelineItem } from "../lib/incidents";
import { TaskStateBadge } from "../lib/tasks";
import { Avatar, Button, Card, EmptyState, ErrorNote, HoldToDelete, Modal, Spinner, cx } from "../components/ui";
import ScheduleForm from "../components/ScheduleForm";

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
    <dt className="shrink-0 text-muted">{label}</dt>
    <dd className="min-w-0 text-right">{children}</dd>
  </div>
);

export default function MaintenanceDetail() {
  const { number = "" } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const q = useQuery({ queryKey: ["maintenance", "schedule", number], queryFn: () => api<Schedule & { records: MRecord[] }>(`/maintenance/schedules/${number}`) });
  const tl = useQuery({ queryKey: ["maintenance", "schedule", number, "activity"], queryFn: () => api<TimelineItem[]>(`/maintenance/schedules/${number}/activity`) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["maintenance"] }); qc.invalidateQueries({ queryKey: ["tasks"] }); };
  const patch = useMutation({ mutationFn: (b: object) => api(`/maintenance/schedules/${number}`, { method: "PATCH", body: b }), onSuccess: () => { setEdit(false); refresh(); } });
  const del = useMutation({ mutationFn: () => api(`/maintenance/schedules/${number}`, { method: "DELETE" }), onSuccess: () => { refresh(); nav("/maintenance"); } });

  if (q.isLoading) return <div className="h-64"><Spinner /></div>;
  if (q.isError) {
    const nf = q.error instanceof ApiError && q.error.status === 404;
    return <div><Link to="/maintenance" className="mb-3 inline-flex items-center gap-1 text-[15px] font-medium text-accent"><ChevronLeft className="size-4" />Maintenance</Link>{nf ? <EmptyState icon={Link2} title="Schedule not found" text={`There is no schedule ${number}.`} /> : <ErrorNote message={(q.error as Error).message} />}</div>;
  }
  const s = q.data!;
  const records = s.records;
  const activity = [...(tl.data ?? [])].reverse();

  return (
    <div>
      <Link to="/maintenance" className="mb-3 inline-flex items-center gap-1 text-[15px] font-medium text-accent"><ChevronLeft className="size-4" />Maintenance</Link>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[13px] text-muted">{s.number}</span><ScheduleBadge s={s.status} /><PriorityBadge p={s.priority} /></div>
          <h1 className="lifeops-detail-title mt-1.5">{s.name}</h1>
          <p className="mt-1 text-[13px] text-muted">{FREQ_LABEL(s.frequency, s.interval)}{s.asset && <> · <Link className="text-accent hover:underline" to={`/assets/${s.asset.number}`}>{s.asset.name}</Link></>}</p>
        </div>
        <div className="w-full">
          <div className="flex flex-wrap items-center gap-2">
            <Button className="rounded-full" onClick={() => setEdit(true)}><Pencil className="size-4" />Edit</Button>
            <HoldToDelete disabled={del.isPending} onConfirm={() => del.mutate()}>Hold to delete</HoldToDelete>
          </div>
        </div>
      </div>

      {del.isError && <div className="mb-4"><ErrorNote message={(del.error as Error).message} /></div>}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {s.description && <Card title="Description"><p className="whitespace-pre-wrap text-sm leading-relaxed">{s.description}</p></Card>}

          <Card title="Current task">
            {s.current_task ? (
              <Link to={`/tasks/${s.current_task.number}`} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface2/40 px-3.5 py-3 text-sm transition hover:border-muted/60">
                <span className="min-w-0"><span className="mr-2 font-mono text-[11px] text-accent">{s.current_task.number}</span>Due {fmtDate(s.current_task.due_date)}</span>
                <TaskStateBadge s={s.current_task.state} />
              </Link>
            ) : <p className="text-sm text-muted">{s.is_active ? `No task yet. One is created ${s.lead_days} day${s.lead_days === 1 ? "" : "s"} before ${fmtDate(s.next_due)}.` : "This schedule is inactive."}</p>}
            {s.checklist.length > 0 && (
              <>
                <p className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Checklist on every task</p>
                <ul className="space-y-2">{s.checklist.map((c, i) => <li key={i} className="flex items-start gap-2.5 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />{c}</li>)}</ul>
              </>
            )}
          </Card>

          <Card title="Completion history" className="[&>div]:p-0">
            {records.length ? (
              <ul className="divide-y divide-line">{records.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm">
                  <span className="min-w-0">
                    <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-medium", r.outcome === "skipped" ? "bg-warning/10 text-warning" : "bg-success/10 text-success")}>{r.outcome === "skipped" ? "Skipped" : "Completed"}</span>
                    {r.notes && <span className="ml-2 text-[12px] text-muted">{r.notes}</span>}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted">{r.completed_by?.full_name} · {fmt(r.completed_at)}</span>
                </li>
              ))}</ul>
            ) : <p className="px-5 py-8 text-center text-sm text-muted">Not completed yet.</p>}
          </Card>

          <Card title="Activity">
            {tl.isLoading ? <div className="h-16"><Spinner /></div> : activity.length ? (
              <ol>{activity.map((t) => (
                <li key={t.id} className="relative pb-5 pl-7 last:pb-0 before:absolute before:left-[5px] before:top-1.5 before:size-[7px] before:rounded-full before:bg-accent/70 after:absolute after:left-[8px] after:top-4 after:bottom-0 after:w-px after:bg-line last:after:hidden">
                  <p className="text-sm leading-snug"><b className="font-medium">{t.user_name ?? "System"}</b> <span className="text-muted">{t.action.replace(/_/g, " ")}{t.details.task ? ` ${t.details.task}` : ""}{t.details.next_due ? ` · next due ${fmtDate(t.details.next_due.to)}` : ""}</span></p>
                  <p className="mt-0.5 text-[11px] text-muted/70">{fmt(t.created_at)}</p>
                </li>
              ))}</ol>
            ) : <p className="text-sm text-muted">No activity yet.</p>}
          </Card>
        </div>

        <Card title="Details" className="self-start">
          <dl className="-my-1 divide-y divide-line">
            <Row label="Next due"><span className={s.status === "overdue" ? "font-medium text-danger" : ""}>{fmtDate(s.next_due)}</span></Row>
            <Row label="Last completed">{fmtDate(s.last_completed_at)}</Row>
            <Row label="Assigned to">{s.assigned_to ? <span className="inline-flex items-center gap-2"><Avatar name={s.assigned_to.full_name} src={s.assigned_to.avatar_url} size={20} />{s.assigned_to.full_name}</span> : "Unassigned"}</Row>
            <Row label="Task created">{s.lead_days} day{s.lead_days === 1 ? "" : "s"} before</Row>
            <Row label="Next date counted from">{s.from_completion ? "Completion" : "Old due date"}</Row>
          </dl>
        </Card>
      </div>

      {edit && <Modal wide title={`Edit ${s.number}`} onClose={() => setEdit(false)}><ScheduleForm initial={s} submitLabel="Save changes" busy={patch.isPending} error={patch.isError ? (patch.error as Error).message : undefined} onSubmit={(b) => patch.mutate(b)} onCancel={() => setEdit(false)} /></Modal>}
    </div>
  );
}
