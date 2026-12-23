import {TownCrowd} from '../components/TownCrowd';
import {useLayoutEffect, useState} from 'react';
import {useThree} from '@react-three/fiber';
import {continueRender, delayRender, useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';
import {CastCharacter, type CastCharacterProps} from '../components/CastCharacter';
import {
  Bedroom,
  Cake,
  Carton,
  House,
  MovingVan,
  Neighborhood,
  Tree,
  WindowFrame,
  block,
  orb,
} from '../locations/TomorrowStreet';
import type {UniversalShortProps} from './UniversalShort';

const clamp = (n: number) => Math.max(0, Math.min(1, n));
function Lens({x, y, z, h, slide}: {slide: number; x: number; y: number; z: number; h: number}) {
  const {camera, scene, gl} = useThree();
  const [handle] = useState(() => delayRender('Tomorrow lens'));
  useLayoutEffect(() => {
    camera.position.set(x + slide, h, z);
    camera.lookAt(x, y, 0);
    if ('fov' in camera) camera.fov = 47;
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
  }, [camera, gl, scene, x, y, h, z, slide]);
  useLayoutEffect(() => continueRender(handle), [handle]);
  return null;
}
export function Tomorrow({story, cues, castMap}: UniversalShortProps) {
  const frame = useCurrentFrame(),
    s = frame / 30;
  const shot = story?.shots?.find((a) => s >= a.startSec && s < a.endSec);
  if (!shot) throw Error('Missing Tomorrow shot at ' + s);

  const v2 = story?.slug === 'mimi-window-tomorrow-v2';
  // Keep movement continuous across angle changes within a single action.
  const [id, view] = shot.id.split(':');
  const action = story?.shots?.filter(
    (a) => a.id.split(':')[0] === id && (a.id === 'ball:flash') === (view === 'flash'),
  ) ?? [shot];
  const begin = action[0].startSec;
  const t = (s - begin) / (action[action.length - 1].endSec - begin);
  const q = (s - shot.startSec) / (shot.endSec - shot.startSec);
  const ease = q * q * (3 - 2 * q);
  const is = (...names: string[]) => names.includes(id);
  const speaking = cues?.beatTimings.find((a) => a.startFrame <= frame && a.endFrame > frame)?.speaker;
  const outdoor = v2
    ? shot.location !== 'house_hallway'
    : (s >= 22 && s < 100.6 && !is('really', 'panic', 'resolve', 'oops', 'laugh', 'hide')) || is('reveal');
  const move = is('truck','gone') ? 'truck' : is('return','dust') ? 'return' : null;
  const liftShots = move ? story?.shots?.filter(a => a.id.split(':')[0] === move) : undefined;
  const warm = v2 ? shot.location === 'town_golden' : s >= 79 && s < 95;
  const duo = is('mirror', 'boxes', 'sunset', 'bye', 'memory', 'cake', 'loop');
  const vista = is('truck', 'return', 'gone', 'dust', 'empty', 'reveal');
  const trip = is('trip', 'tripAgain');
  const portal = is('mirror', 'duck', 'loop', 'hello');
  const pull = is('reveal') ? clamp(t * 1.45) : 0;
  const distance = is('reveal')
    ? 19 + 48 * pull
    : vista
      ? 28
      : duo
        ? 21
        : trip || is('rock', 'rope', 'hide')
          ? 16
          : is('calendar')
            ? 7
            : portal
              ? 13
              : 10.6;
  const x = is('duck', 'hello') ? 1.85 : is('reveal') ? 2 * (1 - pull) : 0;
  const y = vista ? 5 : duo || trip ? 3 : is('friend', 'ball', 'cookies', 'photo') ? 2.3 : 3.65;

  // Each insert follows the prop or listener that explains the next line.
  const runX = -4 + 8 * t;
  const cameraAngles: Record<string, number[]> = {
    reaction: [0, 4, 7.9],
    compare: [1.55, 4.25, 10.4],
    date: [0.89, 3.6, 4.4],
    tin: [0, 2.4, 7.6],
    feet: [0.75, 1.15, 7.6],
    bush: [1.65, 2.4, 11],
    pickup: [0, 2.1, 8.3],
    grin: [0, 4, 8.1],
    flash: [0, 1.7, 8],
    van: [0.65, 2.1, 15],
    lift: [0, 6.4, 24],
    lot: [1.9 - ease * 3.8, 2.6, 17],
    nod: [2.25, 4.25, 8.5],
    break: [0, 3.9, 8.2],
    idea: [0, 3.95, 8],
    knot: [2.9, 1.6, 6.8],
    proud: [0, 3.9, 9],
    cake: [1.45, 2.72, 9.2],
    listen: [2.25, 2.75, 9.3],
    eyes: [0, 2.85, 7.3],
    wave: [-2.25, 3.2, 10.8],
    shut: [0, 3.8, 9.7],
    turn: [0, 3.95, 8],
    closer: [-2.3, 4, 10.1],
    flight: [1.8 - 4 * ease, 3.9, 12.5],
    icing: [-2.25, 4.4, 10.6],
  };
  const [cx, cy, cz] = cameraAngles[view] ?? (is('dash') ? [runX, 3, 16 - 3 * t] : [x, y, distance]);
  const slide = v2 ? (ease - 0.5) * (vista ? 3 : 1.15) : 0;
  const actor = (
    huss: boolean,
    px: number,
    pz: number,
    pose: CastCharacterProps['pose'],
    face: CastCharacterProps['faceExpression'],
    yaw = 0,
    py = 0.05,
  ) => {
    const role = huss ? 'secondary' : 'protagonist';
    return (
      <CastCharacter
        roleName={huss ? 'Huss' : 'Mimi'}
        castRef={castMap?.[role] ?? story?.castAssignments?.[role]}
        position={[px, py, pz]}
        rotation={[0, yaw, 0]}
        faceExpression={face}
        pose={pose}
        poseStartFrame={Math.round(begin * 30)}
        headPitchOffset={
          v2 && huss && is('boxes')
            ? 0.32 * Math.sin(Math.PI * 2 * clamp((s - 51.8) / 1.35))
            : v2 && is('ball', 'cookies')
              ? 0.36 * (1 - t)
              : is('friend', 'alone', 'curtain', 'photo')
                ? 0.21
                : 0
        }
        headYawOffset={
          v2 && is('question', 'panic', 'look') ? 0.55 * Math.sin(5 * t - 2.5) : 0.09 * Math.sin(3 * s)
        }
        amplitude={speaking === role ? 1 : 0.78}
      />
    );
  };
  const fall = clamp((t - 0.59) * 4);
  const lift = is('truck', 'return') ? clamp((t - 0.7) * 3.34) : 0;
  const close = is('curtain') ? clamp((t - 0.4) * 2) : 0;
  const icing = (px: number, pz: number) => (
    <group position={[px, 5.5, pz]}>
      {[-1, 0, 1].map((i) => (
        <group key={i}>{orb([i * 0.5, -Math.abs(i) * 0.15, 0.38], 0.43, '#fff4f3')}</group>
      ))}
      {orb([0, 0.45, 0.38], 0.22, '#ee204b')}
    </group>
  );
  const carton = (px: number, pz: number, py = 0.04) => (
    <group position={[px, py, pz]}>
      <Carton />
    </group>
  );
  const u = clamp((s - 116.35) / 0.92);
  return (
    <>
      <Lens
        x={cx}
        slide={slide}
        y={cy}
        h={
          view === 'lift'
            ? 2.2
            : view === 'feet'
              ? 1.2
              : view === 'lot'
                ? 6
                : vista && !view
                  ? 8 + pull * 13
                  : 4.55
        }
        z={cz - (v2 ? ease * Math.min(1.4, cz * 0.1) : t * 0.65)}
      />
      <hemisphereLight intensity={warm ? 1.45 : 1.93} color={warm ? '#ffd2a0' : '#fffaff'} groundColor="#c3b3d8" />
      <directionalLight
        position={[5, 11, 6]}
        color={warm ? '#ffac71' : '#fff4df'}
        intensity={2.1}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      {outdoor ? <Neighborhood sunset={warm} /> : <Bedroom />}
      {outdoor && story?.crowd !== false && liftShots?.length ? (
        <TownCrowd
          neighborhood
          seed={story?.slug ?? 'tomorrow'}
          cast={{...story?.castAssignments, ...castMap}}
          events={[{
            frame: Math.round(30 * (liftShots[0].startSec * .3 + liftShots[liftShots.length - 1].endSec * .7)),
            kind: 'surprise',
          }]}
        />
      ) : null}
      {/* The edges of the same window distinguish tomorrow from today's street. */}
      {v2 && is('truck', 'gone', 'empty', 'trip', 'tripAgain') && !view && (
        <group
          position={[cx + slide * 0.4, cy + ((vista ? 8 : 4.55) - cy) * 0.4 - cz * 0.081 * 3.55, cz * 0.4]}
          scale={[cz * 0.051, cz * 0.081, cz * 0.05]}
        >
          <WindowFrame />
        </group>
      )}
      {outdoor && !vista && (
        <group position={[0, 0, -7]}>
          <House />
        </group>
      )}
      {portal && (
        <>
          <group position={[1.85, 0, 0]}>
            <WindowFrame close={v2 && is('hello') ? 1 - clamp(t * 4) : 0} />
          </group>
          {actor(
            is('hello'),
            1.85,
            -1.65,
            is('duck') ? 'point' : is('hello') ? 'wave' : is('mirror') ? 'hesitate' : 'shocked',
            is('hello') ? 'happy' : 'shocked',
            -0.28,
          )}
          {!is('hello', 'loop') && icing(1.85, -1.65)}
          {duo && actor(false, -2, 1.3, is('loop') ? 'point' : 'shocked', 'shocked', 0.75)}
          {is('loop') && icing(-2, 1.3)}
        </>
      )}
      {is('calendar') &&
        [-1, 1].map((d) => (
          <group key={d} position={[d * 0.91, 3.6, 0]}>
            {block([0, 0, 0], [1.6, 2, 0.16], '#fff8dc')}
            {block([0, 0.85, 0.1], [1.6, 0.36, 0.12], d < 0 ? '#e34e6c' : '#319cad')}
            {block([0.38, -0.16, 0.14], [0.13, 1.19, 0.1], '#342859')}
            {(d < 0 ? [-0.68, -0.15, 0.4] : [0.4]).map((a) => (
              <group key={a}>{block([0, a, 0.14], [0.86, 0.13, 0.1], '#342859')}</group>
            ))}
            {d < 0 && block([-0.38, -0.42, 0.14], [0.13, 0.55, 0.1], '#342859')}
          </group>
        ))}
      {trip && (
        <>
          {actor(
            true,
            -2.6 + 4.3 * clamp(t * 1.37),
            0,
            fall > 0.16 ? 'knocked_down' : 'run',
            fall > 0.16 ? 'shocked' : 'happy',
            1.14,
          )}
          {id === 'trip' && orb([1 + 4 * fall, 0.63, 1], 0.62, '#fc6532')}
          {orb([3.1 + (v2 ? 0.25 * Math.sin(23 * fall) * (1 - fall) : 0), 1, -0.1], 1.6, '#5d9831', 'foliage')}
        </>
      )}
      {vista && !is('reveal') && (
        <>
          {!is('empty') && (
            <group position={[v2 ? 6.5 : 5, 0, -3]}>
              <Tree />
            </group>
          )}
          {is('truck', 'return') && (
            <>
              <group position={[0, 23 * lift * lift, -6]}>
                <House />
                {[-1, 1].map((d) => (
                  <group key={d}>
                    {block([d * 4.8, 4, 4.45], [0.17, 8, 0.15], '#ffb02d', 'metal')}
                    {block([d * 2.4, 10.9, 4.45], [0.16, 7.6, 0.15], '#ffb02d', 'metal', d * 0.69)}
                  </group>
                ))}
                {block([0, 19, 4.45], [0.24, 10.5, 0.21], '#594637', 'metal')}
              </group>
              <group position={[-12 + 10 * clamp(t * 2.3), 0, 3]}>
                <MovingVan />
              </group>
              {carton(4, 1)}
              {carton(4, 1, 1.64)}
            </>
          )}
          {Array.from({length: 14}, (_, i) => (
            <group key={i}>
              {orb(
                [((i % 7) - 3) * (1.1 + t), 0.5 + Math.floor(i / 7) * 2 + t * 2, i % 2],
                2.2 * (lift || 1 - clamp(t * 1.75)) * Number(!is('truck', 'return') || lift > 0),
                '#dcc8ad',
                'concrete',
              )}
            </group>
          ))}
        </>
      )}
      {is('reveal') && (
        <>
          <group position={[-7, 0, -5]}>
            <House pink />
          </group>
          <group position={[7, 0, -5]}>
            <House />
          </group>
          <group position={[14, 0, -2]}>
            <Tree />
          </group>
          {block([10.6, 1.7, -0.65], [7.4, 0.19, 0.2], '#d19c53')}
          {actor(false, -2.3, 1, 'shocked', 'shocked', 0.7)}
          {actor(true, 2.3, 1, 'wave', 'happy', -0.5)}
        </>
      )}
      {is('boxes', 'memory', 'sunset', 'bye', 'cake') && (
        <>
          {actor(
            false,
            -2.25,
            0.5,
            v2 && view === 'wave'
              ? 'wave'
              : is('sunset', 'bye')
                ? 'sit'
                : is('memory')
                  ? 'wave'
                  : is('boxes')
                    ? 'hesitate'
                    : 'shocked',
            is('memory') ? 'happy' : is('cake') ? 'shocked' : 'scared',
            0.57,
          )}
          {actor(
            true,
            2.25,
            -0.1,
            is('sunset', 'bye') ? 'sit' : is('boxes') ? 'count_up' : 'wave',
            is('bye') ? 'focused' : 'happy',
            -0.53,
          )}
          {is('boxes') && (
            <>
              {carton(2.5, 1.7)}
              {carton(0.4, 1.7)}
              {carton(2.5, 1.7, 1.64)}
            </>
          )}
          {is('cake', 'memory') && (
            <group
              position={[1.8 - u * 4, 2.6 + 2.4 * u + 1.5 * Math.sin(u * Math.PI), 2.15 - u * 0.65]}
              rotation={[0, 0, u * 3.14]}
            >
              {u < 1 && <Cake />}
            </group>
          )}
          {is('cake') && u === 1 && icing(-2.25, 0.5)}
        </>
      )}
      {is('rock') && (
        <>
          {actor(true, 0, 0, 'charge_up', 'focused')}
          {orb([0, 1.4 + 5 * clamp(t * 1.8), 2], 1.35, '#838793', 'concrete')}
        </>
      )}
      {!portal && !vista && !trip && !is('calendar', 'boxes', 'memory', 'sunset', 'bye', 'cake', 'rock') && (
        <>
          {actor(
            false,
            is('dash') ? runX : v2 && is('hide') ? -1.8 + 3.6 * t : is('alone') ? 1 - t * 2 : 0,
            is('dash') ? 3 - 2 * t : 0,
            is('dash')
              ? 'run'
              : v2 && is('ball', 'cookies') && t < 0.55
                ? 'hesitate'
                : v2 && is('look', 'question', 'knock')
                  ? 'glance_turn'
                  : v2 && is('resolve') && view === 'idea'
                    ? 'point'
                    : is('rope', 'resolve', 'ball')
                      ? 'point'
                      : is('hide', 'alone')
                        ? 'walk'
                        : is('friend', 'photo')
                          ? 'sit'
                          : is('oops', 'really')
                            ? 'facepalm'
                            : is('panic', 'wonder', 'shock', 'knock') && t < 0.47
                              ? 'shocked'
                              : (v2 ? speaking === 'protagonist' : speaking)
                                ? 'talk'
                                : 'glance_turn',
            view === 'break' || is('question')
              ? 'scared'
              : is('dash', 'look')
                ? 'focused'
                : is('laugh', 'snack', 'rope', 'ball', 'smile')
                  ? 'happy'
                  : is('resolve', 'cookies', 'hide')
                    ? 'focused'
                    : is('really', 'pillow', 'oops')
                      ? 'deadpan'
                      : is('panic', 'alone', 'photo', 'friend', 'curtain')
                        ? 'scared'
                        : 'shocked',
            is('dash') ? 1.15 : is('knock') ? t * 1.25 : v2 && is('smile') ? -0.7 * t : 0,
          )}
          {is('pillow') &&
            block(
              [0, v2 ? 7 - 6.55 * clamp(t * 3) ** 2 : 7 - 6.55 * clamp(t * 1.4), 1.35],
              [2, 0.6, 1.1],
              '#f4c3e5',
              'stucco',
              t * 3,
            )}
          {is('cookies', 'snack') && (
            <group position={[0, 1.2 + 1.25 * (is('snack') ? 1 : t), 1.54]}>
              {block([0, 0, 0], [2.2, 0.62, 1.4], '#ee5868', 'metal')}
              {[-0.65, 0, 0.65].map((a) => (
                <group key={a}>{orb([a, 0.39, 0], 0.34, '#d89148')}</group>
              ))}
            </group>
          )}
          {is('ball') && orb([0, 0.7 + 1.8 * (v2 ? clamp((t - 0.27) * 2.4) : t), 1.65], 0.66, '#fc6532')}
          {is('hide') && (
            <>
              {carton(v2 ? -1.8 + 3.6 * t : 0, 1.7, v2 ? 1.8 + 0.08 * Math.sin(t * 14) : 1.5)}
              {carton(-2.25, 1.3)}
              {carton(2.25, 1.3)}
            </>
          )}
          {is('rope') && (
            <>
              <group position={[3, 0, 0]}>
                <Tree />
              </group>
              {v2 &&
                [0, 1, 2].map((i) => (
                  <group key={i} position={[3, 1.3 + 0.19 * i, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <mesh castShadow>
                      <torusGeometry args={[0.63, 0.096, 10, 40, Math.PI * 2 * clamp(t * 3.8 - i * 0.65)]} />
                      <NoiseMaterial color="#f89927" kind="stucco" />
                    </mesh>
                  </group>
                ))}
              {v2 ? (
                <>
                  <group position={[2.56, 1.48, 0.57]} rotation={[0.3, 0.2, 0.5]}>
                    {[0, 1].map((i) => (
                      <mesh key={i} position={[0, i * 0.14, 0]} rotation={[0, i * 0.8, 0]}>
                        <torusGeometry args={[0.2, 0.09, 8, 24]} />
                        <NoiseMaterial color="#f89927" kind="stucco" />
                      </mesh>
                    ))}
                  </group>
                  {block([2.32, 1.48, -1.35], [0.17, 0.17, 3.7], '#ed9121', 'stucco')}
                  {block([2.42, 1.14, 0.62], [0.15, 0.84, 0.16], '#ed9121', 'stucco', -0.32)}
                </>
              ) : (
                block([2.7, 1.5, -1.55], [0.2, 0.19, 4.2], '#e8a244')
              )}
            </>
          )}
          {is('photo') && (
            <group position={[0, v2 ? 1.5 + t : 2, 1.65]} rotation={[0, 0, v2 ? 0.2 * (1 - t) : 0]}>
              {block([0, 0, 0], [2.3, 1.7, 0.1], '#fff1d7')}
              {block([0, 0.1, 0.07], [2, 1.32, 0.06], '#aadced')}
              <group scale={0.21} position={[0, -0.49, 0.13]}>
                {actor(false, -2, 0, 'wave', 'happy')}
                {actor(true, 2, 0, 'wave', 'happy')}
              </group>
            </group>
          )}
          {is('curtain') && (
            <group position={[0, 0, 1.4]}>
              <WindowFrame close={close} />
            </group>
          )}
        </>
      )}
    </>
  );
}
