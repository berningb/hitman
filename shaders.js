import {kits,bevel} from './sculta-kits.js';
import { bakerySmoke, pathMaterial, petLeash, fanMaterial, floodlightMaterial, floorWgsl, lateOpenSignMaterial, leisureSeatOffset, openSignMaterial,
  elevatorIndicator, puddleSurface, rainSplash, signLetterMaterial, skylineWindowMaterial, snowCap, sportsBallMaterial, sportsSurfaceMaterial, wallMaterial } from './world.js';
import { bleacherHeights, cityWgsl } from './city.js';
import { peopleWgsl } from './people.js';

const scene = /* wgsl */ `
struct Scene {
  camera: vec4f,
  viewport: vec4f,
  sim: vec4f,
  effects: vec4f, // Frame delta, daylight, twilight, electric lights.
  celestial: vec4f, // Screen position, moon flag, signed solar elevation.
  weather: vec4f, // Rain, snow, haze, discretionary outdoor activity.
  ground: vec4f, // Snow, surface water, open floor count, elevators built (1 or 0).
}
@group(0) @binding(0) var<uniform> scene: Scene;

fn project(point: vec3f) -> vec4f {
  let p = point - vec3f(0, scene.viewport.z, 0);
  let across = p.x * scene.camera.y - p.z * scene.camera.x;
  let forward = p.x * scene.camera.x + p.z * scene.camera.y;
  let up = p.y * scene.camera.w - forward * scene.camera.z;
  let depth = forward * scene.camera.w + p.y * scene.camera.z;
  return vec4f(across * scene.viewport.x, up * scene.viewport.y, 0.5 - depth * 0.005, 1);
}

struct Pixel {
  @builtin(position) position: vec4f,
  @location(0) color: vec3f,
}

fn sports_open() -> bool {
  return max(scene.weather.x, scene.weather.y) <= 0.01;
}

const vertices = array<vec3f,36>(
  vec3f(0,0,0),vec3f(1,1,0),vec3f(1,0,0),vec3f(0,0,0),vec3f(0,1,0),vec3f(1,1,0),
  vec3f(0,0,1),vec3f(1,0,1),vec3f(1,1,1),vec3f(0,0,1),vec3f(1,1,1),vec3f(0,1,1),
  vec3f(0,0,0),vec3f(0,0,1),vec3f(0,1,1),vec3f(0,0,0),vec3f(0,1,1),vec3f(0,1,0),
  vec3f(1,0,0),vec3f(1,1,1),vec3f(1,0,1),vec3f(1,0,0),vec3f(1,1,0),vec3f(1,1,1),
  vec3f(0,1,0),vec3f(0,1,1),vec3f(1,1,1),vec3f(0,1,0),vec3f(1,1,1),vec3f(1,1,0),
  vec3f(0,0,0),vec3f(1,0,1),vec3f(0,0,1),vec3f(0,0,0),vec3f(1,0,0),vec3f(1,0,1)
);
const light = array<f32,6>(0.72,0.87,0.67,0.79,1.0,0.49);
const faceNormal = array<vec3f, 6>(
  vec3f(0,0,-1), vec3f(0,0,1), vec3f(-1,0,0), vec3f(1,0,0), vec3f(0,1,0), vec3f(0,-1,0)
);

fn citySurface(color: vec3f, face: u32) -> vec3f {
  let day = scene.effects.y;
  let twilight = scene.effects.z;
  let ray = normalize(vec3f((scene.celestial.x - 0.5) * 1.7, abs(scene.celestial.w) + 0.16, 0.36));
  let direct = max(0.0, dot(faceNormal[face], ray));
  let ambient = mix(vec3f(0.51, 0.59, 0.79), vec3f(0.92, 0.96, 1.0), day);
  let beam = mix(vec3f(0.10, 0.14, 0.23), mix(vec3f(0.24, 0.24, 0.22), vec3f(0.40, 0.22, 0.10), twilight), max(day, twilight));
  return color * (ambient + beam * direct * (1.0 - scene.weather.z * 0.8)) * light[face];
}

fn atmosphericFog(color: vec3f, depth: f32, backdrop: bool) -> vec3f {
  let distance = smoothstep(0.38, 0.77, depth);
  let amount = scene.weather.z * select(mix(0.15, 0.79, distance), 0.94, backdrop);
  let fog = mix(vec3f(0.11, 0.15, 0.23), vec3f(0.50, 0.59, 0.65), scene.effects.y);
  return mix(color, fog, amount);
}

@fragment fn fragment(input: Pixel) -> @location(0) vec4f {
  return vec4f(input.color, 1);
}

`;

export const citySky = scene + /* wgsl */ `
struct SkyVertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn skyTriangle(@builtin(vertex_index) vertex: u32) -> SkyVertex {
  let triangle = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  let corner = triangle[vertex];
  return SkyVertex(vec4f(corner, 0.999, 1), corner * 0.5 + vec2f(0.5));
}

fn cloudGrain(cell: vec2f) -> f32 {
  let seed = fract(cell * vec2f(0.1031, 0.11369));
  let shuffled = seed + vec2f(dot(seed, seed.yx + vec2f(19.19)));
  return fract(shuffled.x * shuffled.y);
}

fn cloudNoise(point: vec2f) -> f32 {
  let cell = floor(point);
  let mixWeight = smoothstep(vec2f(0), vec2f(1), fract(point));
  let bottom = mix(cloudGrain(cell), cloudGrain(cell + vec2f(1, 0)), mixWeight.x);
  let top = mix(cloudGrain(cell + vec2f(0, 1)), cloudGrain(cell + vec2f(1)), mixWeight.x);
  return mix(bottom, top, mixWeight.y);
}

@fragment fn skyColor(input: SkyVertex) -> @location(0) vec4f {
  let uv = input.uv;
  let day = scene.effects.y;
  let twilight = scene.effects.z;
  let aspect = scene.viewport.y / scene.viewport.x;
  let horizon = mix(vec3f(0.17, 0.24, 0.37), vec3f(0.70, 0.82, 0.91), day);
  let zenith = mix(vec3f(0.026, 0.045, 0.11), vec3f(0.23, 0.52, 0.79), day);
  var sky = mix(horizon, zenith, smoothstep(0.04, 0.96, uv.y));
  let facingGlow = mix(0.64, 1.0, select(1.0 - uv.x, uv.x, scene.sim.y < 720.0));
  let haze = (1.0 - smoothstep(0.10, 0.72, uv.y)) * twilight * facingGlow;
  sky = mix(sky, vec3f(0.99, 0.46, 0.25), haze * 0.76);

  let starGrid = uv * vec2f(aspect, 1.0) * 85.0;
  let starCell = floor(starGrid);
  let starSeed = fract(sin(dot(starCell, vec2f(127.1, 311.7))) * 43758.5453);
  let star = (1.0 - smoothstep(0.025, 0.15, length(fract(starGrid) - vec2f(0.5)))) * step(0.968, starSeed);
  sky += vec3f(0.66, 0.77, 1.0) * star * (1.0 - day) * (1.0 - twilight) * smoothstep(0.28, 0.65, uv.y);

  let moon = scene.celestial.z > 0.5;
  let radius = select(0.041, 0.031, moon);
  let offset = (uv - scene.celestial.xy) * vec2f(aspect, 1.0);
  let distance = length(offset);
  let edge = max(fwidth(distance), 0.001);
  let disc = 1.0 - smoothstep(radius - edge, radius + edge, distance);
  let halo = exp(-distance * select(21.0, 46.0, moon));
  let sunColor = mix(vec3f(1.0, 0.97, 0.78), vec3f(1.0, 0.66, 0.37), twilight);
  let crater1 = 1.0 - smoothstep(0.007, 0.012, length(offset - vec2f(-0.009, 0.007)));
  let crater2 = 1.0 - smoothstep(0.004, 0.008, length(offset - vec2f(0.011, -0.011)));
  let moonColor = vec3f(0.82, 0.90, 1.0) * (1.0 - 0.16 * crater1 - 0.11 * crater2);
  let bodyColor = select(sunColor, moonColor, moon);
  let offscreenFade = smoothstep(-0.02, 0.11, min(scene.celestial.x, 1.0 - scene.celestial.x));
  sky += bodyColor * halo * offscreenFade * select(0.48, 0.20, moon);
  let rain = scene.weather.x;
  let cloudiness = clamp(max(rain * 0.92, scene.weather.z * 1.6 + scene.weather.y * 0.19), 0.0, 1.0);
  let wind = scene.sim.w * (0.04 + 0.10 * rain);
  let cloudPoint = uv * vec2f(5.0 * aspect, 10.5) + vec2f(-wind, 7.3);
  let cloudShape = cloudNoise(cloudPoint) * 0.73 + cloudNoise(cloudPoint * 2.1 + vec2f(9.1, 3.8)) * 0.27;
  let threshold = mix(0.64, 0.24, cloudiness);
  let cloudBand = smoothstep(0.24, 0.56, uv.y);
  let cover = smoothstep(threshold, threshold + 0.19, cloudShape) * cloudBand;
  let rainCloud = mix(vec3f(0.075, 0.089, 0.13), vec3f(0.24, 0.29, 0.36), day);
  let fairCloud = mix(vec3f(0.19, 0.24, 0.34), vec3f(0.84, 0.90, 0.93), day);
  let cloudColor = mix(fairCloud, rainCloud, max(rain, cloudiness * 0.59));
  let murk = mix(vec3f(0.12, 0.16, 0.24), vec3f(0.47, 0.54, 0.60), day);
  let baseSky = mix(mix(sky, bodyColor, disc), murk, cloudiness * 0.67);
  return vec4f(mix(baseSky, cloudColor, cover * mix(0.64, 0.98, cloudiness)), 1.0);
}
`;

