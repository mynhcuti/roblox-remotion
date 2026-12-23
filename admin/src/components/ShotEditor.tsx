import {useEffect, useRef, useState} from 'react';
import {Camera, Image as ImageIcon, Loader2, Plus, Scissors, Search, Sparkles, Trash2, Upload} from 'lucide-react';
import type {CatalogAttachmentSpec, StoryShot} from '../types';
import {formatSec, frameAt, splitShot} from '../utils/timing';

export const cameras: Record<string, string> = {
  player_follow: 'Theo bước',
  wide_push: 'Toàn cảnh',
  medium_34: 'Trung cảnh 3/4',
  two_shot: 'Hai vai',
  over_shoulder: 'Qua vai',
  speaker_mcu: 'Cận vai chính',
  secondary_mcu: 'Cận vai phụ',
  dramatic_low: 'Góc thấp',
  reveal_close: 'Cận chi tiết',
  prop_insert: 'Đạo cụ',
  prop_hero: 'Cận đạo cụ 3D',
  desk_two_shot: 'Bàn học / Bàn ăn',
  bird_eye_lane: 'Góc cao đường phố',
  follow_track: 'Tracking theo chân',
  crane_reveal: 'Crane nâng máy',
  combat_clash: '⚔️ Đối kháng nghiêng',
  combat_impact_zoom: '💥 Zoom va chạm',
  combat_aerial_dive: '🦅 Lao đòn trên cao',
  combat_overhead: '🎯 Góc đỉnh chiến đấu',
  combat_orbit_slowmo: '🌀 Xoay chậm tụ lực',
  coin_impact_low: '🪙 Cận tầm thấp đồng xu',
  cinematic_50mm: '🎬 Ống kính điện ảnh 50mm',
  finale_pullback: 'Lùi máy kết',
};

interface LocationOption {
  id: string;
  label: string;
  group: string;
}

const DEFAULT_LOCATIONS: LocationOption[] = [
  {id: 'classroom', label: 'Lớp học (Ban ngày)', group: 'Bối cảnh nội thất'},
  {id: 'classroom_night', label: 'Lớp học (Ban đêm)', group: 'Bối cảnh nội thất'},
  {id: 'cozy_kitchen_day', label: 'Nhà bếp (Ban ngày)', group: 'Bối cảnh nội thất'},
  {id: 'cozy_kitchen', label: 'Nhà bếp (Đêm ấm áp)', group: 'Bối cảnh nội thất'},
  {id: 'house_hallway', label: 'Hành lang nhà (Cửa trước)', group: 'Bối cảnh nội thất'},
  {id: 'lounge', label: 'Phòng khách / Chờ', group: 'Bối cảnh nội thất'},
  {id: 'elevator_lobby', label: 'Sảnh thang máy', group: 'Bối cảnh nội thất'},
  {id: 'vault', label: 'Kho tiền / Két sắt', group: 'Bối cảnh nội thất'},
  {id: 'village_lane', label: 'Con ngõ thị trấn (Hoàng hôn)', group: 'Bối cảnh ngoài trời'},
  {id: 'village_lane_night', label: 'Con ngõ thị trấn (Ban đêm)', group: 'Bối cảnh ngoài trời'},
  {id: 'town_day', label: 'Phố Roblox (Ban ngày)', group: 'Bối cảnh ngoài trời'},
  {id: 'town_golden', label: 'Phố Roblox (Hoàng hôn)', group: 'Bối cảnh ngoài trời'},
  {id: 'town_night', label: 'Phố Roblox (Ban đêm)', group: 'Bối cảnh ngoài trời'},
  {id: 'town_alert', label: 'Phố Roblox (Báo động đỏ)', group: 'Bối cảnh ngoài trời'},
  {id: 'house_exterior_sunset', label: 'Ngoài nhà lúc chiều', group: 'Bối cảnh ngoài trời'},
  {id: 'house_exterior_night', label: 'Ngoài nhà ban đêm', group: 'Bối cảnh ngoài trời'},
  {id: 'mist_forest', label: 'Rừng sương mù', group: 'Bối cảnh ngoài trời'},
  {id: 'biome_dojo', label: 'Võ đường Đá cuội (PBR)', group: 'Đa Biome (Poly Haven PBR)'},
  {id: 'biome_desert', label: 'Hẻm núi Sa mạc (PBR)', group: 'Đa Biome (Poly Haven PBR)'},
  {id: 'biome_snow', label: 'Đỉnh Tuyết trắng (PBR)', group: 'Đa Biome (Poly Haven PBR)'},
  {id: 'biome_grass', label: 'Đồng cỏ Nắng gắt (PBR)', group: 'Đa Biome (Poly Haven PBR)'},
  {id: 'treadmill_day', label: 'Thế giới Máy chạy bộ (Ngày)', group: 'Bối cảnh đặc biệt'},
  {id: 'treadmill_sunset', label: 'Thế giới Máy chạy bộ (Chiều)', group: 'Bối cảnh đặc biệt'},
  {id: 'treadmill_alert', label: 'Thế giới Máy chạy bộ (Báo động)', group: 'Bối cảnh đặc biệt'},
  {id: 'treadmill_stopped', label: 'Thế giới Máy chạy bộ (Đã dừng)', group: 'Bối cảnh đặc biệt'},
  {id: 'snow_goldfish_party', label: 'Tiệc Tuyết Cá Vàng Thị Trưởng', group: 'Bối cảnh đặc biệt'},
  {id: 'basketball_practice_court', label: 'Sân Bóng Rổ Luyện Tập (Huss)', group: 'Bối cảnh đặc biệt'},
  {id: 'basketball_match_court', label: 'Sân Đấu Bóng Rổ Vô Địch (67-0)', group: 'Bối cảnh đặc biệt'},
  {id: 'basketball_bootcamp_dawn', label: 'Sân Tập Bóng Rổ 5h Sáng (Cả Thị Trấn)', group: 'Bối cảnh đặc biệt'},
];

