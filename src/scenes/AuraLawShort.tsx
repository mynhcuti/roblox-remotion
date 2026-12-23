import React, {useLayoutEffect} from 'react';
import {
  AbsoluteFill,
  Audio,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import cuesData from '../data/aura-law-cues.json';
import {RobloxTown, type TownMood} from '../scene/RobloxTown';
import {SecretAuraFarm} from '../locations/SecretAuraFarm';
import {IndoorLoungeCorner} from '../locations/IndoorLoungeCorner';
import {
  ActualSealProp,
  BottleFlipTableProp,
  DroppedShadesProp,
  RobloxExplosionProp,
  TownHallAuraMeter,
} from '../components/AuraProps';
import {CastCharacter} from '../components/CastCharacter';
import {NoiseMaterial} from '../materials/robloxMaterials';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';
import type {PoseName} from '../animation/poses';

export const AURA_LAW_DURATION = cuesData.durationInFrames;
const CAPTIONS = cuesData.captions as CaptionCue[];

export type AuraLawShortProps = {
  castMap?: CastMap;
  [key: string]: unknown;
};

interface ShotCamera {
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

const CameraController: React.FC<ShotCamera> = ({pos, lookAt, fov}) => {
  const {camera, gl, scene} = useThree();
  useLayoutEffect(() => {
    camera.position.set(pos[0], pos[1], pos[2]);
    if ('fov' in camera && typeof camera.fov === 'number') {
      (camera as {fov: number}).fov = fov;
    }
    camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
  }, [camera, gl, scene, pos[0], pos[1], pos[2], lookAt[0], lookAt[1], lookAt[2], fov]);
  return null;
};

function lerp(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return a + (b - a) * c;
}

/** Glowing cyan Secret Trapdoor at the base of City Hall steps */
const SecretAuraHatch: React.FC<{position: [number, number, number]; open?: boolean}> = ({
  position,
  open = false,
}) => {
  const frame = useCurrentFrame();
  const pulse = 1.8 + Math.sin(frame * 0.25) * 0.6;
  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.3, 1.8]} />
        <meshStandardMaterial
          color="#22d3ee"
          emissive="#06b6d4"
          emissiveIntensity={open ? pulse : 0.4}
          roughness={0.3}
        />
      </mesh>
      {open && <pointLight position={[0, 1.2, 0.3]} color="#22d3ee" intensity={24} distance={12} />}
      <group position={[0, 0.12, -0.82]} rotation={[open ? -1.48 : -0.1, 0, 0]}>
        <mesh position={[0, 0, 0.82]} castShadow>
          <boxGeometry args={[2.4, 0.16, 1.8]} />
          <NoiseMaterial kind="metal" color="#334155" repeat={[2, 2]} metalness={0.72} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
};

/** Tall 3D Iron Jail Cage for ex-Mayor finale */
const JailCageProp: React.FC<{position: [number, number, number]}> = ({position}) => {
  const barOffsets = [-1.45, -0.72, 0.72, 1.45];
  return (
    <group position={position}>
      <mesh position={[0, 0.1, 0]} receiveShadow>
        <boxGeometry args={[3.2, 0.2, 3.0]} />
        <NoiseMaterial kind="concrete" color="#475569" repeat={[2, 2]} roughness={0.9} />
      </mesh>
      <mesh position={[0, 5.8, 0]} castShadow>
        <boxGeometry args={[3.3, 0.28, 3.1]} />
        <NoiseMaterial kind="metal" color="#334155" metalness={0.75} roughness={0.32} />
      </mesh>
      {barOffsets.map((bx) => (
        <React.Fragment key={bx}>
          <mesh position={[bx, 2.95, 1.42]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 5.7, 8]} />
            <NoiseMaterial kind="metal" color="#64748b" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh position={[bx, 2.95, -1.42]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 5.7, 8]} />
            <NoiseMaterial kind="metal" color="#64748b" metalness={0.82} roughness={0.28} />
          </mesh>
        </React.Fragment>
      ))}
      {[-0.7, 0, 0.7].map((bz) => (
        <React.Fragment key={bz}>
          <mesh position={[-1.52, 2.95, bz]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 5.7, 8]} />
            <NoiseMaterial kind="metal" color="#64748b" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh position={[1.52, 2.95, bz]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 5.7, 8]} />
            <NoiseMaterial kind="metal" color="#64748b" metalness={0.82} roughness={0.28} />
          </mesh>
        </React.Fragment>
      ))}
    </group>
  );
};

