/** Where the pointer is, relative to an element's top left corner, with the element's size. In pixels. */
export interface PointerPosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How an element follows the pointer. */
export interface PointerPositionOptions {
  /** How near the pointer must come to the element's edges, in pixels, before it is followed. */
  range: number;
  /** Receives the pointer's position while it is near, then `undefined` once when it goes away. */
  onPosition: (position: PointerPosition | undefined) => void;
  /** Told when the element comes on screen or leaves it, to pause what it draws there. */
  onVisibility?: (visible: boolean) => void;
}
