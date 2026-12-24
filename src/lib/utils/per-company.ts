/**
 * Remembers what `read` returned for each company (or each company's records). The analysis layer places every
 * company among its industry, so one company's values are asked for once per peer — thousands of times over a build —
 * and entries never change while the site is built. The result is shared: callers must not modify it.
 */
export function remember<K extends object, T>(read: (key: K) => T): (key: K) => T {
  const seen = new WeakMap<K, { value: T }>();
  return (key) => {
    let hit = seen.get(key);
    if (!hit) seen.set(key, (hit = { value: read(key) }));
    return hit.value;
  };
}
