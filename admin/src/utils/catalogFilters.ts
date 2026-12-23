import type {CatalogKey} from './catalogLinks';

export const catalogSources = {
  marketplace: 'Roblox Marketplace',
  clothing: 'Danh sách trang phục',
  accessories: 'Danh sách phụ kiện',
  faces: 'Danh sách khuôn mặt',
  animations: 'Danh sách hoạt ảnh',
  factory: 'Model Factory',
  raw: 'Hoạt ảnh thô',
  props: 'Đạo cụ đã nhập',
};

export const fileLabels = {
  available: 'Có tệp 3D',
  metadata: 'Chỉ có thông tin',
  raw: 'Cần xử lý',
  missing: 'Thiếu tệp',
};

export type FileState = keyof typeof fileLabels;
export type CatalogSource = keyof typeof catalogSources;
export type CatalogVersion = {
  source: CatalogSource;
  importedAt: string | null;
  state: FileState;
  jobId?: string;
  glbUrl?: string;
  fileName?: string;
  modelVersion?: string;
};

export interface CatalogItem {
  assetType?: number;
  bundleType?: number;
  creatorId?: string;
  creatorType?: string;
  taxonomy?: {taxonomyId: string; taxonomyName: string}[];
  price?: number | null;
  limited?: boolean;
  offSale?: boolean;
  description?: string;
  checkedAt?: string;
  collection?: string;
  favorite?: boolean;
  key: CatalogKey;
  id: string;
  name: string;
  creator?: string;
  thumbnailUrl?: string;
  categories: string[];
  versions: CatalogVersion[];
  state: FileState;
  importedAt: string | null;
  avatars?: {name: string; jobId: string}[];
  components?: {id: string; name: string}[];
  inBundles?: {key: CatalogKey; name: string}[];
}

export interface CatalogIndex {
  items: CatalogItem[];
  warnings: string[];
}

export const fileFilters = {
  all: 'Tất cả đã nhập',
  available: 'Có tệp',
  metadata: fileLabels.metadata,
  raw: fileLabels.raw,
  missing: fileLabels.missing,
};

export const sorts = {
  recent: 'Mới nhập',
  oldest: 'Cũ nhất',
  name: 'Tên A–Z',
  cheap: 'Giá tăng dần',
  expensive: 'Giá giảm dần',
};
export type Filters = {
  q: string;
  category: string;
  source: CatalogSource | '';
  sort: keyof typeof sorts;
  state: keyof typeof fileFilters;
  page: number;
  sale?: string;
  collection?: string;
  min?: string;
  max?: string;
};

export function readFilters(p: URLSearchParams): Filters {
  const option = <T extends object>(choices: T, key: string) =>
    key && Object.hasOwn(choices, key) ? (key as keyof T) : undefined;
  return {
    q: p.get('q') ?? '',
    sale: p.get('sale') || '',
    collection: p.get('collection') || '',
    min: p.get('min') || '',
    max: p.get('max') || '',
    category: p.get('category') ?? '',
    source: option(catalogSources, p.get('source') ?? '') ?? '',
    state: option(fileFilters, p.get('state') ?? '') ?? 'all',
    sort: option(sorts, p.get('sort') ?? '') ?? 'recent',
    page: Math.max(1, Math.floor(Number(p.get('page')) || 1)),
  };
}

export function writeFilters(params: URLSearchParams, filters: Filters) {
  const defaults = readFilters(new URLSearchParams());
  for (const k of Object.keys(defaults) as (keyof Filters)[]) {
    if (filters[k] === defaults[k]) params.delete(k);
    else params.set(k, String(filters[k]));
  }
  return params;
}

export function normalized(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

const byName = new Intl.Collator('vi', {numeric: true, sensitivity: 'base'});

export function filterCatalog(items: CatalogItem[], filters: Filters) {
  const q = normalized(filters.q);
  const counts = {all: 0, available: 0, metadata: 0, raw: 0, missing: 0};
  const matches = items.filter((item) => {
    if (filters.source && !item.versions.some((v) => v.source === filters.source)) return false;
    if (filters.category && !item.categories.includes(filters.category)) return false;
    if (q && !normalized([item.name, item.id, item.creator].join(' ')).includes(q)) return false;
    counts.all++;
    counts[item.state]++;
    return filters.state === 'all' || item.state === filters.state;
  });

  matches.sort((a, b) => {
    if (filters.sort !== 'name' && a.importedAt !== b.importedAt) {
      if (!a.importedAt) return 1;
      if (!b.importedAt) return -1;
      return (filters.sort === 'recent' ? -1 : 1) * a.importedAt.localeCompare(b.importedAt);
    }
    return byName.compare(a.name, b.name) || a.key.localeCompare(b.key);
  });
  return {matches, counts};
}
