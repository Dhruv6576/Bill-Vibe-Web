'use client';

import { RotateCw } from 'lucide-react';

/** A page failed to load (usually no internet). Nothing is lost: data lives on the server. */
export default function PageError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="card mx-auto mt-10 max-w-md space-y-3 border-pay/40">
      <h1 className="section-title">This page did not load</h1>
      <p className="text-muted-foreground">Check the internet connection and try again. Your saved data is safe.</p>
      <button type="button" className="btn btn-primary" onClick={reset}><RotateCw aria-hidden />Try again</button>
    </div>
  );
}
