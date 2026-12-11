/** The SpeakUp wordmark. "Up" carries the brand orange. */
export function BrandLogo({
  inverse = false,
  compact = false,
}: {
  inverse?: boolean;
  compact?: boolean;
}) {
  return (
    <span
      className={`brand-logo ${inverse ? "brand-logo--inverse" : ""} ${compact ? "brand-logo--compact" : ""}`}
    >
      Speak<span className="brand-logo__up">Up</span>
    </span>
  );
}
