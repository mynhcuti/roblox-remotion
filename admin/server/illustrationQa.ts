import fs from 'node:fs';
import path from 'node:path';
import {resolveIllustrations, type FrameSpan, type Illustration} from '../../src/animation/illustrations';

export function illustrationQaHtml(beats: FrameSpan[], clips: Illustration[], frames: number) {
  const spans = resolveIllustrations(beats, clips, frames);
  // Concatenate only the illustration layer for the engine's dual-aspect QA.
  let duration = 0;
  const scenes = spans.map(({clip, startFrame, endFrame}) => {
    const start = duration;
    duration += endFrame - startFrame;
    return {start, end: duration, clip};
  });
  const json = JSON.stringify(scenes).replace(/</g, '\\u003c');
  return (
    '<!doctype html><meta charset="utf-8"><body><script type="module">' +
    'import {ExplainerStage} from "/core/runtime/stage.js";import {drawInsert} from "/factory/illustration.js";' +
    'const scenes=' +
    json +
    ';const stage=new ExplainerStage({duration:' +
    duration +
    '/30});' +
    'stage.start(t=>{const f=Math.min(' +
    duration +
    '-1,Math.floor(t*30));const s=scenes.find(x=>f<x.end);' +
    'drawInsert(stage.canvas,s.clip,f-s.start,s.end-s.start,30)});</script>'
  );
}
export function writeIllustrationQa(
  root: string,
  temp: string,
  beats: FrameSpan[],
  clips: Illustration[],
  frames: number,
) {
  fs.writeFileSync(path.join(temp, 'index.html'), illustrationQaHtml(beats, clips, frames));
  const python =
    process.env.EXPLAINER_PYTHON ||
    path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  return ['explainer-video/factory/render.mjs', temp, 'qa', python, String(clips.length)];
}
