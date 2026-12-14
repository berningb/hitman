import { architecture, agents, scopeComposite, impactShader } from './shaders.js';
import { cityEventMesh, floorCount, floorHeight, towerGeometry, elevatorGeometry, elevatorState, MARK_LIMIT, IMPACT_STRIDE, packImpacts, pointerRay, surfaceAt } from './geometry.js';
import { advanceSurfaceWeather, arrivalSlots, bakerySmoke, cityForecast, cityLight, cityWeather, cityWeatherOptions,
  civilianHitFine, civilianLossFine, elevatorCapacity, elevators, figureVertices, hospitalCase, layoutSeed,
  weatherFigureVertices } from './world.js';
import { applyPlotBuilding, buildCity, buildDogPark, buildingZones, canDemolish, demolishPlot, dogParkCost, dogParkSite, dwellingFloors, findLotAt, generateFloorLots, plotCatalog, preparePlots, sportsKinds, workplaceCapacity, zoneLabels } from './city.js';
import { beginFire, createShopLedger, dogParkBoost, dogWalkingRate, perimeterDistance, perimeterPosition, petReward, productMenu,
  productStats, recordPurchases, soakFire, sprayFire, walkingPetKind, waterHitsToSave } from './city-life.js';
import {
  AGENT_STRIDE_BYTES,
  MAX_NODES_PER_FLOOR,
  AGENT_STRIDE_FLOATS,
  DAY_MINUTES,
  DAY_SECONDS,
  buildPopulation,
  buildRoutes,
  dayIndex,
  formatClock,
  lifestyleNames,
  packAgents,
  packNodes,
  packSchedules,
} from './people.js';

const PHASE_DEAD = 6;
const MARK_BOUNTY = 750;
const FLOOR_TAX = 0.12;
const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

const city = buildCity(layoutSeed);
if (city.issues.length) {
  console.warn('City layout issues', city.issues.slice(0, 12));
}
const routes = buildRoutes(city);
const nodeData = packNodes(city);

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));
const format = new Intl.NumberFormat('en-US');
const defaultFocusY = floor => {
  const top = Math.max(0, state.openFloors - 1);
  return floor < 0 ? top * floorHeight * 0.5 : Math.min(floor, top) * floorHeight + 0.6;
};
const initialCamera = { yaw: 0.48, tilt: 0.29, zoom: 1, focusY: 0.6 };
const camera = { ...initialCamera };
const viewAim = { scale: 1, pitch: 0.29, centerY: initialCamera.focusY };
let zoomSnap = null;
const initialMinutes = 18 * 60;
const ADS_COST = 1500;
const PLOT_UPGRADE_COST = 700;
const ELEVATOR_COST = 2800;
const floorUpgradeCost = open => 2000 + open * 1600;
const state = {
  floor: -1,
  paused: false,
  time: 0,
  seed: layoutSeed,
  debugGraph: false,
  dayMinutes: initialMinutes,
  totalMinutes: initialMinutes,
  weatherOverride: '',
  cash: 2500,
  openFloors: 1,
  posters: false,
  hasElevators: false,
  selectedLot: null,
};
preparePlots(city, state.openFloors);
ui.adminFloors.max = floorCount;
ui.adminFloors.value = state.openFloors;
const floorCash = new Int32Array(floorCount);
const floorCashLast = new Int32Array(floorCount);
const maxAgents = 4096;
const crowdOptions = () => ({ elevators: state.hasElevators });
let population = buildPopulation(city, maxAgents, state.seed, state.openFloors, crowdOptions());
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
let forecastStart;

function syncClock() {
  const time = formatClock(state.dayMinutes);
  const day = dayIndex(state.totalMinutes);
  ui.clock.value = time;
  ui.hudTime.textContent = time;
  ui.hudDay.textContent = `Day ${day}`;
  ui.hudTime.closest('button').style.setProperty('--hour-angle', `${state.dayMinutes / 2}deg`);
  ui.dayLabel.textContent = `DAY ${day} · CITY ROUTINES`;
  if (document.activeElement !== ui.adminDay) ui.adminDay.value = day;
  if (document.activeElement !== ui.adminTime) ui.adminTime.value = time;
  const weather = cityWeather(state.totalMinutes, state.weatherOverride);
  const manual = state.weatherOverride ? ' · Manual' : '';
  ui.weatherNow.textContent = `${weather.name} · ${Math.round(weather.temperature)}°C${manual}`;
  if (forecastStart === weather.day) return;
  forecastStart = weather.day;
  ui.forecastDays.replaceChildren(...cityForecast(weather.day).map(entry => {
    const row = document.createElement('li');
    for (const label of [`Day ${entry.day}`, entry.name, `${entry.low}° / ${entry.high}°`]) {
      const part = document.createElement('span');
      part.textContent = label;
      row.append(part);
    }
    return row;
  }));
}

function setCityClock(day, minutes) {
  state.dayMinutes = minutes;
  state.totalMinutes = (day - 1) * DAY_MINUTES + minutes;
  ui.adminDay.value = day;
  ui.adminTime.value = formatClock(minutes);
  state.resetCrowd = true;
  state.resetEconomy = false;
  syncClock();
}

for (const name of cityWeatherOptions) ui.weatherOverride.add(new Option(name, name));
ui.weatherOverride.addEventListener('change', () => {
  state.weatherOverride = ui.weatherOverride.value;
  syncClock();
});
ui.adminDay.addEventListener('change', () => {
  const day = ui.adminDay.valueAsNumber;
  if (Number.isSafeInteger(day) && day >= 1 && Number.isSafeInteger(day * DAY_MINUTES)) {
    setCityClock(day, state.dayMinutes);
  } else {
    ui.adminDay.value = dayIndex(state.totalMinutes);
  }
});
ui.adminTime.addEventListener('change', () => {
  const minutes = ui.adminTime.valueAsNumber / 60_000;
  if (Number.isFinite(minutes)) setCityClock(dayIndex(state.totalMinutes), minutes);
  else ui.adminTime.value = formatClock(state.dayMinutes);
});
ui.adminFloors.addEventListener('change', () => {
  const floors = clamp(Math.round(ui.adminFloors.valueAsNumber) || state.openFloors, 1, floorCount);
  ui.adminFloors.value = floors;
  if (floors === state.openFloors) return;
  const previous = state.openFloors;
  state.openFloors = floors;
  preparePlots(city, state.openFloors);
  if (floors > previous) generateFloorLots(city, previous, floors);
  rebuildCity({ refillCrowd: true });
  syncGrowth();
});
for (const button of ui.timePresets.querySelectorAll('button[data-minute]')) {
  button.addEventListener('click', () => setCityClock(dayIndex(state.totalMinutes), Number(button.dataset.minute)));
}

const weatherCanvas = ui.weatherEffects.getContext('2d');
const flakes = Array.from({ length: 275 }, (_, index) => {
  const fraction = value => value - Math.floor(value);
  return [fraction(index * 0.618034 + 0.31), fraction(index * 0.754878 + 0.48), fraction(index * 0.414214 + 0.15)];
});
let precipitationVisible = false;

function drawWeather(weather, time, width, height) {
  if (!weatherCanvas) return;
  if (precipitationVisible) weatherCanvas.clearRect(0, 0, width, height);
  precipitationVisible = weather.rain > 0.01 || weather.snow > 0.01;
  if (!precipitationVisible) return;
  const wrap = value => value - Math.floor(value);
  const scale = height / 720;
  if (weather.rain > 0.01) {
    weatherCanvas.beginPath();
    weatherCanvas.lineWidth = scale * (0.7 + 0.65 * weather.rain);
    weatherCanvas.strokeStyle = `rgba(177, 212, 237, ${0.18 + weather.rain * 0.22})`;
    const count = Math.round(flakes.length * weather.rain);
    for (let index = 0; index < count; index++) {
      const [u, v, depth] = flakes[index];
      const x = wrap(u - time * (0.14 + weather.rain * 0.12) * (0.6 + depth)) * width;
      const y = wrap(v + time * (0.94 + weather.rain * 0.66) * (0.6 + depth)) * height;
      const streak = scale * (7 + weather.rain * 23) * (0.5 + depth);
      weatherCanvas.moveTo(x, y);
      weatherCanvas.lineTo(x - streak * 0.27, y + streak);
    }
    weatherCanvas.stroke();
  }
  if (weather.snow > 0.01) {
    weatherCanvas.fillStyle = `rgba(232, 245, 255, ${0.34 + weather.snow * 0.45})`;
    weatherCanvas.beginPath();
    for (let index = 0; index < Math.round(flakes.length * weather.snow); index++) {
      const [u, v, depth] = flakes[index];
      const x = wrap(u + time * 0.018 + Math.sin(time * (0.7 + depth) + index) * 0.018) * width;
      const y = wrap(v + time * (0.065 + depth * 0.09)) * height;
      const radius = scale * (0.7 + depth * 1.7);
      weatherCanvas.moveTo(x + radius, y);
      weatherCanvas.arc(x, y, radius, 0, Math.PI * 2);
    }
    weatherCanvas.fill();
  }
}

function selectFloor(floor) {
  if (floor >= state.openFloors) return;
  state.floor = floor;
  camera.focusY = defaultFocusY(floor);
  const district = city.floors[floor]?.district;
  ui.districtFloor.textContent = district ? `FLOOR ${String(floor + 1).padStart(2, '0')}` : 'CITY OVERVIEW';
  ui.districtName.textContent = district?.name ?? 'The Loom';
  ui.districtPurpose.textContent = district ? `${zoneLabels[district.zone]} zone · ${district.description}`
    : state.openFloors === 1 ? 'One district starter block' : `${state.openFloors} open districts`;
  ui.all.setAttribute('aria-pressed', String(floor < 0));
  for (const button of ui.floors.children) {
    const index = Number(button.dataset.floor);
    const locked = index >= state.openFloors;
    button.disabled = locked;
    button.setAttribute('aria-pressed', String(index === floor));
    button.title = locked ? `Locked · unlock with City Growth` : button.dataset.name;
  }
  state.debugDirty = true;
}

function graphDebugGeometry(floor) {
  const data = [];
  if (floor < 0) return new Float32Array(data);
  const plan = city.floors[floor];
  const y = plan.y + 0.2;
  const push = (x, yy, z, w, h, d, color) => {
    data.push(x, yy, z, floor, w, h, d, 0, color[0], color[1], color[2], 1);
  };
  const colors = {
    corner: [0.95, 0.85, 0.35],
    promenade: [0.95, 0.85, 0.35],
    plaza: [0.4, 0.75, 1.0],
    junction: [0.4, 0.75, 1.0],
    spur: [0.55, 0.8, 0.95],
    queue: [1.0, 0.7, 0.3],
    landing: [1.0, 0.45, 0.2],
    entrance: [0.35, 0.95, 0.55],
  };
  for (const edge of plan.edges) {
    const a = plan.nodes[edge.a];
    const b = plan.nodes[edge.b];
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 0.01;
    push(mx, y + 0.04, mz, Math.abs(dx) > Math.abs(dz) ? len : 0.08, 0.05, Math.abs(dz) >= Math.abs(dx) ? len : 0.08, [0.25, 0.7, 0.95]);
  }
  for (const node of plan.nodes) {
    const tint = colors[node.kind] || [0.9, 0.9, 0.9];
    const size = node.kind === 'entrance' || node.kind === 'landing' ? 0.28 : 0.16;
    push(node.x, y + 0.12, node.z, size, 0.22, size, tint);
  }
  return new Float32Array(data);
}

