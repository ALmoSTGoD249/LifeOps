import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Calendar, CheckCircle2, Link2, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { fmt, useMembers } from "../lib/incidents";
import { Req, ReqEvent, Ritm, RState, SCTask, showVal, stateLabel } from "../lib/requests";
import { Avatar, Button, Card, EmptyState, ErrorNote, Select, Spinner, TextArea, confirmDialog, promptDialog } from "../components/ui";
import { ApprovalCard, SCTaskActions, useRefreshRequests } from "../components/RequestParts";

type Full = Omit<Req, "ritms"> & { ritms: Ritm[] };

function describe(e: ReqEvent): ReactNode {
  const d = e.details;
  switch (e.action) {
    case "created": return e.record_type === "request" ? "submitted this request" : e.record_type === "ritm" ? <>created <b className="font-medium">{d.item}</b></> : <>created task <b className="font-medium">{d.number}</b></>;
    case "state_changed": return <>changed state from {stateLabel(d.state.from)} to <b className="font-medium">{stateLabel(d.state.to)}</b></>;
    case "approval_requested": return <>asked <b className="font-medium">{d.approver}</b> for approval</>;
    case "approved": return "approved" + (d.comment ? `: ${d.comment}` : "");
    case "rejected": return "rejected" + (d.comment ? `: ${d.comment}` : "");
    case "fulfillment_started": return `started fulfillment (${d.tasks} task${d.tasks === 1 ? "" : "s"})`;
    case "completed": return "completed this task";
    case "cancelled": return "cancelled" + (d.reason ? ` (${d.reason})` : "");
    case "awaiting_confirmation": return "marked as fulfilled, waiting for confirmation";
    case "confirmed": return "confirmed completion";
    case "confirmation_declined": return `said it is not done yet: ${d.comment}`;
    case "assigned": return <>assigned to <b className="font-medium">{d.assigned_to?.to}</b></>;
    case "unassigned": return `unassigned (was ${d.assigned_to?.from})`;
    case "updated": return "updated due date";
    case "commented": return "commented";
    default: return e.action;
  }
}

