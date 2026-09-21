"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log the error to an error reporting service
    console.error("Next.js Application Error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 text-white p-8">
      <h2 className="text-2xl font-bold text-red-500 mb-4">Something went wrong!</h2>
      <div className="bg-zinc-900 p-6 rounded-lg font-mono text-sm max-w-3xl overflow-auto border border-zinc-800">
        <p className="text-red-400 font-bold">{error.name || 'Error'}: {error.message}</p>
        {error.stack && (
            <pre className="mt-4 text-zinc-400 text-xs whitespace-pre-wrap">{error.stack}</pre>
        )}
      </div>
      <button
        className="mt-8 px-6 py-2 bg-amber-600 hover:bg-amber-500 rounded text-black font-bold transition-colors"
        onClick={() => reset()}
      >
        Try again
      </button>
    </div>
  );
}
