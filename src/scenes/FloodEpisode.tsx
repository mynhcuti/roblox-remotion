import React from 'react';
import {Series} from 'remotion';
import type {CastMap} from '../assets/catalog';
import {SurvivalChapter} from './SurvivalChapter';
import episode from '../../stories/longform/flood/episode.json';
import audio1 from '../../public/audio/flood-1-cues.json';
import audio2 from '../../public/audio/flood-2-cues.json';
import audio3 from '../../public/audio/flood-3-cues.json';
import audio4 from '../../public/audio/flood-4-cues.json';
import audio5 from '../../public/audio/flood-5-cues.json';
import audio6 from '../../public/audio/flood-6-cues.json';
import audio7 from '../../public/audio/flood-7-cues.json';
import audio8 from '../../public/audio/flood-8-cues.json';

const tracks = [audio1, audio2, audio3, audio4, audio5, audio6, audio7, audio8];
export const floodFrames = episode.chapters.reduce((sum, c) => sum + c.frames, 0);
export const FloodEpisode: React.FC = () => (
  <Series>
    {episode.chapters.map(({slug, frames}, index) => (
      <Series.Sequence key={slug} name={slug} durationInFrames={frames}>
        <SurvivalChapter slug={slug} castMap={episode.castAssignments as CastMap} cues={tracks[index]} />
      </Series.Sequence>
    ))}
  </Series>
);
