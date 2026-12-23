import { useLayoutEffect, useRef, useState, type RefObject } from "react";

/** The strong ease-out of index.css, for the animations started from JavaScript. */
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
const EASE_IN_OUT = "cubic-bezier(0.77, 0, 0.175, 1)";

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Time between two steps of a workflow, for the signal that goes through it. */
const SIGNAL_STEP = 170;

/**
 * Sends one signal through a drawn workflow. Its parts say their turn with `data-signal`: a wire
 * (`data-wire`) is swept by the colour, a step swells as the signal reaches it.
 */
export function runSignal(root: HTMLElement, delay = 0) {
  if (prefersReducedMotion()) return;
  const parts = [...root.querySelectorAll<HTMLElement>("[data-signal]")];
  // A second signal waits for the first one to be gone.
  if (parts.some((part) => part.getAnimations().length > 0)) return;
  for (const part of parts) {
    const at = delay + Number(part.dataset.signal) * SIGNAL_STEP;
    if (part.dataset.wire === undefined) {
      part.animate([{ scale: 1 }, { scale: 1.08, offset: 0.35 }, { scale: 1 }], {
        delay: at,
        duration: 420,
        easing: EASE_OUT,
      });
    } else {
      const down = part.offsetHeight > part.offsetWidth && part.dataset.wire !== "fork";
      part.animate(
        [
          { clipPath: down ? "inset(0 0 100% 0)" : "inset(0 100% 0 0)" },
          { clipPath: "inset(0 0 0 0)" },
          { clipPath: down ? "inset(100% 0 0 0)" : "inset(0 0 0 100%)" },
        ],
        { delay: at, duration: 380, easing: "linear" },
      );
    }
  }
}

/**
 * When an item joins or leaves a list, the others glide to their new place instead of jumping.
 * `quiet` holds the search and the filter: when it changes, the new list is there at once, since
 * cards that cross the page would hide the ones that appear.
 */
export function useGlide(list: RefObject<HTMLElement | null>, quiet: string) {
  const places = useRef(new Map<Element, { x: number; y: number }>());
  const lastQuiet = useRef(quiet);

  useLayoutEffect(() => {
    if (!list.current) {
      places.current.clear();
      return;
    }
    const animated = lastQuiet.current === quiet && places.current.size > 0;
    const next = new Map<Element, { x: number; y: number }>();
    for (const item of list.current.children) {
      if (!(item instanceof HTMLElement)) continue;
      const place = { x: item.offsetLeft, y: item.offsetTop };
      next.set(item, place);
      if (!animated) continue;
      const before = places.current.get(item);
      if (!before) {
        item.animate([{ opacity: 0, scale: prefersReducedMotion() ? 1 : 0.97 }, {}], {
          duration: 200,
          easing: EASE_OUT,
        });
      } else if ((before.x !== place.x || before.y !== place.y) && !prefersReducedMotion()) {
        // "add": a change during a glide bends the movement instead of restarting it.
        item.animate(
          [{ translate: `${before.x - place.x}px ${before.y - place.y}px` }, { translate: "0 0" }],
          { duration: 280, easing: EASE_IN_OUT, composite: "add" },
        );
      }
    }
    places.current = next;
    lastQuiet.current = quiet;
  });
}

/** The last value that was not null: what a dialog keeps showing while it closes. */
export function useLastValue<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}
