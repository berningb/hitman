// Seeded district layout. Geometry, routing, and debug overlays all read this.
import {
  floorCount,
  floorHeight,
  streetHalf,
  leisureSeatOffset,
  elevators,
  elevatorSize,
  elevatorPoint,
  servesFloor,
} from './world.js';

export const USES = ['housing', 'office', 'retail', 'leisure'];
export const SIDE_SOUTH = 0;
export const SIDE_EAST = 1;
export const SIDE_NORTH = 2;
export const SIDE_WEST = 3;

// Three four-floor tiers. Terraces open where the tier above pulls inward (UI 05 and 09).
const TIERS = [
  { halfX: 14.7, halfZ: 10.2, walkWidth: 2.3, buildInset: 1.55 },
  { halfX: 12.2, halfZ: 8.5, walkWidth: 2.35, buildInset: 1.5 },
  { halfX: 9.8, halfZ: 6.8, walkWidth: 2.4, buildInset: 1.45 },
];

const TERRACE_FLOORS = new Set([4, 8]);
const floorDistricts = [
  { name: 'Civic Gate', use: 'office', description: 'Police station and public services' },
  { name: 'Market Street', use: 'retail', description: 'Shops, cafés, and neighborhood services' },
  { name: 'Workshop Row', use: 'office', description: 'Studios, repair shops, and workplaces' },
  { name: 'After Dark', use: 'nightlife', description: 'Clubs, bars, and dispensaries' },
  { name: 'Garden Terrace', use: 'leisure', description: 'Garden patios and daytime leisure', favorites: ['garden', 'park', 'tea'] },
  { name: 'Service Quarter', use: 'office', description: 'Clinics, offices, and local services', favorites: ['clinic', 'post', 'office'] },
  { name: 'Rowhouse Quarter', use: 'housing', description: 'Homes and shared patios', favorites: ['rowhouse', 'duplex', 'walkup'] },
  { name: 'Courtyard Homes', use: 'housing', description: 'Residential blocks and open-air seating', favorites: ['courtyard', 'coop', 'gardenFlats'] },
  { name: 'Loft Residences', use: 'housing', description: 'Lofts, walk-ups, and shared patios', favorites: ['lofts', 'walkup', 'studios'] },
  { name: 'Upper Residences', use: 'housing', description: 'Homes and quiet corner patios' },
  { name: 'Sky Bar', use: 'nightlife', description: 'Bars, lounges, and late-night music', barFloor: true },
  { name: 'Roof Patios', use: 'roof', description: 'Open-air patios, gardens, and lookout seating' },
];
const districtStyles = {
  office: { band: [0.42, 0.64, 0.85], marker: 'CIVIC', blocks: ['office', 'office', 'retail', 'office'] },
  housing: { band: [0.82, 0.52, 0.33], marker: 'HOMES', blocks: ['housing', 'housing', 'housing', 'housing'] },
  retail: { band: [0.89, 0.66, 0.28], marker: 'MARKET', blocks: ['retail', 'retail', 'retail', 'retail'] },
  leisure: { band: [0.41, 0.74, 0.50], marker: 'GARDENS', blocks: ['leisure', 'leisure', 'retail', 'leisure'] },
  nightlife: { band: [0.83, 0.40, 0.78], marker: 'NIGHTLIFE', blocks: ['nightlife', 'nightlife', 'nightlife', 'nightlife'] },
  roof: { band: [0.39, 0.81, 0.70], marker: 'PATIOS', blocks: ['leisure', 'leisure', 'leisure', 'leisure'] },
};
const nightBlocks = [['club', 'dance'], ['bar', 'lounge'], ['dispensary', 'records'], ['karaoke', 'music']];
const districtVenues = {
  office: ['office', 'clinic', 'studio', 'post', 'repair'],
  retail: ['shop', 'cafe', 'bakery', 'market', 'books', 'dispensary', 'florist', 'tailor', 'records', 'pharmacy', 'salon', 'laundry', 'tea',
    'textiles', 'furniture'],
  leisure: ['bar', 'garden', 'park', 'gallery', 'arcade', 'library', 'gym', 'club', 'dance', 'karaoke', 'lounge', 'music', 'comedy', 'cinema', 'theatre',
    'cocktail', 'jazz', 'pub', 'lookout', 'picnic', 'orchard', 'pergola', 'sunDeck', 'flowerCourt'],
  housing: ['flats', 'lofts', 'duplex', 'rowhouse', 'walkup', 'coop', 'courtyard', 'studios', 'gardenFlats', 'suites', 'mews', 'residence'],
};
const venueOptions = Object.entries(districtVenues).flatMap(([use, kinds]) => kinds.map(kind => ({ use, kind })));
const lateKinds = ['club', 'bar', 'dance', 'karaoke', 'lounge', 'music', 'comedy', 'cinema', 'arcade', 'cocktail', 'jazz', 'pub', 'casino'];
const nightKinds = [...lateKinds, 'dispensary', 'records', 'cafe', 'tea', 'gallery', 'garden', 'park'];
const barKinds = ['bar', 'lounge', 'cocktail', 'jazz', 'pub', 'music', 'karaoke', 'dance', 'club', 'comedy', 'tea'];
export const openGardenKinds = ['garden', 'park', 'lookout', 'picnic', 'orchard', 'pergola', 'sunDeck', 'flowerCourt'];
export const sportsKinds = ['tennis', 'soccer', 'baseball'];
export const indoorLeisureKinds = ['theatre', 'cinema', 'arcade', 'casino', 'restaurant', 'gym'];
export const bleacherHeights = [0.18, 0.40];
export const dogParkCost = 650;

