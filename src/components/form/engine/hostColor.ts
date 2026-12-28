/** A background as the browser reports it: red, green, blue (0-255) and alpha (0-1). */
export type TPaint = [number, number, number, number];

/** An opaque color: red, green, blue (0-255). */
export type TOpaqueColor = [number, number, number];

/** A computed `background-color` (`rgb(…)` or `rgba(…)`) as a paint, or nothing where it paints nothing. */
export const paintOf = (backgroundColor: string): TPaint | undefined => {
  const [r, g, b, alpha = 1] = (backgroundColor.match(/[\d.]+/g) || []).slice(0, 4).map(Number);

  return b === undefined || !(alpha > 0) ? undefined : [r, g, b, alpha];
};

/**
 * The color seen through the painted layers above a form, nearest first: each translucent layer drawn over the
 * ones further out, down to the first opaque one, or over `base` (the page) where none is opaque. Nothing when no
 * layer paints at all.
 *
 * A card that is only tinted (`rgba(241, 240, 238, 0.05)` over a dark page) is the page a shade lighter, not the
 * tint at full strength.
 */
export const colorSeenThrough = (
  layers: TPaint[],
  base: TOpaqueColor
): TOpaqueColor | undefined => {
  if (!layers.length) {
    return undefined;
  }
  const opaque = layers.findIndex(([, , , alpha]) => alpha >= 1);
  const drawn = opaque === -1 ? layers : layers.slice(0, opaque);
  let seen: TOpaqueColor =
    opaque === -1 ? base : [layers[opaque][0], layers[opaque][1], layers[opaque][2]];
  for (let index = drawn.length - 1; index >= 0; index -= 1) {
    const [r, g, b, alpha] = drawn[index];
    seen = [
      r * alpha + seen[0] * (1 - alpha),
      g * alpha + seen[1] * (1 - alpha),
      b * alpha + seen[2] * (1 - alpha),
    ];
  }

  return seen.map(Math.round) as TOpaqueColor;
};

/**
 * The color an element sits on: the painted layers of its ancestors, up to the first opaque one, seen one through
 * the other over `base`.
 */
export const hostColorOf = (element: Element, base: TOpaqueColor): TOpaqueColor | undefined => {
  const layers: TPaint[] = [];
  for (let node = element.parentElement; node; node = node.parentElement) {
    const paint = paintOf(getComputedStyle(node).backgroundColor);
    if (paint) {
      layers.push(paint);
      if (paint[3] >= 1) {
        break;
      }
    }
  }

  return colorSeenThrough(layers, base);
};
