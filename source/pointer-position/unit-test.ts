import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { followPointerPosition } from "@sharadox/pointer-web-library/pointer-position";

let visibility: ((entries: { target: Element; isIntersecting: boolean }[]) => void) | undefined;
const observed = new Set<Element>();
let frames: FrameRequestCallback[] = [];

beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: typeof visibility) {
        visibility = callback;
      }
      observe(target: Element) {
        observed.add(target);
      }
      unobserve(target: Element) {
        observed.delete(target);
      }
      disconnect() {
        observed.clear();
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const frame = () => frames.splice(0).forEach((callback) => callback(0));
const move = (clientX: number, clientY: number, pointerType = "mouse") =>
  window.dispatchEvent(Object.assign(new Event("pointermove"), { clientX, clientY, pointerType }));
/** A 100 × 40 element at (100, 100). */
const element = () => {
  const target = document.createElement("div");
  target.getBoundingClientRect = () =>
    ({ left: 100, right: 200, top: 100, bottom: 140, width: 100, height: 40 }) as DOMRect;
  return target;
};
const seen = (target: Element) => visibility!([{ target, isIntersecting: true }]);
const at = (x: number, y: number) => ({ x, y, width: 100, height: 40 });

test("gives the pointer's position while it is near, relative to the element, then undefined once", () => {
  const target = element();
  const positions: unknown[] = [];
  const stop = followPointerPosition(target, { range: 50, onPosition: (position) => positions.push(position) });
  seen(target);
  // Far away: nothing to do.
  move(150, 400);
  frame();
  expect(positions).toEqual([]);
  // Right of it, within 50 px of its edge; then over it.
  move(240, 120);
  frame();
  move(110, 105);
  frame();
  expect(positions).toEqual([at(140, 20), at(10, 5)]);
  // Leaving: undefined, once.
  move(150, 400);
  frame();
  move(150, 500);
  frame();
  expect(positions).toEqual([at(140, 20), at(10, 5), undefined]);
  stop();
  expect(observed.size).toBe(0);
});

test("does nothing while the element is off screen, measures once a frame, and tells when it is seen", () => {
  const target = element();
  const measure = vi.spyOn(target, "getBoundingClientRect");
  const onPosition = vi.fn();
  const onVisibility = vi.fn();
  const stop = followPointerPosition(target, { range: 50, onPosition, onVisibility });
  move(240, 120);
  frame();
  expect(onPosition).not.toHaveBeenCalled();
  expect(measure).not.toHaveBeenCalled();
  seen(target);
  expect(onVisibility).toHaveBeenLastCalledWith(true);
  move(240, 120);
  move(241, 120);
  move(242, 120);
  frame();
  expect(measure).toHaveBeenCalledTimes(1);
  expect(onPosition).toHaveBeenCalledTimes(1);
  visibility!([{ target, isIntersecting: false }]);
  expect(onVisibility).toHaveBeenLastCalledWith(false);
  move(150, 60);
  frame();
  expect(onPosition).toHaveBeenCalledTimes(1);
  stop();
});

test("a scroll measures again under a still pointer; a scroll before any move does nothing", () => {
  const target = element();
  const onPosition = vi.fn();
  const stop = followPointerPosition(target, { range: 100, onPosition });
  seen(target);
  window.dispatchEvent(new Event("scroll"));
  frame();
  expect(onPosition).not.toHaveBeenCalled();
  move(240, 120);
  frame();
  target.getBoundingClientRect = () =>
    ({ left: 100, right: 200, top: -10, bottom: 70, width: 100, height: 80 }) as DOMRect;
  window.dispatchEvent(new Event("scroll"));
  frame();
  expect(onPosition).toHaveBeenLastCalledWith({ x: 140, y: 130, width: 100, height: 80 });
  stop();
});

test("a pointer leaving the page, or a finger lifted, counts as going away", () => {
  const target = element();
  const onPosition = vi.fn();
  const stop = followPointerPosition(target, { range: 50, onPosition });
  seen(target);
  move(240, 120);
  frame();
  document.documentElement.dispatchEvent(new Event("pointerleave"));
  frame();
  expect(onPosition).toHaveBeenLastCalledWith(undefined);
  move(240, 120, "touch");
  frame();
  window.dispatchEvent(Object.assign(new Event("pointerup"), { pointerType: "touch" }));
  frame();
  expect(onPosition).toHaveBeenLastCalledWith(undefined);
  // A mouse button let go changes nothing.
  move(240, 120);
  frame();
  window.dispatchEvent(Object.assign(new Event("pointerup"), { pointerType: "mouse" }));
  frame();
  expect(onPosition).toHaveBeenLastCalledWith(at(140, 20));
  stop();
});

test("follows several elements with one set of listeners, removed with the last", () => {
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  const shown = element();
  const hidden = vi.fn();
  const first = followPointerPosition(shown, { range: 50, onPosition: () => {} });
  const second = followPointerPosition(element(), { range: 50, onPosition: hidden });
  // Only the element seen is measured.
  seen(shown);
  move(240, 120);
  frame();
  expect(hidden).not.toHaveBeenCalled();
  expect(add.mock.calls.filter(([type]) => type === "pointermove").length).toBe(1);
  first();
  expect(remove.mock.calls.filter(([type]) => type === "pointermove").length).toBe(0);
  second();
  expect(remove.mock.calls.filter(([type]) => type === "pointermove").length).toBe(1);
});

test("without IntersectionObserver every element counts as seen", () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const onPosition = vi.fn();
  const onVisibility = vi.fn();
  const stop = followPointerPosition(element(), { range: 50, onPosition, onVisibility });
  expect(onVisibility).toHaveBeenCalledWith(true);
  move(240, 120);
  frame();
  expect(onPosition).toHaveBeenCalledWith(at(140, 20));
  stop();
});
