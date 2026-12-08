// assets.js - Preloader and tight bounding-box metadata for sliced PNG assets & Mr Mayor animation frames
const SPRITES = {
  buildings: {},
  mayor: {},
  vehicles: {},
  pedestrians: {},
  crops: {
    // Tight opaque source rectangles (sx, sy, sw, sh) measured from the PNG canvases
    // Ground / Street Deck tiles
    'curb_mid': {
      sx: 232,
      sy: 63,
      sw: 280,
      sh: 275,
      sidewalkH: 85,
      roadY: 148,
      cleanRoadX: 327,
      cleanRoadW: 185
    },
    'curb_left': { sx: 348, sy: 44, sw: 88, sh: 280, sidewalkH: 84 },
    'curb_right': { sx: 357, sy: 47, sw: 88, sh: 279, sidewalkH: 84 },
    'road_asphalt': { sx: 463, sy: 123, sw: 84, sh: 264 },
    'crosswalk': { sx: 458, sy: 112, sw: 120, sh: 258 },

    // Building Facade Sprites (tight building bounds flush with ground base)
    'comm_1_bakery': { sx: 408, sy: 152, sw: 228, sh: 245, baseH: 255, doorRatio: 0.68, yOffset: 16 },
    'comm_1_grocery': { sx: 434, sy: 170, sw: 176, sh: 226, baseH: 235, doorRatio: 0.70, yOffset: 18 },
    'comm_1_cafe': { sx: 424, sy: 160, sw: 194, sh: 229, baseH: 245, doorRatio: 0.24, yOffset: 16 },
    // Residential Zone Levels (1x1 lots, dedicated level sprites L0-L4)
    'res_level0': { sx: 4, sy: 4, sw: 879, sh: 823, targetW: 242, targetH: 228, yOffset: 18, noDoor: true, noZoneMultiplier: true },
    'res_level1': { sx: 4, sy: 4, sw: 823, sh: 896, targetW: 238, targetH: 272, doorRatio: 0.72, yOffset: 18, noZoneMultiplier: true },
    'res_level2': { sx: 4, sy: 4, sw: 753, sh: 1133, targetW: 238, targetH: 362, doorRatio: 0.28, yOffset: 18, noZoneMultiplier: true },
    'res_level3': { sx: 4, sy: 4, sw: 540, sh: 1099, targetW: 222, targetH: 444, doorRatio: 0.50, yOffset: 18, noZoneMultiplier: true },
    'res_level4': { sx: 2, sy: 4, sw: 765, sh: 1366, targetW: 246, targetH: 500, doorRatio: 0.50, yOffset: 18, noZoneMultiplier: true },
    // Industrial Zone Levels (1x1 lots, dedicated level sprites L1-L4)
    'ind_level1': { sx: 4, sy: 4, sw: 853, sh: 802, targetW: 244, targetH: 254, doorRatio: 0.24, yOffset: 18, noZoneMultiplier: true },
    'ind_level2': { sx: 4, sy: 4, sw: 983, sh: 958, targetW: 246, targetH: 308, doorRatio: 0.38, yOffset: 18, noZoneMultiplier: true },
    'ind_level3': { sx: 0, sy: 1, sw: 896, sh: 1199, targetW: 246, targetH: 372, doorRatio: 0.50, yOffset: 18, noZoneMultiplier: true },
    'ind_level4': { sx: 0, sy: 4, sw: 848, sh: 1259, targetW: 246, targetH: 438, doorRatio: 0.50, yOffset: 18, noZoneMultiplier: true },
    // 1x1 Civic, Transit, Power & Eco Buildings
    'fire': { sx: 404, sy: 136, sw: 249, sh: 247, baseH: 342, targetW: 246, targetH: 342, doorRatio: 0.50, yOffset: 16 },
    'hospital': { sx: 4, sy: 4, sw: 1056, sh: 750, targetW: 246, targetH: 274, doorRatio: 0.48, yOffset: 18 },
    'bus_station': { sx: 4, sy: 4, sw: 809, sh: 623, targetW: 244, targetH: 220, doorRatio: 0.71, yOffset: 18 },
    'powerline_above': { sx: 4, sy: 4, sw: 561, sh: 1179, targetW: 204, targetH: 424, doorRatio: 0.50, yOffset: 18 },
    'wind_plant': { sx: 4, sy: 4, sw: 578, sh: 1099, targetW: 230, targetH: 440, doorRatio: 0.49, yOffset: 18 },
    'park': { sx: 4, sy: 4, sw: 917, sh: 745, targetW: 246, targetH: 232, doorRatio: 0.50, yOffset: 18 },
    'scrubber': { sx: 4, sy: 4, sw: 703, sh: 953, targetW: 242, targetH: 352, doorRatio: 0.73, yOffset: 18 },
    'water_pump': { sx: 4, sy: 4, sw: 992, sh: 780, targetW: 246, targetH: 254, doorRatio: 0.23, yOffset: 18 },
    // Multi-Block Civic, Education, Transit, Power & Special Project Landmarks
    'police': { sx: 164, sy: 60, sw: 929, sh: 691, baseH: 352, targetW: 472, targetH: 352, doorRatio: 0.43, yOffset: 28, spanBlocks: 2 },
    'solar_plant': { sx: 4, sy: 4, sw: 1172, sh: 783, targetW: 478, targetH: 320, doorRatio: 0.80, yOffset: 18, spanBlocks: 2 },
    'coal_plant': { sx: 4, sy: 4, sw: 841, sh: 886, targetW: 440, targetH: 462, doorRatio: 0.42, yOffset: 18, spanBlocks: 2 },
    'city_hall': { sx: 156, sy: 25, sw: 1147, sh: 810, baseH: 441, targetW: 480, targetH: 441, doorRatio: 0.50, yOffset: 16, spanBlocks: 2 },
    'news_hq': { sx: 145, sy: 18, sw: 910, sh: 760, baseH: 390, targetW: 480, targetH: 390, doorRatio: 0.50, yOffset: 18, spanBlocks: 2 },
    'school': { sx: 82, sy: 66, sw: 1303, sh: 612, baseH: 306, targetW: 488, targetH: 306, doorRatio: 0.34, yOffset: 38, spanBlocks: 2 },
    'university': { sx: 145, sy: 166, sw: 1192, sh: 693, baseH: 321, targetW: 480, targetH: 321, doorRatio: 0.50, yOffset: 16, spanBlocks: 2 },
    'railway_station': { sx: 4, sy: 4, sw: 939, sh: 690, targetW: 482, targetH: 354, doorRatio: 0.54, yOffset: 18, spanBlocks: 2 },
    'nuclear_plant': { sx: 3, sy: 4, sw: 1018, sh: 931, targetW: 660, targetH: 520, doorRatio: 0.69, yOffset: 20, spanBlocks: 3 },
    'stadium': { sx: 4, sy: 4, sw: 1325, sh: 717, targetW: 1080, targetH: 560, doorRatio: 0.50, yOffset: 20, spanBlocks: 5 },

    // Parallax Background Layers
    'bg_sky': { sx: 0, sy: 0, sw: 2752, sh: 1536 },
    'bg_sky_day': { sx: 0, sy: 0, sw: 2752, sh: 1536 },
    'bg_skyline_far': { sx: 0, sy: 6, sw: 3168, sh: 1336 },
    'bg_skyline_far_day': { sx: 0, sy: 20, sw: 2750, sh: 1104 },
    'bg_train': { sx: 0, sy: 230, sw: 2750, sh: 1208 },
    'bg_train_day': { sx: 2, sy: 238, sw: 2748, sh: 1176 },
    'bg_train_viaduct': { sx: 0, sy: 230, sw: 2750, sh: 1208 },
    'bg_power_lines': { sx: 1360, sy: 230, sw: 1390, sh: 1208 },
    'by_sidewalkandstreet': { sx: 0, sy: 62, sw: 2750, sh: 836, sidewalkTopY: 409, roadBottomY: 894 },
    'by_sidewalkandstreet_day': { sx: 10, sy: 558, sw: 2720, sh: 592, sidewalkTopY: 805, roadBottomY: 1150 }
  },
  // Per-file Y-baseline, horizontal center, and scale calibration for Mr Mayor (400x634 source PNGs).
  // Normalizes every frame to the 456px walk height baseline (cMinY = top of hat, cMaxY = bottom of shoe sole)
  // and locks the shoe soles to the ground baseline. Optional yOffset/xOffset allow manual fine-tuning.
  mayorFrames: {
    'R':   { cMinY: 10,  cMaxY: 627, charH: 618, cx: 225.5, scale: 0.7379, yOffset: 0, xOffset: 0 },
    'L':   { cMinY: 10,  cMaxY: 627, charH: 618, cx: 173.5, scale: 0.7379, yOffset: 0, xOffset: 0 },
    '1R':  { cMinY: 172, cMaxY: 621, charH: 450, cx: 201.5, scale: 1.0133, yOffset: 0, xOffset: 0 },
    '2R':  { cMinY: 173, cMaxY: 621, charH: 449, cx: 200.5, scale: 1.0156, yOffset: 0, xOffset: 0 },
    '3R':  { cMinY: 176, cMaxY: 626, charH: 451, cx: 197.5, scale: 1.0111, yOffset: 0, xOffset: 0 },
    '4R':  { cMinY: 169, cMaxY: 620, charH: 452, cx: 198.5, scale: 1.0088, yOffset: 0, xOffset: 0 },
    '5R':  { cMinY: 168, cMaxY: 622, charH: 455, cx: 195.5, scale: 1.0022, yOffset: 0, xOffset: 0 },
    '6R':  { cMinY: 167, cMaxY: 620, charH: 454, cx: 199.0, scale: 1.0044, yOffset: 0, xOffset: 0 },
    '7R':  { cMinY: 164, cMaxY: 619, charH: 456, cx: 202.5, scale: 1.0000, yOffset: 0, xOffset: 0 },
    '8R':  { cMinY: 163, cMaxY: 621, charH: 459, cx: 196.0, scale: 0.9935, yOffset: 0, xOffset: 0 },
    '9R':  { cMinY: 164, cMaxY: 623, charH: 460, cx: 193.0, scale: 0.9913, yOffset: 0, xOffset: 0 },
    '10R': { cMinY: 163, cMaxY: 621, charH: 459, cx: 185.0, scale: 0.9935, yOffset: 0, xOffset: 0 },
    '11R': { cMinY: 166, cMaxY: 622, charH: 457, cx: 189.0, scale: 0.9978, yOffset: 0, xOffset: 0 },
    '12R': { cMinY: 165, cMaxY: 621, charH: 457, cx: 196.0, scale: 0.9978, yOffset: 0, xOffset: 0 },
    '13R': { cMinY: 172, cMaxY: 625, charH: 454, cx: 196.5, scale: 1.0044, yOffset: 0, xOffset: 0 },
    '14R': { cMinY: 175, cMaxY: 628, charH: 454, cx: 204.5, scale: 1.0044, yOffset: 0, xOffset: 0 },
    '15R': { cMinY: 164, cMaxY: 617, charH: 454, cx: 202.0, scale: 1.0044, yOffset: 0, xOffset: 0 },
    '16R': { cMinY: 173, cMaxY: 626, charH: 454, cx: 195.0, scale: 1.0044, yOffset: 0, xOffset: 0 },
    '17R': { cMinY: 171, cMaxY: 619, charH: 449, cx: 205.5, scale: 1.0156, yOffset: 0, xOffset: 0 },
    '18R': { cMinY: 173, cMaxY: 621, charH: 449, cx: 208.0, scale: 1.0156, yOffset: 0, xOffset: 0 },
    '19R': { cMinY: 180, cMaxY: 630, charH: 451, cx: 196.5, scale: 1.0111, yOffset: 0, xOffset: 0 },
    '20R': { cMinY: 175, cMaxY: 628, charH: 454, cx: 202.0, scale: 1.0044, yOffset: 0, xOffset: 0 },
    '21R': { cMinY: 170, cMaxY: 626, charH: 457, cx: 195.5, scale: 0.9978, yOffset: 0, xOffset: 0 },
    '22R': { cMinY: 162, cMaxY: 619, charH: 458, cx: 198.5, scale: 0.9956, yOffset: 0, xOffset: 0 },
    '23R': { cMinY: 170, cMaxY: 628, charH: 459, cx: 194.0, scale: 0.9935, yOffset: 0, xOffset: 0 },
    '24R': { cMinY: 169, cMaxY: 626, charH: 458, cx: 197.0, scale: 0.9956, yOffset: 0, xOffset: 0 },
    '25R': { cMinY: 169, cMaxY: 630, charH: 462, cx: 202.0, scale: 0.9870, yOffset: 0, xOffset: 0 },
    '26R': { cMinY: 169, cMaxY: 629, charH: 461, cx: 196.0, scale: 0.9892, yOffset: 0, xOffset: 0 },
    '27R': { cMinY: 168, cMaxY: 630, charH: 463, cx: 202.5, scale: 0.9849, yOffset: 0, xOffset: 0 },
    '28R': { cMinY: 167, cMaxY: 627, charH: 461, cx: 198.5, scale: 0.9892, yOffset: 0, xOffset: 0 },
    '29R': { cMinY: 169, cMaxY: 629, charH: 461, cx: 200.5, scale: 0.9892, yOffset: 0, xOffset: 0 },
    '30R': { cMinY: 143, cMaxY: 624, charH: 482, cx: 202.0, scale: 0.9461, yOffset: 0, xOffset: 0 },
    '31R': { cMinY: 152, cMaxY: 628, charH: 477, cx: 207.0, scale: 0.9560, yOffset: 0, xOffset: 0 },
    '32R': { cMinY: 150, cMaxY: 626, charH: 477, cx: 203.0, scale: 0.9560, yOffset: 0, xOffset: 0 },
    '33R': { cMinY: 152, cMaxY: 625, charH: 474, cx: 200.5, scale: 0.9620, yOffset: 0, xOffset: 0 },
    '34R': { cMinY: 152, cMaxY: 624, charH: 473, cx: 203.0, scale: 0.9641, yOffset: 0, xOffset: 0 },
    '35R': { cMinY: 173, cMaxY: 624, charH: 452, cx: 210.5, scale: 1.0088, yOffset: 0, xOffset: 0 },
    '36R': { cMinY: 166, cMaxY: 619, charH: 454, cx: 205.0, scale: 1.0044, yOffset: 0, xOffset: 0 },

    'L1':  { cMinY: 172, cMaxY: 621, charH: 450, cx: 197.5, scale: 1.0133, yOffset: 0, xOffset: 0 },
    'L2':  { cMinY: 173, cMaxY: 621, charH: 449, cx: 198.5, scale: 1.0156, yOffset: 0, xOffset: 0 },
    'L3':  { cMinY: 176, cMaxY: 626, charH: 451, cx: 201.5, scale: 1.0111, yOffset: 0, xOffset: 0 },
    'L4':  { cMinY: 169, cMaxY: 620, charH: 452, cx: 200.5, scale: 1.0088, yOffset: 0, xOffset: 0 },
    'L5':  { cMinY: 168, cMaxY: 622, charH: 455, cx: 203.5, scale: 1.0022, yOffset: 0, xOffset: 0 },
    'L6':  { cMinY: 167, cMaxY: 620, charH: 454, cx: 200.0, scale: 1.0044, yOffset: 0, xOffset: 0 },
    'L7':  { cMinY: 164, cMaxY: 619, charH: 456, cx: 196.5, scale: 1.0000, yOffset: 0, xOffset: 0 },
    'L8':  { cMinY: 163, cMaxY: 621, charH: 459, cx: 203.0, scale: 0.9935, yOffset: 0, xOffset: 0 },
    'L9':  { cMinY: 164, cMaxY: 623, charH: 460, cx: 206.0, scale: 0.9913, yOffset: 0, xOffset: 0 },
    'L10': { cMinY: 163, cMaxY: 621, charH: 459, cx: 214.0, scale: 0.9935, yOffset: 0, xOffset: 0 },
    'L11': { cMinY: 166, cMaxY: 622, charH: 457, cx: 210.0, scale: 0.9978, yOffset: 0, xOffset: 0 },
    'L12': { cMinY: 165, cMaxY: 621, charH: 457, cx: 203.0, scale: 0.9978, yOffset: 0, xOffset: 0 },
    'L13': { cMinY: 172, cMaxY: 625, charH: 454, cx: 202.5, scale: 1.0044, yOffset: 0, xOffset: 0 },
    'L14': { cMinY: 175, cMaxY: 628, charH: 454, cx: 194.5, scale: 1.0044, yOffset: 0, xOffset: 0 },
    'L15': { cMinY: 164, cMaxY: 617, charH: 454, cx: 197.0, scale: 1.0044, yOffset: 0, xOffset: 0 },
    'L16': { cMinY: 173, cMaxY: 626, charH: 454, cx: 204.0, scale: 1.0044, yOffset: 0, xOffset: 0 },
    'L17': { cMinY: 171, cMaxY: 619, charH: 449, cx: 193.5, scale: 1.0156, yOffset: 0, xOffset: 0 },
    'L18': { cMinY: 173, cMaxY: 621, charH: 449, cx: 191.0, scale: 1.0156, yOffset: 0, xOffset: 0 },
    'L19': { cMinY: 180, cMaxY: 630, charH: 451, cx: 202.5, scale: 1.0111, yOffset: 0, xOffset: 0 },
    'L20': { cMinY: 175, cMaxY: 628, charH: 454, cx: 197.0, scale: 1.0044, yOffset: 0, xOffset: 0 },
    'L21': { cMinY: 170, cMaxY: 626, charH: 457, cx: 203.5, scale: 0.9978, yOffset: 0, xOffset: 0 },
    'L22': { cMinY: 162, cMaxY: 619, charH: 458, cx: 200.5, scale: 0.9956, yOffset: 0, xOffset: 0 },
    'L23': { cMinY: 170, cMaxY: 628, charH: 459, cx: 205.0, scale: 0.9935, yOffset: 0, xOffset: 0 },
    'L24': { cMinY: 169, cMaxY: 626, charH: 458, cx: 202.0, scale: 0.9956, yOffset: 0, xOffset: 0 },
    'L25': { cMinY: 169, cMaxY: 630, charH: 462, cx: 197.0, scale: 0.9870, yOffset: 0, xOffset: 0 },
    'L26': { cMinY: 169, cMaxY: 629, charH: 461, cx: 203.0, scale: 0.9892, yOffset: 0, xOffset: 0 },
    'L27': { cMinY: 168, cMaxY: 630, charH: 463, cx: 196.5, scale: 0.9849, yOffset: 0, xOffset: 0 },
    'L28': { cMinY: 167, cMaxY: 627, charH: 461, cx: 200.5, scale: 0.9892, yOffset: 0, xOffset: 0 },
    'L29': { cMinY: 169, cMaxY: 629, charH: 461, cx: 198.5, scale: 0.9892, yOffset: 0, xOffset: 0 },
    'L30': { cMinY: 143, cMaxY: 624, charH: 482, cx: 197.0, scale: 0.9461, yOffset: 0, xOffset: 0 },
    'L31': { cMinY: 152, cMaxY: 628, charH: 477, cx: 192.0, scale: 0.9560, yOffset: 0, xOffset: 0 },
    'L32': { cMinY: 150, cMaxY: 626, charH: 477, cx: 196.0, scale: 0.9560, yOffset: 0, xOffset: 0 },
    'L33': { cMinY: 152, cMaxY: 625, charH: 474, cx: 198.5, scale: 0.9620, yOffset: 0, xOffset: 0 },
    'L34': { cMinY: 152, cMaxY: 624, charH: 473, cx: 196.0, scale: 0.9641, yOffset: 0, xOffset: 0 },
    'L35': { cMinY: 173, cMaxY: 624, charH: 452, cx: 188.5, scale: 1.0088, yOffset: 0, xOffset: 0 },
    'L36': { cMinY: 166, cMaxY: 619, charH: 454, cx: 194.0, scale: 1.0044, yOffset: 0, xOffset: 0 }
  },
  loaded: false
};

