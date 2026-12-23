import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import {readFileSync} from 'node:fs';
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const ep = read('stories/longform/flood/episode.json');
const serveUrl = await bundle({entryPoint: 'src/index.ts'});
const browser = await openBrowser('chrome', {chromiumOptions: {gl: 'angle'}});
try {
  for (const [ch, t] of [
    [1, 1],
    [1, 6],
    [2, 68],
    [3, 31],
    [4, 24],
    [5, 40],
    [6, 45],
    [7, 47],
    [7, 65],
    [7, 86],
    [8, 3],
    [8, 52],
  ]) {
    const slug = 'flood-' + ch;
    const opts = {
      serveUrl,
      puppeteerInstance: browser,
      inputProps: {slug, castMap: ep.castAssignments, cues: read('public/audio/' + slug + '-cues.json')},
    };
    const composition = await selectComposition({...opts, id: 'SurvivalChapter'});
    await renderStill({
      ...opts,
      composition,
      frame: t * 30,
      scale: 0.4,
      imageFormat: 'jpeg',
      output: 'out/flood-' + ch + '-' + t + '.jpg',
    });
    console.log(ch, t);
  }
} finally {
  await browser.close({silent: true});
}
