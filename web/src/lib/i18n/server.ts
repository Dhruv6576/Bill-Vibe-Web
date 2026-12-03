import { cookies } from 'next/headers';
import { cache } from 'react';
import { LANG_COOKIE, type Lang, safeLang, type T, translate } from './index';

export const getLang = cache(async (): Promise<Lang> => safeLang((await cookies()).get(LANG_COOKIE)?.value));

/** For server components: const t = await getT(); t('Invoices'). */
export async function getT(): Promise<T> {
  const lang = await getLang();
  return (text, vars) => translate(lang, text, vars);
}