for (let floor = floorCount - 1; floor >= 0; floor--) {
  const button = document.createElement('button');
  const { name, band } = city.floors[floor].district;
  const number = document.createElement('span');
  number.textContent = String(floor + 1).padStart(2, '0');
  button.append(number, document.createTextNode(name));
  button.style.setProperty('--district-color', `rgb(${band.map(channel => Math.round(channel * 255)).join(' ')})`);
  button.dataset.floor = floor;
  button.dataset.name = name;
  button.title = name;
  button.setAttribute('aria-label', `Floor ${floor + 1}, ${button.title}`);
  button.addEventListener('click', () => selectFloor(floor));
  ui.floors.append(button);
}
selectFloor(-1);

function syncKarma() {
  ui.karmaCash.value = moneyFormat.format(Math.round(state.cash));
  ui.karmaCash.style.color = state.cash < 0 ? '#ff8f7a' : '';
  syncGrowth?.();
  syncPlot?.();
}

let syncGrowth = () => {};
let syncPlot = () => {};
let rebuildCity = () => {};

function flashMoney(delta, clientX, clientY) {
  if (!delta) return;
  const toast = ui.moneyToast;
  const stage = toast.parentElement.getBoundingClientRect();
  toast.textContent = (delta > 0 ? '+' : '') + moneyFormat.format(delta);
  toast.className = 'money-toast show ' + (delta > 0 ? 'gain' : 'loss');
  toast.style.left = clamp(clientX - stage.left, 40, stage.width - 40) + 'px';
  toast.style.top = clamp(clientY - stage.top, 40, stage.height - 40) + 'px';
  clearTimeout(flashMoney.timer);
  flashMoney.timer = setTimeout(() => { toast.className = 'money-toast'; }, 700);
}

function applyBounty(delta, clientX, clientY) {
  state.cash += delta;
  syncKarma();
  flashMoney(delta, clientX, clientY);
}
syncKarma();
ui.all.addEventListener('click', () => selectFloor(-1));
ui.debugGraph.addEventListener('click', () => {
  state.debugGraph = !state.debugGraph;
  ui.debugGraph.setAttribute('aria-pressed', String(state.debugGraph));
  state.debugDirty = true;
});

function updateControls() {
  const speed = Number(ui.speed.value);
  ui.speedOut.value = (Number.isInteger(speed) ? speed.toFixed(1) : String(speed)) + '×';
  ui.pause.textContent = state.paused ? '▶  Resume' : 'Ⅱ  Pause';
}
function syncPopulation() {
  const employed = population.filter(resident => resident.workVenue != null).length;
  ui.population.value = format.format(population.length);
  ui.populationDetails.textContent = `${format.format(employed)} EMPLOYED · ${format.format(new Set(population.map(resident => resident.homeVenue)).size)} OCCUPIED HOMES`;
}
ui.residentClose.addEventListener('click', () => { ui.residentCard.hidden = true; });
ui.speed.addEventListener('input', updateControls);
ui.pause.addEventListener('click', () => {
  state.paused = !state.paused;
  updateControls();
});
ui.reset.addEventListener('click', () => {
  state.time = 0;
  state.seed = layoutSeed;
  state.paused = false;
  state.dayMinutes = initialMinutes;
  state.totalMinutes = initialMinutes;
  state.weatherOverride = '';
  state.openFloors = 1;
  state.posters = false;
  state.hasElevators = false;
  state.selectedLot = null;
  state.resetCrowd = true;
  state.resetEconomy = true;
  ui.adminFloors.value = 1;
  ui.speed.value = ui.speed.defaultValue;
  ui.weatherOverride.value = '';
  selectFloor(-1);
  Object.assign(camera, initialCamera);
  camera.focusY = defaultFocusY(-1);
  for (const floor of city.floors) for (const lot of floor.lots) {
    delete lot.built;
    delete lot.tier;
    delete lot.wrecked;
    delete lot.demolished;
    delete lot.parkOwner;
    delete lot.dogPark;
  }
  preparePlots(city, state.openFloors);
  population = buildPopulation(city, maxAgents, state.seed, state.openFloors, crowdOptions());
  rebuildCity();
  syncPlot();
  updateControls();
  syncClock();
});
updateControls();
syncPopulation();
syncClock();

function zoom(factor, clientX, clientY) {
  const before = camera.zoom;
  const next = clamp(before * factor, 0.5, 3.8);
  const applied = next / before;
  if (applied === 1) return;
  camera.zoom = next;
  if (clientX == null || clientY == null || !viewAim.scale) return;
  const rect = ui.view.getBoundingClientRect();
  const ny = 1 - 2 * ((clientY - rect.top) / Math.max(rect.height, 1));
  const cp = Math.max(0.08, Math.cos(viewAim.pitch));
  const worldY = viewAim.centerY + ny / (viewAim.scale * cp);
  camera.focusY = clamp(worldY - (worldY - viewAim.centerY) / applied, -floorHeight, floorCount * floorHeight);
  zoomSnap = camera.focusY;
}
function orbit(dx, dy) {
  camera.yaw += dx * 0.008;
  camera.tilt = clamp(camera.tilt + dy * 0.007, 0.08, 1.35);
}
ui.zoomIn.addEventListener('click', () => zoom(1.18));
ui.zoomOut.addEventListener('click', () => zoom(1 / 1.18));
ui.home.addEventListener('click', () => {
  Object.assign(camera, initialCamera);
  camera.focusY = defaultFocusY(state.floor);
});
ui.view.addEventListener('wheel', event => {
  event.preventDefault();
  zoom(Math.exp(-clamp(event.deltaY, -180, 180) * 0.0012), event.clientX, event.clientY);
}, { passive: false });
let drag;
let shootAt = () => {};
let pickAt = () => {};
let useRescueTool = () => {};
const scope = { enabled: true, pointer: null, flash: -Infinity, shot: -Infinity };
const toolsBySlot = ['hand', 'gun', 'net', 'water'];
function cycleTool(direction) {
  const index = toolsBySlot.indexOf(state.tool);
  setTool(toolsBySlot[(index + direction + toolsBySlot.length) % toolsBySlot.length]);
}
ui.prevTool.addEventListener('click', () => cycleTool(-1));
ui.nextTool.addEventListener('click', () => cycleTool(1));
function setTool(tool) {
  state.tool = tool;
  ui.toolHand.setAttribute('aria-pressed', String(tool === 'hand'));
  ui.toolWeapon.setAttribute('aria-pressed', String(tool === 'gun'));
  ui.toolNet.setAttribute('aria-pressed', String(tool === 'net'));
  ui.toolWater.setAttribute('aria-pressed', String(tool === 'water'));
  ui.view.classList.toggle('tool-gun', tool === 'gun');
  if (tool !== 'gun') ui.view.classList.remove('scoped');
}
ui.toolHand.addEventListener('click', () => setTool('hand'));
ui.toolWeapon.addEventListener('click', () => setTool('gun'));
ui.toolNet.addEventListener('click', () => setTool('net'));
ui.toolWater.addEventListener('click', () => setTool('water'));
setTool('hand');
ui.scope.addEventListener("click", () => {
  scope.enabled = !scope.enabled;
  ui.scope.setAttribute("aria-pressed", String(scope.enabled));
  if (!scope.enabled) ui.view.classList.remove("scoped");
});
ui.view.addEventListener("pointerleave", () => {
  scope.pointer = null;
  ui.view.classList.remove("scoped");
});
ui.view.addEventListener('contextmenu', event => event.preventDefault());
ui.view.addEventListener('pointerdown', event => {
  if (drag) return;
  if (event.button === 2) {
    drag = event;
    ui.view.classList.add('orbiting');
    ui.view.setPointerCapture(event.pointerId);
    return;
  }
  if (event.button === 0) {
    if (state.tool === 'hand') pickAt(event);
    else if (state.tool === 'gun') shootAt(event);
    else useRescueTool(event);
  }
});
ui.view.addEventListener('pointermove', event => {
  scope.pointer = event.pointerType !== 'touch' ? { x: event.clientX, y: event.clientY } : null;
  if (drag?.pointerId !== event.pointerId) return;
  orbit(event.clientX - drag.clientX, event.clientY - drag.clientY);
  drag = event;
});
function endOrbit(event) {
  if (drag?.pointerId !== event.pointerId) return;
  drag = undefined;
  ui.view.classList.remove('orbiting');
}
ui.view.addEventListener('pointerup', endOrbit);
ui.view.addEventListener('pointercancel', endOrbit);
ui.view.addEventListener('lostpointercapture', endOrbit);
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest?.('input, select, textarea, [contenteditable], dialog, [popover]:popover-open')) return;
  const slot = '1234'.indexOf(event.key);
  if (event.key.length === 1 && slot >= 0) setTool(toolsBySlot[slot]);
  else if (event.key.toLowerCase() === 'q') cycleTool(-1);
  else if (event.key.toLowerCase() === 'e') cycleTool(1);
  else return;
  event.preventDefault();
});
ui.view.addEventListener('keydown', event => {
  switch (event.key) {
    case 'ArrowLeft': orbit(-15, 0); break;
    case 'ArrowRight': orbit(15, 0); break;
    case 'ArrowUp': orbit(0, -12); break;
    case 'ArrowDown': orbit(0, 12); break;
    case '+': case '=': zoom(1.18); break;
    case '-': zoom(1 / 1.18); break;
    case 'Home':
      Object.assign(camera, initialCamera);
      camera.focusY = defaultFocusY(state.floor);
      break;
    default: return;
  }
  event.preventDefault();
});

function fail(message, error) {
  if (error) console.error(error);
  ui.status.classList.remove('live');
  ui.status.querySelector('span').textContent = 'WebGPU unavailable';
  ui.error.hidden = false;
  ui.error.textContent = message;
  ui.fps.textContent = '— FPS';
  for (const control of document.querySelectorAll('input, button, select')) {
    if (!control.hasAttribute('popovertarget')) control.disabled = true;
  }
}

