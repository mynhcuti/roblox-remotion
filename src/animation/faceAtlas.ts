import * as THREE from 'three';

// UV extent of the skin patch and the character drawing on a combined head/hair
// texture. A new exporter can supply the same fields in GLB node extras.
type Rect = [number, number, number, number];
interface Layout {
  patch: Rect;
  drawing: Rect;
  color: string;
  maxY?: number;
}
// Match a layout by geometry and UVs, independently of job, username or scene.
const layouts: Record<string, Layout> = {
  '11934:93185:42600': {patch: [0, 0, 0.5, 0.5], drawing: [0.025, 0.148, 0.45, 0.29], color: '#fff7f4'},
  '8106:94183:10120': {patch: [0, 0, 0.5, 1], drawing: [0.01, 0.13, 0.48, 0.84], color: '#e8e6e2'},
  '11991:92641:1706': {patch: [0, 0.264, 1, 1], drawing: [0.04, 0.248, 0.92, 0.83], color: '#e8b893', maxY: 0.94},
};

export function faceLayout(node: THREE.Object3D) {
  const mesh = node as THREE.Mesh;
  if (!mesh.isMesh) return;
  const uv = mesh.geometry.getAttribute('uv');
  if (!uv) return;
  const key = [uv.count, Math.round(uv.getX(0) * 1e5), Math.round(uv.getY(0) * 1e5)].join(':');
  const supplied = mesh.userData.faceAtlas as Layout | undefined;
  return supplied &&
    Array.isArray(supplied.patch) &&
    Array.isArray(supplied.drawing) &&
    supplied.patch.length === 4 &&
    supplied.drawing.length === 4 &&
    [...supplied.patch, ...supplied.drawing].every(Number.isFinite)
    ? supplied
    : layouts[key];
}

export function bindAtlas(head: THREE.Object3D, texture: THREE.Texture) {
  let found: THREE.Mesh | undefined;
  head.traverse((node) => {
    if (faceLayout(node)) found = node as THREE.Mesh;
  });
  if (!found || Array.isArray(found.material) || !(found.material as THREE.MeshStandardMaterial).map) return;
  const target = found;
  const layout = faceLayout(target)!;
  const original = target.material as THREE.MeshStandardMaterial;
  const material = original.clone();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.faceDrawing = {value: texture};
    shader.uniforms.facePatch = {value: new THREE.Vector4(...layout.patch)};
    shader.uniforms.faceRect = {value: new THREE.Vector4(...layout.drawing)};
    shader.uniforms.skinTint = {value: new THREE.Color(layout.color)};
    shader.uniforms.capHeight = {value: layout.maxY ?? 1e4};
    shader.vertexShader =
      'varying float localY;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalY = position.y;');
    shader.fragmentShader =
      'varying float localY; uniform sampler2D faceDrawing; uniform vec4 facePatch; uniform vec4 faceRect; uniform vec3 skinTint; uniform float capHeight;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        if (localY < capHeight && all(greaterThanEqual(vMapUv,facePatch.xy)) && all(lessThanEqual(vMapUv,facePatch.zw))) {
          vec2 fuv=(vMapUv-faceRect.xy)/faceRect.zw;
          vec4 ink=texture2D(faceDrawing,vec2(fuv.x,1.0-fuv.y));
          diffuseColor.rgb=mix(skinTint,ink.rgb,ink.a);
        }`,
      );
  };
  target.material = material;
  return () => {
    target.material = original;
    material.dispose();
  };
}
