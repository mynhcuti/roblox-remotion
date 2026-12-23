import React from 'react';
import {SurvivalChapter} from './scenes/SurvivalChapter';
import {FloodEpisode,floodFrames} from './scenes/FloodEpisode';
import flood from '../stories/longform/flood/episode.json';
import opening from '../public/audio/flood-1-cues.json';
import type {CastMap} from './assets/catalog';
import {Composition} from 'remotion';
import {AuraLawShort, AURA_LAW_DURATION} from './scenes/AuraLawShort';
import {ExtraWindowShort, EXTRA_WINDOW_DURATION} from './scenes/ExtraWindowShort';
import {
  ExtraWindowOpeningV2,
  EXTRA_WINDOW_OPENING_V2_DURATION,
} from './scenes/ExtraWindowOpeningV2';
import {TimeElevatorShort, TIME_ELEVATOR_DURATION} from './scenes/TimeElevatorShort';
import {UniversalShort, calculateUniversalMetadata} from './scenes/UniversalShort';
import {HussPreviewScene} from './components/HussCharacter';
import {HussWithImportedPreview} from './components/CastCharacter';
import {PartyLawShort, PARTY_LAW_DURATION} from './scenes/PartyLawShort';
import {SmileLawShort, SMILE_LAW_DURATION} from './scenes/SmileLawShort';
import {OneDollarLawShort, ONE_DOLLAR_LAW_DURATION} from './scenes/OneDollarLawShort';
import {
  HussTrainsWithGokuShort,
  HUSS_GOKU_DURATION,
  HUSS_GOKU_DEFAULT_CAST,
} from './scenes/HussTrainsWithGokuShort';
import {
  HussDayInLifeShort,
  HUSS_DAY_DURATION,
  HUSS_DAY_DEFAULT_CAST,
} from './scenes/HussDayInLifeShort';
import {
  KingArthurSwordDraft,
  KING_ARTHUR_DRAFT_DURATION,
} from './scenes/KingArthurSwordDraft';

import {
  NobodyIsAsleepShort,
  NOBODY_ASLEEP_DURATION,
  NOBODY_ASLEEP_DEFAULT_CAST,
} from './scenes/NobodyIsAsleepShort';
import {
  HundredFootstepsShort,
  HUNDRED_FOOTSTEPS_DURATION,
  HUNDRED_FOOTSTEPS_DEFAULT_CAST,
} from './scenes/HundredFootstepsShort';
import {
  SneezeSwapShort,
  SNEEZE_SWAP_DURATION,
  SNEEZE_SWAP_DEFAULT_CAST,
} from './scenes/SneezeSwapShort';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="FloodEpisode" component={FloodEpisode} width={1920} height={1080} fps={30}
        durationInFrames={floodFrames}/>
      <Composition id="SurvivalChapter" component={SurvivalChapter} width={1920} height={1080} fps={30}
        durationInFrames={opening.durationInFrames}
        defaultProps={{slug:'flood-1',castMap:flood.castAssignments as CastMap,cues:opening}}
        calculateMetadata={({props})=>({durationInFrames:props.cues.durationInFrames})}/>
      <Composition
        id="HussPreview"
        component={HussPreviewScene}
        durationInFrames={1}
        fps={30}
        width={1280}
        height={720}
      />
      <Composition
        id="HussWithImportedPreview"
        component={HussWithImportedPreview}
        durationInFrames={30}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{importedAvatar: null}}
      />
      <Composition
        id="UniversalShort"
        component={UniversalShort}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{slug: 'extra-window', castMap: {}}}
        calculateMetadata={calculateUniversalMetadata}
      />
      <Composition
        id="KingArthurSwordDraft"
        component={KingArthurSwordDraft}
        durationInFrames={KING_ARTHUR_DRAFT_DURATION}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="NobodyIsAsleepShort"
        component={NobodyIsAsleepShort}
        durationInFrames={NOBODY_ASLEEP_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: NOBODY_ASLEEP_DEFAULT_CAST}}
      />
      <Composition
        id="HussDayInLifeShort"
        component={HussDayInLifeShort}
        durationInFrames={HUSS_DAY_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: HUSS_DAY_DEFAULT_CAST}}
      />
      <Composition
        id="SneezeSwapShort"
        component={SneezeSwapShort}
        durationInFrames={SNEEZE_SWAP_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: SNEEZE_SWAP_DEFAULT_CAST}}
      />
      <Composition
        id="HundredFootstepsShort"
        component={HundredFootstepsShort}
        durationInFrames={HUNDRED_FOOTSTEPS_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: HUNDRED_FOOTSTEPS_DEFAULT_CAST}}
      />
      <Composition
        id="HussTrainsWithGokuShort"
        component={HussTrainsWithGokuShort}
        durationInFrames={HUSS_GOKU_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: HUSS_GOKU_DEFAULT_CAST}}
      />
      <Composition
        id="ExtraWindowOpeningV2"
        component={ExtraWindowOpeningV2}
        durationInFrames={EXTRA_WINDOW_OPENING_V2_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: {}}}
      />
      <Composition
        id="ExtraWindowShort"
        component={ExtraWindowShort}
        durationInFrames={EXTRA_WINDOW_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: {}}}
      />
      <Composition
        id="TimeElevatorShort"
        component={TimeElevatorShort}
        durationInFrames={TIME_ELEVATOR_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: {}}}
      />
      <Composition
        id="AuraLawShort"
        component={AuraLawShort}
        durationInFrames={AURA_LAW_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: {}}}
      />
      <Composition
        id="PartyLawShort"
        component={PartyLawShort}
        durationInFrames={PARTY_LAW_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: {}}}
      />
      <Composition
        id="OneDollarLawShort"
        component={OneDollarLawShort}
        durationInFrames={ONE_DOLLAR_LAW_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: {}}}
      />
      <Composition
        id="SmileLawShort"
        component={SmileLawShort}
        durationInFrames={SMILE_LAW_DURATION}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{castMap: {}}}
      />
    </>
  );
};
