import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ingredientPurpose,ingredientPurposeGroups} from '../docs/ingredients.mjs';
import {recipe,amountText,adjust} from '../docs/core.mjs';
const recipes=JSON.parse(readFileSync(new URL('../docs/assets/onigiri-pack-20261228.json',import.meta.url))).recipes.map(r=>recipe(r));
const get=id=>recipes.find(r=>r.id.endsWith('-'+id));
test('all 25 onigiri recipes have specific groups and preserve each original ingredient index and data',()=>{
 for(const r of recipes){
  const before=structuredClone(r),groups=ingredientPurposeGroups(r),items=groups.flatMap(g=>g.items);
  assert.equal(groups[0].purpose,'おにぎり本体（ご飯・海苔）');
  assert.equal(groups[0].items.length,2);
  assert.ok(groups.every(g=>!g.purpose.includes('未指定')),r.name);
  assert.deepEqual(items.map(x=>x.index).sort((a,b)=>a-b),r.ingredients.map((_,n)=>n));
  for(const {ingredient,index} of items)assert.equal(ingredient,r.ingredients[index]);
  assert.deepEqual(r,before);
 }
});
test('two seaweed measurements stay separate; trial portions retain their group',()=>{
 const r=get('nori');
 assert.equal(ingredientPurpose(r,1),'おにぎり本体（ご飯・海苔）');
 assert.equal(ingredientPurpose(r,2),'具材用（作り置き）');
 assert.equal(amountText(r.ingredients[1],0.5),'1枚');
 assert.equal(amountText(r.ingredients[2],0.5),'2枚');
 const a=adjust(r,{1:10,2:20});
 assert.equal(ingredientPurpose(a,1),ingredientPurpose(r,1));
 assert.equal(ingredientPurpose(a,2),ingredientPurpose(r,2));
});
test('karaage separates stock filling, marinade, batter and mayo before eating',()=>{
 const r=get('karaage-mayo');
 assert.equal(ingredientPurpose(r,2),'具材用（作り置き）');
 assert.deepEqual(ingredientPurposeGroups(r).find(g=>g.purpose==='下味用').items.map(x=>x.index),[3,4,5]);
 assert.deepEqual(ingredientPurposeGroups(r).find(g=>g.purpose==='衣・揚げ用').items.map(x=>x.index),[6,7]);
 assert.equal(ingredientPurpose(r,8),'食べる直前に加える');
});
test('manual purpose overrides bundled rule and survives recipe import; original values remain unchanged',()=>{
 const r=get('nori'),next=recipe({...r,ingredients:r.ingredients.map((i,n)=>n===2?{...i,purpose:'佃煮用'}:i)});
 assert.equal(ingredientPurpose(next,2),'佃煮用');
 assert.equal(ingredientPurpose(r,2),'具材用（作り置き）');
 assert.equal(next.ingredients[2].amount,r.ingredients[2].amount);
});
test('unknown recipes use cautious categories and explicit annotations',()=>{
 const r={id:'__proto__',name:'炒め物',ingredients:[{name:'鶏肉'},{name:'醤油（下味用）'},{name:'砂糖'},{name:'ごま油'},{name:'小ねぎ',purpose:'仕上げ用'},{name:'大根',group:'副菜用'}]};
 assert.deepEqual(r.ingredients.map((_,n)=>ingredientPurpose(r,n)),['主な材料（用途未指定）','下味用','調味料（用途未指定）','油（用途未指定）','仕上げ用','副菜用']);
});
test('seed recipe distinguishes first heating, extra heating and toppings',()=>{
 const r=JSON.parse(readFileSync(new URL('../docs/assets/seed.json',import.meta.url))).recipes[0];
 assert.equal(ingredientPurpose(r,0),'最初に加熱する材料');
 assert.equal(ingredientPurpose(r,3),'追加加熱用（卵・チーズ）');
 assert.equal(ingredientPurpose(r,8),'仕上げ用');
});
