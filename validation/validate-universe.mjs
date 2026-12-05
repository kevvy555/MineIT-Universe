import { readFile, access } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const dataRoot = resolve(repoRoot, 'data');
const manifest = JSON.parse(await readFile(resolve(dataRoot, 'manifest.json'), 'utf8'));
const collections = {};
const collectionFiles = {};

for (const [name, specification] of Object.entries(manifest.collections ?? {})) {
  const files = Array.isArray(specification) ? specification : [specification];
  if (!files.length || files.some(file => typeof file !== 'string' || !file)) throw new Error(`${name} must declare one or more collection files.`);
  collectionFiles[name] = files;
  collections[name] = [];
  for (const file of files) {
    const parsed = JSON.parse(await readFile(resolve(dataRoot, file), 'utf8'));
    if (!Array.isArray(parsed)) throw new Error(`${name} shard ${file} must contain an array.`);
    collections[name].push(...parsed);
  }
}

const errors = [];
const warnings = [];
const byId = new Map();
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const imageStatuses = new Set(['not-generated', 'in-progress', 'generated', 'approved', 'needs-regeneration']);
// Mobile canonical artwork must retain the original lossless PNG alongside its WebP.
const mobileOriginalCollections = new Set([
  'mobileResourceDefinitions', 'mobileBiologicalResources', 'buildings',
  'buildingMobileLevelImages', 'landscapeTiles', 'visualAssets', 'terrainMaterials',
  'gameLandscapeConcepts',
  'shipClasses',
]);

if (!Number.isInteger(manifest.canonicalYear)) errors.push('manifest.canonicalYear must be an integer.');
if (!Number.isInteger(manifest.civilisationBaselineYear)) errors.push('manifest.civilisationBaselineYear must be an integer.');
if (!manifest.calendar) errors.push('manifest.calendar is required.');
if (manifest.canonicalYear !== 5326) errors.push('manifest.canonicalYear must match the Deep Reach canonical era: 5326.');
if (manifest.civilisationBaselineYear !== 5300) errors.push('manifest.civilisationBaselineYear must match the foundation lore baseline: 5300.');
if (!['authored-materialised', 'generated-materialised'].includes(manifest.generation?.mode)) errors.push('manifest.generation.mode must be authored-materialised or generated-materialised.');
if (manifest.generation?.materialised !== true) errors.push('Published universes must have generation.materialised=true.');
if (manifest.generation?.mode === 'generated-materialised' && (manifest.generation.seed == null || !manifest.generation.generatorVersion)) errors.push('Generated universes require generation.seed and generation.generatorVersion.');

for (const [collectionName, records] of Object.entries(collections)) {
  for (const record of records) {
    if (!record?.id) { errors.push(`${collectionName}: record missing id.`); continue; }
    if (!idPattern.test(record.id)) errors.push(`${record.id}: invalid ID format.`);
    if (byId.has(record.id)) errors.push(`${record.id}: duplicate ID.`);
    byId.set(record.id, { collectionName, record });
    if (!record.name) warnings.push(`${record.id}: missing display name.`);

    if (['people', 'ships', 'starSystems'].includes(collectionName) && !record.image) errors.push(`${record.id}: ${collectionName} records require image-generation metadata.`);
    if (record.image) {
      if (typeof record.image.generated !== 'boolean') errors.push(`${record.id}.image.generated must be boolean.`);
      if (!imageStatuses.has(record.image.status)) errors.push(`${record.id}.image.status invalid.`);
      if (!record.image.key) errors.push(`${record.id}.image.key missing.`);
      if (!record.image.promptDescription) errors.push(`${record.id}.image.promptDescription missing.`);
      if (['not-generated', 'in-progress'].includes(record.image.status) && record.image.generated !== false) errors.push(`${record.id}: ${record.image.status} image must have generated=false.`);
      if (record.image.status === 'in-progress' && !record.image.generationBatchId) errors.push(`${record.id}: in-progress image requires generationBatchId.`);
      if (record.image.status === 'in-progress' && !record.image.generationStartedAt) errors.push(`${record.id}: in-progress image requires generationStartedAt.`);
      if (['generated', 'approved'].includes(record.image.status) && record.image.generated !== true) errors.push(`${record.id}: generated/approved image must have generated=true.`);
      if (record.image.generated && record.image.key) {
        try { await access(resolve(repoRoot, record.image.key)); }
        catch { errors.push(`${record.id}: image is marked generated but asset is missing at ${record.image.key}.`); }
        if (mobileOriginalCollections.has(collectionName)) {
          const imageKey = record.image.key;
          if (!imageKey.endsWith('.webp')) {
            errors.push(`${record.id}: published Mobile image must be a WebP at ${imageKey}.`);
          } else {
            const originalPath = resolve(repoRoot, dirname(imageKey), 'Originals', basename(imageKey, '.webp') + '.png');
            try { await access(originalPath); }
            catch { errors.push(`${record.id}: generated Mobile art is missing original PNG at ${originalPath}.`); }
          }
        }
      }
    }
  }
}

function validateRef(sourceId, field, value) {
  if (value == null || value === '') return;
  if (!byId.has(value)) errors.push(`${sourceId}.${field} -> missing ${value}`);
}

for (const { record } of byId.values()) {
  if (record.sourceDocumentId) validateRef(record.id, 'sourceDocumentId', record.sourceDocumentId);
  if (record.provenance?.sourceId) validateRef(record.id, 'provenance.sourceId', record.provenance.sourceId);
  if (record.desktopProfile?.gameId) validateRef(record.id, 'desktopProfile.gameId', record.desktopProfile.gameId);
}

const scalarRefs = {
  starSystems: ['regionId', 'primaryAuthorityOrganisationId', 'homeworldId'],
  planets: ['systemId', 'parentPlanetId', 'governingOrganisationId', 'celestialBodyKindId', 'worldTypeId', 'atmosphereTypeId', 'landscapeTilesetId', 'capitalSettlementId', 'worldAtlasId'],
  landscapeTilesets: ['planetId', 'intendedGameId'],
  landscapeTiles: ['tilesetId', 'planetId', 'landformId', 'biomeId', 'hydrosphereId'],
  worldAtlases: ['planetId', 'originSettlementId'],
  worldAtlasTiles: ['atlasId', 'planetId'],
  worldTypes: ['appliesToKindId'],
  settlements: ['systemId', 'planetId', 'parentLocationId', 'governingOrganisationId'],
  organisations: ['headquartersLocationId', 'parentOrganisationId'],
  organisationUnits: ['organisationId', 'parentUnitId', 'primaryLocationId'],
  facilities: ['organisationId', 'organisationUnitId', 'systemId', 'planetId', 'settlementId'],
  operations: ['organisationId', 'organisationUnitId', 'facilityId', 'economicSectorId'],
  species: ['homeworldId'],
  people: ['speciesId', 'organisationId', 'organisationUnitId', 'workLocationId', 'homeLocationId'],
  economicSectors: ['anchorOrganisationId'],
  visualAssetSeries: ['generationSourceId', 'intendedGameId'],
  gameLandscapeConcepts: ['gameId'],
  visualAssets: ['seriesId', 'intendedGameId', 'landformId', 'biomeId', 'hydrosphereId'],
  terrainMaterials: ['seriesId', 'intendedGameId', 'biomeId'],
  mobileTacticalAssets: ['entityId', 'intendedGameId'],
  shipLines: ['manufacturerOrganisationId', 'flagshipYardFacilityId'],
  shipClasses: ['manufacturerOrganisationId', 'shipLineId'],
  ships: ['organisationId', 'shipClassId', 'homePortLocationId'],
  relationships: ['personAId', 'personBId'],
  currencies: ['sourceDocumentId'],
  loreTopics: ['sourceDocumentId'],
  substances: ['sourceDocumentId'],
  namedSubstances: ['genericSubstanceId'],
  mobileResourceDefinitions: ['gameId', 'genericSubstanceId'],
  mobileResourceOccurrenceProfiles: ['resourceId'],
  mobileBiologicalResources: ['gameId']
};
const arrayRefs = {
  regions: ['administrativeOrganisationIds', 'systemIds'],
  planets: ['dominantLandformIds', 'dominantBiomeIds', 'dominantHydrosphereIds'],
  landscapeTilesets: ['landformIds', 'biomeIds', 'hydrosphereIds', 'adjacencyPreviewIds'],
  worldAtlasTiles: ['neighborTileIds', 'referenceTileIds'],
  organisations: ['economicSectorIds'],
  facilities: ['partnerOrganisationIds'],
  operations: ['managerPersonIds', 'procurementPersonIds', 'shipIds', 'productIds', 'shipClassIds'],
  products: ['producerOrganisationIds'],
  people: ['operationIds', 'shipIds'],
  namedSubstances: ['sourceRawResourceIds', 'upstreamMaterialIds'],
  parts: ['substanceIds', 'machineIds'],
  machines: ['partIds'],
  buildings: ['structuralShellSubstanceIds', 'fitOutSubstanceIds', 'machineIds'],
  buildingMobileLevelImages: [],
  findSites: ['landformIds', 'biomeIds', 'hydrosphereIds', 'surfaceFeatureIds', 'geologyProvinceIds', 'substanceIds', 'geologyProcessIds', 'depositShapeIds'],
  geologyProcesses: ['depositShapeIds'],
  researchTechnologies: ['prerequisiteTechnologyIds', 'unlockedPartIds', 'unlockedMachineIds', 'unlockedBuildingIds', 'unlockedSubstanceIds'],
  shipLines: ['productionOperationIds'],
  shipClasses: ['designerOrganisationIds'],
  ships: ['operationIds', 'personIds'],
  projects: ['organisationIds', 'locationIds', 'personIds', 'shipIds', 'operationIds'],
  events: ['linkedEntityIds'],
  mobileResourceOccurrenceProfiles: [
    'allowedCelestialBodyKindIds',
    'eligibleWorldTypeIds',
    'preferredWorldTypeIds',
    'excludedWorldTypeIds',
    'primaryExtractionZoneIds',
    'secondaryExtractionZoneIds',
    'preferredGeologyProvinceIds',
    'requiredBiomeIds',
    'requiredHydrosphereIds',
    'excludedAtmosphereTypeIds'
  ],
  mobileBiologicalResources: [
    'allowedCelestialBodyKindIds',
    'naturalWorldTypeIds',
    'openAgricultureWorldTypeIds',
    'requiredNaturalBiomeIds',
    'requiredNaturalHydrosphereIds',
    'excludedLandformIds'
  ]
};
const byGenericSubstance = new Map((collections.substances ?? []).map(s => [s.id, s]));
for (const material of collections.namedSubstances ?? []) {
  if (!['raw', 'processed', 'site-made'].includes(material.materialStage)) errors.push(`${material.id}: invalid material stage.`);
  if (!['classified', 'requires-generic-class-review'].includes(material.classificationStatus)) errors.push(`${material.id}: invalid classification status.`);
  if (material.genericSubstanceId) {
    const parent = byGenericSubstance.get(material.genericSubstanceId);
    if (parent && parent.dominantArchetype !== material.dominantArchetype) errors.push(`${material.id}: generic class and named material archetype differ.`);
  }
}
for (const [collectionName, fields] of Object.entries(scalarRefs)) for (const record of collections[collectionName] ?? []) fields.forEach(field => validateRef(record.id, field, record[field]));
for (const [collectionName, fields] of Object.entries(arrayRefs)) {
  for (const record of collections[collectionName] ?? []) for (const field of fields) {
    const values = record[field] ?? [];
    if (!Array.isArray(values)) { errors.push(`${record.id}.${field} must be an array.`); continue; }
    values.forEach(value => validateRef(record.id, field, value));
  }
}
for (const person of collections.people ?? []) if (person.commercialProfile?.economicSectorId) validateRef(person.id, 'commercialProfile.economicSectorId', person.commercialProfile.economicSectorId);

