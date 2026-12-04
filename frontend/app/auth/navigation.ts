export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2048 || !value.startsWith('/') || /[\\\s\u0000-\u001f]/.test(value)) return '/app';
  try {
    const url = new URL(value, 'https://smartgym.invalid');
    if (url.origin !== 'https://smartgym.invalid') return '/app';
    const path = decodeURIComponent(url.pathname);
    if (/[\\\s]/.test(path) || !/^\/(?:app|admin|bai-tap|ke-hoach-tap)(?:\/|$)/.test(path) &&
      !['/hoi-dap', '/ban-do-co-the', '/ket-qua-tap', '/cong-cu'].includes(path)) return '/app';
    return url.pathname + url.search;
  } catch { return '/app'; }
}
