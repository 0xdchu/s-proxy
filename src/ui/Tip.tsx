import * as Tooltip from "@radix-ui/react-tooltip";
import type { ReactNode } from "react";

/**
 * Tooltip. A disabled <button> swallows pointer/focus events, so pass `wrapDisabled` to wrap the
 * child in a focusable span: the explanation then still shows ("why is Start greyed out?").
 */
export function Tip({
  content,
  children,
  side = "top",
  wrapDisabled,
}: {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  wrapDisabled?: boolean;
}) {
  if (!content) return <>{children}</>;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        {wrapDisabled ? (
          <span className="ui-tip-wrap" tabIndex={0}>
            {children}
          </span>
        ) : (
          (children as React.ReactElement)
        )}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="ui-tooltip" side={side} sideOffset={6}>
          {content}
          <Tooltip.Arrow className="ui-tooltip-arrow" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export const TipProvider = Tooltip.Provider;
