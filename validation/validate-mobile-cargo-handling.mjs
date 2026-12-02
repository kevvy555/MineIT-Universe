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
  if (name==='mobile-biological-resources') {
    assert.deepEqual(p,{priority:'Food',form:'unitised'});
    const densityById = {
      'mobile-food-crops':500, 'mobile-food-edible-flora':300, 'mobile-food-herds':750,
      'mobile-food-aquatic-food':800, 'mobile-food-fungi':250, 'mobile-food-algae':600,
      'mobile-food-synthetic-nutrient':850
    };
    assert.ok(Object.hasOwn(densityById,row.id),row.id+' requires approved food density');
    assert.equal(row.massPerUnitKg,10,row.id+' approved mass per existing gameplay unit');
    assert.equal(row.densityKgPerM3,densityById[row.id],row.id+' approved storage density');
    assert.deepEqual(row.storageBuildingIds,['building-warehouse']);
    for (const key of ['massPerUnitKg','densityKgPerM3','storageBuildingIds']) {
      assert.equal(row.fieldApprovalStatuses?.[key],'Approved',row.id+' '+key);
    }
  }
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
 ['substance-refined-lubricant','Build','unitised'],['substance-coolant','Build','unitised'],
 ['named-substance-propellant','Fuel','unsupported'],['named-substance-fresh-concrete','Build','unsupported'],
 ['part-mechanical-parts','Build','unitised'],['machine-assembly-crane','Build','indivisible']
]) assert.deepEqual(records.get(id)?.mobileCargoHandling,{priority,form},id);
for (const [id,density] of [['substance-refined-lubricant',800],['substance-coolant',950]]) {
  const row=records.get(id);
  assert.equal(row.massPerUnitKg,1,id+' existing kg basis');
  assert.equal(row.densityKgPerM3,density,id+' effective packaged density');
  assert.equal(row.fieldApprovalStatuses.massPerUnitKg,'Approved');
  assert.equal(row.fieldApprovalStatuses.densityKgPerM3,'Approved');
}
assert.equal(records.get('substance-lubricant-capable-liquid').mobileCargoHandling.form,'unsupported');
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
assert.deepEqual([landing.level,landing.constructionCostCC,landing.constructionLabourHours,landing.storageCapacityM3,landing.machinerySlots,landing.constructedSurface,landing.independentExpansion,landing.capacityRule,landing.clearanceMPerSide],[0,0,0,0,0,false,true,'actual-ship-footprint-and-clearance',3]);
assert.ok(!Object.hasOwn(landing,'maximumSlopeDegrees') && !Object.hasOwn(landing,'maximumPlaneDeviationM'));
console.log('Approved Space Port capacity, shared slot limits, cumulative construction and independent landing designation validated.');

const profiles=[
 ['machine-haulage-truck',6000,3,null,6000,40,30,null,25,60,true],
 ['machine-general-cargo-truck',8000,30,[6,2.5,2.5],7000,40,30,[9,3,3.5],94.5,70,false],
 ['machine-heavy-transporter',30000,120,[10,4,3],18000,25,15,[12,4,4],192,180,false]
];
const dimensions = d => d===null?null:[d.lengthM,d.widthM,d.heightM];
for(const [id,payload,volume,envelope,mass,road,offroad,transport,tvol,freight,tip] of profiles){
 const row=records.get(id), p=row.vehicleProfile;
 assert.equal(p.approval,'Approved');
 assert.deepEqual([p.payloadKg,p.cargoVolumeM3,dimensions(p.maximumLoadDimensions),p.emptyMassKg,p.roadSpeedKph,p.offRoadSpeedKph,dimensions(p.transportDimensions),p.transportVolumeM3,p.foundingCargoUnits,p.selfTipping],[payload,volume,envelope,mass,road,offroad,transport,tvol,freight,tip]);
 assert.deepEqual([p.rangeKm,p.drivers,p.rechargeHours],[48,1,1]);
 assert.deepEqual(p.cargoForms,tip?['loose-bulk']:['unitised','indivisible']);
 if(!tip){
   assert.equal(row.manufacturing.finishedMassKg,mass);
   assert.equal(row.storageVolumeM3,tvol);
   assert.equal(p.foundingCargoUnits,Math.ceil(mass/100));
   const crane=records.get('machine-assembly-crane').operating.handlingProfile;
   assert.ok(mass<=crane.maximumIndividualLoadKg);
   assert.ok(transport.every((d,i)=>d<=dimensions(crane.maximumIndividualLoadDimensions)[i]));
 }
}
assert.deepEqual(['machine-general-cargo-truck','machine-heavy-transporter'].map(id=>[records.get(id).manufacturing.manufacturerCostCC,records.get(id).manufacturing.manufacturerQuoteCC]),[[144000,180000],[360000,450000]]);
console.log('Approved road freight profiles and crane transport limits validated.');

