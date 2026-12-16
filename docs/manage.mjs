import {S,h,$,val,nval,ck,btn,input,select,area,check,modal,close,notice,refresh,commit,download,copy,section,empty,setting,pref,live,change,current,clearImages} from './ui.mjs';
import {backup,validateBackup,restore,stores,saveBatch,write} from './db.mjs';
import {fields,fmt,scale,uid,today,norm,totalCost} from './core.mjs';
import {resetEditor} from './editor.mjs';
const labels=['レシピ','食材','写真','調理履歴','献立','在庫','買い物','編集履歴','設定','下書き'];
export function appearance(){
  const t=setting('theme','system');
  document.documentElement.dataset.theme=t==='system'?(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'):t;
  document.documentElement.style.fontSize=setting('large',false)?'19px':'16px';
  document.documentElement.dataset.reduced=String(setting('reduce',false))
}
export function settings(){
  const t=setting('thresholds',{kcal:300,protein:20,time:10,cost:250}),goals=setting('targets',{});
  return '<h1>設定</h1><div class="stack"><details open><summary>表示と操作</summary>'
    +select('配色','theme',[['system','端末に合わせる'],['light','ライト'],['dark','ダーク']],setting('theme','system'))
    +select('新しい材料の初期単位','defaultUnit',['g','ml','個','缶','袋','小さじ','大さじ','適量'],setting('defaultUnit','g'))
    +check('文字を大きくする','large',setting('large',false))
    +check('動きを減らす','reduce',setting('reduce',false))+'</details><details><summary>栄養目標・検索の基準</summary><h3>1日の計画目標</h3><div class="formgrid">'
    +Object.entries(fields).map(([k,l])=>input(l,'goal'+k,goals[k],'number','min="0" step="any"')).join('')+'</div><h3>クイック条件</h3><div class="formgrid">'
    +Object.entries({kcal:'カロリー上限',protein:'タンパク質下限',time:'時間上限（分）',cost:'原価上限（円）'}).map(([k,l])=>input(l,'threshold'+k,t[k],'number','min="0" step="any"')).join('')+'</div>'
    +btn('基準を保存','targets')+'</details><div class="panel stack"><h2>バックアップ・復元</h2><p>端末内に保存しています。機種変更・ブラウザのデータ消去前に、写真を含む全体バックアップを保存してください。</p><small>レシピ '
    +live().length+'件 ／ 最終書出し '
    +h(setting('lastBackup','未実施'))+'</small><div class="chips">'
    +btn('全体バックアップ','backup')
    +btn('レシピのみ書出し','export')+'</div>'
    +input('復元するバックアップを選択','restore-file','','file','accept=".json,application/json"')+'<div class="chips">'
    +btn('保存領域を確認','storage')
    +btn('永続化を依頼','persist')+'</div></div><div class="panel"><h2>ゴミ箱</h2>'+ (S.data.recipes.filter(r=>r.deletedAt).map(r=>'<div class="between line">'+h(r.name)+btn('復元','untrash',r.id)+'</div>').join('')||empty('ゴミ箱は空です。'))+'</div>'
    +section('調理履歴の分析',btn('分析を開く','analytics'))+'<details><summary>操作ガイド・アプリ情報</summary><p>登録で手動入力またはJSONを確認して保存。詳細で人数と1食／全量を選んでカロミルにコピー。献立は食事予定、調理完了は実績です。</p><p>iPhone・iPadではSafariの共有から「ホーム画面に追加」。初回オンライン起動後にオフライン利用できます。端末間の移行は全体バックアップを使用してください。</p><small>Recipe Lab 1.0 ／ JSON v1</small></details></div>'
}
let pending,prepared,foodId;
export function bindManage(){
  for(const id of ['theme','defaultUnit','large','reduce'])change(id,async()=>{
    await pref(id,['theme','defaultUnit'].includes(id)?val(id):ck(id));
    appearance()
  });
  change('restore-file',async()=>{
    const file=$('restore-file').files[0];
    if(!file)return;
    if(file.size>150e6)throw Error('復元上限150MBを超えています');
    pending=await validateBackup(JSON.parse(await file.text()));
    modal('復元内容を確認','<p>統合は同一IDの既存データを優先します。全体復元は現在のデータを置き換えます。</p>'
      +stores.map((s,i)=>'<p>'+labels[i]+'：現在 '+S.data[s].length+'件 ／ 取込 '+pending[s].length+'件（追加 '
      +pending[s].filter(row=>!S.data[s].some(x=>x.id===row.id)).length+'件）</p>').join('')
      +btn('現状をバックアップ','before-backup')
      +btn('追加・統合','restore','merge')
      +btn('全体復元','restore','replace'))
  })
}
function foodForm(f={}){
  foodId=f.id;
  modal('食材マスター','<div class="chips">'+S.data.foods.map(f=>btn(f.name,'food-edit',f.id)).join('')+btn('新規','foods')+'</div>'
    +input('食材名','food-name',f.name)
    +input('別名（カンマ区切り）','food-alias',f.aliases?.join(','))
    +input('商品名・ブランド','food-brand',f.brand)
    +input('基準量','food-basis',f.basisAmount??100,'number','min=".001" step="any"')
    +input('基準単位','food-unit',f.basisUnit??'g')
    +input('基準量あたり購入価格（円）','food-price',f.price,'number','min="0" step="any"')+'<div class="formgrid">'
    +Object.entries(fields).map(([k,l])=>input(l,'food'+k,f.nutrition?.[k],'number','min="0" step="any"')).join('')+'</div>'
    +input('出典・測定日','food-source',f.source)
    +input('売場分類','food-aisle',f.aisle)
    +input('代替食材候補','food-sub',f.substitute)
    +btn('食材を保存','food-save','','primary')
    +btn('代替案を相談する文をコピー','sub-prompt'))
}
function analysis(){
  const logs=S.data.cookLogs,months={},freq={};
  for(const l of logs){
    let key=l.date.slice(0,7);
    months[key]=(months[key]??0)+1;
    for(const n of new Set(l.snapshot.ingredients.map(i=>i.name)))freq[n]=(Object.hasOwn(freq,n)?freq[n]:0)+1
  }
  const avg=nums=>{
    const valid=nums.filter(v=>v!=null);
    return {average:valid.length?valid.reduce((a,v)=>a+v,0)/valid.length:null,missing:nums.length-valid.length}
  };
  return {count:logs.length,months,ingredients:Object.entries(freq).sort((a,b)=>b[1]-a[1]),cost:avg(logs.map(l=>totalCost(l.snapshot)==null?null:totalCost(l.snapshot)/l.snapshot.servings)),nutrition:Object.fromEntries(Object.keys(fields).map(k=>[k,avg(logs.map(l=>scale(l.snapshot,1)[k]))])),top:logs.filter(l=>l.ratings?.taste!=null).sort((a,b)=>b.ratings.taste-a.ratings.taste).slice(0,5).map(l=>({name:l.snapshot.name,value:l.ratings.taste})),logs:logs.map(l=>({date:l.date,name:l.snapshot.name,servings:l.servings,ratings:l.ratings,notes:l.notes}))}
}
export async function manageAction(a,id){
  if(a==='targets'){
    const targets={},thresholds={};
    for(const k in fields){
      targets[k]=nval('goal'+k);
      if(targets[k]<0)throw Error('目標は0以上です')
    }
    for(const k of ['kcal','protein','time','cost']){
      thresholds[k]=nval('threshold'+k);
      if(thresholds[k]==null||thresholds[k]<0)throw Error('基準値を指定してください')
    }
    await write([['settings','put',{id:'targets',value:targets}],['settings','put',{id:'thresholds',value:thresholds}]]);
    await refresh();
    notice('保存しました')
  }
 else if(a==='backup'){
    prepared=await backup();
    modal('全体バックアップ','<p>写真・履歴・設定・下書きも含みます。ファイルサイズ '+fmt(new Blob([JSON.stringify(prepared,null,2)]).size/1024)+' KB</p>'
      +btn('JSONを保存','backup-save','','primary'))
  }
 else if(a==='backup-save'||a==='before-backup'){
    download(a==='backup-save'?prepared:await backup(),'Recipe-Lab-backup-'+today()+'.json');
    await pref('lastBackup',new Date().toLocaleString('ja-JP'));
    if(a==='backup-save'){
      close();
      S.draw()
    }
  }
 else if(a==='export')download({schema:'recipe-lab-v1',schemaVersion:1,recipes:live()},'Recipe-Lab-recipes-'+today()+'.json');
 else if(a==='restore'){
    if(id==='replace'&&!confirm('全10ストアをバックアップの内容で置き換えますか？'))return true;
    await restore(pending,id==='replace');
    pending=null;
    clearImages();
    resetEditor();
    await refresh();
    close();
    S.draw();
    notice('復元しました')
  }
 else if(a==='untrash'){
    const r=current(id);
    await saveBatch([{r:{...r,deletedAt:null},mode:'update',expected:r.revision}]);
    await refresh();
    S.draw()
  }
 else if(a==='storage'){
    const s=await navigator.storage?.estimate?.();
    notice(s?'使用量 '+fmt(s.usage/1048576)+' MB ／ 容量 '+fmt(s.quota/1048576)+' MB':'この端末では取得できません')
  }
 else if(a==='persist')notice(await navigator.storage?.persist?.()?'永続化が許可されました':'永続化は許可されていません');
 else if(a==='foods'||a==='food-edit')foodForm(S.data.foods.find(f=>f.id===id));
 else if(a==='sub-prompt')await copy(val('food-name')+' の代替候補を提案してください。必要量と栄養値は根拠がある場合のみ示してください。');
 else if(a==='food-save'){
    const f={id:foodId??uid(),name:val('food-name').trim(),aliases:val('food-alias').split(/[,、]/).map(x=>x.trim()).filter(Boolean),brand:val('food-brand'),basisAmount:nval('food-basis'),basisUnit:val('food-unit'),nutrition:Object.fromEntries(Object.keys(fields).map(k=>[k,nval('food'+k)])),source:val('food-source'),price:nval('food-price'),substitute:val('food-sub'),aisle:val('food-aisle')};
    if(!f.name||!(f.basisAmount>0)||!f.basisUnit||f.price<0||Object.values(f.nutrition).some(n=>n<0))throw Error('名前・基準量・成分を確認してください');
    await write([['foods','put',f]]);
    await refresh();
    foodForm(f);
    notice('食材を保存しました')
  }
 else if(a==='analytics'){
    const x=analysis();
    modal('調理実績の分析','<h3>調理 '+x.count+'回</h3><p>月別：'+(Object.entries(x.months).map(([m,v])=>h(m)+' '+v+'回').join(' ／ ')||'記録なし')+'</p><p>高評価：'+(x.top.map(o=>h(o.name)+' '+o.value+'/5').join(' ／ ')||'未評価')+'</p><p>頻出食材：'
      +x.ingredients.slice(0,8).map(([n,v])=>h(n)+' '+v+'回').join(' ／ ')+'</p><p>平均原価 '
      +fmt(x.cost.average)+'円 ／ 未計測 '
      +x.cost.missing+'件</p><div>'
      +Object.entries(x.nutrition).map(([k,o])=>'<p>'+fields[k]+'平均 '+fmt(o.average,k)+(k==='kcal'?'kcal':'g')+' ／ 未計測 '+o.missing+'件</p>').join('')+'</div>'
      +btn('分析JSONをコピー','analysis-copy'))
  }
 else if(a==='analysis-copy')await copy(JSON.stringify(analysis(),null,2));else return false;
  return true
}
