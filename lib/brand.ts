/**
 * Brand constants derived from the personal mark — a thick ring whose gradient
 * runs red -> purple -> violet -> blue.
 *
 * The spectrum is the app's value axis: red is money leaving, blue is money
 * arriving, violet is break-even. Semantic UI colours live in `globals.css` as
 * `--flow-in` / `--flow-out` / `--flow-mid` and are consumed through Tailwind
 * (`text-flow-in`, `bg-flow-out`, …), which keeps them theme-aware.
 *
 * The values here are the raw hexes needed where CSS custom properties can't
 * reach: inline `style` on chart swatches.
 */

/**
 * The value axis as literal hexes, per theme.
 *
 * Recharts writes `stroke`/`fill` as SVG presentation attributes on the rendered
 * path, which a Tailwind class on the wrapping <g> does not reliably override.
 * Rather than fight that, the dashboard resolves the theme server-side (it
 * already reads the theme cookie for the `dark` class) and passes the right set
 * down. Keep these in sync with --flow-* in globals.css.
 */
export const FLOW_HEX = {
  light: { in: "#3D2FD9", out: "#E5233D", mid: "#5A1FCC", axis: "#6B6580", grid: "#E4E2EC" },
  dark: { in: "#9B90FB", out: "#FC6B80", mid: "#A97BFB", axis: "#A5A0B8", grid: "#2C2938" },
} as const;

export type FlowPalette = (typeof FLOW_HEX)[keyof typeof FLOW_HEX];

/** The mark's own gradient stops, in order from the top pole to the bottom. */
export const MARK_STOPS = [
  { offset: 0, color: "#FF0000", opacity: 0.8 },
  { offset: 0.4, color: "#800080", opacity: 1 },
  { offset: 0.8, color: "#4000BF", opacity: 1 },
  { offset: 1, color: "#0000FF", opacity: 0.8 },
] as const;

/**
 * Category palette: seven stops sampled the *long way* around the mark's arc, so
 * hues stay in the family but separate cleanly next to each other.
 *
 * These are deliberately single values rather than light/dark pairs — they are
 * only ever used as solid swatches (bars, dots), never as text, so they need to
 * read against both #F4F3F8 and #0F0D16 rather than meet text contrast on either.
 */
export const CATEGORY_RAMP = [
  "#E5233D", // red
  "#E0348F", // magenta
  "#B02EC4", // purple
  "#7B2FE0", // violet
  "#4A3AE8", // blue-violet
  "#2B6FE0", // blue
  "#1E9FC4", // cyan
] as const;

/** Anything that fell outside the top N in a breakdown. */
export const CATEGORY_REST = "#8B84A3";

/**
 * Pick a category's colour.
 *
 * Hashed from the category id, NOT from its position in a sorted list. The old
 * pie chart indexed the palette by rank, so a category silently changed colour
 * whenever its spending rank moved — the one thing a categorical colour must
 * never do. A stored `Category.color` wins when present.
 */
export function categoryColor(id: string, stored?: string | null): string {
  if (stored && /^#[0-9a-f]{6}$/i.test(stored)) return stored;

  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return CATEGORY_RAMP[Math.abs(hash) % CATEGORY_RAMP.length];
}
