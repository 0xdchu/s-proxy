import { useId, useMemo, useState, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import { ShuffleIcon } from "@radix-ui/react-icons";
import { Button, Card, IconButton, SelectField, TextInput } from "../../ui";
import { suggestNames } from "../../lib/personNames";
import type { CountryOption } from "../../types";
import type { ProfileT } from "./copy";

/**
 * Inline "add profile" form (manual mode). The draft lives in the parent so a re-render keeps it.
 * Order is country first, then name: picking a country offers 3 local-style names (never overwrites
 * what the user typed; a click on a chip fills the field).
 */
export function AddForm({
  t,
  countries,
  existingNames,
  name,
  country,
  busy,
  inputRef,
  countryRef,
  onName,
  onCountry,
  onSubmit,
  onCancel,
}: {
  t: ProfileT;
  countries: CountryOption[];
  /** Names already used by other profiles: never suggested again. */
  existingNames: string[];
  name: string;
  country: string;
  busy: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  countryRef: RefObject<HTMLButtonElement | null>;
  onName: (v: string) => void;
  onCountry: (v: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const nameId = useId();
  const valid = name.trim().length > 0 && country !== "";

  // New suggestions when the country changes or Shuffle is pressed; not on every keystroke.
  const [round, setRound] = useState(0);
  // The chip the user clicked (null once they type). Only that name is dropped on a country change.
  const [picked, setPicked] = useState<string | null>(null);
  const suggestions = useMemo(
    () => (country ? suggestNames(country, 3, { exclude: existingNames }) : []),
    // existingNames is read when the set is drawn; a profile being added closes the form anyway.
    [country, round]
  );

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
  // A name that came from the old country's chips must not follow the user to a new country.
  // Anything the user typed themselves is left alone.
  const changeCountry = (next: string) => {
    if (next !== country && picked !== null && name === picked) onName("");
    if (next !== country) setPicked(null);
    onCountry(next);
  };
  const pickSuggestion = (value: string) => {
    setPicked(value);
    onName(value);
    inputRef.current?.focus();
  };

  return (
    <Card className="pf-add">
      <form className="pf-add-form" onSubmit={submit} onKeyDown={keydown} noValidate>
        <div className="pf-add-field pf-add-country">
          <SelectField
            aria-label={t.addCountryLabel}
            autoFocus
            triggerRef={countryRef}
            placeholder={t.countryPlaceholder}
            value={country}
            onValueChange={changeCountry}
            options={countries.map((c) => ({ value: c.code, label: `${c.name} (${c.code})` }))}
          />
        </div>
        <div className="pf-add-field pf-add-name">
          <TextInput
            id={nameId}
            ref={inputRef}
            type="text"
            maxLength={60}
            autoComplete="off"
            spellCheck={false}
            aria-label={t.addNameLabel}
            placeholder={country ? t.addNamePlaceholder : t.addNameNeedsCountry}
            value={name}
            onChange={(e) => {
              setPicked(null);
              onName(e.target.value);
            }}
          />
        </div>
        {suggestions.length > 0 ? (
          <div className="pf-suggest" role="group" aria-label={t.suggestLabel}>
            <span className="pf-suggest-label">{t.suggestLabel}</span>
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className={`pf-chip${s === name ? " is-picked" : ""}`}
                onClick={() => pickSuggestion(s)}
              >
                {s}
              </button>
            ))}
            <IconButton label={t.suggestShuffle} icon={<ShuffleIcon />} onClick={() => setRound((n) => n + 1)} />
          </div>
        ) : null}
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
