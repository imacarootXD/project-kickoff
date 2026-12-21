import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { StoredNote } from "@/components/study/stored-note";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

// Everything under this folder needs sign-in. The sign-in session lives in the browser,
// so these pages are rendered there. Every server function checks sign-in again itself.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { userId: data.user.id };
  },
  component: SignedInLayout,
});

const navLink =
  "rounded-sm px-2 py-1 font-bold underline-offset-4 hover:underline data-[status=active]:underline";

function SignedInLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  };
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to main content
      </a>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link to="/home" className="font-display text-xl font-semibold">
            Study AI
          </Link>
          <nav aria-label="Main" className="flex flex-1 flex-wrap gap-x-2 gap-y-1">
            <Link to="/home" className={navLink}>
              Sessions
            </Link>
            <Link to="/reports" className={navLink}>
              Reports
            </Link>
            <Link to="/progress" className={navLink}>
              Progress
            </Link>
          </nav>
          <Button variant="outline" className="border-input" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-5">
          <StoredNote />
        </div>
      </footer>
    </div>
  );
}
