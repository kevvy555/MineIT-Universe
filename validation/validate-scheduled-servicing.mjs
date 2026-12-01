import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const load = name => readFile(new URL('../data/'+name+'.json',import.meta.url),'utf8').then(JSON.parse);
const [machines,substances,manifest] = await Promise.all(['machines','substances','manifest'].map(load));
assert.ok(manifest.schemaVersion >= 14);
const base = {
  "machine-drill-machine": [
    500,
    50,
    100
  ],
  "machine-crusher-machine": [
    500,
    50,
    100
  ],
  "machine-smelter-machine": [
    500,
    25,
    200
  ],
  "machine-furnace-machine": [
    500,
    25,
    100
  ],
  "machine-cutting-machine": [
    500,
    50,
    75
  ],
  "machine-warehouse-handler": [
    1000,
    50,
    0
  ],
  "machine-bulk-stacker": [
    1000,
    100,
    0
  ],
  "machine-assembly-crane": [
    1000,
    200,
    0
  ]
};
const modes = {
  "standard-shaft": [
    500,
    50,
    0
  ],
  "deep-hard-rock": [
    500,
    75,
    100
  ],
  "deep-core": [
    500,
    100,
    250
  ]
};
const ids = ["substance-refined-lubricant","substance-coolant"];
const substanceIds = new Set(substances.map(x=>x.id));
let count=0;
function validate(op,expected,label){
 const profile=op.scheduledService;
 if(!expected){assert.equal(profile,undefined,label+' must not invent a service');return;}
 assert.ok(profile,label+' missing scheduled service');
 assert.equal(profile.intervalProductiveHours,expected[0]);
 assert.ok(Number.isFinite(profile.intervalProductiveHours)&&profile.intervalProductiveHours>0);
 assert.equal(profile.overdueWearMultiplier,2);
 assert.deepEqual(profile.materials,expected.slice(1).flatMap((quantityKg,i)=>quantityKg>0?[{resourceId:ids[i],quantityKg}]:[]));
 assert.equal(new Set(profile.materials.map(x=>x.resourceId)).size,profile.materials.length);
 for(const item of profile.materials) assert.ok(substanceIds.has(item.resourceId)&&Number.isFinite(item.quantityKg)&&item.quantityKg>0,label);
 assert.ok(!(op.operatingConsumables||[]).some(x=>ids.includes(x.resourceId)),label+' duplicate hourly service fluid');
 count++;
}
for(const machine of machines){
 validate(machine.operating,base[machine.id],machine.id);
 for(const [mode,op] of Object.entries(machine.operating.configurationProfiles||{})) validate(op,machine.id==='machine-underground-mining-system'?modes[mode]:undefined,machine.id+'/'+mode);
}
assert.equal(count,11);
console.log('Validated '+count+' exact scheduled machinery service profiles, canonical kg materials, no duplicated hourly fluid consumption.');
