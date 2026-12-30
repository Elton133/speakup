/**
 * Icons drawn for Forooms in the Hugeicons format (24×24, 1.5 stroke, round
 * caps), for shapes the free set doesn't have. Use them with <Icon icon={…} />
 * like any Hugeicons icon.
 */

/**
 * Two circles merged into one outline: Circles. Stands in for Hugeicons Pro's
 * UnionCircleIcon (swap it in here if the Pro set is added).
 */
export const UnionCircleIcon = [
  [
    "path",
    {
      // Circles of radius 6.5 at (8.5, 12) and (15.5, 12) meet at x = 12.
      d: "M12 6.523A6.5 6.5 0 1 0 12 17.477A6.5 6.5 0 1 0 12 6.523Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
] as const;
