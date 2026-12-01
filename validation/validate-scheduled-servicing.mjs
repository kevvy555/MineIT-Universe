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

const buildings=await load('buildings');
const buildingById=new Map(buildings.map(x=>[x.id,x]));
const capacities={
  "building-quarry": [
    5,
    7,
    10,
    14,
    20
  ],
  "building-simple-pit-mine": [
    7,
    10,
    14,
    21,
    32
  ],
  "building-deep-mine": [
    8,
    12,
    16,
    25,
    39
  ],
  "building-basic-refinery": [
    6,
    8,
    11,
    19,
    27
  ],
  "building-warehouse": [
    3,
    5,
    6,
    7,
    10
  ],
  "building-stockpile": [
    3,
    3,
    3,
    3,
    3,
    3,
    3,
    3,
    3,
    3
  ]
};
for(const [id,expected] of Object.entries(capacities)){
 const row=buildingById.get(id);
 assert.deepEqual(row.levelProfiles.map(l=>l.level),expected.map((_,i)=>i+1),id);
 assert.deepEqual(row.levelProfiles.map(l=>l.maintenanceCapacityM3),expected,id);
 assert.ok(row.levelProfiles.every(l=>Number.isFinite(l.maintenanceCapacityM3)&&l.maintenanceCapacityM3>0),id);
}
const plant=buildingById.get('building-power-plant');
assert.equal(plant.mobileMineInitialBalance.solidFuelStorageFraction,.9);
assert.deepEqual(plant.levelProfiles.map(l=>l.capacity),[30,60,90,150,240]);
assert.ok(plant.levelProfiles.every(l=>l.maintenanceCapacityM3===undefined),'Do not add plant capacity twice');
const port=buildingById.get('building-spaceport');
assert.equal(port.mobileLandingDesignation.storageCapacityM3,0);
assert.deepEqual(port.levelProfiles.map(l=>l.maintenanceCapacityM3),[18,36,54,72,108]);
assert.deepEqual(port.levelProfiles.map(l=>l.freightCapacityM3),[162,324,486,648,972]);
assert.ok(port.levelProfiles.every(l=>l.capacity===l.freightCapacityM3+l.maintenanceCapacityM3));
assert.equal(substances.find(x=>x.id===ids[0]).densityKgPerM3,800);
assert.equal(substances.find(x=>x.id===ids[1]).densityKgPerM3,950);
console.log('Validated protected maintenance capacities and unchanged power/port allocations.');

// A03: exact optional slot; no change to required roles or production counts.
for(const id of ["building-quarry","building-simple-pit-mine","building-deep-mine"]){
 const building=buildingById.get(id);
 assert.ok(building.machineIds.includes('machine-warehouse-handler'));
 for(const config of building.equipmentConfigurations){
  const rows=config.equipment.filter(x=>x.machineId==='machine-warehouse-handler');
  assert.equal(rows.length,1,id+'/'+config.id);
  assert.equal(rows[0].role,'optional');
  assert.equal(rows[0].capabilityConfigurationId,null);
  assert.deepEqual(rows[0].quantityByLevel,config.applicableLevels.map(level=>({level,quantity:1,approval:'Approved'})));
  assert.deepEqual(rows[0].dependsOnMachineIds,[]);
 }
}
const warehouse=buildingById.get('building-warehouse').equipmentConfigurations[0];
assert.deepEqual(warehouse.equipment.find(x=>x.machineId==='machine-warehouse-handler').quantityByLevel.map(x=>x.quantity),[1,2,3,4,6]);
const crane=warehouse.equipment.find(x=>x.machineId==='machine-assembly-crane');
assert.equal(crane.role,'optional');
assert.deepEqual(crane.quantityByLevel.map(x=>x.quantity),[1,1,1,1,1]);
console.log('Validated A03/A04 extraction handler slots and revised maintenance capacities without changing required fit-outs.');
