/** Three to six round values between the edges of a chart's axis. */
export function roundTicks(low: number, high: number): number[] {
  const step = 10 ** Math.floor(Math.log10(Math.max(1, (high - low) / 3)));
  const spaced = [1, 2, 5, 10].map(factor => factor * step).find(value => (high - low) / value <= 5) ?? step * 10;
  const ticks: number[] = [];
  for (let value = Math.ceil(low / spaced) * spaced; value <= high; value += spaced) ticks.push(value === 0 ? 0 : value); // Math.ceil gives −0, which prints as «-0»
  return ticks;
}
