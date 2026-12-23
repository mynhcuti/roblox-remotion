export function navigate(params: Record<string, string | undefined>, replace = false) {
  const url = new URL(location.href);
  url.search = '';
  for (const [key, v] of Object.entries(params)) if (v) url.searchParams.set(key, v);
  if (url.href === location.href) return;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