export function dogParkSite(floor, lot) {
  if (!floor || !lot || lot.parkOwner != null || floor.lots.some(parcel => parcel.q === lot.q && parcel.dogPark)) return null;
  const protectedKinds = ['hospital', 'police', ...sportsKinds];
  const block = floor.lots.filter(parcel => parcel.q === lot.q &&
    !protectedKinds.includes(parcel.kind) && !parcel.starterVenue && parcel.parkOwner == null && !parcel.wrecked);
  const columns = [...new Set(block.map(parcel => parcel.x))].sort((a, b) => a - b);
  const builtHomes = floor.lots.filter(parcel => parcel.use === 'housing' && parcel.built !== false && parcel.parkOwner == null).length;
  let best = null;
  for (let index = 0; index < columns.length - 1; index++) {
    const left = block.filter(parcel => parcel.x === columns[index]);
    const right = block.filter(parcel => parcel.x === columns[index + 1]);
    if (left.length !== 2 || right.length !== 2) continue;
    const parcels = [...left, ...right];
    if (!parcels.includes(lot) || left.some(a => right.every(b => a.z !== b.z ||
        Math.abs(b.x - a.x - (a.width + b.width) / 2) > 0.18))) continue;
    const homesRemoved = parcels.filter(parcel => parcel.use === 'housing' && parcel.built !== false).length;
    if (homesRemoved && homesRemoved >= builtHomes) continue;
    const replaced = parcels.filter(parcel => parcel.built !== false).length;
    if (best && best.replaced <= replaced) continue;
    const minX = Math.min(...parcels.map(parcel => parcel.x - parcel.width / 2));
    const maxX = Math.max(...parcels.map(parcel => parcel.x + parcel.width / 2));
    const minZ = Math.min(...parcels.map(parcel => parcel.z - parcel.depth / 2));
    const maxZ = Math.max(...parcels.map(parcel => parcel.z + parcel.depth / 2));
    best = { parcels, replaced, x: (minX + maxX) / 2, z: (minZ + maxZ) / 2,
      width: maxX - minX, depth: maxZ - minZ, floor: lot.floor, id: lot.id };
  }
  return best;
}

export function buildDogPark(floor, lot) {
  const site = dogParkSite(floor, lot);
  if (!site) return null;
  const { parcels, replaced, ...park } = site;
  lot.dogPark = park;
  for (const parcel of parcels) parcel.parkOwner = lot.id;
  return park;
}

export const zoneLabels = {
  residential: 'Residential',
  commercial: 'Commercial',
  leisure: 'Leisure',
  industrial: 'Industrial',
};
const useZones = { housing: 'residential', retail: 'commercial', leisure: 'leisure',
  office: 'industrial', nightlife: 'leisure', roof: 'leisure' };
const sharedZones = {
  dogPark: ['leisure'],
  bakery: ['commercial', 'leisure', 'industrial'],
  cafe: ['commercial', 'leisure', 'industrial'],
  restaurant: ['commercial', 'leisure', 'industrial'],
  gym: ['leisure', 'industrial'],
  pharmacy: ['industrial'],
  hotel: ['residential', 'industrial'],
  motel: ['residential', 'industrial'],
  hostel: ['residential'],
  casino: ['leisure', 'industrial'],
};
export function buildingZones({ kind, use, dogPark }) {
  return sharedZones[dogPark ? 'dogPark' : kind] ?? [useZones[use]];
}

const homeBeds = { studios: 1, mewsHome: 2, home: 3, rowhouse: 3, duplex: 4,
  flats: 5, condo: 5, lofts: 5, walkup: 6 };
const multiStoreyHomes = new Set(['flats', 'condo', 'lofts', 'walkup', 'rowhouse', 'duplex', 'coop', 'suites']);
const staffedLeisure = new Set(['arcade', 'cinema', 'theatre', 'gym', 'gallery', 'library', 'casino']);

export function residentCapacity(lot) {
  if (!lot || lot.use !== 'housing' || lot.built === false || lot.parkOwner != null || lot.wrecked) return 0;
  return (homeBeds[lot.kind] ?? 4) + (lot.tier ?? 1) - 1;
}

export function dwellingFloors(lot) {
  const capacity = residentCapacity(lot);
  if (!capacity) return [];
  if (!multiStoreyHomes.has(lot.kind)) return [capacity];
  return [Math.ceil(capacity / 2), Math.floor(capacity / 2)];
}

export function canDemolish(lot) {
  return Boolean(lot && lot.built !== false && !lot.wrecked && !lot.publicGround && lot.parkOwner == null);
}

export function demolishPlot(lot) {
  if (!canDemolish(lot)) return false;
  lot.built = false;
  lot.tier = 0;
  lot.demolished = true;
  delete lot.field;
  return true;
}

export function workplaceCapacity(lot, venue) {
  if (!lot || lot.built === false || lot.parkOwner != null || lot.wrecked) return 0;
  if (lot.kind === 'police') return 4;
  if (lot.use === 'office' || lot.use === 'retail' || venue.late || staffedLeisure.has(lot.kind)) {
    return Math.max(1, Math.floor(venue.capacity / 3)) + (lot.tier ?? 1) - 1;
  }
  return 0;
}

