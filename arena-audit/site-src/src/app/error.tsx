"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Primitives";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-20 text-center md:py-28">
      <h1 className="font-display text-xl text-mist-100">Something went wrong</h1>
      <p className="mt-2 text-sm text-mist-500">
        A temporary glitch on our side. Try again, and if it keeps happening come back in a minute.
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-mist-700">ref: {error.digest}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <Button onClick={reset}>
          <RotateCcw size={14} /> Try again
        </Button>
        <Link href="/matches" className="inline-flex items-center gap-2 rounded-lg border border-void-600 px-4 py-2 text-sm font-medium text-mist-100 hover:bg-void-800">
          Back to matches
        </Link>
      </div>
    </div>
  );
}
