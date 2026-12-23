import React from 'react';
import {NoiseMaterial} from '../materials/robloxMaterials';
import {RobloxSkybox} from '../components/RobloxSkybox';
type V = [number, number, number];
export const Block = ({
  p,
  s,
  c,
  k = 'concrete',
}: {
  p: V;
  s: V;
  c: string;
  k?: 'metal' | 'concrete' | 'wood' | 'brick' | 'studs';
}) => (
  <mesh position={p}>
    <boxGeometry args={s} />
    <NoiseMaterial kind={k} color={c} repeat={[Math.max(1, s[0] / 4), Math.max(1, s[1] / 4)]} />
  </mesh>
);
export const Ring = ({p, flat = false}: {p: V; flat?: boolean}) => (
  <group position={p} rotation={[flat ? Math.PI / 2 : 0, 0, 0]}>
    <mesh>
      <torusGeometry args={[1.08, 0.26, 12, 48]} />
      <meshStandardMaterial color="#ff480a" />
    </mesh>
    {[0, 1, 2, 3].map((i) => (
      <mesh key={i} rotation={[0, 0, (i * Math.PI) / 2 - 0.18]}>
        <torusGeometry args={[1.08, 0.27, 10, 8, 0.36]} />
        <meshStandardMaterial color="#fff6d9" />
      </mesh>
    ))}
  </group>
);
export const FloodedSchool: React.FC<{t: number; water: number; roof: boolean; pool: boolean}> = ({
  t,
  water,
  roof,
  pool,
}) => (
  <>
    <RobloxSkybox mode={pool ? 'day' : 'sunset'} />
    <fog attach="fog" args={[pool ? '#b7eeff' : '#8abbcc', 21, 74]} />
    {Array.from({length: 11}, (_, i) => (
      <group key={i} position={[(i - 5) * 6, 0, -24 - (i % 3) * 4]}>
        <Block
          p={[0, 0, 0]}
          s={[5.8, 10 + (i % 4) * 3, 6]}
          c={['#d78159', '#44728b', '#f4be75'][i % 3]}
          k="brick"
        />
        {[0, 1, 2].map((j) => (
          <Block key={j} p={[0, 2 + j * 2, 3.05]} s={[4, 0.96, 0.12]} c="#233e5e" k="metal" />
        ))}
      </group>
    ))}
    {!roof && !pool && (
      <>
        <Block p={[0, -1, -5]} s={[45, 6, 1]} c="#176270" k="brick" />
        {Array.from({length: 9}, (_, i) => (
          <group key={i} position={[(i - 4) * 5, 0, -5]}>
            <Block p={[0, 5, 0]} s={[0.52, 7, 1]} c="#ffdfab" />
            <Block p={[2.5, 6, 0]} s={[5, 0.19, 0.35]} c="#245573" k="metal" />
            <Block p={[2.5, 2, 0]} s={[5, 0.28, 1.5]} c="#f8b953" k="wood" />
          </group>
        ))}
        <Block p={[0, 9, -4]} s={[46, 2, 5]} c="#f0d9aa" />
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 9, 0, -3.6]}>
            {[-1, 0, 1].map((j) => (
              <group key={j} position={[j * 1.8, 0, 0]}>
                <Block p={[0, 2, 0]} s={[1.74, 7, 1.4]} c={j ? '#225c79' : '#cc6539'} k="metal" />
                {[0, 1, 2].map((n) => (
                  <Block key={n} p={[0, 5 - n * 0.19, 0.72]} s={[1, 0.08, 0.06]} c="#132837" k="metal" />
                ))}
              </group>
            ))}
          </group>
        ))}
      </>
    )}
    {roof && (
      <>
        <Block p={[0, 0, -6]} s={[30, 6, 5]} c="#973c25" k="brick" />
        <Block p={[0, 3, -6]} s={[31, 0.3, 5.5]} c="#ffca83" />
        <Block p={[12, 8, -6]} s={[0.2, 10, 0.2]} c="#e4eeee" k="metal" />
        <Block p={[13.55, 12, -6]} s={[3, 1.8, 0.1]} c="#e83121" />
      </>
    )}
    <mesh position={[0, water, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[140, 140]} />
      <NoiseMaterial
        kind="metal"
        color={pool ? '#23ddec' : '#0083a8'}
        roughness={0.32}
        repeat={[17, 45]}
        bumpScale={0.14}
      />
    </mesh>
    {Array.from({length: 62}, (_, i) => (
      <mesh
        key={i}
        position={[
          ((i * 7.73 + t * (0.6 + (i % 3))) % 32) - 16,
          water + 0.032 + 0.02 * Math.sin(t * 4 + i),
          ((i * 3.47) % 19) - 9,
        ]}
        scale={[1 + (i % 4), 0.04, 0.1]}
      >
        <sphereGeometry args={[0.38, 6, 4]} />
        <meshBasicMaterial color={i % 3 ? '#36b6cd' : '#a8eaf6'} />
      </mesh>
    ))}
  </>
);
