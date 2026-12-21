import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronRight, Clock, Search, ShieldCheck, ShoppingBag, SlidersHorizontal, X } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { CatCategory, CatItem, Req, eta, iconFor } from "../lib/requests";
import { Button, Card, EmptyState, ErrorNote, Modal, Skeleton, TextArea, cx } from "../components/ui";
import DynamicForm, { formPayload, type FormValues } from "../components/DynamicForm";
import { PageHeader } from "./Placeholder";

function RequestModal({ id, onClose }: { id: string; onClose: () => void }) {
  const nav = useNavigate();
  const item = useQuery({ queryKey: ["catalog-item", id], queryFn: () => api<CatItem>(`/catalog/items/${id}`) });
  const [vals, setVals] = useState<FormValues>({});
  const [just, setJust] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const submit = useMutation({
    mutationFn: () => api<Req>("/requests", { method: "POST", body: { items: [{ item_id: id, form_data: formPayload(item.data!.fields ?? [], vals) }], justification: just } }),
    onSuccess: (r) => nav(`/requests/${r.number}`),
    onError: (e) => setErrs(e instanceof ApiError && e.fields ? e.fields : {}),
  });
  const i = item.data;
  const Icon = iconFor(i?.icon ?? "");
  return (
    <Modal title={i?.name ?? "Request a service"} onClose={onClose}>
      {!i ? (item.isError ? <ErrorNote message={(item.error as Error).message} /> : (
        <div aria-busy="true" aria-label="Loading service" className="space-y-3">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton variant="rectangular" className="h-24" />
        </div>
      )) : (
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); setErrs({}); submit.mutate(); }}>
          <div className="flex items-start gap-3 rounded-[18px] border border-line/80 bg-surface2/40 p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Icon className="size-5" /></span>
            <div className="min-w-0">
              <p className="text-sm leading-relaxed">{i.description}</p>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                {i.estimated_hours && <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{eta(i.estimated_hours)}</span>}
                {i.approval_required && <span className="inline-flex items-center gap-1"><ShieldCheck className="size-3.5" />Needs approval first</span>}
              </p>
            </div>
          </div>
          <DynamicForm fields={i.fields ?? []} values={vals} errors={errs} onChange={setVals} />
          {i.approval_required && <TextArea label="Why do you need this? (shown to the approver)" value={just} onChange={(e) => setJust(e.target.value)} />}
          {(i.tasks?.length ?? 0) > 0 && (
            <section className="rounded-[18px] border border-line/80 bg-surface2/40 p-4" aria-label="What happens next">
              <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">What happens next</p>
              <ol className="space-y-2">
                {i.approval_required && <li className="flex items-start gap-2.5 text-sm"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-warning/15 text-[11px] font-semibold text-warning">1</span>Approval</li>}
                {i.tasks!.map((t, n) => (
                  <li key={n} className="flex items-start gap-2.5 text-sm">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent/15 text-[11px] font-semibold text-accent">{(i.approval_required ? 2 : 1) + n}</span>
                    {t.title}
                  </li>
                ))}
              </ol>
            </section>
          )}
          {submit.isError && <ErrorNote message={(submit.error as Error).message} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" className="rounded-full" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" className="rounded-full" busy={submit.isPending}>Submit request</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export default function Catalog() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState("");
  const cat = sp.get("category") ?? "";
  const open = sp.get("item");
  const cats = useQuery({ queryKey: ["catalog-categories"], queryFn: () => api<CatCategory[]>("/catalog/categories") });
  const items = useQuery({ queryKey: ["catalog-items", cat, q], queryFn: () => api<CatItem[]>(`/catalog/items?${new URLSearchParams({ ...(cat ? { category_id: cat } : {}), ...(q ? { q } : {}) })}`) });
  const setParam = (k: string, v: string | null) => setSp((p) => { const n = new URLSearchParams(p); v ? n.set(k, v) : n.delete(k); return n; }, { replace: true });

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Service Catalog" subtitle="Ask for something and we will track it from request to done." />
        {user?.role === "admin" && <Button className="shrink-0 rounded-full" onClick={() => nav("/catalog/manage")}><SlidersHorizontal className="size-4" /><span className="hidden sm:inline">Manage catalog</span><span className="sm:hidden">Manage</span></Button>}
      </div>

      <div className="mb-5 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services" aria-label="Search services" className="h-11 w-full rounded-xl border border-line bg-surface2 pl-10 pr-9 text-[15px] text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30" />
          {q && (
            <button type="button" aria-label="Clear search" onClick={() => setQ("")} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-line text-muted transition hover:text-ink">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <div role="group" aria-label="Filter by category" className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
          {[{ id: "", name: "All" }, ...(cats.data ?? [])].map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setParam("category", c.id || null)} className={cx("tab-pill shrink-0", cat === c.id && "tab-pill-active")}>{c.name}</button>
          ))}
        </div>
      </div>

      {items.isLoading ? (
        <div aria-busy="true" aria-label="Loading services" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="rounded-[18px] border border-line/80 bg-surface p-4">
              <div className="flex items-center gap-3"><Skeleton variant="circular" className="size-10" /><div className="flex-1"><Skeleton className="h-4 w-2/3" /><Skeleton className="mt-2 h-3 w-1/3" /></div></div>
              <Skeleton className="mt-4 h-3 w-full" />
              <Skeleton className="mt-2 h-3 w-4/5" />
            </div>
          ))}
        </div>
      ) : items.isError ? <ErrorNote message={(items.error as Error).message} /> : !items.data?.length ? (
        <Card><EmptyState icon={ShoppingBag} title="No services found" text={q ? "Nothing matches your search." : "This category has no active services yet."} /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.data.map((i) => {
            const Icon = iconFor(i.icon);
            return (
              <button key={i.id} type="button" aria-haspopup="dialog" onClick={() => setParam("item", i.id)} className="group flex flex-col rounded-[18px] border border-line/80 bg-surface p-4 text-left shadow-[var(--shadow-sm)] transition duration-200 hover:-translate-y-px hover:border-accent/40 active:scale-[.98]">
                <span className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Icon className="size-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold leading-snug">{i.name}</span>
                    <span className="mt-0.5 block text-xs text-muted">{i.category.name}</span>
                  </span>
                  <ChevronRight className="mt-1 size-4 shrink-0 text-muted/50 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-accent" />
                </span>
                <span className="mt-3 line-clamp-2 text-sm leading-snug text-muted">{i.description}</span>
                <span className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-muted">
                  {i.estimated_hours && <span className="inline-flex items-center gap-1 rounded-full bg-surface2 px-2 py-0.5"><Clock className="size-3" />{eta(i.estimated_hours)}</span>}
                  {i.approval_required && <span className="inline-flex items-center gap-1 rounded-full bg-surface2 px-2 py-0.5"><ShieldCheck className="size-3" />Approval</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {open && <RequestModal id={open} onClose={() => setParam("item", null)} />}
    </div>
  );
}
