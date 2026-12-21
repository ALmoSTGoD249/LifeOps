import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDown, ArrowUp, ChevronRight, Plus, Search, X } from "lucide-react";
import { api } from "../lib/api";
import { PRIORITY_LABEL, PriorityBadge, StateBadge, STATE_LABEL, fmt, isOverdue, useMembers, type Incident } from "../lib/incidents";
import { Avatar, Button, Card, EmptyState, ErrorNote, Modal, Select, Spinner, confirmDialog, cx } from "../components/ui";
import IncidentForm, { payload } from "../components/IncidentForm";
import { PageHeader } from "./Placeholder";

const SIZE = 25;
type Page = { items: Incident[]; total: number };

export default function IncidentList() {
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();
  const members = useMembers().data ?? [];
  const get = (k: string, d = "") => sp.get(k) ?? d;
  const [state, priority, assigned, sort, order] = [get("state", "open"), get("priority"), get("assigned"), get("sort", "updated_at"), get("order", "desc")];
  const page = Number(get("page", "1")) || 1;
  const overdue = get("overdue") === "1";
  const [search, setSearch] = useState(get("q"));
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");

  const setParam = (patch: Record<string, string | null>) => setSp((prev) => {
    const n = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(patch)) {
      if (!v) n.delete(k);
      else n.set(k, v);
    }
    if (!("page" in patch)) n.delete("page");
    return n;
  }, { replace: true });

  useEffect(() => { const t = setTimeout(() => { if (search !== get("q")) setParam({ q: search || null }); }, 300); return () => clearTimeout(t); }); // eslint-disable-line

  const qs = new URLSearchParams({ sort, order, page: String(page), page_size: String(SIZE) });
  if (state !== "all") qs.set("state", state);
  if (priority) qs.set("priority", priority);
  if (assigned) qs.set("assigned_to", assigned);
  if (get("q")) qs.set("q", get("q"));
  if (overdue) qs.set("overdue", "true");
  const list = useQuery({ queryKey: ["incidents", qs.toString()], queryFn: () => api<Page>(`/incidents?${qs}`), placeholderData: keepPreviousData });

  const create = useMutation({
    mutationFn: (b: ReturnType<typeof payload>) => api<Incident>("/incidents", { method: "POST", body: b }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["incidents"] }); setParam({ new: null }); },
  });
  const bulk = useMutation({
    mutationFn: (b: object) => api<{ updated: string[]; failed: { number: string; error: string }[] }>("/incidents/bulk", { method: "POST", body: { numbers: [...sel], ...b } }),
    onSuccess: (r) => {
      setNote(`${r.updated.length} updated` + (r.failed.length ? `, ${r.failed.length} skipped: ${r.failed.map((f) => `${f.number} (${f.error})`).join("; ")}` : ""));
      setSel(new Set()); qc.invalidateQueries({ queryKey: ["incidents"] });
    },
  });

  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / SIZE));
  const allOn = items.length > 0 && items.every((i) => sel.has(i.number));
  const toggle = (n: string) => setSel((s) => { const x = new Set(s); if (x.has(n)) x.delete(n); else x.add(n); return x; });
  const filtered = !!get("q") || !!priority || !!assigned || state !== "open" || overdue;
  const states = ["open", "all", ...Object.keys(STATE_LABEL)];

  return (
    <div>
      <div className="mb-4 flex items-start justify-between gap-3">
        <PageHeader title="Incidents" subtitle="Things that broke or went wrong, and how they were resolved." />
        <Button variant="primary" className="shrink-0 rounded-full" aria-label="New incident" onClick={() => setParam({ new: "1" })}><Plus className="size-4" /><span className="hidden sm:inline">New incident</span></Button>
      </div>

      <div className="mb-3 space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search number or text" aria-label="Search incidents" className="h-10 w-full rounded-xl border border-line bg-surface2 pl-10 pr-9 text-[15px] placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30" />
          {search && (
            <button aria-label="Clear search" onClick={() => setSearch("")} className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-line text-muted transition hover:text-ink">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <div className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
          {states.map((s) => (
            <button key={s} onClick={() => setParam({ state: s })} aria-pressed={state === s} className={cx("tab-pill shrink-0", state === s && "tab-pill-active")}>
              {s === "open" ? "Open" : s === "all" ? "All" : STATE_LABEL[s]}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Priority" value={priority} onChange={(e) => setParam({ priority: e.target.value || null })} className="h-9 rounded-full">
            <option value="">Any priority</option>{[1, 2, 3, 4].map((p) => <option key={p} value={p}>P{p} {PRIORITY_LABEL[p]}</option>)}
          </Select>
          <Select aria-label="Assignee" value={assigned} onChange={(e) => setParam({ assigned: e.target.value || null })} className="h-9 rounded-full">
            <option value="">Anyone</option><option value="me">Assigned to me</option><option value="unassigned">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </Select>
          <button onClick={() => setParam({ overdue: overdue ? null : "1" })} aria-pressed={overdue} className={cx("tab-pill", overdue && "tab-pill-active")}>Overdue</button>
          <div className="ml-auto flex items-center gap-1.5">
            <Select aria-label="Sort by" value={sort} onChange={(e) => setParam({ sort: e.target.value })} className="h-9 rounded-full">
              <option value="updated_at">Updated</option><option value="number">Number</option><option value="short_description">Description</option><option value="priority">Priority</option><option value="state">State</option>
            </Select>
            <Button aria-label={order === "asc" ? "Sort descending" : "Sort ascending"} onClick={() => setParam({ order: order === "asc" ? "desc" : "asc" })} className="size-9 min-h-0 min-w-0 rounded-full p-0">
              {order === "asc" ? <ArrowUp className="size-4" /> : <ArrowDown className="size-4" />}
            </Button>
          </div>
        </div>
      </div>

      {sel.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[18px] border border-accent/40 bg-accent/[0.08] px-3 py-2.5 text-sm">
          <span className="font-medium">{sel.size} selected</span>
          <Select aria-label="Assign selected to" value="" className="h-9 rounded-full bg-surface" onChange={(e) => e.target.value && bulk.mutate({ action: "assign", assigned_to_id: e.target.value === "none" ? null : e.target.value })}>
            <option value="">Assign to…</option><option value="none">Unassign</option>{members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </Select>
          <Button className="min-h-9 rounded-full" onClick={() => bulk.mutate({ action: "transition", to: "in_progress" })}>Start progress</Button>
          <Button className="min-h-9 rounded-full" onClick={() => bulk.mutate({ action: "transition", to: "closed" })}>Close</Button>
          <Button className="min-h-9 rounded-full" onClick={async () => { if (await confirmDialog({ title: `Cancel ${sel.size} incident(s)?`, message: "This cannot be undone.", confirmLabel: "Cancel incidents", cancelLabel: "Keep", destructive: true })) bulk.mutate({ action: "transition", to: "cancelled" }); }}>Cancel</Button>
          <Button variant="ghost" className="min-h-9 rounded-full" onClick={() => setSel(new Set())}>Clear</Button>
        </div>
      )}
      {note && <p role="status" className="mb-3 text-sm text-muted">{note}</p>}
      {bulk.isError && <div className="mb-3"><ErrorNote message={(bulk.error as Error).message} /></div>}

      <Card className="overflow-hidden [&>div]:p-0">
        {list.isLoading ? <div className="h-48"><Spinner /></div> : list.isError ? <div className="p-5"><ErrorNote message={(list.error as Error).message} /></div> : items.length === 0 ? (
          <EmptyState icon={AlertTriangle} title={filtered ? "No incidents match these filters" : "No open incidents"} text={filtered ? "Try widening or clearing a filter." : "Nothing is broken right now. When something is, report it here."}>
            <Button variant="primary" onClick={() => setParam({ new: "1" })}><Plus className="size-4" />Report an incident</Button>
          </EmptyState>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
              <label className="flex min-h-8 items-center gap-2 text-xs text-muted"><input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(items.map((i) => i.number)))} />Select all</label>
              <span className="text-xs text-muted">{total} incident{total === 1 ? "" : "s"}</span>
            </div>
            <ul className="divide-y divide-line">
              {items.map((i) => (
                <li key={i.id} className={cx("relative flex items-start gap-3 px-4 py-3 transition-colors hover:bg-surface2/40", sel.has(i.number) && "bg-accent/[0.06]")}>
                  <input type="checkbox" aria-label={`Select ${i.number}`} checked={sel.has(i.number)} onChange={() => toggle(i.number)} className="mt-1.5 toggle-squash" />
                  <Link to={`/incidents/${i.number}`} className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-mono text-[11px] font-medium text-accent">{i.number}</span>
                      <StateBadge s={i.state} />
                      <PriorityBadge p={i.priority} />
                      {isOverdue(i) && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-medium text-danger">Overdue</span>}
                    </div>
                    <p className="mt-1 truncate text-[15px] font-medium">{i.short_description}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-muted">
                      <span className="truncate">{[i.category?.name, i.location].filter(Boolean).join(" · ") || "No category"}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">Updated {fmt(i.updated_at)}</span>
                    </p>
                  </Link>
                  <div className="hidden shrink-0 items-center gap-2 self-center sm:flex">
                    {i.assigned_to ? <span className="flex items-center gap-1.5 text-xs text-muted"><Avatar name={i.assigned_to.full_name} src={i.assigned_to.avatar_url} size={22} /><span className="hidden max-w-24 truncate md:inline">{i.assigned_to.full_name}</span></span> : <span className="text-xs text-muted">Unassigned</span>}
                    <ChevronRight className="size-4 text-muted/50" />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {total > SIZE && (
        <div className="mt-4 flex items-center justify-between gap-3 text-sm text-muted">
          <span>{(page - 1) * SIZE + 1}–{Math.min(page * SIZE, total)} of {total}</span>
          <div className="flex gap-2">
            <Button className="rounded-full" disabled={page <= 1} onClick={() => setParam({ page: String(page - 1) })}>Previous</Button>
            <Button className="rounded-full" disabled={page >= pages} onClick={() => setParam({ page: String(page + 1) })}>Next</Button>
          </div>
        </div>
      )}

      {get("new") === "1" && (
        <Modal title="New incident" onClose={() => setParam({ new: null })}>
          <IncidentForm submitLabel="Create incident" busy={create.isPending} error={create.isError ? (create.error as Error).message : undefined} onSubmit={(v) => create.mutate(payload(v))} onCancel={() => setParam({ new: null })} />
        </Modal>
      )}
    </div>
  );
}
