import * as Select from "@radix-ui/react-select";
import { CheckIcon, ChevronDownIcon } from "@radix-ui/react-icons";
import type { ReactNode, Ref } from "react";

export interface SelectOption {
  /** Must not be "" (reserved by Radix for "no selection"). */
  value: string;
  label: ReactNode;
  disabled?: boolean;
}
export interface SelectGroup {
  label?: string;
  options: SelectOption[];
}

export interface SelectFieldProps {
  value: string;
  onValueChange: (value: string) => void;
  /** Either a flat list or labelled groups. */
  options?: SelectOption[];
  groups?: SelectGroup[];
  placeholder?: string;
  disabled?: boolean;
  /** Accessible name when there is no visible <label>. */
  "aria-label"?: string;
  /** Pass Field's `describedBy` when the select sits inside a Field with a hint/error. */
  "aria-describedby"?: string;
  id?: string;
  className?: string;
  size?: "sm" | "md";
  autoFocus?: boolean;
  /** Ref to the trigger button (to move focus there). */
  triggerRef?: Ref<HTMLButtonElement>;
}

/** Radix Select styled for the app. Native-like typeahead; keyboard accessible. */
export function SelectField({
  value,
  onValueChange,
  options,
  groups,
  placeholder,
  disabled,
  className,
  size = "md",
  id,
  autoFocus,
  triggerRef,
  ...aria
}: SelectFieldProps) {
  const all: SelectGroup[] = groups ?? [{ options: options ?? [] }];
  return (
    <Select.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <Select.Trigger ref={triggerRef} id={id} autoFocus={autoFocus} className={`ui-select ui-select-${size} ${className ?? ""}`} aria-label={aria["aria-label"]} aria-describedby={aria["aria-describedby"]}>
        <Select.Value placeholder={placeholder} />
        <Select.Icon className="ui-select-chevron">
          <ChevronDownIcon />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="ui-select-content" position="popper" sideOffset={6} collisionPadding={12}>
          <Select.Viewport className="ui-select-viewport">
            {all.map((g, gi) => (
              <Select.Group key={g.label ?? gi}>
                {g.label ? <Select.Label className="ui-select-label">{g.label}</Select.Label> : null}
                {g.options.map((o) => (
                  <Select.Item key={o.value} value={o.value} disabled={o.disabled} className="ui-select-item">
                    <Select.ItemText>{o.label}</Select.ItemText>
                    <Select.ItemIndicator className="ui-select-check">
                      <CheckIcon />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.Group>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
