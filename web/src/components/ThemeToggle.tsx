'use client';

import { Moon, Sun } from 'lucide-react';

/** Switches dark/light instantly and remembers it in a cookie for the next page load. */
export function ThemeToggle() {
  const flip = () => {
    const dark = document.documentElement.classList.toggle('dark');
    document.cookie = `theme=${dark ? 'dark' : 'light'}; path=/; max-age=31536000; samesite=lax`;
  };
  return (
    <button type="button" onClick={flip} aria-label="Switch between dark and light"
      className="grid size-9 place-items-center rounded-full border border-input text-muted-foreground transition-colors hover:bg-hover-2 hover:text-foreground">
      <Sun className="hidden size-4 dark:block" aria-hidden />
      <Moon className="size-4 dark:hidden" aria-hidden />
    </button>
  );
}
