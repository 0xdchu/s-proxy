import * as RTabs from "@radix-ui/react-tabs";
import type { ComponentProps } from "react";

export const Tabs = RTabs.Root;
export function TabsList({ className, ...rest }: ComponentProps<typeof RTabs.List>) {
  return <RTabs.List className={`ui-tabs-list ${className ?? ""}`} {...rest} />;
}
export function TabsTrigger({ className, ...rest }: ComponentProps<typeof RTabs.Trigger>) {
  return <RTabs.Trigger className={`ui-tabs-trigger ${className ?? ""}`} {...rest} />;
}
export function TabsContent({ className, ...rest }: ComponentProps<typeof RTabs.Content>) {
  return <RTabs.Content className={`ui-tabs-content ${className ?? ""}`} {...rest} />;
}
