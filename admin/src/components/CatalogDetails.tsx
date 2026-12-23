import {ArrowUpRight, Box, ExternalLink, X} from 'lucide-react';
import {lazy, Suspense, useEffect, useRef, useState} from 'react';
import {catalogSources, fileLabels, type CatalogItem, type CatalogVersion} from '../utils/catalogFilters';
import {craftLink, factoryLink, marketplaceUrl} from '../utils/catalogLinks';
import {CatalogImage, statusTone} from './CatalogGrid';

const Model3DViewer = lazy(() => import('./Model3DViewer').then((module) => ({default: module.Model3DViewer})));
const dateFormat = new Intl.DateTimeFormat('vi-VN', {dateStyle: 'short', timeStyle: 'short'});
const dateLabel = (value: string | null) => (value ? dateFormat.format(new Date(value)) : 'Chưa rõ ngày nhập');

type Props = {
  onSaved: () => void;
  item: CatalogItem;
  close: () => void;
  context: URLSearchParams;
  selectRelated: (key: string) => void;
  onLeave: () => void;
};

export function CatalogDetails({item, context, close, selectRelated, onLeave, onSaved}: Props) {
  const [collection, setCollection] = useState(item.collection || '');
  const [favorite, setFavorite] = useState(!!item.favorite);
  const [notice, setNotice] = useState('');
  async function save(next: boolean) {
    try {
      setNotice('Đang lưu…');
      const res = await fetch('/api/catalog/save', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({key: item.key, collection, favorite: next}),
      });
      if (!res.ok) throw Error();
      setFavorite(next);
      setNotice('Đã lưu');
      onSaved();
    } catch {
      setNotice('Chưa lưu được, hãy thử lại');
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<CatalogVersion>();
  const supported = !item.categories.includes('Hoạt ảnh');
  const show = (version: CatalogVersion) => {
    setView(version);
    preview.current?.scrollIntoView({block: 'start'});
  };

  useEffect(() => {
    const el = dialog.current!;
    const overflow = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      el.close();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="catalog-item-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[34rem] overflow-y-auto overscroll-contain border-l border-slate-700 bg-slate-900 text-sm text-slate-100 shadow-xl backdrop:bg-slate-950/75"
    >
      <div className="min-h-full">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-700 bg-slate-900 p-3 pl-5">
          <span className="text-sm text-slate-300">
            {item.key.startsWith('asset:') ? 'Asset' : 'Bundle'} · ID {item.id}
          </span>
          <button
            type="button"
            onClick={close}
            aria-label="Đóng chi tiết"
            className="grid size-11 cursor-pointer place-items-center rounded-lg border border-slate-700 hover:bg-slate-800"
          >
            <X size={20} />
          </button>
        </div>
        <div className="space-y-5 p-4 sm:p-6">
          <div className="space-y-1">
            <h2 id="catalog-item-title" className="break-words text-xl font-semibold">
              {item.name}
            </h2>
            {item.creator && <p className="break-words text-slate-300">{item.creator}</p>}
            <p className="text-emerald-300">
              {item.offSale
                ? 'Ngừng bán'
                : item.price === 0
                  ? 'Miễn phí'
                  : item.price == null
                    ? 'Chưa rõ giá'
                    : item.price + ' Robux'}{' '}
              {item.limited ? ' · Limited' : ''}
            </p>
            {item.checkedAt && <p className="text-xs text-slate-400">Kiểm tra lúc {dateLabel(item.checkedAt)}</p>}
            <div className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <button
                className="rounded border border-slate-600 p-2 text-amber-300"
                aria-pressed={favorite}
                onClick={() => save(!favorite)}
              >
                {favorite ? 'Bỏ yêu thích' : 'Yêu thích'}
              </button>
              <input
                aria-label="Tên bộ sưu tập"
                maxLength={80}
                placeholder="Tên bộ sưu tập"
                className="rounded bg-slate-800 p-2"
                value={collection}
                onChange={(e) => setCollection(e.target.value)}
              />
              <button className="rounded bg-emerald-400 p-2 text-slate-950" onClick={() => save(favorite)}>
                Lưu
              </button>
              <span role="status">{notice}</span>
            </div>
            {item.description && (
              <details className="break-words text-sm">
                <summary>Mô tả</summary>
                {item.description}
              </details>
            )}
            <p className="text-xs text-slate-400">{item.categories.join(' · ')}</p>
            <p className={statusTone[item.state]}>
              {fileLabels[item.state]} · {dateLabel(item.importedAt)}
            </p>
          </div>
          <div ref={preview} className="scroll-mt-20">
            {view?.glbUrl ? (
              <Suspense fallback={<p role="status">Đang mở trình xem…</p>}>
                <Model3DViewer
                  glbUrl={view.glbUrl}
                  jobId={view.jobId || item.key}
                  onLoaded={() => {}}
                  onError={() => {}}
                />
                <button
                  type="button"
                  className="min-h-11 cursor-pointer text-emerald-300"
                  onClick={() => setView(undefined)}
                >
                  Trở về ảnh
                </button>
              </Suspense>
            ) : (
              <div className="mx-auto max-w-72">
                <CatalogImage item={item} />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {supported && (
              <a
                href={factoryLink(item.key, undefined, context)}
                onClick={onLeave}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-400 px-3 font-semibold text-slate-950 hover:bg-emerald-300"
              >
                {item.state === 'available' ? 'Nhập bản mới' : 'Nhập tệp 3D'} <ArrowUpRight size={16} />
              </a>
            )}
            {supported && !item.categories.includes('Đạo cụ') && (
              <a
                href={craftLink(item.key, context)}
                onClick={onLeave}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-emerald-400/50 px-3 text-emerald-300 hover:bg-emerald-400/10"
              >
                Thử trong Craft <ArrowUpRight size={16} />
              </a>
            )}
            <a
              href={marketplaceUrl(item.key)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-600 px-3 text-slate-200 hover:bg-slate-800"
            >
              Marketplace <ExternalLink size={15} />
            </a>
          </div>
          {!supported && item.state !== 'available' && (
            <p className="text-xs text-amber-200">Chưa có clip đã chuyển đổi và xác minh cho hoạt ảnh này.</p>
          )}
          <section className="space-y-2">
            <h3 className="font-semibold">Nguồn và phiên bản ({item.versions.length})</h3>
            {item.versions.map((v, index) => (
              <div key={index} className="space-y-1 rounded-lg border border-slate-700 bg-slate-800/60 p-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>{catalogSources[v.source]}</strong>
                  <span className={statusTone[v.state]}>{fileLabels[v.state]}</span>
                </div>
                <p className="break-words text-xs text-slate-300">
                  {dateLabel(v.importedAt)} · {v.fileName || 'Không có tên tệp'}
                </p>
                {v.jobId && (
                  <p className="break-all font-mono text-xs text-slate-400">
                    {v.jobId} {v.modelVersion}
                  </p>
                )}
                <div className="flex flex-wrap gap-x-4">
                  {v.glbUrl && (
                    <button
                      type="button"
                      onClick={() => show(v)}
                      aria-pressed={view === v}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-emerald-300 hover:underline"
                    >
                      <Box size={16} /> {view === v ? 'Đang xem' : 'Xem 3D'}
                    </button>
                  )}
                  {v.jobId && (
                    <a
                      href={factoryLink(item.key, v.jobId, context)}
                      onClick={onLeave}
                      className="inline-flex min-h-11 items-center gap-1 text-emerald-300 hover:underline"
                    >
                      Mở trong Model Factory <ArrowUpRight size={15} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </section>
          {!!item.avatars?.length && (
            <section>
              <h3 className="font-semibold">Avatar và bản Craft liên quan</h3>
              {item.avatars.map((a) => (
                <a
                  key={a.jobId}
                  href={factoryLink(item.key, a.jobId, context)}
                  onClick={onLeave}
                  className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-slate-700 py-2 text-emerald-300"
                >
                  {a.name} <span className="text-xs text-slate-400">{a.jobId}</span>
                </a>
              ))}
            </section>
          )}
          {!!item.inBundles?.length && (
            <section>
              <h3 className="font-semibold">Có trong bundle</h3>
              {item.inBundles.map((bundle) => (
                <button
                  type="button"
                  key={bundle.key}
                  className="block min-h-11 cursor-pointer text-left text-emerald-300"
                  onClick={() => selectRelated(bundle.key)}
                >
                  {bundle.name}
                </button>
              ))}
            </section>
          )}
          {!!item.components?.length && (
            <section>
              <h3 className="font-semibold">Thành phần đi kèm</h3>
              <ul className="divide-y divide-slate-700">
                {item.components.map((c) => (
                  <li key={c.id} className="py-2">
                    {c.name} <span className="text-xs text-slate-400">#{c.id}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}