async function start() {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) {
    fail('This device could not start WebGPU. Open the app over localhost or HTTPS in a WebGPU-enabled browser with hardware acceleration.');
    return;
  }
  const device = await adapter.requestDevice();
  let running = true;
  device.lost.then(info => {
    running = false;
    fail('The graphics device disconnected. Reload to restart the simulation.', info.message);
  });
  device.addEventListener('uncapturederror', event => {
    running = false;
    fail('The graphics device could not render the scene. Reload to restart.', event.error);
  });

  const context = ui.view.getContext('webgpu');
  const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format: canvasFormat, alphaMode: 'premultiplied' });
  const uniform = device.createBuffer({ label: "Scene uniform", size: 112, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const crowd = device.createBuffer({
    label: "Crowd agents",
    size: maxAgents * AGENT_STRIDE_BYTES,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
  });
  const crowdReadback = device.createBuffer({
    size: maxAgents * AGENT_STRIDE_BYTES,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const residentReadback = device.createBuffer({
    size: maxAgents * AGENT_STRIDE_BYTES,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  let readingResident = false;
  let shooting = false;
  const aim = { scale: 1, aspect: 1, centerY: 0, pitch: 0.29, count: 0, width: 1, height: 1, yaw: camera.yaw };
  const scheduleBuffer = device.createBuffer({ size: maxAgents * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const nodeBuffer = device.createBuffer({ size: nodeData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const hopBuffer = device.createBuffer({ size: routes.packed.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(nodeBuffer, 0, nodeData);
  device.queue.writeBuffer(hopBuffer, 0, routes.packed);
  const seatCount = elevatorCapacity * elevators.length;
  const salesOffset = 4 + seatCount + arrivalSlots;
  const lotsById = city.floors.flatMap(floor => floor.lots);
  const lotsByVenue = [];
  const lotsByKey = new Map(lotsById.map(lot => [lot.id, lot]));
  const venuesById = new Map(city.floors.flatMap(floor => floor.venues).map(venue => [venue.id, venue]));
  for (const venue of venuesById.values()) {
    lotsByVenue[venue.id] = lotsByKey.get(venue.lotId);
  }
  const transportWords = salesOffset + lotsByVenue.length;
  const lastSales = new Uint32Array(lotsByVenue.length);
  const ledgers = new Map();
  let fire = null;
  let nextFire = 28;
  let nextEscape = 13;
  let loosePet = null;
  let eventNote = '';
  let eventNoteUntil = 0;
  const petSlots = 28;
  const petReadback = device.createBuffer({
    size: petSlots * 48, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const eventMesh = device.createBuffer({ size: 48 * (4096 + Math.ceil(lotsById.length / 4) * 352),
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  let dogParks = [];
  const parkCounts = new Uint8Array(floorCount);
  let petSnapshots = [];
  let activePets = [];
  let petEffects = [];
  let readingPets = false;
  let lastPetRead = -1000;
  let rescueCooldown = -1;
  let eventSerial = 0;
  const recentlyRescued = new Map();
  const addRescueEffect = effect => {
    if (petEffects.length >= 6) petEffects.shift();
    petEffects.push(effect);
  };
  const ledgerFor = lot => {
    const previous = ledgers.get(lot.id);
    if (previous?.kind === lot.kind) return previous;
    const ledger = createShopLedger(lot.kind);
    ledgers.set(lot.id, ledger);
    return ledger;
  };
  const transportSize = transportWords * Uint32Array.BYTES_PER_ELEMENT;
  const cars = device.createBuffer({ label: "Elevator state", size: 16 * elevators.length, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const transport = device.createBuffer({ label: "Elevator seats and counters", size: transportSize, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
  const transportReadback = device.createBuffer({ size: transportSize, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const karmaSize = floorCount * Int32Array.BYTES_PER_ELEMENT;
  const karmaBuffer = device.createBuffer({ label: "Floor karma", size: karmaSize, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
  const karmaReadback = device.createBuffer({ size: karmaSize, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  let readingTransport = false;
  let lastTransportRead = -1000;
  let latestFloor = 0;
  ui.latestArrival.addEventListener("click", () => {
    if (latestFloor) selectFloor(latestFloor - 1);
  });
  const incidentData = new Float32Array(4 * 8);
  const incidentBuffer = device.createBuffer({ size: incidentData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  let nextIncident = 0;
  let medicalSerial = 0;
  const treatment = new Map();
  let recoveries = 0;
  let fatalities = 0;
  const hospital = city.floors[0].venues.find(venue => venue.kind === 'hospital');
  const hospitalNode = city.floors[hospital.floor].nodes[hospital.nodeId];
  const syncMedical = () => {
    ui.medicalStats.value = `${treatment.size} awaiting care · ${recoveries} recovered · ${fatalities} lost`;
  };
  function signalIncident(x, z, floor, hitResident) {
    const slot = nextIncident % 4;
    nextIncident++;
    incidentData.set([x, z, floor, state.time, nextIncident, hitResident ? 12.4 : 9.6, 0, 0], slot * 8);
    device.queue.writeBuffer(incidentBuffer, 0, incidentData);
  }
  let crowdGeneration = 0;
  function uploadCrowd({ resetEconomy = false } = {}) {
    crowdGeneration++;
    ui.residentCard.hidden = true;
    syncPopulation();
    incidentData.fill(0);
    nextIncident = 0;
    latestFloor = 0;
    ui.latestArrival.textContent = "Waiting for an arrival";
    ui.latestArrival.disabled = true;
    device.queue.writeBuffer(incidentBuffer, 0, incidentData);
    device.queue.writeBuffer(transport, 0, new Uint32Array(transportWords));
    lastSales.fill(0);
    petSnapshots = [];
    if (resetEconomy) {
      ledgers.clear();
      fire = null;
      loosePet = null;
      nextFire = 28;
      nextEscape = 13;
      eventNote = '';
      eventNoteUntil = 0;
      petEffects = [];
      activePets = [];
      eventSerial = 0;
      rescueCooldown = -1;
      recentlyRescued.clear();
      treatment.clear();
      medicalSerial = 0;
      recoveries = 0;
      fatalities = 0;
      syncMedical();
      floorCash.fill(0);
      floorCashLast.fill(0);
      state.cash = 2500;
      device.queue.writeBuffer(karmaBuffer, 0, floorCash);
      syncKarma();
    }
    if (population.length) {
      device.queue.writeBuffer(crowd, 0, packAgents(population, city, state.dayMinutes));
      device.queue.writeBuffer(scheduleBuffer, 0, packSchedules(population, city));
    }
  }
  uploadCrowd({ resetEconomy: true });

  function settleTreatment() {
    for (const [key, entry] of treatment) {
      if (entry.due > state.time) continue;
      treatment.delete(key);
      if (entry.recovered) {
        recoveries++;
        if (entry.generation === crowdGeneration) {
          const resident = entry.resident;
          resident[0] = hospitalNode.x;
          resident[1] = hospital.floor * floorHeight;
          resident[2] = hospitalNode.z;
          resident.set([1, 0, hospital.nodeId, hospital.nodeId, 0, 1], 6);
          resident.set([hospital.floor, 0, hospital.floor, -1, nextIncident, 0, state.time + 4.5, 3], 16);
          resident.set([0, 0, 0], 24);
          device.queue.writeBuffer(crowd, entry.id * AGENT_STRIDE_BYTES, resident);
        }
      } else {
        fatalities++;
        state.cash += civilianLossFine;
        syncKarma();
        flashMoney(civilianLossFine, entry.clientX, entry.clientY);
      }
      syncMedical();
    }
  }

  const solid = [];
  const glass = [];
  const makeInstances = values => {
    const data = new Float32Array(values);
    const buffer = device.createBuffer({ size: Math.max(data.byteLength, 48), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    if (data.byteLength) device.queue.writeBuffer(buffer, 0, data);
    return { buffer, count: data.length / 12 };
  };
  const tower = { buffer: null, count: 0 };
  const shafts = { buffer: null, count: 0 };
  let carStates = elevators.map((_, index) => elevatorState(0, index, state.openFloors));
  let carMesh = elevatorGeometry(carStates, state.openFloors, state.hasElevators);
  const surfaceMeshes = [{ mesh: new Float32Array(0) }, { mesh: new Float32Array(0), glass: true }];

  function paintTower() {
    dogParks = lotsById.filter(lot => lot.floor < state.openFloors && lot.dogPark).map(lot => lot.dogPark);
    parkCounts.fill(0);
    for (const park of dogParks) parkCounts[park.floor]++;
    solid.length = 0;
    glass.length = 0;
    const cityMesh = towerGeometry(city, { includeSkyline: false,
      openFloors: state.openFloors,
      posters: state.posters,
      elevators: state.hasElevators,
      selectedLot: state.selectedLot,
    });
    for (let i = 0; i < cityMesh.length; i += 12) {
      const material = cityMesh[i + 7];
      const instances = material === 3 || material === bakerySmoke ? glass : solid;
      instances.push(...cityMesh.subarray(i, i + 12));
    }
    tower.buffer?.destroy();
    shafts.buffer?.destroy();
    Object.assign(tower, makeInstances(solid));
    Object.assign(shafts, makeInstances(glass));
    surfaceMeshes[0].mesh = new Float32Array(solid);
    surfaceMeshes[1].mesh = new Float32Array(glass);
    carMesh = elevatorGeometry(carStates, state.openFloors, state.hasElevators);
    cabFrames.buffer?.destroy();
    cabGlass.buffer?.destroy();
    Object.assign(cabFrames, makeInstances(carMesh.solid));
    Object.assign(cabGlass, makeInstances(carMesh.glass));
  }

  rebuildCity = ({ refillCrowd = false } = {}) => {
    if (refillCrowd) {
      population = buildPopulation(city, maxAgents, state.seed, state.openFloors, crowdOptions());
      uploadCrowd();
    }
    paintTower();
    if (state.floor >= state.openFloors) selectFloor(-1);
    else selectFloor(state.floor);
    camera.focusY = defaultFocusY(state.floor);
    state.debugDirty = true;
    syncPlot();
  };

  function unlockElevators() {
    state.hasElevators = true;
    rebuildCity({ refillCrowd: true });
  }

  function openPlotModal(lot) {
    ui.residentCard.hidden = true;
    state.selectedLot = lot;
    ui.plotBuildMenu.open = lot.built === false;
    ui.plotDeletePrompt.hidden = true;
    ui.plotZone.value = lot.built === false ? city.floors[lot.floor].district.zone : buildingZones(lot)[0];
    paintTower();
    syncPlot();
    if (typeof ui.plotModal.showModal === 'function') ui.plotModal.showModal();
    else ui.plotModal.setAttribute('open', '');
  }

  let productPanelKey = '';
  function syncProducts(lot) {
    const menu = lot && lot.built !== false && !lot.wrecked && lot.parkOwner == null ? productMenu(lot) : [];
    ui.plotProducts.hidden = !menu.length;
    if (!menu.length) {
      productPanelKey = '';
      ui.plotProducts.replaceChildren();
      return;
    }
    const ledger = ledgerFor(lot);
    const day = dayIndex(state.totalMinutes);
    const key = `${lot.id}:${lot.kind}:${[...ledger.unlocked].join(',')}`;
    if (key !== productPanelKey) {
      productPanelKey = key;
      const heading = document.createElement('h3');
      heading.textContent = 'Products and sales';
      const table = document.createElement('table');
      const header = table.createTHead().insertRow();
      for (const title of ['Item', 'Price', 'Today', '7 days', 'Stock']) {
        const cell = document.createElement('th');
        cell.scope = 'col';
        cell.textContent = title;
        header.append(cell);
      }
      const body = table.createTBody();
      for (const [index, [name, price, cost]] of menu.entries()) {
        const row = body.insertRow();
        row.insertCell().textContent = name;
        row.insertCell().textContent = moneyFormat.format(price);
        row.insertCell();
        row.insertCell();
        const stock = row.insertCell();
        if (ledger.unlocked.has(index)) {
          stock.textContent = 'Stocked';
        } else {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = `Unlock ${moneyFormat.format(cost)}`;
          button.setAttribute('aria-label', `Unlock ${name} for ${moneyFormat.format(cost)}`);
          button.addEventListener('click', () => {
            if (state.selectedLot !== lot || lot.built === false || fire?.lot === lot ||
                ledger.unlocked.has(index) || state.cash < cost) return;
            state.cash -= cost;
            ledger.unlocked.add(index);
            syncKarma();
          });
          stock.append(button);
        }
      }
      ui.plotProducts.replaceChildren(heading, table);
    }
    for (const [index, row] of [...ui.plotProducts.querySelector('tbody').rows].entries()) {
      const { today, week } = productStats(ledger, day, index);
      row.cells[2].textContent = format.format(today);
      row.cells[3].textContent = format.format(week);
      const button = row.querySelector('button');
      if (button) button.disabled = state.cash < menu[index][2] || fire?.lot === lot;
    }
  }

  const catalogByKind = new Map(plotCatalog.map(choice => [choice.kind, choice]));
  function plotName(lot) {
    if (lot.dogPark) return 'Dog park';
    const name = catalogByKind.get(lot.kind)?.label ?? lot.kind.replace(/([A-Z])/g, ' $1');
    return name[0].toUpperCase() + name.slice(1);
  }

  function syncOccupancy(levels, residents, jobs, staff) {
    const vacancies = levels.reduce((sum, capacity) => sum + capacity, 0) - residents.length;
    ui.plotOccupancy.hidden = !levels.length && !jobs;
    if (ui.plotOccupancy.hidden) return;
    const heading = document.createElement('h3');
    heading.textContent = levels.length ? `Residents · ${vacancies} available` : `Staff · ${jobs - staff.length} openings`;
    const sections = (levels.length ? levels : [jobs]).map((capacity, index) => {
      const people = levels.length ? residents.filter(resident => resident.dwellingFloor === index + 1) : staff;
      const section = document.createElement('section');
      const title = document.createElement('h4');
      const count = document.createElement('span');
      count.textContent = `${people.length}/${capacity} occupied${levels.length ? ` · ${capacity - people.length} available` : ''}`;
      title.append(levels.length ? `Floor ${index + 1}` : 'Jobs', count);
      section.append(title);
      if (people.length) {
        const list = document.createElement('ul');
        for (const resident of people) {
          const row = document.createElement('li');
          const type = document.createElement('span');
          type.textContent = lifestyleNames[resident.lifestyle];
          row.append(`Resident ${resident.id + 1}`, type);
          list.append(row);
        }
        section.append(list);
      }
      return section;
    });
    ui.plotOccupancy.replaceChildren(heading, ...sections);
  }

  ui.plotZone.replaceChildren(...Object.entries(zoneLabels).map(([zone, label]) => new Option(label, zone)));
  ui.plotZone.addEventListener('change', () => syncPlot());
  syncPlot = () => {
    const lot = state.selectedLot;
    const floor = state.floor >= 0 ? state.floor : lot?.floor ?? 0;
    ui.dogWalkRate.value = `F${floor + 1} dog walkers · ${Math.round(dogWalkingRate(parkCounts[floor]) * 100)}% · ${parkCounts[floor]} ${parkCounts[floor] === 1 ? 'park' : 'parks'}`;
    syncProducts(lot);
    ui.clearWreckage.hidden = !lot?.wrecked;
    if (!lot) {
      ui.plotLabel.value = 'Hand-click a lot';
      ui.plotUpgrade.disabled = true;
      ui.plotElevator.disabled = true;
      return;
    }
    const park = lot.dogPark;
    const vacant = lot.built === false && !park;
    const sportsGround = sportsKinds.includes(lot.kind);
    const burning = fire?.lot === lot;
    const label = plotName(lot);
    const zones = buildingZones(lot).map(zone => zoneLabels[zone]).join(' / ');
    const status = park ? 'Dog park · 2 × 2 plots'
      : sportsGround ? `${label}${lot.publicGround ? ' · 2 × 2 plots' : ''}`
      : lot.wrecked ? 'fire-damaged wreckage' : burning ? `${label} · on fire`
      : vacant ? 'vacant pad' : `${label} · tier ${lot.tier || 1}`;
    ui.plotLabel.value = `F${lot.floor + 1} · ${status}`;
    ui.plotModalTitle.textContent = lot.wrecked ? `${label} wreckage` : vacant ? 'Vacant plot' : label;
    const zoning = vacant ? zoneLabels[city.floors[lot.floor].district.zone] : zones;
    const venue = city.floors[lot.floor].venues.find(entry => entry.lotId === lot.id);
    const levels = dwellingFloors(lot);
    const jobs = venue ? workplaceCapacity(lot, venue) : 0;
    const residents = levels.length ? population.filter(agent => agent.homeVenue === venue?.id) : [];
    const staff = jobs ? population.filter(agent => agent.workVenue === venue.id) : [];
    syncOccupancy(levels, residents, jobs, staff);
    ui.plotModalLocation.textContent = `CITY FLOOR ${lot.floor + 1} · ${zoning}`;
    const condition = burning ? 'On fire · ' : vacant || park || sportsGround ? '' : `Tier ${lot.tier || 1} · `;
    ui.plotModalStatus.textContent = `${condition}Karma ${moneyFormat.format(state.cash)}`;
    ui.plotDelete.hidden = !canDemolish(lot) || !ui.plotDeletePrompt.hidden;
    if (!ui.plotDeletePrompt.hidden && canDemolish(lot)) {
      const effects = residents.length ? ` This removes housing for ${residents.length} ${residents.length === 1 ? 'resident' : 'residents'}.`
        : staff.length ? ` This removes ${staff.length} filled ${staff.length === 1 ? 'job' : 'jobs'}.` : '';
      ui.plotDeleteMessage.textContent = `Delete ${label} and leave a vacant plot?${effects}`;
    }
    ui.plotUpgrade.disabled = Boolean(park) || sportsGround || vacant || burning || (lot.tier || 1) >= 3 || state.cash < PLOT_UPGRADE_COST;
    ui.plotUpgrade.textContent = (lot.tier || 1) >= 3 ? 'Max tier' : `Upgrade +1 ${moneyFormat.format(PLOT_UPGRADE_COST)}`;
    ui.plotElevator.disabled = state.hasElevators || state.openFloors < 2 || state.cash < ELEVATOR_COST;
    ui.plotElevator.textContent = state.hasElevators
      ? 'Elevators online'
      : state.openFloors < 2
        ? 'Need 2+ floors'
        : `Install elevators ${moneyFormat.format(ELEVATOR_COST)}`;
    ui.plotZoneFilter.hidden = Boolean(lot.publicGround || park);
    ui.plotBuildMenu.hidden = ui.plotZoneFilter.hidden || Boolean(lot.wrecked);
    ui.plotBuildSummary.textContent = vacant ? 'Build on this plot' : 'Replace building';
    const zone = ui.plotZone.value;
    const choices = ui.plotZoneFilter.hidden ? [] : plotCatalog.filter(choice => buildingZones(choice).includes(zone));
    const lastHome = !vacant && lot.use === 'housing' && !city.floors[lot.floor].lots.some(other =>
      other !== lot && other.use === 'housing' && other.built !== false && other.parkOwner == null);
    ui.plotChoices.replaceChildren(...choices.map(choice => {
      const converting = !vacant && lot.kind === choice.kind;
      const cost = vacant ? choice.cost : Math.round(choice.cost * 0.75);
      const button = document.createElement('button');
      button.type = 'button';
      const removesLastHome = lastHome && choice.use !== 'housing';
      button.disabled = converting || burning || lot.wrecked || state.cash < cost || removesLastHome;
      button.innerHTML = `<strong>${choice.label}</strong><span>${choice.blurb}</span><span class="price">${converting ? 'Current' : removesLastHome ? 'Last residence on this floor' : moneyFormat.format(cost)}</span>`;
      button.addEventListener('click', () => {
        if (converting || fire?.lot === lot || lot.wrecked || state.cash < cost || removesLastHome) return;
        if (!applyPlotBuilding(city, lot, choice)) return;
        state.cash -= cost;
        ledgers.delete(lot.id);
        ui.plotBuildMenu.open = false;
        ui.plotDeletePrompt.hidden = true;
        rebuildCity({ refillCrowd: true });
        syncKarma();
      });
      return button;
    }));
    if (!sportsGround && !park && zone === 'leisure') {
      const floorPlan = city.floors[lot.floor];
      const site = dogParkSite(floorPlan, lot);
      const available = site && !site.parcels.some(parcel => fire?.lot === parcel);
      const button = document.createElement('button');
      button.type = 'button';
      button.disabled = !available || state.cash < dogParkCost;
      button.innerHTML = `<strong>Dog park</strong><span>2 × 2 plots · +${Math.round(dogParkBoost * 100)} points to dog walkers</span>
        <span class="price">${!available ? 'Needs an eligible 2 × 2 block' : `${moneyFormat.format(dogParkCost)}${site.replaced ? ` · replaces ${site.replaced} occupied plots` : ''}`}</span>`;
      button.addEventListener('click', () => {
        const current = dogParkSite(floorPlan, lot);
        if (!current || current.parcels.some(parcel => fire?.lot === parcel) || state.cash < dogParkCost) return;
        if (!buildDogPark(floorPlan, lot)) return;
        state.cash -= dogParkCost;
        rebuildCity({ refillCrowd: true });
        syncKarma();
      });
      ui.plotChoices.prepend(button);
    }
  };

  ui.plotDelete.addEventListener('click', () => {
    if (!canDemolish(state.selectedLot)) return;
    ui.plotDeletePrompt.hidden = false;
    syncPlot();
    ui.plotCancelDelete.focus();
  });
  ui.plotCancelDelete.addEventListener('click', () => {
    ui.plotDeletePrompt.hidden = true;
    syncPlot();
    ui.plotDelete.focus();
  });
  ui.plotConfirmDelete.addEventListener('click', () => {
    const lot = state.selectedLot;
    if (ui.plotDeletePrompt.hidden || !demolishPlot(lot)) return;
    if (fire?.lot === lot) fire = null;
    ledgers.delete(lot.id);
    ui.plotDeletePrompt.hidden = true;
    ui.plotZone.value = city.floors[lot.floor].district.zone;
    ui.plotBuildMenu.open = true;
    rebuildCity({ refillCrowd: true });
    ui.plotBuildSummary.focus();
  });

  ui.clearWreckage.addEventListener('click', () => {
    const lot = state.selectedLot;
    if (!lot?.wrecked) return;
    delete lot.wrecked;
    lot.demolished = true;
    ui.plotBuildMenu.open = true;
    rebuildCity();
  });
  ui.plotUpgrade.addEventListener('click', () => {
    const lot = state.selectedLot;
    if (!lot || lot.parkOwner != null || sportsKinds.includes(lot.kind) || lot.built === false || fire?.lot === lot ||
        (lot.tier || 1) >= 3 || state.cash < PLOT_UPGRADE_COST) return;
    state.cash -= PLOT_UPGRADE_COST;
    lot.tier = (lot.tier || 1) + 1;
    rebuildCity({ refillCrowd: true });
    syncKarma();
  });
  ui.plotElevator.addEventListener('click', () => {
    if (state.hasElevators || state.openFloors < 2 || state.cash < ELEVATOR_COST) return;
    state.cash -= ELEVATOR_COST;
    unlockElevators();
    syncKarma();
  });
  ui.plotModal.addEventListener('cancel', () => syncPlot());

  syncGrowth = () => {
    ui.adminFloors.value = state.openFloors;
    const floorCost = floorUpgradeCost(state.openFloors);
    const floorMaxed = state.openFloors >= floorCount;
    ui.growthList.replaceChildren(...[
      {
        id: 'ads',
        title: 'Street ads',
        detail: state.posters ? 'Owned · abstract shop posters' : `${moneyFormat.format(ADS_COST)} · city-wide posters`,
        owned: state.posters,
        cost: ADS_COST,
        buy: () => { state.posters = true; rebuildCity(); },
      },
      {
        id: 'floor',
        title: floorMaxed ? 'Tower complete' : `Raise floor ${state.openFloors + 1}`,
        detail: floorMaxed ? 'All 12 districts open' : `${moneyFormat.format(floorCost)} · open vacant lots above`,
        owned: floorMaxed,
        cost: floorCost,
        buy: () => {
          state.openFloors += 1;
          preparePlots(city, state.openFloors);
          rebuildCity({ refillCrowd: true });
        },
      },
      {
        id: 'elevators',
        title: 'Elevators',
        detail: state.hasElevators
          ? 'Owned · vertical transfers live'
          : state.openFloors < 2
            ? 'Unlocks after floor 2'
            : `${moneyFormat.format(ELEVATOR_COST)} · shaft network`,
        owned: state.hasElevators,
        cost: ELEVATOR_COST,
        locked: state.openFloors < 2,
        buy: () => unlockElevators(),
      },
    ].map(upgrade => {
      const button = document.createElement('button');
      const blocked = upgrade.owned || upgrade.locked || state.cash < upgrade.cost;
      button.disabled = blocked;
      button.className = upgrade.owned ? 'owned' : '';
      button.innerHTML = `<strong>${upgrade.title}</strong><span>${upgrade.detail}</span>`;
      button.addEventListener('click', () => {
        if (upgrade.owned || upgrade.locked || state.cash < upgrade.cost) return;
        state.cash -= upgrade.cost;
        upgrade.buy();
        syncKarma();
      });
      return button;
    }));
    syncPlot();
  };
  const cabFrames = { buffer: null, count: 0 };
  const cabGlass = { buffer: null, count: 0 };
  paintTower();
  syncGrowth();
  const marks = [];
  const impactBuffer = device.createBuffer({
    label: "Surface marks",
    size: MARK_LIMIT * IMPACT_STRIDE * Float32Array.BYTES_PER_ELEMENT,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  let cabTime = -1;
  let debugGeometry = new Float32Array(0);
  const debugBuffer = device.createBuffer({
    size: 48 * 4096,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  function refreshDebug() {
    debugGeometry = state.debugGraph ? graphDebugGeometry(state.floor) : new Float32Array(0);
    if (debugGeometry.byteLength) device.queue.writeBuffer(debugBuffer, 0, debugGeometry);
    state.debugDirty = false;
  }
  refreshDebug();

  const structureModule = device.createShaderModule({ label: 'Tower material', code: architecture });
  const crowdModule = device.createShaderModule({ label: 'Crowd motion and drawing', code: agents });
  const buffers = [{
    arrayStride: 48,
    stepMode: 'instance',
    attributes: [0, 1, 2].map(shaderLocation => ({ shaderLocation, offset: shaderLocation * 16, format: 'float32x4' })),
  }];
  const samples = 4;
  function renderPipeline(module, vertexBuffers = [], fragment = 'fragment') {
    const glazed = fragment === 'facadeGlass';
    const blend = glazed ? {
      color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
      alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
    } : undefined;
    return device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'draw', buffers: vertexBuffers },
      fragment: { module, entryPoint: fragment, targets: [{ format: canvasFormat, blend }] },
      primitive: { cullMode: glazed ? 'back' : 'none' },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: !glazed, depthCompare: 'less' },
      multisample: { count: samples },
    });
  }
  const scopeModule = device.createShaderModule({ label: "Scope composite", code: scopeComposite });
  const lensUniform = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
  const impactModule = device.createShaderModule({ label: "Surface impacts", code: impactShader });
  const [compute, structure, people, glazing, stainPipeline, scopePipeline, impactPipeline] = await Promise.all([
    device.createComputePipelineAsync({ layout: 'auto', compute: { module: crowdModule, entryPoint: 'update' } }),
    renderPipeline(structureModule, buffers, 'facadeColor'),
    renderPipeline(crowdModule),
    renderPipeline(structureModule, buffers, 'facadeGlass'),
    device.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module: crowdModule, entryPoint: "stain" },
      fragment: { module: crowdModule, entryPoint: "stainColor", targets: [{
        format: canvasFormat,
        blend: {
          color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
          alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        },
      }] },
      depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "less" },
      multisample: { count: samples },
    }),
    device.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module: scopeModule, entryPoint: "fullscreen" },
      fragment: { module: scopeModule, entryPoint: "composite", targets: [{ format: canvasFormat }] },
    }),
    device.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module: impactModule, entryPoint: "impactMark", buffers },
      fragment: { module: impactModule, entryPoint: "impactColor", targets: [{
        format: canvasFormat,
        blend: {
          color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
          alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        },
      }] },
      depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "less-equal" },
      multisample: { count: samples },
    }),
  ]);
  const computeGroup = device.createBindGroup({
    layout: compute.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniform } },
      { binding: 1, resource: { buffer: crowd } },
      { binding: 3, resource: { buffer: scheduleBuffer } },
      { binding: 4, resource: { buffer: nodeBuffer } },
      { binding: 5, resource: { buffer: hopBuffer } },
      { binding: 6, resource: { buffer: transport } },
      { binding: 7, resource: { buffer: cars } },
      { binding: 9, resource: { buffer: incidentBuffer } },
      { binding: 10, resource: { buffer: karmaBuffer } },
    ],
  });
  const towerGroup = device.createBindGroup({
    layout: structure.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniform } }],
  });
  const glassGroup = device.createBindGroup({
    layout: glazing.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniform } }],
  });
  const peopleGroup = device.createBindGroup({
    layout: people.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniform } },
      { binding: 2, resource: { buffer: crowd } },
      { binding: 4, resource: { buffer: nodeBuffer } },
      { binding: 8, resource: { buffer: transport } },
    ],
  });

  const impactGroup = device.createBindGroup({
    layout: impactPipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniform } }],
  });
  const stainGroup = device.createBindGroup({
    layout: stainPipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniform } }, { binding: 2, resource: { buffer: crowd } }],
  });
  let depth, color, picture, lensGroup;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio, 1.5);
    const width = clamp(Math.round(ui.view.clientWidth * dpr), 1, device.limits.maxTextureDimension2D);
    const height = clamp(Math.round(ui.view.clientHeight * dpr), 1, device.limits.maxTextureDimension2D);
    if (depth && width === ui.view.width && height === ui.view.height) return;
    ui.view.width = width;
    ui.view.height = height;
    ui.weatherEffects.width = width;
    ui.weatherEffects.height = height;
    depth?.destroy();
    color?.destroy();
    picture?.destroy();
    const shared = { size: [width, height], sampleCount: samples, usage: GPUTextureUsage.RENDER_ATTACHMENT };
    depth = device.createTexture({ ...shared, format: 'depth24plus' });
    color = device.createTexture({ ...shared, format: canvasFormat });
    picture = device.createTexture({
      size: [width, height], format: canvasFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    lensGroup = device.createBindGroup({
      layout: scopePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: picture.createView() },
        { binding: 1, resource: sampler },
        { binding: 2, resource: { buffer: lensUniform } },
      ],
    });
  }

  const values = new Float32Array(28);
  let snowDepth = 0;
  let surfaceWater = 0;
  let animationRemaining = 0;
  let previousCollapse = -1;
  let remainingCollapses = [];
  function chooseCollapse() {
    if (!remainingCollapses.length) remainingCollapses = [0, 1, 2];
    const eligible = remainingCollapses.filter(style => style !== previousCollapse);
    const next = eligible[Math.floor(Math.random() * eligible.length)];
    remainingCollapses.splice(remainingCollapses.indexOf(next), 1);
    previousCollapse = next;
    return next;
  }
  let previous = performance.now();
  let statsStart = previous;
  let frames = 0;
  let center = (floorCount - 1) * floorHeight * 0.5;
  let span = 51;
  let floorPitch = 0;
  let clockAccum = 0;
  let lastCount = 0;

  function projectAgent(x, y, z, aim) {
    const sx = Math.sin(aim.yaw);
    const cx = Math.cos(aim.yaw);
    const sp = Math.sin(aim.pitch);
    const cp = Math.cos(aim.pitch);
    const px = x;
    const py = y - aim.centerY;
    const pz = z;
    const across = px * cx - pz * sx;
    const forward = px * sx + pz * cx;
    const up = py * cp - forward * sp;
    const depth = forward * cp + py * sp;
    if (Math.abs(depth) >= 100) return null;
    return {
      x: (across * (aim.scale / aim.aspect) * 0.5 + 0.5) * aim.width,
      y: (-up * aim.scale * 0.5 + 0.5) * aim.height,
      depth,
    };
  }

  function updateCityEvents(step, rain) {
    const time = state.time;
    if (!fire && time >= nextFire) {
      const candidates = lotsById.filter(lot => {
        if (lot.floor >= state.openFloors || lot.built === false || lot.wrecked || lot.parkOwner != null) return false;
        if (productMenu(lot).length) return true;
        return lot.use === 'housing' && city.floors[lot.floor].lots.filter(other =>
          other.use === 'housing' && other.built !== false).length > 1;
      });
      if (candidates.length) {
        fire = beginFire(candidates[(eventSerial++ * 7 + 3) % candidates.length], time);
        syncPlot();
      }
      nextFire = time + 57;
    }
    if (fire && soakFire(fire, rain, step)) {
      eventNote = `Rain put the fire out · ${fire.lot.kind} saved`;
      eventNoteUntil = time + 6;
      fire = null;
      syncPlot();
    }
    if (fire && time >= fire.until) {
      const lot = fire.lot;
      fire = null;
      lot.wrecked = true;
      lot.built = false;
      lot.tier = 0;
      ledgerFor(lot).unlocked = new Set([0]);
      eventNote = `Floor ${lot.floor + 1} · ${lot.kind} lost. Use Hand to clear the wreckage.`;
      eventNoteUntil = time + 8;
      rebuildCity({ refillCrowd: true });
    }
    const pets = [];
    for (const owner of petSnapshots) {
      if ((owner.phase !== 0 && owner.phase !== 7) || owner.id === loosePet?.id ||
          (recentlyRescued.get(owner.id) ?? 0) > time) continue;
      const heading = Math.hypot(owner.dx, owner.dz);
      if (heading < 0.01) continue;
      const dx = owner.dx / heading;
      const dz = owner.dz / heading;
      const travel = clamp(time - owner.time, 0, 0.25) * owner.speed;
      const person = { x: owner.x + dx * travel, y: owner.y, z: owner.z + dz * travel };
      pets.push({ id: owner.id, kind: owner.kind, owner: person, floor: Math.round(owner.y / floorHeight),
        x: person.x - dx * 0.25 - dz * 0.28, y: person.y, z: person.z - dz * 0.25 + dx * 0.28, dx, dz });
    }
    if (loosePet && time >= loosePet.until) {
      eventNote = `The loose ${loosePet.kind} went back to its owner.`;
      eventNoteUntil = time + 5;
      loosePet = null;
    }
    if (!loosePet && time >= nextEscape) {
      const candidates = pets.filter(pet => {
        const floor = city.floors[pet.floor];
        return floor && Math.min(Math.abs(Math.abs(pet.x) - floor.halfX), Math.abs(Math.abs(pet.z) - floor.halfZ)) < 1;
      });
      if (candidates.length) {
        const pet = candidates[(eventSerial++ * 3) % candidates.length];
        const floor = city.floors[pet.floor];
        loosePet = { ...pet, owner: null, loose: true, origin: perimeterDistance(floor, pet.x, pet.z), start: time, until: time + 22 };
        pets.splice(pets.indexOf(pet), 1);
      }
      nextEscape = time + (loosePet ? 34 : 3);
    }
    if (loosePet) {
      const distance = loosePet.origin + (time - loosePet.start) * (loosePet.kind === 'cat' ? 2.2 : 2.6);
      Object.assign(loosePet, perimeterPosition(city.floors[loosePet.floor], distance));
      pets.push(loosePet);
    }
    activePets = pets;
    petEffects = petEffects.filter(effect => time - effect.start < 0.52);
    const messages = [];
    if (fire) messages.push(`Fire · ${fire.lot.kind} F${fire.lot.floor + 1} · Water ${Math.floor(fire.hits)}/${waterHitsToSave} · ${Math.ceil(fire.until - time)}s`);
    if (loosePet) messages.push(`Loose ${loosePet.kind} F${loosePet.floor + 1} · Net · ${Math.ceil(loosePet.until - time)}s`);
    if (eventNoteUntil > time) messages.push(eventNote);
    const status = messages.join('  /  ') || 'No active emergencies';
    if (status !== ui.cityEvents.textContent) ui.cityEvents.textContent = status;
  }

  useRescueTool = event => {
    if (!running || !aim.count || performance.now() < rescueCooldown) return;
    rescueCooldown = performance.now() + 185;
    const rect = ui.view.getBoundingClientRect();
    const x = (event.clientX - rect.left) * aim.width / Math.max(1, rect.width);
    const y = (event.clientY - rect.top) * aim.height / Math.max(1, rect.height);
    const ray = pointerRay(x, y, aim);
    const hit = surfaceAt(ray, [surfaceMeshes[0]], state.floor);
    if (state.tool === 'net' && loosePet && (state.floor < 0 || state.floor === loosePet.floor)) {
      const point = projectAgent(loosePet.x, loosePet.y + 0.16, loosePet.z, aim);
      const reach = 15 * aim.width / Math.max(1, rect.width);
      const lowRailing = hit && hit.floor === loosePet.floor && hit.point[1] - loosePet.y < 0.64;
      const pathClear = point && (!hit || 100 - point.depth < hit.distance + (lowRailing ? 1.95 : 0.6));
      if (pathClear && Math.hypot(x - point.x, y - point.y) <= reach) {
        addRescueEffect({ ...loosePet, y: loosePet.y + 0.14, net: true, start: state.time });
        recentlyRescued.set(loosePet.id, state.time + 5);
        eventNote = `${loosePet.kind === 'cat' ? 'Cat' : 'Dog'} reunited with its owner · ${moneyFormat.format(petReward)} earned`;
        eventNoteUntil = state.time + 6;
        loosePet = null;
        applyBounty(petReward, event.clientX, event.clientY);
      } else if (hit) {
        addRescueEffect({ x: hit.point[0], y: hit.point[1], z: hit.point[2], floor: hit.floor, net: true, start: state.time });
      }
    } else if (state.tool === 'water' && hit) {
      const [hitX, hitY, hitZ] = hit.point;
      addRescueEffect({ x: hitX, y: hitY, z: hitZ, floor: hit.floor, start: state.time });
      if (fire && hit.floor === fire.lot.floor && Math.abs(hitX - fire.lot.x) < fire.lot.width / 2 + 0.30 &&
          Math.abs(hitZ - fire.lot.z) < fire.lot.depth / 2 + 0.30 && sprayFire(fire, state.time)) {
        eventNote = `Fire out · ${fire.lot.kind} saved`;
        eventNoteUntil = state.time + 6;
        fire = null;
        syncPlot();
      }
    }
  };

  const jobTitles = {
    police: 'Police officer', hospital: 'Healthcare worker', clinic: 'Clinic worker',
    office: 'Office worker', bakery: 'Baker', cafe: 'Barista', bar: 'Bartender',
    salon: 'Stylist', restaurant: 'Restaurant worker', pharmacy: 'Pharmacy worker',
  };
  function showResident(resident) {
    const describe = id => {
      const venue = venuesById.get(id);
      if (!venue) return '';
      const name = catalogByKind.get(venue.kind)?.label ?? venue.kind.replace(/([A-Z])/g, ' $1');
      return `${name[0].toUpperCase()}${name.slice(1)} · Floor ${venue.floor + 1}`;
    };
    const employer = venuesById.get(resident.workVenue);
    ui.residentName.textContent = `Resident ${resident.id + 1}`;
    ui.residentType.textContent = lifestyleNames[resident.lifestyle];
    ui.residentJob.textContent = employer
      ? `${jobTitles[employer.kind] ?? 'Staff'} · ${describe(employer.id)}${resident.remote ? ' · Remote' : ''}`
      : 'No job assigned';
    ui.residentHome.textContent = `${describe(resident.homeVenue)} · Home level ${resident.dwellingFloor}`;
    ui.residentDestinationLabel.textContent = resident.lifestyle === 'hermit' ? 'Errands' : 'Usual outing';
    ui.residentDestination.textContent = resident.leisureVenue === resident.homeVenue ? 'Stays home' : describe(resident.leisureVenue);
    ui.residentPets.textContent = resident.petCount > 1 ? `${resident.petCount} cats` : resident.pet ?? 'None';
    ui.residentCard.hidden = false;
  }

  pickAt = async event => {
    if (!running || readingResident) return;
    const view = { ...aim };
    const floorView = state.floor;
    const generation = crowdGeneration;
    const rect = ui.view.getBoundingClientRect();
    const clickX = (event.clientX - rect.left) * (view.width / Math.max(rect.width, 1));
    const clickY = (event.clientY - rect.top) * (view.height / Math.max(rect.height, 1));
    const ray = pointerRay(clickX, clickY, view);
    const surfaces = [...surfaceMeshes,
      { mesh: carMesh.solid }, { mesh: carMesh.glass, glass: true, cabIds: carMesh.cabIds },
    ];
    const front = surfaceAt(ray, surfaces, floorView);
    const pane = front?.glass ? front : null;
    const wall = pane ? surfaceAt(ray, surfaces.filter(surface => !surface.glass), floorView) : front;
    const contact = pane && (!wall || wall.distance - pane.distance > 6) ? pane : wall;
    const count = Math.min(view.count, population.length);
    if (count) {
      readingResident = true;
      const bytes = count * AGENT_STRIDE_BYTES;
      try {
        const encoder = device.createCommandEncoder();
        encoder.copyBufferToBuffer(crowd, 0, residentReadback, 0, bytes);
        device.queue.submit([encoder.finish()]);
        await residentReadback.mapAsync(GPUMapMode.READ, 0, bytes);
        if (generation !== crowdGeneration || state.resetCrowd || floorView !== state.floor || state.tool !== 'hand') return;
        const data = new Float32Array(residentReadback.getMappedRange(0, bytes));
        const radius = 8 * view.width / Math.max(rect.width, 1);
        let best = null;
        for (let id = 0; id < count; id++) {
          const base = id * AGENT_STRIDE_FLOATS;
          const phase = data[base + 11];
          if (phase === PHASE_DEAD || data[base + 23] === 3 ||
              (floorView >= 0 && Math.abs(data[base + 1] / floorHeight - floorView) > 0.5)) continue;
          const cell = data[base + 16] * MAX_NODES_PER_FLOOR + data[base + 8];
          if (phase === 1 && (cell === data[base + 12] || cell === data[base + 13])) continue;
          const feet = projectAgent(data[base], data[base + 1] + 0.06, data[base + 2], view);
          const head = projectAgent(data[base], data[base + 1] + 0.68, data[base + 2], view);
          if (!feet || !head) continue;
          const depth = 100 - Math.max(feet.depth, head.depth);
          if (wall && depth > wall.distance + 0.10) continue;
          const nearestY = clamp(clickY, Math.min(feet.y, head.y), Math.max(feet.y, head.y));
          const distance = Math.hypot(feet.x - clickX, nearestY - clickY);
          if (distance <= radius && (!best || distance < best.distance ||
              (distance === best.distance && depth < best.depth))) best = { id, distance, depth };
        }
        if (best) {
          showResident(population[best.id]);
          return;
        }
      } catch (error) {
        console.warn('Resident inspection failed', error);
      } finally {
        if (residentReadback.mapState === 'mapped') residentReadback.unmap();
        readingResident = false;
      }
    }
    ui.residentCard.hidden = true;
    const hit = contact || wall;
    if (!hit) return;
    const [x, y, z] = hit.point;
    const floor = hit.floor >= 0 ? hit.floor : clamp(Math.floor(y / floorHeight), 0, state.openFloors - 1);
    if (floor >= state.openFloors) return;
    const lot = findLotAt(city, x, z, floor, 0.35);
    if (!lot) return;
    openPlotModal(lot);
  };

  shootAt = async event => {
    if (shooting || !running || !aim.count || state.tool !== 'gun') return;
    shooting = true;
    const shotAim = { ...aim };
    const shotTime = state.time;
    const shotFloor = state.floor;
    try {
      const rect = ui.view.getBoundingClientRect();
      const generation = crowdGeneration;
      const clickX = (event.clientX - rect.left) * (ui.view.width / Math.max(rect.width, 1));
      const clickY = (event.clientY - rect.top) * (ui.view.height / Math.max(rect.height, 1));
      const count = Math.min(shotAim.count, population.length);
      if (!count) return;
      const visible = Math.min(count, state.floor < 0 ? 8500 : 18000);
      const ray = pointerRay(clickX, clickY, shotAim);
      const surfaces = [...surfaceMeshes,
        { mesh: carMesh.solid }, { mesh: carMesh.glass, glass: true, cabIds: carMesh.cabIds },
      ];
      const front = surfaceAt(ray, surfaces, shotFloor);
      const pane = front?.glass ? front : null;
      const wall = pane ? surfaceAt(ray, surfaces.filter(surface => !surface.glass), shotFloor) : front;
      const cabHeight = pane?.cab >= 0 ? carStates[pane.cab].height * floorHeight : 0;
      function markImpact(hit, height = 0) {
        if (marks.length === MARK_LIMIT) marks.shift();
        const [x, y, z] = hit.point;
        marks.push({ ...hit, point: [x, y - height, z] });
        playImpact(hit.glass ? "glass" : "wall");
      }
      const encoder = device.createCommandEncoder();
      encoder.copyBufferToBuffer(crowd, 0, crowdReadback, 0, count * AGENT_STRIDE_BYTES);
      device.queue.submit([encoder.finish()]);
      await crowdReadback.mapAsync(GPUMapMode.READ);
      let best = -1;
      let bestDepth = 200;
      const lensZoom = scope.enabled ? 2.25 : 1;
      let bestScore = Math.max(3, 8 * ui.view.width / rect.width / lensZoom);
      const impactX = Math.sin(shotAim.yaw);
      const impactZ = Math.cos(shotAim.yaw);
      try {
        if (generation !== crowdGeneration || state.resetCrowd) return;
        const data = new Float32Array(crowdReadback.getMappedRange(0, count * AGENT_STRIDE_BYTES));
        for (let id = 0; id < count; id++) {
          const base = id * AGENT_STRIDE_FLOATS;
          const phase = data[base + 11];
          const riding = phase >= 3 && phase <= 5;
          const arriving = phase === 7 || (data[base + 26] > 0 && data[base + 25] > shotTime);
          if (phase === PHASE_DEAD || data[base + 23] === 3 || (!riding && !arriving && id >= visible)) continue;
          const cell = data[base + 16] * MAX_NODES_PER_FLOOR + data[base + 8];
          if (phase === 1 && (cell === data[base + 12] || cell === data[base + 13])) continue;
          if (shotFloor >= 0 && Math.abs(data[base + 1] / floorHeight - shotFloor) > 0.5) continue;
          const node = city.floors[Math.round(data[base + 16])]?.nodes[Math.round(data[base + 8])];
          const seated = phase === 1 && (node?.seat || (node?.sportSpot && !node.sportSpot.player));
          // Chair backs and tabletops sit in front of the body. A real wall is farther than this.
          const foot = projectAgent(data[base], data[base + 1] + (seated ? 0.12 : 0.09), data[base + 2], shotAim);
          const head = projectAgent(data[base], data[base + 1] + (seated ? 0.50 : 0.67), data[base + 2], shotAim);
          if (!foot || !head) continue;
          const depth = 100 - Math.max(foot.depth, head.depth);
          if (wall && depth > wall.distance + (seated ? 1.15 : 0.10)) continue;
          const dy = head.y - foot.y;
          const t = Math.abs(dy) > 0.01 ? clamp((clickY - foot.y) / dy, 0, 1) : 0;
          const score = Math.hypot(foot.x - clickX, foot.y + dy * t - clickY);
          if (score < bestScore) {
            bestScore = score;
            best = id;
            bestDepth = depth;
          }
        }
        if (best >= 0) {
          scope.shot = performance.now();
          playShot();
          const base = best * AGENT_STRIDE_FLOATS;
          const kill = data.slice(base, base + AGENT_STRIDE_FLOATS);
          kill[6] = impactX;
          kill[7] = impactZ;
          kill[10] = 0;
          animationRemaining = 1.7;
          scope.flash = performance.now();
          kill[11] = PHASE_DEAD;
          if (kill[19] >= 0) {
            const cab = elevators[kill[17]];
            kill[0] = clamp(kill[0], cab.x - 0.21, cab.x + 0.21);
            kill[2] = clamp(kill[2], cab.z - 0.21, cab.z + 0.21);
          }
          kill[22] = chooseCollapse();
          kill[23] = 0;
          signalIncident(kill[0], kill[2], clamp(Math.round(kill[1] / floorHeight), 0, floorCount - 1), true);
          const mark = kill[27] > 0.5;
          applyBounty(mark ? MARK_BOUNTY : civilianHitFine, event.clientX, event.clientY);
          if (!mark) {
            const outcome = hospitalCase(best, medicalSerial++, state.time);
            treatment.set(`${generation}:${best}`, {
              ...outcome, id: best, generation, resident: kill.slice(), clientX: event.clientX, clientY: event.clientY,
            });
            syncMedical();
          }
          device.queue.writeBuffer(crowd, best * AGENT_STRIDE_BYTES, kill);
        } else {
          if (wall) markImpact(wall);
          const contact = pane && (!wall || wall.distance - pane.distance > 6) ? pane : wall;
          if (contact) {
            const [x, y, z] = contact.point;
            const floor = contact.floor >= 0 ? contact.floor : clamp(Math.floor(y / floorHeight), 0, floorCount - 1);
            signalIncident(x, z, floor, false);
          }
        }
      } finally {
        crowdReadback.unmap();
      }
    } catch (error) {
      console.warn('Shoot failed', error);
    } finally {
      shooting = false;
    }
  };

  function frame(now) {
    if (!running) return;
    if (state.debugDirty) refreshDebug();
    if (state.resetCrowd) {
      uploadCrowd({ resetEconomy: state.resetEconomy !== false });
      marks.length = 0;
      animationRemaining = 0;
      remainingCollapses = [];
      previousCollapse = -1;
      lastCount = 0;
      snowDepth = 0;
      surfaceWater = 0;
      state.resetCrowd = false;
      state.resetEconomy = false;
    }
    resize();
    const dt = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    const speed = Number(ui.speed.value);
    let step = 0;
    if (!state.paused) {
      state.time += dt * speed;
      const minutesPerSecond = DAY_MINUTES / DAY_SECONDS;
      const advanced = dt * speed * minutesPerSecond;
      state.totalMinutes += advanced;
      state.dayMinutes = state.totalMinutes % DAY_MINUTES;
      step = dt * speed;
      clockAccum += dt;
      if (clockAccum > 0.2) {
        syncClock();
        clockAccum = 0;
      }
    }
    const count = population.length;
    const weather = cityWeather(state.totalMinutes, state.weatherOverride);
    settleTreatment();
    updateCityEvents(step, weather.rain);
    const eventGeometry = cityEventMesh(activePets, fire, petEffects, state.time,
      state.floor < 0 ? dogParks : dogParks.filter(park => park.floor === state.floor));
    if (eventGeometry.length) device.queue.writeBuffer(eventMesh, 0, eventGeometry);
    const aspect = ui.view.width / ui.view.height;
    const overview = state.floor < 0;
    const ease = 1 - Math.exp(-dt * 10);
    if (zoomSnap != null) {
      center = zoomSnap;
      zoomSnap = null;
    } else {
      center += (camera.focusY - center) * ease;
    }
    const towerSpan = 28 + Math.max(0, state.openFloors - 1) * 2.1;
    span += ((overview ? towerSpan : 28) - span) * ease;
    const scale = 2 * camera.zoom / Math.max(span, (overview ? Math.max(18, towerSpan * 0.78) : 36) / aspect);
    // sim: dtSeconds, dayMinutes, count, animation time
    floorPitch += ((overview ? 0 : 0.30) - floorPitch) * ease;
    const pitch = clamp(camera.tilt + floorPitch, 0.08, 1.35);
    const lighting = cityLight(state.dayMinutes);
    if (step > 0) {
      [snowDepth, surfaceWater] = advanceSurfaceWeather(snowDepth, surfaceWater, weather, step);
    }
    values.set([Math.sin(camera.yaw), Math.cos(camera.yaw), Math.sin(pitch), Math.cos(pitch),
      scale / aspect, scale, center, state.floor, step, state.dayMinutes, count, state.time,
      dt, lighting.daylight, lighting.twilight, lighting.electric,
      lighting.x, lighting.y, lighting.moon, lighting.elevation,
      weather.rain, weather.snow, weather.fog, weather.outdoor,
      snowDepth, surfaceWater, state.openFloors, state.hasElevators ? 1 : 0]);
    drawWeather(weather, state.time, ui.view.width, ui.view.height);
    aim.scale = scale;
    aim.aspect = aspect;
    aim.centerY = center;
    aim.pitch = pitch;
    aim.yaw = camera.yaw;
    aim.count = count;
    aim.width = ui.view.width;
    aim.height = ui.view.height;
    viewAim.scale = scale;
    viewAim.pitch = pitch;
    viewAim.centerY = center;
    device.queue.writeBuffer(uniform, 0, values);

    if (cabTime !== state.time) {
      const states = elevators.map((_, index) => elevatorState(state.time, index, state.openFloors));
      const mesh = elevatorGeometry(states, state.openFloors, state.hasElevators);
      carStates = states;
      carMesh = mesh;
      device.queue.writeBuffer(cars, 0, new Float32Array(states.flatMap(car => [car.height, car.floor, car.direction, car.stop])));
      device.queue.writeBuffer(cabFrames.buffer, 0, mesh.solid);
      device.queue.writeBuffer(cabGlass.buffer, 0, mesh.glass);
      cabTime = state.time;
    }
    const encoder = device.createCommandEncoder();
    if ((!state.paused && step > 0) || animationRemaining > 0 || lastCount !== count) {
      animationRemaining = Math.max(0, animationRemaining - dt);
      const update = encoder.beginComputePass();
      update.setPipeline(compute);
      update.setBindGroup(0, computeGroup);
      update.dispatchWorkgroups(Math.ceil(Math.max(count, lastCount) / 128));
      update.end();
      lastCount = count;
    }

    const bounds = scope.pointer && ui.view.getBoundingClientRect();
    const offsetX = bounds ? scope.pointer.x - bounds.left : -1;
    const offsetY = bounds ? scope.pointer.y - bounds.top : -1;
    const scoped = state.tool === 'gun' && scope.enabled && !drag && bounds && offsetX >= 0 && offsetY >= 0 && offsetX < bounds.width && offsetY < bounds.height;
    ui.view.classList.toggle("scoped", Boolean(scoped));
    const age = now - scope.shot;
    const recoil = age < 190 ? Math.exp(-age / 48) * (1 - Math.exp(-age / 11)) : 0;
    const glow = Math.max(0, lighting.electric - 0.10) * 0.43;
    const composite = scoped || recoil > 0 || glow > 0.01;
    if (composite) {
      const scaleX = bounds ? ui.view.width / bounds.width : 1;
      const scaleY = bounds ? ui.view.height / bounds.height : 1;
      const radius = scoped ? Math.min(101, Math.min(bounds.width, bounds.height) * 0.28) * scaleX : 0;
      device.queue.writeBuffer(lensUniform, 0, new Float32Array([
        offsetX * scaleX, offsetY * scaleY, radius, 1 - clamp((now - scope.flash) / 245, 0, 1),
        recoil * 2.2 * scaleX, -recoil * 11 * scaleY, glow, 0,
      ]));
    }
    if (marks.length) device.queue.writeBuffer(impactBuffer, 0, packImpacts(marks, carStates, floorHeight));
    const screen = context.getCurrentTexture().createView();
    const render = encoder.beginRenderPass({
      colorAttachments: [{
        view: color.createView(),
        resolveTarget: composite ? picture.createView() : screen,
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'discard',
      }],
      depthStencilAttachment: {
        view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard',
      },
    });
    render.setPipeline(structure);
    render.setBindGroup(0, towerGroup);
    render.setVertexBuffer(0, tower.buffer);
    render.draw(36, tower.count);
    render.setVertexBuffer(0, cabFrames.buffer);
    render.draw(36, cabFrames.count);
    if (debugGeometry.length) {
      render.setVertexBuffer(0, debugBuffer);
      render.draw(36, debugGeometry.length / 12);
    }
    if (eventGeometry.length) {
      render.setVertexBuffer(0, eventMesh);
      render.draw(36, eventGeometry.length / 12);
    }
    // IDs are assigned to floors round-robin and their appearances are seeded.
    const visibleCount = Math.min(count, overview ? 8500 : 18000);
    render.setPipeline(stainPipeline);
    render.setBindGroup(0, stainGroup);
    render.draw(6, visibleCount);
    render.setPipeline(people);
    render.setBindGroup(0, peopleGroup);
    const bodyVertexCount = figureVertices + (weather.rain > 0.10 || weather.snow > 0.12 ? weatherFigureVertices : 0);
    render.draw(bodyVertexCount, visibleCount);
    render.draw(bodyVertexCount, seatCount + arrivalSlots, 0, count);
    render.setPipeline(glazing);
    render.setBindGroup(0, glassGroup);
    render.setVertexBuffer(0, shafts.buffer);
    render.draw(36, shafts.count);
    render.setVertexBuffer(0, cabGlass.buffer);
    render.draw(36, cabGlass.count);
    if (marks.length) {
      render.setPipeline(impactPipeline);
      render.setBindGroup(0, impactGroup);
      render.setVertexBuffer(0, impactBuffer);
      render.draw(6, marks.length);
    }
    render.end();
    if (composite) {
      const post = encoder.beginRenderPass({ colorAttachments: [{ view: screen, loadOp: "clear", storeOp: "store" }] });
      post.setPipeline(scopePipeline);
      post.setBindGroup(0, lensGroup);
      post.draw(3);
      post.end();
    }
    const readTransport = !readingTransport && now - lastTransportRead >= 550;
    const sampleGeneration = crowdGeneration;
    const sampleDay = dayIndex(state.totalMinutes);
    const readPets = !readingPets && now - lastPetRead >= 175;
    const owners = readPets ? Array.from({ length: Math.min(petSlots, visibleCount) }, (_, index) =>
      Math.floor((index + 0.65) * visibleCount / Math.min(petSlots, visibleCount))) : [];
    if (readPets) {
      readingPets = true;
      lastPetRead = now;
      for (const [index, id] of owners.entries()) encoder.copyBufferToBuffer(crowd, id * AGENT_STRIDE_BYTES, petReadback, index * 48, 48);
    }
    if (readTransport) {
      readingTransport = true;
      lastTransportRead = now;
      encoder.copyBufferToBuffer(transport, 0, transportReadback, 0, transportSize);
      encoder.copyBufferToBuffer(karmaBuffer, 0, karmaReadback, 0, karmaSize);
    }
    device.queue.submit([encoder.finish()]);
    if (readPets) {
      const sampledAt = state.time;
      petReadback.mapAsync(GPUMapMode.READ).then(() => {
        try {
          if (sampleGeneration !== crowdGeneration) return;
          const sample = new Float32Array(petReadback.getMappedRange());
          petSnapshots = owners.map((id, index) => {
            const base = index * 12;
            const floor = Math.round(sample[base + 1] / floorHeight);
            return { id, kind: walkingPetKind(id, parkCounts[floor] ?? 0, population[id]?.pet ?? null), x: sample[base], y: sample[base + 1], z: sample[base + 2],
              speed: sample[base + 5], dx: sample[base + 6], dz: sample[base + 7], phase: sample[base + 11], time: sampledAt };
          }).filter(owner => owner.kind);
        } finally { petReadback.unmap(); }
      }).catch(error => console.warn('Pet movement', error)).finally(() => { readingPets = false; });
    }
    if (readTransport) {
      Promise.all([
        transportReadback.mapAsync(GPUMapMode.READ),
        karmaReadback.mapAsync(GPUMapMode.READ),
      ]).then(() => {
        let sample;
        let floors;
        try {
          sample = new Uint32Array(transportReadback.getMappedRange()).slice();
          floors = new Int32Array(karmaReadback.getMappedRange()).slice();
        } finally {
          transportReadback.unmap();
          karmaReadback.unmap();
        }
        if (sampleGeneration !== crowdGeneration) return;
        const aboard = sample.subarray(1, 1 + seatCount).filter(id => id !== 0).length;
        ui.transportStats.value = aboard + " aboard · " + format.format(sample[0]) + " rides · " + format.format(sample[1 + seatCount]) + " transfers";
        ui.incidentStats.value = format.format(sample[2 + seatCount]) + " residents reacted";
        latestFloor = sample[3 + seatCount];
        ui.latestArrival.disabled = latestFloor === 0;
        ui.latestArrival.textContent = latestFloor ? "Latest arrival · Floor " + String(latestFloor).padStart(2, "0") : "Waiting for an arrival";
        let tax = 0;
        for (const [index, lot] of lotsByVenue.entries()) {
          if (!lot) continue;
          const total = sample[salesOffset + index];
          const visits = (total - lastSales[index]) >>> 0;
          lastSales[index] = total;
          if (visits && lot && lot.built !== false && lot.parkOwner == null && fire?.lot !== lot && productMenu(lot).length) {
            tax += recordPurchases(lot, ledgerFor(lot), sampleDay, visits);
          }
        }
        for (let floor = 0; floor < floorCount; floor++) {
          const next = floors[floor];
          const grew = next - floorCashLast[floor];
          if (grew > 0) tax += Math.floor(grew * FLOOR_TAX);
          floorCash[floor] = next;
          floorCashLast[floor] = next;
        }
        if (tax) state.cash += tax;
        syncKarma();
      }).catch(error => console.warn("Telemetry", error)).finally(() => { readingTransport = false; });
    }

    frames++;
    if (now - statsStart > 600) {
      ui.fps.textContent = Math.round(frames * 1000 / (now - statsStart)) + ' FPS';
      frames = 0;
      statsStart = now;
    }
    requestAnimationFrame(frame);
  }

  if (!running) return;
  ui.status.classList.add('live');
  ui.status.querySelector('span').textContent = 'WebGPU live';
  requestAnimationFrame(frame);
}

