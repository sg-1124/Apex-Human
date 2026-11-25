"use client";

import { useEffect } from "react";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="pg pg-center">
      <div className="hire">
        <h1 className="hire-title">This page didn&apos;t load</h1>
        <p className="hire-text">Something went wrong on our side. Your work is safe.</p>
        <button type="button" className="lp-btn lp-btn-primary" onClick={reset}>
          Try again
        </button>
      </div>
    </div>
  );
}
