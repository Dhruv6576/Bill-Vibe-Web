'use client';

import { LoaderCircle, Lock } from 'lucide-react';
import { useActionState } from 'react';
import { signIn } from './actions';

export default function LoginPage() {
  const [error, action, pending] = useActionState(signIn, null);
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section aria-hidden className="relative hidden overflow-hidden bg-board p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <BoardArt />
        <span className="relative text-xl font-semibold">BillVibe</span>
        <div className="relative max-w-md space-y-3">
          <p className="text-[2.2rem] leading-tight font-semibold">Bills, stock and money in one place.</p>
          <p className="text-lg text-board-ink">Every entry is saved on the server the moment you press Save, and backed up every night.</p>
        </div>
      </section>

      <section className="flex items-center justify-center p-5">
        <form action={action} className="w-full max-w-sm space-y-5">
          <div className="space-y-1">
            <div className="mb-5 flex items-center gap-2 text-board lg:hidden"><span className="size-3 rounded-full bg-copper" /><span className="text-xl font-semibold">BillVibe</span></div>
            <h1 className="page-title">Log in</h1>
            <p className="text-muted">Use the owner email and password.</p>
          </div>
          <label className="field">
            <span>Email</span>
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label className="field">
            <span>Password</span>
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          {error && <p role="alert" className="rounded-lg bg-pay-soft p-3 text-pay">{error}</p>}
          <button className="btn btn-primary w-full text-lg" disabled={pending}>
            {pending ? <LoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <Lock aria-hidden />}
            {pending ? 'Logging in…' : 'Log in'}
          </button>
        </form>
      </section>
    </main>
  );
}

function BoardArt() {
  return (
    <svg className="absolute inset-0 size-full opacity-20" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" fill="none">
      <g stroke="#c9844d" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M0 120h180l40 40v140l60 60h320" /><path d="M0 220h120l30 30v300l50 50h400" />
        <path d="M600 60H420l-40 40v120" /><path d="M300 800V640l40-40h260" /><path d="M0 700h200l40-40V480" />
      </g>
      <g fill="#0f3b2c" stroke="#c9844d" strokeWidth="3">
        <circle cx="380" cy="220" r="9" /><circle cx="240" cy="480" r="9" /><circle cx="180" cy="120" r="9" /><circle cx="300" cy="800" r="9" />
      </g>
      <rect x="400" y="380" width="120" height="120" rx="10" fill="#a85a22" opacity=".5" />
    </svg>
  );
}
