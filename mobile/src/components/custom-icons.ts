/**
 * Icons drawn for Forooms in the Hugeicons format (24×24, 1.5 stroke, round
 * caps), for shapes the free set doesn't have. Use them with <Icon icon={…} />
 * like any Hugeicons icon.
 */

/**
 * Circles: two interlocking rings, both drawn whole so the lens in the middle
 * shows. Stands in for Hugeicons Pro's UnionCircleIcon (swap it in here if the
 * Pro set is added).
 */
const RING = { stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5" } as const;
export const UnionCircleIcon = [
  ["circle", { cx: "8.75", cy: "12", r: "6.25", ...RING, key: "0" }],
  ["circle", { cx: "15.25", cy: "12", r: "6.25", ...RING, key: "1" }],
] as const;
