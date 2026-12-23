import {useEffect, useRef} from 'react';
import type {StoryShot} from '../types';
import {formatSec, frameAt, type Span, type Timing} from '../utils/timing';
import {cameras} from './ShotEditor';
import {pictures} from '../../../src/animation/illustrations';
import type {insertsOnTimeline} from '../../shared/hybrid';

interface Props {
  inserts?:ReturnType<typeof insertsOnTimeline>;
  onInsert?:(beat:number)=>void;
  timing: Timing;
  shots: StoryShot[];
  beat: number;
  shot: number;
  time: number;
  canSeek: boolean;
  onBeat: (index: number) => void;
  onShot: (index: number) => void;
}

export function Timeline({timing, shots, beat, shot, time, canSeek, onBeat, onShot,inserts=[],onInsert}: Props) {
  const {duration, beats, measured} = timing;
  const rail = useRef<HTMLDivElement>(null);
  const length = Math.max(duration, ...shots.map(shot => shot.endSec), 1);
  const pct = (sec: number) => Math.max(0, Math.min(100, sec / length * 100)) + '%';
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const position = time / length * el.scrollWidth;
    if (position < el.scrollLeft || position > el.scrollLeft + el.clientWidth) {
      el.scrollLeft = Math.max(0, position - el.clientWidth / 3);
    }
  }, [length, time]);

  function track(spans: Span[], label: string, active: number, pick: (index: number) => void, visual = false) {
    return <div className="relative h-10 sm:h-8 rounded bg-slate-950/50" role="group" aria-label={label}>
      {spans.map((span, i) => {
        const text = label + ' ' + (i + 1) + ' · ' + formatSec(span.startSec, 2) + '–' + formatSec(span.endSec, 2) + ' s';
        return <button key={span.id} type="button"
          className={`studio-segment absolute inset-y-0 rounded border border-slate-950/80 text-xs font-medium hover:brightness-125 focus:z-10 ${visual
            ? (active === i ? 'bg-sky-300 text-slate-950' : 'bg-sky-900 text-sky-100')
            : (active === i ? 'bg-emerald-300 text-slate-950' : 'bg-emerald-900 text-emerald-100')}`}
          aria-label={text} title={text} aria-pressed={i === active}
          onClick={() => pick(i)} style={{left: pct(span.startSec), width: pct(span.endSec - span.startSec)}}>
          <span className="block truncate">{visual ? cameras[shots[i].cameraType] ?? shots[i].cameraType : '#' + (i + 1)}</span>
        </button>;
      })}
      {!spans.length && <p className="py-2 px-3 text-xs text-slate-400">Chưa có cảnh độc lập</p>}
    </div>;
  }
  return <section className="studio-panel p-3" aria-label="Dòng thời gian">
    <div className="flex flex-wrap justify-between gap-2 items-center text-xs text-slate-300 mb-1">
      <h3 className="font-semibold text-sm text-white">Dòng thời gian</h3>
      <span>{measured ? 'Mốc thoại từ cue' : 'Mốc ước tính'}{!canSeek && ' · Chưa có bản phù hợp để tua'}</span>
      <span className="font-mono text-emerald-300">{formatSec(time, 2)} s / {formatSec(duration)} s · Khung {frameAt(time)}</span>
    </div>
    <div className="flex gap-2">
      <div className="pt-5 text-xs text-slate-300">
        <div className="h-10 sm:h-8 flex items-center">Thoại</div>
        <div className="h-10 sm:h-8 mt-1 flex items-center">Cảnh</div>
        {!!inserts.length&&<div className="h-10 sm:h-8 mt-1 flex items-center text-violet-300">Minh họa</div>}
      </div>
      <div ref={rail} className="flex-1 overflow-x-auto py-0.5 px-0.5">
        <div className="relative" style={{minWidth: Math.max(440, beats.length * 40, shots.length * 44)}}>
          <div className="flex justify-between text-xs text-slate-400 font-mono h-[18px]">
            {Array.from({length: 6}, (_, i) => <span key={i}>{formatSec(length * i / 5)} s</span>)}
          </div>
          {track(beats, 'Câu', beat, onBeat)}
          <div className="h-1"/>
          {track(shots, 'Cảnh', shot, onShot, true)}
          {!!inserts.length&&<div className="relative h-10 sm:h-8 mt-1 rounded bg-slate-950/50" role="group" aria-label="Minh họa Explainer">
            {inserts.map(s=>{
              const label=pictures[s.clip.visual]+' · '+formatSec(s.startSec,2)+'–'+formatSec(s.endSec,2)+' s';
              return <button type="button" key={s.id} aria-label={label} title={label} onClick={()=>onInsert?.(s.beatIndex)}
                className={'studio-segment absolute inset-y-0 rounded truncate text-xs '+(time>=s.startSec&&time<s.endSec?'bg-violet-300 text-slate-950':'bg-violet-900 text-violet-100')}
                style={{left:pct(s.startSec),width:pct(s.endSec-s.startSec)}}>{pictures[s.clip.visual]}</button>
            })}
          </div>}
          <div aria-hidden className="pointer-events-none absolute top-4 bottom-0 w-[2px] bg-amber-300" style={{left: pct(time)}}/>
        </div>
      </div>
    </div>
  </section>;
}
