import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — Study AI" },
      { name: "description", content: "Choose a new password for your Study AI account." },
      { property: "og:title", content: "Set a new password — Study AI" },
      { property: "og:description", content: "Choose a new password for your Study AI account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const fromLink = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setState("ready");
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      setState((current) => (current === "ready" ? current : s.session && fromLink ? "ready" : fromLink ? "checking" : "invalid"));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error: failure } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (failure) return setError("Your password could not be changed. The link may have expired; please ask for a new one.");
    toast.success("Your password has been changed");
    void navigate({ to: "/home" });
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="space-y-4 rounded-lg border border-border bg-card p-6 shadow-sm">
        <h1 className="text-2xl font-semibold">Set a new password</h1>
        {state === "invalid" ? (
          <>
            <p>This link is not valid or has expired. Ask for a new one from the sign-in page.</p>
            <Button asChild>
              <Link to="/auth">Go to sign in</Link>
            </Button>
          </>
        ) : state === "checking" ? (
          <p role="status">Checking your link…</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">New password</Label>
              <Input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="new-password-hint" className="h-11 border-input" />
              <p id="new-password-hint" className="text-sm text-muted-foreground">At least 8 characters.</p>
            </div>
            {error && (
              <p role="alert" className="rounded-md border-l-4 border-destructive bg-danger-soft px-3 py-2 text-sm">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className="h-11 w-full">
              {busy ? "Saving…" : "Save new password"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
