export type CatalogKind = 'asset' | 'bundle';
export type CatalogKey = `${CatalogKind}:${string}`;

export function marketplaceKey(url: unknown): CatalogKey | null {
  if (typeof url !== 'string') return null;
  const match = /^https?:\/\/(?:(?:www|web)\.)?roblox\.com\/(catalog|bundles)\/([1-9]\d*)(?:[/?#]|$)/i.exec(url.trim());
  return match ? `${match[1].toLowerCase() === 'catalog' ? 'asset' : 'bundle'}:${match[2]}` : null;
}

export function marketplaceUrl(key: string | null) {
  const match = /^(asset|bundle):([1-9]\d*)$/.exec(key || '');
  return match ? `https://www.roblox.com/${match[1] === 'asset' ? 'catalog' : 'bundles'}/${match[2]}` : '';
}

export function wornKey(item: {assetType: string; id: number}): CatalogKey {
  return `${/^bundle\b/i.test(item.assetType) ? 'bundle' : 'asset'}:${item.id}`;
}

export function factoryLink(item?: CatalogKey, job?: string, context?: URLSearchParams) {
  const p = new URLSearchParams({tab: 'model-factory', from: 'catalog'});
  if (item) p.set('item', item);
  if (job) p.set('job', job);
  if (context) copyContext(context, p);
  return '?' + p;
}

export function craftLink(item: CatalogKey, context: URLSearchParams) {
  const p = new URLSearchParams(factoryLink(item, undefined, context));
  p.set('mode', 'craft');
  return '?' + p;
}

function copyContext(from: URLSearchParams, to: URLSearchParams) {
  for (const key of ['project', 'role', 'q', 'category', 'source', 'state', 'sort', 'page']) {
    const value = from.get(key);
    if (value) to.set(key, value);
  }
}

export function catalogLink(item?: string | null, context?: URLSearchParams) {
  const p = new URLSearchParams({tab: 'catalog'});
  if (item && marketplaceUrl(item)) p.set('item', item);
  if (context) copyContext(context, p);
  return '?' + p;
}

export function returnToCast(params: URLSearchParams) {
  const p = new URLSearchParams({tab: 'studio'});
  const slug = params.get('project');
  if (slug) p.set('project', slug);
  p.set('step', 'cast');
  if (params.get('role')) p.set('role', params.get('role')!);
  return '?' + p;
}
