/**
 * Hermes 0.12.0-safe non-mutating array sort helper.
 * Uses native Array.prototype.toSorted when present and falls back to [...items].sort.
 */
export const sortCopy = <T,>(items: readonly T[], compareFn: (a: T, b: T) => number): T[] =>
  typeof (items as unknown as { toSorted?: (fn: (a: T, b: T) => number) => T[] }).toSorted === "function"
    ? (items as unknown as { toSorted: (fn: (a: T, b: T) => number) => T[] }).toSorted(compareFn)
    : [...items].sort(compareFn);
