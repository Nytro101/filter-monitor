import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";
// Segmented control (square-ish), used for the 3D metric switch.
const Tabs = TabsPrimitive.Root;
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn("bg-muted/70 text-muted-foreground inline-flex h-9 items-center rounded-md border p-0.5", className)} {...props} />;
}
function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return <TabsPrimitive.Trigger className={cn(
    "inline-flex h-full items-center justify-center rounded-[4px] gap-1.5 px-3 text-[13px] font-medium [&_svg]:size-3.5 whitespace-nowrap transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:data-[state=active]:bg-input/50",
    className)} {...props} />;
}
export { Tabs, TabsList, TabsTrigger };
