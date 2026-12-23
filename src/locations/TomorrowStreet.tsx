import {NoiseMaterial, type SurfaceKind} from '../materials/robloxMaterials';
import {RobloxSkybox} from '../components/RobloxSkybox';

type V = [number, number, number];
export function block(at: V, size: V, color: string, kind: SurfaceKind = 'wood', tilt = 0) {
  return (
    <mesh position={at} rotation={[0, 0, tilt]} castShadow receiveShadow>
      <boxGeometry args={size} />
      <NoiseMaterial
        kind={kind}
        color={color}
        repeat={[Math.max(1, size[0] / 3), Math.max(1, size[1] / 3)]}
        bumpScale={0.09}
      />
    </mesh>
  );
}
export function orb(at: V, r: number, color: string, kind: SurfaceKind = 'studs') {
  return (
    <mesh position={at} castShadow>
      <icosahedronGeometry args={[r, 1]} />
      <NoiseMaterial kind={kind} color={color} />
    </mesh>
  );
}
export const Carton = () => (
  <>
    {block([0, 0.8, 0], [1.9, 1.6, 1.65], '#c48a51')}
    {block([0, 0.81, 0], [0.34, 1.63, 1.68], '#fbd694')}
    {block([0.48, 0.95, 0.84], [0.45, 0.29, 0.02], '#fff7df')}
  </>
);
export const Cake = () => (
  <>
    {block([0, 0, 0], [2, 0.65, 1.7], '#e79665')}
    {block([0, 0.32, 0], [2.1, 0.28, 1.78], '#ffecf3')}
    {[-0.7, 0, 0.7].map((x) => (
      <group key={x}>{orb([x, 0.56, 0], 0.2, '#ff2952')}</group>
    ))}
  </>
);
export const WindowFrame = ({close = 0}) => (
  <>
    {[-1, 1].map((d) => (
      <group key={d}>
        {block([d * 2.55, 3.55, 0], [0.27, 6.3, 0.38], '#ffd374')}
        {block([0, 3.55 + d * 3, 0], [5.55, 0.3, 0.55], '#fff4ce')}
        {block([d * (2.85 - close * 1.28), 3.6, 0.28], [0.65 + close * 2.56, 6.6, 0.22], '#a34a91', 'stucco')}
        {block([d * 2.33, 3.55, 0.08], [0.08, 5.7, 0.11], '#65faff', 'metal')}
      </group>
    ))}
    <pointLight position={[0, 4, 1]} color="#7cffff" intensity={12} />
  </>
);
export const Bedroom = () => (
  <>
    {block([0, -0.16, 0], [32, 0.32, 30], '#b47a66')}
    {block([0, 9, -6], [36, 18, 0.3], '#ad9cd9', 'stucco')}
    {block([0, 0.35, -5.75], [32, 0.7, 0.24], '#ffe6cc')}
    {block([0, 0.025, 0.3], [10, 0.05, 7], '#ec92af', 'stucco')}
    {[-1, 1].map((d) => (
      <group key={d} position={[d * 4.3, 0, -3]}>
        {block([0, 0.72, 0], [3.6, 0.38, 5], '#924838')}
        {block([0, 1.15, 0], [3.6, 0.54, 5], '#fff2e3', 'stucco')}
        {block([0, 1.46, 0.55], [3.68, 0.33, 4], '#6ecfda', 'stucco')}
        {block([0, 1.65, -1.75], [2.5, 0.48, 1.2], '#ffddd9', 'stucco')}
        {block([0, 5, -2.72], [3, 0.15, 0.8], '#fff0df')}
        {[-1, 0, 1].map((i) => (
          <group key={i}>
            {block([i * 0.52, 5.55, -2.67], [0.42, 0.95, 0.45], ['#ef5688', '#ffcb58', '#47cace'][i + 1])}
          </group>
        ))}
      </group>
    ))}
  </>
);
export const House = ({pink = false}) => (
  <>
    {block([0, 4, 0], [11, 8, 8], pink ? '#faabbc' : '#5ebdc8', 'stucco')}
    {block([0, 2.3, 4.12], [2.5, 4.6, 0.32], '#87503d')}
    {orb([0.87, 2.2, 4.32], 0.13, '#ffcb49')}
    {[-1, 1].map((d) => (
      <group key={d}>
        {block([d * 2.94, 9.05, 0], [6.85, 0.5, 9.3], pink ? '#923a61' : '#334876', 'roof', -d * 0.36)}
        {block([d * 3.43, 4.6, 4.11], [2.92, 3.63, 0.24], '#fff4d1')}
        {block([d * 3.43, 4.6, 4.26], [2.57, 3.28, 0.1], '#357198', 'metal')}
        {block([d * 3.43, 4.6, 4.35], [0.13, 3.28, 0.14], '#fff4d1')}
        {block([d * 3.43, 4.6, 4.35], [2.57, 0.13, 0.14], '#fff4d1')}
      </group>
    ))}
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <group key={i}>
        {block([0, 8.19 + i * 0.3, 0], [10.8 - i * 1.65, 0.32, 7.99], pink ? '#faabbc' : '#5ebdc8', 'stucco')}
      </group>
    ))}
    {block([0, 7.87, 0], [11.2, 0.35, 8.5], '#fff2e0')}
  </>
);
export const Tree = () => (
  <>
    {block([0, 2, 0], [0.83, 4, 0.83], '#785034', 'bark')}
    {orb([0, 5, 0], 2.28, '#62b749', 'foliage')}
  </>
);
export const MovingVan = () => (
  <>
    {block([0, 2.4, 0], [6, 3.4, 3.3], '#f6edcd', 'metal')}
    {block([4.1, 2, 0], [2.3, 2.7, 3.3], '#e45838', 'metal')}
    {block([4.1, 2.55, 1.66], [1.68, 1.1, 0.1], '#355272', 'metal')}
    {block([0, 2.35, 1.66], [6, 0.52, 0.1], '#e45838')}
    {[-2, 3.9].map((x) => (
      <group key={x}>
        {orb([x, 0.72, 1.45], 0.83, '#242438')}
        {orb([x, 0.72, 2.15], 0.33, '#bbbcbc')}
      </group>
    ))}
  </>
);
export const Neighborhood = ({sunset = false}) => (
  <>
    <RobloxSkybox mode={sunset ? 'sunset' : 'day'} />
    {block([0, -0.22, 0], [140, 0.4, 100], '#85bc51', 'grass')}
    {block([0, -0.1, 5], [120, 0.2, 10], '#636176', 'asphalt')}
    {block([0, 0.01, 0], [120, 0.035, 3.8], '#efe0cd', 'concrete')}
    {Array.from({length: 12}, (_, i) => (
      <group key={i} position={[i * 8 - 44, 0, -18]}>
        <Tree />
        {block([0, 0.04, 6], [3, 0.06, 0.23], '#fff8e3')}
      </group>
    ))}
  </>
);
