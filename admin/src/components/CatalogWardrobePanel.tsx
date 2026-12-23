import {useState} from 'react';
import {Dices, Loader2, Shirt, Sparkles, Users, Wand2} from 'lucide-react';

interface Candidate {
  key: string;
  assetId: string;
  itemType: 'Asset' | 'Bundle';
  name: string;
  slot: 'hair' | 'top' | 'bottom' | 'accessory' | 'face';
  tag: string;
  thumbnailUrl: string | null;
  local: boolean;
  url: string;
}

interface Suggestion {
  roleQuery: string;
  resolvedTheme: string;
  slots: Record<'hair' | 'top' | 'bottom' | 'accessory' | 'face', Candidate | null>;
  alternatives: Record<'hair' | 'top' | 'bottom' | 'accessory' | 'face', Candidate[]>;
  craftLinks: string[];
}

const ROLE_PRESETS = [
  'Cảnh sát',
  'Bác sĩ',
  'Học sinh',
  'Kẻ bắt nạt',
  'Giáo viên',
  'Thị trưởng',
  'Phụ huynh',
  'Đầu bếp',
  'Kinh dị',
];

const SLOT_LABELS: Record<'hair' | 'top' | 'bottom' | 'accessory' | 'face', string> = {
  hair: 'Tóc',
  top: 'Áo',
  bottom: 'Quần',
  accessory: 'Phụ kiện',
  face: 'Mặt',
};

