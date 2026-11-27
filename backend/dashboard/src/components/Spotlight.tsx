import { useRef } from "react";
import { cn } from "@/lib/utils";
/** Card wrapper whose border and surface light up under the cursor (Morphin-style cursor interaction). */
export function Spotlight({ className, children, ...props }: React.ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    ref.current!.style.setProperty("--mx", `${e.clientX - r.left}px`);
    ref.current!.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  return <div ref={ref} onPointerMove={move} className={cn("spotlight group/spot relative", className)} {...props}>{children}</div>;
}
