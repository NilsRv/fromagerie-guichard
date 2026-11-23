import type { ChangeEventHandler } from "react";

interface FormatOptionProps {
  name: string;
  value: string | number;
  label?: string;
  checked: boolean;
  onChange: ChangeEventHandler<HTMLInputElement>;
  occasion?: boolean;
  disabled?: boolean;
}

export function FormatOption({
  name,
  value,
  label = String(value),
  checked,
  onChange,
  occasion = false,
  disabled = false,
}: FormatOptionProps) {
  return (
    <label className="plateau-format">
      <input
        disabled={disabled}
        type="radio"
        name={name}
        aria-label={label}
        value={value}
        checked={checked}
        onChange={onChange}
      />
      <span className={occasion ? "meal-occasion-copy" : undefined}>
        {occasion ? (
          <strong>{label.toLocaleLowerCase("fr-FR")}</strong>
        ) : (
          <span className="plateau-format-copy">
            <span>{label.split(" ")[0]}</span>
            <span>{label.split(" ").slice(1).join(" ")}</span>
          </span>
        )}
      </span>
    </label>
  );
}
