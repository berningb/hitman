import {kits,fronts} from './sculta-kits.js';
import {
  floorCount,
  floorHeight,
  floorColors,
  elevators,
  elevatorSize,
  elevatorIndicator,
  elevatorDwell,
  elevatorPoint,
  openSignMaterial,
  lateOpenSignMaterial,
  servesFloor,
  skylineWindowMaterial,
  pathMaterial,
  signLetterMaterial,
  floodlightMaterial,
  sportsSurfaceMaterial,
  sportsBallMaterial,
  snowCap,
  puddleSurface,
  rainSplash,
  wallMaterial,
  fanMaterial,
  bakerySmoke,
  petLeash,
} from './world.js';
import { bleacherHeights, buildCity, dwellingFloors, openGardenKinds, patioFurniture } from './city.js';
import { waterHitsToSave } from './city-life.js';

export { floorCount, floorHeight } from './world.js';

export function towerGeometry(city = buildCity(), options = {}) {
  const openFloors = Math.max(1, Math.min(floorCount, options.openFloors ?? floorCount));
  const posters = Boolean(options.posters);
  const showElevators = options.elevators !== false;
  const selectedLot = options.selectedLot ?? null;
  const data = [];
  const box = instanceWriter(data);
  const snowOn = (x, y, z, w, d, floor, thickness = 0.085) => {
    box(x, y, z, w, thickness, d, [0.83, 0.92, 1.0], floor, snowCap);
  };

  const hem = [0.70, 0.53, 0.37];
  const beam = [0.36, 0.29, 0.35];
  const stone = [0.47, 0.39, 0.32];
  const streetTint = [0.30, 0.26, 0.24];
  const lampPost = [0.16, 0.15, 0.18];
  const outerGlow = [0.93, 0.78, 0.55];
  const awning = [0.78, 0.28, 0.24];
  const foliage = [0.30, 0.44, 0.23];
  const skyline = [0.10, 0.14, 0.22];
  const machineSteel = [0.36, 0.44, 0.50];
  const machineDark = [0.10, 0.15, 0.20];
  const bladeSteel = [0.61, 0.73, 0.78];
  const cyanSignal = [0.20, 0.85, 0.91];
  const magentaSignal = [0.90, 0.31, 0.66];
  const blockLetters = {
    A: '25755', B: '65656', C: '74447', D: '65556', E: '74647', F: '74644',
    G: '74457', H: '55755', I: '72227', J: '11157', K: '55655', L: '44447', M: '57755', N: '57775', O: '75557', P: '75644',
    R: '75655', S: '74617', T: '72222', U: '55557', V: '55552', W: '55577', Y: '55222', Z: '71247',
  };
  const letterPixels = (label, cell, paint, style = 'block') => {
    for (const [letter, glyph] of [...label].entries()) {
      if (glyph === ' ') continue;
      for (const [row, mask] of [...blockLetters[glyph]].entries()) {
        for (let col = 0; col < 3; col++) {
          if (!(Number(mask) & (4 >> col))) continue;
          const x = (letter * 4 + col - (label.length * 4 - 2) / 2) * cell;
          const y = (2 - row) * cell;
          paint(x + (style === 'italic' ? y * 0.29 : 0), y, style === 'serif' ? 0.82 : 1, 1);
          if (style === 'serif' && (row === 0 || row === 4) && (col === 0 || col === 2)) {
            paint(x, y + (row === 0 ? 0.28 : -0.28) * cell, 1.34, 0.38);
          }
        }
      }
    }
  };
  // Label, facade paint, and canopy or trim. The floor color still ties each block together.
  const businesses = {
    hotel: ['HOTEL', [0.56, 0.43, 0.35], [0.83, 0.64, 0.35]],
    motel: ['MOTEL', [0.35, 0.53, 0.55], [0.85, 0.45, 0.31]],
    hostel: ['HOSTEL', [0.58, 0.42, 0.31], [0.36, 0.63, 0.56]],
    restaurant: ['DINING', [0.54, 0.27, 0.25], [0.83, 0.61, 0.32]],
    casino: ['CASINO', [0.36, 0.23, 0.45], [0.88, 0.46, 0.72]],
    townHall: ['TOWN HALL', [0.65, 0.58, 0.45], [0.64, 0.75, 0.72]],
    electrical: ['POWER', [0.42, 0.46, 0.51], [0.92, 0.73, 0.24]],
    waterWorks: ['WATER', [0.40, 0.52, 0.53], [0.36, 0.72, 0.76]],
    bakery: ['BAKE', [0.67, 0.33, 0.18], [0.87, 0.46, 0.22]],
    market: ['GROCERY', [0.30, 0.53, 0.36], [0.25, 0.61, 0.37]],
    textiles: ['FABRICS', [0.54, 0.28, 0.43], [0.79, 0.38, 0.32]],
    furniture: ['FURNITURE', [0.57, 0.43, 0.31], [0.29, 0.55, 0.52]],
    books: ['BOOKS', [0.36, 0.29, 0.54], [0.49, 0.36, 0.69]],
    cafe: ['CAFE', [0.26, 0.46, 0.44], [0.27, 0.64, 0.63]],
    bar: ['BAR', [0.50, 0.25, 0.39], [0.68, 0.26, 0.47]],
    clinic: ['CARE', [0.65, 0.71, 0.66], [0.33, 0.67, 0.65]],
    studio: ['STUDIO', [0.68, 0.46, 0.29], [0.73, 0.54, 0.26]],
    police: ['POLICE', [0.24, 0.35, 0.56], [0.30, 0.53, 0.82]],
    hospital: ['HOSPITAL', [0.68, 0.72, 0.75], [0.87, 0.31, 0.37]],
    dispensary: ['DISPENSARY', [0.25, 0.47, 0.35], [0.49, 0.74, 0.43]],
    florist: ['FLORIST', [0.64, 0.38, 0.47], [0.68, 0.64, 0.36]],
    tailor: ['TAILOR', [0.52, 0.32, 0.45], [0.67, 0.49, 0.37]],
    records: ['RECORDS', [0.37, 0.30, 0.63], [0.72, 0.31, 0.58]],
    pharmacy: ['PHARMACY', [0.61, 0.72, 0.68], [0.24, 0.63, 0.57]],
    salon: ['SALON', [0.72, 0.45, 0.42], [0.42, 0.51, 0.73]],
    laundry: ['LAUNDRY', [0.40, 0.60, 0.72], [0.77, 0.81, 0.77]],
    tea: ['TEA', [0.48, 0.53, 0.34], [0.69, 0.55, 0.30]],
    gallery: ['GALLERY', [0.69, 0.60, 0.52], [0.39, 0.39, 0.50]],
    arcade: ['ARCADE', [0.38, 0.25, 0.49], [0.79, 0.32, 0.55]],
    library: ['LIBRARY', [0.61, 0.46, 0.30], [0.35, 0.49, 0.45]],
    gym: ['FITNESS', [0.37, 0.52, 0.56], [0.83, 0.49, 0.32]],
    post: ['POST', [0.57, 0.39, 0.31], [0.63, 0.35, 0.29]],
    repair: ['REPAIR', [0.50, 0.50, 0.38], [0.72, 0.53, 0.24]],
    club: ['CLUB', [0.32, 0.23, 0.49], [0.75, 0.28, 0.66]],
    dance: ['DANCE', [0.35, 0.26, 0.54], [0.33, 0.71, 0.70]],
    karaoke: ['KARAOKE', [0.57, 0.26, 0.48], [0.83, 0.44, 0.67]],
    lounge: ['LOUNGE', [0.45, 0.29, 0.36], [0.77, 0.53, 0.36]],
    music: ['MUSIC', [0.35, 0.37, 0.58], [0.42, 0.69, 0.85]],
    comedy: ['COMEDY', [0.59, 0.35, 0.45], [0.85, 0.55, 0.34]],
    cinema: ['CINEMA', [0.48, 0.28, 0.40], [0.79, 0.35, 0.30]],
    theatre: ['THEATRE', [0.51, 0.22, 0.30], [0.78, 0.52, 0.23]],
    cocktail: ['COCKTAIL', [0.45, 0.24, 0.38], [0.76, 0.43, 0.57]],
    jazz: ['JAZZ', [0.44, 0.30, 0.25], [0.81, 0.55, 0.32]],
    pub: ['PUB', [0.39, 0.29, 0.24], [0.61, 0.45, 0.30]],
  };
  const colors = floorColors;

  const deckT = 0.23;
  const clamp = value => Math.min(1, Math.max(0, value));
  const slab = (x0, x1, z0, z1, color, floor, floorY, material) => {
    if (x1 - x0 < 1e-4 || z1 - z0 < 1e-4) return;
    box((x0 + x1) / 2, floorY - deckT / 2, (z0 + z1) / 2, x1 - x0, deckT, z1 - z0, color, floor, material);
  };

  function addWeave(lot, floor, floorY, accent) {
    const { x: cx, z: cz, width: bw, depth: bd, height: h, weaveFace: face } = lot;
    const alongX = face % 2 === 0;
    const span = alongX ? bw : bd;
    if (span < 1.2 || h < 1.05) return;
    const count = span > 2.15 ? 6 : 5;
    const patch = span * 0.66;
    const pitch = patch / count;
    const stripeW = Math.min(0.1, pitch * 0.42);
    const stripeH = h * 0.56;
    const normalX = face === 1 ? 1 : face === 3 ? -1 : 0;
    const normalZ = face === 2 ? 1 : face === 0 ? -1 : 0;
    const faceDist = alongX ? bd / 2 : bw / 2;
    const stripePush = faceDist + 0.07;
    for (let stripe = 0; stripe < count; stripe++) {
      const offset = -patch / 2 + pitch * (stripe + 0.5);
      const base = stripe % 2 === 0 ? accent : hem;
      const strand = base.map(value => clamp(value * (0.83 + stripe * 0.04)));
      box(
        cx + (alongX ? offset : normalX * stripePush),
        floorY + h * 0.5,
        cz + (alongX ? normalZ * stripePush : offset),
        alongX ? stripeW : 0.03,
        stripeH,
        alongX ? 0.03 : stripeW,
        strand,
        floor,
      );
    }
  }

  const facade = {
    housing: [0.66, 0.41, 0.31],
    office: [0.47, 0.49, 0.52],
    retail: [0.58, 0.32, 0.26],
    leisure: [0.34, 0.43, 0.36],
  };
  const warmGlass = [
    [1.00, 0.52, 0.18], [1.00, 0.72, 0.28], [1.00, 0.88, 0.42], [0.95, 0.95, 0.55],
    [0.62, 0.95, 0.32], [0.28, 0.92, 0.48], [0.18, 0.88, 0.72], [0.22, 0.78, 0.95],
    [0.32, 0.55, 1.00], [0.48, 0.38, 1.00], [0.72, 0.32, 0.98], [0.92, 0.28, 0.82],
    [1.00, 0.30, 0.55], [1.00, 0.42, 0.38], [0.85, 0.95, 0.38], [0.45, 0.95, 0.88],
    [0.95, 0.62, 0.95], [0.55, 0.82, 0.55], [0.82, 0.55, 0.28], [0.35, 0.42, 0.72],
  ];
  const newBuildingHeights = {
    condo: 2.44, hotel: 2.32, motel: 1.19, hostel: 1.78, restaurant: 1.52,
    casino: 1.85, townHall: 1.79, electrical: 1.15, waterWorks: 1.28,
  };
  const buildingHeights = { bakery: 1.51, market: 1.26, books: 2.62, cafe: 1.35, bar: 2.00, police: 1.49,
    dispensary: 1.61, florist: 1.21, records: 2.22, pharmacy: 1.67, laundry: 1.28, gallery: 2.54, library: 2.43,
    lofts: 2.58, walkup: 2.29, courtyard: 1.62, duplex: 1.78, rowhouse: 1.88, gardenFlats: 1.38, mewsHome: 1.36,
    ...newBuildingHeights };
  const facadeMaterials = {
    bakery: 'brick', books: 'brick', bar: 'brick', rowhouse: 'brick', walkup: 'brick', lofts: 'brick',
    police: 'stone', hospital: 'tile', library: 'stone', post: 'stone', courtyard: 'stone',
    cafe: 'timber', tea: 'timber', florist: 'timber', lounge: 'timber', pub: 'timber',
    office: 'concrete', gallery: 'concrete', cinema: 'concrete',
    repair: 'metal', studio: 'metal', music: 'metal', club: 'metal', dance: 'metal',
    market: 'tile', dispensary: 'tile', clinic: 'tile', pharmacy: 'tile', laundry: 'tile',
    condo: 'concrete', hotel: 'stone', motel: 'concrete', hostel: 'brick', restaurant: 'timber',
    casino: 'tile', townHall: 'stone', electrical: 'metal', waterWorks: 'concrete',
  };
  const fallbackMaterials = {
    housing: ['brick', 'stone', 'timber', 'concrete'],
    office: ['concrete', 'stone', 'brick', 'metal'],
    retail: ['tile', 'timber', 'brick', 'concrete'],
    leisure: ['brick', 'timber', 'concrete', 'tile'],
  };

  function addRoofEquipment(lot, y, stepped) {
    const { floor, x, z, width, depth, kind } = lot;
    const unitX = stepped ? x : x - width * 0.24;
    const unitZ = z + depth * 0.18;
    const unitW = Math.min(width * 0.44, 0.90);
    const signal = lot.late ? magentaSignal : cyanSignal;
    box(unitX, y + 0.03, unitZ, unitW + 0.13, 0.06, 0.59, machineDark, floor);
    box(unitX, y + 0.14, unitZ, unitW, 0.20, 0.50, machineSteel, floor, wallMaterial.metal);
    box(unitX, y + 0.24, unitZ, 0.36, 0.04, 0.36, machineDark, floor);
    box(unitX, y + 0.265, unitZ, 0.32, 0.014, 0.32, bladeSteel, floor, fanMaterial.roof);
    box(unitX, y + 0.273, unitZ, 0.068, 0.04, 0.068, machineDark, floor);
    box(unitX, y + 0.16, unitZ + 0.258, unitW * 0.66, 0.026, 0.016, signal, floor, 1);
    box(unitX, y + 0.10, unitZ - 0.45, 0.19, 0.14, 0.49, machineSteel, floor);
    box(unitX + 0.20, y + 0.10, unitZ - 0.65, 0.55, 0.14, 0.19, machineSteel, floor);
    box(unitX + 0.46, y + 0.12, unitZ - 0.65, 0.16, 0.19, 0.22, machineDark, floor);
    if (kind === 'repair' || kind === 'studio' || lot.late) {
      const pipeX = unitX - unitW * 0.48;
      box(pipeX, y + 0.10, unitZ - 0.43, 0.052, 0.052, 0.50, [0.73, 0.45, 0.27], floor);
      box(pipeX, y + 0.25, unitZ - 0.65, 0.082, 0.38, 0.082, machineSteel, floor);
      box(pipeX, y + 0.44, unitZ - 0.65, 0.13, 0.06, 0.13, machineDark, floor);
    }
  }

  function addWallEquipment(face, alongX, offset, y, width, signal) {
    const rotorSize = Math.min(0.25, width * 0.68);
    face(offset, y, 0.088, width, 0.30, 0.17, machineSteel, wallMaterial.metal);
    face(offset, y, 0.179, rotorSize + 0.027, rotorSize + 0.027, 0.022, machineDark);
    face(offset, y, 0.196, rotorSize, rotorSize, 0.012, bladeSteel, alongX ? fanMaterial.alongX : fanMaterial.alongZ);
    face(offset, y, 0.207, 0.050, 0.050, 0.020, machineDark);
    face(offset, y - 0.122, 0.182, width * 0.68, 0.019, 0.024, signal, 1);
    face(offset - width * 0.39, y - 0.21, 0.055, 0.045, 0.18, 0.065, [0.69, 0.41, 0.29]);
  }
  const frontBays = { bakery: 3, market: 2, books: 3, cafe: 2, bar: 2, police: 3, dispensary: 2, florist: 3, records: 2, laundry: 4 };

  function addBuilding(lot, floor, floorY, accent, frontage) {
    const { x, z, width, depth, use, kind } = lot;
    const kit = fronts[kind] ?? fronts[use==='housing'?'home':'shop'];
    const business = businesses[kind];
    const variant = (lot.id * 13 + floor * 7) % 4;
    const texture = wallMaterial[facadeMaterials[kind] ?? fallbackMaterials[use][variant]];
    const signatureHeight = buildingHeights[kind];
    const height = signatureHeight === undefined
      ? Math.min(2.88, lot.height + (frontage ? 0.62 : 0))
      : signatureHeight + (variant - 1.5) * 0.09 +
        (kind in newBuildingHeights ? ((lot.tier ?? 1) - 1) * 0.12 : 0);
    const shift = (lot.id % 7 - 3) * 0.04;
    const wall = (business?.[1] ?? facade[use]).map((value, channel) =>
      value * (business ? 0.80 : 0.66) + accent[channel] * (business ? 0.20 : 0.34) + shift * 0.5);
    const trim = kit.frame.slice(6);
    const paint = kit.eave.slice(6);
    for(let i=0;i<3;i++)wall[i]=wall[i]*.58+paint[i]*.22+kit.pier0[i+6]*.20;
    const commercial = use === 'retail' || use === 'leisure';
    const plaqueY = Math.min(height - 0.18, commercial ? 1.31 : 1.48);
    const nightlife = Boolean(business && lot.late && use === 'leisure');
    const hasOpenSign = posters && (use === 'retail' || nightlife);
    const frontAlongX = lot.face % 2 === 0;
    const frontSign = lot.face === 0 || lot.face === 3 ? -1 : 1;
    const frontSpan = frontAlongX ? width : depth;
    const frontDepth = frontAlongX ? depth : width;
    const doorOffset = frontSpan * 0.23;
    const doorWidth = Math.min(0.57, frontSpan * 0.36);
    const doorHeight = 0.83;
    const recess = 0.23;
    const lowerWall = (from, to, inset = 0) => {
      const along = (from + to) / 2;
      const across = -frontSign * inset / 2;
      box(x + (frontAlongX ? along : across), floorY + doorHeight / 2, z + (frontAlongX ? across : along),
        frontAlongX ? to - from : frontDepth - inset, doorHeight, frontAlongX ? frontDepth - inset : to - from, wall, floor, texture);
    };
    lowerWall(-frontSpan / 2, doorOffset - doorWidth / 2);
    lowerWall(doorOffset - doorWidth / 2, doorOffset + doorWidth / 2, recess);
    lowerWall(doorOffset + doorWidth / 2, frontSpan / 2);
    box(x, floorY + (height + doorHeight) / 2, z, width, height - doorHeight, depth, wall, floor, texture);
    box(x, floorY + height - 0.034, z, width + 0.10, 0.10, depth + 0.10, trim, floor);
    box(x, floorY + height + 0.014, z, width * 0.92, 0.038, depth * 0.92, wall, floor);
    snowOn(x, floorY + height + 0.033, z, width * 0.92, depth * 0.92, floor, 0.15);
    if (variant === 1) {
      box(x, floorY + height + 0.075, z, width * 0.84, 0.15, depth * 0.96, trim, floor);
      box(x, floorY + height + 0.175, z, width * 0.55, 0.10, depth * 0.90, wall, floor);
      snowOn(x, floorY + height + 0.225, z, width * 0.55, depth * 0.90, floor, 0.10);
    } else if (variant === 2) {
      box(x, floorY + doorHeight + 0.035, z, width + 0.065, 0.07, depth + 0.065, trim, floor);
    } else if (variant === 3) {
      box(x, floorY + height - 0.22, z, width + 0.065, 0.07, depth + 0.065, trim, floor);
    }
    if (use === 'office') {
      box(x + width * 0.15, floorY + height + 0.11, z, width * 0.35, 0.20, depth * 0.36, trim, floor);
    }
    if (kind === 'bakery') {
      box(x - width * 0.28, floorY + height + 0.28, z, 0.24, 0.56, 0.28, trim, floor);
      box(x - width * 0.28, floorY + height + 0.55, z, 0.34, 0.09, 0.38, wall, floor);
      for (let puff = 0; puff < 5; puff++) {
        box(x - width * 0.28, floorY + height + 0.61, z, 0.12, (puff + 0.5) / 5, 0.12, [0.77, 0.78, 0.77], floor, bakerySmoke);
      }
    } else if (kind === 'market') {
      box(x, floorY + height + 0.07, z, width * 0.92, 0.12, depth * 0.91, [0.37, 0.56, 0.32], floor);
      snowOn(x, floorY + height + 0.13, z, width * 0.92, depth * 0.91, floor, 0.11);
    } else if (kind === 'cafe') {
      box(x, floorY + height + 0.07, z, width + 0.08, 0.11, depth + 0.11, [0.63, 0.69, 0.60], floor);
      snowOn(x, floorY + height + 0.125, z, width + 0.08, depth + 0.11, floor, 0.11);
    } else if (kind === 'police') {
      const towerX = x - width * 0.23;
      box(towerX, floorY + height + 0.35, z, width * 0.44, 0.70, depth * 0.45, [0.22, 0.32, 0.50], floor);
      box(towerX, floorY + height + 0.71, z, width * 0.51, 0.08, depth * 0.51, trim, floor);
      box(towerX, floorY + height + 0.83, z, 0.12, 0.16, 0.12, [0.32, 0.57, 0.96], floor, 1);
    } else if (kind === 'studio') {
      box(x, floorY + height + 0.14, z, width * 0.61, 0.25, depth * 0.25, [0.48, 0.66, 0.72], floor);
    } else if (kind === 'townHall') {
      box(x, floorY + height + 0.25, z, width * 0.35, 0.50, depth * 0.33, [0.72, 0.66, 0.57], floor);
      box(x, floorY + height + 0.52, z, width * 0.42, 0.10, depth * 0.40, [0.37, 0.56, 0.53], floor);
      box(x, floorY + height + 0.68, z, 0.04, 0.30, 0.04, bladeSteel, floor);
    } else if (kind === 'electrical' || kind === 'waterWorks') {
      const water = kind === 'waterWorks';
      for (const side of [-1, 1]) {
        const tankX = x + side * width * 0.24;
        const tankWidth = width * 0.33;
        box(tankX, floorY + height + 0.22, z, tankWidth, 0.44, depth * 0.52, machineSteel, floor);
        box(tankX, floorY + height + 0.46, z, tankWidth * 1.05, 0.08, depth * 0.55, bladeSteel, floor);
        for (let band = 0; band < 3; band++) {
          box(tankX, floorY + height + 0.14 + band * 0.12, z, tankWidth * 1.10, 0.042, depth * 0.55,
            water ? [0.28, 0.67, 0.73] : machineDark, floor);
        }
        if (!water) box(tankX, floorY + height + 0.60, z, 0.065, 0.24, 0.065, outerGlow, floor);
      }
      if (water) box(x, floorY + height + 0.34, z, width * 0.30, 0.08, 0.08, cyanSignal, floor);
    }
    const roofRise = Math.max(variant === 1 ? 0.225 : 0.047, kind === 'cafe' ? 0.125 : kind === 'market' ? 0.13 : 0);
    if (height + roofRise + 0.48 < floorHeight - 0.24 && !['police', 'bakery'].includes(kind) &&
        (kind === 'repair' || kind === 'studio' || lot.late || lot.id % 4 === 0)) {
      addRoofEquipment(lot, floorY + height + roofRise, variant === 1);
    }

    const rows = dwellingFloors(lot).length || (height > 2.1 || (height > 1.73 && signatureHeight === undefined) ? 2 : 1);
    for (let side = 0; side < 4; side++) {
      const alongX = side % 2 === 0;
      const sign = side === 0 || side === 3 ? -1 : 1;
      const readingDirection = alongX ? sign : -sign;
      const span = alongX ? width : depth;
      const base = (alongX ? depth : width) / 2;
      const face = (offset, y, push, w, h, thickness, color, material) => {
        box(x + (alongX ? offset : sign * (base + push)), floorY + y,
          z + (alongX ? sign * (base + push) : offset), alongX ? w : thickness, h,
          alongX ? thickness : w, color, floor, material);
      };
      const standardBay = kind === 'market' || kind === 'studio' ? 1 : commercial ? 0.62 : 0.53;
      const bayWidth = standardBay * [1, 0.83, 1.14, 1.27][variant];
      const isFront = side === lot.face;
      // Fit normalized Sculta parts to the actual lot and its door clearance.
      for(const [id,[a,b,c,w,h,d,...rgb]] of Object.entries(kit)){
        if(/^(pier|base|cap)/.test(id)){
          face(a*span,b*height,c,w*span,h*height,d,rgb);
        }else if(id==='eave'||id==='lip'){
          face(a*span,height+b,c,w*span,h,d,rgb);
        }
      }
      const bays = (isFront ? frontBays[kind] : undefined) ?? Math.max(2, Math.floor(span / bayWidth));
      const pitch = span / (bays + 0.44);
      for (let row = 0; row < rows; row++) {
        const displayRow = commercial && row === 0;
        const y = displayRow ? Math.min(height * 0.34, 0.64) : height * (rows === 1 ? 0.51 : 0.32 + row * 0.37);
        const windowH = Math.min(displayRow ? 0.76 : 0.55, height * 0.44) * (variant === 1 ? 1.15 : 1);
        for (let bay = 0; bay < bays; bay++) {
          const offset = (bay - (bays - 1) / 2) * pitch;
          if (isFront && rows > 1 && row === rows - 1 && bay === bays - 1 && (!business || y > plaqueY + 0.23) &&
              (use !== 'housing' ? lot.id % 3 !== 1 : lot.id % 4 === 0)) {
            addWallEquipment(face, alongX, offset, y, Math.min(pitch * 0.82, 0.54), lot.late ? magentaSignal : cyanSignal);
            continue;
          }
          const key = (lot.id * 47 + side * 19 + bay * 13 + row * 29 + floor * 7) % warmGlass.length;
          const shift = ((lot.id * 3 + bay * 5 + row) % 7) * 0.03;
          const glass = key%4===0 ? [1,.71,.38] : [.23,.38,.45];
          const tint = glass.map((v,i)=>v*.83+warmGlass[key][i]*.17+shift*.14);
          const paneWidth = pitch * (kind === 'cafe' || kind === 'market' ? 0.76 : kind === 'bar' || kind === 'books' ? 0.49 : variant === 3 ? 0.70 : 0.63);
          const openPane = hasOpenSign && side === lot.face && displayRow && bay === 0;
          if (isFront && !openPane && y - windowH / 2 < doorHeight &&
              Math.abs(offset - doorOffset) < (pitch * 0.80 + doorWidth) / 2 + 0.035) continue;
          face(offset, y, 0.017, pitch * 0.80, windowH + 0.08, 0.035, trim);
          if (openPane) {
            const material = lot.late ? lateOpenSignMaterial : openSignMaterial;
            const ink = kind === 'bar' ? [0.93, 0.24, 0.63]
              : kind === 'dispensary' ? [0.46, 0.91, 0.36]
              : kind === 'cafe' ? [0.95, 0.62, 0.28] : [0.20, 0.86, 0.94];
            const paper = [0.12 + (lot.id % 5) * 0.03, 0.11, 0.16];
            const band = ink.map((channel, i) => channel * 0.55 + accent[i] * 0.45);
            face(offset, y, 0.039, paneWidth, windowH, 0.024, paper);
            face(offset, y, 0.055, paneWidth * 0.92, windowH * 0.90, 0.018, paper, material);
            face(offset, y + windowH * 0.28, 0.068, paneWidth * 0.78, windowH * 0.14, 0.012, band, material);
            face(offset - readingDirection * paneWidth * 0.22, y - windowH * 0.08, 0.074,
              paneWidth * 0.28, windowH * 0.34, 0.012, ink, material);
            face(offset + readingDirection * paneWidth * 0.18, y - windowH * 0.22, 0.070,
              paneWidth * 0.36, windowH * 0.08, 0.010, band.map(v => v * 0.75), material);
            face(offset + readingDirection * paneWidth * 0.18, y - windowH * 0.06, 0.070,
              paneWidth * 0.22, windowH * 0.06, 0.010, [0.88, 0.88, 0.84], material);
          } else {
            face(offset, y, 0.039, paneWidth, windowH, 0.024, tint, key % 4 === 0 ? 1 : 0);
            for(const [a,b,c,w,h,d,...rgb] of [kit.sill,kit.rail]){
              face(offset+a*pitch,y+b*windowH,c,pitch*w,h,d,rgb);
            }
            if(paneWidth>.31)face(offset,y,.063,.019,windowH,.024,kit.rail.slice(6));
            if (!isFront && row===0 && (kind==='bakery'||kind==='cafe'||kind==='restaurant'||kind==='hotel')) {
              for(const [id,[a,b,c,w,h,d,...rgb]] of Object.entries(kits.windowbox)){
                const lateral=offset+a*pitch, front=sign*(base+c);
                if(id.startsWith('leaf')){
                  sculpt(data,x+(alongX?lateral:front),floorY+y-windowH*.52+b,z+(alongX?front:lateral),
                    alongX?w*pitch:d,h,alongX?d:w*pitch,rgb,floor);
                }else face(lateral,y-windowH*.52+b,c,w*pitch,h,d,rgb);
              }
            }
            if ((use === 'housing' || use === 'office') && key % 3 === 0) {
              const cloth = [[0.76, 0.54, 0.50], [0.58, 0.70, 0.68], [0.82, 0.72, 0.55]][(lot.id + bay + row) % 3];
              for (const direction of [-1, 1]) {
                face(offset + direction * paneWidth * 0.37, y, 0.061, paneWidth * 0.19, windowH * 0.96, 0.012, cloth);
                face(offset + direction * paneWidth * 0.28, y + windowH * 0.17, 0.061, paneWidth * 0.12, windowH * 0.62, 0.012, hem);
                face(offset + direction * paneWidth * 0.36, y - windowH * 0.14, 0.070, paneWidth * 0.18, 0.024, 0.013, outerGlow);
              }
            } else if (key % 4 === 1) {
              for (let slat = 0; slat < 4; slat++) {
                face(offset, y + windowH * (0.38 - slat * 0.17), 0.057, paneWidth * 0.98, windowH * 0.065, 0.012, hem);
              }
            }
            if (use === 'housing' && (key % 3 === 0 || isFront && row === 0 && bay === 0)) {
              const sill = y - windowH * 0.52;
              face(offset, sill, 0.095, paneWidth * 0.89, 0.07, 0.13, [0.50, 0.29, 0.19]);
              face(offset, sill + 0.043, 0.095, paneWidth * 0.83, 0.043, 0.10, foliage);
              for (const [sprig, petal] of [[-1, [0.84, 0.44, 0.58]], [0, [0.93, 0.72, 0.34]], [1, [0.72, 0.53, 0.86]]]) {
                face(offset + sprig * paneWidth * 0.25, sill + 0.087, 0.087, 0.035, 0.040, 0.052, petal);
              }
              if ((lot.id + bay + row) % 2 === 0) {
                for (let leaf = 0; leaf < 3; leaf++) {
                  face(offset + paneWidth * 0.31 + (leaf % 2) * 0.035, sill - leaf * 0.070, 0.114,
                    0.049, 0.093, 0.045, leaf % 2 ? [0.41, 0.56, 0.24] : foliage);
                }
              }
            }
            if (use === 'housing' && isFront && key % 5 === 2) {
              const cordY = y + windowH * 0.29;
              face(offset, cordY, 0.113, paneWidth * 0.95, 0.009, 0.018, hem);
              const shirt = offset - paneWidth * 0.20;
              face(shirt, cordY - 0.083, 0.116, paneWidth * 0.17, 0.15, 0.023, [0.87, 0.82, 0.68]);
              face(shirt, cordY - 0.042, 0.116, paneWidth * 0.32, 0.063, 0.023, [0.87, 0.82, 0.68]);
              face(offset + paneWidth * 0.21, cordY - 0.066, 0.113, paneWidth * 0.28, 0.12, 0.021, [0.52, 0.67, 0.79]);
            }
          }
          if (commercial && row === 0 && !openPane) {
            face(offset, y - windowH * 0.27, 0.055, pitch * 0.64, 0.035, 0.026, trim);
          }
        }
      }
      if (side === lot.face) {
        // Give each frontage a silhouette that reads from the promenade and above.
        const stone = [0.93, 0.81, 0.62], brass = [1, 0.62, 0.22];
        const ink = [0.13, 0.21, 0.26], jade = [0.19, 0.55, 0.46];
        const roof = height + roofRise;
        const room = floorHeight - 0.14 - roof;
        const ridge = (offset, y, w, h, d, tint) => face(offset, roof + y, -base, w, h, d, tint);
        const theatre = ['theatre', 'casino', 'arcade', 'bar'].includes(kind);
        const care = ['hospital', 'clinic', 'pharmacy'].includes(kind);
        const gable = ['home', 'rowhouse', 'bakery', 'hostel', 'restaurant'].includes(kind);
        const glass = ['studio', 'studios', 'lofts', 'gallery', 'gym', 'office'].includes(kind);
        if (gable && room > 0.22) {
          const count = kind === 'rowhouse' ? 2 : 1;
          const step = Math.min(0.08, room / 7);
          const tile = kind === 'restaurant' ? jade : kind === 'home' ? ink : [0.63, 0.22, 0.13];
          for (let j = 0; j < count; j++) {
            const offset = ((j + 0.5) / count - 0.5) * span;
            const run=span/count*.52,rise=step*5.7;
            ridge(offset,-roofRise/2,span/count,roofRise,base*2,wall);
            for(const side of [-1,1]){
              const slope=-side*rise/run;
              ridge(offset+side*run/2,rise/2,run,.082,base*2+.14,tile);
              data[data.length-1]=(alongX?4:8)+slope;
              for(let row=1;row<=4;row++){
                ridge(offset+side*run*row/5,rise*(1-row/5)+.053,.041,.039,base*2+.15,tile.map(v=>v*1.18));
              }
            }
            ridge(offset,rise+.035,.108,.10,base*2+.18,kit.eave.slice(6));
            for(let i=0;i<7;i++){
              const h=rise*(1-i/7);
              ridge(offset,h/2,run*2*(i+.52)/7,h,base*2,wall);
            }
          }
        } else if (glass && room > 0.11) {
          const rise = Math.min(room, 0.34);
          const count = kind === 'office' ? 1 : 3;
          for (let i = 0; i < count; i++) {
            const offset = ((i + 0.5) / count - 0.5) * span;
            ridge(offset, rise / 2, span * 0.74 / count, rise, base * 1.54, [0.34, 0.67, 0.73]);
            ridge(offset, rise, span * 0.80 / count, 0.045, base * 1.60, ink);
          }
        } else if (['cafe','market','flats','condo','hotel','motel'].includes(kind) && room > 0.16) {
          for (const edge of [-1,1]) {
            ridge(span * edge * 0.38, 0.05, span * 0.16, 0.10, base * 1.74, stone);
            for (let j = -2; j <= 2; j++) {
              const h = Math.min(room - 0.1, j % 2 ? 0.13 : 0.22);
              face(span * edge * 0.38, roof + 0.1 + h / 2, base * (j * 0.33 - 1),
                span * 0.14, h, base * 0.32, j % 2 ? jade : [0.48,0.67,0.26]);
            }
          }
        }
        if (care) {
          const mint = kind === 'pharmacy' ? jade : [0.84,0.29,0.22];
          face(-span * 0.29, height - 0.14, 0.09, 0.54, 0.54, 0.16, ink);
          for (const w of [0.13,0.4]) face(-span * 0.29, height - 0.14, 0.18, w, 0.53-w, 0.04, mint);
        } else if (theatre) {
          const neon = kind === 'arcade' ? [0.25,0.96,0.91] : [1,0.36,0.42];
          const y = height - 0.06;
          face(0, y, 0.13, span, 0.22, 0.28, ink);
          for (const edge of [-1,1]) face(0, y+edge*0.103, 0.28, span, 0.034, 0.04, neon);
          for (let i=-5;i<=5;i++) face(span*i*0.085,y,0.29,0.055,0.055,0.05,brass);
          for (let i=-2;i<=2;i++) {
            const h = Math.min(0.38, floorHeight-y-0.12)*(1-Math.abs(i)*0.27);
            face(i*0.12,y+h/2,0.09,0.11,h,0.11,i%2 ? ink : neon);
          }
        } else if (['townHall','hotel','police','office'].includes(kind)) {
          for (const edge of [-1,1]) {
            face(edge*span*0.46,height/2,0.064,0.10,height,0.13,stone);
            face(edge*span*0.46,height-0.12,0.08,0.16,0.12,0.18,brass);
          }
        } else if (['shop','salon','textiles','furniture','market','cafe'].includes(kind)) {
          const paint = {shop:brass,salon:[0.96,0.47,0.51],textiles:[0.62,0.42,0.77],
            furniture:[0.72,0.39,0.18],market:jade,cafe:ink}[kind];
          const y = height - 0.07;
          face(-span*0.38,y,0.19,0.07,0.07,0.38,ink);
          for(let j=0;j<4;j++) face(-span*0.38,y-0.10-j*0.085,0.24,0.09,0.085,0.27,j%2 ? stone : paint);
        }
        if (kind === 'condo' || kind === 'hotel') {
          for (const row of [0.52, 0.77]) {
            const balconyWidth = span * (kind === 'condo' ? 0.74 : 0.43);
            const y = height * row;
            face(0, y, 0.13, balconyWidth, 0.075, 0.30, trim);
            face(0, y + 0.14, 0.25, balconyWidth, 0.045, 0.04, bladeSteel);
            for (const post of [-0.47, 0, 0.47]) {
              face(post * balconyWidth, y + 0.07, 0.25, 0.032, 0.15, 0.036, bladeSteel);
            }
          }
        } else if (kind === 'motel' || kind === 'hostel' || kind === 'casino' || kind === 'restaurant') {
          const canopyColor = business[2];
          const canopyY = kind === 'motel' ? 0.91 : 1.28;
          face(0, canopyY, 0.18, span * 0.88, 0.10, 0.38, canopyColor);
          for (const post of [-0.39, 0.39]) {
            face(span * post, kind === 'casino' ? canopyY - 0.11 : canopyY * 0.5, 0.30, 0.055,
              kind === 'casino' ? 0.065 : canopyY, 0.055, canopyColor, kind === 'casino' ? 1 : 0);
          }
        } else if (kind === 'townHall') {
          for (const post of [-0.38, -0.22, 0.38]) {
            face(span * post, 0.61, 0.10, 0.09, 1.17, 0.13, [0.74, 0.70, 0.61]);
          }
          face(0, 1.22, 0.10, span * 0.91, 0.10, 0.17, trim);
        }
        if (kind === 'books' || kind === 'bar') {
          const pilasterHeight = kind === 'books' ? height - 0.12 : height - 0.31;
          for (const side of [-1, 1]) {
            face(side * span * 0.44, pilasterHeight / 2, 0.025, 0.082, pilasterHeight, 0.115, trim);
          }
        }
        const recessedOpen = variant === 1 && commercial;
        face(doorOffset, 0.40, -recess + 0.018, doorWidth * 0.95, 0.77, 0.026, recessedOpen ? [0.075, 0.095, 0.13] : [0.14, 0.15, 0.20]);
        if (recessedOpen) {
          face(doorOffset + doorWidth * 0.39, 0.40, -0.084, 0.044, 0.76, 0.16, accent);
        } else {
          face(doorOffset - doorWidth * 0.14, 0.48, -recess + 0.038, doorWidth * 0.56, 0.52, 0.021, [0.91, 0.70, 0.44], 1);
        }
        face(doorOffset, 0.024, -0.05, doorWidth, 0.044, 0.32, stone);
        for (const direction of [-1, 1]) {
          face(doorOffset + direction * (doorWidth / 2 + 0.028), 0.425, 0.035, 0.055, 0.85, 0.095, accent);
        }
        face(doorOffset, 0.856, 0.035, doorWidth + 0.11, 0.075, 0.10, trim);
        face(doorOffset, 0.881, 0.094, 0.10, 0.052, 0.05, nightlife ? business[2] : outerGlow, 1);
        if (business) {
          const [, , trimColor] = business;
          const label = kind==='bakery'?'BAKERY':business[0];
          const plaqueWidth = Math.min(2.0, span * 0.89);
          const cell = Math.min(0.060, plaqueWidth / (label.length * 4 + 1));
          const style = ['bakery', 'books', 'theatre', 'textiles', 'furniture'].includes(kind) ? 'serif'
            : nightlife || ['salon', 'cafe', 'arcade'].includes(kind) ? 'italic' : 'block';
          const letterHeight = Math.min(1.64, 0.051 / cell);
          const ink = style === 'italic' ? [0.99, 0.74, 0.92] : [0.98, 0.91, 0.67];
          for(const [a,b,c,w,h,d,...rgb] of [kit.plaque,kit.line0,kit.line1]){
            face(a*plaqueWidth,plaqueY+b,c,w*plaqueWidth,h,d,rgb);
          }
          if(kind==='bakery'){
            for(const [id,[a,b,c,w,h,d,...rgb]] of Object.entries(kits.bakery)){
              if(!/^(shelf|loaf)/.test(id))continue;
              if(id.startsWith('shelf'))face(a*span/1.9,b,c-1.79,w*span/1.9,h,d,rgb);
              else {
                const offset=a*span/1.9, push=sign*(base+c-1.79);
                const length=w*span/1.9;
                sculpt(data,x+(alongX?offset:push),floorY+b,z+(alongX?push:offset),
                  alongX?length:d,h,alongX?d:length,rgb,floor);
              }
            }
          }
          letterPixels(label, cell, (offset, y, glyphWidth, glyphHeight) => {
            face(readingDirection * offset, plaqueY + y * letterHeight, 0.130,
              cell * glyphWidth * 1.03, cell * glyphHeight * letterHeight, 0.017, ink, signLetterMaterial);
          }, style);
          if (kind === 'police' || kind === 'clinic') {
            for (const side of [-1, 1]) {
              face(side * plaqueWidth * 0.55, plaqueY - 0.36, 0.09, 0.098, 0.22, 0.085, lampPost);
              face(side * plaqueWidth * 0.55, plaqueY - 0.36, 0.14, 0.074, 0.14, 0.065, trimColor, 1);
            }
          } else if (kind === 'hospital') {
            const cross = span * -0.34;
            face(cross, plaqueY + 0.30, 0.085, 0.25, 0.25, 0.065, machineDark);
            face(cross, plaqueY + 0.30, 0.125, 0.18, 0.052, 0.023, trimColor, 1);
            face(cross, plaqueY + 0.30, 0.125, 0.052, 0.18, 0.023, trimColor, 1);
          } else if (kind === 'theatre' || kind === 'arcade') {
            const display = -span * 0.24;
            const cabinet = kind === 'arcade';
            face(display, 0.48, 0.09, span * 0.24, 0.50, 0.10, machineDark);
            face(display, cabinet ? 0.58 : 0.49, 0.154, span * 0.19, cabinet ? 0.19 : 0.39, 0.026, trimColor, 1);
            if (cabinet) {
              face(display, 0.41, 0.17, span * 0.20, 0.048, 0.093, cyanSignal);
            } else {
              for (const side of [-1, 1]) face(display + side * span * 0.045, 0.49, 0.178,
                span * 0.065, 0.36, 0.020, [0.66, 0.23, 0.31]);
            }
          } else if (kind === 'textiles') {
            const rack = -span * 0.24;
            face(rack, 0.69, 0.14, span * 0.38, 0.035, 0.06, hem);
            for (const [slot, tint] of [[-1, [0.79, 0.32, 0.29]], [0, [0.34, 0.63, 0.65]], [1, [0.88, 0.67, 0.35]]]) {
              const center = rack + slot * span * 0.11;
              const length = 0.34 + slot * 0.055;
              face(center, 0.67 - length / 2, 0.151, span * 0.095, length, 0.026, tint);
              for (const stripe of [0.10, 0.16]) {
                face(center, 0.67 - length + stripe, 0.17, span * 0.095, 0.025, 0.012, [0.88, 0.81, 0.67]);
              }
            }
          } else if (kind === 'furniture') {
            const display = -span * 0.24;
            face(display, 0.27, 0.105, span * 0.34, 0.24, 0.08, trimColor);
            face(display, 0.19, 0.18, span * 0.34, 0.10, 0.19, trimColor);
            for (const side of [-1, 1]) {
              face(display + side * span * 0.15, 0.24, 0.18, span * 0.05, 0.13, 0.19, trimColor);
              face(display + side * span * 0.13, 0.10, 0.22, 0.039, 0.08, 0.045, hem);
              face(display + side * span * 0.08, 0.295, 0.165, span * 0.10, 0.10, 0.04, outerGlow);
            }
          } else if (kind === 'salon') {
            const pole = -span * 0.42;
            face(pole, 0.74, 0.13, 0.106, 0.42, 0.10, machineDark);
            const stripes = [[0.77, 0.26, 0.31], [0.92, 0.88, 0.79], trimColor];
            for (let row = 0; row < 8; row++) {
              for (let column = 0; column < 3; column++) {
                face(pole + (column - 1) * 0.029, 0.578 + row * 0.046, 0.185,
                  0.029, 0.046, 0.026, stripes[(row + column) % stripes.length]);
              }
            }
          } else if (kind === 'market' || kind === 'books' || kind === 'florist') {
            // A shallow display on the window side, clear of the doorway.
            face(-span * 0.24, 0.15, 0.095, span * 0.34, 0.09, 0.15, hem);
            for (const [slot, tint] of [[-1, [0.81, 0.40, 0.18]], [0, [0.35, 0.57, 0.34]], [1, [0.63, 0.38, 0.54]]]) {
              const center = span * (-0.24 + slot * 0.10);
              face(center, 0.24, 0.095, span * 0.08, 0.10, 0.12, tint);
              if (kind === 'florist') face(center, 0.32, 0.095, span * 0.09, 0.075, 0.12, [0.56, 0.69, 0.29]);
              if (kind === 'market') {
                for (const piece of [-1, 0, 1]) {
                  face(center + piece * span * 0.019, 0.305 + (piece === 0 ? 0.02 : 0), 0.12,
                    span * 0.022, 0.055, 0.064, tint.map((channel, index) => mix(channel, outerGlow[index], 0.25)));
                }
              }
            }
          }
        }
      }
      if (commercial && side === lot.face) {
        const awningY = business ? Math.max(.975,plaqueY-.21) : Math.min(height*.83,1.28);
        const canopyWidth=Math.min(span*.89,2.55);
        for(const [id,[a,b,c,w,h,d,...rgb]] of Object.entries(kit)){
          if(!/^(awning|hem|bulb)/.test(id))continue;
          face(a*canopyWidth,awningY+b,c,w*canopyWidth,h,d,rgb,id.startsWith('bulb')?1:0);
        }
      }
    }
    if (lot.weave && lot.id % 5 === 0) addWeave(lot, floor, floorY, wall);
  }

  function addBaseballDiamond(lot, floorY) {
    const { x, z, width, depth, floor, field } = lot;
    const size = Math.min(field.width, field.depth);
    const infieldZ = z + field.depth * 0.08;
    const dirt = [0.67, 0.42, 0.25];
    const chalk = [0.92, 0.92, 0.81];
    box(x, floorY + 0.01, z, width, 0.02, depth, [0.25, 0.46, 0.28], floor, sportsSurfaceMaterial);
    for (let step = -7; step <= 7; step++) {
      box(x, floorY + 0.024, infieldZ + step * size * 0.05,
        size * (0.78 - Math.abs(step) * 0.10), 0.012, size * 0.05, dirt, floor);
    }
    for (const [dx, dz] of [[0, 0.36], [-0.36, 0], [0, -0.36], [0.36, 0]]) {
      box(x + dx * size, floorY + 0.038, infieldZ + dz * size, size * 0.08, 0.025, size * 0.08, chalk, floor);
    }
    box(x, floorY + 0.044, infieldZ, size * 0.14, 0.04, size * 0.12, [0.76, 0.51, 0.33], floor);
    const backstop = z + field.depth * 0.48;
    for (const post of [-0.30, 0, 0.30]) {
      box(x + post * size, floorY + 0.23, backstop, 0.042, 0.46, 0.042, machineSteel, floor);
    }
    for (const rail of [0.12, 0.26, 0.42]) {
      box(x, floorY + rail, backstop, size * 0.60, 0.022, 0.022, bladeSteel, floor);
    }
  }

  function addSportsGround(lot, floorY) {
    for(const side of [-1,1])lantern(lot.x+side*(lot.width/2-.13),floorY,lot.z-lot.depth/2+.13,lot.floor);
    if (lot.kind === 'baseball') {
      addBaseballDiamond(lot, floorY);
      return;
    }
    const { x, z, floor, width, depth, field } = lot;
    const tennis = lot.kind === 'tennis';
    const surface = tennis ? [0.24, 0.45, 0.62] : [0.27, 0.49, 0.27];
    const stripe = [0.86, 0.90, 0.83];
    box(x, floorY + 0.006, z, width, 0.012, depth, [0.33, 0.37, 0.35], floor, sportsSurfaceMaterial);
    box(field.x, floorY + 0.014, z, field.width, 0.016, field.depth, surface, floor, sportsSurfaceMaterial);
    const ballSize = tennis ? 0.064 : 0.13;
    box(field.x, floorY + 0.055, z, ballSize, ballSize, ballSize,
      tennis ? [0.86, 0.96, 0.26] : [0.97, 0.95, 0.91], floor, sportsBallMaterial[lot.kind]);
    const mark = (dx, dz, w, d) => box(field.x + dx, floorY + 0.026, z + dz, w, 0.008, d, stripe, floor, sportsSurfaceMaterial);
    const halfX = field.width * 0.46;
    const halfZ = field.depth * 0.45;
    for (const sign of [-1, 1]) {
      mark(sign * halfX, 0, 0.035, halfZ * 2);
      mark(0, sign * halfZ, halfX * 2, 0.035);
      if (tennis) {
        const singles = halfX * 0.75;
        mark(sign * singles, 0, 0.027, halfZ * 2);
        mark(0, sign * halfZ * 0.54, singles * 2, 0.031);
      } else {
        const goalZ = z + sign * halfZ;
        const goalWidth = halfX * 0.93;
        mark(0, sign * halfZ * 0.73, halfX * 1.17, 0.029);
        for (const side of [-1, 1]) {
          mark(side * halfX * 0.585, sign * halfZ * 0.865, 0.029, halfZ * 0.27);
          box(field.x + side * goalWidth / 2, floorY + 0.26, goalZ, 0.044, 0.52, 0.044, stripe, floor);
        }
        box(field.x, floorY + 0.52, goalZ, goalWidth, 0.045, 0.046, stripe, floor);
        for (let strand = -4; strand <= 4; strand++) {
          box(field.x + strand * goalWidth / 9, floorY + 0.24, goalZ + sign * 0.19, 0.012, 0.43, 0.012, stripe, floor);
        }
      }
    }
    if (tennis) {
      mark(0, 0, 0.033, halfZ * 1.08);
      const netWidth = field.width * 0.97;
      for (const side of [-1, 1]) {
        box(field.x + side * netWidth / 2, floorY + 0.25, z, 0.05, 0.50, 0.05, stripe, floor);
      }
      for (let row = 1; row <= 5; row++) {
        box(field.x, floorY + row * 0.08, z, netWidth, row === 5 ? 0.036 : 0.012, 0.016, stripe, floor);
      }
      for (let strand = -10; strand <= 10; strand++) {
        box(field.x + strand * netWidth / 22, floorY + 0.22, z, 0.011, 0.35, 0.013, stripe, floor);
      }
      for (const [row, top] of (lot.publicGround ? bleacherHeights : []).entries()) {
        const rowX = x + width * (0.24 + row * 0.115);
        for (const end of [-1, 1]) {
          box(rowX, floorY + top / 2, z + end * 0.64, 0.10, top, 0.075, machineDark, floor);
        }
        box(rowX, floorY + top - 0.032, z, width * 0.105, 0.064, 1.64, [0.60, 0.47, 0.30], floor);
      }
    } else {
      mark(0, 0, halfX * 2, 0.034);
      const radius = Math.min(0.51, halfX * 0.56, halfZ * 0.56);
      for (let segment = 0; segment < 40; segment++) {
        const angle = segment * Math.PI / 20;
        mark(Math.cos(angle) * radius, Math.sin(angle) * radius, 0.078, 0.078);
      }
      mark(0, 0, 0.11, 0.11);
    }
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const poleX = lot.x + side * lot.width * 0.46;
        const poleZ = z + end * depth * 0.44;
        for(const [id,[a,b,c,w,h,d,...rgb]] of Object.entries(kits.floodlight)){
          box(poleX+a*side,floorY+b,poleZ+c*end,w,h,d,rgb,floor,id.startsWith('beam')?floodlightMaterial:0);
        }
      }
    }
  }

  function tree(x, y, z, size, floor, variant = 0) {
    for(const [id,[a,b,c,w,h,d,...rgb]] of Object.entries(kits.tree)){
      const crown=id.startsWith('leaf');
      const color=crown && variant%4===0 ? [rgb[1]*1.28,rgb[0]*.67,rgb[1]*.84] : rgb;
      const args=[x+a*size,y+b*size,z+c*size,w*size,h*size,d*size,color,floor];
      if(crown || id==='pot')sculpt(data,...args);
      else box(...args);
    }
  }

  function lantern(x,y,z,floor) {
    for(const [id,[a,b,c,w,h,d,...rgb]] of Object.entries(kits.lantern)){
      box(x+a,y+b,z+c,w,h,d,rgb,floor,id==='lamp'?1:0);
    }
  }

  function addVenueProp(venue, floor, floorY) {
    if (!venue.seat) return;
    const { x, z, facing } = venue.seat;
    const garden = venue.kind === 'garden' || venue.kind === 'park';
    const width = garden ? 0.55 : 0.28;
    const prop = (dx, y, dz, w, h, d, tint, material = 0) => {
      box(x + dx, floorY + y, z + dz * facing, w, h, d, tint, floor, material);
    };
    prop(0, 0.215, 0, width, 0.045, 0.26, hem);
    snowOn(x, floorY + 0.239, z, width, 0.26, floor, 0.047);
    prop(0, 0.34, -0.12, width, 0.23, 0.035, hem);
    for (const side of [-1, 1]) {
      prop(side * width * 0.36, 0.10, 0, 0.04, 0.20, 0.21, beam);
    }
    if (garden) {
      tree(x - 0.49, floorY, z + facing * 0.025, 0.49, floor, venue.id);
      prop(-0.43, 0.078, 0.29, 0.25, 0.155, 0.21, stone);
      prop(-0.43, 0.19, 0.29, 0.22, 0.15, 0.18, foliage);
    } else {
      prop(0, 0.385, 0.35, 0.44, 0.055, 0.34, hem);
      snowOn(x, floorY + 0.414, z + facing * 0.35, 0.44, 0.34, floor, 0.06);
      prop(0, 0.19, 0.35, 0.075, 0.38, 0.075, beam);
      prop(0.09, 0.435, 0.35, 0.075, 0.045, 0.075, outerGlow, 1);
      prop(-0.39, 0.074, 0.17, 0.21, 0.15, 0.19, stone);
      prop(-0.39, 0.174, 0.17, 0.17, 0.14, 0.17, foliage);
    }
  }

  function addOpenPatio(lot, floorY) {
    const { floor, x, z, width, depth } = lot;
    const outward = lot.face === 2 ? 1 : -1;
    box(x, floorY - 0.01, z, width * 0.98, 0.033, depth * 0.98, [0.52, 0.37, 0.29], floor, pathMaterial.flagstone);
    for (const { x: tableX, z: tableZ, chair } of patioFurniture(lot)) {
      for(const [a,b,c,w,h,d,...rgb] of Object.values(kits.table)){
        box(tableX+a,floorY+b,tableZ+c,w,h,d,rgb,floor);
      }
      snowOn(tableX,floorY+.44,tableZ,.46,.39,floor,.06);
      for (const side of [-1, 1]) {
        const chairZ = side === outward ? chair.z : 2 * tableZ - chair.z;
        for(const [a,b,c,w,h,d,...rgb] of Object.values(kits.chair)){
          box(tableX+a,floorY+b,chairZ+side*c,w,h,d,rgb,floor);
        }
      }
    }
    const lanternX = x + Math.sign(x) * width * 0.34;
    const lanternZ = z - outward * depth * 0.33;
    if (lot.kind === 'pergola') {
      const shadeX = x - width * 0.23;
      for (const postX of [-0.39, 0.39]) {
        for (const postZ of [-0.67, 0.67]) {
          box(shadeX + postX, floorY + 0.59, z + postZ, 0.057, 1.18, 0.057, hem, floor);
        }
      }
      for (const rafter of [-2, -1, 0, 1, 2]) {
        box(shadeX, floorY + 1.18, z + rafter * 0.34, 0.93, 0.055, 0.07, hem, floor);
      }
    } else if (lot.kind === 'flowerCourt' || lot.kind === 'garden') {
      const planterZ = z + outward * depth * 0.33;
      box(lanternX, floorY + 0.09, planterZ, 0.39, 0.18, 0.43, stone, floor);
      for (const [index, tint] of [[-1, [0.82, 0.49, 0.62]], [0, [0.88, 0.69, 0.37]], [1, [0.67, 0.48, 0.77]]]) {
        box(lanternX, floorY + 0.24, planterZ + index * 0.12, 0.23, 0.16, 0.13, tint, floor);
      }
    } else if (lot.kind !== 'lookout' && lot.kind !== 'sunDeck') {
      tree(lanternX, floorY, z + outward * depth * 0.33, lot.kind === 'orchard' ? 0.85 : 0.60, floor, lot.id);
    }
    lantern(lanternX,floorY,lanternZ,floor);
    const fence = (alongX, start, end, cross) => {
      const length = end - start;
      if (length <= 0.07) return;
      const place = (along, y, w, h, d) => box(alongX ? along : cross, floorY + y,
        alongX ? cross : along, alongX ? w : d, h, alongX ? d : w, beam, floor);
      const mid = (start + end) / 2;
      place(mid, 0.44, length, 0.053, 0.065);
      place(mid, 0.18, length, 0.040, 0.050);
      const posts = Math.ceil(length / 0.42);
      for (let index = 0; index <= posts; index++) {
        place(start + length * index / posts, 0.235, 0.038, 0.47, 0.052);
      }
    };
    const minX = x - width * 0.47;
    const maxX = x + width * 0.47;
    const minZ = z - depth * 0.47;
    const maxZ = z + depth * 0.47;
    const entry = x + width * 0.23;
    const frontZ = outward > 0 ? maxZ : minZ;
    const sideX = x > 0 ? maxX : minX;
    fence(true, minX, entry - 0.42, frontZ);
    fence(true, entry + 0.42, maxX, frontZ);
    fence(true, minX, maxX, outward > 0 ? minZ : maxZ);
    fence(false, minZ, z - 0.52, sideX);
    fence(false, z + 0.52, maxZ, sideX);
    fence(false, minZ, maxZ, x > 0 ? minX : maxX);
  }

  function addRails(floor, floorY, outerX, outerZ) {
    const railT = 0.07;
    const postH = 0.51;
    const railH = 0.07;
    const cx = outerX - railT / 2;
    const cz = outerZ - railT / 2;
    const railY = floorY + postH;
    const opening = elevatorSize / 2 + 0.15;
    for (const side of [0, 1, 2, 3]) {
      const alongX = side % 2 === 0;
      const edgeSign = side === 0 || side === 3 ? -1 : 1;
      const span = alongX ? cx : cz;
      const edge = edgeSign * (alongX ? cz : cx);
      const landings = elevators.filter(elev => elev.side === side && servesFloor(elev, floor))
        .map(elev => alongX ? elev.x : elev.z).sort((a, b) => a - b);
      const rail = (start, end) => {
        const center = (start + end) / 2;
        const length = end - start;
        if (length <= 0) return;
        const x = alongX ? center : edge;
        const z = alongX ? edge : center;
        const width = alongX ? length : railT;
        const depth = alongX ? railT : length;
        box(x, railY, z, width, railH, depth, beam, floor);
        snowOn(x, railY + railH / 2, z, width * 0.994, depth * 0.994, floor, 0.095);
      };
      let start = -span;
      for (const landing of landings) {
        rail(start, landing - opening);
        start = landing + opening;
      }
      rail(start, span);
      const steps = Math.max(1, Math.round(span * 2 / 2.25));
      for (let i = alongX ? 0 : 1; i <= steps - (alongX ? 0 : 1); i++) {
        const offset = mix(-span, span, i / steps);
        if (landings.some(landing => Math.abs(offset - landing) < opening)) continue;
        box(alongX ? offset : edge, floorY + postH / 2, alongX ? edge : offset, railT, postH, railT, hem, floor);
      }
    }

    // Beaded cornice lights along the outer rail.
    const beads = Math.round((outerX + outerZ) * 1.4);
    for (let i = 0; i < beads; i++) {
      const t = (i + 0.5) / beads;
      const perimeter = (outerX + outerZ) * 4;
      let d = t * perimeter;
      let bx;
      let bz;
      if (d < outerX * 2) {
        bx = -outerX + d;
        bz = -outerZ;
      } else if ((d -= outerX * 2) < outerZ * 2) {
        bx = outerX;
        bz = -outerZ + d;
      } else if ((d -= outerZ * 2) < outerX * 2) {
        bx = outerX - d;
        bz = outerZ;
      } else {
        d -= outerX * 2;
        bx = -outerX;
        bz = outerZ - d;
      }
      box(bx, floorY - 0.15, bz, 0.071, 0.063, 0.071, outerGlow, floor, 1);
    }
  }

  function addDogPark(park, floorY) {
    const { x, z, width, depth, floor } = park;
    const edgeX = width / 2 - 0.15;
    const edgeZ = depth / 2 - 0.15;
    const gateSide = Math.sign(z);
    box(x, floorY + 0.018, z, width, 0.038, depth, [0.26, 0.47, 0.29], floor);
    box(x, floorY + 0.043, z + gateSide * edgeZ * 0.48, 0.68, 0.017, edgeZ, [0.45, 0.39, 0.29], floor);
    const fence = (alongX, start, end, across) => {
      const midpoint = (start + end) / 2;
      const span = end - start;
      for (const y of [0.16, 0.50]) {
        box(x + (alongX ? midpoint : across), floorY + y, z + (alongX ? across : midpoint),
          alongX ? span : 0.045, 0.049, alongX ? 0.045 : span, beam, floor);
      }
      const bars = Math.ceil(span / 0.24);
      for (let bar = 0; bar <= bars; bar++) {
        const offset = start + (end - start) * bar / bars;
        box(x + (alongX ? offset : across), floorY + 0.28, z + (alongX ? across : offset),
          bar % 5 === 0 ? 0.065 : 0.027, 0.55, bar % 5 === 0 ? 0.065 : 0.027, beam, floor);
      }
    };
    fence(true, -edgeX, edgeX, -gateSide * edgeZ);
    fence(true, -edgeX, -0.44, gateSide * edgeZ);
    fence(true, 0.44, edgeX, gateSide * edgeZ);
    for (const side of [-1, 1]) {
      fence(false, -edgeZ, edgeZ, side * edgeX);
      const benchX = x + side * edgeX * 0.65;
      const benchZ = z + gateSide * edgeZ * 0.68;
      for(const [a,b,c,w,h,d,...rgb] of Object.values(kits.bench)){
        box(benchX+a,floorY+b,benchZ+c*gateSide,w,h,d,rgb,floor);
      }
      lantern(x+side*.53,floorY+.078,z+gateSide*edgeZ,floor);
    }
    const signZ = z + gateSide * (edgeZ + 0.03);
    box(x, floorY + 1.06, signZ, 1.30, 0.27, 0.06, [0.11, 0.19, 0.14], floor);
    letterPixels('DOG PARK', 0.036, (offset, y) => {
      box(x + gateSide * offset, floorY + 1.06 + y, signZ + gateSide * 0.037,
        0.035, 0.035, 0.015, [0.88, 0.88, 0.63], floor, 1);
    });
    box(x + edgeX * 0.61, floorY + 0.076, z - gateSide * edgeZ * 0.61, 0.28, 0.09, 0.26,
      [0.27, 0.49, 0.63], floor);
  }

  function addSkyline() {
    for (let i = 0; i < 62; i++) {
      const angle = i * 2.399963;
      const radius = 36 + (i % 7) * 4;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const h = 18 + ((i * 19) % 37);
      const w = 2.9 + (i % 6) * 0.87;
      const d = w * (0.85 + (i % 4) * 0.11);
      const shell = skyline.map(value => value * (0.77 + (i % 4) * 0.15));
      box(x, h / 2 - 9, z, w, h, d, shell, -1, 2);
      for (let face = 0; face < 4; face++) {
        const alongX = face % 2 === 0;
        const dir = face === 0 || face === 3 ? -1 : 1;
        const bays = Math.floor((alongX ? w : d) / 0.92);
        for (let row = 0; row < Math.floor(h / 1.65); row++) {
          for (let bay = 0; bay < bays; bay++) {
            const key = (i * 19 + row * 13 + bay * 29 + face * 31 + row * bay * 3) % 23;
            if (key < 11) continue;
            const offset = (bay - (bays - 1) / 2) * 0.92;
            box(x + (alongX ? offset : dir * (w / 2 + 0.018)), row * 1.65 - 8.0,
              z + (alongX ? dir * (d / 2 + 0.018) : offset),
              alongX ? 0.49 : 0.036, 0.47, alongX ? 0.036 : 0.49,
              key < 18 ? [0.20, 0.32, 0.49] : [0.45, 0.34, 0.21], -1, skylineWindowMaterial);
          }
        }
      }
    }
  }

  if (options.includeSkyline !== false) addSkyline();

  for (const floorPlan of city.floors) {
    const floor = floorPlan.index;
    if (floor >= openFloors || (options.onlyLot && options.onlyLot.floor !== floor)) continue;
    const floorY = floorPlan.y;
    const accent = colors[floor % colors.length];
    const halfWalk = floorPlan.walkWidth / 2;
    const innerX = floorPlan.halfX - halfWalk;
    const outerX = floorPlan.halfX + halfWalk;
    const innerZ = floorPlan.halfZ - halfWalk;
    const outerZ = floorPlan.halfZ + halfWalk;
    const streetHalf = floorPlan.streetHalf;

    if (floor === 0) box(0, -0.67, 0, 33.1, 1.02, 24.1, [0.26, 0.22, 0.27], floor);

    // Dark floor-edge band under the promenade (Lantern Terraces silhouette cue).
    const { band, marker } = floorPlan.district;
    const cornice = band.map(channel => channel * 0.40);
    for (const sign of [-1, 1]) {
      box(0, floorY - 0.14, sign * outerZ, outerX * 2 + 0.11, 0.31, 0.15, cornice, floor);
      box(sign * outerX, floorY - 0.14, 0, 0.15, 0.31, outerZ * 2 + 0.11, cornice, floor);
      box(0, floorY - 0.055, sign * outerZ, outerX * 2, 0.09, 0.18, band, floor, 1);
      box(sign * outerX, floorY - 0.055, 0, 0.18, 0.09, outerZ * 2, band, floor, 1);
    }

    const promenadeTint = [0.50, 0.42, 0.37];
    slab(innerX, outerX, -outerZ, outerZ, promenadeTint, floor, floorY, pathMaterial.cobble);
    slab(-outerX, -innerX, -outerZ, outerZ, promenadeTint, floor, floorY, pathMaterial.cobble);
    slab(-innerX, innerX, innerZ, outerZ, promenadeTint, floor, floorY, pathMaterial.cobble);
    slab(-innerX, innerX, -outerZ, -innerZ, promenadeTint, floor, floorY, pathMaterial.cobble);

    // Cross intersection: EW + NS alleys and plaza.
    const interiorSlab = (x0, x1, z0, z1) => slab(x0, x1, z0, z1, streetTint, floor, floorY, pathMaterial.paving);
    interiorSlab(-innerX, innerX, -streetHalf, streetHalf);
    interiorSlab(-streetHalf, streetHalf, streetHalf, innerZ);
    interiorSlab(-streetHalf, streetHalf, -innerZ, -streetHalf);
    interiorSlab(-innerX, -streetHalf, streetHalf, innerZ);
    interiorSlab(streetHalf, innerX, streetHalf, innerZ);
    interiorSlab(-innerX, -streetHalf, -innerZ, -streetHalf);
    interiorSlab(streetHalf, innerX, -innerZ, -streetHalf);

    // Inset expansion joints, lamps and narrow light pools articulate the sidewalks.
    const inlay = band.map(channel => channel * 0.68);
    for (const side of [0, 1, 2, 3]) {
      const alongX = side % 2 === 0;
      const length = alongX ? innerX : innerZ;
      const edge = alongX ? outerZ : outerX;
      const sign = side === 0 || side === 3 ? -1 : 1;
      const onSide = (offset, y, distance, w, h, d, color, material = 0) => {
        box(alongX ? offset : sign * distance, floorY + y, alongX ? sign * distance : offset,
          alongX ? w : d, h, alongX ? d : w, color, floor, material);
      };
      onSide(0, 0.008, edge - 0.23, length * 2, 0.014, 0.060, inlay);
      const fixtureCount = Math.ceil(length / 1.5);
      const landings = elevators.filter(elevator => elevator.side === side && servesFloor(elevator, floor));
      const plaque = landings.length ? -Math.sign(alongX ? landings[0].x : landings[0].z) * length * 0.46 : 0;
      const cell = 0.058;
      const plaqueWidth = marker.length * cell * 4 + 0.32;
      const readingDirection = alongX ? sign : -sign;
      onSide(plaque, -0.175, edge + 0.11, plaqueWidth, 0.37, 0.07, [0.075, 0.095, 0.14]);
      letterPixels(marker, cell, (offset, y) => {
        onSide(plaque + readingDirection * offset, -0.175 + y, edge + 0.155,
          cell * 1.02, cell * 1.02, 0.016, [0.92, 0.91, 0.80], 1);
      });
      for (let i = 0; i < fixtureCount; i++) {
        const position = (i + 0.52) / fixtureCount * 2 - 1;
        const offset = position * length;
        onSide(offset, 0.011, edge - 0.70, 0.023, 0.013, 0.96, inlay);
        if (Math.abs(offset) < 1.5 ||
            landings.some(elevator => Math.abs(offset - (alongX ? elevator.x : elevator.z)) < 1.65)) continue;
        if ((i + side + floor) % 2 === 0) {
          const puddleWidth = 0.48 + ((i * 7 + floor * 3) % 11) * 0.072;
          const puddleDepth = 0.22 + ((i * 3 + side) % 5) * 0.062;
          const sidewalk = edge - (0.92 + (i % 3) * 0.12);
          onSide(offset + 0.32, 0.009, sidewalk, puddleWidth, 0.012, puddleDepth, [0.19, 0.29, 0.41], puddleSurface);
          onSide(offset + 0.28, 0.018, sidewalk, puddleWidth * 0.90, 0.09, puddleDepth * 0.86, [0.66, 0.83, 0.95], rainSplash);
        }
        const terrace = floorPlan.terrace || floorPlan.roofGarden || floor === 0;
        if ((i + side) % 2 === 0) {
          const atRail = edge - 0.14;
          for(const [id,[a,b,c,w,h,d,...rgb]] of Object.entries(kits.lantern)){
            onSide(offset+a,b,atRail+c,w,h,d,rgb,id==='lamp'?1:0);
          }
        } else if (terrace && (i + side) % 4 === 1) {
          const nook = edge - 0.32;
          onSide(offset, 0.19, nook, 0.065, 0.38, 0.065, lampPost);
          onSide(offset, 0.39, nook, 0.40, 0.055, 0.35, hem);
          onSide(offset, 0.46, nook, 0.077, 0.086, 0.077, outerGlow, 1);
          for (const chair of [-0.38, 0.38]) {
            onSide(offset + chair, 0.12, nook, 0.064, 0.24, 0.064, lampPost);
            onSide(offset + chair, 0.24, nook, 0.22, 0.045, 0.23, hem);
            onSide(offset + chair * 1.25, 0.35, nook, 0.038, 0.21, 0.23, hem);
          }
        } else if (terrace) {
          const planter = edge - 0.25;
          onSide(offset, 0.085, planter, 0.63, 0.17, 0.29, [0.52, 0.30, 0.22]);
          for (const sprig of [-0.19, 0, 0.19]) {
            onSide(offset + sprig, 0.24, planter, 0.22, sprig === 0 ? 0.26 : 0.18, 0.23, foliage);
          }
        }
      }
    }

    // Columns on the terrace-facing grid stitch adjacent floors together.
    if (floor < floorCount - 1) {
      const upper = city.floors[floor + 1];
      const insetX = Math.min(innerX, upper.halfX - upper.walkWidth / 2) - 0.05;
      const insetZ = Math.min(innerZ, upper.halfZ - upper.walkWidth / 2) - 0.05;
      const columnTint = [0.43, 0.30, 0.25];
      for (const signX of [-1, 1]) {
        for (const signZ of [-1, 1]) {
          box(signX * insetX, floorY + floorHeight / 2, signZ * insetZ, 0.21, floorHeight, 0.21, columnTint, floor);
        }
      }
    }

    addRails(floor, floorY, outerX, outerZ);

    // Allow the storyboard to frame one plot with its own venue props.
    const plotStart = data.length;
    for (const lot of floorPlan.lots) {
      if (options.onlyLot && lot !== options.onlyLot) continue;
      const picked = selectedLot && selectedLot.floor === floor && selectedLot.id === lot.id;
      if (lot.dogPark) addDogPark(lot.dogPark, floorY);
      if (lot.parkOwner != null) continue;
      if (lot.field) {
        addSportsGround(lot, floorY);
        continue;
      }
      if (lot.built === false) {
        if (lot.wrecked) {
          box(lot.x, floorY + 0.05, lot.z, lot.width * 0.96, 0.09, lot.depth * 0.94,
            picked ? [0.42, 0.33, 0.22] : [0.15, 0.14, 0.14], floor);
          for (let chunk = 0; chunk < 9; chunk++) {
            const x = lot.x + ((chunk * 7 % 11) / 10 - 0.5) * lot.width * 0.76;
            const z = lot.z + ((chunk * 5 % 11) / 10 - 0.5) * lot.depth * 0.76;
            box(x, floorY + 0.15 + (chunk % 3) * 0.045, z, 0.20 + (chunk % 3) * 0.11,
              0.21 + (chunk % 3) * 0.09, 0.18 + (chunk % 2) * 0.12, [0.20, 0.16, 0.15], floor);
          }
          continue;
        }
        const pad = picked ? [0.92, 0.78, 0.34] : [0.34, 0.31, 0.29];
        box(lot.x, floorY + 0.05, lot.z, lot.width * 0.96, 0.09, lot.depth * 0.96, pad, floor);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            box(lot.x + sx * lot.width * 0.42, floorY + 0.16, lot.z + sz * lot.depth * 0.42,
              0.08, 0.22, 0.08, picked ? [0.95, 0.82, 0.40] : [0.45, 0.40, 0.36], floor);
          }
        }
        continue;
      }
      if (lot.kind === 'terrace' || openGardenKinds.includes(lot.kind)) {
        addOpenPatio(lot, floorY);
        if (picked) {
          box(lot.x, floorY + 0.02, lot.z, lot.width + 0.12, 0.05, lot.depth + 0.12, [0.95, 0.82, 0.40], floor, 1);
        }
        continue;
      }
      const frontage = Math.abs(lot.x) + lot.width / 2 > innerX - 1.2 ||
        Math.abs(lot.z) + lot.depth / 2 > innerZ - 1.2;
      const boosted = { ...lot, height: lot.height + Math.max(0, (lot.tier || 1) - 1) * 0.28 };
      addBuilding(boosted, floor, floorY, accent, frontage && !floorPlan.terrace && !floorPlan.roofGarden);
      if (picked) {
        box(lot.x, floorY + 0.03, lot.z, lot.width + 0.16, 0.06, lot.depth + 0.16, [0.95, 0.82, 0.40], floor, 1);
      }
    }
    for (const venue of floorPlan.venues) {
      if (options.onlyLot && venue.lotId !== options.onlyLot.id) continue;
      const lot = floorPlan.lots.find(entry => entry.id === venue.lotId);
      if (lot && (lot.built === false || lot.parkOwner != null)) continue;
      addVenueProp(venue, floor, floorY);
    }
    if (options.onlyLot?.floor === floor) return new Float32Array(data.slice(plotStart));
    for (const elev of showElevators ? elevators : []) {
      if (!servesFloor(elev, floor)) continue;
      const edge = elevatorSize / 2;
      const landingHalf = edge + 0.15;
      const outer = elev.alongX ? outerZ : outerX;
      const approach = Math.abs(elev.alongX ? elev.z : elev.x) - edge - outer;
      const at = elevatorBoxes(box, elev);
      at(0, floorY - deckT / 2, -edge - approach / 2, landingHalf * 2, deckT, approach + 0.035, stone, floor);
      const steel = [0.25, 0.32, 0.39];
      const glass = [0.45, 0.70, 0.78];
      for (const side of [-1, 1]) {
        at(side * landingHalf, floorY + 0.51, -edge - approach / 2, 0.06, 0.055, approach, beam, floor);
        at(side * landingHalf, floorY + 0.25, -edge - 0.035, 0.065, 0.50, 0.065, beam, floor);
        for (const depth of [-edge, edge]) {
          at(side * edge, floorY + floorHeight / 2, depth, 0.074, floorHeight, 0.074, steel, floor);
        }
        at(side * edge, floorY + floorHeight / 2, 0, 0.022, floorHeight, elevatorSize, glass, floor, 3);
      }
      at(0, floorY + floorHeight / 2, edge, elevatorSize, floorHeight, 0.022, glass, floor, 3);
      at(0, floorY + 2.21, -edge, elevatorSize, 0.13, 0.10, steel, floor);
    }
    if (floorPlan.terrace || floorPlan.roofGarden) {
      for (const sign of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const x = (i - 2.5) * (innerX * 0.30);
          if (Math.abs(x) < 1.2) continue;
          const clearance = 0.65;
          const z = sign * (innerZ + 0.27);
          if (floorPlan.venues.some(venue => venue.promenade && Math.sign(venue.z) === sign && Math.abs(venue.x - x) < clearance)) continue;
          tree(x, floorY, z, 0.75 + (i % 3) * 0.16, floor, i + floor);
        }
      }
    }
  }

  return new Float32Array(data);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

