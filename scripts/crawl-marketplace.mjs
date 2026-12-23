import fs from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
const taxonomy='tZsUsd2BqGViQrJ9Vs3Wah';
const sourceUrl='https://www.roblox.com/catalog?taxonomy='+taxonomy+'&salesTypeFilter=1';
const out='public/assets/marketplace', cache='admin/.tmp-props/market-'+taxonomy;
fs.mkdirSync(cache,{recursive:true});
async function request(url){
  for(let attempt=0;attempt<6;attempt++){
    let res;
    try {res=await fetch(url,{signal:AbortSignal.timeout(20000)});}
    catch(err){if(attempt===5) throw err;}
    if(res?.ok)return res.json();
    if(res && res.status!==429 && res.status<500)throw Error(res.status+' '+(await res.text()).slice(0,120));
    await wait(Math.max(Number(res?.headers.get('retry-after'))||0,2**attempt*3)*1000);
  }
  throw Error('Retry limit reached');
}
const rows=new Map(),scans=[];
for(let sort=0;sort<=5;sort++){
  let cursor='',pages=0,count=0;
  const seen=new Set();
  do {
    if(seen.has(cursor))throw Error('Repeated cursor');
    seen.add(cursor);
    const params=new URLSearchParams({taxonomy,salesTypeFilter:'1',limit:'120'});
    if(sort)params.set('sortType',sort);
    if(cursor)params.set('cursor',cursor);
    const file=cache+'/'+sort+'-'+pages+'.json';
    let json;
    if(process.argv.includes('--resume') && fs.existsSync(file))json=JSON.parse(fs.readFileSync(file));
    else{
      json=await request('https://catalog.roblox.com/v2/search/items/details?'+params);
      if(!Array.isArray(json.data))throw Error('Missing data');
      fs.writeFileSync(file,JSON.stringify(json));
      await wait(600);
    }
    for(const row of json.data){
      if(!Number.isSafeInteger(row.id)||!['Bundle','Asset'].includes(row.itemType))throw Error('Invalid ID or kind');
      const key=row.itemType+':'+row.id;
      if(!rows.has(key))rows.set(key,{...row,sorts:[]});
      rows.get(key).sorts.push(sort);
    }
    count+=json.data.length;
    pages++;
    cursor=json.nextPageCursor;
    console.log({sort,pages,count,unique:rows.size,more:!!cursor});
  }while(cursor);
  scans.push({sort,pages,count});
}
fs.writeFileSync(cache+'/rows.json',JSON.stringify({sourceUrl,scans,rows:[...rows.values()]}));
const labels={
  'Heads':'Đầu', 'Characters':'Nhân vật', 'Hair':'Tóc', 'Faces':'Khuôn mặt',
  'Emotes':'Emote', 'Gear':'Đạo cụ', 'Animation Bundle':'Gói hoạt ảnh',
  'Head Accessories':'Phụ kiện / Mũ', 'Face Accessories':'Phụ kiện / Mặt',
  'Neck Accessories':'Phụ kiện / Cổ', 'Shoulder Accessories':'Phụ kiện / Vai',
  'Back Accessories':'Phụ kiện / Lưng', 'Front Accessories':'Phụ kiện / Trước ngực',
  'Hand & Arm Accessories':'Phụ kiện / Tay', 'Waist Accessories':'Phụ kiện / Eo',
  'Full Masks':'Phụ kiện / Mặt nạ', 'Eyelashes':'Phụ kiện / Lông mi',
  'Eyebrows':'Phụ kiện / Lông mày', 'Background':'Phông nền',
  'Bodysuit':'Trang phục / Bodysuit', 'Jacket':'Trang phục / Áo khoác',
  'Shirt':'Trang phục / Áo', 'T-Shirt':'Trang phục / Áo thun',
  'Sweater':'Trang phục / Áo len', 'Shorts':'Trang phục / Quần ngắn',
  'Pants':'Trang phục / Quần dài', 'Shoes':'Trang phục / Giày',
  'Dresses & Skirts':'Trang phục / Váy', 'Classic Shirts':'Trang phục / Áo cổ điển',
  'Classic Pants':'Trang phục / Quần cổ điển','Classic T-Shirts':'Trang phục / Áo thun cổ điển',
};
const items=[...rows.values()].map(x=>{
  const id=String(x.id), bundle=x.itemType==='Bundle';
  const taxonomy=x.taxonomy?.map(y=>y.taxonomyName).filter(Boolean)||[];
  const categories=taxonomy.map(v=>labels[v]||v);
  return {id,name:x.name,itemType:x.itemType,assetType:x.assetType,bundleType:x.bundleType,
    kind:x.assetType===61?'Emote':x.bundleType===2?'AnimationBundle':bundle?'Bundle':'Asset',
    categories,taxonomy,creator:x.creatorName,price:x.price,sorts:[...new Set(x.sorts)],
    bundledItems:x.bundledItems?.filter(p=>p.type==='Asset').map(p=>({...p,id:String(p.id)})),
    url:'https://www.roblox.com/'+(bundle?'bundles/':'catalog/')+id,thumbnailUrl:null};
});
const thumbs=cache+'/thumbs.json';
const urls=fs.existsSync(thumbs)?JSON.parse(fs.readFileSync(thumbs)):{};
for(const type of ['Bundle','Asset']){
  const list=items.filter(x=>x.itemType===type&&!urls[type+x.id]);
  const endpoint=type==='Asset'?'assets?assetIds=':'bundles/thumbnails?bundleIds=';
  for(let i=0;i<list.length;i+=100){
    const ids=list.slice(i,i+100).map(x=>x.id);
    const response=await request('https://thumbnails.roblox.com/v1/'+endpoint+ids.join(',')+'&size=420x420&format=Png&isCircular=false');
    for(const row of response.data)if(row.state==='Completed'&&row.imageUrl)urls[type+row.targetId]=row.imageUrl;
    fs.writeFileSync(thumbs,JSON.stringify(urls));
    await wait(400);
  }
}
for(const item of items)item.thumbnailUrl=urls[item.itemType+item.id]||null;
const byCategory={};
for(const x of items)for(const c of x.categories)byCategory[c]=(byCategory[c]||0)+1;
const catalog={generatedAt:new Date().toISOString(),sourceUrl,scans,total:items.length,byCategory,items};
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(out+'/catalog.tmp',JSON.stringify(catalog,null,2));
fs.renameSync(out+'/catalog.tmp',out+'/catalog.json');
console.log({scans,total:items.length,withImages:items.filter(i=>i.thumbnailUrl).length,byCategory});
