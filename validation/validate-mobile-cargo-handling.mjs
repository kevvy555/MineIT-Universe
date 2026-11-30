import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const load = name => JSON.parse(readFileSync(new URL('../data/'+name+'.json', import.meta.url),'utf8'));
const names = ['substances','named-substances','mobile-resource-definitions','mobile-biological-resources','parts','machines','products'];
const records = new Map();
for (const name of names) for (const row of load(name)) {
  assert.ok(!records.has(row.id), row.id+' duplicate');
  records.set(row.id,row);
  const p=row.mobileCargoHandling;
  assert.ok(p && ['Food','Fuel','Build','Ore'].includes(p.priority),row.id+' priority');
  assert.ok(['loose-bulk','unitised','indivisible','unsupported'].includes(p.form),row.id+' handling form');
  if (name==='machines') assert.deepEqual(p,{priority:'Build',form:'indivisible'});
  if (name==='parts') assert.deepEqual(p,{priority:'Build',form:'unitised'});
  if (name==='mobile-biological-resources') assert.deepEqual(p,{priority:'Food',form:'unitised'});
  if (['named-substances','mobile-resource-definitions'].includes(name) && p.form!=='unsupported') {
    assert.ok(row.storageBuildingIds?.length && row.massPerUnitKg>0 && row.densityKgPerM3>0,row.id+' requires existing physical stock definition');
    assert.equal(p.form==='loose-bulk',row.stockpileShape==='cone',row.id+' preserve approved stock form');
  }
}
for (const [id,priority,form] of [
 ['mobile-food-crops','Food','unitised'],['named-substance-phosphate-fertiliser','Food','unitised'],
 ['mobile-resource-coal','Fuel','loose-bulk'],['named-substance-steel','Build','unitised'],
 ['mobile-resource-iron-ore','Ore','loose-bulk'],['mobile-resource-timber','Build','unitised'],
 ['named-substance-graded-aggregate','Build','loose-bulk'],['named-substance-cement','Build','unitised'],
 ['substance-refined-lubricant','Build','unsupported'],['substance-coolant','Build','unsupported'],
 ['named-substance-propellant','Fuel','unsupported'],['named-substance-fresh-concrete','Build','unsupported'],
 ['part-mechanical-parts','Build','unitised'],['machine-assembly-crane','Build','indivisible']
]) assert.deepEqual(records.get(id)?.mobileCargoHandling,{priority,form},id);
console.log('Mobile cargo classification validated for '+records.size+' catalogue records; physical eligibility still requires actual approved dimensions/mass/volume.');
