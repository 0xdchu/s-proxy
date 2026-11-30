import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import * as Label from "@radix-ui/react-label";

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Render the control; receives the id to wire label/aria. */
  children: (id: string, describedBy: string | undefined) => ReactNode;
}

export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const hintId = hint || error ? `${id}-hint` : undefined;
  return (
    <div className="ui-field">
      <Label.Root className="ui-label" htmlFor={id}>
        {label}
      </Label.Root>
      {children(id, hintId)}
      {error ? (
        <p id={hintId} className="ui-hint is-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="ui-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { mono?: boolean }>(
  function TextInput({ className, mono, ...rest }, ref) {
    return <input ref={ref} className={`ui-input ${mono ? "is-mono" : ""} ${className ?? ""}`} {...rest} />;
  }
);
