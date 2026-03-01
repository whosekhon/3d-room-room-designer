export function sanitizeInternalPath(value, fallback = '/room-designer/') {
  if (typeof value !== 'string' || value.length === 0) return fallback;
  try {
    const decoded = decodeURIComponent(value);
    if (!decoded.startsWith('/')) return fallback;
    if (decoded.startsWith('//')) return fallback;
    if (decoded.includes('\\')) return fallback;
    if (/\r|\n/.test(decoded)) return fallback;
    return decoded;
  } catch {
    return fallback;
  }
}