for (const unit of collections.organisationUnits ?? []) {
  if (!unit.parentUnitId) continue;
  const parent = byId.get(unit.parentUnitId)?.record;
  if (parent && parent.organisationId !== unit.organisationId) errors.push(`${unit.id}: parent unit belongs to another organisation.`);
}
for (const planet of collections.planets ?? []) {
  if (!planet.parentPlanetId) continue;
  const parent = byId.get(planet.parentPlanetId)?.record;
  if (parent && parent.systemId !== planet.systemId) errors.push(`${planet.id}: parent world belongs to another system.`);
}

const expectedCatalogueCounts = {
  researchTechnologies: 71,
  substanceArchetypes: 7,
  substanceProperties: 25,
  rarityBands: 9,
  geologyProcesses: 29,
  depositShapes: 36,
  depositStates: 10,
  extractionZones: 5,
  stellarTypes: 16,
  cometTypes: 14,
  ringSystemTypes: 12,
  starSystemTypes: 20
};
for (const [name, expected] of Object.entries(expectedCatalogueCounts)) {
  const actual = (collections[name] ?? []).length;
  if (actual !== expected) errors.push(`${name} catalogue must contain ${expected} rows; found ${actual}.`);
}
const expectedExtractionZones = [
  'extraction-zone-atmosphere',
  'extraction-zone-surface',
  'extraction-zone-shallow',
  'extraction-zone-medium',
  'extraction-zone-deep'
];
const extractionZones = collections.extractionZones ?? [];
for (let index = 0; index < expectedExtractionZones.length; index += 1) {
  const zone = extractionZones[index];
  const expectedId = expectedExtractionZones[index];
  if (!zone || zone.id !== expectedId) errors.push(`extractionZones[${index}] must be ${expectedId}.`);
  if (zone && zone.order !== index) errors.push(`${zone.id}: order must be ${index}.`);
  if (zone && zone.knowledgeScope !== 'designer truth') errors.push(`${zone.id}: extraction zones must be designer truth.`);
}
const researchCategories = new Set(['Salvage', 'PartManufacturing', 'Machine', 'Building', 'SubstanceScience', 'Processing']);
for (const technology of collections.researchTechnologies ?? []) {
  if (!researchCategories.has(technology.category)) errors.push(`${technology.id}: invalid research category.`);
  if (technology.knowledgeScope !== 'designer truth') errors.push(`${technology.id}: research catalogue records must be designer truth.`);
  if (!Number.isInteger(technology.desktopProfile?.pointsRequired) || technology.desktopProfile.pointsRequired <= 0) {
    errors.push(`${technology.id}: legacy Desktop point cost must be a positive integer.`);
  }
  const structuredUnlockCount =
    (technology.unlockedPartIds ?? []).length +
    (technology.unlockedMachineIds ?? []).length +
    (technology.unlockedBuildingIds ?? []).length +
    (technology.unlockedSubstanceIds ?? []).length;
  if (technology.category === 'PartManufacturing') {
    const actualUnlocks = (technology.unlockedPartIds ?? []).length;
    // Retiring a generic product may leave its historical manufacturing
    // technology awaiting a specific named Part unlock decision. This is NOT
    // permission to award both replacement products or invent a new unlock.
    const pendingMigration = actualUnlocks === 0 &&
      (technology.partUnlockReview ?? []).length === 1 &&
      technology.partUnlockReview.every(review =>
        review.reviewStatus === 'unapproved-technology-mapping' &&
        review.supersededFamily && review.candidatePartIds?.length > 0);
    if (actualUnlocks !== 1 && !pendingMigration) {
      errors.push(`${technology.id}: PartManufacturing requires exactly one unlocked Part or one explicit unresolved legacy migration.`);
    }
  }
  if (technology.category === 'Machine' && (technology.unlockedMachineIds ?? []).length !== 1) {
    errors.push(`${technology.id}: Machine technology must unlock exactly one canonical machine.`);
  }
  if (technology.category === 'Building' && (technology.unlockedBuildingIds ?? []).length !== 1) {
    errors.push(`${technology.id}: Building technology must unlock exactly one canonical building.`);
  }
  if (technology.category !== 'Building' && (technology.unlockedBuildingIds ?? []).length) {
    errors.push(`${technology.id}: non-Building technology must not unlock building IDs.`);
  }
  if (technology.category === 'Processing' && structuredUnlockCount !== 0) {
    errors.push(`${technology.id}: Processing placeholder technology must retain source notes without inventing structured unlock entities.`);
  }
}
for (const property of collections.substanceProperties ?? []) {
  if (!['numeric', 'classification'].includes(property.propertyKind)) errors.push(`${property.id}: invalid substance property kind.`);
}
const assignmentStatuses = new Set(['source-canonical', 'inferred-from-existing-record', 'kind-only']);
const assignmentModes = new Set(['procedural', 'authored-only', 'catalog-legacy']);
for (const planet of collections.planets ?? []) {
  if (!planet.celestialBodyKindId) errors.push(`${planet.id}: celestialBodyKindId missing.`);
  if (!assignmentStatuses.has(planet.surfaceAssignmentStatus)) errors.push(`${planet.id}: invalid surfaceAssignmentStatus.`);
  const kind = byId.get(planet.celestialBodyKindId)?.record;
  if (planet.worldTypeId) {
    const worldType = byId.get(planet.worldTypeId)?.record;
    if (worldType && planet.celestialBodyKindId && worldType.appliesToKindId !== planet.celestialBodyKindId) {
      errors.push(`${planet.id}: worldTypeId ${planet.worldTypeId} does not apply to ${planet.celestialBodyKindId}.`);
    }
  }
  if (planet.atmosphereTypeId === 'atmosphere-gas-giant-envelope' && planet.celestialBodyKindId === 'kind-rocky-planet') {
    errors.push(`${planet.id}: rocky planets cannot use gas-giant envelope atmosphere.`);
  }
  if (planet.surfaceAssignmentStatus === 'kind-only') {
    if (planet.worldTypeId || planet.atmosphereTypeId) errors.push(`${planet.id}: kind-only worlds must not assign world type or atmosphere.`);
    for (const field of ['dominantLandformIds', 'dominantBiomeIds', 'dominantHydrosphereIds']) {
      if ((planet[field] ?? []).length) errors.push(`${planet.id}: kind-only worlds must not list ${field}.`);
    }
  }
  if (['source-canonical', 'inferred-from-existing-record'].includes(planet.surfaceAssignmentStatus)) {
    if (!planet.worldTypeId) errors.push(`${planet.id}: ${planet.surfaceAssignmentStatus} requires worldTypeId.`);
    if (!planet.atmosphereTypeId) errors.push(`${planet.id}: ${planet.surfaceAssignmentStatus} requires atmosphereTypeId.`);
  }
  if (kind && kind.walkableSurface === false && (planet.dominantLandformIds ?? []).length) {
    errors.push(`${planet.id}: non-walkable body kinds cannot list landforms.`);
  }
}
for (const worldType of collections.worldTypes ?? []) {
  if (!worldType.appliesToKindId) errors.push(`${worldType.id}: appliesToKindId missing.`);
  if (!assignmentModes.has(worldType.assignmentMode)) errors.push(`${worldType.id}: invalid assignmentMode.`);
}
for (const site of collections.findSites ?? []) {
  if (!['P0', 'P1'].includes(site.catalogTier)) errors.push(`${site.id}: find-site catalogTier must be P0 or P1.`);
  if (!['Surface', 'Shallow', 'Medium', 'Deep'].includes(site.depthBand)) errors.push(`${site.id}: invalid find-site depthBand.`);
  if (site.catalogTier === 'P0' && site.depthBand !== 'Surface') errors.push(`${site.id}: P0 find sites must remain Surface depth.`);
  if (!(site.substanceIds ?? []).length) errors.push(`${site.id}: find site requires at least one substanceId.`);
  for (const field of ['rowRarity', 'spawnHash', 'predicate']) {
    if (Object.hasOwn(site, field)) errors.push(`${site.id}: gameplay spawn field ${field} must not be canonical.`);
  }
}
const p0FindSites = (collections.findSites ?? []).filter(site => site.catalogTier === 'P0');
const p1FindSites = (collections.findSites ?? []).filter(site => site.catalogTier === 'P1');
if (p0FindSites.length !== 10) errors.push(`World-surface P0 find-site catalogue must contain 10 rows; found ${p0FindSites.length}.`);
if (p1FindSites.length !== 21) errors.push(`Advanced P1 find-site catalogue must contain 21 rows; found ${p1FindSites.length}.`);
if ((collections.findSites ?? []).length !== 31) errors.push(`Combined find-site catalogue must contain 31 rows; found ${(collections.findSites ?? []).length}.`);
if ((collections.surfaceLandforms ?? []).length !== 12) errors.push(`Landform catalogue must contain 12 shapes; found ${(collections.surfaceLandforms ?? []).length}.`);
if ((collections.surfaceBiomes ?? []).length !== 10) errors.push(`Biome catalogue must contain 10 covers; found ${(collections.surfaceBiomes ?? []).length}.`);
const expectedGames = ['game-mineit-desktop', 'game-mineit-mobile', 'game-mineit-single-mine'];
const gameIds = (collections.games ?? []).map(game => game.id);
if (gameIds.length !== 3) errors.push(`Games catalogue must contain exactly 3 records; found ${gameIds.length}.`);
for (const id of expectedGames) if (!gameIds.includes(id)) errors.push(`Games catalogue missing ${id}.`);
for (const game of collections.games ?? []) {
  if (!game.sharedLandUse || !game.sharedSubstanceUse) errors.push(`${game.id}: game record requires sharedLandUse and sharedSubstanceUse.`);
  if (game.knowledgeScope !== 'designer truth') errors.push(`${game.id}: games are designer catalogue records, not in-universe organisations.`);
}
const mobileConcepts = collections.gameLandscapeConcepts ?? [];
const expectedMobileConcepts = [
  'natural-landscape', 'temperate-initial', 'temperate-revised',
  'cryogenic', 'arid', 'barren', 'toxic', 'volcanic'
].map(slug => `game-landscape-concept-${slug}`);
if (mobileConcepts.length !== expectedMobileConcepts.length)
  errors.push(`Expected ${expectedMobileConcepts.length} Mobile landscape concepts; found ${mobileConcepts.length}.`);
