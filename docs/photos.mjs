import {$,input,select,check,btn,area,chatGPTLink,modal,close,notice,refresh,S} from './ui.mjs';
import {fetchRecipe,webURL} from './external.mjs';
import {saveBatch} from './db.mjs';

const formats='image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
const fallback='./assets/dish.svg';
export async function compressed(file){
  if(!file||file.size>30e6||!(/^(image\/(jpeg|png|webp|heic|heif)(-sequence)?)$/i.test(file.type)||/\.(heic|heif)$/i.test(file.name||'')))throw Error('JPEG・PNG・WebP、または端末が読めるHEIC（30MB以内）を選択してください');
  const url=URL.createObjectURL(file),img=new Image();
  try{
    img.src=url;
    try{await img.decode()}catch{throw Error('画像を読み込めません。JPEGまたはPNGでもう一度選択してください')}
    const ratio=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('画像変換に失敗しました')),'image/jpeg',.86))
  }finally{URL.revokeObjectURL(url)}
}
export function imagePrompt(r){
  return ['次のレシピの完成写真を1枚生成してください。','料理名：'+r.name,
    '材料と分量：'+(r.ingredients||[]).map(i=>i.name+' '+(i.amount??'')+(i.unit??'')+(i.optional?'（任意：基本は使用しない）':'')).join('、'),
    '基準人数：'+(r.servings??'掲載不明')+'。材料の分量に見合う量を写してください。',
    'ジャンル：'+([].concat(r.category||[],r.tags||[]).join('、')||'料理名・工程に従う'),
    '調理方法：'+[...(r.cookingMethods||[]),...(r.steps||[]).map(s=>typeof s==='string'?s:s.instruction)].join('。'),
    '仕上がり・盛り付け：'+([r.description,r.presentation].filter(Boolean).join('。')||'調理工程から自然な完成状態を再現'),
    '工程に沿った色、形、食感を再現し、盛り付け指定がなければ無地の器にシンプルに盛る。',
    '写実的な正方形（1:1）の料理写真。柔らかな自然光、清潔でシンプルな背景、斜め上から料理を主役に。器の縁と料理全体が画面内に収まるようにする。材料にないトッピングや付け合わせ、文字・ロゴ・透かし、過度な演出は加えない。','説明文やレシピの再掲ではなく、完成料理の画像を実際に1枚生成してください。'].join('\n')
}

