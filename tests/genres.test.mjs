import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recipeGenre,recipeGenreGroups,search,recipe} from '../docs/core.mjs';
const pack=JSON.parse(readFileSync(new URL('../docs/assets/onigiri-pack-20261228.json',import.meta.url))).recipes;
const rawSeed=JSON.parse(readFileSync(new URL('../docs/assets/seed.json',import.meta.url))).recipes[0];
test('all 25 rice balls have exactly one genre and preserve their original data',()=>{
 const rows=[...pack.map(recipe),recipe(rawSeed)];
 const before=JSON.stringify(rows),groups=recipeGenreGroups(rows);
 assert.equal(groups.find(g=>g.label==='おにぎり').recipes.length,25);
 assert.equal(groups.find(g=>g.label==='ご飯・丼もの').recipes.length,1);
 assert.equal(groups.flatMap(g=>g.recipes).length,26);
 assert.equal(JSON.stringify(rows),before);
});
test('practical genre handles recipe category, dish title, user-defined labels and unknowns',()=>{
 const cases=[
  [{name:'卵黄おにぎり',category:['主食','和食']},'おにぎり'],
  [{name:'豚キムチラーメン',category:['韓国風']},'麺類'],
  [{name:'鶏むね肉のスープ',category:['減量']},'汁物・スープ'],
  [{name:'甘辛ベーコン',category:[]},'肉料理'],
  [{name:'鮭の塩焼き',category:['和食']},'魚介料理'],
  [{name:'冷奴',category:['豆腐料理']},'卵・豆腐料理'],
  [{name:'スタミナキャベツ',category:['減量']},'野菜・副菜'],
  [{name:'カレー',category:['たれ・調味料']},'たれ・調味料'],
  [{name:'焼き芋',category:['減量']},'デザート・おやつ'],
  [{name:'試作A',category:['家族のレシピ']},'家族のレシピ'],
  [{name:'試作B',category:['高タンパク']},'その他'],
  [{name:'まかない',category:['主菜']},'主菜・おかず']
 ];
 for(const [row,label] of cases)assert.equal(recipeGenre(row),label,row.name);
});
test('grouping respects search/filter results, ordering within groups, and has no duplicates',()=>{
 const rows=[...pack.map(recipe),recipe(rawSeed)];
 const filtered=search(rows,{q:'おにぎり',sort:'time:asc'});
 const result=recipeGenreGroups(filtered);
 assert.equal(result.length,1);
 assert.deepEqual(result[0].recipes.map(r=>r.id),filtered.map(r=>r.id));
 assert.equal(new Set(result.flatMap(g=>g.recipes.map(r=>r.id))).size,25);
});

test('explicit result order is preserved when browsing search and sort results',()=>{
 const rows=[recipe(rawSeed),...pack.map(r=>recipe(r))];
 const grouped=recipeGenreGroups(rows,{respectOrder:true});
 assert.equal(grouped[0].label,'ご飯・丼もの');
 assert.equal(grouped[1].label,'おにぎり');
});
