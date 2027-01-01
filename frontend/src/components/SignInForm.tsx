import { useState, type FormEvent } from "react";

const inputStyle =
  "mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-normal outline-none focus:border-[var(--primary-blue)] focus:ring-2 focus:ring-sky-100";

type SignInFormProps = { notice: string; onSignIn: (username: string) => void };

export function SignInForm({ notice, onSignIn }: SignInFormProps) {
  const [error, setError] = useState(notice);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const credentials = Object.fromEntries(new FormData(event.currentTarget));
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      if (response.status === 401) {
        setError("Incorrect username or password.");
        return;
      }
      if (!response.ok) throw new Error();
      const session = await response.json();
      onSignIn(session.username);
    } catch {
      setError("Could not sign in. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_top_left,#209dd727,transparent_58%),radial-gradient(ellipse_at_bottom_right,#75399120,transparent_58%)] px-5 py-10">
      <section className="w-full max-w-[420px] rounded-[32px] border border-[var(--stroke)] bg-white p-7 shadow-[var(--shadow)] sm:p-10">
        <div className="flex items-center gap-3">
          <div aria-hidden="true" className="flex h-11 w-11 items-start justify-center gap-1 rounded-xl bg-[var(--navy-dark)] pt-3">
            <span className="h-5 w-1.5 rounded-full bg-[var(--accent-yellow)]" />
            <span className="h-3 w-1.5 rounded-full bg-white" />
            <span className="h-4 w-1.5 rounded-full bg-[var(--primary-blue)]" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Kanban Studio</h1>
        </div>
        <h2 className="mt-9 font-display text-xl font-semibold">Sign in to your board</h2>
        <form onSubmit={submit} className="mt-6 space-y-5 text-sm font-semibold">
          <label className="block">
            Username
            <input name="username" autoComplete="username" required className={inputStyle} />
          </label>
          <label className="block">
            Password
            <input name="password" type="password" autoComplete="current-password" required className={inputStyle} />
          </label>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={pending}
            className="mt-2 w-full rounded-full bg-[var(--secondary-purple)] px-5 py-3 text-base font-semibold text-white hover:brightness-110 disabled:opacity-60"
          >
            {pending ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