// The last float carries either a bevel batch and heading, or roof slope.
function sculpt(data,x,y,z,w,h,d,color,floor,heading=0) {
  for(let batch=0;batch<4;batch++){
    data.push(x,y,z,floor,w,h,d,0,...color,-(batch*10+1.5+heading/6.4));
  }
}

function instanceWriter(data) {
  return (x, y, z, width, height, depth, color, floor, material = 0) => {
    data.push(x, y, z, floor, width, height, depth, material, ...color, 1);
  };
}

export function cityEventMesh(pets, fire, effects, time, parks = []) {
  const data = [];
  const box = instanceWriter(data);
  const playing = [];
  for (const park of parks) {
    const y = park.floor * floorHeight;
    const side = Math.sign(park.z);
    for (const index of [0, 1, 2]) {
      const loop = time * (0.79 + index * 0.13) + index * 2.09 + park.id * 0.37;
      playing.push({ id: park.id * 4 + index, kind: 'dog', loose: false, floor: park.floor, y: y + 0.035,
        x: park.x + Math.cos(loop) * park.width * (0.24 + index * 0.045),
        z: park.z + Math.sin(loop) * park.depth * (0.19 + index * 0.050),
        dx: -Math.sin(loop), dz: Math.cos(loop) });
    }
    for (const spectator of [-1, 1]) {
      const px = park.x + spectator * (park.width / 2 - 0.15) * 0.65;
      const pz = park.z + side * (park.depth / 2 - 0.15) * 0.68;
      const shirt = floorColors[(park.floor + (spectator > 0 ? 3 : 0)) % floorColors.length];
      box(px, y + 0.42, pz, 0.17, 0.25, 0.12, shirt, park.floor);
      box(px, y + 0.625, pz, 0.106, 0.121, 0.10, [0.75, 0.53, 0.41], park.floor);
      box(px, y + 0.695, pz, 0.116, 0.055, 0.11, [0.22, 0.17, 0.17], park.floor);
      for (const leg of [-1, 1]) {
        box(px + leg * 0.048, y + 0.245, pz - side * 0.087, 0.068, 0.073, 0.21, [0.23, 0.26, 0.31], park.floor);
        box(px + leg * 0.048, y + 0.126, pz - side * 0.175, 0.065, 0.22, 0.071, [0.23, 0.26, 0.31], park.floor);
      }
    }
  }
  for (const pet of [...pets, ...playing]) {
    const cat = pet.kind === 'cat';
    const scale = cat ? 0.77 : 1;
    const heading = Math.atan2(pet.dz, pet.dx);
    const dx = Math.cos(heading), dz = Math.sin(heading);
    const stride = Math.sin(time * (pet.loose ? 19 : 10) + pet.id);
    for (const [name,[x,y,z,w,h,d,...color]] of Object.entries(cat ? kits.cat : kits.dog)) {
      const swing = name.startsWith('pawA') ? stride : name.startsWith('pawB') ? -stride : 0;
      const wag = name.startsWith('tail') ? Math.sin(time * 8 + pet.id) * (name==='tailTip' ? .031 : .014) : 0;
      const a=x+swing*.035, b=z+wag;
      sculpt(data,pet.x+(a*dx-b*dz)*scale,pet.y+(y+Math.max(0,swing)*.021)*scale,
        pet.z+(a*dz+b*dx)*scale,w*scale,h*scale,d*scale,
        pet.loose && name==='collar' ? [1,.47,.05] : color,pet.floor,heading);
    }
    if (!pet.loose && pet.owner) {
      const leashX = pet.x + pet.dx * 0.10;
      const leashZ = pet.z + pet.dz * 0.10;
      box(leashX, pet.y + 0.18, leashZ, pet.owner.x - leashX, pet.owner.y + 0.24 - pet.y,
        pet.owner.z - leashZ, [0.73, 0.70, 0.61], pet.floor, petLeash);
    }
  }
  if (fire) {
    const { lot } = fire;
    const base = lot.floor * floorHeight;
    const soaked = Math.min(1, fire.hits / waterHitsToSave);
    const strength = Math.max(0.12, 1 - soaked * 0.88);
    const flames = Math.max(1, Math.round(12 * strength));
    for (let i = 0; i < flames; i++) {
      const x = lot.x + ((i * 7 % 11) / 10 - 0.5) * lot.width * 0.92 * strength;
      const z = lot.z + ((i * 5 % 11) / 10 - 0.5) * lot.depth * 0.91 * strength;
      const h = (0.37 + (Math.sin(time * (3.4 + i * 0.09) + i * 1.7) + 1) * 0.26) * strength;
      const y = base + Math.min(lot.height, 2.15) + (i % 3 - 1) * 0.24 * strength;
      const w = 0.23 * (0.4 + 0.6 * strength);
      box(x, y + h * 0.3, z, w, h, w * 0.9, i % 3 === 0 ? [1.0, 0.74, 0.26] : [0.97, 0.32, 0.13], lot.floor, 1);
      if (i % 2 === 0) {
        const smoke = (time * 0.59 + i * 0.31) % 1;
        box(x - smoke * 0.31 * strength, y + 0.40 * strength + smoke * 0.71 * strength, z + smoke * 0.23,
          (0.18 + smoke * 0.18) * strength, (0.15 + smoke * 0.13) * strength, (0.18 + smoke * 0.17) * strength,
          [0.24, 0.23, 0.27], lot.floor);
      }
    }
  }
  for (const effect of effects) {
    const age = (time - effect.start) / 0.52;
    if (age < 0 || age >= 1) continue;
    const tint = effect.net ? [0.89, 0.82, 0.59] : [0.41, 0.80, 0.96];
    for (let particle = 0; particle < 10; particle++) {
      const angle = particle * Math.PI * 0.2;
      box(effect.x + Math.cos(angle) * age * 0.52, effect.y + Math.sin(age * Math.PI) * 0.24,
        effect.z + Math.sin(angle) * age * 0.52, 0.055, 0.065, 0.055, tint, effect.floor, 1);
    }
  }
  return new Float32Array(data);
}


