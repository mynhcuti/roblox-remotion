import {ArrowLeft, ArrowRight, Box, FolderOpen, RefreshCw, Search, X} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {CatalogGrid} from '../components/CatalogGrid';
import {CatalogDetails} from '../components/CatalogDetails';
import {
  catalogSources,
  fileFilters,
  readFilters,
  sorts,
  writeFilters,
  type CatalogIndex,
  type CatalogItem,
  type Filters,
} from '../utils/catalogFilters';
import {factoryLink} from '../utils/catalogLinks';

type Page = CatalogIndex & {
  counts: Record<string, number>;
  total: number;
  categories: [string, number][];
  collections: string[];
  selected: CatalogItem | null;
};
const pageSize = 30;
const count = new Intl.NumberFormat('vi-VN');
const control =
  'min-h-11 min-w-0 rounded-lg border border-slate-700 bg-[var(--color-card)] px-3 text-sm text-slate-100 hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-emerald-300';
const button =
  control +
  ' inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-default disabled:opacity-50';

export function CatalogPage() {
  const params = new URLSearchParams(window.location.search);
  const [filters, setFilters] = useState(() => readFilters(params));
  const [selected, setSelected] = useState(() => params.get('item'));
  const [index, setIndex] = useState<Page>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const header = useRef<HTMLDivElement>(null);
  const force = useRef(false);
  const restore = useRef(true);

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError('');
    const query = writeFilters(new URLSearchParams(), filters);
    if (selected) query.set('item', selected);
    if (force.current) {
      query.set('refresh', '1');
      force.current = false;
    }
    const timer = setTimeout(
      () =>
        fetch('/api/catalog/page?' + query, {signal: abort.signal, cache: 'no-store'})
          .then(async (response) => {
            if (!response.ok) throw new Error();
            const data: Page = await response.json();
            if (!Array.isArray(data.items)) throw new Error();
            if (!abort.signal.aborted) setIndex(data);
          })
          .catch(() => {
            if (!abort.signal.aborted)
              setError('Không tải được kho cục bộ. Hãy kiểm tra kết nối với máy chủ rồi quét lại.');
          })
          .finally(() => {
            if (!abort.signal.aborted) setLoading(false);
          }),
      120,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [revision, filters, selected]);

  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setRevision((x) => x + 1);
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  const {
    items: matches = [],
    counts = {all: 0, available: 0, raw: 0, missing: 0, metadata: 0},
    categories = [],
    total = 0,
    selected: item,
  } = index || {};
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, filters.page);
  const scrollKey = 'catalog-scroll:' + writeFilters(new URLSearchParams(), filters);

  useEffect(() => {
    if (!index || !restore.current) return;
    restore.current = false;
    try {
      const y = Number(sessionStorage.getItem(scrollKey));
      sessionStorage.removeItem(scrollKey);
      if (y) window.scrollTo(0, y);
    } catch {
      /* Session storage may be disabled. */
    }
  }, [index, scrollKey]);

  function onLeave() {
    try {
      sessionStorage.setItem(scrollKey, String(window.scrollY));
    } catch {
      /* Optional restoration. */
    }
  }

  function update(changes: Partial<Filters>, key: string | null = null) {
    const next = {...filters, page: 1, ...changes};
    const p = writeFilters(new URLSearchParams(window.location.search), next);
    if (key) p.set('item', key);
    else p.delete('item');
    history.replaceState(history.state, '', '?' + p);
    setFilters(next);
    setSelected(key);
  }

  function changePage(n: number) {
    update({page: n});
    header.current?.scrollIntoView({block: 'start'});
  }

  const pagination = (
    <div className="flex items-center gap-3">
      <button
        type="button"
        className={button}
        disabled={page <= 1}
        aria-label="Trang trước"
        onClick={() => changePage(page - 1)}
      >
        <ArrowLeft size={17} />
      </button>
      <span className="text-sm text-slate-300">
        {page} / {pages}
      </span>
      <button
        type="button"
        className={button}
        disabled={page >= pages}
        aria-label="Trang sau"
        onClick={() => changePage(page + 1)}
      >
        <ArrowRight size={17} />
      </button>
    </div>
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Catalog của tôi</h1>
          <p className="mt-1 text-sm text-slate-400">Vật phẩm Marketplace đã nhập vào dự án</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={button}
            onClick={() => {
              force.current = true;
              setRevision((x) => x + 1);
            }}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? 'motion-safe:animate-spin' : ''} /> Quét lại
          </button>
          <a href="?tab=market" className={button}>
            Đồng bộ Marketplace
          </a>
          <a
            href={factoryLink(undefined, undefined, params)}
            onClick={onLeave}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-400 px-3 text-sm font-semibold text-slate-950 hover:bg-emerald-300"
          >
            <Box size={16} /> Model Factory
          </a>
        </div>
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-red-950/60 p-3 text-sm text-red-200">
          {error}
        </p>
      )}
      {!!index?.warnings.length && (
        <details className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          <summary className="cursor-pointer">Một số nguồn chưa đầy đủ ({index.warnings.length})</summary>
          <ul className="mt-2 list-inside list-disc">
            {index.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </details>
      )}
      <div className="grid grid-cols-2 gap-2 lg:flex lg:flex-wrap">
        <label className="relative col-span-2 min-w-48 grow">
          <Search aria-hidden size={17} className="absolute top-3.5 left-3 text-slate-400" />
          <input
            type="search"
            value={filters.q}
            aria-label="Tìm tên, ID hoặc tác giả"
            placeholder="Tìm tên, ID hoặc tác giả…"
            className={control + ' w-full pl-10'}
            onChange={(e) => update({q: e.target.value})}
          />
        </label>
        <select
          aria-label="Danh mục"
          className={control}
          value={filters.category}
          onChange={(e) => update({category: e.target.value})}
        >
          <option value="">Mọi danh mục</option>
          {categories.map(([category, total]) => (
            <option key={category} value={category}>
              {category} ({count.format(total)})
            </option>
          ))}
        </select>
        <select
          aria-label="Nguồn nhập"
          className={control}
          value={filters.source}
          onChange={(e) => update({source: e.target.value as Filters['source']})}
        >
          <option value="">Mọi nguồn</option>
          {Object.entries(catalogSources).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Sắp xếp"
          className={control}
          value={filters.sort}
          onChange={(e) => update({sort: e.target.value as Filters['sort']})}
        >
          {Object.entries(sorts).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Tình trạng bán"
          className={control}
          value={filters.sale}
          onChange={(e) => update({sale: e.target.value})}
        >
          <option value="">Mọi giá và trạng thái</option>
          <option value="favorite">Yêu thích</option>
          <option value="free">Miễn phí</option>
          <option value="paid">Trả phí</option>
          <option value="limited">Limited</option>
          <option value="off">Ngừng bán</option>
        </select>
        {(['min', 'max'] as const).map((k) => (
          <input
            key={k}
            className={control + ' w-36'}
            type="number"
            min="0"
            aria-label={k === 'min' ? 'Giá từ' : 'Giá đến'}
            placeholder={k === 'min' ? 'Từ Robux' : 'Đến Robux'}
            value={filters[k]}
            onChange={(e) => update({[k]: e.target.value})}
          />
        ))}
        <select
          aria-label="Bộ sưu tập"
          className={control}
          value={filters.collection}
          onChange={(e) => update({collection: e.target.value})}
        >
          <option value="">Mọi bộ sưu tập</option>
          {index?.collections.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button type="button" className={button} onClick={() => update(readFilters(new URLSearchParams()))}>
          <X size={14} /> Bỏ lọc
        </button>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Tình trạng tệp">
        {(Object.keys(fileFilters) as Filters['state'][]).map((state) => (
          <button
            type="button"
            key={state}
            aria-pressed={state === filters.state}
            onClick={() => update({state})}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-700 px-2.5 text-xs font-medium text-slate-300 hover:border-slate-500 aria-pressed:border-emerald-400/60 aria-pressed:bg-emerald-400/10 aria-pressed:text-emerald-300 sm:text-sm"
          >
            {fileFilters[state]} <span className="tabular-nums opacity-80">{count.format(counts[state])}</span>
          </button>
        ))}
      </div>
      {loading && !index && (
        <p role="status" className="py-12 text-center text-slate-400">
          Đang đọc danh sách đã nhập…
        </p>
      )}
      {index && (
        <>
          <div ref={header} className="flex scroll-mt-20 flex-wrap items-center justify-between gap-2">
            <span role="status" className="text-sm text-slate-300">
              {count.format(total)} vật phẩm
            </span>
            {pages > 1 && pagination}
          </div>
          {matches.length ? (
            <CatalogGrid items={matches} select={(choice) => update(filters, choice.key)} />
          ) : (
            <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-slate-700 py-12 text-center text-sm text-slate-300">
              <FolderOpen size={36} className="text-slate-400" />
              {index.items.length
                ? 'Không có vật phẩm phù hợp. Thử bỏ lọc hoặc tìm tên khác.'
                : 'Chưa có vật phẩm Marketplace trong kho cục bộ.'}
            </div>
          )}
          {pages > 1 && <div className="flex justify-center">{pagination}</div>}
          {selected && !loading && !item && (
            <p role="alert" className="text-sm text-amber-300">
              Không tìm thấy món đã chọn trong kho cục bộ.
            </p>
          )}
          {item && selected === item.key && (
            <CatalogDetails
              onSaved={() => setRevision((x) => x + 1)}
              key={item.key}
              item={item}
              close={() => update(filters)}
              context={params}
              onLeave={onLeave}
              selectRelated={(key) => update(filters, key)}
            />
          )}
        </>
      )}
    </section>
  );
}

export default CatalogPage;