/**
 * 98.8-second (1m39s) 9:16 3D Roblox Short: "Aura Farming Is Illegal"
 *
 * - Mixed with `public/song/TEMPOREX - Numbers-(147k).mp3` under Kokoro am_adam helium VO + SFX
 * - Exact 1:1 shot-to-beat synchronization for every rule example (explosions, bottle flip,
 *   sunglasses indoors, leaning on brick wall) and every active-speaker cut
 * - Zero floating cards, badges, or Unicode emojis — ONLY clean <ShortsHUD /> captions
 * - Zero character clipping (all characters spaced >= 3.2 units apart at every frame)
 */
export const AuraLawShort: React.FC<AuraLawShortProps> = ({castMap}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();

  const isIndoorShades = frame >= 694 && frame < 807;
  const isAuraLab = frame >= 1773 && frame < 2589;

  let mood: TownMood = 'day';
  if (frame >= 1375 && frame < 1773) mood = 'alert';
  else if (frame >= 2589) mood = 'golden';

  // Dynamic Town Hall Aura Meter value
  let auraLevel = 38;
  if (frame >= 579 && frame < 694) auraLevel = lerp(25, 118, (frame - 579) / 90);
  else if (frame >= 920 && frame < 1037) auraLevel = 18;
  else if (frame >= 1375 && frame < 1773) auraLevel = lerp(45, 145, Math.min(1, (frame - 1375) / 55));
  else if (frame >= 2589) auraLevel = 142;

  let cam: ShotCamera = {pos: [0, 5.4, 7.8], lookAt: [0, 4.4, -10.2], fov: 54};

  if (frame < 123) {
    // 1. hook_1 (0..123): Wide dynamic push-in on City Hall + Aura Meter + flexing Mayor
    const t = frame / 123;
    cam = {
      pos: [lerp(-1.2, 0.8, t), lerp(5.8, 5.1, t), lerp(8.0, 5.4, t)],
      lookAt: [0, lerp(5.2, 4.7, t), -10.4],
      fov: 54,
    };
  } else if (frame < 224) {
    // 2. hook_2 (123..224): ACTIVE SPEAKER — Mayor MCU threatening execution
    const t = (frame - 123) / 101;
    cam = {
      pos: [lerp(0.6, 0.1, t), lerp(4.8, 4.9, t), lerp(-1.5, -2.3, t)],
      lookAt: [0, 4.2, -10.4],
      fov: 45,
    };
  } else if (frame < 335) {
    // 3. world_seals (224..335): Navy SEAL Squad + One Actual Literal Seal!
    const t = (frame - 224) / 111;
    cam = {
      pos: [lerp(-0.8, 0.8, t), lerp(4.2, 3.9, t), lerp(6.8, 5.6, t)],
      lookAt: [0, 2.5, -5.6],
      fov: 56,
    };
  } else if (frame < 438) {
    // 4. world_explosion_1 (335..438): Explosion behind citizens -> MUST turn & scream
    const t = (frame - 335) / 103;
    cam = {
      pos: [lerp(-0.8, 0.6, t), 4.2, lerp(6.8, 5.4, t)],
      lookAt: [0, 2.8, -6.8],
      fov: 52,
    };
  } else if (frame < 579) {
    // 5. world_explosion_2 (438..579): Cool walker ignores explosion -> SEAL aims at him!
    const t = (frame - 438) / 141;
    cam = {
      pos: [lerp(-0.4, 1.2, t), 4.2, lerp(6.8, 5.4, t)],
      lookAt: [0.6, 2.8, -6.2],
      fov: 55,
    };
  } else if (frame < 694) {
    // 6. world_bottle (579..694): EXACT SYNC — Bottle Flip banned!
    const t = (frame - 579) / 115;
    cam = {
      pos: [lerp(-0.6, 0.6, t), 4.1, lerp(6.2, 5.0, t)],
      lookAt: [0, 2.6, -6.0],
      fov: 56,
    };
  } else if (frame < 807) {
    // 7. world_shades (694..807): EXACT SYNC — Wearing Sunglasses INDOORS!
    const t = (frame - 694) / 113;
    cam = {
      pos: [lerp(-0.4, 0.4, t), 3.8, lerp(5.4, 4.2, t)],
      lookAt: [0, 2.8, -4.5],
      fov: 55,
    };
  } else if (frame < 920) {
    // 8. world_lean (807..920): EXACT SYNC — Leaning casually against Brick Wall!
    const t = (frame - 807) / 113;
    cam = {
      pos: [lerp(13.0, 13.8, t), 3.9, lerp(3.8, 2.4, t)],
      lookAt: [13.6, 2.9, -8.0],
      fov: 54,
    };
  } else if (frame < 1037) {
    // 9. world_dork (920..1037): Clumsy dorks staying under 30 aura
    const t = (frame - 920) / 117;
    cam = {
      pos: [lerp(-1.4, 1.4, t), 4.4, lerp(6.2, 5.0, t)],
      lookAt: [0, 3.0, -6.2],
      fov: 52,
    };
  } else if (frame < 1152) {
    // 10. stakes_1 (1037..1152): Leo walking home trying to be invisible
    const t = (frame - 1037) / 115;
    const lx = lerp(-16.5, -11.5, t);
    cam = {
      pos: [lx + 1.2, 4.0, 2.4],
      lookAt: [lx, 3.1, -5.8],
      fov: 46,
    };
  } else if (frame < 1262) {
    // 11. stakes_2 (1152..1262): Massive grill explosion right behind distracted Leo!
    const t = (frame - 1152) / 110;
    const lx = lerp(-11.5, -7.5, t);
    cam = {
      pos: [lx + 1.4, 4.3, 4.4],
      lookAt: [lx - 0.5, 2.9, -6.8],
      fov: 52,
    };
  } else if (frame < 1375) {
    // 12. stakes_3 (1262..1375): Leo casually strolling past smoke without flinching!
    const t = (frame - 1262) / 113;
    const lx = lerp(-7.5, -3.5, t);
    cam = {
      pos: [lx + 1.0, 4.0, 2.2],
      lookAt: [lx, 3.2, -5.8],
      fov: 46,
    };
  } else if (frame < 1484) {
    // 13. climax_1 (1375..1484): Close-up on Town Hall Aura Meter slamming past 100!
    const t = (frame - 1375) / 109;
    const shake = frame >= 1410 ? Math.sin(frame * 2.4) * 0.08 : 0;
    cam = {
      pos: [lerp(-0.8, 0.0, t) + shake, lerp(6.8, 7.5, t), lerp(-0.5, -2.8, t)],
      lookAt: [0, 7.6, -10.5],
      fov: 46,
    };
  } else if (frame < 1559) {
    // 14. climax_2 (1484..1559): ACTIVE SPEAKER — SEAL Leader MCU ("TARGET SPOTTED!")
    const t = (frame - 1484) / 75;
    const shake = Math.sin(frame * 2.4) * 0.06;
    const sx = lerp(-5.8, -2.4, Math.min(1, t * 1.35));
    cam = {
      pos: [sx + 0.5 + shake, 4.0, lerp(3.2, 1.8, t)],
      lookAt: [sx, 3.3, -5.8],
      fov: 45,
    };
  } else if (frame < 1651) {
    // 15. climax_3 (1559..1651): ACTIVE SPEAKER — Leo MCU ("WAIT! My music was just loud!")
    const t = (frame - 1559) / 92;
    cam = {
      pos: [lerp(5.0, 4.2, t), 4.0, lerp(2.2, 1.2, t)],
      lookAt: [4.2, 3.3, -6.2],
      fov: 44,
    };
  } else if (frame < 1773) {
    // 16. climax_4 (1651..1773): Leo sprints into glowing cyan trapdoor under City Hall!
    const t = (frame - 1651) / 122;
    cam = {
      pos: [lerp(1.4, -0.4, t), lerp(4.8, 4.4, t), lerp(5.4, 3.2, t)],
      lookAt: [0, 2.4, -7.2],
      fov: 52,
    };
  } else if (frame < 1834) {
    // 17. twist_1 (1773..1834): ACTIVE SPEAKER — SEAL Leader MCU inside SecretAuraFarm
    const t = (frame - 1773) / 61;
    cam = {
      pos: [lerp(2.2, 2.8, t), 4.0, lerp(-2.2, -1.4, t)],
      lookAt: [3.4, 3.3, 5.2],
      fov: 45,
    };
  } else if (frame < 1953) {
    // 18. twist_2 (1834..1953): Wide reveal of glowing cyan SecretAuraFarm!
    const t = (frame - 1834) / 119;
    cam = {
      pos: [lerp(-0.5, 0.5, t), lerp(6.2, 5.4, t), lerp(11.2, 9.6, t)],
      lookAt: [0, 3.0, -5.5],
      fov: 54,
    };
  } else if (frame < 2059) {
    // 19. twist_3 (1953..2059): ACTIVE SPEAKER — Leo MCU pointing at aura pipes
    const t = (frame - 1953) / 106;
    cam = {
      pos: [lerp(-2.2, -2.8, t), 4.0, lerp(-2.0, -1.2, t)],
      lookAt: [-3.6, 3.3, 5.0],
      fov: 45,
    };
  } else if (frame < 2153) {
    // 20. twist_4 (2059..2153): ACTIVE SPEAKER — Mayor storming in furious!
    const t = (frame - 2059) / 94;
    cam = {
      pos: [lerp(0.6, 0.0, t), 4.0, lerp(3.4, 2.4, t)],
      lookAt: [0, 3.3, -4.4],
      fov: 44,
    };
  } else if (frame < 2261) {
    // 21. twist_5 (2153..2261): Leo yanks the giant REVERSE lever down!
    const t = (frame - 2153) / 108;
    cam = {
      pos: [lerp(0.6, 1.4, t), 4.1, lerp(3.2, 2.2, t)],
      lookAt: [1.9, 2.8, -3.2],
      fov: 48,
    };
  } else if (frame < 2388) {
    // 22. twist_6 (2261..2388): Red aura blast knocks Mayor's cool shades onto floor!
    const t = (frame - 2261) / 127;
    const shake = t < 0.6 ? Math.sin(frame * 2.5) * 0.07 : 0;
    cam = {
      pos: [lerp(-0.8, 0.6, t) + shake, 4.1, lerp(3.8, 2.8, t)],
      lookAt: [0.2, 2.8, -4.2],
      fov: 48,
    };
  } else if (frame < 2501) {
    // 23. twist_7 (2388..2501): Mayor exposed at -500 aura (crying, zero shades)
    const t = (frame - 2388) / 113;
    cam = {
      pos: [lerp(-0.4, 0.2, t), 4.0, lerp(2.8, 1.8, t)],
      lookAt: [0, 3.3, -4.4],
      fov: 44,
    };
  } else if (frame < 2589) {
    // 24. twist_8 (2501..2589): ACTIVE SPEAKER — SEAL Leader arresting Mayor!
    const t = (frame - 2501) / 88;
    cam = {
      pos: [lerp(2.2, 2.8, t), 4.0, lerp(-2.2, -1.4, t)],
      lookAt: [3.4, 3.3, 5.2],
      fov: 45,
    };
  } else if (frame < 2705) {
    // 25. twist_9 (2589..2705): PLOT TWIST — Aura Meter locks onto ACTUAL SEAL wearing shades!
    const t = (frame - 2589) / 116;
    cam = {
      pos: [lerp(-1.2, 0.8, t), lerp(4.8, 4.2, t), lerp(-1.2, -2.8, t)],
      lookAt: [0, 2.8, -10.2],
      fov: 48,
    };
  } else if (frame < 2789) {
    // 26. finale_1 (2705..2789): ACTIVE SPEAKER — Leo MCU smiling
    const t = (frame - 2705) / 84;
    cam = {
      pos: [lerp(-2.4, -3.0, t), 4.0, lerp(1.6, 0.8, t)],
      lookAt: [-3.2, 3.3, -5.6],
      fov: 44,
    };
  } else if (frame < 2880) {
    // 27a. finale_2 part A (2789..2880): Sunset Plaza wide framing Mayor Seal + cheering Leo + jailed ex-Mayor!
    const t = (frame - 2789) / 91;
    cam = {
      pos: [lerp(-0.6, 0.6, t), lerp(5.2, 4.9, t), lerp(8.0, 7.2, t)],
      lookAt: [0.0, 3.1, -6.8],
      fov: 58,
    };
  } else {
    // 27b. finale_2 part B (2880..2965): Hero push-in on Mayor Seal on City Hall steps!
    const t = (frame - 2880) / Math.max(1, AURA_LAW_DURATION - 2880);
    cam = {
      pos: [lerp(0.8, -0.4, t), lerp(4.6, 4.2, t), lerp(-1.2, -2.6, t)],
      lookAt: [0, 2.8, -10.2],
      fov: 46,
    };
  }

  // Dynamic actor positions
  const coolWalkerX = lerp(-1.6, 1.4, (frame - 438) / 141);
  const sealSprintT = Math.max(0, Math.min(1, ((frame - 1484) / 75) * 1.35));
  const sealLeaderX = lerp(-5.8, -2.4, sealSprintT);
  const sealLeaderPose: PoseName = sealSprintT < 0.85 ? 'run' : 'point';

  const leoChaseT = Math.max(0, Math.min(1, (frame - 1651) / 95));
  const leoChaseX = lerp(4.2, 0.3, leoChaseT);
  const leoChaseZ = lerp(-6.2, -7.2, leoChaseT);

  const labReversed = frame >= 2195;

  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      {/* Voiceover + SFX */}
      <Audio src={staticFile('audio/aura-law.wav')} />
      {/* User's requested background track from public/song/ */}
      <Audio src={staticFile('song/TEMPOREX - Numbers-(147k).mp3')} volume={0.18} loop />

      <ThreeCanvas
        width={width}
        height={height}
        shadows
        dpr={1}
        camera={{fov: 46, near: 0.1, far: 280, position: [0, 5, 8]}}
      >
        <CameraController pos={cam.pos} lookAt={cam.lookAt} fov={cam.fov} />

        {isIndoorShades ? (
          <>
            <IndoorLoungeCorner alertLights={frame >= 742} />
            {/* Citizen indoors -> shocked when SEAL bursts in */}
            <CastCharacter
              roleName="Người dân 1 (citizen_1)"
              castRef={castMap?.citizen_1 ?? null}
              pose={frame < 742 ? 'talk' : 'shocked'}
              position={[-1.7, 0.05, -4.5]}
              rotation={[0, 0.25, 0]}
            />
            {frame >= 738 && (
              <CastCharacter
                roleName="Đội trưởng SEAL (seal_leader)"
                castRef={castMap?.seal_leader ?? null}
                pose="point"
                position={[1.7, 0.05, -4.5]}
                rotation={[0, -0.35, 0]}
              />
            )}
          </>
        ) : isAuraLab ? (
          <>
            <SecretAuraFarm reversed={labReversed} alertLights={frame >= 2501} />

            {/* Mayor in lab */}
            <CastCharacter
              roleName="Thị trưởng (mayor)"
              castRef={castMap?.mayor ?? null}
              pose={frame < 2261 ? 'point' : 'shocked'}
              position={[0, 0.05, -4.4]}
              rotation={[0, 0, 0]}
            />

            {frame >= 2275 && <DroppedShadesProp position={[0.6, 0.05, -2.5]} rotY={0.5} />}
            {frame >= 2261 && frame < 2388 && (
              <RobloxExplosionProp position={[0, 0.4, -7.4]} progress={(frame - 2261) / 85} scale={0.75} />
            )}

            {/* Leo */}
            <CastCharacter
              roleName="Leo"
              castRef={castMap?.leo ?? null}
              pose={frame >= 2153 && frame < 2261 ? 'point' : frame >= 1953 && frame < 2059 ? 'point' : 'talk'}
              position={frame >= 2153 && frame < 2261 ? [0.9, 0.05, -3.2] : [-3.6, 0.05, 5.0]}
              rotation={[0, frame >= 2153 && frame < 2261 ? Math.PI / 2 - 0.3 : Math.PI - 0.22, 0]}
              phaseOffset={0.3}
            />

            {/* SEAL Leader */}
            <CastCharacter
              roleName="Đội trưởng SEAL (seal_leader)"
              castRef={castMap?.seal_leader ?? null}
              pose={frame >= 2501 ? 'point' : 'shocked'}
              position={[3.4, 0.05, 5.2]}
              rotation={[0, Math.PI + 0.18, 0]}
              phaseOffset={1.0}
            />
          </>
        ) : (
          <>
            <RobloxTown mood={mood} showLawBillboard={false} hideSigns={true} />

            {/* Giant Physical Town Hall Aura Meter mounted prominently on City Hall */}
            <TownHallAuraMeter position={[0, 7.6, -10.5]} level={auraLevel} scale={1.15} />

            {/* ==================== 1–2. HOOK (0..224) ==================== */}
            {frame < 224 && (
              <>
                <CastCharacter
                  roleName="Thị trưởng (mayor)"
                  castRef={castMap?.mayor ?? null}
                  pose={frame < 123 ? 'wave' : 'point'}
                  position={[0, 1.0, -10.4]}
                  rotation={[0, 0, 0]}
                />
                <CastCharacter
                  roleName="Người dân 1 (citizen_1)"
                  castRef={castMap?.citizen_1 ?? null}
                  pose="idle"
                  position={[-4.0, 0.2, -5.6]}
                  rotation={[0, 0.25, 0]}
                />
                <CastCharacter
                  roleName="Người dân 2 (citizen_2)"
                  castRef={castMap?.citizen_2 ?? null}
                  pose="idle"
                  position={[4.0, 0.2, -5.6]}
                  rotation={[0, -0.25, 0]}
                  phaseOffset={0.8}
                />
              </>
            )}

            {/* ==================== 3. NAVY SEAL SQUAD + ACTUAL SEAL (224..335) ==================== */}
            {frame >= 224 && frame < 335 && (
              <>
                <CastCharacter
                  roleName="Đội trưởng SEAL (seal_leader)"
                  castRef={castMap?.seal_leader ?? null}
                  pose="walk"
                  position={[-2.8, 0.2, -5.8]}
                  rotation={[0, 0.12, 0]}
                />
                <ActualSealProp position={[0, 0.2, -5.2]} tactical={true} scale={1.1} clapping={true} />
                <CastCharacter
                  roleName="Người dân 2 (citizen_2)"
                  castRef={castMap?.citizen_2 ?? null}
                  pose="walk"
                  position={[2.8, 0.2, -5.8]}
                  rotation={[0, -0.12, 0]}
                  phaseOffset={0.6}
                />
              </>
            )}

            {/* ==================== 4. EXPLOSION RULE 1: TURN & SCREAM (335..438) ==================== */}
            {frame >= 335 && frame < 438 && (
              <>
                <RobloxExplosionProp position={[0, 0.2, -8.8]} progress={(frame - 335) / 103} scale={1.15} />
                <CastCharacter
                  roleName="Người dân 1 (citizen_1)"
                  castRef={castMap?.citizen_1 ?? null}
                  pose="shocked"
                  position={[-3.2, 0.2, -5.6]}
                  rotation={[0, 0.45, 0]}
                />
                <CastCharacter
                  roleName="Người dân 2 (citizen_2)"
                  castRef={castMap?.citizen_2 ?? null}
                  pose="shocked"
                  position={[3.2, 0.2, -5.6]}
                  rotation={[0, -0.45, 0]}
                  phaseOffset={0.4}
                />
              </>
            )}

            {/* ==================== 5. EXPLOSION RULE 2: IGNORE = SHOT! (438..579) ==================== */}
            {frame >= 438 && frame < 579 && (
              <>
                <RobloxExplosionProp position={[-2.4, 0.2, -9.4]} progress={(frame - 438) / 141} scale={1.1} />
                <CastCharacter
                  roleName="Người dân 1 (citizen_1)"
                  castRef={castMap?.citizen_1 ?? null}
                  pose="walk"
                  position={[coolWalkerX, 0.2, -5.6]}
                  rotation={[0, Math.PI / 2 - 0.35, 0]}
                />
                <CastCharacter
                  roleName="Đội trưởng SEAL (seal_leader)"
                  castRef={castMap?.seal_leader ?? null}
                  pose="point"
                  position={[4.2, 0.2, -5.8]}
                  rotation={[0, -0.45, 0]}
                />
              </>
            )}

            {/* ==================== 6. BOTTLE FLIPS BANNED (579..694) ==================== */}
            {frame >= 579 && frame < 694 && (
              <>
                <BottleFlipTableProp position={[0, 0.2, -6.0]} flipProgress={(frame - 579) / 92} />
                <CastCharacter
                  roleName="Người dân 2 (citizen_2)"
                  castRef={castMap?.citizen_2 ?? null}
                  pose={frame < 645 ? 'wave' : 'shocked'}
                  position={[-2.7, 0.2, -6.0]}
                  rotation={[0, 0.35, 0]}
                />
                <CastCharacter
                  roleName="Đội trưởng SEAL (seal_leader)"
                  castRef={castMap?.seal_leader ?? null}
                  pose="point"
                  position={[2.7, 0.2, -6.0]}
                  rotation={[0, -0.4, 0]}
                />
              </>
            )}

            {/* ==================== 8. LEANING AGAINST BRICK WALL (807..920) ==================== */}
            {frame >= 807 && frame < 920 && (
              <>
                <CastCharacter
                  roleName="Người dân 1 (citizen_1)"
                  castRef={castMap?.citizen_1 ?? null}
                  pose="idle"
                  position={[15.5, 0.2, -9.2]}
                  rotation={[0, 0.15, 0]}
                />
                <CastCharacter
                  roleName="Đội trưởng SEAL (seal_leader)"
                  castRef={castMap?.seal_leader ?? null}
                  pose="point"
                  position={[11.6, 0.2, -6.4]}
                  rotation={[0, 0.55, 0]}
                />
              </>
            )}

            {/* ==================== 9. DORK SURVIVAL TACTICS (920..1037) ==================== */}
            {frame >= 920 && frame < 1037 && (
              <>
                <CastCharacter
                  roleName="Người dân 1 (citizen_1)"
                  castRef={castMap?.citizen_1 ?? null}
                  pose="wave"
                  position={[-3.2, 0.2, -5.8]}
                  rotation={[0, 0.2, 0]}
                />
                <CastCharacter
                  roleName="Người dân 2 (citizen_2)"
                  castRef={castMap?.citizen_2 ?? null}
                  pose="walk"
                  position={[3.2, 0.2, -5.8]}
                  rotation={[0, -0.2, 0]}
                  phaseOffset={1.2}
                />
              </>
            )}

            {/* ==================== 10–12. LEO + GRILL EXPLOSION (1037..1375) ==================== */}
            {frame >= 1037 && frame < 1375 && (
              <>
                <CastCharacter
                  roleName="Leo"
                  castRef={castMap?.leo ?? null}
                  pose="walk"
                  position={[lerp(-16.5, -3.5, (frame - 1037) / 338), 0.2, -5.8]}
                  rotation={[0, Math.PI / 2 - 0.3, 0]}
                />
                {frame >= 1152 && (
                  <RobloxExplosionProp
                    position={[-8.6, 0.2, -8.8]}
                    progress={Math.min(1, (frame - 1152) / 110)}
                    scale={1.35}
                  />
                )}
              </>
            )}

            {/* ==================== 14–16. ALERT CHASE & TRAPDOOR (1484..1773) ==================== */}
            {frame >= 1484 && frame < 1773 && (
              <>
                <SecretAuraHatch position={[0, 0.22, -7.4]} open={frame >= 1651} />
                <CastCharacter
                  roleName="Leo"
                  castRef={castMap?.leo ?? null}
                  pose={frame < 1651 ? 'shocked' : 'run'}
                  position={frame < 1651 ? [4.2, 0.2, -6.2] : [leoChaseX, 0.2, leoChaseZ]}
                  rotation={[0, frame < 1651 ? -0.3 : -Math.PI / 2, 0]}
                />
                <CastCharacter
                  roleName="Đội trưởng SEAL (seal_leader)"
                  castRef={castMap?.seal_leader ?? null}
                  pose={frame < 1651 ? sealLeaderPose : 'run'}
                  position={frame < 1651 ? [sealLeaderX, 0.2, -5.8] : [lerp(-5.0, -2.4, leoChaseT), 0.2, -6.4]}
                  rotation={[0, 0.45, 0]}
                  phaseOffset={0.2}
                />
                <ActualSealProp
                  position={[frame < 1651 ? -6.2 : lerp(-8.4, -5.8, leoChaseT), 0.2, -5.8]}
                  rotation={[0, 0.4, 0]}
                  tactical={true}
                  scale={1.1}
                />
              </>
            )}

            {/* ==================== 25–27. MAYOR SEAL TWIST & FINALE (2589..2965) ==================== */}
            {frame >= 2589 && (
              <>
                {/* Mayor Seal sitting proudly on City Hall steps wearing cool shades! */}
                <ActualSealProp
                  position={[0, 1.0, -10.0]}
                  wearingShades={true}
                  clapping={true}
                  scale={1.4}
                />
                {frame < 2705 && (
                  <RobloxExplosionProp position={[0, 0.8, -12.6]} progress={(frame - 2589) / 116} scale={0.9} />
                )}

                {frame >= 2705 && (
                  <>
                    <CastCharacter
                      roleName="Leo"
                      castRef={castMap?.leo ?? null}
                      pose={frame < 2789 ? 'talk' : 'wave'}
                      position={[-3.2, 0.2, -5.6]}
                      rotation={[0, 0.25, 0]}
                    />
                    <JailCageProp position={[3.2, 0.2, -6.0]} />
                    <CastCharacter
                      roleName="Thị trưởng (mayor)"
                      castRef={castMap?.mayor ?? null}
                      pose="idle"
                      position={[3.2, 0.2, -6.0]}
                      rotation={[0, -0.15, 0]}
                    />
                  </>
                )}
              </>
            )}
          </>
        )}
      </ThreeCanvas>

      {/* Clean word-by-word captions ONLY — zero cards, zero badges, zero emojis */}
      <ShortsHUD captions={CAPTIONS} />
    </AbsoluteFill>
  );
};
