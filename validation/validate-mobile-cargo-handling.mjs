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

const port=load('buildings').find(b=>b.id==='building-spaceport');
assert.ok(port);
assert.deepEqual(port.levelProfiles.map(p=>[p.level,p.capacity,p.freightCapacityM3,p.maintenanceCapacityM3,p.footprint.widthM,p.footprint.lengthM,p.construction.cumulativeLabourHours]),[[1,180,162,18,10,12,216],[2,360,324,36,12,15,324],[3,540,486,54,15,16,432],[4,720,648,72,15,20,540],[5,1080,972,108,20,24,864]]);
const materialIds=['named-substance-graded-aggregate','named-substance-cement','named-substance-steel','named-substance-fired-bricks','named-substance-construction-glass'];
const expectedBoms=[[20400,3600,3000,9600,360],[30600,5400,4500,14400,540],[40800,7200,6000,19200,720],[51000,9000,7500,24000,900],[81600,14400,12000,38400,1440]];
for(const [i,p] of port.levelProfiles.entries()){
 assert.deepEqual(p.construction.cumulativeMaterials.map(m=>m.materialId),materialIds);
 assert.deepEqual(p.construction.cumulativeMaterials.map(m=>m.quantityKg),expectedBoms[i]);
 assert.ok(p.construction.cumulativeMaterials.every(m=>records.has(m.materialId)));
}
const cfg=port.equipmentConfigurations.find(c=>c.id==='cargo-handling');
assert.equal(cfg.sharedSlotCategory,'cargo-handling');
assert.deepEqual(cfg.sharedSlotLimits.map(s=>[s.level,s.quantity]),[[1,2],[2,3],[3,4],[4,5],[5,6]]);
assert.deepEqual(new Set(cfg.equipment.map(e=>e.machineId)),new Set(['machine-assembly-crane','machine-warehouse-handler','machine-bulk-stacker']));
for(const e of cfg.equipment){
 assert.equal(e.role,'optional');
 assert.deepEqual(e.quantityByLevel.map(s=>[s.level,s.quantity]),cfg.sharedSlotLimits.map(s=>[s.level,s.quantity]));
 assert.equal(records.get(e.machineId).operating.handlingProfile.installationCategory,cfg.sharedSlotCategory);
}
const landing=port.mobileLandingDesignation;
assert.deepEqual([landing.level,landing.constructionCostCC,landing.constructionLabourHours,landing.storageCapacityM3,landing.machinerySlots,landing.constructedSurface,landing.independentExpansion,landing.capacityRule,landing.clearanceMPerSide,landing.maximumSlopeDegrees,landing.maximumPlaneDeviationM],[0,0,0,0,0,false,true,'actual-ship-footprint-and-clearance',3,5,.5]);
console.log('Approved Space Port capacity, shared slot limits, cumulative construction and independent landing designation validated.');
