export function webURL(value, base){
  if(typeof value!=='string'||!value.trim())return '';
  try{const url=new URL(value,base);if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return '';url.hash='';return url.href}catch{return ''}
}
export function duplicate(a,b){
  const url=webURL(a.source?.url);
  const name=s=>s.normalize('NFKC').trim().toLowerCase();
  return a.id===b.id||Boolean(url&&url===webURL(b.source?.url))||name(a.name)===name(b.name)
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
export function extract(html,page){
  const doc=document.implementation.createHTMLDocument(''),template=doc.createElement('template');template.innerHTML=html;
  const root=template.content,meta=k=>root.querySelector('meta[property="'+k+'"]')?.content||'';
  let r;for(const el of root.querySelectorAll('script[type="application/ld+json"]')){try{r=findRecipe(JSON.parse(el.textContent));if(r)break}catch{}}
  r??={};const title=text(r.name)||meta('og:title')||root.querySelector('title')?.textContent;
  if(!title)throw Error('レシピ情報を取得できませんでした');
  const img=[].concat(r.image??[])[0],url=webURL(typeof img==='object'?img?.url||img?.contentUrl:img,page)||webURL(meta('og:image'),page);
  const source={url:page,description:meta('og:site_name')||new URL(page).hostname};
  const yieldText=String([].concat(r.recipeYield??[])[0]??'').normalize('NFKC');
  const count=yieldText.match(/^\s*(\d+(?:\.\d+)?)\s*(人(?:分|前)?|servings?|portions?)?\s*$/i);
  const dur=text(r.totalTime||r.cookTime).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  const nutrition={};for(const [k,key] of Object.entries(nutrients)){
    const match=String(r.nutrition?.[key]??'').normalize('NFKC').match(/^\s*(\d+(?:\.\d+)?)\s*(kcal|calories|g|grams?|mg)\s*$/i);
    if(match&&(k==='kcal'?/kcal|calories/i.test(match[2]):!/kcal|calories/i.test(match[2])))nutrition[k]=Number(match[1])/(match[2].toLowerCase()==='mg'?1000:1)
  }
  const size=text(r.nutrition?.servingSize),basis=/^(1\s*(人前|人分|serving|portion))$/i.test(size)?'portion':'unknown';
  return {name:title,servings:count?Number(count[1]):null,cookingTimeMinutes:dur?(Number(dur[1]||0)*60+Number(dur[2]||0)+Number(dur[3]||0)/60):null,ingredients:[].concat(r.recipeIngredient??[]).map(ingredient),steps:instructions(r.recipeInstructions),source,photoInfo:{url,sourceURL:page,site:source.description,kind:'参考写真'},published:{values:nutrition,basis,size,yieldText},nutrition:{},rating:{},category:[],tags:[],cookingMethods:[]}
}
export async function fetchRecipe(raw,fetcher=fetch){
  const url=webURL(raw);if(!url)throw Error('http または https のURLを入力してください');
  const resp=await fetcher(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  if(!resp.ok||Number(resp.headers.get('Content-Length'))>4000000)throw Error('サイトから取得できませんでした');
  const html=await resp.text();if(html.length>4000000)throw Error('ページサイズが上限を超えています');
  return extract(html,webURL(resp.url)||url)
}
export function sourceLink(r){return webURL(r.source?.url)}