export const architecture = scene + /* wgsl */ `
struct FacadePixel {
  @builtin(position) position: vec4f,
  @location(0) color: vec3f,
  @location(1) uv: vec2f,
  @location(2) @interpolate(flat) material: f32,
}

fn flatFacade(pixel: Pixel) -> FacadePixel {
  return FacadePixel(pixel.position, pixel.color, vec2f(0), 0.0);
}

fn spinningFan(center: vec4f, size: vec4f, vertex: u32, tint: vec3f) -> FacadePixel {
  let panel = array<vec2f, 6>(
    vec2f(0.12,-0.09), vec2f(0.68,-0.31), vec2f(0.96,0.04),
    vec2f(0.12,-0.09), vec2f(0.96,0.04), vec2f(0.24,0.22)
  );
  let blade = vertex / 6u;
  let seed = fract(dot(center.xyz, vec3f(0.31, 0.47, 0.73)));
  let speed = (3.8 + seed * 3.6) * select(1.0, -1.0, seed > 0.5);
  let angle = f32(blade) * 1.04719755 + scene.sim.w * speed + seed * 6.2831853;
  let radial = vec2f(cos(angle), sin(angle));
  let point = panel[vertex % 6u];
  let fan = (radial * point.x + vec2f(-radial.y, radial.x) * point.y) * 0.5;
  let roof = size.w == ${fanMaterial.roof}.0;
  let sideZ = size.w == ${fanMaterial.alongZ}.0;
  let offset = select(vec3f(fan.x * size.x, fan.y * size.y, 0),
    vec3f(0, fan.y * size.y, fan.x * size.z), sideZ);
  let p = project(center.xyz + select(offset, vec3f(fan.x * size.x, 0, fan.y * size.z), roof));
  let face = select(select(1u, 3u, sideZ), 4u, roof);
  let bladeTint = tint * mix(0.76, 1.0, dot(radial, vec2f(0.32, 0.42)) + 0.5);
  return flatFacade(Pixel(p, atmosphericFog(citySurface(bladeTint, face), p.z, false)));
}

fn seam(coordinate: f32, footprint: f32, width: f32) -> f32 {
  let joint = abs(fract(coordinate + 0.5) - 0.5);
  return 1.0 - smoothstep(width, width + max(footprint, 0.004), joint);
}

fn tileShade(uv: vec2f, footprint: vec2f, frequency: vec2f, stagger: f32, strength: f32) -> f32 {
  let grid = uv * frequency;
  let row = floor(grid.y);
  let column = grid.x + step(0.5, fract(row * 0.5)) * stagger;
  let variation = fract(sin(dot(vec2f(floor(column), row), vec2f(17.13, 61.72))) * 43758.55);
  let detail = 1.0 - smoothstep(0.10, 0.55, max(footprint.x * frequency.x, footprint.y * frequency.y));
  let joint = max(seam(column, footprint.x * frequency.x, 0.026), seam(grid.y, footprint.y * frequency.y, 0.045));
  return (variation - 0.5 - joint * 1.25) * strength * detail;
}

@fragment fn facadeColor(input: FacadePixel) -> @location(0) vec4f {
  let footprint = fwidth(input.uv);
  let uv = input.uv;
  var relief = 0.0;
  switch u32(input.material) {
    case ${pathMaterial.gravel}u: {
      let grid = uv * 15.0;
      let cell = floor(grid);
      let seed = fract(sin(dot(cell, vec2f(31.17, 79.23))) * 43758.55);
      let offset = vec2f(seed, fract(seed * 9.17)) * 0.34 + 0.33;
      let distance = length((fract(grid) - offset) * vec2f(1.0, 1.25));
      let pixel = max(footprint.x, footprint.y) * 15.0;
      let pebble = 1.0 - smoothstep(0.23, 0.23 + max(pixel, 0.02), distance);
      relief = (pebble * (0.25 + seed * 0.26) - 0.15) * (1.0 - smoothstep(0.16, 0.72, pixel));
    }
    case ${pathMaterial.paving}u: {
      relief = tileShade(uv, footprint, vec2f(1.45, 1.45), 0.0, 0.29);
    }
    case ${pathMaterial.cobble}u: {
      let grid = uv * vec2f(3.8, 5.0);
      let row = floor(grid.y);
      let brick = vec2f(grid.x + fract(row * 0.5), grid.y);
      let edge = abs(fract(brick) - vec2f(0.5));
      let rounded = length(max(edge - vec2f(0.25), vec2f(0)));
      let pixel = max(footprint.x * 3.8, footprint.y * 5.0);
      let grout = smoothstep(0.20 - max(pixel, 0.01), 0.23, rounded);
      let shade = fract(sin(dot(floor(brick), vec2f(17.13, 61.72))) * 43758.55);
      relief = (shade * 0.23 - 0.08 - grout * 0.34) * (1.0 - smoothstep(0.14, 0.65, pixel));
    }
    case ${pathMaterial.flagstone}u: {
      let warped = uv + vec2f(sin(uv.y * 5.2 + uv.x * 2.7), sin(uv.x * 4.3 - uv.y * 2.2)) * 0.083;
      relief = tileShade(warped, footprint * 1.4, vec2f(1.30, 2.05), 0.5, 0.40);
    }
    case ${pathMaterial.chevron}u: {
      let bands = uv.x * 1.9;
      let zigzag = abs(fract(bands * 0.5) * 2.0 - 1.0);
      let angled = vec2f(bands, uv.y * 5.0 + zigzag * 2.2);
      relief = tileShade(angled, footprint * vec2f(1.9, 5.0) + vec2f(0, footprint.x * 4.18), vec2f(1), 0.0, 0.40);
    }
    case ${wallMaterial.brick}u: { relief = tileShade(uv, footprint, vec2f(4.3, 8.4), 0.5, 0.22); }
    case ${wallMaterial.stone}u: { relief = tileShade(uv, footprint, vec2f(2.1, 4.1), 0.5, 0.25); }
    case ${wallMaterial.concrete}u: { relief = tileShade(uv, footprint, vec2f(1.55, 2.05), 0.0, 0.16); }
    case ${wallMaterial.tile}u: { relief = tileShade(uv, footprint, vec2f(6.2, 6.2), 0.0, 0.19); }
    case ${wallMaterial.timber}u: {
      let boards = uv.y * 6.7;
      let detail = 1.0 - smoothstep(0.12, 0.55, footprint.y * 6.7);
      let grain = sin(uv.x * 16.0 + floor(boards) * 5.7) * 0.045;
      relief = detail * (grain - seam(boards, footprint.y * 6.7, 0.04) * 0.24);
    }
    case ${wallMaterial.metal}u: {
      let ridges = uv.x * 7.2;
      let detail = 1.0 - smoothstep(0.12, 0.55, footprint.x * 7.2);
      relief = detail * (cos(ridges * 6.2831853) * 0.075 - seam(ridges, footprint.x * 7.2, 0.026) * 0.13);
    }
    default: {}
  }
  let pavement = input.material >= ${pathMaterial.gravel}.0 && input.material <= ${pathMaterial.chevron}.0;
  let snowCover = smoothstep(0.02, 0.86, scene.ground.x);
  let textureAmount = (1.0 - scene.weather.z * 0.48) * (1.0 - select(0.0, snowCover, pavement));
  return vec4f(input.color * (1.0 + relief * textureAmount), 1.0);
}

@fragment fn facadeGlass(input: FacadePixel) -> @location(0) vec4f {
  return vec4f(input.color, select(0.19, -input.material, input.material < 0.0));
}

fn rainOnDeck(center: vec4f, size: vec4f, vertex: u32, tint: vec3f) -> Pixel {
  let splash = size.w == ${rainSplash}.0;
  let rain = scene.weather.x;
  let water = scene.ground.y * (1.0 - scene.ground.x * 0.91);
  let seed = fract(dot(center.xz, vec2f(0.381, 0.719)) + center.w * 0.273);
  let strike = fract(scene.sim.w * (2.2 + rain * 2.2) + seed);
  if (water < 0.025 || (splash && rain < 0.08)) {
    return Pixel(vec4f(3, 3, 0, 1), vec3f(0));
  }
  if (splash && strike > 0.67) {
    if (vertex >= 6u) { return Pixel(vec4f(3, 3, 0, 1), vec3f(0)); }
    let strip = array<vec2f, 6>(vec2f(-1, 0), vec2f(1, 0), vec2f(1, 1), vec2f(-1, 0), vec2f(1, 1), vec2f(-1, 1));
    let corner = strip[vertex];
    let fall = (1.0 - strike) * (0.85 + rain * 0.40);
    let drift = fall * 0.20 + corner.x * 0.006 + corner.y * 0.018;
    let point = project(center.xyz + vec3f(drift * scene.camera.y, fall + corner.y * 0.12, -drift * scene.camera.x));
    return Pixel(point, atmosphericFog(tint * 0.67, point.z, false));
  }
  var radius = smoothstep(0.0, 0.76, water);
  var angle = f32(vertex / 3u + select(0u, 1u, vertex % 3u == 2u)) * 0.5235988;
  var lift = 0.0;
  var color = mix(tint * 0.52, tint + vec3f(0.15, 0.17, 0.18), scene.effects.y);
  if (splash) {
    let corner = vertex % 6u;
    let outer = corner == 0u || corner == 1u || corner == 3u;
    let next = corner == 1u || corner == 2u || corner == 4u;
    angle = f32(vertex / 6u + select(0u, 1u, next)) * 1.0471976;
    radius *= mix(0.10, 0.88, strike) * select(1.0, 0.76, !outer);
    lift = select(0.0, sin(min(strike * 1.5, 1.0) * 3.1415927) * size.y, outer);
    let brightness = (1.0 - smoothstep(0.12, 0.67, strike)) * 0.77;
    color = mix(vec3f(0.24, 0.36, 0.47), tint, brightness);
  } else {
    if (vertex % 3u == 0u) { radius = 0.0; }
    radius *= 0.82 + 0.18 * sin(angle * 3.0 + seed * 6.2831853);
    color += vec3f(0.10, 0.11, 0.13) * max(0.0, cos(angle + seed * 5.0));
  }
  let offset = vec2f(cos(angle), sin(angle)) * size.xz * radius * 0.5;
  let point = project(center.xyz + vec3f(offset.x, lift, offset.y));
  return Pixel(point, atmosphericFog(color, point.z, false));
}

@vertex fn draw(
  @builtin(vertex_index) vertex: u32,
  @location(0) center: vec4f,
  @location(1) size: vec4f,
  @location(2) color: vec4f,
) -> FacadePixel {
  let activeFloor = scene.viewport.w;
  let skylineWindow = size.w == ${skylineWindowMaterial}.0;
  let backdrop = size.w == 2.0 || skylineWindow;
  let facing = dot(center.xz, scene.camera.xy);
  if ((backdrop && (facing > -17.0 || activeFloor >= 0.0)) || (activeFloor >= 0.0 && center.w >= 0.0 && center.w != activeFloor)) {
    return flatFacade(Pixel(vec4f(3, 3, 0, 1), vec3f(0)));
  }
  if (size.w == ${puddleSurface}.0 || size.w == ${rainSplash}.0) {
    return flatFacade(rainOnDeck(center, size, vertex, color.rgb));
  }
  if (size.w == ${bakerySmoke}.0) {
    let tick = floor(scene.sim.w * 13.0) / 13.0;
    let age = fract(tick * 0.41 + size.y + fract(dot(center.xz, vec2f(0.31, 0.61))));
    let wind = 0.13 + scene.weather.x * 0.20;
    let rise = vec3f(age * wind, age * 0.49, age * 0.11);
    let chunk = (vertices[vertex] - vec3f(0.5)) * (0.083 + age * 0.16);
    let point = project(center.xyz + rise + chunk);
    let opacity = mix(0.36, 0.018, age * age);
    let tint = color.rgb * mix(0.66, 1.0, scene.effects.y) * light[vertex / 6u];
    return FacadePixel(point, atmosphericFog(tint, point.z, false), vec2f(0), -opacity);
  }
  if (size.w == ${petLeash}.0) {
    let vertexCorner = vertices[vertex];
    let perpendicular = normalize(vec2f(-size.z, size.x) + vec2f(0.0001, 0.0)) * (vertexCorner.z - 0.5) * 0.012;
    let point = project(center.xyz + size.xyz * vertexCorner.x +
      vec3f(perpendicular.x, (vertexCorner.y - 0.5) * 0.012, perpendicular.y));
    return flatFacade(Pixel(point, atmosphericFog(color.rgb, point.z, false)));
  }
  if (size.w >= ${fanMaterial.roof}.0 && size.w <= ${fanMaterial.alongZ}.0) {
    return spinningFan(center, size, vertex, color.rgb);
  }
  let capped = size.w == ${snowCap}.0;
  if (capped && scene.ground.x < 0.025) { return flatFacade(Pixel(vec4f(3, 3, 0, 1), vec3f(0))); }
  let tennisBall = size.w == ${sportsBallMaterial.tennis}.0;
  let soccerBall = size.w == ${sportsBallMaterial.soccer}.0;
  if ((tennisBall || soccerBall) && (!sports_open() || scene.sim.y < 580.0 || scene.sim.y > 1400.0)) {
    return flatFacade(Pixel(vec4f(3, 3, 0, 1), vec3f(0)));
  }
  // Four batches share the bevel topology exported by Sculta.
  if (color.w < 0.0) {
    let code = -color.w;
    let batch = u32(code) / 10u;
    let angle = (fract(code) - 0.5) * 6.4;
    let bevelIndex = min(131u, batch * 36u + vertex);
    const corners = array<u32,132>(${bevel.join("u,")}u);
    let bits = vec3u(corners[bevelIndex]) >> vec3u(0,2,4);
    let signs = vec3f(bits & vec3u(2)) - 1.0;
    let inset = vec3f(bits & vec3u(1));
    let radius = min(size.x,min(size.y,size.z)) * 0.24;
    let v = signs * (size.xyz * 0.5 - inset * radius);
    let cs = cos(angle);
    let sn = sin(angle);
    let pos = project(center.xyz + vec3f(v.x*cs-v.z*sn,v.y,v.x*sn+v.z*cs));
    let normal = normalize(signs * (1.0 - inset) + vec3f(0.00001));
    let shade = 0.91 + dot(normal,vec3f(-0.09,0.22,0.12));
    return flatFacade(Pixel(pos,atmosphericFog(citySurface(color.rgb,4u)*shade,pos.z,false)));
  }
  let meshCorner = vertices[vertex];
  var local = (meshCorner - vec3f(0.5)) * size.xyz;
  // Roof slope in the lot's local frontage axis.
  if (color.w > 2.0) {
    local.y += select(local.x,local.z,color.w>6.0) * (color.w-select(4.0,8.0,color.w>6.0));
  }
  if (capped) { local.y = meshCorner.y * size.y * scene.ground.x + 0.001; }
  if (tennisBall || soccerBall) {
    let t = scene.sim.w * select(1.2, 2.4, tennisBall);
    let arc = abs(cos(t));
    local += vec3f(sin(t * 0.5) * 0.64, arc * select(0.08, 0.78, tennisBall), sin(t) * 1.65);
  }
  let worldPoint = center.xyz + local;
  let p = project(worldPoint);
  let electric = max(scene.effects.w, scene.weather.z * 0.52);
  let face = vertex / 6u;
  var surface = citySurface(color.rgb, face);
  let pavement = size.w >= ${pathMaterial.gravel}.0 && size.w <= ${pathMaterial.chevron}.0;
  let sportsSurface = size.w == ${sportsSurfaceMaterial}.0;
  if ((pavement || sportsSurface) && face == 4u) {
    let soaked = surface * (1.0 - scene.ground.y * 0.25);
    let frost = citySurface(vec3f(0.80, 0.87, 0.94), face);
    surface = mix(soaked, frost, smoothstep(0.02, 0.86, scene.ground.x));
    if (sportsSurface) {
      surface *= 1.0 + scene.effects.w * 0.64;
    }
  }
  if (backdrop) {
    let mist = smoothstep(20.0, 62.0, -facing) * 0.42;
    let haze = mix(vec3f(0.11, 0.16, 0.27), vec3f(0.48, 0.62, 0.75), scene.effects.y);
    let building = mix(surface * 0.65, color.rgb * 1.05, electric);
    return flatFacade(Pixel(p, atmosphericFog(mix(select(surface, building, skylineWindow), haze, mist), p.z, true)));
  }
  let luminous = mix(citySurface(color.rgb * 0.54, vertex / 6u), color.rgb * 1.16, electric);
  let lateSign = size.w == ${lateOpenSignMaterial}.0;
  let openSign = size.w == ${openSignMaterial}.0 || lateSign;
  let shopHours = smoothstep(450.0, 480.0, scene.sim.y) * (1.0 - smoothstep(1305.0, 1320.0, scene.sim.y));
  let neon = mix(surface * 0.36, color.rgb * 0.81 + vec3f(0.20), electric * select(shopHours, 1.0, lateSign));
  var shaded = select(select(surface, luminous, size.w == 1.0), neon, openSign);
  if (size.w == ${elevatorIndicator}.0) { shaded = color.rgb; }
  if (size.w == ${signLetterMaterial}.0) {
    shaded = mix(surface, color.rgb * 1.28, scene.effects.w);
  }
  if (size.w == ${floodlightMaterial}.0) {
    shaded = mix(surface, color.rgb * 1.68, scene.effects.w);
  }
  let wallUV = vec2f(select(worldPoint.x, worldPoint.z, face >= 2u), worldPoint.y);
  let uv = select(wallUV, worldPoint.xz, face >= 4u);
  return FacadePixel(p, atmosphericFog(shaded, p.z, false), uv, select(size.w, 0.0, pavement && face != 4u));
}
`;

