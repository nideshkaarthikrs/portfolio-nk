/**
 * Section heading. The glyph scramble and the "// 01" label belonged to the
 * old starfield look; the name stays until each section gets its own pass.
 * `index` is kept for the callers and unused for now.
 */
export function ScrambleHeading({
  text,
  className = "font-display text-[clamp(2.25rem,4.5vw,3.5rem)] leading-[1] tracking-[-0.03em] text-ink",
  align = "left",
}: {
  text: string;
  index?: string;
  className?: string;
  align?: "left" | "center";
}) {
  return <h2 className={`${align === "center" ? "text-center" : ""} ${className}`}>{text}</h2>;
}
