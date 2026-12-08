// 2D Side-Scrolling Street Exploration Mode (PNG Blitting + Procedural Fallbacks + 2.5D Corner Rotation)
class StreetExplorationView {
  constructor(canvas, world, onEnterCityHall) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = world;
    this.onEnterCityHall = onEnterCityHall;

    this.active = true;
    this.lightingMode = 'night'; // 'night' (default) | 'day' | 'cycle' (10-minute real-time cycle)
    this.daylightMode = false;
    this.dayNightCycleMs = 10 * 60 * 1000;
    this.dayNightStartTime = Date.now();
    this.time = 0;

    // Mayor's position in the 2D City Grid & Street Corridor
    this.streetOrigin = { x: 22, y: 24 };
    this.heading = 0; // 0 = East (+x), 1 = South (+y), 2 = West (-x), 3 = North (-y)
    this.headingNames = ['EASTBOUND AVE', 'SOUTHBOUND ST', 'WESTBOUND AVE', 'NORTHBOUND ST'];

    // Side-scroller world coordinates (1 slot = 250px wide)
    this.slotWidth = 250;
    this.mayorX = 0;
    this.mayorDir = 1;
    this.mayorWalking = false;
    this.walkCycle = 0;
    this.mayorActivity = 'Inspecting the Town';

    // Mr. Mayor 18 FPS sprite animation state machine
    this.mayorFrame = 'R';
    this.mayorLastDir = 'R';
    this.mayorWalkIndex = 0;
    this.mayorAnimTimer = 0;
    this.mayorTransitionQueue = [];
    this.prevMoveDir = 0;
    this.lastWalkDir = 1;
    this.lastKeyPressed = 'R';
    this.idleTime = 1.0;
    this.moonwalkMode = false;

    // Camera horizontal scroll
    this.cameraX = 0;

    // 90-Degree 2.5D Corner Rotation Animation state
    this.turning90 = false;
    this.turnProgress = 0;
    this.turnDir = 1;
    this.pendingTurnTarget = null;

    // Street Side (1 = default sidewalk side, -1 = opposite sidewalk across the street) & Crosswalk Crossing state
    this.streetSide = 1;
    this.crosswalkSlots = [-9, -6, -3, 0, 3, 6, 9];
    this.crossingStreet = false;
    this.crossProgress = 0;
    this.crossSwapped = false;
    this.crossFromSide = 1;
    this.hoveredCrosswalkSlot = null;

    // Active Street Slots
    this.slots = [];
    this.crossStreets = [];

    // Ambient street entities
    this.pedestrians = [];
    this.streetVehicles = [];
    this.trainX = -400;

    // Input & Hover state
    this.keys = { left: false, right: false };
    this.hoveredDoorSlot = null;
    this.hoveredCorner = null;
    this.inspectedBuildingModal = null;

    // Indoor Location state ('mayor_office', 'business_home', or 'police_hq' between City Map and Street View)
    this.indoorLocation = null; // null = outdoors on street, 'mayor_office' | 'business_home' | 'police_hq'
    this.indoorMayorX = 0.50;   // Normalized X position across the bottom floor (0.08 .. 0.91)
    this.indoorHoveredTarget = null;
    this.advisorActiveTab = 'happiness'; // 'happiness' (Tab 1) | 'campaign' (Tab 2)
    this.bmTabletTab = 'main'; // 'main' | 'politics' | 'police' | 'media'
    this.mayorCommunityTab = 'main'; // 'main' | 'commerce' | 'police' | 'pr'
    this.policeDeskTab = 'main'; // 'main' | 'mayor' | 'businessman' | 'journalist'
    this.onOpenCityMap = null;
    this.onExitToStreet = null;
    this.onEnterBusinessHome = null;
    this.onEnterPoliceHQ = null;
    this.onOpenPoliceCases = null;

    this.bindEvents();
    this.syncFromCityHall();
    this.initAmbientEntities();
  }

  syncFromCityHall() {
    const ch = this.world.findCityHall();
    const chTile = this.world.getTile(ch.x, ch.y);
    const chSize = chTile?.building?.size || 2;
    const ox = chTile?.building?.originX ?? (chSize === 2 ? ch.x - 1 : ch.x);
    const oy = chTile?.building?.originY ?? (chSize === 2 ? ch.y - 1 : ch.y);

    let roadX = ox + (chSize > 1 ? 1 : 0);
    let roadY = oy + chSize;
    let foundRoad = false;
    this.heading = 0;
    this.streetSide = 1;

    // Check all border tiles around the 2x2 (or 1x1) City Hall footprint using its true top-left origin (ox, oy)
    const candidates = [
      // South border (walk East/West on road at y = oy + chSize, looking North at City Hall)
      { rx: ox + 1, ry: oy + chSize, heading: 0, side: 1 },
      { rx: ox, ry: oy + chSize, heading: 0, side: 1 },
      // East border (walk North/South on road at x = ox + chSize, looking West at City Hall)
      { rx: ox + chSize, ry: oy + 1, heading: 3, side: 1 },
      { rx: ox + chSize, ry: oy, heading: 3, side: 1 },
      // North border (walk West/East on road at y = oy - 1, looking South at City Hall)
      { rx: ox, ry: oy - 1, heading: 2, side: 1 },
      { rx: ox + 1, ry: oy - 1, heading: 2, side: 1 },
      // West border (walk South/North on road at x = ox - 1, looking East at City Hall)
      { rx: ox - 1, ry: oy, heading: 1, side: 1 },
      { rx: ox - 1, ry: oy + 1, heading: 1, side: 1 }
    ];

    for (const c of candidates) {
      const nt = this.world.getTile(c.rx, c.ry);
      if (this.world.isRoadSurface(nt)) {
        roadX = c.rx;
        roadY = c.ry;
        this.heading = c.heading;
        this.streetSide = c.side;
        foundRoad = true;
        break;
      }
    }

    // If no road directly touches City Hall yet, search outward for the nearest player-built road on the map
    if (!foundRoad) {
      let bestDist = Infinity;
      for (let y = 0; y < this.world.size; y++) {
        for (let x = 0; x < this.world.size; x++) {
          const t = this.world.getTile(x, y);
          if (t && t.building && t.building.category === 'roads') {
            const d = Math.hypot(x - ch.x, y - ch.y);
            if (d < bestDist) {
              bestDist = d;
              roadX = x;
              roadY = y;
              const hasHorizontal =
                this.world.getTile(x + 1, y)?.building?.category === 'roads' ||
                this.world.getTile(x - 1, y)?.building?.category === 'roads';
              this.heading = hasHorizontal ? 0 : 1;
              this.streetSide = 1;
            }
          }
        }
      }
    }

    this.streetOrigin = { x: roadX, y: roadY };
    this.crossingStreet = false;
    this.crossProgress = 0;
    this.mayorX = 0;
    this.cameraX = 0;
    this.mayorFrame = 'R';
    this.mayorLastDir = 'R';
    this.mayorWalkIndex = 0;
    this.mayorAnimTimer = 0;
    this.mayorTransitionQueue = [];
    this.prevMoveDir = 0;
    this.lastWalkDir = 1;
    this.lastKeyPressed = 'R';
    this.idleTime = 1.0;
    this.rebuildStreetCorridor();
    this.initAmbientEntities();
  }

  syncFromHomeResidence() {
    const home = this.world.findHomeResidence();
    this.syncOutsideTile(home.x, home.y);
  }

  // Spawn Police Chief on the street directly outside the Police Station closest to City Hall
  syncFromPoliceHQ() {
    const hq = this.world.findPoliceChiefHQ();
    const ox = hq.originX ?? hq.x;
    const oy = hq.originY ?? hq.y;
    const sz = hq.size || 2;

    const candidates = [
      { rx: ox + Math.min(1, sz - 1), ry: oy + sz, heading: 0, side: 1 },
      { rx: ox, ry: oy + sz, heading: 0, side: 1 },
      { rx: ox + sz, ry: oy + Math.min(1, sz - 1), heading: 3, side: 1 },
      { rx: ox + sz, ry: oy, heading: 3, side: 1 },
      { rx: ox, ry: oy - 1, heading: 2, side: 1 },
      { rx: ox + Math.min(1, sz - 1), ry: oy - 1, heading: 2, side: 1 },
      { rx: ox - 1, ry: oy, heading: 1, side: 1 },
      { rx: ox - 1, ry: oy + Math.min(1, sz - 1), heading: 1, side: 1 }
    ];

    let roadX = ox;
    let roadY = oy + sz;
    this.heading = 0;
    this.streetSide = 1;
    let found = false;
    for (const c of candidates) {
      const nt = this.world.getTile(c.rx, c.ry);
      if (this.world.isRoadSurface(nt)) {
        roadX = c.rx;
        roadY = c.ry;
        this.heading = c.heading;
        this.streetSide = c.side;
        found = true;
        break;
      }
    }
    if (!found) {
      this.syncOutsideTile(hq.x, hq.y);
      return;
    }

    this.streetOrigin = { x: roadX, y: roadY };
    this.crossingStreet = false;
    this.crossProgress = 0;
    this.mayorX = 0;
    this.cameraX = 0;
    this.mayorFrame = 'R';
    this.mayorLastDir = 'R';
    this.mayorWalkIndex = 0;
    this.mayorAnimTimer = 0;
    this.mayorTransitionQueue = [];
    this.prevMoveDir = 0;
    this.lastWalkDir = 1;
    this.lastKeyPressed = 'R';
    this.idleTime = 1.0;
    this.rebuildStreetCorridor();
    this.initAmbientEntities();
  }

  // Spawn Journalist on Main Street directly outside <City Name> News HQ
  syncFromNewsHQ() {
    const hq = this.world.findNewsHQ();
    const ox = hq.originX ?? hq.x;
    const oy = hq.originY ?? hq.y;
    const sz = hq.size || 2;
    const candidates = [
      { rx: ox + Math.min(1, sz - 1), ry: oy + sz, heading: 0, side: 1 },
      { rx: ox, ry: oy + sz, heading: 0, side: 1 },
      { rx: ox + sz, ry: oy + Math.min(1, sz - 1), heading: 3, side: 1 },
      { rx: ox - 1, ry: oy + Math.min(1, sz - 1), heading: 1, side: 1 }
    ];
    let found = false;
    for (const c of candidates) {
      const nt = this.world.getTile(c.rx, c.ry);
      if (this.world.isRoadSurface(nt)) {
        this.streetOrigin = { x: c.rx, y: c.ry };
        this.heading = c.heading;
        this.streetSide = c.side;
        found = true;
        break;
      }
    }
    if (!found) {
      this.syncOutsideTile(hq.x, hq.y);
      return;
    }
    this.crossingStreet = false;
    this.crossProgress = 0;
    this.mayorX = 0;
    this.cameraX = 0;
    this.mayorFrame = 'R';
    this.mayorLastDir = 'R';
    this.mayorWalkIndex = 0;
    this.mayorAnimTimer = 0;
    this.mayorTransitionQueue = [];
    this.prevMoveDir = 0;
    this.lastWalkDir = 1;
    this.lastKeyPressed = 'R';
    this.idleTime = 1.0;
    this.rebuildStreetCorridor();
    this.initAmbientEntities();
  }

  syncOutsideTile(gx, gy) {
    let roadX = gx;
    let roadY = gy;
    this.heading = 0;
    this.streetSide = -1;
    let foundRoad = false;

    const targetTile = this.world.getTile(gx, gy);

    // 1. If the player clicked directly on a Road / Street tile, drop them right onto that street!
    if (this.world.isRoadSurface(targetTile)) {
      const hasEW = this.world.isRoadSurface(this.world.getTile(gx - 1, gy)) || this.world.isRoadSurface(this.world.getTile(gx + 1, gy));
      const hasNS = this.world.isRoadSurface(this.world.getTile(gx, gy - 1)) || this.world.isRoadSurface(this.world.getTile(gx, gy + 1));
      roadX = gx;
      roadY = gy;
      this.heading = hasEW ? 0 : (hasNS ? 1 : 0);
      this.streetSide = -1;
      foundRoad = true;
    }

    // 2. Otherwise search adjacent roads around the full building footprint (handles 2x2 landmarks & L3/L4 towers!)
    if (!foundRoad) {
      const b = targetTile?.building;
      const ox = b ? (b.originX ?? gx) : gx;
      const oy = b ? (b.originY ?? gy) : gy;
      const sz = b ? (b.size || 1) : 1;

      const candidates = [];
      for (let dy = 0; dy < sz; dy++) {
        for (let dx = 0; dx < sz; dx++) {
          const tx = ox + dx;
          const ty = oy + dy;
          candidates.push(
            { rx: tx, ry: ty - 1, heading: 0, side: -1 },
            { rx: tx, ry: ty + 1, heading: 0, side: 1 },
            { rx: tx - 1, ry: ty, heading: 1, side: 1 },
            { rx: tx + 1, ry: ty, heading: 3, side: 1 }
          );
        }
      }

      for (const c of candidates) {
        const nt = this.world.getTile(c.rx, c.ry);
        if (this.world.isRoadSurface(nt)) {
          roadX = c.rx;
          roadY = c.ry;
          this.heading = c.heading;
          this.streetSide = c.side;
          foundRoad = true;
          break;
        }
      }
    }

    // 3. Fallback: nearest road within radius 5 so clicking inner tiles still teleports nearby
    if (!foundRoad) {
      let bestDist = Infinity;
      for (let r = 1; r <= 5 && !foundRoad; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const nt = this.world.getTile(gx + dx, gy + dy);
            if (!this.world.isRoadSurface(nt)) continue;
            const d = Math.hypot(dx, dy);
            if (d < bestDist) {
              bestDist = d;
              roadX = gx + dx;
              roadY = gy + dy;
              const hasEW = this.world.isRoadSurface(this.world.getTile(roadX - 1, roadY)) || this.world.isRoadSurface(this.world.getTile(roadX + 1, roadY));
              this.heading = hasEW ? 0 : 1;
              this.streetSide = -1;
              foundRoad = true;
            }
          }
        }
      }
    }

    if (!foundRoad) {
      this.syncFromCityHall();
      return;
    }

    this.streetOrigin = { x: roadX, y: roadY };
    this.crossingStreet = false;
    this.crossProgress = 0;
    this.mayorX = 0;
    this.cameraX = 0;
    this.mayorFrame = 'R';
    this.mayorLastDir = 'R';
    this.mayorWalkIndex = 0;
    this.mayorAnimTimer = 0;
    this.mayorTransitionQueue = [];
    this.prevMoveDir = 0;
    this.lastWalkDir = 1;
    this.lastKeyPressed = 'R';
    this.idleTime = 1.0;
    this.rebuildStreetCorridor();
    this.initAmbientEntities();
  }

  // Returns the active horizontal world-space render window:
  // Visible viewport [cameraX - 0.5*W, cameraX + 0.5*W] plus half the visible width (0.5*W) off-screen on either side
  getActiveRenderBounds(W = this.canvas.width) {
    const visibleHalf = W * 0.5;
    const offscreenHalf = W * 0.5; // Half of what the player can see on either side off-screen
    const radius = visibleHalf + offscreenHalf; // Total 1.0 * W on each side of cameraX
    const corridorLeft = (this.corridorMinX ?? -this.slotWidth * 12) - this.slotWidth * 0.65;
    const corridorRight = (this.corridorMaxX ?? this.slotWidth * 12) + this.slotWidth * 0.65;
    return {
      minX: Math.max(corridorLeft, this.cameraX - radius),
      maxX: Math.min(corridorRight, this.cameraX + radius),
      rawMinX: this.cameraX - radius,
      rawMaxX: this.cameraX + radius,
      radius
    };
  }

  rebuildStreetCorridor() {
    this.slots = [];
    this.crossStreets = [];
    this.crosswalkSlots = [];

    const fwdVecs = [
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: -1 }
    ];
    const facadeVecs = [
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 }
    ];

    const fwd = fwdVecs[this.heading];
    const baseFac = facadeVecs[this.heading];
    const side = this.streetSide || 1;
    const fac = { dx: baseFac.dx * side, dy: baseFac.dy * side };

    // Trace the full continuous street in both directions (-s and +s) so the player can walk as long as the street is
    let minS = 0;
    for (let s = -1; s >= -this.world.size; s--) {
      const rx = this.streetOrigin.x + fwd.dx * s;
      const ry = this.streetOrigin.y + fwd.dy * s;
      const t = this.world.getTile(rx, ry);
      if (!t) break;
      if (this.world.isRoadSurface(t)) {
        minS = s;
      } else {
        break;
      }
    }

    let maxS = 0;
    for (let s = 1; s <= this.world.size; s++) {
      const rx = this.streetOrigin.x + fwd.dx * s;
      const ry = this.streetOrigin.y + fwd.dy * s;
      const t = this.world.getTile(rx, ry);
      if (!t) break;
      if (this.world.isRoadSurface(t)) {
        maxS = s;
      } else {
        break;
      }
    }

    // Only use a small walkable fallback if the player is NOT standing on any road tile (brand-new unbuilt city).
    // When on an actual road, strictly trace connected road tiles so Street View matches the 2D City Map 1:1!
    const originIsRoad = this.world.isRoadSurface(this.world.getTile(this.streetOrigin.x, this.streetOrigin.y));
    if (!originIsRoad && maxS - minS < 4) {
      for (let s = -2; s <= 2; s++) {
        const rx = this.streetOrigin.x + fwd.dx * s;
        const ry = this.streetOrigin.y + fwd.dy * s;
        if (this.world.getTile(rx, ry)) {
          minS = Math.min(minS, s);
          maxS = Math.max(maxS, s);
        }
      }
    }

    this.minSlot = minS;
    this.maxSlot = maxS;
    this.corridorMinX = minS * this.slotWidth;
    this.corridorMaxX = maxS * this.slotWidth;

    for (let s = minS; s <= maxS; s++) {
      const rx = this.streetOrigin.x + fwd.dx * s;
      const ry = this.streetOrigin.y + fwd.dy * s;
      const roadTile = this.world.getTile(rx, ry);
      const tileIsRoad = this.world.isRoadSurface(roadTile);

      const bx = rx + fac.dx;
      const by = ry + fac.dy;
      const bTile = this.world.getTile(bx, by);

      const crossTile1 = this.world.getTile(rx + fac.dx, ry + fac.dy);
      const crossTile2 = this.world.getTile(rx + fac.dx * 2, ry + fac.dy * 2);
      const crossIsStation = Boolean(crossTile1?.building?.id === 'railway_station');
      const crossStep1 = this.world.isRoadSurface(crossTile1);
      const crossStep2 = this.world.isRoadSurface(crossTile2);
      const sideLeftRoad = this.world.isRoadSurface(this.world.getTile(rx + fac.dx - fwd.dx, ry + fac.dy - fwd.dy));
      const sideRightRoad = this.world.isRoadSurface(this.world.getTile(rx + fac.dx + fwd.dx, ry + fac.dy + fwd.dy));
      const isParallelRoadStrip = !crossStep2 && (sideLeftRoad || sideRightRoad);
      const isCrossRoad = tileIsRoad && (crossIsStation ? crossStep2 : (crossStep1 && !isParallelRoadStrip));

      this.slots.push({
        slotIndex: s,
        worldX: s * this.slotWidth,
        gridX: bx,
        gridY: by,
        roadGridX: rx,
        roadGridY: ry,
        roadTile,
        tile: bTile,
        building: bTile ? bTile.building : null,
        isCrossStreet: isCrossRoad
      });

      if (isCrossRoad) {
        this.crossStreets.push(s);
      }

      // Periodic crosswalks every 3 blocks along the entire street across the whole map
      if (s % 3 === 0) {
        this.crosswalkSlots.push(s);
      }
    }

    if (this.crosswalkSlots.length === 0) {
      this.crosswalkSlots.push(0);
    }

    // Pair consecutive slots belonging to the same multi-tile building (2x2, 3x3, or 5x5) so it spans seamlessly
    for (let i = 0; i < this.slots.length - 1; i++) {
      const slot = this.slots[i];
      if (slot.isCrossStreet || slot.skipFacade) continue;
      const b = slot.building;
      if (b && ((b.size && b.size > 1) || ['city_hall', 'school', 'university', 'railway_station', 'nuclear_plant', 'stadium', 'solar_plant', 'coal_plant', 'police', 'news_hq'].includes(b.id))) {
        const maxSpan = Math.max(2, b.size || 2);
        let span = 1;
        while (i + span < this.slots.length) {
          const nextSlot = this.slots[i + span];
          if (nextSlot.isCrossStreet || nextSlot.skipFacade) break;
          const nextB = nextSlot.building;
          const sameFootprint =
            nextB &&
            b.id === nextB.id &&
            b.originX !== undefined &&
            b.originX === nextB.originX &&
            b.originY === nextB.originY;
          if (!sameFootprint) break;
          nextSlot.skipFacade = true;
          nextSlot.masterSlot = slot;
          span++;
          if (span >= maxSpan) break;
        }
        if (span > 1) {
          slot.spanSlots = span;
          slot.facadeCenterX = slot.worldX + this.slotWidth * 0.5 * (span - 1);
        }
      }
    }
  }

  initAmbientEntities() {
    this.pedestrians = [];
    for (let i = -6; i <= 6; i++) {
      this.pedestrians.push({
        x: i * 190 + Math.random() * 80,
        dir: Math.random() < 0.5 ? 1 : -1,
        speed: 44 + Math.random() * 12, // ~44-56 px/s natural sidewalk walking pace
        phase: Math.random() * Math.PI * 2,
        frameIndex: Math.floor(Math.random() * 8),
        distAccumulator: Math.random() * 6.9,
        type: Math.abs(i) % 3
      });
    }

    this.streetVehicles = [
      { x: -350, dir: 1, speed: 150, kind: 'car', frameIndex: 0, animTimer: 0 },
      { x: 420, dir: -1, speed: 120, kind: 'bus', frameIndex: 0, animTimer: 0.02 },
      { x: 950, dir: -1, speed: 165, kind: 'car', frameIndex: 2, animTimer: 0.04 },
      { x: -1150, dir: 1, speed: 125, kind: 'bus', frameIndex: 2, animTimer: 0.06 }
    ];

    // Keep AI Mayor, Business Man, Police Chief & Journalist roaming independently across the 2D city map
    // (Never teleport them to follow the player when turning corners!)
    this.ensureAIRoamingNPCs(false);
    this.projectAIRoamingNPCsToCorridor();
  }

  getAllRoadTilesForAI() {
    const roads = [];
    for (let y = 0; y < this.world.size; y++) {
      for (let x = 0; x < this.world.size; x++) {
        const t = this.world.getTile(x, y);
        if (this.world.isRoadSurface(t)) roads.push({ x, y });
      }
    }
    return roads;
  }

  createAIRoamingNPC(role, speedTilesPerSec, walkStart, allRoads, usedKeys) {
    // Pick a random valid road tile spread across the city (preferring distinct spots so AIs start doing their own thing)
    let start = { x: this.streetOrigin?.x ?? 22, y: this.streetOrigin?.y ?? 24 };
    if (allRoads.length > 0) {
      let chosen = null;
      for (let tries = 0; tries < 24; tries++) {
        const cand = allRoads[Math.floor(Math.random() * allRoads.length)];
        const k = `${cand.x},${cand.y}`;
        if (!usedKeys.has(k)) {
          chosen = cand;
          break;
        }
      }
      start = chosen || allRoads[Math.floor(Math.random() * allRoads.length)];
      usedKeys.add(`${start.x},${start.y}`);
    }
    const npc = {
      role,
      gx: start.x,
      gy: start.y,
      fromX: start.x,
      fromY: start.y,
      toX: start.x,
      toY: start.y,
      progress: 1,
      moveDirX: 0,
      moveDirY: 0,
      tilesPerSec: speedTilesPerSec,
      pauseTimer: Math.random() * 1.6,
      paused: false,
      walkIndex: walkStart,
      animTimer: 0,
      onCurrentStreet: false,
      x: 0,
      dir: Math.random() < 0.5 ? 1 : -1
    };
    this.pickNextAIRoadStep(npc);
    return npc;
  }

  ensureAIRoamingNPCs(forceReset = false) {
    const allRoads = this.getAllRoadTilesForAI();
    const usedKeys = new Set();
    const specs = [
      { prop: 'aiMayorNPC', role: 'mayor', speed: 0.44, walk: 1 },
      { prop: 'aiBusinessmanNPC', role: 'businessman', speed: 0.42, walk: 12 },
      { prop: 'aiPoliceNPC', role: 'police', speed: 0.47, walk: 24 },
      { prop: 'aiJournalistNPC', role: 'journalist', speed: 0.46, walk: 6 }
    ];

    for (const sp of specs) {
      const existing = this[sp.prop];
      const onValidRoad =
        existing &&
        Number.isFinite(existing.gx) &&
        Number.isFinite(existing.gy) &&
        (allRoads.length === 0 ||
          this.world.isRoadSurface(this.world.getTile(Math.round(existing.gx), Math.round(existing.gy))));
      if (forceReset || !existing || !onValidRoad) {
        this[sp.prop] = this.createAIRoamingNPC(sp.role, sp.speed, sp.walk, allRoads, usedKeys);
      } else {
        usedKeys.add(`${Math.round(existing.gx)},${Math.round(existing.gy)}`);
      }
    }
  }

  pickNextAIRoadStep(npc) {
    if (!npc) return;
    const cx = Math.round(npc.toX ?? npc.gx);
    const cy = Math.round(npc.toY ?? npc.gy);
    npc.fromX = cx;
    npc.fromY = cy;
    npc.gx = cx;
    npc.gy = cy;

    const dirs = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 }
    ];
    const valid = dirs.filter(d => this.world.isRoadSurface(this.world.getTile(cx + d.dx, cy + d.dy)));

    if (valid.length === 0) {
      npc.toX = cx;
      npc.toY = cy;
      npc.progress = 1;
      npc.pauseTimer = 2.0;
      npc.paused = true;
      return;
    }

    // Avoid immediate backtracking unless at a dead end
    const nonReverse = valid.filter(d => !(d.dx === -npc.moveDirX && d.dy === -npc.moveDirY));
    const pool = nonReverse.length > 0 ? nonReverse : valid;

    let chosen = pool[0];
    if (pool.length > 1) {
      // At intersections: ~45% keep going straight (if possible), ~55% pick randomly among turns so they explore the whole city!
      const straight = pool.find(d => d.dx === npc.moveDirX && d.dy === npc.moveDirY);
      const turns = pool.filter(d => !(d.dx === npc.moveDirX && d.dy === npc.moveDirY));
      if (straight && turns.length > 0) {
        chosen = Math.random() < 0.45 ? straight : turns[Math.floor(Math.random() * turns.length)];
      } else {
        chosen = pool[Math.floor(Math.random() * pool.length)];
      }
    }

    npc.moveDirX = chosen.dx;
    npc.moveDirY = chosen.dy;
    npc.toX = cx + chosen.dx;
    npc.toY = cy + chosen.dy;
    npc.progress = 0;
  }

  updateAIRoamingNPCs(dt) {
    if (!dt || dt <= 0) return;
    // Pause AI wandering while simulation is paused (e.g. during modals / interviews)
    if (this.world.speed === 0) {
      this.projectAIRoamingNPCsToCorridor();
      return;
    }
    this.ensureAIRoamingNPCs(false);
    const activeNpcs = [this.aiMayorNPC, this.aiBusinessmanNPC, this.aiPoliceNPC, this.aiJournalistNPC];
    for (const npc of activeNpcs) {
      if (!npc) continue;
      if (npc.pauseTimer > 0) {
        npc.pauseTimer -= dt;
        npc.paused = true;
        if (npc.pauseTimer <= 0) {
          npc.pauseTimer = 0;
          npc.paused = false;
          this.pickNextAIRoadStep(npc);
        }
        continue;
      }

      npc.paused = false;
      npc.progress += npc.tilesPerSec * dt;
      if (npc.progress >= 1) {
        npc.gx = npc.toX;
        npc.gy = npc.toY;
        // Occasionally pause briefly outside a building (~20% chance) as if inspecting/doing their job
        const nearBld = [
          this.world.getTile(npc.toX + 1, npc.toY),
          this.world.getTile(npc.toX - 1, npc.toY),
          this.world.getTile(npc.toX, npc.toY + 1),
          this.world.getTile(npc.toX, npc.toY - 1)
        ].some(t => t && t.building && t.building.category !== 'roads');
        if (nearBld && Math.random() < 0.18) {
          npc.pauseTimer = 1.6 + Math.random() * 2.4;
          npc.paused = true;
          npc.progress = 1;
        } else {
          this.pickNextAIRoadStep(npc);
        }
      } else {
        npc.gx = npc.fromX + (npc.toX - npc.fromX) * npc.progress;
        npc.gy = npc.fromY + (npc.toY - npc.fromY) * npc.progress;
      }

      npc.animTimer = (npc.animTimer || 0) + dt;
      const npcFrameDur = 1 / 18;
      while (npc.animTimer >= npcFrameDur) {
        npc.animTimer -= npcFrameDur;
        npc.walkIndex = ((npc.walkIndex || 1) % 36) + 1;
      }
    }
    this.projectAIRoamingNPCsToCorridor();
  }

  projectAIRoamingNPCsToCorridor() {
    const fwdVecs = [
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: -1 }
    ];
    const facadeVecs = [
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 }
    ];
    const fwd = fwdVecs[this.heading] || fwdVecs[0];
    const baseFac = facadeVecs[this.heading] || facadeVecs[0];
    const minS = (this.minSlot ?? -4) - 0.5;
    const maxS = (this.maxSlot ?? 4) + 0.5;

    const activeNpcs = [this.aiMayorNPC, this.aiBusinessmanNPC, this.aiPoliceNPC, this.aiJournalistNPC];
    for (const npc of activeNpcs) {
      if (!npc || !Number.isFinite(npc.gx) || !Number.isFinite(npc.gy)) {
        if (npc) npc.onCurrentStreet = false;
        continue;
      }
      const dx = npc.gx - this.streetOrigin.x;
      const dy = npc.gy - this.streetOrigin.y;
      const alongS = dx * fwd.dx + dy * fwd.dy;
      const perpDist = Math.abs(dx * baseFac.dx + dy * baseFac.dy);
      if (perpDist < 0.45 && alongS >= minS && alongS <= maxS) {
        npc.onCurrentStreet = true;
        npc.x = alongS * this.slotWidth;
        const dot = (npc.moveDirX || 0) * fwd.dx + (npc.moveDirY || 0) * fwd.dy;
        if (dot > 0) npc.dir = 1;
        else if (dot < 0) npc.dir = -1;
      } else {
        npc.onCurrentStreet = false;
      }
    }
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (!this.active || e.target.tagName === 'INPUT') return;

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        this.keys.left = true;
        this.lastKeyPressed = 'L';
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        this.keys.right = true;
        this.lastKeyPressed = 'R';
      } else if (
        e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' ||
        e.key === 'ArrowDown' || e.key === 's' || e.key === 'S' ||
        e.key === 'c' || e.key === 'C'
      ) {
        if (!this.indoorLocation) {
          const nearCw = this.getNearestCrosswalk(115);
          this.triggerStreetCrossing(nearCw);
        }
      } else if (e.key === 'e' || e.key === 'E') {
        if (e.repeat || this.isAnyModalOpen()) return;
        this.handleInteractKey();
      } else if (e.key === 'q' || e.key === 'Q') {
        if (!this.indoorLocation) {
          this.trigger90DegreeRotation(-1, this.getNearestCrossStreet(160));
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (!this.indoorLocation) {
          this.trigger90DegreeRotation(1, this.getNearestCrossStreet(160));
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        this.keys.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        this.keys.right = false;
      }
    });

    this.canvas.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      this.updateHoverState(mx, my);
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.active || e.button !== 0) return;
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      this.updateHoverState(mx, my);

      if (this.indoorLocation === 'mayor_office') {
        if (this.indoorHoveredTarget === 'wall_map') {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          if (this.onOpenCityMap) this.onOpenCityMap();
          return;
        }
        if (this.indoorHoveredTarget === 'news_console') {
          this.openNewsFeedModal();
          return;
        }
        if (this.indoorHoveredTarget === 'community_desk') {
          this.openMayorCommunityModal();
          return;
        }
        if (this.indoorHoveredTarget === 'advisor') {
          this.openElectionDetailsModal();
          return;
        }
        if (this.indoorHoveredTarget === 'exit_door') {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          if (this.onExitToStreet) this.onExitToStreet();
          return;
        }
        const clickNormX = mx / (this.canvas.width || 1);
        if (Math.abs(clickNormX - this.indoorMayorX) > 0.02) {
          this.mayorDir = clickNormX > this.indoorMayorX ? 1 : -1;
          this.mayorFrame = this.mayorDir > 0 ? 'R' : 'L';
        }
        return;
      }

      if (this.indoorLocation === 'police_hq') {
        if (this.indoorHoveredTarget === 'police_crime_map') {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          if (this.onOpenCityMap) this.onOpenCityMap();
          return;
        }
        if (this.indoorHoveredTarget === 'police_news') {
          this.openNewsFeedModal();
          return;
        }
        if (this.indoorHoveredTarget === 'police_desk') {
          this.openPoliceHQCommandModal();
          return;
        }
        if (this.indoorHoveredTarget === 'police_detective') {
          if (window.cyberAudio) window.cyberAudio.playClick();
          if (this.onOpenPoliceCases) this.onOpenPoliceCases();
          return;
        }
        if (this.indoorHoveredTarget === 'police_exit_door') {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          if (this.onExitToStreet) this.onExitToStreet();
          return;
        }
        const clickNormX = mx / (this.canvas.width || 1);
        if (Math.abs(clickNormX - this.indoorMayorX) > 0.02) {
          this.mayorDir = clickNormX > this.indoorMayorX ? 1 : -1;
          this.mayorFrame = this.mayorDir > 0 ? 'R' : 'L';
        }
        return;
      }

      if (this.indoorLocation === 'news_hq') {
        if (this.indoorHoveredTarget === 'news_pulse_map') {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          if (this.onOpenCityMap) this.onOpenCityMap();
          return;
        }
        if (this.indoorHoveredTarget === 'news_monitor') {
          this.openNewsFeedModal();
          return;
        }
        if (this.indoorHoveredTarget === 'news_desk' || this.indoorHoveredTarget === 'news_board') {
          this.openNewsroomCommandModal('main');
          return;
        }
        if (this.indoorHoveredTarget === 'news_exit_door') {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          if (this.onExitToStreet) this.onExitToStreet();
          return;
        }
        const clickNormX = mx / (this.canvas.width || 1);
        if (Math.abs(clickNormX - this.indoorMayorX) > 0.02) {
          this.mayorDir = clickNormX > this.indoorMayorX ? 1 : -1;
          this.mayorFrame = this.mayorDir > 0 ? 'R' : 'L';
        }
        return;
      }

      if (this.indoorLocation === 'business_home') {
        if (this.indoorHoveredTarget === 'bm_left_door') {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          if (this.onOpenCityMap) this.onOpenCityMap();
          return;
        }
        if (this.indoorHoveredTarget === 'bm_tv') {
          this.openNewsFeedModal();
          return;
        }
        if (this.indoorHoveredTarget === 'bm_tablet') {
          this.openBusinessTabletModal();
          return;
        }
        if (this.indoorHoveredTarget === 'bm_right_door') {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          if (this.onExitToStreet) this.onExitToStreet();
          return;
        }
        const clickNormX = mx / (this.canvas.width || 1);
        if (Math.abs(clickNormX - this.indoorMayorX) > 0.02) {
          this.mayorDir = clickNormX > this.indoorMayorX ? 1 : -1;
          this.mayorFrame = this.mayorDir > 0 ? 'R' : 'L';
        }
        return;
      }

      if (this.hoveredCrosswalkSlot !== null) {
        this.triggerStreetCrossing(this.hoveredCrosswalkSlot);
        return;
      }

      if (this.hoveredCorner) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        this.trigger90DegreeRotation(this.hoveredCorner.dir, this.hoveredCorner.slot);
        return;
      }

      if (this.hoveredJournalistNPC) {
        this.tryStartJournalistInterview(this.hoveredJournalistNPC);
        return;
      }

      if (this.hoveredDoorSlot) {
        this.enterBuildingAtSlot(this.hoveredDoorSlot);
        return;
      }

      const worldClickX = mx - this.canvas.width * 0.5 + this.cameraX;
      if (Math.abs(worldClickX - this.mayorX) > 25) {
        this.mayorDir = worldClickX > this.mayorX ? 1 : -1;
      }
    });
  }

  updateHoverState(mx, my) {
    const W = this.canvas.width;
    const H = this.canvas.height;

    if (this.indoorLocation === 'mayor_office') {
      const nx = mx / (W || 1);
      const ny = my / (H || 1);
      this.indoorHoveredTarget = null;
      // Left Wall Map ("MAP OF THE CITY" + callout tag)
      if (nx >= 0.012 && nx <= 0.245 && ny >= 0.045 && ny <= 0.650) {
        this.indoorHoveredTarget = 'wall_map';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Desk Holo-Console (City News Feed)
      if (nx >= 0.295 && nx <= 0.415 && ny >= 0.490 && ny <= 0.755) {
        this.indoorHoveredTarget = 'news_console';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Mayor's Executive Desk (Community & Commerce Menu — pink box)
      if (nx >= 0.425 && nx <= 0.695 && ny >= 0.485 && ny <= 0.780) {
        this.indoorHoveredTarget = 'community_desk';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Man on the Right (Election & Campaign Advisor with Tablet + floating callout tag)
      if (nx >= 0.660 && nx <= 0.890 && ny >= 0.320 && ny <= 0.960) {
        this.indoorHoveredTarget = 'advisor';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Far Right Office Door (Exit to Street View)
      if (nx >= 0.895 && nx <= 0.998 && ny >= 0.220 && ny <= 0.970) {
        this.indoorHoveredTarget = 'exit_door';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      this.canvas.style.cursor = 'default';
      return;
    }

    if (this.indoorLocation === 'police_hq') {
      const nx = mx / (W || 1);
      const ny = my / (H || 1);
      this.indoorHoveredTarget = null;
      // Left Wall CRIME MAP screen
      if (nx >= 0.010 && nx <= 0.168 && ny >= 0.215 && ny <= 0.605) {
        this.indoorHoveredTarget = 'police_crime_map';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Left-Center Wall NEWS TV monitor
      if (nx >= 0.174 && nx <= 0.288 && ny >= 0.270 && ny <= 0.435) {
        this.indoorHoveredTarget = 'police_news';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Center Oak-and-Steel Chief's Precinct Desk
      if (nx >= 0.365 && nx <= 0.648 && ny >= 0.545 && ny <= 0.865) {
        this.indoorHoveredTarget = 'police_desk';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Right-Center Detective & Red-String Evidence Corkboard
      if (nx >= 0.625 && nx <= 0.860 && ny >= 0.360 && ny <= 0.845) {
        this.indoorHoveredTarget = 'police_detective';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Far-Right Steel EXIT Door
      if (nx >= 0.892 && nx <= 0.998 && ny >= 0.250 && ny <= 0.900) {
        this.indoorHoveredTarget = 'police_exit_door';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      this.canvas.style.cursor = 'default';
      return;
    }

    if (this.indoorLocation === 'news_hq') {
      const nx = mx / (W || 1);
      const ny = my / (H || 1);
      this.indoorHoveredTarget = null;
      if (nx >= 0.012 && nx <= 0.168 && ny >= 0.210 && ny <= 0.650) {
        this.indoorHoveredTarget = 'news_pulse_map';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      if (nx >= 0.176 && nx <= 0.296 && ny >= 0.268 && ny <= 0.435) {
        this.indoorHoveredTarget = 'news_monitor';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      if (nx >= 0.355 && nx <= 0.648 && ny >= 0.560 && ny <= 0.860) {
        this.indoorHoveredTarget = 'news_desk';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      if (nx >= 0.625 && nx <= 0.860 && ny >= 0.365 && ny <= 0.650) {
        this.indoorHoveredTarget = 'news_board';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      if (nx >= 0.885 && nx <= 0.998 && ny >= 0.220 && ny <= 0.900) {
        this.indoorHoveredTarget = 'news_exit_door';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      this.canvas.style.cursor = 'default';
      return;
    }

    if (this.indoorLocation === 'business_home') {
      const nx = mx / (W || 1);
      const ny = my / (H || 1);
      this.indoorHoveredTarget = null;
      // Left Door (Go to Business Man's City Map)
      if (nx >= 0.000 && nx <= 0.145 && ny >= 0.130 && ny <= 0.985) {
        this.indoorHoveredTarget = 'bm_left_door';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Living Room TV on the Left (City News Feed)
      if (nx >= 0.165 && nx <= 0.315 && ny >= 0.405 && ny <= 0.690) {
        this.indoorHoveredTarget = 'bm_tv';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Coffee-Table Tablet in the Middle (Open Tablet Screen with Run for Mayor option)
      if (nx >= 0.390 && nx <= 0.585 && ny >= 0.610 && ny <= 0.885) {
        this.indoorHoveredTarget = 'bm_tablet';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      // Right Door (Exit back to Street View)
      if (nx >= 0.865 && nx <= 0.999 && ny >= 0.165 && ny <= 0.985) {
        this.indoorHoveredTarget = 'bm_right_door';
        this.canvas.style.cursor = 'pointer';
        return;
      }
      this.canvas.style.cursor = 'default';
      return;
    }

    const groundY = H * 0.77;
    const worldMouseX = mx - W * 0.5 + this.cameraX;

    this.hoveredDoorSlot = null;
    this.hoveredCorner = null;
    this.hoveredCrosswalkSlot = null;
    this.hoveredJournalistNPC = null;

    // Journalist Street View: hover passing AI NPCs currently on this street to click & interview
    if (this.world.playerRole === 'journalist') {
      const npcList = [
        { role: 'mayor', npc: this.aiMayorNPC },
        { role: 'businessman', npc: this.aiBusinessmanNPC },
        { role: 'police', npc: this.aiPoliceNPC }
      ];
      for (const item of npcList) {
        if (item.npc && item.npc.onCurrentStreet && Math.abs(worldMouseX - item.npc.x) < 58 && my > groundY - 175 && my < groundY + 30) {
          this.hoveredJournalistNPC = item.role;
          this.canvas.style.cursor = 'pointer';
          return;
        }
      }
    }

    // Check hover over crosswalk ground stripes (synced with crosswalk.png positions)
    for (const cwSlot of this.crosswalkSlots) {
      const cwx = cwSlot * this.slotWidth;
      if (Math.abs(worldMouseX - cwx) < 68 && my >= groundY + 12 && my <= H) {
        this.hoveredCrosswalkSlot = cwSlot;
        this.canvas.style.cursor = 'pointer';
        return;
      }
    }

    for (const slot of this.slots) {
      if (slot.isCrossStreet) {
        const cornerX = slot.worldX + this.slotWidth * 0.5;
        if (Math.abs(worldMouseX - cornerX) < 85 && my > groundY - 260 && my < groundY + 60) {
          this.hoveredCorner = { slot, dir: slot.slotIndex >= 0 ? 1 : -1 };
          this.canvas.style.cursor = 'pointer';
          return;
        }
      }

      if (slot.building && slot.building.category !== 'roads') {
        const targetSlot = slot.masterSlot || slot;
        const isBmTarget =
          this.world.playerRole === 'businessman' &&
          (targetSlot.building.isHomeResidence ||
            (targetSlot.building.category === 'zones' &&
              (targetSlot.building.zoneType === 'comm' || targetSlot.building.zoneType === 'ind')));
        const isJourScoopTarget =
          this.world.playerRole === 'journalist' &&
          (targetSlot.building.id === 'news_hq' || Boolean(this.world.evaluateTileScoop(targetSlot.tile)));
        if (isBmTarget || isJourScoopTarget) {
          const centerX = targetSlot.facadeCenterX ?? targetSlot.worldX;
          if (Math.abs(worldMouseX - centerX) < 120 && my > groundY - 360 && my < groundY + 10) {
            this.hoveredDoorSlot = targetSlot;
            this.canvas.style.cursor = 'pointer';
            return;
          }
        } else {
          const doorX = targetSlot.doorWorldX ?? targetSlot.facadeCenterX ?? targetSlot.worldX;
          if (Math.abs(worldMouseX - doorX) < 60 && my > groundY - 140 && my < groundY) {
            this.hoveredDoorSlot = targetSlot;
            this.canvas.style.cursor = 'pointer';
            return;
          }
        }
      }
    }
    this.canvas.style.cursor = 'default';
  }

  handleInteractKey() {
    if (this.indoorLocation === 'mayor_office') {
      if (this.indoorMayorX <= 0.25) {
        this.openWallMapOptionModal();
      } else if (this.indoorMayorX > 0.25 && this.indoorMayorX <= 0.44) {
        this.openNewsFeedModal();
      } else if (this.indoorMayorX > 0.44 && this.indoorMayorX <= 0.68) {
        this.openMayorCommunityModal();
      } else if (this.indoorMayorX > 0.88) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (this.onExitToStreet) this.onExitToStreet();
      } else {
        this.openElectionDetailsModal();
      }
      return;
    }

    if (this.indoorLocation === 'police_hq') {
      if (this.indoorMayorX <= 0.18) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (this.onOpenCityMap) this.onOpenCityMap();
      } else if (this.indoorMayorX > 0.18 && this.indoorMayorX <= 0.33) {
        this.openNewsFeedModal();
      } else if (this.indoorMayorX > 0.33 && this.indoorMayorX <= 0.64) {
        this.openPoliceHQCommandModal();
      } else if (this.indoorMayorX > 0.87) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (this.onExitToStreet) this.onExitToStreet();
      } else {
        if (window.cyberAudio) window.cyberAudio.playClick();
        if (this.onOpenPoliceCases) this.onOpenPoliceCases();
      }
      return;
    }

    if (this.indoorLocation === 'news_hq') {
      if (this.indoorMayorX <= 0.18) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (this.onOpenCityMap) this.onOpenCityMap();
      } else if (this.indoorMayorX > 0.18 && this.indoorMayorX <= 0.33) {
        this.openNewsFeedModal();
      } else if (this.indoorMayorX > 0.87) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (this.onExitToStreet) this.onExitToStreet();
      } else {
        this.openNewsroomCommandModal('main');
      }
      return;
    }

    if (this.indoorLocation === 'business_home') {
      if (this.indoorMayorX <= 0.16) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (this.onOpenCityMap) this.onOpenCityMap();
      } else if (this.indoorMayorX > 0.16 && this.indoorMayorX <= 0.34) {
        this.openNewsFeedModal();
      } else if (this.indoorMayorX >= 0.84) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (this.onExitToStreet) this.onExitToStreet();
      } else {
        this.openBusinessTabletModal();
      }
      return;
    }

    // Wild Card Journalist: Press [E] near any passing AI NPC -> 3-Round Interview Game (once per year each),
    // or press [E] near any 📸 SCOOP! hotspot building -> capture scoop with visible Street Toast!
    if (this.world.playerRole === 'journalist') {
      const nearNpc = this.getNearestJournalistAINPC(140);
      if (nearNpc) {
        this.tryStartJournalistInterview(nearNpc.role);
        return;
      }
      const nearHallOrHq = this.getNearestBuildingSlot(115);
      if (nearHallOrHq && nearHallOrHq.building && nearHallOrHq.building.id === 'news_hq') {
        this.enterBuildingAtSlot(nearHallOrHq);
        return;
      }
      const nearScoop = this.getNearestJournalistScoopSlot(135);
      if (nearScoop) {
        this.tryCaptureJournalistHotspot(nearScoop.slot);
        return;
      }
    }

    const nearCorner = this.getNearestCrossStreet(95);
    const nearBuilding = this.getNearestBuildingSlot(85);

    if (nearBuilding && nearBuilding.building) {
      this.enterBuildingAtSlot(nearBuilding);
    } else if (nearCorner) {
      this.trigger90DegreeRotation(nearCorner.slotIndex >= 0 ? 1 : -1, nearCorner);
    }
  }

  isAnyModalOpen() {
    const modals = document.querySelectorAll('.modal-overlay');
    for (const m of modals) {
      if (!m.classList.contains('hidden')) return true;
    }
    return false;
  }

  showStreetToast(message, tone = 'info', durationMs = 4200) {
    const el = document.getElementById('street-toast-banner');
    if (!el) return;
    el.textContent = message;
    el.classList.remove('hidden', 'success', 'warn');
    if (tone === 'success' || tone === 'warn') el.classList.add(tone);
    if (this.streetToastTimer) clearTimeout(this.streetToastTimer);
    this.streetToastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, durationMs);
  }

  getNearestJournalistAINPC(maxDist = 140) {
    const candidates = [
      { role: 'mayor', label: 'MAYOR', npc: this.aiMayorNPC },
      { role: 'businessman', label: 'EXECUTIVE', npc: this.aiBusinessmanNPC },
      { role: 'police', label: 'POLICE CHIEF', npc: this.aiPoliceNPC }
    ];
    let best = null;
    let bestDist = maxDist;
    for (const cand of candidates) {
      if (!cand.npc || !cand.npc.onCurrentStreet) continue;
      const d = Math.abs(cand.npc.x - this.mayorX);
      if (d < bestDist) {
        bestDist = d;
        best = { ...cand, dist: d };
      }
    }
    return best;
  }

  getNearestJournalistScoopSlot(maxDist = 135) {
    let best = null;
    let bestDist = Infinity;
    for (const slot of (this.slots || [])) {
      if (!slot || slot.skipFacade || slot.isCrossStreet || !slot.building || !slot.tile) continue;
      if (slot.building.id === 'news_hq') continue;
      const scoop = this.world.evaluateTileScoop(slot.tile);
      if (!scoop) continue;
      const span = slot.spanSlots || 1;
      const anchorX = slot.facadeCenterX ?? slot.worldX;
      const reach = span > 1 ? Math.max(maxDist, 120 + span * 45) : maxDist;
      const d = Math.abs(this.mayorX - anchorX);
      if (d < reach && d < bestDist) {
        bestDist = d;
        best = { slot, scoop, anchorX, dist: d };
      }
    }
    return best;
  }

  tryCaptureJournalistHotspot(slot) {
    if (!slot || !slot.tile) return false;
    const res = this.world.investigateJournalistHotspot(slot.tile);
    if (res.ok) {
      if (window.cyberAudio) window.cyberAudio.playUpgrade();
      this.updateStreetHUD();
      if (this.onPropertyUpdated) this.onPropertyUpdated(slot.tile);
      this.showStreetToast(res.message, 'success', 5400);
      return true;
    }
    if (window.cyberAudio) window.cyberAudio.playError();
    this.showStreetToast(res.reason || 'No active story hotspot on this block right now.', 'warn');
    return false;
  }

  tryStartJournalistInterview(roleKey) {
    const check = this.world.canInterviewAINPC(roleKey);
    if (!check.ok) {
      if (window.cyberAudio) window.cyberAudio.playError();
      this.showStreetToast(`🎙 ${check.reason}`, 'warn');
      return;
    }
    this.openJournalistInterviewModal(roleKey);
  }

  openJournalistInterviewModal(roleKey) {
    const modal = document.getElementById('journalist-interview-modal');
    if (!modal) return;
    if (window.cyberAudio) window.cyberAudio.playClick();

    // Pause simulation speed during the interactive 3-round interview
    if (this.interviewSavedSpeed === undefined || this.interviewSavedSpeed === null) {
      this.interviewSavedSpeed = this.world.speed;
      this.world.speed = 0;
    }

    const session = this.world.generateJournalistInterviewSession(roleKey);
    this.activeJournalistInterview = session;
    this.activeJournalistInterviewOutcome = null;
    this.renderJournalistInterviewModal();
    modal.classList.remove('hidden');
  }

  closeJournalistInterviewModal() {
    const modal = document.getElementById('journalist-interview-modal');
    // If closed early mid-interview before Round 3 finishes, still consume this year's interview attempt
    if (this.activeJournalistInterview && !this.activeJournalistInterviewOutcome) {
      this.world.resolveJournalistInterview(this.activeJournalistInterview.roleKey, false);
      this.showStreetToast(`🎙 Walked away from ${this.activeJournalistInterview.targetTitle} — interview slot used for ${this.world.year}.`, 'warn');
    }
    this.activeJournalistInterview = null;
    this.activeJournalistInterviewOutcome = null;
    if (modal) modal.classList.add('hidden');
    if (this.interviewSavedSpeed !== undefined && this.interviewSavedSpeed !== null) {
      this.world.speed = this.interviewSavedSpeed;
      this.interviewSavedSpeed = null;
    }
    this.updateStreetHUD();
  }

  renderJournalistInterviewModal() {
    const badgeEl = document.getElementById('journalist-interview-badge');
    const titleEl = document.getElementById('journalist-interview-title');
    const subEl = document.getElementById('journalist-interview-subtitle');
    const bodyEl = document.getElementById('journalist-interview-body');
    const closeBtn = document.getElementById('btn-close-journalist-interview');
    const session = this.activeJournalistInterview;
    if (!bodyEl || !session) return;

    if (badgeEl) badgeEl.textContent = session.roleBadge;
    if (titleEl) titleEl.textContent = `INTERVIEWING ${session.targetTitle.toUpperCase()}`;
    if (subEl) subEl.textContent = session.subtitle;

    // Bind close button cleanly (replace node listeners via onclick)
    if (closeBtn) {
      closeBtn.onclick = () => {
        if (window.cyberAudio) window.cyberAudio.playClick();
        this.closeJournalistInterviewModal();
      };
    }

    // Final Outcome Screen (only shown AFTER Round 3 — never tells the player if they failed earlier!)
    if (this.activeJournalistInterviewOutcome) {
      const out = this.activeJournalistInterviewOutcome;
      if (closeBtn) closeBtn.textContent = '✓ BACK TO STREET';

      const stepPills = `
        <div class="interview-progress-strip">
          <div class="interview-round-pill done">ROUND 1 • COMPLETE</div>
          <div class="interview-round-pill done">ROUND 2 • COMPLETE</div>
          <div class="interview-round-pill done">ROUND 3 • COMPLETE</div>
        </div>
      `;

      if (out.succeeded && (out.story || out.lead)) {
        const storyObj = out.story || {};
        const maxReady = CONFIG.JOURNALIST?.maxReadyStories ?? 10;
        const count = (this.world.journalistReadyStories || []).length;
        const net = this.world.getJournalistNetworkDef();
        const estTrust = Math.round((storyObj.baseTrust || 420) * net.trustMult);
        const estCash = Math.round((storyObj.baseCash || 25000) * net.cashMult);
        bodyEl.innerHTML = `
          ${stepPills}
          <div class="journalist-quote-box" style="border-left-color:#4ade80;">
            <div style="font-size:10.5px;font-weight:800;color:#86efac;margin-bottom:4px;">${session.targetTitle.toUpperCase()} — FINAL REMARK:</div>
            ${session.lastReply}
          </div>
          <div style="background:rgba(6,36,28,0.92);border:1.5px solid #4ade80;border-radius:8px;padding:12px 14px;">
            <div style="font-size:13px;font-weight:800;color:#4ade80;margin-bottom:5px;">🎙 EXCLUSIVE INTERVIEW STORY READY!</div>
            <div style="font-size:13px;font-weight:800;color:#fde047;margin-bottom:4px;">${storyObj.title || out.lead.title}</div>
            <div style="font-size:11.5px;color:#e2e8f0;line-height:1.5;margin-bottom:8px;">${storyObj.findingSummary || out.lead.detail}</div>
            <div style="font-size:11px;color:#7dd3fc;border-top:1px solid rgba(74,222,128,0.25);padding-top:7px;">
              • Queued at <strong>${(this.world.cityName || 'METROVALE').toUpperCase()} News HQ</strong> (<strong>${count}/${maxReady}</strong> Ready Stories).<br/>
              • Rewards &amp; city impact unlock when you publish this story: <strong style="color:#38bdf8;">+${estTrust.toLocaleString()} ★</strong> (Moral Reporting) or <strong style="color:#c084fc;">+$${estCash.toLocaleString()}</strong> (Corrupt Spin)!<br/>
              • Next interview with ${out.targetName} available in <strong>${out.nextYear}</strong>.
            </div>
          </div>
        `;
      } else {
        bodyEl.innerHTML = `
          ${stepPills}
          <div class="journalist-quote-box">
            <div style="font-size:10.5px;font-weight:800;color:#94a3b8;margin-bottom:4px;">${session.targetTitle.toUpperCase()} — FINAL REMARK:</div>
            ${session.lastReply}
          </div>
          <div style="background:rgba(24,28,46,0.94);border:1.5px solid rgba(148,163,184,0.55);border-radius:8px;padding:13px 15px;">
            <div style="font-size:13px;font-weight:800;color:#e2e8f0;margin-bottom:5px;">📝 INTERVIEW CONCLUDED — UNABLE TO LEARN ANYTHING USEFUL</div>
            <div style="font-size:12px;color:#cbd5e1;line-height:1.5;margin-bottom:8px;">${out.summary}</div>
            <div style="font-size:11px;color:#94a3b8;">
              You can interview ${out.targetName} once per year. Try again in <strong>${out.nextYear}</strong>.
            </div>
          </div>
        `;
      }
      return;
    }

    // Active Round (Round 1 -> Round 2 -> Round 3 sequentially, NO tabs!)
    const rIdx = session.currentRound;
    const round = session.rounds[rIdx];
    if (closeBtn) closeBtn.textContent = `✕ WALK AWAY (USES ${this.world.year} INTERVIEW)`;

    const pillsHtml = [0, 1, 2].map(i => {
      const cls = i === rIdx ? 'active' : (i < rIdx ? 'done' : '');
      const lbl = i < rIdx ? `ROUND ${i + 1} • ASKED` : (i === rIdx ? `ROUND ${i + 1} OF 3` : `ROUND ${i + 1}`);
      return `<div class="interview-round-pill ${cls}">${lbl}</div>`;
    }).join('');

    const optionsHtml = round.options.map((opt, idx) => `
      <button type="button" class="journalist-q-card" data-q-idx="${idx}">
        <div class="journalist-q-title">
          <span>"${opt.label}"</span>
          <span style="color:#38bdf8;font-size:10.5px;white-space:nowrap;">ASK →</span>
        </div>
        <div class="journalist-q-detail">${opt.detail}</div>
      </button>
    `).join('');

    bodyEl.innerHTML = `
      <div class="interview-progress-strip">${pillsHtml}</div>
      <div class="journalist-quote-box">
        <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;margin-bottom:4px;">${session.targetTitle.toUpperCase()} SAYS:</div>
        ${session.lastReply}
      </div>
      <div class="journalist-cue-box">
        👁 <strong>Reporter's Note:</strong> ${round.cue}
      </div>
      <div style="font-size:11px;font-weight:800;color:#fde047;margin-bottom:6px;letter-spacing:0.4px;">
        🎙 ${round.prompt}
      </div>
      <div class="journalist-q-list">${optionsHtml}</div>
    `;

    bodyEl.querySelectorAll('button.journalist-q-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-q-idx'));
        const picked = round.options[idx];
        if (!picked) return;
        if (window.cyberAudio) window.cyberAudio.playClick();

        // Quietly record whether this round passed (NEVER reveal mid-interview!)
        if (!picked.isCorrect) {
          session.allSucceeded = false;
        }
        session.lastReply = picked.reply;
        session.currentRound += 1;

        if (session.currentRound >= 3) {
          const outcome = this.world.resolveJournalistInterview(session.roleKey, session.allSucceeded);
          this.activeJournalistInterviewOutcome = outcome;
          if (window.cyberAudio) {
            if (outcome.succeeded) window.cyberAudio.playUpgrade();
            else window.cyberAudio.playClick();
          }
          this.updateStreetHUD();
        }
        this.renderJournalistInterviewModal();
      });
    });
  }

  openWallMapOptionModal() {
    if (window.cyberAudio) window.cyberAudio.playUpgrade();
    if (this.onOpenCityMap) this.onOpenCityMap();
  }

  openElectionDetailsModal(isOddYearPrompt = false, forceTab = null) {
    const modal = document.getElementById('election-details-modal');
    const body = document.getElementById('election-modal-body');
    if (!modal || !body) return;
    if (window.cyberAudio) window.cyberAudio.playClick();

    const isElectionYear = (this.world.year % 2 === 1);

    if (forceTab === 'happiness' || forceTab === 'campaign') {
      this.advisorActiveTab = forceTab;
    } else if (!isElectionYear) {
      this.advisorActiveTab = 'happiness';
    } else if (!this.advisorActiveTab) {
      this.advisorActiveTab = 'happiness';
    }

    this.world.recalculateTotals();
    const hb = this.world.getHappinessBreakdown();
    const options = this.world.getCampaignOptions();
    const approvalColor = hb.overallHappiness >= 70 ? '#4ade80' : (hb.overallHappiness >= 45 ? '#fbbf24' : '#f43f5e');

    const activeCat = this.world.getActiveCampaignCategory();
    const nextElectionYear = this.world.year % 2 === 1 ? this.world.year + 1 : this.world.year + 2;

    let monthlyCampaignCost = 0;
    for (const opt of options) {
      if (this.world.activeCampaignOptions?.[opt.id]) {
        monthlyCampaignCost += opt.cost;
      }
    }
    const totalSpent = this.world.totalCampaignSpent || 0;

    const happyRows = hb.topHappy.map((item, idx) => `
      <div class="election-factor-item">
        <div class="election-factor-top">
          <span><strong>#${idx + 1}.</strong> ${item.title}</span>
          <span style="color:#4ade80;font-size:10.5px;white-space:nowrap;">${item.impact}</span>
        </div>
        <div class="election-factor-desc">${item.detail}</div>
      </div>
    `).join('');

    const unhappyRows = hb.topUnhappy.map((item, idx) => `
      <div class="election-factor-item">
        <div class="election-factor-top">
          <span><strong>#${idx + 1}.</strong> ${item.title}</span>
          <span style="color:#f43f5e;font-size:10.5px;white-space:nowrap;">${item.impact}</span>
        </div>
        <div class="election-factor-desc">${item.detail}</div>
      </div>
    `).join('');

    const renderOptionCheckboxRow = (opt) => {
      const isChecked = Boolean(this.world.activeCampaignOptions?.[opt.id]);
      const isLockedByOpposite = Boolean(activeCat && activeCat !== opt.category);
      const borderCol = isChecked
        ? (opt.category === 'moral' ? '#4ade80' : '#a855f7')
        : 'rgba(56, 189, 248, 0.3)';
      return `
        <label
          class="campaign-option-card"
          style="cursor:${isLockedByOpposite ? 'not-allowed' : 'pointer'};opacity:${isLockedByOpposite ? '0.45' : '1'};border-color:${borderCol};"
        >
          <div style="display:flex;align-items:center;gap:10px;flex:1;">
            <input
              type="checkbox"
              class="campaign-chk"
              data-campaign-id="${opt.id}"
              ${isChecked ? 'checked' : ''}
              ${isLockedByOpposite ? 'disabled' : ''}
              style="width:17px;height:17px;accent-color:${opt.category === 'moral' ? '#4ade80' : '#a855f7'};cursor:${isLockedByOpposite ? 'not-allowed' : 'pointer'};"
            />
            <span style="font-size:12.5px;font-weight:700;color:#ffffff;">${opt.name}</span>
          </div>
          <div style="font-size:12px;font-weight:800;color:#fde047;white-space:nowrap;">
            $${opt.cost.toLocaleString()} / month
          </div>
        </label>
      `;
    };

    const moralOptionsHtml = options
      .filter(o => o.category === 'moral')
      .map(renderOptionCheckboxRow)
      .join('');

    const corruptOptionsHtml = options
      .filter(o => o.category === 'corrupt')
      .map(renderOptionCheckboxRow)
      .join('');

    const oddYearBanner = (isOddYearPrompt || (this.world.month === 1 && this.world.day === 1 && this.world.year % 2 === 1))
      ? `<div style="background:rgba(56,189,248,0.16);border:1.5px solid #38bdf8;border-radius:6px;padding:8px 12px;margin-bottom:10px;font-size:11.5px;color:#e0f2fe;">
          📅 <strong>JAN 1, ${this.world.year} — ELECTION YEAR ADVISORY:</strong> Review citizen happiness in Tab 1 and select your monthly campaign options in Tab 2. Next Municipal Election: <strong>Jan 1, ${nextElectionYear}</strong>!
        </div>`
      : '';

    const isTab1 = this.advisorActiveTab === 'happiness';

    const campaignTabContentHtml = isElectionYear
      ? `
        <div class="election-summary-banner three-cols">
          <div class="bm-stat-box">
            <div class="bm-stat-label">AVAILABLE CITY FUNDS</div>
            <div class="bm-stat-val" style="color:#4ade80;">$${this.world.money.toLocaleString()}</div>
          </div>
          <div class="bm-stat-box">
            <div class="bm-stat-label">MONTHLY CAMPAIGN SPENDING</div>
            <div class="bm-stat-val" style="color:#38bdf8;">$${monthlyCampaignCost.toLocaleString()} / mo</div>
          </div>
          <div class="bm-stat-box">
            <div class="bm-stat-label">TOTAL CAMPAIGN FUNDS SPENT</div>
            <div class="bm-stat-val" style="color:#fde047;">$${totalSpent.toLocaleString()}</div>
          </div>
        </div>

        <div class="election-campaign-section">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
            <div style="font-size:11.5px;font-weight:800;color:#7dd3fc;letter-spacing:0.7px;">
              💵 CAMPAIGN SPENDING OPTIONS
            </div>
            <div style="font-size:10.5px;color:#94a3b8;">
              Selecting any Moral option locks Corrupt options and vice versa • Billed monthly from City Funds
            </div>
          </div>

          <div class="election-happiness-cols" style="margin-bottom:0;">
            <div class="election-col-box happy">
              <div class="election-col-header" style="color:#4ade80;">
                <span>🟢 MORAL OPTIONS</span>
                <span>${activeCat === 'corrupt' ? '🔒 LOCKED' : 'MONTHLY'}</span>
              </div>
              <div class="campaign-options-list">${moralOptionsHtml}</div>
            </div>

            <div class="election-col-box corrupt">
              <div class="election-col-header" style="color:#c084fc;">
                <span>🟣 CORRUPT OPTIONS</span>
                <span>${activeCat === 'moral' ? '🔒 LOCKED' : 'MONTHLY'}</span>
              </div>
              <div class="campaign-options-list">${corruptOptionsHtml}</div>
            </div>
          </div>
        </div>
      `
      : `
        <div class="advisor-non-election-panel">
          <div class="advisor-non-election-pill">not an election year</div>
        </div>
      `;

    body.innerHTML = `
      ${oddYearBanner}

      <!-- TOP 2-TAB NAVIGATION BAR -->
      <div class="advisor-top-tabs">
        <button type="button" class="advisor-tab-btn ${isTab1 ? 'active' : ''}" data-advisor-tab="happiness">
          📊 CITIZEN HAPPINESS & TOP 5
        </button>
        <div class="advisor-tab-btn-wrap">
          <button
            type="button"
            class="advisor-tab-btn ${!isTab1 ? 'active' : ''} ${!isElectionYear ? 'greyed-out' : ''}"
            data-advisor-tab="campaign"
          >
            💵 CAMPAIGN SPENDING OPTIONS
          </button>
          ${!isElectionYear ? `<div class="advisor-tab-hover-pill">not an election year</div>` : ''}
        </div>
      </div>

      <!-- TAB 1: OVERALL CITIZEN HAPPINESS + TOP 5 HAPPY & TOP 5 UNHAPPY -->
      <div id="advisor-tab-panel-happiness" class="${isTab1 ? '' : 'hidden'}">
        <div class="election-summary-banner three-cols">
          <div class="bm-stat-box">
            <div class="bm-stat-label">OVERALL CITIZEN HAPPINESS</div>
            <div class="bm-stat-val" style="color:${approvalColor};">${hb.overallHappiness}%</div>
          </div>
          <div class="bm-stat-box">
            <div class="bm-stat-label">AVAILABLE CITY FUNDS</div>
            <div class="bm-stat-val" style="color:#4ade80;">$${this.world.money.toLocaleString()}</div>
          </div>
          <div class="bm-stat-box">
            <div class="bm-stat-label">TOTAL CAMPAIGN FUNDS SPENT</div>
            <div class="bm-stat-val" style="color:#fde047;">$${totalSpent.toLocaleString()}</div>
          </div>
        </div>

        <div class="election-happiness-cols" style="margin-bottom:4px;">
          <div class="election-col-box happy">
            <div class="election-col-header" style="color:#4ade80;">
              <span>🟢 TOP 5 THINGS THE CITY IS HAPPY ABOUT</span>
              <span>PRAISE</span>
            </div>
            <div class="election-factor-list">${happyRows}</div>
          </div>

          <div class="election-col-box unhappy">
            <div class="election-col-header" style="color:#f43f5e;">
              <span>🔴 TOP 5 THINGS THE CITY IS UNHAPPY ABOUT</span>
              <span>CONCERNS</span>
            </div>
            <div class="election-factor-list">${unhappyRows}</div>
          </div>
        </div>
      </div>

      <!-- TAB 2: CAMPAIGN SPENDING OPTIONS (OR "not an election year" IN EVEN YEARS) -->
      <div id="advisor-tab-panel-campaign" class="${!isTab1 ? '' : 'hidden'}">
        ${campaignTabContentHtml}
      </div>
    `;

    body.querySelectorAll('button[data-advisor-tab]').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        const nextTab = tabBtn.getAttribute('data-advisor-tab');
        if (window.cyberAudio) window.cyberAudio.playClick();
        this.openElectionDetailsModal(isOddYearPrompt, nextTab);
      });
    });

    body.querySelectorAll('input.campaign-chk').forEach(chk => {
      chk.addEventListener('change', () => {
        const optId = chk.getAttribute('data-campaign-id');
        const res = this.world.toggleCampaignOption(optId, chk.checked);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playClick();
          this.updateStreetHUD();
          this.openElectionDetailsModal(isOddYearPrompt, 'campaign');
        } else {
          chk.checked = !chk.checked;
          if (window.cyberAudio) window.cyberAudio.playError();
          alert(res.reason);
        }
      });
    });

    modal.classList.remove('hidden');
  }


  enterBuildingAtSlot(slot) {
    if (!slot || !slot.building) return;
    if (window.cyberAudio) window.cyberAudio.playClick();

    const b = slot.building;
    if (this.world.playerRole === 'businessman') {
      if (b.isHomeResidence) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (this.onEnterBusinessHome) {
          this.onEnterBusinessHome();
        }
        return;
      }
      if (b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
        this.openBusinessPropertyPopup(slot);
        return;
      }
    }

    if (b.id === 'city_hall' && this.world.playerRole === 'mayor') {
      if (this.onEnterCityHall) this.onEnterCityHall();
      return;
    }

    if (b.id === 'police' && this.world.playerRole === 'police') {
      if (window.cyberAudio) window.cyberAudio.playUpgrade();
      if (this.onEnterPoliceHQ) this.onEnterPoliceHQ();
      else if (this.onOpenCityMap) this.onOpenCityMap();
      return;
    }

    if (this.world.playerRole === 'journalist') {
      if (b.id === 'news_hq') {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (this.onEnterNewsHQ) this.onEnterNewsHQ();
        else if (this.onOpenCityMap) this.onOpenCityMap();
        return;
      }
      // Capture a live Street Scoop from this building if one is active (shows Street Toast!)
      if (this.world.evaluateTileScoop(slot.tile)) {
        this.tryCaptureJournalistHotspot(slot);
        return;
      }
    }

    const def = CONFIG.TOOLS[b.id];
    let title = def ? def.name : 'City Structure';
    let sign = def?.sideSign || 'BUILDING';
    if (b.category === 'zones') {
      const zDef = CONFIG.ZONE_LEVELS[b.zoneType][b.level];
      title = zDef ? zDef.name : title;
      sign = this.getCommercialShopTitle(slot);
    }

    this.inspectedBuildingModal = { title, sign, slot, tile: slot.tile, building: b };
    this.renderInteriorModal();
  }

  openBusinessPropertyPopup(slot) {
    const popup = document.getElementById('bm-property-popup');
    const badgeEl = document.getElementById('bm-popup-badge');
    const titleEl = document.getElementById('bm-popup-title');
    const bodyEl = document.getElementById('bm-popup-body');
    const hoverBox = document.getElementById('bm-choice-hover-popup');
    if (!popup || !bodyEl || !slot || !slot.tile) return;

    const tile = slot.tile;
    const b = tile.building;
    const info = this.world.getBusinessPropertyInfo(tile);
    if (!info) return;

    const isComm = b.zoneType === 'comm';
    const zoneLabel = isComm ? 'COMMERCIAL' : 'INDUSTRIAL';
    const shopTitle = this.getCommercialShopTitle(slot);

    if (badgeEl) {
      badgeEl.textContent = `${zoneLabel} PROPERTY • ${info.scale === 4 ? 'MAX LEVEL 4' : `LEVEL ${info.scale}`}`;
    }
    if (titleEl) {
      titleEl.textContent = shopTitle;
    }
    if (hoverBox) {
      hoverBox.classList.add('hidden');
      hoverBox.innerHTML = '';
    }

    const showHoverEffects = (mode) => {
      if (!hoverBox) return;
      hoverBox.classList.remove('hidden');
      if (mode === 'good') {
        hoverBox.classList.remove('corrupt-theme');
        if (isComm) {
          hoverBox.innerHTML = `
            <div style="font-weight:800;color:#4ade80;margin-bottom:4px;">🟢 MORAL COMMERCIAL CHOICE</div>
            <div>• <strong>Monthly Income:</strong> +$${info.goodIncome.toLocaleString()} / mo</div>
            <div>• <strong>Staff & Morale:</strong> Pays staff well (+14 City Morale)</div>
            <div>• <strong>Mayor Reaction:</strong> Moral Mayor raises Commercial Subsidies; Corrupt Mayor lowers them.</div>
          `;
        } else {
          hoverBox.innerHTML = `
            <div style="font-weight:800;color:#4ade80;margin-bottom:4px;">🟢 MORAL INDUSTRIAL CHOICE</div>
            <div>• <strong>Monthly Income:</strong> +$${info.goodIncome.toLocaleString()} / mo</div>
            <div>• <strong>Pollution:</strong> Clean filters (only <strong>80%</strong> of normal pollution)</div>
            <div>• <strong>Worker Morale:</strong> Improves City Morale (+12)</div>
            <div>• <strong>Mayor Reaction:</strong> Moral Mayor raises Industrial Subsidies; Corrupt Mayor lowers them.</div>
          `;
        }
      } else {
        hoverBox.classList.add('corrupt-theme');
        if (isComm) {
          hoverBox.innerHTML = `
            <div style="font-weight:800;color:#c084fc;margin-bottom:4px;">🟣 CORRUPT COMMERCIAL CHOICE</div>
            <div>• <strong>Monthly Income:</strong> <span style="color:#fde047;">2x Money!</span> (+$${info.corruptIncome.toLocaleString()} / mo)</div>
            <div>• <strong>Work Conditions:</strong> Poor conditions harm Worker & City Morale (-14)</div>
            <div>• <strong>Mayor Reaction:</strong> Corrupt Mayor raises Subsidies; Moral Mayor cuts them.</div>
          `;
        } else {
          hoverBox.innerHTML = `
            <div style="font-weight:800;color:#c084fc;margin-bottom:4px;">🟣 CORRUPT INDUSTRIAL CHOICE</div>
            <div>• <strong>Monthly Income:</strong> <span style="color:#fde047;">2x Money!</span> (+$${info.corruptIncome.toLocaleString()} / mo)</div>
            <div>• <strong>Pollution:</strong> Rises to <strong>120%</strong> of current pollution</div>
            <div>• <strong>Worker Morale:</strong> Harms Worker & City Morale (-18)</div>
            <div>• <strong>Mayor Reaction:</strong> Corrupt Mayor raises Subsidies; Moral Mayor cuts them.</div>
          `;
        }
      }
    };

    const hideHoverEffects = () => {
      if (hoverBox) hoverBox.classList.add('hidden');
    };

    if (!info.owned) {
      const netGoodLoan = info.goodIncome - info.estMonthlyLoanPayment;
      const netCorruptLoan = info.corruptIncome - info.estMonthlyLoanPayment;
      const availCredit = this.world.businessStats?.availableCredit ?? Infinity;
      const canAffordLoan = this.world.businessMoney >= info.downPayment && info.loanPrincipal <= availCredit;
      const canAffordCash = this.world.businessMoney >= info.buyCost;

      bodyEl.innerHTML = `
        <div class="bm-compact-metrics">
          <div class="bm-metric-line">
            <span>Cash / Available Credit:</span>
            <span><strong style="color:#4ade80;">$${this.world.businessMoney.toLocaleString()}</strong> / <strong style="color:#fde047;">$${Math.round((this.world.businessStats?.availableCredit || 0) / 1000).toLocaleString()}K</strong></span>
          </div>
          <div class="bm-metric-line">
            <span>Market Value (10x Annual):</span>
            <strong style="color:#fde047;">$${info.buyCost.toLocaleString()}</strong>
          </div>
          <div class="bm-metric-line">
            <span>20% Down Payment:</span>
            <strong style="color:#38bdf8;font-size:14px;">$${info.downPayment.toLocaleString()}</strong>
          </div>
          <div class="bm-metric-line">
            <span>Monthly Loan Cost (80%):</span>
            <strong style="color:#f87171;">-$${info.estMonthlyLoanPayment.toLocaleString()} / mo</strong>
          </div>
          <div class="bm-metric-line">
            <span>Moral Gross / Net Cash Flow:</span>
            <strong style="color:#4ade80;">+$${info.goodIncome.toLocaleString()} (${netGoodLoan >= 0 ? '+' : ''}$${netGoodLoan.toLocaleString()}/mo)</strong>
          </div>
          <div class="bm-metric-line">
            <span>Corrupt Gross / Net Cash Flow:</span>
            <strong style="color:#c084fc;">+$${info.corruptIncome.toLocaleString()} (+$${netCorruptLoan.toLocaleString()}/mo)</strong>
          </div>
        </div>
        <div style="font-size:10.5px;color:#94a3b8;text-align:center;margin-bottom:6px;">
          Hover to preview city effects • Buy with 20% Down or Full Cash:
        </div>
        <div class="bm-choice-row">
          <button id="btn-popup-buy-good" class="bm-choice-btn good ${!canAffordLoan ? 'unaffordable' : ''}" ${!canAffordLoan ? 'aria-disabled="true"' : ''}>
            <span class="bm-btn-title">🟢 BUY MORAL (20% DOWN)</span>
            <span class="bm-btn-sub">$${info.downPayment.toLocaleString()}</span>
          </button>
          <button id="btn-popup-buy-corrupt" class="bm-choice-btn corrupt ${!canAffordLoan ? 'unaffordable' : ''}" ${!canAffordLoan ? 'aria-disabled="true"' : ''}>
            <span class="bm-btn-title">🟣 BUY CORRUPT (20% DOWN)</span>
            <span class="bm-btn-sub">$${info.downPayment.toLocaleString()}</span>
          </button>
        </div>
        <div class="bm-choice-row" style="margin-top:6px;">
          <button id="btn-popup-cash-good" class="bm-choice-btn good ${!canAffordCash ? 'unaffordable' : ''}" ${!canAffordCash ? 'aria-disabled="true"' : ''}>
            <span class="bm-btn-title">🟢 BUY CASH (MORAL)</span>
            <span class="bm-btn-sub">$${info.buyCost.toLocaleString()}</span>
          </button>
          <button id="btn-popup-cash-corrupt" class="bm-choice-btn corrupt ${!canAffordCash ? 'unaffordable' : ''}" ${!canAffordCash ? 'aria-disabled="true"' : ''}>
            <span class="bm-btn-title">🟣 BUY CASH (CORRUPT)</span>
            <span class="bm-btn-sub">$${info.buyCost.toLocaleString()}</span>
          </button>
        </div>
      `;

      const btnGood = document.getElementById('btn-popup-buy-good');
      const btnCorrupt = document.getElementById('btn-popup-buy-corrupt');
      const btnCashGood = document.getElementById('btn-popup-cash-good');
      const btnCashCorrupt = document.getElementById('btn-popup-cash-corrupt');
      btnGood?.addEventListener('mouseenter', () => showHoverEffects('good'));
      btnGood?.addEventListener('mouseleave', hideHoverEffects);
      btnCorrupt?.addEventListener('mouseenter', () => showHoverEffects('corrupt'));
      btnCorrupt?.addEventListener('mouseleave', hideHoverEffects);
      btnCashGood?.addEventListener('mouseenter', () => showHoverEffects('good'));
      btnCashGood?.addEventListener('mouseleave', hideHoverEffects);
      btnCashCorrupt?.addEventListener('mouseenter', () => showHoverEffects('corrupt'));
      btnCashCorrupt?.addEventListener('mouseleave', hideHoverEffects);

      const handlePopupBuy = (ethics, useLoan) => {
        if (useLoan && !canAffordLoan) return;
        if (!useLoan && !canAffordCash) return;
        const res = this.world.buyBusinessAt(tile.x, tile.y, ethics, useLoan);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          this.rebuildStreetCorridor();
          this.updateStreetHUD();
          if (this.onPropertyUpdated) this.onPropertyUpdated(tile);
          this.openBusinessPropertyPopup(slot);
        }
      };

      btnGood?.addEventListener('click', () => handlePopupBuy('good', true));
      btnCorrupt?.addEventListener('click', () => handlePopupBuy('corrupt', true));
      btnCashGood?.addEventListener('click', () => handlePopupBuy('good', false));
      btnCashCorrupt?.addEventListener('click', () => handlePopupBuy('corrupt', false));
    } else {
      const netNow = info.netCurrentIncome;
      const availCredit = this.world.businessStats?.availableCredit ?? Infinity;
      const canAffordUpgrade = this.world.businessMoney >= info.upgradeDownPayment && info.upgradeLoanPrincipal <= availCredit;
      const canAffordPayoff = this.world.businessMoney >= info.loanBalance;

      bodyEl.innerHTML = `
        <div class="bm-compact-metrics">
          <div class="bm-metric-line">
            <span>Cash On Hand:</span>
            <strong style="color:#4ade80;">$${this.world.businessMoney.toLocaleString()}</strong>
          </div>
          <div class="bm-metric-line">
            <span>Gross Revenue / Month:</span>
            <strong style="color:#38bdf8;">+$${info.currentIncome.toLocaleString()} / mo</strong>
          </div>
          ${info.loanBalance > 0
            ? `<div class="bm-metric-line">
                <span>Remaining Mortgage:</span>
                <strong style="color:#f87171;">$${info.loanBalance.toLocaleString()} (-$${info.loanMonthlyPayment.toLocaleString()}/mo)</strong>
              </div>`
            : `<div class="bm-metric-line">
                <span>Mortgage Status:</span>
                <strong style="color:#4ade80;">PAID OFF (DEBT-FREE) ✓</strong>
              </div>`
          }
          <div class="bm-metric-line">
            <span>Net Monthly Cash Flow:</span>
            <strong style="color:${netNow >= 0 ? '#4ade80' : '#f87171'};font-size:14px;">${netNow >= 0 ? '+' : ''}$${netNow.toLocaleString()} / mo</strong>
          </div>
          ${info.canUpgrade
            ? `<div class="bm-metric-line">
                <span>Upgrade to Level ${info.scale + 1}:</span>
                <strong style="color:#fde047;">$${info.upgradeDownPayment.toLocaleString()} Down ($${info.upgradeCost.toLocaleString()} Total)</strong>
              </div>`
            : `<div class="bm-metric-line">
                <span>Size Scale:</span>
                <strong style="color:#fde047;">★ MAX LEVEL 4</strong>
              </div>`
          }
        </div>
        <div style="font-size:10.5px;color:#94a3b8;text-align:center;margin-bottom:6px;">
          Hover over an operating mode to view its effects:
        </div>
        <div class="bm-choice-row">
          <button id="btn-popup-set-good" class="bm-choice-btn good ${info.ethics === 'good' ? 'selected' : ''}">
            <span class="bm-btn-title">🟢 MORAL ${info.ethics === 'good' ? '[ON]' : ''}</span>
            <span class="bm-btn-sub">+$${info.goodIncome.toLocaleString()}/mo</span>
          </button>
          <button id="btn-popup-set-corrupt" class="bm-choice-btn corrupt ${info.ethics === 'corrupt' ? 'selected' : ''}">
            <span class="bm-btn-title">🟣 CORRUPT ${info.ethics === 'corrupt' ? '[ON]' : ''}</span>
            <span class="bm-btn-sub">+$${info.corruptIncome.toLocaleString()}/mo</span>
          </button>
        </div>
        ${info.canUpgrade
          ? `<button id="btn-popup-upgrade" class="cyber-btn primary small full-w ${!canAffordUpgrade ? 'unaffordable' : ''}" style="margin-top:8px;">
              ⬆ UPGRADE TO LEVEL ${info.scale + 1} ($${info.upgradeDownPayment.toLocaleString()})
            </button>`
          : ''
        }
        ${info.loanBalance > 0
          ? `<button id="btn-popup-payoff" class="cyber-btn small full-w ${!canAffordPayoff ? 'unaffordable' : ''}" style="margin-top:6px;">
              💰 PAY OFF MORTGAGE ($${info.loanBalance.toLocaleString()})
            </button>`
          : ''
        }
      `;

      const btnGood = document.getElementById('btn-popup-set-good');
      const btnCorrupt = document.getElementById('btn-popup-set-corrupt');
      btnGood?.addEventListener('mouseenter', () => showHoverEffects('good'));
      btnGood?.addEventListener('mouseleave', hideHoverEffects);
      btnCorrupt?.addEventListener('mouseenter', () => showHoverEffects('corrupt'));
      btnCorrupt?.addEventListener('mouseleave', hideHoverEffects);

      btnGood?.addEventListener('click', () => {
        if (this.world.setBusinessEthicsAt(tile.x, tile.y, 'good').ok) {
          if (window.cyberAudio) window.cyberAudio.playClick();
          this.updateStreetHUD();
          if (this.onPropertyUpdated) this.onPropertyUpdated(tile);
          this.openBusinessPropertyPopup(slot);
        }
      });

      btnCorrupt?.addEventListener('click', () => {
        if (this.world.setBusinessEthicsAt(tile.x, tile.y, 'corrupt').ok) {
          if (window.cyberAudio) window.cyberAudio.playClick();
          this.updateStreetHUD();
          if (this.onPropertyUpdated) this.onPropertyUpdated(tile);
          this.openBusinessPropertyPopup(slot);
        }
      });

      document.getElementById('btn-popup-upgrade')?.addEventListener('click', () => {
        if (!canAffordUpgrade) return;
        const res = this.world.upgradeBusinessAt(tile.x, tile.y, true);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          this.rebuildStreetCorridor();
          this.updateStreetHUD();
          if (this.onPropertyUpdated) this.onPropertyUpdated(tile);
          this.openBusinessPropertyPopup(slot);
        }
      });

      document.getElementById('btn-popup-payoff')?.addEventListener('click', () => {
        if (!canAffordPayoff) return;
        const res = this.world.payOffBusinessLoanAt(tile.x, tile.y);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          this.updateStreetHUD();
          if (this.onPropertyUpdated) this.onPropertyUpdated(tile);
          this.openBusinessPropertyPopup(slot);
        }
      });
    }

    popup.classList.remove('hidden');
  }

  renderInteriorModal() {
    const modal = document.getElementById('street-interior-modal');
    if (!modal || !this.inspectedBuildingModal) return;
    const { title, sign, tile, building } = this.inspectedBuildingModal;

    document.getElementById('interior-modal-sign').textContent = sign;
    document.getElementById('interior-modal-title').textContent = title;
    document.getElementById('interior-modal-coords').textContent =
      `GRID SQUARE ${this.world.formatSquare(tile.x, tile.y)} // ${this.headingNames[this.heading]}`;

    const body = document.getElementById('interior-modal-body');
    const isBM = this.world.playerRole === 'businessman';
    const isBizZone = building.category === 'zones' && (building.zoneType === 'comm' || building.zoneType === 'ind');

    let ownershipRow = '';
    if (isBizZone) {
      let ownerText;
      if (building.ownedByPlayer) {
        if (this.world.playerRole === 'police') {
          ownerText = building.exposedCorruptByPolice
            ? `<span style="color:#c084fc">⚠ OWNED BY ${(this.world.businessmanName || 'VANCE').toUpperCase()} (EXPOSED CORRUPT)</span>`
            : `<span style="color:#93c5fd">★ OWNED BY ${(this.world.businessmanName || 'VANCE').toUpperCase()} (UNINVESTIGATED)</span>`;
        } else {
          ownerText = `<span style="color:#4ade80">★ OWNED BY ${(this.world.businessmanName || 'VANCE').toUpperCase()} (${building.businessEthics === 'corrupt' ? 'CORRUPT 2X' : 'MORAL'})</span>`;
        }
      } else {
        ownerText = `<span style="color:#fbbf24">AVAILABLE FOR ACQUISITION</span>`;
      }
      ownershipRow = `<div class="insp-row"><span>Ownership Status:</span> <strong>${ownerText}</strong></div>`;
    } else if (building.isHomeResidence) {
      ownershipRow = `<div class="insp-row"><span>Residence Status:</span> <strong style="color:#38bdf8">🏠 EXECUTIVE HOME RESIDENCE HQ</strong></div>`;
    }

    body.innerHTML = `
      ${ownershipRow}
      <div class="insp-row"><span>Building Scale:</span> <strong>Scale L${Math.max(1, building.level || 1)} / 4</strong></div>
      <div class="insp-row"><span>Power Grid:</span> <strong style="color:${tile.powered ? '#38bdf8' : '#f87171'}">${tile.powered ? 'CONNECTED' : 'UNPOWERED'}</strong></div>
      <div class="insp-row"><span>Occupants / Jobs:</span> <strong>${building.pop || 0} / ${building.maxPop || 'Service'}</strong></div>
      <div class="insp-row"><span>Neighborhood Morale:</span> <strong>${tile.morale}%</strong></div>
      <div class="insp-row"><span>Healthcare Rating:</span> <strong>${tile.health}%</strong></div>
      <div class="insp-row"><span>Local Crime Rate:</span> <strong>${tile.crime}%</strong></div>
      <div class="insp-row"><span>Air Pollution:</span> <strong>${tile.pollution}%</strong></div>
    `;

    const bizPanel = document.getElementById('interior-modal-business-actions');
    if (bizPanel) {
      if (isBM && isBizZone) {
        bizPanel.classList.remove('hidden');
        const info = this.world.getBusinessPropertyInfo(tile);
        const isComm = building.zoneType === 'comm';
        const goodDesc = isComm
          ? 'Pay staff well (+14 Neighborhood Morale)'
          : 'Clean filters (80% of normal pollution & +12 Morale)';
        const corruptDesc = isComm
          ? 'Bad working conditions (2x Money, -14 Morale)'
          : '120% Pollution & harms worker morale (2x Money)';

        const allScalesHtml = [1, 2, 3, 4].map(sc => {
          const sCfg = CONFIG.BUSINESS_SCALES[sc];
          const active = sc === info.scale;
          return `<div class="bm-scale-pill ${active ? 'active' : ''}">
            <div>SCALE L${sc}</div>
            <div>Buy: $${sCfg.buyCost.toLocaleString()}</div>
            <div>Base: +$${sCfg.baseIncome}/mo</div>
          </div>`;
        }).join('');

        if (!info.owned) {
          const canAffordBuy = this.world.businessMoney >= info.buyCost;
          bizPanel.innerHTML = `
            <div class="bm-action-header">
              <span>💼 ACQUIRE ${isComm ? 'COMMERCIAL' : 'INDUSTRIAL'} ZONE (SCALE L${info.scale})</span>
              <span class="bm-cash-tag">YOUR FUNDS: $${this.world.businessMoney.toLocaleString()}</span>
            </div>
            <div class="bm-scale-strip">${allScalesHtml}</div>
            <div class="bm-sub-note">
              Active ${isComm ? 'Commercial' : 'Industrial'} City Subsidy: <strong>+${info.subsidyPct}%</strong>
              (AI Mayor ${this.world.mayorName}: <strong>${(this.world.aiMayorAlignment === 'corrupt' ? 'CORRUPT' : 'MORAL')}</strong>)
            </div>
            <div class="bm-action-grid">
              <button id="btn-bm-buy-good" class="cyber-btn bm-choice-btn good ${!canAffordBuy ? 'unaffordable' : ''}">
                <div class="bm-btn-title">🟢 BUY & RUN AS GOOD</div>
                <div class="bm-btn-sub">$${info.buyCost.toLocaleString()}</div>
              </button>
              <button id="btn-bm-buy-corrupt" class="cyber-btn bm-choice-btn corrupt ${!canAffordBuy ? 'unaffordable' : ''}">
                <div class="bm-btn-title">🟣 BUY & RUN AS CORRUPT</div>
                <div class="bm-btn-sub">$${info.buyCost.toLocaleString()}</div>
              </button>
            </div>
          `;

          document.getElementById('btn-bm-buy-good')?.addEventListener('click', () => {
            if (!canAffordBuy) return;
            const res = this.world.buyBusinessAt(tile.x, tile.y, 'good', false);
            if (res.ok) {
              if (window.cyberAudio) window.cyberAudio.playUpgrade();
              this.rebuildStreetCorridor();
              this.inspectedBuildingModal.building = tile.building;
              const zDef = CONFIG.ZONE_LEVELS[tile.building.zoneType][tile.building.level];
              this.inspectedBuildingModal.title = zDef ? zDef.name : this.inspectedBuildingModal.title;
              this.renderInteriorModal();
              this.updateStreetHUD();
              if (this.onPropertyUpdated) this.onPropertyUpdated(tile);
            }
          });

          document.getElementById('btn-bm-buy-corrupt')?.addEventListener('click', () => {
            if (!canAffordBuy) return;
            const res = this.world.buyBusinessAt(tile.x, tile.y, 'corrupt', false);
            if (res.ok) {
              if (window.cyberAudio) window.cyberAudio.playUpgrade();
              this.rebuildStreetCorridor();
              this.inspectedBuildingModal.building = tile.building;
              const zDef = CONFIG.ZONE_LEVELS[tile.building.zoneType][tile.building.level];
              this.inspectedBuildingModal.title = zDef ? zDef.name : this.inspectedBuildingModal.title;
              this.renderInteriorModal();
              this.updateStreetHUD();
              if (this.onPropertyUpdated) this.onPropertyUpdated(tile);
            }
          });
        } else {
          const curProfit = info.ethics === 'corrupt' ? info.corruptProfit : info.goodProfit;
          bizPanel.innerHTML = `
            <div class="bm-action-header">
              <span>★ MANAGING OWNED ${isComm ? 'COMMERCIAL' : 'INDUSTRIAL'} BUSINESS (SCALE L${info.scale})</span>
              <span class="bm-cash-tag">YOUR FUNDS: $${this.world.businessMoney.toLocaleString()}</span>
            </div>
            <div class="bm-scale-strip">${allScalesHtml}</div>
            <div class="bm-sub-note">
              Current Profit: <strong style="color:#4ade80">+$${curProfit}/mo</strong> (Includes +${info.subsidyPct}% Subsidy)
            </div>
            <div class="bm-action-grid">
              <button id="btn-bm-set-good" class="cyber-btn bm-choice-btn good ${info.ethics === 'good' ? 'selected' : ''}">
                <div class="bm-btn-title">🟢 RUN AS GOOD ${info.ethics === 'good' ? '[ACTIVE]' : ''}</div>
                <div class="bm-btn-sub">+$${info.goodProfit}/mo • ${goodDesc}</div>
              </button>
              <button id="btn-bm-set-corrupt" class="cyber-btn bm-choice-btn corrupt ${info.ethics === 'corrupt' ? 'selected' : ''}">
                <div class="bm-btn-title">🟣 RUN AS CORRUPT ${info.ethics === 'corrupt' ? '[ACTIVE]' : ''}</div>
                <div class="bm-btn-sub">+$${info.corruptProfit}/mo (2x!) • ${corruptDesc}</div>
              </button>
            </div>
            <div style="margin-top:8px;">
              ${info.canUpgrade
                ? `<button id="btn-bm-upgrade-scale" class="cyber-btn primary full-w">
                    ⬆ UPGRADE BUILDING TO SCALE L${info.scale + 1} ($${info.upgradeCost.toLocaleString()}) — GROWS BUILDING SIZE & OUTPUT!
                  </button>`
                : `<div class="bm-max-scale-tag">★ MAXIMUM BUILDING SCALE (L4) ACHIEVED</div>`
              }
            </div>
          `;

          document.getElementById('btn-bm-set-good')?.addEventListener('click', () => {
            if (this.world.setBusinessEthicsAt(tile.x, tile.y, 'good').ok) {
              if (window.cyberAudio) window.cyberAudio.playClick();
              this.renderInteriorModal();
              this.updateStreetHUD();
            }
          });

          document.getElementById('btn-bm-set-corrupt')?.addEventListener('click', () => {
            if (this.world.setBusinessEthicsAt(tile.x, tile.y, 'corrupt').ok) {
              if (window.cyberAudio) window.cyberAudio.playClick();
              this.renderInteriorModal();
              this.updateStreetHUD();
            }
          });

          document.getElementById('btn-bm-upgrade-scale')?.addEventListener('click', () => {
            const res = this.world.upgradeBusinessAt(tile.x, tile.y);
            if (res.ok) {
              if (window.cyberAudio) window.cyberAudio.playUpgrade();
              this.rebuildStreetCorridor();
              const zDef = CONFIG.ZONE_LEVELS[tile.building.zoneType][tile.building.level];
              this.inspectedBuildingModal.title = zDef ? zDef.name : this.inspectedBuildingModal.title;
              this.renderInteriorModal();
              this.updateStreetHUD();
            } else {
              if (window.cyberAudio) window.cyberAudio.playError();
              alert(res.reason);
            }
          });
        }
      } else {
        bizPanel.classList.add('hidden');
        bizPanel.innerHTML = '';
      }
    }

    modal.classList.remove('hidden');
  }


  openPortfolioModal() {
    const modal = document.getElementById('business-portfolio-modal');
    const body = document.getElementById('portfolio-modal-body');
    if (!modal || !body) return;

    this.world.recalculateTotals();
    const bs = this.world.businessStats;
    const netFlow = bs.netMonthlyCashFlow ?? ((bs.monthlyIncome || 0) - (bs.monthlyLoanPayments || 0));
    const mayorAlign = this.world.aiMayorAlignment === 'corrupt' ? 'CORRUPT MAYOR' : 'MORAL MAYOR';
    const alignColor = this.world.aiMayorAlignment === 'corrupt' ? '#c084fc' : '#4ade80';
    const alignHint = this.world.aiMayorAlignment === 'good'
      ? 'Rewards MORAL businesses with higher subsidies; cuts subsidies if you run CORRUPT operations.'
      : 'Rewards CORRUPT businesses with higher subsidies; cuts subsidies if you run GOOD operations.';

    const ownedRows = bs.ownedList.length === 0
      ? `<div class="bm-empty-portfolio">You do not own any Commercial or Industrial businesses yet. Walk down the street and press <strong>[E]</strong> (or click any property on the City Map) to finance one with <strong>20% down</strong>!</div>`
      : bs.ownedList.map(item => `
          <div class="bm-portfolio-item">
            <div class="bm-port-info">
              <div class="bm-port-title">
                <strong>${item.name}</strong>
                <span class="bm-ethics-badge ${item.ethics}">${item.ethics === 'corrupt' ? 'CORRUPT (2x)' : 'GOOD'}</span>
              </div>
              <div class="bm-port-meta">
                Square ${this.world.formatSquare(item.x, item.y)} • ${item.zoneType === 'comm' ? 'Commercial' : 'Industrial'} • Scale L${item.level} •
                Gross: <strong style="color:#38bdf8">+$${item.monthlyProfit.toLocaleString()}/mo</strong>
                ${item.loanBalance > 0
                  ? `• Loan: <strong style="color:#f87171">$${item.loanBalance.toLocaleString()} (-$${item.loanPayment.toLocaleString()}/mo)</strong> • Net: <strong style="color:${item.netProfit >= 0 ? '#4ade80' : '#f43f5e'}">${item.netProfit >= 0 ? '+' : ''}$${item.netProfit.toLocaleString()}/mo</strong>`
                  : `• <strong style="color:#4ade80">DEBT-FREE ✓</strong>`
                }
              </div>
            </div>
            <div class="bm-port-actions">
              <button class="cyber-btn small" data-port-act="toggle" data-x="${item.x}" data-y="${item.y}" data-next="${item.ethics === 'good' ? 'corrupt' : 'good'}">
                Switch to ${item.ethics === 'good' ? 'Corrupt' : 'Moral'}
              </button>
              ${item.level < 4
                ? `<button class="cyber-btn small primary" data-port-act="upgrade" data-x="${item.x}" data-y="${item.y}">
                    Upg L${item.level + 1} ($${(item.upgradeDownPayment || 0).toLocaleString()} Dn)
                  </button>`
                : `<span class="slot-empty-tag">MAX L4</span>`
              }
              ${item.loanBalance > 0
                ? `<button class="cyber-btn small" data-port-act="payoff" data-x="${item.x}" data-y="${item.y}">
                    Pay Loan ($${item.loanBalance.toLocaleString()})
                  </button>`
                : ''
              }
              <button class="cyber-btn small accent" data-port-act="visit" data-x="${item.x}" data-y="${item.y}">
                🚶 Visit
              </button>
            </div>
          </div>
        `).join('');

    body.innerHTML = `
      <div class="bm-portfolio-summary-grid">
        <div class="bm-stat-box">
          <div class="bm-stat-label">CASH ON HAND</div>
          <div class="bm-stat-val" style="color:#4ade80">$${this.world.businessMoney.toLocaleString()}</div>
        </div>
        <div class="bm-stat-box">
          <div class="bm-stat-label">GROSS / LOAN PAYMENTS</div>
          <div class="bm-stat-val" style="color:#38bdf8;font-size:13px;">+$${bs.monthlyIncome.toLocaleString()} / <span style="color:#f87171">-$${(bs.monthlyLoanPayments || 0).toLocaleString()}</span></div>
        </div>
        <div class="bm-stat-box">
          <div class="bm-stat-label">NET MONTHLY CASH FLOW</div>
          <div class="bm-stat-val" style="color:${netFlow >= 0 ? '#4ade80' : '#f43f5e'}">${netFlow >= 0 ? '+' : ''}$${netFlow.toLocaleString()}/mo</div>
        </div>
        <div class="bm-stat-box">
          <div class="bm-stat-label">TOTAL DEBT / AVAIL CREDIT</div>
          <div class="bm-stat-val" style="color:#fde047;font-size:13px;">$${(bs.totalDebt || 0).toLocaleString()} / $${Math.round((bs.availableCredit || 0) / 1000).toLocaleString()}K</div>
        </div>
      </div>

      <div class="bm-mayor-relation-box">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
          <span>🏛 <strong>AI Mayor ${this.world.mayorName || 'Charles'}</strong>: <strong style="color:${alignColor}">${mayorAlign}</strong></span>
          <span>Corp Tax: <strong style="color:#fb923c">${this.world.corpTaxRate ?? 5}% (-$${(bs.monthlyCorpTax || 0).toLocaleString()}/mo)</strong> | Business Subsidy: <strong style="color:#38bdf8">+${this.world.businessSubsidy || 0}%</strong></span>
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-top:4px;">${alignHint}</div>

      </div>

      <div class="bm-portfolio-list-header">OWNED COMMERCIAL & INDUSTRIAL ENTERPRISES (${bs.ownedCount}) • NET WORTH: $${(bs.netWorth || this.world.businessMoney).toLocaleString()}</div>
      <div class="bm-portfolio-list">${ownedRows}</div>
    `;

    body.querySelectorAll('button[data-port-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-port-act');
        const gx = Number(btn.getAttribute('data-x'));
        const gy = Number(btn.getAttribute('data-y'));
        if (act === 'toggle') {
          const nextEthics = btn.getAttribute('data-next');
          this.world.setBusinessEthicsAt(gx, gy, nextEthics);
          if (window.cyberAudio) window.cyberAudio.playClick();
          this.openPortfolioModal();
          this.updateStreetHUD();
        } else if (act === 'upgrade') {
          const res = this.world.upgradeBusinessAt(gx, gy, true);
          if (res.ok) {
            if (window.cyberAudio) window.cyberAudio.playUpgrade();
            this.rebuildStreetCorridor();
            this.openPortfolioModal();
            this.updateStreetHUD();
          } else {
            if (window.cyberAudio) window.cyberAudio.playError();
            alert(res.reason);
          }
        } else if (act === 'payoff') {
          const res = this.world.payOffBusinessLoanAt(gx, gy);
          if (res.ok) {
            if (window.cyberAudio) window.cyberAudio.playUpgrade();
            this.openPortfolioModal();
            this.updateStreetHUD();
          } else {
            if (window.cyberAudio) window.cyberAudio.playError();
            alert(res.reason);
          }
        } else if (act === 'visit') {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          modal.classList.add('hidden');
          if (this.onVisitStreetTile) {
            this.onVisitStreetTile(gx, gy);
          } else {
            this.syncOutsideTile(gx, gy);
            this.updateStreetHUD();
          }
        }
      });
    });



    modal.classList.remove('hidden');
  }


  // Returns the Business Home background PNG key based on the Business Man's cash:
  // - <= $500,000: Business home Poor.png ('indoor_bm_home_poor')
  // - $500,000.01 to $5,000,000: Business Home Mid.png ('indoor_bm_home_mid')
  // - > $5,000,000: Business Home Rich.png ('indoor_bm_home_rich')
  getBusinessHomeSpriteKey() {
    const cash = Number(this.world.businessMoney) || 0;
    if (cash > 5000000) return 'indoor_bm_home_rich';
    if (cash > 500000) return 'indoor_bm_home_mid';
    return 'indoor_bm_home_poor';
  }

  getBusinessHomeTierLabel() {
    const cash = Number(this.world.businessMoney) || 0;
    if (cash > 5000000) return 'LUXURY PENTHOUSE';
    if (cash > 500000) return 'MIDTOWN RESIDENCE';
    return 'STARTER RESIDENCE';
  }

  // Opens the Executive Tablet screen when clicking or pressing [E] at the coffee-table tablet inside Business Home
  openBusinessTabletModal(isOddYearPrompt = false, forceTab = null) {
    const modal = document.getElementById('bm-tablet-modal');
    const titleEl = document.getElementById('bm-tablet-title');
    const subEl = document.getElementById('bm-tablet-subtitle');
    const bodyEl = document.getElementById('bm-tablet-body');
    if (!modal || !bodyEl) return;
    if (window.cyberAudio) window.cyberAudio.playClick();

    if (forceTab === 'main' || forceTab === 'politics' || forceTab === 'police' || forceTab === 'media') {
      this.bmTabletTab = forceTab;
    } else if (isOddYearPrompt) {
      this.bmTabletTab = 'main';
    } else if (!this.bmTabletTab) {
      this.bmTabletTab = 'main';
    }
    const activeTab = this.bmTabletTab;

    this.world.recalculateTotals();
    if (!this.world.bmInfluence) this.world.bmInfluence = this.world.createDefaultBMInfluence();
    const inf = this.world.bmInfluence;
    const infCfg = CONFIG.BUSINESS_INFLUENCE || {};

    const bmName = this.world.businessmanName || 'Vance';
    const isElectionYear = (this.world.year % 2 === 1);
    const nextElectionYear = isElectionYear ? this.world.year + 1 : this.world.year + 2;
    const mayorAlign = this.world.aiMayorAlignment === 'corrupt' ? 'CORRUPT MAYOR' : 'MORAL MAYOR';
    const alignColor = this.world.aiMayorAlignment === 'corrupt' ? '#c084fc' : '#4ade80';
    const publicApproval = this.world.stats.avgMorale ?? this.world.stats.morale ?? 85;
    const isRunning = Boolean(this.world.playerRunningForMayor);

    const relInfo = this.world.getBusinessMayorAlignmentStatus();
    let relBadge = 'NEUTRAL';
    let relColor = '#94a3b8';
    if (relInfo.relation === 'aligned') {
      relBadge = 'ALIGNED (COMPOUNDING SUPPORT)';
      relColor = '#4ade80';
    } else if (relInfo.relation === 'opposite') {
      relBadge = 'OPPOSITE ALIGNMENT (MAX 3% SHIFT)';
      relColor = '#fb923c';
    }

    if (titleEl) titleEl.textContent = `${bmName.toUpperCase()}'S TABLET`;
    if (subEl) {
      subEl.textContent = activeTab === 'politics'
        ? `${this.getBusinessHomeTierLabel()} // POLITICAL INFLUENCE & LOBBYING`
        : `${this.getBusinessHomeTierLabel()} // PERSONAL EXECUTIVE TERMINAL`;
    }

    const oddYearBanner = (isOddYearPrompt || (isRunning && isElectionYear && this.world.month === 1 && this.world.day === 1))
      ? `<div style="background:rgba(250,204,21,0.14);border:1.5px solid #fde047;border-radius:6px;padding:8px 12px;margin-bottom:10px;font-size:11.5px;color:#fef9c3;">
          📅 <strong>JAN 1, ${this.world.year} — ELECTION YEAR CAMPAIGN LAUNCH:</strong> Select your monthly campaign options below to challenge incumbent Mayor <strong>${this.world.mayorName || 'Charles'}</strong> before the <strong>Jan 1, ${nextElectionYear}</strong> ballot!
        </div>`
      : '';

    let campaignSectionHtml = '';
    // ONLY show the Business Man's challenger campaign options if they checked "Run for Mayor"
    if (isRunning) {
      if (isElectionYear) {
        const bmOptions = this.world.getBusinessCampaignOptions();
        const activeCat = this.world.getActiveBusinessCampaignCategory();
        let monthlySpent = 0;
        for (const opt of bmOptions) {
          if (this.world.bmActiveCampaignOptions?.[opt.id]) monthlySpent += opt.cost;
        }
        const totalSpent = this.world.bmTotalCampaignSpent || 0;

        const renderBmOptionRow = (opt) => {
          const isChecked = Boolean(this.world.bmActiveCampaignOptions?.[opt.id]);
          const isLocked = Boolean(activeCat && activeCat !== opt.category);
          const borderCol = isChecked
            ? (opt.category === 'moral' ? '#4ade80' : '#a855f7')
            : 'rgba(56, 189, 248, 0.3)';
          return `
            <label
              class="campaign-option-card"
              style="cursor:${isLocked ? 'not-allowed' : 'pointer'};opacity:${isLocked ? '0.45' : '1'};border-color:${borderCol};"
            >
              <div style="display:flex;align-items:center;gap:10px;flex:1;">
                <input
                  type="checkbox"
                  class="bm-campaign-chk"
                  data-bm-campaign-id="${opt.id}"
                  ${isChecked ? 'checked' : ''}
                  ${isLocked ? 'disabled' : ''}
                  style="width:17px;height:17px;accent-color:${opt.category === 'moral' ? '#4ade80' : '#a855f7'};cursor:${isLocked ? 'not-allowed' : 'pointer'};"
                />
                <span style="font-size:12.5px;font-weight:700;color:#ffffff;">${opt.name}</span>
              </div>
              <div style="font-size:12px;font-weight:800;color:#fde047;white-space:nowrap;">
                $${opt.cost.toLocaleString()} / mo
              </div>
            </label>
          `;
        };

        const moralHtml = bmOptions.filter(o => o.category === 'moral').map(renderBmOptionRow).join('');
        const corruptHtml = bmOptions.filter(o => o.category === 'corrupt').map(renderBmOptionRow).join('');

        campaignSectionHtml = `
          <div class="election-summary-banner three-cols" style="margin-top:10px;">
            <div class="bm-stat-box">
              <div class="bm-stat-label">PERSONAL CASH ON HAND</div>
              <div class="bm-stat-val" style="color:#4ade80;">$${this.world.businessMoney.toLocaleString()}</div>
            </div>
            <div class="bm-stat-box">
              <div class="bm-stat-label">MONTHLY CAMPAIGN SPEND</div>
              <div class="bm-stat-val" style="color:#38bdf8;">$${monthlySpent.toLocaleString()} / mo</div>
            </div>
            <div class="bm-stat-box">
              <div class="bm-stat-label">TOTAL CAMPAIGN SPENT</div>
              <div class="bm-stat-val" style="color:#fde047;">$${totalSpent.toLocaleString()}</div>
            </div>
          </div>

          <div class="election-campaign-section" style="margin-top:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
              <div style="font-size:11.5px;font-weight:800;color:#fde047;letter-spacing:0.7px;">
                💵 CHALLENGER CAMPAIGN SPENDING OPTIONS
              </div>
              <div style="font-size:10.5px;color:#94a3b8;">
                Moral & Corrupt tracks are mutually exclusive • Billed monthly from Personal Cash
              </div>
            </div>

            <div class="election-happiness-cols" style="margin-bottom:0;">
              <div class="election-col-box happy">
                <div class="election-col-header" style="color:#4ade80;">
                  <span>🟢 MORAL OPTIONS</span>
                  <span>${activeCat === 'corrupt' ? '🔒 LOCKED' : 'MONTHLY'}</span>
                </div>
                <div class="campaign-options-list">${moralHtml}</div>
              </div>

              <div class="election-col-box corrupt">
                <div class="election-col-header" style="color:#c084fc;">
                  <span>🟣 CORRUPT OPTIONS</span>
                  <span>${activeCat === 'moral' ? '🔒 LOCKED' : 'MONTHLY'}</span>
                </div>
                <div class="campaign-options-list">${corruptHtml}</div>
              </div>
            </div>
          </div>
        `;
      } else {
        campaignSectionHtml = `
          <div class="advisor-non-election-panel" style="margin-top:10px;min-height:84px;padding:14px;">
            <div class="advisor-non-election-pill">not an election year (campaign options unlock Jan 1, ${this.world.year + 1})</div>
          </div>
        `;
      }
    }

    // Politics Influence Controls: Support Mayor & Oppose Mayor (can be used simultaneously!)
    const presets = infCfg.cityDonationPresets || [25000, 100000, 500000];
    const donateBtnsHtml = presets.map(amt => {
      const canAfford = this.world.businessMoney >= amt;
      const lbl = amt >= 1000000 ? `$${(amt / 1000000).toFixed(1)}M` : `$${Math.round(amt / 1000)}K`;
      return `<button type="button" class="cyber-btn small primary bm-city-donate-btn ${!canAfford ? 'unaffordable' : ''}" data-donate-amt="${amt}" style="flex:1;">+${lbl}</button>`;
    }).join('');

    const puffCost = this.world.getBusinessInfluenceToggleCost('commissionPuffPieces');
    const policeEqCost = this.world.getBusinessInfluenceToggleCost('fundPolicePrecinct');
    const dissentCost = this.world.getBusinessInfluenceToggleCost('encourageDissent');
    const scandalCost = this.world.getBusinessInfluenceToggleCost('leakScandal');
    const slowdownCost = this.world.getBusinessInfluenceToggleCost('policeSlowdown');

    const supportTotalCycle = (inf.donateCampaignPaidSum || 0) + (inf.donateCampaignPaidThisMonth || 0);
    const opposeTotalCycle = (inf.fundOppositionPaidSum || 0) + (inf.fundOppositionPaidThisMonth || 0);

    const supportCampaignHtml = isElectionYear
      ? `
        <div class="bm-inf-slider-box">
          <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;margin-bottom:6px;">
            <span style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:#ffffff;">
              <input type="checkbox" id="chk-inf-donate-campaign" ${inf.donateCampaignEnabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#4ade80;cursor:pointer;" />
              <span>Donate to Mayor's Campaign</span>
            </span>
            <strong id="lbl-inf-donate-val" style="color:#4ade80;font-size:12px;">$${(inf.donateCampaignMonthly || 10000).toLocaleString()}/mo</strong>
          </label>
          <input type="range" id="rng-inf-donate-campaign" min="100" max="1000000" step="100" value="${inf.donateCampaignMonthly || 10000}" style="width:100%;accent-color:#4ade80;cursor:pointer;" />
          <div style="display:flex;justify-content:space-between;font-size:10px;color:#94a3b8;margin-top:3px;">
            <span>$100 – $1,000,000 / mo</span>
            <span>Cycle Total: <strong style="color:#4ade80;">$${supportTotalCycle.toLocaleString()}</strong></span>
          </div>
        </div>
      `
      : `<div class="bm-inf-locked-note">Donate to Campaign unlocks during election years (Jan 1, ${this.world.year + 1})</div>`;

    const opposeFundingHtml = isElectionYear
      ? `
        <div class="bm-inf-slider-box oppose">
          <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;margin-bottom:6px;">
            <span style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:#ffffff;">
              <input type="checkbox" id="chk-inf-fund-opposition" ${inf.fundOppositionEnabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#f43f5e;cursor:pointer;" />
              <span>Fund Opposition (Uncapped)</span>
            </span>
            <strong style="color:#f43f5e;font-size:12px;">$${(inf.fundOppositionMonthly || 10000).toLocaleString()}/mo</strong>
          </label>
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:5px;">
            <input type="number" id="num-inf-fund-opposition" min="100" step="1000" value="${inf.fundOppositionMonthly || 10000}" style="flex:1;background:rgba(2,6,23,0.9);border:1px solid #f43f5e;color:#fff;padding:4px 8px;font-size:12px;font-weight:700;border-radius:4px;" />
            <button type="button" id="btn-apply-inf-oppose" class="cyber-btn small danger">SET</button>
          </div>
          <div style="display:flex;gap:4px;margin-bottom:4px;">
            <button type="button" class="cyber-btn small bm-opp-preset" data-opp-amt="10000" style="flex:1;padding:3px 4px;font-size:10px;">$10K</button>
            <button type="button" class="cyber-btn small bm-opp-preset" data-opp-amt="100000" style="flex:1;padding:3px 4px;font-size:10px;">$100K</button>
            <button type="button" class="cyber-btn small bm-opp-preset" data-opp-amt="1000000" style="flex:1;padding:3px 4px;font-size:10px;">$1M</button>
            <button type="button" class="cyber-btn small bm-opp-preset" data-opp-amt="5000000" style="flex:1;padding:3px 4px;font-size:10px;">$5M</button>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:10px;color:#94a3b8;">
            <span>No upper cap ($12M = -5% vote)</span>
            <span>Cycle Total: <strong style="color:#f43f5e;">$${opposeTotalCycle.toLocaleString()}</strong></span>
          </div>
        </div>
      `
      : `<div class="bm-inf-locked-note">Fund Opposition unlocks during election years (Jan 1, ${this.world.year + 1})</div>`;

    const mainPanelHtml = `
      <div id="tablet-panel-main">
        <!-- RUN FOR MAYOR CANDIDACY SECTION -->
        <div style="background:rgba(15,28,54,0.95);border:1.5px solid ${isRunning ? '#4ade80' : '#fde047'};border-radius:8px;padding:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <span style="font-size:12px;font-weight:800;letter-spacing:0.5px;color:#fde047;">🗳 MUNICIPAL ELECTION CANDIDACY</span>
            <span style="font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;background:${isRunning ? 'rgba(74,222,128,0.18)' : 'rgba(148,163,184,0.18)'};color:${isRunning ? '#4ade80' : '#cbd5e1'};border:1px solid ${isRunning ? '#4ade80' : 'rgba(148,163,184,0.4)'};">
              ${isRunning ? '✓ ON THE BALLOT' : 'NOT DECLARED'}
            </span>
          </div>

          <label style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:10px;background:rgba(8,18,38,0.85);border:1px solid rgba(56,189,248,0.35);border-radius:6px;">
            <input type="checkbox" id="chk-tablet-run-for-mayor" ${isRunning ? 'checked' : ''} style="width:18px;height:18px;accent-color:#fde047;cursor:pointer;" />
            <span style="font-size:13px;font-weight:700;color:#ffffff;">
              Run for Mayor in Next Municipal Election (Jan 1, ${nextElectionYear})
            </span>
          </label>

          <div style="font-size:11.5px;color:#94a3b8;margin-top:8px;line-height:1.45;">
            When checked, your name is placed on the ballot for the <strong>Jan 1, ${nextElectionYear}</strong> election and challenger campaign options unlock during election years. If incumbent AI Mayor <strong>${this.world.mayorName || 'Charles'}</strong> loses, you take office as Mayor!
          </div>
        </div>

        ${campaignSectionHtml}
      </div>
    `;

    const politicsPanelHtml = `
      <div id="tablet-panel-politics">
        <div class="election-happiness-cols" style="margin-bottom:4px;">
          <!-- SUPPORT MAYOR COLUMN -->
          <div class="election-col-box happy">
            <div class="election-col-header" style="color:#4ade80;">
              <span>🤝 SUPPORT MAYOR</span>
              <span>GOODWILL: ${inf.supportGoodwill || 0}%</span>
            </div>

            <div class="bm-inf-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
                <strong style="font-size:12px;color:#fff;">Donate Funds to City</strong>
                <span style="font-size:10px;color:#94a3b8;">Total: $${(inf.cityDonationsTotal || 0).toLocaleString()}</span>
              </div>
              <div style="font-size:10.5px;color:#94a3b8;margin-bottom:6px;">
                Transfers cash directly into Mayor's City Funds to support growth & earn tax/subsidy concessions.
              </div>
              <div style="display:flex;gap:5px;">${donateBtnsHtml}</div>
            </div>

            ${supportCampaignHtml}

            <label class="campaign-option-card" style="cursor:pointer;margin-top:7px;border-color:${inf.commissionPuffPieces ? '#4ade80' : 'rgba(56,189,248,0.3)'};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="bm-inf-toggle" data-inf-key="commissionPuffPieces" ${inf.commissionPuffPieces ? 'checked' : ''} style="width:16px;height:16px;accent-color:#4ade80;cursor:pointer;" />
                <div>
                  <div style="font-size:12px;font-weight:700;color:#fff;">📰 Commission Puff Pieces</div>
                  <div style="font-size:10px;color:#94a3b8;">Positive pro-mayor press & News Feed stories</div>
                </div>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#fde047;white-space:nowrap;">$${puffCost.toLocaleString()}/mo</div>
            </label>

            <label class="campaign-option-card" style="cursor:pointer;margin-top:7px;border-color:${inf.fundPolicePrecinct ? '#4ade80' : 'rgba(56,189,248,0.3)'};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="bm-inf-toggle" data-inf-key="fundPolicePrecinct" ${inf.fundPolicePrecinct ? 'checked' : ''} style="width:16px;height:16px;accent-color:#4ade80;cursor:pointer;" />
                <div>
                  <div style="font-size:12px;font-weight:700;color:#fff;">🚓 Fund Police Precinct Equipment</div>
                  <div style="font-size:10px;color:#94a3b8;">Lowers citywide crime & boosts citizen morale</div>
                </div>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#fde047;white-space:nowrap;">$${policeEqCost.toLocaleString()}/mo</div>
            </label>
          </div>

          <!-- OPPOSE MAYOR COLUMN -->
          <div class="election-col-box unhappy">
            <div class="election-col-header" style="color:#f43f5e;">
              <span>⚔ OPPOSE MAYOR</span>
              <span>RIVALRY</span>
            </div>

            <label class="campaign-option-card" style="cursor:pointer;margin-bottom:7px;border-color:${inf.encourageDissent ? '#f43f5e' : 'rgba(56,189,248,0.3)'};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="bm-inf-toggle" data-inf-key="encourageDissent" ${inf.encourageDissent ? 'checked' : ''} style="width:16px;height:16px;accent-color:#f43f5e;cursor:pointer;" />
                <div>
                  <div style="font-size:12px;font-weight:700;color:#fff;">📢 Encourage Dissent</div>
                  <div style="font-size:10px;color:#94a3b8;">Drains city morale & erodes incumbent vote</div>
                </div>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#fde047;white-space:nowrap;">$${dissentCost.toLocaleString()}/mo</div>
            </label>

            ${opposeFundingHtml}

            <label class="campaign-option-card" style="cursor:pointer;margin-top:7px;border-color:${inf.leakScandal ? '#c084fc' : 'rgba(56,189,248,0.3)'};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="bm-inf-toggle" data-inf-key="leakScandal" ${inf.leakScandal ? 'checked' : ''} style="width:16px;height:16px;accent-color:#c084fc;cursor:pointer;" />
                <div>
                  <div style="font-size:12px;font-weight:700;color:#fff;">📰 Leak City Hall Scandal</div>
                  <div style="font-size:10px;color:#94a3b8;">Breaking News hit pieces & heavy vote erosion</div>
                </div>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#fde047;white-space:nowrap;">$${scandalCost.toLocaleString()}/mo</div>
            </label>

            <label class="campaign-option-card" style="cursor:pointer;margin-top:7px;border-color:${inf.policeSlowdown ? '#c084fc' : 'rgba(56,189,248,0.3)'};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="bm-inf-toggle" data-inf-key="policeSlowdown" ${inf.policeSlowdown ? 'checked' : ''} style="width:16px;height:16px;accent-color:#c084fc;cursor:pointer;" />
                <div>
                  <div style="font-size:12px;font-weight:700;color:#fff;">🚓 Orchestrate Police Slowdown</div>
                  <div style="font-size:10px;color:#94a3b8;">Spikes citywide crime to tank Mayor approval</div>
                </div>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#fde047;white-space:nowrap;">$${slowdownCost.toLocaleString()}/mo</div>
            </label>
          </div>
        </div>
      </div>
    `;

    bodyEl.innerHTML = `
      ${oddYearBanner}
      <div style="background:rgba(15,23,42,0.92);border:1px solid rgba(56,189,248,0.45);border-radius:8px;padding:10px 12px;margin-bottom:12px;">
        <div class="insp-row">
          <span>Personal Cash:</span>
          <strong style="color:#4ade80;font-size:14px;">$${this.world.businessMoney.toLocaleString()}</strong>
        </div>
        <div class="insp-row">
          <span>Residence Tier:</span>
          <strong style="color:#7dd3fc;">${this.getBusinessHomeTierLabel()}</strong>
        </div>
        <div class="insp-row">
          <span>Incumbent Mayor:</span>
          <strong style="color:${alignColor};">AI Mayor ${this.world.mayorName || 'Charles'} (${mayorAlign})</strong>
        </div>
        <div class="insp-row">
          <span>Your Alignment vs. Mayor:</span>
          <strong style="color:${relColor};">${relBadge}</strong>
        </div>
        <div class="insp-row">
          <span>Mayor Policy & Public Opinion:</span>
          <span>Corp Tax <strong style="color:#fb923c;">${this.world.corpTaxRate ?? 5}%</strong> • Subsidy <strong style="color:#38bdf8;">${this.world.businessSubsidy || 0}%</strong> • Opinion <strong style="color:#e879f9;">${publicApproval}%</strong></span>
        </div>
      </div>

      ${(() => {
        if (activeTab === 'politics') return politicsPanelHtml;
        if (activeTab === 'police') {
          const chiefName = this.world.policeChiefName || 'Mercer';
          const chiefCorrupt = this.world.aiPoliceAlignment === 'corrupt';
          const chiefCol = chiefCorrupt ? '#c084fc' : '#4ade80';
          const stance = (this.world.aiPoliceStance || 'watchdog').toUpperCase();
          const bs = this.world.businessStats || {};
          const pCfg = CONFIG.POLICE_INFLUENCE?.protectionPact || { baseMonthlyIncome: 2000, perCorruptBizIncome: 400 };
          const pactCost = pCfg.baseMonthlyIncome + (bs.corruptCount || 0) * pCfg.perCorruptBizIncome;
          const pactOn = Boolean(inf.policeProtectionPact);
          const canDonateEq = (this.world.businessMoney || 0) >= 15000;
          const failureLossMo = inf.corruptFailureLossMonths || 0;
          return `
            <div id="tablet-panel-police">
              <div style="background:rgba(15,28,54,0.92);border:1px solid rgba(56,189,248,0.4);border-radius:8px;padding:10px 12px;margin-bottom:10px;">
                <div class="insp-row">
                  <span>Active Police Chief:</span>
                  <strong style="color:${chiefCol};">Chief ${chiefName} (${chiefCorrupt ? '🟣 CORRUPT' : '🟢 MORAL'})</strong>
                </div>
                <div class="insp-row">
                  <span>Precinct Stance / Goodwill:</span>
                  <span><strong>${stance}</strong> • Goodwill <strong style="color:#38bdf8;">${inf.policeGoodwill || 0}/100</strong> • Activity: <span style="color:#cbd5e1;">${this.world.aiPoliceActivity || 'Dispatching Patrols'}</span></span>
                </div>
                ${failureLossMo > 0 ? `<div class="insp-row"><span style="color:#f87171;">Public Backlash Active:</span><strong style="color:#f87171;">Reduced Business Income (${failureLossMo} mo left)</strong></div>` : ''}
              </div>

              <div class="election-happiness-cols" style="margin-bottom:4px;">
                <div class="election-col-box happy">
                  <div class="election-col-header" style="color:#4ade80;"><span>🟢 MORAL PRECINCT SUPPORT</span><span>MORAL</span></div>
                  <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;">
                    <div>
                      <div style="font-size:12px;font-weight:700;color:#fff;">🛡 Donate Precinct Equipment</div>
                      <div style="font-size:10px;color:#94a3b8;">Builds precinct goodwill and encourages a Moral Chief to deploy Commercial Security Escorts for Moral businesses.</div>
                    </div>
                    <button type="button" id="btn-bm-donate-police-eq" class="cyber-btn small primary ${!canDonateEq ? 'unaffordable' : ''}" style="white-space:nowrap;">$15,000</button>
                  </div>
                </div>

                <div class="election-col-box corrupt">
                  <div class="election-col-header" style="color:#c084fc;"><span>🟣 LOOK THE OTHER WAY</span><span>CORRUPT</span></div>
                  <label class="campaign-option-card" style="cursor:pointer;margin-bottom:0;border-color:${pactOn ? '#a855f7' : 'rgba(168,85,247,0.45)'};">
                    <div style="display:flex;align-items:center;gap:8px;flex:1;">
                      <input type="checkbox" id="chk-bm-police-protection" ${pactOn ? 'checked' : ''} style="width:16px;height:16px;accent-color:#a855f7;cursor:pointer;" />
                      <div>
                        <div style="font-size:12px;font-weight:700;color:#fff;">🟣 Protection Pact (Shield Corrupt Shops)</div>
                        <div style="font-size:10px;color:#94a3b8;">Pays a Corrupt Chief to ignore your shops and stop precinct shakedowns. Risky if offered to a Moral Chief.</div>
                      </div>
                    </div>
                    <div style="font-size:11px;font-weight:800;color:#c084fc;white-space:nowrap;">$${pactCost.toLocaleString()}/mo</div>
                  </label>
                </div>
              </div>
            </div>
          `;
        }
        if (activeTab === 'media') {
          const jName = this.world.journalistName || 'Sloane';
          const jCorrupt = this.world.aiJournalistAlignment === 'corrupt';
          const ji = this.world.journalistInfluence || {};
          const gwOn = Boolean(ji.bizGreenwashPact);
          const canSponsor = (this.world.businessMoney || 0) >= 12000;
          return `
            <div id="tablet-panel-media">
              <div style="background:rgba(15,28,54,0.92);border:1px solid rgba(56,189,248,0.4);border-radius:8px;padding:10px 12px;margin-bottom:10px;">
                <div class="insp-row"><span>Active Newsroom Editor:</span><strong style="color:${jCorrupt ? '#c084fc' : '#22d3ee'};">Reporter ${jName} (${jCorrupt ? '🟣 CORRUPT' : '🟢 MORAL'})</strong></div>
                <div class="insp-row"><span>Newsroom Status:</span><strong style="color:#cbd5e1;">${this.world.aiJournalistActivity || 'Hunting Street Scoops'}${gwOn ? ' • 🟣 GREENWASH ACTIVE' : ''}</strong></div>
              </div>
              <div class="election-happiness-cols" style="margin-bottom:4px;">
                <div class="election-col-box happy">
                  <div class="election-col-header" style="color:#4ade80;"><span>🟢 POSITIVE PRESS</span><span>MORAL</span></div>
                  <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;">
                    <div><div style="font-size:12px;font-weight:700;color:#fff;">📰 Sponsor Community Feature</div><div style="font-size:10px;color:#94a3b8;">Generates positive press coverage that drives customer foot traffic and lifts business profits.</div></div>
                    <button type="button" id="btn-bm-media-sponsor" class="cyber-btn small primary ${!canSponsor ? 'unaffordable' : ''}" style="white-space:nowrap;">$12,000</button>
                  </div>
                </div>
                <div class="election-col-box corrupt">
                  <div class="election-col-header" style="color:#c084fc;"><span>🟣 GREENWASH / PR SPIN</span><span>CORRUPT</span></div>
                  <label class="campaign-option-card" style="cursor:pointer;margin-bottom:0;border-color:${gwOn ? '#a855f7' : 'rgba(168,85,247,0.45)'};">
                    <div style="display:flex;align-items:center;gap:8px;flex:1;">
                      <input type="checkbox" id="chk-bm-media-greenwash" ${gwOn ? 'checked' : ''} style="width:16px;height:16px;accent-color:#a855f7;" />
                      <div><div style="font-size:12px;font-weight:700;color:#fff;">🟣 Greenwash / PR Spin</div><div style="font-size:10px;color:#94a3b8;">Buries pollution backlash from Corrupt factories and boosts sales. Risky if offered to a Moral Editor.</div></div>
                    </div>
                    <div style="font-size:11px;font-weight:800;color:#c084fc;white-space:nowrap;">$3,500/mo</div>
                  </label>
                </div>
              </div>
            </div>
          `;
        }
        return mainPanelHtml;
      })()}

      <!-- BOTTOM 4-MENU DOCK (MAIN + POLITICS + POLICE + MEDIA) -->
      <div class="tablet-influence-dock">
        <div class="tablet-influence-tabs" style="justify-content:space-between;width:100%;">
          <button type="button" class="cat-btn ${activeTab === 'main' ? 'active' : ''}" data-tablet-tab="main" style="--cat-color:#fde047;flex:1;justify-content:center;">
            <span class="cat-icon">🗳</span>
            <span class="cat-label">MAIN</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'politics' ? 'active' : ''}" data-tablet-tab="politics" style="--cat-color:#38bdf8;flex:1;justify-content:center;">
            <span class="cat-icon">🏛</span>
            <span class="cat-label">POLITICS</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'police' ? 'active' : ''}" data-tablet-tab="police" style="--cat-color:#a855f7;flex:1;justify-content:center;">
            <span class="cat-icon">🚓</span>
            <span class="cat-label">POLICE</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'media' ? 'active' : ''}" data-tablet-tab="media" style="--cat-color:#22d3ee;flex:1;justify-content:center;">
            <span class="cat-icon">📰</span>
            <span class="cat-label">MEDIA</span>
          </button>
        </div>
      </div>
    `;

    // Wire up Bottom Tab Switching (MAIN <-> POLITICS <-> POLICE <-> MEDIA)
    bodyEl.querySelectorAll('button[data-tablet-tab]').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        const nextTab = tabBtn.getAttribute('data-tablet-tab');
        if (nextTab === this.bmTabletTab) return;
        this.openBusinessTabletModal(false, nextTab);
      });
    });

    // Wire up MEDIA Tab actions
    document.getElementById('btn-bm-media-sponsor')?.addEventListener('click', () => {
      const res = this.world.bmMediaAction('sponsor_feature');
      if (res.ok) { if (window.cyberAudio) window.cyberAudio.playUpgrade(); this.updateStreetHUD(); this.openBusinessTabletModal(false, 'media'); }
      else { if (window.cyberAudio) window.cyberAudio.playError(); alert(res.reason); }
    });
    document.getElementById('chk-bm-media-greenwash')?.addEventListener('change', (e) => {
      const res = this.world.bmMediaAction('greenwash_toggle');
      if (res.ok) { if (window.cyberAudio) window.cyberAudio.playClick(); this.updateStreetHUD(); this.openBusinessTabletModal(false, 'media'); }
      else { e.target.checked = false; if (window.cyberAudio) window.cyberAudio.playError(); alert(res.reason); this.openBusinessTabletModal(false, 'media'); }
    });

    // Wire up POLICE Tab actions (Donate Equipment & Protection Pact)
    document.getElementById('btn-bm-donate-police-eq')?.addEventListener('click', () => {
      const res = this.world.donateToPoliceEquipmentByBM();
      if (res.ok) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        this.updateStreetHUD();
        this.openBusinessTabletModal(false, 'police');
      } else {
        if (window.cyberAudio) window.cyberAudio.playError();
        alert(res.reason);
      }
    });
    document.getElementById('chk-bm-police-protection')?.addEventListener('change', (e) => {
      const res = this.world.setBusinessPoliceProtectionPact(Boolean(e.target.checked));
      if (res.ok) {
        if (window.cyberAudio) window.cyberAudio.playClick();
        this.updateStreetHUD();
        this.openBusinessTabletModal(false, 'police');
      } else {
        e.target.checked = false;
        if (window.cyberAudio) window.cyberAudio.playError();
        alert(res.reason);
        this.openBusinessTabletModal(false, 'police');
      }
    });

    // Wire up Donate Funds to City buttons
    bodyEl.querySelectorAll('button.bm-city-donate-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const amt = Number(btn.getAttribute('data-donate-amt'));
        const res = this.world.donateFundsToCity(amt);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          this.updateStreetHUD();
          this.openBusinessTabletModal(false, 'politics');
        } else {
          if (window.cyberAudio) window.cyberAudio.playError();
          alert(res.reason);
        }
      });
    });

    // Wire up Support & Oppose monthly toggles
    bodyEl.querySelectorAll('input.bm-inf-toggle').forEach(chk => {
      chk.addEventListener('change', () => {
        const key = chk.getAttribute('data-inf-key');
        const res = this.world.setBusinessInfluenceToggle(key, chk.checked);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playClick();
          this.updateStreetHUD();
          this.openBusinessTabletModal(false, 'politics');
        } else {
          chk.checked = !chk.checked;
          if (window.cyberAudio) window.cyberAudio.playError();
          alert(res.reason);
        }
      });
    });

    // Wire up Donate to Campaign (Election Years Only: $100 - $1,000,000/mo slider)
    const chkDonateCamp = document.getElementById('chk-inf-donate-campaign');
    const rngDonateCamp = document.getElementById('rng-inf-donate-campaign');
    const lblDonateVal = document.getElementById('lbl-inf-donate-val');
    if (rngDonateCamp && lblDonateVal) {
      rngDonateCamp.addEventListener('input', () => {
        lblDonateVal.textContent = `$${Number(rngDonateCamp.value).toLocaleString()}/mo`;
      });
      rngDonateCamp.addEventListener('change', () => {
        const amt = Number(rngDonateCamp.value);
        if (chkDonateCamp && chkDonateCamp.checked) {
          const res = this.world.setBusinessCampaignFunding('support', true, amt);
          if (!res.ok) {
            if (window.cyberAudio) window.cyberAudio.playError();
            alert(res.reason);
          }
          this.updateStreetHUD();
          this.openBusinessTabletModal(false, 'politics');
        } else {
          this.world.bmInfluence.donateCampaignMonthly = amt;
        }
      });
    }
    if (chkDonateCamp) {
      chkDonateCamp.addEventListener('change', () => {
        const amt = rngDonateCamp ? Number(rngDonateCamp.value) : (inf.donateCampaignMonthly || 10000);
        const res = this.world.setBusinessCampaignFunding('support', chkDonateCamp.checked, amt);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playClick();
          this.updateStreetHUD();
          this.openBusinessTabletModal(false, 'politics');
        } else {
          chkDonateCamp.checked = !chkDonateCamp.checked;
          if (window.cyberAudio) window.cyberAudio.playError();
          alert(res.reason);
        }
      });
    }

    // Wire up Fund Opposition (Election Years Only: $100 - Infinity/mo uncapped input)
    const chkFundOpp = document.getElementById('chk-inf-fund-opposition');
    const numFundOpp = document.getElementById('num-inf-fund-opposition');
    const btnApplyOpp = document.getElementById('btn-apply-inf-oppose');
    const applyOppFunding = (enabled, amt) => {
      const res = this.world.setBusinessCampaignFunding('oppose', enabled, amt);
      if (res.ok) {
        if (window.cyberAudio) window.cyberAudio.playClick();
        this.updateStreetHUD();
        this.openBusinessTabletModal(false, 'politics');
      } else {
        if (window.cyberAudio) window.cyberAudio.playError();
        alert(res.reason);
        this.openBusinessTabletModal(false, 'politics');
      }
    };
    if (chkFundOpp) {
      chkFundOpp.addEventListener('change', () => {
        const amt = numFundOpp ? Number(numFundOpp.value) : (inf.fundOppositionMonthly || 10000);
        applyOppFunding(chkFundOpp.checked, amt);
      });
    }
    if (btnApplyOpp && numFundOpp) {
      btnApplyOpp.addEventListener('click', () => {
        const amt = Math.max(100, Math.round(Number(numFundOpp.value) || 100));
        if (chkFundOpp && chkFundOpp.checked) {
          applyOppFunding(true, amt);
        } else {
          this.world.bmInfluence.fundOppositionMonthly = amt;
          applyOppFunding(true, amt);
        }
      });
    }
    bodyEl.querySelectorAll('button.bm-opp-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        const amt = Number(btn.getAttribute('data-opp-amt'));
        if (numFundOpp) numFundOpp.value = amt;
        if (chkFundOpp && chkFundOpp.checked) {
          applyOppFunding(true, amt);
        } else {
          this.world.bmInfluence.fundOppositionMonthly = amt;
          this.openBusinessTabletModal(false, 'politics');
        }
      });
    });

    // Wire up Run for Mayor checkbox & 6 Challenger Options (Main Tab)
    const chkTabletRun = document.getElementById('chk-tablet-run-for-mayor');
    if (chkTabletRun) {
      chkTabletRun.addEventListener('change', () => {
        if (window.cyberAudio) window.cyberAudio.playClick();
        this.world.setPlayerRunningForMayor(chkTabletRun.checked);
        this.updateStreetHUD();
        this.openBusinessTabletModal(isOddYearPrompt, 'main');
      });
    }

    bodyEl.querySelectorAll('input.bm-campaign-chk').forEach(chk => {
      chk.addEventListener('change', () => {
        const optId = chk.getAttribute('data-bm-campaign-id');
        const res = this.world.toggleBusinessCampaignOption(optId, chk.checked);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playClick();
          this.updateStreetHUD();
          this.openBusinessTabletModal(isOddYearPrompt, 'main');
        } else {
          chk.checked = !chk.checked;
          if (window.cyberAudio) window.cyberAudio.playError();
          alert(res.reason);
        }
      });
    });

    modal.classList.remove('hidden');
  }


  // Opens the Mayor's Desk Community & Commerce Terminal (4-tab bottom dock mirroring the Business Man's Executive Tablet)
  openMayorCommunityModal(forceTab = null) {
    const modal = document.getElementById('mayor-community-modal');
    const titleEl = document.getElementById('mayor-community-title');
    const subEl = document.getElementById('mayor-community-subtitle');
    const bodyEl = document.getElementById('mayor-community-body');
    if (!modal || !bodyEl) return;
    if (window.cyberAudio) window.cyberAudio.playClick();

    if (forceTab === 'main' || forceTab === 'commerce' || forceTab === 'police' || forceTab === 'pr') {
      this.mayorCommunityTab = forceTab;
    } else if (!this.mayorCommunityTab) {
      this.mayorCommunityTab = 'main';
    }
    const activeTab = this.mayorCommunityTab;

    this.world.recalculateTotals();
    if (!this.world.mayorCommunity) this.world.mayorCommunity = this.world.createDefaultMayorCommunity();
    const mc = this.world.mayorCommunity;
    const mcCfg = CONFIG.MAYOR_COMMUNITY || {};

    const mayorName = this.world.mayorName || 'Charles';
    const bmName = this.world.businessmanName || 'Vance';
    const isElectionYear = (this.world.year % 2 === 1);
    const nextElectionYear = isElectionYear ? this.world.year + 1 : this.world.year + 2;
    const bmAlign = this.world.aiBusinessmanAlignment === 'corrupt' ? 'CORRUPT' : 'MORAL';
    const bmAlignCol = this.world.aiBusinessmanAlignment === 'corrupt' ? '#c084fc' : '#4ade80';
    const bs = this.world.businessStats || {};
    const publicOpinion = this.world.stats.avgMorale ?? this.world.stats.morale ?? 85;

    if (titleEl) titleEl.textContent = `MAYOR ${mayorName.toUpperCase()}'S COMMUNITY MENU`;
    if (subEl) {
      subEl.textContent = activeTab === 'commerce'
        ? `${this.world.cityName.toUpperCase()} // COMMERCE POLICY & OVERSIGHT`
        : `${this.world.cityName.toUpperCase()} // EXECUTIVE GOVERNANCE & RETIREMENT`;
    }

    const isResigning = Boolean(this.world.mayorResignAtEndOfTerm);
    const retireRole = this.world.mayorResignRole || 'businessman';

    const mainTabHtml = `
      <div id="mayor-comm-panel-main">
        <div style="background:rgba(15,28,54,0.95);border:1.5px solid ${isResigning ? '#f43f5e' : '#38bdf8'};border-radius:8px;padding:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <span style="font-size:12px;font-weight:800;letter-spacing:0.5px;color:#7dd3fc;">🏛 END-OF-TERM RESIGNATION & RETIREMENT</span>
            <span style="font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;background:${isResigning ? 'rgba(244,63,94,0.18)' : 'rgba(74,222,128,0.18)'};color:${isResigning ? '#f43f5e' : '#4ade80'};border:1px solid ${isResigning ? '#f43f5e' : '#4ade80'};">
              ${isResigning ? 'STEPPING DOWN JAN 1, ' + nextElectionYear : 'SEEKING RE-ELECTION'}
            </span>
          </div>

          <label style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:10px;background:rgba(8,18,38,0.85);border:1px solid rgba(56,189,248,0.35);border-radius:6px;">
            <input type="checkbox" id="chk-mayor-resign-term" ${isResigning ? 'checked' : ''} style="width:18px;height:18px;accent-color:#f43f5e;cursor:pointer;" />
            <span style="font-size:13px;font-weight:700;color:#ffffff;">
              Resign at End of Term (Jan 1, ${nextElectionYear}) & Retire into Public Life
            </span>
          </label>

          <div style="margin-top:10px;padding:10px;background:rgba(8,18,38,0.75);border:1px solid rgba(56,189,248,0.25);border-radius:6px;opacity:${isResigning ? '1' : '0.5'};">
            <div style="font-size:11px;font-weight:800;color:#bae6fd;margin-bottom:8px;letter-spacing:0.5px;">
              CHOOSE YOUR POST-MAYORAL PUBLIC LIFE ROLE:
            </div>
            <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;">
              <label style="display:flex;align-items:center;gap:6px;padding:8px;background:rgba(15,28,54,0.9);border:1.5px solid ${retireRole === 'businessman' ? '#fde047' : 'rgba(56,189,248,0.3)'};border-radius:6px;cursor:${isResigning ? 'pointer' : 'not-allowed'};">
                <input type="radio" name="mayor-retire-role" value="businessman" ${retireRole === 'businessman' ? 'checked' : ''} ${!isResigning ? 'disabled' : ''} style="accent-color:#fde047;" />
                <span style="font-size:11.5px;font-weight:700;color:#fff;">💼 Business Man</span>
              </label>
              <label style="display:flex;align-items:center;gap:6px;padding:8px;background:rgba(15,28,54,0.9);border:1.5px solid ${retireRole === 'police' ? '#38bdf8' : 'rgba(56,189,248,0.3)'};border-radius:6px;cursor:${isResigning ? 'pointer' : 'not-allowed'};">
                <input type="radio" name="mayor-retire-role" value="police" ${retireRole === 'police' ? 'checked' : ''} ${!isResigning ? 'disabled' : ''} style="accent-color:#38bdf8;" />
                <span style="font-size:11.5px;font-weight:700;color:#fff;">🚓 Police Chief</span>
              </label>
              <label style="display:flex;align-items:center;gap:6px;padding:8px;background:rgba(15,28,54,0.9);border:1.5px solid ${retireRole === 'journalist' ? '#22d3ee' : 'rgba(56,189,248,0.3)'};border-radius:6px;cursor:${isResigning ? 'pointer' : 'not-allowed'};">
                <input type="radio" name="mayor-retire-role" value="journalist" ${retireRole === 'journalist' ? 'checked' : ''} ${!isResigning ? 'disabled' : ''} style="accent-color:#22d3ee;" />
                <span style="font-size:11.5px;font-weight:700;color:#fff;">📰 Journalist</span>
              </label>
            </div>
          </div>

          <div style="font-size:11px;color:#94a3b8;margin-top:8px;line-height:1.45;">
            When checked, you will step down gracefully on <strong>Jan 1, ${nextElectionYear}</strong> and transition directly into your chosen public-life role while a new AI Mayor takes over City Hall.
          </div>
        </div>
      </div>
    `;

    const auditCost = mcCfg.cityAudit?.cost ?? 2500;
    const stdCost = this.world.getMayorCommunityToggleCost('enforceStandards');
    const weedCost = this.world.getMayorCommunityToggleCost('weedOutCorruption');
    const freezeCost = this.world.getMayorCommunityToggleCost('permitFreeze');
    const fakeBizCost = this.world.getMayorCommunityToggleCost('antiBusinessFakeNews');
    const canAudit = this.world.money >= auditCost;

    const commerceTabHtml = `
      <div id="mayor-comm-panel-commerce">
        <div class="election-happiness-cols" style="margin-bottom:4px;">
          <!-- SUPPORT COMMERCE COLUMN -->
          <div class="election-col-box happy">
            <div class="election-col-header" style="color:#4ade80;">
              <span>🤝 SUPPORT COMMERCE</span>
              <span>FISCAL LEVERS</span>
            </div>

            <div class="bm-inf-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <span style="font-size:11.5px;font-weight:700;color:#fff;">Income Tax Rate</span>
                <strong id="lbl-mc-inc-tax" style="color:#00f5d4;font-size:12px;">${this.world.taxRate}%</strong>
              </div>
              <input type="range" id="rng-mc-inc-tax" min="1" max="20" value="${this.world.taxRate}" style="width:100%;accent-color:#00f5d4;cursor:pointer;margin-bottom:8px;" />

              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <span style="font-size:11.5px;font-weight:700;color:#fff;">Corporate Tax Rate</span>
                <strong id="lbl-mc-corp-tax" style="color:#fb923c;font-size:12px;">${this.world.corpTaxRate ?? 5}%</strong>
              </div>
              <input type="range" id="rng-mc-corp-tax" min="0" max="20" value="${this.world.corpTaxRate ?? 5}" style="width:100%;accent-color:#fb923c;cursor:pointer;margin-bottom:8px;" />

              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <span style="font-size:11.5px;font-weight:700;color:#fff;">Business Subsidy</span>
                <strong id="lbl-mc-biz-sub" style="color:#38bdf8;font-size:12px;">${this.world.businessSubsidy || 0}%</strong>
              </div>
              <input type="range" id="rng-mc-biz-sub" min="0" max="50" value="${this.world.businessSubsidy || 0}" style="width:100%;accent-color:#38bdf8;cursor:pointer;" />
            </div>

            <label class="campaign-option-card" style="cursor:pointer;margin-top:7px;border-color:${mc.backroomDeal ? '#a855f7' : 'rgba(56,189,248,0.3)'};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="mayor-comm-toggle" data-mc-key="backroomDeal" ${mc.backroomDeal ? 'checked' : ''} style="width:16px;height:16px;accent-color:#a855f7;cursor:pointer;" />
                <div>
                  <div style="font-size:12px;font-weight:700;color:#fff;">🟣 Backroom Deal / Kickback Pact</div>
                  <div style="font-size:10px;color:#94a3b8;">Formal 3% corp tax break for 4% monthly kickback & Ally stance</div>
                </div>
              </div>
              <div style="font-size:11px;font-weight:800;color:#c084fc;white-space:nowrap;">PACT</div>
            </label>
          </div>

          <!-- COUNTER / REGULATE COMMERCE COLUMN -->
          <div class="election-col-box unhappy">
            <div class="election-col-header" style="color:#f43f5e;">
              <span>⚖ REGULATE & COUNTER</span>
              <span>${mc.auditClearMonths > 0 ? `AUDIT: ${mc.auditClearMonths}mo` : 'OVERSIGHT'}</span>
            </div>

            <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div>
                <div style="font-size:12px;font-weight:700;color:#fff;">🔍 City Audit / Tax Compliance</div>
                <div style="font-size:10px;color:#94a3b8;">Strips hidden 3% tax breaks for 12 mo & recovers back taxes</div>
              </div>
              <button type="button" id="btn-mc-city-audit" class="cyber-btn small primary ${!canAudit ? 'unaffordable' : ''}" style="white-space:nowrap;">$${auditCost.toLocaleString()}</button>
            </div>

            <label class="campaign-option-card" style="cursor:pointer;margin-top:7px;border-color:${mc.enforceStandards ? '#4ade80' : 'rgba(56,189,248,0.3)'};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="mayor-comm-toggle" data-mc-key="enforceStandards" ${mc.enforceStandards ? 'checked' : ''} style="width:16px;height:16px;accent-color:#4ade80;cursor:pointer;" />
                <div>
                  <div style="font-size:12px;font-weight:700;color:#fff;">🟢 Enforce Environmental Standards</div>
                  <div style="font-size:10px;color:#94a3b8;">Halves morale & pollution penalties from Corrupt businesses</div>
                </div>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#fde047;white-space:nowrap;">$${stdCost.toLocaleString()}/mo</div>
            </label>

            <label class="campaign-option-card" style="cursor:pointer;margin-top:7px;border-color:${mc.weedOutCorruption ? '#4ade80' : 'rgba(56,189,248,0.3)'};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="mayor-comm-toggle" data-mc-key="weedOutCorruption" ${mc.weedOutCorruption ? 'checked' : ''} style="width:16px;height:16px;accent-color:#4ade80;cursor:pointer;" />
                <div>
                  <div style="font-size:12px;font-weight:700;color:#fff;">🟢 Weed Out Corruption (3%/mo)</div>
                  <div style="font-size:10px;color:#94a3b8;">3%/mo chance per corrupt biz to bust & fine (${mc.corruptFinesIssued || 0} busts)</div>
                </div>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#fde047;white-space:nowrap;">$${weedCost.toLocaleString()}/mo</div>
            </label>

            <label class="campaign-option-card" style="cursor:pointer;margin-top:7px;border-color:${mc.permitFreeze ? '#c084fc' : 'rgba(56,189,248,0.3)'};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="mayor-comm-toggle" data-mc-key="permitFreeze" ${mc.permitFreeze ? 'checked' : ''} style="width:16px;height:16px;accent-color:#c084fc;cursor:pointer;" />
                <div>
                  <div style="font-size:12px;font-weight:700;color:#fff;">🟣 Red Tape / Permit Freeze</div>
                  <div style="font-size:10px;color:#94a3b8;">Blocks business buys/upgrades & cuts their revenue by 15%</div>
                </div>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#fde047;white-space:nowrap;">$${freezeCost.toLocaleString()}/mo</div>
            </label>

            <label class="campaign-option-card" style="cursor:pointer;margin-top:7px;border-color:${mc.antiBusinessFakeNews ? '#c084fc' : 'rgba(56,189,248,0.3)'};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="mayor-comm-toggle" data-mc-key="antiBusinessFakeNews" ${mc.antiBusinessFakeNews ? 'checked' : ''} style="width:16px;height:16px;accent-color:#c084fc;cursor:pointer;" />
                <div>
                  <div style="font-size:12px;font-weight:700;color:#fff;">🟣 Spread Anti-Business Fake News</div>
                  <div style="font-size:10px;color:#94a3b8;">Citizens avoid their shops (-20% revenue) & News Feed stories</div>
                </div>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#fde047;white-space:nowrap;">$${fakeBizCost.toLocaleString()}/mo</div>
            </label>
          </div>
        </div>
      </div>
    `;

    bodyEl.innerHTML = `
      <div style="background:rgba(15,23,42,0.92);border:1px solid rgba(56,189,248,0.45);border-radius:8px;padding:10px 12px;margin-bottom:12px;">
        <div class="insp-row">
          <span>City Treasury:</span>
          <strong style="color:#4ade80;font-size:14px;">$${this.world.money.toLocaleString()}</strong>
        </div>
        <div class="insp-row">
          <span>Public Opinion & Population:</span>
          <span><strong style="color:#e879f9;">${publicOpinion}%</strong> • <strong>${this.world.population.toLocaleString()} Citizens</strong></span>
        </div>
        <div class="insp-row">
          <span>Active Business Tycoon:</span>
          <strong style="color:${bmAlignCol};">Executive ${bmName} (${bmAlign}) • ${bs.ownedCount || 0} Properties</strong>
        </div>
      </div>

      ${(() => {
        if (activeTab === 'commerce') return commerceTabHtml;
        if (activeTab === 'police') {
          const pi = this.world.policeInfluence || {};
          const chiefName = this.world.policeChiefName || 'Mercer';
          const chiefCorrupt = this.world.aiPoliceAlignment === 'corrupt';
          const chiefCol = chiefCorrupt ? '#c084fc' : '#4ade80';
          const grade = this.world.stats?.crimeGrade || 'B';
          const crimeVoteMod = grade === 'S' ? '+3%' : (grade === 'A' ? '+1%' : (grade === 'B' ? '0%' : (grade === 'C' ? '-4%' : (grade === 'D' ? '-8%' : '-14%'))));
          const ncCfg = CONFIG.POLICE_INFLUENCE?.mayorNoConfidence || { cityCost: 6000, baseSuccessChance: 0.30 };
          const crimeBonus = grade === 'F' ? 0.45 : (grade === 'D' ? 0.30 : (grade === 'C' ? 0.15 : 0));
          const passPct = Math.round(Math.min(0.90, (ncCfg.baseSuccessChance ?? 0.30) + crimeBonus + (chiefCorrupt ? 0.20 : 0)) * 100);
          const ncCd = pi.mayorNoConfidenceCooldownMonths || 0;
          const canNC = ncCd <= 0 && this.world.money >= (ncCfg.cityCost ?? 6000);
          const hasLobbyReq = Boolean(pi.aiPendingStationLobbyRequest);
          const canApproveSt = this.world.money >= 1200;
          return `
            <div id="mayor-comm-panel-police">
              <div style="background:rgba(15,28,54,0.92);border:1px solid rgba(56,189,248,0.4);border-radius:8px;padding:10px 12px;margin-bottom:10px;">
                <div class="insp-row">
                  <span>Active AI Police Chief:</span>
                  <strong style="color:${chiefCol};">Chief ${chiefName} (${chiefCorrupt ? '🟣 CORRUPT' : '🟢 MORAL'}) • ${(this.world.aiPoliceStance || 'watchdog').toUpperCase()}</strong>
                </div>
                <div class="insp-row">
                  <span>City Crime &amp; Public Order:</span>
                  <span>Crime <strong>${this.world.stats?.avgCrime || 0}% (Grade ${grade})</strong> • Poor crime control hurts your re-election standing</span>
                </div>
                <div class="insp-row">
                  <span>Chief Live Activity:</span>
                  <strong style="color:#38bdf8;">${this.world.aiPoliceActivity || 'Dispatching Patrols'}${this.world.aiPoliceRunningForMayor ? ' (🗳 RUNNING AGAINST YOU!)' : ''}</strong>
                </div>
                ${(pi.mayorBadPressMonths || 0) > 0 ? `<div class="insp-row"><span style="color:#f87171;">Precinct Bad Press Active:</span><strong style="color:#f87171;">Election Standing Damaged (${pi.mayorBadPressMonths} mo)</strong></div>` : ''}
                ${pi.mayorIneligibleNextElection ? `<div class="insp-row"><span style="color:#f43f5e;">⚖ IMPEACHMENT HEARING RULING:</span><strong style="color:#f43f5e;">DEEMED INELIGIBLE TO RUN NEXT ELECTION!</strong></div>` : ''}
                ${(pi.corruptionCrimeSurgeMonths || 0) > 0 ? `<div class="insp-row"><span style="color:#fb923c;">🚨 Unrest Active:</span><strong style="color:#fb923c;">Corruption Rumors Emboldening Street Crime (${pi.corruptionCrimeSurgeMonths} mo)</strong></div>` : ''}
              </div>

              ${hasLobbyReq ? `
                <div class="bm-inf-card" style="border-color:#fde047;background:rgba(30,24,10,0.88);display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                  <div>
                    <div style="font-size:12px;font-weight:800;color:#fde047;">🚓 PENDING STATION LOBBY REQUEST FROM CHIEF ${chiefName.toUpperCase()}</div>
                    <div style="font-size:10.5px;color:#fef08a;">Chief ${chiefName} petitioned City Hall for a new 2x2 Police Station to strengthen citywide patrols.</div>
                  </div>
                  <div style="display:flex;gap:6px;white-space:nowrap;">
                    <button type="button" id="btn-mayor-approve-station" class="cyber-btn small primary ${!canApproveSt ? 'unaffordable' : ''}">Approve ($1,200)</button>
                    <button type="button" id="btn-mayor-deny-station" class="cyber-btn small">Deny</button>
                  </div>
                </div>
              ` : ''}

              <div class="bm-inf-card" style="border-color:rgba(244,63,94,0.55);display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:0;">
                <div>
                  <div style="font-size:12.5px;font-weight:800;color:#fda4af;">⚖ Call City Council No-Confidence Vote Against Chief ${chiefName}</div>
                  <div style="font-size:10.5px;color:#cbd5e1;">
                    Attempt to vote Chief ${chiefName} out of office and appoint a new Police Chief. More likely to pass when crime is high or the Chief is Corrupt.
                    ${ncCd > 0 ? `<span style="color:#f87171;"> • Cooldown: ${ncCd} mo</span>` : ''}
                  </div>
                </div>
                <button type="button" id="btn-mayor-no-confidence-chief" class="cyber-btn small danger ${!canNC ? 'unaffordable' : ''}" style="white-space:nowrap;">
                  ${ncCd > 0 ? `Cooldown (${ncCd}m)` : `$${(ncCfg.cityCost ?? 6000).toLocaleString()}`}
                </button>
              </div>
            </div>
          `;
        }
        if (activeTab === 'pr') {
          const jName = this.world.journalistName || 'Sloane';
          const jCorrupt = this.world.aiJournalistAlignment === 'corrupt';
          return `
            <div id="mayor-comm-panel-pr">
              <div style="background:rgba(15,28,54,0.92);border:1px solid rgba(56,189,248,0.4);border-radius:8px;padding:10px 12px;margin-bottom:10px;">
                <div class="insp-row"><span>Active AI Journalist:</span><strong style="color:${jCorrupt ? '#c084fc' : '#22d3ee'};">Reporter ${jName} (${jCorrupt ? '🟣 CORRUPT' : '🟢 MORAL'})</strong></div>
                <div class="insp-row"><span>Current Coverage:</span><strong style="color:#cbd5e1;">${this.world.aiJournalistActivity || 'Hunting Street Scoops'}</strong></div>
              </div>
              <div class="election-happiness-cols" style="margin-bottom:4px;">
                <div class="election-col-box happy">
                  <div class="election-col-header" style="color:#4ade80;"><span>🟢 TRANSPARENT PRESS</span><span>MORAL</span></div>
                  <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;">
                    <div><div style="font-size:12px;font-weight:700;color:#fff;">📰 Hold City Hall Press Conference</div><div style="font-size:10px;color:#94a3b8;">Addresses public concerns directly, clearing negative press and lifting election standing.</div></div>
                    <button type="button" id="btn-mayor-pr-conf" class="cyber-btn small primary ${this.world.money < 4000 ? 'unaffordable' : ''}" style="white-space:nowrap;">$4,000</button>
                  </div>
                </div>
                <div class="election-col-box corrupt">
                  <div class="election-col-header" style="color:#c084fc;"><span>🟣 BACKROOM SPIN</span><span>CORRUPT</span></div>
                  <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;border-color:rgba(168,85,247,0.45);">
                    <div><div style="font-size:12px;font-weight:700;color:#fff;">🟣 Pay Off Newsroom for Puff Pieces</div><div style="font-size:10px;color:#94a3b8;">Buys glowing pro-Mayor spin from a Corrupt Newsroom. Risky if the Editor is Moral.</div></div>
                    <button type="button" id="btn-mayor-pr-payoff" class="cyber-btn small corrupt-purple ${this.world.money < 12000 ? 'unaffordable' : ''}" style="white-space:nowrap;">$12,000</button>
                  </div>
                </div>
              </div>
            </div>
          `;
        }
        return mainTabHtml;
      })()}

      <!-- BOTTOM 4-MENU DOCK (MAIN + COMMERCE + PUBLIC SAFETY + PUBLIC RELATIONS) -->
      <div class="tablet-influence-dock">
        <div class="tablet-influence-tabs" style="justify-content:space-between;width:100%;">
          <button type="button" class="cat-btn ${activeTab === 'main' ? 'active' : ''}" data-mc-tab="main" style="--cat-color:#fde047;flex:1;justify-content:center;">
            <span class="cat-icon">🏛</span>
            <span class="cat-label">MAIN</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'commerce' ? 'active' : ''}" data-mc-tab="commerce" style="--cat-color:#38bdf8;flex:1;justify-content:center;">
            <span class="cat-icon">💼</span>
            <span class="cat-label">COMMERCE</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'police' ? 'active' : ''}" data-mc-tab="police" style="--cat-color:#f43f5e;flex:1;justify-content:center;">
            <span class="cat-icon">🚓</span>
            <span class="cat-label">PUBLIC SAFETY</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'pr' ? 'active' : ''}" data-mc-tab="pr" style="--cat-color:#22d3ee;flex:1;justify-content:center;">
            <span class="cat-icon">📰</span>
            <span class="cat-label">PUBLIC RELATIONS</span>
          </button>
        </div>
      </div>
    `;

    // Wire up Bottom Tab Switching
    bodyEl.querySelectorAll('button[data-mc-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextTab = btn.getAttribute('data-mc-tab');
        if (nextTab === this.mayorCommunityTab) return;
        this.openMayorCommunityModal(nextTab);
      });
    });

    // Wire up PUBLIC RELATIONS Tab buttons
    document.getElementById('btn-mayor-pr-conf')?.addEventListener('click', () => {
      const res = this.world.mayorMediaAction('press_conference');
      if (res.ok) { if (window.cyberAudio) window.cyberAudio.playUpgrade(); this.updateStreetHUD(); this.openMayorCommunityModal('pr'); }
      else { if (window.cyberAudio) window.cyberAudio.playError(); alert(res.reason); }
    });
    document.getElementById('btn-mayor-pr-payoff')?.addEventListener('click', () => {
      const res = this.world.mayorMediaAction('pay_puff_pieces');
      if (res.ok) { if (window.cyberAudio) window.cyberAudio.playUpgrade(); this.updateStreetHUD(); this.openMayorCommunityModal('pr'); }
      else { if (window.cyberAudio) window.cyberAudio.playError(); alert(res.reason); this.openMayorCommunityModal('pr'); }
    });

    // Wire up PUBLIC SAFETY Tab buttons (No-Confidence Vote & Station Lobby Response)
    document.getElementById('btn-mayor-no-confidence-chief')?.addEventListener('click', () => {
      const res = this.world.callMayorNoConfidenceOnChief(false);
      if (res.ok) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        this.updateStreetHUD();
        this.openMayorCommunityModal('police');
      } else {
        if (window.cyberAudio) window.cyberAudio.playError();
        alert(res.reason);
      }
    });
    document.getElementById('btn-mayor-approve-station')?.addEventListener('click', () => {
      if (this.world.money < 1200) {
        if (window.cyberAudio) window.cyberAudio.playError();
        alert('Insufficient City Funds ($1,200 required).');
        return;
      }
      this.world.money -= 1200;
      if (this.world.policeInfluence) this.world.policeInfluence.aiPendingStationLobbyRequest = false;
      const pos = this.world.buildLobbiedPoliceStation();
      if (window.cyberAudio) window.cyberAudio.playUpgrade();
      this.world.addAlert(`🚓 STATION APPROVED: Built a new 2x2 Police Station${pos ? ` at ${this.world.formatSquare(pos.x, pos.y)}` : ''} for Chief ${this.world.policeChiefName}!`, 'combo', pos || null);
      this.updateStreetHUD();
      this.openMayorCommunityModal('police');
    });
    document.getElementById('btn-mayor-deny-station')?.addEventListener('click', () => {
      if (this.world.policeInfluence) this.world.policeInfluence.aiPendingStationLobbyRequest = false;
      if (window.cyberAudio) window.cyberAudio.playClick();
      this.world.addAlert(`📋 STATION REQUEST DENIED: Chief ${this.world.policeChiefName}'s expansion petition was declined.`, 'info');
      this.openMayorCommunityModal('police');
    });

    // Wire up Resign at End of Term checkbox & Role Radio
    const chkResign = document.getElementById('chk-mayor-resign-term');
    if (chkResign) {
      chkResign.addEventListener('change', () => {
        if (window.cyberAudio) window.cyberAudio.playClick();
        this.world.mayorResignAtEndOfTerm = chkResign.checked;
        this.openMayorCommunityModal('main');
      });
    }
    bodyEl.querySelectorAll('input[name="mayor-retire-role"]').forEach(rad => {
      rad.addEventListener('change', () => {
        if (rad.checked) {
          this.world.mayorResignRole = rad.value;
          this.openMayorCommunityModal('main');
        }
      });
    });

    // Wire up Commerce Tax & Subsidy sliders
    const rngInc = document.getElementById('rng-mc-inc-tax');
    const lblInc = document.getElementById('lbl-mc-inc-tax');
    if (rngInc && lblInc) {
      rngInc.addEventListener('input', () => {
        this.world.taxRate = Number(rngInc.value);
        lblInc.textContent = `${this.world.taxRate}%`;
        this.world.recalculateAll();
        this.updateStreetHUD();
      });
    }
    const rngCorp = document.getElementById('rng-mc-corp-tax');
    const lblCorp = document.getElementById('lbl-mc-corp-tax');
    if (rngCorp && lblCorp) {
      rngCorp.addEventListener('input', () => {
        this.world.corpTaxRate = Number(rngCorp.value);
        lblCorp.textContent = `${this.world.corpTaxRate}%`;
        this.world.recalculateAll();
        this.updateStreetHUD();
      });
    }
    const rngSub = document.getElementById('rng-mc-biz-sub');
    const lblSub = document.getElementById('lbl-mc-biz-sub');
    if (rngSub && lblSub) {
      rngSub.addEventListener('input', () => {
        this.world.businessSubsidy = Number(rngSub.value);
        lblSub.textContent = `${this.world.businessSubsidy}%`;
        this.world.recalculateAll();
        this.updateStreetHUD();
      });
    }

    // Wire up City Audit button
    document.getElementById('btn-mc-city-audit')?.addEventListener('click', () => {
      const res = this.world.runMayorCityAudit();
      if (res.ok) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        this.updateStreetHUD();
        this.openMayorCommunityModal('commerce');
      } else {
        if (window.cyberAudio) window.cyberAudio.playError();
        alert(res.reason);
      }
    });

    // Wire up Mayor Community toggles
    bodyEl.querySelectorAll('input.mayor-comm-toggle').forEach(chk => {
      chk.addEventListener('change', () => {
        const key = chk.getAttribute('data-mc-key');
        const res = this.world.setMayorCommunityToggle(key, chk.checked);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playClick();
          this.updateStreetHUD();
          this.openMayorCommunityModal('commerce');
        } else {
          chk.checked = !chk.checked;
          if (window.cyberAudio) window.cyberAudio.playError();
          alert(res.reason);
        }
      });
    });

    modal.classList.remove('hidden');
  }


  // Opens the Police HQ Chief's Desk 4-Tab Intermediary Command & Inter-Role Influence Window
  // Tabs: MAIN (Run for Mayor & Precinct Status) | MAYOR | BUSINESS MAN | JOURNALIST (SOON)
  openPoliceHQCommandModal(forcedTab = null, isOddYearPrompt = false) {
    const modal = document.getElementById('police-hq-command-modal');
    const titleEl = document.getElementById('police-hq-command-title');
    const subEl = document.getElementById('police-hq-command-subtitle');
    const bodyEl = document.getElementById('police-hq-command-body');
    if (!modal || !bodyEl) return;
    if (window.cyberAudio) window.cyberAudio.playClick();

    if (forcedTab && ['main', 'mayor', 'businessman', 'journalist'].includes(forcedTab)) {
      this.policeDeskTab = forcedTab;
    } else if (!['main', 'mayor', 'businessman', 'journalist'].includes(this.policeDeskTab)) {
      this.policeDeskTab = 'main';
    }
    const activeTab = this.policeDeskTab;

    this.world.recalculateTotals();
    if (!this.world.policeInfluence) this.world.policeInfluence = this.world.createDefaultPoliceInfluence();
    const pi = this.world.policeInfluence;
    const piCfg = CONFIG.POLICE_INFLUENCE || {};
    const staff = this.world.getPoliceStaffSummary();
    const bs = this.world.businessStats || {};

    const chiefName = this.world.policeChiefName || 'Mercer';
    const mayorName = this.world.mayorName || 'Charles';
    const bmName = this.world.businessmanName || 'Vance';
    const chiefAlign = this.world.getPoliceAlignment();
    const mayorAlign = this.world.aiMayorAlignment === 'corrupt' ? 'corrupt' : 'good';
    const bmAlign = this.world.aiBusinessmanAlignment === 'corrupt' ? 'corrupt' : 'good';
    const sameAlignAsMayor = chiefAlign === mayorAlign;
    const lobbyChancePct = Math.round(this.world.getPoliceLobbyStationChance() * 100);
    const isElectionYear = (this.world.year % 2 === 1);
    const isRunning = Boolean(this.world.playerRunningForMayor);
    const nextElectionYear = (this.world.year % 2 === 0) ? this.world.year + 2 : this.world.year + 1;

    if (titleEl) {
      titleEl.textContent = isOddYearPrompt
        ? `🗳 ELECTION YEAR ${this.world.year} — CHIEF ${chiefName.toUpperCase()} FOR MAYOR`
        : `CHIEF ${chiefName.toUpperCase()}'S COMMAND TERMINAL`;
    }
    if (subEl) {
      subEl.textContent = `CLEAN ACTIONS USE ★ CREDIBILITY ONLY • CORRUPT ACTIONS USE $ PERSONAL FUNDS ONLY`;
    }

    const oddYearBanner = isOddYearPrompt
      ? `<div style="background:rgba(30,24,10,0.92);border:1.5px solid #fde047;border-radius:7px;padding:10px 12px;margin-bottom:10px;font-size:12px;color:#fef08a;line-height:1.45;">
          <strong>🗳 ELECTION YEAR ${this.world.year} HAS BEGUN!</strong> You are running against AI Mayor ${mayorName}. Select Moral (★ Credibility) or Corrupt ($ Personal Funds) campaign options below, then close the terminal to resume!
        </div>`
      : '';

    // TAB 1: MAIN (Precinct Standing + Run for Mayor + Election-Year Single-Currency Campaign)
    let campaignSectionHtml = '';
    if (isRunning) {
      if (isElectionYear) {
        const opts = this.world.getPoliceCampaignOptions();
        const activeCat = this.world.getActivePoliceCampaignCategory();
        const renderOpt = (opt) => {
          const isChecked = Boolean(this.world.policeActiveCampaignOptions?.[opt.id]);
          const isLocked = Boolean(activeCat && activeCat !== opt.category);
          const isMoral = opt.category === 'moral';
          const borderCol = isChecked ? (isMoral ? '#4ade80' : '#a855f7') : 'rgba(56,189,248,0.3)';
          const costTxt = opt.currency === 'credibility' ? `${opt.cost} ★/mo` : `$${opt.cost.toLocaleString()}/mo`;
          return `
            <label class="campaign-option-card" style="cursor:${isLocked ? 'not-allowed' : 'pointer'};opacity:${isLocked ? '0.45' : '1'};border-color:${borderCol};">
              <div style="display:flex;align-items:center;gap:8px;flex:1;">
                <input type="checkbox" class="police-campaign-chk" data-pol-camp-id="${opt.id}" ${isChecked ? 'checked' : ''} ${isLocked ? 'disabled' : ''} style="width:16px;height:16px;accent-color:${isMoral ? '#4ade80' : '#a855f7'};cursor:${isLocked ? 'not-allowed' : 'pointer'};" />
                <span style="font-size:12px;font-weight:700;color:#fff;">${opt.name}</span>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:${isMoral ? '#38bdf8' : '#c084fc'};white-space:nowrap;">${costTxt}</div>
            </label>
          `;
        };
        const moralHtml = opts.filter(o => o.category === 'moral').map(renderOpt).join('');
        const corruptHtml = opts.filter(o => o.category === 'corrupt').map(renderOpt).join('');
        campaignSectionHtml = `
          <div class="election-campaign-section" style="margin-top:10px;">
            <div style="font-size:11.5px;font-weight:800;color:#fde047;margin-bottom:8px;">
              🗳 CHALLENGER CAMPAIGN OPTIONS (ELECTION YEAR ${this.world.year}) — MORAL (★) &amp; CORRUPT ($) ARE MUTUALLY EXCLUSIVE
            </div>
            <div class="election-happiness-cols" style="margin-bottom:0;">
              <div class="election-col-box happy">
                <div class="election-col-header" style="color:#4ade80;"><span>🟢 MORAL (★ CREDIBILITY ONLY)</span><span>${activeCat === 'corrupt' ? '🔒 LOCKED' : 'MONTHLY'}</span></div>
                <div class="campaign-options-list">${moralHtml}</div>
              </div>
              <div class="election-col-box corrupt">
                <div class="election-col-header" style="color:#c084fc;"><span>🟣 CORRUPT ($ FUNDS ONLY)</span><span>${activeCat === 'moral' ? '🔒 LOCKED' : 'MONTHLY'}</span></div>
                <div class="campaign-options-list">${corruptHtml}</div>
              </div>
            </div>
          </div>
        `;
      } else {
        campaignSectionHtml = `
          <div style="margin-top:10px;padding:10px 12px;background:rgba(15,23,42,0.85);border:1px solid #38bdf8;border-radius:6px;font-size:11.5px;color:#bae6fd;">
            ✓ You are registered to run for Mayor in the <strong>Jan 1, ${nextElectionYear}</strong> election! Campaign spending unlocks on <strong>Jan 1, ${nextElectionYear - 1}</strong> (odd election year).
          </div>
        `;
      }
    }

    const oversightBannerHtml = pi.oversightHearingPending
      ? `<div style="background:rgba(60,12,24,0.92);border:1.5px solid #f43f5e;border-radius:7px;padding:10px 12px;margin-bottom:10px;">
          <div style="font-size:12px;font-weight:800;color:#fda4af;margin-bottom:5px;">⚖ CITY COUNCIL NO-CONFIDENCE HEARING PENDING!</div>
          <div style="font-size:11px;color:#fecdd3;margin-bottom:8px;">Mayor ${mayorName} moved to censure Chief ${chiefName} over city crime! Defend your record with Credibility, quietly bribe councilors, or accept 6-month censure (-1 officer cap &amp; -10% vote).</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="btn-pi-oversight-defend" class="cyber-btn small primary ${(this.world.policeCredibility || 0) < 200 ? 'unaffordable' : ''}">Defend (200 ★)</button>
            <button type="button" id="btn-pi-oversight-bribe" class="cyber-btn small corrupt-purple ${(this.world.policeMoney || 0) < 15000 ? 'unaffordable' : ''}">Bribe Council ($15,000 • 20% Leak)</button>
            <button type="button" id="btn-pi-oversight-accept" class="cyber-btn small danger">Accept Censure</button>
          </div>
        </div>`
      : '';

    const upgs = CONFIG.POLICE_UPGRADES || {};
    const curUpgs = this.world.policeUpgrades || {};
    const upgradeCardsHtml = Object.values(upgs).map(u => {
      const owned = Boolean(curUpgs[u.id]);
      const canCred = (this.world.policeCredibility || 0) >= u.credCost;
      const canCash = (this.world.policeMoney || 0) >= u.cashCost;
      return `
        <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;border-color:${owned ? '#4ade80' : 'rgba(56,189,248,0.35)'};">
          <div>
            <div style="font-size:11.5px;font-weight:800;color:${owned ? '#4ade80' : '#fff'};">${owned ? '✓ ' : '⚙ '}${u.name}</div>
            <div style="font-size:10px;color:#94a3b8;">${u.desc}</div>
          </div>
          ${owned
            ? `<span style="font-size:10.5px;font-weight:800;color:#4ade80;white-space:nowrap;">INSTALLED</span>`
            : `<div style="display:flex;gap:5px;white-space:nowrap;">
                 <button type="button" class="cyber-btn small primary btn-pi-upgrade ${!canCred ? 'unaffordable' : ''}" data-upg-id="${u.id}" data-upg-cur="credibility">${u.credCost} ★</button>
                 <button type="button" class="cyber-btn small corrupt-purple btn-pi-upgrade ${!canCash ? 'unaffordable' : ''}" data-upg-id="${u.id}" data-upg-cur="funds">$${(u.cashCost / 1000).toFixed(0)}k</button>
               </div>`}
        </div>
      `;
    }).join('');

    const mainTabHtml = `
      ${oversightBannerHtml}
      <div style="background:rgba(15,28,54,0.9);border:1px solid rgba(56,189,248,0.4);border-radius:8px;padding:12px;">
        <div class="insp-row"><span>Precinct Stations &amp; Staff:</span> <strong style="color:#38bdf8;">${staff.onlineStations}/${staff.totalStations} Stations • ${staff.availableStaff}/${staff.totalStaff} Ready Officers${(pi.oversightPenaltyMonths || 0) > 0 ? ` <span style="color:#f87171;">(-1 Censure ${pi.oversightPenaltyMonths}m)</span>` : ''}</strong></div>
        <div class="insp-row"><span>City Crime / Control Grade:</span> <strong style="color:#4ade80;">${this.world.stats.avgCrime || 0}% • Grade ${this.world.stats.crimeGrade || 'B'} (${this.world.stats.patrolCoveragePct || 0}% Patrol Cov.)</strong></div>
        <div class="insp-row"><span>Impeachment Rulings / Business Shutdowns:</span> <strong>${pi.mayorImpeachments || 0} Barred/Impeached • ${pi.bizShutdownsCount || 0} Businesses Shut Down</strong></div>
        ${(pi.corruptionCrimeSurgeMonths || 0) > 0 ? `<div class="insp-row"><span style="color:#fb923c;">🚨 Corruption Crime Surge:</span> <strong style="color:#fb923c;">+20% Citywide Crime (${pi.corruptionCrimeSurgeMonths} mo left)</strong></div>` : ''}

        <div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(56,189,248,0.25);">
          <div style="font-size:11px;font-weight:800;color:#7dd3fc;margin-bottom:6px;letter-spacing:0.5px;">⚙ PRECINCT UPGRADES (BUY EXCLUSIVELY WITH ★ CREDIBILITY OR $ FUNDS)</div>
          ${upgradeCardsHtml}
        </div>

        <div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(56,189,248,0.25);">
          <label class="campaign-option-card" style="cursor:pointer;border-color:${isRunning ? '#fde047' : 'rgba(56,189,248,0.35)'};">
            <div style="display:flex;align-items:center;gap:10px;flex:1;">
              <input type="checkbox" id="chk-police-run-mayor" ${isRunning ? 'checked' : ''} style="width:18px;height:18px;accent-color:#fde047;cursor:pointer;" />
              <div>
                <div style="font-size:13px;font-weight:800;color:#fde047;">🗳 RUN FOR MAYOR (JAN 1, ${nextElectionYear})</div>
                <div style="font-size:10.5px;color:#cbd5e1;">Challenge AI Mayor ${mayorName} in the next municipal election using ★ Credibility (Moral) or $ Personal Funds (Corrupt). If Mayor loses, you take City Hall!</div>
              </div>
            </div>
            <strong style="color:${isRunning ? '#4ade80' : '#94a3b8'};font-size:11px;">${isRunning ? 'CANDIDATE ✓' : 'OFF'}</strong>
          </label>
          ${campaignSectionHtml}
        </div>
      </div>
    `;

    // TAB 2: AFFECTING THE MAYOR (Clean = Credibility ONLY vs Corrupt = Personal Funds ONLY)
    const mayorCd = pi.mayorActionCooldownMonths || 0;
    const lobbyStreak = pi.lobbyFailStreak || 0;
    const canEndorse = (this.world.policeCredibility || 0) >= (piCfg.endorseMayor?.credMonthly ?? 120);
    const canLobbyCred = (this.world.policeCredibility || 0) >= (piCfg.lobbyStationCred?.credCost ?? 1000);
    const canInvMayor = mayorCd <= 0 && (this.world.policeCredibility || 0) >= (piCfg.investigateMayor?.credCost ?? 250);
    const canLobbyFunds = (this.world.policeMoney || 0) >= (piCfg.lobbyStationFunds?.cashCost ?? 50000);
    const canPlantMayor = mayorCd <= 0 && (this.world.policeMoney || 0) >= (piCfg.plantEvidenceMayor?.cashCost ?? 15000);

    const mayorTabHtml = `
      <div class="election-happiness-cols" style="margin-bottom:4px;">
        <!-- MORAL / CREDIBILITY ONLY COLUMN -->
        <div class="election-col-box happy">
          <div class="election-col-header" style="color:#4ade80;">
            <span>🟢 MORAL (★ CREDIBILITY ONLY)</span>
            <span>${pi.mayorIneligibleNextElection ? '⚖ BARRED NEXT VOTE' : 'MORAL PATH'}</span>
          </div>

          <label class="campaign-option-card" style="cursor:pointer;margin-bottom:7px;border-color:${pi.endorseMayor ? '#4ade80' : 'rgba(56,189,248,0.3)'};">
            <div style="display:flex;align-items:center;gap:8px;flex:1;">
              <input type="checkbox" class="police-inf-toggle" data-pi-key="endorseMayor" ${pi.endorseMayor ? 'checked' : ''} style="width:16px;height:16px;accent-color:#4ade80;cursor:pointer;" />
              <div>
                <div style="font-size:12px;font-weight:700;color:#fff;">🤝 Public Safety Endorsement</div>
                <div style="font-size:10px;color:#94a3b8;">Publicly backs Mayor ${mayorName}, strengthening City Hall cooperation and precinct funding.</div>
              </div>
            </div>
            <div style="font-size:11px;font-weight:800;color:#38bdf8;white-space:nowrap;">${(piCfg.endorseMayor?.credMonthly ?? 120)} ★/mo</div>
          </label>

          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div>
              <div style="font-size:12px;font-weight:700;color:#fff;">🚓 Lobby for New Police Station</div>
              <div style="font-size:10px;color:#94a3b8;">
                Petitions City Hall to authorize a new 2x2 Police Station (+6 officers). Stronger odds when aligned with the Mayor.
              </div>
            </div>
            <button type="button" id="btn-pi-lobby-cred" class="cyber-btn small primary ${!canLobbyCred ? 'unaffordable' : ''}" style="white-space:nowrap;">1,000 ★</button>
          </div>

          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;">
            <div>
              <div style="font-size:12px;font-weight:700;color:#fff;">🔍 Investigate Mayor ${mayorName}</div>
              <div style="font-size:10px;color:#94a3b8;">Launches a formal City Hall probe, generating severe bad press and an impeachment eligibility hearing. ${mayorCd > 0 ? `<span style="color:#f87171;">• CD: ${mayorCd}m</span>` : ''}</div>
            </div>
            <button type="button" id="btn-pi-inv-mayor" class="cyber-btn small primary ${!canInvMayor ? 'unaffordable' : ''}" style="white-space:nowrap;">${mayorCd > 0 ? `CD ${mayorCd}m` : '250 ★'}</button>
          </div>
        </div>

        <!-- CORRUPT / PERSONAL FUNDS ONLY COLUMN -->
        <div class="election-col-box corrupt">
          <div class="election-col-header" style="color:#c084fc;">
            <span>🟣 CORRUPT ($ FUNDS ONLY)</span>
            <span>SLUSH PATH</span>
          </div>

          <label class="campaign-option-card" style="cursor:pointer;margin-bottom:7px;border-color:${pi.buryCityHallTips ? '#a855f7' : 'rgba(56,189,248,0.3)'};">
            <div style="display:flex;align-items:center;gap:8px;flex:1;">
              <input type="checkbox" class="police-inf-toggle" data-pi-key="buryCityHallTips" ${pi.buryCityHallTips ? 'checked' : ''} style="width:16px;height:16px;accent-color:#a855f7;cursor:pointer;" />
              <div>
                <div style="font-size:12px;font-weight:700;color:#fff;">🟣 Bury City Hall Tips</div>
                <div style="font-size:10px;color:#94a3b8;">Protect City Hall quietly in exchange for monthly hush money.</div>
              </div>
            </div>
            <div style="font-size:11px;font-weight:800;color:#4ade80;white-space:nowrap;">+$2,500/mo</div>
          </label>

          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-color:rgba(168,85,247,0.45);">
            <div>
              <div style="font-size:12px;font-weight:700;color:#fff;">🟣 Backroom Station Deal</div>
              <div style="font-size:10px;color:#94a3b8;">
                Quietly lobbies City Hall to build a new 2x2 Police Station (+6 officers). Stronger odds when aligned with the Mayor.
              </div>
            </div>
            <button type="button" id="btn-pi-lobby-funds" class="cyber-btn small corrupt-purple ${!canLobbyFunds ? 'unaffordable' : ''}" style="white-space:nowrap;">$50,000</button>
          </div>

          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;border-color:rgba(168,85,247,0.45);">
            <div>
              <div style="font-size:12px;font-weight:700;color:#fff;">🟣 Plant Evidence on Mayor ${mayorName}</div>
              <div style="font-size:10px;color:#94a3b8;">Fabricates incriminating City Hall files to spark bad press and an impeachment hearing. Carries leak risk. ${mayorCd > 0 ? `<span style="color:#f87171;">• CD: ${mayorCd}m</span>` : ''}</div>
            </div>
            <button type="button" id="btn-pi-plant-mayor" class="cyber-btn small corrupt-purple ${!canPlantMayor ? 'unaffordable' : ''}" style="white-space:nowrap;">${mayorCd > 0 ? `CD ${mayorCd}m` : '$15,000'}</button>
          </div>
        </div>
      </div>
    `;

    // TAB 3: AFFECTING THE BUSINESS MAN (Moral = Credibility ONLY vs Corrupt = Personal Funds ONLY)
    const bizCd = pi.bizActionCooldownMonths || 0;
    const canInvBiz = bizCd <= 0 && (this.world.policeCredibility || 0) >= (piCfg.investigateBusiness?.credCost ?? 180);
    const canPlantBiz = bizCd <= 0 && (this.world.policeMoney || 0) >= (piCfg.plantEvidenceBusiness?.cashCost ?? 12000);
    const bizPenaltyBadge = (pi.bizProfitPenaltyMonths || 0) > 0
      ? `<span style="color:#f87171;">CRACKDOWN ACTIVE (${pi.bizProfitPenaltyMonths}mo)</span>`
      : `<span>${bs.ownedCount || 0} OWNED (${bs.corruptCount || 0} CORRUPT)</span>`;

    const bizTabHtml = `
      <div class="election-happiness-cols" style="margin-bottom:4px;">
        <!-- MORAL / CREDIBILITY ONLY COLUMN -->
        <div class="election-col-box happy">
          <div class="election-col-header" style="color:#4ade80;">
            <span>🟢 MORAL (★ CREDIBILITY ONLY)</span>
            ${bizPenaltyBadge}
          </div>

          <label class="campaign-option-card" style="cursor:pointer;margin-bottom:7px;border-color:${pi.commercialEscorts ? '#4ade80' : 'rgba(56,189,248,0.3)'};">
            <div style="display:flex;align-items:center;gap:8px;flex:1;">
              <input type="checkbox" class="police-inf-toggle" data-pi-key="commercialEscorts" ${pi.commercialEscorts ? 'checked' : ''} style="width:16px;height:16px;accent-color:#4ade80;cursor:pointer;" />
              <div>
                <div style="font-size:12px;font-weight:700;color:#fff;">🛡 Commercial Security Escorts</div>
                <div style="font-size:10px;color:#94a3b8;">Supports Executive ${bmName}'s commercial districts and bolsters precinct patrols.</div>
              </div>
            </div>
            <div style="font-size:11px;font-weight:800;color:#38bdf8;white-space:nowrap;">${(piCfg.commercialEscorts?.credMonthly ?? 80)} ★/mo</div>
          </label>

          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;">
            <div>
              <div style="font-size:12px;font-weight:700;color:#fff;">🔍 Investigate ${bmName}'s Businesses</div>
              <div style="font-size:10px;color:#94a3b8;">Audits Corrupt properties, hurting profits, levying fines, and risking license revocations. ${bizCd > 0 ? `<span style="color:#f87171;">• CD: ${bizCd}m</span>` : ''}</div>
            </div>
            <button type="button" id="btn-pi-inv-biz" class="cyber-btn small primary ${!canInvBiz ? 'unaffordable' : ''}" style="white-space:nowrap;">${bizCd > 0 ? `CD ${bizCd}m` : '180 ★'}</button>
          </div>
        </div>

        <!-- CORRUPT / PERSONAL FUNDS ONLY COLUMN -->
        <div class="election-col-box corrupt">
          <div class="election-col-header" style="color:#c084fc;">
            <span>🟣 CORRUPT ($ FUNDS ONLY)</span>
            <span>SLUSH PATH</span>
          </div>

          <label class="campaign-option-card" style="cursor:pointer;margin-bottom:7px;border-color:${pi.protectionPact ? '#a855f7' : 'rgba(56,189,248,0.3)'};">
            <div style="display:flex;align-items:center;gap:8px;flex:1;">
              <input type="checkbox" class="police-inf-toggle" data-pi-key="protectionPact" ${pi.protectionPact ? 'checked' : ''} style="width:16px;height:16px;accent-color:#a855f7;cursor:pointer;" />
              <div>
                <div style="font-size:12px;font-weight:700;color:#fff;">🟣 Protection Pact ("Look the Other Way")</div>
                <div style="font-size:10px;color:#94a3b8;">Shield ${bmName}'s corrupt shops for monthly protection envelopes.</div>
              </div>
            </div>
            <div style="font-size:11px;font-weight:800;color:#4ade80;white-space:nowrap;">+$${(2000 + (bs.corruptCount || 0) * 400).toLocaleString()}/mo</div>
          </label>

          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;border-color:rgba(168,85,247,0.45);">
            <div>
              <div style="font-size:12px;font-weight:700;color:#fff;">🟣 Plant Evidence on ${bmName}'s Shops</div>
              <div style="font-size:10px;color:#94a3b8;">Frames properties for fines, profit losses, and forced shutdowns—even Moral shops. Carries leak risk. ${bizCd > 0 ? `<span style="color:#f87171;">• CD: ${bizCd}m</span>` : ''}</div>
            </div>
            <button type="button" id="btn-pi-plant-biz" class="cyber-btn small corrupt-purple ${!canPlantBiz ? 'unaffordable' : ''}" style="white-space:nowrap;">${bizCd > 0 ? `CD ${bizCd}m` : '$12,000'}</button>
          </div>
        </div>
      </div>
    `;

    const jName = this.world.journalistName || 'Sloane';
    const jCorrupt = this.world.aiJournalistAlignment === 'corrupt';
    const jourTabHtml = `
      <div style="background:rgba(15,28,54,0.92);border:1px solid rgba(56,189,248,0.4);border-radius:8px;padding:10px 12px;margin-bottom:10px;">
        <div class="insp-row"><span>Active AI Journalist:</span><strong style="color:${jCorrupt ? '#c084fc' : '#22d3ee'};">Reporter ${jName} (${jCorrupt ? '🟣 CORRUPT' : '🟢 MORAL'})</strong></div>
        <div class="insp-row"><span>Newsroom Activity:</span><strong style="color:#cbd5e1;">${this.world.aiJournalistActivity || 'Hunting Street Scoops'}</strong></div>
      </div>
      <div class="election-happiness-cols" style="margin-bottom:4px;">
        <div class="election-col-box happy">
          <div class="election-col-header" style="color:#4ade80;"><span>🟢 MORAL (★ CREDIBILITY ONLY)</span><span>PRESS BRIEFING</span></div>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">📰 Crime-Stats Press Briefing</div><div style="font-size:10px;color:#94a3b8;">Rallies public tip-lines and community cooperation to help suppress street crime.</div></div>
            <button type="button" id="btn-pi-jour-briefing" class="cyber-btn small primary ${(this.world.policeCredibility || 0) < 180 ? 'unaffordable' : ''}" style="white-space:nowrap;">180 ★</button>
          </div>
        </div>
        <div class="election-col-box corrupt">
          <div class="election-col-header" style="color:#c084fc;"><span>🟣 CORRUPT ($ FUNDS ONLY)</span><span>KILL STORY</span></div>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;border-color:rgba(168,85,247,0.45);">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">🟣 Pay Newsroom to Bury Precinct Leaks</div><div style="font-size:10px;color:#94a3b8;">Silences precinct scandal coverage with a Corrupt Editor. Risky if the Editor is Moral.</div></div>
            <button type="button" id="btn-pi-jour-bury" class="cyber-btn small corrupt-purple ${(this.world.policeMoney || 0) < 10000 ? 'unaffordable' : ''}" style="white-space:nowrap;">$10,000</button>
          </div>
        </div>
      </div>
    `;

    const tabContent = activeTab === 'mayor' ? mayorTabHtml
      : (activeTab === 'businessman' ? bizTabHtml
      : (activeTab === 'journalist' ? jourTabHtml : mainTabHtml));
    const alignBadge = chiefAlign === 'corrupt'
      ? `<strong style="color:#c084fc;">🟣 CORRUPT CHIEF</strong>`
      : `<strong style="color:#4ade80;">🟢 MORAL CHIEF</strong>`;

    bodyEl.innerHTML = `
      ${oddYearBanner}
      <div style="background:rgba(15,23,42,0.92);border:1px solid rgba(56,189,248,0.45);border-radius:8px;padding:10px 12px;margin-bottom:12px;">
        <div class="insp-row">
          <span>Credibility (Uncapped) / Personal Funds:</span>
          <span><strong style="color:#38bdf8;font-size:14px;">★ ${(this.world.policeCredibility || 0).toLocaleString()}</strong> &nbsp;|&nbsp; <strong style="color:#4ade80;font-size:14px;">$${(this.world.policeMoney || 0).toLocaleString()}</strong></span>
        </div>
        <div class="insp-row">
          <span>Your Alignment / Incumbent AI Mayor:</span>
          <span>${alignBadge} &nbsp;•&nbsp; <strong style="color:${mayorAlign === 'corrupt' ? '#c084fc' : '#4ade80'};">Mayor ${mayorName} (${(mayorAlign === 'corrupt' ? 'CORRUPT' : 'MORAL')})</strong> ${sameAlignAsMayor ? '<span style="color:#4ade80;font-weight:800;">[3× LOBBY MATCH!]</span>' : ''}</span>
        </div>
        <div class="insp-row">
          <span>Active Business Tycoon:</span>
          <strong style="color:${bmAlign === 'corrupt' ? '#c084fc' : '#4ade80'};">Executive ${bmName} (${(bmAlign === 'corrupt' ? 'CORRUPT' : 'MORAL')}) • ${bs.ownedCount || 0} Properties ($${(this.world.businessMoney || 0).toLocaleString()} Cash)</strong>
        </div>
      </div>

      ${tabContent}

      <!-- BOTTOM 4-MENU DOCK (MAIN + MAYOR + BUSINESS MAN + JOURNALIST [SOON]) -->
      <div class="tablet-influence-dock">
        <div class="tablet-influence-tabs" style="justify-content:space-between;width:100%;">
          <button type="button" class="cat-btn ${activeTab === 'main' ? 'active' : ''}" data-police-desk-tab="main" style="--cat-color:#fde047;flex:1;justify-content:center;">
            <span class="cat-icon">🚓</span>
            <span class="cat-label">MAIN</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'mayor' ? 'active' : ''}" data-police-desk-tab="mayor" style="--cat-color:#38bdf8;flex:1;justify-content:center;">
            <span class="cat-icon">🏛</span>
            <span class="cat-label">MAYOR</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'businessman' ? 'active' : ''}" data-police-desk-tab="businessman" style="--cat-color:#fbbf24;flex:1;justify-content:center;">
            <span class="cat-icon">💼</span>
            <span class="cat-label">BUSINESS MAN</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'journalist' ? 'active' : ''}" data-police-desk-tab="journalist" style="--cat-color:#22d3ee;flex:1;justify-content:center;">
            <span class="cat-icon">📰</span>
            <span class="cat-label">JOURNALIST</span>
          </button>
        </div>
      </div>
    `;

    // Wire Bottom 4-Tab Switching
    bodyEl.querySelectorAll('button[data-police-desk-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextTab = btn.getAttribute('data-police-desk-tab');
        if (nextTab === this.policeDeskTab) return;
        this.openPoliceHQCommandModal(nextTab, false);
      });
    });

    // Wire Run for Mayor checkbox & campaign options (Tab 1)
    document.getElementById('chk-police-run-mayor')?.addEventListener('change', (e) => {
      if (window.cyberAudio) window.cyberAudio.playClick();
      this.world.playerRunningForMayor = Boolean(e.target.checked);
      this.openPoliceHQCommandModal('main', isOddYearPrompt);
    });
    bodyEl.querySelectorAll('input.police-campaign-chk').forEach(chk => {
      chk.addEventListener('change', () => {
        const res = this.world.togglePoliceCampaignOption(chk.getAttribute('data-pol-camp-id'), chk.checked);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playClick();
          this.updateStreetHUD();
          this.openPoliceHQCommandModal('main', isOddYearPrompt);
        } else {
          chk.checked = !chk.checked;
          if (window.cyberAudio) window.cyberAudio.playError();
          alert(res.reason);
        }
      });
    });

    // Wire Monthly Influence Toggles (Mayor & Business Man Tabs)
    bodyEl.querySelectorAll('input.police-inf-toggle').forEach(chk => {
      chk.addEventListener('change', () => {
        const key = chk.getAttribute('data-pi-key');
        const res = this.world.setPoliceInfluenceToggle(key, chk.checked);
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playClick();
          this.updateStreetHUD();
          this.openPoliceHQCommandModal(activeTab, false);
        } else {
          chk.checked = !chk.checked;
          if (window.cyberAudio) window.cyberAudio.playError();
          alert(res.reason);
        }
      });
    });

    // Wire One-Shot Actions: Station Lobbies, Mayor Investigation/Plant, Business Investigation/Plant
    const bindAction = (id, fn, tab) => {
      document.getElementById(id)?.addEventListener('click', () => {
        const res = fn();
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          this.updateStreetHUD();
          this.openPoliceHQCommandModal(tab, false);
        } else {
          if (window.cyberAudio) window.cyberAudio.playError();
          alert(res.reason);
        }
      });
    };
    bindAction('btn-pi-lobby-cred', () => this.world.lobbyPoliceStation('credibility'), 'mayor');
    bindAction('btn-pi-lobby-funds', () => this.world.lobbyPoliceStation('funds'), 'mayor');
    bindAction('btn-pi-inv-mayor', () => this.world.investigateMayorFromHQ(), 'mayor');
    bindAction('btn-pi-plant-mayor', () => this.world.plantEvidenceOnMayor(), 'mayor');
    bindAction('btn-pi-inv-biz', () => this.world.investigateBusinessmanFromHQ(), 'businessman');
    bindAction('btn-pi-plant-biz', () => this.world.plantEvidenceOnBusinessman(), 'businessman');
    bindAction('btn-pi-oversight-defend', () => this.world.resolvePoliceOversightHearing('defend'), 'main');
    bindAction('btn-pi-oversight-bribe', () => this.world.resolvePoliceOversightHearing('bribe'), 'main');
    bindAction('btn-pi-oversight-accept', () => this.world.resolvePoliceOversightHearing('accept'), 'main');
    bindAction('btn-pi-jour-briefing', () => this.world.policeMediaAction('crime_briefing'), 'journalist');
    bindAction('btn-pi-jour-bury', () => this.world.policeMediaAction('bury_leaks'), 'journalist');

    bodyEl.querySelectorAll('button.btn-pi-upgrade').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = this.world.buyPoliceUpgrade(btn.getAttribute('data-upg-id'), btn.getAttribute('data-upg-cur'));
        if (res.ok) {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          this.updateStreetHUD();
          this.openPoliceHQCommandModal('main', false);
        } else {
          if (window.cyberAudio) window.cyberAudio.playError();
          alert(res.reason);
        }
      });
    });

    modal.classList.remove('hidden');
  }

  // Opens the Journalist's <City Name> Newsroom HQ 4-Tab Command & Wild Card Influence Terminal
  // Tabs: EDITION & PIVOTS | MAYOR (w/ 3x Media Mogul Select Mayor) | BUSINESS MAN | POLICE (w/ 3x Media Mogul Select Chief)
  openNewsroomCommandModal(forcedTab = null) {
    const modal = document.getElementById('newsroom-command-modal');
    const badgeEl = document.getElementById('newsroom-command-badge');
    const titleEl = document.getElementById('newsroom-command-title');
    const subEl = document.getElementById('newsroom-command-subtitle');
    const bodyEl = document.getElementById('newsroom-command-body');
    if (!modal || !bodyEl) return;
    if (window.cyberAudio) window.cyberAudio.playClick();

    if (forcedTab && ['main', 'mayor', 'businessman', 'police'].includes(forcedTab)) {
      this.newsroomTab = forcedTab;
    } else if (!['main', 'mayor', 'businessman', 'police'].includes(this.newsroomTab)) {
      this.newsroomTab = 'main';
    }
    const activeTab = this.newsroomTab;

    this.world.recalculateTotals();
    if (!this.world.journalistInfluence) this.world.journalistInfluence = this.world.createDefaultJournalistInfluence();
    const ji = this.world.journalistInfluence;
    const cfg = CONFIG.JOURNALIST || {};
    const net = this.world.getJournalistNetworkDef();
    const tiers = cfg.networkTiers || [];
    const nextTier = tiers[this.world.journalistNetworkTier || 1] || null;

    const jName = this.world.journalistName || 'Sloane';
    const cityUpper = (this.world.cityName || 'METROVALE').toUpperCase();
    const mayorName = this.world.mayorName || 'Charles';
    const bmName = this.world.businessmanName || 'Vance';
    const chiefName = this.world.policeChiefName || 'Mercer';
    const trust = this.world.journalistTrust || 0;
    const cash = this.world.journalistMoney || 0;
    if (typeof this.world.ensureJournalistActiveStories === 'function') {
      this.world.ensureJournalistActiveStories();
    }
    const readyStories = this.world.journalistReadyStories || [];
    const activeStories = this.world.journalistActiveStories || [];
    const maxReady = cfg.maxReadyStories ?? 10;

    const pivotChiefReq = cfg.pivotChiefTrust ?? 10000;
    const pivotBizReq = cfg.pivotBizCash ?? 500000;
    const mogulTrustReq = cfg.mogulTrust ?? 30000;   // 3x pivotChiefReq
    const mogulCashReq = cfg.mogulCash ?? 1500000;   // 3x pivotBizReq
    const isMogul = this.world.isMediaMogulUnlocked();
    const canPivotChief = trust >= pivotChiefReq;
    const canPivotBiz = cash >= pivotBizReq;

    if (badgeEl) badgeEl.textContent = `${cityUpper} NEWS // ${net.name.toUpperCase()}${isMogul ? ' • 👑 MEDIA MOGUL' : ''}`;
    if (titleEl) titleEl.textContent = `${cityUpper} NEWS — EDITOR ${jName.toUpperCase()}`;
    if (subEl) {
      if (activeTab === 'main') {
        subEl.style.display = 'none';
        subEl.textContent = '';
      } else {
        subEl.style.display = '';
        subEl.textContent = `CLEAN STORIES USE/EARN ★ TRUST • CORRUPT SPIN USES/EARNS $ CASH • MEDIA MOGUL AT 3× (30,000 ★ OR $1,500,000)`;
      }
    }

    const visibleReady = readyStories.slice(0, 3);
    const extraReadyCount = Math.max(0, readyStories.length - visibleReady.length);
    const storiesHtml = visibleReady.length === 0
      ? `<div style="font-size:11px;color:#94a3b8;padding:8px;background:rgba(10,20,38,0.7);border-radius:6px;">
          No completed stories ready to publish yet. Check the <strong>2D Beat Maps</strong> ([1] City Hall, [2] Corporate, [3] Precinct &amp; Street) to investigate active clues:
          ${activeStories.map(s => {
            const lbl = this.world.getJournalistStageLabel ? this.world.getJournalistStageLabel(s.step || 1) : `Clue ${s.step || 1}`;
            return `<strong>${s.icon} ${lbl} (${s.stepCollectedCount || 0}/${s.stepTargetCount || 1})</strong>`;
          }).join(' • ')}.
        </div>`
      : visibleReady.map(st => {
          const isCorruptTruth = st.targetTruth === 'corrupt';
          const trustPay = Math.round((st.baseTrust || cfg.storyBaseTrust || 260) * net.trustMult);
          const cashPay = Math.round((st.baseCash || cfg.storyBaseCash || 15000) * net.cashMult);
          const truthBadge = isCorruptTruth
            ? `<span style="color:#f43f5e;font-weight:800;">⚠ CORRUPTION FOUND</span>`
            : `<span style="color:#4ade80;font-weight:800;">✓ CLEAN / MORAL</span>`;

          // 2x2 Truth x Editorial Framing Matrix:
          // - Moral/Favorable angle helps target AI -> Moral (+★) if truth is Moral, Corrupt (+$) if truth is Corrupt
          // - Corruption/Exposé angle harms target AI -> Moral (+★) if truth is Corrupt, Corrupt (+$) if truth is Moral
          const helpVerb = st.topic === 'crime' ? 'Calms Crime' : `Helps ${st.topic === 'mayor' ? 'Mayor' : 'Biz'}`;
          const harmVerb = st.topic === 'crime' ? 'Raises Crime' : `Hurts ${st.topic === 'mayor' ? 'Mayor' : 'Biz'}`;

          const moralAngleBtnClass = isCorruptTruth ? 'corrupt-purple' : 'primary';
          const moralAngleBtnTxt = isCorruptTruth
            ? `🟣 Moral Cover-Up (${helpVerb} • +$${cashPay.toLocaleString()})`
            : `🟢 Moral Story (${helpVerb} • +${trustPay.toLocaleString()} ★)`;

          const corruptAngleBtnClass = isCorruptTruth ? 'primary' : 'corrupt-purple';
          const corruptAngleBtnTxt = isCorruptTruth
            ? `🟢 Expose Corruption (${harmVerb} • +${trustPay.toLocaleString()} ★)`
            : `🟣 Smear Story (${harmVerb} • +$${cashPay.toLocaleString()})`;

          return `
            <div style="padding:6px 8px;background:rgba(10,22,42,0.88);border:1px solid ${st.isExclusive ? '#fde047' : (st.color || 'rgba(56,189,248,0.4)')};border-radius:6px;margin-bottom:5px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:3px;">
                <div style="font-size:11px;font-weight:800;color:${st.isExclusive ? '#fde047' : '#e0f2fe'};">${st.icon || '📰'} ${st.title} <span style="color:#94a3b8;font-weight:600;">(${st.beatLabel})</span></div>
                <div style="font-size:10px;white-space:nowrap;">${truthBadge}</div>
              </div>
              <div style="font-size:9.5px;color:#cbd5e1;margin-bottom:5px;">${st.findingSummary}</div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="cyber-btn small ${moralAngleBtnClass} btn-j-pub-story" data-story-id="${st.id}" data-pub-angle="moral" style="flex:1;font-size:10px;padding:4px 6px;">${moralAngleBtnTxt}</button>
                <button type="button" class="cyber-btn small ${corruptAngleBtnClass} btn-j-pub-story" data-story-id="${st.id}" data-pub-angle="corrupt" style="flex:1;font-size:10px;padding:4px 6px;">${corruptAngleBtnTxt}</button>
              </div>
            </div>
          `;
        }).join('')
        + (extraReadyCount > 0 ? `<div style="font-size:10px;color:#fde047;text-align:right;margin-top:2px;">+${extraReadyCount} more completed stor${extraReadyCount === 1 ? 'y' : 'ies'} waiting in queue</div>` : '');

    const upgradeHtml = nextTier
      ? `<div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px;">
          <div>
            <div style="font-size:11.5px;font-weight:800;color:#7dd3fc;">📡 Upgrade Newsroom → Tier ${nextTier.tier}: ${nextTier.name} (${nextTier.trustMult}× Reach &amp; Payouts)</div>
            <div style="font-size:9.5px;color:#94a3b8;">Buy cleanly with ★ Trust OR via Corrupt investors with $ Cash.</div>
          </div>
          <div style="display:flex;gap:6px;white-space:nowrap;">
            <button type="button" id="btn-j-upg-trust" class="cyber-btn small primary ${trust < nextTier.credCost ? 'unaffordable' : ''}">${nextTier.credCost.toLocaleString()} ★</button>
            <button type="button" id="btn-j-upg-cash" class="cyber-btn small corrupt-purple ${cash < nextTier.cashCost ? 'unaffordable' : ''}">$${(nextTier.cashCost / 1000).toFixed(0)}k</button>
          </div>
        </div>`
      : `<div style="font-size:10.5px;color:#4ade80;font-weight:800;margin-top:6px;">✓ MAXIMUM NETWORK REACH: ${net.name} (3.0× Story Payouts)</div>`;

    const mainTabHtml = `
      <div style="background:rgba(15,28,54,0.92);border:1px solid rgba(56,189,248,0.4);border-radius:8px;padding:8px 11px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
          <strong style="font-size:11.5px;color:#7dd3fc;">📰 READY-TO-PUBLISH STORIES (${readyStories.length}/${maxReady})</strong>
          <span style="font-size:10px;color:#94a3b8;">Honest Truth → ★ Trust • Spin / Cover-Up → $ Cash</span>
        </div>
        ${storiesHtml}
        ${upgradeHtml}

        <div style="margin-top:7px;padding-top:7px;border-top:1px solid rgba(56,189,248,0.25);">
          <div class="election-happiness-cols" style="margin-bottom:6px;">
            <div class="bm-inf-card" style="margin-bottom:0;border-color:${canPivotChief ? '#4ade80' : 'rgba(56,189,248,0.3)'};">
              <div style="font-size:11.5px;font-weight:800;color:#4ade80;">🚓 Apply for Police Chief (${trust.toLocaleString()} / ${pivotChiefReq.toLocaleString()} ★)</div>
              <div style="font-size:10px;color:#94a3b8;margin:4px 0;">Carries your full <strong>★ Trust</strong> directly into Police Chief as <strong>Credibility</strong>!</div>
              <button type="button" id="btn-j-pivot-chief" class="cyber-btn small primary ${!canPivotChief ? 'unaffordable' : ''}" style="width:100%;" ${!canPivotChief ? 'disabled' : ''}>${canPivotChief ? 'BECOME POLICE CHIEF (CARRY ★)' : `LOCKED (${pivotChiefReq.toLocaleString()} ★)`}</button>
            </div>
            <div class="bm-inf-card" style="margin-bottom:0;border-color:${canPivotBiz ? '#a855f7' : 'rgba(168,85,247,0.35)'};">
              <div style="font-size:11.5px;font-weight:800;color:#c084fc;">💼 Become Business Man ($${cash.toLocaleString()} / $${pivotBizReq.toLocaleString()})</div>
              <div style="font-size:10px;color:#94a3b8;margin:4px 0;">Carries your full <strong>$ Cash</strong> war chest straight into Business Man!</div>
              <button type="button" id="btn-j-pivot-biz" class="cyber-btn small corrupt-purple ${!canPivotBiz ? 'unaffordable' : ''}" style="width:100%;" ${!canPivotBiz ? 'disabled' : ''}>${canPivotBiz ? 'BECOME BUSINESS MAN (CARRY $)' : `LOCKED ($${(pivotBizReq/1000).toFixed(0)}k)`}</button>
            </div>
          </div>
          <div style="padding:8px 10px;border-radius:6px;background:${isMogul ? 'rgba(40,30,10,0.9)' : 'rgba(15,23,42,0.7)'};border:1.5px solid ${isMogul ? '#fde047' : 'rgba(148,163,184,0.35)'};font-size:11px;color:${isMogul ? '#fef08a' : '#94a3b8'};">
            <strong>👑 MEDIA MOGUL / PARAGON STATUS (3× THRESHOLD):</strong> ${isMogul
              ? '<span style="color:#4ade80;font-weight:800;">UNLOCKED!</span> Open the <strong>MAYOR</strong> &amp; <strong>POLICE</strong> tabs below to hand-pick GOOD or CORRUPT leaders from the shadows!'
              : `Reach <strong>${mogulTrustReq.toLocaleString()} ★ Trust</strong> (${Math.min(100, Math.round(trust / mogulTrustReq * 100))}%) OR <strong>$${mogulCashReq.toLocaleString()} Cash</strong> (${Math.min(100, Math.round(cash / mogulCashReq * 100))}%) to unlock <strong>Select Mayor</strong> &amp; <strong>Select Police Chief</strong> Kingmaker controls!`}
          </div>
        </div>
      </div>
    `;

    const renderMogulBlock = (targetKind) => {
      const isMayorTarget = targetKind === 'mayor';
      const cd = isMayorTarget ? (ji.kingmakerMayorCooldownMonths || 0) : (ji.kingmakerChiefCooldownMonths || 0);
      const tCost = isMayorTarget ? (cfg.kingmakerMayorTrustCost ?? 2500) : (cfg.kingmakerChiefTrustCost ?? 2000);
      const cCost = isMayorTarget ? (cfg.kingmakerMayorCashCost ?? 100000) : (cfg.kingmakerChiefCashCost ?? 80000);
      const disabledAll = !isMogul || cd > 0;
      const title = isMayorTarget ? '👑 MEDIA MOGUL: SELECT NEXT MAYOR ALIGNMENT' : '👑 MEDIA MOGUL: SELECT POLICE CHIEF ALIGNMENT';
      const sub = isMayorTarget
        ? (isMogul
            ? `Hand-pick whether a <strong>MORAL</strong> or <strong>CORRUPT</strong> Mayor takes City Hall at the next election. ${ji.kingmakerForcedMayorAlign ? `<strong style="color:#fde047;">LOCKED: ${ji.kingmakerForcedMayorAlign === 'corrupt' ? 'CORRUPT' : 'MORAL'}</strong>` : ''}`
            : `LOCKED — Greyed out until Media Mogul threshold (3×): <strong>${mogulTrustReq.toLocaleString()} ★ Trust</strong> or <strong>$${mogulCashReq.toLocaleString()} Cash</strong>.`)
        : (isMogul
            ? `Use your media empire to force City Council to replace Chief ${chiefName} with a hand-picked <strong>MORAL</strong> or <strong>CORRUPT</strong> Police Chief!`
            : `LOCKED — Greyed out until Media Mogul threshold (3×): <strong>${mogulTrustReq.toLocaleString()} ★ Trust</strong> or <strong>$${mogulCashReq.toLocaleString()} Cash</strong>.`);
      const act = isMayorTarget ? 'kingmaker_select_mayor' : 'kingmaker_select_chief';
      return `
        <div style="margin-top:8px;padding:10px 12px;border-radius:7px;background:${isMogul ? 'rgba(36,28,12,0.92)' : 'rgba(15,23,42,0.55)'};border:1.5px solid ${isMogul ? '#fde047' : 'rgba(100,116,139,0.4)'};opacity:${isMogul ? '1' : '0.52'};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <strong style="font-size:12px;color:${isMogul ? '#fde047' : '#94a3b8'};">${title}</strong>
            <span style="font-size:10px;font-weight:800;color:${isMogul ? '#4ade80' : '#94a3b8'};">${isMogul ? (cd > 0 ? `COOLDOWN ${cd}m` : 'UNLOCKED ✓') : '🔒 30,000 ★ OR $1.5M'}</span>
          </div>
          <div style="font-size:10.5px;color:${isMogul ? '#fef08a' : '#94a3b8'};margin-bottom:8px;">${sub}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" class="cyber-btn small primary btn-j-kingmaker ${disabledAll || trust < tCost ? 'unaffordable' : ''}" data-km-act="${act}" data-km-align="good" data-km-cur="trust" ${disabledAll ? 'disabled' : ''}>🟢 Select MORAL (${tCost.toLocaleString()} ★)</button>
            <button type="button" class="cyber-btn small corrupt-purple btn-j-kingmaker ${disabledAll || cash < cCost ? 'unaffordable' : ''}" data-km-act="${act}" data-km-align="corrupt" data-km-cur="funds" ${disabledAll ? 'disabled' : ''}>🟣 Select CORRUPT ($${(cCost/1000).toFixed(0)}k)</button>
            <button type="button" class="cyber-btn small primary btn-j-kingmaker ${disabledAll || cash < cCost ? 'unaffordable' : ''}" data-km-act="${act}" data-km-align="good" data-km-cur="funds" ${disabledAll ? 'disabled' : ''}>🟢 Select MORAL ($${(cCost/1000).toFixed(0)}k)</button>
            <button type="button" class="cyber-btn small corrupt-purple btn-j-kingmaker ${disabledAll || trust < tCost ? 'unaffordable' : ''}" data-km-act="${act}" data-km-align="corrupt" data-km-cur="trust" ${disabledAll ? 'disabled' : ''}>🟣 Select CORRUPT (${tCost.toLocaleString()} ★)</button>
          </div>
        </div>
      `;
    };

    const mCd = ji.mayorStoryCooldownMonths || 0;
    const mayorTabHtml = `
      <div class="election-happiness-cols" style="margin-bottom:4px;">
        <div class="election-col-box happy">
          <div class="election-col-header" style="color:#4ade80;"><span>🟢 MORAL JOURNALISM (★ TRUST)</span><span>${mCd > 0 ? `CD ${mCd}m` : 'READY'}</span></div>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">📰 Civic Spotlight on Mayor ${mayorName}</div><div style="font-size:10px;color:#94a3b8;">Favorable civic coverage supporting City Hall's standing and election prospects.</div></div>
            <button type="button" class="cyber-btn small primary btn-j-act ${mCd > 0 || trust < 300 ? 'unaffordable' : ''}" data-j-act="mayor_spotlight" style="white-space:nowrap;">300 ★</button>
          </div>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">🔍 City Hall Exposé on Mayor ${mayorName}</div><div style="font-size:10px;color:#94a3b8;">Investigative coverage damaging Mayor ${mayorName}'s approval and election odds.</div></div>
            <button type="button" class="cyber-btn small primary btn-j-act ${mCd > 0 || trust < 450 ? 'unaffordable' : ''}" data-j-act="mayor_expose" style="white-space:nowrap;">450 ★</button>
          </div>
        </div>
        <div class="election-col-box corrupt">
          <div class="election-col-header" style="color:#c084fc;"><span>🟣 TABLOID / SPIN ($ CASH)</span><span>SLUSH PATH</span></div>
          <label class="campaign-option-card" style="cursor:pointer;margin-bottom:7px;border-color:${ji.mayorPuffPact ? '#a855f7' : 'rgba(168,85,247,0.4)'};">
            <div style="display:flex;align-items:center;gap:8px;flex:1;">
              <input type="checkbox" class="j-pact-toggle" data-j-act="mayor_puff_toggle" ${ji.mayorPuffPact ? 'checked' : ''} style="width:16px;height:16px;accent-color:#a855f7;" />
              <div><div style="font-size:12px;font-weight:700;color:#fff;">🟣 Paid Puff Campaign</div><div style="font-size:10px;color:#94a3b8;">Boosts City Hall coverage in exchange for monthly hush money.</div></div>
            </div>
            <div style="font-size:11px;font-weight:800;color:#4ade80;white-space:nowrap;">+$3,000/mo</div>
          </label>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;border-color:rgba(168,85,247,0.45);">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">🟣 Tabloid Hit Piece on Mayor ${mayorName}</div><div style="font-size:10px;color:#94a3b8;">Relentless smear stories hurting Mayor ${mayorName}'s election standing. Carries libel risk.</div></div>
            <button type="button" class="cyber-btn small corrupt-purple btn-j-act ${mCd > 0 || cash < 18000 ? 'unaffordable' : ''}" data-j-act="mayor_hitpiece" style="white-space:nowrap;">$18,000</button>
          </div>
        </div>
      </div>
      ${renderMogulBlock('mayor')}
    `;

    const bCd = ji.bizStoryCooldownMonths || 0;
    const bizTabHtml = `
      <div class="election-happiness-cols" style="margin-bottom:4px;">
        <div class="election-col-box happy">
          <div class="election-col-header" style="color:#4ade80;"><span>🟢 MORAL JOURNALISM (★ TRUST)</span><span>${bCd > 0 ? `CD ${bCd}m` : 'READY'}</span></div>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">📰 Moral Business Feature</div><div style="font-size:10px;color:#94a3b8;">Highlights ${bmName}'s storefronts, driving local foot traffic and profits.</div></div>
            <button type="button" class="cyber-btn small primary btn-j-act ${bCd > 0 || trust < 250 ? 'unaffordable' : ''}" data-j-act="biz_feature" style="white-space:nowrap;">250 ★</button>
          </div>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">🔍 Consumer Watchdog Exposé</div><div style="font-size:10px;color:#94a3b8;">Triggers boycotts against ${bmName} and alerts Metrovale P.D. to Corrupt holdings.</div></div>
            <button type="button" class="cyber-btn small primary btn-j-act ${bCd > 0 || trust < 400 ? 'unaffordable' : ''}" data-j-act="biz_watchdog" style="white-space:nowrap;">400 ★</button>
          </div>
        </div>
        <div class="election-col-box corrupt">
          <div class="election-col-header" style="color:#c084fc;"><span>🟣 TABLOID / SPIN ($ CASH)</span><span>SLUSH PATH</span></div>
          <label class="campaign-option-card" style="cursor:pointer;margin-bottom:7px;border-color:${ji.bizGreenwashPact ? '#a855f7' : 'rgba(168,85,247,0.4)'};">
            <div style="display:flex;align-items:center;gap:8px;flex:1;">
              <input type="checkbox" class="j-pact-toggle" data-j-act="biz_greenwash_toggle" ${ji.bizGreenwashPact ? 'checked' : ''} style="width:16px;height:16px;accent-color:#a855f7;" />
              <div><div style="font-size:12px;font-weight:700;color:#fff;">🟣 Greenwash / PR Spin Pact</div><div style="font-size:10px;color:#94a3b8;">Softens public pollution backlash from Corrupt factories and lifts corporate sales.</div></div>
            </div>
            <div style="font-size:11px;font-weight:800;color:#4ade80;white-space:nowrap;">+$3,500/mo</div>
          </label>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;border-color:rgba(168,85,247,0.45);">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">🟣 Short-Seller Smear on ${bmName}</div><div style="font-size:10px;color:#94a3b8;">Spreads market panic that hurts ${bmName}'s revenues—even Moral shops.</div></div>
            <button type="button" class="cyber-btn small corrupt-purple btn-j-act ${bCd > 0 || cash < 15000 ? 'unaffordable' : ''}" data-j-act="biz_smear" style="white-space:nowrap;">$15,000</button>
          </div>
        </div>
      </div>
    `;

    const pCd = ji.policeStoryCooldownMonths || 0;
    const policeTabHtml = `
      <div class="election-happiness-cols" style="margin-bottom:4px;">
        <div class="election-col-box happy">
          <div class="election-col-header" style="color:#4ade80;"><span>🟢 MORAL JOURNALISM (★ TRUST)</span><span>${pCd > 0 ? `CD ${pCd}m` : 'READY'}</span></div>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">📰 Hero Precinct Profile</div><div style="font-size:10px;color:#94a3b8;">Builds citizen trust and community tip-lines, helping drive city crime down.</div></div>
            <button type="button" class="cyber-btn small primary btn-j-act ${pCd > 0 || trust < 250 ? 'unaffordable' : ''}" data-j-act="police_profile" style="white-space:nowrap;">250 ★</button>
          </div>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">🔍 Precinct Accountability Report</div><div style="font-size:10px;color:#94a3b8;">Questions precinct tactics, undermining Chief ${chiefName}'s standing and straining public order.</div></div>
            <button type="button" class="cyber-btn small primary btn-j-act ${pCd > 0 || trust < 400 ? 'unaffordable' : ''}" data-j-act="police_accountability" style="white-space:nowrap;">400 ★</button>
          </div>
        </div>
        <div class="election-col-box corrupt">
          <div class="election-col-header" style="color:#c084fc;"><span>🟣 TABLOID / SPIN ($ CASH)</span><span>SLUSH PATH</span></div>
          <label class="campaign-option-card" style="cursor:pointer;margin-bottom:7px;border-color:${ji.policeBuryPact ? '#a855f7' : 'rgba(168,85,247,0.4)'};">
            <div style="display:flex;align-items:center;gap:8px;flex:1;">
              <input type="checkbox" class="j-pact-toggle" data-j-act="police_bury_toggle" ${ji.policeBuryPact ? 'checked' : ''} style="width:16px;height:16px;accent-color:#a855f7;" />
              <div><div style="font-size:12px;font-weight:700;color:#fff;">🟣 Bury Precinct Scandal Pact</div><div style="font-size:10px;color:#94a3b8;">Kill corrupt precinct stories for monthly hush money.</div></div>
            </div>
            <div style="font-size:11px;font-weight:800;color:#4ade80;white-space:nowrap;">+$2,500/mo</div>
          </label>
          <div class="bm-inf-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;border-color:rgba(168,85,247,0.45);">
            <div><div style="font-size:12px;font-weight:700;color:#fff;">🟣 Crime Fearmongering Special</div><div style="font-size:10px;color:#94a3b8;">Draws huge sensational ad revenue while stoking street panic and unrest.</div></div>
            <button type="button" class="cyber-btn small corrupt-purple btn-j-act ${pCd > 0 ? 'unaffordable' : ''}" data-j-act="police_fearmonger" style="white-space:nowrap;">+$18k</button>
          </div>
        </div>
      </div>
      ${renderMogulBlock('police')}
    `;

    const tabContent = activeTab === 'mayor' ? mayorTabHtml
      : (activeTab === 'businessman' ? bizTabHtml
      : (activeTab === 'police' ? policeTabHtml : mainTabHtml));

    const mTrend = this.world.getJournalistImpactTrend ? this.world.getJournalistImpactTrend('mayor') : { label: '— STEADY', color: '#94a3b8' };
    const bTrend = this.world.getJournalistImpactTrend ? this.world.getJournalistImpactTrend('businessman') : { label: '— STEADY', color: '#94a3b8' };
    const cTrend = this.world.getJournalistImpactTrend ? this.world.getJournalistImpactTrend('crime') : { label: '— STEADY', color: '#94a3b8' };

    bodyEl.innerHTML = `
      <div style="background:rgba(15,23,42,0.92);border:1px solid rgba(56,189,248,0.45);border-radius:8px;padding:8px 12px;margin-bottom:10px;">
        <div class="insp-row">
          <span>Public Trust (Uncapped) / Cash War Chest:</span>
          <span><strong style="color:#38bdf8;font-size:14px;">★ ${trust.toLocaleString()}</strong> &nbsp;|&nbsp; <strong style="color:#4ade80;font-size:14px;">$${cash.toLocaleString()}</strong></span>
        </div>
        <div class="insp-row">
          <span>Coverage Momentum (Direction Only):</span>
          <span style="font-size:10.5px;">
            🏛 Mayor <strong style="color:${mTrend.color};">${mTrend.label}</strong> &nbsp;•&nbsp;
            💼 Biz <strong style="color:${bTrend.color};">${bTrend.label}</strong> &nbsp;•&nbsp;
            🚓 Crime <strong style="color:${cTrend.color};">${cTrend.label}</strong>
          </span>
        </div>
      </div>

      ${tabContent}

      <div class="tablet-influence-dock">
        <div class="tablet-influence-tabs" style="justify-content:space-between;width:100%;">
          <button type="button" class="cat-btn ${activeTab === 'main' ? 'active' : ''}" data-news-tab="main" style="--cat-color:#fde047;flex:1;justify-content:center;">
            <span class="cat-icon">📰</span><span class="cat-label">EDITION &amp; PIVOTS</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'mayor' ? 'active' : ''}" data-news-tab="mayor" style="--cat-color:#38bdf8;flex:1;justify-content:center;">
            <span class="cat-icon">🏛</span><span class="cat-label">MAYOR</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'businessman' ? 'active' : ''}" data-news-tab="businessman" style="--cat-color:#fbbf24;flex:1;justify-content:center;">
            <span class="cat-icon">💼</span><span class="cat-label">BUSINESS MAN</span>
          </button>
          <button type="button" class="cat-btn ${activeTab === 'police' ? 'active' : ''}" data-news-tab="police" style="--cat-color:#a855f7;flex:1;justify-content:center;">
            <span class="cat-icon">🚓</span><span class="cat-label">POLICE</span>
          </button>
        </div>
      </div>
    `;

    bodyEl.querySelectorAll('button[data-news-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-news-tab');
        if (next === this.newsroomTab) return;
        this.openNewsroomCommandModal(next);
      });
    });

    const runAndRefresh = (fn, tab = activeTab) => {
      const res = fn();
      if (res.ok) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        this.updateStreetHUD();
        this.openNewsroomCommandModal(tab);
      } else {
        if (window.cyberAudio) window.cyberAudio.playError();
        alert(res.reason);
      }
    };
    bodyEl.querySelectorAll('button.btn-j-pub-story').forEach(btn => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-story-id');
        const angle = btn.getAttribute('data-pub-angle');
        runAndRefresh(() => this.world.publishJournalistStory(sid, angle), 'main');
      });
    });
    document.getElementById('btn-j-upg-trust')?.addEventListener('click', () => runAndRefresh(() => this.world.upgradeJournalistNetwork('trust'), 'main'));
    document.getElementById('btn-j-upg-cash')?.addEventListener('click', () => runAndRefresh(() => this.world.upgradeJournalistNetwork('funds'), 'main'));

    document.getElementById('btn-j-pivot-chief')?.addEventListener('click', () => {
      const res = this.world.pivotJournalistToPoliceChief();
      if (res.ok) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        modal.classList.add('hidden');
        this.indoorLocation = null;
        this.syncFromPoliceHQ();
        if (this.onRoleChanged) this.onRoleChanged('police');
        this.updateStreetHUD();
      } else {
        if (window.cyberAudio) window.cyberAudio.playError();
        alert(res.reason);
      }
    });
    document.getElementById('btn-j-pivot-biz')?.addEventListener('click', () => {
      const res = this.world.pivotJournalistToBusinessman();
      if (res.ok) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        modal.classList.add('hidden');
        this.indoorLocation = null;
        this.syncFromHomeResidence();
        if (this.onRoleChanged) this.onRoleChanged('businessman');
        this.updateStreetHUD();
      } else {
        if (window.cyberAudio) window.cyberAudio.playError();
        alert(res.reason);
      }
    });

    bodyEl.querySelectorAll('button.btn-j-act').forEach(btn => {
      btn.addEventListener('click', () => runAndRefresh(() => this.world.runJournalistAction(btn.getAttribute('data-j-act')), activeTab));
    });
    bodyEl.querySelectorAll('input.j-pact-toggle').forEach(chk => {
      chk.addEventListener('change', () => runAndRefresh(() => this.world.runJournalistAction(chk.getAttribute('data-j-act')), activeTab));
    });
    bodyEl.querySelectorAll('button.btn-j-kingmaker').forEach(btn => {
      btn.addEventListener('click', () => runAndRefresh(() => this.world.runJournalistAction(btn.getAttribute('data-km-act'), {
        desiredAlign: btn.getAttribute('data-km-align'),
        currency: btn.getAttribute('data-km-cur')
      }), activeTab));
    });

    modal.classList.remove('hidden');
  }


  // Opens the live City News Feed Pop-up Modal (from Mayor's Desk Holo-Console or Business Man's Living Room TV)
  openNewsFeedModal() {
    const modal = document.getElementById('news-feed-modal');
    const badgeEl = document.getElementById('news-feed-badge');
    const titleEl = document.getElementById('news-feed-title');
    const subEl = document.getElementById('news-feed-subtitle');
    const bodyEl = document.getElementById('news-feed-body');
    if (!modal || !bodyEl) return;
    if (window.cyberAudio) window.cyberAudio.playClick();

    this.world.recalculateTotals();
    const feed = this.world.getCityNewsFeed();
    const city = (this.world.cityName || 'METROVALE').toUpperCase();

    if (badgeEl) {
      if (feed.isBreaking) {
        badgeEl.textContent = '🔴 BREAKING NEWS // SPECIAL ELECTION BROADCAST';
        badgeEl.style.borderColor = '#c084fc';
        badgeEl.style.color = '#e9d5ff';
      } else {
        badgeEl.textContent = `${city} BROADCAST NETWORK // LIVE NEWS FEED`;
        badgeEl.style.borderColor = '#38bdf8';
        badgeEl.style.color = '#7dd3fc';
      }
    }
    if (titleEl) {
      titleEl.textContent = feed.isBreaking ? `BREAKING NEWS — ${city}` : `${city} DAILY NEWS FEED`;
    }
    if (subEl) {
      subEl.textContent = `${this.world.year}.${String(this.world.month).padStart(2, '0')}.${String(this.world.day).padStart(2, '0')} // LIVE METROPOLITAN TELEMETRY & PRESS`;
    }

    const combinedHeadlines = [];
    if (this.world.journalistInfluence?.lastHeadline) {
      combinedHeadlines.push(this.world.journalistInfluence.lastHeadline);
    }
    combinedHeadlines.push(...(feed.headlines || []));

    const cardsHtml = combinedHeadlines.map(h => {
      let borderCol = 'rgba(56, 189, 248, 0.38)';
      let bgCol = 'rgba(15, 23, 42, 0.88)';
      let tagCol = '#7dd3fc';
      if (h.type === 'pro_mayor') {
        borderCol = '#4ade80';
        bgCol = 'rgba(12, 34, 28, 0.92)';
        tagCol = '#4ade80';
      } else if (h.type === 'anti_mayor') {
        borderCol = '#c084fc';
        bgCol = 'rgba(32, 14, 44, 0.92)';
        tagCol = '#e879f9';
      }
      return `
        <div style="background:${bgCol};border:1.5px solid ${borderCol};border-radius:7px;padding:11px 13px;margin-bottom:9px;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.9px;color:${tagCol};margin-bottom:4px;">
            ${h.tag}
          </div>
          <div style="font-size:13.5px;font-weight:800;color:#ffffff;margin-bottom:4px;line-height:1.35;">
            ${h.title}
          </div>
          <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;">
            ${h.body}
          </div>
        </div>
      `;
    }).join('');

    bodyEl.innerHTML = cardsHtml;
    modal.classList.remove('hidden');
  }


  trigger90DegreeRotation(dir = 1, cornerSlot = null) {
    if (this.turning90 || this.crossingStreet) return;

    const fwdVecs = [
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: -1 }
    ];

    const currentSlotIdx = Math.round(this.mayorX / this.slotWidth);
    const currentSlot = this.slots.find(s => s.slotIndex === currentSlotIdx) || null;
    const facingHeading = (this.heading + (this.streetSide > 0 ? 3 : 1)) % 4;
    const oppositeHeading = (facingHeading + 2) % 4;
    const leftHeading = (this.heading + 3) % 4;
    const rightHeading = (this.heading + 1) % 4;

    const hasPerpRoadAt = (slot, headingIdx) => {
      if (!slot || !this.world.isRoadSurface(slot.roadTile)) return false;
      const v = fwdVecs[headingIdx];
      const t1 = this.world.getTile(slot.roadGridX + v.dx, slot.roadGridY + v.dy);
      if (this.world.isRoadSurface(t1)) return true;
      if (t1?.building?.id === 'railway_station') {
        const t2 = this.world.getTile(slot.roadGridX + v.dx * 2, slot.roadGridY + v.dy * 2);
        return this.world.isRoadSurface(t2);
      }
      return false;
    };

    // Prefer an explicit clicked corner, else the nearest real cross street within reach, else check current tile (e.g., T-junction on opposite side)
    let targetSlot = cornerSlot || this.getNearestCrossStreet(180) || currentSlot;
    let chosenHeading = null;

    const pickHeadingForSlot = (slot) => {
      if (!slot) return null;
      const hasFacing = hasPerpRoadAt(slot, facingHeading);
      const hasOpposite = hasPerpRoadAt(slot, oppositeHeading);
      const hasLeft = hasPerpRoadAt(slot, leftHeading);
      const hasRight = hasPerpRoadAt(slot, rightHeading);
      if (!hasFacing && !hasOpposite) return null;
      if (cornerSlot && hasFacing) return facingHeading;
      if (dir < 0) return hasLeft ? leftHeading : (hasRight ? rightHeading : (hasFacing ? facingHeading : oppositeHeading));
      return hasRight ? rightHeading : (hasLeft ? leftHeading : (hasFacing ? facingHeading : oppositeHeading));
    };

    chosenHeading = pickHeadingForSlot(targetSlot);
    if (chosenHeading === null && currentSlot && currentSlot !== targetSlot) {
      targetSlot = currentSlot;
      chosenHeading = pickHeadingForSlot(currentSlot);
    }

    // NEVER rotate off a road onto empty grass/buildings when no perpendicular road exists!
    if (!targetSlot || chosenHeading === null) {
      if (window.cyberAudio) window.cyberAudio.playError();
      this.showStreetToast('🛣 No cross street here — walk to a 90° intersection to turn onto a cross street.', 'warn', 3000);
      return;
    }

    this.turning90 = true;
    this.turnProgress = 0;
    this.turnDir = dir;
    this.pendingTurnTarget = targetSlot;
    this.pendingTurnHeading = chosenHeading;
    if (window.cyberAudio) window.cyberAudio.playUpgrade();
  }

  getNearestCrosswalk(maxDist = 115) {
    let bestSlot = null;
    let bestDist = maxDist;
    for (const cwSlot of this.crosswalkSlots) {
      const cwx = cwSlot * this.slotWidth;
      const d = Math.abs(this.mayorX - cwx);
      if (d < bestDist) {
        bestDist = d;
        bestSlot = cwSlot;
      }
    }
    return bestSlot;
  }

  triggerStreetCrossing(cwSlot = null) {
    if (this.crossingStreet || this.turning90) return;
    const targetCwSlot = cwSlot !== null ? cwSlot : this.getNearestCrosswalk(135);
    if (targetCwSlot === null) return;

    this.mayorX = targetCwSlot * this.slotWidth;
    this.crossingStreet = true;
    this.crossProgress = 0;
    this.crossSwapped = false;
    this.crossFromSide = this.streetSide;
    if (window.cyberAudio) window.cyberAudio.playClick();
  }

  getNearestCrossStreet(maxDist = 110) {
    let best = null;
    let bestDist = maxDist;
    for (const slot of this.slots) {
      if (!slot.isCrossStreet) continue;
      const cornerX = slot.worldX + this.slotWidth * 0.5;
      const d = Math.abs(this.mayorX - cornerX);
      if (d < bestDist) {
        bestDist = d;
        best = slot;
      }
    }
    return best;
  }

  getNearestBuildingSlot(maxDist = 85) {
    let best = null;
    let bestDist = maxDist;
    for (const slot of this.slots) {
      if (slot.skipFacade || slot.isCrossStreet || !slot.building) continue;
      if (slot.building.category === 'zones' && slot.building.level === 0) continue;
      const span = slot.spanSlots || 1;
      const anchorX = slot.doorWorldX ?? slot.facadeCenterX ?? slot.worldX;
      const reach = span > 1 ? Math.max(maxDist, 85 + span * 35) : maxDist;
      const d = Math.abs(this.mayorX - anchorX);
      if (d < reach && d < bestDist + (span > 1 ? 60 : 0)) {
        bestDist = d;
        best = slot;
      }
    }
    return best;
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;

    // Indoor Location Mode ('mayor_office', 'business_home', 'police_hq', or 'news_hq')
    if (this.indoorLocation === 'mayor_office' || this.indoorLocation === 'business_home' || this.indoorLocation === 'police_hq' || this.indoorLocation === 'news_hq') {
      let moveDir = 0;
      if (this.keys.left && this.keys.right) {
        moveDir = this.lastKeyPressed === 'L' ? -1 : 1;
      } else if (this.keys.left) {
        moveDir = -1;
      } else if (this.keys.right) {
        moveDir = 1;
      }

      if (moveDir !== 0) {
        const indoorSpeed = 0.24;
        this.indoorMayorX = Math.max(0.08, Math.min(0.91, this.indoorMayorX + moveDir * indoorSpeed * dt));
      }

      const animDir = this.moonwalkMode ? -moveDir : moveDir;
      this.updateMayorAnimation(dt, animDir);
      if (this.mayorWalking) {
        this.walkCycle += dt * 9;
      } else {
        this.walkCycle = 0;
      }

      if (this.indoorLocation === 'police_hq') {
        if (this.indoorMayorX <= 0.18) {
          this.mayorActivity = 'At Crime Map [Click Map or Press E for Crime Command Map]';
        } else if (this.indoorMayorX > 0.18 && this.indoorMayorX <= 0.33) {
          this.mayorActivity = 'At News TV [Click TV or Press E for News Feed]';
        } else if (this.indoorMayorX > 0.33 && this.indoorMayorX <= 0.64) {
          this.mayorActivity = "At Chief's Desk [Click or Press E for Command & Influence]";
        } else if (this.indoorMayorX > 0.64 && this.indoorMayorX <= 0.87) {
          this.mayorActivity = 'At Evidence Corkboard [Click or Press E for Case Files]';
        } else if (this.indoorMayorX > 0.87) {
          this.mayorActivity = 'At Precinct Exit Door [Click or Press E for Street View]';
        } else {
          this.mayorActivity = 'Inside Police HQ [Press E for Command Desk]';
        }
      } else if (this.indoorLocation === 'news_hq') {
        if (this.indoorMayorX <= 0.18) {
          this.mayorActivity = 'At City Pulse Map [Click or Press E for Pulse Map]';
        } else if (this.indoorMayorX > 0.18 && this.indoorMayorX <= 0.33) {
          this.mayorActivity = 'At On-Air Monitor [Click or Press E for News Feed]';
        } else if (this.indoorMayorX > 0.33 && this.indoorMayorX <= 0.64) {
          this.mayorActivity = 'At Editor Desk [Click or Press E for Newsroom Terminal]';
        } else if (this.indoorMayorX > 0.87) {
          this.mayorActivity = 'At Newsroom Exit Door [Click or Press E for Street View]';
        } else {
          this.mayorActivity = 'At Storyboard Wall [Click or Press E to Publish]';
        }
      } else if (this.indoorLocation === 'business_home') {
        if (this.indoorMayorX <= 0.16) {
          this.mayorActivity = 'At Left Door [Real Estate Map [E]]';
        } else if (this.indoorMayorX > 0.16 && this.indoorMayorX <= 0.34) {
          this.mayorActivity = 'At Living Room TV [Click TV or Press E for News]';
        } else if (this.indoorMayorX >= 0.84) {
          this.mayorActivity = 'At Right Door [Exit to Street [E]]';
        } else if (this.indoorMayorX >= 0.36 && this.indoorMayorX <= 0.64) {
          this.mayorActivity = 'At Coffee Table [Click Tablet or Press E]';
        } else {
          this.mayorActivity = 'Inside Home [Press E for Tablet]';
        }
      } else {
        if (this.indoorMayorX <= 0.25) {
          this.mayorActivity = 'At Wall Map [Click Map or Press E for City Map]';
        } else if (this.indoorMayorX > 0.25 && this.indoorMayorX <= 0.44) {
          this.mayorActivity = 'At News Console [Click or Press E for News Feed]';
        } else if (this.indoorMayorX > 0.44 && this.indoorMayorX <= 0.68) {
          this.mayorActivity = "At Mayor's Desk [Click or Press E for Community Menu]";
        } else if (this.indoorMayorX > 0.68 && this.indoorMayorX <= 0.88) {
          this.mayorActivity = 'With Advisor [Click or Press E for Election Details]';
        } else if (this.indoorMayorX > 0.88) {
          this.mayorActivity = 'At Office Door [Click or Press E for Street View]';
        } else {
          this.mayorActivity = "Inside the Mayor's Office [Press E for Desk]";
        }
      }

      this.updateAIRoamingNPCs(dt);
      this.updateStreetHUD();
      return;
    }

    if (this.turning90) {
      this.turnProgress += dt * 1.65;
      if (this.turnProgress >= 1) {
        this.turning90 = false;
        this.turnProgress = 0;

        // Snap streetOrigin to the validated intersection road tile & heading
        const targetSlot = this.pendingTurnTarget;
        if (targetSlot && this.world.isRoadSurface(targetSlot.roadTile)) {
          this.streetOrigin = {
            x: targetSlot.roadGridX,
            y: targetSlot.roadGridY
          };
        }
        if (typeof this.pendingTurnHeading === 'number') {
          this.heading = this.pendingTurnHeading;
        }
        this.pendingTurnTarget = null;
        this.pendingTurnHeading = null;

        this.streetSide = 1;
        this.mayorX = 0;
        this.cameraX = 0;
        this.rebuildStreetCorridor();
        this.initAmbientEntities();
        this.updateStreetHUD();
      }
      return;
    }

    if (this.crossingStreet) {
      this.crossProgress += dt * 1.85;
      this.cameraX += (this.mayorX - this.cameraX) * Math.min(1, dt * 10);
      this.updateMayorAnimation(dt, this.mayorLastDir === 'L' ? -1 : 1);
      if (!this.crossSwapped && this.crossProgress >= 0.5) {
        this.crossSwapped = true;
        this.streetSide = -this.streetSide;
        this.rebuildStreetCorridor();
      }
      if (this.crossProgress >= 1) {
        this.crossingStreet = false;
        this.crossProgress = 0;
        this.updateMayorAnimation(dt, 0);
      }
      this.mayorActivity = 'Crossing Street at Crosswalk';
      this.updateAIRoamingNPCs(dt);
      this.updateStreetHUD();
      return;
    }

    const moveSpeed = 230;
    let moveDir = 0;
    if (this.keys.left && this.keys.right) {
      moveDir = this.lastKeyPressed === 'L' ? -1 : 1;
    } else if (this.keys.left) {
      moveDir = -1;
    } else if (this.keys.right) {
      moveDir = 1;
    }

    if (moveDir !== 0) {
      this.mayorX += moveDir * moveSpeed * dt;
    }

    const minBound = this.corridorMinX ?? (-11 * this.slotWidth);
    const maxBound = this.corridorMaxX ?? (11 * this.slotWidth);
    this.mayorX = Math.max(minBound, Math.min(maxBound, this.mayorX));

    // When Moonwalk Mode is enabled, invert the walking animation rules (holding right plays left animation and vice versa)
    const animDir = this.moonwalkMode ? -moveDir : moveDir;
    this.updateMayorAnimation(dt, animDir);

    if (this.mayorWalking) {
      this.walkCycle += dt * 9;
    } else {
      this.walkCycle = 0;
    }

    this.cameraX += (this.mayorX - this.cameraX) * Math.min(1, dt * 6);

    const nearCorner = this.getNearestCrossStreet(135);
    const nearBuilding = this.getNearestBuildingSlot(75);
    const nearCrosswalk = this.getNearestCrosswalk(65);
    const isBM = this.world.playerRole === 'businessman';
    if (nearCorner) {
      this.mayorActivity = 'Approaching Cross Street';
    } else if (nearBuilding && nearBuilding.building) {
      const nb = nearBuilding.building;
      if (isBM && nb.isHomeResidence) {
        this.mayorActivity = 'Outside Home [Press E to Return Home]';
      } else if (nb.id === 'city_hall') {
        this.mayorActivity = isBM ? 'Outside City Hall [Press E for Map]' : 'Outside City Hall [Press E]';
      } else if (isBM && nb.category === 'zones' && (nb.zoneType === 'comm' || nb.zoneType === 'ind')) {
        const shopName = this.getCommercialShopTitle(nearBuilding);
        this.mayorActivity = nb.ownedByPlayer
          ? `Managing ${shopName} (L${nb.level}) [Press E]`
          : `For Sale: ${shopName} (L${Math.max(1, nb.level)}) [Press E]`;
      } else {
        const shopName = this.getCommercialShopTitle(nearBuilding);
        this.mayorActivity = `Inspecting ${shopName}`;
      }
    } else if (nearCrosswalk !== null) {
      this.mayorActivity = 'At Crosswalk [W / S to Cross]';
    } else {
      this.mayorActivity = isBM ? 'Scouting Business Properties' : 'Inspecting the Town';
    }

    this.trainX += 190 * dt;
    if (this.trainX > 2200) this.trainX = -1400;

    const bounds = this.getActiveRenderBounds(this.canvas.width || 1280);

    // Advance independent 2D city-grid wandering for AI Mayor, Business Man, Police Chief & Journalist
    this.updateAIRoamingNPCs(dt);

    // Each 4-frame step covers ~27.6px on screen (6.9px per frame), locking foot plant to sidewalk travel (~6.5-8 FPS)
    const stridePixelsPerFrame = 6.9;
    for (const p of this.pedestrians) {
      const moveDist = p.speed * dt;
      p.x += p.dir * moveDist;
      p.phase += dt * 5;
      p.distAccumulator = (p.distAccumulator || 0) + moveDist;
      while (p.distAccumulator >= stridePixelsPerFrame) {
        p.distAccumulator -= stridePixelsPerFrame;
        p.frameIndex = ((p.frameIndex || 0) + 1) % 8;
      }
      if (p.x > bounds.rawMaxX) p.x = bounds.rawMinX + Math.random() * 60;
      if (p.x < bounds.rawMinX) p.x = bounds.rawMaxX - Math.random() * 60;
    }

    const vehFrameDuration = 1 / 12; // 12 FPS for car (6 frames) and bus (4 frames: bus3..bus6)
    for (const v of this.streetVehicles) {
      v.x += v.dir * v.speed * dt;
      if (v.dir > 0 && v.x > bounds.rawMaxX + 180) v.x = bounds.rawMinX - 160;
      if (v.dir < 0 && v.x < bounds.rawMinX - 180) v.x = bounds.rawMaxX + 160;

      const frameCount = v.kind === 'bus' ? 4 : 6;
      v.animTimer = (v.animTimer || 0) + dt;
      while (v.animTimer >= vehFrameDuration) {
        v.animTimer -= vehFrameDuration;
        v.frameIndex = ((v.frameIndex || 0) + 1) % frameCount;
      }
    }

    this.updateStreetHUD();
  }

  updateMayorAnimation(dt, moveDir) {
    const frameDuration = 1 / 18; // 18 FPS

    if (moveDir === 0) {
      this.mayorWalking = false;
      this.mayorTransitionQueue = [];
      this.mayorWalkIndex = 0;
      this.mayorAnimTimer = 0;
      this.mayorFrame = this.mayorLastDir === 'L' ? 'L' : 'R';
      this.idleTime += dt;
      this.prevMoveDir = 0;
      return;
    }

    this.mayorWalking = true;
    const targetDirChar = moveDir > 0 ? 'R' : 'L';

    if (moveDir !== this.prevMoveDir) {
      const switchedQuicklyFromOpposite =
        this.prevMoveDir === -moveDir ||
        (this.lastWalkDir === -moveDir && this.idleTime < frameDuration);

      this.mayorWalkIndex = 0;
      this.mayorAnimTimer = 0;
      this.mayorTransitionQueue = [];

      if (moveDir === 1) {
        if (switchedQuicklyFromOpposite) {
          // Quickly switching from Left to Right: L -> R -> 1R..36R
          this.mayorFrame = 'L';
          this.mayorTransitionQueue = ['R'];
        } else if (this.mayorFrame === 'L') {
          // Starting Right from position L: R -> 1R..36R
          this.mayorFrame = 'R';
        } else {
          // Starting Right from position R: 1R -> 2R..36R
          this.mayorWalkIndex = 1;
          this.mayorFrame = '1R';
        }
      } else {
        if (switchedQuicklyFromOpposite) {
          // Quickly switching from Right to Left: R -> L -> L1..L36
          this.mayorFrame = 'R';
          this.mayorTransitionQueue = ['L'];
        } else if (this.mayorFrame === 'R') {
          // Starting Left from position R: L -> L1..L36
          this.mayorFrame = 'L';
        } else {
          // Starting Left from position L: L1 -> L2..L36
          this.mayorWalkIndex = 1;
          this.mayorFrame = 'L1';
        }
      }
    } else {
      this.mayorAnimTimer += dt;
      while (this.mayorAnimTimer >= frameDuration) {
        this.mayorAnimTimer -= frameDuration;
        if (this.mayorTransitionQueue.length > 0) {
          this.mayorFrame = this.mayorTransitionQueue.shift();
        } else {
          this.mayorWalkIndex = (this.mayorWalkIndex % 36) + 1;
          this.mayorFrame = moveDir > 0 ? `${this.mayorWalkIndex}R` : `L${this.mayorWalkIndex}`;
        }
      }
    }

    this.mayorLastDir = targetDirChar;
    this.mayorDir = moveDir;
    this.lastWalkDir = moveDir;
    this.idleTime = 0;
    this.prevMoveDir = moveDir;
  }

  getCommercialShopTitle(slot) {
    const b = slot.building;
    if (!b) return 'EMPTY LOT';
    if (b.category !== 'zones') {
      if (b.id === 'news_hq') return `${(this.world.cityName || 'METROVALE').toUpperCase()} NEWS`;
      return CONFIG.TOOLS[b.id]?.sideSign || CONFIG.TOOLS[b.id]?.name.toUpperCase() || 'BUILDING';
    }
    if (b.level === 0) return 'CONSTRUCTION SITE';
    if (b.zoneType === 'comm') {
      if (b.level === 1) {
        const names = ['BAKERY', 'GROCERY STORE', 'CAFE'];
        const idx = Math.abs(slot.gridX + slot.gridY) % 3;
        return names[idx];
      }
      if (b.level === 2) {
        const names = ['GROCERY STORE', 'MARKET PLAZA', 'CAFE & BISTRO'];
        return names[Math.abs(slot.gridX) % 3];
      }
      if (b.level === 3) return 'COMMERCE OFFICES';
      if (b.level === 4) return 'CENTRAL TOWER';
    }
    if (b.zoneType === 'res') {
      if (b.level === 1) return 'TOWNHOUSES';
      if (b.level === 2) return 'APARTMENTS';
      if (b.level === 3) return 'RESIDENCE TOWER';
      return 'GRAND CONDOS';
    }
    if (b.zoneType === 'ind') {
      if (b.level === 1) return 'WAREHOUSE';
      if (b.level === 2) return 'FACTORY WORKS';
      return 'STEEL FOUNDRY';
    }
    return 'BUILDING';
  }

  getSidewalkCompassLabel(side = this.streetSide) {
    const labelsByHeading = [
      { '1': 'NORTH SIDE', '-1': 'SOUTH SIDE' },
      { '1': 'EAST SIDE', '-1': 'WEST SIDE' },
      { '1': 'SOUTH SIDE', '-1': 'NORTH SIDE' },
      { '1': 'WEST SIDE', '-1': 'EAST SIDE' }
    ];
    return labelsByHeading[this.heading]?.[String(side)] || 'NORTH SIDE';
  }

  getMayorGridPos() {
    const fwdVecs = [
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: -1 }
    ];
    const facadeVecs = [
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 }
    ];
    const fwd = fwdVecs[this.heading];
    const baseFac = facadeVecs[this.heading];
    const slotFloat = this.mayorX / this.slotWidth;

    let sideFactor = this.streetSide;
    if (this.crossingStreet) {
      const fromSide = this.crossFromSide;
      const toSide = -fromSide;
      sideFactor = fromSide + (toSide - fromSide) * Math.min(1, Math.max(0, this.crossProgress));
    }

    const roadX = this.streetOrigin.x + fwd.dx * slotFloat;
    const roadY = this.streetOrigin.y + fwd.dy * slotFloat;
    return {
      x: roadX + baseFac.dx * (0.42 * sideFactor),
      y: roadY + baseFac.dy * (0.42 * sideFactor),
      roadX,
      roadY
    };
  }

  updateStreetHUD() {
    const moneyEl = document.getElementById('street-hud-money');
    const popEl = document.getElementById('street-hud-pop');
    const mayorNameEl = document.getElementById('street-mayor-name');
    const statusEl = document.getElementById('street-mayor-status');
    const streetNameEl = document.getElementById('street-heading-label');
    const sideTagEl = document.getElementById('street-minimap-side-tag');
    const btnHomeHq = document.getElementById('btn-street-home-hq');
    const btnEnterHall = document.getElementById('btn-street-enter-hall');
    const btnHammer = document.getElementById('btn-street-hammer');

    const isBM = this.world.playerRole === 'businessman';
    const isPolice = this.world.playerRole === 'police';
    const isJournalist = this.world.playerRole === 'journalist';
    const mayorName = this.world.mayorName || 'Charles';
    const bmName = this.world.businessmanName || 'Vance';
    const chiefName = this.world.policeChiefName || 'Mercer';
    const jourName = this.world.journalistName || 'Sloane';
    const sideLabel = this.getSidewalkCompassLabel(this.streetSide);
    const popIconEl = document.getElementById('street-stat-pop-icon');

    if (isBM) {
      if (moneyEl) moneyEl.textContent = `$${this.world.businessMoney.toLocaleString()}`;
      if (popIconEl) popIconEl.textContent = '🏢';
      if (popEl) {
        const bs = this.world.businessStats;
        const netMo = bs.netMonthlyCashFlow ?? bs.monthlyIncome;
        popEl.textContent = `${bs.ownedCount} Owned (${netMo >= 0 ? '+' : ''}$${netMo.toLocaleString()}/mo net)`;
      }
      if (mayorNameEl) mayorNameEl.textContent = `Executive ${bmName}:`;
      if (btnHomeHq) {
        btnHomeHq.textContent = '🏠 RETURN HOME';
        btnHomeHq.classList.toggle('hidden', Boolean(this.indoorLocation));
      }
      if (btnEnterHall) btnEnterHall.classList.add('hidden');
      if (btnHammer) btnHammer.classList.add('hidden');
    } else if (isPolice) {
      if (moneyEl) moneyEl.textContent = `$${(this.world.policeMoney || 0).toLocaleString()}`;
      if (popIconEl) popIconEl.textContent = '★';
      if (popEl) {
        const staff = this.world.getPoliceStaffSummary();
        const casesN = (this.world.policePendingCases || []).length;
        popEl.textContent = `Cred ${this.world.policeCredibility || 0} • ${staff.availableStaff}/${staff.totalStaff} Off.${casesN > 0 ? ` • ⚖ ${casesN}` : ''}`;
      }
      if (mayorNameEl) mayorNameEl.textContent = `Chief ${chiefName}:`;
      if (btnHomeHq) btnHomeHq.classList.add('hidden');
      if (btnEnterHall) {
        btnEnterHall.textContent = '🚓 PRECINCT HQ';
        btnEnterHall.classList.toggle('hidden', Boolean(this.indoorLocation));
      }
      if (btnHammer) btnHammer.classList.add('hidden');
    } else if (isJournalist) {
      if (moneyEl) moneyEl.textContent = `$${(this.world.journalistMoney || 0).toLocaleString()}`;
      if (popIconEl) popIconEl.textContent = '📰';
      if (popEl) {
        const readyN = (this.world.journalistReadyStories || []).length;
        const mogulTag = this.world.isMediaMogulUnlocked() ? ' • 👑 MOGUL' : '';
        popEl.textContent = `Trust ${(this.world.journalistTrust || 0).toLocaleString()} ★ • ${readyN} Ready${mogulTag}`;
      }
      if (mayorNameEl) mayorNameEl.textContent = `Reporter ${jourName}:`;
      if (btnHomeHq) btnHomeHq.classList.add('hidden');
      if (btnEnterHall) {
        btnEnterHall.textContent = `📰 ${(this.world.cityName || 'CITY').toUpperCase()} NEWS HQ`;
        btnEnterHall.classList.toggle('hidden', Boolean(this.indoorLocation));
      }
      if (btnHammer) btnHammer.classList.add('hidden');
    } else {
      if (moneyEl) moneyEl.textContent = `$${this.world.money.toLocaleString()}`;
      if (popIconEl) popIconEl.textContent = '👥';
      if (popEl) popEl.textContent = this.world.population.toLocaleString();
      if (mayorNameEl) mayorNameEl.textContent = `Mayor ${mayorName}:`;
      if (btnHomeHq) btnHomeHq.classList.add('hidden');
      if (btnEnterHall) {
        btnEnterHall.textContent = "🏛 MAYOR'S OFFICE";
        btnEnterHall.classList.toggle('hidden', Boolean(this.indoorLocation));
      }
      if (btnHammer) btnHammer.classList.remove('hidden');
    }

    if (statusEl) statusEl.textContent = this.mayorActivity;
    if (sideTagEl) sideTagEl.textContent = sideLabel;
    if (streetNameEl) {
      if (this.indoorLocation === 'mayor_office') {
        streetNameEl.textContent = `🏛 INDOORS // MAYOR'S OFFICE (CITY HALL HQ)`;
      } else if (this.indoorLocation === 'police_hq') {
        streetNameEl.textContent = `🚓 INDOORS // POLICE HEADQUARTERS (CHIEF ${(chiefName || 'MERCER').toUpperCase()})`;
      } else if (this.indoorLocation === 'news_hq') {
        streetNameEl.textContent = `📰 INDOORS // ${(this.world.cityName || 'METROVALE').toUpperCase()} NEWSROOM (EDITOR ${jourName.toUpperCase()})`;
      } else if (this.indoorLocation === 'business_home') {
        streetNameEl.textContent = `🏠 INDOORS // ${bmName.toUpperCase()}'S HOME (${this.getBusinessHomeTierLabel()})`;
      } else {
        const livePos = this.getMayorGridPos();
        const liveX = Math.round(livePos?.roadX ?? this.streetOrigin.x);
        const liveY = Math.round(livePos?.roadY ?? this.streetOrigin.y);
        streetNameEl.textContent = `${this.headingNames[this.heading]} (${sideLabel}) // SQUARE ${this.world.formatSquare(liveX, liveY)}`;
      }
    }
  }

  // Automatically toggles Night -> Day -> Night every 10 minutes of real time (starting in Night)
  setLightingMode(mode) {
    if (mode === 'day') {
      this.lightingMode = 'day';
      this.daylightMode = true;
      if (window.spriteLoader) window.spriteLoader.prioritizeLighting('day');
    } else if (mode === 'cycle') {
      this.lightingMode = 'cycle';
      this.dayNightStartTime = Date.now();
      this.daylightMode = false;
      if (window.spriteLoader) window.spriteLoader.prioritizeLighting('cycle');
    } else {
      this.lightingMode = 'night';
      this.daylightMode = false;
    }
  }

  syncRealTimeDayNight() {
    if (this.lightingMode === 'night') {
      this.daylightMode = false;
      return;
    }
    if (this.lightingMode === 'day') {
      this.daylightMode = true;
      return;
    }
    const elapsed = Math.max(0, Date.now() - (this.dayNightStartTime || Date.now()));
    const phase = Math.floor(elapsed / (this.dayNightCycleMs || 600000)) % 2;
    this.daylightMode = phase === 1;
  }

  // Returns the active _day sprite key when daylightMode is true (if loaded), otherwise the night key
  getTimeOfDaySpriteKey(baseKey) {
    if (this.daylightMode && baseKey) {
      const dayKey = `${baseKey}_day`;
      const dayImg = window.SPRITES?.buildings?.[dayKey];
      if (dayImg && dayImg.complete && dayImg.naturalWidth > 0) {
        return dayKey;
      }
    }
    return baseKey;
  }

  // ==================== MAIN RENDER PIPELINE ====================
  render() {
    this.syncRealTimeDayNight();
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    if (this.indoorLocation === 'mayor_office') {
      this.renderIndoorMayorOffice(ctx, W, H);
      return;
    }
    if (this.indoorLocation === 'police_hq') {
      this.renderIndoorPoliceHQ(ctx, W, H);
      return;
    }
    if (this.indoorLocation === 'news_hq') {
      this.renderIndoorNewsHQ(ctx, W, H);
      return;
    }
    if (this.indoorLocation === 'business_home') {
      this.renderIndoorBusinessHome(ctx, W, H);
      return;
    }

    const groundY = Math.floor(H * 0.77);

    ctx.save();

    if (this.turning90) {
      const p = this.turnProgress;
      const anglePhase = Math.sin(p * Math.PI);
      ctx.translate(W * 0.5, H * 0.5);
      ctx.scale(1 - anglePhase * 0.35, 1);
      ctx.transform(1, anglePhase * 0.12 * this.turnDir, 0, 1, -anglePhase * 120 * this.turnDir, 0);
      ctx.translate(-W * 0.5, -H * 0.5);
    }

    // 1. Layer 4: Sky Gradient & Blueprint Grid
    this.drawSkyAndBlueprintGrid(ctx, W, H, groundY);

    // 2. Layer 3 & Layer 2: Parallax Skyline, Train Viaduct & Pylons
    this.drawFarSkylineParallax(ctx, W, H, groundY);
    this.drawElevatedTrainParallax(ctx, W, H, groundY);
    this.drawBackgroundPowerPylons(ctx, W, H, groundY);

    // 3. Foreground World-Space
    ctx.save();
    ctx.translate(W * 0.5 - this.cameraX, 0);

    // Layer 1: Render Sidewalk and Road (culled to visible screen + half-screen off-screen on each side)
    const renderBounds = this.getActiveRenderBounds(W);
    this.drawSidewalkAndRoad(ctx, W, H, groundY);

    // Layer 1.5: Render Building Facades (only within visible screen + half-screen off-screen buffer on either side)
    for (const slot of this.slots) {
      if (slot.skipFacade && !slot.isCrossStreet) continue;
      const slotCenter = slot.facadeCenterX ?? slot.worldX;
      const halfSpan = ((slot.spanSlots || 1) * this.slotWidth) * 0.5;
      if (slotCenter + halfSpan < renderBounds.rawMinX || slotCenter - halfSpan > renderBounds.rawMaxX) continue;

      if (slot.isCrossStreet) {
        this.draw90DegreeCornerIntersection(ctx, slot, groundY);
      } else {
        this.drawBuildingFacadeSlot(ctx, slot, groundY);
      }
    }

    // Layer 1.5: Citizens, AI NPCs, and Player Character (on the sidewalk layer behind the curb-edge lamps, benches & trash cans)
    this.drawPedestrians(ctx, groundY);
    if (this.world.playerRole === 'businessman') {
      this.drawAIMayorNPC(ctx, groundY);
      this.drawAIPoliceNPC(ctx, groundY);
      this.drawAIJournalistNPC(ctx, groundY);
    } else if (this.world.playerRole === 'mayor') {
      this.drawAIBusinessmanNPC(ctx, groundY);
      this.drawAIPoliceNPC(ctx, groundY);
      this.drawAIJournalistNPC(ctx, groundY);
    } else if (this.world.playerRole === 'police') {
      this.drawAIMayorNPC(ctx, groundY);
      this.drawAIBusinessmanNPC(ctx, groundY);
      this.drawAIJournalistNPC(ctx, groundY);
    } else if (this.world.playerRole === 'journalist') {
      this.drawAIMayorNPC(ctx, groundY);
      this.drawAIBusinessmanNPC(ctx, groundY);
      this.drawAIPoliceNPC(ctx, groundY);
      this.drawJournalistStreetScoopOverlays(ctx, groundY);
    }
    const crossingInFrontOfCurb = this.crossingStreet && this.crossProgress > 0.15 && this.crossProgress < 0.85;
    if (!crossingInFrontOfCurb) {
      this.drawColoringBookMayor(ctx, this.mayorX, groundY);
    }
    this.drawSidewalkProps(ctx, groundY);
    if (crossingInFrontOfCurb) {
      this.drawColoringBookMayor(ctx, this.mayorX, groundY);
    }
    this.drawForegroundVehicles(ctx, groundY);

    ctx.restore();
    ctx.restore();

    // Render perfectly top-down City Minimap with Mayor's glowing #38bdf8 blue dot
    this.renderTopDownMinimap();
  }

  renderIndoorMayorOffice(ctx, W, H) {
    ctx.save();
    ctx.fillStyle = '#061224';
    ctx.fillRect(0, 0, W, H);

    // 1. Draw Full-Screen Mayor's Office Background PNG (Night or _day)
    const officeKey = this.getTimeOfDaySpriteKey('indoor_mayor_office');
    const officeImg = window.SPRITES?.buildings?.[officeKey];
    if (officeImg && officeImg.complete && officeImg.naturalWidth > 0) {
      ctx.drawImage(officeImg, 0, 0, W, H);
    }

    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);

    // 2. Interactive Hotspot 1: Left Wall Map ("MAP OF THE CITY")
    const mapNear = this.indoorMayorX <= 0.28;
    const mapHover = this.indoorHoveredTarget === 'wall_map';
    const mapActive = mapNear || mapHover;
    const mapX = Math.round(W * 0.020);
    const mapY = Math.round(H * 0.058);
    const mapW = Math.round(W * 0.188);
    const mapH = Math.round(H * 0.505);

    ctx.save();
    if (mapActive) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = mapHover ? 3 : 2;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = mapHover ? 18 : 10;
      ctx.strokeRect(mapX, mapY, mapW, mapH);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
      ctx.fillRect(mapX, mapY, mapW, mapH);
    } else {
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.22 + pulse * 0.18})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(mapX, mapY, mapW, mapH);
    }

    // Floating callout pill below Left Wall Map
    const mapLabel = mapActive ? '🗺 OPEN CITY MAP [Click / E]' : '🗺 MAP OF THE CITY [Click]';
    ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
    const mapTagW = Math.max(175, Math.ceil(ctx.measureText(mapLabel).width) + 18);
    const mapTagX = mapX + Math.round((mapW - mapTagW) * 0.5);
    const mapTagY = mapY + mapH + 8;
    ctx.fillStyle = mapActive ? 'rgba(8, 28, 56, 0.94)' : 'rgba(10, 22, 42, 0.82)';
    ctx.strokeStyle = mapActive ? '#7dd3fc' : 'rgba(56, 189, 248, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(mapTagX, mapTagY, mapTagW, 24);
    ctx.strokeRect(mapTagX, mapTagY, mapTagW, 24);
    ctx.fillStyle = mapActive ? '#ffffff' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(mapLabel, mapTagX + mapTagW * 0.5, mapTagY + 16);
    ctx.restore();

    // 2.5 Interactive Hotspot 1B: Desk Holo-Console (News Feed — pulses when Breaking Fake News is active!)
    const moNews = this.world.getCityNewsFeed();
    const newsNear = this.indoorMayorX > 0.25 && this.indoorMayorX <= 0.45;
    const newsHover = this.indoorHoveredTarget === 'news_console';
    const newsActive = newsNear || newsHover;
    const ncX = Math.round(W * 0.305);
    const ncY = Math.round(H * 0.520);
    const ncW = Math.round(W * 0.100);
    const ncH = Math.round(H * 0.215);

    ctx.save();
    if (moNews.isBreaking) {
      const breakPulse = 0.55 + 0.45 * Math.sin(this.time * 7);
      const breakCol = moNews.antiMayorFakeActive ? '#c084fc' : '#f43f5e';
      ctx.strokeStyle = breakCol;
      ctx.lineWidth = newsHover ? 3.2 : 2.4;
      ctx.shadowColor = breakCol;
      ctx.shadowBlur = 12 + breakPulse * 14;
      ctx.strokeRect(ncX, ncY, ncW, ncH);
      ctx.fillStyle = moNews.antiMayorFakeActive
        ? `rgba(192, 132, 252, ${0.10 + breakPulse * 0.14})`
        : `rgba(244, 63, 94, ${0.10 + breakPulse * 0.14})`;
      ctx.fillRect(ncX, ncY, ncW, ncH);
    } else if (newsActive) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = newsHover ? 2.6 : 1.8;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
      ctx.strokeRect(ncX, ncY, ncW, ncH);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(ncX, ncY, ncW, ncH);
    } else {
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.22 + pulse * 0.18})`;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(ncX, ncY, ncW, ncH);
    }

    const ncLabel = moNews.isBreaking
      ? '🔴 BREAKING NEWS [Click / E]'
      : (newsActive ? '📰 CLICK CONSOLE OR [E]: NEWS FEED' : '📰 City News Feed [Click]');
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const ncTagW = Math.max(150, Math.ceil(ctx.measureText(ncLabel).width) + 16);
    const ncTagX = Math.round(ncX + ncW * 0.5 - ncTagW * 0.5);
    const ncTagY = ncY - 30;
    ctx.fillStyle = moNews.isBreaking ? 'rgba(38, 10, 32, 0.94)' : (newsActive ? 'rgba(8, 28, 56, 0.94)' : 'rgba(10, 22, 42, 0.84)');
    ctx.strokeStyle = moNews.isBreaking ? '#e879f9' : (newsActive ? '#7dd3fc' : 'rgba(56, 189, 248, 0.6)');
    ctx.lineWidth = 1.6;
    ctx.fillRect(ncTagX, ncTagY, ncTagW, 23);
    ctx.strokeRect(ncTagX, ncTagY, ncTagW, 23);
    ctx.fillStyle = moNews.isBreaking ? '#fdf4ff' : (newsActive ? '#ffffff' : '#bae6fd');
    ctx.textAlign = 'center';
    ctx.fillText(ncLabel, ncTagX + ncTagW * 0.5, ncTagY + 15.5);
    ctx.restore();

    // 2.75 Interactive Hotspot 1C: Mayor's Executive Desk (Community & Commerce Menu — pink box)
    const deskNear = this.indoorMayorX > 0.44 && this.indoorMayorX <= 0.68;
    const deskHover = this.indoorHoveredTarget === 'community_desk';
    const deskActive = deskNear || deskHover;
    const dkX = Math.round(W * 0.435);
    const dkY = Math.round(H * 0.505);
    const dkW = Math.round(W * 0.250);
    const dkH = Math.round(H * 0.245);

    ctx.save();
    if (deskActive) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = deskHover ? 2.8 : 2.0;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 14;
      ctx.strokeRect(dkX, dkY, dkW, dkH);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(dkX, dkY, dkW, dkH);
    } else {
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.22 + pulse * 0.18})`;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(dkX, dkY, dkW, dkH);
    }

    const dkLabel = deskActive
      ? '🏛 CLICK DESK OR [E]: COMMUNITY MENU'
      : '🏛 Community Menu [Click Desk]';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const dkTagW = Math.max(165, Math.ceil(ctx.measureText(dkLabel).width) + 16);
    const dkTagX = Math.round(dkX + dkW * 0.5 - dkTagW * 0.5);
    const dkTagY = dkY - 28;
    ctx.fillStyle = deskActive ? 'rgba(8, 28, 56, 0.94)' : 'rgba(10, 22, 42, 0.84)';
    ctx.strokeStyle = deskActive ? '#7dd3fc' : 'rgba(56, 189, 248, 0.6)';
    ctx.lineWidth = 1.6;
    ctx.fillRect(dkTagX, dkTagY, dkTagW, 23);
    ctx.strokeRect(dkTagX, dkTagY, dkTagW, 23);
    ctx.fillStyle = deskActive ? '#ffffff' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(dkLabel, dkTagX + dkTagW * 0.5, dkTagY + 15.5);
    ctx.restore();

    // 3. Interactive Hotspot 2: Man on the Right (Election & Happiness Advisor)
    const advNear = this.indoorMayorX >= 0.56 && this.indoorMayorX <= 0.88;
    const advHover = this.indoorHoveredTarget === 'advisor';
    const advActive = advNear || advHover;
    const advX = Math.round(W * 0.752);
    const advY = Math.round(H * 0.410);
    const advW = Math.round(W * 0.102);
    const advH = Math.round(H * 0.520);

    ctx.save();
    if (advActive) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = advHover ? 2.5 : 1.8;
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 14;
      ctx.strokeRect(advX, advY, advW, advH);
    }

    const advLabel = advActive
      ? '📊 CLICK ADVISOR OR PRESS [E]: ELECTION & HAPPINESS MENU'
      : '📊 Campaign Advisor [Click for Election Details]';
    ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
    const advTagW = Math.max(190, Math.ceil(ctx.measureText(advLabel).width) + 18);
    const advTagX = Math.min(W - advTagW - 14, Math.max(14, Math.round(advX + advW * 0.5 - advTagW * 0.5)));
    const advTagY = advY - 32;
    ctx.fillStyle = advActive ? 'rgba(30, 24, 10, 0.94)' : 'rgba(10, 22, 42, 0.86)';
    ctx.strokeStyle = advActive ? '#fde047' : '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.fillRect(advTagX, advTagY, advTagW, 24);
    ctx.strokeRect(advTagX, advTagY, advTagW, 24);
    ctx.fillStyle = advActive ? '#fef08a' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(advLabel, advTagX + advTagW * 0.5, advTagY + 16);
    ctx.restore();

    // 4. Interactive Hotspot 3: Far Right Office Door (Exit to Street View)
    const doorNear = this.indoorMayorX > 0.88;
    const doorHover = this.indoorHoveredTarget === 'exit_door';
    const doorActive = doorNear || doorHover;
    if (doorActive) {
      const doorX = Math.round(W * 0.908);
      const doorY = Math.round(H * 0.250);
      const doorW = Math.round(W * 0.084);
      const doorH = Math.round(H * 0.690);
      ctx.save();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.2;
      ctx.shadowColor = '#4ade80';
      ctx.shadowBlur = 14;
      ctx.strokeRect(doorX, doorY, doorW, doorH);
      const doorLabel = '🚶 EXIT TO STREET [Click / E]';
      ctx.font = 'bold 11px "Segoe UI", sans-serif';
      const dw = Math.ceil(ctx.measureText(doorLabel).width) + 16;
      const dx = Math.min(W - dw - 10, doorX + doorW * 0.5 - dw * 0.5);
      ctx.fillStyle = 'rgba(10, 28, 42, 0.94)';
      ctx.fillRect(dx, doorY - 28, dw, 22);
      ctx.strokeRect(dx, doorY - 28, dw, 22);
      ctx.fillStyle = '#4ade80';
      ctx.textAlign = 'center';
      ctx.fillText(doorLabel, dx + dw * 0.5, doorY - 13);
      ctx.restore();
    }

    // 5. Draw Mayor Charles Running Back and Forth Across the Bottom Floor (lowered slightly on Y axis to sit nicely on the office floor)
    const mayorPx = Math.round(this.indoorMayorX * W);
    const mayorFootY = Math.round(H * 0.975);
    this.drawIndoorMayor(ctx, mayorPx, mayorFootY, H);

    ctx.restore();
  }

  renderIndoorPoliceHQ(ctx, W, H) {
    ctx.save();
    ctx.fillStyle = '#061224';
    ctx.fillRect(0, 0, W, H);

    // 1. Draw Full-Screen Police HQ Interior PNG (Night or _day)
    const hqKey = this.getTimeOfDaySpriteKey('indoor_police_hq');
    const hqImg = window.SPRITES?.buildings?.[hqKey];
    if (hqImg && hqImg.complete && hqImg.naturalWidth > 0) {
      ctx.drawImage(hqImg, 0, 0, W, H);
    }

    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
    const readyCases = (this.world.policePendingCases || []).filter(c => c.status === 'awaiting_chief').length;

    // 2. Hotspot 1: Left Wall Crime Map ("CRIME MAP")
    const mapNear = this.indoorMayorX <= 0.18;
    const mapHover = this.indoorHoveredTarget === 'police_crime_map';
    const mapActive = mapNear || mapHover;
    const mapX = Math.round(W * 0.012);
    const mapY = Math.round(H * 0.225);
    const mapW = Math.round(W * 0.148);
    const mapH = Math.round(H * 0.365);
    ctx.save();
    ctx.strokeStyle = mapActive ? '#38bdf8' : `rgba(56, 189, 248, ${0.22 + pulse * 0.18})`;
    ctx.lineWidth = mapActive ? (mapHover ? 3 : 2) : 1.5;
    if (mapActive) { ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = mapHover ? 18 : 10; ctx.fillStyle = 'rgba(56, 189, 248, 0.09)'; ctx.fillRect(mapX, mapY, mapW, mapH); }
    ctx.strokeRect(mapX, mapY, mapW, mapH);
    const mapLabel = mapActive ? '🗺 CLICK MAP OR [E]: CRIME MAP' : '🗺 Crime Map [Click]';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const mw = Math.max(138, Math.ceil(ctx.measureText(mapLabel).width) + 14);
    const mxTag = Math.max(10, Math.round(mapX + mapW * 0.5 - mw * 0.5));
    const myTag = mapY - 28;
    ctx.fillStyle = mapActive ? 'rgba(8, 28, 56, 0.94)' : 'rgba(10, 22, 42, 0.84)';
    ctx.strokeStyle = mapActive ? '#7dd3fc' : 'rgba(56, 189, 248, 0.6)';
    ctx.fillRect(mxTag, myTag, mw, 22);
    ctx.strokeRect(mxTag, myTag, mw, 22);
    ctx.fillStyle = mapActive ? '#ffffff' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(mapLabel, mxTag + mw * 0.5, myTag + 15);
    ctx.restore();

    // 3. Hotspot 2: Left-Center Wall NEWS TV Monitor (City News Feed)
    const newsNear = this.indoorMayorX > 0.18 && this.indoorMayorX <= 0.33;
    const newsHover = this.indoorHoveredTarget === 'police_news';
    const newsActive = newsNear || newsHover;
    const nwX = Math.round(W * 0.178);
    const nwY = Math.round(H * 0.280);
    const nwW = Math.round(W * 0.105);
    const nwH = Math.round(H * 0.145);
    ctx.save();
    ctx.strokeStyle = newsActive ? '#38bdf8' : `rgba(56, 189, 248, ${0.22 + pulse * 0.18})`;
    ctx.lineWidth = newsActive ? 2.4 : 1.4;
    ctx.strokeRect(nwX, nwY, nwW, nwH);
    const nwLabel = newsActive ? '📰 CLICK OR [E]: NEWS FEED' : '📰 News TV';
    ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
    const ntw = Math.max(106, Math.ceil(ctx.measureText(nwLabel).width) + 14);
    const ntx = Math.round(nwX + nwW * 0.5 - ntw * 0.5);
    const nty = nwY - 26;
    ctx.fillStyle = newsActive ? 'rgba(8, 28, 56, 0.94)' : 'rgba(10, 22, 42, 0.84)';
    ctx.strokeStyle = newsActive ? '#7dd3fc' : 'rgba(56, 189, 248, 0.6)';
    ctx.fillRect(ntx, nty, ntw, 21);
    ctx.strokeRect(ntx, nty, ntw, 21);
    ctx.fillStyle = newsActive ? '#ffffff' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(nwLabel, ntx + ntw * 0.5, nty + 14);
    ctx.restore();

    // 4. Hotspot 3: Center Oak-and-Steel Chief's Precinct Desk (4-Tab Command & Influence Window)
    const deskNear = this.indoorMayorX > 0.33 && this.indoorMayorX <= 0.64;
    const deskHover = this.indoorHoveredTarget === 'police_desk';
    const deskActive = deskNear || deskHover;
    const dkX = Math.round(W * 0.368);
    const dkY = Math.round(H * 0.555);
    const dkW = Math.round(W * 0.275);
    const dkH = Math.round(H * 0.305);
    ctx.save();
    ctx.strokeStyle = deskActive ? '#38bdf8' : `rgba(56, 189, 248, ${0.22 + pulse * 0.18})`;
    ctx.lineWidth = deskActive ? (deskHover ? 2.8 : 2.0) : 1.4;
    if (deskActive) { ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 14; ctx.fillStyle = 'rgba(56, 189, 248, 0.08)'; ctx.fillRect(dkX, dkY, dkW, dkH); }
    ctx.strokeRect(dkX, dkY, dkW, dkH);
    const dkLabel = deskActive ? '🚓 CLICK DESK OR [E]: CHIEF COMMAND & INFLUENCE' : '🚓 Chief Command Menu [Click Desk]';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const dtw = Math.max(185, Math.ceil(ctx.measureText(dkLabel).width) + 16);
    const dtx = Math.round(dkX + dkW * 0.5 - dtw * 0.5);
    const dty = dkY - 28;
    ctx.fillStyle = deskActive ? 'rgba(8, 28, 56, 0.94)' : 'rgba(10, 22, 42, 0.84)';
    ctx.strokeStyle = deskActive ? '#7dd3fc' : 'rgba(56, 189, 248, 0.6)';
    ctx.fillRect(dtx, dty, dtw, 23);
    ctx.strokeRect(dtx, dty, dtw, 23);
    ctx.fillStyle = deskActive ? '#ffffff' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(dkLabel, dtx + dtw * 0.5, dty + 15.5);
    ctx.restore();

    // 5. Hotspot 4: Right-Center Red-String Evidence Board (4-Tab Investigation Case Files)
    const detNear = this.indoorMayorX > 0.64 && this.indoorMayorX <= 0.87;
    const detHover = this.indoorHoveredTarget === 'police_detective';
    const detActive = detNear || detHover || readyCases > 0;
    const detX = Math.round(W * 0.630);
    const detY = Math.round(H * 0.370);
    const detW = Math.round(W * 0.222);
    const detH = Math.round(H * 0.275);
    ctx.save();
    if (detActive) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = detHover ? 2.5 : 1.8;
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = readyCases > 0 ? 18 : 12;
      ctx.strokeRect(detX, detY, detW, detH);
    }
    const detLabel = readyCases > 0
      ? `📋 ${readyCases} CASE REPORT${readyCases === 1 ? '' : 'S'} READY! [Click / E]`
      : (detActive ? '🔍 CLICK BOARD OR [E]: CASE FILES' : '🔍 Evidence Board [Case Files]');
    ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
    const dtw2 = Math.max(185, Math.ceil(ctx.measureText(detLabel).width) + 18);
    const dtx2 = Math.min(W - dtw2 - 14, Math.max(14, Math.round(detX + detW * 0.5 - dtw2 * 0.5)));
    const dty2 = detY - 30;
    ctx.fillStyle = detActive ? 'rgba(30, 24, 10, 0.94)' : 'rgba(10, 22, 42, 0.86)';
    ctx.strokeStyle = detActive ? '#fde047' : '#38bdf8';
    ctx.fillRect(dtx2, dty2, dtw2, 24);
    ctx.strokeRect(dtx2, dty2, dtw2, 24);
    ctx.fillStyle = detActive ? '#fef08a' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(detLabel, dtx2 + dtw2 * 0.5, dty2 + 16);
    ctx.restore();

    // 6. Hotspot 5: Far Right Steel EXIT Door (Exit to Street View)
    const doorNear = this.indoorMayorX > 0.87;
    const doorHover = this.indoorHoveredTarget === 'police_exit_door';
    const doorActive = doorNear || doorHover;
    if (doorActive) {
      const doorX = Math.round(W * 0.900);
      const doorY = Math.round(H * 0.265);
      const doorW = Math.round(W * 0.092);
      const doorH = Math.round(H * 0.620);
      ctx.save();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.2;
      ctx.shadowColor = '#4ade80';
      ctx.shadowBlur = 14;
      ctx.strokeRect(doorX, doorY, doorW, doorH);
      const doorLabel = '🚶 EXIT TO STREET [Click / E]';
      ctx.font = 'bold 11px "Segoe UI", sans-serif';
      const dw = Math.ceil(ctx.measureText(doorLabel).width) + 16;
      const dx = Math.min(W - dw - 10, doorX + doorW * 0.5 - dw * 0.5);
      ctx.fillStyle = 'rgba(10, 28, 42, 0.94)';
      ctx.fillRect(dx, doorY - 28, dw, 22);
      ctx.strokeRect(dx, doorY - 28, dw, 22);
      ctx.fillStyle = '#4ade80';
      ctx.textAlign = 'center';
      ctx.fillText(doorLabel, dx + dw * 0.5, doorY - 13);
      ctx.restore();
    }

    // 7. Draw Police Chief Walking Across the Precinct Floor
    const chiefPx = Math.round(this.indoorMayorX * W);
    const chiefFootY = Math.round(H * 0.975);
    this.drawIndoorMayor(ctx, chiefPx, chiefFootY, H);

    ctx.restore();
  }

  renderIndoorNewsHQ(ctx, W, H) {
    ctx.save();
    ctx.fillStyle = '#061224';
    ctx.fillRect(0, 0, W, H);

    // 1. Draw Full-Screen Cyberpunk Broadcast Newsroom Interior PNG (Night or _day)
    const hqKey = this.getTimeOfDaySpriteKey('indoor_news_hq');
    const hqImg = window.SPRITES?.buildings?.[hqKey];
    if (hqImg && hqImg.complete && hqImg.naturalWidth > 0) {
      ctx.drawImage(hqImg, 0, 0, W, H);
    }

    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
    const leadsN = (this.world.journalistReadyStories || []).length;

    // 2. Hotspot 1: Left Wall CITY PULSE Map
    const mapActive = this.indoorMayorX <= 0.18 || this.indoorHoveredTarget === 'news_pulse_map';
    const mapX = Math.round(W * 0.015), mapY = Math.round(H * 0.215), mapW = Math.round(W * 0.150), mapH = Math.round(H * 0.425);
    ctx.save();
    ctx.strokeStyle = mapActive ? '#38bdf8' : `rgba(56, 189, 248, ${0.24 + pulse * 0.2})`;
    ctx.lineWidth = mapActive ? 2.5 : 1.5;
    if (mapActive) { ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 14; }
    ctx.strokeRect(mapX, mapY, mapW, mapH);
    const mLbl = mapActive ? '🗺 CLICK OR [E]: CITY PULSE MAP' : '🗺 City Pulse Map [Click]';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const mw = Math.max(140, Math.ceil(ctx.measureText(mLbl).width) + 14);
    ctx.fillStyle = mapActive ? 'rgba(8, 28, 56, 0.94)' : 'rgba(10, 22, 42, 0.85)';
    ctx.fillRect(mapX + 4, mapY - 28, mw, 22);
    ctx.strokeRect(mapX + 4, mapY - 28, mw, 22);
    ctx.fillStyle = mapActive ? '#ffffff' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(mLbl, mapX + 4 + mw * 0.5, mapY - 13);
    ctx.restore();

    // 3. Hotspot 2: Left-Center ON AIR Monitor (News Feed)
    const monActive = (this.indoorMayorX > 0.18 && this.indoorMayorX <= 0.33) || this.indoorHoveredTarget === 'news_monitor';
    const nwX = Math.round(W * 0.178), nwY = Math.round(H * 0.272), nwW = Math.round(W * 0.115), nwH = Math.round(H * 0.150);
    ctx.save();
    ctx.strokeStyle = monActive ? '#fde047' : `rgba(56, 189, 248, ${0.22 + pulse * 0.18})`;
    ctx.lineWidth = monActive ? 2.4 : 1.4;
    ctx.strokeRect(nwX, nwY, nwW, nwH);
    const nLbl = monActive ? '📺 CLICK OR [E]: LIVE NEWS FEED' : '📺 On-Air Feed';
    ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
    const ntw = Math.max(110, Math.ceil(ctx.measureText(nLbl).width) + 14);
    const ntx = Math.round(nwX + nwW * 0.5 - ntw * 0.5);
    ctx.fillStyle = monActive ? 'rgba(30, 24, 10, 0.94)' : 'rgba(10, 22, 42, 0.85)';
    ctx.fillRect(ntx, nwY - 26, ntw, 21);
    ctx.strokeRect(ntx, nwY - 26, ntw, 21);
    ctx.fillStyle = monActive ? '#fef08a' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(nLbl, ntx + ntw * 0.5, nwY - 12);
    ctx.restore();

    // 4. Hotspot 3: Center Editor-in-Chief Broadcast Desk (4-Tab Newsroom Command & Kingmaker Modal)
    const dkActive = (this.indoorMayorX > 0.33 && this.indoorMayorX <= 0.64) || this.indoorHoveredTarget === 'news_desk';
    const dkX = Math.round(W * 0.358), dkY = Math.round(H * 0.575), dkW = Math.round(W * 0.285), dkH = Math.round(H * 0.275);
    ctx.save();
    ctx.strokeStyle = dkActive ? '#38bdf8' : `rgba(56, 189, 248, ${0.24 + pulse * 0.18})`;
    ctx.lineWidth = dkActive ? 2.6 : 1.4;
    if (dkActive) { ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 14; }
    ctx.strokeRect(dkX, dkY, dkW, dkH);
    const dLbl = dkActive ? '📰 CLICK DESK OR [E]: NEWSROOM COMMAND & INFLUENCE' : '📰 Editor Command Desk [Click]';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const dtw = Math.max(195, Math.ceil(ctx.measureText(dLbl).width) + 16);
    const dtx = Math.round(dkX + dkW * 0.5 - dtw * 0.5);
    ctx.fillStyle = dkActive ? 'rgba(8, 28, 56, 0.94)' : 'rgba(10, 22, 42, 0.85)';
    ctx.fillRect(dtx, dkY - 28, dtw, 23);
    ctx.strokeRect(dtx, dkY - 28, dtw, 23);
    ctx.fillStyle = dkActive ? '#ffffff' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(dLbl, dtx + dtw * 0.5, dkY - 12.5);
    ctx.restore();

    // 5. Hotspot 4: Right-Center Storyboard & Press Notebook Wall
    const bdActive = (this.indoorMayorX > 0.64 && this.indoorMayorX <= 0.87) || this.indoorHoveredTarget === 'news_board' || leadsN > 0;
    const bdX = Math.round(W * 0.630), bdY = Math.round(H * 0.370), bdW = Math.round(W * 0.225), bdH = Math.round(H * 0.265);
    ctx.save();
    if (bdActive) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.2;
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = leadsN > 0 ? 16 : 10;
      ctx.strokeRect(bdX, bdY, bdW, bdH);
    }
    const bLbl = leadsN > 0 ? `📰 ${leadsN} STOR${leadsN === 1 ? 'Y' : 'IES'} READY TO PUBLISH! [Click / E]` : '📰 Storyboard Wall [Publishing Queue]';
    ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
    const btw = Math.max(190, Math.ceil(ctx.measureText(bLbl).width) + 18);
    const btx = Math.min(W - btw - 14, Math.max(14, Math.round(bdX + bdW * 0.5 - btw * 0.5)));
    ctx.fillStyle = bdActive ? 'rgba(30, 24, 10, 0.94)' : 'rgba(10, 22, 42, 0.86)';
    ctx.strokeStyle = bdActive ? '#fde047' : '#38bdf8';
    ctx.fillRect(btx, bdY - 30, btw, 24);
    ctx.strokeRect(btx, bdY - 30, btw, 24);
    ctx.fillStyle = bdActive ? '#fef08a' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(bLbl, btx + btw * 0.5, bdY - 14);
    ctx.restore();

    // 6. Hotspot 5: Far-Right Armored EXIT Door
    if (this.indoorMayorX > 0.87 || this.indoorHoveredTarget === 'news_exit_door') {
      const doorX = Math.round(W * 0.892), doorY = Math.round(H * 0.225), doorW = Math.round(W * 0.100), doorH = Math.round(H * 0.660);
      ctx.save();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.2;
      ctx.shadowColor = '#4ade80';
      ctx.shadowBlur = 14;
      ctx.strokeRect(doorX, doorY, doorW, doorH);
      const dExit = '🚶 EXIT TO STREET [Click / E]';
      ctx.font = 'bold 11px "Segoe UI", sans-serif';
      const dw = Math.ceil(ctx.measureText(dExit).width) + 16;
      const dx = Math.min(W - dw - 10, doorX + doorW * 0.5 - dw * 0.5);
      ctx.fillStyle = 'rgba(10, 28, 42, 0.94)';
      ctx.fillRect(dx, doorY - 28, dw, 22);
      ctx.strokeRect(dx, doorY - 28, dw, 22);
      ctx.fillStyle = '#4ade80';
      ctx.textAlign = 'center';
      ctx.fillText(dExit, dx + dw * 0.5, doorY - 13);
      ctx.restore();
    }

    // 7. Draw Journalist Walking Across Newsroom Floor
    const jourPx = Math.round(this.indoorMayorX * W);
    const jourFootY = Math.round(H * 0.975);
    this.drawIndoorMayor(ctx, jourPx, jourFootY, H);
    ctx.restore();
  }

  renderIndoorBusinessHome(ctx, W, H) {
    ctx.save();
    ctx.fillStyle = '#061224';
    ctx.fillRect(0, 0, W, H);

    // 1. Draw Full-Screen Business Home Background PNG based on Business Man's cash tier (Night or _day):
    //    <= $500,000 -> Poor | $500,000.01 - $5,000,000 -> Mid | > $5,000,000 -> Rich
    const homeSpriteKey = this.getTimeOfDaySpriteKey(this.getBusinessHomeSpriteKey());
    const homeImg = window.SPRITES?.buildings?.[homeSpriteKey];
    if (homeImg && homeImg.complete && homeImg.naturalWidth > 0) {
      ctx.drawImage(homeImg, 0, 0, W, H);
    }

    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);

    // 2. Interactive Hotspot 1: Left Door -> Business Man's City Map
    const leftNear = this.indoorMayorX <= 0.20;
    const leftHover = this.indoorHoveredTarget === 'bm_left_door';
    const leftActive = leftNear || leftHover;
    const leftX = Math.round(W * 0.004);
    const leftY = Math.round(H * 0.148);
    const leftW = Math.round(W * 0.110);
    const leftH = Math.round(H * 0.815);

    ctx.save();
    if (leftActive) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = leftHover ? 3 : 2.2;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = leftHover ? 18 : 12;
      ctx.strokeRect(leftX, leftY, leftW, leftH);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(leftX, leftY, leftW, leftH);
    } else {
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.20 + pulse * 0.16})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(leftX, leftY, leftW, leftH);
    }

    const leftLabel = '🗺 REAL ESTATE MAP [E]';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const lw = Math.max(136, Math.ceil(ctx.measureText(leftLabel).width) + 16);
    const lx = Math.max(10, Math.round(leftX + leftW * 0.5 - lw * 0.5));
    const ly = Math.max(82, leftY - 28);
    ctx.fillStyle = leftActive ? 'rgba(8, 28, 56, 0.94)' : 'rgba(10, 22, 42, 0.84)';
    ctx.strokeStyle = leftActive ? '#7dd3fc' : 'rgba(56, 189, 248, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(lx, ly, lw, 23);
    ctx.strokeRect(lx, ly, lw, 23);
    ctx.fillStyle = leftActive ? '#ffffff' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(leftLabel, lx + lw * 0.5, ly + 15.5);
    ctx.restore();

    // 2.5 Interactive Hotspot 1B: Living Room TV (News Feed — pulses when Pro-Mayor or Anti-Mayor Fake News is active!)
    const bmNews = this.world.getCityNewsFeed();
    const tvNear = this.indoorMayorX > 0.16 && this.indoorMayorX <= 0.34;
    const tvHover = this.indoorHoveredTarget === 'bm_tv';
    const tvActive = tvNear || tvHover;
    const tvX = Math.round(W * 0.180);
    const tvY = Math.round(H * 0.435);
    const tvW = Math.round(W * 0.125);
    const tvH = Math.round(H * 0.225);

    ctx.save();
    if (bmNews.isBreaking) {
      const breakPulse = 0.55 + 0.45 * Math.sin(this.time * 7);
      const breakCol = bmNews.antiMayorFakeActive ? '#c084fc' : '#f43f5e';
      ctx.strokeStyle = breakCol;
      ctx.lineWidth = tvHover ? 3.2 : 2.4;
      ctx.shadowColor = breakCol;
      ctx.shadowBlur = 12 + breakPulse * 14;
      ctx.strokeRect(tvX, tvY, tvW, tvH);
      ctx.fillStyle = bmNews.antiMayorFakeActive
        ? `rgba(192, 132, 252, ${0.12 + breakPulse * 0.16})`
        : `rgba(244, 63, 94, ${0.12 + breakPulse * 0.16})`;
      ctx.fillRect(tvX, tvY, tvW, tvH);
    } else if (tvActive) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = tvHover ? 2.6 : 1.8;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
      ctx.strokeRect(tvX, tvY, tvW, tvH);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(tvX, tvY, tvW, tvH);
    } else {
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.22 + pulse * 0.18})`;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(tvX, tvY, tvW, tvH);
    }

    const tvLabel = bmNews.isBreaking
      ? '📺 BREAKING NEWS [Click / E]'
      : (tvActive ? '📺 CLICK TV OR [E]: NEWS FEED' : '📺 City News TV [Click]');
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const tvTagW = Math.max(145, Math.ceil(ctx.measureText(tvLabel).width) + 16);
    const tvTagX = Math.round(tvX + tvW * 0.5 - tvTagW * 0.5);
    const tvTagY = tvY - 30;
    ctx.fillStyle = bmNews.isBreaking ? 'rgba(38, 10, 32, 0.94)' : (tvActive ? 'rgba(8, 28, 56, 0.94)' : 'rgba(10, 22, 42, 0.84)');
    ctx.strokeStyle = bmNews.isBreaking ? '#e879f9' : (tvActive ? '#7dd3fc' : 'rgba(56, 189, 248, 0.6)');
    ctx.lineWidth = 1.6;
    ctx.fillRect(tvTagX, tvTagY, tvTagW, 23);
    ctx.strokeRect(tvTagX, tvTagY, tvTagW, 23);
    ctx.fillStyle = bmNews.isBreaking ? '#fdf4ff' : (tvActive ? '#ffffff' : '#bae6fd');
    ctx.textAlign = 'center';
    ctx.fillText(tvLabel, tvTagX + tvTagW * 0.5, tvTagY + 15.5);
    ctx.restore();

    // 3. Interactive Hotspot 2: Tablet on the Coffee Table -> Run for Mayor & Executive Options
    const tabNear = this.indoorMayorX >= 0.36 && this.indoorMayorX <= 0.64;
    const tabHover = this.indoorHoveredTarget === 'bm_tablet';
    const tabActive = tabNear || tabHover;
    const tabX = Math.round(W * 0.465);
    const tabY = Math.round(H * 0.698);
    const tabW = Math.round(W * 0.056);
    const tabH = Math.round(H * 0.066);

    ctx.save();
    ctx.strokeStyle = tabActive ? '#fde047' : `rgba(56, 189, 248, ${0.42 + pulse * 0.35})`;
    ctx.lineWidth = tabActive ? 2.5 : 1.8;
    ctx.shadowColor = tabActive ? '#fde047' : '#38bdf8';
    ctx.shadowBlur = tabActive ? 16 : 8;
    ctx.strokeRect(tabX, tabY, tabW, tabH);
    if (tabActive) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.12)';
      ctx.fillRect(tabX, tabY, tabW, tabH);
    }

    const tabLabel = tabActive
      ? '📱 CLICK TABLET OR PRESS [E]: RUN FOR MAYOR & OPTIONS'
      : '📱 Executive Tablet [Click / E]';
    ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
    const tw = Math.max(185, Math.ceil(ctx.measureText(tabLabel).width) + 18);
    const tx = Math.round(tabX + tabW * 0.5 - tw * 0.5);
    const ty = tabY - 34;
    ctx.fillStyle = tabActive ? 'rgba(30, 24, 10, 0.94)' : 'rgba(10, 22, 42, 0.88)';
    ctx.strokeStyle = tabActive ? '#fde047' : '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.fillRect(tx, ty, tw, 24);
    ctx.strokeRect(tx, ty, tw, 24);
    ctx.fillStyle = tabActive ? '#fef08a' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(tabLabel, tx + tw * 0.5, ty + 16);
    ctx.restore();

    // 4. Interactive Hotspot 3: Right Door -> Exit back to Street View
    const rightNear = this.indoorMayorX >= 0.84;
    const rightHover = this.indoorHoveredTarget === 'bm_right_door';
    const rightActive = rightNear || rightHover;
    const rightX = Math.round(W * 0.892);
    const rightY = Math.round(H * 0.180);
    const rightW = Math.round(W * 0.102);
    const rightH = Math.round(H * 0.785);

    ctx.save();
    if (rightActive) {
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = rightHover ? 2.8 : 2.2;
      ctx.shadowColor = '#4ade80';
      ctx.shadowBlur = 14;
      ctx.strokeRect(rightX, rightY, rightW, rightH);
      ctx.fillStyle = 'rgba(74, 222, 128, 0.08)';
      ctx.fillRect(rightX, rightY, rightW, rightH);
    } else {
      ctx.strokeStyle = `rgba(74, 222, 128, ${0.20 + pulse * 0.16})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rightX, rightY, rightW, rightH);
    }

    const rightLabel = rightActive ? '🚶 EXIT TO STREET [Click / E]' : '🚶 STREET DOOR';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const rw = Math.ceil(ctx.measureText(rightLabel).width) + 16;
    const rx = Math.min(W - rw - 10, Math.round(rightX + rightW * 0.5 - rw * 0.5));
    const ry = Math.max(82, rightY - 28);
    ctx.fillStyle = rightActive ? 'rgba(10, 28, 42, 0.94)' : 'rgba(10, 22, 42, 0.84)';
    ctx.strokeStyle = rightActive ? '#4ade80' : 'rgba(74, 222, 128, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(rx, ry, rw, 23);
    ctx.strokeRect(rx, ry, rw, 23);
    ctx.fillStyle = rightActive ? '#4ade80' : '#bbf7d0';
    ctx.textAlign = 'center';
    ctx.fillText(rightLabel, rx + rw * 0.5, ry + 15.5);
    ctx.restore();

    // 5. Draw Business Man Running Back and Forth Across the Bottom Floor (exact same scale & footY as Mayor's Office)
    const playerPx = Math.round(this.indoorMayorX * W);
    const playerFootY = Math.round(H * 0.975);
    this.drawIndoorMayor(ctx, playerPx, playerFootY, H);

    ctx.restore();
  }

  drawIndoorMayor(ctx, x, footY, H) {
    const frameKey = this.mayorFrame || 'R';
    const frameImg = window.SPRITES?.mayor?.[frameKey];
    const isIdleOrTransition = frameKey === 'R' || frameKey === 'L';
    // Advisor spans ~0.515 * H (from y=0.415*H to y=0.930*H).
    // At base 1.0x street scale, the visible Mayor character is 90px tall, so (H * 0.51) / 90 (~2.45x larger than H/430) matches the Advisor's height!
    const scaleFactor = (H * 0.51) / 90;

    ctx.save();
    ctx.translate(x, footY);

    if (!frameImg || !frameImg.complete || !frameImg.naturalWidth || isIdleOrTransition) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.ellipse(0, 2, 26 * (scaleFactor * 0.45), 7 * (scaleFactor * 0.45), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
      ctx.save();
      ctx.shadowColor = 'rgba(56, 189, 248, 0.55)';
      ctx.shadowBlur = 8;
      this.drawMayorSpriteNormalized(ctx, frameImg, frameKey, scaleFactor);
      ctx.restore();
    }

    // Status tag beside Player's feet
    const isBM = this.world.playerRole === 'businessman';
    const roleTitle = isBM
      ? `Executive ${this.world.businessmanName || 'Vance'}`
      : `Mayor ${this.world.mayorName || 'Charles'}`;
    const mayorLabel = `${roleTitle}: ${this.mayorActivity}`;
    ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
    const tagW = Math.max(155, Math.ceil(ctx.measureText(mayorLabel).width) + 16);
    const tagX = x > (this.canvas.width * 0.72) ? -tagW - 36 : 36;
    ctx.fillStyle = 'rgba(10, 22, 44, 0.9)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.fillRect(tagX, -24, tagW, 22);
    ctx.strokeRect(tagX, -24, tagW, 22);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(mayorLabel, tagX + 8, -9);

    ctx.restore();
  }

  renderTopDownMinimap() {
    const miniCanvas = document.getElementById('street-minimap-canvas');
    if (!miniCanvas) return;
    const mCtx = miniCanvas.getContext('2d');
    const W = miniCanvas.width;
    const H = miniCanvas.height;

    const mayorPos = this.getMayorGridPos();
    const viewSpan = 22; // 22x22 city tiles centered on the Mayor for crisp top-down clarity
    const cellW = W / viewSpan;
    const cellH = H / viewSpan;
    const startX = mayorPos.roadX - viewSpan * 0.5;
    const startY = mayorPos.roadY - viewSpan * 0.5;

    mCtx.fillStyle = '#030814';
    mCtx.fillRect(0, 0, W, H);

    const minGX = Math.floor(startX) - 1;
    const maxGX = Math.ceil(startX + viewSpan) + 1;
    const minGY = Math.floor(startY) - 1;
    const maxGY = Math.ceil(startY + viewSpan) + 1;

    // 1. Draw Top-Down Terrain, Roads & Building Footprints
    for (let gy = minGY; gy <= maxGY; gy++) {
      for (let gx = minGX; gx <= maxGX; gx++) {
        const t = this.world.getTile(gx, gy);
        const px = (gx - startX) * cellW;
        const py = (gy - startY) * cellH;
        if (!t) continue;

        let col = '#071b24';
        if (t.terrain === 'river' || t.terrain === 'lake') col = '#0284c7';
        else if (t.terrain === 'forest') col = '#064e3b';

        if (t.building) {
          const b = t.building;
          if (this.world.hasRail(t)) col = '#a855f7'; // Purple for raised rail on the minimap
          else if (b.category === 'roads') col = '#475569';
          else if (b.category === 'zones') {
            if (b.zoneType === 'res') col = b.level === 4 ? '#fef08a' : '#4ade80';
            else if (b.zoneType === 'comm') col = b.level === 4 ? '#f0abfc' : '#2563eb';
            else col = '#fbbf24';
          } else if (b.id === 'city_hall') col = '#e879f9';
          else if (b.id === 'school' || b.id === 'university') col = '#fb7185';
          else if (b.id === 'fire') col = '#ef4444';
          else if (b.id === 'police') col = '#60a5fa';
          else if (b.id === 'park') col = '#22c55e';
          else if (b.category === 'power') col = '#facc15';
          else col = '#c084fc';
        } else if (this.world.hasRail(t)) {
          col = '#a855f7';
        }

        mCtx.fillStyle = col;
        mCtx.fillRect(px, py, Math.ceil(cellW), Math.ceil(cellH));

        // Highlight Player-Owned Businesses and Home Residence on top-down minimap
        if (t.building && t.building.ownedByPlayer) {
          mCtx.strokeStyle = t.building.businessEthics === 'corrupt' ? '#f43f5e' : '#10b981';
          mCtx.lineWidth = 1.8;
          mCtx.strokeRect(px + 0.5, py + 0.5, cellW - 1, cellH - 1);
        } else if (t.building && t.building.isHomeResidence && this.world.playerRole === 'businessman') {
          mCtx.strokeStyle = '#facc15';
          mCtx.lineWidth = 1.8;
          mCtx.strokeRect(px + 0.5, py + 0.5, cellW - 1, cellH - 1);
        } else if (t.building && t.building.category !== 'roads') {
          mCtx.strokeStyle = 'rgba(2, 6, 23, 0.55)';
          mCtx.lineWidth = 0.7;
          mCtx.strokeRect(px, py, cellW, cellH);
        }
      }
    }

    // 2. Highlight Crosswalk Stripes on the active street corridor in top-down view
    const fwdVecs = [
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: -1 }
    ];
    const fwd = fwdVecs[this.heading];
    mCtx.fillStyle = 'rgba(224, 242, 254, 0.85)';
    for (const cwSlot of this.crosswalkSlots) {
      const cwgx = this.streetOrigin.x + fwd.dx * cwSlot;
      const cwgy = this.streetOrigin.y + fwd.dy * cwSlot;
      const cwPx = (cwgx - startX) * cellW;
      const cwPy = (cwgy - startY) * cellH;
      mCtx.fillRect(cwPx + cellW * 0.2, cwPy + cellH * 0.2, cellW * 0.6, cellH * 0.6);
    }

    // 2.5 Draw AI Mayor, AI Business Man, AI Police Chief & AI Journalist NPC dots on top-down minimap
    const npcDots = [];
    if (this.world.playerRole !== 'mayor') {
      if (this.aiMayorNPC) npcDots.push({ npc: this.aiMayorNPC, corrupt: this.world.aiMayorAlignment === 'corrupt' });
    }
    if (this.world.playerRole !== 'businessman') {
      if (this.aiBusinessmanNPC) npcDots.push({ npc: this.aiBusinessmanNPC, corrupt: this.world.aiBusinessmanAlignment === 'corrupt' });
    }
    if (this.world.playerRole !== 'police') {
      if (this.aiPoliceNPC) npcDots.push({ npc: this.aiPoliceNPC, corrupt: this.world.aiPoliceAlignment === 'corrupt', isPolice: true });
    }
    if (this.world.playerRole !== 'journalist') {
      if (this.aiJournalistNPC) npcDots.push({ npc: this.aiJournalistNPC, corrupt: this.world.aiJournalistAlignment === 'corrupt', isJournalist: true });
    }
    for (const entry of npcDots) {
      if (!Number.isFinite(entry.npc.gx) || !Number.isFinite(entry.npc.gy)) continue;
      const npcGX = entry.npc.gx;
      const npcGY = entry.npc.gy;
      const npcPx = (npcGX + 0.5 - startX) * cellW;
      const npcPy = (npcGY + 0.5 - startY) * cellH;
      if (npcPx < -6 || npcPx > W + 6 || npcPy < -6 || npcPy > H + 6) continue;
      mCtx.save();
      mCtx.fillStyle = entry.corrupt ? '#a855f7' : (entry.isPolice ? '#38bdf8' : (entry.isJournalist ? '#22d3ee' : '#facc15'));
      mCtx.strokeStyle = '#ffffff';
      mCtx.lineWidth = 1.2;
      mCtx.beginPath();
      mCtx.arc(npcPx, npcPy, 3.3, 0, Math.PI * 2);
      mCtx.fill();
      mCtx.stroke();
      mCtx.restore();
    }

    // 2.6 Draw Journalist Active Story Hotspot beacons on Street Top-Down Minimap
    if (this.world.playerRole === 'journalist') {
      const hsPulse = 0.5 + 0.5 * Math.sin(this.time * 5.2);
      for (const st of (this.world.journalistActiveStories || [])) {
        if (!st) continue;
        const list = st.currentHotspots || (st.currentHotspot ? [st.currentHotspot] : []);
        for (const hs of list) {
          if (!hs) continue;
          const hsPx = (hs.originX + 0.5 - startX) * cellW;
          const hsPy = (hs.originY + 0.5 - startY) * cellH;
          if (hsPx < -8 || hsPx > W + 8 || hsPy < -8 || hsPy > H + 8) continue;
          const col = st.color || '#fde047';
          mCtx.save();
          mCtx.strokeStyle = col;
          mCtx.fillStyle = col;
          mCtx.lineWidth = 1.5;
          mCtx.beginPath();
          mCtx.arc(hsPx, hsPy, 4.0 + hsPulse * 2.0, 0, Math.PI * 2);
          mCtx.stroke();
          mCtx.beginPath();
          mCtx.arc(hsPx, hsPy, 2.3, 0, Math.PI * 2);
          mCtx.fill();
          mCtx.restore();
        }
      }
    }

    // 3. Draw Mayor's Moving Blue Dot (matching the #38bdf8 glowing ring under his feet when standing still)
    const dotX = (mayorPos.x + 0.5 - startX) * cellW;
    const dotY = (mayorPos.y + 0.5 - startY) * cellH;

    mCtx.save();
    // Outer pulsing cyan-blue ring & glow (matches drawColoringBookMayor idle foot ring: #38bdf8 / rgba(56, 189, 248, 0.22))
    mCtx.shadowColor = '#38bdf8';
    mCtx.shadowBlur = 10;
    mCtx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    mCtx.strokeStyle = '#38bdf8';
    mCtx.lineWidth = 1.6;
    mCtx.beginPath();
    mCtx.arc(dotX, dotY, 6.2, 0, Math.PI * 2);
    mCtx.fill();
    mCtx.stroke();

    // Inner bright #38bdf8 blue dot with #bae6fd highlight
    mCtx.fillStyle = '#38bdf8';
    mCtx.beginPath();
    mCtx.arc(dotX, dotY, 3.6, 0, Math.PI * 2);
    mCtx.fill();

    mCtx.fillStyle = '#e0f2fe';
    mCtx.beginPath();
    mCtx.arc(dotX - 0.8, dotY - 0.8, 1.3, 0, Math.PI * 2);
    mCtx.fill();
    mCtx.restore();
  }

  // Helper: positive modulo for seamless infinite horizontal parallax wrapping
  wrapOffset(val, span) {
    if (!span || span <= 0) return 0;
    return ((val % span) + span) % span;
  }

  // ==================== LAYER 4: SKY BACKDROP (Parallax: 0.05x) ====================
  drawSkyAndBlueprintGrid(ctx, W, H, groundY) {
    const skyDay = window.SPRITES?.buildings['bg_sky_day'];
    const skyKey = this.daylightMode && skyDay?.complete && skyDay.naturalWidth > 0
      ? 'bg_sky_day'
      : 'bg_sky';
    const bgSky = window.SPRITES?.buildings[skyKey];

    if (bgSky && bgSky.complete && bgSky.naturalWidth > 0) {
      const crop = window.SPRITES.crops?.[skyKey] || { sx: 0, sy: 0, sw: bgSky.naturalWidth, sh: bgSky.naturalHeight };
      const drawH = Math.max(groundY + 80, Math.round(H * 0.85));
      const drawW = Math.round((drawH / crop.sh) * crop.sw);
      const offsetX = this.wrapOffset(-(this.cameraX * 0.05), drawW);

      for (let x = offsetX - drawW; x < W + drawW; x += drawW - 1) {
        ctx.drawImage(bgSky, crop.sx, crop.sy, crop.sw, crop.sh, Math.floor(x), 0, drawW, drawH);
      }
      return;
    }
  }

  // ==================== LAYER 3: DISTANT SKYLINE (Parallax: 0.18x) ====================
  drawFarSkylineParallax(ctx, W, H, groundY) {
    const skylineDay = window.SPRITES?.buildings['bg_skyline_far_day'];
    const skylineKey = this.daylightMode && skylineDay?.complete && skylineDay.naturalWidth > 0
      ? 'bg_skyline_far_day'
      : 'bg_skyline_far';
    const bgSkyline = window.SPRITES?.buildings[skylineKey];
    const parallaxFactor = 0.18;

    if (bgSkyline && bgSkyline.complete && bgSkyline.naturalWidth > 0) {
      const crop = window.SPRITES.crops?.[skylineKey] || {
        sx: 0,
        sy: 0,
        sw: bgSkyline.naturalWidth,
        sh: bgSkyline.naturalHeight
      };
      // Scale distant skyline so tall towers reach high into the upper sky and base sits flush at groundY + 12
      const drawH = Math.round(groundY * 0.94);
      const drawW = Math.round((drawH / crop.sh) * crop.sw);
      const drawY = groundY + 12 - drawH;
      const offsetX = this.wrapOffset(-(this.cameraX * parallaxFactor), drawW);

      for (let x = offsetX - drawW; x < W + drawW; x += drawW - 1) {
        ctx.drawImage(
          bgSkyline,
          crop.sx,
          crop.sy,
          crop.sw,
          crop.sh,
          Math.floor(x),
          drawY,
          drawW,
          drawH
        );
      }
    }
  }

  // ==================== LAYER 2A: ELEVATED TRAIN VIADUCT (Parallax: 0.35x) ====================
  drawElevatedTrainParallax(ctx, W, H, groundY) {
    const trainDay = window.SPRITES?.buildings['bg_train_day'];
    const viaduct = window.SPRITES?.buildings['bg_train_viaduct'];
    const viaductKey = this.daylightMode && trainDay?.complete && trainDay.naturalWidth > 0
      ? 'bg_train_day'
      : (viaduct?.complete && viaduct.naturalWidth > 0 ? 'bg_train_viaduct' : 'bg_train');
    const bgTrain = window.SPRITES?.buildings[viaductKey];
    const parallaxFactor = 0.35;
    const parallaxX = -(this.cameraX * parallaxFactor);

    if (bgTrain && bgTrain.complete && bgTrain.naturalWidth > 0) {
      const crop = window.SPRITES.crops?.[viaductKey] || {
        sx: 0,
        sy: 230,
        sw: bgTrain.naturalWidth,
        sh: bgTrain.naturalHeight - 230
      };
      // Scale viaduct & piers so the piers rest on groundY + 8 and the elevated rail deck sits right above 2-story storefronts
      const drawH = Math.round(groundY * 0.74);
      const drawW = Math.round((drawH / crop.sh) * crop.sw);
      const drawY = groundY + 8 - drawH;
      const offsetX = this.wrapOffset(parallaxX, drawW);

      for (let x = offsetX - drawW; x < W + drawW; x += drawW - 1) {
        ctx.drawImage(
          bgTrain,
          crop.sx,
          crop.sy,
          crop.sw,
          crop.sh,
          Math.floor(x),
          drawY,
          drawW,
          drawH
        );
      }
    }
  }

  // ==================== LAYER 2B: POWER LINES & PYLONS (Parallax: 0.44x) ====================
  drawBackgroundPowerPylons(ctx, W, H, groundY) {
    const powerImg = window.SPRITES?.buildings['bg_power_lines'];
    if (!powerImg || !powerImg.complete || powerImg.naturalWidth === 0) return;

    const crop = window.SPRITES.crops?.['bg_power_lines'] || {
      sx: 1360,
      sy: 230,
      sw: 1390,
      sh: 1208
    };
    const parallaxFactor = 0.44;
    const drawH = Math.round(groundY * 0.74);
    const drawW = Math.round((drawH / crop.sh) * crop.sw);
    const drawY = groundY + 8 - drawH;
    const span = drawW * 2.4;
    const offsetX = this.wrapOffset(-(this.cameraX * parallaxFactor) + 520, span);

    for (let x = offsetX - span; x < W + span; x += span) {
      ctx.drawImage(
        powerImg,
        crop.sx,
        crop.sy,
        crop.sw,
        crop.sh,
        Math.floor(x),
        drawY,
        drawW,
        drawH
      );
    }
  }

  // ==================== LAYER 1: SIDEWALK & STREET DECK (SPRITE-BLITTED) ====================
  drawSidewalkAndRoad(ctx, W, H, groundY) {
    const curbMid = window.SPRITES?.buildings['curb_mid'];
    const curbLeft = window.SPRITES?.buildings['curb_left'];
    const curbRight = window.SPRITES?.buildings['curb_right'];
    const roadAsphalt = window.SPRITES?.buildings['road_asphalt'];
    const crosswalkImg = window.SPRITES?.buildings['crosswalk'];

    // Baseline Street Deck Geometry
    const sidewalkH = 54;
    const curbH = 12;
    const sidewalkAndCurbH = sidewalkH + curbH; // 66px
    const roadTop = groundY + sidewalkAndCurbH;
    const roadH = Math.max(140, H - roadTop + 40);

    const bounds = this.getActiveRenderBounds(W);
    const startX = bounds.minX;
    const endX = bounds.maxX;

    // 1. Tile `road_asphalt` seamlessly across the active street render window (aligned to tileW grid)
    if (roadAsphalt && roadAsphalt.complete && roadAsphalt.naturalWidth > 0) {
      const rCrop = window.SPRITES.crops?.['road_asphalt'] || {
        sx: 463,
        sy: 123,
        sw: 84,
        sh: 264
      };
      const tileW = 140;
      const firstRoadX = Math.floor(startX / tileW) * tileW;
      for (let x = firstRoadX; x < endX; x += tileW) {
        ctx.drawImage(
          roadAsphalt,
          rCrop.sx,
          rCrop.sy,
          rCrop.sw,
          rCrop.sh,
          Math.floor(x),
          roadTop - 2,
          tileW + 2,
          roadH
        );
      }
    }

    // 2. Tile `curb_mid` (sidewalk slabs + curb lip) seamlessly along the active sidewalk render window
    if (curbMid && curbMid.complete && curbMid.naturalWidth > 0) {
      const cCrop = window.SPRITES.crops?.['curb_mid'] || {
        sx: 232,
        sy: 63,
        sw: 280,
        sidewalkH: 85
      };
      const curbTileW = 220;
      const firstCurbX = Math.floor(startX / curbTileW) * curbTileW;
      for (let x = firstCurbX; x < endX; x += curbTileW) {
        ctx.drawImage(
          curbMid,
          cCrop.sx,
          cCrop.sy,
          cCrop.sw,
          cCrop.sidewalkH,
          Math.floor(x),
          groundY - 2,
          curbTileW + 2,
          sidewalkAndCurbH + 4
        );
      }
    }

    // 3. Stamp `crosswalk` and `curb_left` / `curb_right` corners at periodic street crossings within the render window
    if (crosswalkImg && crosswalkImg.complete && crosswalkImg.naturalWidth > 0) {
      const cwCrop = window.SPRITES.crops?.['crosswalk'] || {
        sx: 458,
        sy: 112,
        sw: 120,
        sh: 258
      };
      const clCrop = window.SPRITES.crops?.['curb_left'];
      const crCrop = window.SPRITES.crops?.['curb_right'];

      for (const cwSlot of this.crosswalkSlots) {
        const cwx = cwSlot * this.slotWidth;
        const cwW = 116;
        if (cwx + cwW < startX || cwx - cwW > endX) continue;

        // Crosswalk curb end caps
        if (curbLeft && curbLeft.complete && clCrop) {
          ctx.drawImage(
            curbLeft,
            clCrop.sx,
            clCrop.sy,
            clCrop.sw,
            clCrop.sidewalkH,
            Math.floor(cwx - cwW * 0.5 - 38),
            groundY - 2,
            42,
            sidewalkAndCurbH + 4
          );
        }
        if (curbRight && curbRight.complete && crCrop) {
          ctx.drawImage(
            curbRight,
            crCrop.sx,
            crCrop.sy,
            crCrop.sw,
            crCrop.sidewalkH,
            Math.floor(cwx + cwW * 0.5 - 4),
            groundY - 2,
            42,
            sidewalkAndCurbH + 4
          );
        }

        // Zebra crosswalk across asphalt road
        ctx.drawImage(
          crosswalkImg,
          cwCrop.sx,
          cwCrop.sy,
          cwCrop.sw,
          cwCrop.sh,
          Math.floor(cwx - cwW * 0.5),
          roadTop - 2,
          cwW,
          roadH
        );

        // Highlight & interactive prompt when Mayor is near or hovering over this crosswalk
        const isNearCw = Math.abs(this.mayorX - cwx) < 75;
        const isHoveredCw = this.hoveredCrosswalkSlot === cwSlot;
        if (isNearCw || isHoveredCw) {
          const targetSideLabel = this.getSidewalkCompassLabel(-this.streetSide);
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 12;
          ctx.strokeRect(Math.floor(cwx - cwW * 0.5 + 4), roadTop + 2, cwW - 8, Math.min(roadH - 12, 118));

          const bounce = Math.sin(this.time * 5) * 3;
          const badgeY = roadTop + 34 + bounce;
          ctx.fillStyle = 'rgba(10, 25, 47, 0.92)';
          ctx.fillRect(cwx - 82, badgeY - 16, 164, 24);
          ctx.strokeRect(cwx - 82, badgeY - 16, 164, 24);

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 10.5px "Segoe UI", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`CROSS TO ${targetSideLabel} [W/S]`, cwx, badgeY);
          ctx.restore();
        }
      }
    }
  }

  // ==================== LAYER 1.5: BUILDING FACADES ====================
  drawBuildingFacadeSlot(ctx, slot, groundY) {
    if (slot.skipFacade) return;
    const cx = slot.facadeCenterX ?? slot.worldX;
    const b = slot.building;

    // Do not render anything when Raised Rail Track is placed next to a road
    if (b && b.id === 'monorail') {
      return;
    }

    if (!b) {
      this.drawUndevelopedLotFacade(ctx, slot, cx, groundY);
      return;
    }

    // Civic, Emergency, Education, Transit, Power, Eco & Special Project Sprites
    const directSpriteBuildings = [
      'city_hall', 'news_hq', 'fire', 'police', 'hospital',
      'school', 'university',
      'bus_station', 'railway_station',
      'powerline_above', 'wind_plant', 'solar_plant', 'coal_plant', 'nuclear_plant',
      'stadium', 'park', 'scrubber', 'water_pump'
    ];
    if (directSpriteBuildings.includes(b.id)) {
      const resolvedKey = this.getTimeOfDaySpriteKey(b.id);
      const img = window.SPRITES?.buildings[resolvedKey];
      if (img && img.complete && img.naturalWidth > 0) {
        this.drawSpriteFacade(ctx, img, resolvedKey, slot, cx, groundY);
        return;
      }
      if (b.id === 'city_hall') {
        this.drawCityHallFacade(ctx, slot, cx, groundY);
        return;
      }
      if (b.id === 'fire') {
        this.drawFireStationFacade(ctx, slot, cx, groundY);
        return;
      }
    }

    if (b.category === 'zones' && b.level === 0) {
      const baseLotKey = window.SPRITES?.buildings['res_level0']?.naturalWidth > 0 ? 'res_level0' : 'comm_0';
      const lotKey = this.getTimeOfDaySpriteKey(baseLotKey);
      const img = window.SPRITES?.buildings[lotKey];
      if (img && img.complete && img.naturalWidth > 0) {
        this.drawSpriteFacade(ctx, img, lotKey, slot, cx, groundY);
        return;
      }
      this.drawConstructionSiteFacade(ctx, slot, cx, groundY);
      return;
    }

    // Zone Growth Levels (Residential L1-L4, Industrial L1-L4, Commercial L1-L4)
    let spriteKey = null;
    if (b.category === 'zones') {
      const clampedLvl = Math.min(4, Math.max(1, b.level || 1));
      if (b.zoneType === 'res') {
        spriteKey = `res_level${clampedLvl}`;
      } else if (b.zoneType === 'ind') {
        spriteKey = `ind_level${clampedLvl}`;
      } else if (b.zoneType === 'comm') {
        const variants = ['comm_1_bakery', 'comm_1_grocery', 'comm_1_cafe'];
        spriteKey = variants[Math.abs(slot.gridX + slot.gridY) % 3];
      }
    }

    const resolvedZoneKey = spriteKey ? this.getTimeOfDaySpriteKey(spriteKey) : null;
    const spriteImg = resolvedZoneKey ? window.SPRITES?.buildings[resolvedZoneKey] : null;

    if (spriteImg && spriteImg.complete && spriteImg.naturalWidth > 0) {
      this.drawSpriteFacade(ctx, spriteImg, resolvedZoneKey, slot, cx, groundY);
      return;
    }

    // Default procedural fallback for other civic types/unloaded assets
    this.drawProceduralBuildingFacade(ctx, slot, cx, groundY);
  }

  drawSpriteFacade(ctx, img, spriteKey, slot, cx, groundY) {
    const b = slot.building;
    const isZone = Boolean(b && b.category === 'zones');
    const level = (isZone && typeof b.level === 'number') ? b.level : 1;
    const crop = window.SPRITES?.crops?.[spriteKey] || {
      sx: 0,
      sy: 0,
      sw: img.naturalWidth,
      sh: img.naturalHeight,
      baseH: 250,
      doorRatio: 0.68
    };

    let heightMultiplier = 1.0;
    if (isZone && !crop.noZoneMultiplier) {
      if (level === 2) heightMultiplier = 1.18;
      else if (level === 3) heightMultiplier = 1.36;
      else if (level >= 4) heightMultiplier = 1.56;
    }

    const aspect = crop.sw / crop.sh;
    let drawW;
    let drawH;
    if (crop.targetW && crop.targetH) {
      drawW = Math.round(crop.targetW * heightMultiplier);
      drawH = Math.round(crop.targetH * heightMultiplier);
    } else if (crop.targetW) {
      drawW = Math.round(crop.targetW * heightMultiplier);
      drawH = Math.round(drawW / aspect);
    } else {
      drawH = Math.round((crop.baseH || 250) * heightMultiplier);
      drawW = Math.round(drawH * aspect);
    }

    // If a multi-block building is partially clipped by a corner/end of street, fit cleanly inside its visible span
    if (crop.spanBlocks && crop.spanBlocks > 1) {
      const actualSpan = slot.spanSlots || 1;
      if (actualSpan < crop.spanBlocks) {
        const maxSpanW = actualSpan * this.slotWidth - 8;
        if (drawW > maxSpanW) {
          const spanScale = maxSpanW / drawW;
          drawW = Math.round(drawW * spanScale);
          drawH = Math.round(drawH * spanScale);
        }
      }
    }

    // Anchor bottom of cropped building onto the sidewalk (just past the back edge of the sidewalk)
    const yOff = crop.yOffset ?? 18;
    const maxViewportH = Math.max(220, groundY + yOff - 14);
    if (drawH > maxViewportH) {
      const fitScale = maxViewportH / drawH;
      drawH = Math.round(drawH * fitScale);
      drawW = Math.round(drawW * fitScale);
    }

    const left = Math.round(cx - drawW * 0.5);
    const top = Math.round(groundY + yOff - drawH);

    ctx.drawImage(
      img,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      left,
      top,
      drawW,
      drawH
    );

    this.drawBusinessPropertyBadge(ctx, slot, cx, top, groundY);

    if (!crop.noDoor) {
      const doorW = 40;
      const doorH = 58;
      const doorRatio = crop.doorRatio ?? 0.50;
      const doorX = Math.round(left + drawW * doorRatio - doorW * 0.5);
      const doorY = Math.round(groundY + Math.min(16, yOff) - doorH);
      slot.doorWorldX = doorX + doorW * 0.5;
      const doorLabel = this.getDoorPromptLabel(slot);
      this.drawInteractiveDoor(ctx, slot, doorX, doorY, doorW, doorH, doorLabel, true);
    }
  }

  getDoorPromptLabel(slot) {
    const b = slot.building;
    if (!b) return 'ENTER [E]';
    if (b.id === 'city_hall') return this.world.playerRole === 'mayor' ? "MAYOR'S OFFICE [E]" : 'ENTER [E]';
    if (b.id === 'police' && this.world.playerRole === 'police') return 'CRIME COMMAND MAP [E]';
    if (this.world.playerRole === 'businessman') {
      if (b.isHomeResidence) return 'RETURN HOME [E]';
      if (b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
        return b.ownedByPlayer ? 'MANAGE BIZ [E]' : 'BUY ZONE [E]';
      }
    }
    return 'ENTER [E]';
  }

  drawBusinessPropertyBadge(ctx, slot, cx, topY, groundY) {
    if (this.world.playerRole !== 'businessman') return;
    const b = slot.building;
    if (!b) return;

    let badgeText = null;
    let borderCol = '#38bdf8';
    let bgCol = 'rgba(10, 22, 42, 0.92)';

    if (b.isHomeResidence) {
      badgeText = `🏠 ${(this.world.businessmanName || 'VANCE').toUpperCase()}'S HOME — RETURN HOME [E]`;
      borderCol = '#facc15';
    } else if (b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
      const info = this.world.getBusinessPropertyInfo(slot.tile);
      if (!info) return;
      if (b.ownedByPlayer) {
        const profit = b.businessEthics === 'corrupt' ? info.corruptProfit : info.goodProfit;
        const modeTag = b.businessEthics === 'corrupt' ? 'CORRUPT 2X' : 'GOOD';
        badgeText = `★ OWNED L${info.scale} (${modeTag}) • +$${profit}/MO`;
        borderCol = b.businessEthics === 'corrupt' ? '#a855f7' : '#4ade80';
      } else {
        badgeText = `FOR SALE: $${info.buyCost.toLocaleString()} (SCALE L${info.scale}) [E]`;
        borderCol = '#fbbf24';
      }
    }

    if (!badgeText) return;

    const by = Math.max(46, topY - 18);
    ctx.save();
    ctx.font = 'bold 10.5px "Segoe UI", monospace';
    const tw = Math.max(150, Math.ceil(ctx.measureText(badgeText).width) + 18);
    ctx.fillStyle = bgCol;
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 2;
    ctx.shadowColor = borderCol;
    ctx.shadowBlur = 10;
    ctx.fillRect(cx - tw * 0.5, by - 14, tw, 22);
    ctx.strokeRect(cx - tw * 0.5, by - 14, tw, 22);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, cx, by + 1);
    ctx.restore();
  }

  drawProceduralBuildingFacade(ctx, slot, cx, groundY) {
    const b = slot.building;
    const w = b.category === 'zones' ? (176 + Math.max(1, b.level || 1) * 14) : 196;
    const left = cx - w * 0.5;
    let h = 185;
    const signText = this.getCommercialShopTitle(slot);

    if (b.category === 'zones') {
      if (b.level === 1) h = 155 + (slot.slotIndex % 2) * 35;
      else if (b.level === 2) h = 225;
      else if (b.level === 3) h = 310;
      else if (b.level === 4) h = 395;
    } else if (['nuclear_plant', 'coal_plant', 'stadium', 'hospital', 'university'].includes(b.id)) {
      h = 250;
    } else if (b.id === 'park') {
      this.drawParkFacade(ctx, slot, cx, groundY);
      return;
    }

    const top = groundY - h;

    const depthW = 22;
    ctx.fillStyle = this.daylightMode ? '#64748b' : '#1d3557';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(left + w, top);
    ctx.lineTo(left + w + depthW, top + 12);
    ctx.lineTo(left + w + depthW, groundY - 4);
    ctx.lineTo(left + w, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = this.daylightMode ? '#94a3b8' : '#355685';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3.2;
    ctx.fillRect(left, top, w, h);
    ctx.strokeRect(left, top, w, h);

    ctx.fillStyle = this.daylightMode ? '#e2e8f0' : '#5882b8';
    ctx.fillRect(left - 5, top - 10, w + 10, 12);
    ctx.strokeRect(left - 5, top - 10, w + 10, 12);

    this.drawRooftopDetails(ctx, b, left, top, w);

    const floors = Math.max(1, Math.floor((h - 95) / 58));
    for (let f = 0; f < floors; f++) {
      const wy = top + 20 + f * 56;
      for (let col = 0; col < 3; col++) {
        const wx = left + 20 + col * 58;
        ctx.fillStyle = this.daylightMode ? '#334155' : '#1a2e4c';
        ctx.fillRect(wx, wy, 36, 40);
        ctx.strokeRect(wx, wy, 36, 40);
        ctx.fillStyle = (f + col + slot.slotIndex) % 3 === 0 ? '#bae6fd' : '#3b5d8a';
        ctx.fillRect(wx + 4, wy + 4, 28, 32);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(wx - 3, wy + 38, 42, 5);
        ctx.strokeRect(wx - 3, wy + 38, 42, 5);
      }
    }

    const signY = groundY - 106;
    ctx.fillStyle = '#102542';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.fillRect(left + 14, signY, w - 28, 30);
    ctx.strokeRect(left + 14, signY, w - 28, 30);

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 10;
    ctx.font = 'bold 15px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(signText, cx, signY + 21);
    ctx.restore();

    if (b.category === 'zones' && b.zoneType === 'comm') {
      const awnY = groundY - 74;
      const stripes = 7;
      const sw = (w - 16) / stripes;
      for (let s = 0; s < stripes; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#e0f2fe' : '#3b82f6';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(left + 8 + s * sw, awnY);
        ctx.lineTo(left + 8 + (s + 1) * sw, awnY);
        ctx.lineTo(left + 4 + (s + 1) * sw, awnY + 18);
        ctx.lineTo(left + 4 + s * sw, awnY + 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    const winX = left + 18;
    const winY = groundY - 52;
    ctx.fillStyle = '#bae6fd';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.8;
    ctx.fillRect(winX, winY, 92, 38);
    ctx.strokeRect(winX, winY, 92, 38);

    ctx.fillStyle = 'rgba(30, 58, 138, 0.35)';
    ctx.fillRect(winX + 8, winY + 10, 24, 28);
    ctx.fillRect(winX + 42, winY + 6, 36, 32);

    const doorX = left + w - 58;
    const doorY = groundY - 56;
    slot.doorWorldX = doorX + 19;
    this.drawBusinessPropertyBadge(ctx, slot, cx, top, groundY);
    const doorLabel = this.getDoorPromptLabel(slot);
    this.drawInteractiveDoor(ctx, slot, doorX, doorY, 38, 56, doorLabel);
  }

  drawCityHallFacade(ctx, slot, cx, groundY) {
    const w = 228;
    const h = 255;
    const left = cx - w * 0.5;
    const top = groundY - h;

    ctx.fillStyle = '#1e3a63';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(left + w, top + 28);
    ctx.lineTo(left + w + 22, top + 40);
    ctx.lineTo(left + w + 22, groundY - 4);
    ctx.lineTo(left + w, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = this.daylightMode ? '#cbd5e1' : '#3b6296';
    ctx.fillRect(left, top + 28, w, h - 28);
    ctx.strokeRect(left, top + 28, w, h - 28);

    ctx.fillStyle = this.daylightMode ? '#e2e8f0' : '#5882b8';
    ctx.beginPath();
    ctx.moveTo(left - 8, top + 28);
    ctx.lineTo(cx, top - 16);
    ctx.lineTo(left + w + 8, top + 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(cx, top + 12, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = this.daylightMode ? '#f1f5f9' : '#6495c7';
    for (const px of [left + 16, left + 52, left + w - 68, left + w - 32]) {
      ctx.fillRect(px, top + 68, 16, h - 68);
      ctx.strokeRect(px, top + 68, 16, h - 68);
    }

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.fillRect(cx - 72, top + 34, 144, 28);
    ctx.strokeRect(cx - 72, top + 34, 144, 28);

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 10;
    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CITY HALL', cx, top + 54);
    ctx.restore();

    this.drawInteractiveDoor(ctx, slot, cx - 26, groundY - 68, 52, 68, "MAYOR'S OFFICE [E]");
  }

  drawFireStationFacade(ctx, slot, cx, groundY) {
    const w = 216;
    const h = 175;
    const left = cx - w * 0.5;
    const top = groundY - h;

    ctx.fillStyle = this.daylightMode ? '#94a3b8' : '#2d4b75';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3.2;
    ctx.fillRect(left, top, w, h);
    ctx.strokeRect(left, top, w, h);

    this.drawRooftopDetails(ctx, { id: 'fire' }, left, top, w);

    ctx.fillStyle = '#102542';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.fillRect(left + 18, top + 20, w - 36, 30);
    ctx.strokeRect(left + 18, top + 20, w - 36, 30);

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 8;
    ctx.font = 'bold 15px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FIRE & RESCUE', cx, top + 41);
    ctx.restore();

    const bayX = left + 24;
    const bayY = top + 60;
    const bayW = 120;
    const bayH = groundY - bayY;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bayX, bayY, bayW, bayH);
    ctx.strokeRect(bayX, bayY, bayW, bayH);

    ctx.fillStyle = '#475569';
    for (let sy = bayY; sy < bayY + 48; sy += 8) {
      ctx.fillRect(bayX, sy, bayW, 7);
      ctx.strokeRect(bayX, sy, bayW, 7);
    }

    ctx.fillStyle = this.daylightMode ? '#cbd5e1' : '#5882b8';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.5;
    ctx.fillRect(bayX + 46, groundY - 54, 88, 54);
    ctx.strokeRect(bayX + 46, groundY - 54, 88, 54);

    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(bayX + 54, groundY - 46, 34, 20);
    ctx.strokeRect(bayX + 54, groundY - 46, 34, 20);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(bayX + 68, groundY - 62, 26, 7);

    this.drawInteractiveDoor(ctx, slot, left + w - 52, groundY - 58, 36, 58, 'ENTER [E]');
  }

  drawConstructionSiteFacade(ctx, slot, cx, groundY) {
    const w = 180;
    const left = cx - w * 0.5;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3;
    ctx.strokeRect(left, groundY - 120, w, 120);
    ctx.beginPath();
    ctx.moveTo(left, groundY - 60);
    ctx.lineTo(left + w, groundY - 60);
    ctx.moveTo(left, groundY - 120);
    ctx.lineTo(left + w, groundY);
    ctx.moveTo(left + w, groundY - 120);
    ctx.lineTo(left, groundY);
    ctx.stroke();

    ctx.fillStyle = '#102542';
    ctx.strokeStyle = '#38bdf8';
    ctx.fillRect(cx - 65, groundY - 45, 130, 26);
    ctx.strokeRect(cx - 65, groundY - 45, 130, 26);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('UNDER CONSTRUCTION', cx, groundY - 28);
  }

  drawParkFacade(ctx, slot, cx, groundY) {
    const w = 190;
    const left = cx - w * 0.5;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.5;
    for (let x = left; x <= left + w; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, groundY);
      ctx.lineTo(x, groundY - 32);
      ctx.stroke();
    }
    for (const ox of [-50, 0, 50]) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx + ox - 5, groundY - 55, 10, 55);
      ctx.fillStyle = this.daylightMode ? '#bae6fd' : '#3b6296';
      ctx.beginPath();
      ctx.arc(cx + ox, groundY - 75, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  drawUndevelopedLotFacade(ctx, slot, cx, groundY) {
    const w = 210;
    const left = cx - w * 0.5;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.strokeRect(left + 10, groundY - 38, w - 20, 38);
  }

  drawRooftopDetails(ctx, b, left, top, w) {
    ctx.fillStyle = this.daylightMode ? '#94a3b8' : '#26436c';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.5;

    ctx.fillRect(left + 22, top - 48, 38, 38);
    ctx.strokeRect(left + 22, top - 48, 38, 38);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(left + 28, top - 42, 22, 24);

    if (b.id === 'fire' || b.id === 'coal_plant' || (b.category === 'zones' && b.zoneType === 'ind')) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(left + w - 58, top - 42, 16, 32);
      ctx.strokeRect(left + w - 58, top - 42, 16, 32);
      ctx.fillRect(left + w - 34, top - 56, 16, 46);
      ctx.strokeRect(left + w - 34, top - 56, 16, 46);
    }
  }

  drawInteractiveDoor(ctx, slot, x, y, w, h, promptLabel, overlayOnly = false) {
    const doorCenterX = x + w * 0.5;
    const isNear = Math.abs(this.mayorX - doorCenterX) < ((slot.spanSlots || 1) > 1 ? 85 + (slot.spanSlots || 2) * 20 : 88);
    const isHovered = this.hoveredDoorSlot && this.hoveredDoorSlot.slotIndex === slot.slotIndex;
    const activeGlow = isNear || isHovered;

    if (!overlayOnly) {
      ctx.fillStyle = '#1e3a5f';
      ctx.strokeStyle = activeGlow ? '#38bdf8' : '#090d16';
      ctx.lineWidth = activeGlow ? 3.5 : 3;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);

      const glassGrad = ctx.createLinearGradient(x, y, x, y + h);
      glassGrad.addColorStop(0, '#e0f2fe');
      glassGrad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = glassGrad;
      ctx.fillRect(x + 5, y + 6, w - 10, h - 18);
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 5, y + 6, w - 10, h - 18);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + w * 0.5 - 8, y + 16, 16, 9);
      ctx.strokeRect(x + w * 0.5 - 8, y + 16, 16, 9);
    } else if (activeGlow) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 10;
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }

    if (activeGlow) {
      const bounce = Math.sin(this.time * 5) * 4;
      const py = y - 26 + bounce;
      const cx = x + w * 0.5;

      ctx.save();
      ctx.fillStyle = 'rgba(10, 25, 47, 0.92)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;

      ctx.fillRect(cx - 46, py - 18, 92, 22);
      ctx.strokeRect(cx - 46, py - 18, 92, 22);

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(cx - 6, py + 4);
      ctx.lineTo(cx + 6, py + 4);
      ctx.lineTo(cx, py + 11);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px "Segoe UI", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(promptLabel, cx, py - 3);
      ctx.restore();
    }
  }

  draw90DegreeCornerIntersection(ctx, slot, groundY) {
    const cx = slot.worldX;
    const isNear = Math.abs(this.mayorX - (cx + this.slotWidth * 0.5)) < 140;
    const isHovered = this.hoveredCorner && this.hoveredCorner.slot.slotIndex === slot.slotIndex;
    const highlight = isNear || isHovered;

    const roadLeft = cx - 45;
    const vpX = cx + 65;
    const vpY = groundY - 95;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.strokeStyle = highlight ? '#00f5d4' : '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(roadLeft, groundY);
    ctx.quadraticCurveTo(cx + 15, groundY - 10, vpX - 25, vpY);
    ctx.lineTo(vpX + 55, vpY);
    ctx.quadraticCurveTo(cx + 85, groundY + 15, cx + 105, groundY + 54);
    ctx.lineTo(roadLeft, groundY + 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const gx = roadLeft * (1 - t) + (vpX + 15) * t;
      ctx.beginPath();
      ctx.moveTo(gx, groundY + 50 * (1 - t));
      ctx.lineTo(vpX - 10 + i * 12, vpY);
      ctx.stroke();
    }

    const pulse = Math.sin(this.time * 4) * 0.2 + 0.8;
    ctx.strokeStyle = `rgba(56, 189, 248, ${pulse * 0.75})`;
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.strokeRect(cx + 35, groundY - 175, 95, 115);
    ctx.strokeRect(cx + 52, groundY - 160, 75, 90);
    ctx.setLineDash([]);

    ctx.strokeStyle = highlight ? '#ffffff' : '#38bdf8';
    ctx.lineWidth = 3.2;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx + 42, groundY - 45, 46, Math.PI * 0.85, Math.PI * 0.1, true);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx + 88, groundY - 32);
    ctx.lineTo(cx + 76, groundY - 44);
    ctx.lineTo(cx + 94, groundY - 48);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(10, 25, 47, 0.92)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.fillRect(cx - 10, groundY - 126, 152, 38);
    ctx.strokeRect(cx - 10, groundY - 126, 152, 38);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`SQUARE ${this.world.formatSquare(slot.roadGridX, slot.roadGridY)} // 90°`, cx + 66, groundY - 111);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.fillText('TURN CORNER [Q / E / CLICK]', cx + 66, groundY - 95);
    ctx.restore();
  }

  drawAIMayorNPC(ctx, groundY) {
    if (!this.aiMayorNPC || !this.aiMayorNPC.onCurrentStreet) return;
    const bounds = this.getActiveRenderBounds(this.canvas.width || 1280);
    const npc = this.aiMayorNPC;
    if (npc.x < bounds.minX - 90 || npc.x > bounds.maxX + 90) return;

    const footY = groundY + 21;
    const idx = Math.max(1, Math.min(36, npc.walkIndex || 1));
    const frameKey = npc.paused ? (npc.dir > 0 ? 'R' : 'L') : (npc.dir > 0 ? `${idx}R` : `L${idx}`);
    const frameImg = window.SPRITES?.mayor?.[frameKey] || window.SPRITES?.mayor?.['R'];

    ctx.save();
    ctx.translate(npc.x, footY);

    const alignColor = this.world.aiMayorAlignment === 'corrupt' ? '#a855f7' : '#facc15';
    ctx.save();
    ctx.strokeStyle = alignColor;
    ctx.fillStyle = this.world.aiMayorAlignment === 'corrupt'
      ? 'rgba(168, 85, 247, 0.25)'
      : 'rgba(250, 204, 21, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 1, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
      this.drawMayorSpriteNormalized(ctx, frameImg, frameKey, 1.0);
    }

    const alignTag = this.world.aiMayorAlignment === 'corrupt' ? 'Corrupt' : 'Moral';
    const npcLabel = `AI Mayor ${this.world.mayorName || 'Charles'} (${alignTag}): Running the City`;
    ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
    const tw = Math.max(150, Math.ceil(ctx.measureText(npcLabel).width) + 14);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = alignColor;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-tw * 0.5, -138, tw, 20);
    ctx.strokeRect(-tw * 0.5, -138, tw, 20);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(npcLabel, 0, -124);
    ctx.restore();
  }

  drawAIBusinessmanNPC(ctx, groundY) {
    if (!this.aiBusinessmanNPC || !this.aiBusinessmanNPC.onCurrentStreet) return;
    const bounds = this.getActiveRenderBounds(this.canvas.width || 1280);
    const npc = this.aiBusinessmanNPC;
    if (npc.x < bounds.minX - 90 || npc.x > bounds.maxX + 90) return;

    const footY = groundY + 21;
    const idx = Math.max(1, Math.min(36, npc.walkIndex || 1));
    const frameKey = npc.paused ? (npc.dir > 0 ? 'R' : 'L') : (npc.dir > 0 ? `${idx}R` : `L${idx}`);
    const frameImg = window.SPRITES?.mayor?.[frameKey] || window.SPRITES?.mayor?.['R'];

    ctx.save();
    ctx.translate(npc.x, footY);

    const isCorrupt = this.world.aiBusinessmanAlignment === 'corrupt';
    const alignColor = isCorrupt ? '#a855f7' : '#facc15';
    ctx.save();
    ctx.strokeStyle = alignColor;
    ctx.fillStyle = isCorrupt
      ? 'rgba(168, 85, 247, 0.25)'
      : 'rgba(250, 204, 21, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 1, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
      this.drawMayorSpriteNormalized(ctx, frameImg, frameKey, 1.0);
    }

    const alignTag = isCorrupt ? 'Corrupt' : 'Moral';
    const actText = this.world.aiBusinessmanActivity || 'Scouting Properties';
    const npcLabel = `AI Executive ${this.world.businessmanName || 'Vance'} (${alignTag}): ${actText}`;
    ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
    const tw = Math.max(160, Math.ceil(ctx.measureText(npcLabel).width) + 14);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = alignColor;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-tw * 0.5, -138, tw, 20);
    ctx.strokeRect(-tw * 0.5, -138, tw, 20);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(npcLabel, 0, -124);
    ctx.restore();
  }

  drawAIPoliceNPC(ctx, groundY) {
    if (!this.aiPoliceNPC || !this.aiPoliceNPC.onCurrentStreet) return;
    const bounds = this.getActiveRenderBounds(this.canvas.width || 1280);
    const npc = this.aiPoliceNPC;
    if (npc.x < bounds.minX - 90 || npc.x > bounds.maxX + 90) return;

    const footY = groundY + 21;
    const idx = Math.max(1, Math.min(36, npc.walkIndex || 1));
    const frameKey = npc.paused ? (npc.dir > 0 ? 'R' : 'L') : (npc.dir > 0 ? `${idx}R` : `L${idx}`);
    const frameImg = window.SPRITES?.mayor?.[frameKey] || window.SPRITES?.mayor?.['R'];

    ctx.save();
    ctx.translate(npc.x, footY);

    const isCorrupt = this.world.aiPoliceAlignment === 'corrupt';
    const alignColor = isCorrupt ? '#a855f7' : '#38bdf8';
    ctx.save();
    ctx.strokeStyle = alignColor;
    ctx.fillStyle = isCorrupt
      ? 'rgba(168, 85, 247, 0.25)'
      : 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 1, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
      this.drawMayorSpriteNormalized(ctx, frameImg, frameKey, 1.0);
    }

    const alignTag = isCorrupt ? 'Corrupt' : 'Moral';
    const actText = this.world.aiPoliceActivity || 'Dispatching Patrols';
    const npcLabel = `🚓 AI Chief ${this.world.policeChiefName || 'Mercer'} (${alignTag}): ${actText}`;
    ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
    const tw = Math.max(175, Math.ceil(ctx.measureText(npcLabel).width) + 14);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = alignColor;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-tw * 0.5, -138, tw, 20);
    ctx.strokeRect(-tw * 0.5, -138, tw, 20);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(npcLabel, 0, -124);
    ctx.restore();
  }

  drawAIJournalistNPC(ctx, groundY) {
    if (!this.aiJournalistNPC || !this.aiJournalistNPC.onCurrentStreet) return;
    const bounds = this.getActiveRenderBounds(this.canvas.width || 1280);
    const npc = this.aiJournalistNPC;
    if (npc.x < bounds.minX - 90 || npc.x > bounds.maxX + 90) return;

    const footY = groundY + 21;
    const idx = Math.max(1, Math.min(36, npc.walkIndex || 1));
    const frameKey = npc.paused ? (npc.dir > 0 ? 'R' : 'L') : (npc.dir > 0 ? `${idx}R` : `L${idx}`);
    const frameImg = window.SPRITES?.mayor?.[frameKey] || window.SPRITES?.mayor?.['R'];

    ctx.save();
    ctx.translate(npc.x, footY);

    const isCorrupt = this.world.aiJournalistAlignment === 'corrupt';
    const alignColor = isCorrupt ? '#a855f7' : '#22d3ee';
    ctx.save();
    ctx.strokeStyle = alignColor;
    ctx.fillStyle = isCorrupt ? 'rgba(168, 85, 247, 0.25)' : 'rgba(34, 211, 238, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 1, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
      this.drawMayorSpriteNormalized(ctx, frameImg, frameKey, 1.0);
    }

    const alignTag = isCorrupt ? 'Corrupt' : 'Moral';
    const actText = this.world.aiJournalistActivity || 'Hunting Street Scoops';
    const npcLabel = `📰 AI Reporter ${this.world.journalistName || 'Sloane'} (${alignTag}): ${actText}`;
    ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
    const tw = Math.max(180, Math.ceil(ctx.measureText(npcLabel).width) + 14);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = alignColor;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-tw * 0.5, -138, tw, 20);
    ctx.strokeRect(-tw * 0.5, -138, tw, 20);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(npcLabel, 0, -124);
    ctx.restore();
  }

  // Draws floating live 📸 SCOOP! markers over newsworthy buildings & 🎙 INTERVIEW [E] prompts over nearby AI NPCs
  drawJournalistStreetScoopOverlays(ctx, groundY) {
    if (this.world.playerRole !== 'journalist') return;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    const bounds = this.getActiveRenderBounds(this.canvas.width || 1280);

    // 1. Live building Scoop markers along the street (aligned with getNearestJournalistScoopSlot!)
    for (const slot of (this.slots || [])) {
      if (!slot || slot.skipFacade || slot.isCrossStreet || !slot.building || !slot.tile) continue;
      if (slot.building.id === 'news_hq') continue;
      const anchorX = slot.facadeCenterX ?? slot.worldX;
      if (anchorX < bounds.minX - 160 || anchorX > bounds.maxX + 160) continue;
      const scoop = this.world.evaluateTileScoop(slot.tile);
      if (!scoop) continue;
      const span = slot.spanSlots || 1;
      const reach = span > 1 ? Math.max(135, 120 + span * 45) : 135;
      const isNear = Math.abs(anchorX - this.mayorX) < reach;
      const badgeTxt = isNear ? `${scoop.badge} — PRESS [E] / CLICK!` : scoop.badge;
      const beatCol = scoop.color || '#38bdf8';
      ctx.save();
      ctx.font = 'bold 11px "Segoe UI", sans-serif';
      const bw = Math.max(128, Math.ceil(ctx.measureText(badgeTxt).width) + 18);
      const bx = anchorX - bw * 0.5;
      const by = groundY - 190 - Math.sin(this.time * 4 + anchorX * 0.01) * 5;
      ctx.fillStyle = isNear ? 'rgba(30, 24, 10, 0.96)' : 'rgba(10, 24, 46, 0.90)';
      ctx.strokeStyle = isNear ? '#fde047' : beatCol;
      ctx.lineWidth = isNear ? 2.4 : 1.7;
      ctx.fillRect(bx, by, bw, 22);
      ctx.strokeRect(bx, by, bw, 22);
      ctx.fillStyle = isNear ? '#fef08a' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(badgeTxt, anchorX, by + 15);
      ctx.restore();
    }

    // 2. Nearby AI NPC Street Interview prompt (once per year per AI leader!)
    const lastYears = this.world.journalistInfluence?.lastInterviewYear || {};
    const npcs = [
      { role: 'mayor', label: 'MAYOR', npc: this.aiMayorNPC },
      { role: 'businessman', label: 'EXECUTIVE', npc: this.aiBusinessmanNPC },
      { role: 'police', label: 'POLICE CHIEF', npc: this.aiPoliceNPC }
    ];
    for (const item of npcs) {
      if (!item.npc || !item.npc.onCurrentStreet || Math.abs(item.npc.x - this.mayorX) >= 140) continue;
      const alreadyDone = lastYears[item.role] === this.world.year;
      const txt = alreadyDone
        ? `🎙 INTERVIEWED (${this.world.year}) — NEXT: ${this.world.year + 1}`
        : `🎙 INTERVIEW ${item.label} [PRESS E / CLICK]`;
      ctx.save();
      ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
      const bw = Math.ceil(ctx.measureText(txt).width) + 18;
      const bx = item.npc.x - bw * 0.5;
      const by = groundY - 166;
      ctx.fillStyle = alreadyDone ? 'rgba(15, 23, 42, 0.92)' : 'rgba(36, 26, 8, 0.96)';
      ctx.strokeStyle = alreadyDone ? 'rgba(148, 163, 184, 0.65)' : '#fde047';
      ctx.lineWidth = alreadyDone ? 1.5 : 2;
      ctx.fillRect(bx, by, bw, 24);
      ctx.strokeRect(bx, by, bw, 24);
      ctx.fillStyle = alreadyDone ? '#94a3b8' : '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(txt, item.npc.x, by + 16);
      ctx.restore();
    }
  }

  drawMayorSpriteNormalized(ctx, frameImg, frameKey, baseScale = 1.0) {
    const meta = window.SPRITES?.mayorFrames?.[frameKey] || {
      cMinY: 164,
      cMaxY: 619,
      charH: 456,
      cx: 200.0,
      scale: 1.0,
      yOffset: 0,
      xOffset: 0
    };
    const frameScale = (meta.scale || (456 / meta.charH)) * baseScale;
    const drawW = 78 * frameScale;
    const drawH = 124 * frameScale;
    // Anchor bottom of shoe sole (cMaxY on 634px source canvas) to +3.5 * baseScale (inside the glowing foot ring)
    // and horizontal silhouette center (cx on 400px source canvas) to x = 0.
    const drawX = ((meta.xOffset || 0) * baseScale) - (meta.cx / 400) * drawW;
    const drawY = (3.5 + (meta.yOffset || 0)) * baseScale - (meta.cMaxY / 634) * drawH;
    ctx.drawImage(frameImg, drawX, drawY, drawW, drawH);
  }

  drawColoringBookMayor(ctx, x, groundY) {
    // When crossing the street at a crosswalk, walk down onto the zebra stripes and back up onto the opposite sidewalk
    const crossOffsetY = this.crossingStreet ? Math.sin(this.crossProgress * Math.PI) * 76 : 0;
    const footY = groundY + 30 + crossOffsetY;
    const frameKey = this.mayorFrame || 'R';
    const frameImg = window.SPRITES?.mayor?.[frameKey];
    const isIdleOrTransition = frameKey === 'R' || frameKey === 'L';

    ctx.save();
    ctx.translate(x, footY);

    // Draw glowing foot ring for idle/transition states (R and L) or fallback;
    // walk frames (1R..36R and L1..L36) already have the glowing ring in their sprite.
    if (!frameImg || !frameImg.complete || !frameImg.naturalWidth || isIdleOrTransition) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.ellipse(0, 1, 28, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, 1, 19, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Status tag beside Player's feet
    const isBM = this.world.playerRole === 'businessman';
    const isPolice = this.world.playerRole === 'police';
    const isJournalist = this.world.playerRole === 'journalist';
    const rolePrefix = isBM
      ? `Executive ${this.world.businessmanName || 'Vance'}`
      : isPolice
        ? `Chief ${this.world.policeChiefName || 'Mercer'}`
        : isJournalist
          ? `Reporter ${this.world.journalistName || 'Sloane'}`
          : `Mayor ${this.world.mayorName || 'Charles'}`;
    const mayorLabel = `${rolePrefix}: ${this.mayorActivity.replace('Outside ', '')}`;
    ctx.font = '11px "Segoe UI", sans-serif';
    const tagW = Math.max(145, Math.ceil(ctx.measureText(mayorLabel).width) + 14);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.fillRect(30, -14, tagW, 22);
    ctx.strokeRect(30, -14, tagW, 22);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(mayorLabel, 36, 1);

    if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
      ctx.save();
      ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
      ctx.shadowBlur = 6;
      this.drawMayorSpriteNormalized(ctx, frameImg, frameKey, 1.0);
      ctx.restore();
      ctx.restore();
      return;
    }

    const bob = this.mayorWalking ? Math.abs(Math.sin(this.walkCycle)) * 4 : 0;
    const stride = this.mayorWalking ? Math.sin(this.walkCycle) * 10 : 0;

    ctx.scale(this.mayorDir * 0.6, 0.6);
    ctx.translate(0, -bob);

    ctx.shadowColor = 'rgba(255, 255, 255, 0.75)';
    ctx.shadowBlur = 10;

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.rect(-12 + stride * 0.5, -42, 9, 38);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.rect(4 - stride * 0.5, -42, 9, 38);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-7 + stride * 0.5, -2, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(9 - stride * 0.5, -2, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-16, -92);
    ctx.lineTo(16, -92);
    ctx.lineTo(24, -34);
    ctx.lineTo(11, -34);
    ctx.lineTo(8, -58);
    ctx.lineTo(-8, -58);
    ctx.lineTo(-11, -34);
    ctx.lineTo(-24, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-15, -94);
    ctx.lineTo(15, -94);
    ctx.lineTo(12, -56);
    ctx.lineTo(-12, -56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-14, -92);
    ctx.lineTo(13, -62);
    ctx.lineTo(7, -56);
    ctx.lineTo(-16, -84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-6, -94);
    ctx.lineTo(-12, -74);
    ctx.lineTo(0, -68);
    ctx.moveTo(6, -94);
    ctx.lineTo(12, -74);
    ctx.lineTo(0, -68);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-15, -90);
    ctx.lineTo(-23, -60);
    ctx.lineTo(-16, -58);
    ctx.lineTo(-11, -82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(15, -90);
    ctx.lineTo(24, -62);
    ctx.lineTo(17, -59);
    ctx.lineTo(11, -82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(21, -60);
    ctx.lineTo(23, 0);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(21, -61, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -107, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, -105);
    ctx.lineTo(-6, -96);
    ctx.lineTo(0, -94);
    ctx.lineTo(6, -96);
    ctx.lineTo(8, -105);
    ctx.moveTo(-5, -101);
    ctx.lineTo(0, -103);
    ctx.lineTo(5, -101);
    ctx.moveTo(-4, -108);
    ctx.lineTo(-2, -108);
    ctx.moveTo(2, -108);
    ctx.lineTo(4, -108);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -115, 14, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-9, -133, 18, 18);
    ctx.strokeRect(-9, -133, 18, 18);
    ctx.beginPath();
    ctx.moveTo(-9, -119);
    ctx.lineTo(9, -119);
    ctx.stroke();

    ctx.restore();
  }

  drawSidewalkProps(ctx, groundY) {
    const bounds = this.getActiveRenderBounds(this.canvas.width || 1280);
    const minSlot = Math.max(this.minSlot ?? -12, Math.floor(bounds.minX / this.slotWidth));
    const maxSlot = Math.min(this.maxSlot ?? 12, Math.ceil(bounds.maxX / this.slotWidth));

    const lampImg = window.SPRITES?.buildings?.[this.getTimeOfDaySpriteKey('street_lamp')];
    const trashImg = window.SPRITES?.buildings?.[this.getTimeOfDaySpriteKey('street_trash_can')];
    const benchImg = window.SPRITES?.buildings?.[this.getTimeOfDaySpriteKey('street_bench')];

    // Anchor lamps, benches, and trash cans down near the edge of the curb (sidewalk meets curb at groundY + 54)
    const curbBaseY = groundY + 52;

    // Repeating 12-lamp pattern around each lamp:
    // Every 6 lamps has 4 benches (2/3) + 2 trash cans (1/3) = 6 props total (equal to lamp count),
    // mixing 2 benches, 1 bench, 1 can, 1 can + 1 bench, and none on left/right of the lamp.
    const propPatterns = [
      { left: 'bench', right: 'bench' },       // 2 benches
      { left: 'trash_can', right: null },      // 1 can
      { left: null, right: null },             // none
      { left: 'bench', right: 'trash_can' },   // 1 bench + 1 can
      { left: null, right: 'bench' },          // 1 bench
      { left: null, right: null },             // none
      { left: 'trash_can', right: 'bench' },   // 1 can + 1 bench
      { left: 'bench', right: null },          // 1 bench
      { left: null, right: null },             // none
      { left: 'bench', right: 'bench' },       // 2 benches
      { left: null, right: 'trash_can' },      // 1 can
      { left: null, right: null }              // none
    ];

    const drawSideProp = (kind, px, baseY) => {
      if (!kind) return;
      if (kind === 'bench') {
        if (benchImg && benchImg.complete && benchImg.naturalWidth > 0) {
          const drawH = 26;
          const drawW = Math.round(drawH * (benchImg.naturalWidth / benchImg.naturalHeight));
          ctx.drawImage(benchImg, Math.round(px - drawW * 0.5), baseY - drawH + 2, drawW, drawH);
        } else {
          ctx.fillStyle = '#33588a';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 2;
          ctx.fillRect(px - 24, baseY - 12, 48, 12);
          ctx.strokeRect(px - 24, baseY - 12, 48, 12);
        }
      } else if (kind === 'trash_can') {
        if (trashImg && trashImg.complete && trashImg.naturalWidth > 0) {
          const drawH = 38;
          const drawW = Math.round(drawH * (trashImg.naturalWidth / trashImg.naturalHeight));
          ctx.drawImage(trashImg, Math.round(px - drawW * 0.5), baseY - drawH + 2, drawW, drawH);
        } else {
          ctx.fillStyle = '#33588a';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 2;
          ctx.fillRect(px - 9, baseY - 26, 18, 26);
          ctx.strokeRect(px - 9, baseY - 26, 18, 26);
        }
      }
    };

    for (let s = minSlot; s <= maxSlot; s++) {
      if (this.crossStreets.includes(s)) continue;
      const lx = s * this.slotWidth - 95;
      if (lx < bounds.minX || lx > bounds.maxX) continue;

      // Soft night light cone beneath the lamp head
      if (!this.daylightMode) {
        const coneTopY = curbBaseY - 156;
        const cone = ctx.createRadialGradient(lx + 10, coneTopY, 4, lx + 10, curbBaseY - 24, 95);
        cone.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
        cone.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(lx + 2, coneTopY);
        ctx.lineTo(lx + 18, coneTopY);
        ctx.lineTo(lx + 62, curbBaseY + 6);
        ctx.lineTo(lx - 42, curbBaseY + 6);
        ctx.closePath();
        ctx.fill();
      }

      // Draw Street Lamp PNG near the edge of the curb
      if (lampImg && lampImg.complete && lampImg.naturalWidth > 0) {
        const lampH = 175;
        const lampW = Math.round(lampH * (lampImg.naturalWidth / lampImg.naturalHeight));
        ctx.drawImage(lampImg, Math.round(lx - lampW * 0.35), curbBaseY - lampH + 2, lampW, lampH);
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.fillRect(lx - 3, curbBaseY - 155, 6, 155);
        ctx.strokeRect(lx - 3, curbBaseY - 155, 6, 155);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(lx - 12, curbBaseY - 160, 24, 7);
        ctx.strokeRect(lx - 12, curbBaseY - 160, 24, 7);
      }

      // Place benches and trash cans to the left or right of the lamp near the curb edge
      const pattern = propPatterns[((s % propPatterns.length) + propPatterns.length) % propPatterns.length];
      if (pattern.left) {
        const leftOffset = pattern.left === 'bench' ? -44 : -26;
        drawSideProp(pattern.left, lx + leftOffset, curbBaseY);
      }
      if (pattern.right) {
        const rightOffset = pattern.right === 'bench' ? 44 : 26;
        drawSideProp(pattern.right, lx + rightOffset, curbBaseY);
      }
    }
  }

  drawPedestrians(ctx, groundY) {
    const bounds = this.getActiveRenderBounds(this.canvas.width || 1280);
    const girlCycle = ['Girl1a', 'Girl2', 'Girl3', 'Girl4', 'Girl1b', 'Girl2', 'Girl3', 'Girl4'];
    for (const p of this.pedestrians) {
      if (p.x < bounds.minX || p.x > bounds.maxX) continue;
      // Slight sidewalk depth variation based on direction so pedestrians pass each other naturally
      const py = groundY + (p.dir > 0 ? 22 : 16);
      const frameKey = girlCycle[(p.frameIndex || 0) % girlCycle.length];
      const girlImg = window.SPRITES?.pedestrians?.[frameKey];

      if (girlImg && girlImg.complete && girlImg.naturalWidth > 0) {
        ctx.save();
        ctx.translate(p.x, py);
        // Girl sprites natively face Right (dir = 1); flip horizontally when walking Left (dir = -1)
        if (p.dir < 0) ctx.scale(-1, 1);

        const drawH = 88;
        const drawW = Math.round(drawH * (girlImg.naturalWidth / girlImg.naturalHeight));
        ctx.drawImage(girlImg, Math.round(-drawW * 0.5), -drawH + 5, drawW, drawH);
        ctx.restore();
        continue;
      }

      const legSwing = Math.sin(p.phase) * 5;

      ctx.save();
      ctx.translate(p.x, py);
      ctx.scale(p.dir, 1);
      ctx.fillStyle = '#4a72a8';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2.2;

      ctx.fillRect(-4 + legSwing * 0.5, -26, 5, 26);
      ctx.strokeRect(-4 + legSwing * 0.5, -26, 5, 26);
      ctx.fillRect(1 - legSwing * 0.5, -26, 5, 26);
      ctx.strokeRect(1 - legSwing * 0.5, -26, 5, 26);

      ctx.fillStyle = '#6495c7';
      ctx.fillRect(-7, -54, 14, 28);
      ctx.strokeRect(-7, -54, 14, 28);

      ctx.fillStyle = '#93c5fd';
      ctx.beginPath();
      ctx.arc(0, -62, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawForegroundVehicles(ctx, groundY) {
    // Place vehicles down on the asphalt street deck (road starts at groundY + 66)
    const roadY = groundY + 136;
    const busFrames = ['bus3', 'bus4', 'bus5', 'bus6'];
    const carFrames = ['car1', 'car2', 'car3', 'car4', 'car5', 'car6'];

    const bounds = this.getActiveRenderBounds(this.canvas.width || 1280);
    // Draw upper lane (right-to-left, dir < 0) first so lower lane (left-to-right, dir > 0) renders in front
    const sortedVehicles = [...this.streetVehicles].sort((a, b) => a.dir - b.dir);

    for (const v of sortedVehicles) {
      if (v.x < bounds.minX - 140 || v.x > bounds.maxX + 140) continue;

      // Left-to-right (dir > 0) lowered further down; Right-to-left (dir < 0) raised slightly higher
      const laneY = roadY + (v.dir > 0 ? 24 : -18);

      const fIdx = v.frameIndex || 0;
      const spriteKey = v.kind === 'bus'
        ? busFrames[fIdx % busFrames.length]
        : carFrames[fIdx % carFrames.length];
      const spriteImg = window.SPRITES?.vehicles?.[spriteKey];

      if (spriteImg && spriteImg.complete && spriteImg.naturalWidth > 0) {
        ctx.save();
        ctx.translate(v.x, laneY);

        if (v.kind === 'bus') {
          // bus3..bus6 are natively facing Left (dir === -1).
          // Flip horizontally when going Left-to-Right (dir === 1).
          if (v.dir > 0) ctx.scale(-1, 1);
          const drawW = 285;
          const drawH = 95;
          ctx.drawImage(spriteImg, Math.round(-drawW * 0.5), -drawH + 6, drawW, drawH);
        } else {
          // Car1..Car6 are natively facing Right (dir === 1).
          // Flip horizontally when going Right-to-Left (dir === -1).
          if (v.dir < 0) ctx.scale(-1, 1);
          const drawW = 168;
          const drawH = 72;
          ctx.drawImage(spriteImg, Math.round(-drawW * 0.5), -drawH + 2, drawW, drawH);
        }

        ctx.restore();
        continue;
      }

      ctx.save();
      ctx.translate(v.x, roadY);
      ctx.scale(v.dir, 1);
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;

      if (v.kind === 'bus') {
        ctx.fillStyle = this.daylightMode ? '#94a3b8' : '#355685';
        ctx.fillRect(-110, -68, 220, 62);
        ctx.strokeRect(-110, -68, 220, 62);

        ctx.fillStyle = '#bae6fd';
        for (let wx = -96; wx <= 65; wx += 38) {
          ctx.fillRect(wx, -56, 30, 22);
          ctx.strokeRect(wx, -56, 30, 22);
        }
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-65, -4, 14, 0, Math.PI * 2);
        ctx.arc(65, -4, 14, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = this.daylightMode ? '#cbd5e1' : '#4a6b96';
        ctx.beginPath();
        ctx.moveTo(-68, -10);
        ctx.lineTo(-64, -32);
        ctx.lineTo(-34, -52);
        ctx.lineTo(24, -52);
        ctx.lineTo(58, -30);
        ctx.lineTo(68, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.moveTo(-30, -47);
        ctx.lineTo(20, -47);
        ctx.lineTo(44, -30);
        ctx.lineTo(-48, -30);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-38, -8, 12, 0, Math.PI * 2);
        ctx.arc(38, -8, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

window.StreetExplorationView = StreetExplorationView;	