import {EpisodePacing} from './EpisodePacing';
import {useRef} from 'react';
import {ArrowDown, ArrowUp, AudioLines, GripVertical, Plus, Trash2} from 'lucide-react';
import {directBeat} from '../../../src/animation/acting';
import {useDraggableReorder, useFlipList} from '../hooks/useGsap';
import type {StoryBeat, StoryFile} from '../types';
import {formatSec, type Timing} from '../utils/timing';
import {BeatActions} from './BeatActions';

interface Props {
  story: StoryFile;
  actions: boolean;
  timing: Timing;
  index: number;
  edit: (story: StoryFile) => void;
  select: (index: number) => void;
  audio: () => void;
}

export function ScriptEditor({story, timing, index, edit, select, audio, actions}: Props) {
  const list = useRef<HTMLDivElement>(null);
  const {beats} = story;
  const layoutKey = beats.map(b => b.id).join('|');
  const capture = useFlipList(list, '[data-drag-item]', layoutKey);
  function replace(next: StoryBeat[], selected: number) {
    capture();
    edit({...story, beats: next});
    select(Math.max(0, selected));
  }
  function move(from: number, to: number) {
    const next = [...beats];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    replace(next, to);
  }
  useDraggableReorder(list, beats.length, move, layoutKey);
  function change(beat: StoryBeat, redirect = false) {
    const updated = redirect && !beat.manualActions && actions ? {...beat, actions: directBeat(beat, story.genre)} : beat;
    edit({...story, beats: beats.map((b, i) => i === index ? updated : b)});
  }
  function add() {
    replace([...beats, {id: 'beat_' + crypto.randomUUID(), text: '', speaker: 'narrator', scene: 'world'}], beats.length);
  }
  return <section className="space-y-2">
    {actions && <EpisodePacing story={story} timing={timing} edit={edit} select={select}/>}
    <div className="flex justify-between gap-2 items-center">
      <div><h3 className="font-semibold">{beats.length} câu thoại</h3>
        <p className="text-xs text-slate-400">{timing.measured ? 'Theo cue' : 'Mốc ước tính'} · Chọn câu để sửa</p>
      </div>
      <button className="studio-btn" type="button" onClick={add}><Plus size={16}/>Thêm câu</button>
    </div>
    <div ref={list} className="space-y-1.5">
      {beats.map((beat, i) => {
        const span = timing.beats[i];
        return <div key={beat.id} data-drag-item data-beat={i} data-selected={i === index} className="studio-row">
          <div className="flex gap-1 items-center">
            <span data-drag-handle title="Kéo để đổi thứ tự" className="py-3 -ml-2 px-1 text-slate-400 cursor-grab"><GripVertical size={16}/></span>
            <button className="flex-1 min-w-0 text-left py-2" type="button" onClick={() => select(i)} aria-expanded={i === index}>
              <span className="flex gap-2 items-center">
                <span className="text-emerald-300 font-mono">#{String(i + 1).padStart(2, '0')}</span>
                <span className="font-semibold truncate">{beat.speaker || 'Chưa chọn vai'}</span>
                <span className="text-slate-400 text-xs truncate">{beat.scene}</span>
                {span && <span className="ml-auto shrink-0 text-xs text-slate-300 tabular-nums">
                  {formatSec(span.startSec)}–{formatSec(span.endSec)} s
                </span>}
              </span>
              {index !== i && <span className="block truncate text-slate-300 mt-1">{beat.text || beat.audioClip || 'Im lặng'}</span>}
            </button>
          </div>
          {i === index && <div className="space-y-2 pb-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="studio-field">Người nói
                <input value={beat.speaker} list="story-speakers" onChange={e => change({...beat, speaker: e.target.value}, true)}/>
              </label>
              <label className="studio-field">Đoạn
                <input value={beat.scene} list="story-scenes" onChange={e => change({...beat, scene: e.target.value}, true)}/>
              </label>
            </div>
            <label className="studio-field">
              <span className="sr-only">Nội dung câu {i + 1}</span>
              <textarea rows={2} placeholder="Để trống nếu im lặng" value={beat.text}
                onChange={e => change({...beat, text: e.target.value}, true)}/>
            </label>
            {actions && <BeatActions beat={beat} genre={story.genre} change={change}/>}
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" className="studio-btn mr-auto" onClick={audio}><AudioLines size={16}/>{beat.sfx || 'Âm thanh'}</button>
              <button type="button" className="studio-btn" aria-label="Di chuyển câu lên" disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp size={16}/></button>
              <button type="button" className="studio-btn" aria-label="Di chuyển câu xuống" disabled={i === beats.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={16}/></button>
              <button type="button" className="studio-btn text-rose-300" aria-label={'Xóa câu ' + (i + 1)}
                onClick={() => replace(beats.filter((_, j) => j !== i), Math.min(i, beats.length - 2))}><Trash2 size={16}/></button>
            </div>
          </div>}
        </div>;
      })}
    </div>
    <datalist id="story-speakers">{Array.from(new Set(['narrator', ...beats.map(b => b.speaker),
      ...(story.roles ?? []).map(r => r.id)])).map(id => <option key={id} value={id}/>)}</datalist>
    <datalist id="story-scenes">{['hook', 'world', 'stakes', 'climax', 'twist', 'finale'].map(id => <option key={id} value={id}/>)}</datalist>
  </section>;
}