// Exact tight opaque source bounds for every _day building PNG — automatically synced 1:1
// to the corresponding night sprite's targetW, targetH, doorRatio, yOffset, and spanBlocks.
const DAY_BUILDING_BOUNDS = {
  'comm_1_bakery': { sx: 292, sy: 36, sw: 431, sh: 472 },
  'comm_1_grocery': { sx: 338, sy: 38, sw: 380, sh: 490 },
  'comm_1_cafe': { sx: 265, sy: 42, sw: 498, sh: 480 },
  'fire': { sx: 266, sy: 44, sw: 487, sh: 486 },
  'police': { sx: 489, sy: 123, sw: 1834, sh: 1507 },
  'city_hall': { sx: 214, sy: 16, sw: 2251, sh: 1584 },
  'school': { sx: 58, sy: 98, sw: 2809, sh: 1297 },
  'university': { sx: 192, sy: 192, sw: 2298, sh: 1331 },
  'res_level0': { sx: 4, sy: 4, sw: 1016, sh: 991 },
  'res_level1': { sx: 4, sy: 4, sw: 921, sh: 997 },
  'res_level2': { sx: 4, sy: 0, sw: 839, sh: 1264 },
  'res_level3': { sx: 4, sy: 4, sw: 682, sh: 1353 },
  'res_level4': { sx: 1, sy: 4, sw: 767, sh: 1365 },
  'ind_level1': { sx: 4, sy: 4, sw: 982, sh: 919 },
  'ind_level2': { sx: 0, sy: 4, sw: 1024, sh: 1016 },
  'ind_level3': { sx: 0, sy: 1, sw: 896, sh: 1199 },
  'ind_level4': { sx: 0, sy: 4, sw: 848, sh: 1260 },
  'bus_station': { sx: 4, sy: 4, sw: 1160, sh: 883 },
  'railway_station': { sx: 4, sy: 3, sw: 1190, sh: 875 },
  'powerline_above': { sx: 4, sy: 4, sw: 615, sh: 1354 },
  'wind_plant': { sx: 4, sy: 4, sw: 720, sh: 1361 },
  'solar_plant': { sx: 3, sy: 4, sw: 1258, sh: 840 },
  'coal_plant': { sx: 4, sy: 1, sw: 973, sh: 1022 },
  'nuclear_plant': { sx: 0, sy: 4, sw: 1024, sh: 945 },
  'hospital': { sx: 4, sy: 4, sw: 1182, sh: 877 },
  'stadium': { sx: 4, sy: 4, sw: 1354, sh: 734 },
  'park': { sx: 4, sy: 1, sw: 1189, sh: 895 },
  'scrubber': { sx: 4, sy: 4, sw: 877, sh: 1179 },
  'water_pump': { sx: 4, sy: 0, sw: 1153, sh: 895 },
  'news_hq': { sx: 145, sy: 18, sw: 910, sh: 760 }
};
Object.keys(DAY_BUILDING_BOUNDS).forEach((baseKey) => {
  const base = SPRITES.crops[baseKey];
  if (!base) return;
  const syncedW = base.targetW || Math.round((base.baseH || 250) * (base.sw / base.sh));
  const syncedH = base.targetH || (base.baseH || 250);
  SPRITES.crops[`${baseKey}_day`] = {
    ...base,
    ...DAY_BUILDING_BOUNDS[baseKey],
    targetW: syncedW,
    targetH: syncedH
  };
});

