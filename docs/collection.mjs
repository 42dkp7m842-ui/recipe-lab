import {S,h,$,val,nval,ck,btn,input,select,check,modal,close,notice,section,empty,setting,pref,live,change,icon,art,link,go} from './ui.mjs';
import {fields,fmt,scale,search,today,recipeGenreGroups} from './core.mjs';
const short={kcal:'kcal',protein:'P',fat:'F',carbohydrate:'C'};
export function card(r){
  const n=scale(r,1),path='#detail/'+encodeURIComponent(r.id);
  return '<article class="card"><a href="'+h(path)+'" tabindex="-1" aria-hidden="true">'+art(r)+'</a><div class="body"><small>'
    +h(r.category.join(' · '))+'　'+(r.cookingTimeMinutes==null?'時間不明':r.cookingTimeMinutes+'分')+'</small><div class="name"><a href="'
    +h(path)+'">'
    +h(r.name)+'</a></div><div>'
    +r.tags.slice(0,3).map(t=>'<span class="tag">'+h(t)+'</span>').join('')+'</div><div class="stats">'
    +Object.keys(short).map(k=>'<span><b>'+fmt(n[k],k)+'</b><small>'+short[k]+(k==='kcal'?'':' (g)')+'</small></span>').join('')+'</div><small>1食あたり'+(r.nutrition.estimated?'・概算':'')+(r.rating.taste?' ／ 評価 '+r.rating.taste+'/5':'')+'</small></div><button class="fav" data-act="favorite" data-id="'
    +h(r.id)+'" aria-label="お気に入り" aria-pressed="'
    +!!r.favorite+'">'
    +icon('heart').replace('<path','<path '+(r.favorite?'style="fill:currentColor"':''))+'</button></article>'
}
const quick=['カロリー控えめ','高タンパク','時短','レンジのみ','節約','お気に入り'];
const def={kcal:300,protein:20,time:10,cost:250};
const labels=()=>{
  const t=setting('thresholds',def);
  return [t.kcal+' kcal以下','高タンパク',t.time+'分以内','レンジのみ',t.cost+'円以下','お気に入り']
};
const links=rs=>rs.map(r=>'<div class="line"><a href="#detail/'+encodeURIComponent(r.id)+'">'+h(r.name)+'</a></div>').join('');
function quickMenu(rs){
 const choices=rs.filter(r=>Number(r.cookingTimeMinutes)>0&&Number(r.cookingTimeMinutes)<=20).sort((a,b)=>Number(b.favorite)-Number(a.favorite)||a.cookingTimeMinutes-b.cookingTimeMinutes);
 if(!choices.length)return '';
 return section('20分以内で作れる料理','<div class="quick-meals">'+choices.slice(0,3).map(r=>'<a href="#detail/'+h(encodeURIComponent(r.id))+'">'+art(r)+'<div><small>'+h(r.cookingTimeMinutes)+'分 · '+r.ingredients.length+'種類の材料</small><b>'+h(r.name)+'</b></div></a>').join('')+'</div>',btn('時短レシピ一覧','twenty'))
}
export function home(){
  const rs=live(),recent=[...rs].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))),favs=rs.filter(r=>r.favorite),plans=S.data.mealPlans.filter(p=>p.localDate===today());
  return '<section class="hero"><div><small class="eyebrow">登録レシピ '+rs.length+' 件</small><h1>今日の料理を探す</h1><form class="searchbox" id="home-search">'
    +icon('search')+'<input id="hq" aria-label="レシピを検索" placeholder="料理名・食材から探す"><button>検索</button></form></div></section>'
    +quickMenu(rs)
    +section('今日の献立','<div class="panel meal-dashboard">'+(plans.length?plans.map(p=>{const r=rs.find(x=>x.id===p.recipeId);return '<div class="meal-row"><small>'+h(p.slot)+'</small><b>'+(r?'<a href="#detail/'+h(encodeURIComponent(r.id))+'">'+h(p.snapshot.name)+'</a>':h(p.snapshot.name))+'</b></div>'}).join(''):'<p>まだ今日の献立がありません。登録済みレシピから食事を決めましょう。</p>')
    +link(plans.length?'献立を編集する':'献立を立てる','plan')+'</div>')
    +section('目的から探す','<div class="chips">'+labels().map((l,i)=>btn(l,'quick',i)).join('')+btn('冷蔵庫から探す','pantry')+'</div>')+'<div class="columns"><div>'
    +section('最近追加したレシピ',recent.length?'<div class="grid">'+recent.slice(0,3).map(card).join('')+'</div>':link('最初のレシピを登録','add'),link('一覧を見る','recipes'))+'</div><div>'
    +section('お気に入り','<div class="panel">'+(links(favs.slice(0,4))||empty('ハートを押すとここに保存されます。'))+'</div>')+'</div></div>'
    +section('最近見たレシピ',links(setting('recent',[]).map(id=>rs.find(r=>r.id===id)).filter(Boolean))||empty('開いたレシピがここに並びます。'))
}
const ranges={...fields,time:'調理時間（分）',cost:'光熱費込み原価（円／食）',rating:'味の評価'};
const sorts=[['related','関連度'],['createdAt','新着'],['updatedAt','更新日'],['kcal:asc','低カロリー'],['kcal:desc','高カロリー'],['protein:desc','高タンパク'],['time:asc','時短'],['cost:asc','低原価（光熱費込み）'],['rating:desc','高評価'],['count:desc','調理回数']];
const textFilters={include:'含む食材',exclude:'除外する食材',method:'調理法',genre:'ジャンル',type:'料理区分',goal:'目的',slot:'食事区分'};
function chips(){
  const f=S.f,out=[];
  for(const k in textFilters)if(f[k])out.push([k,textFilters[k]+' '+f[k]]);
  for(const [k,p] of Object.entries(f.bounds??{}))if(p.some(v=>v!=null))out.push(['b-'+k,ranges[k]+' '+(p[0]??'')+'〜'+(p[1]??'')]);
  for(const [k,l] of [['favorite','お気に入り'],['cooked','調理履歴'],['unknown','未計測を含む'],['notes','メモも検索'],['any','いずれか含む']])if(f[k])out.push([k,l]);
  return out
}
export function listing(){
  return '<h1>レシピ一覧</h1><div class="stack"><label class="recipe-search-label" for="query">レシピを検索</label><div class="searchbox">'+icon('search')+'<input id="query" type="search" list="suggest" aria-label="検索" placeholder="料理名・食材・タグで検索" value="'
    +h(S.f.q)+'"></div><datalist id="suggest">'
    +[...new Set([...setting('history',[]),...live().slice(0,20).map(r=>r.name)])].map(v=>'<option>'+h(v)+'</option>').join('')+'</datalist><div id="genre-nav"></div><div class="chips">'
    +btn('絞り込み（'+chips().length+'）','filter')
    +btn('検索を保存','save-search')
    +btn('保存条件・履歴','saved')
    +btn('全解除','clear')+'</div><div class="chips">'
    +chips().map(([k,l])=>btn(l+' ×','unfilter',k)).join('')+'</div><div class="formgrid">'
    +select('並び順','sort',sorts,S.f.sort)
    +select('表示','layout',[['list','リスト'],['photo','写真グリッド'],['compact','コンパクト']],setting('layout','list'))+'</div><div id="results"></div></div>'
}
const collapsedGenres=new Set();
const PREVIEW=4, PAGE=24;
function genreChip(label,count,value){
  const active=(S.f.group??'')===value;
  return '<button class="genre-chip'+(active?' is-active':'')+'" type="button" data-act="genre-select" data-id="'+h(value)+'" aria-pressed="'+active+'"><span>'+h(label)+'</span><span class="genre-count">'+count+'</span></button>'
}
function results(){
  const rs=search(live(),S.f,S.data.foods,S.data.cookLogs),mode=setting('layout','list'),groups=recipeGenreGroups(rs,{respectOrder:!!S.f.q?.trim()||!!(S.f.sort&&S.f.sort!=='related')});
  const selected=S.f.group??'',chosen=selected?groups.filter(g=>g.label===selected):groups;
  const visibleCount=chosen.reduce((n,g)=>n+g.recipes.length,0),isOverview=!selected&&groups.length>1;
  const chips=[genreChip('すべて',rs.length,''),...groups.map(g=>genreChip(g.label,g.recipes.length,g.label))];
  if(selected&&!groups.some(g=>g.label===selected))chips.push(genreChip(selected,0,selected));
  $('genre-nav').innerHTML='<div class="genre-bar" role="group" aria-label="ジャンル"><div class="genre-bar-title">ジャンル</div><div class="genre-chips">'+chips.join('')+'</div></div>';
  const layoutClass=mode==='photo'?'grid photo':'stack '+mode;
  const html=chosen.map(({label,recipes})=>{
    const collapsed=!selected&&collapsedGenres.has(label),limit=isOverview?PREVIEW:S.page*PAGE;
    const heading=selected?'<h2 class="genre-static-heading">'+h(label)+'<span>'+recipes.length+'件</span></h2>':
      '<h2><button type="button" class="genre-heading" data-act="genre-toggle" data-id="'+h(label)+'" aria-expanded="'+(!collapsed)+'"><span class="genre-heading-name">'+h(label)+'</span><span class="genre-heading-count">'+recipes.length+'件</span><span class="genre-chevron" aria-hidden="true"></span></button></h2>';
    let body='';
    if(!collapsed){
      body='<div class="'+layoutClass+'">'+recipes.slice(0,limit).map(card).join('')+'</div>';
      if(recipes.length>limit)body+='<div class="genre-more">'+(isOverview?btn(label+'をすべて見る（'+recipes.length+'件）','genre-select',label):btn('さらに表示','more'))+'</div>'
    }
    return '<section class="genre-section">'+heading+(collapsed?'':'<div class="genre-body">'+body+'</div>')+'</section>'
  }).join('');
  $('results').innerHTML='<div class="genre-results-meta"><p class="meta">'+visibleCount+'件'+(!selected&&groups.length?' ・ '+groups.length+'ジャンル':'')+'</p></div>'+(html||empty('この条件に一致するレシピはありません。ジャンルや検索条件を変更してください。'))
}
function focusGenre(action,id){
  const el=[...document.querySelectorAll('[data-act="'+action+'"]')].find(b=>b.dataset.id===id);
  if(el)el.focus({preventScroll:true})
}
export function bindList(){
  results();
  $('query').oninput=()=>{
    S.f.q=val('query');
    collapsedGenres.clear();
    S.page=1;
    results()
  };
  $('query').onchange=()=>remember();
  change('sort',()=>{
    S.f.sort=val('sort');
    results()
  });
  change('layout',async()=>{
    await pref('layout',val('layout'));
    results()
  })
}
export async function remember(){
  const q=S.f.q?.trim();
  if(q)await pref('history',[q,...setting('history',[]).filter(x=>x!==q)].slice(0,12))
}
export async function listAction(a,id){
  const f=S.f;
  if(a==='twenty'){
    S.f={bounds:{time:[null,20]},sort:'time:asc'};S.page=1;collapsedGenres.clear();go('recipes')
  }else if(a==='genre-select'){
    if(id)f.group=id;else delete f.group;
    collapsedGenres.clear();
    S.page=1;results();
    $('genre-nav')?.scrollIntoView({block:'nearest'});
    focusGenre('genre-select',id)
  }
  else if(a==='genre-toggle'){
    if(collapsedGenres.has(id))collapsedGenres.delete(id);else collapsedGenres.add(id);
    results();focusGenre(a,id)
  }
  else if(a==='quick'){
    S.f={};S.page=1;collapsedGenres.clear();
    const t=setting('thresholds',def),i=Number(id);
    if(i===3)S.f.method='レンジ';else if(i===5)S.f.favorite=true;else{
      const k=['kcal','protein','time','','cost'][i];
      S.f.bounds={[k]:i===1?[t[k],null]:[null,t[k]]}
    }
    go('recipes')
  }
 else if(a==='filter'){
    modal('絞り込み','<div class="formgrid">'+Object.entries(textFilters).map(([k,l])=>input(l,'f'+k,f[k])).join('')+'</div>'
      +check('食材はいずれかを含む','fany',f.any)
      +check('作り方・メモも検索','fnotes',f.notes)
      +check('お気に入りのみ','ffavorite',f.favorite)
      +select('調理履歴','fcooked',[['','すべて'],['yes','作ったことがある'],['no','未調理']],f.cooked)
      +check('数値が未計測のものを含む','funknown',f.unknown)+'<details open><summary>1食あたりの範囲</summary>'
      +Object.entries(ranges).map(([k,l])=>'<fieldset><legend>'+l+'</legend><div class="formgrid">'
      +input('下限','lo'+k,f.bounds?.[k]?.[0],'number','step="any" min="0"')
      +input('上限','hi'+k,f.bounds?.[k]?.[1],'number','step="any" min="0"')+'</div></fieldset>').join('')+'</details>'
      +btn('条件を適用','filter-apply','','primary'))
  }
 else if(a==='filter-apply'){
    const b={};
    for(const k in ranges){
      const lo=nval('lo'+k),hi=nval('hi'+k);
      if(lo<0||hi<0||lo!=null&&hi!=null&&lo>hi)throw Error(ranges[k]+' の範囲を確認してください');
      if(lo!=null||hi!=null)b[k]=[lo,hi]
    }
    f.bounds=b;
    for(const k in textFilters)f[k]=val('f'+k);
    for(const k of ['any','favorite','notes','unknown'])f[k]=ck('f'+k);
    f.cooked=val('fcooked');
    await pref('lastFilter',structuredClone(f));
    close();
    S.page=1;collapsedGenres.clear();
    S.draw()
  }
 else if(a==='save-search'){
    modal('検索条件を保存',input('条件名','save-name',f.q||'マイ検索')+btn('保存','save-condition'))
  }
 else if(a==='save-condition'){
    const name=val('save-name').trim();
    if(!name)throw Error('条件名を入力してください');
    await pref('saved',[...setting('saved',[]),{name,f:structuredClone(f)}]);
    close()
  }
 else if(a==='saved')modal('保存条件・履歴',setting('saved',[]).map((s,i)=>'<div class="between">'+btn(s.name,'load-search',i)+btn('削除','del-search',i)+'</div>').join('')+(setting('lastFilter',null)?btn('最近の絞り込み','last-filter'):'')+'<h3>検索履歴</h3>'
    +setting('history',[]).map(q=>btn(q,'hist',q)).join('')
    +btn('履歴を消去','del-history'));
 else if(['load-search','last-filter','hist'].includes(a)){
    S.f=a==='hist'?{q:id}:structuredClone(a==='last-filter'?setting('lastFilter',{}):setting('saved',[])[Number(id)].f);
    close();
    S.page=1;
    S.draw()
  }
 else if(a==='del-history'||a==='del-search'){
    if(a==='del-history')await pref('history',[]);else await pref('saved',setting('saved',[]).filter((_,i)=>i!==Number(id)));
    await listAction('saved')
  }
 else if(a==='clear'||a==='unfilter'){
    if(a==='clear'){S.f={};collapsedGenres.clear()}else if(id.startsWith('b-'))delete f.bounds[id.slice(2)];else delete f[id];
    S.page=1;
    S.draw()
  }
 else if(a==='more'){
    S.page++;
    results()
  }else return false;
  return true
}
