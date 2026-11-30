import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-ghost";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, sets aria-busy and disables the button. */
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading = false, icon, className, children, disabled, type = "button", ...rest },
  ref
) {
  const cls = ["ui-btn", `ui-btn-${variant}`, `ui-btn-${size}`, loading ? "is-loading" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
  return (
    <button ref={ref} type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="ui-spinner" aria-hidden="true" /> : icon ? <span className="ui-btn-icon" aria-hidden="true">{icon}</span> : null}
      {children}
    </button>
  );
});

/** Icon-only button: `label` is mandatory (it is the accessible name and the tooltip text). */
export const IconButton = forwardRef<HTMLButtonElement, Omit<ButtonProps, "children" | "icon"> & { label: string; icon: ReactNode }>(
  function IconButton({ label, icon, className, variant = "ghost", size = "sm", ...rest }, ref) {
    return (
      <Button ref={ref} variant={variant} size={size} aria-label={label} title={label} className={`ui-icon-btn ${className ?? ""}`} {...rest}>
        {icon}
      </Button>
    );
  }
);