export function elevatorState(time, index, openFloors = floorCount) {
  const dwell = elevatorDwell;
  const travel = 1.20 + index * 0.12;
  const period = dwell + travel;
  const { bottom } = elevators[index];
  const top = Math.min(elevators[index].top, openFloors - 1);
  if (top <= bottom) return { height: bottom, floor: bottom, stop: dwell, doors: 0, direction: 0 };
  const span = top - bottom;
  const t = time + (index % 2) * span * period + Math.floor(index / 2) * 0.41;
  const step = Math.floor(t / period) % (2 * span);
  const stop = t % period;
  const floorAt = n => top - Math.abs(span - n);
  const floor = floorAt(step);
  const next = floorAt((step + 1) % (2 * span));
  const smooth = n => {
    const k = Math.max(0, Math.min(1, n));
    return k * k * (3 - 2 * k);
  };
  const height = mix(floor, next, smooth((stop - dwell) / travel));
  const doors = Math.min(smooth(stop / 0.34), smooth((dwell - stop) / 0.33));
  return { height, floor, stop, doors, direction: Math.sign(next - floor) };
}

export function elevatorGeometry(states, openFloors = floorCount, enabled = true) {
  const solid = [];
  const glass = [];
  const writeSolid = instanceWriter(solid);
  const writeGlass = instanceWriter(glass);
  const cabIds = [];
  const frame = kits.elevator.canopy.slice(6);
  const bronze = kits.elevator.rim.slice(6);
  const mint = [0.42, 0.99, 0.76];
  const light = [1, 0.84, 0.53];
  const tint = [0.67, 0.79, 0.77];
  const liveFloors = Math.max(1, Math.min(floorCount, openFloors));
  if (!enabled || liveFloors < 2) return { solid: new Float32Array(solid), glass: new Float32Array(glass), cabIds };
  for (const [index, elevator] of elevators.entries()) {
    const { bottom, top } = elevator;
    if (bottom + 1 >= liveFloors) continue;
    const box = elevatorBoxes(writeSolid, elevator);
    const pane = elevatorBoxes((...params) => { cabIds.push(index); writeGlass(...params); }, elevator);
    const gate = elevatorBoxes((...params) => { cabIds.push(-1); writeGlass(...params); }, elevator);
    const state = states[index];
    const floorTag = Math.round(state.height);
    const y = state.height * floorHeight;
    const signal = state.doors > 0.94 ? mint : light;
    for (let floor = bottom; floor <= Math.min(top, liveFloors - 1); floor++) {
      const base = floor * floorHeight;
      const here = Math.abs(state.height - floor) < 0.01;
      const lamp = here ? signal : [0.32, 0.42, 0.46];
      box(0, base + 2.11, -0.79, 1.58, 0.17, 0.12, frame, floor);
      box(0, base + 2.045, -0.858, 1.51, 0.025, 0.023, bronze, floor);
      box(0, base + 0.015, -0.745, 1.49, 0.03, 0.21, bronze, floor);
      for (const side of [-1, 1]) {
        box(side*0.764, base+1.02, -0.79, 0.065, 2.04, 0.11, frame, floor);
        box(side*0.764, base+1.02, -0.855, 0.022, 2.00, 0.018, bronze, floor);
        box(side*0.48, base+2.12, -0.86, 0.39, 0.038, 0.02, lamp, floor, here ? elevatorIndicator : 0);
      }
      // A three-step chevron points in the departing cab's direction.
      for (const step of [-1, 0, 1]) {
        const rise = (0.5 - Math.abs(step)) * state.direction * 0.043;
        box(step*0.051, base+2.12+rise, -0.86, 0.053, 0.047, 0.021, lamp, floor, here ? elevatorIndicator : 0);
      }
    }
    // Fit the Meridian assembly inside the existing landing gates.
    // Keep the rear and upper door panels transparent for passenger visibility.
    for(const [id,[a,b,c,w,h,d,...rgb]] of Object.entries(kits.elevator)){
      if(/^(door|glass|rear$|backPanel|rib|floorNumber|dial)/.test(id))continue;
      box(a*.88,y+b,-c*.84,w*.88,h,d*.84,rgb,floorTag,id==='ceiling'?1:0);
    }
    pane(0, y + 0.94,  0.65, 1.26, 1.76, 0.024, tint, floorTag);
    for (const side of [-1, 1]) {
      pane(side * 0.65, y + 0.94, 0, 0.024, 1.76, 1.26, tint, floorTag);
      box(side*.64,y+.47,0,.028,.037,1.19,bronze,floorTag);
      box(side * 0.67, y + 1.92, 0, 0.025, 0.05, 0.96, signal, floorTag, elevatorIndicator);
      // Three rigid leaves per side telescope into separate tracks.
      for (let leaf = 0; leaf < 3; leaf++) {
        const across = side * mix(0.107 + leaf * 0.214, 0.544, state.doors);
        const depth = -0.685 + leaf * 0.031;
        pane(across, y + 0.94, depth, 0.214, 1.81, 0.021, tint, floorTag);
        box(across - side * 0.098, y + 0.94, depth, 0.018, 1.81, 0.027, bronze, floorTag);
        box(across, y + 0.47, depth, 0.214, 0.034, 0.026, bronze, floorTag);
        box(across,y+.245,depth,.212,.42,.027,frame,floorTag);
        box(across,y+.24,depth-.014,.019,.31,.002,bronze,floorTag);
      }
      for (let floor = bottom; floor <= Math.min(top, liveFloors - 1); floor++) {
        const opening = floor === state.floor ? state.doors : 0;
        const base = floor * floorHeight;
        for (let leaf = 0; leaf < 3; leaf++) {
          const across = side * mix(0.125 + leaf * 0.25, 0.625, opening);
          const depth = -elevatorSize / 2 + leaf * 0.03;
          gate(across, base + 1.04, depth, 0.25, 1.95, 0.022, [0.45, 0.70, 0.78], floor);
          box(across, base + 0.28, depth, 0.247, 0.43, 0.026, frame, floor);
          box(across,base+.28,depth-.014,.023,.31,.002,bronze,floor);
          box(across,base+.49,depth-.014,.245,.027,.002,bronze,floor);
          box(across, base + 1.86, depth, 0.247, 0.31, 0.026, frame, floor);
          box(across - side * 0.11, base + 1.04, depth, 0.028, 1.96, 0.029, bronze, floor);
        }
        box(side * (0.025 + opening * 0.5), base + 1.07, -0.796,
          0.023, 0.4, 0.024, opening > 0.94 ? mint : light, floor, elevatorIndicator);
      }
    }
  }
  return { solid: new Float32Array(solid), glass: new Float32Array(glass), cabIds };
}

