import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { fmt } from "../lib/incidents";
import { ApprovalRow, RState, SCTask, showVal } from "../lib/requests";
import { Avatar, Button, ErrorNote, promptDialog } from "./ui";

const KEYS = ["requests", "request", "sctasks", "approvals", "my-work", "count"];
export function useRefreshRequests() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ predicate: (q) => KEYS.includes(q.queryKey[0] as string) });
}

export function SCTaskActions({ t }: { t: SCTask }) {
  const refresh = useRefreshRequests();
  const move = useMutation({ mutationFn: (to: string) => api(`/sctasks/${t.number}/transition`, { method: "POST", body: { to } }), onSuccess: refresh });
  if (t.state === "pending") return <span className="inline-flex items-center rounded-full bg-surface2 px-2.5 py-1 text-xs text-muted">Waiting for the previous step</span>;
  if (t.state === "completed" || t.state === "cancelled") return null;
  return (
    <span className="flex flex-wrap items-center gap-2">
      {t.state === "open" && <Button className="min-h-9 rounded-full" busy={move.isPending} onClick={() => move.mutate("in_progress")}>Start</Button>}
      <Button variant="primary" className="min-h-9 rounded-full" busy={move.isPending} onClick={() => move.mutate("completed")}>Complete</Button>
      {move.isError && <span role="alert" className="text-xs text-danger">{(move.error as Error).message}</span>}
    </span>
  );
}

export function ApprovalCard({ a }: { a: ApprovalRow }) {
  const refresh = useRefreshRequests();
  const decide = useMutation({ mutationFn: (v: { decision: string; comment?: string }) => api(`/approvals/${a.id}/decision`, { method: "POST", body: v }), onSuccess: refresh });
  const reject = async () => {
    const c = await promptDialog({ title: "Why are you rejecting this?", message: "The requester will see your reason.", placeholder: "Reason for rejection", confirmLabel: "Reject", destructive: true, required: true });
    if (c && c.trim()) decide.mutate({ decision: "reject", comment: c });
  };
  return (
    <article className="rounded-[18px] border border-line/80 bg-surface p-4 shadow-[var(--shadow-sm)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-snug">{a.item_name}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
            <Link to={`/requests/${a.request_number}`} className="font-mono text-accent hover:underline">{a.request_number}</Link>
            <span aria-hidden="true">·</span>
            <span>requested by {a.requester?.full_name ?? "someone"}</span>
            <span aria-hidden="true">·</span>
            <span>{fmt(a.created_at)}</span>
          </p>
        </div>
        <RState s={a.state} />
      </div>
      {a.justification && <p className="mt-3 rounded-xl bg-surface2/50 px-3 py-2 text-sm"><span className="text-muted">Reason: </span>{a.justification}</p>}
      {a.form.length > 0 && (
        <dl className="mt-3 grid gap-x-6 gap-y-1.5 rounded-xl bg-surface2/40 px-3 py-2.5 text-sm sm:grid-cols-2">
          {a.form.map((f) => <div key={f.label} className="flex gap-2"><dt className="shrink-0 text-muted">{f.label}:</dt><dd className="min-w-0 break-words">{showVal(f.value)}</dd></div>)}
        </dl>
      )}
      {a.state === "requested" && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" className="rounded-full" busy={decide.isPending} onClick={() => decide.mutate({ decision: "approve" })}>Approve</Button>
          <Button className="rounded-full" busy={decide.isPending} onClick={() => void reject()}>Reject</Button>
        </div>
      )}
      {a.comment && <p className="mt-3 rounded-xl border border-line/70 px-3 py-2 text-xs text-muted">Comment: {a.comment}</p>}
      {decide.isError && <div className="mt-3"><ErrorNote message={(decide.error as Error).message} /></div>}
    </article>
  );
}

export function SCTaskTable({ items, empty }: { items: SCTask[]; empty: string }) {
  if (!items.length) return <p className="px-5 py-8 text-center text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((t) => (
        <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className="font-mono text-[11px] text-muted">{t.number}</span>
              <span className="font-medium">{t.title}</span>
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
              <span>{t.item_name}</span>
              <span aria-hidden="true">·</span>
              <Link to={`/requests/${t.request_number}`} className="font-mono text-accent hover:underline">{t.request_number}</Link>
              {t.due_date && <><span aria-hidden="true">·</span><span>due {fmt(t.due_date)}</span></>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {t.assigned_to && <Avatar name={t.assigned_to.full_name} src={t.assigned_to.avatar_url} size={22} />}
            <RState s={t.state} />
            <SCTaskActions t={t} />
          </div>
        </li>
      ))}
    </ul>
  );
}