for (const id of expectedMobileConcepts)
  if (!mobileConcepts.some(concept => concept.id === id)) errors.push(`Missing landscape concept: ${id}.`);
for (const concept of mobileConcepts) {
  if (concept.gameId !== 'game-mineit-mobile')
    errors.push(`${concept.id}: concept must belong to MineIT Mobile.`);
  if (concept.knowledgeScope !== 'designer concept' || concept.isCanonicalWorldMap !== false)
    errors.push(`${concept.id}: concepts must not masquerade as canonical world maps.`);
  if (concept.category !== 'Landscape Concepts')
    errors.push(`${concept.id}: invalid concept category.`);
  if (concept.intendedMapWidthKm !== 64 || concept.intendedMapHeightKm !== 64)
    errors.push(`${concept.id}: intended map extent must be 64 km by 64 km.`);
  if (!concept.image?.key?.startsWith('assets/art/universe/games/mobile/landscape-concepts/'))
    errors.push(`${concept.id}: invalid concept asset directory.`);
}


for (const tileset of collections.landscapeTilesets ?? []) {
  if (!tileset.planetId) errors.push(`${tileset.id}: landscape tileset requires planetId.`);
  if (typeof tileset.coverageComplete !== 'boolean') errors.push(`${tileset.id}: coverageComplete must be boolean.`);
  const tiles = (collections.landscapeTiles ?? []).filter(tile => tile.tilesetId === tileset.id);
  if (!tiles.length) errors.push(`${tileset.id}: tileset has no landscape tiles.`);
  if (tileset.coverageComplete) {
    const landformIds = tileset.landformIds ?? [];
    const biomeIds = tileset.biomeIds ?? [];
    const hydrosphereIds = tileset.hydrosphereIds ?? [];
    const covered = new Set(
      tiles
        .filter(tile => tile.landformId && tile.biomeId)
        .map(tile => `${tile.landformId}|${tile.biomeId}`)
    );
    for (const landformId of landformIds) {
      for (const biomeId of biomeIds) {
        if (!covered.has(`${landformId}|${biomeId}`)) {
          errors.push(`${tileset.id}: missing landform/biome tile for ${landformId} × ${biomeId}.`);
        }
      }
    }
    const water = new Set(tiles.filter(tile => tile.hydrosphereId && !tile.landformId).map(tile => tile.hydrosphereId));
    for (const hydrosphereId of hydrosphereIds) {
      if (!water.has(hydrosphereId)) errors.push(`${tileset.id}: missing hydrosphere tile for ${hydrosphereId}.`);
    }
  }
  for (const previewId of tileset.adjacencyPreviewIds ?? []) {
    const preview = byId.get(previewId)?.record;
    if (preview && preview.tilesetId !== tileset.id) errors.push(`${tileset.id}: adjacency preview ${previewId} belongs to another tileset.`);
  }
  if ((tileset.adjacencyPreviewIds ?? []).length && (tileset.adjacencyPreviewIds ?? []).length !== 4) {
    errors.push(`${tileset.id}: adjacencyPreviewIds must be exactly four tiles when present.`);
  }
}

for (const tile of collections.landscapeTiles ?? []) {
  if (!tile.tilesetId) errors.push(`${tile.id}: landscape tile requires tilesetId.`);
  if (!tile.planetId) errors.push(`${tile.id}: landscape tile requires planetId.`);
  if (!tile.image) errors.push(`${tile.id}: landscape tile requires image metadata.`);
  const tileset = byId.get(tile.tilesetId)?.record;
  if (tileset && tile.planetId !== tileset.planetId) errors.push(`${tile.id}: planetId does not match tileset planet.`);
  const hasLand = Boolean(tile.landformId || tile.biomeId);
  const hasWater = Boolean(tile.hydrosphereId) && !tile.landformId && !tile.biomeId;
  if (hasLand && !(tile.landformId && tile.biomeId)) errors.push(`${tile.id}: land tiles require both landformId and biomeId.`);
  if (!hasLand && !hasWater) errors.push(`${tile.id}: tile must be a landform/biome pair or a hydrosphere-only water tile.`);
  if (tile.image?.key && !String(tile.image.key).startsWith('assets/art/universe/planets/')) {
    errors.push(`${tile.id}: world landscape tiles must live under assets/art/universe/planets/, not the visual library.`);
  }
  if (tile.image?.key && tile.planetId && !String(tile.image.key).includes(`/${tile.planetId}/`)) {
    errors.push(`${tile.id}: image key must be stored under the owning planet folder.`);
  }
}