function elevatorBoxes(write, elevator) {
  return (across, y, depth, width, height, length, color, floor, material = 0) => {
    const { x, z } = elevatorPoint(elevator, across, depth);
    write(x, y, z, elevator.alongX ? width : length, height, elevator.alongX ? length : width, color, floor, material);
  };
}


const MARK_LIMIT = 160;
const IMPACT_STRIDE = 12;
export { MARK_LIMIT, IMPACT_STRIDE };

export function pointerRay(x, y, camera) {
  const { yaw, pitch, width, height, scale, aspect, centerY } = camera;
  const across = (x * 2 / width - 1) * aspect / scale;
  const up = (1 - y * 2 / height) / scale;
  const sx = Math.sin(yaw), cx = Math.cos(yaw);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const facing = [sx * cp, sp, cx * cp];
  return {
    origin: [across * cx - up * sx * sp + 100 * facing[0],
      centerY + up * cp + 100 * facing[1], -across * sx - up * cx * sp + 100 * facing[2]],
    direction: facing.map(axis => -axis),
  };
}

export function surfaceAt(ray, sources, floor) {
  let nearest = null;
  let distance = 200;
  const { origin, direction } = ray;
  for (const { mesh, glass = false, cabIds } of sources) {
    for (let start = 0; start < mesh.length; start += IMPACT_STRIDE) {
      const tag = mesh[start + 3];
      const material = mesh[start + 7];
      if ((floor >= 0 && tag >= 0 && tag !== floor) || material === 2 || material === skylineWindowMaterial ||
          material === snowCap || material === puddleSurface || material === rainSplash || material === bakerySmoke ||
          material === sportsBallMaterial.tennis || material === sportsBallMaterial.soccer ||
          (material >= fanMaterial.roof && material <= fanMaterial.alongZ)) continue;
      let lo = 0;
      let hi = distance;
      let face = -1;
      for (let axis = 0; axis < 3; axis++) {
        const half = mesh[start + 4 + axis] / 2;
        const offset = mesh[start + axis] - origin[axis];
        const step = direction[axis];
        if (Math.abs(step) < 1e-7) {
          if (Math.abs(offset) > half) { hi = -1; break; }
          continue;
        }
        const a = (offset - half) / step;
        const b = (offset + half) / step;
        const entry = Math.min(a, b);
        if (entry > lo) { lo = entry; face = axis; }
        hi = Math.min(hi, Math.max(a, b));
        if (hi < lo) break;
      }
      if (face < 0 || hi < lo || lo >= distance) continue;
      distance = lo;
      const point = origin.map((value, axis) => value + lo * direction[axis]);
      const radius = glass ? 0.34 : 0.095;
      const widthAxis = face === 0 ? 2 : 0;
      const heightAxis = face === 1 ? 2 : 1;
      const min = axis => (mesh[start + axis] - mesh[start + 4 + axis] / 2 - point[axis]) / radius;
      const max = axis => (mesh[start + axis] + mesh[start + 4 + axis] / 2 - point[axis]) / radius;
      nearest = {
        distance, glass, point, face, normal: -Math.sign(direction[face]), radius,
        floor: tag, cab: cabIds?.[start / IMPACT_STRIDE] ?? -1,
        bounds: [min(widthAxis), max(widthAxis), min(heightAxis), max(heightAxis)],
      };
    }
  }
  return nearest;
}

export function packImpacts(marks, cars, floorHeight) {
  const data = new Float32Array(marks.length * IMPACT_STRIDE);
  for (const [index, mark] of marks.entries()) {
    const car = cars[mark.cab];
    const [x, y, z] = mark.point;
    const height = car ? car.height * floorHeight : 0;
    data.set([x, y + height, z, car ? Math.round(car.height) : mark.floor,
      mark.radius, mark.face, mark.normal, Number(mark.glass), ...mark.bounds], index * IMPACT_STRIDE);
  }
  return data;
}
