export const fields={kcal:'エネルギー',protein:'タンパク質',fat:'脂質',carbohydrate:'炭水化物',sugar:'糖質',fiber:'食物繊維',salt:'食塩相当量'};
export const ratings={taste:'美味しさ',ease:'手軽さ',costPerformance:'コスパ',satisfaction:'満足感'};
export const uid=()=>crypto.randomUUID(), today=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export const fmt=(v,k)=>v==null?'不明':k==='kcal'?String(Math.round(v)):k in fields?v.toFixed(1):String(Number(v.toFixed(3)));
export function norm(v){
  return String(v??'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replaceAll('しーちきん','つな').replaceAll('鶏胸肉','鶏むね肉').trim()
}
function fail(p){
  throw Error(p+' を確認してください')
}
function number(v,p,max=1e8){
  if(v!=null&&(typeof v!=='number'||!Number.isFinite(v)||v<0||v>max)) fail(p);
  return v??null
}
const string=(v,p)=>typeof v==='string'&&v.trim()?v.trim():fail(p);
function nutrient(v={},p){
  if(!v||typeof v!=='object'||Array.isArray(v))fail(p);
  return {...v,...Object.fromEntries(Object.keys(fields).map(k=>[k,number(v[k],p+'.'+k)]))}
}
export function totalCost(r){
 const c=r.costBreakdown;
 if(r.costJPY==null||!c||['electricity','gas','water'].some(k=>c[k]==null))return null;
 return r.costJPY+c.electricity+c.gas+c.water;
}
export function recipe(v,{allowMissingServings=false}={}){
  if(!v||typeof v!=='object')fail('recipe');
  if(v.schemaVersion!=null&&v.schemaVersion!==1)fail('schemaVersion');
  if(v.nutritionBasis&&v.nutritionBasis!=='recipeTotal')fail('nutritionBasis');
  const r={...v,name:string(v.name,'name'),id:v.id==null?uid():string(v.id,'id'),servings:number(v.servings,'servings')};
  if(!r.servings&&!(allowMissingServings&&r.servings===null))fail('servings');
  for(const k of ['ingredients','steps'])if(!Array.isArray(v[k])||!v[k].length)fail(k);
  r.ingredients=v.ingredients.map((i,n)=>{
    const p='ingredients['+n+']';
    if(i.nutritionBasis&&i.nutritionBasis!=='ingredientAmount')fail(p+'.nutritionBasis');
    if(i.conversion&&(!number(i.conversion.amount,p)||!number(i.conversion.equivalentAmount,p)))fail(p+'.conversion');
    return {...i,name:string(i.name,p+'.name'),amount:number(i.amount,p+'.amount'),unit:string(i.unit??'適量',p+'.unit'),optional:i.optional===true,costJPY:number(i.costJPY,p+'.costJPY'),nutritionBasis:'ingredientAmount',nutrition:nutrient(i.nutrition??{kcal:i.kcal},p+'.nutrition')}
  });
  r.steps=v.steps.map((s,n)=>{
    if(typeof s==='string')s={instruction:s};
    const p='steps['+n+']';
    if(s.durationRangeSeconds&&(!Array.isArray(s.durationRangeSeconds)||s.durationRangeSeconds.length!==2||s.durationRangeSeconds.some(x=>number(x,p)==null)||s.durationRangeSeconds[1]<s.durationRangeSeconds[0]))fail(p);
    return {...s,instruction:string(s.instruction,p),durationSeconds:number(s.durationSeconds,p),powerWatts:number(s.powerWatts,p)}
  });
  for(const k of ['tags','category','aliases','cookingMethods']){
    const a=v[k]??[];
    r[k]=(typeof a==='string'?[a]:a);
    if(!Array.isArray(r[k])||r[k].some(x=>typeof x!=='string'))fail(k)
  }
  r.nutritionBasis='recipeTotal';
  r.nutrition=nutrient(v.nutrition??{},'nutrition');
  r.costJPY=number(v.costJPY,'costJPY');
  if(r.costJPY==null&&r.ingredients.some(i=>!i.optional)&&r.ingredients.filter(i=>!i.optional).every(i=>i.costJPY!=null))r.costJPY=r.ingredients.filter(i=>!i.optional).reduce((a,i)=>a+i.costJPY,0);
  if(v.costBreakdown!=null){
    if(typeof v.costBreakdown!=='object'||Array.isArray(v.costBreakdown))fail('costBreakdown');
    r.costBreakdown=Object.fromEntries(['electricity','gas','water','finishedGrams'].map(k=>[k,number(v.costBreakdown[k],'costBreakdown.'+k)]));
  }
  r.cookingTimeMinutes=number(v.cookingTimeMinutes,'cookingTimeMinutes');
  r.rating={};
  for(const k in ratings){
    let n=number(v.rating?.[k],'rating.'+k,5);
    if(n!==null&&(!Number.isInteger(n)||n<1))fail('rating.'+k);
    r.rating[k]=n
  }
  return r;
}
export function parseImport(raw,{allowMissingServings=false}={}){
  if(new Blob([raw]).size>10e6)fail('サイズ（10MBまで）');
  const cleaned=raw.trim();
  if(!cleaned)throw Error('ChatGPTの回答JSONを貼り付けてください。');
  let v;
  try{v=JSON.parse(cleaned)}catch{
    const blocks=[...cleaned.matchAll(/\x60{3}(?:json)?[ \t]*\r?\n([\s\S]*?)\x60{3}/gi)];
    const candidate=blocks.length===1?blocks[0][1].trim():cleaned;
    try{v=JSON.parse(candidate)}catch{
      // Repair Markdown clipboard formatting only after strict JSON parsing fails.
      // Decode indentation entities only outside quoted content, never in recipe text.
      const repaired=candidate
        .replace(/^[ \t]*(?:(?:&#x20;|&#32;|&nbsp;|&#xA0;|&#160;)[ \t]*)+/gim,' ')
        .replace(/\\[ \t]*(?=\r?$)/gm,'')
        .replace(/(https?)\\:(?=\/\/)/gi,'$1:');
      try{v=JSON.parse(repaired)}catch{}
    }
    if(v===undefined)throw Error(/^(出典|指定した料理|次のレシピ|以下のURL)/.test(cleaned)
      ?'ChatGPT用の指示文が貼り付けられています。指示文はChatGPTへ送り、回答のJSONだけを貼り付けてください。'
      :'JSONを読み取れません。ChatGPTの回答のJSONコードをコピーし直してください。');
  }
  if(v?.error&&typeof v.error==='string')throw Error('レシピを取得できませんでした：'+v.error);
  if(!v||typeof v!=='object')throw Error('レシピのJSONオブジェクトまたは配列を貼り付けてください。');
  if(v?.schema&&v.schema!=='recipe-lab-v1'||v?.schemaVersion!=null&&v.schemaVersion!==1)fail('未対応の形式');
  const a=Array.isArray(v)?v:v?.recipes??[v];
  if(!Array.isArray(a)||!a.length)fail('recipes');
  return a.map((x,n)=>{
    try{
      return {r:recipe(x,{allowMissingServings})}
    }catch(e){
      return {error:'recipes['+n+'] '+e.message}
    }
  })
}
export const signature=r=>JSON.stringify([norm(r.name),r.ingredients.map(i=>[norm(i.name),i.amount,i.unit,i.optional]).sort()]);
export const scale=(r,s)=>Object.fromEntries(Object.keys(fields).map(k=>[k,r.nutrition[k]==null?null:r.nutrition[k]*s/r.servings]));
export function adjust(r,amounts){
  const x=structuredClone(r);
  x.ingredients.forEach((i,n)=>{
    let a=amounts[n];
    if(a===undefined||a===i.amount)return;
    for(const k in fields)i.nutrition[k]=i.amount>0&&i.nutrition[k]!=null&&a!=null?i.nutrition[k]*a/i.amount:null;
    i.costJPY=i.amount>0&&i.costJPY!=null&&a!=null?i.costJPY*a/i.amount:null;
    i.amount=a
  });
  const sub={};
  for(const k in fields){
    const vals=x.ingredients.filter(i=>!i.optional).map(i=>i.nutrition[k]);
    sub[k]=vals.some(v=>v!=null)?vals.reduce((s,v)=>s+(v??0),0):null;
    x.nutrition[k]=!vals.length||vals.some(v=>v==null)?null:sub[k]
  }
  x.nutrition={...x.nutrition,knownSubtotal:sub,estimated:true,calculationStatus:Object.keys(fields).some(k=>x.nutrition[k]==null)?'partial':'complete',source:'必須材料の登録分量から再計算'};
  const required=x.ingredients.filter(i=>!i.optional);
  x.costJPY=required.length&&required.every(i=>i.costJPY!=null)?required.reduce((a,i)=>a+i.costJPY,0):null;
  if(Object.keys(amounts).length)x.costBreakdown=null;
  return x
}
export function convert(amount,from,to,c){
  if(amount==null)return null;
  if(from===to)return amount;
  const units={kg:['g',1000],g:['g',1],L:['ml',1000],l:['ml',1000],ml:['ml',1]};
  if(units[from]&&units[from][0]===units[to]?.[0])return amount*units[from][1]/units[to][1];
  if(c&&from===c.unit&&to===c.equivalentUnit)return amount*c.equivalentAmount/c.amount;
  if(c&&to===c.unit&&from===c.equivalentUnit)return amount*c.amount/c.equivalentAmount;
  return null
}
export function amountText(i,s=1){
  if(i.amount==null)return i.unit==='適量'?'適量':'量不明';
  const a=i.amount*s,c=i.conversion,b=c&&convert(a,i.unit,c.unit,c);
  return fmt(a)+i.unit+(b!=null&&c.unit!==i.unit?'（'+fmt(b)+c.unit+'）':'')
}
export function copyMeal(r,s){
  return [r.name+' ｜ '+fmt(s)+'人分',...r.ingredients.map(i=>i.name+' '+amountText(i,s/r.servings)+(i.optional?'（任意・栄養値対象外）':'')),r.tags.includes('油なし')?'調理油：なし':'調理油：材料欄を参照（未記載なら不明）','栄養 '+(r.nutrition.estimated?'概算':r.nutrition.calculationStatus??'登録値'),...Object.entries(scale(r,s)).map(([k,v])=>fields[k]+' '+fmt(v,k)+(v==null?'':k==='kcal'?' kcal':' g'))].join('\n')
}
export function search(rs,f={},foods=[],logs=[]){
  const canonical=t=>{
    let s=norm(t);
    for(const food of foods)for(const a of food.aliases??[])if(norm(a))s=s.replaceAll(norm(a),norm(food.name));
    return s
  };
  const words=t=>canonical(t).split(/[\s、,]+/).filter(Boolean),q=words(f.q),score=r=>norm(r.name)===norm(f.q)?0:norm(r.name).startsWith(norm(f.q))?1:2;
  const num=(r,k)=>k==='time'?r.cookingTimeMinutes:k==='cost'?totalCost(r)==null?null:totalCost(r)/r.servings:k==='rating'?r.rating?.taste:k==='count'?logs.filter(l=>l.recipeId===r.id).length:scale(r,1)[k];
  const out=rs.filter(r=>{
    if(r.deletedAt||f.favorite&&!r.favorite)return false;
    const ing=canonical(r.ingredients.map(i=>[i.name,i.brand,i.productName,...(Array.isArray(i.aliases)?i.aliases:[])].join(' ')).join(' ')),hay=canonical([r.name,...r.category,...r.tags,...r.aliases,...r.cookingMethods,ing,f.notes?r.notes:'',f.notes?r.steps.map(s=>s.instruction).join(' '):''].join(' '));
    if(!q.every(x=>hay.includes(x))||words(f.exclude).some(x=>ing.includes(x)))return false;
    let inc=words(f.include);
    if(inc.length&&!(f.any?inc.some(x=>ing.includes(x)):inc.every(x=>ing.includes(x))))return false;
    for(const k of ['method','genre','type','goal','slot'])if(words(f[k]).length&&!words(f[k]).some(x=>hay.includes(x)))return false;
    if(f.cooked&&(num(r,'count')>0)!==(f.cooked==='yes'))return false;
    for(const [k,range] of Object.entries(f.bounds??{})){
      const n=num(r,k);
      if(range.some(x=>x!=null)&&(n==null?!f.unknown:(range[0]!=null&&n<range[0]||range[1]!=null&&n>range[1])))return false
    }
    return true
  });
  return out.sort((a,b)=>{
    let d=0;
    const [k,dir]=(f.sort??'related').split(':');
    if(k==='related')d=score(a)-score(b);else if(['updatedAt','createdAt'].includes(k))d=String(b[k]??'').localeCompare(String(a[k]??''));else{
      const x=num(a,k),y=num(b,k);
      d=x==null?Number(y!=null):y==null?-1:(x-y)*(dir==='desc'?-1:1)
    }
    return d||a.id.localeCompare(b.id)
  })
}
export function shopping(plans,optional=false,foods=[]){
  const rows=[];
  for(const p of plans)for(const i of p.snapshot.ingredients){
    if(!optional&&i.optional)continue;
    const a=i.amount==null?null:i.amount*p.servings/p.snapshot.servings;
    const row=rows.find(x=>foodName(x.name,foods)===foodName(i.name,foods)&&x.optional===i.optional&&a!=null&&x.amount!=null&&convert(a,i.unit,x.unit,i.conversion??x.conversion)!=null);
    if(row)row.amount+=convert(a,i.unit,row.unit,i.conversion??row.conversion);else rows.push({...i,amount:a})
  }
  return rows
}
export function foodName(name,foods=[]){
  const n=norm(name),item=foods.find(f=>[f.name,...(f.aliases??[])].some(a=>norm(a)===n));
  return item?norm(item.name):n;
}
export function stock(i,pantry,foods=[]){
  const name=foodName(i.name,foods),rows=pantry.filter(p=>foodName(p.name,foods)===name);
  if(!rows.length)return '不足';
  if(rows.some(p=>p.isStaple))return '常備';
  const vals=rows.map(p=>convert(p.quantity,p.unit,i.unit,i.conversion));
  const sum=vals.reduce((a,v)=>a+(v??0),0);
  return i.amount!=null&&sum>=i.amount?'在庫あり':vals.includes(null)||i.amount==null?'食材名一致／量未確認':'不足 '+fmt(i.amount-sum)+i.unit
}
export const remaining=(t,now=Date.now())=>Math.max(0,t.end?Math.ceil((t.end-now)/1000):t.left);


/* A single browse genre per recipe, independent of editable recipe metadata. */
const genreOrder=['おにぎり','ご飯・丼もの','麺類','パン・粉もの','肉料理','魚介料理','卵・豆腐料理','野菜・副菜','汁物・スープ','鍋料理','デザート・おやつ','飲み物','たれ・調味料','主菜・おかず','その他'];
// Specific dish forms outrank ingredients (e.g. meat soboro onigiri).
const formGenres=[
 ['おにぎり',/おにぎり|おむすび|握り飯|にぎりめし|onigiri/i],
 ['汁物・スープ',/汁物|味噌汁|みそ汁|お吸い物|豚汁|スープ|ポタージュ|けんちん汁/],
 ['鍋料理',/鍋料理|水炊き|しゃぶしゃぶ|すき焼き|もつ鍋|キムチ鍋|寄せ鍋/],
 ['麺類',/麺類|ラーメン|うどん|そば|蕎麦|そうめん|素麺|パスタ|スパゲッ?ティ|焼きそば|ビーフン|フォー|冷麺|つけ麺/],
 ['パン・粉もの',/パン・粉もの|食パン|トースト|サンドイッチ|ホットサンド|ロールパン|ベーグル|ピザ|お好み焼き|たこ焼き|パンケーキ|ホットケーキ|クレープ|チヂミ/],
 ['デザート・おやつ',/デザート|おやつ|スイーツ|お菓子|製菓|ケーキ|プリン|ゼリー|アイスクリーム|クッキー|ブラウニー|大福|団子|どら焼き|ムース|焼き芋/],
 ['飲み物',/飲み物|ドリンク|スムージー|ジュース|シェイク|飲料/],
 ['たれ・調味料',/たれ・調味料|ドレッシング|調味料|ソース・たれ|漬けだれ|合わせ調味料/],
 ['ご飯・丼もの',/ご飯・丼もの|炊き込みご飯|混ぜご飯|ごはん|ご飯|ライス|丼|炒飯|チャーハン|リゾット|オムライス|カレーライス|カレー|雑炊|お粥|おかゆ|寿司|すし|パエリア|お茶漬け/],
];
const exactGenres=[
 ['肉料理',/^(肉|肉料理|肉のおかず|鶏肉|豚肉|牛肉|鶏肉料理|豚肉料理|牛肉料理)$/],
 ['魚介料理',/^(魚|魚料理|魚介|魚介料理|海鮮|魚介類|シーフード)$/],
 ['卵・豆腐料理',/^(卵|卵料理|豆腐|豆腐料理|大豆料理|卵・豆腐料理)$/],
 ['野菜・副菜',/^(野菜|野菜料理|野菜・副菜|サラダ|副菜|漬物|常備菜|きのこ料理)$/],
 ['ご飯・丼もの',/^(米料理|ご飯もの|ごはんもの|丼物|丼もの)$/],
 ['パン・粉もの',/^(パン|粉もの|粉物)$/],
 ['麺類',/^(麺|麺類|ヌードル)$/],
 ['汁物・スープ',/^(汁物・スープ|汁物)$/],
 ['鍋料理',/^(鍋|鍋料理)$/],
 ['たれ・調味料',/^(たれ|タレ|ソース|調味料|たれ・調味料)$/],
];
const nameGenres=[
 ['肉料理',/鶏|牛肉|牛すじ|豚|ひき肉|挽き肉|合いびき|手羽|ささみ|肉そぼろ|ハンバーグ|ステーキ|唐揚げ|から揚げ|ローストビーフ|ベーコン|ソーセージ|鶏ハム|生姜焼き|しょうが焼き|焼肉|焼き肉|ハムカツ|メンチカツ|とんかつ|トンカツ|肉じゃが|餃子|ギョーザ|回鍋肉/],
 ['魚介料理',/鮭|さけ|サーモン|鯖|さば|サバ|鯵|アジ|鰯|いわし|イワシ|鰤|ぶり|ブリ|まぐろ|マグロ|鮪|ツナ|しらす|じゃこ|帆立|ホタテ|ほたて|あさり|貝|海老|えび|エビ|いか|イカ|たこ|タコ|鰻|うなぎ|明太子|たらこ|タラコ|たら|タラ|かつお|カツオ|さんま|サンマ|シーフード|魚/],
 ['卵・豆腐料理',/卵|玉子|たまご|豆腐|厚揚げ|納豆|大豆|豆乳|麻婆豆腐|オムレツ|だし巻き/],
 ['野菜・副菜',/キャベツ|白菜|きゅうり|キュウリ|玉ねぎ|玉葱|たまねぎ|もやし|ブロッコリー|にんじん|人参|小松菜|ほうれん草|茄子|なす|ナス|ピーマン|パプリカ|大根|ごぼう|れんこん|かぼちゃ|南瓜|じゃがいも|さつまいも|きのこ|キノコ|しいたけ|しめじ|えのき|野菜|サラダ|お浸し|おひたし|浅漬け|ナムル|温野菜/],
];
const nonGenre=/^(減量|高タンパク|低カロリー|低糖質|糖質制限|ダイエット|簡単|手軽|時短|節約|作り置き|冷凍|冷凍保存|ストック|健康|ヘルシー|朝食|昼食|夕食|夜食|弁当|常備|油なし|電子レンジ|レンジ|和風|その他|無分類)$/;
export function recipeGenre(r){
  const name=String(r?.name??'').normalize('NFKC');
  const categories=[...new Set([].concat(r?.category??[]).map(v=>String(v).normalize('NFKC').trim()).filter(Boolean))];
  const tags=[].concat(r?.tags??[]).map(v=>String(v).normalize('NFKC').trim());
  if(formGenres[0][1].test(name)||[...categories,...tags].some(v=>formGenres[0][1].test(v)))return 'おにぎり';
  // A recognized explicit recipe category overrides title inference.
  for(const v of categories){
    const exact=exactGenres.find(([,rule])=>rule.test(v));
    if(exact)return exact[0];
    const form=formGenres.find(([,rule])=>rule.test(v));
    if(form)return form[0];
  }
  const form=formGenres.find(([,rule])=>rule.test(name));
  if(form)return form[0];
  const meal=nameGenres.find(([,rule])=>rule.test(name));
  if(meal)return meal[0];
  if(categories.some(v=>/^(主食|米|ご飯|ごはん)$/.test(v)))return 'ご飯・丼もの';
  if(categories.some(v=>/^(主菜|おかず|主菜・おかず)$/.test(v)))return '主菜・おかず';
  // Keep a meaningful custom user category if no standard genre applies.
  return categories.find(v=>!nonGenre.test(v))??'その他';
}
export function recipeGenreGroups(rows,{respectOrder=false}={}){
  const groups=new Map();
  for(const r of rows){
    const label=recipeGenre(r);
    if(!groups.has(label))groups.set(label,[]);
    groups.get(label).push(r)
  }
  const rank=label=>label==='その他'?genreOrder.length+1:genreOrder.includes(label)?genreOrder.indexOf(label):genreOrder.length;
  const entries=[...groups];
  if(!respectOrder)entries.sort(([a],[b])=>rank(a)-rank(b)||a.localeCompare(b,'ja'));
  return entries.map(([label,recipes])=>({label,recipes}))
}
