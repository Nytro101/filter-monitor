import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Square-cornered status tag with a small square marker: deliberately not a pill.
const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[13px] font-semibold whitespace-nowrap",
  {
    variants: {
      tone: {
        ok: "border-ok/30 bg-ok/10 text-ok",
        warn: "border-warn/30 bg-warn/10 text-warn",
        bad: "border-bad/30 bg-bad/10 text-bad",
        neutral: "border-border bg-muted text-muted-foreground",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);
function Badge({ className, tone, children, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props}>
    <span className="size-2 bg-current" />{children}
  </span>;
}
export { Badge };
