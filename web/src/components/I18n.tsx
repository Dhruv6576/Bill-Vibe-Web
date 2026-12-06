'use client';

import { ChevronDown, Languages } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext } from 'react';
import { type Lang, LANG_COOKIE, LANGS, type T, translate } from '@/lib/i18n';

const LangContext = createContext<Lang>('en');

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

/** For client components: const t = useT(); t('Save'). */
export function useT(): T {
  const lang = useContext(LangContext);
  // Same function until the language changes, so effects that depend on it do not re-run on every redraw.
  return useCallback<T>((text, vars) => translate(lang, text, vars), [lang]);
}

/** English / हिन्दी / ગુજરાતી. Remembered on this device; the page redraws in the new language. */
export function LanguageSwitch() {
  const lang = useContext(LangContext);
  const router = useRouter();
  const current = LANGS.find(([v]) => v === lang)!;
  const choose = (v: string) => {
    document.cookie = `${LANG_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Language"
        className="flex h-9 items-center gap-1.5 rounded-full border border-input px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-hover-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-gold/50 data-[state=open]:bg-hover-2 data-[state=open]:text-foreground">
        <Languages className="size-4 shrink-0" aria-hidden />
        <span className="hidden font-medium text-foreground sm:inline">{current[1]}</span>
        <span className="font-medium text-foreground sm:hidden">{SHORT[lang]}</span>
        <ChevronDown className="size-3.5 opacity-60" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-44 rounded-xl p-1.5">
        <DropdownMenuRadioGroup value={lang} onValueChange={choose}>
          {LANGS.map(([v, l]) => (
            <DropdownMenuRadioItem key={v} value={v} className="cursor-pointer rounded-lg py-2 text-[0.95rem]">{l}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const SHORT: Record<Lang, string> = { en: 'EN', hi: 'हि', gu: 'ગુ' };
