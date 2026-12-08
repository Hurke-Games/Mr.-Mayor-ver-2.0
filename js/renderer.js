// High-Angle Isometric Cyber-Virtual Holographic Renderer
class IsoRenderer {
  constructor(canvas, minimapCanvas, world, entities) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas.getContext('2d');
    this.world = world;
    this.entities = entities;

    this.tileW = CONFIG.TILE_WIDTH;
    this.tileH = CONFIG.TILE_HEIGHT;

    // Camera state
    this.rotationAngle = 0;
    this.cosRot = 1;
    this.sinRot = 0;
    this.sortedTiles = null;
    this.sortedTilesAngle = null;
    this.camX = 0;
    this.camY = -this.world.size * (this.tileH * 0.45);
    this.zoom = 0.95;

    // Interaction state
    this.hoverTile = null;
    this.selectedTile = null;
    this.activeOverlay = 'none';
    this.activeTool = null;
    this.dragPath = []; // Tiles being dragged for road/zone placement
    this.policeRouteDraft = null; // { station, anchor, waypoints, previewRoute, hoverSegment }
    this.policePlotMode = false;
    this.time = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  centerCameraOn(gx, gy) {
    if (!Number.isFinite(gx) || !Number.isFinite(gy)) return;
    const iso = this.gridToIso(gx, gy);
    this.camX = -iso.x;
    this.camY = -iso.y;
  }

  setRotation(angleRad, pivotGrid = null) {
    const pivot = pivotGrid || this.screenToGridFloat(this.canvas.width * 0.5, this.canvas.height * 0.5);
    this.rotationAngle = angleRad;
    this.cosRot = Math.cos(angleRad);
    this.sinRot = Math.sin(angleRad);
    this.sortedTiles = null;
    if (pivot) {
      const newIso = this.gridToIso(pivot.x, pivot.y);
      this.camX = -newIso.x;
      this.camY = -newIso.y;
    }
  }

