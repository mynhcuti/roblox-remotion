import {useState} from 'react';
import {Box, Loader2, Plus, Search} from 'lucide-react';
import type {ShotPropPlacement} from '../types';

interface SearchItem {
  assetId: string;
  name: string;
  tag: string;
  thumbnailUrl: string | null;
}

export function CatalogPropPicker({
  onAddProp,
}: {
  onAddProp: (prop: ShotPropPlacement) => void;
}) {
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<SearchItem[]>([]);
  const [cachingId, setCachingId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    setLoading(true);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch(`/api/catalog-wardrobe/search?kind=prop&limit=12&q=${encodeURIComponent(q.trim())}`);
      const data = await res.json();
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  async function attachProp(item: SearchItem) {
    setCachingId(item.assetId);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch('/api/catalog-wardrobe/cache-prop', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({assetId: item.assetId, name: item.name}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không tải được mesh 3D cho đạo cụ này.');
      onAddProp({
        kind: 'catalog_glb',
        assetId: item.assetId,
        glbPath: data.glbPath,
        position: [0, 0, -1.6],
        scale: 1,
        label: item.name.slice(0, 18),
      });
      setStatus(`Đã gắn đạo cụ 3D "${item.name}" vào cảnh hiện tại.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCachingId(null);
    }
  }

  return (
    <details className="rounded-xl border border-slate-700/80 bg-slate-900/60 p-3 space-y-2.5">
      <summary className="cursor-pointer text-xs font-semibold text-slate-200 flex items-center gap-2 select-none">
        <Box className="w-4 h-4 text-sky-400" />
        Gắn Đạo Cụ 3D thật từ Kho 66K Phụ Kiện Catalog vào cảnh đang chọn
      </summary>
      <div className="pt-2 space-y-2.5">
        <div className="flex gap-2">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void search();
              }
            }}
            placeholder="Tìm đạo cụ 3D (VD: sword, crown, backpack, guitar, mask, lantern...)"
            className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
          />
          <button
            type="button"
            className="studio-btn"
            onClick={() => void search()}
            disabled={loading}
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
            Tìm
          </button>
        </div>

        {status && <p className="text-xs text-emerald-300">{status}</p>}
        {error && <p className="studio-alert">{error}</p>}

        {items.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
            {items.map((it) => (
              <div key={it.assetId} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 flex flex-col gap-1.5">
                {it.thumbnailUrl ? (
                  <img src={it.thumbnailUrl} alt={it.name} className="w-full aspect-square object-cover rounded bg-slate-900" />
                ) : (
                  <div className="w-full aspect-square rounded bg-slate-900 flex items-center justify-center text-[10px] text-slate-500">
                    ID {it.assetId}
                  </div>
                )}
                <div className="text-[11px] text-slate-200 line-clamp-2 leading-tight flex-1">{it.name}</div>
                <button
                  type="button"
                  disabled={cachingId === it.assetId}
                  onClick={() => void attachProp(it)}
                  className="cursor-pointer inline-flex items-center justify-center gap-1 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 text-[11px] py-1 disabled:opacity-50"
                >
                  {cachingId === it.assetId ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
                  Gắn 3D
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
