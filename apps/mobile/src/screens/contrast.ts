// For the screens' tests: WCAG 2.2's contrast ratio of two colors written as #rrggbb.
// https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio
function luminance(color: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error(`not a #rrggbb color: ${color}`);
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(color.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(one: unknown, other: unknown): number {
  const [dark = 0, light = 0] = [String(one), String(other)].map(luminance).sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}
