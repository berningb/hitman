// Stable agent identities, schedules, and CPU route tables for the GPU.
import { floorCount, floorHeight, leisureSeatOffset } from './world.js';
import { indoorLeisureKinds, sportsKinds } from './city.js';

export const AGENT_STRIDE_FLOATS = 28; // 7 x vec4f = 112 bytes
export const AGENT_STRIDE_BYTES = AGENT_STRIDE_FLOATS * 4;
export const MAX_NODES_PER_FLOOR = 128;
export const DAY_MINUTES = 1440;
// At 1×, one full day lasts this many real seconds.
export const DAY_SECONDS = 180;

export const PHASE_WALK = 0;
export const PHASE_DWELL = 1;
const morningPatioVisit = 175;

// Tendencies, not scripts. Schedules jitter per NPC; leisure picks are weighted.
export const lifestyles = {
  doGooder: {
    id: 'doGooder', wake: 6 * 60 + 30, work: 8, leisure: 3, errands: 1,
    flex: 0.18, nightShift: false, lateLeisure: false, pet: 'dog',
    leisureWeights: { park: 30, arcade: 5, shopping: 10, lounge: 5, bar: 5, tennis: 20, baseball: 10, cafe: 15 },
  },
  socialite: {
    id: 'socialite', wake: 9 * 60 + 30, work: 6, leisure: 7, errands: 2,
    flex: 0.32, nightShift: false, lateLeisure: true, pet: null,
    leisureWeights: { park: 5, arcade: 15, shopping: 20, lounge: 20, bar: 25, tennis: 5, baseball: 5, cafe: 5 },
  },
  homebody: {
    id: 'homebody', wake: 8 * 60 + 30, work: 7, leisure: 1, errands: 1,
    flex: 0.15, nightShift: false, lateLeisure: false, pet: 'cat',
    leisureWeights: { park: 25, arcade: 5, shopping: 15, lounge: 0, bar: 0, tennis: 5, baseball: 0, cafe: 50 },
  },
  workaholic: {
    id: 'workaholic', wake: 5 * 60 + 45, work: 12, leisure: 1, errands: 2,
    flex: 0.22, nightShift: false, lateLeisure: false, pet: null,
    leisureWeights: { park: 5, arcade: 5, shopping: 15, lounge: 10, bar: 10, tennis: 5, baseball: 5, cafe: 45 },
  },
  nightOwl: {
    id: 'nightOwl', wake: 14 * 60, work: 6, leisure: 6, errands: 1,
    flex: 0.30, nightShift: true, lateLeisure: true, pet: null,
    leisureWeights: { park: 5, arcade: 30, shopping: 5, lounge: 20, bar: 30, tennis: 0, baseball: 5, cafe: 5 },
  },
};
const lifestyleList = Object.values(lifestyles);
const leisureGroups = {
  park: ['park', 'garden', 'picnic', 'lookout', 'orchard', 'pergola', 'sunDeck', 'flowerCourt'],
  arcade: ['arcade'],
  shopping: ['shop', 'market', 'books', 'florist', 'tailor', 'records', 'pharmacy', 'salon', 'laundry', 'dispensary', 'textiles', 'furniture'],
  lounge: ['lounge', 'cocktail', 'jazz'],
  bar: ['bar', 'pub', 'club', 'karaoke', 'dance'],
  tennis: ['tennis'],
  baseball: ['soccer'],
  cafe: ['cafe', 'tea', 'bakery'],
};

