import React from 'react';
import {RobloxSkybox} from '../components/RobloxSkybox';
import {NoiseMaterial} from '../materials/robloxMaterials';

export type BiomeKind = 'dojo' | 'desert' | 'snow' | 'grass';

export interface BiomeArenaSetProps {
  biome: BiomeKind;
}

/**
 * Multi-biome 3D Roblox storytelling arena powered by real Poly Haven CC0 1K PBR textures
 * (albedo + normal + roughness) & painted skyboxes:
 * - 'dojo': Mossy cobblestone courtyard + wooden sliding-door dojo walls + warm lanterns (Brixy Zero_base style)
 * - 'desert': Warm orange canyon terrain + sandstone mesas + blocky desert cacti (Brixy DBZ canyon style)
 * - 'snow': Crisp snowfield + frosted pine ridges + cool mountain sky
 * - 'grass': Open sunlit green meadow + stone path + distant trees
 */
export const BiomeArenaSet: React.FC<BiomeArenaSetProps> = ({biome}) => {
  const isDojo = biome === 'dojo';
  const isDesert = biome === 'desert';
  const isSnow = biome === 'snow';

  const skyMode = isDesert ? 'sunset' : isDojo ? 'sunset' : 'day';
  const ambientColor = isDesert ? '#ffd8b0' : isSnow ? '#dbeafe' : isDojo ? '#ffe7c2' : '#f0fdf4';

  return (
    <group name={`BiomeArenaSet_${biome}`}>
      <RobloxSkybox mode={skyMode} />
      <ambientLight intensity={isDojo ? 0.65 : isSnow ? 0.85 : 0.72} color={ambientColor} />

      {/* Ground plane with real Poly Haven PBR maps */}
      {isDojo && (
        <>
          <mesh position={[0, -0.25, -4]} receiveShadow>
            <boxGeometry args={[68, 0.5, 68]} />
            <NoiseMaterial
              kind="concrete"
              pbrPack="cobblestone"
              color="#d8d5cc"
              repeat={[12, 12]}
              roughness={0.86}
              normalScale={1.15}
            />
          </mesh>
          {/* Raised mossy stone courtyard curbs (like Brixy 0:09 Zero_base.blend!) */}
          {[-5.4, 5.4].map((x) => (
            <mesh key={x} position={[x, 0.22, -4]} castShadow receiveShadow>
              <boxGeometry args={[1.1, 0.44, 24]} />
              <NoiseMaterial
                kind="concrete"
                pbrPack="cobblestone"
                color="#b8baa5"
                repeat={[1, 8]}
                roughness={0.9}
                normalScale={1.1}
              />
            </mesh>
          ))}
          {/* Traditional wooden dojo facade behind */}
          <group position={[0, 0, -13.5]}>
            <mesh position={[0, 3.6, 0]} castShadow receiveShadow>
              <boxGeometry args={[22, 7.2, 1.4]} />
              <NoiseMaterial kind="wood" pbrPack="wood" color="#7c4a2d" repeat={[6, 2]} roughness={0.8} normalScale={0.9} />
            </mesh>
            {/* Shoji paper panels */}
            {[-6, -2, 2, 6].map((sx) => (
              <mesh key={sx} position={[sx, 3.2, 0.75]}>
                <boxGeometry args={[2.8, 4.4, 0.12]} />
                <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={0.45} roughness={0.6} />
              </mesh>
            ))}
            {/* Slanted dark dojo roof */}
            <mesh position={[0, 7.8, 0.4]} castShadow>
              <boxGeometry args={[25, 0.9, 5.2]} />
              <NoiseMaterial kind="roof" color="#1f2937" repeat={[8, 2]} roughness={0.85} />
            </mesh>
            {/* Warm glowing paper lanterns */}
            {[-4.5, 4.5].map((lx) => (
              <group key={lx} position={[lx, 6.2, 2.2]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.42, 0.36, 0.95, 14]} />
                  <meshStandardMaterial color="#fef08a" emissive="#f97316" emissiveIntensity={1.6} />
                </mesh>
                <pointLight position={[0, -0.3, 0.6]} color="#fb923c" intensity={2.2} distance={14} />
              </group>
            ))}
          </group>
        </>
      )}

      {isDesert && (
        <>
          <mesh position={[0, -0.25, -4]} receiveShadow>
            <boxGeometry args={[80, 0.5, 80]} />
            <NoiseMaterial
              kind="concrete"
              pbrPack="desert"
              color="#d97a38"
              repeat={[14, 14]}
              roughness={0.92}
              normalScale={1.0}
            />
          </mesh>
          {/* Canyon mesa cliffs framing left, right & horizon */}
          {[
            {p: [-14, 4.5, -16], s: [12, 9, 10], c: '#b85a27'},
            {p: [15, 6.0, -18], s: [14, 12, 11], c: '#a44c20'},
            {p: [-2, 3.2, -26], s: [18, 6.4, 9], c: '#c4652d'},
            {p: [-9, 1.4, -9], s: [3.2, 2.8, 3.0], c: '#b85a27'},
            {p: [8.5, 1.2, -10], s: [2.8, 2.4, 2.6], c: '#c4652d'},
          ].map((m, i) => (
            <mesh key={i} position={m.p as [number, number, number]} castShadow receiveShadow>
              <boxGeometry args={m.s as [number, number, number]} />
              <NoiseMaterial kind="concrete" pbrPack="desert" color={m.c} repeat={[3, 2]} roughness={0.95} />
            </mesh>
          ))}
          {/* Blocky Roblox desert cacti */}
          {[-5.8, 6.2].map((cx, ci) => (
            <group key={ci} position={[cx, 0, -6.5 - ci * 2.5]}>
              <mesh position={[0, 1.8, 0]} castShadow>
                <boxGeometry args={[0.75, 3.6, 0.75]} />
                <NoiseMaterial kind="foliage" color="#3f7d32" repeat={[1, 3]} roughness={0.85} />
              </mesh>
              <mesh position={[0.7, 2.1, 0]} castShadow>
                <boxGeometry args={[0.7, 0.55, 0.55]} />
                <NoiseMaterial kind="foliage" color="#3f7d32" repeat={[1, 1]} roughness={0.85} />
              </mesh>
              <mesh position={[0.95, 2.65, 0]} castShadow>
                <boxGeometry args={[0.5, 1.1, 0.55]} />
                <NoiseMaterial kind="foliage" color="#3f7d32" repeat={[1, 2]} roughness={0.85} />
              </mesh>
            </group>
          ))}
        </>
      )}

      {isSnow && (
        <>
          <mesh position={[0, -0.25, -4]} receiveShadow>
            <boxGeometry args={[80, 0.5, 80]} />
            <NoiseMaterial
              kind="concrete"
              pbrPack="snow"
              color="#eef6ff"
              repeat={[14, 14]}
              roughness={0.78}
              normalScale={0.95}
            />
          </mesh>
          {/* Snow-capped rocky ridges & pine trees */}
          {[
            [-13, 4.0, -18, 13, 8, 9],
            [13, 5.2, -20, 14, 10.4, 10],
            [0, 3.0, -28, 22, 6, 8],
          ].map(([x, y, z, w, h, d], i) => (
            <group key={i} position={[x, y, z]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[w, h, d]} />
                <NoiseMaterial kind="concrete" pbrPack="concrete" color="#64748b" repeat={[3, 2]} roughness={0.9} />
              </mesh>
              <mesh position={[0, h / 2 + 0.35, 0]} receiveShadow>
                <boxGeometry args={[w + 0.4, 0.7, d + 0.4]} />
                <NoiseMaterial kind="concrete" pbrPack="snow" color="#f8fafc" repeat={[4, 3]} roughness={0.7} />
              </mesh>
            </group>
          ))}
          {[-7.2, -4.5, 5.4, 8.0].map((tx, ti) => (
            <group key={ti} position={[tx, 0, -8.5 - (ti % 2) * 3.5]}>
              <mesh position={[0, 1.1, 0]} castShadow>
                <boxGeometry args={[0.7, 2.2, 0.7]} />
                <NoiseMaterial kind="bark" color="#5c4033" repeat={[1, 2]} roughness={0.9} />
              </mesh>
              <mesh position={[0, 3.0, 0]} castShadow>
                <coneGeometry args={[2.0, 3.2, 6]} />
                <NoiseMaterial kind="foliage" color="#1e4d38" repeat={[2, 2]} roughness={0.85} />
              </mesh>
              <mesh position={[0, 4.6, 0]} castShadow>
                <coneGeometry args={[1.35, 2.3, 6]} />
                <NoiseMaterial kind="concrete" pbrPack="snow" color="#f1f5f9" repeat={[2, 2]} roughness={0.75} />
              </mesh>
            </group>
          ))}
        </>
      )}

      {biome === 'grass' && (
        <>
          <mesh position={[0, -0.25, -4]} receiveShadow>
            <boxGeometry args={[80, 0.5, 80]} />
            <NoiseMaterial kind="grass" color="#52a447" repeat={[18, 18]} roughness={0.9} bumpScale={0.14} />
          </mesh>
          {/* Cobblestone trail through the sunlit meadow */}
          <mesh position={[0, 0.015, -4]} receiveShadow>
            <boxGeometry args={[4.4, 0.04, 42]} />
            <NoiseMaterial
              kind="concrete"
              pbrPack="cobblestone"
              color="#d4d4cc"
              repeat={[2, 16]}
              roughness={0.88}
              normalScale={1.0}
            />
          </mesh>
          {/* Lush Roblox blocky trees flanking meadow */}
          {[-7.5, -5.2, 5.8, 8.2].map((tx, ti) => (
            <group key={ti} position={[tx, 0, -7.5 - (ti % 2) * 4]}>
              <mesh position={[0, 1.8, 0]} castShadow>
                <boxGeometry args={[0.9, 3.6, 0.9]} />
                <NoiseMaterial kind="wood" pbrPack="wood" color="#6b4423" repeat={[1, 2]} roughness={0.88} />
              </mesh>
              <mesh position={[0, 4.5, 0]} castShadow>
                <boxGeometry args={[3.4, 2.8, 3.4]} />
                <NoiseMaterial kind="foliage" color={ti % 2 === 0 ? '#2e8540' : '#3a9b4e'} repeat={[2, 2]} roughness={0.82} />
              </mesh>
            </group>
          ))}
        </>
      )}
    </group>
  );
};
