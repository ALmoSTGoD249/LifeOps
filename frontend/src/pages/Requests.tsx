import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronRight, ClipboardList, ShoppingBag } from "lucide-react";
import { api } from "../lib/api";
import { fmt } from "../lib/incidents";
import { ApprovalRow, Req, RState, SCTask } from "../lib/requests";
import { Avatar, Button, Card, EmptyState, ErrorNote, Skeleton, Spinner, cx } from "../components/ui";
import { ApprovalCard, SCTaskTable } from "../components/RequestParts";
import { PageHeader } from "./Placeholder";

const SIZE = 25;

function RequestsSkeleton() {
  return (
    <ul aria-label="Loading requests" className="divide-y divide-line">
      {[0, 1, 2, 3].map((n) => (
        <li key={n} className="flex items-start gap-3 px-4 py-3.5">
          <Skeleton variant="circular" className="size-9" />
          <div className="min-w-0 flex-1">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-2 h-4 w-2/3" />
            <Skeleton className="mt-2 h-3 w-1/2" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Requests() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get("tab") ?? "mine";
  const page = Number(sp.get("page") ?? "1") || 1;
  const set = (patch: Record<string, string | null>) => setSp((p) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k); if (!("page" in patch)) n.delete("page"); return n; }, { replace: true });
  const isReq = tab === "mine" || tab === "all";
  const reqs = useQuery({ queryKey: ["requests", tab, page], enabled: isReq, placeholderData: keepPreviousData, queryFn: () => api<{ items: Req[]; total: number }>(`/requests?scope=${tab}&page=${page}&page_size=${SIZE}`) });
  const appr = useQuery({ queryKey: ["approvals", "mine"], queryFn: () => api<ApprovalRow[]>("/approvals?scope=mine&state=requested") });
  const done = useQuery({ queryKey: ["approvals", "decided"], enabled: tab === "approvals", queryFn: () => api<ApprovalRow[]>("/approvals?scope=mine&state=all") });
  const sct = useQuery({ queryKey: ["sctasks", "tab"], enabled: tab === "tasks", queryFn: () => api<{ items: SCTask[] }>("/sctasks?scope=open") });
  const total = reqs.data?.total ?? 0;
  const tabs: [string, string][] = [["mine", "My requests"], ["all", "All requests"], ["approvals", `Approvals${appr.data?.length ? ` (${appr.data.length})` : ""}`], ["tasks", "Fulfillment tasks"]];

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Requests" subtitle="Track what has been asked for, who needs to approve it, and what is left to do." />
        <Link to="/catalog" className="lifeops-button inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-accent px-4 text-sm font-semibold text-accentfg shadow-sm hover:opacity-90">
          <ShoppingBag className="size-4" />Browse catalog
        </Link>
      </div>

      <div className="-mx-1 mb-5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        <div role="group" aria-label="Request views" className="inline-flex min-w-full gap-1 rounded-full border border-line/60 bg-surface2 p-1 sm:min-w-0">
          {tabs.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => set({ tab: k })} className={cx("min-h-9 flex-1 whitespace-nowrap rounded-full px-3 text-sm font-medium transition sm:flex-none", tab === k ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}>{l}</button>
          ))}
        </div>
      </div>

      {isReq && (reqs.isError ? <ErrorNote message={(reqs.error as Error).message} /> : reqs.isLoading ? <Card className="overflow-hidden [&>div]:p-0"><RequestsSkeleton /></Card> : (
        <>
          <Card className="overflow-hidden [&>div]:p-0">
            {!reqs.data?.items.length ? (
              <EmptyState icon={ClipboardList} title="No requests yet" text={tab === "mine" ? "Things you request from the catalog show up here." : "Nobody has requested anything yet."}>
                <Link to="/catalog" className="lifeops-button inline-flex min-h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-accentfg hover:opacity-90">Browse the catalog</Link>
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {reqs.data.items.map((r) => (
                  <li key={r.id}>
                    <Link to={`/requests/${r.number}`} className="group flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface2/40 active:bg-surface2/60">
                      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><ClipboardList className="size-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-mono text-[11px] font-medium text-accent">{r.number}</span>
                          <RState s={r.state} />
                        </span>
                        <span className="mt-1 block truncate text-[15px] font-medium">{r.short_description}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-muted">
                          <span className="truncate">{r.ritms.map((x) => x.number).join(", ")}</span>
                          {r.requester && <span className="hidden items-center gap-1 sm:inline-flex"><span aria-hidden="true">·</span><Avatar name={r.requester.full_name} src={r.requester.avatar_url} size={16} />{r.requester.full_name}</span>}
                          <span className="hidden md:inline"><span aria-hidden="true">·</span> {fmt(r.created_at)}</span>
                        </span>
                      </span>
                      <ChevronRight className="mt-2 size-4 shrink-0 text-muted/50 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {total > SIZE && (
            <div className="mt-4 flex items-center justify-between gap-3 text-sm text-muted">
              <span>{(page - 1) * SIZE + 1}–{Math.min(page * SIZE, total)} of {total}</span>
              <div className="flex gap-2">
                <Button className="rounded-full" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>Previous</Button>
                <Button className="rounded-full" disabled={page * SIZE >= total} onClick={() => set({ page: String(page + 1) })}>Next</Button>
              </div>
            </div>
          )}
        </>
      ))}

      {tab === "approvals" && (appr.isLoading ? <div className="h-32"><Spinner /></div> : (
        <div className="space-y-6">
          {appr.data?.length ? (
            <div className="space-y-3">{appr.data.map((a) => <ApprovalCard key={a.id} a={a} />)}</div>
          ) : (
            <Card><EmptyState icon={ClipboardList} title="Nothing waiting for your approval" text="When someone requests something that needs your sign-off, it appears here." /></Card>
          )}
          {(done.data?.filter((a) => a.state !== "requested").length ?? 0) > 0 && (
            <section aria-labelledby="decided-approvals">
              <h2 id="decided-approvals" className="mb-3 px-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Decided</h2>
              <div className="space-y-3">{done.data!.filter((a) => a.state !== "requested").map((a) => <ApprovalCard key={a.id} a={a} />)}</div>
            </section>
          )}
        </div>
      ))}

      {tab === "tasks" && (
        <Card title="Open fulfillment tasks" action={<span className="text-xs text-muted">{sct.data?.items.length ?? 0} open</span>} className="[&>div]:p-0">
          {sct.isLoading ? <div className="h-32"><Spinner /></div> : sct.isError ? <div className="p-5"><ErrorNote message={(sct.error as Error).message} /></div> : <SCTaskTable items={sct.data?.items ?? []} empty="No open fulfillment tasks." />}
        </Card>
      )}
    </div>
  );
}