function hash(seed, ...parts) {
  let value = seed >>> 0;
  for (const part of parts) {
    value = Math.imul(value ^ (part >>> 0), 0x9e3779b1) >>> 0;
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

function pick(list, seed, ...parts) {
  if (!list.length) return null;
  return list[hash(seed, ...parts) % list.length];
}

function pickLifestyle(seed, id) {
  return lifestyleList[hash(seed, id, 4) % lifestyleList.length];
}

function durationMinutes(hours, flex, seed, id, salt) {
  const scale = 1 + (unit(seed, id, salt) * 2 - 1) * flex;
  return Math.max(20, Math.round(hours * 60 * scale));
}

function wakeMinutes(base, flex, seed, id) {
  // 30–90 minutes of wake jitter, scaled by how flexible the lifestyle is.
  const spread = 30 + Math.floor(unit(seed, id, 41) * 60) * (0.55 + flex);
  return ((base + Math.floor((unit(seed, id, 5) * 2 - 1) * spread)) % DAY_MINUTES + DAY_MINUTES) % DAY_MINUTES;
}

function pickWeightedLeisure(destinations, weights, favorites, seed, id, salt = 0) {
  if (!destinations.length) return null;
  if (favorites.length && unit(seed, id, 44, salt) < 0.62) {
    const hit = favorites.find(venue => destinations.includes(venue));
    if (hit) return hit;
  }
  const scored = [];
  let total = 0;
  for (const venue of destinations) {
    let weight = 2;
    for (const [group, kinds] of Object.entries(leisureGroups)) {
      if (kinds.includes(venue.kind)) weight = Math.max(weight, weights[group] || 0);
    }
    if (weight <= 0) continue;
    total += weight;
    scored.push({ venue, total });
  }
  if (!scored.length) return pick(destinations, seed, id, 3, salt);
  const roll = unit(seed, id, 45, salt) * total;
  return scored.find(entry => roll < entry.total)?.venue || scored.at(-1).venue;
}

function venuesByKind(city) {
  const homes = Array.from({ length: floorCount }, () => []);
  const works = Array.from({ length: floorCount }, () => []);
  const leisures = Array.from({ length: floorCount }, () => []);
  for (const floor of city.floors) {
    const lots = new Map(floor.lots.map(lot => [lot.id, lot]));
    for (const venue of floor.venues) {
      const lot = lots.get(venue.lotId);
      if (lot && (lot.built === false || lot.parkOwner != null)) continue;
      if (venue.use === 'housing') homes[floor.index].push(venue);
      else {
        if (venue.use === 'office' || venue.use === 'retail' || venue.late) works[floor.index].push(venue);
        if ((venue.use === 'leisure' || venue.use === 'retail') && !sportsKinds.includes(venue.kind)) leisures[floor.index].push(venue);
      }
    }
  }
  return { homes, works, leisures };
}

function buildAdj(floorPlan) {
  const adj = Array.from({ length: floorPlan.nodes.length }, () => []);
  for (const edge of floorPlan.edges) {
    adj[edge.a].push({ to: edge.b, length: edge.length });
    adj[edge.b].push({ to: edge.a, length: edge.length });
  }
  return adj;
}

function shortestNextHop(floorPlan) {
  const n = floorPlan.nodes.length;
  const adj = buildAdj(floorPlan);
  const next = new Uint16Array(MAX_NODES_PER_FLOOR * MAX_NODES_PER_FLOOR);
  next.fill(0xffff);
  for (let goal = 0; goal < n; goal++) {
    const parent = new Int32Array(n).fill(-1);
    const distance = new Float32Array(n).fill(Infinity);
    const visited = new Uint8Array(n);
    parent[goal] = goal;
    distance[goal] = 0;
    for (let i = 0; i < n; i++) {
      let closest = -1;
      for (let node = 0; node < n; node++) {
        if (!visited[node] && (closest < 0 || distance[node] < distance[closest])) closest = node;
      }
      if (closest < 0 || !Number.isFinite(distance[closest])) break;
      visited[closest] = 1;
      for (const link of adj[closest]) {
        const candidate = distance[closest] + link.length;
        if (candidate >= distance[link.to]) continue;
        distance[link.to] = candidate;
        parent[link.to] = closest;
      }
    }
    for (let start = 0; start < n; start++) {
      if (parent[start] === -1) continue;
      next[start * MAX_NODES_PER_FLOOR + goal] = parent[start];
    }
  }
  return next;
}

export function buildRoutes(city) {
  const hops = [];
  const nodeCounts = new Uint32Array(floorCount);
  for (let floor = 0; floor < floorCount; floor++) {
    const plan = city.floors[floor];
    if (plan.nodes.length > MAX_NODES_PER_FLOOR) {
      throw new Error(`Floor ${floor} has ${plan.nodes.length} nodes; raise MAX_NODES_PER_FLOOR`);
    }
    nodeCounts[floor] = plan.nodes.length;
    hops.push(shortestNextHop(plan));
  }
  const packed = new Uint32Array(floorCount * MAX_NODES_PER_FLOOR * MAX_NODES_PER_FLOOR);
  for (let floor = 0; floor < floorCount; floor++) {
    packed.set(hops[floor], floor * MAX_NODES_PER_FLOOR * MAX_NODES_PER_FLOOR);
  }
  return { packed, nodeCounts, hops };
}

export function buildPopulation(city, count, seed = 1, openFloors = floorCount, options = {}) {
  const live = Math.max(1, Math.min(floorCount, openFloors));
  const elevators = options.elevators !== false;
  const { homes, works, leisures } = venuesByKind(city);
  const agents = [];
  const seats = city.floors.slice(0, live).flatMap(floor => floor.venues.flatMap(venue => {
    const lot = floor.lots.find(entry => entry.id === venue.lotId);
    if (lot && (lot.built === false || lot.parkOwner != null)) return [];
    const chairs = venue.chairs.length ? venue.chairs : venue.seat ? [{ nodeId: venue.nodeId }] : [];
    return [...(venue.sportSpots ?? []), ...chairs].map(chair => ({ venue, nodeId: chair.nodeId }));
  }));
  const nightFloors = city.floors.slice(0, live).filter(floor => floor.district.use === 'nightlife').map(floor => floor.index);
  const stations = city.floors.slice(0, live).flatMap(floor => floor.venues.filter(venue => {
    if (venue.kind !== 'police') return false;
    const lot = floor.lots.find(entry => entry.id === venue.lotId);
    return !lot || lot.built !== false;
  }));
  const officersPerStation = 4;
  const clampFloor = floor => Math.max(0, Math.min(live - 1, floor));
  const nearestWith = (floor, venues) => {
    const start = clampFloor(floor);
    if (!elevators) return start;
    for (let distance = 0; distance < live; distance++) {
      const down = start - distance;
      const up = start + distance;
      if (down >= 0 && venues[down]?.length) return down;
      if (up < live && venues[up]?.length) return up;
    }
    return start;
  };
  for (let id = 0; id < count; id++) {
    // Keep every fixture's guest within the visible population, even at minimum density.
    const seat = seats[id];
    const patrolSlot = id >= seats.length ? id - seats.length : -1;
    const station = patrolSlot >= 0 && patrolSlot < stations.length * officersPerStation
      ? stations[Math.floor(patrolSlot / officersPerStation)]
      : null;
    const floor = nearestWith(station ? station.floor : seat?.venue.floor ?? id % live, homes);
    const home = pick(homes[floor], seed, id, 1);
    const mobility = unit(seed, id, 31);
    const maxHop = elevators ? Math.max(0, live - 1) : 0;
    const distance = maxHop === 0 ? 0
      : mobility < 0.013 ? Math.min(3, maxHop)
      : mobility < 0.15 ? 1 + hash(seed, id, 33) % Math.min(2, maxHop) : 0;
    const direction = unit(seed, id, 34) < 0.5 ? -1 : 1;
    const venueFloor = clampFloor(floor + direction * distance);
    const life = seat ? lifestyles.doGooder : station ? lifestyles.workaholic : pickLifestyle(seed, id);
    const jobs = (works[nearestWith(venueFloor, works)] || []).filter(venue => venue.kind !== 'police');
    const cafeJobs = jobs.filter(venue => leisureGroups.cafe.includes(venue.kind));
    const workPool = life.id === 'workaholic' && cafeJobs.length && unit(seed, id, 38) < 0.2
      ? cafeJobs : jobs;
    const work = station || (seat ? home : pick(workPool, seed, id, 2) || home);
    const wantNight = life.lateLeisure || life.nightShift;
    const leisureFloor = elevators && nightFloors.length && wantNight && unit(seed, id, 35) < 0.55
      ? pick(nightFloors, seed, id, 36) : nearestWith(venueFloor, leisures);
    const pool = (leisures[leisureFloor] || leisures[floor] || []).filter(venue => venue.id !== work.id);
    const destinations = pool.length ? pool : leisures[floor] || [home];
    const favorites = [];
    for (let n = 0; n < 3; n++) {
      const pickFav = pickWeightedLeisure(destinations, life.leisureWeights, [], seed, id, 50 + n);
      if (pickFav && !favorites.includes(pickFav)) favorites.push(pickFav);
    }
    const leisure = seat?.venue ?? pickWeightedLeisure(destinations, life.leisureWeights, favorites, seed, id) ?? home;
    const leisureNode = seat?.nodeId ?? leisure.nodeId;
    const sports = sportsKinds.includes(leisure.kind);

    let leaveHome;
    let workUntil;
    let leisureUntil;
    let nightShift = false;
    let noShift = Boolean(seat);
    if (seat) {
      leaveHome = 9 * 60 + Math.floor(unit(seed, id, 5) * 145);
      workUntil = 15 * 60 + 45 + Math.floor(unit(seed, id, 6) * 168);
      leisureUntil = (leisure.late || sports ? 22 : 20) * 60 + 30 + Math.floor(unit(seed, id, 7) * 75);
    } else if (life.nightShift || (work.late && life.id !== 'homebody' && unit(seed, id, 46) < 0.55)) {
      nightShift = true;
      const shift = durationMinutes(life.work, life.flex, seed, id, 6);
      // Shader night shifts need leaveHome > workUntil so the window crosses midnight.
      leaveHome = DAY_MINUTES - Math.floor(shift * (0.55 + unit(seed, id, 5) * 0.35));
      leaveHome = Math.min(DAY_MINUTES - 45, Math.max(15 * 60, leaveHome + Math.floor((unit(seed, id, 47) * 2 - 1) * 50)));
      workUntil = (leaveHome + shift) % DAY_MINUTES;
      if (workUntil >= leaveHome) workUntil = Math.max(40, Math.floor(shift * 0.35));
      leisureUntil = (workUntil + durationMinutes(life.leisure + life.errands, life.flex, seed, id, 7)) % DAY_MINUTES;
    } else {
      leaveHome = wakeMinutes(life.wake, life.flex, seed, id);
      workUntil = (leaveHome + durationMinutes(life.work, life.flex, seed, id, 6)) % DAY_MINUTES;
      leisureUntil = (workUntil + durationMinutes(life.leisure + life.errands, life.flex, seed, id, 7)) % DAY_MINUTES;
      // Keep the day shift linear so appointment windows do not wrap mid-day.
      if (workUntil < leaveHome) workUntil = Math.min(DAY_MINUTES - 30, leaveHome + Math.round(life.work * 50));
      if (leisureUntil < workUntil) leisureUntil = Math.min(DAY_MINUTES - 5, workUntil + Math.round((life.leisure + life.errands) * 50));
      if (life.id === 'homebody' && unit(seed, id, 48) < 0.22) {
        noShift = true;
        workUntil = leaveHome;
        leisureUntil = leaveHome + durationMinutes(life.leisure + life.errands + 0.5, life.flex, seed, id, 7);
      }
    }
    const speed = 1.15 + unit(seed, id, 8) * 0.9;
    const color = unit(seed, id, 9);
    const dwellJitter = unit(seed, id, 10);
    agents.push({
      id,
      floor,
      homeNode: home.nodeId,
      workNode: work.nodeId,
      workFloor: work.floor,
      leisureNode,
      leisureFloor: leisure.floor,
      homeVenue: home.id,
      workVenue: work.id,
      police: work.kind === 'police',
      leisureVenue: leisure.id,
      leaveHome,
      workUntil,
      leisureUntil,
      speed,
      color,
      dwellJitter,
      lifestyle: life.id,
      pet: life.pet,
      favorites: favorites.map(venue => venue.id),
      noShift,
      seated: Boolean(seat),
      sports,
      indoorLeisure: indoorLeisureKinds.includes(leisure.kind),
      nightShift,
      lateLeisure: life.lateLeisure || leisure.late,
    });
  }
  return agents;
}

export function packAgents(agents, city, minutes = 0) {
  const data = new Float32Array(agents.length * AGENT_STRIDE_FLOATS);
  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    const home = city.floors[agent.floor].nodes[agent.homeNode];
    const visitingPatio = agent.seated && !agent.sports &&
      ((minutes >= agent.leaveHome && minutes < agent.leaveHome + morningPatioVisit) ||
       (minutes >= agent.workUntil && minutes < agent.leisureUntil));
    const visitNode = visitingPatio ? city.floors[agent.leisureFloor].nodes[agent.leisureNode] : null;
    const startFloor = visitNode ? agent.leisureFloor : agent.floor;
    const startNode = visitNode ? agent.leisureNode : agent.homeNode;
    const angle = agent.dwellJitter * Math.PI * 2;
    const radius = 0.25 + agent.dwellJitter * 0.55;
    const base = i * AGENT_STRIDE_FLOATS;
    data[base + 0] = visitNode ? visitNode.x - (visitNode.seat.internal ? 0 : leisureSeatOffset) : home.x + Math.cos(angle) * radius;
    data[base + 1] = startFloor * floorHeight;
    data[base + 2] = visitNode ? visitNode.z : home.z + Math.sin(angle) * radius;
    data[base + 3] = Math.min(agent.color, 0.99999) + Number(Boolean(agent.police));
    data[base + 4] = agent.dwellJitter;
    data[base + 5] = agent.speed;
    data[base + 6] = visitNode ? 0 : 1;
    data[base + 7] = visitNode?.seat.facing ?? 0;
    data[base + 8] = startNode;
    data[base + 9] = startNode;
    data[base + 10] = 0;
    data[base + 11] = PHASE_DWELL;
    data[base + 12] = agent.floor * MAX_NODES_PER_FLOOR + agent.homeNode;
    data[base + 13] = agent.workFloor * MAX_NODES_PER_FLOOR + agent.workNode;
    data[base + 14] = agent.leisureFloor * MAX_NODES_PER_FLOOR + agent.leisureNode;
    data[base + 15] = agent.floor;
    data[base + 16] = startFloor;
    data[base + 18] = startFloor;
    data[base + 19] = -1;
  }
  return data;
}

export function visitStayClass(kind) {
  if (['bakery', 'cafe', 'tea', 'bar', 'lounge', 'cocktail', 'jazz', 'pub', 'club', 'karaoke', 'dance', 'restaurant'].includes(kind)) {
    return 1; // long sit-down visits
  }
  if (['shop', 'market', 'books', 'florist', 'tailor', 'records', 'pharmacy', 'salon', 'laundry', 'dispensary', 'textiles', 'furniture'].includes(kind)) {
    return 2; // shopping: very short to very long
  }
  return 3; // offices and other stops
}

export function packSchedules(agents, city) {
  // vec4: leaveHome, workUntil, leisureUntil, flags (+ stay classes in high bits).
  const data = new Float32Array(agents.length * 4);
  const venueKind = id => {
    for (const floor of city.floors) {
      const venue = floor.venues.find(entry => entry.id === id);
      if (venue) return venue.kind;
    }
    return 'office';
  };
  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    const base = i * 4;
    data[base] = agent.leaveHome;
    data[base + 1] = agent.workUntil;
    data[base + 2] = agent.leisureUntil;
    const workClass = visitStayClass(venueKind(agent.workVenue));
    const leisureClass = visitStayClass(venueKind(agent.leisureVenue));
    data[base + 3] = Number(agent.noShift) + (agent.seated ? 2 : 0) +
      (agent.lateLeisure ? 4 : 0) + (agent.nightShift ? 8 : 0) +
      (workClass << 4) + (agent.sports ? 128 : 0) + (leisureClass << 8) +
      (agent.indoorLeisure ? 2048 : 0) + ((agent.leisureVenue + 1) << 12);
  }
  return data;
}

