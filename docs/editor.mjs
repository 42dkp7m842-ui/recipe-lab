import {duplicate,fetchRecipe,webURL} from './external.mjs';
import {ingredientPurpose} from './ingredients.mjs';
import {compressed,photoPanel,bindPhotoPanel} from './photos.mjs';
import {S,h,$,val,nval,btn,input,select,area,check,ck,modal,close,notice,refresh,go,setting,copy,chatGPTLink,section,empty} from './ui.mjs';
import {adjust,convert,norm,recipe,parseImport,fields,ratings,uid,signature,today} from './core.mjs';
import {write,saveBatch} from './db.mjs';
const blank=()=>({name:'',servings:1,ingredients:[{name:'',amount:null,unit:setting('defaultUnit','g')}],steps:[{instruction:''}],nutrition:{},rating:{},tags:[],category:[],cookingMethods:[]});
let d,waiting,saveQueue=Promise.resolve(),pendingPhoto;
export async function flushDraft(){
  if(!d)return;
  clearTimeout(waiting);
  const row={id:'editor',payload:structuredClone(d)};
  saveQueue=saveQueue.catch(()=>{}).then(()=>write([['drafts','put',row]]));
  await saveQueue
}
export function openEdit(r,duplicate=false){
  if((d||S.data.drafts.some(x=>x.id==='editor'))&&!confirm('現在の下書きを置き換えますか？'))return;
  d={mode:'manual',r:structuredClone(r)};
  if(duplicate){
    d.r.parentRecipeId=r.id;
    d.r.id=uid();
    d.r.name+='（アレンジ）';
    delete d.r.revision;
    d.copy=true
  }else d.edit=true;
  pendingPhoto=undefined;
  flushDraft().then(()=>go('add')).catch(e=>notice(e.message))
}
function init(){
  d??=structuredClone(S.data.drafts.find(x=>x.id==='editor')?.payload??{mode:'manual',r:blank(),raw:''});
  d.r??=blank()
}
function ingRow(i,n){
  return '<fieldset><legend>材料 '+(n+1)+'</legend>'+input('食材名','in'+n,i.name,'text','list="foods"')+'<div class="formgrid">'
    +input('使用量','ia'+n,i.amount,'number','step="any" min="0"')
    +input('単位','iu'+n,i.unit)+'</div>'
    +input('用途（任意）','ip'+n,i.purpose??'','text','maxlength="80" placeholder="'+h(ingredientPurpose(d.r,n))+'"')
    +input('登録分量の原材料費（円）','ic'+n,i.costJPY,'number','min="0" step="any"')+check('任意の材料','io'+n,i.optional)+'<div class="row">'
    +btn('上へ','ing-up',n)
    +btn('下へ','ing-down',n)
    +btn('削除','ing-del',n)+'</div></fieldset>'
}
function contents(){
  const r=d.r;
  return '<div class="stack">'+input('料理名','ename',r.name)+ '<div class="formgrid">'
    +input('基準人数','eserv',r.servings,'number','step="any" min=".01"')
    +input('調理時間（分）','etime',r.cookingTimeMinutes,'number','step="any" min="0"')+'</div>'
    +input('カテゴリ（カンマ区切り）','ecat',r.category?.join(', '))
    +input('タグ・食事区分','etag',r.tags?.join(', '))
    +input('調理法','emethod',r.cookingMethods?.join(', '))+'<h3>材料</h3><datalist id="foods">'
    +S.data.foods.map(f=>'<option>'+h(f.name)+'</option>').join('')+'</datalist>'
    +r.ingredients.map(ingRow).join('')
    +btn('＋ 材料を追加','ing-add')
    +btn('食材マスターから成分・原価を計算','apply-master')+'<h3>作り方</h3>'
    +r.steps.map((s,n)=>'<fieldset>'+area('工程 '+(n+1),'step'+n,s.instruction)
    +input('タイマー（秒）','dur'+n,s.durationSeconds,'number','min="0"')+'<div class="row">'
    +btn('上へ','step-up',n)
    +btn('下へ','step-down',n)
    +btn('削除','step-del',n)+'</div></fieldset>').join('')
    +btn('＋ 工程を追加','step-add')+'<details><summary>栄養・原価・評価</summary><div class="formgrid">'
    +Object.entries(fields).map(([k,l])=>input(l+'（全量・'+(k==='kcal'?'kcal':'g')+'）','nut'+k,r.nutrition[k],'number','step="any" min="0"')).join('')
    +input('原材料費（全量・円）','ecost',r.costJPY,'number','step="any" min="0"')+
    Object.entries({electricity:'電気代（円）',gas:'ガス代（円）',water:'水道代（円）',finishedGrams:'完成重量（g）'}).map(([k,l])=>input(l,'ecost-'+k,r.costBreakdown?.[k],'number','step="any" min="0"')).join('')
    +Object.entries(ratings).map(([k,l])=>select(l,'rate'+k,[['','未評価'],1,2,3,4,5],r.rating[k])).join('')+'</div>'
    +check('栄養値は概算','est',r.nutrition.estimated)
    +input('栄養値の根拠','esource',r.nutrition.source)+'</details>'
    +area('メモ','enotes',r.notes)
    +input('写真を選ぶ・撮影','epic','','file','accept="image/jpeg,image/png,image/webp"')+'<span id="picstatus">'+(pendingPhoto?'写真を選択済み':'')+'</span>'
    +btn('登録内容を確認','preview','','primary')+'</div>'
}
export function editor(){
  init();
  return '<h1>レシピ登録</h1><div class="mode-switch" aria-label="登録方法">'+btn('URL登録','mode','url',d.mode==='url'?'active':'')+btn('手動登録','mode','manual',d.mode==='manual'?'active':'')
    +btn('AI登録','mode','json',d.mode==='json'?'active':'')
    +'</div><div class="chips editor-tools">'+btn('食材マスター','foods')
    +btn('下書きを破棄','discard')+'</div>'
    +section(d.mode==='manual'?(d.edit?'レシピを編集':'材料と作り方'):d.mode==='url'?'レシピサイトから取得':'JSONを取り込む','<div class="panel">'+(d.mode==='url'?urlPanel():d.mode==='manual'?contents():'<div class="stack">'+(d.url?'<small>出典：'+h(d.url)+'</small>':'')
    +'<div class="ai-guide"><div><h3>1. 指示文をコピー</h3>'
    +btn(d.url?'URLの抽出指示文をコピー':'ChatGPT用プロンプトをコピー','prompt','','primary')+'</div><div><h3>2. ChatGPTで回答を作成</h3><p class="muted">指示文を送信し、回答のJSONコード欄からコピーしてください。</p>'+chatGPTLink+'</div><div><h3>3. 回答を貼り付け</h3>'
    +area('ChatGPTの回答JSON（指示文ではありません）','raw',d.raw)+'</div></div>'
    +(d.jsonError?'<p role="alert">'+h(d.jsonError)+'</p>':'')
    +btn('貼り付け欄をクリア','clear-json')
    +input('JSONファイル','jsonfile','','file','accept=".json,application/json"')
    +'<small>人数の記載がない場合は、確認画面で入力できます。栄養値の不明項目は空欄のまま登録できます。コピー時に混入する改行記号やHTML形式の空白は自動補正します。</small>'+btn('取込内容を確認','preview','','primary')+'</div>')+'</div>')
}
const split=v=>v.split(/[,、]/).map(s=>s.trim()).filter(Boolean);
function urlPrompt(url){
  return '以下のURLを開き、掲載サイトの利用条件に従って確認できるレシピ情報を抽出してください。出典URL：'+url+
    '\n回答はrecipe-lab-v1の有効なJSONオブジェクト1個をjson指定のコードブロック1個に入れる。コードブロックの外に説明を書かない。改行末尾のバックスラッシュ、HTMLエンティティ、URLのコロンのエスケープは入れない。schema:"recipe-lab-v1", schemaVersion:1, name, servings（掲載人数が明記されていれば正の数、不明ならnull。人数不明でも必ず取得済み情報を返す）, ingredients（name, amount:数値またはnull, unit:文字列, purpose:用途グループ。例：下味用、具材用、たれ用、仕上げ用。不明ならnull。同じ用途は同じ文字列）, steps（instruction）, cookingTimeMinutes, source（url,description）, photoInfo（url,sourceURL,site,kind:"参考写真",remote:true）, nutritionBasis:"recipeTotal", nutrition（kcal,protein,fat,carbohydrate,sugar,fiber,salt）を含める。photoInfo.urlには対象料理のRecipe.image、OGP、または対応する動画サムネイルで確認できた画像の直接URLを入れる。ページURLはsourceURLに入れ、画像URLを確認できないときは推測せずnullにする。原価は税込円の概算で、材料ごとにcostJPY（登録分量の原材料費）、レシピ全量の原材料費をcostJPY、costBreakdownにelectricity（電気代）、gas（ガス代）、water（水道代）、finishedGrams（調理後重量g）を入れる。使用しない光熱費のみ0、不明はnull。価格・使用時間・単価の仮定と出典はnotesに明記。掲載栄養値を優先し、全量と確認できる値のみnutritionに入れる。1人前の値しかなく人数不明の場合は全量へ換算せずnullとし、元の値と単位をnotesに記録する。栄養値はkcal以外g。不明はnull、推測で補わない。人数・栄養・写真・所要時間の欠落で抽出を中止しない。閲覧不能または料理名・材料・工程を確認できずレシピとして成立しない場合のみ、{"error":"確認できなかった理由"} のJSONを同じコードブロック形式で返す。';
}
function urlPanel(){
  const r=d.extracted;
  return '<div class="stack">'+input('レシピページのURL','page-url',d.url,'url')+btn('取得する','url-fetch','','primary')+'<small>掲載サイトの利用条件に従ってください。公開ページが直接取得を許可する場合に読み込みます。</small>'
    +(d.error?'<p role="status">'+h(d.error)+'</p>':'')
    +(r?'<h3>'+h(r.name)+'</h3><p>'+h(r.source.description)+' ／ 材料 '+r.ingredients.length+'件 ／ 工程 '+r.steps.length+'件</p>'
      +(r.photoInfo.url?'<img style="max-width:100%;max-height:160px" referrerpolicy="no-referrer" src="'+h(r.photoInfo.url)+'" alt="サイトの代表画像">':'')
      +input('掲載人数を確認（'+(r.published.yieldText||'記載なし')+'）','import-serv',r.servings,'number','step="any" min=".01"')
      +'<p>掲載栄養値　'+(Object.entries(r.published.values).map(([k,v])=>fields[k]+' '+v+(k==='kcal'?'kcal':'g')).join(' ／ ')||'記載なし')+'</p>'
      +select('掲載栄養値の対象（'+(r.published.size||'単位記載なし')+'）','import-basis',[['unknown','基準不明・計算に使用しない'],['portion','1人前'],['total','レシピ全量']],r.published.basis)
      +btn('内容を編集して登録','url-use','','primary'):'')
    +btn('ChatGPTで取得する（指示文をコピー）','url-ai')+chatGPTLink+'</div>'
}
function capture(){
  if(!d)return;
  if($('page-url')){if(d.url!==val('page-url')){d.extracted=null;d.error=''}d.url=val('page-url');return}
  if($('raw')){
    if(d.raw!==val('raw')){d.raw=val('raw');d.jsonError='';}
    return
  }
  if(!$('ename'))return;
  const r=d.r;
  r.name=val('ename');
  r.servings=nval('eserv');
  r.cookingTimeMinutes=nval('etime');
  r.category=split(val('ecat'));
  r.tags=split(val('etag'));
  r.cookingMethods=split(val('emethod'));
  r.costJPY=nval('ecost');
  r.costBreakdown=Object.fromEntries(['electricity','gas','water','finishedGrams'].map(k=>[k,nval('ecost-'+k)]));
  r.notes=val('enotes');
  for(const k in fields)r.nutrition[k]=nval('nut'+k);
  r.nutrition.estimated=ck('est');
  r.nutrition.source=val('esource');
  for(const k in ratings)r.rating[k]=nval('rate'+k);
  r.ingredients.forEach((i,n)=>Object.assign(i,{name:val('in'+n),amount:nval('ia'+n),unit:val('iu'+n),optional:ck('io'+n),costJPY:nval('ic'+n),purpose:val('ip'+n).trim()||undefined}));
  r.steps.forEach((s,n)=>Object.assign(s,{instruction:val('step'+n),durationSeconds:nval('dur'+n)}))
}
function updateTotals(){
  const r=d.r;
  const calc=adjust({...r,nutrition:r.nutrition,ingredients:r.ingredients.map(i=>({...i,nutrition:i.nutrition??{}}))},{});
  r.nutrition=calc.nutrition;r.costJPY=calc.costJPY; r.costBreakdown=null;for(const k of ['electricity','gas','water','finishedGrams'])if($('ecost-'+k))$('ecost-'+k).value='';delete r.costSubtotal;delete r.costMissing;
  for(const k in fields)if($('nut'+k))$('nut'+k).value=r.nutrition[k]??'';
  if($('est'))$('est').checked=true;
  if($('ecost'))$('ecost').value=r.costJPY??'';
  if($('esource'))$('esource').value=r.nutrition.source;
}
export function bindEditor(){
  const panel=$('app');
  panel.oninput=e=>{
    const ingredient=e.target.id.match(/^(in|ia|iu|io)(\d+)$/);
    const before=ingredient?structuredClone(d.r.ingredients[Number(ingredient[2])]):null;
    capture();
    if(before){
      const i=d.r.ingredients[Number(ingredient[2])];
      if(before.name!==i.name||before.unit!==i.unit){i.nutrition={};delete i.conversion;delete i.referenceNutrition;i.costJPY=null}
      else if(before.amount!==i.amount&&i.nutrition){for(const k in fields)i.nutrition[k]=before.amount>0&&i.amount!=null&&i.nutrition[k]!=null?i.nutrition[k]*i.amount/before.amount:null}
      if(before.amount!==i.amount&&before.name===i.name&&before.unit===i.unit)i.costJPY=before.amount>0&&before.costJPY!=null&&i.amount!=null?before.costJPY*i.amount/before.amount:null;
      if($('ic'+ingredient[2]))$('ic'+ingredient[2]).value=i.costJPY??'';
      updateTotals();
    }
    clearTimeout(waiting);
    waiting=setTimeout(()=>flushDraft().catch(e=>notice(e.message)),200)
  };
  if($('epic'))$('epic').onchange=async e=>{
    try{
      pendingPhoto=await compressed(e.target.files[0]);
      $('picstatus').textContent='写真を選択済み'
    }catch(e){
      notice(e.message)
    }
  };
  if($('jsonfile'))$('jsonfile').onchange=async e=>{
    const f=e.target.files[0];
    if(!f)return;
    if(f.size>10e6)return notice('10MBまでです');
    $('raw').value=d.raw=await f.text();d.jsonError='';
    await flushDraft()
  }
}
let batch,photoReaders;
export async function editAction(a,id){
  if(a==='url-fetch'){
    capture();d.extracted=null;d.error='';const url=webURL(d.url);if(!url)throw Error('有効なURLを入力してください');
    try{d.extracted=await fetchRecipe(url)}catch{d.error='サイトからの直接取得が許可されていないか、取得に失敗しました。ChatGPT経由で登録できます。'}
    await flushDraft();S.draw();return true
  }
  if(a==='url-ai'){
    capture();const url=webURL(d.url);if(!url)throw Error('有効なURLを入力してください');
    if(/^(出典|指定した料理|次のレシピ|以下のURL)/.test((d.raw??'').trim()))d.raw='';
    d.jsonError='';d.mode='json';S.draw();
    await copy(urlPrompt(url),true);
    await flushDraft();return true
  }
  if(a==='url-use'){
    capture();const r=d.extracted;if(!r)throw Error('URLを再取得してください');const servings=nval('import-serv');if(!(servings>0))throw Error('人数を指定してください');
    if((d.r.name||d.edit)&&!confirm('取得結果で手動登録の下書きを置き換えますか？'))return true;
    const basis=val('import-basis');r.servings=servings;r.published.basis=basis;
    r.nutrition={source:r.source.description,calculationStatus:basis==='unknown'?'unknown':'reported'};
    if(basis!=='unknown')for(const [k,v] of Object.entries(r.published.values))r.nutrition[k]=v*(basis==='portion'?servings:1);
    if(!r.ingredients.length)r.ingredients=blank().ingredients;if(!r.steps.length)r.steps=blank().steps;
    d.r=r;d.mode='manual';d.edit=false;pendingPhoto=undefined;await flushDraft();S.draw();return true
  }
  if(a==='apply-master'){
    capture();
    const r=d.r;
    let total=0,missing=0;
    for(const i of r.ingredients){
      const f=S.data.foods.find(x=>[x.name,...x.aliases].some(n=>norm(n)===norm(i.name)));
      const used=f?convert(i.amount,i.unit,f.basisUnit,i.conversion):null;
      if(f&&used!=null){
        i.referenceNutrition=structuredClone(f);
        i.brand=f.brand;
        i.nutrition={...Object.fromEntries(Object.keys(fields).map(k=>[k,f.nutrition[k]==null?null:f.nutrition[k]*used/f.basisAmount])),estimated:true,source:f.source};
        i.costJPY=f.price==null?null:f.price*used/f.basisAmount
      }else i.costJPY=null;
      if(!i.optional){
        if(i.costJPY==null)missing++;else total+=i.costJPY
      }
    }
    const x=adjust(recipe(r),{});
    r.nutrition=x.nutrition;
    r.costJPY=missing?null:total;
    r.costSubtotal=total;
    r.costMissing=missing;
    await flushDraft();
    S.draw();
    notice('既知原価 '+Math.round(total)+'円 ／ 未計測 '+missing+'材料');
    return true
  }
  if(a==='clear-json'){
    capture();
    if(!d.raw||confirm('貼り付け欄だけをクリアしますか？')){
      d.raw='';d.jsonError='';S.draw();await flushDraft()
    }
    return true
  }
  if(a==='prompt'){
    capture();
    const url=webURL(d.url);
    if(url){await copy(urlPrompt(url),true);return true}
    await copy('指定した料理のみを recipe-lab-v1 / schemaVersion:1 のJSONで出力。idは指定値かnull、name、servingsは正の基準人数、不明ならnull（人数不明だけで抽出を中止しない）。ingredientsにname,amount,unit,optional,purpose（用途グループ。例：下味用、具材用、たれ用、仕上げ用。明確でなければnull。同じ用途は同じ文字列）,nutrition（使用量の成分）、stepsにinstruction,durationSeconds。nutritionBasisはrecipeTotal、nutritionは全量のkcal/protein/fat/carbohydrate/sugar/fiber/salt、kcal以外g。不明null、確認済みゼロのみ0、概算estimated:true、根拠source。category,tags,任意評価rating、全量costJPYを含める。原価は税込円の概算で、材料ごとにcostJPY（登録分量の原材料費）、レシピ全量の原材料費をcostJPY、costBreakdownにelectricity（電気代）、gas（ガス代）、water（水道代）、finishedGrams（調理後重量g）を入れる。使用しない光熱費のみ0、不明はnull。価格・使用時間・単価の仮定と出典はnotesに明記。栄養値は根拠なく埋めない。有効なJSONをjson指定のコードブロック1個に入れ、外に説明を書かない。',true);
    return true
  }
  if(a==='discard'){
    if(confirm('入力中の下書きを破棄しますか？')){
      clearTimeout(waiting);
      await saveQueue;
      await write([['drafts','delete','editor']]);
      d=undefined;
      pendingPhoto=undefined;
      await refresh();
      S.draw()
    }
    return true
  }
  if(a==='mode'||/^(ing|step)-(add|del|up|down)$/.test(a)){
    capture();
    if(a==='mode')d.mode=id;else{
      const [kind,op]=a.split('-'),list=kind==='ing'?d.r.ingredients:d.r.steps,n=Number(id);
      if(op==='add')list.push(kind==='ing'?{name:'',unit:setting('defaultUnit','g'),amount:null}:{instruction:''});
      if(op==='del')list.splice(n,1);
      if(kind==='ing'&&['add','del'].includes(op))updateTotals();
      const j=n+(op==='up'?-1:1);
      if(['up','down'].includes(op)&&j>=0&&j<list.length)[list[n],list[j]]=[list[j],list[n]]
    }
    await flushDraft();
    S.draw();
    return true
  }
  if(a==='preview'){
    capture();
    await flushDraft();
    if(d.mode==='json'){
      try{batch=parseImport(d.raw,{allowMissingServings:true});d.jsonError=''}
      catch(err){batch=undefined;d.jsonError=err.message;S.draw();await flushDraft();return true}
    }else batch=[{r:recipe(d.r)}];
    const known=[...S.data.recipes];
    let dup=0;
    const html=batch.map((b,i)=>{
      if(b.error)return '<p>'+h(b.error)+'</p>';
      const r=b.r,old=known.find(x=>x.id===r.id)??known.find(x=>duplicate(x,r));
      known.push(r);
      if(old)dup++;
      return '<fieldset><legend>'+h(r.name)+'</legend><p>'+(r.servings==null?'掲載人数：不明':h(r.servings)+'人分')+' ／ '+r.ingredients.length+'材料 ／ '+r.steps.length+'工程</p>'
        +'<p>'
        +r.ingredients.map(i=>h(i.name)+' '+h(i.amount??'')+h(i.unit)).join('、')+'</p><p>'
        +r.steps.map(s=>h(s.instruction)).join(' → ')+'</p><p>原材料費：'+h(r.costJPY??'未設定')+' ／ 電気代：'+h(r.costBreakdown?.electricity??'未設定')+' ／ ガス代：'+h(r.costBreakdown?.gas??'未設定')+' ／ 水道代：'+h(r.costBreakdown?.water??'未設定')+'（円）</p>'+photoPanel(i)
        +(r.servings==null?'<p>人数が不明です。材料全量を何人で食べるか指定してください（出典の人数ではありません）。</p>'+input('基準人数（必須）','ai-serv'+i,'','number','step="any" min=".01" required'):'')
        +'<p>'+Object.entries(fields).map(([k,l])=>l+' '+h(r.nutrition[k]??'不明')+(r.nutrition[k]==null?'':k==='kcal'?'kcal':'g')).join(' ／ ')+'</p>'+(old?select('重複候補','dup'+i,[['skip','スキップ'],['update','更新'],['copy','別レシピとして保存']],d.edit&&d.mode==='manual'?'update':'skip'):'')+'</fieldset>'
    }).join('');
    modal('保存前の確認','<p>有効 '+batch.filter(b=>b.r).length+'件 ／ 無効 '+batch.filter(b=>b.error).length+'件 ／ 重複 '+dup+'件</p>'+html+(batch.some(b=>b.r)?btn('有効なレシピを確定','save-import','','primary'):''));
    photoReaders=batch.map((b,i)=>b.r?bindPhotoPanel(i,b.r,d.mode==='manual'?pendingPhoto:null):null);
    return true
  }
  if(a==='save-import'){
    if(!batch)throw Error('取込内容を確認してください');
    const rows=[];
    for(const [i,b] of batch.entries()){
      if(!b.r)continue;
      let r=b.r;
      if(r.servings==null){
        const servings=nval('ai-serv'+i);
        if(!(servings>0)||!Number.isFinite(servings)||servings>1e8){$('ai-serv'+i)?.focus();throw Error(r.name+'：基準人数を入力してください')}
        r=recipe({...r,servings,sourceServingsUnknown:true})
      }
      const mode=val('dup'+i)||'skip';
      const change=await photoReaders[i]();
      if(change.photoChanged)r={...r,photoInfo:change.photoInfo};
      rows.push({...change,r,mode,preservePersonal:!d.edit,expected:d.edit&&d.mode==='manual'&&mode==='update'?d.r.revision:undefined})
    }
    const extras=[['drafts','delete','editor']];
    await saveQueue;
    await saveBatch(rows,extras);
    d=undefined;
    pendingPhoto=undefined;
    await refresh();
    close();
    go('recipes');
    notice('取込処理が完了しました');
    return true
  }
  return false
}
export function resetEditor(){
  d=undefined;
  pendingPhoto=undefined
}
