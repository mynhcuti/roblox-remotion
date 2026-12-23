import React from 'react';
import {directBeat, expressions, type Action} from '../../../src/animation/acting';
import {BUILTIN_CLIP_LIST} from '../../../src/animation/keyframeClips';
import type {StoryBeat} from '../types';

const poses: Record<Action['pose'], string> = {
  idle: 'Đứng',
  walk: 'Đi bộ',
  run: 'Chạy',
  talk: 'Nói',
  wave: 'Vẫy tay',
  shocked: 'Giật mình',
  point: 'Chỉ tay',
  sit: 'Ngồi',
  count_up: 'Đếm',
  hesitate: 'Chần chừ',
  glance_turn: 'Quay nhìn',
  jump_cheer: 'Nhảy mừng',
  shrug: 'Nhún vai',
  facepalm: 'Ôm mặt',
  scroll_phone: 'Xem điện thoại',
  knocked_down: 'Ngã',
  charge_up: 'Lấy đà',
  sit_desk: 'Ngồi bàn',
  lean_forward: 'Nghiêng tới',
  hold_two_hands: 'Cầm hai tay',
  kneel_inspect: 'Quỳ soi',
  cower: 'Thu mình sợ',
  catch_coin: 'Hứng đồng xu',
  mock_laugh: 'Cười trêu chọc',
};
const field = 'rounded bg-[#0F172A] p-1 border border-slate-700 max-w-32';
export function BeatActions({
  beat,
  genre,
  change,
}: {
  beat: StoryBeat;
  genre?: string;
  change: (beat: StoryBeat) => void;
}) {
  const actions = beat.actions ?? directBeat(beat, genre);
  function save(next: Action[], manualActions = true) {
    change({...beat, actions: next, manualActions});
  }
  function edit(i: number, patch: Partial<Action>) {
    save(actions.map((a, j) => (i === j ? {...a, ...patch} : a)));
  }
  return (
    <details className="text-sm text-slate-200">
      <summary className="cursor-pointer text-emerald-300">
        {actions.length} hành động · {beat.manualActions ? 'Tùy chỉnh' : 'Tự động'} ·{' '}
        {actions.map((a) => poses[a.pose]).join(' → ')}
      </summary>
      {actions.map((a, i) => (
        <div key={i} className="flex gap-1 flex-wrap my-2 items-center">
          <label>
            <input
              aria-label="Thời điểm trong câu"
              type="number"
              min="0"
              max="99"
              step="1"
              className={field + ' w-14'}
              value={Math.round(a.at * 100)}
              onChange={(e) => edit(i, {at: Math.min(0.99, Math.max(0, Number(e.target.value) / 100))})}
            />{' '}
            %
          </label>
          <select
            aria-label="Vai"
            value={a.role}
            className={field}
            onChange={(e) => edit(i, {role: e.target.value as Action['role']})}
          >
            <option value="protagonist">Vai chính</option>
            <option value="secondary">Vai phụ</option>
          </select>
          <select
            aria-label="Tư thế"
            value={a.pose}
            className={field}
            onChange={(e) => edit(i, {pose: e.target.value as Action['pose'], clipId: undefined})}
          >
            {Object.entries(poses).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            aria-label="Cảm xúc"
            value={a.face ?? ''}
            className={field}
            onChange={(e) => edit(i, {face: (e.target.value || undefined) as Action['face']})}
          >
            <option value="">Theo tư thế</option>
            {expressions.map((k, n) => (
              <option value={k} key={k}>
                {['Vui', 'Tập trung', 'Sửng sốt', 'Thản nhiên', 'Giận', 'Sợ', 'Tự đắc', 'Buồn', 'Nhắm mắt'][n] ?? k}
              </option>
            ))}
          </select>
          <select
            aria-label="Clip"
            value={a.clipId ?? ''}
            className={field}
            onChange={(e) => edit(i, {clipId: e.target.value || undefined})}
          >
            <option value="">Theo tư thế</option>
            {BUILTIN_CLIP_LIST.map((c) => (
              <option value={c.id} key={c.id}>
                {c.labelVi}
              </option>
            ))}
          </select>
          <select
            aria-label="Đạo cụ"
            value={a.prop ?? ''}
            className={field}
            onChange={(e) => edit(i, {prop: (e.target.value || undefined) as Action['prop']})}
          >
            <option value="">Tự động</option>
            <option value="phone">Điện thoại</option>
            <option value="cup">Cốc</option>
            <option value="coin">Xu</option>
            <option value="ball">Bóng</option>
            <option value="camera">Máy ảnh</option>
            <option value="ice_cream">Kem</option>
            <option value="gem">Viên ngọc</option>
            <option value="flashlight">Đèn pin</option>
            <option value="letter">Lá thư</option>
            <option value="trophy">Cúp</option>
            <option value="chalkboard">Bảng phấn</option>
            <option value="rubik_cube">Khối Rubik</option>
            <option value="katana">Kiếm Katana (Xanh)</option>
            <option value="katana_crimson">Kiếm Katana (Đỏ)</option>
          </select>
          <select
            aria-label="Góc máy"
            className={field}
            value={a.camera ?? ''}
            onChange={(e) => edit(i, {camera: (e.target.value || undefined) as Action['camera']})}
          >
            <option value="">Máy tự động</option>
            <option value="two_shot">Hai vai</option>
            <option value="desk_two_shot">Ngồi bàn 2 vai</option>
            <option value="medium_34">Trung cảnh</option>
            <option value="over_shoulder">Qua vai</option>
            <option value="player_follow">Theo bước</option>
            <option value="follow_track">Tracking ngang</option>
            <option value="bird_eye_lane">Góc cao dọc đường</option>
            <option value="speaker_mcu">Cận vai chính</option>
            <option value="secondary_mcu">Cận vai phụ</option>
            <option value="prop_hero">Cận đạo cụ</option>
            <option value="crane_reveal">Cần cẩu hé lộ</option>
            <option value="combat_clash">Đối kháng nghiêng</option>
            <option value="combat_impact_zoom">Zoom va chạm</option>
            <option value="combat_aerial_dive">Lao đòn trên cao</option>
            <option value="combat_overhead">Góc đỉnh chiến đấu</option>
            <option value="combat_orbit_slowmo">Xoay chậm tụ lực</option>
            <option value="wide_push">Toàn cảnh</option>
            <option value="finale_pullback">Lùi máy</option>
          </select>
          <button type="button" aria-label={'Xóa hành động ' + (i + 1)} className="studio-btn text-red-300" onClick={() => save(actions.filter((_, j) => i !== j))}>
            Xóa
          </button>
        </div>
      ))}
      <div className="flex gap-3 mb-1 mt-2 text-emerald-300">
        <button type="button" onClick={() => save([...actions, {role: 'protagonist', pose: 'glance_turn', at: 0.8}])}>
          + Thêm hành động
        </button>
        <button type="button" onClick={() => save(directBeat(beat, genre), false)}>
          Tạo lại theo lời thoại
        </button>
      </div>
    </details>
  );
}