for (const planet of collections.planets ?? []) {
  if (!planet.landscapeTilesetId) continue;
  const tileset = byId.get(planet.landscapeTilesetId)?.record;
  if (tileset && tileset.planetId !== planet.id) errors.push(`${planet.id}: landscapeTilesetId belongs to another world.`);
}

for (const atlas of collections.worldAtlases ?? []) {
  if (!Number.isFinite(atlas.tileSizeKm) || atlas.tileSizeKm <= 0) errors.push(`${atlas.id}: tileSizeKm must be a positive number.`);
  if (atlas.coordinateSystem?.generationOrder !== 'clockwise-square-spiral') errors.push(`${atlas.id}: generationOrder must be clockwise-square-spiral.`);
  const atlasTiles = (collections.worldAtlasTiles ?? []).filter(tile => tile.atlasId === atlas.id);
  if (!atlasTiles.length) errors.push(`${atlas.id}: atlas has no tiles.`);
  if (Number.isInteger(atlas.phaseOne?.tileCount) && atlasTiles.length !== atlas.phaseOne.tileCount) {
    errors.push(`${atlas.id}: phase-one tile count is ${atlas.phaseOne.tileCount} but ${atlasTiles.length} records exist.`);
  }
  const coordinates = new Set();
  const sequences = new Set();
  for (const tile of atlasTiles) {
    const coordinateKey = `${tile.x},${tile.y}`;
    if (coordinates.has(coordinateKey)) errors.push(`${atlas.id}: duplicate atlas coordinate ${coordinateKey}.`);
    coordinates.add(coordinateKey);
    if (!Number.isInteger(tile.sequence) || tile.sequence < 1) errors.push(`${tile.id}: sequence must be a positive integer.`);
    if (sequences.has(tile.sequence)) errors.push(`${atlas.id}: duplicate atlas sequence ${tile.sequence}.`);
    sequences.add(tile.sequence);
    if (tile.batch !== Math.ceil(tile.sequence / (atlas.coordinateSystem?.batchSize || 10))) errors.push(`${tile.id}: batch does not match sequence/batchSize.`);
    if (tile.ring !== Math.max(Math.abs(tile.x), Math.abs(tile.y))) errors.push(`${tile.id}: ring does not match coordinates.`);
    if (!tile.image) errors.push(`${tile.id}: world atlas tile requires image metadata.`);
    if (tile.image?.key && !String(tile.image.key).startsWith(`assets/art/universe/planets/${tile.planetId}/atlas/`)) {
      errors.push(`${tile.id}: world atlas image must live under the owning planet atlas folder.`);
    }
    for (const edge of ['north', 'east', 'south', 'west']) {
      if (!tile.edgeContinuity?.[edge]) errors.push(`${tile.id}: missing ${edge} edge continuity guidance.`);
    }
    for (const refId of tile.referenceTileIds ?? []) {
      const ref = byId.get(refId)?.record;
      if (ref && ref.sequence >= tile.sequence) errors.push(`${tile.id}: reference tile ${refId} must have an earlier sequence.`);
    }
  }
  for (let sequence = 1; sequence <= atlasTiles.length; sequence += 1) {
    if (!sequences.has(sequence)) errors.push(`${atlas.id}: missing atlas sequence ${sequence}.`);
  }
}
for (const tile of collections.worldAtlasTiles ?? []) {
  const atlas = byId.get(tile.atlasId)?.record;
  if (atlas && atlas.planetId !== tile.planetId) errors.push(`${tile.id}: planetId does not match atlas planet.`);
  if (tile.mappedAreaKm2 !== 1) errors.push(`${tile.id}: Koplin atlas tiles must represent 1 km².`);
}

for (const relationship of collections.relationships ?? []) if (relationship.personAId === relationship.personBId) errors.push(`${relationship.id}: relationship self-reference.`);
for (const operation of collections.operations ?? []) for (const requirement of operation.resourceRequirements ?? []) if (!requirement.resourceType || !requirement.resourceId || !requirement.reason) errors.push(`${operation.id}: incomplete resource requirement.`);

const substanceTypes = new Set(['Element', 'Compound', 'Alloy', 'Composite', 'Mixture']);
const thermalBehaviours = new Set(['ChangesState', 'Decomposes', 'Burns']);
const standardStates = new Set(['Solid', 'Liquid', 'Gas']);
const archetypes = new Set(['Metal', 'Silicate', 'Carbon', 'Organic', 'Water', 'Salt', 'Volatile']);
const tiers = new Set(['P0', 'P1']);
for (const substance of collections.substances ?? []) {
  if (!substanceTypes.has(substance.substanceType)) errors.push(`${substance.id}: invalid substanceType.`);
  if (!thermalBehaviours.has(substance.thermalBehaviour)) errors.push(`${substance.id}: invalid thermalBehaviour.`);
  if (!standardStates.has(substance.standardState)) errors.push(`${substance.id}: invalid standardState.`);
  if (!archetypes.has(substance.dominantArchetype)) errors.push(`${substance.id}: invalid dominantArchetype.`);
  if (!tiers.has(substance.tier)) errors.push(`${substance.id}: invalid tier.`);
  if (typeof substance.refined !== 'boolean') errors.push(`${substance.id}: refined must be boolean.`);
  if (!substance.industrialRole) errors.push(`${substance.id}: industrialRole missing.`);
  if (!substance.sourceDocumentId) errors.push(`${substance.id}: sourceDocumentId missing.`);
}
if ((collections.substances ?? []).length !== 92) {
  errors.push(`Substance catalogue must contain 75 source categories, 5 Mobile integration parent categories and 12 approved named-material classification extensions; found ${(collections.substances ?? []).length}.`);
}
const sourceSubstances = (collections.substances ?? [])
  .filter(substance => substance.canonStatus === 'source-canonical');
const expectedSourceSubstanceCounts = [
  ['P0', false, 17],
  ['P0', true, 11],
  ['P1', false, 24],
  ['P1', true, 23]
];
if (sourceSubstances.length !== 75) {
  errors.push(`Source substance catalogue must contain 75 Desktop-aligned categories; found ${sourceSubstances.length}.`);
}
for (const [tier, refined, expected] of expectedSourceSubstanceCounts) {
  const actual = sourceSubstances.filter(substance =>
    substance.tier === tier && substance.refined === refined).length;
  if (actual !== expected) {
    errors.push(`Source substance catalogue must contain ${expected} ${tier} ${refined ? 'refined' : 'raw'} categories; found ${actual}.`);
  }
}
for (const part of collections.parts ?? []) {
  if (!part.category) errors.push(`${part.id}: category missing.`);
  if (!Array.isArray(part.substanceIds)) errors.push(`${part.id}: substanceIds must be an array.`);
}
for (const machine of collections.machines ?? []) {
  if (!machine.category) errors.push(`${machine.id}: category missing.`);
  if (!Array.isArray(machine.partIds)) errors.push(`${machine.id}: partIds must be an array.`);
}
const mobileImageLevels = buildingId => Array.from({length: buildingId === 'building-stockpile' ? 10 : 5}, (_, i) => i + 1);
for (const building of collections.buildings ?? []) {
  if (!building.category) errors.push(`${building.id}: category missing.`);
  if (!Array.isArray(building.structuralShellSubstanceIds)) errors.push(`${building.id}: structuralShellSubstanceIds must be an array.`);
  if (!Array.isArray(building.fitOutSubstanceIds)) errors.push(`${building.id}: fitOutSubstanceIds must be an array.`);
  if (!Array.isArray(building.machineIds)) errors.push(`${building.id}: machineIds must be an array.`);
  const atlas = building.mobileLevelAtlas;
  if (!atlas?.key || typeof atlas.generated !== 'boolean' || !imageStatuses.has(atlas.status)) errors.push(`${building.id}: mobileLevelAtlas metadata is required.`);
  if (atlas?.frameWidth !== 256 || atlas?.frameHeight !== 256 || JSON.stringify(atlas?.frameOrder) !== JSON.stringify(mobileImageLevels(building.id))) errors.push(`${building.id}: mobileLevelAtlas must declare the ordered 256x256 frames for its building family.`);
  if (atlas?.generated && atlas?.key) {
    try { await access(resolve(repoRoot, atlas.key)); }
    catch { errors.push(`${building.id}: mobileLevelAtlas is marked generated but missing at ${atlas.key}.`); }
  }
}