function RitmCard({ r, req, canConfirm }: { r: Ritm; req: Full; canConfirm: boolean }) {
  const { user } = useAuth();
  const members = useMembers().data ?? [];
  const refresh = useRefreshRequests();
  const [err, setErr] = useState("");
  const done = ["completed", "cancelled", "rejected"].includes(r.state);
  const onErr = (e: unknown) => setErr((e as Error).message);
  const assign = useMutation({ mutationFn: (id: string) => api(`/ritms/${r.number}`, { method: "PATCH", body: { assigned_to_id: id || null } }), onSuccess: () => { setErr(""); refresh(); }, onError: onErr });
  const fulfill = useMutation({ mutationFn: () => api(`/ritms/${r.number}/fulfill`, { method: "POST" }), onSuccess: () => { setErr(""); refresh(); }, onError: onErr });
  const confirm = useMutation({ mutationFn: (v: { accepted: boolean; comment?: string }) => api(`/ritms/${r.number}/confirm`, { method: "POST", body: v }), onSuccess: () => { setErr(""); refresh(); }, onError: onErr });
  const assignTask = useMutation({ mutationFn: (v: { n: string; id: string }) => api(`/sctasks/${v.n}`, { method: "PATCH", body: { assigned_to_id: v.id || null } }), onSuccess: () => { setErr(""); refresh(); }, onError: onErr });
  const canFulfill = (r.state === "open" || r.state === "in_progress") && r.tasks.every((t) => t.state === "completed" || t.state === "cancelled");
  const pendingApproval = r.approvals.find((a) => a.state === "requested");
  const notDone = async () => {
    const c = await promptDialog({ title: "What still needs doing?", message: "Tell the requester what is missing.", placeholder: "e.g. The sink still leaks", confirmLabel: "Send", required: true });
    if (c && c.trim()) confirm.mutate({ accepted: false, comment: c });
  };

  return (
    <Card title={`${r.number} · ${r.item_name}`} action={<RState s={r.state} />}>
      {r.form.length > 0 && (
        <dl className="mb-5 grid gap-2 sm:grid-cols-2">
          {r.form.map((f) => (
            <div key={f.label} className="rounded-xl bg-surface2/50 px-3 py-2">
              <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted">{f.label}</dt>
              <dd className="mt-0.5 break-words text-sm">{showVal(f.value)}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="flex min-h-11 items-center gap-2 rounded-full border border-line/80 bg-surface2/40 pl-3.5 pr-1 text-sm text-muted">
          Owner
          <Select aria-label="Item owner" disabled={done} className="h-9 rounded-full" value={r.assigned_to?.id ?? ""} onChange={(e) => assign.mutate(e.target.value)}>
            <option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </Select>
        </label>
        {r.due_date && <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface2 px-3 text-xs text-muted"><Calendar className="size-3.5" />Target {fmt(r.due_date)}</span>}
      </div>

      {r.approvals.length > 0 && (
        <div className="mb-4 space-y-2">
          {r.approvals.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line/80 bg-surface2/40 px-3 py-2.5 text-sm">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted"><ShieldCheck className="size-3.5" />Approval</span>
              <RState s={a.state} />
              <span className="font-medium">{a.approver?.full_name}</span>
              {a.comment && <span className="text-muted">“{a.comment}”</span>}
            </div>
          ))}
        </div>
      )}

      {pendingApproval && (user?.id === pendingApproval.approver?.id || user?.role === "admin") && (
        <div className="mb-4"><ApprovalCard a={{ id: pendingApproval.id, state: pendingApproval.state, comment: pendingApproval.comment, created_at: req.created_at, decided_at: null, approver: pendingApproval.approver, ritm_number: r.number, item_name: r.item_name, request_number: req.number, requester: req.requester, justification: req.justification ?? "", form: [] }} /></div>
      )}

      {r.tasks.length > 0 && (
        <ol className="divide-y divide-line overflow-hidden rounded-[18px] border border-line/80">
          {r.tasks.map((t: SCTask, n) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-sm">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface2 text-[11px] font-semibold text-muted">{n + 1}</span>
                  <span className="font-medium">{t.title}</span>
                  <span className="font-mono text-[11px] text-muted">{t.number}</span>
                </p>
                {t.due_date && <p className="mt-1 pl-8 text-xs text-muted">Due {fmt(t.due_date)}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <RState s={t.state} />
                <Select aria-label={`Assignee for ${t.number}`} className="h-9 rounded-full text-xs" disabled={t.state === "completed" || t.state === "cancelled"} value={t.assigned_to?.id ?? ""} onChange={(e) => assignTask.mutate({ n: t.number, id: e.target.value })}>
                  <option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                </Select>
                <SCTaskActions t={t} />
              </div>
            </li>
          ))}
        </ol>
      )}

      {r.state === "awaiting_confirmation" && (
        <div className="mt-4 flex flex-col gap-3 rounded-[18px] border border-accent/40 bg-accent/10 px-4 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-accent" />All work is done. Is it complete?</span>
          {canConfirm ? (
            <span className="flex flex-wrap gap-2">
              <Button variant="primary" className="rounded-full" busy={confirm.isPending} onClick={() => confirm.mutate({ accepted: true })}>Confirm completed</Button>
              <Button className="rounded-full" busy={confirm.isPending} onClick={() => void notDone()}>Not done yet</Button>
            </span>
          ) : <span className="text-muted">Waiting for {req.requester?.full_name ?? "the requester"} to confirm.</span>}
        </div>
      )}
      {canFulfill && <div className="mt-4"><Button variant="primary" className="rounded-full" busy={fulfill.isPending} onClick={() => fulfill.mutate()}>Mark fulfilled</Button></div>}
      {err && <div className="mt-3"><ErrorNote message={err} /></div>}
    </Card>
  );
}

export default function RequestDetail() {
  const { number = "" } = useParams();
  const { user } = useAuth();
  const refresh = useRefreshRequests();
  const [body, setBody] = useState("");
  const [target, setTarget] = useState("");
  const req = useQuery({ queryKey: ["request", number], queryFn: () => api<Full>(`/requests/${number}`) });
  const tl = useQuery({ queryKey: ["request", number, "activity"], queryFn: () => api<ReqEvent[]>(`/requests/${number}/activity`) });
  const cancel = useMutation({ mutationFn: () => api(`/requests/${number}/cancel`, { method: "POST" }), onSuccess: refresh });
  const comment = useMutation({ mutationFn: () => { const [t, n] = (target || `request:${number}`).split(":"); return api(`/records/${t}/${n}/comments`, { method: "POST", body: { body } }); }, onSuccess: () => { setBody(""); refresh(); } });

  if (req.isLoading) return <div className="h-64"><Spinner /></div>;
  if (req.isError) {
    const nf = req.error instanceof ApiError && req.error.status === 404;
    return <div><Link to="/requests" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />Requests</Link>{nf ? <EmptyState icon={Link2} title="Request not found" text={`There is no request ${number}.`} /> : <ErrorNote message={(req.error as Error).message} />}</div>;
  }
  const r = req.data!;
  const mine = r.requester?.id === user?.id || user?.role === "admin";
  const open = !["completed", "rejected", "cancelled"].includes(r.state);
  const targets = [[`request:${r.number}`, `${r.number} (whole request)`], ...r.ritms.flatMap((x) => [[`ritm:${x.number}`, `${x.number} ${x.item_name}`], ...x.tasks.map((t) => [`sctask:${t.number}`, `${t.number} ${t.title}`])])];
  const cancelRequest = async () => {
    const ok = await confirmDialog({ title: `Cancel ${r.number}?`, message: "Open tasks will be cancelled. This cannot be undone.", confirmLabel: "Cancel request", cancelLabel: "Keep request", destructive: true });
    if (ok) cancel.mutate();
  };

  return (
    <div>
      <Link to="/requests" className="mb-3 inline-flex min-h-11 items-center gap-1 rounded-full pr-3 text-[15px] font-medium text-accent transition hover:bg-surface2/60">
        <span className="grid size-8 place-items-center rounded-full bg-accent/10"><ArrowLeft className="size-4" /></span>Requests
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[13px] text-muted">{r.number}</span><RState s={r.state} /></div>
          <h1 className="lifeops-detail-title mt-1.5">{r.short_description}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
            {r.requester && <Avatar name={r.requester.full_name} src={r.requester.avatar_url} size={20} />}
            <span>Requested by {r.requester?.full_name ?? "someone"}</span>
            <span aria-hidden="true">·</span>
            <span>{fmt(r.created_at)}</span>
            {r.closed_at && <><span aria-hidden="true">·</span><span>closed {fmt(r.closed_at)}</span></>}
          </p>
        </div>
        {open && mine && <Button className="rounded-full" busy={cancel.isPending} onClick={() => void cancelRequest()}>Cancel request</Button>}
      </div>
      {cancel.isError && <div className="mb-4"><ErrorNote message={(cancel.error as Error).message} /></div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {r.justification && <Card title="Justification"><p className="whitespace-pre-wrap text-sm leading-relaxed">{r.justification}</p></Card>}
          {r.ritms.map((x) => <RitmCard key={x.id} r={x} req={r} canConfirm={mine} />)}
        </div>

        <Card title="Activity" className="self-start">
          <TextArea label="Add a comment" value={body} onChange={(e) => setBody(e.target.value)} maxLength={10000} />
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <Select aria-label="Comment on" value={target} onChange={(e) => setTarget(e.target.value)} className="h-11 w-full rounded-full text-xs sm:max-w-48">{targets.map(([v, l]) => <option key={v} value={v === `request:${r.number}` ? "" : v}>{l}</option>)}</Select>
            <Button variant="primary" className="rounded-full" disabled={!body.trim()} busy={comment.isPending} onClick={() => comment.mutate()}>Post</Button>
          </div>
          {comment.isError && <div className="mt-2"><ErrorNote message={(comment.error as Error).message} /></div>}

          <ol className="mt-6 space-y-[18px]">
            {[...(tl.data ?? [])].reverse().map((e) => (
              <li key={e.id} className="relative pl-6 before:absolute before:left-[5px] before:top-2 before:size-2 before:rounded-full before:bg-accent/70 after:absolute after:bottom-[-18px] after:left-[8.5px] after:top-5 after:w-px after:bg-line last:after:hidden">
                <p className="text-sm"><b className="font-medium">{e.user_name ?? "System"}</b> <span className="text-muted">{describe(e)}</span> <span className="font-mono text-[11px] text-muted/70">{e.record_number}</span></p>
                <p className="text-xs text-muted/70">{fmt(e.created_at)}</p>
                {e.comment && <div className="mt-2 whitespace-pre-wrap rounded-xl border border-line bg-surface2 px-3 py-2 text-sm">{e.comment.body}</div>}
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
