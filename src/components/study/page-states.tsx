import { Link, useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function PageError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div role="alert" className="space-y-4">
      <h1 className="text-2xl font-semibold">This page did not load</h1>
      <p>Nothing has been lost. Please try again.</p>
      <Button
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

export function PageMissing() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Session not found</h1>
      <p>It may have been deleted, or it belongs to a different account.</p>
      <Button asChild>
        <Link to="/home">Back to your sessions</Link>
      </Button>
    </div>
  );
}