function loadGameSprites(onComplete, onProgress) {
  const manifest = {
    // 4-Layer Parallax Background System (in sprites/backgrounds/)
    'bg_sky': 'sprites/backgrounds/bg_sky.png',
    'bg_sky_day': 'sprites/backgrounds/bg_sky_day.png',
    'bg_skyline_far': 'sprites/backgrounds/bg_skyline_far.png',
    'bg_skyline_far_day': 'sprites/backgrounds/bg_skyline_far_day.png',
    'bg_train': 'sprites/backgrounds/bg_train.png',
    'bg_train_day': 'sprites/backgrounds/bg_train_day.png',
    'bg_train_viaduct': 'sprites/backgrounds/bg_train_viaduct.png',
    'bg_power_lines': 'sprites/backgrounds/bg_power_lines.png',
    'by_sidewalkandstreet': 'sprites/backgrounds/bg_sidewalkandstreet.png',
    'by_sidewalkandstreet_day': 'sprites/backgrounds/by_sidewalkandstreet_day.png',

    // Indoor Locations (in sprites/backgrounds/Indoor locations/)
    'indoor_mayor_office': "sprites/backgrounds/Indoor locations/Mayor's Office.png",
    'indoor_mayor_office_day': "sprites/backgrounds/Indoor locations/Mayor's office_day.png",
    'indoor_bm_home_poor': 'sprites/backgrounds/Indoor locations/Business home Poor.png',
    'indoor_bm_home_poor_day': 'sprites/backgrounds/Indoor locations/Business Home Poor_day.png',
    'indoor_bm_home_mid': 'sprites/backgrounds/Indoor locations/Business Home Mid.png',
    'indoor_bm_home_mid_day': 'sprites/backgrounds/Indoor locations/Business Home Mid_day.png',
    'indoor_bm_home_rich': 'sprites/backgrounds/Indoor locations/Business Home Rich.png',
    'indoor_bm_home_rich_day': 'sprites/backgrounds/Indoor locations/Business Home Rich_Day.png',
    'indoor_police_hq': 'sprites/backgrounds/Indoor locations/Police HQ.png',
    'indoor_police_hq_day': 'sprites/backgrounds/Indoor locations/Police HQ_day.png',
    'indoor_news_hq': 'sprites/backgrounds/Indoor locations/Newsroom HQ.png',
    'indoor_news_hq_day': 'sprites/backgrounds/Indoor locations/Newsroom HQ_day.png',
    'news_hq': 'sprites/buildings/news_hq.png',
    'news_hq_day': 'sprites/buildings/news_hq_day.png',

    // Storefront, Zone, Civic, Transit, Power, Eco & Special Project Building Facades (Night + _day)
    'comm_1_bakery': 'sprites/buildings/bakery.png',
    'comm_1_bakery_day': 'sprites/buildings/bakery_day.png',
    'comm_1_grocery': 'sprites/buildings/grocery.png',
    'comm_1_grocery_day': 'sprites/buildings/grocery_day.png',
    'comm_1_cafe': 'sprites/buildings/cafe.png',
    'comm_1_cafe_day': 'sprites/buildings/cafe_day.png',
    'res_level0': 'sprites/buildings/res_level0.png',
    'res_level0_day': 'sprites/buildings/res_level0_day.png',
    'res_level1': 'sprites/buildings/res_level1.png',
    'res_level1_day': 'sprites/buildings/res_level1_day.png',
    'res_level2': 'sprites/buildings/res_level2.png',
    'res_level2_day': 'sprites/buildings/res_level2_day.png',
    'res_level3': 'sprites/buildings/res_level3.png',
    'res_level3_day': 'sprites/buildings/res_level3_day.png',
    'res_level4': 'sprites/buildings/res_level4.png',
    'res_level4_day': 'sprites/buildings/res_level4_day.png',
    'ind_level1': 'sprites/buildings/ind_level1.png',
    'ind_level1_day': 'sprites/buildings/ind_level1_day.png',
    'ind_level2': 'sprites/buildings/ind_level2.png',
    'ind_level2_day': 'sprites/buildings/ind_level2_day.png',
    'ind_level3': 'sprites/buildings/ind_level3.png',
    'ind_level3_day': 'sprites/buildings/ind_level3_day.png',
    'ind_level4': 'sprites/buildings/ind_level4.png',
    'ind_level4_day': 'sprites/buildings/ind_level4_day.png',
    'fire': 'sprites/buildings/fire_station.png',
    'fire_day': 'sprites/buildings/fire_station_day.png',
    'police': 'sprites/buildings/Police.png',
    'police_day': 'sprites/buildings/Police_day.png',
    'hospital': 'sprites/buildings/hospital.png',
    'hospital_day': 'sprites/buildings/hospital_day.png',
    'city_hall': 'sprites/buildings/City_Hall.png',
    'city_hall_day': 'sprites/buildings/City_Hall_day.png',
    'school': 'sprites/buildings/School.png',
    'school_day': 'sprites/buildings/School+day.png',
    'university': 'sprites/buildings/University.png',
    'university_day': 'sprites/buildings/University_day.png',
    'bus_station': 'sprites/buildings/bus_station.png',
    'bus_station_day': 'sprites/buildings/bus_station_day.png',
    'railway_station': 'sprites/buildings/railway_station.png',
    'railway_station_day': 'sprites/buildings/railway_station_day.png',
    'powerline_above': 'sprites/buildings/powerline_above.png',
    'powerline_above_day': 'sprites/buildings/powerline_above_day.png',
    'wind_plant': 'sprites/buildings/wind_plant.png',
    'wind_plant_day': 'sprites/buildings/wind_plant_day.png',
    'solar_plant': 'sprites/buildings/solar_plant.png',
    'solar_plant_day': 'sprites/buildings/solar_plant_day.png',
    'coal_plant': 'sprites/buildings/coal_plant.png',
    'coal_plant_day': 'sprites/buildings/coal_plant_day.png',
    'nuclear_plant': 'sprites/buildings/nuclear_plant.png',
    'nuclear_plant_day': 'sprites/buildings/nuclear_plant_day.png',
    'stadium': 'sprites/buildings/stadium.png',
    'stadium_day': 'sprites/buildings/stadium_day.png',
    'park': 'sprites/buildings/park.png',
    'park_day': 'sprites/buildings/park_day.png',
    'scrubber': 'sprites/buildings/scrubber.png',
    'scrubber_day': 'sprites/buildings/scrubber_day.png',
    'water_pump': 'sprites/buildings/water_pump.png',
    'water_pump_day': 'sprites/buildings/water_pump_day.png',

    // Street Deck & Curb Sprites (Night + _day props)
    'curb_left': 'sprites/ground/curb_left.png',
    'curb_mid': 'sprites/ground/curb_mid.png',
    'curb_right': 'sprites/ground/curb_right.png',
    'road_asphalt': 'sprites/ground/road_asphalt.png',
    'crosswalk': 'sprites/ground/crosswalk.png',
    'street_lamp': 'sprites/ground/lamp.png',
    'street_lamp_day': 'sprites/ground/lamp_day.png',
    'street_trash_can': 'sprites/ground/trash_can.png',
    'street_trash_can_day': 'sprites/ground/trash_can_day.png',
    'street_bench': 'sprites/ground/bench.png',
    'street_bench_day': 'sprites/ground/bench_day.png'
  };

  // Mr Mayor Character Animation Sprites (in sprites/Characters/Mr Mayor/)
  const mayorManifest = {
    'Face': 'sprites/Characters/Mr Mayor/Face.png',
    'R': 'sprites/Characters/Mr Mayor/R.png',
    'R_fallback': 'sprites/Characters/Mr Mayor/R.jpg',
    'L': 'sprites/Characters/Mr Mayor/L.png'
  };
  for (let i = 1; i <= 36; i++) {
    mayorManifest[`${i}R`] = `sprites/Characters/Mr Mayor/${i}R.png`;
    mayorManifest[`L${i}`] = `sprites/Characters/Mr Mayor/L${i}.png`;
  }

  // Vehicle Animation Frames (in sprites/Animation frames/)
  // Car1..Car6: native Left-to-Right (dir = 1)
  // bus3..bus6: native Right-to-Left (dir = -1)
  const vehicleManifest = {};
  for (let i = 1; i <= 6; i++) {
    vehicleManifest[`car${i}`] = `sprites/Animation frames/Car${i}.png`;
  }
  for (let i = 3; i <= 6; i++) {
    vehicleManifest[`bus${i}`] = `sprites/Animation frames/bus${i}.png`;
  }

  // Pedestrian Animation Frames (in sprites/Animation frames/)
  // Sequence: Girl1a, Girl2, Girl3, Girl4, Girl1b, Girl2, Girl3, Girl4
  const pedestrianManifest = {
    'Girl1a': 'sprites/Animation frames/Girl1a.png',
    'Girl1b': 'sprites/Animation frames/Girl1b.png',
    'Girl2': 'sprites/Animation frames/Girl2.png',
    'Girl3': 'sprites/Animation frames/Girl3.png',
    'Girl4': 'sprites/Animation frames/Girl4.png'
  };

  const entries = new Map();
  const registerEntry = (category, key, url, store) => {
    const img = new Image();
    store[key] = img;
    entries.set(`${category}:${key}`, { category, key, url, img, status: 'pending', callbacks: [] });
  };

  Object.keys(manifest).forEach(key => registerEntry('buildings', key, manifest[key], SPRITES.buildings));
  Object.keys(mayorManifest).forEach(key => registerEntry('mayor', key, mayorManifest[key], SPRITES.mayor));
  Object.keys(vehicleManifest).forEach(key => registerEntry('vehicles', key, vehicleManifest[key], SPRITES.vehicles));
  Object.keys(pedestrianManifest).forEach(key => registerEntry('pedestrians', key, pedestrianManifest[key], SPRITES.pedestrians));

  const isDeferredKey = (category, key) => {
    if (category !== 'buildings') return false;
    return key.startsWith('indoor_') || key.endsWith('_day');
  };

  const criticalEntries = [];
  const bgQueue = [];
  for (const entry of entries.values()) {
    if (isDeferredKey(entry.category, entry.key)) bgQueue.push(entry);
    else criticalEntries.push(entry);
  }

  const loadEntry = (entry, onDone) => {
    if (entry.status === 'loaded' || entry.status === 'error') {
      if (onDone) onDone();
      return;
    }
    if (onDone) entry.callbacks.push(onDone);
    if (entry.status === 'loading') return;

    entry.status = 'loading';
    const finish = (ok) => {
      entry.status = ok ? 'loaded' : 'error';
      const cbs = entry.callbacks.splice(0);
      cbs.forEach(cb => { try { cb(entry); } catch (_) {} });
    };

    entry.img.onload = () => finish(true);
    entry.img.onerror = () => {
      if (entry.category === 'mayor' && entry.key === 'R' && !entry.img.datasetFallbackTried) {
        entry.img.datasetFallbackTried = true;
        entry.img.src = 'sprites/Characters/Mr Mayor/R.jpg';
        return;
      }
      console.warn(`[Sprite Missing] Could not load ${entry.url}.`);
      finish(false);
    };
    entry.img.src = entry.url;
  };

  // Gentle background queue (concurrency = 3) for deferred indoor & _day sprites
  let bgStarted = false;
  let activeBg = 0;
  const maxBgConcurrency = 3;
  const pumpBgQueue = () => {
    if (!bgStarted) return;
    while (activeBg < maxBgConcurrency && bgQueue.length > 0) {
      const next = bgQueue.shift();
      if (!next || next.status === 'loaded' || next.status === 'error' || next.status === 'loading') continue;
      activeBg++;
      loadEntry(next, () => {
        activeBg = Math.max(0, activeBg - 1);
        pumpBgQueue();
      });
    }
  };

  const promoteBuildingKeys = (keys = []) => {
    for (let i = keys.length - 1; i >= 0; i--) {
      const entry = entries.get(`buildings:${keys[i]}`);
      if (!entry || entry.status !== 'pending') continue;
      const idx = bgQueue.indexOf(entry);
      if (idx >= 0) bgQueue.splice(idx, 1);
      bgQueue.unshift(entry);
    }
    if (bgStarted) pumpBgQueue();
  };

  window.spriteLoader = {
    startBackgroundQueue: () => {
      if (bgStarted) return;
      bgStarted = true;
      pumpBgQueue();
    },
    prioritizeLighting: (mode) => {
      if (mode === 'day' || mode === 'cycle') {
        const dayKeys = [];
        for (const e of entries.values()) {
          if (e.category === 'buildings' && e.key.endsWith('_day') && !e.key.startsWith('indoor_')) {
            dayKeys.push(e.key);
          }
        }
        promoteBuildingKeys(dayKeys);
      }
    },
    prioritizeRole: (role, lightingMode = 'night') => {
      const keys = [];
      if (role === 'police') keys.push('indoor_police_hq', 'indoor_police_hq_day');
      else if (role === 'journalist') keys.push('indoor_news_hq', 'indoor_news_hq_day');
      else if (role === 'businessman') {
        keys.push('indoor_bm_home_poor', 'indoor_bm_home_mid', 'indoor_bm_home_rich',
          'indoor_bm_home_poor_day', 'indoor_bm_home_mid_day', 'indoor_bm_home_rich_day');
      } else {
        keys.push('indoor_mayor_office', 'indoor_mayor_office_day');
      }
      if (lightingMode === 'day' || lightingMode === 'cycle') {
        for (const e of entries.values()) {
          if (e.category === 'buildings' && e.key.endsWith('_day') && !e.key.startsWith('indoor_')) {
            keys.push(e.key);
          }
        }
      }
      promoteBuildingKeys(keys);
    },
    isReady: (key) => {
      const entry = entries.get(`buildings:${key}`);
      if (!entry) return true;
      return entry.status === 'loaded' || entry.status === 'error';
    },
    ensureSpriteLoaded: (key, cb) => {
      const entry = entries.get(`buildings:${key}`);
      if (!entry || entry.status === 'loaded' || entry.status === 'error') {
        if (cb) cb();
        return;
      }
      const idx = bgQueue.indexOf(entry);
      if (idx >= 0) bgQueue.splice(idx, 1);
      loadEntry(entry, cb);
    },
    getStats: () => ({
      total: entries.size,
      critical: criticalEntries.length,
      deferredRemaining: bgQueue.length
    })
  };

  // Tier 1: Load critical boot sprites with 0-100% progress callback
  const total = criticalEntries.length;
  let loadedCount = 0;
  if (total === 0) {
    SPRITES.loaded = true;
    if (onComplete) onComplete();
    return;
  }

  criticalEntries.forEach(entry => {
    loadEntry(entry, () => {
      loadedCount++;
      if (onProgress) onProgress(loadedCount, total);
      if (loadedCount >= total) {
        if (!SPRITES.mayor['R'] || !SPRITES.mayor['R'].naturalWidth) {
          SPRITES.mayor['R'] = SPRITES.mayor['R_fallback'];
        }
        SPRITES.loaded = true;
        if (onComplete) onComplete();
      }
    });
  });
}

window.SPRITES = SPRITES;
window.loadGameSprites = loadGameSprites;
