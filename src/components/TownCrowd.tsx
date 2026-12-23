import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {crowdAt, type CrowdEvent} from '../animation/crowd';
import type {CastMap} from '../assets/catalog';
import {CastCharacter} from './CastCharacter';

export const TownCrowd: React.FC<{
  seed: string;
  cast: CastMap;
  events: CrowdEvent[];
  quiet?: boolean;
  neighborhood?: boolean;
}> = ({seed, cast, events, quiet, neighborhood}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return (
    <>
      {crowdAt(seed, cast, frame, fps, events, quiet, neighborhood).map((p) => (
        <CastCharacter
          key={p.avatar.jobId}
          roleName={p.avatar.name}
          castRef={{kind: 'imported', ...p.avatar}}
          position={[p.x, neighborhood ? -0.02 : 0.19, p.z]}
          rotation={[0, p.yaw, 0]}
          scale={0.89}
          pose={p.pose}
          prevPose={p.prevPose}
          poseStartFrame={p.poseStartFrame}
          performance={{speaking: p.speaking}}
          phaseOffset={p.phase}
          amplitude={p.pose === 'walk' ? 0.83 : 0.66}
          headYawOffset={p.gaze}
          headPitchOffset={p.pitch}
          faceExpression={p.face}
        />
      ))}
    </>
  );
};
