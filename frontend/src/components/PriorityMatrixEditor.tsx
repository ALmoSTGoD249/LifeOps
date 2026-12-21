import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { api } from "../lib/api";
import { LEVEL_LABEL, PRIORITY_LABEL, useMeta } from "../lib/incidents";
import { Button, Card, ErrorNote, Select } from "./ui";

export default function PriorityMatrixEditor() {
  const qc = useQueryClient();
  const meta = useMeta().data;
  const [grid, setGrid] = useState<Record<string, number>>({});
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (meta) setGrid(Object.fromEntries(meta.priority_matrix.map((m) => [`${m.impact}-${m.urgency}`, m.priority]))); }, [meta]);
  const save = useMutation({
    mutationFn: () => api("/admin/priority-matrix", { method: "PUT", body: Object.entries(grid).map(([k, priority]) => { const [impact, urgency] = k.split("-").map(Number); return { impact, urgency, priority }; }) }),
    onSuccess: () => { setSaved(true); qc.invalidateQueries({ queryKey: ["incident-meta"] }); },
  });
  return (
    <Card title="Incident priority matrix">
      <p className="mb-4 text-sm leading-relaxed text-muted">Priority is calculated from impact and urgency. Changes apply to incidents created or edited from now on; existing priorities are left as they are.</p>
      <div className="overflow-x-auto rounded-[14px] border border-line">
        <table className="w-full min-w-[440px] text-sm">
          <thead className="bg-surface2/60">
            <tr>
              <th scope="col" className="p-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Impact \ Urgency</th>
              {[1, 2, 3].map((u) => <th key={u} scope="col" className="p-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{LEVEL_LABEL[u]}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {[1, 2, 3].map((i) => (
              <tr key={i}>
                <th scope="row" className="p-3 text-left text-xs font-medium text-muted">{LEVEL_LABEL[i]}</th>
                {[1, 2, 3].map((u) => (
                  <td key={u} className="p-2">
                    <Select aria-label={`Impact ${LEVEL_LABEL[i]}, urgency ${LEVEL_LABEL[u]}`} value={grid[`${i}-${u}`] ?? 3} onChange={(e) => { setSaved(false); setGrid({ ...grid, [`${i}-${u}`]: Number(e.target.value) }); }} className="h-10 w-full min-w-28 rounded-xl">
                      {[1, 2, 3, 4].map((p) => <option key={p} value={p}>P{p} {PRIORITY_LABEL[p]}</option>)}
                    </Select>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {save.isError && <div className="mt-4"><ErrorNote message={(save.error as Error).message} /></div>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="primary" className="rounded-full" busy={save.isPending} onClick={() => save.mutate()}>Save matrix</Button>
        {saved && <span role="status" className="inline-flex items-center gap-1.5 text-sm text-accent"><Check className="size-4" />Saved</span>}
      </div>
    </Card>
  );
}
