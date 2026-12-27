import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseImport,recipe,recipeGenre,recipeGenreGroups} from '../docs/core.mjs';
import {duplicate,sourceLink} from '../docs/external.mjs';
import {ingredientPurposeGroups} from '../docs/ingredients.mjs';
const read=name=>JSON.parse(readFileSync(new URL('../docs/assets/'+name,import.meta.url)));
const original=read('onigiri-pack-20261228.json').recipes.map(r=>recipe(r));
const pack=read('shop-onigiri-pack-20261228.json');
const rows=parseImport(JSON.stringify(pack));
test('22 original household recipes from nine shops with source, serving, steps and explicit purposes',()=>{
 assert.equal(rows.length,22);
 assert.ok(rows.every(x=>x.r&&!x.error));
 const rs=rows.map(x=>x.r);
 assert.equal(new Set(rs.map(r=>r.id)).size,22);
 assert.equal(new Set(rs.map(r=>r.name)).size,22);
 assert.equal(new Set(rs.map(r=>r.tags[2])).size,9);
 assert.equal(rs.filter(r=>r.tags.includes('作り置き')).length,11);
 assert.equal(rs.filter(r=>r.tags.includes('一部作り置き')).length,4);
 assert.equal(rs.filter(r=>r.tags.includes('当日調理')).length,7);
 assert.equal(rs.filter(r=>r.tags.includes('人気メニュー')).length,17);
 for(const r of rs){
  assert.equal(recipeGenre(r),'おにぎり');
  assert.equal(r.servings,4);
  assert.equal(r.ingredients[0].amount,480);
  assert.equal(r.nutrition.kcal,null);
  assert.ok(r.ingredients.every(i=>typeof i.purpose==='string'&&i.purpose.length&&i.nutrition.kcal===null));
  assert.ok(r.ingredients.every(i=>!i.name.includes('にんにく')&&!i.name.includes('ニンニク')));
  assert.ok(r.steps.length>=3);
  assert.ok(sourceLink(r)?.startsWith('https://'));
  assert.equal(r.source.officialRecipe,false);
  assert.equal(ingredientPurposeGroups(r).flatMap(g=>g.items).length,r.ingredients.length);
 }
 const groups=recipeGenreGroups([...original,...rs,recipe(read('seed.json').recipes[0])]);
 assert.equal(groups.find(g=>g.label==='おにぎり').recipes.length,47);
 assert.equal(groups.flatMap(g=>g.recipes).length,48);
});
test('versioned pack recipes remain distinct even when research cites a shared menu page',()=>{
 const rs=rows.map(x=>x.r),existing=[...original];
 for(const r of rs){
  assert.ok(!existing.some(x=>duplicate(x,r)),r.name);
  existing.push(r);
 }
 assert.equal(existing.length,47);
 assert.ok(duplicate(rs[0],structuredClone(rs[0])));
 assert.ok(duplicate(rs[0],{...rs[0],id:'different'}));
 const a={id:'a',name:'レシピA',source:{url:'https://example.com/recipe'}},b={id:'b',name:'Recipe B',source:{url:'https://example.com/recipe'}};
 assert.ok(duplicate(a,b),'normal same-URL imports must still deduplicate');
});
test('stock only describes the prepared ingredient, with partial recipes distinguishing finish ingredients',()=>{
 const rs=rows.map(x=>x.r);
 for(const r of rs.filter(x=>x.tags.includes('小分け冷凍'))){
  assert.ok(r.steps.some(s=>s.instruction.includes('冷凍')&&s.instruction.includes('再加熱')));
 }
 for(const r of rs.filter(x=>x.tags.includes('一部作り置き')))assert.ok(r.ingredients.some(i=>/当日|直前|タルタル|卵焼き|たれ/.test(i.purpose)),r.name);
});