const mobileBuildingLevelImages = collections.buildingMobileLevelImages ?? [];
const mobileLevelsByBuilding = new Map();
for (const levelImage of mobileBuildingLevelImages) {
  validateRef(levelImage.id, 'buildingId', levelImage.buildingId);
  validateRef(levelImage.id, 'intendedGameId', levelImage.intendedGameId);
  if (levelImage.intendedGameId !== 'game-mineit-mobile') errors.push(`${levelImage.id}: building level image must target game-mineit-mobile.`);
  if (levelImage.assetType !== 'mobile-building-level-image') errors.push(`${levelImage.id}: invalid assetType.`);
  if (!Number.isInteger(levelImage.level) || levelImage.level < 1 || levelImage.level > mobileImageLevels(levelImage.buildingId).length) errors.push(`${levelImage.id}: level outside its building family's approved image progression.`);
  if (!String(levelImage.image?.key ?? '').startsWith('assets/art/universe/buildings/mobile-levels/')) errors.push(`${levelImage.id}: image key must use the Mobile building-level art root.`);
  const levels = mobileLevelsByBuilding.get(levelImage.buildingId) ?? [];
  levels.push(levelImage.level);
  mobileLevelsByBuilding.set(levelImage.buildingId, levels);
}
for (const building of collections.buildings ?? []) {
  const levels = mobileLevelsByBuilding.get(building.id) ?? [];
  const expected = mobileImageLevels(building.id);
  if (levels.length !== expected.length || new Set(levels).size !== expected.length || !expected.every(level => levels.includes(level))) {
    errors.push(`${building.id}: requires exactly one linked image for each approved level.`);
  }
}
if (mobileBuildingLevelImages.length !== (collections.buildings ?? []).reduce((sum, building) => sum + mobileImageLevels(building.id).length, 0)) errors.push(`Mobile building-level image catalogue count differs from approved level progression.`);

for (const document of collections.loreDocuments ?? []) {
  if (!document.contentPath) { errors.push(`${document.id}: lore document contentPath missing.`); continue; }
  try { await access(resolve(dataRoot, document.contentPath)); }
  catch { errors.push(`${document.id}: lore source missing at data/${document.contentPath}.`); }
  if (!document.canonLevel || !document.canonStatus) errors.push(`${document.id}: lore document requires canonLevel and canonStatus.`);
}
for (const topic of collections.loreTopics ?? []) {
  if (!topic.sourceSection) warnings.push(`${topic.id}: lore topic has no sourceSection.`);
  if (!topic.summary) warnings.push(`${topic.id}: lore topic has no summary.`);
}
for (const currency of collections.currencies ?? []) if (!currency.symbol) errors.push(`${currency.id}: currency symbol missing.`);

const retailClasses = (collections.shipClasses ?? []).filter(c => c.retailStatus === 'factory-new');
if (retailClasses.length !== 30) errors.push(`Year-5326 retail ship catalogue must contain exactly 30 factory-new classes; found ${retailClasses.length}.`);
for (const shipClass of retailClasses) {
  if (!shipClass.manufacturerOrganisationId) errors.push(`${shipClass.id}: retail ship requires manufacturerOrganisationId.`);
  if (!shipClass.shipLineId) errors.push(`${shipClass.id}: retail ship requires shipLineId.`);
  if (!shipClass.image) errors.push(`${shipClass.id}: retail ship requires image prompt/state metadata.`);
  if (shipClass.pricing?.currencyId !== 'currency-commonwealth-credit') errors.push(`${shipClass.id}: retail list price must use Commonwealth Credit.`);
  if (!Number.isFinite(shipClass.pricing?.manufacturerListPrice) || shipClass.pricing.manufacturerListPrice <= 0) errors.push(`${shipClass.id}: retail manufacturerListPrice must be positive.`);
  if (shipClass.pricing?.effectiveYear !== 5326) errors.push(`${shipClass.id}: retail list price effectiveYear must be 5326.`);
  const spec = shipClass.specifications ?? {};
  for (const field of ['cargoCapacity', 'fuelCapacity', 'foodCapacity', 'colonistCapacity', 'minimumCrew', 'maximumCrew']) if (!Number.isFinite(spec[field]) || spec[field] < 0) errors.push(`${shipClass.id}.specifications.${field} must be a non-negative number.`);
  if (spec.vectorExchangeCapable && !Number.isFinite(spec.transitWeeksPerLightYear)) errors.push(`${shipClass.id}: Vector Exchange-capable retail ship requires transitWeeksPerLightYear.`);
}
const expectedShipbuilders = new Set(['organisation-asterion-shipworks','organisation-kestrel-aerospace-systems','organisation-keystone-modular-fabrication','organisation-longreach-engineering','organisation-crownline-heavy-works']);
const retailManufacturerIds = new Set(retailClasses.map(c => c.manufacturerOrganisationId));
for (const id of expectedShipbuilders) if (!retailManufacturerIds.has(id)) errors.push(`Retail catalogue missing manufacturer: ${id}.`);
if (retailManufacturerIds.size !== 5) errors.push(`Retail catalogue must use exactly five manufacturers; found ${retailManufacturerIds.size}.`);

const sectors = collections.economicSectors ?? [];
if (sectors.length !== 20) errors.push(`Commercial economic model must contain 20 sectors; found ${sectors.length}.`);
const sectorIds = new Set(sectors.map(sector => sector.id));
const commercialOperations = (collections.operations ?? []).filter(operation => operation.operationType === 'procurement and supply contracting');
if (commercialOperations.length !== 20) errors.push(`Commercial economic model must contain 20 external procurement operations; found ${commercialOperations.length}.`);
for (const operation of commercialOperations) {
  if (!sectorIds.has(operation.economicSectorId)) errors.push(`${operation.id}: commercial operation requires a valid economicSectorId.`);
  if (!(operation.resourceRequirements ?? []).length) errors.push(`${operation.id}: commercial operation must express structural resource demand.`);
}
const commercialContacts = (collections.people ?? []).filter(person => person.commercialProfile?.canSourceGameOffers === true);
if (commercialContacts.length !== 100) errors.push(`Universe 0.5.0 commercial materialisation must contain 100 game-offer contacts; found ${commercialContacts.length}.`);
for (const person of commercialContacts) {
  if (!sectorIds.has(person.commercialProfile?.economicSectorId)) errors.push(`${person.id}: commercial contact has invalid economicSectorId.`);
  if (person.commercialProfile?.contactType !== 'procurement') errors.push(`${person.id}: materialised commercial contact must use procurement contactType.`);
  if (!(person.operationIds ?? []).length) errors.push(`${person.id}: commercial contact requires at least one operation.`);
  if ((person.shipIds ?? []).length) errors.push(`${person.id}: commercial contact must not own a permanently paired collection ship.`);
  for (const forbidden of ['tier', 'minRep', 'typicalQuality', 'shipName', 'shipClassId']) if (Object.hasOwn(person, forbidden)) errors.push(`${person.id}: gameplay-only legacy field ${forbidden} must not be canonical.`);
  if (person.provenance?.sourceId !== 'generation-source-legacy-buyer-directory') errors.push(`${person.id}: commercial contact must preserve legacy generation provenance.`);
}
const portraitSeries = byId.get('visual-series-commercial-portraits')?.record;
if (!portraitSeries?.identityNeutral || !portraitSeries?.reusableAcrossUniverses) errors.push('Commercial portrait series must remain identity-neutral and reusable across universes.');
if ((portraitSeries?.materialisedThroughIndex ?? 0) < commercialContacts.length) errors.push('Commercial portrait series must cover all currently materialised commercial contacts.');

const requiredSourceEntities = ['species-trondonian','species-zoran','species-blaxmar','organisation-koplin-compact','organisation-koplin-resource-charter','organisation-koplin-commonwealth-exploration-service','currency-commonwealth-credit','ship-class-pathfinder-long-range-survey-support','ship-class-prospector-frontier-utility','ship-ksv-meridian','ship-ksv-wayfarer'];
for (const id of requiredSourceEntities) if (!byId.has(id)) errors.push(`Required source-canonical entity missing: ${id}.`);
const commonwealth = byId.get('organisation-koplin-compact')?.record;
if (commonwealth?.name !== 'Koplin Commonwealth') errors.push('organisation-koplin-compact must resolve to Koplin Commonwealth.');
const deepReach = byId.get('organisation-koplin-resource-charter')?.record;
if (deepReach?.name !== 'Koplin Deep Reach Corporation') errors.push('organisation-koplin-resource-charter must resolve to Koplin Deep Reach Corporation.');
const koplinSystem = byId.get('system-koplin')?.record;
if (!String(koplinSystem?.starType ?? '').toLowerCase().includes('white-dwarf')) errors.push('system-koplin must use the source-canonical white-dwarf remnant star type.');
const koplin3 = byId.get('planet-koplin-prime')?.record;
if (koplin3?.name !== 'Koplin 3') errors.push('planet-koplin-prime must resolve to source-canonical Koplin 3.');
if (koplin3?.celestialBodyKindId !== 'kind-rocky-planet') errors.push('planet-koplin-prime must be a rocky planet.');
if (koplin3?.worldTypeId !== 'world-type-habitable-temperate') errors.push('planet-koplin-prime must use Habitable Temperate World / Verdant World.');
if (koplin3?.atmosphereTypeId !== 'atmosphere-breathable') errors.push('planet-koplin-prime must use breathable atmosphere.');
if (koplin3?.surfaceAssignmentStatus !== 'source-canonical') errors.push('planet-koplin-prime surface assignment must be source-canonical.');
if (koplin3?.landscapeTilesetId !== 'landscape-tileset-koplin-3') errors.push('planet-koplin-prime must use the Koplin 3 landscape tileset.');
if (!byId.has('generation-source-desktop-celestial-body-generation')) errors.push('Desktop celestial-body generation source missing.');
if ((collections.organisations ?? []).some(org => String(org.organisationType).toLowerCase().includes('synthetic polity'))) errors.push('AI may not be represented as a sovereign synthetic polity under foundation canon.');

