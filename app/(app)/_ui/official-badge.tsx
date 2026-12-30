import { OfficialGlyph } from "./icons";

/** The official @forooms account's badge: an orange seal by its name, as in the app. */
export function OfficialBadge({ size = 16, show = true }: { size?: number; show?: boolean | null }) {
  if (!show) return null;
  return (
    <span role="img" aria-label="Official Forooms account" title="Official Forooms account" style={{ display: "inline-flex", color: "#EC5800", verticalAlign: "-0.15em", marginLeft: 4 }}>
      <OfficialGlyph size={size} filled strokeWidth={2} />
    </span>
  );
}