export const agents = scene + floorWgsl() + cityWgsl() + peopleWgsl() + /* wgsl */ `
struct Agent {
  location: vec4f, // Position and stable appearance seed.
  state: vec4f,
  path: vec4f,
  places: vec4f, // Packed home, work, and leisure nodes plus home floor.
  trip: vec4f, // Current floor, elevator, destination floor, and reserved cab position.
  reaction: vec4f, // Incident ID, shelter destination, hold-until time, and reaction phase.
  journey: vec4f, // Committed appointment + 1, visibility deadline, and arrival slot + 1.
}
struct Schedule { leave_home: f32, work_until: f32, leisure_until: f32, flags: f32 }
struct MapNode { x: f32, z: f32, kind: f32, venue_or_facing: f32 }

@group(0) @binding(1) var<storage, read_write> crowd: array<Agent>;
@group(0) @binding(2) var<storage, read> visibleCrowd: array<Agent>;
@group(0) @binding(3) var<storage, read> schedules: array<Schedule>;
@group(0) @binding(4) var<storage, read> nodes: array<MapNode>;
@group(0) @binding(5) var<storage, read> hops: array<u32>;
@group(0) @binding(6) var<storage, read_write> trips: array<atomic<u32>>;
@group(0) @binding(7) var<uniform> cars: array<vec4f, elev_count>;
@group(0) @binding(8) var<storage, read> riders: array<u32>;
struct Incident { point: vec4f, details: vec4f }
@group(0) @binding(9) var<uniform> incidents: array<Incident, 4>;
@group(0) @binding(10) var<storage, read_write> karma: array<atomic<i32>>;
const panic_join = 1.0;
const panic_run = 2.0;
const panic_shelter = 3.0;
const phase_elevator = 2.0;
const phase_board = 3.0;
const phase_ride = 4.0;
const phase_exit = 5.0;
const phase_dead = 6.0;
const phase_walkout = 7.0;
const seat_count = elev_count * cab_capacity;
const arrival_floor = 3u + seat_count;
const arrival_base = 4u + seat_count;
const sales_base = arrival_base + arrival_slots;

fn random(value: u32) -> f32 {
  var bits = value * 747796405u + 2891336453u;
  bits = ((bits >> ((bits >> 28u) + 4u)) ^ bits) * 277803737u;
  return f32(((bits >> 22u) ^ bits) & 16777215u) / 16777216.0;
}

fn node_index(floor: u32, id: u32) -> u32 {
  return floor * max_nodes + id;
}

fn hop_index(floor: u32, from_node: u32, to_node: u32) -> u32 {
  return floor * max_nodes * max_nodes + from_node * max_nodes + to_node;
}

fn node_pos(floor: u32, id: u32) -> vec2f {
  let node = nodes[node_index(floor, id)];
  return vec2f(node.x, node.z);
}

fn dwell_spot(floor: u32, node_id: u32, jitter: f32, id: u32) -> vec2f {
  let center = node_pos(floor, node_id);
  let angle = jitter * 6.2832 + f32(id % 97u) * 0.11;
  let radius = 0.25 + jitter * 0.55;
  return center + vec2f(cos(angle), sin(angle)) * radius;
}

fn seat_position(node: MapNode) -> vec2f {
  return vec2f(node.x - select(${leisureSeatOffset}, 0.0, node.kind >= 7.0), node.z);
}

fn visit_hold(stay_class: u32, id: u32) -> f32 {
  let roll = random(id * 53u + stay_class * 19u + 7u);
  // 0 home longest, 1 bakery/bar/lounge long, 2 shopping wild, 3 other
  var minutes = 25.0 + roll * 50.0;
  if (stay_class == 0u) { minutes = 110.0 + roll * 150.0; }
  else if (stay_class == 1u) { minutes = 55.0 + roll * 85.0; }
  else if (stay_class == 2u) { minutes = 3.0 + roll * 110.0; }
  return minutes * (day_seconds / day_minutes);
}

fn appointment_dest(agent: Agent, sched: Schedule, minutes: f32, id: u32) -> u32 {
  let home = u32(agent.places.x);
  let work = u32(agent.places.y);
  var leisure = u32(agent.places.z);
  let flags = u32(sched.flags);
  let noShift = (flags & 1u) != 0u;
  let hasSeat = (flags & 2u) != 0u;
  let lateLeisure = (flags & 4u) != 0u;
  let nightShift = (flags & 8u) != 0u;
  let indoorLeisure = (flags & 2048u) != 0u;
  let sports = (flags & 128u) != 0u;
  if ((flags & 64u) != 0u) {
    if (minutes >= sched.leave_home && minutes < sched.work_until) { return work; }
    return select(home, leisure, minutes >= sched.work_until && minutes < sched.leisure_until);
  }
  let canVisit = indoorLeisure || random(id * 73u + 39u) < scene.weather.w;
  if (nightShift && (minutes >= sched.leave_home || minutes < sched.work_until)) { return work; }
  let lateMinutes = select(minutes, minutes + 1440.0, minutes < 360.0);
  let outing = 1200.0 + random(id * 19u + 37u) * 310.0;
  let freeAfterWork = noShift || nightShift || minutes < sched.leave_home || minutes >= sched.work_until;
  if (lateLeisure && freeAfterWork && lateMinutes >= outing && lateMinutes < outing + 105.0) {
    if (canVisit || random(id * 87u + 47u) < 0.7) { return leisure; }
  }
  // The city graph allocates corners first, then four promenade midpoints.
  if (!hasSeat && leisure != home && !indoorLeisure && random(id * 31u + 5u) < 0.24) {
    let first = u32(random(id * 41u + 8u) * 4.0);
    let start = select(sched.work_until, sched.leave_home, noShift);
    let lap = u32(max(0.0, minutes - start) / 16.0);
    if (leisure / max_nodes == u32(agent.places.w)) {
      leisure = leisure / max_nodes * max_nodes + 4u + ((first + lap) % 4u);
    }
  }
  let leisureNow = (canVisit || hasSeat) && !lateLeisure && (!sports || sports_open()) && minutes < sched.leisure_until;
  if (noShift) {
    if (leisureNow && minutes >= sched.leave_home) { return leisure; }
    return home;
  }
  if (nightShift) { return select(home, leisure, leisureNow); }
  if (canVisit && !lateLeisure && minutes < sched.leisure_until - 1440.0) { return leisure; }
  if (minutes < sched.leave_home) { return home; }
  if (minutes < sched.work_until) { return work; }
  if (leisureNow) { return leisure; }
  return home;
}

fn set_position(agent: Agent, position: vec2f, y: f32, heading: vec2f) -> Agent {
  var result = agent;
  result.location = vec4f(position.x, y, position.y, result.location.w);
  result.state = vec4f(result.state.xy, heading);
  return result;
}

fn can_ride(fromFloor: u32, toFloor: u32) -> bool {
  return scene.ground.w > 0.5 && fromFloor != toFloor && toFloor < u32(scene.ground.z);
}

fn landing_node(floor: u32, elevator: u32) -> u32 {
  return elev_nodes[floor * elev_count + elevator];
}

fn nearest_elev(pos: vec2f, floor: u32, destination: u32) -> u32 {
  var best = 0u;
  var bestDist = 1e9;
  for (var i = 0u; i < elev_count; i++) {
    if (floor < elev_bottom[i] || floor > elev_top[i]) { continue; }
    if (clamp(destination, elev_bottom[i], elev_top[i]) == floor) { continue; }
    let d = length(pos - vec2f(elev_x[i], elev_z[i]));
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

fn advance_elevator(agent: Agent, dt: f32, id: u32) -> Agent {
  var a = agent;
  let floor = u32(a.trip.x);
  let elev = u32(a.trip.y);
  let targetFloor = clamp(u32(a.trip.z), elev_bottom[elev], elev_top[elev]);
  let car = cars[elev];
  let entry = elev_heading[elev];
  let across = vec2f(entry.y, entry.x);
  let originDoor = node_pos(floor, landing_node(floor, elev));
  let exitDoor = node_pos(targetFloor, landing_node(targetFloor, elev));
  let lane = across * ((f32(id % 5u) - 2.0) * 0.14) - entry * (f32((id / 5u) % 4u) * 0.16);
  let waiting = originDoor + lane;
  let phase = a.path.w;
  if (phase == phase_elevator) {
    a.path.z = min(1.0, a.path.z + dt * 1.7);
    a = set_position(a, mix(originDoor, waiting, a.path.z), f32(floor) * floor_h, entry);
    let direction = select(-1.0, 1.0, targetFloor > floor);
    if (dt > 0.0 && a.path.z == 1.0 && car.y == f32(floor) && car.z == direction && car.w >= 1.17 && car.w < 1.50) {
      for (var i = 0u; i < cab_capacity; i++) {
        let slot = 1u + elev * cab_capacity + i;
        if (atomicCompareExchangeWeak(&trips[slot], 0u, id + 1u).exchanged) {
          a.trip.w = f32(i);
          a.path.z = 0.0;
          a.path.w = phase_board;
          break;
        }
      }
    }
    return a;
  }
  let seat = u32(a.trip.w);
  let center = vec2f(elev_x[elev], elev_z[elev]);
  let standing = center + (across * (f32(seat % 3u) - 1.0) + entry * (f32(seat / 3u) - 1.0)) * 0.33;
  if (phase == phase_board) {
    a.path.z = min(1.0, a.path.z + dt / 0.7);
    let t = a.path.z;
    // Queue -> doorway -> standing spot inside the cab (same agent the whole way).
    let pos = select(
      mix(originDoor, standing, clamp((t - 0.4) / 0.6, 0.0, 1.0)),
      mix(waiting, originDoor, min(1.0, t / 0.4)),
      t < 0.4
    );
    a = set_position(a, pos, car.x * floor_h, entry);
    if (t == 1.0) { a.path.w = phase_ride; }
    return a;
  }
  if (phase == phase_ride) {
    a = set_position(a, standing, car.x * floor_h, -entry);
    let delay = 0.21 + f32(seat / 3u) * 0.061 + f32(seat % 3u) * 0.023;
    if (dt > 0.0 && car.y == f32(targetFloor) && car.w >= delay && car.w < 0.69) {
      a.path.z = 0.0;
      a.path.w = phase_exit;
    }
    return a;
  }
  // Clear the actual doorway first, then keep walking to the promenade.
  a.path.z = min(1.0, a.path.z + dt / 0.74);
  let pos = mix(standing, exitDoor, a.path.z);
  a = set_position(a, pos, f32(targetFloor) * floor_h, -entry);
  if (a.path.z == 1.0) {
    atomicStore(&trips[1u + elev * cab_capacity + seat], 0u);
    let serial = atomicAdd(&trips[0], 1u);
    if (targetFloor != u32(a.trip.z)) { atomicAdd(&trips[1u + seat_count], 1u); }
    atomicStore(&trips[arrival_floor], targetFloor + 1u);
    let slot = serial % arrival_slots;
    atomicStore(&trips[arrival_base + slot], id + 1u);
    a.trip.x = f32(targetFloor);
    a.trip.w = -1.0;
    let door = f32(landing_node(targetFloor, elev));
    let curb = f32(elev_curbs[targetFloor * elev_count + elev]);
    a.journey.y = scene.sim.w + 6.0;
    a.journey.z = f32(slot + 1u);
    a.path = vec4f(door, curb, 0, phase_walkout);
  }
  return a;
}

fn walk_to_promenade(agent: Agent, dt: f32) -> Agent {
  var a = agent;
  let floor = u32(a.trip.x);
  let curb = u32(a.path.y);
  let pos = node_pos(floor, curb);
  let delta = pos - a.location.xz;
  let distance = length(delta);
  let pace = a.state.y * select(1.25, 2.25, a.reaction.w == panic_run);
  let step = dt * pace;
  if (distance <= step) {
    a = set_position(a, pos, f32(floor) * floor_h, a.state.zw);
    a.path = vec4f(f32(curb), f32(curb), 0, phase_dwell);
    a.journey.y = scene.sim.w + 4.0;
    return a;
  }
  let heading = delta / max(distance, 0.001);
  return set_position(a, a.location.xz + heading * step, f32(floor) * floor_h, heading);
}

fn shelter_node(floor: u32, pos: vec2f, origin: vec2f, id: u32) -> u32 {
  var best = 4u;
  var cost = 1e6;
  for (var i = 0u; i < max_nodes; i++) {
    let node = nodes[node_index(floor, i)];
    if (node.kind != 1.0 && node.kind < 4.0) { continue; }
    let point = vec2f(node.x, node.z);
    let nearIncident = max(0.0, 7.0 - distance(point, origin));
    let value = distance(pos, point) + nearIncident * 2.2 + random(id + i * 97u) * 2.2;
    if (value < cost) { best = i; cost = value; }
  }
  return best;
}

fn nearest_promenade(floor: u32, pos: vec2f) -> u32 {
  var best = 4u;
  var cost = 1e6;
  for (var i = 0u; i < max_nodes; i++) {
    let node = nodes[node_index(floor, i)];
    if (node.kind != 3.0) { continue; }
    let value = distance(pos, vec2f(node.x, node.z));
    if (value < cost) { best = i; cost = value; }
  }
  return best;
}

fn react_to_incident(agent: Agent, id: u32, promenadeCrew: bool) -> Agent {
  var a = agent;
  if (a.reaction.w > 0.0 || a.path.w >= phase_board || scene.sim.x == 0.0) { return a; }
  let floor = u32(a.trip.x);
  let cell = floor * max_nodes + u32(a.path.x);
  if (a.path.w == phase_dwell && (cell == u32(a.places.x) || cell == u32(a.places.y))) { return a; }
  var trigger = Incident(vec4f(0), vec4f(0));
  for (var i = 0u; i < 4u; i++) {
    let event = incidents[i];
    let age = scene.sim.w - event.point.w;
    let proximity = distance(a.location.xz, event.point.xy);
    let delay = 0.04 + random(id * 103u + u32(event.details.x)) * 0.42 + proximity * 0.03;
    if (event.point.z == f32(floor) && event.details.x > max(a.reaction.x, trigger.details.x) &&
        proximity < event.details.y && age >= delay && age < 2.35) { trigger = event; }
  }
  if (trigger.details.x == 0.0) { return a; }

  let choice = random(id * 109u + u32(trigger.details.x));
  var destination: u32;
  if (choice < 0.30) {
    destination = u32(a.places.x);
  } else {
    let bias = select(-1, 1, random(id * 151u) < 0.5);
    let alt = i32(floor) + bias;
    let offFloor = u32(select(alt, i32(floor) - bias, alt < 0 || alt >= i32(scene.ground.z)));
    let goalFloor = select(floor, offFloor, choice >= 0.73 && can_ride(floor, offFloor));
    destination = goalFloor * max_nodes + shelter_node(goalFloor, a.location.xz, trigger.point.xy, id);
  }
  var join = u32(a.path.x);
  var stage = panic_run;
  if (a.path.w == phase_elevator || promenadeCrew) {
    if (promenadeCrew) { join = nearest_promenade(floor, a.location.xz); }
    a.path = vec4f(f32(join), f32(join), 0, phase_walk);
    stage = panic_join;
  }
  a.reaction = vec4f(trigger.details.x, f32(destination), 0, stage);
  a.journey.x = 0.0;
  atomicAdd(&trips[2u + elev_count * cab_capacity], 1u);
  return a;
}

fn advance_death(agent: Agent, dt: f32) -> Agent {
  var a = agent;
  let seconds = array<f32, 3>(1.05, 1.56, 1.24);
  a.path.z = min(1.0, a.path.z + dt / seconds[u32(a.reaction.z)]);
  if (a.trip.w >= 0.0) {
    let car = u32(a.trip.y);
    let center = vec2f(elev_x[car], elev_z[car]);
    let pos = center + clamp(a.location.xz - center, vec2f(-0.21), vec2f(0.21));
    a = set_position(a, pos, cars[car].x * floor_h, a.state.zw);
    if (a.path.z >= 1.0) {
      atomicStore(&trips[1u + car * cab_capacity + u32(a.trip.w)], 0u);
      a.trip.w = -1.0;
      a.location.y = round(a.location.y / floor_h) * floor_h;
    }
  }
  return a;
}

// Hip-relative poses. Each variant ends in a different silhouette.
struct FallPose { body: vec4f, limbs: vec4f }

fn collapse(t: f32, style: u32, side: f32, hip: f32) -> FallPose {
  if (style == 1u) {
    let knees = smoothstep(0.02, 0.31, t);
    let fold = smoothstep(0.46, 0.93, t);
    let height = mix(mix(hip, hip * 0.57, knees), 0.108, fold);
    return FallPose(vec4f(0.48 * knees + fold * 0.84, -side * fold * 0.42, height, fold * 0.16),
      vec4f(knees * (1.09 - 0.36 * fold), knees * (1.68 - 0.40 * fold), -0.75 * knees * (1.0 - fold), fold));
  }
  if (style == 2u) {
    let stagger = smoothstep(0.03, 0.35, t);
    let roll = smoothstep(0.21, 0.87, t);
    return FallPose(vec4f(-0.13 * stagger + 0.31 * roll, -side * roll * 1.51, mix(hip, 0.125, roll), roll * 0.40),
      vec4f(stagger * 0.63, roll * 1.00, stagger * 0.22, roll));
  }
  let pitch = smoothstep(0.10, 0.82, t);
  let reach = smoothstep(0.06, 0.37, t);
  let jolt = sin(smoothstep(0.0, 0.19, t) * 3.14159) * 0.26;
  let bounce = sin(smoothstep(0.79, 0.99, t) * 3.14159) * 0.036;
  return FallPose(vec4f(pitch * 1.5708 - jolt, 0, mix(hip, 0.094, pitch) + bounce, pitch * 0.46),
    vec4f(-0.34 * reach * (1.0 - pitch), pitch * 0.21, -1.10 * reach * (1.0 - pitch) - pitch * 0.42, pitch));
}

fn rotate_pitch(p: vec3f, theta: f32) -> vec3f {
  return vec3f(p.x, p.y * cos(theta) - p.z * sin(theta), p.y * sin(theta) + p.z * cos(theta));
}

fn rotate_roll(p: vec3f, theta: f32) -> vec3f {
  return vec3f(p.x * cos(theta) - p.y * sin(theta), p.x * sin(theta) + p.y * cos(theta), p.z);
}

fn collapse_slide(pose: FallPose, style: u32, side: f32) -> vec2f {
  return select(vec2f(0, pose.body.w), vec2f(side * pose.body.w, 0.06 * pose.limbs.w), style == 2u);
}

@compute @workgroup_size(128)
fn update(@builtin(global_invocation_id) thread: vec3u) {
  let id = thread.x;
  if (id >= arrayLength(&crowd)) { return; }
  var agent = crowd[id];
  if (id >= u32(scene.sim.z)) {
    if (agent.trip.w >= 0.0) {
      atomicStore(&trips[1u + u32(agent.trip.y) * cab_capacity + u32(agent.trip.w)], 0u);
      if (agent.path.w == phase_dead) {
        agent.trip.w = -1.0;
        agent.location.y = round(agent.location.y / floor_h) * floor_h;
        crowd[id] = agent;
        return;
      }
      let floor = u32(agent.places.w);
      let home = u32(agent.places.x) % max_nodes;
      agent.path = vec4f(f32(home), f32(home), 0, phase_dwell);
      agent.journey = vec4f(0);
      agent.trip = vec4f(f32(floor), 0, f32(floor), -1);
      crowd[id] = set_position(agent, node_pos(floor, home), f32(floor) * floor_h, vec2f(0, 1));
    }
    return;
  }
  let sched = schedules[id];
  let floor = u32(agent.trip.x);
  let minutes = scene.sim.y;
  let dt = scene.sim.x;
  if (agent.path.w == phase_dead) {
    if (agent.path.z < 1.0 || agent.trip.w >= 0.0) { crowd[id] = advance_death(agent, scene.effects.x); }
    return;
  }
  if (dt <= 0.0) { return; }
  if (agent.path.w == phase_walkout) {
    crowd[id] = walk_to_promenade(agent, dt);
    return;
  }
  let hasSeat = (u32(sched.flags) & 2u) != 0u;
  let station = u32(agent.places.y);
  let atStation = floor * max_nodes + u32(agent.path.x) == station && agent.path.w == phase_dwell;
  let onPatrol = agent.path.w == phase_walk && agent.path.z == -1.0;
  let promenadeCrew = agent.location.w >= 1.0 && agent.reaction.x == 0.0 && (atStation || onPatrol) &&
    appointment_dest(agent, sched, minutes, id) == station;
  agent = react_to_incident(agent, id, promenadeCrew);
  if (agent.reaction.w == panic_shelter) {
    if (scene.sim.w < agent.reaction.z) { return; }
    agent.reaction.w = 0.0;
  }
  if (agent.reaction.w == panic_join) {
    let point = node_pos(floor, u32(agent.path.x));
    let delta = point - agent.location.xz;
    let remaining = length(delta);
    let distancePerFrame = agent.state.y * dt * 2.65;
    let heading = delta / max(0.001, remaining);
    agent = set_position(agent, agent.location.xz + heading * min(distancePerFrame, remaining), f32(floor) * floor_h, heading);
    if (remaining <= max(distancePerFrame, 0.004)) {
      agent.reaction.w = panic_run;
      agent.path.w = phase_dwell;
    }
    crowd[id] = agent;
    return;
  }
  if (promenadeCrew && agent.reaction.w == 0.0) {
    let lane = (agent.state.x - 0.5) * walk_width[floor] * 0.62;
    let extent = vec2f(walk_half_x[floor] + lane, walk_half_z[floor] + lane);
    let full = 4.0 * (extent.x + extent.y);
    let direction = select(1.0, -1.0, random(id * 53u) < 0.5);
    var distance = fract(random(id * 47u) + scene.sim.w * agent.state.y * direction / full) * full;
    var position: vec2f;
    var heading: vec2f;
    if (distance < extent.x * 2.0) {
      position = vec2f(-extent.x + distance, -extent.y);
      heading = vec2f(1, 0);
    } else {
      distance -= extent.x * 2.0;
      if (distance < extent.y * 2.0) {
        position = vec2f(extent.x, -extent.y + distance);
        heading = vec2f(0, 1);
      } else {
        distance -= extent.y * 2.0;
        if (distance < extent.x * 2.0) {
          position = vec2f(extent.x - distance, extent.y);
          heading = vec2f(-1, 0);
        } else {
          position = vec2f(-extent.x, extent.y - (distance - extent.x * 2.0));
          heading = vec2f(0, -1);
        }
      }
    }
    agent.location = vec4f(position.x, f32(floor) * floor_h, position.y, agent.location.w);
    agent.state = vec4f(agent.state.xy, heading * direction);
    agent.path.z = -1.0;
    agent.path.w = phase_walk;
    crowd[id] = agent;
    return;
  }
  if (agent.path.w == phase_walk && agent.path.z < 0.0) {
    if (agent.path.z == -1.0) {
      let join = f32(nearest_promenade(floor, agent.location.xz));
      agent.path = vec4f(join, join, -2.0, phase_walk);
    }
    let joinPoint = node_pos(floor, u32(agent.path.x));
    let delta = joinPoint - agent.location.xz;
    let distance = length(delta);
    let stepSize = agent.state.y * dt;
    if (distance > stepSize) {
      let heading = delta / distance;
      crowd[id] = set_position(agent, agent.location.xz + heading * stepSize, f32(floor) * floor_h, heading);
      return;
    }
    agent.path.z = 0.0;
    agent.path.w = phase_dwell;
  }
  if (agent.path.w >= phase_elevator) {
    if (!can_ride(u32(agent.trip.x), u32(agent.trip.z))) {
      if (agent.trip.w >= 0.0) {
        atomicStore(&trips[1u + u32(agent.trip.y) * cab_capacity + u32(agent.trip.w)], 0u);
        agent.trip.w = -1.0;
      }
      agent.trip.z = agent.trip.x;
      agent.path.w = phase_dwell;
      crowd[id] = agent;
      return;
    }
    crowd[id] = advance_elevator(agent, dt, id);
    return;
  }
  let fleeing = agent.reaction.w == panic_run;
  let flags = u32(sched.flags);
  var current = u32(agent.path.x);
  var dest = u32(agent.path.y);
  var progress = agent.path.z;
  var activity = agent.path.w;
  let packedHere = floor * max_nodes + current;
  let atStop = activity == phase_dwell && (
    packedHere == u32(agent.places.x) || packedHere == u32(agent.places.y) || packedHere == u32(agent.places.z)
  );
  // Patio guests follow morning/evening seat windows; visit_hold would pin them at home.
  let staying = !fleeing && !hasSeat && atStop && agent.journey.w > scene.sim.w;
  var scheduled = select(appointment_dest(agent, sched, minutes, id), u32(agent.reaction.y), fleeing);
  if (staying) { scheduled = packedHere; }
  let appointment = select(scheduled, u32(max(0.0, agent.journey.x - 1.0)), agent.journey.x > 0.0 && !staying);
  let targetFloor = appointment / max_nodes;
  var desired = appointment % max_nodes;
  var mode = phase_dwell;
  if (can_ride(floor, targetFloor)) {
    let elev = nearest_elev(agent.location.xz, floor, targetFloor);
    desired = landing_node(floor, elev);
    mode = phase_elevator;
    if (agent.path.z == 0.0 || agent.path.w == phase_dwell) {
      agent.trip.y = f32(elev);
      agent.trip.z = f32(targetFloor);
    }
  }

  let speed = agent.state.y * select(1.0, 2.65, fleeing);

  if (desired != dest && (activity == phase_dwell || progress == 0.0) && !staying) {
    dest = desired;
    if (current == dest) {
      activity = mode;
      progress = 0.0;
    } else {
      activity = phase_walk;
      progress = 0.0;
    }
  }

  let arrival = select(phase_dwell, mode, dest == desired && (mode == phase_dwell || agent.trip.z == f32(targetFloor)));
  var position = dwell_spot(floor, current, agent.state.x, id);
  var heading = vec2f(agent.state.z, agent.state.w);

  if (activity >= phase_dwell || current == dest) {
    activity = arrival;
    position = select(node_pos(floor, dest), dwell_spot(floor, dest, agent.state.x, id), activity == phase_dwell);
    current = dest;
    progress = 0.0;
    heading = vec2f(cos(agent.state.x * 6.28), sin(agent.state.x * 6.28));
  } else {
    let next = hops[hop_index(floor, current, dest)];
    if (next >= 0xffffu || next == current) {
      activity = phase_dwell;
      current = dest;
      position = dwell_spot(floor, dest, agent.state.x, id);
    } else {
      let startPos = node_pos(floor, current);
      let endPos = node_pos(floor, next);
      let span = endPos - startPos;
      let length = max(0.35, length(span));
      progress += dt * speed / length;
      heading = normalize(span + vec2f(0.0001, 0.0));
      if (progress >= 1.0) {
        current = next;
        progress = 0.0;
        if (current == dest) {
          activity = arrival;
          position = select(node_pos(floor, dest), dwell_spot(floor, dest, agent.state.x, id), activity == phase_dwell);
        } else {
          position = node_pos(floor, current);
        }
      } else {
        let promenade = nodes[node_index(floor, current)].kind == 3.0 && nodes[node_index(floor, next)].kind == 3.0;
        let width = select(0.12, 0.50, promenade);
        let lane = (random(id * 71u + 25u) * 2.0 - 1.0) * width;
        let taper = smoothstep(0.0, 0.18, progress) * (1.0 - smoothstep(0.82, 1.0, progress));
        position = mix(startPos, endPos, progress) + vec2f(heading.y, -heading.x) * lane * taper;
      }
    }
  }

  let prev_activity = agent.path.w;
  let prev_node = u32(agent.path.x);
  let home_floor = u32(agent.places.w);
  let home_node = u32(agent.places.x) % max_nodes;
  let work_floor = u32(agent.places.y) / max_nodes;
  let work_node = u32(agent.places.y) % max_nodes;
  let leisure_floor = u32(agent.places.z) / max_nodes;
  let leisure_node = u32(agent.places.z) % max_nodes;
  var elevation = 0.0;
  if (hasSeat && !fleeing && activity == phase_dwell && floor == leisure_floor && current == leisure_node) {
    let node = nodes[node_index(floor, current)];
    position = seat_position(node);
    heading = vec2f(0, node.venue_or_facing);
    if (node.kind == 8.0 || node.kind == 9.0) {
      elevation = select(${bleacherHeights[0]}, ${bleacherHeights[1]}, node.kind == 9.0);
      heading = vec2f(node.venue_or_facing, 0);
    }
    if (node.kind == 10.0 && sports_open()) {
      let beat = scene.sim.w * (2.1 + agent.state.x * 0.65) + agent.state.x * 6.28;
      position += vec2f(sin(beat) * 0.24, cos(beat * 0.75) * 0.32);
      heading = normalize(vec2f(cos(beat) * 0.7, node.venue_or_facing));
    }
  }
  let was_indoor = prev_activity == phase_dwell && (
    (floor == home_floor && prev_node == home_node) ||
    (floor == work_floor && prev_node == work_node)
  );
  let now_indoor = activity == phase_dwell && (
    (floor == home_floor && current == home_node) ||
    (floor == work_floor && current == work_node)
  );
  // shortcut: sample events so 32k agents don't mint millions per minute
  let tick = random(id * 91u + u32(minutes) * 17u + u32(scene.sim.w * 3.0));
  if (now_indoor && !was_indoor && tick < 0.22) { atomicAdd(&karma[floor], 1); }
  else if (!now_indoor && was_indoor && tick < 0.22) { atomicAdd(&karma[floor], -1); }
  let arrived = activity == phase_dwell && prev_activity != phase_dwell && prev_activity < phase_dead;
  if (arrived && !fleeing && floor == targetFloor && current == desired &&
      floor == leisure_floor && current == leisure_node) {
    let venue = u32(sched.flags) >> 12u;
    if (venue > 0u) { atomicAdd(&trips[sales_base + venue - 1u], 1u); }
  }
  if (arrived && floor == targetFloor && current == desired && tick < 0.35) {
    if (floor == home_floor && current == home_node) { atomicAdd(&karma[home_floor], 1); }
    else if (floor == work_floor && current == work_node) { atomicAdd(&karma[home_floor], 2); }
    else if (floor == leisure_floor && current == leisure_node) { atomicAdd(&karma[home_floor], 1); }
  }
  let landed = floor * max_nodes + current;
  let landedHome = landed == u32(agent.places.x);
  let landedWork = landed == u32(agent.places.y);
  let landedLeisure = landed == u32(agent.places.z);
  if (arrived && !hasSeat && (landedHome || landedWork || landedLeisure) && agent.journey.w <= scene.sim.w) {
    var stayClass = 3u;
    if (landedHome) { stayClass = 0u; }
    else if (landedWork) { stayClass = (flags >> 4u) & 3u; }
    else { stayClass = (flags >> 8u) & 7u; }
    agent.journey.w = scene.sim.w + visit_hold(stayClass, id);
  }

  agent.location = vec4f(position.x, f32(floor) * floor_h + elevation, position.y, agent.location.w);
  agent.state = vec4f(agent.state.x, agent.state.y, heading.x, heading.y);
  agent.path = vec4f(f32(current), f32(dest), progress, activity);
  if (activity == phase_elevator && agent.journey.x == 0.0) { agent.journey.x = f32(appointment + 1u); }
  if (floor == targetFloor && current == desired && activity == phase_dwell) { agent.journey.x = 0.0; }
  if (fleeing && floor == targetFloor && current == desired && activity == phase_dwell) {
    agent.reaction.z = scene.sim.w + 13.0 + random(id * 21u) * 11.0;
    agent.reaction.w = panic_shelter;
  }
  crowd[id] = agent;
}

@vertex fn draw(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> Pixel {
  let count = u32(scene.sim.z);
  let extra = instance >= count;
  let slot = instance - min(instance, count);
  let passengerDraw = extra && slot < seat_count;
  let arrivalDraw = extra && slot >= seat_count;
  var id = instance;
  if (extra) {
    let address = select(1u + slot, arrival_base + slot - seat_count, arrivalDraw);
    let occupant = riders[address];
    if (occupant == 0u || occupant > count) { return Pixel(vec4f(3, 3, 0, 1), vec3f(0)); }
    id = occupant - 1u;
  }
  let agent = visibleCrowd[id];
  var center = agent.location.xyz;
  let isolated = scene.viewport.w >= 0.0;
  let phase = agent.path.w;
  let dead = phase == phase_dead;
  let deathTime = select(0.0, agent.path.z, dead);
  let variant = u32(select(0.0, agent.reaction.z, dead));
  let inCab = (phase >= phase_board && phase < phase_dead) || (dead && agent.trip.w >= 0.0);
  let moving = !dead && (phase == phase_walk || phase == phase_board || phase == phase_exit || phase == phase_walkout);
  let current = agent.trip.x * f32(max_nodes) + agent.path.x;
  let indoor = !dead && (agent.reaction.w == panic_shelter || (phase == phase_dwell && (current == agent.places.x || current == agent.places.y)));
  var arriving = false;
  if (!inCab && agent.journey.z > 0.0 && (phase == phase_walkout || scene.sim.w < agent.journey.y)) {
    arriving = riders[arrival_base + u32(agent.journey.z) - 1u] == id + 1u;
  }
  if ((isolated && abs(center.y / floor_h - scene.viewport.w) > 0.5) || indoor) {
    return Pixel(vec4f(3, 3, 0, 1), vec3f(0));
  }
  if (passengerDraw != inCab || arrivalDraw != arriving || (arrivalDraw && u32(agent.journey.z) != slot - seat_count + 1u)) {
    return Pixel(vec4f(3, 3, 0, 1), vec3f(0));
  }
  let slotPart = vertex / 36u;
  let part = select(slotPart,slotPart - 8u,slotPart >= 20u);
  let corner = vertices[vertex % 36u] - vec3f(0.5, 0, 0.5);
  // The seed travels with the resident, including in the elevator draw.
  let police = agent.location.w >= 1.0;
  let appearance = fract(agent.location.w) * 6.0;
  let trade = u32(clamp(-floor(agent.location.w),0.0,6.0));
  let uniforms = array<vec3f,7>(vec3f(0),vec3f(0.95,0.78,0.56),vec3f(0.16,0.68,0.64),
    vec3f(0.16,0.27,0.40),vec3f(0.65,0.29,0.45),vec3f(0.23,0.45,0.57),vec3f(0.42,0.17,0.32));
  let outfit = min(5u, u32(appearance));
  let cap = outfit == 1u;
  let stocky = outfit == 2u;
  let skirt = !police && outfit == 3u;
  let croppedHair = stocky || outfit == 4u;
  let bag = !police && outfit == 5u;
  // The skirt covers hip to knee. Rotating thigh corners would pierce its waist.
  if (skirt && !dead && (part == 4u || part == 5u)) {
    return Pixel(vec4f(3, 3, 0, 1), vec3f(0));
  }
  if (part == 11u && !skirt && !bag) {
    return Pixel(vec4f(3, 3, 0, 1), vec3f(0));
  }
  let height = mix(0.56, 0.73, agent.state.x);
  let hip = height * 0.46;
  var sitting = false;
  var playing = false;
  if (phase == phase_dwell && !indoor && current == agent.places.z) {
    let node = nodes[u32(current)];
    sitting = node.kind >= 4.0 && node.kind <= 9.0 && distance(center.xz, seat_position(node)) < 0.08;
    playing = !dead && node.kind == 10.0 && sports_open();
  }
  let winter = !police && !dead && scene.weather.y > 0.12;
  let umbrella = !winter && !dead && !inCab && !sitting && scene.weather.x > 0.10 &&
    random(id * 61u + 23u) < mix(0.59, 0.93, scene.weather.x);
  if ((slotPart >= 20u && !umbrella && !winter) || (part == 11u && bag && !skirt && umbrella)) {
    return Pixel(vec4f(3, 3, 0, 1), vec3f(0));
  }
  let shoulders = select(0.18, 0.22, stocky);
  let fallSide = select(-1.0, 1.0, agent.state.x > 0.5);
  var pose = FallPose(vec4f(0, 0, hip, 0), vec4f(0));
  if (dead) { pose = collapse(deathTime, variant, fallSide, hip); }
  let die = pose.limbs.w;
  let sprint = select(1.0, 1.66, !dead && (agent.reaction.w == panic_run || agent.reaction.w == panic_join));
  let gait = select(0.0, sin(scene.sim.w * (7.0 + agent.state.y) * sprint + agent.state.x * 23.0) * sprint, moving || playing);
  let homeTint = floor_tint[u32(agent.places.w)];
  let skin = mix(vec3f(0.40, 0.23, 0.17), vec3f(0.98, 0.73, 0.53), fract(appearance));
  let uniformBlue = vec3f(0.105, 0.18, 0.35);
  let trousers = select(mix(select(vec3f(0.16, 0.16, 0.19), vec3f(0.83, 0.74, 0.60), outfit == 0u || outfit == 4u), homeTint, 0.18),
    uniformBlue * 0.82, police);
  let casual = select(homeTint, mix(vec3f(0.91, 0.82, 0.67), homeTint, 0.25), skirt);
  let shirt = select(casual,mix(uniforms[trade],homeTint,0.16),trade!=0u);
  let top = select(select(shirt, mix(homeTint, vec3f(0.21, 0.25, 0.33), 0.32), winter), uniformBlue, police);
  let waist = mix(0.79, 1.0, corner.y);
  var local = corner * vec3f(shoulders * waist, height * 0.40, 0.13 * waist) + vec3f(0, -height * 0.025, 0);
  var material = top;
  if (slotPart >= 12u && slotPart < 20u) {
    // Positions relative to the animated hip. Vertical units follow stature.
    ${Object.values(kits.tailoring).map(([x,y,z,w,h,d,r,g,b],i)=>'if(slotPart == '+(12+i)+'u){ local = vec3f('+x+',height*'+y+','+z+') + (corner-vec3f(0,0.5,0))*vec3f('+w+',height*'+h+','+d+'); material=vec3f('+[r,g,b]+'); }').join("\n")}
    if (slotPart==18u && trade==3u) {
      local=(corner-vec3f(0,0.5,0))*vec3f(.024,height*.239,.012)+vec3f(0,height*.218,.064);
      material=vec3f(.82,.29,.21);
    }
    if (slotPart==12u && trade==1u) {
      local=corner*vec3f(.124,height*.291,.019)+vec3f(0,0,.061);
      material=vec3f(.15,.39,.36);
    }
    if (slotPart==18u && trade==1u) { local.z+=.013; }
    if (slotPart==18u && trade==2u) { material=vec3f(1,.98,.92); }
  } else if (part >= 12u) {
    if (umbrella) {
      let shaftBase = vec3f(shoulders * 0.53, height * 0.28, height * 0.29);
      if (part == 12u) {
        let segment = (vertex % 36u) / 3u;
        let tip = vertex % 3u == 0u;
        let angle = f32(segment + select(0u, 1u, vertex % 3u == 2u)) * 0.5235988;
        let radial = select(0.236, 0.0, tip);
        local = shaftBase + vec3f(cos(angle) * radial, height * select(0.45, 0.64, tip), sin(angle) * radial);
        material = mix(homeTint, vec3f(0.22, 0.30, 0.47), 0.28) * select(0.76, 1.0, segment % 2u == 0u);
      } else {
        local = shaftBase + corner * vec3f(0.020, height * 0.59, 0.020);
        material = vec3f(0.17, 0.18, 0.22);
      }
    } else if (part == 12u) {
      let puff = mix(0.83, 0.68, corner.y);
      local = corner * vec3f(0.073 * puff, height * 0.103, 0.073 * puff) + vec3f(0, height * 0.634, -0.006);
      material = mix(vec3f(0.88, 0.83, 0.72), homeTint, 0.28);
    } else {
      local = corner * vec3f(shoulders * 0.66, height * 0.085, 0.138) + vec3f(0, height * 0.31, 0.013);
      material = mix(homeTint, vec3f(0.76, 0.66, 0.51), 0.32);
    }
  } else if (part == 1u) {
    let jaw = mix(0.73, 1.0, corner.y);
    local = corner * vec3f(0.121 * jaw, height * 0.205, 0.112 * jaw) + vec3f(0, height * 0.35, 0);
    material = skin;
  } else if (part == 2u || part == 3u || (part == 11u && bag)) {
    let side = select(-1.0, 1.0, part != 2u);
    let spread = 0.12 + select(0.09, select(1.28, 0.56, side == fallSide), variant == 2u) * die;
    let carrying = part == 11u;
    let wrist = corner * vec3f(mix(0.042, 0.064, corner.y), height * 0.36, 0.063) - vec3f(0, height * 0.36, 0);
    let tote = corner * vec3f(0.042, height * 0.115, 0.09) + vec3f(side * 0.020, -height * 0.46, 0);
    let armSwing = select(gait * side * select(0.46, 0.22, bag && side > 0.0), -1.39, umbrella && side > 0.0);
    local = vec3f(side * shoulders * 0.53, height * 0.34, 0) + rotate_roll(rotate_pitch(select(wrist, tote, carrying), armSwing + pose.limbs.z), side * spread);
    material = select(top, skin, corner.y == 0.0);
    material = select(material, mix(vec3f(0.82, 0.71, 0.54), homeTint, 0.32), carrying);
  } else if ((part >= 4u && part <= 7u) || part == 9u || part == 10u) {
    let shoe = part == 9u || part == 10u;
    let rightLeg = select(part % 2u == 1u, part == 10u, shoe);
    let side = select(-1.0, 1.0, rightLeg);
    let shin = part >= 6u;
    let thighLength = height * 0.23;
    let bend = select(1.0, select(0.37, 1.17, side == fallSide), variant == 2u);
    let thighAngle = select(-pose.limbs.x * bend - gait * side * 0.49, -1.43, sitting);
    let shinAngle = select(thighAngle + pose.limbs.y * bend + max(0.0, gait * side * 0.30), 0.06, sitting);
    let joint = vec3f(side * shoulders * 0.27, 0, 0);
    let width = select(0.072, 0.088, stocky) * mix(0.87, 1.0, corner.y);
    let segment = corner * vec3f(width, thighLength + 0.009, 0.087) - vec3f(0, thighLength, 0);
    let knee = joint + rotate_pitch(vec3f(0, -thighLength, 0), thighAngle);
    local = select(joint + rotate_pitch(segment, thighAngle), knee + rotate_pitch(segment, shinAngle), shin);
    material = select(trousers, skin, skirt);
    if (shoe) {
      let foot = corner * vec3f(0.084, height * 0.075, mix(0.13, 0.105, corner.y)) + vec3f(0, -thighLength, 0.023);
      local = knee + rotate_pitch(foot, shinAngle);
      material = vec3f(0.17, 0.12, 0.10);
    }
  } else if (part == 8u) {
    let bob = !cap && !croppedHair;
    let taper = mix(1.0, select(0.78, 0.66, bob), corner.y);
    let depth = select(0.122, 0.145, cap);
    let shortHair = corner * vec3f(0.13 * taper, height * 0.10, depth * taper);
    var hair = shortHair + vec3f(0, height * 0.50, select(-0.008, 0.017, cap));
    hair.z += select(0.0, 0.023, cap && corner.y == 0.0 && corner.z > 0.0);
    if (bob) {
      // Longer at the back and sides, short over the face.
      let frontHem = select(0.31, 0.48, corner.z > 0.0);
      hair = vec3f(corner.x * 0.16 * taper, height * mix(frontHem, 0.585, corner.y), corner.z * 0.126 - 0.012);
    }
    local = hair;
    material = select(vec3f(0.19, 0.12, 0.09), vec3f(0.78, 0.62, 0.38), outfit == 4u);
    material = select(material, mix(vec3f(0.82, 0.71, 0.54), homeTint, 0.28), cap);
    if (winter) {
      let knit = mix(1.0, 0.70, corner.y);
      local = corner * vec3f(0.154 * knit, height * 0.17, 0.146 * knit) + vec3f(0, height * 0.477, 0);
      material = mix(homeTint, vec3f(0.62, 0.66, 0.75), 0.30);
    }
    if (police) {
      let taper = mix(1.0, 0.80, corner.y);
      local = corner * vec3f(0.147 * taper, height * 0.107, 0.151 * taper) + vec3f(0, height * 0.49, 0.02);
      local.z += select(0.0, 0.036, corner.y == 0.0 && corner.z > 0.0);
      material = vec3f(0.96, 0.71, 0.24);
    }
  } else if (part == 11u && skirt) {
    // Keep the waist fixed and fit the hem around both moving knees.
    let thigh = height * 0.23;
    let stride = gait * 0.49;
    let reach = abs(sin(stride)) * thigh;
    let waistPoint = vec3f(corner.x * 0.174, 0.014, corner.z * 0.138);
    let hemPoint = vec3f(corner.x * 0.232, -thigh * cos(stride) - 0.019,
      corner.z * (0.146 + 2.0 * reach));
    local = mix(hemPoint, waistPoint, corner.y);
    if (sitting) {
      // Lay the skirt across the lap, ending just beyond the bent knees.
      let lap = vec3f(corner.x * mix(0.214, 0.174, corner.y),
        mix(-thigh - 0.055, 0.058, corner.y), corner.z * 0.124);
      local = rotate_pitch(lap, -1.43);
    } else if (dead) {
      local = rotate_pitch(local, pose.limbs.x * -0.42);
    }
    material = homeTint;
  }
  let forward = normalize(agent.state.zw + vec2f(0.0001, 0));
  let right = vec2f(forward.y, -forward.x);
  let hipHeight = select(pose.body.z, 0.26, sitting) + select(0.0, abs(gait) * 0.029, sprint > 1.0);
  let posed = rotate_roll(rotate_pitch(local, pose.body.x), pose.body.y) + vec3f(0, hipHeight, 0);
  let body = vec3f(posed.x, select(posed.y, max(0.026, posed.y), dead), posed.z);
  let rotated = vec3f(body.x * right.x + body.z * forward.x, body.y, body.x * right.y + body.z * forward.y);
  let slide = collapse_slide(pose, variant, fallSide) * select(1.0, 0.25, inCab);
  let shift = right * slide.x + forward * slide.y;
  center += vec3f(shift.x, 0, shift.y);
  material = mix(material, material * vec3f(0.67, 0.44, 0.42), die * 0.5);
  let screenPoint = project(center + rotated);
  return Pixel(screenPoint, atmosphericFog(citySurface(material, (vertex % 36u) / 6u), screenPoint.z, false));
}

struct StainPixel { @builtin(position) position: vec4f, @location(0) uv: vec2f }

@vertex fn stain(@builtin(vertex_index) vertex: u32, @builtin(instance_index) id: u32) -> StainPixel {
  let a = visibleCrowd[id];
  let floor = scene.viewport.w;
  if (a.path.w != phase_dead || a.trip.w >= 0.0 || a.path.z < 0.52 || (floor >= 0.0 && abs(a.location.y / floor_h - floor) > 0.5)) {
    return StainPixel(vec4f(3, 3, 0, 1), vec2f(0));
  }
  let uv = array<vec2f, 6>(vec2f(-1,-1), vec2f(1,-1), vec2f(1,1), vec2f(-1,-1), vec2f(1,1), vec2f(-1,1));
  let forward = normalize(a.state.zw + vec2f(0.0001, 0));
  let right = vec2f(forward.y, -forward.x);
  let side = select(-1.0, 1.0, a.state.x > 0.5);
  let style = u32(a.reaction.z);
  let pose = collapse(a.path.z, style, side, 0.30);
  let shift = collapse_slide(pose, style, side);
  let size = mix(0.21, 0.43, smoothstep(0.52, 1.0, a.path.z));
  let point = uv[vertex];
  let p = a.location.xz + forward * shift.y + right * shift.x + (forward * point.x + right * point.y * 0.63) * size;
  return StainPixel(project(vec3f(p.x, a.location.y + 0.014, p.y)), point);
}

@fragment fn stainColor(input: StainPixel) -> @location(0) vec4f {
  let p = input.uv;
  let radius = length(p * vec2f(1.02, 1.08));
  let angle = atan2(p.y + 0.001, p.x);
  let edge = 0.78 + 0.09 * sin(5.0 * angle) + 0.07 * sin(angle * 9.0 + 2.0);
  let alpha = (1.0 - smoothstep(edge - 0.105, edge, radius)) * 0.87;
  return vec4f(mix(vec3f(0.21, 0.028, 0.035), vec3f(0.34, 0.062, 0.058), radius), alpha);
}

`;