const retiredSpecies = new Set((collections.species ?? []).filter(s => s.canonStatus === 'retired-pre-lore-placeholder').map(s => s.id));
for (const person of collections.people ?? []) if (retiredSpecies.has(person.speciesId)) warnings.push(`${person.id}: pre-lore generated person still requires heritage reconciliation from retired species placeholder ${person.speciesId}.`);

console.log(`MineIT Universe ${manifest.contentVersion} / schema ${manifest.schemaVersion}`);
console.log(`Canonical Year ${manifest.canonicalYear}; civilisation baseline Year ${manifest.civilisationBaselineYear}.`);
console.log(`${byId.size} entities across ${Object.keys(collections).length} logical collections and ${Object.values(collectionFiles).flat().length} JSON shards.`);
console.log(`${retailClasses.length} factory-new ship classes across ${retailManufacturerIds.size} manufacturers.`);
console.log(`${commercialContacts.length} commercial contacts across ${sectors.length} economic sectors and ${commercialOperations.length} procurement operations.`);
console.log(`${(collections.games ?? []).length} games; ${(collections.surfaceLandforms ?? []).length} landforms; ${(collections.surfaceBiomes ?? []).length} biomes; ${(collections.findSites ?? []).length} P0 find sites; ${(collections.landscapeTilesets ?? []).length} authored landscape tilesets; ${(collections.landscapeTiles ?? []).length} authored landscape tiles; ${(collections.visualAssets ?? []).length} reusable visual assets; ${(collections.terrainMaterials ?? []).length} seamless terrain materials; ${(collections.worldAtlases ?? []).length} world atlases; ${(collections.worldAtlasTiles ?? []).length} world atlas tiles.`);
if (warnings.length) { console.log(`\nWarnings (${warnings.length}):`); warnings.forEach(w => console.log(`- ${w}`)); }

// MineIT Mobile canonical resource/environment boundary.
const mobileResources = collections.mobileResourceDefinitions ?? [];
const mobileOccurrences = collections.mobileResourceOccurrenceProfiles ?? [];
const mobileBiology = collections.mobileBiologicalResources ?? [];
const expectedMobileCategoryCounts = new Map([['Build', 7], ['Fuel', 9], ['Ore', 26]]);
if (mobileResources.length !== 42) errors.push(`Mobile familiar natural-resource catalogue must contain 42 rows; found ${mobileResources.length}.`);
for (const [category, expected] of expectedMobileCategoryCounts) {
  const actual = mobileResources.filter(resource => resource.gameplayCategory === category).length;
  if (actual !== expected) errors.push(`Mobile ${category} resource catalogue must contain ${expected} rows; found ${actual}.`);
}
const mobileKeys = mobileResources.map(resource => resource.mobileKey);
if (new Set(mobileKeys).size !== mobileKeys.length) errors.push('Mobile familiar resource mobileKey values must be unique.');
for (const resource of mobileResources) {
  if (resource.gameId !== 'game-mineit-mobile') errors.push(`${resource.id}: Mobile resource must reference game-mineit-mobile.`);
  if (!expectedMobileCategoryCounts.has(resource.gameplayCategory)) errors.push(`${resource.id}: invalid Mobile gameplayCategory.`);
  if (resource.naturalOccurrence !== true) errors.push(`${resource.id}: familiar 42-resource rows must be natural occurrences.`);
  if (typeof resource.renewable !== 'boolean') errors.push(`${resource.id}: renewable must be boolean.`);
  if (!resource.description) errors.push(`${resource.id}: Mobile resource requires a canonical description.`);
  if (!resource.image) errors.push(`${resource.id}: Mobile resource requires image-generation metadata.`);
  if (resource.image?.key !== `assets/art/universe/resources/${resource.id}.webp`) errors.push(`${resource.id}: Mobile resource image must use assets/art/universe/resources/<resource-id>.webp.`);
  if (!resource.image?.promptDescription) errors.push(`${resource.id}: Mobile resource requires an image-generation prompt.`);
  if (resource.provenance?.sourcePath !== 'docs/migration/Overhaulv0.1/RESOURCE_BALANCE_MATRIX.md') errors.push(`${resource.id}: Mobile resource provenance must reference the Overhaul v0.1 balance matrix.`);
  for (const forbidden of ['price', 'sellPrice', 'weight', 'spawnWeight', 'rarity', 'reserve', 'quality', 'scanLevel', 'miningLevel']) {
    if (Object.hasOwn(resource, forbidden)) errors.push(`${resource.id}: gameplay/balance field ${forbidden} must remain Mobile-owned.`);
  }
}

if (mobileOccurrences.length !== mobileResources.length) {
  errors.push(`Mobile occurrence profile count must match familiar resources; found ${mobileOccurrences.length} profiles for ${mobileResources.length} resources.`);
}
const occurrenceByResource = new Map();
for (const profile of mobileOccurrences) {
  if (occurrenceByResource.has(profile.resourceId)) errors.push(`${profile.id}: duplicate occurrence profile for ${profile.resourceId}.`);
  occurrenceByResource.set(profile.resourceId, profile);
  if (!['broad', 'restricted'].includes(profile.worldTypeEligibility)) errors.push(`${profile.id}: invalid worldTypeEligibility.`);
  if (!(profile.allowedCelestialBodyKindIds ?? []).length) errors.push(`${profile.id}: occurrence profile requires at least one body kind.`);
  if (!(profile.primaryExtractionZoneIds ?? []).length) errors.push(`${profile.id}: occurrence profile requires at least one primary extraction zone.`);
  const primary = new Set(profile.primaryExtractionZoneIds ?? []);
  for (const zone of profile.secondaryExtractionZoneIds ?? []) if (primary.has(zone)) errors.push(`${profile.id}: extraction zone ${zone} cannot be both primary and secondary.`);
  if (profile.worldTypeEligibility === 'restricted' && !(profile.eligibleWorldTypeIds ?? []).length) {
    errors.push(`${profile.id}: restricted occurrence profile requires eligibleWorldTypeIds.`);
  }
  for (const forbidden of ['price', 'sellPrice', 'weight', 'spawnWeight', 'rarity', 'reserve', 'quality', 'scanLevel', 'miningLevel', 'probability']) {
    if (Object.hasOwn(profile, forbidden)) errors.push(`${profile.id}: gameplay/balance field ${forbidden} must remain Mobile-owned.`);
  }
}
for (const resource of mobileResources) if (!occurrenceByResource.has(resource.id)) errors.push(`${resource.id}: missing Mobile occurrence profile.`);

const expectedFoodIds = new Set([
  'mobile-food-crops',
  'mobile-food-edible-flora',
  'mobile-food-herds',
  'mobile-food-aquatic-food',
  'mobile-food-fungi',
  'mobile-food-algae',
  'mobile-food-synthetic-nutrient'
]);
if (mobileBiology.length !== expectedFoodIds.size) errors.push(`Mobile biological Food catalogue must contain 7 rows; found ${mobileBiology.length}.`);
for (const id of expectedFoodIds) if (!mobileBiology.some(resource => resource.id === id)) errors.push(`Mobile biological Food catalogue missing ${id}.`);
for (const resource of mobileBiology) {
  if (resource.gameId !== 'game-mineit-mobile') errors.push(`${resource.id}: biological Food record must reference game-mineit-mobile.`);
  if (resource.gameplayCategory !== 'Food') errors.push(`${resource.id}: biological resource must use Food gameplayCategory.`);
  if (!resource.image) errors.push(`${resource.id}: biological Food resource requires image-generation metadata.`);
  if (resource.image?.key !== `assets/art/universe/resources/${resource.id}.webp`) errors.push(`${resource.id}: biological Food image must use assets/art/universe/resources/<resource-id>.webp.`);
  for (const field of ['naturalOccurrenceAllowed', 'introducedAgricultureAllowed', 'controlledAgricultureAllowed', 'manufactured']) {
    if (typeof resource[field] !== 'boolean') errors.push(`${resource.id}.${field} must be boolean.`);
  }
}
const crops = mobileBiology.find(resource => resource.id === 'mobile-food-crops');
if (crops?.naturalOccurrenceAllowed !== false) errors.push('Crops must never be a natural occurrence.');
const synthetic = mobileBiology.find(resource => resource.id === 'mobile-food-synthetic-nutrient');
if (!synthetic?.manufactured || synthetic?.naturalOccurrenceAllowed !== false) errors.push('Synthetic Nutrient must be manufactured and never natural.');
const mountainExcluded = mobileBiology.filter(resource => resource.id !== 'mobile-food-synthetic-nutrient');
for (const resource of mountainExcluded) {
  if (!(resource.excludedLandformIds ?? []).includes('landform-mountains')) errors.push(`${resource.id}: natural/open Food model must exclude Mountains.`);
}
for (const id of ['mobile-food-aquatic-food', 'mobile-food-algae']) {
  const resource = mobileBiology.find(row => row.id === id);
  if (!(resource?.requiredNaturalHydrosphereIds ?? []).length) errors.push(`${id}: aquatic natural occurrence requires hydrosphere IDs.`);
}
if (mobileBiology.find(resource => resource.id === 'mobile-food-edible-flora')?.controlledAgricultureAllowed !== false) {
  errors.push('Edible Flora must not be a controlled-dome production identity in the first Mobile model.');
}


