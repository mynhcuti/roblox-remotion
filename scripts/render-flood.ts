import {renderEpisode} from '../admin/server/longformRender';
import episode from '../stories/longform/flood/episode.json';
import type {Episode} from '../admin/shared/longform';
renderEpisode(
  episode as Episode,
  process.argv.includes('--draft'),
  Number(process.argv.find((s) => /^\d+$/.test(s)) ?? 0),
)
  .then(console.log)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