export function CatalogWardrobePanel({
  defaultQuery = '',
  actionLabel = 'Nạp vào Xưởng Craft',
  onApplyLinks,
  onCrowdCreated,
}: {
  defaultQuery?: string;
  actionLabel?: string;
  onApplyLinks: (links: string[], suggestedName: string) => Promise<void> | void;
  onCrowdCreated?: () => Promise<void> | void;
}) {
  const [query, setQuery] = useState(defaultQuery);
  const [seed, setSeed] = useState(0);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [crowdTheme, setCrowdTheme] = useState('Học sinh');
  const [crowdCount, setCrowdCount] = useState(4);
  const [crowdProgress, setCrowdProgress] = useState<string | null>(null);
  const [crowdBusy, setCrowdBusy] = useState(false);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [selected, setSelected] = useState<Record<'hair' | 'top' | 'bottom' | 'accessory' | 'face', Candidate | null>>({
    hair: null,
    top: null,
    bottom: null,
    accessory: null,
    face: null,
  });
  const [error, setError] = useState<string | null>(null);

  async function runSuggest(roleText: string, nextSeed: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/catalog-wardrobe/suggest', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({role: roleText || 'học sinh', seed: nextSeed}),
      });
      const data = (await res.json()) as Suggestion;
      if (!res.ok) throw new Error('Không truy vấn được kho Catalog.');
      setSuggestion(data);
      setSelected(data.slots);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleApply() {
    const links = (['hair', 'top', 'bottom', 'accessory'] as const)
      .map((k) => selected[k]?.url)
      .filter((x): x is string => Boolean(x));
    if (!links.length) return;
    setApplying(true);
    setError(null);
    try {
      await onApplyLinks(links, suggestion?.resolvedTheme || query || 'Nhân vật Catalog');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="rounded-xl border border-emerald-500/30 bg-[#0F172A]/85 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shirt className="w-4 h-4 text-emerald-400" />
          <div>
            <div className="text-xs font-semibold text-slate-100">Tự phối đồ theo vai từ Kho 225K Catalog</div>
            <div className="text-[11px] text-slate-400">
              Chọn nghề nghiệp hoặc gõ từ khóa → tự ghép Tóc + Áo + Quần + Phụ kiện thật
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {ROLE_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => {
              setQuery(preset);
              setSeed(0);
              void runSuggest(preset, 0);
            }}
            className="cursor-pointer rounded-md border border-slate-700 bg-slate-800/80 hover:border-emerald-400/60 hover:text-emerald-300 px-2 py-1 text-[11px] text-slate-300 transition-colors"
          >
            {preset}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nhập vai / phong cách (VD: cảnh sát, bác sĩ, học sinh, ninja...)"
          className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
        />
        <button
          type="button"
          onClick={() => {
            const next = seed + 1;
            setSeed(next);
            void runSuggest(query || 'học sinh', next);
          }}
          disabled={loading}
          className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-200 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : suggestion ? <Dices className="w-3.5 h-3.5" /> : <Wand2 className="w-3.5 h-3.5" />}
          {suggestion ? 'Phối bộ khác' : 'Tự phối đồ'}
        </button>
      </div>

      {error && <p className="text-xs text-rose-300">{error}</p>}

      {suggestion && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['hair', 'top', 'bottom', 'accessory'] as const).map((slot) => {
              const cur = selected[slot];
              const alts = suggestion.alternatives[slot] || [];
              return (
                <div key={slot} className="rounded-lg border border-slate-700/80 bg-slate-900/90 p-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="font-semibold text-slate-300">{SLOT_LABELS[slot]}</span>
                    {alts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const idx = alts.findIndex((a) => a.assetId === cur?.assetId);
                          const next = alts[(idx + 1) % alts.length] ?? null;
                          setSelected((prev) => ({...prev, [slot]: next}));
                        }}
                        className="cursor-pointer text-emerald-400 hover:underline"
                      >
                        Đổi ({alts.length})
                      </button>
                    )}
                  </div>
                  {cur ? (
                    <div className="space-y-1">
                      {cur.thumbnailUrl ? (
                        <img
                          src={cur.thumbnailUrl}
                          alt={cur.name}
                          className="w-full aspect-square object-cover rounded bg-slate-950"
                        />
                      ) : (
                        <div className="w-full aspect-square rounded bg-slate-950 flex items-center justify-center text-[10px] text-slate-500">
                          ID {cur.assetId}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-200 line-clamp-2 leading-tight" title={cur.name}>
                        {cur.name}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500 py-4 text-center">Không có</div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleApply}
            disabled={applying}
            className="cursor-pointer w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs py-2 transition-colors disabled:opacity-50"
          >
            {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {applying ? 'Đang nạp trang bị...' : actionLabel}
          </button>
        </div>
      )}

      {/* #6 Smart Theme Crowd NPC Pack Generator */}
      <details className="pt-2 border-t border-slate-800 space-y-2">
        <summary className="cursor-pointer text-[11px] font-medium text-sky-300 flex items-center gap-1.5 select-none">
          <Users className="w-3.5 h-3.5" />
          Sinh nhanh gói Quần chúng NPC không trùng mặt (từ 225K Catalog → Thư viện)
        </summary>
        <div className="pt-1.5 flex flex-wrap items-center gap-2">
          <select
            value={crowdTheme}
            onChange={(e) => setCrowdTheme(e.target.value)}
            className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-200"
          >
            {['Học sinh', 'Người dân thị trấn', 'Cảnh sát', 'Bác sĩ', 'Đầu bếp', 'Kẻ bắt nạt', 'Kinh dị'].map((t) => (
              <option key={t} value={t}>
                Chủ đề: {t}
              </option>
            ))}
          </select>
          <select
            value={crowdCount}
            onChange={(e) => setCrowdCount(Number(e.target.value))}
            className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-200"
          >
            {[3, 4, 6, 8].map((n) => (
              <option key={n} value={n}>
                {n} NPC
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={crowdBusy}
            onClick={async () => {
              setCrowdBusy(true);
              setError(null);
              setCrowdProgress('Đang lập danh sách trang phục từ 225K Catalog...');
              try {
                const planRes = await fetch('/api/studio-tools/crowd-plan', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({theme: crowdTheme, count: crowdCount}),
                });
                const planData = await planRes.json();
                const plans = Array.isArray(planData.plans) ? planData.plans : [];
                let created = 0;
                for (let idx = 0; idx < plans.length; idx++) {
                  const p = plans[idx];
                  setCrowdProgress(`Đang craft NPC ${idx + 1}/${plans.length}: ${p.name}...`);
                  const resolved: unknown[] = [];
                  for (const link of p.links || []) {
                    const r = await fetch('/api/model-factory/craft/resolve', {
                      method: 'POST',
                      headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({input: link}),
                    });
                    if (r.ok) {
                      const d = await r.json();
                      if (d.item) resolved.push(d.item);
                    }
                  }
                  if (!resolved.length) continue;
                  const b = await fetch('/api/model-factory/craft/build', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({name: p.name, rigType: 'R15', items: resolved}),
                  });
                  const bd = await b.json();
                  if (b.ok && bd.job?.jobId) {
                    await fetch('/api/cast/library', {
                      method: 'POST',
                      headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({jobId: bd.job.jobId, name: p.name}),
                    });
                    created++;
                  }
                }
                setCrowdProgress(`Hoàn tất! Đã tạo & lưu ${created}/${plans.length} NPC "${crowdTheme}" vào Thư viện nhân vật.`);
                if (onCrowdCreated) await onCrowdCreated();
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              } finally {
                setCrowdBusy(false);
              }
            }}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 px-3 py-1.5 text-xs font-medium text-sky-200 disabled:opacity-50"
          >
            {crowdBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Users className="w-3.5 h-3.5" />}
            Sinh gói NPC
          </button>
        </div>
        {crowdProgress && <p className="text-[11px] text-emerald-300">{crowdProgress}</p>}
      </details>
    </div>
  );
}
