// Shared layout constants. Floor footprints and venues live in city.js.

export const floorCount = 12;
export const floorHeight = 3.25;
export const layoutSeed = 1;

export const streetHalf = 1.14;
export const openSignMaterial = 5;
export const lateOpenSignMaterial = 6;
export const skylineWindowMaterial = 4;
export const leisureSeatOffset = 0.62;
export const exposedPavement = 7;
export const snowCap = 8;
export const puddleSurface = 9;
export const rainSplash = 10;
export const wallMaterial = Object.freeze({ brick: 11, stone: 12, timber: 13, concrete: 14, metal: 15, tile: 16 });
export const fanMaterial = Object.freeze({ roof: 17, alongX: 18, alongZ: 19 });
export const bakerySmoke = 20;
// The leash uses a directional mesh, unlike the sign letters at material 26.
export const petLeash = 31;
export const pathMaterial = Object.freeze({ gravel: 21, paving: 22, cobble: 23, flagstone: 24, chevron: 25 });
export const signLetterMaterial = 26;
export const floodlightMaterial = 27;
export const sportsSurfaceMaterial = 28;
export const sportsBallMaterial = Object.freeze({ tennis: 29, soccer: 30 });
export const civilianHitFine = -500;
export const civilianLossFine = -750;

export function hospitalCase(residentId, incidentId, time) {
  const roll = (Math.imul(residentId + 1, 0x9e3779b1) ^ Math.imul(incidentId + 1, 0x85ebca6b)) >>> 0;
  return { due: time + 10 + (roll % 5), recovered: roll % 10 < 7 };
}

const climate = [
  { name: 'Sunny', low: 13, high: 23, rain: 0, snow: 0, fog: 0, outdoor: 1 },
  { name: 'Light rain', low: 9, high: 15, rain: 0.26, snow: 0, fog: 0.19, outdoor: 0.79 },
  { name: 'Heavy rain', low: 7, high: 12, rain: 0.64, snow: 0, fog: 0.44, outdoor: 0.52 },
  { name: 'Pouring', low: 5, high: 10, rain: 1, snow: 0, fog: 0.72, outdoor: 0.30 },
  { name: 'Snowing', low: -4, high: 0, rain: 0, snow: 0.83, fog: 0.51, outdoor: 0.46 },
  { name: 'Overcast', low: 6, high: 14, rain: 0, snow: 0, fog: 0.24, outdoor: 0.93 },
  { name: 'Hot and sunny', low: 22, high: 35, rain: 0, snow: 0, fog: 0.12, outdoor: 0.58 },
];
export const cityWeatherOptions = climate.map(profile => profile.name);

export function advanceSurfaceWeather(snow, water, weather, seconds) {
  const melt = (0.004 + Math.max(0, weather.temperature) * 0.0016 + weather.rain * 0.020) * snow;
  const nextSnow = Math.max(0, Math.min(1, snow + (weather.snow * 0.048 - melt) * seconds));
  const evaporation = (0.028 + Math.max(0, weather.temperature) * 0.0015) * water;
  const nextWater = Math.max(0, Math.min(1, water + (weather.rain * 0.16 + melt * 0.36 - evaporation) * seconds));
  return [nextSnow, nextWater];
}

export function cityForecast(day) {
  const first = Math.max(1, day);
  return Array.from({ length: 7 }, (_, offset) => {
    const date = first + offset;
    return { day: date, ...forecastDay(date) };
  });
}

export function cityWeather(totalMinutes, override = '') {
  const day = Math.floor(totalMinutes / 1440) + 1;
  const minutes = totalMinutes % 1440;
  const manual = override ? climate.find(profile => profile.name === override) : undefined;
  const now = manual ?? forecastDay(day);
  const next = manual ?? forecastDay(day + 1);
  const transition = Math.max(0, (minutes - 1365) / 75);
  const blend = field => now[field] + (next[field] - now[field]) * transition;
  const warm = 0.5 + 0.5 * Math.cos((minutes - 900) * Math.PI / 720);
  const temperature = now.low + (now.high - now.low) * warm;
  const outside = profile => profile.high >= 32 ? 1 - (1 - profile.outdoor) * warm : profile.outdoor;
  return {
    day, name: now.name, temperature,
    rain: blend('rain'), snow: blend('snow'), fog: blend('fog'),
    outdoor: outside(now) + (outside(next) - outside(now)) * transition,
  };
}