// Curated build menu for plot clicks. Costs are karma dollars.
export const plotCatalog = [
  { use: 'housing', kind: 'home', label: 'Home', blurb: 'Residences', cost: 400 },
  { use: 'housing', kind: 'rowhouse', label: 'Townhome', blurb: 'Terraced housing', cost: 430 },
  { use: 'housing', kind: 'flats', label: 'Apartment', blurb: 'Walk-up housing', cost: 450 },
  { use: 'housing', kind: 'condo', label: 'Condo', blurb: 'Balcony residences', cost: 570 },
  { use: 'housing', kind: 'studios', label: 'Studio apartment', blurb: 'Compact housing', cost: 390 },
  { use: 'housing', kind: 'lofts', label: 'Lofts', blurb: 'Tall residences', cost: 520 },
  { use: 'office', kind: 'hotel', label: 'Hotel', blurb: 'Guest rooms and lobby', cost: 790 },
  { use: 'office', kind: 'motel', label: 'Motel', blurb: 'Roadside guest rooms', cost: 540 },
  { use: 'office', kind: 'hostel', label: 'Hostel', blurb: 'Shared guest rooms', cost: 460 },
  { use: 'office', kind: 'office', label: 'Office', blurb: 'Work floor', cost: 480 },
  { use: 'office', kind: 'hospital', label: 'Hospital', blurb: 'Medical center', cost: 850 },
  { use: 'office', kind: 'police', label: 'Police station', blurb: 'Public safety', cost: 760 },
  { use: 'office', kind: 'townHall', label: 'Town hall', blurb: 'Municipal services', cost: 710 },
  { use: 'office', kind: 'electrical', label: 'Electrical substation', blurb: 'Power distribution', cost: 630 },
  { use: 'office', kind: 'waterWorks', label: 'Water & waste management', blurb: 'Water treatment and waste services', cost: 730 },
  { use: 'office', kind: 'clinic', label: 'Clinic', blurb: 'Care desk', cost: 560 },
  { use: 'office', kind: 'studio', label: 'Studio', blurb: 'Workshop', cost: 500 },
  { use: 'retail', kind: 'cafe', label: 'Cafe', blurb: 'Day trade', cost: 420 },
  { use: 'retail', kind: 'restaurant', label: 'Restaurant', blurb: 'Table service', cost: 590 },
  { use: 'retail', kind: 'pharmacy', label: 'Pharmacy', blurb: 'Medicines and supplies', cost: 520 },
  { use: 'retail', kind: 'shop', label: 'Shop', blurb: 'Storefront', cost: 440 },
  { use: 'retail', kind: 'bakery', label: 'Bakery', blurb: 'Corner bake', cost: 460 },
  { use: 'retail', kind: 'market', label: 'Grocery', blurb: 'Fresh produce', cost: 580 },
  { use: 'retail', kind: 'textiles', label: 'Textiles', blurb: 'Rugs and fabrics', cost: 480 },
  { use: 'retail', kind: 'furniture', label: 'Furniture', blurb: 'Home furnishings', cost: 540 },
  { use: 'retail', kind: 'salon', label: 'Hair Salon', blurb: 'Cuts and styling', cost: 460 },
  { use: 'leisure', kind: 'bar', label: 'Bar', blurb: 'Late nights', cost: 640 },
  { use: 'leisure', kind: 'gallery', label: 'Gallery', blurb: 'Culture', cost: 540 },
  { use: 'leisure', kind: 'gym', label: 'Gym', blurb: 'Fitness', cost: 600 },
  { use: 'leisure', kind: 'theatre', label: 'Theatre', blurb: 'Live performances', cost: 650 },
  { use: 'leisure', kind: 'arcade', label: 'Arcade', blurb: 'Indoor games', cost: 540 },
  { use: 'leisure', kind: 'park', label: 'Park', blurb: 'Open green', cost: 380 },
  { use: 'leisure', kind: 'tennis', label: 'Tennis court', blurb: 'Neighborhood court', cost: 650 },
  { use: 'leisure', kind: 'soccer', label: 'Soccer field', blurb: 'Small-sided pitch', cost: 630 },
  { use: 'leisure', kind: 'baseball', label: 'Baseball field', blurb: 'Practice diamond', cost: 680 },
  { use: 'leisure', kind: 'casino', label: 'Casino', blurb: 'Late-night gaming', cost: 850 },
];

export function applyPlotBuilding(city, lot, choice) {
  if (lot.publicGround || lot.parkOwner != null) return null;
  const floor = city.floors[lot.floor];
  lot.use = choice.use;
  lot.kind = choice.kind;
  lot.built = true;
  delete lot.demolished;
  lot.tier = Math.max(1, lot.tier || 1);
  lot.late = lateKinds.includes(choice.kind) || choice.kind === 'dispensary';
  if (sportsKinds.includes(choice.kind)) {
    lot.field = { x: lot.x, width: lot.width * 0.84, depth: lot.depth * 0.82 };
  } else {
    delete lot.field;
  }
  const venue = floor?.venues.find(entry => entry.lotId === lot.id);
  if (venue) {
    venue.use = choice.use;
    venue.kind = choice.kind;
    venue.late = lot.late;
    venue.capacity = kindCapacity(choice.kind);
    if (!['bar', 'cafe', 'tea', 'garden', 'park'].includes(choice.kind)) venue.seat = null;
    if (!openGardenKinds.includes(choice.kind)) venue.chairs = [];
  }
  return lot;
}

function hash(seed, ...parts) {
  let value = seed >>> 0;
  for (const part of parts) {
    value = Math.imul(value ^ Math.floor(part * 1000), 0x9e3779b1) >>> 0;
  }
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d) >>> 0;
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b) >>> 0;
  value ^= value >>> 16;
  return value >>> 0;
}