export const scopeComposite = `
@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var optics: sampler;
@group(0) @binding(2) var<uniform> viewFx: array<vec4f, 2>;

@vertex fn fullscreen(@builtin(vertex_index) vertex: u32) -> @builtin(position) vec4f {
  let triangle = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(triangle[vertex], 0, 1);
}

@fragment fn composite(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture));
  let lens = viewFx[0];
  let kick = viewFx[1].xy;
  let delta = pixel.xy - lens.xy;
  let radius = length(delta);
  let lensOn = lens.z > 0.0;
  let ring = select(0.0, 1.0 - smoothstep(1.2, 2.7, abs(radius - lens.z)), lensOn);
  let inside = lensOn && radius < lens.z;
  let uv = (select(pixel.xy, lens.xy + delta / 2.25, inside) - kick) / size;
  let scenePixel = textureSample(picture, optics, uv);
  var sampled = scenePixel.rgb;
  let glow = viewFx[1].z;
  if (glow > 0.0) {
    let pixelSize = 4.0;
    let haloUV = (floor(uv * size / pixelSize) * pixelSize + pixelSize * 0.5) / size;
    let offsets = array<vec2f, 12>(
      vec2f(-4.0, 0), vec2f(4.0, 0), vec2f(0, -4.0), vec2f(0, 4.0),
      vec2f(-8.0, -8.0), vec2f(8.0, -8.0), vec2f(-8.0, 8.0), vec2f(8.0, 8.0),
      vec2f(-12.0, 0), vec2f(12.0, 0), vec2f(0, -12.0), vec2f(0, 12.0)
    );
    var halo = vec3f(0);
    for (var i = 0u; i < 12u; i++) {
      let nearby = textureSampleLevel(picture, optics, haloUV + offsets[i] / size, 0.0).rgb;
      let peak = max(nearby.r, max(nearby.g, nearby.b));
      halo += nearby * smoothstep(0.45, 0.84, peak) * select(1.0, 0.52, i >= 8u);
    }
    let steppedHalo = floor(halo * (glow / 10.0) * 56.0 + 0.5) / 56.0;
    sampled += steppedHalo;
  }
  var opacity = max(scenePixel.a, max(sampled.r, max(sampled.g, sampled.b)));
  let bright = clamp((sampled - 0.38 * opacity) * 1.19 + 0.48 * opacity, vec3f(0), vec3f(opacity));
  var color = select(sampled, mix(bright, bright * vec3f(1.02, 0.99, 0.92), 0.35), inside);
  let rimOpacity = ring * 0.9;
  color = mix(color, vec3f(0.13, 0.15, 0.17), rimOpacity);
  opacity = mix(opacity, 1.0, rimOpacity);
  let dist = abs(delta);
  let line = min(dist.x, dist.y);
  let extent = max(dist.x, dist.y);
  let ticks = 1.0 - smoothstep(0.5, 1.5, line);
  let cross = inside && extent > 4.0 && extent < lens.z * 0.82;
  let amber = mix(vec3f(0.91, 0.80, 0.63), vec3f(1.0, 0.51, 0.36), lens.w);
  let crossOpacity = select(0.0, ticks * 0.64, cross);
  color = mix(color, amber, crossOpacity);
  opacity = mix(opacity, 1.0, crossOpacity);
  let centerDot = inside && radius < 1.45;
  return vec4f(select(color, amber, centerDot), select(opacity, 1.0, centerDot));
}
`;


