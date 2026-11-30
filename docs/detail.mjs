import {photoDialog,savePhoto} from './photos.mjs';
import {sourceLink} from './external.mjs';
import {S,h,$,val,nval,ck,btn,input,select,area,check,modal,close,notice,refresh,copy,section,empty,setting,pref,change,art,link,go,current,live} from './ui.mjs';
import {fields,ratings,fmt,scale,adjust,uid,today,amountText,copyMeal,remaining,convert,norm,foodName} from './core.mjs';
import {saveBatch,write} from './db.mjs';
import {openEdit} from './editor.mjs';
const working=()=>Object.keys(S.amounts).length?adjust(current(),S.amounts):current();
function nutrition(r){
  const n=scale(r,S.basis==='portion'?1:S.portions),energy=[n.protein,n.fat,n.carbohydrate];
  return '<div class="panel stack"><div class="chips">'+btn('1食分','basis','portion',S.basis==='portion'?'active':'')
    +btn('全量（'+fmt(S.portions)+'人分）','basis','all',S.basis==='all'?'active':'')+'</div><div class="stats">'
    +Object.entries(n).map(([k,v])=>'<div><small>'+fields[k]+'</small><b>'+fmt(v,k)+'</b><small>'+(k==='kcal'?'kcal':'g')+'</small></div>').join('')+'</div><small>'+(r.nutrition.estimated?'概算 ／ ':'')
    +h(r.nutrition.source??'出典未登録')+'</small>'+(r.nutrition.calculationStatus==='partial'?'<small>未計測あり。既知分の小計：'
    +Object.entries(r.nutrition.knownSubtotal??{}).filter(([,v])=>v!=null).map(([k,v])=>fields[k]+' '+fmt(v*(S.basis==='portion'?1:S.portions)/r.servings,k)+(k==='kcal'?'kcal':'g')).join(' ／ ')+'</small>':'')+(energy.every(v=>v!=null)&&energy.some(v=>v>0)?'<small>PFCエネルギー比（参考）　'
    +energy.map((v,i)=>Math.round(100*v*[4,9,4][i]/(energy[0]*4+energy[1]*9+energy[2]*4))+'%').join(' ／ ')+'</small>':'')+'</div>'
}
export function detail(){
  const r=working();
  if(!r||r.deletedAt)return empty('レシピが見つかりません。');
  const logs=S.data.cookLogs.filter(l=>l.recipeId===r.id);
  return link('一覧へ戻る','recipes')+'<div class="section"><small>'+h(r.category.join(' ／ '))+'</small><h1>'+h(r.name)+'</h1></div>'
    +'<button class="photo-edit" data-act="photo-edit" aria-label="写真を登録・変更">'+art(r,true)+'</button>'+(sourceLink(r)?'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+h(sourceLink(r))+'">'+h(r.source.description||'出典サイト')+'を開く</a>':'')+'<div class="chips section">'
    +btn('調理開始・再開','start-cook','','primary')
    +btn('カロミルコピー','calcopy')
    +btn(r.favorite?'お気に入り済み':'お気に入り','favorite',r.id)
    +btn('献立に追加','plan-new',r.id)+'</div>'
    +section('栄養成分',nutrition(r),btn('栄養補完プロンプト','nut-prompt'))
    +'<p class="meta">1食の原価 '+(r.costJPY!=null?fmt(r.costJPY/r.servings)+'円':r.costSubtotal!=null?'既知分 '+fmt(r.costSubtotal/r.servings)+'円 ／ 未計測 '+h(r.costMissing)+'材料':'未計測')+'</p>'
    +section('材料','<div class="panel">'+input('表示人数（基準 '+r.servings+'人分）','serv',S.portions,'number','min=".01" step="any"')+'<small>調理時間 '
    +h(r.cookingTimeMinutes??'不明')+'分 ／ '
    +h(r.cookingMethods.join('・'))+'</small>'
    +r.ingredients.map((i,n)=>'<label class="check line"><input type="checkbox" '+(S.ticked?.has(n)?'checked':'')+' data-tick="'+n+'"><strong>'
    +h(i.name)+'</strong>'
    +h(amountText(i,S.portions/r.servings))+(i.optional?'（任意）':'')+'</label>').join('')+'<div class="chips">'
    +btn('材料の分量を試算','trial')+(Object.keys(S.amounts).length?btn('試算を保存','apply-trial')+btn('アレンジとして保存','variant')+btn('元の分量へ','reset-trial'):'')+'</div></div>')
    +section('作り方','<ol class="panel" style="padding-left:2.5rem">'
    +r.steps.map(s=>'<li class="line">'+h(s.instruction)+'</li>').join('')+'</ol>')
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
    +r.ingredients.map(i=>'<p>'+h(i.name)+'　'+h(amountText(i,c.servings/r.servings))+'</p>').join('')+'</div>')
}
export function tick(){
  if(!$('timers'))return;
  const c=session();
  if(c)$('timers').innerHTML=Object.entries(c.timers).map(([k,t])=>'<p>工程 '+(+k+1)+'　<b>'+Math.floor(remaining(t)/60)+':'+String(remaining(t)%60).padStart(2,'0')+'</b>　'+(remaining(t)===0?'終了':t.end?'計測中':'停止中')+'</p>').join('')
}
export async function detailAction(a,id){
  const r=current(id||S.id);
  if(a==='photo-edit')photoDialog(current());
 else if(a==='photo-save')await savePhoto();
 else if(a==='nut-prompt')await copy('次のレシピの未計測栄養素を根拠付きで推定し、既存の掲載値は維持してください。推定はestimated:true、根拠不足はnull。nutritionは基準人数分の全量。recipe-lab-v1 JSONのみ。\n'+JSON.stringify(working()),true);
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
