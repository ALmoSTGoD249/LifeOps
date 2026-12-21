import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { api, type User } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Avatar, Button, Card, ErrorNote, Field, Select, Spinner, cx } from "../components/ui";
import PriorityMatrixEditor from "../components/PriorityMatrixEditor";
import { PageHeader } from "./Placeholder";

export default function Administration() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", password: "", role: "user" });
  const users = useQuery({ queryKey: ["users", "all"], queryFn: () => api<User[]>("/users?include_inactive=true") });
  const refresh = () => qc.invalidateQueries({ queryKey: ["users"] });

  const create = useMutation({
    mutationFn: () => api<User>("/users", { method: "POST", body: form }),
    onSuccess: () => { setAdding(false); setForm({ full_name: "", email: "", password: "", role: "user" }); refresh(); },
  });
  const patch = useMutation({
    mutationFn: (v: { id: string; body: Partial<Pick<User, "role" | "is_active">> }) => api<User>(`/users/${v.id}`, { method: "PATCH", body: v.body }),
    onSuccess: refresh,
  });

  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(); };
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-6">
      <PageHeader title="Administration" subtitle="Household members and roles." />
      <Card title="Members" action={<Button variant="primary" className="rounded-full" onClick={() => setAdding((a) => !a)}><UserPlus className="size-4" />Add member</Button>}>
        {adding && (
          <form onSubmit={submit} className="mb-6 grid gap-4 rounded-[18px] border border-line bg-surface2/40 p-4 sm:grid-cols-2">
            <Field label="Full name" required value={form.full_name} onChange={set("full_name")} />
            <Field label="Email" type="email" required value={form.email} onChange={set("email")} />
            <Field label="Temporary password (min 10 characters)" type="password" required minLength={10} autoComplete="new-password" value={form.password} onChange={set("password")} />
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-muted">Role</span>
              <Select value={form.role} onChange={set("role")} className="h-11 w-full rounded-xl"><option value="user">Standard user</option><option value="admin">Admin</option></Select>
            </label>
            {create.isError && <div className="sm:col-span-2"><ErrorNote message={(create.error as Error).message} /></div>}
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" variant="primary" className="rounded-full" busy={create.isPending}>Create member</Button>
              <Button type="button" variant="ghost" className="rounded-full" onClick={() => setAdding(false)}>Cancel</Button>
            </div>
          </form>
        )}

        {users.isLoading ? <div className="h-24"><Spinner /></div> : users.isError ? <ErrorNote message={(users.error as Error).message} /> : (
          <ul className="divide-y divide-line">
            {users.data!.map((u) => {
              const self = u.id === me?.id;
              return (
                <li key={u.id} className="flex flex-wrap items-center gap-3 py-3.5 first:pt-0 last:pb-0">
                  <Avatar name={u.full_name} src={u.avatar_url} size={38} />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="flex items-center gap-2 truncate text-sm font-medium">
                      <span className="truncate">{u.full_name}</span>
                      {self && <span className="shrink-0 rounded-full bg-surface2 px-2 py-0.5 text-[10px] font-normal text-muted">you</span>}
                    </p>
                    <p className="truncate text-xs text-muted">{u.email}</p>
                  </div>
                  <Select aria-label={`Role for ${u.full_name}`} value={u.role} disabled={self} onChange={(e) => patch.mutate({ id: u.id, body: { role: e.target.value } })} className="h-10 rounded-full">
                    <option value="user">Standard user</option><option value="admin">Admin</option>
                  </Select>
                  <Button variant="ghost" className="rounded-full" disabled={self} aria-pressed={u.is_active} onClick={() => patch.mutate({ id: u.id, body: { is_active: !u.is_active } })}>
                    <span aria-hidden="true" className={cx("size-2 rounded-full", u.is_active ? "bg-success" : "bg-neutral")} />
                    {u.is_active ? "Active" : "Deactivated"}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {patch.isError && <div className="mt-4"><ErrorNote message={(patch.error as Error).message} /></div>}
      </Card>
      <PriorityMatrixEditor />
    </div>
  );
}
