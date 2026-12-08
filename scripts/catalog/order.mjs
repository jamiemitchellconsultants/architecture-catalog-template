// The common sort order (C18): ordinal order by UTF-16 code unit. It does not depend on the
// machine's locale, so every file the toolkit publishes, generates or compares is ordered the same
// way on every laptop and runner (Q1).

/**
 * Compares two strings by UTF-16 code unit, the same on every machine and in every locale.
 * @param {string} a
 * @param {string} b
 * @returns {number} Negative when a sorts first, positive when b does, 0 when they are equal.
 */
export function compareOrdinal(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Makes a comparator that orders items by one string key, ordinally.
 * @template T
 * @param {(item: T) => string} key  Reads the key from an item.
 * @returns {(a: T, b: T) => number} A comparator for Array.prototype.sort.
 */
export function byKey(key) {
  return (a, b) => compareOrdinal(key(a), key(b));
}
