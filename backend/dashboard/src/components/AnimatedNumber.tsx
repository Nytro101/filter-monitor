import { useCount } from "@/lib/anim";
export function AnimatedNumber({ value, decimals = 0, suffix = "" }: { value: number | null | undefined; decimals?: number; suffix?: string }) {
  const ref = useCount(value, decimals, suffix);
  return <span ref={ref}>–</span>;
}
