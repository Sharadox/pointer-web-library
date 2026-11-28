import type { PointerPositionOptions } from "@sharadox/pointer-web-library/pointer-position/type";

interface Followed {
  element: Element;
  options: PointerPositionOptions;
  /** On screen (or near it): only these are measured. */
  visible: boolean;
  near: boolean;
}

const followed = new Set<Followed>();
let pointer: { x: number; y: number } | undefined;
let frame: number | undefined;
let observer: IntersectionObserver | undefined;

/** Measures every element on screen once (all reads first), then gives each the pointer's position. */
function update() {
  frame = undefined;
  const measured = [...followed]
    .filter((entry) => entry.visible && (pointer || entry.near))
    .map((entry) => [entry, entry.element.getBoundingClientRect()] as const);
  for (const [entry, bounds] of measured) {
    const near =
      pointer !== undefined &&
      Math.hypot(
        Math.max(bounds.left - pointer.x, 0, pointer.x - bounds.right),
        Math.max(bounds.top - pointer.y, 0, pointer.y - bounds.bottom),
      ) <= entry.options.range;
    if (!near && !entry.near) continue;
    entry.near = near;
    entry.options.onPosition(
      near
        ? { x: pointer!.x - bounds.left, y: pointer!.y - bounds.top, width: bounds.width, height: bounds.height }
        : undefined,
    );
  }
}
const schedule = () => {
  frame ??= requestAnimationFrame(update);
};
const move = (event: PointerEvent) => {
  pointer = { x: event.clientX, y: event.clientY };
  schedule();
};
const leave = () => {
  pointer = undefined;
  schedule();
};
/** A finger lifted leaves; a mouse button let go doesn't. */
const lift = (event: PointerEvent) => {
  if (event.pointerType !== "mouse") leave();
};
const seen = (entries: IntersectionObserverEntry[]) => {
  for (const { target, isIntersecting } of entries)
    for (const entry of followed)
      if (entry.element === target) {
        entry.visible = isIntersecting;
        entry.options.onVisibility?.(isIntersecting);
      }
  schedule();
};

/**
 * Follows the pointer while it is within `range` pixels of an element's edges, calling `onPosition` with where it is
 * relative to the element's top left corner (and the element's size), then once with `undefined` when it goes away
 * (off the page too, or a finger lifted). `onVisibility` hears when the element comes on screen or leaves it, so what
 * it draws can pause. Every followed element shares one set of listeners and one measure per animation frame, and
 * elements off screen cost nothing. Returns the function that stops following.
 *
 * @example
 * const stop = followPointerPosition(card, {
 *   range: 128,
 *   onPosition: (position) => glow.style.translate = position ? `${position.x}px ${position.y}px` : "",
 * });
 */
export function followPointerPosition(element: Element, options: PointerPositionOptions): () => void {
  if (followed.size === 0) {
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", lift, { passive: true });
    window.addEventListener("pointercancel", lift, { passive: true });
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    document.documentElement.addEventListener("pointerleave", leave);
  }
  const entry: Followed = { element, options, visible: false, near: false };
  followed.add(entry);
  if (typeof IntersectionObserver === "undefined") {
    entry.visible = true;
    options.onVisibility?.(true);
  } else (observer ??= new IntersectionObserver(seen)).observe(element);
  return () => {
    followed.delete(entry);
    observer?.unobserve(element);
    if (followed.size > 0) return;
    observer?.disconnect();
    observer = undefined;
    pointer = undefined;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", lift);
    window.removeEventListener("pointercancel", lift);
    window.removeEventListener("scroll", schedule, { capture: true });
    document.documentElement.removeEventListener("pointerleave", leave);
  };
}
