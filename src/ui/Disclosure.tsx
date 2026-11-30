import * as Collapsible from "@radix-ui/react-collapsible";
import { ChevronDownIcon } from "@radix-ui/react-icons";
import { useState, type ReactNode } from "react";

/** Collapsible section (e.g. the system diagnostics card). */
export function Disclosure({
  title,
  description,
  children,
  defaultOpen = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} className="ui-card ui-disclosure">
      <Collapsible.Trigger className="ui-disclosure-trigger">
        <span className="ui-card-heading">
          <span className="ui-card-title">{title}</span>
          {description ? <span className="ui-card-desc">{description}</span> : null}
        </span>
        <ChevronDownIcon className="ui-disclosure-chevron" aria-hidden="true" />
      </Collapsible.Trigger>
      <Collapsible.Content className="ui-disclosure-content">{children}</Collapsible.Content>
    </Collapsible.Root>
  );
}
