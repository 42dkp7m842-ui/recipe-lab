import {h,$,input,select,check,btn,val,ck,modal,close,notice,refresh,S,current} from './ui.mjs';
import {webURL} from './external.mjs';
import {saveBatch} from './db.mjs';
export async function compressed(file){
  if(!file||file.size>30e6||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('JPEG・PNG・WebP（30MB以内）を選択してください');
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('画像変換に失敗しました')),'image/jpeg',.84))
}
export const clamp=(v,min,max,def)=>Number.isFinite(Number(v))?Math.min(max,Math.max(min,Number(v))):def;
let target,file,localURL,seq=0;
function clean(){if(localURL)URL.revokeObjectURL(localURL);localURL=null;file=null;seq++}
export function photoDialog(r){
  clean();target=r;const info=r.photoInfo??{};
  modal('写真を登録・変更','<div class="photo-preview"><img id="photo-preview" alt="トリミングのプレビュー"></div>'+input('写真ライブラリ','photo-file','','file','accept="image/jpeg,image/png,image/webp"')+input('カメラで撮影','photo-camera','','file','accept="image/*" capture="environment"')+btn('クリップボードから画像を読む','photo-paste')+input('画像URL','photo-url',info.url,'url')+check('利用条件を確認済み・外部画像を端末にも保存','photo-cache',false)+select('画像の種類','photo-kind',['実物写真','参考写真','AI生成画像'],info.kind??'実物写真')+input('画像の出典ページ','photo-source',info.sourceURL??r.source?.url,'url')+input('出典サイト名','photo-site',info.site??r.source?.description)+input('横の位置','photo-x',info.x??50,'range','min="0" max="100"')+input('縦の位置','photo-y',info.y??50,'range','min="0" max="100"')+input('拡大率（%）','photo-z',info.zoom??100,'range','min="100" max="250"')+btn('写真を保存','photo-save','','primary'));
  const pic=S.data.images.find(x=>x.recipeId===r.id);
  if(pic&&!info.remote)localURL=URL.createObjectURL(pic.blob);
  function preview(){const img=$('photo-preview');const url=localURL||webURL(val('photo-url'))||'./assets/dish.svg';if(img.getAttribute('src')!==url){img.referrerPolicy='no-referrer';img.src=url}img.style.objectPosition=val('photo-x')+'% '+val('photo-y')+'%';img.style.transformOrigin=img.style.objectPosition;img.style.transform='scale('+Number(val('photo-z'))/100+')'}
  async function choose(blob){const generation=++seq;try{const b=await compressed(blob);if(generation!==seq||!$('dialog').open)return;file=b;if(localURL)URL.revokeObjectURL(localURL);localURL=URL.createObjectURL(b);$('photo-url').value='';$('photo-kind').value='実物写真';preview()}catch(e){notice(e.message)}}
  for(const id of ['photo-file','photo-camera'])$(id).onchange=e=>choose(e.target.files[0]);
  $('photo-url').oninput=()=>{clean();$('photo-kind').value='参考写真';preview()};
  for(const id of ['photo-x','photo-y','photo-z'])$(id).oninput=preview;
  $('dialog').onpaste=e=>{const f=e.clipboardData?.files[0];if(f){e.preventDefault();choose(f)}};
  $('dialog').addEventListener('close',()=>{clean();$('dialog').onpaste=null},{once:true});
  $('dialog').querySelector('[data-act="photo-paste"]').onclick=async()=>{try{for(const item of await navigator.clipboard.read()){const type=item.types.find(t=>t.startsWith('image/'));if(type){await choose(await item.getType(type));return}}throw Error()}catch{notice('画像をコピーして、この画面に貼り付けてください')}};
  preview()
}
export async function savePhoto(){
  const raw=val('photo-url').trim(),url=webURL(raw),sourceURL=webURL(val('photo-source'));if(raw&&!url||val('photo-source')&&!sourceURL)throw Error('URLを確認してください');
  let blob=file;const old=S.data.images.some(x=>x.recipeId===target.id);
  if(ck('photo-cache')&&url){const resp=await fetch(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});if(!resp.ok)throw Error('画像を保存できません。URL表示を選べます');blob=await compressed(await resp.blob())}
  if(!url&&!blob&&!old)throw Error('画像かURLを指定してください');
  const remote=!!url&&!blob&&(!localURL||target.photoInfo?.remote);
  const photoInfo={url,sourceURL,site:val('photo-site'),kind:val('photo-kind'),remote,x:Number(val('photo-x')),y:Number(val('photo-y')),zoom:Number(val('photo-z'))};
  await saveBatch([{r:{...target,photoInfo},photo:blob,mode:'update',expected:target.revision}]);await refresh();close();S.draw();notice('写真を保存しました')
}
