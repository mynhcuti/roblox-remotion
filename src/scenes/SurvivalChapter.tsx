import React, {useLayoutEffect, useState} from 'react';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {AbsoluteFill, Audio, staticFile, useCurrentFrame, delayRender, continueRender} from 'remotion';
import {Block, FloodedSchool, Ring} from '../locations/FloodedSchool';
import {CastCharacter} from '../components/CastCharacter';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';
import * as THREE from 'three';
import {floodStage, ease, type V} from '../animation/floodStage';
type Props = {
  draft?: boolean;
  slug: string;
  castMap: CastMap;
  cues: {
    speechEnvelope?: number[];
    durationInFrames: number;
    captions: CaptionCue[];
    beatTimings: {speaker: string; startFrame: number; endFrame: number}[];
  };
};

const Camera = ({eye, at}: {eye: V; at: V}) => {
  const {gl, scene, camera} = useThree();
  const [handle] = useState(() => delayRender('Flood camera'));
  useLayoutEffect(() => {
    camera.position.set(...eye);
    camera.lookAt(...at);
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
    continueRender(handle);
  }, [eye, at, gl, camera, scene, handle]);
  return null;
};
function Line({from, to}: {from: V; to: V}) {
  const curve = new THREE.LineCurve3(new THREE.Vector3(...from), new THREE.Vector3(...to));
  return (
    <mesh>
      <tubeGeometry args={[curve, 1, 0.056, 6, false]} />
      <meshStandardMaterial color="#ffcc57" />
    </mesh>
  );
}
export const SurvivalChapter: React.FC<Props> = ({slug, castMap, cues, draft}) => {
  const f = useCurrentFrame(),
    t = f / 30,
    ch = Number(slug.split('-').pop());
  const {roof, pool, water, raft, slide, lift, deck, h, m, opening, slip, actors} = floodStage(ch, t);
  const beat = cues.beatTimings.find((b) => f >= b.startFrame && f < b.endFrame);
  const cuts = [
    [0, 3.4, 8, 12, 18, 25, 31, 36, 42, 47, 51, 56],
    [0, 6, 12, 19, 25, 33, 39, 44, 50, 56, 63, 70, 76, 83],
    [0, 5, 10, 14, 19, 25, 29, 34, 39, 45, 50, 58, 63, 71, 78, 84],
    [0, 5, 12, 20, 25, 30, 37, 42, 50, 56, 61, 66, 73, 78, 84],
    [0, 7, 13, 21, 26, 31, 36, 40, 48, 54, 62, 67, 71, 77, 83],
    [0, 4, 9, 16, 23, 30, 38, 43, 49, 56, 62, 69, 75, 81],
    [0, 5, 11, 19, 25, 31, 36, 41, 49, 55, 62, 69, 74, 80, 85],
    [0, 5, 11, 17, 21, 26, 32, 36, 46, 51, 55],
  ][ch - 1];
  const shot = cuts.filter((v) => v <= t).length - 1,
    age = t - cuts[shot];
  const subject = cues.beatTimings.find((b) => b.endFrame > cuts[shot] * 30 + 10)?.speaker ?? '';
  const focus = actors[subject];
  const wide =
    (ch === 4 && t > 74) || !focus || shot % 5 === 2 || (ch === 1 && shot === 0) || (ch === 7 && shot >= 11);
  const tx = wide ? (roof ? 0 : ch === 4 ? 2 + slide * 0.5 : slide) : focus[0],
    ty = wide ? (roof ? 3.45 : deck + 2.3) : focus[1] + 3.55,
    tz = wide ? (roof ? -3 : 0) : focus[2];
  const eye: V = [
    tx + (shot % 2 ? 1 : -1) * (wide ? 3 : 1.8) + 0.17 * age,
    ty + (wide ? 3.1 : 0.72) + 0.29 * Math.cos(t * 0.7),
    tz + (wide ? (roof ? 16 : ch === 4 ? 16 : 12) : 6.9) - age * 0.12,
  ];
  const target: V = [tx, ty, tz];
  if (ch === 7 && t >= 40 && t < 49) {
    eye.splice(0, 3, -3, 15, 16);
    target.splice(0, 3, -2, 2, -3);
  }
  if (ch === 7 && t >= 79) {
    eye.splice(0, 3, -6, 6 + age * 0.3, 14);
    target.splice(0, 3, -3, 3, -3);
  }
  if (pool && t >= 55) {
    eye.splice(0, 3, -6, 3.8, 9);
    target.splice(0, 3, -0.5, 1.7, 0);
  }
  if (opening) {
    if (shot === 0) {
      eye.splice(0, 3, 1.2 - 0.6 * t, 3.5 + t * 0.64, 8.3 + t * 1.3);
      target.splice(0, 3, 0, 2.65, 0);
    } else if (shot === 3) {
      eye.splice(0, 3, -0.1, 6.3, 6.6 - age * 0.24);
      target.splice(0, 3, -2.2, 3.6, 0);
    } else if (shot === 4 || shot === 8) {
      eye.splice(0, 3, 7 - age * 0.8, 8, 14 - age * 0.32);
      target.splice(0, 3, 0, 0.4, 0);
    } else if (shot === 5 || shot === 7) {
      eye.splice(0, 3, 4.2 + age * 0.22, 4.8, 6);
      target.splice(0, 3, 7, 4.6, -1);
    } else if (shot === 10) {
      eye.splice(0, 3, -0.5, 1.4 + age * 0.6, 7);
      target.splice(0, 3, h[0], 0.15 + age * 0.66, 0);
    } else if (shot === 11) {
      eye.splice(0, 3, -1.2, 4.6, 5.6 - age * 0.36);
      target.splice(0, 3, h[0], 4, 0);
    }
  }
  const toss = ch === 5 ? ease((t - 36) / 3) : ease((t - 75) / 4);
  const ring: V =
    ch === 5
      ? [
          0.2 - 1.6 * toss - 7 * ease((t - 39) / 10),
          5 * (1 - toss) + water * toss + 0.35 + 2 * Math.sin(toss * Math.PI),
          -3 + 6 * toss,
        ]
      : ch === 6
        ? [1 - 9 * toss, 5 * (1 - toss) + water * toss + 0.35 + 2 * Math.sin(toss * Math.PI), -3 + 6 * toss]
        : roof
          ? [
              -8 + 4 * ease((t - 40) / 14),
              water + 0.36 + h[1] + 1.74 * ease((t - 54) / 5),
              3 - 1.48 * ease((t - 54) / 5) + h[2],
            ]
          : [m[0] - 0.5, deck + 2, 1.45];
  if (opening) {
    const pass = ease((t - 0.15) / 1.4);
    ring[0] = -1.15 + 2.75 * pass;
    ring[1] = 2.15 + Math.sin(pass * Math.PI) * 0.65 + 0.04 * Math.sin(t * 2);
  }
  return (
    <AbsoluteFill>
      <Audio src={staticFile('audio/' + slug + '.wav')} />
      <ThreeCanvas
        width={1920}
        height={1080}
        dpr={1}
        camera={{fov: 43, near: 0.1, far: 240}}
        gl={{antialias: true}}
      >
        <Camera eye={eye} at={target} />
        <hemisphereLight args={['#e9faff', '#b4d5fe', 1.7]} />
        <directionalLight position={[-6, 9, 6]} intensity={2.05} color="#ffe7bd" />
        <directionalLight position={[2, 6, -7]} intensity={3.1} color="#ffb45d" />
        <FloodedSchool t={t} water={water} roof={roof} pool={pool} />
        {opening && (
          <>
            <group position={[-5.2, 7.7 - 1.7 * slip, -1.1 + 1.1 * slip]} rotation={[0, 0, 0.3 * slip]}>
              <Block p={[0, 0, 0]} s={[3.4, 0.14, 0.16]} c="#8e5d25" k="metal" />
              {Array.from({length: 9}, (_, i) => (
                <Block
                  key={i}
                  p={[-1.2 + i * 0.28, -3.3, (i % 2) * 0.12]}
                  s={[0.32, 6.6, 0.12]}
                  c={i % 2 ? '#12658a' : '#154570'}
                />
              ))}
            </group>
            {Array.from({length: 5}, (_, i) => (
              <group
                key={i}
                position={[
                  -10 + ((t * (0.85 + i * 0.11) + i * 3) % 21),
                  water + 0.07 + 0.045 * Math.sin(t * 3 + i),
                  3.6 + i * 0.8,
                ]}
                rotation={[0.02, t * 0.56 + i, 0.02]}
              >
                <Block
                  p={[0, 0, 0]}
                  s={[1.3, 0.11, 0.82]}
                  c={['#ffe1ae', '#ba3932', '#f6ebc5', '#f2a51b', '#84aebb'][i]}
                  k="wood"
                />
              </group>
            ))}
          </>
        )}
        {pool && (
          <>
            <Block p={[-2, -0.88, 1.9]} s={[3, 0.26, 1.1]} c="#7ececd" />
            {[-5, 5].map((x) => (
              <Block key={x} p={[x, -0.4, 0]} s={[0.12, 0.16, 22]} c="#fff2bd" />
            ))}
          </>
        )}
        {raft && (
          <group position={[slide + (ch === 4 ? 2 : 0), deck - 0.16, 0]}>
            {[-1.5, -0.5, 0.5, 1.5].map((z, i) => (
              <Block
                key={i}
                p={[0, 0, z]}
                s={[ch === 4 ? 12 : 9, 0.3, 0.97]}
                c={i % 2 ? '#ffc145' : '#e24520'}
                k="studs"
              />
            ))}
            {[-3, 3].map((x) => (
              <Block key={x} p={[x, 0.15, 0]} s={[0.13, 0.08, 4]} c="#663828" k="wood" />
            ))}
          </group>
        )}
        {(!raft || (ch === 4 && t >= 74)) &&
          !roof &&
          Object.entries(actors).map(
            ([k, v]) =>
              (!raft || k === 'huss') && (
                <group key={k} position={pool && k === 'huss' ? [-2, 0, 0] : v}>
                  <Block p={[0, -0.16, 0]} s={[4, 0.32, 3]} c={pool ? '#faf5e5' : '#e39945'} k="wood" />
                  {[-1.6, 1.6].map((x) => (
                    <Block key={x} p={[x, -2, 0]} s={[0.19, 4, 0.24]} c="#25455d" k="metal" />
                  ))}
                </group>
              ),
          )}
        {roof && lift < 1 && <Block p={[-4, -0.25, -1]} s={[4, 0.5, 5]} c="#b75a34" k="brick" />}
        {!pool && ch !== 8 && (ch !== 6 || t >= 45) && (
          <Ring
            p={ring}
            flat={roof && !((ch === 6 && t < 76) || (ch === 5 && t < 36) || (ch === 7 && t > 56))}
          />
        )}
        {((ch === 6 && t > 57) || ch === 7) && (
          <Line
            from={[ring[0] - 1, ring[1], ring[2]]}
            to={[ch === 7 ? actors.ethan[0] : 4.3, 5.4, ch === 7 ? -6.7 : -3.5]}
          />
        )}
        {Object.entries(actors).map(([name, pos], i) => {
          const speaking = beat?.speaker === name,
            scared = name === 'huss' && ((ch >= 4 && ch < 8) || (opening && t > 45));
          return (
            <CastCharacter
              key={name}
              roleName={name}
              castRef={castMap[name]}
              position={pos}
              performance={{speaking, speechLevel: speaking ? (cues.speechEnvelope?.[f] ?? 0) : 0}}
              rotation={[0, (i === 0 ? 0.48 : -0.45) + Math.sin(t * 0.8 + i) * 0.09, 0]}
              phaseOffset={i * 0.36}
              pose={
                opening && i === 0 && t < 1.5
                  ? 'hold_two_hands'
                  : opening && i === 0 && t > 50
                    ? 'shocked'
                    : opening && i === 2
                      ? 'wave'
                      : opening && i === 1 && t > 41
                        ? 'point'
                        : name === 'ethan' && ch === 7 && t > 37 && t < 46
                          ? 'run'
                          : speaking
                            ? 'talk'
                            : ch === 7 && t > 52
                              ? 'hold_two_hands'
                              : scared
                                ? 'hesitate'
                                : i === 1 && !roof
                                  ? 'hold_two_hands'
                                  : shot % 3 === 1
                                    ? 'glance_turn'
                                    : 'idle'
              }
              faceExpression={
                ch === 8 && (!pool || name !== 'huss' || t > 55)
                  ? 'happy'
                  : scared
                    ? 'scared'
                    : speaking && shot % 3 === 0
                      ? 'shocked'
                      : 'focused'
              }
              headYawOffset={0.14 * Math.sin(t * 1.3 + i)}
              headPitchOffset={0.075 * Math.cos(t * 2 + i)}
            />
          );
        })}
      </ThreeCanvas>
      {!draft && <ShortsHUD captions={cues.captions} style="tense" topPercent={82} />}
    </AbsoluteFill>
  );
};