start().catch(error => fail('The graphics pipeline failed to initialize. See the browser console for details.', error));

let audio;
let shotVariant = 0;
let noise;

function burst({ volume, duration, cutoff, frequency, type = 'lowpass' }) {
  const now = audio.currentTime;
  const source = audio.createBufferSource();
  source.buffer = noise;
  source.playbackRate.value = 0.83 + Math.random() * 0.34;
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = cutoff;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(now, Math.random() * 0.08);
  source.stop(now + duration);
  if (!frequency) return;
  const thump = audio.createOscillator();
  const body = audio.createGain();
  thump.frequency.setValueAtTime(frequency, now);
  thump.frequency.exponentialRampToValueAtTime(frequency * 0.47, now + duration * 0.48);
  body.gain.setValueAtTime(volume * 0.43, now);
  body.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.65);
  thump.connect(body).connect(audio.destination);
  thump.start(now);
  thump.stop(now + duration);
}

function playShot() {
  if (!globalThis.AudioContext) return;
  try {
    if (!audio) {
      audio = new AudioContext();
      noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const index = shotVariant++ % 4;
    const tuning = [{ frequency: 107, cutoff: 2700 }, { frequency: 148, cutoff: 4200 },
      { frequency: 124, cutoff: 3250 }, { frequency: 86, cutoff: 2300 }][index];
    burst({ ...tuning, volume: 0.19, duration: 0.13 + index * 0.012 });
  } catch {
    // The visual shot still works when browser audio is unavailable.
  }
}

function playImpact(material) {
  if (audio?.state !== 'running') return;
  if (material === 'glass') burst({ volume: 0.13, duration: 0.15, cutoff: 4400, frequency: 820, type: 'highpass' });
  else if (material === 'wall') burst({ volume: 0.11, duration: 0.052, cutoff: 760, frequency: 190 });
}



