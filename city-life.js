const products = {
  bakery: [['Bread', 4, 0], ['Sweet roll', 7, 90], ['Fruit tart', 12, 170], ['Cake', 20, 260]],
  cafe: [['Coffee', 4, 0], ['Iced coffee', 7, 90], ['Lunch plate', 13, 175]],
  tea: [['Tea', 4, 0], ['Milk tea', 7, 95], ['Tea set', 16, 220]],
  market: [['Produce', 5, 0], ['Pantry basket', 11, 120], ['Meal crate', 18, 210]],
  textiles: [['Fabric bundle', 7, 0], ['Woven runner', 13, 120], ['Area rug', 21, 220]],
  furniture: [['Side table', 10, 0], ['Dining chair', 16, 140], ['Loveseat', 25, 250]],
  salon: [['Trim', 7, 0], ['Cut and style', 14, 115], ['Color service', 22, 225]],
  books: [['Paperback', 6, 0], ['Art book', 12, 130], ['Box set', 19, 230]],
  florist: [['Cut flowers', 5, 0], ['Bouquet', 11, 110], ['Potted orchid', 17, 210]],
  records: [['Used record', 6, 0], ['New pressing', 13, 120], ['Collector set', 21, 260]],
  tailor: [['Basic alteration', 6, 0], ['Custom hem', 10, 100], ['Fitted jacket', 21, 240]],
  pharmacy: [['Care supplies', 5, 0], ['Travel kit', 10, 115], ['First-aid kit', 17, 195]],
  dispensary: [['House blend', 6, 0], ['Sampler', 11, 130], ['Premium pack', 19, 225]],
  salon: [['Trim', 7, 0], ['Wash and style', 13, 150], ['Color service', 22, 260]],
  laundry: [['Wash', 4, 0], ['Wash and dry', 8, 95], ['Fold service', 14, 160]],
  club: [['Entry', 6, 0], ['Dance pass', 12, 130], ['Booth booking', 22, 260]],
  arcade: [['Tokens', 4, 0], ['Play card', 9, 110], ['Group bundle', 16, 180]],
  gym: [['Session', 5, 0], ['Class pass', 11, 145], ['Weekend pass', 18, 210]],
  retail: [['Everyday item', 5, 0], ['Specialty item', 10, 105], ['Gift set', 17, 190]],
  nightlife: [['House drink', 6, 0], ['Special', 11, 130], ['Tasting flight', 18, 230]],
  leisure: [['Admission', 5, 0], ['Day pass', 10, 125], ['Group pass', 17, 200]],
};

export const petReward = 90;
export const fireLifetime = 28;
export const waterHitsToSave = 3;
export const dogParkBoost = 0.15;

export function dogWalkingRate(parkCount) {
  return Math.min(0.82, 0.22 + parkCount * dogParkBoost);
}

export function walkingPetKind(residentId, parkCount, owned) {
  if (owned === 'dog' || owned === 'cat') return owned;
  if (owned === null) return '';
  const roll = ((Math.imul(residentId + 1, 0x9e3779b1) ^ 0x6e624eb7) >>> 0) / 4294967296;
  const dog = dogWalkingRate(parkCount);
  return roll < dog ? 'dog' : roll < dog + 0.16 ? 'cat' : '';
}

export function beginFire(lot, time) {
  return { lot, until: time + fireLifetime, hits: 0 };
}

export function sprayFire(fire, time) {
  if (!fire || time >= fire.until) return false;
  fire.hits++;
  return fire.hits >= waterHitsToSave;
}

// 0.5 hits/s at rain=1: light rain (0.26) still clears before fireLifetime.
export function soakFire(fire, rain, seconds) {
  if (!fire || rain <= 0.01 || seconds <= 0) return false;
  fire.hits += rain * seconds * 0.5;
  return fire.hits >= waterHitsToSave;
}

export function perimeterDistance({ halfX, halfZ }, x, z) {
  const u = Math.max(-halfX, Math.min(halfX, x));
  const v = Math.max(-halfZ, Math.min(halfZ, z));
  const edges = [
    [Math.abs(z + halfZ), u + halfX],
    [Math.abs(x - halfX), 2 * halfX + v + halfZ],
    [Math.abs(z - halfZ), 2 * (halfX + halfZ) + halfX - u],
    [Math.abs(x + halfX), 4 * halfX + 2 * halfZ + halfZ - v],
  ];
  return edges.reduce((closest, edge) => edge[0] < closest[0] ? edge : closest)[1];
}

export function perimeterPosition({ halfX, halfZ }, distance) {
  const width = 2 * halfX;
  const depth = 2 * halfZ;
  let progress = ((distance % (2 * (width + depth))) + 2 * (width + depth)) % (2 * (width + depth));
  if (progress < width) return { x: -halfX + progress, z: -halfZ, dx: 1, dz: 0 };
  progress -= width;
  if (progress < depth) return { x: halfX, z: -halfZ + progress, dx: 0, dz: 1 };
  progress -= depth;
  if (progress < width) return { x: halfX - progress, z: halfZ, dx: -1, dz: 0 };
  return { x: -halfX, z: halfZ - (progress - width), dx: 0, dz: -1 };
}

export function productMenu(lot) {
  if (products[lot.kind]) return products[lot.kind];
  if (lot.use === 'retail') return products.retail;
  if (lot.late && lot.use === 'leisure') return products.nightlife;
  if (['gallery', 'arcade', 'gym'].includes(lot.kind)) return products.leisure;
  return [];
}

export function createShopLedger(kind) {
  return { kind, unlocked: new Set([0]), days: new Map(), visits: 0 };
}

export function recordPurchases(lot, ledger, day, visits) {
  const menu = productMenu(lot);
  if (!menu.length || lot.built === false || lot.wrecked || visits <= 0) return 0;
  let totals = ledger.days.get(day);
  if (!totals) {
    totals = menu.map(() => 0);
    ledger.days.set(day, totals);
  }
  let income = 0;
  for (let visit = 0; visit < visits; visit++) {
    const sample = (Math.imul(++ledger.visits, 0x9e3779b1) ^ Math.imul(lot.id + 1, 0x85ebca6b)) >>> 0;
    const budget = menu[0][1] + ((sample >>> 8) % 18);
    const choices = menu.map((_, index) => index).filter(index => ledger.unlocked.has(index) && menu[index][1] <= budget);
    const item = choices[sample % choices.length];
    totals[item]++;
    income += Math.ceil(menu[item][1] * 0.28);
  }
  return income;
}

export function productStats(ledger, day, item) {
  const today = ledger.days.get(day)?.[item] ?? 0;
  let week = 0;
  for (let offset = 0; offset < 7; offset++) week += ledger.days.get(day - offset)?.[item] ?? 0;
  return { today, week };
}
