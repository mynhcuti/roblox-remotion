import fs from 'node:fs';
import * as T from 'three';
const roster=JSON.parse(fs.readFileSync('src/data/crowd.json'));
for(const [i,a] of roster.entries()){
 const b=fs.readFileSync(process.argv[2]?process.argv[2]+'/'+i+'.snug.glb':'public/'+a.glbPath)
 const len=b.readUInt32LE(12),d=JSON.parse(b.toString('utf8',20,20+len))
 const hair=d.nodes.find(n=>/^Attach_(hair|hat)_/.test(n.name))
 if(!hair)continue;
 function attr(idx){
 const a=d.accessors[idx],v=d.bufferViews[a.bufferView],A=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array,5121:Uint8Array})[a.componentType],size=a.type==='VEC3'?3:1
 return new T.BufferAttribute(new A(b.buffer,b.byteOffset+28+len+(v.byteOffset||0)+(a.byteOffset||0),size*a.count),size)
 }
 function mesh(node){
 const p=d.meshes[node.mesh].primitives[0],g=new T.BufferGeometry()
 g.setAttribute('position',attr(p.attributes.POSITION));g.setIndex(attr(p.indices))
 return new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}))
 }
 const h=mesh(d.nodes.find(n=>n.name==='Head')),m=mesh(d.nodes[hair.children[0]])
 m.position.fromArray(hair.translation);if(hair.scale)m.scale.fromArray(hair.scale);if(hair.rotation)m.quaternion.fromArray(hair.rotation);m.updateMatrixWorld()
 const layer=d.nodes.find(n=>n.name==='HairRoot')
 const cap=layer&&mesh(layer)
 const measure=(x,z)=>{
 const ray=new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0))
 const top=Math.max(ray.intersectObject(h)[0].point.y,cap?ray.intersectObject(cap)[0].point.y:-Infinity)
 const hits=ray.intersectObject(m)
 return hits.length?hits.at(-1).point.y-top:NaN
 }
 const gaps=[measure(0,0),...Array.from({length:8},(_,k)=>measure(.36*Math.sin(k*Math.PI/4),.36*Math.cos(k*Math.PI/4)))]
 console.log(i+1,gaps.map(n=>n.toFixed(2)).join(' '))
}