  getSortedTiles() {
    const size = this.world.size;
    if (this.sortedTiles && this.sortedTilesAngle === this.rotationAngle && this.sortedTiles.length === size * size) {
      return this.sortedTiles;
    }
    const list = [];
    const c = this.cosRot;
    const s = this.sinRot;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const depth = x * (c + s) + y * (c - s);
        list.push({ x, y, depth });
      }
    }
    list.sort((a, b) => a.depth - b.depth);
    this.sortedTiles = list;
    this.sortedTilesAngle = this.rotationAngle;
    return list;
  }

  // Convert Grid (x, y) to Isometric World coordinates (with 3D turntable rotation around grid center)
  gridToIso(gx, gy) {
    const center = (this.world.size - 1) * 0.5;
    const dx = gx - center;
    const dy = gy - center;
    const rx = center + dx * this.cosRot - dy * this.sinRot;
    const ry = center + dx * this.sinRot + dy * this.cosRot;
    return {
      x: (rx - ry) * (this.tileW * 0.5),
      y: (rx + ry) * (this.tileH * 0.5)
    };
  }

  // Convert Screen pixel (sx, sy) to floating-point Grid (gx, gy)
  screenToGridFloat(sx, sy) {
    const wx = (sx - this.canvas.width * 0.5) / this.zoom - this.camX;
    const wy = (sy - this.canvas.height * 0.5) / this.zoom - this.camY;
    const halfW = this.tileW * 0.5;
    const halfH = this.tileH * 0.5;
    const rx = (wy / halfH + wx / halfW) * 0.5;
    const ry = (wy / halfH - wx / halfW) * 0.5;
    const center = (this.world.size - 1) * 0.5;
    const drx = rx - center;
    const dry = ry - center;
    const gx = center + drx * this.cosRot + dry * this.sinRot;
    const gy = center - drx * this.sinRot + dry * this.cosRot;
    return { x: gx, y: gy };
  }

  // Convert Screen pixel (sx, sy) to integer Grid (gx, gy)
  screenToGrid(sx, sy) {
    const g = this.screenToGridFloat(sx, sy);
    return { x: Math.floor(g.x + 0.5), y: Math.floor(g.y + 0.5) };
  }

  isBusinessTileHighlighted(tile) {
    if (!tile || !tile.building) return false;
    const b = tile.building;
    const isBiz = b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind');
    if (!isBiz) return false;
    if (this.activeOverlay === 'biz_upgradable') {
      return Boolean(b.ownedByPlayer && Math.max(1, b.level || 1) < 4);
    }
    if (this.activeOverlay === 'biz_owned') {
      return Boolean(b.ownedByPlayer);
    }
    // Default ('none' = "For Sale"): only unowned sellable (comm/ind) buildings are visible
    return !b.ownedByPlayer;
  }

  canAffordBusinessTile(tile) {
    const info = this.world.getBusinessPropertyInfo(tile);
    if (!info) return false;
    const cash = this.world.businessMoney || 0;
    const availCredit = this.world.businessStats?.availableCredit ?? Infinity;
    const canFinance = cash >= info.downPayment && info.loanPrincipal <= availCredit;
    const canBuyCash = cash >= info.buyCost;
    return canFinance || canBuyCash;
  }

  getBuildingVisualHeight(tile) {
    if (!tile || !tile.building) return 0;
    const b = tile.building;
    const lvl = b.level || 1;
    if (b.category === 'zones') {
      if (lvl === 0) return 12;
      if (b.zoneType === 'res') return lvl === 1 ? 12 : lvl === 2 ? 26 : lvl === 3 ? 48 : 86;
      if (b.zoneType === 'comm') return lvl === 1 ? 15 : lvl === 2 ? 30 : lvl === 3 ? 58 : 104;
      if (b.zoneType === 'ind') return lvl === 1 ? 14 : lvl === 2 ? 24 : lvl === 3 ? 34 : 54;
    }
    if ((b.size || 1) >= 5) return 52;
    if ((b.size || 1) === 3) return 48;
    if ((b.size || 1) === 2) return 46;
    if (['hospital', 'nuclear_plant', 'coal_plant', 'police', 'scrubber'].includes(b.id)) return 32;
    if (b.category === 'roads') return 4;
    return 22;
  }

  // Picks a building by its 3D extruded screen bounds (front-to-back) so clicking tall roofs/towers selects that exact building
  pickTileAtScreen(sx, sy) {
    const wx = (sx - this.canvas.width * 0.5) / this.zoom - this.camX;
    const wy = (sy - this.canvas.height * 0.5) / this.zoom - this.camY;
    const ordered = this.getSortedTiles();
    const hw = this.tileW * 0.5;
    const hh = this.tileH * 0.5;

    for (let i = ordered.length - 1; i >= 0; i--) {
      const { x, y } = ordered[i];
      const tile = this.world.grid[y][x];
      if (!tile || !tile.building || tile.building.category === 'roads') continue;
      const h = this.getBuildingVisualHeight(tile);
      if (h <= 6) continue;
      const iso = this.gridToIso(x, y);
      if (
        wx >= iso.x - hw * 0.88 &&
        wx <= iso.x + hw * 0.88 &&
        wy >= iso.y - h - hh * 0.55 &&
        wy <= iso.y + hh * 0.65
      ) {
        return { x, y };
      }
    }
    return this.screenToGrid(sx, sy);
  }

  render(dt) {
    this.time += dt;
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    // 1. Cyber-Virtual Cyberspace Background
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 50, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
    bgGrad.addColorStop(0, '#071124');
    bgGrad.addColorStop(0.6, '#030814');
    bgGrad.addColorStop(1, '#010308');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(this.camX, this.camY);

    const size = this.world.size;
    const showUndergroundPower = this.activeOverlay === 'power' || this.activeTool === 'powerline_under';
    const showUndergroundWater = this.activeOverlay === 'water' || this.activeTool === 'water_pipe' || this.activeTool === 'water_pump';
    const isTrafficView = this.activeOverlay === 'traffic';
    const isPowerView = this.activeOverlay === 'power';
    const isWaterView = this.activeOverlay === 'water';
    const isFilteredOverlay = isTrafficView || isPowerView || isWaterView;

    // Determine visible bounds for culling
    const halfW = this.tileW * 0.5;
    const halfH = this.tileH * 0.5;
    const orderedTiles = this.getSortedTiles();

    // 2. Render Base Terrain Tiles, Rivers, Lakes, Zones, and Overlay Heatmaps
    for (let i = 0; i < orderedTiles.length; i++) {
      const { x, y } = orderedTiles[i];
      const iso = this.gridToIso(x, y);
      if (!this.isVisible(iso.x, iso.y, 140)) continue;
      const tile = this.world.grid[y][x];
      this.drawBaseTile(ctx, tile, iso.x, iso.y, halfW, halfH, showUndergroundPower, showUndergroundWater);
    }

    // 3. Render River Boats (underneath bridges)
    this.drawBoats(ctx);

    // 4. Render Roads, Bridges, Pedestrians, Vehicles, Buildings, Trees, Pylons & Monorails in Painter's Order (back-to-front)
    // In Traffic Flow, Electrical Grid, or Water View, only the items related to that view stay 100% opaque while all other buildings become see-through!
    for (let i = 0; i < orderedTiles.length; i++) {
      const { x, y } = orderedTiles[i];
      const iso = this.gridToIso(x, y);
      if (!this.isVisible(iso.x, iso.y, 320)) continue;
      const tile = this.world.grid[y][x];

      if (tile.terrain === 'forest' && !tile.building) {
        if (isFilteredOverlay || this.world.playerRole === 'businessman') {
          ctx.save();
          ctx.globalAlpha = 0.18;
          this.drawHoloForest(ctx, tile, iso.x, iso.y);
          ctx.restore();
        } else {
          this.drawHoloForest(ctx, tile, iso.x, iso.y);
        }
      }

      if (tile.building) {
        let isRelevantItem = true;
        if (isTrafficView) {
          isRelevantItem =
            ['road', 'avenue', 'highway', 'monorail', 'bus_station', 'railway_station'].includes(tile.building.id) ||
            Boolean(tile.building.hasElevatedRail) ||
            Boolean(tile.elevatedRail);
        } else if (isPowerView) {
          isRelevantItem = tile.building.category === 'power';
        } else if (isWaterView) {
          isRelevantItem = tile.building.id === 'water_pump';
        }

        if (!isRelevantItem) {
          ctx.save();
          ctx.globalAlpha = 0.22;
          this.drawStructure(ctx, tile, iso.x, iso.y, halfW, halfH);
          ctx.restore();
        } else {
          this.drawStructure(ctx, tile, iso.x, iso.y, halfW, halfH);
        }
      }
    }

    // 5. Render Power Line Catenary Wires & Tier-4 Ring Skybridges/Crowns
    if (this.world.playerRole === 'businessman') {
      ctx.save();
      ctx.globalAlpha = 0.18;
      this.drawPowerWires(ctx);
      this.drawTier4RingCrowns(ctx);
      ctx.restore();
    } else if (isPowerView) {
      this.drawPowerWires(ctx);
      ctx.save();
      ctx.globalAlpha = 0.2;
      this.drawTier4RingCrowns(ctx);
      ctx.restore();
    } else if (isTrafficView || isWaterView) {
      ctx.save();
      ctx.globalAlpha = 0.2;
      this.drawPowerWires(ctx);
      this.drawTier4RingCrowns(ctx);
      ctx.restore();
    } else {
      this.drawPowerWires(ctx);
      this.drawTier4RingCrowns(ctx);
    }

    // 6. Render Moving Vehicles, Pedestrians, Commuter Trains, and Smoke/Vapor Plumes
    this.drawPedestrians(ctx);
    this.drawVehicles(ctx);
    this.drawTrains(ctx);
    this.drawParticles(ctx);

    // 6.5 Render Police Tactical Overlays (always for Police Chief, and live on Mayor's Crime Rate overlay!)
    if (this.world.playerRole === 'police' || this.activeOverlay === 'crime') {
      this.drawPoliceOperationsOverlay(ctx);
    }

    // 6.6 Render Journalist 3-Hotspot Story Chain Beacons & Clue Trails
    if (this.world.playerRole === 'journalist') {
      this.drawJournalistPulseOverlay(ctx);
    }

    // 7. Render Hover Tool Preview, Radius Circle, and Drag Placement Preview
    this.drawToolPreview(ctx, halfW, halfH);

    ctx.restore();

    // 8. Render Minimap
    this.renderMinimap();
  }

  isVisible(wx, wy, margin = 120) {
    const sx = (wx + this.camX) * this.zoom + this.canvas.width * 0.5;
    const sy = (wy + this.camY) * this.zoom + this.canvas.height * 0.5;
    return (
      sx >= -margin * this.zoom &&
      sx <= this.canvas.width + margin * this.zoom &&
      sy >= -margin * this.zoom &&
      sy <= this.canvas.height + margin * this.zoom
    );
  }

  drawDiamond(ctx, cx, cy, hw, hh) {
    const c = this.cosRot;
    const s = this.sinRot;
    const ux = (c - s) * hw;
    const uy = (c + s) * hh;
    const vx = (-s - c) * hw;
    const vy = (c - s) * hh;

    ctx.beginPath();
    ctx.moveTo(cx - 0.5 * (ux + vx), cy - 0.5 * (uy + vy));
    ctx.lineTo(cx + 0.5 * (ux - vx), cy + 0.5 * (uy - vy));
    ctx.lineTo(cx + 0.5 * (ux + vx), cy + 0.5 * (uy + vy));
    ctx.lineTo(cx - 0.5 * (ux - vx), cy - 0.5 * (uy - vy));
    ctx.closePath();
  }

  drawBaseTile(ctx, tile, cx, cy, hw, hh, showUndergroundPower, showUndergroundWater) {
    this.drawDiamond(ctx, cx, cy, hw, hh);

    // Terrain fill
    if (tile.terrain === 'river' || tile.terrain === 'lake') {
      const pulse = Math.sin(this.time * 2.6 + (tile.x + tile.y) * 0.45) * 0.15;
      ctx.fillStyle = tile.terrain === 'river'
        ? `rgba(6, 78, 115, ${0.85 + pulse})`
        : `rgba(8, 58, 98, ${0.88 + pulse})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Animated data-ripple wave on water
      const waveOffset = ((this.time * 12 + tile.y * 5) % 16) - 8;
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.35)';
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy + waveOffset * 0.35);
      ctx.lineTo(cx + 10, cy + waveOffset * 0.35);
      ctx.stroke();
    } else {
      // Natural cyber-emerald digital terrain with visible grid on undeveloped terrain
      const checker = (tile.x + tile.y) % 2 === 0;
      ctx.fillStyle = tile.terrain === 'forest'
        ? (checker ? '#062822' : '#05221d')
        : (checker ? '#071b24' : '#06161f');
      ctx.fill();

      // Visible holographic grid on undeveloped land and under-construction zones
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.16)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Zone base color pad (Light Green for Res, Medium Blue for Comm, Cyber Amber for Ind)
    if (tile.building && tile.building.category === 'zones') {
      const zType = tile.building.zoneType;
      this.drawDiamond(ctx, cx, cy, hw - 2, hh - 1);
      if (zType === 'res') {
        ctx.fillStyle = tile.building.level === 0 ? 'rgba(110, 231, 183, 0.42)' : 'rgba(52, 211, 153, 0.24)';
        ctx.strokeStyle = '#6ee7b7';
      } else if (zType === 'comm') {
        ctx.fillStyle = tile.building.level === 0 ? 'rgba(56, 189, 248, 0.44)' : 'rgba(14, 165, 233, 0.25)';
        ctx.strokeStyle = '#38bdf8';
      } else {
        ctx.fillStyle = tile.building.level === 0 ? 'rgba(251, 191, 36, 0.42)' : 'rgba(245, 158, 11, 0.24)';
        ctx.strokeStyle = '#fbbf24';
      }
      if (this.world.playerRole === 'businessman') {
        const isActiveBM = this.isBusinessTileHighlighted(tile);
        ctx.save();
        ctx.globalAlpha = isActiveBM ? 1.0 : 0.20;
        ctx.fill();
        ctx.lineWidth = isActiveBM ? 2.6 : 1.0;
        if (isActiveBM) {
          if (this.activeOverlay === 'biz_upgradable') {
            ctx.strokeStyle = '#fb923c';
          } else if (this.activeOverlay === 'biz_owned') {
            ctx.strokeStyle = tile.building.businessEthics === 'corrupt' ? '#c084fc' : '#4ade80';
          } else {
            // For Sale ('none'): white if affordable, red if too poor
            ctx.strokeStyle = this.canAffordBusinessTile(tile) ? '#ffffff' : '#ef4444';
          }
        }
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fill();
        ctx.lineWidth = tile.building.ownedByPlayer ? 2.6 : 1.4;
        if (tile.building.ownedByPlayer) {
          ctx.strokeStyle = tile.building.businessEthics === 'corrupt' ? '#a855f7' : '#10b981';
        }
        ctx.stroke();
      }
    } else if (tile.building && (tile.building.size || 1) > 1) {
      // Multi-tile (2x2 Civic / Education or 5x5 Special Project Stadium) foundation pad
      const toolDef = CONFIG.TOOLS[tile.building.id];
      this.drawDiamond(ctx, cx, cy, hw - 1, hh - 0.5);
      ctx.fillStyle = toolDef ? `${toolDef.color}38` : 'rgba(232, 121, 249, 0.25)';
      ctx.strokeStyle = toolDef ? toolDef.stroke : '#f0abfc';
      ctx.lineWidth = 1.2;
      ctx.fill();
      ctx.stroke();
    }

    // Active Data Overlay Heatmap (also active on 'none' for Business Man & Police Chief)
    if (this.activeOverlay !== 'none' || this.world.playerRole === 'businessman' || this.world.playerRole === 'police') {
      const ovColor = this.getOverlayTileColor(tile, this.activeOverlay);
      if (ovColor) {
        this.drawDiamond(ctx, cx, cy, hw - 1, hh - 0.5);
        ctx.fillStyle = ovColor;
        ctx.fill();
      }
    }

    // Underground Power Conduit visualization
    if (tile.undergroundPower && showUndergroundPower) {
      this.drawUndergroundConduitOnTile(ctx, tile, cx, cy, hw, hh, 'power');
    }

    // Underground Water Pipe visualization
    if (tile.undergroundWater && showUndergroundWater) {
      this.drawUndergroundConduitOnTile(ctx, tile, cx, cy, hw, hh, 'water');
    }

    // Highlight selected tile
    if (this.selectedTile && this.selectedTile.x === tile.x && this.selectedTile.y === tile.y) {
      this.drawDiamond(ctx, cx, cy, hw, hh);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }

  drawUndergroundConduitOnTile(ctx, tile, cx, cy, hw, hh, kind) {
    ctx.save();
    ctx.globalAlpha = 1.0;
    if (kind === 'power') {
      ctx.strokeStyle = tile.powered ? '#facc15' : '#ef4444';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([4, 3]);
    } else {
      ctx.strokeStyle = tile.pipeWatered ? '#00f5d4' : '#38bdf8';
      ctx.lineWidth = 3.0;
      ctx.setLineDash(tile.pipeWatered ? [] : [5, 3]);
    }

    const dirs = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 }
    ];

    ctx.beginPath();
    let hasConn = false;
    for (const d of dirs) {
      const nt = this.world.getTile(tile.x + d.dx, tile.y + d.dy);
      if (!nt) continue;
      const connected = kind === 'power'
        ? (nt.undergroundPower || Boolean(nt.building && (nt.building.id === 'powerline_above' || CONFIG.TOOLS[nt.building.id]?.powerGen)))
        : (nt.undergroundWater || Boolean(nt.building && nt.building.id === 'water_pump'));
      if (connected) {
        const nIso = this.gridToIso(tile.x + d.dx, tile.y + d.dy);
        ctx.moveTo(cx, cy);
        ctx.lineTo((cx + nIso.x) * 0.5, (cy + nIso.y) * 0.5);
        hasConn = true;
      }
    }

    if (!hasConn) {
      ctx.moveTo(cx - hw * 0.4, cy);
      ctx.lineTo(cx + hw * 0.4, cy);
      ctx.moveTo(cx, cy - hh * 0.4);
      ctx.lineTo(cx, cy + hh * 0.4);
    }
    ctx.stroke();

    // Node dot at tile center
    ctx.fillStyle = kind === 'power'
      ? (tile.powered ? '#fef08a' : '#ef4444')
      : (tile.pipeWatered ? '#00f5d4' : '#38bdf8');
    ctx.beginPath();
    ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  getOverlayTileColor(tile, overlay) {
    // Business Man Investment Overlays (3 focused lenses):
    // 1. 'none' ("For Sale"): bright white if affordable (20% down or cash), bright red if too poor
    // 2. 'biz_upgradable' ("Upgradable"): bright orange on owned properties with level < 4
    // 3. 'biz_owned' ("Owned"): bright green (Good) / purple (Corrupt) on all owned properties
    if (this.world.playerRole === 'businessman') {
      const b = tile.building;
      const isBiz = b && b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind');
      if (!isBiz) return null;

      if (overlay === 'none') {
        if (b.ownedByPlayer) return null;
        return this.canAffordBusinessTile(tile)
          ? 'rgba(255, 255, 255, 0.44)'
          : 'rgba(239, 68, 68, 0.48)';
      }
      if (overlay === 'biz_upgradable') {
        const canUpg = b.ownedByPlayer && Math.max(1, b.level || 1) < 4;
        return canUpg ? 'rgba(251, 146, 60, 0.56)' : null;
      }
      if (overlay === 'biz_owned') {
        if (!b.ownedByPlayer) return null;
        return b.businessEthics === 'corrupt'
          ? 'rgba(192, 132, 252, 0.58)'
          : 'rgba(74, 222, 128, 0.56)';
      }
      return null;
    }

    // Police Chief Tactical Overlays (mirrors the actual Crime Map + Patrol Coverage & Investigations lenses)
    if (this.world.playerRole === 'police') {
      const ov = overlay === 'none' ? 'crime' : overlay;
      if (ov === 'patrols') {
        const pInfo = this.world.policeTilePatrol?.[`${tile.x},${tile.y}`];
        if (pInfo && pInfo.daysLeft > 0) {
          if (pInfo.daysLeft >= 4) return `rgba(56, 189, 248, ${(0.22 + 0.34 * (pInfo.effectiveness || 1)).toFixed(2)})`;
          return 'rgba(251, 191, 36, 0.42)'; // Expiring within 3 days!
        }
        if (tile.building && (this.world.isRoadSurface(tile) || tile.building.category === 'zones')) {
          return 'rgba(244, 63, 94, 0.30)';
        }
        return null;
      }
      if (ov === 'investigations') {
        if (tile.building && tile.building.exposedCorruptByPolice) {
          return 'rgba(192, 132, 252, 0.65)';
        }
        const inSup = (this.world.policeSuppressionZones || []).some(sz =>
          sz.daysRemaining > 0 && Math.hypot(tile.x - sz.x, tile.y - sz.y) <= (sz.radius || 10)
        );
        if (inSup) return 'rgba(52, 211, 153, 0.24)';
        if (tile.crime > 25) return `rgba(244, 63, 94, ${Math.min(0.55, tile.crime / 110)})`;
        return null;
      }
      // Default 'crime' lens: mirrors the exact live Crime Map + highlights exposed corrupt buildings
      if (tile.building && tile.building.exposedCorruptByPolice) {
        return 'rgba(192, 132, 252, 0.55)';
      }
      if (tile.crime <= 5) return 'rgba(59, 130, 246, 0.14)';
      return `rgba(244, 63, 94, ${Math.min(0.75, tile.crime / 95)})`;
    }

    // Journalist Per-Beat Map Overlays (1: City Hall Beat, 2: Corporate Beat, 3: Precinct & Street Beat)
    if (this.world.playerRole === 'journalist') {
      if (tile.building && tile.building.id === 'news_hq') return 'rgba(34, 211, 238, 0.55)';
      const activeTopic = this.getActiveJournalistBeatTopic();
      const match = this.world.findActiveHotspotMatch ? this.world.findActiveHotspotMatch(tile) : null;
      if (match && match.story && match.story.topic === activeTopic) {
        if (activeTopic === 'mayor') return 'rgba(250, 204, 21, 0.55)';
        if (activeTopic === 'businessman') return 'rgba(56, 189, 248, 0.55)';
        return 'rgba(244, 63, 94, 0.55)';
      }
      if (activeTopic === 'mayor') {
        if (tile.building && tile.building.id === 'city_hall') return 'rgba(250, 204, 21, 0.35)';
        if (tile.building && tile.building.category === 'zones' && (!tile.powered || !tile.watered)) return 'rgba(251, 146, 60, 0.35)';
      } else if (activeTopic === 'businessman') {
        if (tile.building && tile.building.ownedByPlayer) {
          return tile.building.businessEthics === 'corrupt' ? 'rgba(192, 132, 252, 0.42)' : 'rgba(56, 189, 248, 0.28)';
        }
        if ((tile.pollution || 0) >= 35) return 'rgba(163, 230, 53, 0.30)';
      } else if (activeTopic === 'crime') {
        if (tile.building && tile.building.id === 'police') return 'rgba(96, 165, 250, 0.38)';
        if ((tile.crime || 0) >= 30) return `rgba(244, 63, 94, ${Math.min(0.45, tile.crime / 140)})`;
      }
      return null;
    }

    switch (overlay) {
      case 'power':
        if (tile.building || tile.undergroundPower) {
          return tile.powered ? 'rgba(250, 204, 21, 0.42)' : 'rgba(239, 68, 68, 0.55)';
        }
        return null;
      case 'water':
        if (tile.terrain === 'river' || tile.terrain === 'lake') {
          return 'rgba(14, 165, 233, 0.55)';
        }
        if (tile.building && tile.building.id === 'water_pump') {
          return (tile.powered && tile.building.hasWaterSource)
            ? 'rgba(0, 245, 212, 0.72)'
            : 'rgba(239, 68, 68, 0.75)';
        }
        if (tile.watered) {
          return 'rgba(56, 189, 248, 0.46)';
        }
        if (tile.building || tile.undergroundWater) {
          return 'rgba(239, 68, 68, 0.52)';
        }
        return null;
      case 'pollution':
        if (tile.pollution <= 2) return null;
        return `rgba(163, 230, 53, ${Math.min(0.75, tile.pollution / 100)})`;
      case 'crime':
        if (tile.crime <= 5) return 'rgba(59, 130, 246, 0.14)';
        return `rgba(244, 63, 94, ${Math.min(0.75, tile.crime / 95)})`;
      case 'traffic':
        if (tile.building && (tile.building.id === 'bus_station' || tile.building.id === 'railway_station')) {
          return 'rgba(6, 182, 212, 0.62)';
        }
        if (!this.world.isRoadSurface(tile) && !this.world.hasRail(tile)) return null;
        if (tile.traffic < 25) return 'rgba(52, 211, 153, 0.5)';
        if (tile.traffic < 60) return 'rgba(251, 191, 36, 0.65)';
        return 'rgba(239, 68, 68, 0.8)';
      case 'health':
        return `rgba(16, 185, 129, ${Math.min(0.68, tile.health / 120)})`;
      case 'morale':
        if (tile.morale >= 90) return 'rgba(232, 121, 249, 0.62)'; // Highlights >=90% Tier-4 eligible tiles!
        if (tile.morale >= 65) return 'rgba(56, 189, 248, 0.36)';
        return 'rgba(249, 115, 22, 0.45)';
      default:
        return null;
    }
  }

  // Draw dense holographic wireframe trees on forest tiles
  drawHoloForest(ctx, tile, cx, cy) {
    const treePositions = [
      { ox: 0, oy: -4, h: 15 },
      { ox: -11, oy: 2, h: 12 },
      { ox: 11, oy: 3, h: 13 }
    ];
    for (const tp of treePositions) {
      const tx = cx + tp.ox;
      const ty = cy + tp.oy;
      // Trunk
      ctx.strokeStyle = '#0d9488';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx, ty - 4);
      ctx.stroke();

      // Glowing cyber-canopy cone
      ctx.fillStyle = 'rgba(16, 185, 129, 0.35)';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx, ty - tp.h);
      ctx.lineTo(tx + 6, ty - 3);
      ctx.lineTo(tx, ty - 1);
      ctx.lineTo(tx - 6, ty - 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Draw a 3D isometric prism (extruded box on isometric footprint)
  drawIsoBox(ctx, cx, cy, w, d, h, topColor, leftColor, rightColor, strokeColor, windows = null) {
    const hw = w * 0.5;
    const hh = d * 0.5;

    const pTop = { x: cx, y: cy - hh };
    const pRight = { x: cx + hw, y: cy };
    const pBottom = { x: cx, y: cy + hh };
    const pLeft = { x: cx - hw, y: cy };

    // Left face
    ctx.fillStyle = leftColor;
    ctx.beginPath();
    ctx.moveTo(pLeft.x, pLeft.y);
    ctx.lineTo(pBottom.x, pBottom.y);
    ctx.lineTo(pBottom.x, pBottom.y - h);
    ctx.lineTo(pLeft.x, pLeft.y - h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Right face
    ctx.fillStyle = rightColor;
    ctx.beginPath();
    ctx.moveTo(pBottom.x, pBottom.y);
    ctx.lineTo(pRight.x, pRight.y);
    ctx.lineTo(pRight.x, pRight.y - h);
    ctx.lineTo(pBottom.x, pBottom.y - h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Top face
    ctx.fillStyle = topColor;
    ctx.beginPath();
    ctx.moveTo(pTop.x, pTop.y - h);
    ctx.lineTo(pRight.x, pRight.y - h);
    ctx.lineTo(pBottom.x, pBottom.y - h);
    ctx.lineTo(pLeft.x, pLeft.y - h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Optional glowing window strips on left & right faces
    if (windows && h >= 14) {
      ctx.strokeStyle = windows;
      ctx.lineWidth = 1;
      const rows = Math.floor(h / 7);
      for (let r = 1; r < rows; r++) {
        const wy = r * 6;
        // Left face window line
        ctx.beginPath();
        ctx.moveTo(pLeft.x + 3, pLeft.y - wy + 1.5);
        ctx.lineTo(pBottom.x - 3, pBottom.y - wy - 1.5);
        ctx.stroke();
        // Right face window line
        ctx.beginPath();
        ctx.moveTo(pBottom.x + 3, pBottom.y - wy - 1.5);
        ctx.lineTo(pRight.x - 3, pRight.y - wy + 1.5);
        ctx.stroke();
      }
    }
  }

  // Draw any building/road/zone structure on tile
  drawStructure(ctx, tile, cx, cy, hw, hh) {
    const b = tile.building;
    if (!b) return;

    if (this.world.playerRole === 'businessman') {
      const isHighlighted = this.isBusinessTileHighlighted(tile);
      if (!isHighlighted) {
        ctx.save();
        ctx.globalAlpha = b.category === 'roads' ? 0.32 : 0.20;
        this._drawStructureInner(ctx, tile, cx, cy, hw, hh);
        ctx.restore();
        return;
      }

      // Highlighted target building in the active Business Man map mode:
      // Render at full brightness + glowing 3D wireframe highlight around the building
      this._drawStructureInner(ctx, tile, cx, cy, hw, hh);
      const h = this.getBuildingVisualHeight(tile);
      let glowCol = '#ffffff';
      if (this.activeOverlay === 'biz_upgradable') {
        glowCol = '#fb923c'; // Bright orange highlight
      } else if (this.activeOverlay === 'biz_owned') {
        glowCol = b.businessEthics === 'corrupt' ? '#c084fc' : '#4ade80'; // Bright green (Good) or purple (Corrupt)
      } else {
        // For Sale ('none'): bright white if affordable, bright red if too poor
        glowCol = this.canAffordBusinessTile(tile) ? '#ffffff' : '#ef4444';
      }
      ctx.save();
      ctx.shadowColor = glowCol;
      ctx.shadowBlur = 12;
      this.drawIsoBox(
        ctx,
        cx,
        cy + 3,
        44,
        22,
        h,
        'rgba(255, 255, 255, 0.08)',
        'rgba(255, 255, 255, 0.04)',
        'rgba(255, 255, 255, 0.06)',
        glowCol
      );
      ctx.restore();
      return;
    }

    this._drawStructureInner(ctx, tile, cx, cy, hw, hh);
  }

  _drawStructureInner(ctx, tile, cx, cy, hw, hh) {
    const b = tile.building;
    if (!b) return;

    // 1. BUS STATION (in 'roads' category for Transit menu, rendered as a 3D transit building)
    if (b.id === 'bus_station') {
      this.drawSpecialBuilding(ctx, tile, cx, cy, hw, hh);
      this.drawStatusIcons(ctx, tile, cx, cy - 42);
      return;
    }

    // 2. ROADS, AVENUES, HIGHWAYS, RAISED RAIL (MONORAIL), RAILWAY STATIONS & BRIDGES
    if (b.category === 'roads') {
      this.drawRoadTile(ctx, tile, cx, cy, hw, hh);
      if (b.id === 'railway_station') {
        if ((b.size || 1) > 1) {
          const ox = b.originX ?? tile.x;
          const oy = b.originY ?? tile.y;
          const sz = b.size || 2;
          const frontX = (this.cosRot + this.sinRot) >= 0 ? (ox + sz - 1) : ox;
          const frontY = (this.cosRot - this.sinRot) >= 0 ? (oy + sz - 1) : oy;
          if (tile.x === frontX && tile.y === frontY) {
            const centerIso = this.gridToIso(ox + (sz - 1) * 0.5, oy + (sz - 1) * 0.5);
            // 2x2 Railway Station Terminal Concourse & Arched Canopy
            this.drawIsoBox(
              ctx, centerIso.x, centerIso.y + 6, 86, 43, 24,
              'rgba(34, 211, 238, 0.86)',
              'rgba(14, 116, 144, 0.92)',
              'rgba(8, 145, 178, 0.90)',
              '#67e8f9',
              'rgba(224, 242, 254, 0.88)'
            );
            this.drawIsoBox(
              ctx, centerIso.x, centerIso.y - 20, 62, 31, 16,
              'rgba(103, 232, 249, 0.90)',
              'rgba(22, 78, 99, 0.92)',
              'rgba(14, 116, 144, 0.90)',
              '#00f5d4',
              'rgba(224, 242, 254, 0.92)'
            );
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(centerIso.x, centerIso.y - 40, 3.6, 0, Math.PI * 2);
            ctx.fill();
            this.drawStatusIcons(ctx, tile, centerIso.x, centerIso.y - 64);
          }
        } else {
          this.drawStatusIcons(ctx, tile, cx, cy - 46);
        }
      }
      return;
    }

    // 3. ABOVE-GROUND POWER PYLONS
    if (b.id === 'powerline_above') {
      this.drawPylon(ctx, tile, cx, cy);
      return;
    }

    // 4. ZONES (Residential, Commercial, Industrial: Level 0 Scaffolding -> L1 -> L2 -> L3 -> L4 Ring)
    if (b.category === 'zones') {
      this.drawZoneBuilding(ctx, tile, cx, cy, hw, hh);
      const roofTopY = cy - this.getBuildingVisualHeight(tile) - 14;
      this.drawStatusIcons(ctx, tile, cx, roofTopY);
      return;
    }

    // 5. MULTI-TILE STRUCTURES (2x2 Civic/Edu & 5x5 Special Project City Stadium)
    if ((b.size || 1) > 1) {
      const ox = b.originX ?? tile.x;
      const oy = b.originY ?? tile.y;
      const sz = b.size || 2;
      // Render multi-tile structure once at the front-most tile in painter's order (accounting for map rotation)
      const frontX = (this.cosRot + this.sinRot) >= 0 ? (ox + sz - 1) : ox;
      const frontY = (this.cosRot - this.sinRot) >= 0 ? (oy + sz - 1) : oy;
      if (tile.x !== frontX || tile.y !== frontY) return;
      const centerIso = this.gridToIso(ox + (sz - 1) * 0.5, oy + (sz - 1) * 0.5);
      this.drawSpecialBuilding(ctx, tile, centerIso.x, centerIso.y, hw * sz, hh * sz);
      this.drawStatusIcons(ctx, tile, centerIso.x, centerIso.y - (sz >= 5 ? 96 : sz >= 3 ? 84 : 72));
      return;
    }

    this.drawSpecialBuilding(ctx, tile, cx, cy, hw, hh);
    this.drawStatusIcons(ctx, tile, cx, cy - 45);
  }

  drawRoadTile(ctx, tile, cx, cy, hw, hh) {
    const b = tile.building;
    const isBridge = b.bridge || tile.terrain === 'river';
    const hasSurfaceRoad = this.world.isRoadSurface(tile);
    const hasRaisedRail = this.world.hasRail(tile);

    // If bridge over river, draw support piers
    if (isBridge) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - 18, cy - 2, 4, 10);
      ctx.fillRect(cx + 14, cy - 2, 4, 10);
    }

    // 1. Draw surface Road / Avenue / Highway deck if present (including under Raised Rail & Railway Stations!)
    if (hasSurfaceRoad) {
      const roadKind = b.id === 'railway_station' ? (b.underlyingRoad || 'road') : b.id;
      this.drawDiamond(ctx, cx, cy, hw - 2, hh - 1);
      if (roadKind === 'highway') {
        ctx.fillStyle = 'rgba(30, 27, 75, 0.94)';
        ctx.strokeStyle = '#e879f9';
      } else if (roadKind === 'avenue') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.strokeStyle = '#00f5d4';
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.strokeStyle = '#38bdf8';
      }
      ctx.fill();
      ctx.lineWidth = isBridge ? 2.2 : 1.1;
      ctx.stroke();

      // Interconnected lane markings toward adjacent road tiles
      const dirs = [
        { dx: 1, dy: 0 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: 0, dy: -1 }
      ];

      ctx.strokeStyle = roadKind === 'highway'
        ? 'rgba(232, 121, 249, 0.75)'
        : roadKind === 'avenue'
          ? 'rgba(0, 245, 212, 0.7)'
          : 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = roadKind === 'highway' ? 2.5 : roadKind === 'avenue' ? 1.8 : 1.1;

      ctx.beginPath();
      for (const d of dirs) {
        const nt = this.world.getTile(tile.x + d.dx, tile.y + d.dy);
        if (this.world.isRoadSurface(nt)) {
          const nIso = this.gridToIso(tile.x + d.dx, tile.y + d.dy);
          ctx.moveTo(cx, cy);
          ctx.lineTo((cx + nIso.x) * 0.5, (cy + nIso.y) * 0.5);
        }
      }
      ctx.stroke();

      // Bridge suspension arch if crossing river
      if (isBridge) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx - 18, cy);
        ctx.quadraticCurveTo(cx, cy - 18, cx + 18, cy);
        ctx.stroke();
      }

      // Show underground power or water pipes passing under this road when their overlay/tool is active
      if (tile.undergroundPower && (this.activeOverlay === 'power' || this.activeTool === 'powerline_under')) {
        this.drawUndergroundConduitOnTile(ctx, tile, cx, cy, hw, hh, 'power');
      }
      if (tile.undergroundWater && (this.activeOverlay === 'water' || this.activeTool === 'water_pipe' || this.activeTool === 'water_pump')) {
        this.drawUndergroundConduitOnTile(ctx, tile, cx, cy, hw, hh, 'water');
      }
    }

    // 2. Draw Raised Rail overhead guideway & support pillars (standalone OR built over a road!)
    if (hasRaisedRail) {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.72)';
      if (hasSurfaceRoad) {
        // Straddle pillars on road shoulders so cars drive cleanly underneath
        ctx.fillRect(cx - 13, cy - 16, 3, 15);
        ctx.fillRect(cx + 10, cy - 16, 3, 15);
      } else {
        ctx.fillRect(cx - 2, cy - 16, 4, 16);
      }

      const dirs = [
        { dx: 1, dy: 0 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: 0, dy: -1 }
      ];
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 4;
      ctx.beginPath();
      let anyConn = false;
      for (const d of dirs) {
        const nt = this.world.getTile(tile.x + d.dx, tile.y + d.dy);
        if (this.world.hasRail(nt)) {
          const nIso = this.gridToIso(tile.x + d.dx, tile.y + d.dy);
          ctx.moveTo(cx, cy - 16);
          ctx.lineTo((cx + nIso.x) * 0.5, (cy + nIso.y) * 0.5 - 16);
          anyConn = true;
        }
      }
      if (!anyConn) {
        ctx.moveTo(cx - 14, cy - 16 - 7);
        ctx.lineTo(cx + 14, cy - 16 + 7);
      }
      ctx.stroke();

      // Inner bright rail track core
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    // 3. Draw 1x1 legacy Railway Station overhead platform if size === 1
    if (b.id === 'railway_station' && (b.size || 1) === 1) {
      // Street-level boarding stair/elevator towers on both sidewalks
      this.drawIsoBox(
        ctx, cx - 14, cy + 2, 12, 6, 18,
        'rgba(34, 211, 238, 0.88)',
        'rgba(14, 116, 144, 0.92)',
        'rgba(8, 145, 178, 0.92)',
        '#67e8f9'
      );
      this.drawIsoBox(
        ctx, cx + 14, cy + 2, 12, 6, 18,
        'rgba(34, 211, 238, 0.88)',
        'rgba(14, 116, 144, 0.92)',
        'rgba(8, 145, 178, 0.92)',
        '#67e8f9'
      );
      // Elevated glass concourse canopy over the rail & road crossing
      this.drawIsoBox(
        ctx, cx, cy - 15, 44, 22, 12,
        'rgba(103, 232, 249, 0.82)',
        'rgba(22, 78, 99, 0.88)',
        'rgba(14, 116, 144, 0.88)',
        '#00f5d4',
        'rgba(224, 242, 254, 0.9)'
      );
      // Glowing station roof sign
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx, cy - 30, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPylon(ctx, tile, cx, cy) {
    // Steel lattice cyber-pylon
    ctx.strokeStyle = tile.powered ? '#facc15' : '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy + 2);
    ctx.lineTo(cx, cy - 26);
    ctx.lineTo(cx + 6, cy + 2);
    // Crossbars
    ctx.moveTo(cx - 9, cy - 18);
    ctx.lineTo(cx + 9, cy - 18);
    ctx.moveTo(cx - 6, cy - 24);
    ctx.lineTo(cx + 6, cy - 24);
    ctx.stroke();

    // Glowing insulator nodes
    ctx.fillStyle = tile.powered ? '#fde047' : '#64748b';
    ctx.beginPath();
    ctx.arc(cx, cy - 26, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  drawZoneBuilding(ctx, tile, cx, cy, hw, hh) {
    const b = tile.building;
    const zType = b.zoneType;
    const lvl = b.level;

    // LEVEL 0: Visible Construction Site with Scaffolding, Rotating Crane & Dirt/Grid Plot
    if (lvl === 0) {
      // Scaffolding wireframe box
      const stroke = zType === 'res' ? '#6ee7b7' : zType === 'comm' ? '#38bdf8' : '#fbbf24';
      this.drawIsoBox(
        ctx, cx, cy, 28, 14, 12,
        'rgba(15, 23, 42, 0.35)',
        'rgba(15, 23, 42, 0.45)',
        'rgba(15, 23, 42, 0.55)',
        stroke
      );
      // Rotating mini construction crane
      const angle = this.time * 1.4 + tile.seed * 6;
      const boomX = Math.cos(angle) * 14;
      const boomY = Math.sin(angle) * 7;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4);
      ctx.lineTo(cx, cy - 26);
      ctx.lineTo(cx + boomX, cy - 26 + boomY);
      ctx.stroke();
      return;
    }

    // RESIDENTIAL LEVELS (Light Green / Emerald / Cyan Wireframe)
    if (zType === 'res') {
      if (lvl === 1) {
        // L1: Suburban neighborhood with two cyber-cottages and tiny yard tree
        this.drawIsoBox(
          ctx, cx - 8, cy - 2, 18, 9, 11,
          'rgba(110, 231, 183, 0.78)',
          'rgba(16, 185, 129, 0.65)',
          'rgba(5, 150, 105, 0.72)',
          '#6ee7b7'
        );
        this.drawIsoBox(
          ctx, cx + 8, cy + 3, 16, 8, 9,
          'rgba(110, 231, 183, 0.78)',
          'rgba(16, 185, 129, 0.65)',
          'rgba(5, 150, 105, 0.72)',
          '#6ee7b7'
        );
        // Tiny yard holo-tree
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(cx + 2, cy - 6, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (lvl === 2) {
        // L2: Brick-styled Holo-Apartment Complex
        this.drawIsoBox(
          ctx, cx, cy + 2, 36, 18, 26,
          'rgba(52, 211, 153, 0.78)',
          'rgba(6, 95, 70, 0.82)',
          'rgba(4, 120, 87, 0.85)',
          '#6ee7b7',
          'rgba(167, 243, 208, 0.75)'
        );
      } else if (lvl === 3) {
        // L3: High-Rise Residential Glass Tower
        this.drawIsoBox(
          ctx, cx, cy + 3, 38, 19, 48,
          'rgba(110, 231, 183, 0.85)',
          'rgba(6, 78, 59, 0.84)',
          'rgba(16, 185, 129, 0.78)',
          '#a7f3d0',
          'rgba(209, 250, 229, 0.85)'
        );
        // Spire
        ctx.strokeStyle = '#6ee7b7';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 45);
        ctx.lineTo(cx, cy - 58);
        ctx.stroke();
      } else if (lvl === 4) {
        // L4 (Ring Member): Neo-Arcology Condo Complex Tower (double pop & revenue!)
        this.drawIsoBox(
          ctx, cx, cy + 4, 46, 23, 72,
          'rgba(167, 243, 208, 0.92)',
          'rgba(4, 120, 87, 0.88)',
          'rgba(16, 185, 129, 0.85)',
          '#fef08a',
          'rgba(254, 240, 138, 0.9)'
        );
        // Upper crown tier
        this.drawIsoBox(
          ctx, cx, cy - 68, 28, 14, 18,
          'rgba(250, 204, 21, 0.88)',
          'rgba(16, 185, 129, 0.85)',
          'rgba(52, 211, 153, 0.9)',
          '#ffffff'
        );
      }
      return;
    }

    // COMMERCIAL LEVELS (Medium Blue / Cyan / Magenta Neon Wireframe)
    if (zType === 'comm') {
      if (lvl === 1) {
        // L1: Local Data-Shops with neon signboard
        this.drawIsoBox(
          ctx, cx, cy + 2, 32, 16, 14,
          'rgba(56, 189, 248, 0.75)',
          'rgba(3, 105, 161, 0.78)',
          'rgba(2, 132, 199, 0.82)',
          '#38bdf8',
          'rgba(186, 230, 253, 0.8)'
        );
        // Neon magenta billboard
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - 7, cy - 18, 14, 5);
      } else if (lvl === 2) {
        // L2: Shopping Center with stepped glass atrium
        this.drawIsoBox(
          ctx, cx, cy + 3, 42, 21, 24,
          'rgba(56, 189, 248, 0.8)',
          'rgba(7, 89, 133, 0.85)',
          'rgba(14, 165, 233, 0.82)',
          '#38bdf8',
          'rgba(125, 211, 252, 0.85)'
        );
        this.drawIsoBox(
          ctx, cx, cy - 21, 24, 12, 10,
          'rgba(232, 121, 249, 0.75)',
          'rgba(14, 165, 233, 0.75)',
          'rgba(56, 189, 248, 0.8)',
          '#f0abfc'
        );
      } else if (lvl === 3) {
        // L3: Bustling Downtown Glass Office Tower
        this.drawIsoBox(
          ctx, cx, cy + 3, 40, 20, 56,
          'rgba(125, 211, 252, 0.88)',
          'rgba(12, 74, 110, 0.88)',
          'rgba(2, 132, 199, 0.85)',
          '#38bdf8',
          'rgba(224, 242, 254, 0.9)'
        );
        // Holographic beacon
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 53);
        ctx.lineTo(cx, cy - 68);
        ctx.stroke();
      } else if (lvl === 4) {
        // L4 (Ring Member): Hyper-Corp Glass Mega-Skyscraper (double jobs & revenue!)
        this.drawIsoBox(
          ctx, cx, cy + 4, 48, 24, 86,
          'rgba(186, 230, 253, 0.95)',
          'rgba(8, 47, 73, 0.92)',
          'rgba(14, 165, 233, 0.88)',
          '#e879f9',
          'rgba(240, 171, 252, 0.92)'
        );
        // Crystalline upper spire
        this.drawIsoBox(
          ctx, cx, cy - 82, 28, 14, 24,
          'rgba(240, 171, 252, 0.92)',
          'rgba(56, 189, 248, 0.88)',
          'rgba(192, 132, 252, 0.9)',
          '#ffffff'
        );
      }
      return;
    }

    // INDUSTRIAL LEVELS (Cyber Amber / Orange / Smokestacks)
    if (zType === 'ind') {
      if (lvl === 1) {
        // L1: Cyber-Warehouses
        this.drawIsoBox(
          ctx, cx, cy + 2, 36, 18, 13,
          'rgba(251, 191, 36, 0.72)',
          'rgba(146, 64, 14, 0.82)',
          'rgba(180, 83, 9, 0.82)',
          '#fbbf24'
        );
      } else if (lvl === 2) {
        // L2: Heavy Synth-Factory with puffing smokestack
        this.drawIsoBox(
          ctx, cx, cy + 3, 40, 20, 22,
          'rgba(245, 158, 11, 0.78)',
          'rgba(120, 53, 15, 0.86)',
          'rgba(180, 83, 9, 0.85)',
          '#fbbf24',
          'rgba(254, 243, 199, 0.7)'
        );
        // Smokestack
        ctx.fillStyle = '#78350f';
        ctx.strokeStyle = '#fbbf24';
        ctx.fillRect(cx + 6, cy - 34, 5, 14);
        ctx.strokeRect(cx + 6, cy - 34, 5, 14);
        if (tile.powered && Math.random() < 0.14) {
          this.entities.emitSmoke(tile.x, tile.y, 36, 'rgba(163, 230, 53, 0.45)');
        }
      } else if (lvl === 3) {
        // L3: Refinery & Foundry with twin stacks
        this.drawIsoBox(
          ctx, cx, cy + 3, 44, 22, 32,
          'rgba(251, 191, 36, 0.85)',
          'rgba(120, 53, 15, 0.9)',
          'rgba(217, 119, 6, 0.88)',
          '#fde047',
          'rgba(254, 240, 138, 0.85)'
        );
        ctx.fillStyle = '#451a03';
        ctx.strokeStyle = '#fde047';
        ctx.fillRect(cx - 8, cy - 46, 5, 16);
        ctx.strokeRect(cx - 8, cy - 46, 5, 16);
        ctx.fillRect(cx + 5, cy - 48, 5, 18);
        ctx.strokeRect(cx + 5, cy - 48, 5, 18);
        if (tile.powered && Math.random() < 0.22) {
          this.entities.emitSmoke(tile.x, tile.y, 48, 'rgba(190, 242, 100, 0.5)');
        }
      } else if (lvl >= 4) {
        // L4: Grand Industrial Complex (Larger scale & twin tall towers)
        this.drawIsoBox(
          ctx, cx, cy + 4, 48, 24, 52,
          'rgba(253, 224, 71, 0.92)',
          'rgba(120, 53, 15, 0.94)',
          'rgba(217, 119, 6, 0.92)',
          '#fef08a',
          'rgba(254, 240, 138, 0.92)'
        );
        ctx.fillStyle = '#451a03';
        ctx.strokeStyle = '#fef08a';
        ctx.fillRect(cx - 10, cy - 68, 6, 22);
        ctx.strokeRect(cx - 10, cy - 68, 6, 22);
        ctx.fillRect(cx + 5, cy - 70, 6, 24);
        ctx.strokeRect(cx + 5, cy - 70, 6, 24);
        if (tile.powered && Math.random() < 0.25) {
          this.entities.emitSmoke(tile.x, tile.y, 68, 'rgba(190, 242, 100, 0.55)');
        }
      }
    }
  }

  // Draw Civic, Utility, Power Plants, Parks, Scrubbers, and Stadium
  drawSpecialBuilding(ctx, tile, cx, cy, hw, hh) {
    const id = tile.building.id;

    switch (id) {
      case 'wind_plant': {
        // Pedestal + Spinning 3-blade rotor
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy + 2);
        ctx.lineTo(cx, cy - 30);
        ctx.stroke();

        const baseAngle = this.time * 4.2 + tile.seed * 10;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 3; i++) {
          const a = baseAngle + (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 30);
          ctx.lineTo(cx + Math.cos(a) * 13, cy - 30 + Math.sin(a) * 13);
          ctx.stroke();
        }
        break;
      }

      case 'solar_plant': {
        // 2x2 Angled photovoltaic glass panel array
        const sScale = (tile.building?.size || 1) >= 2 ? 1.95 : 1.0;
        this.drawIsoBox(
          ctx, cx, cy + Math.round(3 * sScale), Math.round(42 * sScale), Math.round(21 * sScale), Math.round(7 * sScale),
          'rgba(56, 189, 248, 0.85)',
          'rgba(14, 116, 144, 0.85)',
          'rgba(2, 132, 199, 0.85)',
          '#fde047'
        );
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = sScale > 1 ? 1.4 : 1;
        ctx.beginPath();
        ctx.moveTo(cx - 14 * sScale, cy - 7 * sScale);
        ctx.lineTo(cx + 14 * sScale, cy - 7 * sScale);
        ctx.moveTo(cx, cy - 14 * sScale);
        ctx.lineTo(cx, cy - 1 * sScale);
        ctx.stroke();
        break;
      }

      case 'coal_plant': {
        // 2x2 Coal Power Station with twin tall puffing smokestacks
        const cScale = (tile.building?.size || 1) >= 2 ? 1.85 : 1.0;
        this.drawIsoBox(
          ctx, cx, cy + Math.round(3 * cScale), Math.round(44 * cScale), Math.round(22 * cScale), Math.round(22 * cScale),
          'rgba(249, 115, 22, 0.84)',
          'rgba(124, 45, 18, 0.92)',
          'rgba(154, 52, 18, 0.90)',
          '#fb923c',
          'rgba(254, 215, 170, 0.78)'
        );
        const stW = Math.round(6 * cScale);
        const stH = Math.round(20 * cScale);
        ctx.fillStyle = '#431407';
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 1.4;
        ctx.fillRect(cx - Math.round(10 * cScale), cy - Math.round(40 * cScale), stW, stH);
        ctx.strokeRect(cx - Math.round(10 * cScale), cy - Math.round(40 * cScale), stW, stH);
        ctx.fillRect(cx + Math.round(4 * cScale), cy - Math.round(40 * cScale), stW, stH);
        ctx.strokeRect(cx + Math.round(4 * cScale), cy - Math.round(40 * cScale), stW, stH);
        if (Math.random() < 0.3) {
          this.entities.emitSmoke(tile.x, tile.y, Math.round(44 * cScale), 'rgba(148, 163, 184, 0.65)');
        }
        break;
      }

      case 'nuclear_plant': {
        // 3x3 Nuclear Power Plant with hyperbolic cooling tower & glowing containment dome
        const nScale = (tile.building?.size || 1) >= 3 ? 2.45 : 1.0;
        this.drawIsoBox(
          ctx, cx, cy + 4 * nScale, Math.round(48 * nScale), Math.round(24 * nScale), Math.round(20 * nScale),
          'rgba(34, 211, 238, 0.84)',
          'rgba(30, 27, 75, 0.92)',
          'rgba(59, 7, 100, 0.90)',
          '#22d3ee',
          'rgba(186, 230, 253, 0.82)'
        );
        // Containment reactor dome on right half
        ctx.fillStyle = 'rgba(56, 189, 248, 0.62)';
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(cx + 12 * nScale, cy - 16 * nScale, 11 * nScale, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Hyperbolic cooling tower(s) on left half
        for (const ox of (nScale > 1 ? [-13 * nScale, 0] : [-9, 9])) {
          if (nScale > 1 && ox === 0) continue;
          const twBase = 9 * nScale;
          const twWaist = 5.5 * nScale;
          const twTop = 7 * nScale;
          const yBot = cy - 14 * nScale;
          const yMid = cy - 30 * nScale;
          const yTop = cy - 46 * nScale;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
          ctx.strokeStyle = '#a855f7';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(cx + ox - twBase, yBot);
          ctx.quadraticCurveTo(cx + ox - twWaist, yMid, cx + ox - twTop, yTop);
          ctx.lineTo(cx + ox + twTop, yTop);
          ctx.quadraticCurveTo(cx + ox + twWaist, yMid, cx + ox + twBase, yBot);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        if (Math.random() < 0.28) {
          this.entities.emitSmoke(tile.x, tile.y, Math.round(44 * nScale), 'rgba(103, 232, 249, 0.55)');
        }
        break;
      }

      case 'police': {
        // 2x2 Police Precinct HQ with flashing red/blue beacon
        const pScale = (tile.building?.size || 1) >= 2 ? 1.95 : 1.0;
        this.drawIsoBox(
          ctx, cx, cy + Math.round(3 * pScale), Math.round(42 * pScale), Math.round(21 * pScale), Math.round(20 * pScale),
          'rgba(59, 130, 246, 0.86)',
          'rgba(23, 37, 84, 0.92)',
          'rgba(30, 64, 175, 0.90)',
          '#60a5fa',
          'rgba(191, 219, 254, 0.85)'
        );
        const flashRed = Math.floor(this.time * 6) % 2 === 0;
        ctx.fillStyle = flashRed ? '#ef4444' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(cx, cy - Math.round(22 * pScale), pScale > 1 ? 5.2 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'fire': {
        // Fire Station
        this.drawIsoBox(
          ctx, cx, cy + 3, 40, 20, 22,
          'rgba(239, 68, 68, 0.85)',
          'rgba(127, 29, 29, 0.9)',
          'rgba(185, 28, 28, 0.88)',
          '#f87171',
          'rgba(254, 202, 202, 0.85)'
        );
        break;
      }

      case 'hospital': {
        // Bio-Med Hospital with glowing cross emblem
        this.drawIsoBox(
          ctx, cx, cy + 3, 44, 22, 34,
          'rgba(16, 185, 129, 0.85)',
          'rgba(6, 78, 59, 0.9)',
          'rgba(4, 120, 87, 0.88)',
          '#34d399',
          'rgba(209, 250, 229, 0.88)'
        );
        // Glowing cross on roof
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy - 34);
        ctx.lineTo(cx + 5, cy - 34);
        ctx.moveTo(cx, cy - 39);
        ctx.lineTo(cx, cy - 29);
        ctx.stroke();
        break;
      }

      case 'city_hall': {
        // 2x2 Grand City Hall with plaza & holographic clock/obelisk spire
        this.drawIsoBox(
          ctx, cx, cy + 8, 96, 48, 44,
          'rgba(232, 121, 249, 0.85)',
          'rgba(74, 4, 78, 0.9)',
          'rgba(112, 26, 117, 0.88)',
          '#f0abfc',
          'rgba(245, 208, 254, 0.88)'
        );
        this.drawIsoBox(
          ctx, cx, cy - 36, 52, 26, 34,
          'rgba(240, 171, 252, 0.92)',
          'rgba(134, 25, 143, 0.9)',
          'rgba(162, 28, 175, 0.9)',
          '#ffffff'
        );
        break;
      }

      case 'news_hq': {
        // 2x2 City News Broadcast HQ with cyan roof & antenna spire
        this.drawIsoBox(
          ctx, cx, cy + 8, 94, 47, 40,
          'rgba(34, 211, 238, 0.85)',
          'rgba(12, 34, 62, 0.92)',
          'rgba(14, 74, 110, 0.9)',
          '#67e8f9',
          'rgba(186, 230, 253, 0.85)'
        );
        this.drawIsoBox(
          ctx, cx, cy - 32, 40, 20, 22,
          'rgba(56, 189, 248, 0.92)',
          'rgba(15, 23, 42, 0.92)',
          'rgba(30, 58, 138, 0.9)',
          '#e0f2fe'
        );
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 54);
        ctx.lineTo(cx, cy - 72);
        ctx.stroke();
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(cx, cy - 73, 2.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'school': {
        // 2x2 Public School with playground
        this.drawIsoBox(
          ctx, cx - 8, cy + 4, 72, 36, 28,
          'rgba(251, 113, 133, 0.82)',
          'rgba(136, 19, 55, 0.88)',
          'rgba(190, 18, 60, 0.85)',
          '#fda4af',
          'rgba(255, 228, 230, 0.8)'
        );
        // Expanded holo-playground ring
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx + 24, cy + 4, 8, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'university': {
        // 2x2 State University with geodesic holo-dome
        this.drawIsoBox(
          ctx, cx, cy + 6, 90, 45, 36,
          'rgba(168, 85, 247, 0.84)',
          'rgba(59, 7, 100, 0.9)',
          'rgba(88, 28, 135, 0.88)',
          '#c084fc',
          'rgba(233, 213, 255, 0.85)'
        );
        ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy - 34, 18, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'bus_station': {
        // Municipal Bus Station with covered boarding canopy & shuttle bus bay
        this.drawIsoBox(
          ctx, cx - 4, cy + 2, 38, 19, 18,
          'rgba(56, 189, 248, 0.86)',
          'rgba(12, 74, 110, 0.92)',
          'rgba(2, 132, 199, 0.88)',
          '#00f5d4',
          'rgba(186, 230, 253, 0.85)'
        );
        // Bus bay overhang canopy
        this.drawIsoBox(
          ctx, cx + 6, cy - 10, 26, 13, 5,
          'rgba(0, 245, 212, 0.8)',
          'rgba(14, 165, 233, 0.8)',
          'rgba(56, 189, 248, 0.85)',
          '#ffffff'
        );
        break;
      }

      case 'stadium': {
        // Colossal 5x5 Special Project City Stadium with tiered bowl, athletic pitch & 4 floodlight towers!
        this.drawIsoBox(
          ctx, cx, cy + 12, 224, 112, 36,
          'rgba(15, 23, 42, 0.94)',
          'rgba(136, 19, 55, 0.9)',
          'rgba(190, 18, 60, 0.88)',
          '#f43f5e',
          'rgba(253, 164, 175, 0.78)'
        );
        // Upper stadium concourse collar
        this.drawIsoBox(
          ctx, cx, cy - 24, 240, 120, 12,
          'rgba(30, 41, 59, 0.92)',
          'rgba(159, 18, 57, 0.9)',
          'rgba(225, 29, 72, 0.9)',
          '#38bdf8'
        );
        // Inner seating bowl rim
        ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 36, 86, 43, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Glowing emerald turf field inside the 5x5 stadium
        ctx.fillStyle = 'rgba(16, 185, 129, 0.88)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 36, 64, 32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Center pitch markings
        ctx.beginPath();
        ctx.moveTo(cx, cy - 68);
        ctx.lineTo(cx, cy - 4);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx, cy - 36, 16, 8, 0, 0, Math.PI * 2);
        ctx.stroke();

        // 4 Towering Flickering Stadium Light Masts
        const towers = [[-78, -56], [78, -56], [-78, -14], [78, -14]];
        for (let i = 0; i < towers.length; i++) {
          const [ox, oy] = towers[i];
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(cx + ox, cy + oy);
          ctx.lineTo(cx + ox, cy + oy - 26);
          ctx.stroke();

          const flicker = Math.sin(this.time * 18 + i * 2.1) > -0.3 ? 1 : 0.45;
          ctx.fillStyle = `rgba(254, 240, 138, ${flicker})`;
          ctx.beginPath();
          ctx.arc(cx + ox, cy + oy - 28, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'park': {
        // Holo-Park with glowing fountain plaza & bio-trees
        this.drawDiamond(ctx, cx, cy, hw - 4, hh - 2);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.38)';
        ctx.strokeStyle = '#34d399';
        ctx.fill();
        ctx.stroke();
        // Central fountain
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(cx, cy - 2, 4.5, 0, Math.PI * 2);
        ctx.fill();
        this.drawHoloForest(ctx, tile, cx, cy);
        break;
      }

      case 'scrubber': {
        // Atmospheric Ion Scrubber tower with pulsing clean-air rings
        this.drawIsoBox(
          ctx, cx, cy + 2, 34, 17, 26,
          'rgba(45, 212, 191, 0.85)',
          'rgba(17, 94, 89, 0.9)',
          'rgba(15, 118, 110, 0.88)',
          '#2dd4bf'
        );
        const ringR = 5 + ((this.time * 8) % 10);
        ctx.strokeStyle = `rgba(45, 212, 191, ${1 - (ringR - 5) / 10})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 28, ringR, ringR * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'water_pump': {
        // Water Pumping Station (active when powered AND a water square is within range)
        const isWorking = tile.powered && tile.building.hasWaterSource;
        this.drawIsoBox(
          ctx, cx, cy + 2, 38, 19, 20,
          isWorking ? 'rgba(14, 165, 233, 0.88)' : 'rgba(71, 85, 105, 0.82)',
          isWorking ? 'rgba(12, 74, 110, 0.92)' : 'rgba(30, 41, 59, 0.9)',
          isWorking ? 'rgba(3, 105, 161, 0.9)' : 'rgba(51, 65, 85, 0.88)',
          isWorking ? '#00f5d4' : '#f87171'
        );
        // Cylindrical water tank on roof
        ctx.fillStyle = isWorking ? '#38bdf8' : '#64748b';
        ctx.beginPath();
        ctx.arc(cx, cy - 20, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }
  }

  getActiveJournalistBeatTopic() {
    if (this.activeOverlay === 'beat_businessman') return 'businessman';
    if (this.activeOverlay === 'beat_crime') return 'crime';
    return 'mayor';
  }

  drawJournalistPulseOverlay(ctx) {
    if (!this.world || this.world.playerRole !== 'journalist') return;
    if (typeof this.world.ensureJournalistActiveStories === 'function') {
      this.world.ensureJournalistActiveStories();
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5.2);
    const tileW = this.tileW;
    const tileH = this.tileH;
    const activeTopic = this.getActiveJournalistBeatTopic();
    const stories = (this.world.journalistActiveStories || []).filter(s => s && s.topic === activeTopic);
    const readyCount = (this.world.journalistReadyStories || []).length;

    // 1. Highlight News HQ (pulses gold/cyan when stories are ready to publish!)
    const hq = this.world.findNewsHQ ? this.world.findNewsHQ() : null;
    if (hq) {
      const hqIso = this.gridToIso(hq.cx ?? (hq.x + 0.5), hq.cy ?? (hq.y + 0.5));
      ctx.save();
      const ringCol = readyCount > 0 ? '#fde047' : '#38bdf8';
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = readyCount > 0 ? (2.4 + pulse * 1.6) : 1.8;
      ctx.beginPath();
      ctx.ellipse(hqIso.x, hqIso.y, tileW * (0.95 + pulse * 0.2), tileH * (0.95 + pulse * 0.2), 0, 0, Math.PI * 2);
      ctx.stroke();

      const hqLabel = readyCount > 0 ? `📰 NEWS HQ (${readyCount} READY!)` : '📰 NEWS HQ';
      ctx.font = 'bold 10px monospace';
      const tw = Math.max(88, Math.ceil(ctx.measureText(hqLabel).width) + 12);
      ctx.fillStyle = readyCount > 0 ? 'rgba(42, 30, 8, 0.94)' : 'rgba(8, 22, 42, 0.92)';
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = 1.5;
      ctx.fillRect(hqIso.x - tw * 0.5, hqIso.y - 46 - pulse * 4, tw, 17);
      ctx.strokeRect(hqIso.x - tw * 0.5, hqIso.y - 46 - pulse * 4, tw, 17);
      ctx.fillStyle = readyCount > 0 ? '#fef08a' : '#7dd3fc';
      ctx.textAlign = 'center';
      ctx.fillText(hqLabel, hqIso.x, hqIso.y - 34 - pulse * 4);
      ctx.restore();
    }

    // 2. Draw ONLY the active Beat's collected-clue nodes & remaining pulsing hotspots (3-5 -> 2-4 -> 1-2)
    for (const story of stories) {
      const hotspots = story.currentHotspots || (story.currentHotspot ? [story.currentHotspot] : []);
      const col = story.color || '#38bdf8';
      const stageLbl = this.world.getJournalistStageLabel ? this.world.getJournalistStageLabel(story.step || 1) : `CLUE ${story.step || 1}`;
      const found = story.stepCollectedCount || 0;
      const needed = story.stepTargetCount || hotspots.length || 1;

      ctx.save();
      // 2a. Small checked corkboard nodes on already-collected clues for this beat
      const clues = story.cluesCollected || [];
      for (const c of clues) {
        const ci = this.gridToIso(c.x, c.y);
        ctx.fillStyle = 'rgba(10, 20, 38, 0.88)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ci.x, ci.y - 6, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`✓`, ci.x, ci.y - 3);
      }

      // 2b. Pulsing dual rings + laser pin + floating clue badge for every remaining hotspot in this stage
      for (const hs of hotspots) {
        if (!hs) continue;
        const sz = hs.size || 1;
        const hx = (hs.originX ?? hs.x) + (sz > 1 ? 0.5 : 0);
        const hy = (hs.originY ?? hs.y) + (sz > 1 ? 0.5 : 0);
        const hsIso = this.gridToIso(hx, hy);

        ctx.strokeStyle = col;
        ctx.lineWidth = 2.3 + pulse * 1.4;
        ctx.beginPath();
        ctx.ellipse(hsIso.x, hsIso.y, tileW * (0.60 + pulse * 0.22), tileH * (0.60 + pulse * 0.22), 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = 0.22 + pulse * 0.16;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(hsIso.x, hsIso.y, tileW * 0.52, tileH * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        const bob = Math.sin(this.time * 4.5 + hx * 0.9 + hy * 0.7) * 4;
        const topY = hsIso.y - 44 + bob;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(hsIso.x, hsIso.y - 4);
        ctx.lineTo(hsIso.x, topY + 18);
        ctx.stroke();

        const itemTag = (hs.itemLabel || 'STORY LEAD').toUpperCase();
        const label = `${story.icon || '🔍'} ${stageLbl} (${found}/${needed}) • ${itemTag}`;
        ctx.font = 'bold 9.5px monospace';
        const tw = Math.max(128, Math.ceil(ctx.measureText(label).width) + 14);
        ctx.fillStyle = 'rgba(8, 16, 34, 0.94)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.fillRect(hsIso.x - tw * 0.5, topY, tw, 18);
        ctx.strokeRect(hsIso.x - tw * 0.5, topY, tw, 18);

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(label, hsIso.x, topY + 12.5);
      }
      ctx.restore();
    }
  }

  drawPoliceOperationsOverlay(ctx) {
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    const sirenRed = Math.floor(this.time * 9) % 2 === 0;
    const tileW = this.tileW;
    const tileH = this.tileH;
    const cfg = CONFIG.POLICE_CHIEF || {};

    // 1. Draw 2-Year Repeat Offender Crime-Reduction Circles (-20% Crime, Radius 10)
    for (const sz of (this.world.policeSuppressionZones || [])) {
      if ((sz.daysRemaining || 0) <= 0) continue;
      const iso = this.gridToIso(sz.x, sz.y);
      const r = sz.radius || 10;
      ctx.save();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.fillStyle = 'rgba(16, 185, 129, 0.10)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.ellipse(iso.x, iso.y, r * tileW * 0.72, r * tileH * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      const monthsLeft = Math.max(1, Math.ceil((sz.daysRemaining || 0) / 30));
      const label = `⚖ -20% CRIME (${monthsLeft}mo)`;
      ctx.font = 'bold 9.5px monospace';
      const tw = Math.max(102, Math.ceil(ctx.measureText(label).width) + 10);
      ctx.fillStyle = 'rgba(6, 28, 24, 0.92)';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.4;
      ctx.fillRect(iso.x - tw * 0.5, iso.y - 26, tw, 15);
      ctx.strokeRect(iso.x - tw * 0.5, iso.y - 26, tw, 15);
      ctx.fillStyle = '#6ee7b7';
      ctx.textAlign = 'center';
      ctx.fillText(label, iso.x, iso.y - 15);
      ctx.restore();
    }

    // 1.5 Draw Temporary Crime Heat Zones (Bribe Blowback or Blown Stage 3 Stings)
    for (const hz of (this.world.policeCrimeHeatZones || [])) {
      if ((hz.daysRemaining || 0) <= 0) continue;
      const iso = this.gridToIso(hz.x, hz.y);
      const r = hz.radius || 6;
      ctx.save();
      ctx.strokeStyle = `rgba(244, 63, 94, ${(0.45 + pulse * 0.35).toFixed(2)})`;
      ctx.fillStyle = 'rgba(244, 63, 94, 0.08)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(iso.x, iso.y, r * tileW * 0.72, r * tileH * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Draw Active Patrol Beat Loops (Moving Cruisers + Moving Pins) & Detective Posts
    const sweepRad = cfg.patrolSweepRadius ?? 3;
    for (const a of (this.world.policeAssignments || [])) {
      const isInv = a.type === 'investigate';

      if (!isInv && a.mode === 'beat_loop' && Array.isArray(a.routeTiles) && a.routeTiles.length >= 2) {
        // Draw closed road beat polyline
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < a.routeTiles.length; i++) {
          const ptIso = this.gridToIso(a.routeTiles[i].x, a.routeTiles[i].y);
          if (i === 0) ctx.moveTo(ptIso.x, ptIso.y);
          else ctx.lineTo(ptIso.x, ptIso.y);
        }
        ctx.stroke();

        // Draw numbered waypoint dots along the beat
        (a.waypoints || []).forEach((wp, wIdx) => {
          const wIso = this.gridToIso(wp.x, wp.y);
          ctx.fillStyle = '#082f49';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(wIso.x, wIso.y, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#e0f2fe';
          ctx.font = 'bold 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${wIdx + 1}`, wIso.x, wIso.y + 3);
        });

        // Draw each moving cruiser + moving sweep ring + moving pin!
        const cruisers = Array.isArray(a.cruisers) && a.cruisers.length > 0
          ? a.cruisers
          : [{ posX: a.x, posY: a.y, trail: [] }];

        cruisers.forEach((cr, cIdx) => {
          const cIso = this.gridToIso(cr.posX, cr.posY);
          const curTileX = Math.round(cr.posX);
          const curTileY = Math.round(cr.posY);
          const effPct = Math.round((this.world.getPoliceDistanceEffectiveness(curTileX, curTileY).effectiveness || 1) * 100);

          // Glowing cruiser trail
          if (Array.isArray(cr.trail) && cr.trail.length > 1) {
            ctx.strokeStyle = 'rgba(0, 245, 212, 0.55)';
            ctx.lineWidth = 4.2;
            ctx.beginPath();
            ctx.moveTo(cIso.x, cIso.y);
            for (const tp of cr.trail) {
              const tIso = this.gridToIso(tp.x, tp.y);
              ctx.lineTo(tIso.x, tIso.y);
            }
            ctx.stroke();
          }

          // Moving sweep radius aura (radius 3) around cruiser
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.82)';
          ctx.fillStyle = 'rgba(56, 189, 248, 0.13)';
          ctx.lineWidth = 1.7;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.ellipse(cIso.x, cIso.y, sweepRad * tileW * 0.72, sweepRad * tileH * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);

          // Cruiser body + flashing red/blue lightbar
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(cIso.x, cIso.y - 2, 7.5, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.shadowColor = sirenRed ? '#ef4444' : '#38bdf8';
          ctx.shadowBlur = 10;
          ctx.fillStyle = sirenRed ? '#ef4444' : '#38bdf8';
          ctx.beginPath();
          ctx.arc(cIso.x - 2.4, cIso.y - 4, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = sirenRed ? '#38bdf8' : '#ef4444';
          ctx.beginPath();
          ctx.arc(cIso.x + 2.4, cIso.y - 4, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;

          // Moving floating tactical pin tethered to the cruiser
          const carTag = cruisers.length > 1 ? `${a.name || 'BEAT'} #${cIdx + 1}` : (a.name || 'BEAT');
          const tag = `🛡 ${carTag} (${effPct}%)`;
          ctx.font = 'bold 9px monospace';
          const tw = Math.max(88, Math.ceil(ctx.measureText(tag).width) + 10);
          const py = cIso.y - 30;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(cIso.x, cIso.y - 6);
          ctx.lineTo(cIso.x, py + 15);
          ctx.stroke();

          ctx.fillStyle = 'rgba(8, 24, 46, 0.94)';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.fillRect(cIso.x - tw * 0.5, py, tw, 15);
          ctx.strokeRect(cIso.x - tw * 0.5, py, tw, 15);
          ctx.fillStyle = '#bae6fd';
          ctx.textAlign = 'center';
          ctx.fillText(tag, cIso.x, py + 10.5);
        });

        ctx.restore();
        continue;
      }

      // Detective Investigation Post (or legacy static patrol)
      const iso = this.gridToIso(a.x, a.y);
      const effPct = Math.round((this.world.getPoliceDistanceEffectiveness(a.x, a.y).effectiveness || 1) * 100);
      const baseRad = isInv ? (cfg.investigationRadius ?? 6) : Math.min(9, (cfg.patrolRadius ?? 6) + Math.max(0, (a.officers || 1) - 1));
      const linkedCase = isInv ? (this.world.policePendingCases || []).find(c => c.assignmentId === a.id) : null;

      ctx.save();
      ctx.strokeStyle = isInv ? 'rgba(192, 132, 252, 0.85)' : 'rgba(56, 189, 248, 0.82)';
      ctx.fillStyle = isInv ? 'rgba(168, 85, 247, 0.08)' : 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.ellipse(iso.x, iso.y, baseRad * tileW * 0.72, baseRad * tileH * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      const countTag = (a.officers || 1) > 1 ? `×${a.officers} ` : '';
      let progVal = Math.min(99, Math.round(a.progress || 0));
      let tag = isInv
        ? `🔍 ${countTag}SCOUT ${progVal}% (${effPct}%)`
        : `🛡 ${countTag}PATROL (${effPct}%)`;
      if (linkedCase) {
        if (linkedCase.status === 'field_work') {
          progVal = Math.min(99, Math.round(linkedCase.fieldProgress || 0));
          tag = `🔍 ${countTag}TAB ${(linkedCase.maxUnlockedStage || 1) + 1} WORK ${progVal}%`;
        } else {
          progVal = 100;
          tag = linkedCase.maxUnlockedStage >= 4
            ? `⚖ VERDICT READY (TAB 4)`
            : `📋 REPORT READY (TAB ${linkedCase.maxUnlockedStage})`;
        }
      }

      ctx.font = 'bold 9.5px monospace';
      const tw = Math.max(106, Math.ceil(ctx.measureText(tag).width) + 12);
      const py = iso.y - 44;

      ctx.fillStyle = isInv ? 'rgba(30, 12, 48, 0.94)' : 'rgba(8, 24, 46, 0.94)';
      ctx.strokeStyle = linkedCase && linkedCase.status === 'awaiting_chief' ? '#fde047' : (isInv ? '#c084fc' : '#38bdf8');
      ctx.lineWidth = 1.6;
      ctx.fillRect(iso.x - tw * 0.5, py, tw, isInv ? 20 : 16);
      ctx.strokeRect(iso.x - tw * 0.5, py, tw, isInv ? 20 : 16);

      ctx.fillStyle = linkedCase && linkedCase.status === 'awaiting_chief' ? '#fef08a' : (isInv ? '#e9d5ff' : '#bae6fd');
      ctx.textAlign = 'center';
      ctx.fillText(tag, iso.x, py + 11.5);

      if (isInv) {
        const pct = Math.max(0, Math.min(1, progVal / 100));
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(iso.x - tw * 0.5 + 4, py + 15, tw - 8, 3);
        ctx.fillStyle = linkedCase && linkedCase.status === 'awaiting_chief' ? '#fde047' : '#c084fc';
        ctx.fillRect(iso.x - tw * 0.5 + 4, py + 15, Math.round((tw - 8) * pct), 3);
      }
      ctx.restore();
    }

    // 3. Draw Interactive Station-to-Station Patrol Beat Builder Preview
    if (this.policePlotMode) {
      const stations = this.world.getPoliceStationsList();
      const draft = this.policeRouteDraft;

      if (!draft || !draft.station) {
        // Highlight every Police Station so the Chief knows where to click first!
        for (const st of stations) {
          const sIso = this.gridToIso(st.cx, st.cy);
          const py = sIso.y - 68 - pulse * 5;
          ctx.save();
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 10 + pulse * 6;
          const tag = '🚓 CLICK STATION TO START BEAT';
          ctx.font = 'bold 9.5px monospace';
          const tw = Math.ceil(ctx.measureText(tag).width) + 14;
          ctx.fillStyle = 'rgba(8, 28, 52, 0.96)';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.fillRect(sIso.x - tw * 0.5, py, tw, 17);
          ctx.strokeRect(sIso.x - tw * 0.5, py, tw, 17);
          ctx.fillStyle = '#e0f2fe';
          ctx.textAlign = 'center';
          ctx.fillText(tag, sIso.x, py + 12);
          ctx.restore();
        }
      } else {
        // Draw locked-in road path so far
        ctx.save();
        if (Array.isArray(draft.previewRoute) && draft.previewRoute.length >= 2) {
          ctx.strokeStyle = '#00f5d4';
          ctx.lineWidth = 4;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (let i = 0; i < draft.previewRoute.length; i++) {
            const pIso = this.gridToIso(draft.previewRoute[i].x, draft.previewRoute[i].y);
            if (i === 0) ctx.moveTo(pIso.x, pIso.y);
            else ctx.lineTo(pIso.x, pIso.y);
          }
          ctx.stroke();
        }

        // Draw dashed live preview segment toward hovered road tile (or back to station)
        if (Array.isArray(draft.hoverSegment) && draft.hoverSegment.length >= 2) {
          ctx.strokeStyle = draft.hoveringReturnStation ? '#4ade80' : '#fde047';
          ctx.lineWidth = 3.2;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          for (let i = 0; i < draft.hoverSegment.length; i++) {
            const pIso = this.gridToIso(draft.hoverSegment[i].x, draft.hoverSegment[i].y);
            if (i === 0) ctx.moveTo(pIso.x, pIso.y);
            else ctx.lineTo(pIso.x, pIso.y);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Draw anchor & numbered draft waypoints
        if (draft.anchor) {
          const aIso = this.gridToIso(draft.anchor.x, draft.anchor.y);
          ctx.fillStyle = '#0ea5e9';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(aIso.x, aIso.y, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        (draft.waypoints || []).forEach((wp, idx) => {
          const wIso = this.gridToIso(wp.x, wp.y);
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#00f5d4';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(wIso.x, wIso.y, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 9.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${idx + 1}`, wIso.x, wIso.y + 3.2);
        });

        // Beacon over starting station to return & close the loop
        if ((draft.waypoints || []).length > 0) {
          const sIso = this.gridToIso(draft.station.cx, draft.station.cy);
          const py = sIso.y - 72 - pulse * 5;
          ctx.shadowColor = '#4ade80';
          ctx.shadowBlur = 12 + pulse * 6;
          const tag = '✓ CLICK THIS STATION TO CLOSE LOOP';
          ctx.font = 'bold 9.5px monospace';
          const tw = Math.ceil(ctx.measureText(tag).width) + 14;
          ctx.fillStyle = 'rgba(6, 36, 24, 0.96)';
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 2;
          ctx.fillRect(sIso.x - tw * 0.5, py, tw, 17);
          ctx.strokeRect(sIso.x - tw * 0.5, py, tw, 17);
          ctx.fillStyle = '#86efac';
          ctx.textAlign = 'center';
          ctx.fillText(tag, sIso.x, py + 12);
        }
        ctx.restore();
      }
    }

    // 4. Draw Pulsing Case Report Beacons (only when Detective is awaiting Chief's Tab 1-4 order!)
    for (const c of (this.world.policePendingCases || [])) {
      if (c.status !== 'awaiting_chief') continue;
      const iso = this.gridToIso(c.x, c.y);
      const py = iso.y - 68 - pulse * 5;
      const stg = c.maxUnlockedStage || 1;
      const isVerdict = stg >= 4;
      ctx.save();
      ctx.shadowColor = isVerdict ? '#4ade80' : '#facc15';
      ctx.shadowBlur = 10 + pulse * 8;
      ctx.fillStyle = isVerdict ? 'rgba(6, 34, 24, 0.96)' : 'rgba(42, 20, 6, 0.96)';
      ctx.strokeStyle = isVerdict ? '#4ade80' : '#fde047';
      ctx.lineWidth = 2;
      const tag = isVerdict
        ? '⚖ TAB 4 VERDICT READY!'
        : (stg === 3 ? '📋 TAB 3 FINAL STRATEGY!' : `📋 TAB ${stg} CLUE READY!`);
      ctx.font = 'bold 10px monospace';
      const tw = Math.max(126, Math.ceil(ctx.measureText(tag).width) + 12);
      ctx.fillRect(iso.x - tw * 0.5, py, tw, 17);
      ctx.strokeRect(iso.x - tw * 0.5, py, tw, 17);
      ctx.fillStyle = isVerdict ? '#86efac' : '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(tag, iso.x, py + 12);
      ctx.restore();
    }
  }

  // Draw floating warning icons (unpowered lightning bolt, no-water-source icon, no-road icon, or Business Man ownership markers)
  drawStatusIcons(ctx, tile, cx, topY) {
    if (!tile.building) return;
    const b = tile.building;

    if (this.world.playerRole === 'businessman') {
      if (!this.isBusinessTileHighlighted(tile)) return;
      if (b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
        const info = this.world.getBusinessPropertyInfo(tile);
        if (!info) return;

        // 1. "For Sale" map ('none'): bright white if affordable, bright red if too poor
        if (this.activeOverlay === 'none' && !b.ownedByPlayer && this.zoom >= 0.72) {
          const affordable = this.canAffordBusinessTile(tile);
          const col = affordable ? '#ffffff' : '#f87171';
          const borderCol = affordable ? '#ffffff' : '#ef4444';
          const downK = (info.downPayment / 1000).toFixed(1).replace('.0', '');
          const tag = `$${downK}K DN • L${info.scale}`;
          ctx.save();
          ctx.fillStyle = affordable ? 'rgba(10, 18, 34, 0.92)' : 'rgba(38, 10, 14, 0.92)';
          ctx.strokeStyle = borderCol;
          ctx.lineWidth = 1.4;
          ctx.fillRect(cx - 38, topY - 13, 76, 14);
          ctx.strokeRect(cx - 38, topY - 13, 76, 14);
          ctx.fillStyle = col;
          ctx.font = 'bold 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(tag, cx, topY - 3);
          ctx.restore();
          return;
        }

        // 2. "Upgradable" map ('biz_upgradable'): bright orange badge on owned buildings with level < 4
        if (this.activeOverlay === 'biz_upgradable' && b.ownedByPlayer && info.canUpgrade) {
          const upgK = (info.upgradeDownPayment / 1000).toFixed(1).replace('.0', '');
          const tag = `⬆ L${b.level}→L${b.level + 1} ($${upgK}K)`;
          ctx.save();
          ctx.fillStyle = 'rgba(24, 14, 6, 0.94)';
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 1.6;
          ctx.fillRect(cx - 46, topY - 14, 92, 15);
          ctx.strokeRect(cx - 46, topY - 14, 92, 15);
          ctx.fillStyle = '#fdba74';
          ctx.font = 'bold 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(tag, cx, topY - 3);
          ctx.restore();
          return;
        }

        // 3. "Owned" map ('biz_owned'): bright green (Good) or purple (Corrupt) badge on all owned properties
        if (this.activeOverlay === 'biz_owned' && b.ownedByPlayer) {
          const isCorr = b.businessEthics === 'corrupt';
          const col = isCorr ? '#c084fc' : '#4ade80';
          const netMo = info.netCurrentIncome;
          const sign = netMo >= 0 ? '+' : '';
          const tag = `★ L${b.level} ${sign}$${netMo.toLocaleString()}/mo`;
          ctx.save();
          ctx.fillStyle = 'rgba(10, 20, 38, 0.94)';
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.6;
          ctx.fillRect(cx - 48, topY - 14, 96, 15);
          ctx.strokeRect(cx - 48, topY - 14, 96, 15);
          ctx.fillStyle = col;
          ctx.font = 'bold 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(tag, cx, topY - 3);
          ctx.restore();
          return;
        }
      }
      return;
    }

    if (b.id === 'water_pump' && !b.hasWaterSource && Math.floor(this.time * 3) % 2 === 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('💧 NO WATER IN RANGE!', cx, topY);
      return;
    }

    const util = this.world.getBuildingUtilityStatus(tile);
    const missingPower = util.needsPower && !util.hasPower;
    const missingWater = util.needsWater && !util.hasWater;

    if ((missingPower || missingWater) && Math.floor(this.time * 3) % 2 === 0) {
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      if (missingPower && missingWater) {
        ctx.fillStyle = '#facc15';
        ctx.fillText('⚡💧!', cx, topY);
      } else if (missingPower) {
        ctx.fillStyle = '#facc15';
        ctx.fillText('⚡!', cx, topY);
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('💧!', cx, topY);
      }
    } else if (tile.building.category === 'zones' && !tile.roadAccess && Math.floor(this.time * 2) % 2 === 0) {
      ctx.fillStyle = '#f87171';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('NO ROAD', cx, topY);
    }
  }

  // Draw overhead catenary wires between adjacent power pylons
  drawPowerWires(ctx) {
    const size = this.world.size;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const t = this.world.grid[y][x];
        if (!t.building || t.building.id !== 'powerline_above') continue;
        const iso1 = this.gridToIso(x, y);
        const neighbors = [[x + 1, y], [x, y + 1]];
        for (const [nx, ny] of neighbors) {
          const nt = this.world.getTile(nx, ny);
          if (nt && nt.building && (nt.building.id === 'powerline_above' || CONFIG.TOOLS[nt.building.id]?.powerGen)) {
            const iso2 = this.gridToIso(nx, ny);
            ctx.moveTo(iso1.x, iso1.y - 24);
            ctx.lineTo(iso2.x, iso2.y - 24);
          }
        }
      }
    }
    ctx.stroke();
  }

  // Draw Tier-4 3x3 Donut Ring Skybridges & Holographic Nexus Crowns
  drawTier4RingCrowns(ctx) {
    for (const ring of this.world.rings) {
      const centerIso = this.gridToIso(ring.cx, ring.cy);
      if (!this.isVisible(centerIso.x, centerIso.y, 260)) continue;

      const isRes = ring.zoneType === 'res';
      const ringColor = isRes ? '#6ee7b7' : '#e879f9';
      const glowColor = isRes ? 'rgba(110, 231, 183, 0.45)' : 'rgba(232, 121, 249, 0.45)';
      const h = isRes ? 64 : 78;

      // Connect the 8 outer towers with glowing skybridges
      const perimeter = [
        [-1, -1], [0, -1], [1, -1], [1, 0],
        [1, 1], [0, 1], [-1, 1], [-1, 0]
      ];
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i < perimeter.length; i++) {
        const [dx1, dy1] = perimeter[i];
        const [dx2, dy2] = perimeter[(i + 1) % perimeter.length];
        const p1 = this.gridToIso(ring.cx + dx1, ring.cy + dy1);
        const p2 = this.gridToIso(ring.cx + dx2, ring.cy + dy2);
        ctx.moveTo(p1.x, p1.y - h);
        ctx.lineTo(p2.x, p2.y - h);
      }
      ctx.stroke();

      // Floating holographic crown halo over the 3x3 mega-complex
      const pulse = Math.sin(this.time * 3) * 4;
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(centerIso.x, centerIso.y - h - 22 + pulse, 48, 24, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        isRes ? '★ TIER-4 GRAND CONDO COMPLEX (2X)' : '★ TIER-4 CENTRAL SKYSCRAPER (2X)',
        centerIso.x,
        centerIso.y - h - 28 + pulse
      );
    }
  }

  // Draw moving vehicles on roads
  drawVehicles(ctx) {
    for (const v of this.entities.vehicles) {
      const iso = this.gridToIso(v.x - 0.5, v.y - 0.5);
      if (!this.isVisible(iso.x, iso.y, 60)) continue;

      // Tail trail
      const tailIso = this.gridToIso(v.x - 0.5 - v.dx * 0.22, v.y - 0.5 - v.dy * 0.22);
      ctx.strokeStyle = v.trail;
      ctx.lineWidth = v.size;
      ctx.beginPath();
      ctx.moveTo(tailIso.x, tailIso.y - 2);
      ctx.lineTo(iso.x, iso.y - 2);
      ctx.stroke();

      // Vehicle body
      ctx.fillStyle = v.color;
      ctx.beginPath();
      ctx.arc(iso.x, iso.y - 2, v.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw elevated commuter trains
  drawTrains(ctx) {
    for (const tr of this.entities.trains) {
      const head = this.gridToIso(tr.x - 0.5, tr.y - 0.5);
      const tail = this.gridToIso(tr.x - 0.5 - tr.dx * 0.55, tr.y - 0.5 - tr.dy * 0.55);
      if (!this.isVisible(head.x, head.y, 80)) continue;

      ctx.strokeStyle = '#00f5d4';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y - 19);
      ctx.lineTo(head.x, head.y - 19);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(head.x, head.y - 19, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw river boats
  drawBoats(ctx) {
    for (const b of this.entities.boats) {
      const iso = this.gridToIso(b.x - 0.5, b.y - 0.5);
      if (!this.isVisible(iso.x, iso.y, 60)) continue;

      // Wake V-trail
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(iso.x, iso.y);
      ctx.lineTo(iso.x - 6, iso.y - b.dy * 5);
      ctx.moveTo(iso.x, iso.y);
      ctx.lineTo(iso.x + 6, iso.y - b.dy * 5);
      ctx.stroke();

      // Boat hull
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.ellipse(iso.x, iso.y - 1, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw tiny pedestrians walking on sidewalks
  drawPedestrians(ctx) {
    for (const p of this.entities.pedestrians) {
      const edge = Math.floor(p.progress);
      const frac = p.progress - edge;
      let ox = 0;
      let oy = 0;
      const r = 0.42;
      if (edge === 0) { ox = -r + frac * 2 * r; oy = -r; }
      else if (edge === 1) { ox = r; oy = -r + frac * 2 * r; }
      else if (edge === 2) { ox = r - frac * 2 * r; oy = r; }
      else { ox = -r; oy = r - frac * 2 * r; }

      const iso = this.gridToIso(p.tileX + ox, p.tileY + oy);
      if (!this.isVisible(iso.x, iso.y, 40)) continue;

      ctx.fillStyle = p.color;
      ctx.fillRect(iso.x - 1, iso.y - 3, 2, 3);
    }
  }

  // Draw rising smoke & cooling tower vapor particles
  drawParticles(ctx) {
    for (const pt of this.entities.particles) {
      const iso = this.gridToIso(pt.x, pt.y);
      if (!this.isVisible(iso.x, iso.y, 80)) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.alpha);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(iso.x, iso.y - pt.z, pt.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Draw hover tile outline, drag preview, and radial effect circle
  drawToolPreview(ctx, hw, hh) {
    if (!this.hoverTile) return;
    const { x, y } = this.hoverTile;
    const tile = this.world.getTile(x, y);
    if (!tile) return;

    const iso = this.gridToIso(x, y);
    const tool = this.activeTool ? CONFIG.TOOLS[this.activeTool] : null;

    // Draw radius preview if tool has an effect radius
    if (tool && tool.radius) {
      ctx.save();
      ctx.strokeStyle = tool.stroke || '#38bdf8';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.ellipse(
        iso.x,
        iso.y,
        tool.radius * hw,
        tool.radius * hh,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }

    // Draw drag path tiles if dragging roads/zones/powerlines, or full 2x2 footprint for 2x2 buildings
    let previewTiles = this.dragPath.length > 0 ? this.dragPath : [{ x, y }];
    if (tool && (tool.size || 1) > 1 && this.dragPath.length === 0) {
      previewTiles = [];
      for (let dy = 0; dy < tool.size; dy++) {
        for (let dx = 0; dx < tool.size; dx++) {
          previewTiles.push({ x: x + dx, y: y + dy });
        }
      }
    }
    for (const pt of previewTiles) {
      const pIso = this.gridToIso(pt.x, pt.y);
      this.drawDiamond(ctx, pIso.x, pIso.y, hw, hh);
      ctx.fillStyle = tool ? `${tool.color}55` : 'rgba(56, 189, 248, 0.25)';
      ctx.strokeStyle = tool ? tool.stroke : '#00f5d4';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }
  }

  // Render Corner Minimap
  renderMinimap() {
    const mCtx = this.minimapCtx;
    const W = this.minimapCanvas.width;
    const H = this.minimapCanvas.height;
    const size = this.world.size;
    const cellW = W / size;
    const cellH = H / size;

    mCtx.fillStyle = '#030814';
    mCtx.fillRect(0, 0, W, H);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const t = this.world.grid[y][x];
        let col = '#071b24';
        if (t.terrain === 'river' || t.terrain === 'lake') col = '#0284c7';
        else if (t.terrain === 'forest') col = '#064e3b';

        if (t.building) {
          const b = t.building;
          if (b.ownedByPlayer) {
            col = b.businessEthics === 'corrupt' ? '#a855f7' : '#10b981';
          } else if (b.isHomeResidence && this.world.playerRole === 'businessman') {
            col = '#facc15';
          } else if (this.world.hasRail(t)) {
            col = '#a855f7'; // Purple for raised rail on the minimap
          } else if (b.category === 'roads') col = '#94a3b8';
          else if (b.category === 'zones') {
            if (b.zoneType === 'res') col = b.level === 4 ? '#fef08a' : '#4ade80';
            else if (b.zoneType === 'comm') col = b.level === 4 ? '#f0abfc' : '#38bdf8';
            else col = '#fbbf24';
          } else if (b.category === 'power') col = '#facc15';
          else col = '#e879f9';
        } else if (this.world.hasRail(t)) {
          col = '#a855f7';
        }
        mCtx.fillStyle = col;
        mCtx.fillRect(x * cellW, y * cellH, Math.ceil(cellW), Math.ceil(cellH));
      }
    }

    // Draw camera viewport indicator on minimap
    const centerGrid = this.screenToGrid(this.canvas.width * 0.5, this.canvas.height * 0.5);
    const vx = Math.max(0, Math.min(W - 16, centerGrid.x * cellW - 12));
    const vy = Math.max(0, Math.min(H - 16, centerGrid.y * cellH - 12));
    mCtx.strokeStyle = '#00f5d4';
    mCtx.lineWidth = 1.5;
    mCtx.strokeRect(vx, vy, 24, 24);

    // Draw Journalist Active Beat Story Hotspot pins on the Region Minimap (ONLY for the active beat map!)
    if (this.world.playerRole === 'journalist') {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 5.2);
      const activeTopic = this.getActiveJournalistBeatTopic();
      for (const st of (this.world.journalistActiveStories || [])) {
        if (!st || st.topic !== activeTopic) continue;
        const list = st.currentHotspots || (st.currentHotspot ? [st.currentHotspot] : []);
        for (const hs of list) {
          if (!hs) continue;
          const hx = (hs.originX + 0.5) * cellW;
          const hy = (hs.originY + 0.5) * cellH;
          mCtx.save();
          mCtx.strokeStyle = st.color || '#fde047';
          mCtx.fillStyle = st.color || '#fde047';
          mCtx.lineWidth = 1.4;
          mCtx.beginPath();
          mCtx.arc(hx, hy, 3.8 + pulse * 2.0, 0, Math.PI * 2);
          mCtx.stroke();
          mCtx.beginPath();
          mCtx.arc(hx, hy, 2.2, 0, Math.PI * 2);
          mCtx.fill();
          mCtx.restore();
        }
      }
    }

    // Draw Mayor's #38bdf8 glowing blue dot on the City Hall region minimap as well
    if (window.streetView && typeof window.streetView.getMayorGridPos === 'function') {
      const mPos = window.streetView.getMayorGridPos();
      const mx = (mPos.x + 0.5) * cellW;
      const my = (mPos.y + 0.5) * cellH;
      mCtx.save();
      mCtx.shadowColor = '#38bdf8';
      mCtx.shadowBlur = 8;
      mCtx.fillStyle = 'rgba(56, 189, 248, 0.3)';
      mCtx.strokeStyle = '#38bdf8';
      mCtx.lineWidth = 1.4;
      mCtx.beginPath();
      mCtx.arc(mx, my, 4.8, 0, Math.PI * 2);
      mCtx.fill();
      mCtx.stroke();
      mCtx.fillStyle = '#38bdf8';
      mCtx.beginPath();
      mCtx.arc(mx, my, 2.6, 0, Math.PI * 2);
      mCtx.fill();
      mCtx.restore();
    }
  }
}

window.IsoRenderer = IsoRenderer;
