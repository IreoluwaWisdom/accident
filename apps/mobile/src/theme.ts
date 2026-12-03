export const colors = {
  canvas: "#F7F3E9",
  surface: "#FFFCF5",
  ink: "#202820",
  mutedText: "#596358",
  border: "#D8D3C5",
  accent: "#E75F3E",
  accentText: "#A7341C",
  exactBg: "#FBE4E0",
  exactFg: "#9F2F25",
  misplacedBg: "#DFEDF8",
  misplacedFg: "#175580",
  winBg: "#DFEFDC",
  winFg: "#245C32",
  warningBg: "#FFF0CA",
  warningFg: "#765213",
  disabledBg: "#EAE6DC",
  disabledFg: "#5C6358",
  onInk: "#FFFCF5",
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  huge: 40,
} as const;

export const radius = {
  tile: 12,
  button: 16,
  sheet: 24,
} as const;

export const type = {
  wordmark: 44,
  heading: 30,
  result: 36,
  digit: 34,
  key: 26,
  body: 16,
  label: 14,
} as const;

/** Fixed-width numerals so codes and history columns align. */
export const tabular = { fontVariant: ["tabular-nums"] } as const;