const mobileLandscapeAssets = collections.visualAssets ?? [];
const migratedVariantCount = 12;
const expectedGenericLandscapeCount = (collections.surfaceLandforms ?? []).length * (collections.surfaceBiomes ?? []).length + 10 + migratedVariantCount;
if (mobileLandscapeAssets.length !== expectedGenericLandscapeCount) {
  errors.push(`Generated-world Mobile landscape library must contain ${expectedGenericLandscapeCount} assets; found ${mobileLandscapeAssets.length}.`);
}
const mobileLandscapeSeriesId = 'visual-series-mobile-generated-landscape';
if (!(collections.visualAssetSeries ?? []).some(series => series.id === mobileLandscapeSeriesId)) {
  errors.push(`Missing ${mobileLandscapeSeriesId}.`);
}
for (const landform of collections.surfaceLandforms ?? []) {
  for (const biome of collections.surfaceBiomes ?? []) {
    const matches = mobileLandscapeAssets.filter(asset => asset.landformId === landform.id && asset.biomeId === biome.id && !asset.hydrosphereId);
    const expected = ['landform-plains', 'landform-hills', 'landform-mountains'].includes(landform.id) && biome.id === 'biome-grassland' ? 4 : 1;
    if (matches.length !== expected) errors.push(`Generated landscape library requires ${expected} tile(s) for ${landform.id} + ${biome.id}; found ${matches.length}.`);
  }
}
const visibleHydrosphereIds = new Set([
  'hydrosphere-ocean',
  'hydrosphere-lake',
  'hydrosphere-river',
  'hydrosphere-fresh-water',
  'hydrosphere-saltwater',
  'hydrosphere-brine',
  'hydrosphere-mineral-rich-water',
  'hydrosphere-frozen-water'
]);
for (const hydrosphereId of visibleHydrosphereIds) {
  const matches = mobileLandscapeAssets.filter(asset => asset.hydrosphereId === hydrosphereId);
  const expected = hydrosphereId === 'hydrosphere-lake' ? 4 : 1;
  if (matches.length !== expected) errors.push(`Generated landscape library requires ${expected} visible tile(s) for ${hydrosphereId}; found ${matches.length}.`);
}
for (const asset of mobileLandscapeAssets) {
  if (asset.seriesId !== mobileLandscapeSeriesId) errors.push(`${asset.id}: generated landscape asset must use ${mobileLandscapeSeriesId}.`);
  if (asset.intendedGameId !== 'game-mineit-mobile') errors.push(`${asset.id}: generated landscape asset must target game-mineit-mobile.`);
  if (asset.identityNeutral !== true) errors.push(`${asset.id}: generated landscape asset must be identity-neutral.`);
  if (!asset.image) errors.push(`${asset.id}: generated landscape asset requires image metadata.`);
  if (!asset.image?.key?.startsWith('assets/art/visual-library/landscape/mobile/')) errors.push(`${asset.id}: generated landscape asset must live under assets/art/visual-library/landscape/mobile/.`);
}

const terrainMaterials = collections.terrainMaterials ?? [];
const terrainMaterialSeriesId = 'visual-series-desktop-terrain-materials';
if (!(collections.visualAssetSeries ?? []).some(series => series.id === terrainMaterialSeriesId)) {
  errors.push(`Missing ${terrainMaterialSeriesId}.`);
}
if (terrainMaterials.length !== (collections.surfaceBiomes ?? []).length) {
  errors.push(`3D terrain material library must contain one material per surface biome; found ${terrainMaterials.length}.`);
}
for (const biome of collections.surfaceBiomes ?? []) {
  const matches = terrainMaterials.filter(material => material.biomeId === biome.id);
  if (matches.length !== 1) errors.push(`3D terrain material library requires exactly one material for ${biome.id}; found ${matches.length}.`);
}
for (const material of terrainMaterials) {
  if (material.seriesId !== terrainMaterialSeriesId) errors.push(`${material.id}: terrain material must use ${terrainMaterialSeriesId}.`);
  if (material.assetType !== 'seamless-terrain-material') errors.push(`${material.id}: terrain material assetType is invalid.`);
  if (material.intendedGameId !== 'game-mineit-mobile') errors.push(`${material.id}: terrain material must target game-mineit-mobile.`);
  if (material.identityNeutral !== true) errors.push(`${material.id}: terrain material must be identity-neutral.`);
  if (material.pixelSize !== 1024) errors.push(`${material.id}: terrain material must declare 1024px Android output.`);
  if (material.seamless !== true) errors.push(`${material.id}: terrain material must be edge-matched.`);
  if (!material.image?.key?.startsWith('assets/art/visual-library/terrain/materials/')) errors.push(`${material.id}: terrain material must live under assets/art/visual-library/terrain/materials/.`);
}


// Tactical artwork is presentation data linked to existing building identities.
const tacticalAssets = collections.mobileTacticalAssets ?? [];
const tacticalBuildings = tacticalAssets.filter(item => item.assetType === 'building-symbol');
const pylonAssets = tacticalAssets.filter(item => item.id === 'tactical-power-pylon' && item.assetType === 'infrastructure-symbol');
if (pylonAssets.length !== 1) errors.push('Expected one tactical power pylon symbol.');
if (tacticalAssets.filter(item => item.id === 'tactical-machine-exploration-vehicle' && item.entityId === 'machine-exploration-vehicle').length !== 1) errors.push('Expected one exploration vehicle tactical symbol linked to its machine.');
if (tacticalAssets.filter(item => item.id === 'tactical-vehicle-haulage-truck' && item.assetType === 'vehicle-symbol' && item.entityId === 'machine-haulage-truck').length !== 1) errors.push('Expected one haulage truck tactical symbol.');
for (let level = 1; level <= 10; level++) {
  const matches = tacticalAssets.filter(item => item.id === `tactical-level-${level}` && item.assetType === 'level-badge');
  if (matches.length !== 1) errors.push(`Expected one tactical level ${level} badge.`);
}
for (const building of collections.buildings ?? []) {
  const matches = tacticalBuildings.filter(item => item.entityId === building.id);
  if (matches.length !== 1) errors.push(`${building.id}: expected one linked tactical symbol, found ${matches.length}.`);
}
for (const item of tacticalAssets) {
  const pendingNewBadge = /^tactical-level-(6|7|8|9|10)$/.test(item.id) && item.assetType === 'level-badge' && item.image?.generated === false && item.image?.status === 'not-generated';
  if (!['building-symbol', 'machine-symbol', 'vehicle-symbol', 'infrastructure-symbol', 'level-badge'].includes(item.assetType)) errors.push(`${item.id}: invalid tactical asset type.`);
  if (item.assetType === 'building-symbol' && byId.get(item.entityId)?.collectionName !== 'buildings') errors.push(`${item.id}: linked entity must be a building.`);
  if (item.assetType === 'machine-symbol' && byId.get(item.entityId)?.collectionName !== 'machines') errors.push(`${item.id}: linked entity must be a machine.`);
  if (item.assetType === 'vehicle-symbol' && item.entityId != null && byId.get(item.entityId)?.collectionName !== 'machines') errors.push(`${item.id}: linked vehicle must reference a machine.`);
  if (item.intendedGameId !== 'game-mineit-mobile') errors.push(`${item.id}: tactical artwork must target MineIT Mobile.`);
  for (const key of ['originalKey', 'smallImageKey']) {
    const value = item[key];
    if (typeof value !== 'string' || !value.startsWith('assets/art/universe/tactical/') || value.includes('..')) {
      errors.push(`${item.id}: invalid ${key}.`); continue;
    }
    if (!pendingNewBadge) { try { await access(resolve(repoRoot, value)); } catch { errors.push(`${item.id}: missing ${key} at ${value}.`); } }
  }
  if (pendingNewBadge) {
    if (String(item.smallSize) !== '13,13') errors.push(`${item.id}: invalid pending badge dimensions.`);
    continue;
  }
  if (item.generationReference) {
    for (const key of ['previewKey', 'originalKey']) {
      const value = item.generationReference[key];
      if (typeof value !== 'string' || !value.startsWith('assets/art/universe/tactical/') || value.includes('..')) errors.push(`${item.id}: invalid generation reference ${key}.`);
      else try { await access(resolve(repoRoot, value)); } catch { errors.push(`${item.id}: missing generation reference ${key}.`); }
    }
    for (const value of item.generationReference.smallImageKeys ?? []) {
      if (typeof value !== 'string' || !value.startsWith('assets/art/universe/tactical/') || value.includes('..')) errors.push(`${item.id}: invalid small reference path.`);
      else try { await access(resolve(repoRoot, value)); } catch { errors.push(`${item.id}: missing small reference image.`); }
    }
    if (!item.generationReference.prompt) errors.push(`${item.id}: missing generation reference prompt.`);
  }
  try {
    const png = await readFile(resolve(repoRoot, item.smallImageKey));
    if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('not PNG');
    const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
    const expected = ['building-symbol', 'machine-symbol', 'vehicle-symbol'].includes(item.assetType) ? [32, 32] : item.assetType === 'level-badge' ? [13, 13] : [16, 16];
    if (String(size) !== String(expected) || String(item.smallSize) !== String(expected)) errors.push(`${item.id}: invalid tactical pixel dimensions.`);
  } catch { errors.push(`${item.id}: small image is not a valid PNG.`); }
}