export function packNodes(city) {
  // vec4 per floor node slot: x, z, kind, unused
  const data = new Float32Array(floorCount * MAX_NODES_PER_FLOOR * 4);
  for (let floor = 0; floor < floorCount; floor++) {
    const nodes = city.floors[floor].nodes;
    for (let i = 0; i < nodes.length; i++) {
      const base = (floor * MAX_NODES_PER_FLOOR + i) * 4;
      data[base] = nodes[i].x;
      data[base + 1] = nodes[i].z;
      const spot = nodes[i].sportSpot;
      data[base + 2] = spot ? (spot.player ? 10 : 8 + spot.row)
        : nodes[i].seat ? (nodes[i].seat.internal ? 7 : nodes[i].seat.late ? 5 : 4)
        : nodes[i].kind === 'entrance' ? 1 : ['corner', 'promenade'].includes(nodes[i].kind) ? 3 : 0;
      data[base + 3] = spot?.facing ?? nodes[i].seat?.facing ?? nodes[i].venueId ?? -1;
    }
  }
  return data;
}

export function formatClock(dayMinutes) {
  const wrapped = ((dayMinutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const hours = Math.floor(wrapped / 60);
  const minutes = Math.floor(wrapped % 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function dayIndex(totalMinutes) {
  return Math.floor(totalMinutes / DAY_MINUTES) + 1;
}

export function peopleWgsl() {
  return `
const day_minutes = ${DAY_MINUTES}.0;
const day_seconds = ${DAY_SECONDS}.0;
const max_nodes = ${MAX_NODES_PER_FLOOR}u;
const phase_walk = ${PHASE_WALK}.0;
const phase_dwell = ${PHASE_DWELL}.0;
const patio_morning_minutes = ${morningPatioVisit}.0;
`;
}
