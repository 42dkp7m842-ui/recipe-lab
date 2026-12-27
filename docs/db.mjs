import {duplicate} from './external.mjs';
import {recipe,today,uid,signature} from './core.mjs';
export const stores=['recipes','foods','images','cookLogs','mealPlans','pantry','shoppingLists','revisions','settings','drafts'];
let db;
const req=q=>new Promise((ok,no)=>{
  q.onsuccess=()=>ok(q.result);
  q.onerror=()=>no(q.error)
});
const done=t=>new Promise((ok,no)=>{
  t.oncomplete=ok;
  t.onabort=()=>no(t.error??Error('保存を中止しました'));
  t.onerror=()=>{}
});
export async function start(seed){
  const q=indexedDB.open('RecipeLab.Local',2);
  q.onupgradeneeded=e=>{
    for(const s of stores)if(!q.result.objectStoreNames.contains(s))q.result.createObjectStore(s,{keyPath:'id'});
    if(e.oldVersion===0)q.transaction.objectStore('recipes').add({...recipe(seed),revision:1})
  };
  db=await req(q);
  db.onversionchange=()=>db.close()
}
// Add a versioned recipe pack once, without overwriting personal recipes or trash.
export async function installRecipePack(id,rows){
  const normalized=rows.map(r=>recipe(r));
  const t=db.transaction(['recipes','settings'],'readwrite'),end=done(t);
  try{
    const settings=t.objectStore('settings'),rs=t.objectStore('recipes');
    if(!await req(settings.get(id))){
      const existing=await req(rs.getAll());
      for(const r of normalized){
        if(existing.some(x=>duplicate(x,r)))continue;
        const added={...r,revision:1};
        rs.add(added);existing.push(added);
      }
      settings.add({id,value:true});
    }
  }catch(e){
    t.abort();
    await end.catch(()=>{});
    throw e
  }
  await end
}
// A later photo pack must not replace a user's image, deleted recipe or recipe edits.
export function recipePhotoUpdates(existing,images,rows){
  const photos=new Map(rows.filter(r=>r.photoInfo?.url).map(r=>[r.id,r.photoInfo]));
  const local=new Set(images.map(x=>x.recipeId));
  return existing.filter(r=>photos.has(r.id)&&!r.deletedAt&&!r.photoInfo&&!local.has(r.id))
    .map(r=>({...r,photoInfo:structuredClone(photos.get(r.id)),revision:(r.revision??0)+1}))
}
export async function installRecipePackPhotos(id,rows){
  const t=db.transaction(['recipes','images','settings'],'readwrite'),end=done(t);
  try{
    const settings=t.objectStore('settings'),rs=t.objectStore('recipes');
    if(!await req(settings.get(id))){
      const [existing,imageRows]=await Promise.all([req(rs.getAll()),req(t.objectStore('images').getAll())]);
      for(const r of recipePhotoUpdates(existing,imageRows,rows))rs.put(r);
      settings.add({id,value:true})
    }
  }catch(e){
    t.abort();
    await end.catch(()=>{});
    throw e
  }
  await end
}
export async function all(){
  const t=db.transaction(stores);
  return Object.fromEntries(await Promise.all(stores.map(async s=>[s,await req(t.objectStore(s).getAll())])))
}
export async function write(ops){
  if(!ops.length)return;
  const t=db.transaction([...new Set(ops.map(o=>o[0]))],'readwrite'),end=done(t);
  try{
    for(const [s,op,v] of ops)t.objectStore(s)[op](v)
  }catch(e){
    t.abort();
    await end.catch(()=>{});
    throw e
  }
  await end
}
export async function saveBatch(rows,extra=[]){
  const t=db.transaction([...new Set(['recipes','revisions',...(rows.some(row=>row.photo||row.clearPhoto)?['images']:[]),...extra.map(x=>x[0])])],'readwrite'),end=done(t);
  try{
    const rs=t.objectStore('recipes'),existing=await req(rs.getAll());
    for(const {r:input,mode='skip',expected,photo,photoChanged,clearPhoto,preservePersonal} of rows){
      let r=structuredClone(input);
      const prev=existing.find(x=>x.id===r.id)??existing.find(x=>duplicate(x,r));
      if(prev&&mode==='skip')continue;
      if(expected!=null&&expected!==(prev?.revision??0))throw Error('別の画面で変更されました。読み込み直してください');
      if(prev&&mode==='copy')r.id=uid();
      const old=prev&&mode==='update'?prev:null;
      if(old){
        r.id=old.id;
        if(preservePersonal){
          for(const key of ['rating','favorite','deletedAt'])if(key in old)r[key]=old[key];
          if(!photo&&!photoChanged)r.photoInfo=old.photoInfo;
          if(r.costBreakdown==null&&old.costBreakdown!=null&&signature(r)===signature(old))r.costBreakdown=old.costBreakdown;
          if(r.costJPY==null&&old.costJPY!=null&&signature(r)===signature(old))r.costJPY=old.costJPY;
        }
        t.objectStore('revisions').add({id:uid(),recipeId:old.id,snapshot:old,createdAt:new Date().toISOString()})
      }
      r.createdAt=old?.createdAt??r.createdAt??today();
      r.updatedAt=new Date().toISOString();
      r.revision=(old?.revision??0)+1;
      rs.put(r);
      if(photo||clearPhoto){
        const images=t.objectStore('images');
        for(const pic of await req(images.getAll()))if(pic.recipeId===r.id)images.delete(pic.id);
        if(photo)images.add({id:uid(),recipeId:r.id,blob:photo})
      }
      const idx=existing.findIndex(x=>x.id===r.id);
      if(idx<0)existing.push(r);else existing[idx]=r
    }
    for(const [s,op,v] of extra)t.objectStore(s)[op](v)
  }catch(e){
    t.abort();
    await end.catch(()=>{});
    throw e
  }
  await end
}
const encode=b=>new Promise((ok,no)=>{
  const f=new FileReader();
  f.onload=()=>ok(f.result);
  f.onerror=no;
  f.readAsDataURL(b)
});
export async function backup(){
  const data=await all();
  data.images=await Promise.all(data.images.map(async({blob,...x})=>({...x,data:await encode(blob)})));
  return {schema:'recipe-lab-backup',version:1,createdAt:new Date().toISOString(),data}
}
const validDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(Date.parse(s));
function validateSetting(x){
  const {id,value:v}=x,err=()=>{
    throw Error('settings.'+id+' の形式が不正です')
  };
  const obj=a=>a!==null&&typeof a==='object'&&!Array.isArray(a),num=a=>typeof a==='number'&&Number.isFinite(a)&&a>=0;
  const enums={theme:['system','light','dark'],layout:['list','photo','compact'],stockMode:['main','all','near']};
  if(Object.hasOwn(enums,id)&&!enums[id].includes(v))err();
  if(['large','reduce','expiryFirst'].includes(id)&&typeof v!=='boolean')err();
  if(['recent','history'].includes(id)&&(!Array.isArray(v)||v.some(s=>typeof s!=='string')))err();
  if(['targets','thresholds'].includes(id)&&(!obj(v)||Object.values(v).some(n=>n!==null&&!num(n))))err();
  if(id==='saved'&&(!Array.isArray(v)||v.some(s=>!obj(s)||typeof s.name!=='string'||!obj(s.f))))err();
  const filters=id==='lastFilter'?[v]:id==='saved'?v.map(s=>s.f):[];
  for(const f of filters)if(!obj(f)||f.sort!=null&&typeof f.sort!=='string'||f.bounds!=null&&(!obj(f.bounds)||Object.values(f.bounds).some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>n!==null&&!num(n)))))err();
  if(id.startsWith('cook:')){
    if(!obj(v)||!obj(v.timers)||!v.snapshot||!num(v.servings)||v.servings===0||!Number.isInteger(v.step))err();
    v.snapshot=recipe(v.snapshot);
    if(v.step<0||v.step>=v.snapshot.steps.length||Object.values(v.timers).some(t=>!obj(t)||!num(t.left)||!num(t.duration)||t.end!=null&&!num(t.end)))err()
  }
}
export async function validateBackup(v){
  if(v?.schema!=='recipe-lab-backup'||v.version!==1)throw Error('未対応のバックアップ形式');
  const d=structuredClone(v.data);
  for(const s of stores){
    if(!Array.isArray(d?.[s]))throw Error(s+' がありません');
    const ids=new Set();
    for(const x of d[s]){
      if(!x||typeof x.id!=='string'||!x.id||ids.has(x.id))throw Error(s+' のIDが不正です');
      ids.add(x.id);
      if(s==='recipes')Object.assign(x,recipe(x));
      if(['revisions','mealPlans','cookLogs'].includes(s)){
        x.snapshot=recipe(x.snapshot);
        if(typeof x.recipeId!=='string'||s!=='revisions'&&(!(x.servings>0)||!Number.isFinite(x.servings)||!validDate(x.localDate??x.date)))throw Error(s+' の記録が不正です')
      }
      if(s==='foods'||s==='pantry'){
        if(typeof x.name!=='string'||!x.name.trim()||x.quantity!=null&&(!Number.isFinite(x.quantity)||x.quantity<0)||x.aliases!=null&&(!Array.isArray(x.aliases)||x.aliases.some(a=>typeof a!=='string')))throw Error(s+' の内容が不正です')
      }
      if(s==='settings')validateSetting(x);
      if(s==='shoppingLists'&&(x.checked!=null&&(!Array.isArray(x.checked)||x.checked.some(k=>typeof k!=='string'))||x.manual!=null&&(!Array.isArray(x.manual)||x.manual.some(i=>!i||typeof i.name!=='string'||typeof i.unit!=='string'))))throw Error('買い物データが不正です');
      if(s==='drafts'&&x.id==='editor'&&(!x.payload||!['json','manual','url'].includes(x.payload.mode)||!Array.isArray(x.payload.r?.ingredients)||!Array.isArray(x.payload.r?.steps)||!x.payload.r.nutrition||!x.payload.r.rating))throw Error('下書きの形式が不正です');
      if(s==='images'){
        if(typeof x.data!=='string'||!/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(x.data))throw Error('画像の形式が不正です');
        const [head,b64]=x.data.split(',');
        x.blob=new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:head.slice(5,-7)});
        const pic=await createImageBitmap(x.blob);
        pic.close();
        delete x.data
      }
    }
  }
  const recipes=new Set(d.recipes.map(r=>r.id));
  for(const x of [...d.images,...d.revisions,...d.mealPlans,...d.cookLogs])if(!recipes.has(x.recipeId))throw Error('参照するレシピIDがありません');
  return d
}
export async function restore(data,replace){
  const t=db.transaction(stores,'readwrite'),end=done(t);
  try{
    for(const s of stores){
      const st=t.objectStore(s);
      if(replace)st.clear();
      const ids=replace?[]:await req(st.getAllKeys());
      const present=new Set(ids);
      for(const x of data[s])if(!present.has(x.id))st.add(x)
    }
  }catch(e){
    t.abort();
    await end.catch(()=>{});
    throw e
  }
  await end
}