export const impactShader = scene + `
struct Mark {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) bounds: vec4f,
  @location(2) glass: f32,
}

@vertex fn impactMark(
  @builtin(vertex_index) vertex: u32,
  @location(0) center: vec4f,
  @location(1) shape: vec4f,
  @location(2) bounds: vec4f,
) -> Mark {
  let corners = array<vec2f, 6>(vec2f(-1,-1), vec2f(1,-1), vec2f(1,1), vec2f(-1,-1), vec2f(1,1), vec2f(-1,1));
  let uv = corners[vertex];
  let size = shape.x;
  var p = center.xyz;
  let bias = 0.012 * shape.z;
  switch i32(shape.y) {
    case 0: { p += vec3f(bias, uv.y * size, uv.x * size); }
    case 1: { p += vec3f(uv.x * size, bias, uv.y * size); }
    default: { p += vec3f(uv.x * size, uv.y * size, bias); }
  }
  var out = project(p);
  let floor = scene.viewport.w;
  if (floor >= 0.0 && center.w >= 0.0 && floor != center.w) { out = vec4f(3, 3, 0, 1); }
  return Mark(out, uv, bounds, shape.w);
}

@fragment fn impactColor(input: Mark) -> @location(0) vec4f {
  let p = input.uv;
  if (p.x < input.bounds.x || p.x > input.bounds.y || p.y < input.bounds.z || p.y > input.bounds.w) { discard; }
  let r = length(p);
  let angle = atan2(p.y + 0.0001, p.x);
  if (input.glass > 0.5) {
    let twist = sin(r * 29.0 + floor(angle * 1.8)) * 0.15;
    let spoke = abs(sin(angle * 4.5 + twist)) * r;
    let spokes = (1.0 - smoothstep(0.012, 0.043, spoke)) *
      (1.0 - smoothstep(0.44 + 0.20 * cos(angle * 7.0), 0.97, r));
    let webs = 1.0 - smoothstep(0.009, 0.035, abs(r - 0.37 - cos(angle * 7.0) * 0.047));
    let pit = 1.0 - smoothstep(0.05, 0.14, r);
    return vec4f(vec3f(0.81, 0.89, 0.92), max(spokes, max(pit, webs * 0.50)) * 0.88);
  }
  let edge = r + 0.09 * sin(angle * 5.0) + 0.057 * cos(angle * 11.0);
  let soot = 1.0 - smoothstep(0.56, 0.99, edge);
  let crater = 1.0 - smoothstep(0.34, 0.47, edge);
  let chip = (1.0 - smoothstep(0.49, 0.72, edge)) * (1.0 - crater);
  let color = mix(vec3f(0.11, 0.085, 0.072), vec3f(0.53, 0.45, 0.35), chip);
  return vec4f(mix(color, vec3f(0.025, 0.019, 0.018), crater), max(soot * 0.63, crater * 0.96));
}
`;