// One instance per recipe in the confirmation sheet, also used by the detail editor.
export function photoPanel(index){return '<section class="image-choice stack" id="image-choice-'+index+'"><h3>料理画像</h3><div class="photo-preview"><img alt="料理画像のプレビュー"></div><small role="status"></small><div class="candidate-list"></div><details class="image-options"><summary>画像を追加・変更</summary><div class="stack"></div></details></section>'}
export function bindPhotoPanel(index,r,initialBlob){
  const root=$('image-choice-'+index),panel=root.querySelector('.image-options .stack'),img=root.querySelector('img'),status=root.querySelector('[role=status]');
  const id=k=>'photo-'+k+(index==='detail'?'':'-'+index);
  const el=k=>$(id(k));
  const view=r.photoInfo||{},oldPic=S.data.images.find(p=>p.recipeId===r.id);
  let blob=initialBlob,remote=webURL(view.url),objectURL,dirty=!!blob,seq=0,loading=false,ai=false;
  let candidates=Array.isArray(r.imageCandidates)?r.imageCandidates:[],candidateSource=r.source?.url||view.sourceURL||'',candidateSite=r.source?.description||view.site||'';
  const kind=blob?'実物写真':view.kind||((remote&&!oldPic)?'参考写真':'実物写真');
  panel.innerHTML=btn('AI画像生成プロンプトを表示','image-ai')+'<div class="ai-guide stack" hidden><p>① 指示文をコピー → ② ChatGPTを開いて貼り付け・送信 → ③ 生成画像のURLを貼り付けるか、画像を保存して登録</p>'+area('画像生成プロンプト（編集できます）',id('prompt'),imagePrompt(r))+'<div class="chips">'+btn('プロンプトをコピー','image-prompt-copy','','primary')+chatGPTLink+'</div><small class="ai-copy-status" role="status" aria-live="polite"></small><small>生成した画像を選択すると「AI生成画像」として登録されます。元の写真は保存を確定するまで変更されません。</small></div>'
    +'<div class="stack">'+input('AI生成画像のURL',id('ai-url'),'','url','placeholder="https://…"')+btn('AI画像URLを取り込む','image-ai-url','','primary')+'<small>画像そのもののURLを使用してください。ChatGPTの会話・共有リンクや期限切れURLは取り込めない場合があります。端末保存を優先し、不可の場合は画像URLで登録できます。</small><small class="ai-url-status" role="status" aria-live="polite"></small></div>'
    +'<div class="stack">'+input('レシピ掲載サイトのURL',id('page-url'),r.source?.url??view.sourceURL??'','url','placeholder="https://…"')+btn('サイトから料理画像を取得','image-page-fetch','','primary')+'<small class="page-status" role="status" aria-live="polite"></small><div class="page-fallback stack" hidden><p>サイトの制限などで直接取得できない場合は、ChatGPTに掲載画像の直接URLを調べてもらえます。</p>'+area('画像URL取得プロンプト',id('page-prompt'),'')+'<div class="chips">'+btn('取得プロンプトをコピー','image-page-copy')+chatGPTLink+'</div>'+input('取得した画像の直接URL',id('site-image-url'),'','url')+btn('サイト参考画像として取り込む','image-site-url','','primary')+'</div></div>'
    +'<div class="chips">'+btn('生成画像を貼り付け','image-ai-paste')+'</div>'
    +input('写真ライブラリから選択',id('file'),'','file','accept="'+formats+'"')
    +'<details><summary>その他の取り込み方法</summary><div class="stack">'+input('ファイルから選択',id('disk'),'','file','accept="'+formats+'"')
    +input('カメラで撮影',id('camera'),'','file','accept="image/*" capture="environment"')+btn('画像を貼り付け','image-paste')
    +'<small>画像をこの枠にドロップすることもできます。</small>'+input('画像URL',id('url'),remote,'url')+'</div></details>'
    +(webURL(r.source?.url||view.sourceURL)?btn('出典URLから画像を再取得','image-fetch'):'')
    +check('利用条件を確認し、サイト画像を端末内にも保存',id('cache'),false)
    +'<details><summary>種類・出典・トリミング</summary><div class="stack">'+select('画像の種類',id('kind'),['実物写真',['参考写真','サイト参考画像'],'AI生成画像'],kind)
    +input('出典ページURL',id('source'),view.sourceURL??r.source?.url,'url')+input('出典サイト名',id('site'),view.site??r.source?.description)
    +[['x','横の位置',50,0,100],['y','縦の位置',50,0,100],['z','拡大率（%）',100,100,250]].map(([k,label,def,min,max])=>input(label,id(k),view[k==='z'?'zoom':k]??def,'range','min="'+min+'" max="'+max+'"')).join('')+'</div></details>'
    +btn('画像なしで登録','image-none');
  function release(){if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null}
  function local(b){release();objectURL=b?URL.createObjectURL(b):null}
  local(blob||(!view.remote&&oldPic?.blob));
  function paint(){
    img.src=objectURL||remote||fallback;
    const p=el('x').value+'% '+el('y').value+'%';
    img.style.objectPosition=p;img.style.transformOrigin=p;img.style.transform='scale('+Number(el('z').value)/100+')';
    status.textContent=objectURL||remote?(el('kind').value==='参考写真'?'サイト参考画像':el('kind').value):'写真未登録';
  }
  img.onerror=()=>{if(img.getAttribute('src')!==fallback){img.src=fallback;status.textContent='画像を表示できません。変更するか、このまま登録できます。';root.querySelector('.image-options').open=true}};
  function setRemote(value){
    seq++;loading=false;dirty=true;ai=false;blob=null;local(null);remote=webURL(value);el('url').value=value;el('cache').checked=false;el('kind').value='参考写真';paint()
  }
  function showCandidates(){
    const list=root.querySelector('.candidate-list');list.replaceChildren();
    for(const c of candidates){
      const url=webURL(c?.url);if(!url)continue;
      const button=document.createElement('button'),thumb=new Image();
      button.type='button';button.title=c.label||'サイト画像';thumb.alt=button.title;thumb.referrerPolicy='no-referrer';thumb.src=url;thumb.onerror=()=>button.hidden=true;
      button.append(thumb);button.onclick=()=>{setRemote(url);el('source').value=candidateSource;el('site').value=candidateSite;status.textContent='サイト参考画像を選択しました。保存で確定します。'};list.append(button)
    }
  }
  async function choose(f,camera=false){
    if(!f)return;
    const token=++seq;loading=true;
    try{const b=await compressed(f);if(token!==seq||!root.isConnected)return;
      blob=b;dirty=true;local(b);remote='';el('url').value='';el('cache').checked=false;el('kind').value=ai&&!camera?'AI生成画像':'実物写真';el('source').value='';el('site').value='';paint()
    }catch(e){status.textContent=e.message}finally{if(token===seq)loading=false}
  }
  for(const k of ['file','disk','camera'])el(k).onchange=e=>choose(e.target.files[0],k==='camera');
  root.onpaste=e=>{const f=e.clipboardData?.files[0];if(f){e.preventDefault();choose(f)}};
  root.ondragover=e=>e.preventDefault();root.ondrop=e=>{e.preventDefault();choose(e.dataTransfer.files[0])};
  el('url').oninput=e=>setRemote(e.target.value);
  for(const k of ['x','y','z','kind','site','source','cache'])el(k).oninput=()=>{dirty=true;paint()};
  const action=(name,fn)=>{const b=root.querySelector('[data-act="image-'+name+'"]');if(b)b.onclick=e=>{e.stopPropagation();fn()}};
  action('none',()=>{setRemote('');el('url').value='';paint()});
  async function pasteImage(asAI=false){if(asAI)ai=true;try{for(const item of await navigator.clipboard.read()){
    const t=item.types.find(t=>t.startsWith('image/'));if(t){await choose(await item.getType(t));return}
  }}catch{}status.textContent='画像をコピーし、この枠に貼り付けるか、写真ライブラリから選択してください。';}
  action('paste',()=>pasteImage());action('ai-paste',()=>pasteImage(true));
  const pageStatus=root.querySelector('.page-status'),pageFallback=root.querySelector('.page-fallback');
  function isChatPage(url){
    const u=new URL(url);
    return ['chatgpt.com','chat.openai.com','www.chatgpt.com'].includes(u.hostname)&&!u.pathname.startsWith('/backend-api/');
  }
  function pagePrompt(url){
    return '次の公開レシピページを開き、利用条件に従って、対象の完成料理写真そのものの直接URLを確認してください。料理名：'+r.name+'\\nページURL：'+url+'\\nRecipe.image、OGP、対象の動画サムネイルを確認し、投稿者写真、ロゴ、広告を除外してください。確認できた画像ファイルのhttps URLを1行のみ返してください。会話の共有URLやページURL、推測したURLは返さないでください。確認できない場合は取得不可と答えてください。';
  }
  async function fetchPage(raw){
    const url=webURL(raw);
    if(!url){pageStatus.textContent='有効な掲載ページURLを入力してください。';return}
    if(isChatPage(url)){
      pageStatus.textContent='ChatGPTの会話・共有URLから画像本体は直接取得できません。生成画像をコピーして「生成画像を貼り付け」、または写真ライブラリから選択してください。';
      pageFallback.hidden=true;return;
    }
    const token=++seq;loading=true;pageStatus.textContent='ページから料理画像を探しています…';pageFallback.hidden=true;
    el('page-prompt').value=pagePrompt(url);
    try{
      const fresh=await fetchRecipe(url);
      if(!root.isConnected||token!==seq)return;
      candidates=fresh.imageCandidates||[];candidateSource=fresh.source?.url||url;candidateSite=fresh.source?.description||new URL(url).hostname;showCandidates();
      if(candidates.length){
        pageStatus.textContent=candidates.length+'件の画像候補を取得しました。上の画像候補から料理写真を選んでください。';
        root.querySelector('.candidate-list').scrollIntoView({block:'nearest'});
      }else{
        pageStatus.textContent='料理画像を確認できませんでした。下のChatGPT連携を利用してください。';
      }
      pageFallback.hidden=false;
    }catch{
      if(!root.isConnected||token!==seq)return;
      pageStatus.textContent='このサイトは直接読み込めないか、アクセスが制限されています。下のChatGPT連携で画像URLを取得できます。';
      pageFallback.hidden=false;
    }finally{if(token===seq)loading=false}
  }
  action('fetch',()=>fetchPage(el('page-url').value||r.source?.url||view.sourceURL));
  action('page-fetch',()=>fetchPage(el('page-url').value));
  action('page-copy',async()=>{
    const prompt=el('page-prompt').value.trim();
    if(!prompt)return;
    try{await navigator.clipboard.writeText(prompt);pageStatus.textContent='コピーしました。ChatGPTに貼り付け、回答の画像URLを下へ貼り付けてください。'}
    catch{el('page-prompt').focus();el('page-prompt').select();pageStatus.textContent='選択された指示文を手動でコピーしてください。'}
  });
  const urlStatus=root.querySelector('.ai-url-status');
  async function importImageURL(raw,asAI=true){
    const feedback=asAI?urlStatus:pageStatus;
    const url=webURL(raw);
    if(!url){feedback.textContent='有効な画像URL（https:// または http://）を入力してください。';return}
    const parsed=new URL(url);
    if(isChatPage(url)){
      feedback.textContent='これはChatGPTの会話・共有ページです。画像そのもののURLをコピーするか、画像を保存して写真ライブラリから選択してください。';return;
    }
    const token=++seq;loading=true;feedback.textContent='画像を確認しています…';
    const valid=()=>token===seq&&root.isConnected;
    try{
      let photo=null;
      try{
        const response=await fetch(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
        if(!response.ok)throw Error('取得できません');
        const type=response.headers.get('content-type')||'';
        const size=Number(response.headers.get('content-length'));
        if(!/^image\//i.test(type)||size>30e6)throw Error('画像ではありません');
        if(asAI)photo=await compressed(await response.blob());
      }catch{}
      if(!valid())return;
      if(!photo){
        const probe=new Image();probe.referrerPolicy='no-referrer';
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>{probe.src='';reject(Error('画像URLを読み込めません'))},10000);
          probe.onload=()=>{clearTimeout(timer);probe.naturalWidth?resolve():reject(Error('画像ではありません'))};
          probe.onerror=()=>{clearTimeout(timer);reject(Error('画像URLを読み込めません'))};
          probe.src=url;
        }
  action('ai-url',()=>importImageURL(el('ai-url').value,true));
  action('site-url',()=>importImageURL(el('site-image-url').value,false));
        if(!valid())return;
        if(asAI&&!confirm('画像は表示できますが、端末に保存できません。URLで登録しますか？ 期限切れの場合は表示できなくなります。')){
          feedback.textContent='画像を保存して写真ライブラリから選択すると、端末内で保持できます。';return;
        }
      }
      if(!valid())return;
      dirty=true;ai=asAI;blob=photo;remote=photo?'':url;local(photo);
      el('url').value=remote;el('cache').checked=false;el('kind').value=asAI?'AI生成画像':'参考写真';el('source').value=asAI?'':webURL(el('page-url').value);el('site').value=asAI?'AI生成':(el('source').value?new URL(el('source').value).hostname:'');
      paint();feedback.textContent=photo?'画像を取り込みました。保存すると端末内に保持されます。':'画像URLを取り込みました。リンクが有効な間は表示できます。';
    }catch{
      if(valid())feedback.textContent='画像を取得できませんでした。共有ページ・期限切れ・アクセス制限の可能性があります。画像を保存して写真ライブラリから選択してください。';
    }finally{if(token===seq)loading=false}
  });
  const aiGuide=root.querySelector('.ai-guide'),aiStatus=aiGuide.querySelector('.ai-copy-status');
  action('ai',()=>{
    ai=true;
    aiGuide.hidden=false;
    aiStatus.textContent='プロンプトをコピーしてからChatGPTを開いてください。';
  });
  action('prompt-copy',async()=>{
    ai=true;
    const prompt=el('prompt').value.trim();
    if(!prompt){aiStatus.textContent='画像生成プロンプトを入力してください。';return}
    try{
      await navigator.clipboard.writeText(prompt);
      aiStatus.textContent='コピーしました。ChatGPTを開き、貼り付けて送信してください。';
    }catch{
      el('prompt').focus();el('prompt').select();
      el('prompt').setSelectionRange(0,el('prompt').value.length);
      aiStatus.textContent='自動コピーできませんでした。選択された文章をコピーし、ChatGPTに貼り付けてください。';
    }
  });
  aiGuide.querySelector('a').addEventListener('click',()=>{ai=true});
  img.referrerPolicy='no-referrer';paint();showCandidates();
  if(!remote&&!objectURL)root.querySelector('.image-options').open=true;
  $('dialog').addEventListener('close',release,{once:true});
  return async()=>{
    if(loading)throw Error('画像を読み込み中です');
    if(!dirty)return {};
    const sourceURL=webURL(el('source').value);
    if((el('url').value&&!remote)||(el('source').value&&!sourceURL))throw Error('画像または出典のURLを確認してください');
    let photo=blob;
    if(remote&&el('cache').checked){try{
      const res=await fetch(remote,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
      if(!res.ok)throw Error();photo=await compressed(await res.blob())
    }catch{el('cache').checked=false;status.textContent='端末保存が許可されていません。画像URLで登録します。'}}
    const chosen=el('kind').value,localSaved=!!(photo||objectURL);
    const photoInfo=localSaved||remote?{...view,url:remote||null,sourceURL:sourceURL||null,site:el('site').value,kind:chosen,remote:!localSaved,localSaved,aiGenerated:chosen==='AI生成画像',registeredAt:new Date().toISOString(),x:+el('x').value,y:+el('y').value,zoom:+el('z').value}:null;
    return {photo,photoChanged:true,photoInfo,clearPhoto:!localSaved}
  }
}
let read,target;
export function photoDialog(r){
  target=r;modal('料理画像を変更',photoPanel('detail')+btn('写真を保存','photo-save','','primary'));
  read=bindPhotoPanel('detail',r)
}
export async function savePhoto(){
  const change=await read();
  if(change.photoChanged){await saveBatch([{...change,r:{...target,photoInfo:change.photoInfo},mode:'update',expected:target.revision}]);await refresh()}
  close();S.draw();notice('写真を保存しました')
}
