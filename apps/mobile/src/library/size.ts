/** A number of bytes, in the decimal units that both systems use for storage: such as '12.3 GB'. */
export function sizeText(bytes: number): string {
  const units = ['KB', 'MB', 'GB'];
  let size = bytes / 1000;
  let unit = 0;
  // From 999.95 on, one decimal would round to 1000.0.
  while (size >= 999.95 && unit < units.length - 1) {
    size /= 1000;
    unit += 1;
  }
  return `${size.toFixed(1)} ${units[unit]}`;
}
