export const DEFAULT_DATA_ROOT = './data/';

const COLLECTION_LABELS = {
  regions: 'Region',
  starSystems: 'Star System',
  planets: 'World',
  celestialBodyKinds: 'Celestial Body Kind',
  worldTypes: 'World Type',
  atmosphereTypes: 'Atmosphere Type',
  surfaceLandforms: 'Landform',
  surfaceBiomes: 'Biome',
  surfaceFeatures: 'Surface Feature',
  surfaceHydrospheres: 'Hydrosphere',
  geologyProvinces: 'Geology Province',
  findSites: 'Find Site',
  landscapeTilesets: 'Landscape Tileset',
  landscapeTiles: 'Landscape Tile',
  worldAtlases: 'World Atlas',
  worldAtlasTiles: 'World Atlas Tile',
  settlements: 'Settlement / Station',
  organisations: 'Organisation',
  organisationUnits: 'Organisation Unit',
  facilities: 'Facility',
  operations: 'Operation',
  products: 'Product',
  substances: 'Generic Substance',
  namedSubstances: 'Named Material',
  parts: 'Part',
  machines: 'Machine',
  buildings: 'Building',
  buildingCategories: 'Building Category',
  buildingMobileLevelImages: 'Building Level Artwork',
  mobileTacticalAssets: 'Mobile Tactical Artwork',
  researchTechnologies: 'Research Technology',
  substanceArchetypes: 'Substance Archetype',
  substanceProperties: 'Substance Property',
  rarityBands: 'Rarity Band',
  geologyProcesses: 'Geology Process',
  depositShapes: 'Deposit Shape',
  depositStates: 'Deposit State',
  stellarTypes: 'Stellar Type',
  cometTypes: 'Comet Type',
  ringSystemTypes: 'Ring-System Type',
  starSystemTypes: 'Star-System Type',
  games: 'Game',
  gameLandscapeConcepts: 'Mobile Landscape Concept',
  species: 'Species / People Category',
  people: 'Person',
  economicSectors: 'Economic Sector',
  generationSources: 'Generation Source',
  visualAssetSeries: 'Visual Asset Series',
  shipLines: 'Ship Line',
  shipClasses: 'Ship Class',
  ships: 'Ship',
  projects: 'Project',
  events: 'Historical Event',
  relationships: 'Relationship',
  currencies: 'Currency',
  loreDocuments: 'Canon Source',
  loreTopics: 'Lore Topic',
  extractionZones: 'Extraction Zone',
  mobileResourceDefinitions: 'MineIT Mobile Resource',
  mobileResourceOccurrenceProfiles: 'Mobile Resource Occurrence Profile',
  mobileBiologicalResources: 'MineIT Mobile Food Source'
};

const SCALAR_REFS = {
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
  operations: ['organisationId', 'organisationUnitId', 'facilityId'],
  species: ['homeworldId'],
  people: ['speciesId', 'organisationId', 'organisationUnitId', 'workLocationId', 'homeLocationId'],
  economicSectors: ['anchorOrganisationId'],
  visualAssetSeries: ['generationSourceId'],
  gameLandscapeConcepts: ['gameId'],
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
  mobileBiologicalResources: ['gameId'],
  mobileTacticalAssets: ['entityId', 'intendedGameId']
};

const ARRAY_REFS = {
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
  findSites: ['landformIds', 'biomeIds', 'hydrosphereIds', 'surfaceFeatureIds', 'geologyProvinceIds', 'substanceIds', 'geologyProcessIds', 'depositShapeIds'],
  geologyProcesses: ['depositShapeIds'],
  researchTechnologies: ['prerequisiteTechnologyIds', 'unlockedPartIds', 'unlockedMachineIds', 'unlockedBuildingIds', 'unlockedSubstanceIds'],
  shipLines: ['productionOperationIds'],
  shipClasses: ['designerOrganisationIds'],
  ships: ['operationIds', 'personIds'],
  projects: ['organisationIds', 'locationIds', 'personIds', 'shipIds', 'operationIds'],
  events: ['linkedEntityIds'],
  mobileResourceOccurrenceProfiles: ['allowedCelestialBodyKindIds', 'eligibleWorldTypeIds', 'preferredWorldTypeIds', 'excludedWorldTypeIds', 'primaryExtractionZoneIds', 'secondaryExtractionZoneIds', 'preferredGeologyProvinceIds', 'requiredBiomeIds', 'requiredHydrosphereIds', 'excludedAtmosphereTypeIds'],
  mobileBiologicalResources: ['allowedCelestialBodyKindIds', 'naturalWorldTypeIds', 'openAgricultureWorldTypeIds', 'requiredNaturalBiomeIds', 'requiredNaturalHydrosphereIds', 'excludedLandformIds']
};

