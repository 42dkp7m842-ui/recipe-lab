import {S,h,$,val,nval,ck,btn,input,select,area,check,modal,close,notice,refresh,commit,copy,section,empty,setting,pref,live,change,current,art} from './ui.mjs';
import {today,uid,scale,fmt,fields,shopping,stock,convert,amountText,norm,foodName,search,copyMeal} from './core.mjs';
let date=today(),weekly=false,optional=false,deduct=false,editId;
const slots=['朝食','昼食','夕食','間食'];
function range(){
  const d=new Date(date+'T12:00:00');
  if(weekly)d.setDate(d.getDate()-(d.getDay()+6)%7);
  const start=today(d);
  if(weekly)d.setDate(d.getDate()+6);
  return [start,today(d)]
}
const plans=()=>{
  const [a,b]=range();
  return S.data.mealPlans.filter(p=>p.localDate>=a&&p.localDate<=b).sort((x,y)=>x.localDate.localeCompare(y.localDate)||slots.indexOf(x.slot)-slots.indexOf(y.slot))
};
export function totals(rows){
  return Object.fromEntries(Object.keys(fields).map(k=>{
    const vals=rows.map(p=>scale(p.snapshot,p.servings)[k]);
    return [k,{sum:vals.reduce((a,n)=>a+(n??0),0),missing:vals.filter(n=>n==null).length}]
  }))
}
export function planRow(p){
  return '<div class="line"><div class="between"><small>'+h(p.localDate)+'　'+h(p.slot)+'</small><small>'
    +fmt(p.servings)+'人分</small></div><div class="meal-art">'+art(current(p.recipeId)??p.snapshot)+'</div><strong>'
    +h(p.snapshot.name)+'</strong><div class="chips">'
    +btn('変更','plan-edit',p.id)
    +btn('複製','plan-copy',p.id)
    +btn('カロミル','plan-text',p.id)
    +btn('削除','plan-delete',p.id)+'</div></div>'
}
export function planner(){
  const rows=plans(),sum=totals(rows),goal=setting('targets',{});
  return '<h1>献立</h1><div class="chips">'+btn('日表示','period','day',!weekly?'active':'')
    +btn('週表示','period','week',weekly?'active':'')
    +btn('冷蔵庫','pantry')
    +btn('買い物リスト','shop')+'</div>'
    +section('食事の予定','<div class="panel stack">'+input('表示日','plan-date',date,'date')+'<div class="between"><strong>'
    +range().join(' 〜 ')+'</strong>'
    +btn('＋ 献立に追加','plan-new','','primary')+'</div>'+(rows.map(planRow).join('')||empty('この期間の献立はまだありません。'))+'</div>')
    +section('計画栄養量','<div class="panel stats">'
    +Object.entries(sum).map(([k,o])=>'<div><small>'+fields[k]+'</small><b>'+fmt(o.sum,k)+'</b><small>'+(k==='kcal'?'kcal':'g')+(o.missing?'・既知分／不明'+o.missing+'件':'')+(goal[k]?' ／ 目標 '+goal[k]*(weekly?7:1):'')+'</small></div>').join('')+'</div>')
    +section('献立候補',btn('条件を指定して探す','suggest'))
}
export const bindPlanner=()=>change('plan-date',()=>{
  if(val('plan-date'))date=val('plan-date');
  S.draw()
});
function planForm(p,duplicate=false,rid){
  editId=duplicate?null:p?.id;
  modal('献立を'+(editId?'編集':'追加'),input('料理を検索','p-query','')
    +select('レシピ','p-recipe',[...(p&&!live().some(r=>r.id===p.recipeId)?[[p.recipeId,p.snapshot.name]]:[]),...live().map(r=>[r.id,r.name])],rid??p?.recipeId)
    +input('日付','p-date',p?.localDate??date,'date')
    +select('食事区分','p-slot',slots,p?.slot)
    +input('人数・食数','p-serv',p?.servings??1,'number','step="any" min=".01"')
    +area('メモ','p-note',p?.notes)+ (p?check('最新のレシピに更新','p-latest',false):'')
    +btn('献立を保存','plan-save','','primary'));
  $('p-query').oninput=()=>{
    $('p-recipe').innerHTML=search(live(),{q:val('p-query')}).map(r=>'<option value="'+h(r.id)+'">'+h(r.name)+'</option>').join('')
  };
  S.sourcePlan=p
}
function pantryForm(){
  modal('冷蔵庫・在庫','<div class="stack">'
    +S.data.pantry.map(p=>'<div class="between">'+h(p.name)+' '+h(p.quantity??'量不明')+h(p.unit)+' '+h(p.expiryDate??'')+(p.isStaple?' 常備':'')
    +btn('削除','stock-delete',p.id)+'</div>').join('')
    + input('食材名','stock-name','','text','list="stock-names"')+'<datalist id="stock-names">'
    +[...new Set(live().flatMap(r=>r.ingredients.map(i=>i.name)))].map(n=>'<option>'+h(n)+'</option>').join('')+'</datalist><div class="formgrid">'
    +input('残量（任意）','stock-qty','','number','min="0" step="any"')
    +input('単位','stock-unit','g')+'</div>'
    +input('期限','stock-exp','','date')
    +check('常備食材','stock-staple',false)
    +btn('在庫を追加','stock-save')
    +select('冷蔵庫から検索','stock-mode',[['all','必須食材すべて'],['main','常備品・調味料を除く主要食材'],['near','不足1〜2品']],setting('stockMode','all'))
    +check('期限が近い食材を優先','expiry-first',setting('expiryFirst',false))
    +btn('候補を表示','stock-find')+'<div id="stock-result"></div></div>')
}
function shoppingRows(){
  const list=shopping(plans(),optional,S.data.foods);
  return list.map(i=>{
    if(!deduct||i.amount==null)return i;
    const sum=S.data.pantry.filter(p=>foodName(p.name,S.data.foods)===foodName(i.name,S.data.foods)).reduce((a,p)=>a+(convert(p.quantity,p.unit,i.unit,i.conversion)??0),0);
    return {...i,amount:Math.max(0,i.amount-sum)}
  })
}
function shop(){
  const key=range().join('/'),st=S.data.shoppingLists.find(l=>l.id===key)??{},rows=[...shoppingRows(),...(st.manual??[])];
  modal('買い物リスト','<p>'+h(key)+'</p>'+check('任意材料を含める','shop-opt',optional)+check('既知の在庫を差し引く','shop-deduct',deduct)
    +rows.map(i=>{
    const key=JSON.stringify([i.name,i.unit,!!i.optional]);
    const aisle=i.aisle||S.data.foods.find(f=>norm(f.name)===norm(i.name))?.aisle||'未分類';
    return '<label class="check"><input type="checkbox" data-shop="'+h(key)+'" '+(st.checked?.includes(key)?'checked':'')+'>'
      +h(i.name)+'　'
      +h(amountText(i))+(i.optional?'（任意）':'')+'　<small>'+h(aisle)+'</small></label>'
  }).join('')
    +input('手動追加（品名）','shop-name')+input('売場','shop-aisle')
    +btn('品目を追加','shop-add')
    +area('買い物メモ','shop-note',st.notes)
    +btn('メモを保存','shop-note-save')
    +btn('買い物リストをコピー','shop-copy'));
  change('shop-opt',()=>{
    optional=ck('shop-opt');
    shop()
  });
  change('shop-deduct',()=>{
    deduct=ck('shop-deduct');
    shop()
  });
  document.querySelectorAll('[data-shop]').forEach(el=>el.onchange=async()=>{
    const next=new Set((S.data.shoppingLists.find(x=>x.id===key)?.checked)??[]);
    el.checked?next.add(el.dataset.shop):next.delete(el.dataset.shop);
    await storeShop({checked:[...next]})
  })
}
import {write} from './db.mjs';
async function storeShop(patch){
  const id=range().join('/');
  await write([['shoppingLists','put',{...S.data.shoppingLists.find(x=>x.id===id),id,...patch}]]);
  await refresh()
}
export async function planAction(a,id){
  const p=S.data.mealPlans.find(x=>x.id===id);
  if(a==='period'){
    weekly=id==='week';
    S.draw()
  }
 else if(a==='plan-new'||a==='plan-edit'||a==='plan-copy')planForm(p,a==='plan-copy',a==='plan-new'?id||undefined:undefined);
 else if(a==='plan-save'){
    const rid=val('p-recipe'),n=nval('p-serv'),dt=val('p-date'),old=S.sourcePlan,r=old?.recipeId===rid&&!ck('p-latest')?old.snapshot:current(rid);
    if(!r||!dt||!n||n<=0||!Number.isFinite(n))throw Error('レシピ・日付・人数を確認してください');
    await commit([['mealPlans','put',{id:editId??uid(),recipeId:rid,snapshot:r,recipeRevision:r.revision,localDate:dt,slot:val('p-slot'),servings:n,notes:val('p-note')}]]);
    close();
    notice('献立に保存しました')
  }
 else if(a==='plan-delete'){
    if(confirm('この献立を削除しますか？'))await commit([['mealPlans','delete',id]])
  }
 else if(a==='plan-text'){
    modal('献立のカロミルコピー',btn('1食分をコピー','plan-one',id)+btn(fmt(p.servings)+'人分をコピー','plan-total',id))
  }
 else if(a==='plan-one'||a==='plan-total')await copy(copyMeal(p.snapshot,a==='plan-one'?1:p.servings));
 else if(a==='pantry')pantryForm();
 else if(a==='stock-save'){
    const name=val('stock-name').trim(),q=nval('stock-qty');
    if(!name||q<0)throw Error('名前・残量を確認してください');
    await write([['pantry','add',{id:uid(),name,quantity:q,unit:val('stock-unit'),expiryDate:val('stock-exp'),isStaple:ck('stock-staple')}]]);
    await refresh();
    pantryForm()
  }
 else if(a==='stock-delete'){
    await write([['pantry','delete',id]]);
    await refresh();
    pantryForm()
  }
 else if(a==='stock-find'){
    const m=val('stock-mode'),exp=ck('expiry-first');
    await pref('stockMode',m);
    await pref('expiryFirst',exp);
    const matches=live().map(r=>{
      const list=r.ingredients.filter(i=>!i.optional&&(m!=='main'||!(i.isSeasoning||['水','塩','胡椒','鶏ガラスープの素'].includes(i.name)))).map(i=>[i.name,stock(i,S.data.pantry,S.data.foods)]),missing=list.filter(([,s])=>s.startsWith('不足')).length;
      const expiry=S.data.pantry.filter(p=>p.expiryDate&&list.some(([n])=>norm(n)===norm(p.name))).map(p=>p.expiryDate).sort()[0]??'9999';
      return {r,list,missing,expiry}
    }).filter(o=>m==='near'?o.missing>=1&&o.missing<=2:o.missing===0);
    if(exp)matches.sort((a,b)=>a.expiry.localeCompare(b.expiry));
    $('stock-result').innerHTML=matches.map(o=>'<p><b>'+h(o.r.name)+'</b><br>'+o.list.map(pair=>pair.map(h).join('：')).join(' ／ ')+'</p>').join('')||empty('該当レシピはありません。')
  }
 else if(a==='shop')shop();
 else if(a==='shop-add'){
    const n=val('shop-name').trim();
    if(n){
      await storeShop({manual:[...(S.data.shoppingLists.find(x=>x.id===range().join('/'))?.manual??[]),{name:n,amount:null,unit:'適量',aisle:val('shop-aisle')}]});
      shop()
    }
  }
 else if(a==='shop-note-save'){
    await storeShop({notes:val('shop-note')});
    notice('メモを保存しました')
  }
 else if(a==='shop-copy'){
    const st=S.data.shoppingLists.find(x=>x.id===range().join('/'));
    await copy([...shoppingRows(),...(st?.manual??[])].map(i=>i.name+' '+amountText(i)+(i.optional?'（任意）':'')).join('\n')+'\n'+(st?.notes??''))
  }
 else if(a==='suggest')modal('献立候補',input('目的・食材','sg-q')+input('調理時間上限（分）','sg-time','','number')+input('タンパク質下限（g／食）','sg-p','','number')
    +input('原価上限（円／食）','sg-cost','','number')+input('味の評価下限','sg-rate','','number')+check('必須食材の在庫量が足りる','sg-stock',false)+btn('候補を検索','suggest-find')+'<div id="suggestions"></div>');
 else if(a==='suggest-find')$('suggestions').innerHTML=search(live(),{q:val('sg-q'),bounds:{time:[null,nval('sg-time')],protein:[nval('sg-p'),null],cost:[null,nval('sg-cost')],rating:[nval('sg-rate'),null]}}).filter(r=>!ck('sg-stock')||r.ingredients.filter(i=>!i.optional).every(i=>['常備','在庫あり'].includes(stock(i,S.data.pantry,S.data.foods)))).map(r=>btn(r.name,'plan-new',r.id)).join('')||empty('条件に合う献立候補はありません。');
 else return false;
  return true
}
