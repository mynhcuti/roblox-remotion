import {Box, CircleAlert, FileText, ImageOff, Layers, Music2, Package, Shirt} from 'lucide-react';
import {useState} from 'react';
import {fileLabels, type CatalogItem, type FileState} from '../utils/catalogFilters';

export const statusTone: Record<FileState, string> = {
  available: 'text-emerald-300',
  metadata: 'text-slate-300',
  raw: 'text-amber-300',
  missing: 'text-red-300',
};

export function CatalogImage({item}: {item: CatalogItem}) {
  const [failed, setFailed] = useState(false);
  const Icon = failed
    ? ImageOff
    : item.categories.includes('Hoạt ảnh')
      ? Music2
      : item.categories.includes('Trang phục')
        ? Shirt
        : item.key.startsWith('bundle:')
          ? Package
          : Box;
  return (
    <div className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-lg bg-slate-800">
      {item.thumbnailUrl && !failed ? (
        <img
          src={item.thumbnailUrl}
          referrerPolicy="no-referrer"
          loading="lazy"
          alt=""
          decoding="async"
          className="absolute inset-0 size-full object-contain"
          onError={() => {
            setFailed(true);
            if (navigator.onLine && item.checkedAt)
              void fetch('/api/catalog/image-error', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({key: item.key, url: item.thumbnailUrl}),
              }).catch(() => {});
          }}
        />
      ) : (
        <div className="grid justify-items-center gap-2 text-slate-400">
          <Icon aria-hidden size={36} strokeWidth={1.25} />
          <span className="text-xs">{failed ? 'Ảnh không khả dụng' : 'Chưa có ảnh'}</span>
        </div>
      )}
    </div>
  );
}

export function CatalogGrid({items, select}: {items: CatalogItem[]; select: (item: CatalogItem) => void}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {items.map((item) => {
        const StatusIcon =
          item.state === 'available' ? Layers : item.state === 'metadata' ? FileText : CircleAlert;
        return (
          <button
            type="button"
            key={item.key}
            onClick={() => select(item)}
            aria-haspopup="dialog"
            className="flex min-w-0 cursor-pointer flex-col gap-2 rounded-xl border border-slate-700 bg-[var(--color-card)] p-2 text-left hover:border-emerald-400 focus-visible:outline-2 focus-visible:outline-emerald-300"
          >
            <CatalogImage item={item} />
            <span className="flex w-full grow flex-col gap-1 px-1 pb-1">
              <span className="line-clamp-2 min-h-10 break-words text-sm font-semibold" title={item.name}>
                {item.name}
              </span>
              <span className="truncate text-xs text-slate-400">{item.categories[0]}</span>
              <span className="text-xs text-slate-200">
                {item.offSale
                  ? 'Ngừng bán'
                  : item.price === 0
                    ? 'Miễn phí'
                    : item.price == null
                      ? 'Chưa rõ giá'
                      : item.price + ' Robux'}{' '}
                {item.limited ? ' · Limited' : ''}
              </span>
              <span className={`mt-auto flex items-center gap-1.5 text-xs font-medium ${statusTone[item.state]}`}>
                <StatusIcon aria-hidden size={14} /> {fileLabels[item.state]}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
