import * as RSwitch from "@radix-ui/react-switch";
import * as Label from "@radix-ui/react-label";
import { useId, type ReactNode } from "react";

/** A labelled on/off setting row. */
export function SwitchRow({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="ui-switch-row">
      <div className="ui-switch-text">
        <Label.Root className="ui-label" htmlFor={id}>
          {label}
        </Label.Root>
        {description ? <p className="ui-hint">{description}</p> : null}
      </div>
      <RSwitch.Root id={id} className="ui-switch" checked={checked} onCheckedChange={onCheckedChange} disabled={disabled}>
        <RSwitch.Thumb className="ui-switch-thumb" />
      </RSwitch.Root>
    </div>
  );
}
