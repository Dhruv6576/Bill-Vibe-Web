'use client';

import { Languages } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createContext, useContext } from 'react';
import { type Lang, LANG_COOKIE, LANGS, type T, translate } from '@/lib/i18n';

const LangContext = createContext<Lang>('en');

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

/** For client components: const t = useT(); t('Save'). */
export function useT(): T {
  const lang = useContext(LangContext);
  return (text, vars) => translate(lang, text, vars);
}

/** English / हिन्दी / ગુજરાતી. Remembered on this device; the page redraws in the new language. */
export function LanguageSwitch() {
  const lang = useContext(LangContext);
  const router = useRouter();
  return (
    <label className="flex h-9 items-center gap-1 rounded-full border border-input pr-1 pl-2.5 text-muted-foreground">
      <Languages className="size-4 shrink-0" aria-hidden />
      <span className="sr-only">Language</span>
      <select value={lang} className="h-8 bg-transparent text-sm text-foreground outline-none"
        onChange={(e) => {
          document.cookie = `${LANG_COOKIE}=${e.target.value}; path=/; max-age=31536000; samesite=lax`;
          router.refresh();
        }}>
        {LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
