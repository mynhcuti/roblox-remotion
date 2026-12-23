// Run with npx.cmd tsx scripts/check-crowd.ts
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {crowdAt, crowdEvents} from '../src/animation/crowd';
import roster from '../src/data/crowd.json';

const events = crowdEvents([
  {beat: {scene:'hook', sfx:'boom'}, startFrame:60, endFrame:120},
  {beat: {scene:'finale', actions:[{at:.5, role:'protagonist', pose:'jump_cheer'}]}, startFrame:120, endFrame:240},
]);
assert.deepEqual(events.map(e=>e.frame),[60,180]);
for(const a of roster) assert(existsSync('public/'+a.glbPath),a.name);
for(const street of [false,true]){
  const seen = new Set<string>();
  const reactions = new Set<string>();
  let min = Infinity;
  let last = new Map<string,number>();
  for(let f=0; f<5400; f++){
    const rows=crowdAt('test',{},f,30,events,f>60&&f<120,street);
    assert(rows.filter(p=>p.speaking).length<=1);
    assert.equal(new Set(rows.map(p=>p.avatar.jobId)).size,rows.length);
    for(const [index,p] of rows.entries()){
      if(Math.abs(p.x)<6||p.pose!=='walk')seen.add(p.avatar.jobId);
      if(p.face==='scared')reactions.add('danger');
      if(p.pose==='jump_cheer')reactions.add('celebrate');
      const prev=last.get(p.avatar.jobId);
      if(prev!==undefined)assert(Math.abs(p.x-prev)<.18);
      for(const q of rows.slice(index+1)) min=Math.min(min,Math.hypot(q.x-p.x,q.z-p.z));
      if(!street)assert(-9.4-p.z>=3.2);
      else assert(p.z<=-13.5||p.x<=-8.3);
    }
    last=new Map(rows.map(p=>[p.avatar.jobId,p.x]));
  }
  assert(min>=3.2);
  assert.equal(seen.size,20);
  assert.equal(reactions.size,2);
  console.log({street,min,seen:seen.size,frames:5400});
}
const actor=crowdAt('test',{},0,30,[])[0].avatar;
assert(!crowdAt('test',{protagonist:{...actor,kind:'imported'}},0,30,[]).some(p=>p.avatar.jobId===actor.jobId));
