import {AlertTriangle, CheckCircle2, Eye, ListPlus, Play} from 'lucide-react';
import type {Issue} from '../../shared/production';

export const steps = {script: 'Kịch bản', cast: 'Phân vai', voice: 'Âm thanh', shots: 'Cảnh quay', check: 'Kiểm tra', publish: 'Xuất bản'};
export const actions = {tts: 'Tạo giọng', thumbnail: 'Tạo ảnh bìa', render: 'Xuất MP4', run: 'Chạy toàn bộ'};
export type Step = keyof typeof steps;
export type RunAction = keyof typeof actions;

interface Props {
  issues: Issue[];
  disabled: boolean;
  queue: boolean;
  frame: number;
  setFrame: (frame: number) => void;
  frameCount?: number;
  run: (action: RunAction) => void;
  open: (step: Step) => void;
}

export function Preflight({issues, disabled, queue, frame, frameCount, setFrame, run, open}: Props) {
  const blockers = issues.filter(i => i.blocks.length);
  const warnings = issues.filter(i => !i.blocks.length);
  function row(issue: Issue, i: number) {
    return <div key={i} className={'studio-alert flex items-start justify-between gap-2 ' + (issue.blocks.length ? 'studio-error' : '')}>
      <div>
        <p>{issue.message}</p>
        {!!issue.blocks.length && <p className="text-xs mt-1">Chặn {issue.blocks.map(k => actions[k as RunAction] ?? k).join(', ')}</p>}
      </div>
      <button type="button" className="studio-btn shrink-0" onClick={() => open(issue.step)}>{steps[issue.step]}</button>
    </div>;
  }
  return <div className="space-y-3">
    <h3 className="font-semibold flex gap-2 items-center">{blockers.length
      ? <><AlertTriangle size={16} className="text-rose-300"/>{blockers.length} mục chặn chạy</>
      : <><CheckCircle2 size={16} className="text-emerald-300"/>Đạt kiểm tra tự động</>}</h3>
    {blockers.map(row)}
    {!!warnings.length && <h3 className="font-semibold">Lưu ý</h3>}
    {warnings.map(row)}
    <div className="studio-row py-3 space-y-3">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <h3 className="font-semibold">{queue ? 'Xếp vào hàng đợi' : 'Chạy từng bước'}</h3>
        <label className="studio-field !flex-row items-center">Khung ảnh bìa
          <input type="number" className="!w-24" min={0} max={frameCount ? frameCount - 1 : undefined}
            step={1} value={frame} onChange={e => setFrame(Number(e.target.value))}/>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(actions) as RunAction[]).map(action => {
          const blocker = blockers.find(i => i.blocks.includes(action));
          const wrongFrame = action === 'thumbnail' && (frame < 0 || !Number.isInteger(frame) || (!!frameCount && frame >= frameCount));
          return <button key={action} className="studio-btn" type="button" title={blocker?.message}
            disabled={disabled || !!blocker || wrongFrame} onClick={() => run(action)}>
            {queue ? <ListPlus size={15}/> : <Play size={15}/>}{actions[action]}
          </button>;
        })}
      </div>
      {disabled && <p className="text-xs text-slate-300">Chỉ chạy bản đã lưu khi tập này không bận.</p>}
    </div>
    <h3 className="font-semibold flex gap-2 items-center"><Eye size={16}/>Cần xem thủ công</h3>
    <p className="text-slate-300">Xem 2 giây mở đầu, các lần đổi cảnh và đoạn kết. Kiểm tra khung dọc, nét mặt và phụ đề. Giữ khoảng cách tối thiểu 2,6 đơn vị khi đứng, 3,2 khi di chuyển hoặc ra hiệu.</p>
  </div>;
}
