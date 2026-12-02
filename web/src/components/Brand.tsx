import { BookOpenText } from 'lucide-react';

/** The app's own name and mark (the business name is shown separately). */
export function AppLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-b from-gold-1 to-gold-3 text-[#141311] shadow-[0_2px_10px_rgba(0,0,0,.3)]" aria-hidden>
        <BookOpenText className="size-5" />
      </span>
      <span className="font-script text-3xl leading-none text-gold">Munim</span>
    </div>
  );
}
