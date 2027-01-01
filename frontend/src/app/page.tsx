"use client";

import { useCallback, useEffect, useState } from "react";
import { Workspace } from "@/components/Workspace";
import { SignInForm } from "@/components/SignInForm";

export default function Home() {
  const [username, setUsername] = useState<string | null>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const signOut = useCallback((reason = "") => {
    setNotice(reason);
    setUsername(null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function checkSession() {
      try {
        const response = await fetch("/api/session", { signal: controller.signal });
        if (!response.ok) throw new Error();
        const session = await response.json();
        setUsername(session.username);
      } catch {
        if (!controller.signal.aborted) setError("Could not check your session.");
      }
    }
    checkSession();
    return () => controller.abort();
  }, []);

  if (username === undefined) {
    return (
      <main className="grid min-h-dvh place-content-center gap-3 text-center">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="font-semibold text-[var(--secondary-purple)]" onClick={() => window.location.reload()}>
              Try again
            </button>
          </>
        ) : (
          <p role="status">Checking session...</p>
        )}
      </main>
    );
  }

  if (username === null) return <SignInForm notice={notice} onSignIn={setUsername} />;

  return <Workspace username={username} onSignOut={signOut} />;
}
