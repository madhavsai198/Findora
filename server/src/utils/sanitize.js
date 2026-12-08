/**
 * Strips leading/trailing whitespace and removes MongoDB operator injection characters
 * ($ and .) from plain object keys.
 */
export function sanitizeString(value) {
  if (typeof value !== 'string') return value;
  return value.replace(/\0/g, '').trim();
}

export function sanitizeObjectKeys(input) {
  if (Array.isArray(input)) {
    return input.map(sanitizeObjectKeys);
  }
  if (!input || typeof input !== 'object' || input instanceof Date) {
    return typeof input === 'string' ? sanitizeString(input) : input;
  }

  const out = {};
  for (const [key, value] of Object.entries(input)) {
    if (key.startsWith('$') || key.includes('.')) {
      continue;
    }
    out[key] = sanitizeObjectKeys(value);
  }
  return out;
}
