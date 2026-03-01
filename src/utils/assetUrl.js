const ROOM_DESIGNER_BASE = '/room-designer';
const devCheckedAssetUrls = new Set();

const normalizePath = (value = '') => String(value).replace(/^\/+/, '');

export function getAssetUrl(assetPath) {
  if (typeof assetPath !== 'string' || assetPath.length === 0) return assetPath;
  if (/^https?:\/\//i.test(assetPath)) return assetPath;

  const cleanPath = normalizePath(assetPath);
  if (!cleanPath) return '/';

  const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
  const isRoomDesignerRoute = pathname.startsWith('/room-designer');
  const base = isRoomDesignerRoute ? ROOM_DESIGNER_BASE : '';
  return `${base}/${cleanPath}`.replace(/\/{2,}/g, '/');
}

export function preloadModel(modelPath, preloadFn) {
  const resolved = getAssetUrl(modelPath);
  preloadFn(resolved);
  return resolved;
}

export async function debugAssetResponseOnce(url) {
  if (process.env.NODE_ENV === 'production') return;
  if (!url || devCheckedAssetUrls.has(url)) return;
  devCheckedAssetUrls.add(url);

  try {
    const response = await fetch(url, { method: 'HEAD' });
    const contentType = response.headers.get('content-type') || '';
    const isHtml = contentType.includes('text/html');
    if (!response.ok || isHtml) {
      console.error(`[asset-load-debug] url=${url} status=${response.status} content-type=${contentType || 'unknown'}`);
    }
  } catch (error) {
    console.error(`[asset-load-debug] url=${url} status=ERR content-type=unknown reason=${error?.message || 'fetch-failed'}`);
  }
}