// Approved storage properties use a single concrete stored-form density.
// Missing physical references never represent free or zero-volume goods.
const positivePhysical = value => Number.isFinite(value) && value > 0;
const standaloneStorageIds = new Set(['building-stockpile', 'building-warehouse']);
const supportedStorageIds = new Set([...standaloneStorageIds, 'building-power-plant']);
const rigFluidIds = new Set(['mobile-resource-crude-oil', 'mobile-resource-natural-gas', 'mobile-resource-hydrogen']);
const powerPlantFuelIds = new Set(['mobile-resource-biomass', 'mobile-resource-peat', 'mobile-resource-coal']);
for (const record of [...(collections.mobileResourceDefinitions ?? []), ...(collections.namedSubstances ?? [])]) {
  const { massPerUnitKg: mass, densityKgPerM3: density, storageBuildingIds: ids, stockpileShape: shape } = record;
  const status = record.fieldApprovalStatuses ?? {};
  if ((mass === null) !== (density === null) || (mass !== null && (!positivePhysical(mass) || !positivePhysical(density)))) errors.push(`${record.id}: invalid physical mass/density pair.`);
  if (Object.hasOwn(record, 'storageVolumeM3')) errors.push(`${record.id}: substance volume must be derived, not independently authored.`);
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length || ids.some(id => !supportedStorageIds.has(id) && !(id === 'building-extraction-rig' && rigFluidIds.has(record.id)))) {
    errors.push(`${record.id}: invalid explicit storage compatibility.`);
    continue;
  }
  for (const id of ids) validateRef(record.id, 'storageBuildingIds', id);
  if (ids.includes('building-power-plant') !== powerPlantFuelIds.has(record.id)) errors.push(`${record.id}: incorrect Power Plant solid fuel compatibility.`);
  if (status.storageBuildingIds !== 'Approved' || (mass !== null && (status.massPerUnitKg !== 'Approved' || status.densityKgPerM3 !== 'Approved'))) errors.push(`${record.id}: missing physical property approval.`);
  if (ids.length && (!positivePhysical(mass) || !positivePhysical(density))) errors.push(`${record.id}: storage eligibility needs positive physical properties.`);
  if (ids.includes('building-stockpile') ? !['cone','stack'].includes(shape) || status.stockpileShape !== 'Approved' : shape !== null) errors.push(`${record.id}: invalid stockpile geometry classification.`);
  if (record.stockBehaviour && record.stockBehaviour !== 'stockable' && ids.length) errors.push(`${record.id}: non-stockable material cannot be stored.`);
  if (Object.hasOwn(record, 'baseReferencePriceCCPerUnit') && (!positivePhysical(record.baseReferencePriceCCPerUnit) || status.baseReferencePriceCCPerUnit !== 'Approved')) errors.push(`${record.id}: invalid approved procurement reference.`);
}
for (const record of [...(collections.parts ?? []), ...(collections.machines ?? [])]) {
  if (record.storageVolumeM3 !== null && (!positivePhysical(record.storageVolumeM3) || record.fieldApprovalStatuses?.storageVolumeM3 !== 'Approved')) errors.push(`${record.id}: invalid approved packaged volume.`);
  if (record.storageVolumeM3 === null && record.fieldApprovalStatuses?.storageVolumeM3 !== 'Not Reviewed') errors.push(`${record.id}: missing packaged volume must remain unapproved.`);
}
const storageMaterialIds = new Set((collections.namedSubstances ?? []).filter(material => material.stockBehaviour === 'stockable').map(material => material.id));
for (const building of (collections.buildings ?? []).filter(record => standaloneStorageIds.has(record.id))) {
  const stockpile = building.id === 'building-stockpile';
  const profiles = building.levelProfiles ?? [];
  if (profiles.length !== (stockpile ? 10 : 5)) errors.push(`${building.id}: wrong storage level count.`);
  let previousCapacity = 0, previousLabour = 0;
  const previousMaterials = new Map();
  for (const [index, profile] of profiles.entries()) {
    const { widthM, lengthM } = profile.footprint ?? {};
    const area = widthM * lengthM;
    const expectedCapacity = stockpile ? area / 6 : area * profile.storageHeightM * profile.usableStorageFraction;
    if (profile.level !== index + 1 || profile.capacityUnit !== 'cubic-metres' || !positivePhysical(widthM) || !positivePhysical(lengthM) || !positivePhysical(profile.capacity) || profile.capacity <= previousCapacity || Math.abs(expectedCapacity - profile.capacity) > 1e-9) errors.push(`${building.id}: invalid capacity at level ${profile.level}.`);
    const bom = profile.construction?.cumulativeMaterials ?? [];
    if (bom.length !== (stockpile ? 1 : 5) || new Set(bom.map(material => material.materialId)).size !== bom.length) errors.push(`${building.id}: invalid cumulative material list at level ${profile.level}.`);
    for (const material of bom) {
      validateRef(building.id, 'construction.cumulativeMaterials', material.materialId);
      if (!storageMaterialIds.has(material.materialId) || !positivePhysical(material.quantityKg) || material.quantityKg <= (previousMaterials.get(material.materialId) ?? 0) || (stockpile && material.materialId !== 'named-substance-graded-aggregate')) errors.push(`${building.id}: invalid construction material at level ${profile.level}.`);
      previousMaterials.set(material.materialId, material.quantityKg);
    }
    if (!positivePhysical(profile.construction?.cumulativeLabourHours) || profile.construction.cumulativeLabourHours <= previousLabour) errors.push(`${building.id}: invalid cumulative labour at level ${profile.level}.`);
    if (stockpile && (profile.powerUnits !== 0 || profile.workforce !== 0)) errors.push(`${building.id}: passive stockpile cannot require power or staff.`);
    previousCapacity = profile.capacity;
    previousLabour = profile.construction?.cumulativeLabourHours;
  }
}

const powerPlant = (collections.buildings ?? []).find(record => record.id === 'building-power-plant');
const powerStorage = powerPlant?.levelProfiles ?? [];
const approvedPowerCapacity = [30, 60, 90, 150, 240];
if (powerStorage.length !== approvedPowerCapacity.length || powerStorage.some((p, i) =>
  p.level !== i + 1 || p.capacity !== approvedPowerCapacity[i] || p.capacityUnit !== 'cubic-metres' || p.approval !== 'Approved') ||
  powerPlant?.mobileMineInitialBalance?.solidFuelStorageFraction !== 0.9) {
  errors.push('Power Plant: invalid approved combustion operating storage schedule.');
}

const requiredMobileParentSubstances = [
  'substance-carbonate-mineral',
  'substance-sulfate-mineral',
  'substance-frozen-volatile-deposit',
  'substance-native-carbon-mineral',
  'substance-precious-metal-ore'
];
for (const id of requiredMobileParentSubstances) if (!byId.has(id)) errors.push(`Mobile resource integration missing parent substance ${id}.`);

if (errors.length) { console.error(`\nErrors (${errors.length}):`); errors.forEach(e => console.error(`- ${e}`)); process.exit(1); }
console.log('\nValidation passed.');
