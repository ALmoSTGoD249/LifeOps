import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Boxes, Plus, Search, X } from "lucide-react";
import { api } from "../lib/api";
import { ASSET_STATUS, Asset, WarrantyBadge, fmtDate, useAssetCategories } from "../lib/household";
import { useMembers } from "../lib/incidents";
import { Avatar, Button, Card, EmptyState, ErrorNote, Modal, Select, Spinner, cx } from "../components/ui";
import AssetForm from "../components/AssetForm";
import { PageHeader } from "./Placeholder";

const SIZE = 25;

const STATUS_TONE: Record<string, string> = {
  in_use: "border-success/35 bg-success/10 text-success",
  in_storage: "border-info/35 bg-info/10 text-info",
  in_repair: "border-warning/35 bg-warning/10 text-warning",
  retired: "border-line bg-surface2 text-muted",
  disposed: "border-line bg-surface2 text-muted",
};

export default function Assets() {
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();
  const cats = useAssetCategories().data ?? [];
  const members = useMembers().data ?? [];
  const get = (k: string) => sp.get(k) ?? "";
  const page = Number(get("page") || "1") || 1;
  const [search, setSearch] = useState(get("q"));
  const set = (patch: Record<string, string | null>) => setSp((p) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k); if (!("page" in patch)) n.delete("page"); return n; }, { replace: true });
  useEffect(() => { const t = setTimeout(() => { if (search !== get("q")) set({ q: search || null }); }, 300); return () => clearTimeout(t); }); // eslint-disable-line

  const qs = new URLSearchParams({ page: String(page), page_size: String(SIZE) });
  for (const k of ["q", "category_id", "status", "owner", "warranty", "sort", "order"]) if (get(k)) qs.set(k, get(k));
  const list = useQuery({ queryKey: ["assets", qs.toString()], queryFn: () => api<{ items: Asset[]; total: number }>(`/assets?${qs}`), placeholderData: keepPreviousData });
  const create = useMutation({ mutationFn: (b: object) => api<Asset>("/assets", { method: "POST", body: b }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["assets"] }); set({ new: null }); } });
  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const filtered = ["q", "category_id", "status", "owner", "warranty"].some(get);
  const sortArrow = (k: string) => get("sort") === k ? (get("order") === "desc" ? <ArrowDown className="size-3.5" aria-hidden="true" /> : <ArrowUp className="size-3.5" aria-hidden="true" />) : null;

  return (
    <div>
      <div className="mb-4 flex items-start justify-between gap-3">
        <PageHeader title="Assets" subtitle="Appliances, devices, vehicles and furniture, with warranty and full history." />
        <Button variant="primary" aria-label="Add asset" className="shrink-0 rounded-full" onClick={() => set({ new: "1" })}><Plus className="size-4" /><span className="hidden sm:inline">Add asset</span></Button>
      </div>

      <div className="mb-3 space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, model, serial" aria-label="Search assets" className="h-10 w-full rounded-xl border border-line bg-surface2 pl-10 pr-9 text-[15px] placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30" />
          {search && (
            <button aria-label="Clear search" onClick={() => setSearch("")} className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-line text-muted transition hover:text-ink">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Category" value={get("category_id")} onChange={(e) => set({ category_id: e.target.value || null })} className="h-9 rounded-full"><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select aria-label="Status" value={get("status")} onChange={(e) => set({ status: e.target.value || null })} className="h-9 rounded-full"><option value="">Any status</option>{Object.entries(ASSET_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          <Select aria-label="Owner" value={get("owner")} onChange={(e) => set({ owner: e.target.value || null })} className="h-9 rounded-full"><option value="">Any owner</option><option value="shared">Shared</option><option value="me">Mine</option>{members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</Select>
          <Select aria-label="Warranty" value={get("warranty")} onChange={(e) => set({ warranty: e.target.value || null })} className="h-9 rounded-full"><option value="">Any warranty</option><option value="active">In warranty</option><option value="expiring">Expiring in 60 days</option><option value="expired">Expired</option></Select>
        </div>
      </div>

      <Card className="overflow-hidden [&>div]:p-0">
        {list.isLoading ? <div className="h-48"><Spinner /></div> : list.isError ? <div className="p-5"><ErrorNote message={(list.error as Error).message} /></div> : !items.length ? (
          <EmptyState icon={Boxes} title={filtered ? "No assets match these filters" : "No assets yet"} text={filtered ? "Try clearing a filter." : "Add the things you own so incidents and maintenance can be tied to them."}><Button variant="primary" className="rounded-full" onClick={() => set({ new: "1" })}><Plus className="size-4" />Add your first asset</Button></EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line text-[11px] uppercase tracking-[0.06em] text-muted">
                <tr>
                  {[["number", "Asset"], ["name", "Name"]].map(([k, l]) => (
                    <th key={k} scope="col" className="px-4 py-2.5 text-left font-semibold">
                      <button onClick={() => set({ sort: k, order: get("sort") === k && get("order") !== "desc" ? "desc" : "asc" })} className="inline-flex min-h-7 items-center gap-1 rounded-full transition hover:text-ink">{l}{sortArrow(k)}</button>
                    </th>
                  ))}
                  <th scope="col" className="hidden px-3 py-2.5 text-left font-semibold md:table-cell">Category</th>
                  <th scope="col" className="px-3 py-2.5 text-left font-semibold">Status</th>
                  <th scope="col" className="hidden px-3 py-2.5 text-left font-semibold md:table-cell">Owner</th>
                  <th scope="col" className="px-4 py-2.5 text-left font-semibold">
                    <button onClick={() => set({ sort: "warranty_expires", order: get("order") === "desc" ? "asc" : "desc" })} className="inline-flex min-h-7 items-center gap-1 rounded-full transition hover:text-ink">Warranty{get("sort") === "warranty_expires" && sortArrow("warranty_expires")}</button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((a) => (
                  <tr key={a.id} className="transition-colors hover:bg-surface2/40">
                    <td className="whitespace-nowrap px-4 py-3"><Link to={`/assets/${a.number}`} className="font-mono text-[11px] font-medium text-accent hover:underline">{a.number}</Link></td>
                    <td className="max-w-xs px-4 py-3">
                      <Link to={`/assets/${a.number}`} className="block truncate text-[15px] font-medium hover:text-accent">{a.name}</Link>
                      <span className="mt-0.5 block truncate text-[12px] text-muted">{[a.manufacturer, a.model, a.location].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className="hidden px-3 py-3 text-muted md:table-cell">{a.category?.name ?? "—"}</td>
                    <td className="px-3 py-3"><span className={cx("inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium", STATUS_TONE[a.status] ?? "border-line bg-surface2 text-muted")}>{ASSET_STATUS[a.status] ?? a.status}</span></td>
                    <td className="hidden px-3 py-3 md:table-cell">{a.owner ? <span className="flex items-center gap-2 whitespace-nowrap"><Avatar name={a.owner.full_name} src={a.owner.avatar_url} size={22} />{a.owner.full_name}</span> : <span className="text-muted">Shared</span>}</td>
                    <td className="px-4 py-3"><WarrantyBadge a={a} />{a.warranty_expires && <span className="mt-0.5 block text-[11px] text-muted">{fmtDate(a.warranty_expires)}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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

      {get("new") === "1" && (
        <Modal wide title="Add asset" onClose={() => set({ new: null })}>
          <AssetForm submitLabel="Add asset" busy={create.isPending} error={create.isError ? (create.error as Error).message : undefined} onSubmit={(b) => create.mutate(b)} onCancel={() => set({ new: null })} />
        </Modal>
      )}
    </div>
  );
}
