import { useId, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import { Button, Card, SelectField, TextInput } from "../../ui";
import type { CountryOption } from "../../types";
import type { ProfileT } from "./copy";

/** Inline "add profile" form (manual mode). The draft lives in the parent so a re-render keeps it. */
export function AddForm({
  t,
  countries,
  name,
  country,
  busy,
  inputRef,
  onName,
  onCountry,
  onSubmit,
  onCancel,
}: {
  t: ProfileT;
  countries: CountryOption[];
  name: string;
  country: string;
  busy: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onName: (v: string) => void;
  onCountry: (v: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const nameId = useId();
  const valid = name.trim().length > 0 && country !== "";

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (valid && !busy) onSubmit();
  };
  const keydown = (ev: KeyboardEvent<HTMLFormElement>) => {
    // The country list renders in a portal; its Escape must only close the list, not the form.
    if (ev.key !== "Escape" || ev.defaultPrevented) return;
    if (!ev.currentTarget.contains(ev.target as Node)) return;
    ev.preventDefault();
    onCancel();
  };

  return (
    <Card className="pf-add">
      <form className="pf-add-form" onSubmit={submit} onKeyDown={keydown} noValidate>
        <TextInput
          id={nameId}
          ref={inputRef}
          className="pf-add-name"
          type="text"
          maxLength={60}
          autoComplete="off"
          spellCheck={false}
          autoFocus
          aria-label={t.addNameLabel}
          placeholder={t.addNamePlaceholder}
          value={name}
          onChange={(e) => onName(e.target.value)}
        />
        <SelectField
          className="pf-add-country"
          aria-label={t.countryPlaceholder}
          placeholder={t.countryPlaceholder}
          value={country}
          onValueChange={onCountry}
          options={countries.map((c) => ({ value: c.code, label: `${c.name} (${c.code})` }))}
        />
        <div className="pf-add-actions">
          <Button type="submit" variant="primary" disabled={!valid} loading={busy}>
            {t.addSubmit}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            {t.addCancel}
          </Button>
        </div>
      </form>
    </Card>
  );
}
