import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseImport,recipe,search} from '../docs/core.mjs';
import {duplicate} from '../docs/external.mjs';
const pack=JSON.parse(readFileSync(new URL('../docs/assets/onigiri-pack-20261228.json',import.meta.url)));
const rows=parseImport(JSON.stringify(pack));
test('25 onigiri recipes validate, with unique stable IDs and correct serving units',()=>{
 assert.equal(rows.length,25);
 assert.ok(rows.every(x=>x.r && !x.error));
 const rs=rows.map(x=>x.r);
 assert.equal(new Set(rs.map(r=>r.id)).size,25);
 assert.equal(search(rs,{q:'おにぎり'}).length,25);
 for(const r of rs){
  assert.ok(r.category.includes('おにぎり'));
  assert.equal(r.ingredients[0].amount,120*r.servings);
  assert.equal(r.ingredients[1].amount,0.5*r.servings);
  assert.equal(r.nutrition.kcal,null);
  assert.ok(r.ingredients.every(i=>i.nutritionBasis==='ingredientAmount'));
  assert.ok(r.steps.length>=3);
 }
 assert.equal(rs.filter(r=>r.tags.includes('小分け冷凍')).length,19);
 assert.equal(rs.filter(r=>r.tags.includes('当日調理')).length,6);
 for(let i=0;i<rs.length;i++)for(let j=i+1;j<rs.length;j++)assert.equal(duplicate(rs[i],rs[j]),false);
 assert.equal(duplicate(rs[0],recipe({...rs[0],id:'different'})),true);
});
