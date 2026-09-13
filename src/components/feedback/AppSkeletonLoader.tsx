import React from 'react';

export const AppSkeletonLoader: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex font-sans overflow-hidden">
      {/* Top micro animated accent line */}
      <div className="fixed top-0 left-0 right-0 z-50 h-0.5 bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div className="h-full bg-gradient-to-r from-indigo-500 via-sky-400 to-indigo-600 animate-pulse w-full" />
      </div>

      {/* Desktop Sidebar Skeleton */}
      <aside className="hidden lg:flex flex-col w-64 border-r border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 shrink-0 h-screen sticky top-0 p-4 justify-between">
        <div className="space-y-6">
          {/* Logo & Brand Skeleton */}
          <div className="flex items-center gap-3 px-2">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 animate-pulse" />
            <div className="space-y-1.5 flex-1">
              <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-2.5 w-16 bg-slate-200/70 dark:bg-slate-800/60 rounded animate-pulse" />
            </div>
          </div>

          {/* Business Switcher Box Skeleton */}
          <div className="p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-700 animate-pulse" />
              <div className="space-y-1">
                <div className="h-3 w-24 bg-slate-200 dark:bg-slate-700 rounded animate-pulse" />
                <div className="h-2 w-16 bg-slate-200/60 dark:bg-slate-800 rounded animate-pulse" />
              </div>
            </div>
            <div className="w-4 h-4 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
          </div>

          {/* Navigation Links Skeleton */}
          <div className="space-y-1.5 pt-2">
            {[...Array(8)].map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-transparent"
              >
                <div className="w-4.5 h-4.5 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse shrink-0" />
                <div
                  className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded animate-pulse"
                  style={{ width: `${60 + (i % 4) * 12}%` }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Platform Badge Skeleton */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-28 bg-slate-200 dark:bg-slate-700 rounded animate-pulse" />
            <div className="h-3 w-10 bg-slate-200 dark:bg-slate-700 rounded-full animate-pulse" />
          </div>
          <div className="h-2.5 w-full bg-slate-200/70 dark:bg-slate-800 rounded animate-pulse" />
        </div>
      </aside>

      {/* Main Area Skeleton */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Navbar Skeleton */}
        <header className="h-16 border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 px-4 sm:px-6 flex items-center justify-between shrink-0">
          <div className="w-48 sm:w-72 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse" />
          </div>
        </header>

        {/* Page Content Skeleton */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-7xl w-full mx-auto space-y-6">
          {/* Header Skeleton */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="h-7 w-44 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
              <div className="h-4 w-72 bg-slate-200/70 dark:bg-slate-800/70 rounded-md animate-pulse" />
            </div>
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-24 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-9 w-32 rounded-xl bg-indigo-200/70 dark:bg-indigo-950/60 animate-pulse" />
            </div>
          </div>

          {/* 4 KPI Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="h-3 w-20 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
                </div>
                <div className="h-7 w-32 bg-slate-200 dark:bg-slate-700 rounded-md animate-pulse" />
                <div className="h-3 w-28 bg-slate-200/70 dark:bg-slate-800/70 rounded animate-pulse" />
              </div>
            ))}
          </div>

          {/* Bottom 2-Col Grid Skeleton */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Large Table Card Skeleton */}
            <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="h-5 w-36 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              </div>
              <div className="space-y-3 pt-1">
                {[...Array(5)].map((_, idx) => (
                  <div key={idx} className="flex items-center justify-between py-2 border-b border-slate-50 dark:border-slate-800/50">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
                      <div className="space-y-1.5">
                        <div className="h-3.5 w-32 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                        <div className="h-2.5 w-20 bg-slate-200/60 dark:bg-slate-800/60 rounded animate-pulse" />
                      </div>
                    </div>
                    <div className="space-y-1.5 text-right">
                      <div className="h-3.5 w-16 bg-slate-200 dark:bg-slate-800 rounded animate-pulse ml-auto" />
                      <div className="h-2.5 w-12 bg-slate-200/60 dark:bg-slate-800/60 rounded animate-pulse ml-auto" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Card Skeleton */}
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="h-5 w-28 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                <div className="h-4 w-12 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              </div>
              <div className="space-y-3 pt-1">
                {[...Array(4)].map((_, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/60 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="h-3.5 w-24 bg-slate-200 dark:bg-slate-700 rounded animate-pulse" />
                      <div className="h-3 w-8 bg-slate-200 dark:bg-slate-700 rounded animate-pulse" />
                    </div>
                    <div className="h-2.5 w-36 bg-slate-200/60 dark:bg-slate-800 rounded animate-pulse" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
