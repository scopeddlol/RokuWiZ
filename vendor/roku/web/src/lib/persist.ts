/**
 * Last known server data, kept on the device so the app opens with its
 * apps, automations and lights already drawn. Every hook still refetches.
 */
export function recall<T>(name: string): T | undefined {
  try {
    return JSON.parse(localStorage.getItem(`goku:last:${name}`) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
}

const timers = new Map<string, number>();

/** Written at most twice a second: sliders change this many times a second. */
export function remember(name: string, data: unknown) {
  clearTimeout(timers.get(name));
  timers.set(
    name,
    window.setTimeout(() => {
      try {
        localStorage.setItem(`goku:last:${name}`, JSON.stringify(data));
      } catch {
        /* storage full or blocked: the app works without it */
      }
    }, 500),
  );
}
