import { GST_STATES } from '@/lib/states';

type TextProps = React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string };

export function TextField({ label, ...input }: TextProps) {
  return (
    <label className="field">
      <span>{label}</span>
      <input {...input} defaultValue={input.defaultValue ?? ''} />
    </label>
  );
}

export function StateSelect({ name = 'state_code', defaultValue, label = 'State' }: { name?: string; defaultValue?: string; label?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select name={name} defaultValue={defaultValue ?? ''} required>
        <option value="" disabled>Choose state</option>
        {GST_STATES.map((s) => (
          <option key={s.code} value={s.code}>{s.code} – {s.name}</option>
        ))}
      </select>
    </label>
  );
}

/** FormData -> plain object of strings (what server actions validate). */
export function formObject(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, String(v)]));
}
