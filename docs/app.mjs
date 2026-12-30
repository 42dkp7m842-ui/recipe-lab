import {S,$,val,h,go,refresh,notice,close,section,icon,btn,setting,pref,current,live} from './ui.mjs';
import {search,recipeGenre} from './core.mjs';
import {start,installRecipePack,installRecipePackPhotos} from './db.mjs';
import {home,listing,bindList,remember,listAction} from './collection.mjs';
import {detail,cooking,bindDetail,tick,releaseLock,detailAction} from './detail.mjs';
import {editor,bindEditor,editAction,flushDraft} from './editor.mjs';
import {planner,bindPlanner,planAction} from './planner.mjs';
import {settings,bindManage,manageAction,appearance} from './manage.mjs';
const tabs={home:'ホーム',recipes:'レシピ',add:'登録',plan:'献立',settings:'設定'};
let route='',reg,updateRequested=false;
const date=new Intl.DateTimeFormat('ja-JP',{month:'long',day:'numeric',weekday:'short'});
function draw(){
  const [page,encoded]=location.hash.slice(1).split('/');
  route=page||'home';
  const id=encoded?decodeURIComponent(encoded):null;
  if(id&&id!==S.id){
    S.portions=current(id)?.servings??1;
    S.amounts={};
    S.ticked=new Set();
    S.basis='portion'
  }
  S.id=id;
  appearance();
  const tab=['detail','cook'].includes(route)?'recipes':route;
  document.querySelector('nav').innerHTML=Object.entries(tabs).map(([k,l])=>'<a href="#'+k+'" '+(tab===k?'aria-current="page"':'')+'>'+icon(k)+l+'</a>').join('');
  $('app').oninput=null;
  const content=({home,recipes:listing,add:editor,plan:planner,settings,detail:()=>current()?detail():'レシピが見つかりません',cook:()=>current()?cooking():'レシピが見つかりません'})[route]??home;
  $('app').innerHTML='<header class="mast"><b>Recipe Lab</b><span>'+date.format(new Date())+'</span></header>'+(reg?.waiting?'<div class="panel">'+btn('新しいバージョンを適用','update')+'</div>':'')+ (route==='detail'&&innerWidth>=1024?'<div class="split"><div class="panel"><h2>レシピ一覧</h2>'
    +search(live(),S.f,S.data.foods,S.data.cookLogs).filter(r=>!S.f.group||recipeGenre(r)===S.f.group).slice(0,S.page*24).map(r=>'<p class="line"><a href="#detail/'+encodeURIComponent(r.id)+'">'+h(r.name)+'</a></p>').join('')+'</div><div>'
    +content()+'</div></div>':content());
  if(route==='recipes')bindList();
  if(route==='detail')bindDetail();
  if(route==='cook')tick();
  if(route==='add')bindEditor();
  if(route==='plan')bindPlanner();
  if(route==='settings')bindManage();
  if($('home-search'))$('home-search').onsubmit=async e=>{
    e.preventDefault();
    S.f={q:val('hq')};
    S.page=1;
    await remember();
    go('recipes')
  }
}
document.addEventListener('error',event=>{
  const img=event.target;if(img?.matches?.('img[data-recipe-photo]')&&!img.src.endsWith('/assets/dish.svg')){
    img.src='./assets/dish.svg';img.style.transform='none';img.nextElementSibling.textContent='写真を表示できません・詳細で変更'
  }
},true);
S.draw=draw;
let busy=false;
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');
  if(!b||busy)return;
  busy=true;
  try{
    const a=b.dataset.act,id=b.dataset.id;
    if(a==='close')close();else if(a==='update'){
      if(confirm('下書きを保存して更新しますか？')){
        if(route==='add')await flushDraft();
        updateRequested=true;
        reg.waiting?.postMessage('activate')
      }
    }else for(const handler of [listAction,editAction,planAction,detailAction,manageAction])if(await handler(a,id))break
  }catch(e){
    notice(e.name==='QuotaExceededError'?'容量不足のため保存できませんでした':e.message)
  }finally{
    busy=false
  }
});
window.addEventListener('hashchange',async()=>{
  if(route==='recipes')S.scroll=scrollY;
  if(route==='add')await flushDraft();
  if(route==='cook')await releaseLock();
  if($('dialog').open)close();
  draw();
  if(route==='detail'&&current())await pref('recent',[S.id,...setting('recent',[]).filter(id=>id!==S.id)].slice(0,8));
  window.scrollTo(0,route==='recipes'?S.scroll:0)
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&route==='add')flushDraft().catch(e=>notice(e.message));
  if(!document.hidden)tick()
});
try{
  await start((await (await fetch('./assets/seed.json')).json()).recipes[0]);
  let packError;
  try{
    const packResponse=await fetch('./assets/onigiri-pack-20261228.json');
    if(!packResponse.ok)throw Error('おにぎりレシピの取得に失敗しました');
    const rows=(await packResponse.json()).recipes;
    await installRecipePack('recipePack:onigiri:20261228',rows);
    await installRecipePackPhotos('recipePackPhotos:onigiri:20261228',rows);
  }catch(e){packError=e}
  // Install the independent specialist-shop collection once, preserving existing recipes.
  try{
    const response=await fetch('./assets/shop-onigiri-pack-20261228.json');
    if(!response.ok)throw Error('専門店風おにぎりレシピの取得に失敗しました');
    const rows=(await response.json()).recipes;
    await installRecipePack('recipePack:shop-onigiri:20261228',rows);
  }catch(e){packError=e}
  try{
    const response=await fetch('./assets/meal-pack-20261230.json');
    if(!response.ok)throw Error('レシピの取得に失敗しました');
    const rows=(await response.json()).recipes;
    await installRecipePack('recipePack:meal:20261230',rows);
    await installRecipePackPhotos('recipePackPhotos:meal:20261230',rows);
  }catch(e){packError=e}
  await refresh();
  draw();
  if(packError)notice('レシピの追加が未完了です。オンラインで再読み込みしてください。');
  setInterval(tick,500);
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change',appearance);
  if('serviceWorker'in navigator){
    reg=await navigator.serviceWorker.register('./sw.js');
    const updateMsg=()=>{
      if(!document.querySelector('[data-act="update"]'))$('app').insertAdjacentHTML('afterbegin',btn('新しいバージョンを適用','update'))
    };
    if(reg.waiting)updateMsg();
    reg.onupdatefound=()=>{
      const w=reg.installing;
      w.onstatechange=()=>{
        if(w.state==='installed'&&navigator.serviceWorker.controller)updateMsg()
      }
    };
    let controlled=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.oncontrollerchange=()=>{
      if(controlled&&updateRequested)location.reload();else if(controlled)notice('更新を受信しました。操作後に再読み込みしてください');
      controlled=true
    }
  }
}catch(e){
  notice('起動エラー：'+e.message)
}
