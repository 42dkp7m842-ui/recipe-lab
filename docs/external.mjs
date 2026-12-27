export function webURL(value, base){
  if(typeof value!=='string'||!value.trim())return '';
  try{const url=new URL(value,base);if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return '';url.hash='';return url.href}catch{return ''}
}
export function duplicate(a,b){
  const url=webURL(a.source?.url);
  const name=s=>s.normalize('NFKC').trim().toLowerCase();
  // Menu-inspired recipes may share a menu/index URL while representing different dishes.
  const sharedRecipeURL=a.source?.type!=='menu-inspired'&&b.source?.type!=='menu-inspired'&&url&&url===webURL(b.source?.url);
  return a.id===b.id||Boolean(sharedRecipeURL)||name(a.name)===name(b.name)
}
const text=v=>typeof v==='string'?v.trim():'';
const types=o=>[].concat(o?.['@type']??[]).map(t=>String(t).split('/').pop());
function findRecipe(obj){
  if(!obj||typeof obj!=='object')return;
  if(types(obj).includes('Recipe'))return obj;
  for(const child of Object.values(obj)){const hit=findRecipe(child);if(hit)return hit}
}
function instructions(x){return [].concat(x??[]).flatMap(v=>typeof v==='string'?v.split(/\n+/):v?.itemListElement?instructions(v.itemListElement):[text(v?.text)]).filter(Boolean).map(instruction=>({instruction}))}
function ingredient(raw){
  const name=text(raw).normalize('NFKC');
  const m=name.match(/^(.+?)\s*([0-9]+(?:\.\d+)?(?:\/\d+)?)\s*(kg|mg|ml|g|L|個|本|枚|袋|缶|杯)$/i)||name.match(/^(.+?)\s*(小さじ|大さじ)\s*([0-9]+(?:\.\d+)?(?:\/\d+)?)$/)?.map((v,i,a)=>i===2?a[3]:i===3?a[2]:v);
  if(m){const [n,d=1]=m[2].split('/').map(Number);if(d>0)return {name:m[1].trim(),amount:n/d,unit:m[3]}}
  return {name,amount:null,unit:'記載量を確認'}
}
const nutrients={kcal:'calories',protein:'proteinContent',fat:'fatContent',carbohydrate:'carbohydrateContent',fiber:'fiberContent'};
function collectImages(root,graphs,recipe,title,page){
  const candidates=new Map(),nodes=new Map();
  function index(value){
    if(!value||typeof value!=='object')return;
    if(value['@id']&&Object.keys(value).length>1)nodes.set(value['@id'],value);
    Object.values(value).forEach(index)
  }
  index(graphs);
  const unrelated=/logo|avatar|profile|banner|advert|tracking|spacer|favicon|プロフィール|広告/i;
  function add(value,label){
    for(const item of [].concat(value??[])){
      const obj=nodes.get(item?.['@id'])??item;
      const url=webURL(typeof obj==='string'?obj:obj?.contentUrl||obj?.url,page);
      if(url&&!['yt3.ggpht.com','yt3.googleusercontent.com'].includes(new URL(url).hostname)&&!unrelated.test(new URL(url).pathname)&&!candidates.has(url)&&candidates.size<16)candidates.set(url,{url,label})
    }
  }
  add(recipe.image,'レシピ画像');
  function related(node){
    if(!node||typeof node!=='object')return;
    if(types(node).includes('ImageObject')&&[node.caption,node.name].some(s=>text(s)&&title.includes(text(s))))add(node,'料理画像');
    if(types(node).includes('WebPage')&&(!node.url||webURL(node.url,page)===page))add(node.primaryImageOfPage,'ページ代表画像');
    Object.values(node).forEach(related)
  }
  related(graphs);
  for(const key of ['og:image','twitter:image','twitter:image:src']){
    for(const el of root.querySelectorAll('meta[property="'+key+'"],meta[name="'+key+'"]'))add(el.content,key)
  }
  for(const img of root.querySelectorAll('img')){
    const alt=text(img.alt);
    if(img.closest('nav,aside,footer,header')||unrelated.test(alt+' '+img.className))continue;
    if(img.matches('[itemprop="image"]')||(alt.length>=3&&(alt.includes(title)||title.includes(alt))))add(img.dataset.src||img.getAttribute('src'),'ページ内の料理写真')
  }
  for(const v of [].concat(recipe.video??[])){
    const video=nodes.get(v?.['@id'])??v;
    add(video?.thumbnailUrl,'動画サムネイル');
    const src=webURL(video?.embedUrl||video?.contentUrl||video,page);
    if(src){
      const u=new URL(src);
      const id=u.hostname==='youtu.be'?u.pathname.slice(1):/^(www\.)?youtube(-nocookie)?\.com$/.test(u.hostname)?u.searchParams.get('v')||u.pathname.match(/^\/embed\/([^/]+)/)?.[1]:null;
      if(/^[a-zA-Z0-9_-]{11}$/.test(id??''))add('https://i.ytimg.com/vi/'+id+'/hqdefault.jpg','動画サムネイル')
    }
  }
  return [...candidates.values()]
}
export function extract(html,page){
  const doc=document.implementation.createHTMLDocument(''),template=doc.createElement('template');template.innerHTML=html;
  const root=template.content,meta=k=>root.querySelector('meta[property="'+k+'"]')?.content||'';
  const graphs=[];
  for(const el of root.querySelectorAll('script[type="application/ld+json"]')){
    try{graphs.push(JSON.parse(el.textContent))}catch{
      // Some publishers include literal newlines inside instruction strings.
      const repaired=el.textContent.replace(/"(?:[^"\\]|\\[\s\S])*"/g,s=>s.replace(/[\r\n\t]/g,c=>JSON.stringify(c).slice(1,-1)));
      try{graphs.push(JSON.parse(repaired))}catch{}
    }
  }
  const r=findRecipe(graphs)??{};
  const title=text(r.name)||meta('og:title')||root.querySelector('title')?.textContent;
  if(!title)throw Error('レシピ情報を取得できませんでした');
  const imageCandidates=collectImages(root,graphs,r,title,page),url=imageCandidates[0]?.url||'';
  const source={url:page,description:meta('og:site_name')||new URL(page).hostname};
  const yieldText=String([].concat(r.recipeYield??[])[0]??'').normalize('NFKC');
  const count=yieldText.match(/^\s*(\d+(?:\.\d+)?)\s*(人(?:分|前)?|servings?|portions?)?\s*$/i);
  const dur=text(r.totalTime||r.cookTime).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  const nutrition={};for(const [k,key] of Object.entries(nutrients)){
    const match=String(r.nutrition?.[key]??'').normalize('NFKC').match(/^\s*(\d+(?:\.\d+)?)\s*(kcal|calories|g|grams?|mg)\s*$/i);
    if(match&&(k==='kcal'?/kcal|calories/i.test(match[2]):!/kcal|calories/i.test(match[2])))nutrition[k]=Number(match[1])/(match[2].toLowerCase()==='mg'?1000:1)
  }
  const size=text(r.nutrition?.servingSize),basis=/^(1\s*(人前|人分|serving|portion))$/i.test(size)?'portion':'unknown';
  return {name:title,servings:count?Number(count[1]):null,cookingTimeMinutes:dur?(Number(dur[1]||0)*60+Number(dur[2]||0)+Number(dur[3]||0)/60):null,ingredients:[].concat(r.recipeIngredient??[]).map(ingredient),steps:instructions(r.recipeInstructions),source,imageCandidates,photoInfo:{remote:!!url,url,sourceURL:page,site:source.description,kind:'参考写真'},published:{values:nutrition,basis,size,yieldText},nutrition:{},rating:{},category:[],tags:[],cookingMethods:[]}
}
export async function fetchRecipe(raw,fetcher=fetch){
  const url=webURL(raw);if(!url)throw Error('http または https のURLを入力してください');
  const resp=await fetcher(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  if(!resp.ok||Number(resp.headers.get('Content-Length'))>4000000)throw Error('サイトから取得できませんでした');
  const html=await resp.text();if(html.length>4000000)throw Error('ページサイズが上限を超えています');
  return extract(html,webURL(resp.url)||url)
}
export function sourceLink(r){return webURL(r.source?.url)}
