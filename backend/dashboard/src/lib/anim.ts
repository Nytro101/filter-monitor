// Motion helpers built on anime.js v4. All of them respect "reduce motion".
import { useEffect, useLayoutEffect, useRef } from "react";
import { animate, createTimeline, onScroll, splitText, stagger, svg } from "animejs";

export const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = "outExpo";

/** Header intro: draw the logo stroke, split the title into letters and rise them, stagger the controls. */
export function useIntro(root: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const tl = createTimeline({ defaults: { ease } });
    const logo = el.querySelectorAll<SVGPathElement>("[data-anim=logo] path");
    if (logo.length) tl.add(svg.createDrawable(logo), { draw: ["0 0", "0 1"], duration: 1100, ease: "inOutQuart" }, 0);
    const title = el.querySelector<HTMLElement>("[data-anim=title]");
    if (title) {
      const { chars } = splitText(title, { chars: { wrap: "clip" } });
      tl.add(chars, { y: ["100%", "0%"], duration: 700, delay: stagger(18) }, 150);
    }
    tl.add(el.querySelectorAll("[data-anim=ctl]"), { opacity: [0, 1], y: [-6, 0], duration: 600, delay: stagger(60) }, 250);
    return () => { tl.revert(); };
  }, [root]);
}

/** Draws chart lines in (stroke) and fades their fill, whenever `key` changes. */
export function useDrawChart(root: React.RefObject<HTMLElement | null>, key: unknown) {
  useEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    let anims: { revert: () => void }[] = [];
    const id = requestAnimationFrame(() => {
      const strokes = el.querySelectorAll<SVGPathElement>(".recharts-area-curve, .recharts-line-curve");
      const fills = el.querySelectorAll<SVGPathElement>(".recharts-area-area");
      if (strokes.length) anims.push(animate(svg.createDrawable(strokes), { draw: ["0 0", "0 1"], duration: 1400, ease: "inOutCubic" }));
      if (fills.length) anims.push(animate(fills, { opacity: [0, 1], duration: 1200, delay: 350, ease: "outQuad" }));
    });
    return () => { cancelAnimationFrame(id); anims.forEach((a) => a.revert()); anims = []; };
  }, [root, key]);
}

/** Reveals children marked data-reveal as they scroll into view (once). */
export function useScrollReveal(root: React.RefObject<HTMLElement | null>, key: unknown) {
  useEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const items = [...el.querySelectorAll<HTMLElement>("[data-reveal]")];
    const anims = items.map((item, i) => animate(item, {
      opacity: [0, 1], y: [28, 0], scale: [0.985, 1], duration: 900, ease, delay: (i % 2) * 90,
      autoplay: onScroll({ target: item, enter: "bottom-=40 top", repeat: false }),
    }));
    return () => anims.forEach((a) => a.revert());
  }, [root, key]);
}

/** Counts a number up/down to `value` with anime, writing into the span. */
export function useCount(value: number | null | undefined, decimals = 0, suffix = "") {
  const ref = useRef<HTMLSpanElement>(null);
  const cur = useRef({ v: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (value == null || Number.isNaN(value)) { el.textContent = "–"; return; }
    const write = () => { el.textContent = cur.current.v.toFixed(decimals) + suffix; };
    if (reduced()) { cur.current.v = value; write(); return; }
    const a = animate(cur.current, { v: value, duration: 1300, ease: "outExpo", onUpdate: write });
    return () => { a.pause(); };
  }, [value, decimals, suffix]);
  return ref;
}

/** Short pulse used when new live data lands. */
export function flash(el: Element | null) {
  if (!el || reduced()) return;
  animate(el, { boxShadow: ["0 0 0 0 var(--glow-strong)", "0 0 0 10px rgba(0,0,0,0)"], duration: 900, ease: "outQuad" });
}
