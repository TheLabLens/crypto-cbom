// Minimum width of a DataTable grid template (design §3.4), so the inner width never clips the last column.

/** Sum of the column minimums: 'Npx' counts N, 'minmax(Npx, …)' counts N, anything else counts 0. */
export function colMinSum(widths: (string | undefined)[]): number {
  let sum = 0
  for (const w of widths) {
    const m = w?.trim().match(/^(?:minmax\(\s*)?(\d+(?:\.\d+)?)px\s*(?:,|$)/)
    if (m) sum += Number(m[1])
  }
  return sum
}
