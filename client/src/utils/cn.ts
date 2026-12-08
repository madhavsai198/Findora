export function cn(...classes: Array<string | false | null | undefined | Record<string, boolean>>): string {
  const result: string[] = [];
  for (const item of classes) {
    if (!item) continue;
    if (typeof item === 'string') {
      result.push(item);
    } else {
      for (const [key, active] of Object.entries(item)) {
        if (active) result.push(key);
      }
    }
  }
  return result.join(' ');
}
