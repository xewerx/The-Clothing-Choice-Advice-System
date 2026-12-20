import { Check } from "lucide-react";
import { languageFlag, languageName } from "../lib/locale";

/** FR02 - pick one or more known languages. */
export function LanguagePicker({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const toggle = (l: string) => onChange(value.includes(l) ? value.filter((x) => x !== l) : [...value, l]);
  return (
    <div className="chips">
      {options.map((l) => {
        const on = value.includes(l);
        return (
          <button
            type="button"
            key={l}
            className={`chip ${on ? "chip-on" : ""}`}
            aria-pressed={on}
            title={languageName(l)}
            onClick={() => toggle(l)}
          >
            {on && <Check size={14} />} {languageFlag(l)} {l.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