const SLOT_LABELS: Record<'head' | 'back' | 'hand' | 'aura' | 'body', string> = {
  head: 'Đầu / Mũ / Mặt nạ',
  back: 'Sau lưng / Cánh / Balo',
  hand: 'Cầm tay',
  aura: 'Hào quang (Aura)',
  body: 'Thân / Giáp',
};

interface Props {
  slug?: string;
  shots: StoryShot[];
  duration: number;
  problems: string[];
  index: number;
  select: (index: number) => void;
  change: (shots: StoryShot[], index: number) => void;
  readOnly: boolean;
}

export function ShotEditor({slug, shots, duration, problems, index, select, change, readOnly}: Props) {
  const selected = shots[index];
  const last = shots.at(-1);
  const end = Math.floor(duration * 1000) / 1000;

  // #5 Dynamic built-in locations + converted .glb Roblox maps
  const [locations, setLocations] = useState<LocationOption[]>(DEFAULT_LOCATIONS);
  const [uploadingMap, setUploadingMap] = useState(false);
  const [mapNotice, setMapNotice] = useState<string | null>(null);
  const mapFileRef = useRef<HTMLInputElement | null>(null);

  // #4 Instant single-shot still preview
  const [stillBusy, setStillBusy] = useState(false);
  const [stillPreview, setStillPreview] = useState<{shotId: string; url: string; frame: number} | null>(null);
  const [stillError, setStillError] = useState<string | null>(null);

  // #6 Per-shot Catalog Attachment picker
  const [attQuery, setAttQuery] = useState('');
  const [attSlot, setAttSlot] = useState<'head' | 'back' | 'hand' | 'aura' | 'body'>('head');
  const [attRole, setAttRole] = useState('protagonist');
  const [attSearching, setAttSearching] = useState(false);
  const [attResults, setAttResults] = useState<Array<{assetId: string; name: string; thumbnailUrl: string | null}>>([]);
  const [attBusyId, setAttBusyId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/studio-tools/maps')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.locations) && d.locations.length) setLocations(d.locations);
      })
      .catch(() => {});
  }, []);

  const locationMap = Object.fromEntries(locations.map((l) => [l.id, l.label]));
  const groupedLocations = locations.reduce<Record<string, LocationOption[]>>((acc, loc) => {
    (acc[loc.group] ||= []).push(loc);
    return acc;
  }, {});

  function append() {
    const startSec = last?.endSec ?? 0;
    change(
      [
        ...shots,
        {
          id: crypto.randomUUID(),
          startSec,
          endSec: end,
          cameraType: last?.cameraType ?? 'medium_34',
          location: last?.location ?? 'town_day',
        },
      ],
      shots.length,
    );
  }

  function split() {
    const at = Math.round((selected.startSec + selected.endSec) * 15) / 30;
    change(splitShot(shots, index, Number(at.toFixed(3)), crypto.randomUUID()), index + 1);
  }

  function update(patch: Partial<StoryShot>) {
    change(shots.map((item, i) => (i === index ? {...item, ...patch} : item)), index);
  }

  async function captureShotStill(shot: StoryShot) {
    if (!slug) return;
    setStillBusy(true);
    setStillError(null);
    const midFrame = Math.max(0, Math.round(((shot.startSec + shot.endSec) / 2) * 30));
    try {
      const resp = await fetch(`/api/studio-tools/shot-still/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({frame: midFrame}),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Chụp thử cảnh thất bại.');
      setStillPreview({shotId: shot.id, url: data.url, frame: midFrame});
    } catch (e) {
      setStillError(e instanceof Error ? e.message : String(e));
    } finally {
      setStillBusy(false);
    }
  }

  async function handleMapUpload(file: File | undefined) {
    if (!file) return;
    setUploadingMap(true);
    setMapNotice(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không đọc được tệp map.'));
        reader.readAsDataURL(file);
      });
      const resp = await fetch('/api/studio-tools/maps/upload', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({fileName: file.name, base64}),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Chuyển đổi map thất bại.');
      const refreshed = await fetch('/api/studio-tools/maps').then((r) => r.json());
      if (Array.isArray(refreshed.locations)) setLocations(refreshed.locations);
      setMapNotice(`Đã nhập & chuyển đổi thành công "${file.name}" sang .glb! Bạn có thể chọn ngay trong danh sách Bối cảnh.`);
    } catch (e) {
      setMapNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setUploadingMap(false);
      if (mapFileRef.current) mapFileRef.current.value = '';
    }
  }

  async function searchAttachments() {
    setAttSearching(true);
    try {
      const res = await fetch(`/api/catalog-wardrobe/search?kind=prop&limit=9&q=${encodeURIComponent(attQuery.trim())}`);
      const data = await res.json();
      setAttResults(Array.isArray(data.items) ? data.items : []);
    } finally {
      setAttSearching(false);
    }
  }

  async function attachCatalogItemToShot(item: {assetId: string; name: string}) {
    if (!selected) return;
    setAttBusyId(item.assetId);
    try {
      const res = await fetch('/api/catalog-wardrobe/cache-prop', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({assetId: item.assetId, name: item.name}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không tải được mesh 3D.');
      const attachment: CatalogAttachmentSpec = {
        assetId: item.assetId,
        glbPath: data.glbPath,
        slot: attSlot,
        scale: 1,
      };
      const existingActors =
        selected.actors && selected.actors.length > 0
          ? selected.actors
          : [{role: attRole, spot: [-1.8, 0.1, -4.5] as [number, number, number]}];
      const hasRole = existingActors.some((a) => a.role === attRole);
      const nextActors = hasRole
        ? existingActors.map((a) =>
            a.role === attRole ? {...a, catalogAttachments: [...(a.catalogAttachments || []), attachment]} : a,
          )
        : [
            ...existingActors,
            {role: attRole, spot: [1.8, 0.1, -4.5] as [number, number, number], catalogAttachments: [attachment]},
          ];
      update({actors: nextActors});
    } catch (e) {
      setStillError(e instanceof Error ? e.message : String(e));
    } finally {
      setAttBusyId(null);
    }
  }

  function removeAttachment(role: string, idxToRemove: number) {
    if (!selected?.actors) return;
    const nextActors = selected.actors.map((a) =>
      a.role === role
        ? {...a, catalogAttachments: (a.catalogAttachments || []).filter((_, i) => i !== idxToRemove)}
        : a,
    );
    update({actors: nextActors});
  }

  function cameraOptions(value: string) {
    return (
      <>
        {!Object.hasOwn(cameras, value) && <option value={value}>{value}</option>}
        {Object.entries(cameras).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-semibold flex items-center gap-2">
          <Camera size={17} /> {shots.length ? shots.length + ' cảnh quay' : 'Góc máy tự động'}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {!readOnly && (
            <>
              <button
                type="button"
                className="studio-btn"
                disabled={uploadingMap}
                onClick={() => mapFileRef.current?.click()}
              >
                {uploadingMap ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                Nhập Map (.rbxl)
              </button>
              <input
                ref={mapFileRef}
                type="file"
                accept=".rbxl,.rbxlx,.rbxm,.rbxmx"
                className="hidden"
                onChange={(e) => void handleMapUpload(e.target.files?.[0])}
              />
              <button type="button" className="studio-btn" onClick={append} disabled={(last?.endSec ?? 0) >= end}>
                <Plus size={15} />
                Thêm cảnh cuối
              </button>
            </>
          )}
        </div>
      </div>

      {mapNotice && <p className="text-xs text-emerald-300">{mapNotice}</p>}
      <p className="text-slate-300 text-sm">
        {readOnly
          ? 'Tập dùng bố cục riêng. Chỉ có thể xem cảnh quay.'
          : 'Hỗ trợ đủ 17 bối cảnh dựng sẵn + toàn bộ Map 3D (.glb) đã chuyển đổi, chụp thử tức thì từng cảnh và gắn phụ kiện Catalog động.'}
      </p>
      {!readOnly && !shots.length && (
        <p className="text-slate-400 text-sm">
          Xem danh sách góc tự động ở bước Kịch bản. Thêm cảnh tại đây để tự đặt toàn bộ lịch chuyển máy.
        </p>
      )}
      {problems.map((problem, i) => (
        <p className="studio-alert" key={i} role="alert">
          {problem}
        </p>
      ))}
      {stillError && <p className="studio-alert">{stillError}</p>}

      {shots.map((shot, i) => (
        <div key={shot.id} className="studio-row" data-selected={index === i} data-shot={i}>
          <button
            className="flex items-center gap-2 w-full py-2 text-left"
            type="button"
            onClick={() => select(i)}
            aria-expanded={index === i}
          >
            <span className="font-mono text-sky-300">#{i + 1}</span>
            <span className="truncate flex-1">
              {cameras[shot.cameraType] ?? shot.cameraType} · {locationMap[shot.location] ?? shot.location}
            </span>
            <span className="text-xs tabular-nums text-slate-300">
              {formatSec(shot.startSec, 2)}–{formatSec(shot.endSec, 2)} s
            </span>
          </button>

          {index === i && (
            <fieldset disabled={readOnly} className="grid grid-cols-2 gap-2 pb-3">
              {(['startSec', 'endSec'] as const).map((key) => (
                <label key={key} className="studio-field">
                  {key === 'startSec' ? 'Bắt đầu' : 'Kết thúc'} (s) · Khung {frameAt(shot[key])}
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={shot[key]}
                    onChange={(e) => update({[key]: Number(e.target.value)})}
                  />
                </label>
              ))}
              <label className="studio-field">
                Góc máy
                <select value={shot.cameraType} onChange={(e) => update({cameraType: e.target.value})}>
                  {cameraOptions(shot.cameraType)}
                </select>
              </label>
              <label className="studio-field">
                Bối cảnh (Dựng sẵn + Map 3D .glb)
                <select value={shot.location} onChange={(e) => update({location: e.target.value})}>
                  {!locationMap[shot.location] && <option value={shot.location}>{shot.location}</option>}
                  {Object.entries(groupedLocations).map(([group, opts]) => (
                    <optgroup key={group} label={group}>
                      {opts.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>

              {shot.note && <p className="col-span-2 text-xs text-slate-400">{shot.note}</p>}

              {/* Existing catalog attachments badges on actors in this shot */}
              {shot.actors?.some((a) => a.catalogAttachments?.length) && (
                <div className="col-span-2 flex flex-wrap gap-1.5 pt-1">
                  {shot.actors.flatMap((a) =>
                    (a.catalogAttachments || []).map((att, ai) => (
                      <span
                        key={`${a.role}-${ai}`}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 text-[11px] text-emerald-200"
                      >
                        <Sparkles size={11} /> {a.role} · {att.slot || 'back'} (#{att.assetId || ai + 1})
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => removeAttachment(a.role, ai)}
                            className="cursor-pointer ml-1 text-rose-300 hover:text-rose-200"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    )),
                  )}
                </div>
              )}

              {/* #6 Per-shot Catalog Attachment quick picker */}
              {!readOnly && (
                <details className="col-span-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs space-y-2">
                  <summary className="cursor-pointer font-medium text-emerald-300 select-none">
                    + Đổi/Gắn Phụ kiện Catalog cho nhân vật ở riêng cảnh #{i + 1}
                  </summary>
                  <div className="grid grid-cols-2 gap-1.5 pt-1.5">
                    <select
                      value={attRole}
                      onChange={(e) => setAttRole(e.target.value)}
                      className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs"
                    >
                      {(shot.actors?.length ? shot.actors.map((a) => a.role) : ['protagonist', 'secondary']).map((r) => (
                        <option key={r} value={r}>
                          Vai: {r}
                        </option>
                      ))}
                    </select>
                    <select
                      value={attSlot}
                      onChange={(e) => setAttSlot(e.target.value as typeof attSlot)}
                      className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs"
                    >
                      {Object.entries(SLOT_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={attQuery}
                      onChange={(e) => setAttQuery(e.target.value)}
                      placeholder="VD: mask, crown, wings, sword, aura, glasses..."
                      className="flex-1 rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs"
                    />
                    <button type="button" className="studio-btn" onClick={() => void searchAttachments()} disabled={attSearching}>
                      {attSearching ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
                    </button>
                  </div>
                  {attResults.length > 0 && (
                    <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto">
                      {attResults.map((it) => (
                        <button
                          key={it.assetId}
                          type="button"
                          disabled={attBusyId === it.assetId}
                          onClick={() => void attachCatalogItemToShot(it)}
                          className="cursor-pointer rounded border border-slate-800 hover:border-emerald-400/60 bg-slate-900 p-1.5 text-left space-y-1 disabled:opacity-50"
                        >
                          {it.thumbnailUrl && (
                            <img src={it.thumbnailUrl} alt={it.name} className="w-full aspect-square object-cover rounded" />
                          )}
                          <div className="text-[10px] text-slate-200 line-clamp-1">{it.name}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </details>
              )}

              {/* Instant still preview output */}
              {stillPreview?.shotId === shot.id && (
                <div className="col-span-2 rounded-lg border border-sky-500/40 bg-slate-950 p-2 space-y-1.5">
                  <div className="text-[11px] text-sky-300">
                    Ảnh chụp thử cảnh #{i + 1} (khung {stillPreview.frame} · {(stillPreview.frame / 30).toFixed(2)}s):
                  </div>
                  <img src={stillPreview.url} alt="Shot still preview" className="w-44 rounded border border-slate-700 mx-auto" />
                </div>
              )}

              {!readOnly && (
                <div className="col-span-2 flex flex-wrap justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {slug && (
                      <button
                        className="studio-btn text-sky-300"
                        type="button"
                        disabled={stillBusy}
                        onClick={() => void captureShotStill(shot)}
                      >
                        {stillBusy ? <Loader2 size={14} className="animate-spin" /> : <ImageIcon size={14} />}
                        Chụp thử cảnh này
                      </button>
                    )}
                    <button
                      className="studio-btn"
                      type="button"
                      disabled={shot.endSec - shot.startSec < 2 / 30}
                      onClick={split}
                    >
                      <Scissors size={14} />
                      Tách đôi
                    </button>
                  </div>
                  <button
                    type="button"
                    className="studio-btn text-rose-300"
                    onClick={() => change(shots.filter((_, j) => j !== i), Math.max(0, i - 1))}
                  >
                    <Trash2 size={14} />
                    Xóa cảnh
                  </button>
                </div>
              )}
            </fieldset>
          )}
        </div>
      ))}
    </section>
  );
}