function unit(seed, ...parts) {
  return hash(seed, ...parts) / 4294967296;
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function tierFor(floor) {
  return Math.min(2, Math.floor(floor / 4));
}

function usesForFloor(floor) {
  const shift = floor % 4;
  return USES.map((_, index) => USES[(index + shift) % 4]);
}

function promenadeRect(halfX, halfZ) {
  return {
    corners: [
      { x: -halfX, z: -halfZ },
      { x: halfX, z: -halfZ },
      { x: halfX, z: halfZ },
      { x: -halfX, z: halfZ },
    ],
    midpoints: [
      { side: SIDE_SOUTH, x: 0, z: -halfZ, t: 0.125 },
      { side: SIDE_EAST, x: halfX, z: 0, t: 0.375 },
      { side: SIDE_NORTH, x: 0, z: halfZ, t: 0.625 },
      { side: SIDE_WEST, x: -halfX, z: 0, t: 0.875 },
    ],
  };
}

function districtLots(floor, seed, halfBuildX, halfBuildZ, uses, plan, lots, venues, nextLotId, nextVenueId) {
  const buildingJoin = mix(streetHalf, halfBuildZ, 0.51);
  // Four quadrants around the cross: SW, SE, NW, NE.
  for (const zSign of [-1, 1]) {
    for (const xSign of [-1, 1]) {
      const district = (zSign > 0 ? 2 : 0) + (xSign > 0 ? 1 : 0);
      const districtUse = uses[district];
      const used = new Set();
      const xLeft = xSign > 0 ? streetHalf : -halfBuildX;
      const xRight = xSign > 0 ? halfBuildX : -streetHalf;
      for (const outside of [false, true]) {
        const z0 = outside ? buildingJoin : streetHalf;
        const z1 = outside ? halfBuildZ : buildingJoin;
        const lotWidth = plan.use === 'roof' ? 3.60 : plan.use === 'housing' ? 2.95 : plan.use === 'nightlife' ? 2.55 : 2.10;
        const count = Math.max(2, Math.round((xRight - xLeft) / lotWidth));
        for (let col = 0; col < count; col++) {
          const x0 = mix(xLeft, xRight, col / count);
          const x1 = mix(xLeft, xRight, (col + 1) / count);
          const x = (x0 + x1) / 2;
          const width = x1 - x0 - 0.095;
          const depth = z1 - z0;
          const z = zSign * (z0 + z1) / 2;
          const lotId = nextLotId.value++;
          const policeStation = floor === 0 && districtUse === 'office' && outside && col === 0;
          const hospital = floor === 0 && districtUse === 'office' && outside && col === 1;
          const homeInset = zSign > 0 ? 1 : 0;
          const home = plan.use !== 'nightlife' && plan.use !== 'roof' &&
            outside === (zSign > 0) && col === (xSign < 0 ? homeInset : count - 1 - homeInset);
          const edgeLot = col === (xSign < 0 ? 0 : count - 1);
          const terrace = outside && !home && edgeLot &&
            (district % 2 === (floor + Math.floor(district / 2)) % 2);
          const lateral = edgeLot && !terrace && !policeStation && !hospital && plan.use !== 'roof';
          const face = lateral ? (xSign > 0 ? SIDE_EAST : SIDE_WEST)
            : zSign * (outside ? 1 : -1) > 0 ? SIDE_NORTH : SIDE_SOUTH;
          const preferredUse = plan.blocks[district];
          const { use, kind } = policeStation ? { use: 'office', kind: 'police' }
            : hospital ? { use: 'office', kind: 'hospital' }
            : home ? { use: 'housing', kind: count === 2 && zSign > 0 && xSign > 0 ? 'mewsHome' : 'home' }
            : terrace ? { use: 'leisure', kind: 'terrace' }
            : chooseVenue(seed, floor, lotId, preferredUse, plan, district, outside, { x, z, width, depth }, lots, used);
          used.add(kind);
          const height = (use === 'office' ? 1.96 : 1.42) + unit(seed, floor, lotId, 5) * 0.74;
          const late = kind === 'bar' || (plan.use === 'nightlife' && (lateKinds.includes(kind) || kind === 'dispensary'));
          lots.push({
            id: lotId, floor, q: district, use, kind, x, z, width, depth, height, face, late,
            weave: unit(seed, floor, lotId, 7) > 0.64,
            weaveFace: face,
          });
          const door = doorOnFace(x, z, width, depth, face);
          const outdoor = outside && !lateral && ['bar', 'cafe', 'tea', 'garden', 'park'].includes(kind);
          venues.push({
            id: nextVenueId.value++, lotId, floor, q: district, use,
            kind, ...door, face, promenade: outside || lateral, capacity: kindCapacity(kind),
            late,
            seat: outdoor ? { x: door.x - leisureSeatOffset, z: door.z, facing: zSign, late: kind === 'bar' } : null,
            chairs: kind === 'terrace' || plan.use === 'roof' ? patioFurniture(lots.at(-1)).map(table => table.chair) : [],
            patioGate: kind === 'terrace' ? { x: x + xSign * (width / 2 + 0.18), z } : null,
          });
        }
      }
    }
  }
}

function doorOnFace(x, z, width, depth, face) {
  const outward = face === SIDE_NORTH || face === SIDE_EAST ? 1 : -1;
  return face % 2 === 0
    ? { x: x + width * 0.23, z: z + outward * (depth / 2 + 0.18) }
    : { x: x + outward * (width / 2 + 0.18), z: z + depth * 0.23 };
}

export function patioFurniture({ x, z, width, depth, face }) {
  const facing = face === SIDE_NORTH ? 1 : -1;
  return [-1, 1].map(row => {
    const table = { x: x - width * 0.23, z: z + row * depth * 0.28 };
    return { ...table, chair: { x: table.x, z: table.z + facing * 0.33, facing: -facing } };
  });
}

function chooseVenue(seed, floor, lotId, preferredUse, plan, block, outside, site, lots, used) {
  const districtUse = plan.use;
  const unavailable = new Set(used);
  for (const lot of lots) {
    const acrossX = Math.abs(lot.x - site.x) - (lot.width + site.width) / 2;
    const acrossZ = Math.abs(lot.z - site.z) - (lot.depth + site.depth) / 2;
    const streetGap = streetHalf * 2 + 0.12;
    if ((acrossX < 0.15 && acrossZ < streetGap) || (acrossZ < 0.15 && acrossX < streetGap)) {
      unavailable.add(lot.kind);
    }
  }
  let selected;
  let best = -Infinity;
  for (const [index, option] of venueOptions.entries()) {
    if (unavailable.has(option.kind)) continue;
    if ((districtUse === 'housing' && option.use !== 'housing') ||
        (districtUse === 'nightlife' && !(plan.barFloor ? barKinds : nightKinds).includes(option.kind)) ||
        (districtUse === 'roof' && !openGardenKinds.includes(option.kind)) ||
        (districtUse !== 'housing' && option.use === 'housing')) continue;
    if (districtUse !== 'roof' && openGardenKinds.includes(option.kind) && !['garden', 'park'].includes(option.kind)) continue;
    if (districtUse !== 'nightlife' && lateKinds.includes(option.kind) && !['bar', 'arcade'].includes(option.kind)) continue;
    const patio = option.kind === 'garden' || option.kind === 'park' || option.kind === 'cafe' || option.kind === 'tea' || option.kind === 'bar';
    const signatureNight = districtUse === 'nightlife' &&
      (plan.barFloor ? ['bar', 'lounge', 'cocktail', 'pub'].includes(option.kind) : ['club', 'bar', 'dispensary'].includes(option.kind));
    const blockNight = districtUse === 'nightlife' && nightBlocks[block].includes(option.kind);
    const score = unit(seed, floor, lotId, index, 12) + Number(option.use === preferredUse && districtUse !== 'nightlife') * 1.3 +
      Number(signatureNight) * 1.1 +
      Number(blockNight) * 1.45 +
      (plan.favorites?.includes(option.kind) ? 0.52 : 0) +
      (patio ? (outside ? 0.38 : -0.25) : 0);
    if (score > best) {
      selected = option;
      best = score;
    }
  }
  if (!selected) throw new Error(`No distinct venue fits lot ${lotId}`);
  return selected;
}

function kindCapacity(kind) {
  switch (kind) {
    case 'home': return 4;
    case 'mewsHome': return 4;
    case 'office': return 18;
    case 'police': return 14;
    case 'hospital': return 24;
    case 'hotel': return 24;
    case 'motel': return 12;
    case 'hostel': return 16;
    case 'townHall': return 18;
    case 'electrical': return 5;
    case 'waterWorks': return 8;
    case 'restaurant': return 18;
    case 'casino': return 22;
    case 'clinic': return 12;
    case 'studio': return 9;
    case 'shop': return 10;
    case 'bakery': return 9;
    case 'market': return 15;
    case 'books': return 8;
    case 'cafe': return 12;
    case 'bar': return 16;
    case 'garden': return 22;
    case 'park': return 20;
    case 'terrace': return 20;
    case 'theatre': return 20;
    case 'arcade': return 14;
    default: return 8;
  }
}

function addSportsGround(lots, venues, quadrant, kind) {
  const block = lots.filter(lot => lot.q === quadrant);
  const columns = [...new Set(block.map(lot => lot.x))];
  const first = Math.floor(columns.length / 2) - 1;
  const footprint = block.filter(lot => columns.slice(first, first + 2).includes(lot.x));
  const x0 = Math.min(...footprint.map(lot => lot.x - lot.width / 2));
  const x1 = Math.max(...footprint.map(lot => lot.x + lot.width / 2));
  const z0 = Math.min(...footprint.map(lot => lot.z - lot.depth / 2));
  const z1 = Math.max(...footprint.map(lot => lot.z + lot.depth / 2));
  const lot = footprint[0];
  const venue = venues.find(entry => entry.lotId === lot.id);
  const outward = Math.sign(lot.z);
  Object.assign(lot, { kind, use: 'leisure', late: false, face: outward > 0 ? SIDE_NORTH : SIDE_SOUTH,
    x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0 });
  const tennis = kind === 'tennis';
  const field = { x: lot.x - (tennis ? lot.width * 0.14 : 0), z: lot.z,
    width: lot.width * (tennis ? 0.62 : 0.86), depth: lot.depth * 0.83 };
  const spots = [];
  for (const end of [-1, 1]) {
    for (const lane of tennis ? [-0.22, 0.22] : [-0.25, 0, 0.25]) {
      spots.push({ x: field.x + lane * field.width, z: field.z + end * field.depth * (lane === 0 ? 0.29 : 0.24),
        facing: -end, player: true });
    }
  }
  if (tennis) {
    for (const [row, height] of bleacherHeights.entries()) {
      for (const column of [-1, 1]) {
        spots.push({ x: lot.x + lot.width * (0.24 + row * 0.115), z: lot.z + column * 0.40,
          facing: -1, row, height });
      }
    }
  }
  Object.assign(lot, { field, publicGround: true });
  Object.assign(venue, { kind, use: 'leisure', late: false, face: lot.face, x: lot.x + lot.width * 0.31,
    z: lot.z + outward * lot.depth / 2, promenade: true, capacity: spots.length,
    seat: null, chairs: [], patioGate: null, sportSpots: spots });
  const replaced = new Set(footprint.slice(1).map(parcel => parcel.id));
  for (let index = lots.length - 1; index >= 0; index--) {
    if (replaced.has(lots[index].id)) lots.splice(index, 1);
  }
  for (let index = venues.length - 1; index >= 0; index--) {
    if (replaced.has(venues[index].lotId)) venues.splice(index, 1);
  }
}

function addNode(nodes, nextId, node) {
  const id = nextId.value++;
  nodes.push({ id, ...node });
  return id;
}

function connect(edges, a, b, width = 1.4) {
  if (a === b) return;
  const key = a < b ? `${a}:${b}` : `${b}:${a}`;
  if (connect._seen.has(key)) return;
  connect._seen.add(key);
  edges.push({ a, b, width });
}

function edgeClear(ax, az, bx, bz, lots, pad) {
  // All authored links are axis-aligned. Test their entire span against each footprint.
  return !lots.some(lot => (
    Math.min(ax, bx) < lot.x + lot.width / 2 + pad &&
    Math.max(ax, bx) > lot.x - lot.width / 2 - pad &&
    Math.min(az, bz) < lot.z + lot.depth / 2 + pad &&
    Math.max(az, bz) > lot.z - lot.depth / 2 - pad
  ));
}

function buildGraph(floorPlan) {
  const nodes = [];
  const edges = [];
  const nextId = { value: 0 };
  connect._seen = new Set();
  const { halfZ, promenade } = floorPlan;

  const cornerIds = promenade.corners.map((corner, index) => addNode(nodes, nextId, {
    floor: floorPlan.index,
    kind: 'corner',
    side: index,
    x: corner.x,
    z: corner.z,
  }));
  const midIds = promenade.midpoints.map(mid => addNode(nodes, nextId, {
    floor: floorPlan.index,
    kind: 'promenade',
    side: mid.side,
    x: mid.x,
    z: mid.z,
  }));

  const perimeter = cornerIds.map((id, side) => [id, midIds[side], cornerIds[(side + 1) % 4]]);
  const plaza = addNode(nodes, nextId, { floor: floorPlan.index, kind: 'plaza', x: 0, z: 0 });
  // Cross streets through the plaza.
  const streetEW = [midIds[SIDE_WEST], plaza, midIds[SIDE_EAST]];
  const streetNS = [midIds[SIDE_SOUTH], plaza, midIds[SIDE_NORTH]];
  const elevCurbs = [];
  const elevIds = elevators.map(elev => {
    if (!servesFloor(elev, floorPlan.index)) {
      elevCurbs.push(0);
      return 0;
    }
    const id = addNode(nodes, nextId, {
      floor: floorPlan.index, kind: 'elevator', side: elev.side, ...elevatorPoint(elev, 0, -elevatorSize / 2 - 0.32),
    });
    const curb = addNode(nodes, nextId, {
      floor: floorPlan.index, kind: 'promenade', side: elev.side,
      x: elev.alongX ? elev.x : elev.outward * floorPlan.halfX,
      z: elev.alongX ? elev.outward * halfZ : elev.z,
    });
    connect(edges, id, curb, 0.9);
    perimeter[elev.side].push(curb);
    elevCurbs.push(curb);
    return id;
  });

  const entranceIds = [];
  for (const venue of floorPlan.venues) {
    const side = venue.promenade
      ? venue.face
      : (venue.x > 0 ? SIDE_EAST : SIDE_WEST);
    const entranceId = addNode(nodes, nextId, {
      floor: floorPlan.index, kind: 'entrance', side: venue.face,
      x: venue.x, z: venue.z, venueId: venue.id,
      seat: venue.seat,
    });
    const relayId = addNode(nodes, nextId, {
      floor: floorPlan.index, kind: venue.promenade ? 'promenade' : 'spur', side,
      x: venue.promenade && side % 2 === 1 ? Math.sign(venue.x) * floorPlan.halfX : venue.x,
      z: venue.promenade ? (side % 2 === 0 ? Math.sign(venue.z) * halfZ : venue.z) : 0, venueId: venue.id,
    });
    entranceIds.push(entranceId);
    venue.nodeId = entranceId;
    connect(edges, entranceId, relayId, 0.78);
    let patioAisle = entranceId;
    if (venue.patioGate) {
      const { x, z } = venue.patioGate;
      const gateSide = x > 0 ? SIDE_EAST : SIDE_WEST;
      const curb = addNode(nodes, nextId, {
        floor: floorPlan.index, kind: 'promenade', side: gateSide, x: Math.sign(x) * floorPlan.halfX, z,
      });
      patioAisle = addNode(nodes, nextId, { floor: floorPlan.index, kind: 'spur', side: gateSide, x: venue.x, z });
      connect(edges, curb, patioAisle, 0.68);
      connect(edges, patioAisle, entranceId, 0.60);
      perimeter[gateSide].push(curb);
    }
    for (const chair of venue.chairs) {
      const aisle = addNode(nodes, nextId, {
        floor: floorPlan.index, kind: 'spur', side: venue.face, x: venue.x, z: chair.z,
      });
      chair.nodeId = addNode(nodes, nextId, {
        floor: floorPlan.index, kind: 'entrance', side: venue.face, x: chair.x, z: chair.z,
        venueId: venue.id, seat: { ...chair, internal: true },
      });
      connect(edges, patioAisle, aisle, 0.50);
      connect(edges, aisle, chair.nodeId, 0.45);
    }
    for (const spot of venue.sportSpots ?? []) {
      spot.nodeId = addNode(nodes, nextId, {
        floor: floorPlan.index, kind: 'entrance', side: venue.face, x: spot.x, z: spot.z,
        venueId: venue.id, sportSpot: spot,
      });
      connect(edges, entranceId, spot.nodeId, 0.55);
    }
    const chain = venue.promenade
      ? perimeter[side]
      : (Math.abs(venue.x) >= Math.abs(venue.z) ? streetEW : streetNS);
    chain.push(relayId);
  }
  for (const [chains, width] of [
    [perimeter, floorPlan.walkWidth],
    [[streetEW, streetNS], floorPlan.streetHalf * 2],
  ]) {
    for (const chain of chains) {
      const first = nodes[chain[0]];
      const axis = chain.every(id => nodes[id].x === first.x) ? 'z' : 'x';
      chain.sort((a, b) => nodes[a][axis] - nodes[b][axis]);
      for (let i = 1; i < chain.length; i++) connect(edges, chain[i - 1], chain[i], width);
    }
  }

  for (const edge of edges) {
    const a = nodes[edge.a];
    const b = nodes[edge.b];
    edge.length = Math.hypot(a.x - b.x, a.z - b.z);
  }

  return {
    nodes,
    edges,
    cornerIds,
    midIds,
    streetId: midIds[SIDE_WEST],
    plazaId: plaza,
    elevIds,
    elevCurbs,
    entranceIds,
  };
}

function validateGraph(floorPlan) {
  const issues = [];
  const { nodes, edges } = floorPlan;
  const lots = floorPlan.lots.filter(lot => lot.kind !== 'terrace' && !openGardenKinds.includes(lot.kind) && !sportsKinds.includes(lot.kind));
  const adj = new Map(nodes.map(node => [node.id, []]));
  for (const edge of edges) {
    adj.get(edge.a).push(edge.b);
    adj.get(edge.b).push(edge.a);
    const a = nodes[edge.a];
    const b = nodes[edge.b];
    const stoop = a.kind === 'entrance' || b.kind === 'entrance';
    if (!edgeClear(a.x, a.z, b.x, b.z, lots, stoop ? 0.05 : 0.2)) {
      issues.push(`edge ${edge.a}-${edge.b} cuts a building on floor ${floorPlan.index}`);
    }
  }

  const start = floorPlan.graph.streetId;
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const id = queue.shift();
    for (const next of adj.get(id) || []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  for (const venue of floorPlan.venues) {
    if (!seen.has(venue.nodeId)) {
      issues.push(`venue ${venue.id} entrance unreachable on floor ${floorPlan.index}`);
    }
  }
  for (const id of floorPlan.graph.elevIds.filter(Boolean)) {
    if (!seen.has(id)) issues.push("Unreachable elevator on floor " + floorPlan.index);
  }
  return issues;
}

export function buildCity(seed = 1) {
  const floors = [];
  const nextLotId = { value: 0 };
  const nextVenueId = { value: 0 };
  const issues = [];

  for (let floor = 0; floor < floorCount; floor++) {
    const tier = tierFor(floor);
    const profile = TIERS[tier];
    const halfX = profile.halfX;
    const halfZ = profile.halfZ;
    const walkWidth = profile.walkWidth;
    const halfBuildX = halfX - profile.buildInset;
    const halfBuildZ = halfZ - profile.buildInset;
    const uses = usesForFloor(floor);
    const lots = [];
    const venues = [];
    const profileDistrict = floorDistricts[floor];
    const district = {
      ...profileDistrict,
      zone: useZones[profileDistrict.use],
      ...districtStyles[profileDistrict.use],
      ...(floor === 2 ? { marker: 'STUDIOS', band: [0.45, 0.73, 0.78] } : {}),
      ...(profileDistrict.barFloor ? { marker: 'SKY BAR', band: [0.93, 0.49, 0.57] } : {}),
    };
    districtLots(floor, seed, halfBuildX, halfBuildZ, uses, district, lots, venues, nextLotId, nextVenueId);
    if (floor === 0) {
      addSportsGround(lots, venues, 0, 'tennis');
      addSportsGround(lots, venues, 3, 'soccer');
      const storefronts = lots.filter(lot => lot.q === 2 && lot.z < halfBuildZ * 0.5 && lot.face === SIDE_SOUTH);
      for (const [index, kind] of ['theatre', 'arcade'].entries()) {
        const lot = storefronts[index];
        applyPlotBuilding({ floors: [{ venues }] }, lot, { use: 'leisure', kind });
        lot.starterVenue = true;
      }
    }

    const floorPlan = {
      index: floor,
      ui: floor + 1,
      tier,
      district,
      y: floor * floorHeight,
      halfX,
      halfZ,
      walkWidth,
      halfBuildX,
      halfBuildZ,
      streetHalf,
      terrace: TERRACE_FLOORS.has(floor),
      roofGarden: floor === floorCount - 1,
      promenade: promenadeRect(halfX, halfZ),
      lots,
      venues,
      uses,
    };

    const graph = buildGraph(floorPlan);
    floorPlan.graph = graph;
    floorPlan.nodes = graph.nodes;
    floorPlan.edges = graph.edges;
    issues.push(...validateGraph(floorPlan));
    floors.push(floorPlan);
  }

  return {
    seed,
    floorCount,
    floorHeight,
    tiers: TIERS,
    terraceFloors: [...TERRACE_FLOORS],
    floors,
    issues,
  };
}

export function generateFloorLots(city, fromFloor, toFloor) {
  for (let index = fromFloor; index < toFloor; index++) {
    const floor = city.floors[index];
    if (!floor) continue;
    for (const lot of floor.lots) {
      if (lot.demolished || lot.wrecked || lot.parkOwner != null || lot.built === true) continue;
      const venue = floor.venues.find(entry => entry.lotId === lot.id);
      const seating = venue && (venue.seat || venue.chairs.length);
      lot.built = seating || sportsKinds.includes(lot.kind) || lot.kind === 'terrace' ||
        openGardenKinds.includes(lot.kind) || lot.id % 2 === 0;
      lot.tier = lot.built ? 1 : 0;
    }
    const homes = floor.lots.filter(lot => lot.use === 'housing' && !lot.demolished && !lot.wrecked && lot.parkOwner == null);
    if (homes.length && !homes.some(lot => lot.built)) {
      homes[0].built = true;
      homes[0].tier = 1;
    }
  }
  return city;
}

export function preparePlots(city, openFloors = 1) {
  const starterBakery = city.floors[0].lots.find(lot => lot.kind === 'bakery');
  for (const floor of city.floors) {
    for (const lot of floor.lots) {
      if (lot.demolished || lot.wrecked) continue;
      const venue = floor.venues.find(entry => entry.lotId === lot.id);
      const seating = venue && (venue.seat || venue.chairs.length);
      const keep = seating || (lot.starterVenue && !lot.wrecked && lot.built == null) || sportsKinds.includes(lot.kind) ||
        lot.kind === 'terrace' || openGardenKinds.includes(lot.kind) ||
        lot.kind === 'police' || lot.kind === 'hospital' || lot === starterBakery;
      if (keep) {
        lot.built = true;
        lot.tier = Math.max(1, lot.tier || 1);
        continue;
      }
      if (floor.index >= openFloors) {
        lot.built = false;
        lot.tier = 0;
        continue;
      }
      if (lot.built != null) continue;
      // Open the starter homes together so the initial businesses have local residents.
      lot.built = floor.index === 0 && (lot.use === 'housing' || lot.id % 3 === 0);
      lot.tier = lot.built ? 1 : 0;
    }
    const homes = floor.lots.filter(lot => lot.use === 'housing' && !lot.demolished && !lot.wrecked && lot.parkOwner == null);
    if (floor.index < openFloors && homes.length && !homes.some(lot => lot.built)) {
      homes[0].built = true;
      homes[0].tier = 1;
    }
  }
  const starter = city.floors[0];
  if (!starter.lots.some(lot => lot.dogPark)) {
    const options = starter.lots.map(lot => ({ lot, site: dogParkSite(starter, lot) }))
      .filter(option => option.site && !option.site.parcels.includes(starterBakery));
    options.sort((a, b) => a.site.replaced - b.site.replaced);
    if (options.length) buildDogPark(starter, options[0].lot);
  }
  return city;
}

export function findLotAt(city, x, z, floorIndex, facadeReach = 0) {
  const floor = city.floors[floorIndex];
  if (!floor) return null;
  for (const lot of floor.lots) {
    const park = lot.dogPark;
    if (park && Math.abs(x - park.x) <= park.width / 2 && Math.abs(z - park.z) <= park.depth / 2) return lot;
  }
  for (const lot of floor.lots) {
    if (Math.abs(x - lot.x) <= lot.width * 0.5 && Math.abs(z - lot.z) <= lot.depth * 0.5) return lot;
  }
  let nearest = null;
  let distance = facadeReach;
  for (const lot of floor.lots) {
    if (lot.built === false || lot.parkOwner != null) continue;
    const gap = Math.hypot(Math.max(0, Math.abs(x - lot.x) - lot.width / 2),
      Math.max(0, Math.abs(z - lot.z) - lot.depth / 2));
    if (gap < distance) {
      nearest = lot;
      distance = gap;
    }
  }
  return nearest;
}

export function citySummary(city) {
  return city.floors.map(floor => ({
    floor: floor.ui,
    tier: floor.tier,
    halfX: floor.halfX,
    halfZ: floor.halfZ,
    lots: floor.lots.length,
    venues: floor.venues.length,
    nodes: floor.nodes.length,
    edges: floor.edges.length,
    uses: floor.uses,
    terrace: floor.terrace,
    roofGarden: floor.roofGarden,
  }));
}

export function cityWgsl(city = buildCity()) {
  const xs = city.floors.map(floor => floor.halfX.toFixed(3)).join(', ');
  const zs = city.floors.map(floor => floor.halfZ.toFixed(3)).join(', ');
  const widths = city.floors.map(floor => floor.walkWidth.toFixed(3)).join(', ');
  const elevIds = city.floors.flatMap(floor => floor.graph.elevIds).map(id => id + 'u').join(', ');
  const elevCurbs = city.floors.flatMap(floor => floor.graph.elevCurbs).map(id => id + 'u').join(', ');
  return `
const elev_curbs = array<u32, ${floorCount * elevators.length}>(${elevCurbs});
const elev_nodes = array<u32, ${floorCount * elevators.length}>(${elevIds});
const walk_half_x = array<f32, ${floorCount}>(${xs});
const walk_half_z = array<f32, ${floorCount}>(${zs});
const walk_width = array<f32, ${floorCount}>(${widths});
`;
}

