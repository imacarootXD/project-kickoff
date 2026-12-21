import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { GoogleButton } from "@/components/study/google-button";
import { StoredNote } from "@/components/study/stored-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSessionUser } from "@/hooks/use-session-user";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => ({ ...(typeof s["tab"] === "string" ? { tab: s["tab"] } : {}) }),
  head: () => ({
    meta: [
      { title: "Sign in — Study AI" },
      { name: "description", content: "Sign in or create an account to teach the AI student and keep your reports." },
      { property: "og:title", content: "Sign in — Study AI" },
      { property: "og:description", content: "Sign in or create an account to teach the AI student and keep your reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

type Notice = { kind: "error" | "info"; text: string } | null;

function NoticeBox({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p
      role={notice.kind === "error" ? "alert" : "status"}
      className={`rounded-md border-l-4 px-3 py-2 text-sm ${
        notice.kind === "error" ? "border-destructive bg-danger-soft" : "border-success bg-success-soft"
      }`}
    >
      {notice.text}
    </p>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const setTab = Route.useNavigate();
  const { tab } = Route.useSearch();
  const { user } = useSessionUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [forgot, setForgot] = useState(false);

  useEffect(() => {
    if (user) void navigate({ to: "/home" });
  }, [user, navigate]);

  const run = async (action: () => Promise<Notice>) => {
    setBusy(true);
    setNotice(null);
    try {
      setNotice(await action());
    } catch {
      setNotice({ kind: "error", text: "Something went wrong. Please try again." });
    }
    setBusy(false);
  };

  const signIn = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error) return null;
      return {
        kind: "error",
        text: /confirm/i.test(error.message)
          ? "Please confirm your email first. Check your inbox for the link we sent."
          : "That email and password did not match. Please check them and try again.",
      };
    });
  };

  const signUp = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() } },
      });
      if (error) return { kind: "error", text: error.message };
      if (data.session) return null;
      return {
        kind: "info",
        text: "Nearly there. We have sent a link to your email. Click it to confirm your address, then sign in.",
      };
    });
  };

  const sendReset = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) return { kind: "error", text: "The reset email could not be sent. Please try again." };
      return { kind: "info", text: "If that email has an account, a link to set a new password is on its way." };
    });
  };

  const emailField = (id: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Email address</Label>
      <Input id={id} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 border-input" />
    </div>
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <Link to="/" className="font-display mb-6 text-xl font-semibold underline-offset-4 hover:underline">
        Study AI
      </Link>
      <div className="space-y-5 rounded-lg border border-border bg-card p-6 shadow-sm">
        {forgot ? (
          <form onSubmit={sendReset} className="space-y-4">
            <h1 className="text-2xl font-semibold">Set a new password</h1>
            <p className="text-sm text-muted-foreground">Enter your email and we will send you a link.</p>
            {emailField("reset-email")}
            <NoticeBox notice={notice} />
            <Button type="submit" disabled={busy} className="h-11 w-full">
              {busy ? "Sending…" : "Send the link"}
            </Button>
            <Button type="button" variant="link" className="px-0" onClick={() => { setForgot(false); setNotice(null); }}>
              Back to sign in
            </Button>
          </form>
        ) : (
          <>
            <h1 className="text-2xl font-semibold">Welcome to Study AI</h1>
            <GoogleButton />
            <p className="text-center text-sm text-muted-foreground">or use your email</p>
            <Tabs value={tab === "signup" ? "signup" : "signin"} onValueChange={(value) => {
              setNotice(null);
              void setTab({ to: ".", search: { tab: value } });
            }}>
              <TabsList className="grid h-11 w-full grid-cols-2">
                <TabsTrigger value="signin" className="h-9">Sign in</TabsTrigger>
                <TabsTrigger value="signup" className="h-9">Create account</TabsTrigger>
              </TabsList>
              <TabsContent value="signin">
                <form onSubmit={signIn} className="space-y-4 pt-2">
                  {emailField("signin-email")}
                  <div className="space-y-1.5">
                    <Label htmlFor="signin-password">Password</Label>
                    <Input id="signin-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 border-input" />
                  </div>
                  <NoticeBox notice={notice} />
                  <Button type="submit" disabled={busy} className="h-11 w-full">
                    {busy ? "Signing in…" : "Sign in"}
                  </Button>
                  <Button type="button" variant="link" className="px-0" onClick={() => { setForgot(true); setNotice(null); }}>
                    Forgotten your password?
                  </Button>
                </form>
              </TabsContent>
              <TabsContent value="signup">
                <form onSubmit={signUp} className="space-y-4 pt-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-name">Your name</Label>
                    <Input id="signup-name" autoComplete="nickname" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} aria-describedby="signup-name-hint" className="h-11 border-input" />
                    <p id="signup-name-hint" className="text-sm text-muted-foreground">
                      What the app should call you. A first name is fine.
                    </p>
                  </div>
                  {emailField("signup-email")}
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-password">Password</Label>
                    <Input id="signup-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="signup-password-hint" className="h-11 border-input" />
                    <p id="signup-password-hint" className="text-sm text-muted-foreground">At least 8 characters.</p>
                  </div>
                  <NoticeBox notice={notice} />
                  <Button type="submit" disabled={busy} className="h-11 w-full">
                    {busy ? "Creating your account…" : "Create account"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </>
        )}
      </div>
      <div className="mt-6">
        <StoredNote />
      </div>
    </main>
  );
}
