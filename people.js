// Stable agent identities, schedules, and CPU route tables for the GPU.
import { floorCount, floorHeight, leisureSeatOffset } from './world.js';
import { dwellingFloors, indoorLeisureKinds, sportsKinds, workplaceCapacity } from './city.js';

export const AGENT_STRIDE_FLOATS = 28; // 7 x vec4f = 112 bytes
export const AGENT_STRIDE_BYTES = AGENT_STRIDE_FLOATS * 4;
export const MAX_NODES_PER_FLOOR = 128;
export const DAY_MINUTES = 1440;
// At 1×, one full day lasts this many real seconds.
export const DAY_SECONDS = 180;

export const PHASE_WALK = 0;
export const PHASE_DWELL = 1;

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
  officeDrone: { id: 'officeDrone', wake: 420, work: 12, leisure: 2.4, errands: 0, flex: 0, pet: null },
  hermit: { id: 'hermit', wake: 600, work: 0, leisure: 0, errands: 4.8, flex: 0, pet: null },
  catLady: { id: 'catLady', wake: 540, work: 8, leisure: 0, errands: 2.4, flex: 0, pet: 'cat' },
};
const lifestyleList = Object.values(lifestyles);
export const lifestyleNames = {
  doGooder: 'Do-Gooder', socialite: 'Socialite', homebody: 'Homebody', workaholic: 'Workaholic',
  nightOwl: 'Night Owl', officeDrone: 'Office Drone', hermit: 'Hermit', catLady: 'Cat Lady',
};
const essentialKinds = ['market', 'shop', 'pharmacy'];
const leisureGroups = {
  park: ['park', 'garden', 'picnic', 'lookout', 'orchard', 'pergola', 'sunDeck', 'flowerCourt'],
  arcade: ['arcade'],
  shopping: ['shop', 'market', 'books', 'florist', 'tailor', 'records', 'pharmacy', 'salon', 'laundry', 'dispensary', 'textiles', 'furniture'],
  lounge: ['lounge', 'cocktail', 'jazz', 'casino'],
  bar: ['bar', 'pub', 'club', 'karaoke', 'dance'],
  tennis: ['tennis'],
  baseball: ['baseball', 'soccer'],
  cafe: ['cafe', 'tea', 'bakery', 'restaurant'],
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

function venuesByKind(city, openFloors) {
  const homes = [];
  const works = [];
  const leisures = [];
  let activeBuildings = 0;
  for (const floor of city.floors.slice(0, openFloors)) {
    const lots = new Map(floor.lots.map(lot => [lot.id, lot]));
    for (const venue of floor.venues) {
      const lot = lots.get(venue.lotId);
      if (!lot || lot.built === false || lot.parkOwner != null || lot.wrecked) continue;
      if (!lot.publicGround) activeBuildings++;
      const levels = dwellingFloors(lot);
      const jobs = workplaceCapacity(lot, venue);
      if (levels.length) homes.push({ venue, levels, beds: levels.reduce((sum, level) => sum + level, 0) });
      if (jobs) works.push({ venue, jobs });
      if (['leisure', 'retail'].includes(venue.use) || essentialKinds.includes(venue.kind)) leisures.push(venue);
    }
  }
  return { homes, works, leisures, activeBuildings };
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
  const { homes, works, leisures, activeBuildings } = venuesByKind(city, live);
  const agents = [];
  const homeSlots = [];
  for (let slot = 0; homes.some(entry => slot < entry.beds) && homeSlots.length < count; slot++) {
    for (const { venue, beds, levels } of homes) {
      if (slot < beds && homeSlots.length < count) {
        homeSlots.push({ home: venue, dwellingFloor: slot < levels[0] ? 1 : 2 });
      }
    }
  }
  const occupiedSeats = new Set();
  for (const [id, { home, dwellingFloor }] of homeSlots.entries()) {
    const floor = home.floor;
    const reachable = venue => elevators || venue.floor === floor;
    const jobs = works.filter(entry => entry.jobs > 0 && reachable(entry.venue));
    const offices = jobs.filter(entry => entry.venue.kind === 'office');
    const venues = leisures.filter(reachable);
    const bars = venues.filter(venue => leisureGroups.bar.includes(venue.kind));
    const shops = venues.filter(venue => essentialKinds.includes(venue.kind));
    const eligible = lifestyleList.filter(life => {
      if (life === lifestyles.officeDrone) return offices.length && bars.length;
      if (life === lifestyles.catLady) return activeBuildings >= 24 && offices.length && shops.length;
      if (life === lifestyles.hermit) return shops.length;
      return true;
    });
    const life = pick(eligible, seed, id, 4);
    const remote = life === lifestyles.catLady;
    const hermit = life === lifestyles.hermit;
    const drone = life === lifestyles.officeDrone;
    const directSchedule = remote || hermit || drone;
    const stations = jobs.filter(entry => entry.venue.kind === 'police' && entry.venue.floor === floor);
    const jobPool = remote || drone ? offices : jobs.filter(entry => entry.venue.kind !== 'police');
    const nearby = Math.min(...jobPool.map(entry => Math.abs(entry.venue.floor - floor)));
    const nearestJobs = jobPool.filter(entry => Math.abs(entry.venue.floor - floor) === nearby);
    const job = hermit ? null : (!directSchedule && id % 4 === 0 ? pick(stations, seed, id, 16) : null) ??
      pick(nearestJobs, seed, id, 2) ?? (!directSchedule ? pick(stations, seed, id, 16) : null);
    if (job) job.jobs--;
    const employer = job?.venue;
    const work = remote || !employer ? home : employer;
    const destinations = venues.filter(venue => venue !== employer && (venue.floor === floor ||
      venue.floor === work.floor || (life.lateLeisure && venue.late)));
    const favorites = [];
    for (let n = 0; !directSchedule && n < 3; n++) {
      const pickFav = pickWeightedLeisure(destinations.filter(venue => !favorites.includes(venue)), life.leisureWeights, [], seed, id, 50 + n);
      if (pickFav && !favorites.includes(pickFav)) favorites.push(pickFav);
    }
    const leisure = (drone ? pick(bars, seed, id, 60)
      : hermit || remote ? pick(remote && bars.length && unit(seed, id, 61) < 0.15 ? bars : shops, seed, id, 60)
        : pickWeightedLeisure(destinations, life.leisureWeights, favorites, seed, id)) ?? home;
    const seats = [...(leisure.sportSpots ?? []), ...leisure.chairs, ...(leisure.seat ? [leisure] : [])];
    const seat = seats.find(entry => entry.nodeId != null && !occupiedSeats.has(`${leisure.floor}:${entry.nodeId}`));
    if (seat) occupiedSeats.add(`${leisure.floor}:${seat.nodeId}`);
    const leisureNode = seat?.nodeId ?? leisure.nodeId;
    const sports = sportsKinds.includes(leisure.kind);

    let leaveHome;
    let workUntil;
    let leisureUntil;
    let nightShift = false;
    const noShift = !employer;
    if (directSchedule) {
      leaveHome = life.wake;
      workUntil = leaveHome + life.work * 60;
      const outingMinutes = hermit ? 60 + hash(seed, id, 63) % 91 : (life.leisure + life.errands) * 60;
      leisureUntil = workUntil + outingMinutes;
    } else if (!noShift && (life.nightShift || (work.late && life.id !== 'homebody' && unit(seed, id, 46) < 0.55))) {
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
      workUntil = noShift ? leaveHome : (leaveHome + durationMinutes(life.work, life.flex, seed, id, 6)) % DAY_MINUTES;
      leisureUntil = (workUntil + durationMinutes(life.leisure + life.errands, life.flex, seed, id, 7)) % DAY_MINUTES;
      // Keep the day shift linear so appointment windows do not wrap mid-day.
      if (workUntil < leaveHome) workUntil = Math.min(DAY_MINUTES - 30, leaveHome + Math.round(life.work * 50));
      if (leisureUntil < workUntil) leisureUntil = Math.min(DAY_MINUTES - 5, workUntil + Math.round((life.leisure + life.errands) * 50));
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
      dwellingFloor,
      workVenue: employer?.id ?? null,
      remote,
      directSchedule,
      police: employer?.kind === 'police',
      leisureVenue: leisure.id,
      leaveHome,
      workUntil,
      leisureUntil,
      speed,
      color,
      dwellJitter,
      lifestyle: life.id,
      pet: life.pet,
      petCount: remote ? 15 + hash(seed, id, 62) % 6 : Number(Boolean(life.pet)),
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

// Negative integer bands encode workwear. The fractional seed and
// positive police flag remain available to the existing simulation.
const workwear=new Map([
  ['bakery cafe restaurant market',1], ['hospital pharmacy clinic',2],
  ['office townHall hotel motel hostel',3], ['studio salon textiles gallery theatre',4],
  ['gym shop furniture electrical waterWorks',5], ['bar arcade casino',6],
].flatMap(([kinds,id])=>kinds.split(' ').map(kind=>[kind,id])));
export function packAgents(agents, city, minutes = 0) {
  const data = new Float32Array(agents.length * AGENT_STRIDE_FLOATS);
  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    const home = city.floors[agent.floor].nodes[agent.homeNode];
    const visitingPatio = agent.seated && !agent.sports && minutes >= agent.workUntil && minutes < agent.leisureUntil;
    const visitNode = visitingPatio ? city.floors[agent.leisureFloor].nodes[agent.leisureNode] : null;
    const startFloor = visitNode ? agent.leisureFloor : agent.floor;
    const startNode = visitNode ? agent.leisureNode : agent.homeNode;
    const angle = agent.dwellJitter * Math.PI * 2;
    const radius = 0.25 + agent.dwellJitter * 0.55;
    const base = i * AGENT_STRIDE_FLOATS;
    data[base + 0] = visitNode ? visitNode.x - (visitNode.seat.internal ? 0 : leisureSeatOffset) : home.x + Math.cos(angle) * radius;
    data[base + 1] = startFloor * floorHeight;
    data[base + 2] = visitNode ? visitNode.z : home.z + Math.sin(angle) * radius;
    const place=city.floors[agent.workFloor]?.venues;
    const job=place?.find(v=>v.id===agent.workVenue)?.kind;
    const uniform=agent.remote||agent.noShift?0:workwear.get(job)??0;
    data[base + 3] = Math.min(agent.color, 0.99999) + (agent.police?1:-uniform);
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
    const visitVenue = agent.leisureVenue === agent.homeVenue ? 0 : agent.leisureVenue + 1;
    data[base + 3] = Number(agent.noShift) + (agent.seated ? 2 : 0) +
      (agent.lateLeisure ? 4 : 0) + (agent.nightShift ? 8 : 0) +
      (workClass << 4) + (agent.directSchedule ? 64 : 0) + (agent.sports ? 128 : 0) + (leisureClass << 8) +
      (agent.indoorLeisure ? 2048 : 0) + (visitVenue << 12);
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
`;
}
