import {useMemo} from 'react';
import {directStory} from '../../../src/animation/director';
import type {StoryFile} from '../types';
import type {Timing} from '../utils/timing';

export function EpisodePacing({
  story,
  timing,
  edit,
  select,
}: {
  story: StoryFile;
  timing: Timing;
  edit: (s: StoryFile) => void;
  select: (index: number) => void;
}) {
  const target = story.targetSeconds ?? (timing.duration >= 120 ? 150 : 45);
  const plan = useMemo(() => {
    const frames = Math.ceil(timing.duration * 30);
    const beats = story.beats as Parameters<typeof directStory>[0];
    const marks = beats.map((b, i) => ({
      ...b,
      startFrame: Math.round(timing.beats[i].startSec * 30),
      endFrame: Math.round(timing.beats[i].endSec * 30),
    }));
    const duo =
      !!story.roles?.some((r) => r.id === 'secondary') ||
      !!story.castAssignments?.secondary ||
      beats.some((b) => b.speaker === 'secondary');
    const {shots, tracks} = directStory(
      beats,
      marks,
      (story.shots ?? []) as Parameters<typeof directStory>[2],
      story.genre ?? 'rules_horror',
      30,
      frames,
      duo,
      target >= 120,
    );
    const cues = [...tracks.protagonist, ...(duo ? tracks.secondary : [])].filter((c) => c.frame < frames);
    const changes = Array.from(
      new Set([0, ...cues.map((c) => c.frame), ...shots.map((s) => Math.round(s.startSec * 30)), frames]),
    ).sort((a, b) => a - b);
    const holds = changes.slice(1).flatMap((end, i) => (end - changes[i] > 105 ? [changes[i]] : []));
    return {frames, sequence: shots, shots: shots.length, actions: cues.length, holds};
  }, [story, timing, target]);
  const gap = target - timing.duration;
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900 p-3 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <strong>Nhịp dựng · {timing.measured ? 'Theo giọng đọc' : 'Ước tính'}</strong>
        <select
          className="bg-slate-800 rounded p-1"
          aria-label="Mục tiêu thời lượng"
          value={target}
          onChange={(e) => edit({...story, targetSeconds: Number(e.target.value)})}
        >
          <option value={120}>2 phút</option>
          <option value={150}>2 phút 30</option>
          <option value={180}>3 phút</option>
          <option value={45}>Tập ngắn</option>
        </select>
      </div>
      <div className="flex gap-3 flex-wrap text-emerald-300">
        <span>{plan.frames} frame</span>
        <span>
          {plan.shots} cú máy {story.shots?.length ? 'thủ công' : 'tự động'}
        </span>
        <span>{plan.actions} mốc diễn xuất</span>
      </div>
      {!story.shots?.length && plan.shots > 0 && (
        <details>
          <summary className="cursor-pointer text-slate-300">Xem từng góc máy theo thời gian</summary>
          <div className="max-h-48 overflow-y-auto my-2">
            {plan.sequence.map((s) => (
              <button
                type="button"
                key={s.id}
                className="w-full flex justify-between py-1.5 hover:bg-slate-800"
                onClick={() =>
                  select(Math.max(0, timing.beats.filter((b) => b.startSec <= s.startSec + 0.017).length - 1))
                }
              >
                <span>
                  {s.startSec.toFixed(1)} – {s.endSec.toFixed(1)} s
                </span>
                <span>{s.location}</span>
                <span>{s.cameraType}</span>
              </button>
            ))}
          </div>
          {timing.measured && (
            <button type="button" className="studio-btn" onClick={() => edit({...story, shots: plan.sequence})}>
              Chuyển sang chỉnh máy thủ công
            </button>
          )}
        </details>
      )}
      {target >= 120 && Math.abs(gap) > 8 && (
        <p className="text-slate-300">
          {gap > 0 ? 'Còn thiếu' : 'Dài hơn mục tiêu'} khoảng {Math.round(Math.abs(gap))} giây.
          {gap > 0
            ? ' Thử thêm một lần thất bại, hậu quả và cách nhân vật đổi kế hoạch.'
            : ' Thử cắt những câu kể lại điều đã thấy.'}
        </p>
      )}
      {plan.holds.length > 0 && (
        <div className="text-amber-300">
          Hơn 3,5 giây không có mốc diễn hoặc đổi máy mới
          {plan.holds.slice(0, 6).map((f) => (
            <button
              key={f}
              type="button"
              className="ml-2 underline"
              onClick={() => select(Math.max(0, timing.beats.filter((b) => b.startSec <= f / 30).length - 1))}
            >
              {(f / 30).toFixed(1)}s
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
