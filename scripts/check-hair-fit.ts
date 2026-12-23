import {strict as assert} from 'node:assert';
import {buildCraftedAvatarGlb,type CraftAttachmentInput} from '../admin/server/glbBuilder';

const objText=['v -0.7 0.5 -0.7','v 0.7 0.5 -0.7','v 0.7 0.5 0.7','v -0.7 0.5 0.7','v 0 -0.5 -0.7','f 1 2 3 4','f 1 5 2'].join('\n');
for(const rigType of ['R6','R15'] as const){
 const build=(overrides:Partial<CraftAttachmentInput>)=>{
  const {glb}=buildCraftedAvatarGlb({rigType,bodyColors:{head:'#ffcc88',torso:'#147494'},attachments:[{
    id:'sample',slot:'hair',name:'Sample',attachBone:'Head',objText,texturesByName:new Map(),...overrides
  }]});
  const {nodes}=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
  const mount=nodes.findIndex((n:any)=>n.name==='Attach_hair_sample');
  const head=nodes.find((n:any)=>n.name==='Head');
  assert(head.mesh!==undefined&&head.children.includes(mount));
  assert(!nodes.some((n:any)=>n.name==='HairRoot'));
  return nodes[mount];
 };
 const generic=build({});
 assert.equal(generic.extras.fitMethod,'geometry');
 const lower=build({objText:objText.replace('v 0 -0.5','v 0 -2.5')});
 assert(lower.translation[1]<generic.translation[1]);
 const manual=build({offset:[.1,.32,-.1],scale:1.2});
 assert(Math.abs(manual.translation[1]-generic.translation[1]-.32)<1e-6);
 assert(Math.abs(manual.scale[0]-generic.scale[0]*1.2)<1e-6);
 const known=build({robloxId:'14815761'});
 assert.equal(known.extras.fitMethod,'catalog');
 assert.deepEqual(known.scale,[1,.92,1]);
 const mounted=build({robloxId:'14815761',hairAttachment:[.2,.4,0]});
 assert.equal(mounted.extras.fitMethod,'attachment');
 assert(Math.abs(mounted.translation[0]+.2)<1e-6);
 console.log(rigType,'OK');
}