function forecastDay(day) {
  const week = Math.floor((day - 1) / climate.length);
  return climate[(day - 1 + week * 3) % climate.length];
}

export function cityLight(minutes) {
  const clock = ((minutes % 1440) + 1440) % 1440;
  const solarTurn = (clock - 360) / 720;
  const elevation = Math.sin(solarTurn * Math.PI);
  const moon = clock < 360 || clock >= 1080;
  const progress = solarTurn - Math.floor(solarTurn);
  const smooth = (start, end, value) => {
    const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return t * t * (3 - 2 * t);
  };
  return {
    daylight: smooth(-0.15, 0.40, elevation),
    twilight: 1 - smooth(0.015, 0.37, Math.abs(elevation)),
    electric: 1 - smooth(-0.23, 0.17, elevation),
    // East is the right edge of the sky. Both bodies slide beyond the visible frame.
    x: 1.09 - progress * 1.18,
    y: 0.16 + Math.abs(elevation) * 0.69,
    moon: Number(moon),
    elevation,
  };
}

// One tint per floor: building accents and resident shirt colors.
export const floorColors = [
  [0.86, 0.32, 0.28],
  [0.90, 0.48, 0.22],
  [0.92, 0.72, 0.24],
  [0.55, 0.78, 0.30],
  [0.22, 0.70, 0.48],
  [0.18, 0.68, 0.72],
  [0.28, 0.52, 0.88],
  [0.42, 0.36, 0.86],
  [0.68, 0.34, 0.82],
  [0.86, 0.30, 0.58],
  [0.78, 0.52, 0.42],
  [0.62, 0.58, 0.52],
];

// Each outside bank spans one setback section and shares a transfer floor with its neighbor.
export const elevatorSize = 1.55;
export const elevatorIndicator = 32;
export const elevatorCapacity = 9;
export const elevatorDwell = 2.48;
export const arrivalSlots = 256;
// Side order matches the promenade: south, east, north, west.
export const elevators = [
  { side: 2, x: -4.9, z: 12.54, bottom: 0, top: 4 },
  { side: 1, x: 17.05, z: 1.9, bottom: 0, top: 4 },
  { side: 0, x: 2.0, z: -10.83, bottom: 4, top: 8 },
  { side: 3, x: -14.60, z: -2.8, bottom: 4, top: 8 },
  { side: 2, x: 3.7, z: 9.16, bottom: 8, top: 11 },
  { side: 1, x: 12.20, z: -2.0, bottom: 8, top: 11 },
].map(elevator => {
  const alongX = elevator.side % 2 === 0;
  const outward = elevator.side === 0 || elevator.side === 3 ? -1 : 1;
  return { ...elevator, alongX, outward };
});

export function elevatorPoint(elevator, across, depth) {
  const { x, z, alongX, outward } = elevator;
  return { x: x + (alongX ? across : depth * outward), z: z + (alongX ? depth * outward : across) };
}

export const servesFloor = (elevator, floor) => floor >= elevator.bottom && floor <= elevator.top;

// Torso, head, two arms, four leg segments, hair, two shoes, and a skirt or bag.
export const figureVertices = 20 * 36;
export const weatherFigureVertices = 2 * 36;

export function floorWgsl() {
  const tints = floorColors.map(([r, g, b]) => `vec3f(${r}, ${g}, ${b})`).join(',\n  ');
  const elevX = elevators.map(e => e.x.toFixed(3)).join(', ');
  const elevBottom = elevators.map(e => e.bottom + 'u').join(', ');
  const elevTop = elevators.map(e => e.top + 'u').join(', ');
  const headings = elevators.map(e => 'vec2f(' + (e.alongX ? 0 : e.outward) + ', ' + (e.alongX ? e.outward : 0) + ')').join(', ');
  const elevZ = elevators.map(e => e.z.toFixed(3)).join(', ');
  return `
const floor_h = ${floorHeight};
const floor_n = ${floorCount}u;
const arrival_slots = ${arrivalSlots}u;
const cab_capacity = ${elevatorCapacity}u;
const elev_count = ${elevators.length}u;
const elev_x = array<f32, ${elevators.length}>(${elevX});
const elev_z = array<f32, ${elevators.length}>(${elevZ});
const elev_heading = array<vec2f, ${elevators.length}>(${headings});
const elev_bottom = array<u32, ${elevators.length}>(${elevBottom});
const elev_top = array<u32, ${elevators.length}>(${elevTop});
const floor_tint = array<vec3f, ${floorCount}>(
  ${tints}
);
`;
}
