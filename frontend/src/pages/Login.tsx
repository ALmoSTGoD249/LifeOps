import { useState, type FormEvent } from "react";
import { useAuth } from "../lib/auth";
import { Button, ErrorNote, Field } from "../components/ui";

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try { await login(email.trim(), password); }
    catch (err) { setError(err instanceof Error ? err.message : "Login failed"); }
    finally { setBusy(false); }
  }

  return (
    <main className="safe-top safe-bottom grid h-[100svh] min-h-svh place-items-center px-5">
      <div className="w-full max-w-[360px]">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-[16px] bg-accent text-xl font-bold text-accentfg shadow-sm">L</div>
          <h1 className="text-[28px] font-bold tracking-[-.04em]">LifeOps</h1>
          <p className="mt-1 text-[15px] text-muted">Our Dreams. Our life. Under control.</p>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-sm)]">
          <Field label="Email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <ErrorNote message={error} />}
          <Button type="submit" variant="primary" busy={busy} className="h-11 w-full rounded-xl">Sign in</Button>
        </form>
      </div>
    </main>
  );
}
