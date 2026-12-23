import { useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The pill behind the current item of a row. It is a coloured copy of the whole row, cut to the
 * item marked `data-active`: when the cut slides, the text changes colour exactly under its edge.
 * Decorative: the row under it holds the real links or buttons.
 */
export function ActivePill({
  active,
  className,
  children,
}: {
  active: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (ref.current) place(ref.current, shown.current !== null && shown.current !== active);
    shown.current = active;
  }, [active]);

  // The items change size with the language, the font and the width of the window.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    let size = `${element.offsetWidth}x${element.offsetHeight}`;
    const observer = new ResizeObserver(() => {
      const next = `${element.offsetWidth}x${element.offsetHeight}`;
      if (next !== size) place(element, false);
      size = next;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      inert
      className={cn(
        "pointer-events-none absolute inset-0 transition-[clip-path] duration-250 ease-in-out motion-reduce:transition-none",
        className,
      )}
    >
      {children}
    </div>
  );
}

function place(row: HTMLElement, glide: boolean) {
  const item = row.querySelector<HTMLElement>("[data-active]");
  row.style.transitionDuration = glide ? "" : "0s";
  if (!item) {
    row.style.clipPath = "inset(0 100% 0 0)";
    return;
  }
  const top = item.offsetTop;
  const left = item.offsetLeft;
  const right = row.clientWidth - left - item.offsetWidth;
  const bottom = row.clientHeight - top - item.offsetHeight;
  row.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px round 999px)`;
}