const IMAGE_STATUSES = new Set(['not-generated', 'in-progress', 'generated', 'approved', 'needs-regeneration']);

export class UniverseCatalogue {
  constructor(manifest, collections, dataRoot, manifestUrl) {
    this.manifest = manifest;
    this.collections = collections;
    this.dataRoot = dataRoot;
    this.manifestUrl = manifestUrl;
    this.byId = new Map();
    this.collectionById = new Map();
    for (const [collectionName, records] of Object.entries(collections)) {
      for (const record of records) {
        if (!this.byId.has(record.id)) {
          this.byId.set(record.id, record);
          this.collectionById.set(record.id, collectionName);
        }
      }
    }
  }

  get(id) { return id ? this.byId.get(id) ?? null : null; }
  collection(name) { return this.collections[name] ?? []; }
  collectionNameFor(id) { return this.collectionById.get(id) ?? null; }
  typeLabelFor(id) { return COLLECTION_LABELS[this.collectionNameFor(id)] ?? 'Entity'; }
  nameFor(id) { return this.get(id)?.name ?? id ?? '—'; }
  allRecords() {
    return Object.entries(this.collections).flatMap(([collectionName, records]) =>
      records.map(record => ({ collectionName, record }))
    );
  }
  operationsForResource(resourceType, resourceId) {
    return this.collection('operations').filter(operation =>
      (operation.resourceRequirements ?? []).some(requirement =>
        requirement.resourceType === resourceType && requirement.resourceId === resourceId
      )
    );
  }
  commercialContacts() {
    return this.collection('people').filter(person => person.commercialProfile?.canSourceGameOffers === true);
  }
  assetUrl(key) {
    if (!key) return null;
    return new URL(`../${key.replace(/^\.?\//, '')}`, this.manifestUrl).toString();
  }
  originalAssetKey(key) {
    if (!key || typeof key !== 'string') return null;
    const normalized = key.replace(/^\.?\//, '');
    const slash = normalized.lastIndexOf('/');
    if (slash < 0) return null;
    const file = normalized.slice(slash + 1).replace(/\.[^.]+$/, '.png');
    return `${normalized.slice(0, slash)}/Originals/${file}`;
  }
  landscapeTilesForPlanet(planetId) {
    return this.collection('landscapeTiles').filter(tile => tile.planetId === planetId);
  }
  landscapeTilesForTileset(tilesetId) {
    return this.collection('landscapeTiles').filter(tile => tile.tilesetId === tilesetId);
  }
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Failed to load ${url} (${response.status} ${response.statusText})`);
  try { return await response.json(); }
  catch (error) { throw new Error(`Invalid JSON at ${url}: ${error.message}`); }
}

async function loadCollection(rootUrl, name, specification) {
  const paths = Array.isArray(specification) ? specification : [specification];
  if (!paths.length || paths.some(path => typeof path !== 'string' || !path)) {
    throw new Error(`${name} must declare one or more JSON files.`);
  }
  const shards = await Promise.all(paths.map(async path => {
    const url = new URL(path, rootUrl).toString();
    const records = await fetchJson(url);
    if (!Array.isArray(records)) throw new Error(`${name} shard ${path} must contain a JSON array.`);
    return records;
  }));
  return shards.flat();
}

export async function loadUniverse(dataRoot = DEFAULT_DATA_ROOT) {
  const rootUrl = new URL(dataRoot, window.location.href);
  const manifestUrl = new URL('manifest.json', rootUrl).toString();
  const manifest = await fetchJson(manifestUrl);
  if (!manifest.collections || typeof manifest.collections !== 'object') {
    throw new Error('Universe manifest does not declare collections.');
  }
  const entries = await Promise.all(Object.entries(manifest.collections).map(async ([name, specification]) =>
    [name, await loadCollection(rootUrl, name, specification)]
  ));
  const catalogue = new UniverseCatalogue(manifest, Object.fromEntries(entries), dataRoot, manifestUrl);
  return { catalogue, validation: validateUniverse(catalogue) };
}

export function validateUniverse(catalogue) {
  const errors = [];
  const warnings = [];
  const seen = new Map();
  const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  if (!catalogue.manifest.generation?.mode) errors.push('manifest.generation.mode is required.');
  if (catalogue.manifest.generation?.materialised !== true) errors.push('Published universes must be materialised before consumption.');

  for (const [collectionName, records] of Object.entries(catalogue.collections)) {
    for (const record of records) {
      if (!record || typeof record !== 'object') { errors.push(`${collectionName} contains a non-object record.`); continue; }
      if (!record.id) { errors.push(`${collectionName} contains a record without an id.`); continue; }
      if (!idPattern.test(record.id)) errors.push(`${record.id}: invalid lower-kebab-case ID.`);
      if (seen.has(record.id)) errors.push(`${record.id}: duplicate ID in ${collectionName} and ${seen.get(record.id)}.`);
      else seen.set(record.id, collectionName);
      if (!record.name) warnings.push(`${record.id}: no display name.`);
      if (record.image) {
        if (typeof record.image.generated !== 'boolean') errors.push(`${record.id}.image.generated must be boolean.`);
        if (!IMAGE_STATUSES.has(record.image.status)) errors.push(`${record.id}.image.status is invalid.`);
        if (!record.image.key) errors.push(`${record.id}.image.key is required.`);
        if (record.image.status === 'not-generated' && record.image.generated !== false) errors.push(`${record.id}: not-generated image must have generated=false.`);
        if (['generated', 'approved'].includes(record.image.status) && record.image.generated !== true) errors.push(`${record.id}: ${record.image.status} image must have generated=true.`);
      }
    }
  }

  const knownIds = new Set(seen.keys());
  const ref = (sourceId, field, value) => {
    if (value == null || value === '') return;
    if (!knownIds.has(value)) errors.push(`${sourceId}.${field} references missing entity ${value}.`);
  };

  for (const { record } of catalogue.allRecords()) {
    if (record.sourceDocumentId) ref(record.id, 'sourceDocumentId', record.sourceDocumentId);
    if (record.provenance?.sourceId) ref(record.id, 'provenance.sourceId', record.provenance.sourceId);
    if (record.desktopProfile?.gameId) ref(record.id, 'desktopProfile.gameId', record.desktopProfile.gameId);
  }
  for (const [collectionName, fields] of Object.entries(SCALAR_REFS)) {
    for (const record of catalogue.collection(collectionName)) fields.forEach(field => ref(record.id, field, record[field]));
  }
  for (const [collectionName, fields] of Object.entries(ARRAY_REFS)) {
    for (const record of catalogue.collection(collectionName)) {
      for (const field of fields) {
        const values = record[field] ?? [];
        if (!Array.isArray(values)) { errors.push(`${record.id}.${field} must be an array.`); continue; }
        values.forEach(value => ref(record.id, field, value));
      }
    }
  }

  for (const person of catalogue.collection('people')) {
    if (person.commercialProfile?.economicSectorId) ref(person.id, 'commercialProfile.economicSectorId', person.commercialProfile.economicSectorId);
  }
  for (const unit of catalogue.collection('organisationUnits')) {
    if (!unit.parentUnitId) continue;
    const parent = catalogue.get(unit.parentUnitId);
    if (parent && parent.organisationId !== unit.organisationId) errors.push(`${unit.id}: parent organisation unit belongs to another organisation.`);
  }
  for (const planet of catalogue.collection('planets')) {
    if (!planet.parentPlanetId) continue;
    const parent = catalogue.get(planet.parentPlanetId);
    if (parent && parent.systemId !== planet.systemId) errors.push(`${planet.id}: parent planet/moon belongs to another system.`);
  }
  for (const relationship of catalogue.collection('relationships')) {
    if (relationship.personAId === relationship.personBId) errors.push(`${relationship.id}: person relationship cannot point to the same person twice.`);
  }
  for (const operation of catalogue.collection('operations')) {
    for (const requirement of operation.resourceRequirements ?? []) {
      if (!requirement.resourceType || !requirement.resourceId || !requirement.reason) errors.push(`${operation.id}: resource requirement is missing type, id or reason.`);
    }
  }

  return { errors, warnings, isValid: errors.length === 0, entityCount: seen.size };
}
