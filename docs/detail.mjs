import {photoDialog,savePhoto} from './photos.mjs';
import {ingredientPurpose,ingredientPurposeGroups} from './ingredients.mjs';
import {sourceLink} from './external.mjs';
import {S,h,$,val,nval,ck,btn,input,select,area,check,modal,close,notice,refresh,copy,chatGPTLink,section,empty,setting,pref,change,art,link,go,current,live} from './ui.mjs';
import {fields,ratings,fmt,scale,adjust,uid,today,amountText,copyMeal,remaining,convert,norm,foodName,parseImport} from './core.mjs';
import {saveBatch,write} from './db.mjs';
import {openEdit} from './editor.mjs';
const working=()=>Object.keys(S.amounts).length?adjust(current(),S.amounts):current();
export function mergeNutrition(base,incoming){
  const key=i=>JSON.stringify([norm(i.name),i.amount??null,norm(i.unit),!!i.optional]);
  if(norm(base.name)!==norm(incoming.name)||base.servings!==incoming.servings||base.ingredients.length!==incoming.ingredients.length||base.ingredients.some((i,n)=>key(i)!==key(incoming.ingredients[n])))throw Error('料理名・基準人数・材料名・分量・単位・順序が元レシピと一致しません。元のプロンプトからやり直してください。');
  const r=structuredClone(base),changes=[];
  function merge(target,source,label){
    for(const k in fields){
      const v=source?.[k];
      if(target[k]!=null||v==null)continue;
      if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1e8)throw Error(label+'の栄養値が不正です');
      target[k]=v;target.estimated=true;
      target.estimatedFields={...(target.estimatedFields??{}),[k]:true};
      const evidence=source?.estimateSources?.[k]??source?.source??source?.reason;
      target.estimateSources={...(target.estimateSources??{}),[k]:typeof evidence==='string'?evidence.slice(0,2000):'AI推定（根拠の記載なし）'};
      changes.push({label,k,value:v,source:target.estimateSources[k]});
    }
  }
  r.ingredients.forEach((i,n)=>{i.nutrition??={};merge(i.nutrition,incoming.ingredients[n].nutrition,i.name+'（'+(n+1)+'）')});
  r.nutrition??={};merge(r.nutrition,incoming.nutrition,'レシピ全量');
  const required=r.ingredients.filter(i=>!i.optional),subtotal={};
  for(const k in fields){
    const values=required.map(i=>i.nutrition?.[k]);
    subtotal[k]=values.some(v=>v!=null)?values.reduce((s,v)=>s+(v??0),0):null;
    if(required.length&&values.every(v=>v!=null)&&r.nutrition[k]==null)merge(r.nutrition,{[k]:subtotal[k],source:'必須材料の登録分量から合計（AI補完を含む場合あり）'},'レシピ全量');
  }
  if(changes.length){
    r.nutrition.knownSubtotal=subtotal;
    r.nutrition.calculationStatus=Object.keys(fields).some(k=>r.nutrition[k]==null)?'partial':'complete';
  }
  return {r,changes};
}
let nutPreview=null;
function originalForNutrition(){
  if(Object.keys(S.amounts).length)throw Error('分量の試算中です。試算を保存するか、元の分量へ戻してから栄養補完してください。');
  const r=current();
  if(!r||r.deletedAt)throw Error('レシピが見つかりません');
  return r;
}
function nutritionPrompt(r){
  const data={schema:'recipe-lab-v1',schemaVersion:1,name:r.name,servings:r.servings,ingredients:r.ingredients.map(i=>({name:i.name,amount:i.amount,unit:i.unit,optional:!!i.optional,nutritionBasis:'ingredientAmount',nutrition:i.nutrition})),steps:r.steps.map(s=>({instruction:s.instruction})),nutritionBasis:'recipeTotal',nutrition:r.nutrition};
  return '次のレシピの未計測栄養素を根拠付きで推定してください。既存の数値（0を含む）は変更しない。料理名・人数・材料の順序・名前・分量・単位・任意区分を維持。材料栄養は登録分量、全量栄養は基準人数分（任意材料を除く）。推定値はestimated:true、estimateSourcesに栄養素ごとの根拠を文字列で記載し、不明はnull。recipe-lab-v1 JSONオブジェクト1個をJSONコードブロックで返す。\n'+JSON.stringify(data);
}
function nutritionImportDialog(raw=''){
  const r=originalForNutrition();
  nutPreview=null;
  modal('栄養補完JSONを貼り付け','<p>'+h(r.name)+' ／ 基準 '+h(r.servings)+'人分</p><p>ChatGPTの回答を貼り付けてください。登録済みの値（0を含む）は変更しません。</p>'+area('ChatGPTの回答JSON','nut-json',raw)+btn('補完結果を確認','nut-preview','','primary')+'<small>料理名・材料・分量・人数が異なるJSONは反映できません。</small>');
}
function nutrition(r){
  const n=scale(r,S.basis==='portion'?1:S.portions),energy=[n.protein,n.fat,n.carbohydrate];
  return '<div class="panel stack nutrition-summary"><div class="chips">'+btn('1食分','basis','portion',S.basis==='portion'?'active':'')
    +btn('全量（'+fmt(S.portions)+'人分）','basis','all',S.basis==='all'?'active':'')+'</div><div class="stats">'
    +Object.entries(n).map(([k,v])=>'<div><small>'+fields[k]+'</small><b>'+fmt(v,k)+'</b><small>'+(k==='kcal'?'kcal':'g')+'</small></div>').join('')+'</div><small>'+(r.nutrition.estimatedFields&&Object.keys(r.nutrition.estimatedFields).length?'AI推定を含む ／ ':r.nutrition.estimated?'概算 ／ ':'')
    +h(r.nutrition.source??'出典未登録')+'</small>'+(r.nutrition.calculationStatus==='partial'?'<small>未計測あり。既知分の小計：'
    +Object.entries(r.nutrition.knownSubtotal??{}).filter(([,v])=>v!=null).map(([k,v])=>fields[k]+' '+fmt(v*(S.basis==='portion'?1:S.portions)/r.servings,k)+(k==='kcal'?'kcal':'g')).join(' ／ ')+'</small>':'')+(energy.every(v=>v!=null)&&energy.some(v=>v>0)?'<small>PFCエネルギー比（参考）　'
    +energy.map((v,i)=>Math.round(100*v*[4,9,4][i]/(energy[0]*4+energy[1]*9+energy[2]*4))+'%').join(' ／ ')+'</small>':'')+'</div>'
}
const costKeys={electricity:'電気代',gas:'ガス代',water:'水道代'};
const money=v=>v==null?'未設定':Math.round(v).toLocaleString('ja-JP')+'円';
function costPanel(r){
 const c=r.costBreakdown??{}, raw=r.costJPY??null;
 const vals=Object.keys(costKeys).map(k=>c[k]??null);
 const known=vals.reduce((a,b)=>a+(b??0),0);
 const total=raw!=null&&vals.every(v=>v!=null)?raw+known:null;
 return section('調理原価','<div class="panel stack"><small>基準 '+h(r.servings)+'人分・1回の調理（概算）</small><div class="stats"><div><small>合計</small><b>'+money(total)+'</b></div><div><small>1食あたり</small><b>'+money(total==null?null:total/r.servings)+'</b></div><div><small>100gあたり</small><b>'+money(total!=null&&c.finishedGrams>0?total*100/c.finishedGrams:null)+'</b></div></div><div class="line">原材料費　'+money(raw)+'</div>'+Object.entries(costKeys).map(([k,l])=>'<div class="line">'+l+'　'+money(c[k])+'</div>').join('')+'<small>使用しない項目は0円を入力。不明は空欄。光熱費は人数比例ではありません。</small>'+btn('原価を編集・試算','cost-edit')+'</div>');
}
function costDialog(r){
 const c=r.costBreakdown??{};
 modal('調理原価（基準 '+r.servings+'人分）',input('原材料費の合計（円）','cost-raw',r.costJPY,'number','min="0" step="any"')+
 '<details><summary>食材別原価（任意材料を除く）</summary>'+r.ingredients.map((i,n)=>input(i.name+(i.optional?'（任意）':'')+'・登録分量の円','cost-ing'+n,i.costJPY,'number','min="0" step="any"')).join('')+btn('食材マスターから価格を取得','cost-master')+btn('食材別原価を合計','cost-sum')+'</details>'+
 Object.entries(costKeys).map(([k,l])=>input(l+'（円）','cost-'+k,c[k],'number','min="0" step="any"')).join('')+
 input('完成重量（g）','cost-grams',c.finishedGrams,'number','min="0" step="any"')+
 '<details><summary>電気代の計算補助</summary>'+input('平均消費電力（W）','cost-watts',800,'number','min="0" step="any"')+input('使用時間（分）','cost-minutes',r.cookingTimeMinutes,'number','min="0" step="any"')+input('電力単価（円/kWh）','cost-rate',31,'number','min="0" step="any"')+btn('電気代に計算結果を入力','cost-calc')+'</details><details><summary>ガス代の計算補助</summary>'+input('平均ガス消費量（m³/h）','cost-gas-rate',0.2,'number','min="0" step="any"')+input('使用時間（分）','cost-gas-min',r.cookingTimeMinutes,'number','min="0" step="any"')+input('ガス単価（円/m³）','cost-gas-unit',160,'number','min="0" step="any"')+btn('ガス代に計算結果を入力','cost-gas-calc')+'</details><details><summary>水道代の計算補助</summary>'+input('使用水量（L）','cost-liters',10,'number','min="0" step="any"')+input('上下水道単価（円/m³）','cost-water-unit',300,'number','min="0" step="any"')+btn('水道代に計算結果を入力','cost-water-calc')+'</details><small>平均消費電力は機種・加熱方式に合わせて変更してください。</small>'+btn('保存','cost-save','','primary'));
}
function costNumber(id){const v=nval(id);if(v!=null&&(!Number.isFinite(v)||v<0||v>1e8))throw Error('原価・使用量は0以上の有効な数値を入力してください');return v;}
function ingredientGroups(r,servings,ticks){
  return '<div class="ingredient-groups">'+ingredientPurposeGroups(r).map(({purpose,items})=>
    '<section class="ingredient-purpose-group"><h3>'+h(purpose)+'</h3>'+items.map(({ingredient:i,index:n})=>{
      const body='<span class="ingredient-name"><strong>'+h(i.name)+'</strong>'+(i.optional?'<small>（任意）</small>':'')+'</span><span class="ingredient-amount">'+h(amountText(i,servings/r.servings))+'</span>';
      return ticks?'<label class="check ingredient-purpose-row"><input type="checkbox" '+(S.ticked?.has(n)?'checked':'')+' data-tick="'+n+'">'+body+'</label>':'<div class="ingredient-purpose-row">'+body+'</div>';
    }).join('')+'</section>').join('')+'</div>';
}
let purposeDraft;
function purposeDialog(r){
  purposeDraft={id:r.id,revision:r.revision,defaults:r.ingredients.map((_,n)=>ingredientPurpose(r,n))};
  const opts=[...new Set([...purposeDraft.defaults,'主な材料','具材用','下味用','味付け用','たれ・ソース用','調理用油','衣・揚げ用','仕上げ用','食べる直前に加える','用途未指定'])];
  modal('材料の用途を編集','<small>材料ごとに用途を入力してください。同じ用途はまとめて表示されます。空欄は自動分類に戻ります。分量や栄養値は変更しません。</small><datalist id="purpose-options">'+opts.map(p=>'<option value="'+h(p)+'"></option>').join('')+'</datalist>'+r.ingredients.map((i,n)=>input(i.name+' ／ '+amountText(i),'purpose'+n,typeof i.purpose==='string'?i.purpose:purposeDraft.defaults[n],'text','list="purpose-options" maxlength="80"')).join('')+btn('用途を保存','purpose-save','','primary'));
}
export function detail(){
  const r=working();
  if(!r||r.deletedAt)return empty('レシピが見つかりません。');
  const logs=S.data.cookLogs.filter(l=>l.recipeId===r.id);
  return link('一覧へ戻る','recipes')+'<div class="section"><small>'+h(r.category.join(' ／ '))+'</small><h1>'+h(r.name)+'</h1><div class="recipe-detail-meta"><span>'+h(r.cookingTimeMinutes??'不明')+'分</span><span>基準 '+h(r.servings)+'人分</span><span>材料 '+r.ingredients.length+'種</span></div></div>'
    +'<button class="photo-edit" data-act="photo-edit" aria-label="写真を登録・変更">'+art(r,true)+'</button>'+(sourceLink(r)?'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+h(sourceLink(r))+'">'+h(r.source.description||'出典サイト')+'を開く</a>':'')+'<div class="detail-actions">'
    +btn('調理開始・再開','start-cook','','primary')
    +btn(r.favorite?'お気に入り済み':'お気に入り','favorite',r.id)
    +btn('献立に追加','plan-new',r.id)+'</div>'
    +section('材料','<div class="panel">'+input('表示人数（基準 '+r.servings+'人分）','serv',S.portions,'number','min=".01" step="any"')+'<small>調理時間 '
    +h(r.cookingTimeMinutes??'不明')+'分 ／ '
    +h(r.cookingMethods.join('・'))+'</small>'
    +ingredientGroups(r,S.portions,true)+'<div class="chips ingredient-tools">'+btn('材料の用途を編集','purpose-edit')
    +btn('材料の分量を試算','trial')+(Object.keys(S.amounts).length?btn('試算を保存','apply-trial')+btn('アレンジとして保存','variant')+btn('元の分量へ','reset-trial'):'')+'</div></div>')
    +section('作り方','<ol class="panel" style="padding-left:2.5rem">'
    +r.steps.map(s=>'<li class="line">'+h(s.instruction)+'</li>').join('')+'</ol>')
    +section('栄養成分',nutrition(r)+btn('カロミルコピー','calcopy')+'<details class="ai-nutrition" '+(Object.keys(fields).some(k=>r.nutrition[k]==null)||r.ingredients.some(i=>Object.keys(fields).some(k=>i.nutrition?.[k]==null))?'open':'')+'><summary>AI栄養補完</summary><div class="stack"><small>1. プロンプトをコピーしてChatGPTに送信　2. 回答JSONを貼り付けて確認・反映</small><div class="chips">'+btn('指示文をコピー','nut-prompt')+chatGPTLink+btn('回答JSONを貼り付け','nut-import','','primary')+'</div></div></details>')
    +costPanel(r)
    +section('メモ・調理履歴','<div class="panel">'+h(r.notes||'メモ未登録')
    +Object.entries(ratings).map(([k,l])=>'<div class="meta">'+l+'　'+h(r.rating[k]??'未評価')+'</div>').join('')
    +logs.map(l=>'<p class="line">'+h(l.date)+' ／ '+fmt(l.servings)+'人分　'+h(l.notes)+' '
    +Object.entries(l.ratings??{}).filter(([,v])=>v!=null).map(([k,v])=>h(ratings[k])+' '+h(v)).join(' ／ ')+'</p>').join('')+'</div>')+'<details class="section"><summary>出典・編集・管理</summary><p>'
    +h(r.source?.description??r.source??'出典未登録')+'</p><div class="chips">'
    +btn('編集','edit')
    +btn('複製','duplicate')
    +btn('写真を削除','remove-photo')
    +btn('ゴミ箱へ','trash')+'</div>'
    +S.data.revisions.filter(x=>x.recipeId===r.id).map(x=>'<p>編集履歴 v'+h(x.snapshot.revision)+'　'+h(x.snapshot.name)+'　'+h(x.createdAt)+'</p>').join('')+'</details>'
}
export function bindDetail(){
  change('serv',()=>{
    const n=nval('serv');
    if(n>0&&n<=10000)S.portions=n;else notice('人数は正の数で指定してください');
    S.draw()
  });
  document.querySelectorAll('[data-tick]').forEach(el=>el.onchange=()=>{
    S.ticked??=new Set();
    el.checked?S.ticked.add(+el.dataset.tick):S.ticked.delete(+el.dataset.tick)
  })
}
let allSteps=false,lock=null;
const cookKey=()=>'cook:'+S.id;
const session=()=>setting(cookKey(),null);
export async function releaseLock(){
  if(lock)await lock.release().catch(()=>{});
  lock=null
}
export function cooking(){
  const c=session();
  if(!c)return btn('調理を開始','start-cook');
  const r=c.snapshot,s=r.steps[c.step],time=s.durationSeconds??s.durationRangeSeconds?.[0]??0;
  return link('レシピ詳細','detail/'+encodeURIComponent(r.id))+'<h1>'+h(r.name)+'</h1><div class="panel"><div class="between"><small>工程 '+(c.step+1)+' / '
    +r.steps.length+'</small>'
    +btn(allSteps?'1工程表示':'全工程','all-steps')+'</div>'+(allSteps?r.steps.map((s,i)=>'<p class="line">'+(i+1)+'　'+h(s.instruction)+'</p>').join(''):'<p class="reader">'+h(s.instruction)+'</p>')+'<div class="meta">'
    +[s.powerWatts?s.powerWatts+'W':'',s.temperatureC?s.temperatureC+'℃':'',s.durationRangeSeconds?s.durationRangeSeconds.join('〜')+'秒':time?time+'秒':'',s.warning].filter(Boolean).map(h).join(' ／ ')+'</div><div class="chips">'+(c.step?btn('前の工程','step-prev'):'')+(c.step<r.steps.length-1?btn('次の工程','step-next','','primary'):btn('調理を完了','cook-finish','','primary'))+'</div></div>'
    +section('工程タイマー','<div class="panel stack">'
    +input('この工程の秒数','timer-seconds',c.timers[c.step]?.duration??time,'number','min="1" max="86400"')+'<div class="chips">'
    +btn('開始・再開','timer-start')
    +btn('一時停止','timer-pause')
    +btn('リセット','timer-reset')+'</div><div id="timers"></div><small>残り時間は終了時刻から計算します。バックグラウンド通知・音は保証されません。</small>'+('wakeLock'in navigator?btn('画面を点灯したままにする','wake'):'<small>このブラウザは画面点灯の維持に未対応です。</small>')+'</div>')
    +section('材料（'+fmt(c.servings)+'人分）','<div class="panel">'
    +ingredientGroups(r,c.servings,false)+'</div>')
}
export function tick(){
  if(!$('timers'))return;
  const c=session();
  if(c)$('timers').innerHTML=Object.entries(c.timers).map(([k,t])=>'<p>工程 '+(+k+1)+'　<b>'+Math.floor(remaining(t)/60)+':'+String(remaining(t)%60).padStart(2,'0')+'</b>　'+(remaining(t)===0?'終了':t.end?'計測中':'停止中')+'</p>').join('')
}
export async function detailAction(a,id){
  const r=current(id||S.id);
  if(a==='purpose-edit'){if(Object.keys(S.amounts).length)throw Error('分量の試算を終了してから用途を編集してください');purposeDialog(current());}
 else if(a==='purpose-save'){
    const base=current(),draft=purposeDraft;
    if(!draft||draft.id!==base.id||draft.revision!==base.revision)throw Error('レシピが変更されました。もう一度開いてください');
    const ingredients=base.ingredients.map((i,n)=>{const x={...i},p=val('purpose'+n).trim();if(p)x.purpose=p;else{delete x.purpose;delete x.group;}return x;});
    await saveBatch([{r:{...base,ingredients},mode:'update',expected:base.revision}]);purposeDraft=null;await refresh();close();S.draw();notice('材料の用途を保存しました');
 }
 else if(a==='cost-edit'){if(Object.keys(S.amounts).length)throw Error('分量の試算を終了してから原価を編集してください');costDialog(current());}
 else if(a==='cost-calc'){const vs=['cost-watts','cost-minutes','cost-rate'].map(costNumber);if(vs.some(v=>v==null))throw Error('電力・時間・単価を入力してください');$('cost-electricity').value=String(Math.round(vs[0]/1000*vs[1]/60*vs[2]*100)/100);}
 else if(a==='cost-master'||a==='cost-sum'){
 const base=current();
 if(a==='cost-master')base.ingredients.forEach((i,n)=>{const f=S.data.foods.find(x=>[x.name,...(x.aliases??[])].some(name=>norm(name)===norm(i.name)));const used=f?convert(i.amount,i.unit,f.basisUnit,i.conversion):null;if(f&&used!=null&&f.price!=null&&f.basisAmount>0)$('cost-ing'+n).value=String(Math.round(f.price*used/f.basisAmount*100)/100);});
 const values=base.ingredients.map((i,n)=>i.optional?0:costNumber('cost-ing'+n));
 $('cost-raw').value=values.some(v=>v==null)?'':String(Math.round(values.reduce((a,b)=>a+b,0)*100)/100);
 if(values.some(v=>v==null))notice('未設定の必須食材があります');
 }
 else if(a==='cost-gas-calc'||a==='cost-water-calc'){
 const gas=a==='cost-gas-calc',vs=(gas?['cost-gas-rate','cost-gas-min','cost-gas-unit']:['cost-liters','cost-water-unit']).map(costNumber);
 if(vs.some(v=>v==null))throw Error('使用量・時間・単価を入力してください');
 $('cost-'+(gas?'gas':'water')).value=String(Math.round((gas?vs[0]*vs[1]/60*vs[2]:vs[0]/1000*vs[1])*100)/100);
 }
 else if(a==='cost-save'){const base=current();const costBreakdown=Object.fromEntries(Object.keys(costKeys).map(k=>[k,costNumber('cost-'+k)]));costBreakdown.finishedGrams=costNumber('cost-grams');await saveBatch([{r:{...base,ingredients:base.ingredients.map((i,n)=>({...i,costJPY:costNumber('cost-ing'+n)})),costJPY:costNumber('cost-raw'),costBreakdown},mode:'update',expected:base.revision}]);await refresh();close();S.draw();notice('調理原価を保存しました');}
 else if(a==='photo-edit')photoDialog(current());
 else if(a==='photo-save')await savePhoto();
 else if(a==='nut-prompt')await copy(nutritionPrompt(originalForNutrition()),true);
 else if(a==='nut-import')nutritionImportDialog();
 else if(a==='nut-preview'){
    const base=originalForNutrition(),raw=val('nut-json'),rows=parseImport(raw);
    if(rows.length!==1||!rows[0].r)throw Error(rows[0]?.error??'1件分のレシピJSONを貼り付けてください');
    const result=mergeNutrition(base,rows[0].r);
    nutPreview={id:base.id,revision:base.revision,raw,...result};
    modal('栄養補完の確認','<p>'+h(base.name)+' ／ 基準 '+h(base.servings)+'人分</p><p>'+result.changes.length+'項目を補完します。登録済みの値・写真・評価・調理履歴は維持します。</p>'
      +result.changes.map(x=>'<div class="line"><b>'+h(x.label)+' ／ '+h(fields[x.k])+'</b><p>不明 → '+fmt(x.value,x.k)+' '+(x.k==='kcal'?'kcal':'g')+'（推定・計算）</p><small>'+h(x.source)+'</small></div>').join('')
      +(result.changes.length?btn('既存レシピに反映する','nut-apply','','primary'):'<p>新しく補完できる栄養値はありません。</p>')+btn('貼り付け画面へ戻る','nut-back'));
  }
 else if(a==='nut-back')nutritionImportDialog(nutPreview?.raw??'');
 else if(a==='nut-apply'){
    const base=originalForNutrition(),p=nutPreview;
    if(!p||p.id!==base.id||p.revision!==base.revision||!p.changes.length)throw Error('レシピが変更されました。もう一度確認してください');
    await saveBatch([{r:p.r,mode:'update',expected:base.revision,preservePersonal:true}]);
    nutPreview=null;
    await refresh();
    close();S.draw();notice('栄養値を'+p.changes.length+'項目補完しました');
  }
 else if(a==='favorite'){
    await saveBatch([{r:{...r,favorite:!r.favorite},mode:'update',expected:r.revision}]);
    await refresh();
    S.draw()
  }
 else if(a==='basis'){
    S.basis=id;
    S.draw()
  }
 else if(a==='calcopy')await copy(copyMeal(working(),S.basis==='portion'?1:S.portions));
 else if(a==='edit'||a==='duplicate')openEdit(current(),a==='duplicate');
 else if(a==='trial'){
    const w=working();
    modal('材料別の分量を試算','<p>基準 '+w.servings+'人分の使用量。個別成分がない項目は未計測になります。</p>'
      +w.ingredients.map((i,n)=>input(i.name+'（'+i.unit+'）','trial'+n,i.amount,'number','min="0" step="any"')).join('')
      +btn('試算を表示','trial-show','','primary'))
  }
 else if(a==='trial-show'){
    const next={};
    current().ingredients.forEach((i,n)=>{
      const x=nval('trial'+n);
      if(x<0)throw Error('分量は0以上です');
      if(x!==i.amount)next[n]=x
    });
    S.amounts=next;
    close();
    S.draw()
  }
 else if(a==='reset-trial'){
    S.amounts={};
    S.draw()
  }
 else if(a==='variant'){
    openEdit(working(),true)
  }
 else if(a==='apply-trial'){
    if(confirm('試算を元レシピに保存しますか？')){
      await saveBatch([{r:working(),mode:'update',expected:current().revision}]);
      S.amounts={};
      await refresh();
      S.draw()
    }
  }
 else if(a==='trash'){
    if(confirm('このレシピをゴミ箱に移動しますか？')){
      await saveBatch([{r:{...current(),deletedAt:new Date().toISOString()},mode:'update',expected:current().revision}]);
      await refresh();
      go('recipes')
    }
  }
 else if(a==='remove-photo'){
    if(confirm('このレシピの写真を削除しますか？')){
      await saveBatch([{r:{...current(),photoInfo:null},mode:'update',expected:current().revision}],S.data.images.filter(x=>x.recipeId===S.id).map(x=>['images','delete',x.id]));
      await refresh();
      S.draw()
    }
  }
 else if(a==='start-cook'){
    if(!session())await pref(cookKey(),{id:uid(),step:0,servings:S.portions,snapshot:working(),timers:{}});
    go('cook/'+encodeURIComponent(S.id))
  }
 else if(a==='all-steps'){
    allSteps=!allSteps;
    S.draw()
  }
 else if(a==='step-next'||a==='step-prev'){
    const c=structuredClone(session());
    c.step=Math.min(c.snapshot.steps.length-1,Math.max(0,c.step+(a==='step-next'?1:-1)));
    await pref(cookKey(),c);
    S.draw()
  }
 else if(a.startsWith('timer-')){
    const c=structuredClone(session()),n=nval('timer-seconds'),s=c.step,t=c.timers[s]??{duration:n,left:n};
    if(a==='timer-start'){
      if(t.end&&remaining(t)>0)return true;
      if(!t.left||!c.timers[s])t.left=n;
      if(!(t.left>0&&t.left<=86400))throw Error('1〜86400秒で入力してください');
      t.end=Date.now()+t.left*1000
    }else if(a==='timer-pause'){
      t.left=remaining(t);
      t.end=null
    }else{
      if(!(n>0&&n<=86400))throw Error('秒数を確認してください');
      Object.assign(t,{duration:n,left:n,end:null})
    }
    c.timers[s]=t;
    await pref(cookKey(),c);
    tick()
  }
 else if(a==='wake'){
    lock=await navigator.wakeLock.request('screen');
    notice('画面の点灯維持を開始しました')
  }
 else if(a==='cook-finish'){
    modal('調理の記録',input('調理日','log-date',today(),'date')
      +Object.entries(ratings).map(([k,l])=>select(l,'log'+k,[['','未評価'],1,2,3,4,5],'')).join('')
      +area('次回の改善メモ','log-note','')
      +check('換算できる必須材料を既知在庫から減算','consume',false)
      +btn('完了を記録','log-save','','primary'))
  }
 else if(a==='log-save'){
    const c=session();
    if(!c)return true;
    const date=val('log-date');
    if(!date)throw Error('日付を入力してください');
    const rat=Object.fromEntries(Object.keys(ratings).map(k=>[k,nval('log'+k)])),ops=[['cookLogs','add',{id:c.id,recipeId:S.id,recipeRevision:c.snapshot.revision,snapshot:c.snapshot,servings:c.servings,date,ratings:rat,notes:val('log-note')}],['settings','delete',cookKey()]];
    if(ck('consume')){
      const pantry=structuredClone(S.data.pantry);
      for(const i of c.snapshot.ingredients.filter(i=>!i.optional&&i.amount!=null)){
        let need=i.amount*c.servings/c.snapshot.servings;
        for(const p of pantry.filter(p=>foodName(p.name,S.data.foods)===foodName(i.name,S.data.foods)&&!p.isStaple&&p.quantity!=null)){
          const avail=convert(p.quantity,p.unit,i.unit,i.conversion);
          if(avail==null)continue;
          const used=Math.min(need,avail);
          p.quantity-=convert(used,i.unit,p.unit,i.conversion);
          need-=used;
          ops.push(['pantry','put',p])
        }
      }
    }
    await write(ops);
    await refresh();
    close();
    go('detail/'+encodeURIComponent(S.id));
    notice('調理履歴に保存しました')
  }
 else return false;
  return true
}
