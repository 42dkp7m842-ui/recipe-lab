import {webURL} from './external.mjs';
import {all,write} from './db.mjs';
export const S={data:{},f:{},page:1,portions:1,amounts:{},basis:'portion',scroll:0};
export const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const $=id=>document.getElementById(id),val=id=>$(id)?.value??'',nval=id=>val(id)===''?null:Number(val(id)),ck=id=>!!$(id)?.checked;
export const opt=(a,v)=>a.map(i=>{
  const [k,l]=Array.isArray(i)?i:[i,i];
  return '<option value="'+h(k)+'" '+(String(k)===String(v)?'selected':'')+'>'+h(l)+'</option>'
}).join('');
export const input=(label,id,v='',type='text',attr='')=>'<label>'+h(label)+'<input type="'+type+'" id="'+id+'" value="'+h(v)+'" '+attr+'></label>';
export const check=(l,id,v)=>'<label class="check"><input type="checkbox" id="'+id+'" '+(v?'checked':'')+'>'+h(l)+'</label>';
export const select=(l,id,items,v)=>'<label>'+h(l)+'<select id="'+id+'">'+opt(items,v)+'</select></label>';
export const area=(l,id,v)=>'<label>'+h(l)+'<textarea id="'+id+'">'+h(v)+'</textarea></label>';
export const btn=(l,a,id='',cl='')=>'<button type="button" class="'+cl+'" data-act="'+a+'" data-id="'+h(id)+'">'+h(l)+'</button>';
export const section=(title,content,action='')=>'<section class="section"><div class="between"><h2>'+h(title)+'</h2>'+action+'</div>'+content+'</section>';
export const empty=t=>'<p class="empty">'+h(t)+'</p>';
export const icons={home:'M3 10 12 3l9 7v10h-6v-6H9v6H3z',recipes:'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2z M12 6v15',add:'M12 4v16M4 12h16',plan:'M3 6h18v15H3zM7 3v6m10-6v6M3 11h18',settings:'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-7 0v6',search:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',heart:'M12 20C8 17 2 13 2 8c0-6 8-7 10-2 3-5 10-4 10 2 0 5-6 9-10 12z'};
export const icon=k=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
export const setting=(id,f)=>S.data.settings.find(x=>x.id===id)?.value??f;
export async function refresh(){
  S.data=await all()
}
export async function pref(id,value){
  await write([['settings','put',{id,value}]]);
  await refresh()
}
export function modal(title,body){
  const d=$('dialog');
  d.innerHTML='<div class="between"><h2>'+h(title)+'</h2>'+btn('閉じる','close')+'</div><div class="stack">'+body+'</div>';
  if(!d.open)d.showModal()
}
export function close(){
  $('dialog').close()
}
let timeout;
export function notice(m){
  $('notice').textContent=m;
  clearTimeout(timeout);
  timeout=setTimeout(()=>$('notice').textContent='',4000)
}
// Keep app launch and web fallback separate: a web page cannot reliably detect whether iOS opened another app.
export const chatGPTLink='<a class="btn primary" href="chatgpt://">ChatGPTアプリを開く ↗</a><a class="btn" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Web版を開く</a>';
export async function copy(text,chatGPT=false){
  try{
    await navigator.clipboard.writeText(text);
    if(chatGPT)modal('プロンプトをコピーしました','<p>ChatGPTに貼り付けて送信してください。</p>'+chatGPTLink);
    else notice('コピーしました')
  }catch{
    modal('選択してコピー',area('コピー用テキスト','fallback',text)+(chatGPT?chatGPTLink:''));
    $('fallback').select()
  }
}
export function download(obj,name){
  const b=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}),u=URL.createObjectURL(b),a=document.createElement('a');
  a.href=u;
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(u),5000)
}
export const live=()=>S.data.recipes.filter(r=>!r.deletedAt);
export const current=id=>S.data.recipes.find(r=>r.id===(id??S.id));
export const go=p=>{
  if(location.hash.slice(1)===p)S.draw();else location.hash=p
};
export async function commit(ops){
  await write(ops);
  await refresh();
  S.draw()
}
export const change=(id,fn)=>{
  const e=$(id);
  if(e)e.onchange=()=>Promise.resolve().then(fn).catch(err=>notice(err.message))
};
export const link=(label,path)=>'<a class="btn" href="#'+h(path)+'">'+h(label)+'</a>';
let urls=new Map();
export function art(r,detail=false){
  const pic=S.data.images.find(x=>x.recipeId===r.id);
  let src='./assets/dish.svg';
  const info=r.photoInfo??{},external=webURL(info.url);
  if(pic&&!info.remote){
    if(!urls.has(pic.id))urls.set(pic.id,URL.createObjectURL(pic.blob));
    src=urls.get(pic.id)
  }else if(external)src=external;
  const label=src==='./assets/dish.svg'?(detail?'写真を追加':'写真未登録'):info.kind==='参考写真'?'サイト参考画像':info.kind??'実物写真';
  const pos=(k,def,max)=>Number.isFinite(info[k])?Math.max(0,Math.min(max,info[k])):def;
  const position=pos('x',50,100)+'% '+pos('y',50,100)+'%';
  return '<div class="'+(detail?'detailart':'art')+'"><img referrerpolicy="no-referrer" data-recipe-photo alt="'+h(r.name)+'" loading="lazy" src="'+h(src)+'" style="object-position:'+position+';transform-origin:'+position+';transform:scale('+Math.max(1,pos('zoom',100,250)/100)+')"><small>'+h(label)+'</small></div>'

}
export function clearImages(){
  for(const u of urls.values())URL.revokeObjectURL(u);
  urls.clear()
}