const shipPolicy=load('industrial-specifications')[0].mobileShipCargoHandling;
assert.equal(shipPolicy.approval,'Approved');
const ids=['machine-warehouse-handler','machine-bulk-stacker','machine-assembly-crane'];
assert.deepEqual(shipPolicy.fitOuts.map(f=>[f.role,f.slotCategory,f.slotCount,f.installedMachines.map(m=>[m.machineId,m.quantity])]),[
 ['founding-colony','cargo-handling',3,ids.map(id=>[id,1])],
 ['corporate-supply','cargo-handling',3,ids.map(id=>[id,1])],
 ['general-cargo-buyer','cargo-handling',1,[[ids[0],1]]],
 ['bulk-material-buyer','cargo-handling',1,[[ids[1],1]]],
 ['heavy-equipment-buyer','cargo-handling',1,[[ids[2],1]]]
]);
assert.equal(shipPolicy.installedEquipmentCountsAsFreight,false);
assert.equal(shipPolicy.operatingSupplyOwner,'ship');
assert.equal(shipPolicy.arrivalPolicy,'existing-game-arrival-and-atmospheric-restrictions');
const selected=ids.map(id=>records.get(id));
const sum = fn=>selected.reduce((n,r)=>n+fn(r),0);
assert.ok(Math.abs(sum(r=>r.manufacturing.finishedMassKg)-26484.3)<1e-8);
assert.ok(Math.abs(sum(r=>r.operating.powerUnits)-9)<1e-8);
assert.ok(Math.abs(sum(r=>r.operating.idlePowerUnits)-.9)<1e-8);
assert.equal(sum(r=>r.operating.workforce),4);
assert.ok(Math.abs(sum(r=>r.operating.scheduledService.materials[0].quantityKg/r.operating.scheduledService.intervalProductiveHours)-.35)<1e-8);
const shipProfiles=load('ship-class-runtime-profiles');
const shipClasses=[...load('ship-classes'),...load('ship-classes-game')];
const pioneer=shipProfiles.find(p=>p.shipClassId==='ship-class-asterion-pioneer-colony-transport');
assert.deepEqual([pioneer.mobileLandingEnvelope.widthM,pioneer.mobileLandingEnvelope.lengthM,pioneer.mobileLandingEnvelope.heightM],[18,30,12]);
assert.equal(pioneer.mobileLandingEnvelope.sourceType,'existing-game-render-footprint');
assert.equal(shipClasses.find(s=>s.id===pioneer.shipClassId).specifications.atmosphericCapability,'full landing');
assert.equal(shipPolicy.internalPowerAndMachineSuppliesAssumed,true);
assert.deepEqual(Object.entries(shipPolicy.landingEnvelopesByBerthClass).map(([key,d])=>[key,d.lengthM,d.widthM,d.heightM]),[
 ['small',20,12,8],['medium',40,24,14],['large',80,40,25],['very-large',160,80,50],['mega',400,160,100]
]);
assert.deepEqual(shipPolicy.genericVisitorBerthClasses,{
 'corporate-supply':'medium','general-cargo-buyer':'small','bulk-material-buyer':'medium','heavy-equipment-buyer':'medium','engineering-visitor':'medium'
});
for (const profile of shipProfiles) {
 const shipClass=shipClasses.find(s=>s.id===profile.shipClassId);
 assert.ok(shipClass && shipPolicy.landingEnvelopesByBerthClass[shipClass.specifications.berthClass],profile.shipClassId+' must resolve approved class dimensions');
 assert.ok(!Object.hasOwn(profile,'cargoAperture'));
}
assert.ok(shipProfiles.filter(p=>p!==pioneer).every(p=>!p.mobileLandingEnvelope),'use shared approved berth-class dimensions');
console.log('Approved ship fit-outs, class/visitor dimensions, founding override and assumed onboard supplies validated.');

// MineIT Mobile #790 approved local storage profiles (D01–D04).
const local = load('industrial-specifications')[0].mobileBuildingStorage;
assert.equal(local.approval, 'Approved');
const expectedLocal = {"building-accommodation-building":[6,12,24,36,60],"building-headquarters":[3,6,9,12,15],"building-industry":[12,24,36,60,90],"building-farm":[6,12,18,24,30],"building-ranch":[6,12,18,24,30],"building-bio-harvester":[6,12,18,24,30],"building-agricultural-dome":[6,12,18,24,30],"building-algae-facility":[6,12,18,24,30],"building-collection-camp":[3],"building-extraction-rig":[6,12,18,24,30]};
const buildingIds = new Set(load('buildings').map(b=>b.id));
assert.equal(local.profiles.length, Object.keys(expectedLocal).length);
assert.equal(new Set(local.profiles.map(p=>p.buildingId)).size, local.profiles.length);
for (const p of local.profiles) {
  assert.ok(buildingIds.has(p.buildingId));
  assert.deepEqual(p.levels, expectedLocal[p.buildingId].map((resourceCapacityM3,i)=>({level:i+1,resourceCapacityM3,maintenanceCapacityM3:2})));
  assert.deepEqual(p.optionalHandlingRoles,[{machineId:'machine-warehouse-handler',maximumPerLevel:1},{machineId:'machine-bulk-stacker',maximumPerLevel:1}]);
}
for (const [id,mass,density] of [['crude-oil',50,850],['natural-gas',10,150],['hydrogen',1,15]]) {
 const r=records.get('mobile-resource-'+id);
 assert.deepEqual([r.massPerUnitKg,r.densityKgPerM3,r.storageBuildingIds,r.mobileCargoHandling.form],[mass,density,['building-extraction-rig'],'unsupported']);
 for(const key of ['massPerUnitKg','densityKgPerM3','storageBuildingIds']) assert.equal(r.fieldApprovalStatuses[key],'Approved');
}
assert.equal(local.fluidStorage.roadTransportSupported,false);
assert.equal(local.foodConsumption.ordinaryDestinationBuildingId,'building-accommodation-building');
assert.equal(local.foodConsumption.corporateFoodReceiptBuildingId,'building-spaceport');
assert.equal(local.foodConsumption.minimumPortLevel,1);
console.log('Approved Mobile local storage, handling slots and fluid storage-only values validated.');
