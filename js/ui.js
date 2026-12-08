// UI Controller, Mode Switcher (City Hall 2D Map <-> Street Exploration), Save/Load Manager (3 Slots), HUD & Controls
class GameUI {
  constructor(world, entities, renderer, streetView) {
    this.world = world;
    this.entities = entities;
    this.renderer = renderer;
    this.streetView = streetView;

    this.mode = 'street'; // 'street' (2D side-scrolling exploration) or 'map' (2D isometric City Hall planning map)
    this.activeCategory = 'zones';
    this.activeTool = 'zone_res';
    this.renderer.activeTool = this.activeTool;

    this.isPanning = false;
    this.isDrawing = false;
    this.panStart = { x: 0, y: 0 };
    this.camStart = { x: 0, y: 0 };
    this.dragStartGrid = null;
    this.policeClickMode = 'popup'; // 'popup' | 'patrol' | 'investigate'
    this.activePoliceDispatchTile = null;
    this.activePoliceCaseId = null;
    this.activePoliceCaseTab = 1;

    this.streetView.onOpenCityMap = () => {
      this.setGameMode('map');
    };
    this.streetView.onEnterBusinessHome = () => {
      this.streetView.indoorMayorX = 0.76;
      this.streetView.indoorSpawnDir = 'L';
      this.setGameMode('indoor');
    };
    this.streetView.onEnterPoliceHQ = () => {
      this.streetView.indoorMayorX = 0.62;
      this.streetView.indoorSpawnDir = 'L';
      this.setGameMode('indoor');
    };
    this.streetView.onEnterNewsHQ = () => {
      this.streetView.indoorMayorX = 0.62;
      this.streetView.indoorSpawnDir = 'L';
      this.setGameMode('indoor');
    };
    this.streetView.onRoleChanged = () => {
      this.setGameMode('street');
      this.renderOverlayBar();
      this.updateHUD();
    };
    this.streetView.onOpenPoliceCases = () => {
      this.openPoliceCaseModal();
    };
    this.streetView.onVisitStreetTile = (gx, gy) => {
      this.streetView.syncOutsideTile(gx, gy);
      this.setGameMode('street');
    };
    this.streetView.onPropertyUpdated = (tile) => {
      this.updateHUD();
      if (tile && this.mode === 'map') {
        this.updateInspector(tile);
      }
    };
    this.streetView.onExitToStreet = () => {
      if (this.world.playerRole === 'businessman') {
        this.streetView.syncFromHomeResidence();
      } else if (this.world.playerRole === 'police') {
        this.streetView.syncFromPoliceHQ();
      } else if (this.world.playerRole === 'journalist') {
        this.streetView.syncFromNewsHQ();
      } else {
        this.streetView.syncFromCityHall();
      }
      this.setGameMode('street');
    };

    this.bindStartMenu();
    this.bindHUD();
    this.bindStreetHUD();
    this.bindPoliceControls();
    this.bindCanvasEvents();
    this.renderToolbarCategories();
    this.renderToolButtons();
    this.renderOverlayBar();
    this.setGameMode('street');
    this.updateHUD();
  }

  setGameMode(mode) {
    const isStreet = mode === 'street';
    const isIndoor = mode === 'indoor';
    const isBM = this.world.playerRole === 'businessman';
    const isPolice = this.world.playerRole === 'police';
    const isJournalist = this.world.playerRole === 'journalist';

    if (isIndoor) {
      this._cancelledIndoorJump = false;
      const baseIndoorKey = isBM
        ? this.streetView.getBusinessHomeSpriteKey()
        : (isPolice ? 'indoor_police_hq' : (isJournalist ? 'indoor_news_hq' : 'indoor_mayor_office'));
      const activeIndoorKey = (this.streetView.daylightMode && window.spriteLoader)
        ? `${baseIndoorKey}_day`
        : baseIndoorKey;
      const keyToWait = (window.spriteLoader && !window.spriteLoader.isReady(activeIndoorKey))
        ? activeIndoorKey
        : ((window.spriteLoader && !window.spriteLoader.isReady(baseIndoorKey)) ? baseIndoorKey : null);
      if (keyToWait && window.spriteLoader) {
        if (typeof this.streetView.showStreetToast === 'function') {
          this.streetView.showStreetToast('⏳ Loading interior scene...', 'info', 2500);
        }
        window.spriteLoader.ensureSpriteLoaded(keyToWait, () => {
          if (!this._cancelledIndoorJump) this.setGameMode('indoor');
        });
        return;
      }
    } else {
      this._cancelledIndoorJump = true;
    }

    if (window.spriteLoader) {
      window.spriteLoader.prioritizeRole(this.world.playerRole, this.streetView?.lightingMode || 'night');
    }

    this.mode = mode;
    this.streetView.active = isStreet || isIndoor;
    this.streetView.indoorLocation = isIndoor ? (isBM ? 'business_home' : (isPolice ? 'police_hq' : (isJournalist ? 'news_hq' : 'mayor_office'))) : null;

    const streetLayer = document.getElementById('street-hud-layer');
    const mapLayer = document.getElementById('city-map-hud-layer');
    const streetMinimapCard = document.getElementById('street-minimap-card');
    const streetToolsDock = document.getElementById('street-tools-dock');
    const btnHomeHq = document.getElementById('btn-street-home-hq');
    const btnIndoorExitStreet = document.getElementById('btn-indoor-exit-street');
    const btnStreetEnterHall = document.getElementById('btn-street-enter-hall');
    const streetControlsHint = document.querySelector('#street-top-left-bar .street-controls-hint');
    const bottomDock = document.getElementById('bottom-dock');
    const mayorFiscalCard = document.getElementById('mayor-fiscal-card');
    const bmMapCard = document.getElementById('business-map-summary-card');
    const policeMapCard = document.getElementById('police-map-command-card');
    const jourMapCard = document.getElementById('journalist-map-desk-card');
    const btnExitHall = document.getElementById('btn-exit-city-hall');
    const mayorTopStats = document.getElementById('mayor-top-hud-stats');
    const bmTopStats = document.getElementById('bm-top-hud-stats');
    const policeTopStats = document.getElementById('police-top-hud-stats');
    const jourTopStats = document.getElementById('journalist-top-hud-stats');
    const mayorTopPower = document.getElementById('mayor-top-hud-power');
    const mayorTopWater = document.getElementById('mayor-top-hud-water');
    const mayorTopMorale = document.getElementById('mayor-top-hud-morale');
    const mayorRciCard = document.getElementById('mayor-rci-card');
    const hoverPopup = document.getElementById('hover-square-popup');
    if (hoverPopup) hoverPopup.classList.add('hidden');
    if (typeof this.hideMapJumpPopup === 'function') this.hideMapJumpPopup();
    if (isStreet || isIndoor || !isPolice) {
      this.cancelPoliceBeatDraft(false);
    }

    if (isIndoor) {
      streetLayer.classList.remove('hidden');
      mapLayer.classList.add('hidden');
      if (streetMinimapCard) streetMinimapCard.classList.add('hidden');
      if (streetToolsDock) streetToolsDock.classList.add('hidden');
      if (btnHomeHq) btnHomeHq.classList.add('hidden');
      if (btnIndoorExitStreet) btnIndoorExitStreet.classList.remove('hidden');
      if (btnStreetEnterHall) btnStreetEnterHall.classList.add('hidden');
      if (streetControlsHint) {
        if (isBM) {
          streetControlsHint.innerHTML = `
            <span><strong>[A / D]</strong> Walk Across Home</span>
            <span><strong>[Click Left Door]</strong> Real Estate Map [E]</span>
            <span><strong>[Click TV]</strong> News Feed</span>
            <span><strong>[Click Tablet]</strong> Run for Mayor & Campaign</span>
            <span><strong>[Click Right Door]</strong> Exit to Street</span>
          `;
        } else if (isPolice) {
          streetControlsHint.innerHTML = `
            <span><strong>[A / D]</strong> Walk Precinct HQ</span>
            <span><strong>[Click Left Map]</strong> Crime Command Map</span>
            <span><strong>[Click Scanner]</strong> News Feed</span>
            <span><strong>[Click Desk]</strong> Command &amp; Influence</span>
            <span><strong>[Click Detective]</strong> 4-Tab Case Files</span>
            <span><strong>[Click Right Door]</strong> Exit to Street</span>
          `;
        } else if (isJournalist) {
          streetControlsHint.innerHTML = `
            <span><strong>[A / D]</strong> Walk Newsroom</span>
            <span><strong>[Click Left Map]</strong> City Pulse Map</span>
            <span><strong>[Click Monitor]</strong> On-Air Feed</span>
            <span><strong>[Click Desk / Board]</strong> Publish &amp; Wild Card Terminal</span>
            <span><strong>[Click Right Door]</strong> Exit to Street</span>
          `;
        } else {
          streetControlsHint.innerHTML = `
            <span><strong>[A / D]</strong> Run Across Office</span>
            <span><strong>[Click Left Wall Map]</strong> City Map</span>
          <span><strong>[Click Console]</strong> News</span>
          <span><strong>[Click Desk]</strong> Community Menu</span>
            <span><strong>[Click Man on Right]</strong> Election Details</span>
            <span><strong>[Click Right Door]</strong> Exit to Street</span>
          `;
        }
      }
      const spawnDir = this.streetView.indoorSpawnDir || 'L';
      this.streetView.indoorSpawnDir = null;
      this.streetView.mayorFrame = spawnDir;
      this.streetView.mayorLastDir = spawnDir;
      this.streetView.mayorWalkIndex = 0;
      this.streetView.mayorAnimTimer = 0;
      this.streetView.mayorTransitionQueue = [];
      this.streetView.prevMoveDir = 0;
      this.streetView.idleTime = 1.0;
      this.streetView.keys.left = false;
      this.streetView.keys.right = false;
      this.streetView.updateStreetHUD();
    } else if (isStreet) {
      streetLayer.classList.remove('hidden');
      mapLayer.classList.add('hidden');
      if (streetMinimapCard) streetMinimapCard.classList.remove('hidden');
      if (streetToolsDock) streetToolsDock.classList.remove('hidden');
      if (btnIndoorExitStreet) btnIndoorExitStreet.classList.add('hidden');
      if (btnStreetEnterHall) btnStreetEnterHall.classList.toggle('hidden', isBM);
      if (streetControlsHint) {
        if (isPolice) {
          streetControlsHint.innerHTML = `
            <span><strong>[A / D]</strong> Patrol Street</span>
            <span><strong>[W / S / Click]</strong> Crosswalk</span>
            <span><strong>[E]</strong> Precinct / Crime Map</span>
            <span><strong>[Q / R]</strong> Turn 90° Corner</span>
          `;
        } else if (isJournalist) {
          streetControlsHint.innerHTML = `
            <span><strong>[A / D]</strong> Walk Street for Scoops</span>
            <span><strong>[E]</strong> Capture 📸 Scoop / 🎙 Interview AI / Enter News HQ</span>
            <span><strong>[W / S / Click]</strong> Crosswalk</span>
            <span><strong>[Q / R]</strong> Turn 90° Corner</span>
          `;
        } else {
          streetControlsHint.innerHTML = `
            <span><strong>[A / D]</strong> Walk Street</span>
            <span><strong>[W / S / Click]</strong> Cross at Crosswalk</span>
            <span><strong>[E]</strong> Enter Building</span>
            <span><strong>[Q / R]</strong> Turn 90° Corner</span>
          `;
        }
      }
      this.streetView.mayorFrame = 'R';
      this.streetView.mayorLastDir = 'R';
      this.streetView.mayorWalkIndex = 0;
      this.streetView.mayorAnimTimer = 0;
      this.streetView.mayorTransitionQueue = [];
      this.streetView.prevMoveDir = 0;
      this.streetView.idleTime = 1.0;
      this.streetView.keys.left = false;
      this.streetView.keys.right = false;
      this.streetView.rebuildStreetCorridor();
      this.streetView.updateStreetHUD();
    } else {
      streetLayer.classList.add('hidden');
      mapLayer.classList.remove('hidden');
      if (isPolice) {
        if (bottomDock) bottomDock.classList.add('hidden');
        if (mayorFiscalCard) mayorFiscalCard.classList.add('hidden');
        if (mayorTopStats) mayorTopStats.classList.add('hidden');
        if (mayorTopPower) mayorTopPower.classList.add('hidden');
        if (mayorTopWater) mayorTopWater.classList.add('hidden');
        if (mayorTopMorale) mayorTopMorale.classList.remove('hidden');
        if (mayorRciCard) mayorRciCard.classList.add('hidden');
        if (bmTopStats) bmTopStats.classList.add('hidden');
        if (bmMapCard) bmMapCard.classList.add('hidden');
        if (policeTopStats) policeTopStats.classList.remove('hidden');
        if (policeMapCard) policeMapCard.classList.remove('hidden');
        if (jourTopStats) jourTopStats.classList.add('hidden');
        if (jourMapCard) jourMapCard.classList.add('hidden');
        if (btnExitHall) btnExitHall.textContent = '🚓 PRECINCT HQ';
        this.renderer.activeTool = null;
        const validPolIds = (CONFIG.POLICE_OVERLAYS || []).map(o => o.id);
        if (!validPolIds.includes(this.renderer.activeOverlay)) {
          this.renderer.activeOverlay = 'crime';
        }
      } else if (isBM) {
        if (bottomDock) bottomDock.classList.add('hidden');
        if (mayorFiscalCard) mayorFiscalCard.classList.add('hidden');
        if (mayorTopStats) mayorTopStats.classList.add('hidden');
        if (mayorTopPower) mayorTopPower.classList.add('hidden');
        if (mayorTopWater) mayorTopWater.classList.add('hidden');
        if (mayorTopMorale) mayorTopMorale.classList.add('hidden');
        if (mayorRciCard) mayorRciCard.classList.add('hidden');
        if (bmTopStats) bmTopStats.classList.remove('hidden');
        if (bmMapCard) bmMapCard.classList.remove('hidden');
        if (policeTopStats) policeTopStats.classList.add('hidden');
        if (policeMapCard) policeMapCard.classList.add('hidden');
        if (jourTopStats) jourTopStats.classList.add('hidden');
        if (jourMapCard) jourMapCard.classList.add('hidden');
        if (btnExitHall) btnExitHall.textContent = '🏠 RETURN HOME';
        this.renderer.activeTool = null;
        const validBmIds = (CONFIG.BUSINESS_OVERLAYS || []).map(o => o.id);
        if (!validBmIds.includes(this.renderer.activeOverlay)) {
          this.renderer.activeOverlay = 'none';
        }
      } else if (isJournalist) {
        if (bottomDock) bottomDock.classList.add('hidden');
        if (mayorFiscalCard) mayorFiscalCard.classList.add('hidden');
        if (mayorTopStats) mayorTopStats.classList.add('hidden');
        if (mayorTopPower) mayorTopPower.classList.add('hidden');
        if (mayorTopWater) mayorTopWater.classList.add('hidden');
        if (mayorTopMorale) mayorTopMorale.classList.add('hidden');
        if (mayorRciCard) mayorRciCard.classList.add('hidden');
        if (bmTopStats) bmTopStats.classList.add('hidden');
        if (bmMapCard) bmMapCard.classList.add('hidden');
        if (policeTopStats) policeTopStats.classList.add('hidden');
        if (policeMapCard) policeMapCard.classList.add('hidden');
        if (jourTopStats) jourTopStats.classList.remove('hidden');
        if (jourMapCard) jourMapCard.classList.remove('hidden');
        if (btnExitHall) btnExitHall.textContent = `📰 ${(this.world.cityName || 'CITY').toUpperCase()} NEWS HQ`;
        this.renderer.activeTool = null;
        this.world.ensureJournalistActiveStories();
        const validJIds = (CONFIG.JOURNALIST_OVERLAYS || []).map(o => o.id);
        if (!validJIds.includes(this.renderer.activeOverlay)) {
          this.renderer.activeOverlay = 'beat_mayor';
        }
        // Replace default Mayor placeholder text in Sector Telemetry when entering Journalist Press Map
        const inspBox = document.getElementById('tile-inspector-content');
        if (inspBox && !this.renderer.selectedTile) {
          inspBox.innerHTML = `
            <div class="insp-title">📰 PRESS BEAT TELEMETRY</div>
            <div class="insp-row"><span>Beat Maps [1–3]:</span> <strong style="color:#fde047;">City Hall • Corporate • Precinct</strong></div>
            <div class="insp-row"><span>Double-Click Any Spot:</span> <strong>Jump to location</strong></div>
            <div class="insp-row"><span>Click News HQ:</span> <strong>Publish Ready Stories</strong></div>
          `;
        }
      } else {
        if (bottomDock) bottomDock.classList.remove('hidden');
        if (mayorFiscalCard) mayorFiscalCard.classList.remove('hidden');
        if (mayorTopStats) mayorTopStats.classList.remove('hidden');
        if (mayorTopPower) mayorTopPower.classList.remove('hidden');
        if (mayorTopWater) mayorTopWater.classList.remove('hidden');
        if (mayorTopMorale) mayorTopMorale.classList.remove('hidden');
        if (mayorRciCard) mayorRciCard.classList.remove('hidden');
        if (bmTopStats) bmTopStats.classList.add('hidden');
        if (bmMapCard) bmMapCard.classList.add('hidden');
        if (policeTopStats) policeTopStats.classList.add('hidden');
        if (policeMapCard) policeMapCard.classList.add('hidden');
        if (jourTopStats) jourTopStats.classList.add('hidden');
        if (jourMapCard) jourMapCard.classList.add('hidden');
        if (btnExitHall) btnExitHall.textContent = "🏛 MAYOR'S OFFICE";
        this.renderer.activeTool = this.activeTool;
        const validMayorIds = (CONFIG.OVERLAYS || []).map(o => o.id);
        if (!validMayorIds.includes(this.renderer.activeOverlay)) {
          this.renderer.activeOverlay = 'none';
        }
      }
      this.renderOverlayBar();
      this.updateHUD();
    }
  }

  bindStreetHUD() {
    // Moonwalk Mode Checkbox (inverts walking animation direction)
    const chkMoonwalk = document.getElementById('chk-moonwalk');
    if (chkMoonwalk) {
      chkMoonwalk.addEventListener('change', () => {
        if (window.cyberAudio) window.cyberAudio.playClick();
        this.streetView.moonwalkMode = chkMoonwalk.checked;
        chkMoonwalk.blur();
      });
    }

    // Business Man Return Home button in Street HUD -> enters indoor Business Home
    const btnHomeHq = document.getElementById('btn-street-home-hq');
    if (btnHomeHq) {
      btnHomeHq.addEventListener('click', () => {
        window.cyberAudio.playUpgrade();
        this.streetView.indoorMayorX = 0.76;
        this.streetView.indoorSpawnDir = 'L';
        this.setGameMode('indoor');
      });
    }

    // Enter City Hall (Mayor's Office for Mayor / Police HQ for Police Chief / Business Home for Business Man)
    const btnHall = document.getElementById('btn-street-enter-hall');
    if (btnHall) {
      btnHall.addEventListener('click', () => {
        window.cyberAudio.playUpgrade();
        if (this.world.playerRole === 'police' || this.world.playerRole === 'journalist') {
          this.streetView.indoorMayorX = 0.62;
          this.streetView.indoorSpawnDir = 'L';
          this.setGameMode('indoor');
        } else if (this.world.playerRole === 'mayor') {
          this.streetView.indoorMayorX = 0.62;
          this.streetView.indoorSpawnDir = 'L';
          this.setGameMode('indoor');
        } else {
          this.streetView.indoorMayorX = 0.76;
          this.streetView.indoorSpawnDir = 'L';
          this.setGameMode('indoor');
        }
      });
    }

    // Step Out of Indoor Location (Mayor's Office or Business Home) to Street View
    const btnIndoorExitStreet = document.getElementById('btn-indoor-exit-street');
    if (btnIndoorExitStreet) {
      btnIndoorExitStreet.addEventListener('click', () => {
        window.cyberAudio.playUpgrade();
        if (this.world.playerRole === 'businessman') {
          this.streetView.syncFromHomeResidence();
        } else if (this.world.playerRole === 'police') {
          this.streetView.syncFromPoliceHQ();
        } else {
          this.streetView.syncFromCityHall();
        }
        this.setGameMode('street');
      });
    }

    // Left Wall Map Option Modal buttons inside Mayor's Office
    const btnWallMapToCityMap = document.getElementById('btn-wall-map-open-city-map');
    if (btnWallMapToCityMap) {
      btnWallMapToCityMap.addEventListener('click', () => {
        window.cyberAudio.playUpgrade();
        document.getElementById('indoor-wall-map-modal')?.classList.add('hidden');
        this.setGameMode('map');
      });
    }

    const btnCloseWallMap = document.getElementById('btn-close-wall-map-modal');
    if (btnCloseWallMap) {
      btnCloseWallMap.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('indoor-wall-map-modal')?.classList.add('hidden');
      });
    }

    // Right Advisor Election Details Modal close button
    const btnCloseElection = document.getElementById('btn-close-election-modal');
    if (btnCloseElection) {
      btnCloseElection.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('election-details-modal')?.classList.add('hidden');
        if (this.world.speed === 0) {
          this.world.speed = 1;
          this.syncSpeedButtons();
        }
        this.updateHUD();
      });
    }

    // Exit City Map (for Police Chief: returns to Police HQ at Left Wall Crime Map; for Mayor/Business Man: return indoors)
    const btnExitHall = document.getElementById('btn-exit-city-hall');
    if (btnExitHall) {
      btnExitHall.addEventListener('click', () => {
        window.cyberAudio.playUpgrade();
        this.streetView.indoorMayorX = 0.22;
        this.streetView.indoorSpawnDir = 'R';
        this.setGameMode('indoor');
      });
    }

    // Business Man Coffee-Table Tablet Modal close button
    const btnCloseBmTablet = document.getElementById('btn-close-bm-tablet');
    if (btnCloseBmTablet) {
      btnCloseBmTablet.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('bm-tablet-modal')?.classList.add('hidden');
        if (this.world.speed === 0) {
          this.world.speed = 1;
          this.syncSpeedButtons();
        }
        this.updateHUD();
      });
    }

    // Mayor's Desk Community Menu close button
    const btnCloseMayorComm = document.getElementById('btn-close-mayor-community');
    if (btnCloseMayorComm) {
      btnCloseMayorComm.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('mayor-community-modal')?.classList.add('hidden');
        this.updateHUD();
      });
    }

    // Police HQ Chief's Command & Influence Terminal close button
    const btnClosePoliceHQ = document.getElementById('btn-close-police-hq-command');
    if (btnClosePoliceHQ) {
      btnClosePoliceHQ.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('police-hq-command-modal')?.classList.add('hidden');
        if (this.world.speed === 0) {
          this.world.speed = 1;
          this.syncSpeedButtons();
        }
        this.updateHUD();
      });
    }

    // Journalist Newsroom Command & Wild Card Terminal close button
    const btnCloseNewsroom = document.getElementById('btn-close-newsroom-command');
    if (btnCloseNewsroom) {
      btnCloseNewsroom.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('newsroom-command-modal')?.classList.add('hidden');
        if (this.world.speed === 0) {
          this.world.speed = 1;
          this.syncSpeedButtons();
        }
        this.updateHUD();
      });
    }

    // City News Feed Modal close button
    const btnCloseNewsFeed = document.getElementById('btn-close-news-feed-modal');
    if (btnCloseNewsFeed) {
      btnCloseNewsFeed.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('news-feed-modal')?.classList.add('hidden');
      });
    }

    // Portfolio Modal buttons
    const btnClosePort = document.getElementById('btn-close-portfolio');
    if (btnClosePort) {
      btnClosePort.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('business-portfolio-modal')?.classList.add('hidden');
      });
    }

    const btnCloseBmPopup = document.getElementById('btn-close-bm-popup');
    if (btnCloseBmPopup) {
      btnCloseBmPopup.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('bm-property-popup')?.classList.add('hidden');
        document.getElementById('bm-choice-hover-popup')?.classList.add('hidden');
      });
    }

    const btnPortToMap = document.getElementById('btn-portfolio-to-map');
    if (btnPortToMap) {
      btnPortToMap.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('business-portfolio-modal')?.classList.add('hidden');
        this.setGameMode('map');
      });
    }

    const btnBmMapPort = document.getElementById('btn-bm-open-portfolio-map');
    if (btnBmMapPort) {
      btnBmMapPort.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.streetView.openPortfolioModal();
      });
    }

    const openJourNewsroom = () => {
      window.cyberAudio.playClick();
      this.streetView.openNewsroomCommandModal('main');
    };
    document.getElementById('btn-jour-hud-newsroom')?.addEventListener('click', openJourNewsroom);
    document.getElementById('btn-jour-map-open-newsroom')?.addEventListener('click', openJourNewsroom);



    // Bottom-Right Street Holographic Tools: Hammer, Road (90° Turn), Wrench (City Map)
    const btnHammer = document.getElementById('btn-street-hammer');
    if (btnHammer) {
      btnHammer.addEventListener('click', () => {
        if (this.world.playerRole === 'police') {
          window.cyberAudio.playClick();
          this.setGameMode('map');
          return;
        }
        // Quick-build or upgrade the lot in front of Mayor Charles!
        const slotIndex = Math.round(this.streetView.mayorX / this.streetView.slotWidth);
        const slot = this.streetView.slots.find(s => s.slotIndex === slotIndex);
        if (slot) {
          if (!slot.building) {
            const res = this.world.placeTool(slot.gridX, slot.gridY, 'zone_comm');
            if (res.ok) {
              const t = this.world.getTile(slot.gridX, slot.gridY);
              if (t && t.building) {
                t.building.construction = 0;
                t.building.level = 1;
                t.building.maxPop = CONFIG.ZONE_LEVELS.comm[1].maxPop;
                t.building.pop = t.building.maxPop;
              }
              this.world.recalculateAll();
              this.streetView.rebuildStreetCorridor();
              window.cyberAudio.playPlace();
            } else {
              window.cyberAudio.playError();
            }
          } else if (slot.building.category === 'zones' && slot.building.level < 3) {
            slot.building.level++;
            const zDef = CONFIG.ZONE_LEVELS[slot.building.zoneType][slot.building.level];
            slot.building.maxPop = zDef.maxPop;
            slot.building.pop = zDef.maxPop;
            this.world.recalculateAll();
            this.streetView.rebuildStreetCorridor();
            window.cyberAudio.playUpgrade();
          } else {
            this.setGameMode('map');
          }
        }
      });
    }

    const btnRoad = document.getElementById('btn-street-road');
    if (btnRoad) {
      btnRoad.addEventListener('click', () => {
        this.streetView.trigger90DegreeRotation(1);
      });
    }

    const btnWrench = document.getElementById('btn-street-wrench');
    if (btnWrench) {
      btnWrench.addEventListener('click', () => {
        window.cyberAudio.playClick();
        if (this.world.playerRole === 'police' || this.world.playerRole === 'journalist') {
          this.streetView.indoorMayorX = 0.62;
          this.streetView.indoorSpawnDir = 'L';
          this.setGameMode('indoor');
        } else if (this.world.playerRole === 'mayor') {
          this.streetView.indoorMayorX = 0.62;
          this.streetView.indoorSpawnDir = 'L';
          this.setGameMode('indoor');
        } else {
          this.streetView.indoorMayorX = 0.76;
          this.streetView.indoorSpawnDir = 'L';
          this.setGameMode('indoor');
        }
      });
    }

    // Interior Modal buttons
    const btnCloseInt = document.getElementById('btn-close-interior');
    if (btnCloseInt) {
      btnCloseInt.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('street-interior-modal').classList.add('hidden');
      });
    }

    const btnIntMap = document.getElementById('btn-interior-to-map');
    if (btnIntMap) {
      btnIntMap.addEventListener('click', () => {
        window.cyberAudio.playClick();
        document.getElementById('street-interior-modal').classList.add('hidden');
        this.setGameMode('map');
      });
    }
  }

  // ==================== START MENU & SAVE SLOTS ====================
  bindStartMenu() {
    const startModal = document.getElementById('start-menu-overlay');
    const inputMayorName = document.getElementById('input-mayor-name');
    const inputAiBmName = document.getElementById('input-ai-bm-name');
    const selectAiBm = document.getElementById('select-ai-bm-type');
    const inputBmName = document.getElementById('input-businessman-name');
    const selectAiMayor = document.getElementById('select-ai-mayor-type');
    const inputPoliceName = document.getElementById('input-police-name');
    const startPoliceTitle = document.getElementById('start-police-title');
    const selectPoliceAiMayor = document.getElementById('select-police-ai-mayor');
    const selectPoliceAiBm = document.getElementById('select-police-ai-bm');
    const startMenuTitle = document.getElementById('start-menu-title');
    const btnStartStreetShowcase = document.getElementById('btn-start-street-showcase');
    const btnStartNew = document.getElementById('btn-start-new');
    const btnStartShowcase = document.getElementById('btn-start-showcase');
    const btnStartBmShowcase = document.getElementById('btn-start-bm-showcase');
    const btnStartBmNew = document.getElementById('btn-start-bm-new');
    const btnStartPoliceShowcase = document.getElementById('btn-start-police-showcase');
    const btnStartPoliceNew = document.getElementById('btn-start-police-new');
    const btnStartJournalistShowcase = document.getElementById('btn-start-journalist-showcase');
    const btnStartJournalistNew = document.getElementById('btn-start-journalist-new');
    const inputJournalistName = document.getElementById('input-journalist-name');
    const startJournalistTitle = document.getElementById('start-journalist-title');
    const btnOpenLoad = document.getElementById('btn-open-load');
    const btnSoundToggle = document.getElementById('btn-sound-toggle');
    const btnScenarios = document.getElementById('btn-scenarios');
    const btnHudMenu = document.getElementById('btn-hud-menu');
    const btnHudSave = document.getElementById('btn-hud-save');

    // Left Role Tabs (Mayor, Business Man, Police Chief, Journalist)
    document.querySelectorAll('.role-tab-btn').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        if (window.cyberAudio) window.cyberAudio.playClick();
        const roleTab = tabBtn.getAttribute('data-role-tab');
        document.querySelectorAll('.role-tab-btn').forEach(b => b.classList.remove('active'));
        tabBtn.classList.add('active');
        document.querySelectorAll('.role-tab-panel').forEach(p => p.classList.add('hidden'));
        const panel = document.getElementById(`role-panel-${roleTab}`);
        if (panel) panel.classList.remove('hidden');
      });
    });

    const resolveAlignment = (val) => {
      if (val === 'good' || val === 'corrupt') return val;
      return Math.random() < 0.5 ? 'good' : 'corrupt';
    };

    const applyMayorName = () => {
      const rawName = inputMayorName ? inputMayorName.value.trim() : '';
      const name = rawName || 'Charles';
      this.world.mayorName = name;
      if (startMenuTitle) startMenuTitle.textContent = `MAYOR ${name.toUpperCase()}`;
      const streetMayorName = document.getElementById('street-mayor-name');
      if (streetMayorName && this.world.playerRole === 'mayor') {
        streetMayorName.textContent = `Mayor ${name}:`;
      }
    };

    const applyMayorStartSetup = () => {
      applyMayorName();
      const rawAiBm = inputAiBmName ? inputAiBmName.value.trim() : '';
      this.world.businessmanName = rawAiBm || 'Vance';
      this.world.aiBusinessmanAlignment = resolveAlignment(selectAiBm ? selectAiBm.value : 'random');
      this.world.aiBusinessmanStance = 'neutral';
      this.world.aiBusinessmanActivity = 'Scouting Properties';
      this.world.businessMoney = CONFIG.BUSINESS_STARTING_CASH || 30000;
      const selMayPol = document.getElementById('select-mayor-ai-police');
      const selMayJour = document.getElementById('select-mayor-ai-journalist');
      this.world.aiPoliceAlignment = resolveAlignment(selMayPol ? selMayPol.value : 'random');
      this.world.aiPoliceStance = 'watchdog';
      this.world.aiPoliceActivity = 'Dispatching Patrols';
      this.world.aiJournalistAlignment = resolveAlignment(selMayJour ? selMayJour.value : 'random');
      this.world.aiJournalistActivity = 'Hunting Street Scoops';
      this.world.hasPlayedBusinessmanBefore = false;
      this.world.previousPlayerBusinessState = null;
    };

    const applyBusinessmanSetup = () => {
      const rawBm = inputBmName ? inputBmName.value.trim() : '';
      this.world.businessmanName = rawBm || 'Vance';
      this.world.aiMayorAlignment = resolveAlignment(selectAiMayor ? selectAiMayor.value : 'random');
      this.world.mayorName = (inputMayorName && inputMayorName.value.trim()) ? inputMayorName.value.trim() : 'Charles';
      const selBmPol = document.getElementById('select-bm-ai-police');
      const selBmJour = document.getElementById('select-bm-ai-journalist');
      this.world.aiPoliceAlignment = resolveAlignment(selBmPol ? selBmPol.value : 'random');
      this.world.aiPoliceStance = 'watchdog';
      this.world.aiPoliceActivity = 'Dispatching Patrols';
      this.world.aiJournalistAlignment = resolveAlignment(selBmJour ? selBmJour.value : 'random');
      this.world.aiJournalistActivity = 'Hunting Street Scoops';
      this.world.hasPlayedBusinessmanBefore = true;
      this.world.previousPlayerBusinessState = null;
    };

    const applyPoliceName = () => {
      const rawPol = inputPoliceName ? inputPoliceName.value.trim() : '';
      const pName = rawPol || 'Mercer';
      this.world.policeChiefName = pName;
      if (startPoliceTitle) startPoliceTitle.textContent = `CHIEF ${pName.toUpperCase()}`;
    };

    const applyPoliceSetup = () => {
      applyPoliceName();
      this.world.mayorName = (inputMayorName && inputMayorName.value.trim()) ? inputMayorName.value.trim() : 'Charles';
      this.world.businessmanName = (inputAiBmName && inputAiBmName.value.trim()) ? inputAiBmName.value.trim() : 'Vance';
      this.world.aiMayorAlignment = resolveAlignment(selectPoliceAiMayor ? selectPoliceAiMayor.value : 'random');
      this.world.aiBusinessmanAlignment = resolveAlignment(selectPoliceAiBm ? selectPoliceAiBm.value : 'random');
      this.world.aiBusinessmanStance = 'neutral';
      this.world.aiBusinessmanActivity = 'Scouting Properties';
      this.world.businessMoney = CONFIG.BUSINESS_STARTING_CASH || 30000;
      const selPolJour = document.getElementById('select-police-ai-journalist');
      this.world.aiJournalistAlignment = resolveAlignment(selPolJour ? selPolJour.value : 'random');
      this.world.aiJournalistActivity = 'Hunting Street Scoops';
    };

    if (inputMayorName) {
      inputMayorName.addEventListener('input', applyMayorName);
      inputMayorName.addEventListener('change', applyMayorName);
    }
    if (inputPoliceName) {
      inputPoliceName.addEventListener('input', applyPoliceName);
      inputPoliceName.addEventListener('change', applyPoliceName);
    }
    const applyJournalistName = () => {
      const val = (inputJournalistName ? inputJournalistName.value.trim() : '') || 'Sloane';
      this.world.journalistName = val;
      if (startJournalistTitle) startJournalistTitle.textContent = `REPORTER ${val.toUpperCase()}`;
    };
    const applyJournalistSetup = () => {
      applyJournalistName();
      this.world.mayorName = (inputMayorName && inputMayorName.value.trim()) ? inputMayorName.value.trim() : 'Charles';
      this.world.businessmanName = (inputAiBmName && inputAiBmName.value.trim()) ? inputAiBmName.value.trim() : 'Vance';
      const selJMay = document.getElementById('select-jour-ai-mayor');
      const selJBm = document.getElementById('select-jour-ai-bm');
      const selJPol = document.getElementById('select-jour-ai-police');
      this.world.aiMayorAlignment = resolveAlignment(selJMay ? selJMay.value : 'random');
      this.world.aiBusinessmanAlignment = resolveAlignment(selJBm ? selJBm.value : 'random');
      this.world.aiBusinessmanStance = 'neutral';
      this.world.aiBusinessmanActivity = 'Scouting Properties';
      this.world.businessMoney = CONFIG.BUSINESS_STARTING_CASH || 30000;
      this.world.aiPoliceAlignment = resolveAlignment(selJPol ? selJPol.value : 'random');
      this.world.aiPoliceStance = 'watchdog';
      this.world.aiPoliceActivity = 'Dispatching Patrols';
    };
    if (inputJournalistName) {
      inputJournalistName.addEventListener('input', applyJournalistName);
      inputJournalistName.addEventListener('change', applyJournalistName);
    }

    const updateSoundBtnText = () => {
      const on = window.cyberAudio.enabled;
      btnSoundToggle.textContent = `SOUND SYNTH: ${on ? 'ONLINE [ON]' : 'MUTED [OFF]'}`;
      btnSoundToggle.classList.toggle('active-neon', on);
      const hudSound = document.getElementById('btn-hud-sound');
      if (hudSound) hudSound.textContent = on ? '🔊' : '🔇';
      const optSound = document.getElementById('btn-opt-sound');
      if (optSound) {
        optSound.textContent = `🔊 SOUND SYNTH: ${on ? 'ONLINE [ON]' : 'MUTED [OFF]'}`;
        optSound.classList.toggle('active-neon', on);
      }
    };
    updateSoundBtnText();

    // Walk the Streets of Metrovale immediately as Mayor!
    if (btnStartStreetShowcase) {
      btnStartStreetShowcase.addEventListener('click', () => {
        applyMayorStartSetup();
        this.world.playerRole = 'mayor';
        this.world.resetCampaignState();
        this.world.speed = 1;
        window.cyberAudio.playUpgrade();
        window.cyberAudio.startAmbient();
        this.world.loadShowcaseMetropolis();
        this.entities.reset();
        this.streetView.syncFromCityHall();
        this.setGameMode('street');
        this.syncSpeedButtons();
        startModal.classList.add('hidden');
        this.updateHUD();
      });
    }

    // Start New City as Mayor ($5,000 Starting Cash)
    btnStartNew.addEventListener('click', () => {
      applyMayorStartSetup();
      this.world.playerRole = 'mayor';
      this.world.resetCampaignState();
      this.world.speed = 1;
      window.cyberAudio.playClick();
      window.cyberAudio.startAmbient();
      this.world.initGrid();
      this.world.generateTerrain();
      this.world.placeStarterCityHall();
      this.world.money = CONFIG.STARTING_CASH;
      this.world.taxRate = CONFIG.DEFAULT_TAX_RATE;
      this.world.corpTaxRate = CONFIG.DEFAULT_CORP_TAX_RATE ?? 5;
      this.world.businessSubsidy = 0;
      this.world.cityName = 'METROVALE';
      this.world.year = 2088;
      this.world.month = 1;
      this.world.day = 1;
      this.world.rings = [];
      this.world.stepAIBusinessman();
      this.world.stepAIPoliceChief();
      this.world.stepAIJournalist();
      this.world.recalculateAll();
      this.entities.reset();
      this.renderer.centerCameraOn(22, 24);
      this.streetView.syncFromCityHall();
      this.setGameMode('map');
      this.syncSpeedButtons();
      startModal.classList.add('hidden');
      this.world.addAlert(`Welcome Mayor ${this.world.mayorName}! Starting cash: $5,000. Click "MAYOR'S OFFICE" anytime to visit your office or walk the streets!`, 'info');
      this.updateHUD();
    });

    // Launch Thriving Showcase Metropolis in 2D Map Mode as Mayor
    if (btnStartShowcase) {
      btnStartShowcase.addEventListener('click', () => {
        applyMayorStartSetup();
        this.world.playerRole = 'mayor';
        this.world.resetCampaignState();
        this.world.speed = 1;
        window.cyberAudio.playUpgrade();
        window.cyberAudio.startAmbient();
        this.world.loadShowcaseMetropolis();
        this.entities.reset();
        this.renderer.centerCameraOn(22, 22);
        this.streetView.syncFromCityHall();
        this.setGameMode('map');
        this.syncSpeedButtons();
        startModal.classList.add('hidden');
        this.world.addAlert('METROPOLIS LOADED: Click "🏛 MAYOR\'S OFFICE" in the top bar to visit your office or walk the streets!', 'combo');
        this.updateHUD();
      });
    }

    // Start as Business Man (Vance) in Showcase Metropolis (Starts at Home Residence with $20,000)
    if (btnStartBmShowcase) {
      btnStartBmShowcase.addEventListener('click', () => {
        this.world.resetCampaignState();
        this.world.loadShowcaseMetropolis();
        applyBusinessmanSetup();
        this.world.playerRole = 'businessman';
        this.world.speed = 1;
        this.world.businessMoney = CONFIG.BUSINESS_STARTING_CASH || 20000;
        this.world.recalculateAll();
        this.entities.reset();
        this.streetView.syncFromHomeResidence();
        this.setGameMode('street');
        this.syncSpeedButtons();
        window.cyberAudio.playUpgrade();
        window.cyberAudio.startAmbient();
        startModal.classList.add('hidden');
        this.world.addAlert(
          `Welcome Executive ${this.world.businessmanName}! You start outside your Residence HQ with $${this.world.businessMoney.toLocaleString()}. Walk to Commercial & Industrial zones and press [E] to buy them!`,
          'combo'
        );
        this.updateHUD();
      });
    }

    // Start as Business Man (Vance) in Developing AI Mayor City
    if (btnStartBmNew) {
      btnStartBmNew.addEventListener('click', () => {
        this.world.resetCampaignState();
        this.world.initGrid();
        this.world.generateTerrain();
        this.world.placeStarterCityHall();
        applyBusinessmanSetup();
        this.world.playerRole = 'businessman';
        this.world.speed = 1;
        this.world.money = 12000;
        this.world.businessMoney = CONFIG.BUSINESS_STARTING_CASH || 20000;
        this.world.taxRate = CONFIG.DEFAULT_TAX_RATE;
        this.world.corpTaxRate = CONFIG.DEFAULT_CORP_TAX_RATE ?? 5;
        this.world.businessSubsidy = 0;
        this.world.cityName = 'METROVALE';
        this.world.year = 2088;
        this.world.month = 1;
        this.world.day = 1;
        this.world.rings = [];
        this.world.stepAIMayor();
        this.world.stepAIPoliceChief();
        this.world.stepAIJournalist();
        this.world.recalculateAll();
        this.entities.reset();
        this.streetView.syncFromHomeResidence();
        this.setGameMode('street');
        this.syncSpeedButtons();
        window.cyberAudio.playUpgrade();
        window.cyberAudio.startAmbient();
        startModal.classList.add('hidden');
        this.world.addAlert(
          `Executive ${this.world.businessmanName} deployed! AI Mayor ${this.world.mayorName}, AI Chief ${this.world.policeChiefName} & AI Reporter ${this.world.journalistName} are all active in ${this.world.cityName}.`,
          'info'
        );
        this.updateHUD();
      });
    }

    // Start as Wild Card Journalist in Showcase Metropolis
    if (btnStartJournalistShowcase) {
      btnStartJournalistShowcase.addEventListener('click', () => {
        this.world.resetCampaignState();
        this.world.loadShowcaseMetropolis();
        applyJournalistSetup();
        this.world.playerRole = 'journalist';
        this.world.hasPlayedJournalistBefore = true;
        this.world.speed = 1;
        this.world.resetJournalistState();
        this.world.recalculateAll();
        this.entities.reset();
        const hq = this.world.findNewsHQ();
        if (hq) this.renderer.centerCameraOn(hq.cx, hq.cy);
        this.streetView.syncFromNewsHQ();
        this.setGameMode('street');
        this.syncSpeedButtons();
        window.cyberAudio.playUpgrade();
        window.cyberAudio.startAmbient();
        startModal.classList.add('hidden');
        this.world.addAlert(
          `📰 Reporter ${this.world.journalistName} on the beat outside ${this.world.cityName} News! AI Mayor, AI Business Man & AI Police Chief are all active across the city.`,
          'combo'
        );
        this.updateHUD();
      });
    }

    // Start as Wild Card Journalist in New Developing City (All 3 AI Roles Active!)
    if (btnStartJournalistNew) {
      btnStartJournalistNew.addEventListener('click', () => {
        this.world.resetCampaignState();
        this.world.initGrid();
        this.world.generateTerrain();
        this.world.placeStarterCityHall();
        applyJournalistSetup();
        this.world.playerRole = 'journalist';
        this.world.hasPlayedJournalistBefore = true;
        this.world.speed = 1;
        this.world.money = 12000;
        this.world.businessMoney = CONFIG.BUSINESS_STARTING_CASH || 30000;
        this.world.taxRate = CONFIG.DEFAULT_TAX_RATE;
        this.world.corpTaxRate = CONFIG.DEFAULT_CORP_TAX_RATE ?? 5;
        this.world.businessSubsidy = 0;
        this.world.cityName = 'METROVALE';
        this.world.year = 2088;
        this.world.month = 1;
        this.world.day = 1;
        this.world.rings = [];
        this.world.resetJournalistState();
        this.world.stepAIMayor();
        this.world.stepAIBusinessman();
        this.world.stepAIPoliceChief();
        this.world.recalculateAll();
        this.entities.reset();
        const hq = this.world.findNewsHQ();
        if (hq) this.renderer.centerCameraOn(hq.cx, hq.cy);
        this.streetView.syncFromNewsHQ();
        this.setGameMode('street');
        this.syncSpeedButtons();
        window.cyberAudio.playUpgrade();
        window.cyberAudio.startAmbient();
        startModal.classList.add('hidden');
        this.world.addAlert(
          `📰 Reporter ${this.world.journalistName} deployed to ${this.world.cityName} News! AI Mayor, AI Business Man & AI Police Chief are all actively playing the city.`,
          'combo'
        );
        this.updateHUD();
      });
    }

    // Start as Police Chief in Showcase Metropolis (Starts at Police Station closest to City Hall)
    if (btnStartPoliceShowcase) {
      btnStartPoliceShowcase.addEventListener('click', () => {
        this.world.resetCampaignState();
        this.world.loadShowcaseMetropolis();
        applyPoliceSetup();
        this.world.playerRole = 'police';
        this.world.hasPlayedPoliceBefore = true;
        this.world.speed = 1;
        this.world.resetPoliceChiefState();
        this.world.recalculateAll();
        this.entities.reset();
        const hq = this.world.findPoliceChiefHQ();
        if (hq) this.renderer.centerCameraOn(hq.cx, hq.cy);
        this.streetView.syncFromPoliceHQ();
        this.setGameMode('street');
        this.syncSpeedButtons();
        window.cyberAudio.playUpgrade();
        window.cyberAudio.startAmbient();
        startModal.classList.add('hidden');
        this.world.addAlert(
          `Chief ${this.world.policeChiefName} on duty at Precinct HQ! Press [E] at the Police Station or click "🛡 CRIME MAP" to assign Patrols & Detectives while AI Mayor ${this.world.mayorName} & AI Executive ${this.world.businessmanName} run Metrovale.`,
          'combo'
        );
        this.updateHUD();
      });
    }

    // Start as Police Chief in New Developing City (Starter Police Station between City Hall & Windmill; Dual Active AIs!)
    if (btnStartPoliceNew) {
      btnStartPoliceNew.addEventListener('click', () => {
        this.world.resetCampaignState();
        this.world.initGrid();
        this.world.generateTerrain();
        this.world.placeStarterCityHall();
        applyPoliceSetup();
        this.world.playerRole = 'police';
        this.world.hasPlayedPoliceBefore = true;
        this.world.speed = 1;
        this.world.money = 12000;
        this.world.businessMoney = CONFIG.BUSINESS_STARTING_CASH || 30000;
        this.world.taxRate = CONFIG.DEFAULT_TAX_RATE;
        this.world.corpTaxRate = CONFIG.DEFAULT_CORP_TAX_RATE ?? 5;
        this.world.businessSubsidy = 0;
        this.world.cityName = 'METROVALE';
        this.world.year = 2088;
        this.world.month = 1;
        this.world.day = 1;
        this.world.rings = [];
        this.world.resetPoliceChiefState();
        this.world.stepAIMayor();
        this.world.stepAIBusinessman();
        this.world.stepAIJournalist();
        this.world.recalculateAll();
        this.entities.reset();
        const hq = this.world.findPoliceChiefHQ();
        if (hq) this.renderer.centerCameraOn(hq.cx, hq.cy);
        this.streetView.syncFromPoliceHQ();
        this.setGameMode('street');
        this.syncSpeedButtons();
        window.cyberAudio.playUpgrade();
        window.cyberAudio.startAmbient();
        startModal.classList.add('hidden');
        this.world.addAlert(
          `Chief ${this.world.policeChiefName} stationed at Precinct HQ! Both AI Mayor ${this.world.mayorName} (${(this.world.aiMayorAlignment === 'corrupt' ? 'CORRUPT' : 'MORAL')}) & AI Business Man ${this.world.businessmanName} (${this.world.aiBusinessmanAlignment.toUpperCase()}) are actively playing!`,
          'info'
        );
        this.updateHUD();
      });
    }

    btnOpenLoad.addEventListener('click', () => {
      window.cyberAudio.playClick();
      this.openSaveLoadModal('load');
    });

    btnHudSave.addEventListener('click', () => {
      window.cyberAudio.playClick();
      this.openSaveLoadModal('save');
    });

    const pauseModal = document.getElementById('in-game-menu-modal');
    const optionsModal = document.getElementById('options-modal');
    const btnPauseContinue = document.getElementById('btn-pause-continue');
    const btnPauseSave = document.getElementById('btn-pause-save');
    const btnPauseOptions = document.getElementById('btn-pause-options');
    const btnStartOptions = document.getElementById('btn-start-options');
    const btnPauseQuit = document.getElementById('btn-pause-quit');
    const btnOptSound = document.getElementById('btn-opt-sound');
    const btnOptMoonwalk = document.getElementById('btn-opt-moonwalk');
    const btnOptLightNight = document.getElementById('btn-opt-light-night');
    const btnOptLightDay = document.getElementById('btn-opt-light-day');
    const btnOptLightCycle = document.getElementById('btn-opt-light-cycle');
    const btnCloseOptions = document.getElementById('btn-close-options');
    let savedSpeedBeforePause = null;
    let optionsReturnTarget = 'pause'; // 'pause' | 'start'

    const syncOptionsModalButtons = () => {
      updateSoundBtnText();
      if (btnOptMoonwalk) {
        const isMoon = Boolean(this.streetView.moonwalkMode);
        btnOptMoonwalk.textContent = `🚶 MOONWALK MODE: ${isMoon ? 'ON' : 'OFF'}`;
        btnOptMoonwalk.classList.toggle('active-neon', isMoon);
      }
      const lm = this.streetView.lightingMode || 'night';
      if (btnOptLightNight) {
        btnOptLightNight.classList.toggle('active-neon', lm === 'night');
        btnOptLightNight.classList.toggle('primary', lm === 'night');
      }
      if (btnOptLightDay) {
        btnOptLightDay.classList.toggle('active-neon', lm === 'day');
        btnOptLightDay.classList.toggle('primary', lm === 'day');
      }
      if (btnOptLightCycle) {
        btnOptLightCycle.classList.toggle('active-neon', lm === 'cycle');
        btnOptLightCycle.classList.toggle('primary', lm === 'cycle');
      }
      if (btnStartOptions) {
        const lmLabel = lm === 'day' ? 'DAY MODE' : (lm === 'cycle' ? 'DAY/NIGHT CYCLE' : 'NIGHT MODE');
        btnStartOptions.textContent = `⚙ OPTIONS [${lmLabel}]`;
      }
    };
    syncOptionsModalButtons();

    const resumeFromPauseMenu = () => {
      if (pauseModal) pauseModal.classList.add('hidden');
      if (optionsModal) optionsModal.classList.add('hidden');
      if (savedSpeedBeforePause !== null) {
        this.world.speed = savedSpeedBeforePause;
        savedSpeedBeforePause = null;
        this.syncSpeedButtons();
      }
      this.updateHUD();
    };

    btnHudMenu.addEventListener('click', () => {
      window.cyberAudio.playClick();
      if (pauseModal) {
        if (savedSpeedBeforePause === null) {
          savedSpeedBeforePause = this.world.speed;
        }
        this.world.speed = 0;
        this.syncSpeedButtons();
        const sub = document.getElementById('pause-menu-subtitle');
        if (sub) {
          const roleLabel = this.world.playerRole === 'police'
            ? 'POLICE CHIEF'
            : (this.world.playerRole === 'businessman' ? 'BUSINESS MAN' : 'MAYOR');
          sub.textContent = `${(this.world.cityName || 'METROVALE').toUpperCase()} • ${roleLabel}`;
        }
        pauseModal.classList.remove('hidden');
      } else {
        startModal.classList.remove('hidden');
      }
    });

    if (btnPauseContinue) {
      btnPauseContinue.addEventListener('click', () => {
        window.cyberAudio.playClick();
        resumeFromPauseMenu();
      });
    }

    let openedSaveFromPause = false;

    if (btnPauseSave) {
      btnPauseSave.addEventListener('click', () => {
        window.cyberAudio.playClick();
        openedSaveFromPause = true;
        if (pauseModal) pauseModal.classList.add('hidden');
        this.openSaveLoadModal('save');
      });
    }

    if (btnPauseOptions) {
      btnPauseOptions.addEventListener('click', () => {
        window.cyberAudio.playClick();
        optionsReturnTarget = 'pause';
        if (pauseModal) pauseModal.classList.add('hidden');
        syncOptionsModalButtons();
        if (optionsModal) optionsModal.classList.remove('hidden');
      });
    }

    if (btnStartOptions) {
      btnStartOptions.addEventListener('click', () => {
        window.cyberAudio.playClick();
        optionsReturnTarget = 'start';
        if (startModal) startModal.classList.add('hidden');
        syncOptionsModalButtons();
        if (optionsModal) optionsModal.classList.remove('hidden');
      });
    }

    if (btnPauseQuit) {
      btnPauseQuit.addEventListener('click', () => {
        window.cyberAudio.playClick();
        if (pauseModal) pauseModal.classList.add('hidden');
        if (optionsModal) optionsModal.classList.add('hidden');
        savedSpeedBeforePause = null;
        syncOptionsModalButtons();
        startModal.classList.remove('hidden');
      });
    }

    if (btnOptLightNight) {
      btnOptLightNight.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.streetView.setLightingMode('night');
        syncOptionsModalButtons();
      });
    }

    if (btnOptLightDay) {
      btnOptLightDay.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.streetView.setLightingMode('day');
        syncOptionsModalButtons();
      });
    }

    if (btnOptLightCycle) {
      btnOptLightCycle.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.streetView.setLightingMode('cycle');
        syncOptionsModalButtons();
      });
    }

    if (btnOptSound) {
      btnOptSound.addEventListener('click', () => {
        window.cyberAudio.toggle();
        syncOptionsModalButtons();
      });
    }

    if (btnOptMoonwalk) {
      btnOptMoonwalk.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.streetView.moonwalkMode = !this.streetView.moonwalkMode;
        const chkMoon = document.getElementById('chk-moonwalk');
        if (chkMoon) chkMoon.checked = this.streetView.moonwalkMode;
        syncOptionsModalButtons();
      });
    }

    if (btnCloseOptions) {
      btnCloseOptions.addEventListener('click', () => {
        window.cyberAudio.playClick();
        if (optionsModal) optionsModal.classList.add('hidden');
        if (optionsReturnTarget === 'start') {
          if (startModal) startModal.classList.remove('hidden');
        } else {
          if (pauseModal) pauseModal.classList.remove('hidden');
        }
      });
    }

    btnSoundToggle.addEventListener('click', () => {
      window.cyberAudio.toggle();
      updateSoundBtnText();
    });

    const hudSound = document.getElementById('btn-hud-sound');
    if (hudSound) {
      hudSound.addEventListener('click', () => {
        window.cyberAudio.toggle();
        updateSoundBtnText();
      });
    }

    btnScenarios.addEventListener('click', () => {
      window.cyberAudio.playClick();
      document.getElementById('scenario-modal').classList.remove('hidden');
    });

    document.getElementById('btn-close-scenario').addEventListener('click', () => {
      window.cyberAudio.playClick();
      document.getElementById('scenario-modal').classList.add('hidden');
    });

    document.getElementById('btn-close-saveload').addEventListener('click', () => {
      window.cyberAudio.playClick();
      document.getElementById('saveload-modal').classList.add('hidden');
      if (openedSaveFromPause) {
        openedSaveFromPause = false;
        if (pauseModal) pauseModal.classList.remove('hidden');
      }
    });
  }

  openSaveLoadModal(mode = 'load') {
    const modal = document.getElementById('saveload-modal');
    const title = document.getElementById('saveload-title');
    const container = document.getElementById('save-slots-container');
    title.textContent = mode === 'save' ? 'SAVE METROPOLIS MATRIX (3 SLOTS)' : 'LOAD METROPOLIS MATRIX (3 SLOTS)';
    container.innerHTML = '';

    for (let slot = 1; slot <= 3; slot++) {
      const key = `cybercity_save_slot_${slot}`;
      let savedData = null;
      try {
        const raw = localStorage.getItem(key);
        if (raw) savedData = JSON.parse(raw);
      } catch (e) {}

      const card = document.createElement('div');
      card.className = 'save-slot-card';

      if (savedData) {
        card.innerHTML = `
          <div class="slot-info">
            <div class="slot-header">SLOT 0${slot} // ${savedData.cityName}</div>
            <div class="slot-meta">
              <span>POP: ${Number(savedData.population || 0).toLocaleString()}</span>
              <span>FUNDS: $${Number(savedData.money || 0).toLocaleString()}</span>
              <span>DATE: ${savedData.year}.${String(savedData.month).padStart(2, '0')}</span>
            </div>
            <div class="slot-time">Saved: ${savedData.savedAt || 'Unknown'}</div>
          </div>
          <div class="slot-actions">
            ${mode === 'save' ? `<button class="cyber-btn small" data-action="save" data-slot="${slot}">OVERWRITE</button>` : ''}
            <button class="cyber-btn small primary" data-action="load" data-slot="${slot}">LOAD</button>
            <button class="cyber-btn small danger" data-action="delete" data-slot="${slot}">✕</button>
          </div>
        `;
      } else {
        card.innerHTML = `
          <div class="slot-info">
            <div class="slot-header">SLOT 0${slot} // [EMPTY MEMORY BANK]</div>
            <div class="slot-meta">No city data recorded in this slot.</div>
          </div>
          <div class="slot-actions">
            ${mode === 'save'
              ? `<button class="cyber-btn small primary" data-action="save" data-slot="${slot}">SAVE HERE</button>`
              : `<span class="slot-empty-tag">EMPTY</span>`}
          </div>
        `;
      }

      container.appendChild(card);
    }

    container.querySelectorAll('button[data-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-action');
        const slot = btn.getAttribute('data-slot');
        const key = `cybercity_save_slot_${slot}`;

        if (act === 'save') {
          const payload = this.world.serialize();
          localStorage.setItem(key, JSON.stringify(payload));
          window.cyberAudio.playUpgrade();
          this.world.addAlert(`City saved to Memory Slot 0${slot}.`, 'info');
          this.openSaveLoadModal(mode);
        } else if (act === 'load') {
          const raw = localStorage.getItem(key);
          if (raw) {
            const data = JSON.parse(raw);
            this.world.deserialize(data);
            const inputMayorName = document.getElementById('input-mayor-name');
            if (inputMayorName) inputMayorName.value = this.world.mayorName || 'Charles';
            const startMenuTitle = document.getElementById('start-menu-title');
            if (startMenuTitle) startMenuTitle.textContent = `MAYOR ${(this.world.mayorName || 'Charles').toUpperCase()}`;
            const inputPoliceName = document.getElementById('input-police-name');
            if (inputPoliceName) inputPoliceName.value = this.world.policeChiefName || 'Mercer';
            const startPoliceTitle = document.getElementById('start-police-title');
            if (startPoliceTitle) startPoliceTitle.textContent = `CHIEF ${(this.world.policeChiefName || 'Mercer').toUpperCase()}`;
            this.entities.reset();
            if (this.world.playerRole === 'police') {
              this.streetView.syncFromPoliceHQ();
              this.setGameMode('street');
            } else if (this.world.playerRole === 'businessman') {
              this.streetView.syncFromHomeResidence();
              this.setGameMode('street');
            } else {
              this.streetView.syncFromCityHall();
              this.setGameMode(this.mode === 'map' ? 'map' : 'street');
            }
            window.cyberAudio.playUpgrade();
            window.cyberAudio.startAmbient();
            modal.classList.add('hidden');
            document.getElementById('start-menu-overlay').classList.add('hidden');
            this.world.addAlert(`Loaded ${this.world.cityName} from Slot 0${slot}.`, 'info');
            this.updateHUD();
          }
        } else if (act === 'delete') {
          localStorage.removeItem(key);
          window.cyberAudio.playDemolish();
          this.openSaveLoadModal(mode);
        }
      });
    });

    modal.classList.remove('hidden');
  }

  // ==================== HUD, SPEED & TAX CONTROLS ====================
  bindHUD() {
    const nameEl = document.getElementById('hud-city-name');
    nameEl.addEventListener('change', () => {
      this.world.cityName = nameEl.value.trim() || 'METROVALE';
    });

    document.querySelectorAll('.speed-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        window.cyberAudio.playClick();
        const spd = Number(btn.getAttribute('data-speed'));
        this.world.speed = spd;
        document.querySelectorAll('.speed-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    const taxSlider = document.getElementById('tax-slider');
    const taxVal = document.getElementById('tax-rate-val');
    taxSlider.addEventListener('input', () => {
      this.world.taxRate = Number(taxSlider.value);
      taxVal.textContent = `${this.world.taxRate}%`;
      this.world.recalculateAll();
      this.updateHUD();
    });

    const corpTaxSlider = document.getElementById('corp-tax-slider');
    const corpTaxVal = document.getElementById('corp-tax-rate-val');
    if (corpTaxSlider) {
      corpTaxSlider.addEventListener('input', () => {
        this.world.corpTaxRate = Number(corpTaxSlider.value);
        if (corpTaxVal) corpTaxVal.textContent = `${this.world.corpTaxRate}%`;
        this.world.recalculateAll();
        this.updateHUD();
      });
    }

    const bizSubSlider = document.getElementById('business-subsidy-slider');
    const bizSubVal = document.getElementById('business-subsidy-val');
    if (bizSubSlider) {
      bizSubSlider.addEventListener('input', () => {
        this.world.businessSubsidy = Number(bizSubSlider.value);
        if (bizSubVal) bizSubVal.textContent = `${this.world.businessSubsidy}%`;
        this.world.recalculateAll();
        this.updateHUD();
      });
    }

    const topWaterBtn = document.getElementById('mayor-top-hud-water');
    if (topWaterBtn) {
      topWaterBtn.style.cursor = 'pointer';
      topWaterBtn.title = 'Click to toggle Water View overlay';
      topWaterBtn.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.setOverlay(this.renderer.activeOverlay === 'water' ? 'none' : 'water');
      });
    }

    const topPowerBtn = document.getElementById('mayor-top-hud-power');
    if (topPowerBtn) {
      topPowerBtn.style.cursor = 'pointer';
      topPowerBtn.title = 'Click to toggle Power Grid overlay';
      topPowerBtn.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.setOverlay(this.renderer.activeOverlay === 'power' ? 'none' : 'power');
      });
    }

    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'map') return;
      if (e.target.tagName === 'INPUT') return;
      if (e.key >= '1' && e.key <= '8') {
        const idx = Number(e.key) - 1;
        const ov = this.getActiveOverlayList()[idx];
        if (ov) {
          this.setOverlay(ov.id);
        }
      } else if (e.key === ' ') {
        e.preventDefault();
        this.world.speed = this.world.speed === 0 ? 1 : 0;
        document.querySelectorAll('.speed-btn').forEach(b => {
          b.classList.toggle('active', Number(b.getAttribute('data-speed')) === this.world.speed);
        });
      }
    });
  }

  // ==================== BUILD TOOLBAR & OVERLAYS ====================
  renderToolbarCategories() {
    const catContainer = document.getElementById('toolbar-categories');
    catContainer.innerHTML = '';

    CONFIG.CATEGORIES.forEach(cat => {
      const btn = document.createElement('button');
      btn.className = `cat-btn ${this.activeCategory === cat.id ? 'active' : ''}`;
      btn.style.setProperty('--cat-color', cat.color);
      btn.innerHTML = `<span class="cat-icon">${cat.icon}</span><span class="cat-label">${cat.label}</span>`;
      btn.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.activeCategory = cat.id;
        const firstTool = Object.values(CONFIG.TOOLS).find(t => t.category === cat.id);
        if (firstTool) {
          this.selectTool(firstTool.id);
        }
        this.renderToolbarCategories();
        this.renderToolButtons();
      });
      catContainer.appendChild(btn);
    });
  }

  renderToolButtons() {
    const toolsContainer = document.getElementById('toolbar-items');
    toolsContainer.innerHTML = '';

    const tools = Object.values(CONFIG.TOOLS).filter(t => t.category === this.activeCategory);
    tools.forEach(tool => {
      const btn = document.createElement('button');
      btn.className = `tool-btn ${this.activeTool === tool.id ? 'active' : ''}`;
      btn.style.setProperty('--tool-color', tool.color);
      btn.innerHTML = `
        <div class="tool-swatch" style="background:${tool.color};border-color:${tool.stroke}"></div>
        <div class="tool-meta">
          <div class="tool-name">${tool.name}</div>
          <div class="tool-cost">$${tool.cost}${tool.powerGen ? ` • +${tool.powerGen}MW` : ''}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.selectTool(tool.id);
      });
      toolsContainer.appendChild(btn);
    });

    this.updateActiveToolBanner();
  }

  selectTool(toolId) {
    this.activeTool = toolId;
    this.renderer.activeTool = toolId;
    if (toolId === 'powerline_under') {
      this.setOverlay('power');
    } else if (toolId === 'water_pipe' || toolId === 'water_pump') {
      this.setOverlay('water');
    }
    this.renderToolButtons();
  }

  updateActiveToolBanner() {
    const tool = CONFIG.TOOLS[this.activeTool];
    const banner = document.getElementById('tool-desc-banner');
    if (!tool || !banner) return;
    banner.innerHTML = `
      <strong>${tool.name} ($${tool.cost})</strong> — ${tool.desc}
    `;
  }

  getActiveOverlayList() {
    if (this.world.playerRole === 'journalist' && CONFIG.JOURNALIST_OVERLAYS) {
      return CONFIG.JOURNALIST_OVERLAYS;
    }
    if (this.world.playerRole === 'police' && CONFIG.POLICE_OVERLAYS) {
      return CONFIG.POLICE_OVERLAYS;
    }
    if (this.world.playerRole === 'businessman' && CONFIG.BUSINESS_OVERLAYS) {
      return CONFIG.BUSINESS_OVERLAYS;
    }
    return CONFIG.OVERLAYS;
  }

  renderOverlayBar() {
    const bar = document.getElementById('overlay-bar');
    bar.innerHTML = '';
    this.getActiveOverlayList().forEach(ov => {
      const btn = document.createElement('button');
      btn.className = `overlay-btn ${this.renderer.activeOverlay === ov.id ? 'active' : ''}`;
      btn.style.setProperty('--ov-color', ov.color);
      btn.innerHTML = `<span class="ov-key">[${ov.key}]</span> ${ov.name}`;
      btn.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.setOverlay(ov.id);
      });
      bar.appendChild(btn);
    });
  }

  setOverlay(ovId) {
    this.renderer.activeOverlay = ovId;
    this.renderOverlayBar();
  }

  // ==================== 2D MAP CANVAS INTERACTION ====================
  bindCanvasEvents() {
    const canvas = this.renderer.canvas;

    canvas.addEventListener('contextmenu', e => e.preventDefault());

    canvas.addEventListener('dblclick', (e) => {
      if (this.mode !== 'map' || this.world.playerRole !== 'businessman') return;
      const g = (this.world.playerRole === 'businessman' && this.renderer.pickTileAtScreen) ? this.renderer.pickTileAtScreen(e.clientX, e.clientY) : this.renderer.screenToGrid(e.clientX, e.clientY);
      const tile = this.world.getTile(g.x, g.y);
      if (!tile || !tile.building) return;
      const b = tile.building;
      if (b.isHomeResidence) {
        window.cyberAudio.playClick();
        this.streetView.openPortfolioModal();
      } else if (b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
        window.cyberAudio.playClick();
        this.streetView.openBusinessPropertyPopup({ tile });
      }
    });

    canvas.addEventListener('mousedown', (e) => {
      if (this.mode !== 'map') return;
      window.cyberAudio.init();

      // Holding down the mouse scroll wheel (Middle Click, e.button === 1) rotates the city map while moving the mouse
      if (e.button === 1) {
        e.preventDefault();
        this.isRotating = true;
        this.rotateStartX = e.clientX;
        this.rotateStartAngle = this.renderer.rotationAngle || 0;
        this.rotatePivot = this.renderer.screenToGridFloat(
          this.renderer.canvas.width * 0.5,
          this.renderer.canvas.height * 0.5
        );
        return;
      }

      // Right-click hold (e.button === 2) or Shift + Left-click pans the map
      if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
        this.isPanning = true;
        this.panStart = { x: e.clientX, y: e.clientY };
        this.camStart = { x: this.renderer.camX, y: this.renderer.camY };
        return;
      }

      if (e.button === 0) {
        const g = (this.world.playerRole === 'businessman' && this.renderer.pickTileAtScreen) ? this.renderer.pickTileAtScreen(e.clientX, e.clientY) : this.renderer.screenToGrid(e.clientX, e.clientY);
        const tile = this.world.getTile(g.x, g.y);
        if (!tile) return;

        this.renderer.selectedTile = { x: g.x, y: g.y };
        this.updateInspector(tile);

        if (this.mapSingleClickTimer) {
          clearTimeout(this.mapSingleClickTimer);
          this.mapSingleClickTimer = null;
        }

        // Police Chief on the 2D Crime Command Map:
        if (this.world.playerRole === 'police') {
          // 1. If in Station-to-Station Patrol Beat Plotter mode, handle station & road waypoint clicks!
          if (this.policeClickMode === 'patrol' || this.renderer.policePlotMode) {
            this.handlePoliceBeatClick(g.x, g.y);
            return;
          }
          // 2. Clicking a Detective Report Ready beacon opens that case directly to its newest unlocked tab!
          const hitCase = (this.world.policePendingCases || []).find(
            c => c.status === 'awaiting_chief' && Math.hypot(c.x - g.x, c.y - g.y) <= 1.8
          );
          if (hitCase) {
            this.mapSingleClickTimer = setTimeout(() => {
              this.mapSingleClickTimer = null;
              window.cyberAudio.playUpgrade();
              this.openPoliceCaseModal(hitCase.id);
            }, 220);
            return;
          }
          // 3. Quick-assign Detective mode
          if (this.policeClickMode === 'investigate') {
            const res = this.world.assignPoliceOfficer(g.x, g.y, 'investigate');
            if (res.ok) {
              window.cyberAudio.playPlace();
            } else {
              window.cyberAudio.playError();
              this.world.addAlert(res.reason || 'Unable to assign detective.', 'warn', { x: g.x, y: g.y });
            }
            this.updateHUD();
            this.updateInspector(tile);
            return;
          }
          // 4. Clicking any sector in Inspect mode offers quick Dispatch (delayed slightly so double-click can fast-travel!)
          this.mapSingleClickTimer = setTimeout(() => {
            this.mapSingleClickTimer = null;
            window.cyberAudio.playClick();
            this.openPoliceDispatchModal(tile);
          }, 220);
          return;
        }

        // Journalist on the 2D Press Pulse Map:
        if (this.world.playerRole === 'journalist') {
          window.cyberAudio.playClick();
          const b = tile.building;
          if (b && b.id === 'news_hq') {
            this.mapSingleClickTimer = setTimeout(() => {
              this.mapSingleClickTimer = null;
              this.streetView.openNewsroomCommandModal('main');
            }, 220);
          }
          return;
        }

        // Business Man on the 2D Real Estate Map: single-clicking any Commercial or Industrial property pops up the Buy/Manage Menu!
        if (this.world.playerRole === 'businessman') {
          window.cyberAudio.playClick();
          const b = tile.building;
          if (b && b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
            this.mapSingleClickTimer = setTimeout(() => {
              this.mapSingleClickTimer = null;
              this.streetView.openBusinessPropertyPopup({
                tile,
                building: b,
                gridX: g.x,
                gridY: g.y,
                slotIndex: g.x + g.y
              });
            }, 220);
          } else if (b && b.isHomeResidence) {
            this.mapSingleClickTimer = setTimeout(() => {
              this.mapSingleClickTimer = null;
              this.streetView.openPortfolioModal();
            }, 220);
          }
          return;
        }

        const draggableTools = ['road', 'avenue', 'highway', 'monorail', 'powerline_above', 'powerline_under', 'water_pipe', 'zone_res', 'zone_comm', 'zone_ind', 'demolish'];
        if (this.activeTool && draggableTools.includes(this.activeTool)) {
          this.isDrawing = true;
          this.dragStartGrid = { x: g.x, y: g.y };
          this.renderer.dragPath = [{ x: g.x, y: g.y }];
        } else if (this.activeTool) {
          this.applyToolAt(g.x, g.y);
        }
      }
    });

    // Double-Click Anywhere on the 2D City Map (ALL 4 Play Modes) -> "Jump to location" fast-travel popup!
    canvas.addEventListener('dblclick', (e) => {
      if (this.mode !== 'map') return;
      if (this.world.playerRole === 'police' && (this.policeClickMode === 'patrol' || this.renderer.policePlotMode)) return;
      if (this.mapSingleClickTimer) {
        clearTimeout(this.mapSingleClickTimer);
        this.mapSingleClickTimer = null;
      }
      const g = (this.renderer.pickTileAtScreen)
        ? this.renderer.pickTileAtScreen(e.clientX, e.clientY)
        : this.renderer.screenToGrid(e.clientX, e.clientY);
      const tile = this.world.getTile(g.x, g.y);
      if (!tile) return;
      this.renderer.selectedTile = { x: g.x, y: g.y };
      this.updateInspector(tile);
      this.showMapJumpPopup(g.x, g.y, e.clientX, e.clientY);
    });

    // Confirm click on "Jump to location" fast-travel popup
    document.getElementById('btn-map-jump-confirm')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = this.pendingJumpTarget;
      this.hideMapJumpPopup();
      if (!target) return;
      window.cyberAudio.playUpgrade();
      this.streetView.syncOutsideTile(target.x, target.y);
      this.setGameMode('street');
    });

    // Clicking anywhere else hides the "Jump to location" popup while letting the click pass through normally!
    document.addEventListener('mousedown', (e) => {
      const popup = document.getElementById('map-jump-popup');
      if (!popup || popup.classList.contains('hidden')) return;
      if (e.target && e.target.closest('#map-jump-popup')) return;
      this.hideMapJumpPopup();
    }, true);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.hideMapJumpPopup();
    });

    window.addEventListener('mousemove', (e) => {
      if (this.mode !== 'map') return;
      if (this.isRotating) {
        const dx = e.clientX - this.rotateStartX;
        this.renderer.setRotation(this.rotateStartAngle + dx * 0.007, this.rotatePivot);
        return;
      }
      if (this.isPanning) {
        const dx = (e.clientX - this.panStart.x) / this.renderer.zoom;
        const dy = (e.clientY - this.panStart.y) / this.renderer.zoom;
        this.renderer.camX = this.camStart.x + dx;
        this.renderer.camY = this.camStart.y + dy;
        return;
      }

      const g = (this.world.playerRole === 'businessman' && this.renderer.pickTileAtScreen) ? this.renderer.pickTileAtScreen(e.clientX, e.clientY) : this.renderer.screenToGrid(e.clientX, e.clientY);
      const hoverPopup = document.getElementById('hover-square-popup');
      const isOverCanvas = e.target === canvas;
      if (this.world.getTile(g.x, g.y)) {
        this.renderer.hoverTile = { x: g.x, y: g.y };
        if (this.world.playerRole === 'police' && this.renderer.policePlotMode) {
          this.updatePoliceBeatHover(g.x, g.y);
        }
        if (hoverPopup && isOverCanvas) {
          const sqStr = this.world.formatSquare(g.x, g.y);
          if (this.world.playerRole === 'police') {
            const ht = this.world.getTile(g.x, g.y);
            const effInfo = this.world.getPoliceDistanceEffectiveness(g.x, g.y);
            const effPct = Math.round(effInfo.effectiveness * 100);
            hoverPopup.textContent = `${sqStr} • ${effPct}% EFF • ${ht ? ht.crime : 0}% CRIME`;
            hoverPopup.style.left = `${Math.min(window.innerWidth - 220, e.clientX + 14)}px`;
          } else {
            hoverPopup.textContent = sqStr;
            hoverPopup.style.left = `${Math.min(window.innerWidth - 80, e.clientX + 14)}px`;
          }
          hoverPopup.style.top = `${Math.max(8, e.clientY - 26)}px`;
          hoverPopup.classList.remove('hidden');
        } else if (hoverPopup && e.target !== this.renderer.minimapCanvas) {
          hoverPopup.classList.add('hidden');
        }
      } else {
        this.renderer.hoverTile = null;
        if (hoverPopup && e.target !== this.renderer.minimapCanvas) {
          hoverPopup.classList.add('hidden');
        }
      }

      if (this.isDrawing && this.dragStartGrid && this.renderer.hoverTile) {
        this.renderer.dragPath = this.computeDragPath(this.dragStartGrid, this.renderer.hoverTile, this.activeTool);
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.mode !== 'map') return;
      if (this.isRotating) {
        this.isRotating = false;
        return;
      }
      if (this.isPanning) {
        this.isPanning = false;
        return;
      }
      if (this.isDrawing) {
        this.isDrawing = false;
        const path = this.renderer.dragPath;
        this.renderer.dragPath = [];
        if (path.length > 0) {
          let placedAny = false;
          let lastError = null;
          let lastErrorPt = null;
          for (const pt of path) {
            const res = this.world.placeTool(pt.x, pt.y, this.activeTool);
            if (res.ok) placedAny = true;
            else {
              lastError = res.reason;
              lastErrorPt = pt;
            }
          }
          if (placedAny) {
            if (this.activeTool === 'demolish') window.cyberAudio.playDemolish();
            else window.cyberAudio.playPlace();
            this.world.checkTier4Rings();
          } else if (lastError) {
            window.cyberAudio.playError();
            const sqTag = lastErrorPt ? ` at ${this.world.formatSquare(lastErrorPt.x, lastErrorPt.y)}` : '';
            this.world.addAlert(`${lastError}${sqTag}`, 'warn', lastErrorPt);
          }
          this.updateHUD();
          if (this.renderer.selectedTile) {
            const st = this.world.getTile(this.renderer.selectedTile.x, this.renderer.selectedTile.y);
            if (st) this.updateInspector(st);
          }
        }
      }
    });

    canvas.addEventListener('wheel', (e) => {
      if (this.mode !== 'map') return;
      e.preventDefault();
      this.hideMapJumpPopup();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.renderer.zoom = Math.max(0.45, Math.min(2.2, this.renderer.zoom * factor));
    }, { passive: false });

    this.renderer.minimapCanvas.addEventListener('mousedown', (e) => {
      const rect = this.renderer.minimapCanvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const gx = Math.floor((mx / rect.width) * this.world.size);
      const gy = Math.floor((my / rect.height) * this.world.size);
      this.renderer.centerCameraOn(gx, gy);
    });

    this.renderer.minimapCanvas.addEventListener('mousemove', (e) => {
      const hoverPopup = document.getElementById('hover-square-popup');
      if (!hoverPopup) return;
      const rect = this.renderer.minimapCanvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const gx = Math.max(0, Math.min(this.world.size - 1, Math.floor((mx / rect.width) * this.world.size)));
      const gy = Math.max(0, Math.min(this.world.size - 1, Math.floor((my / rect.height) * this.world.size)));
      hoverPopup.textContent = this.world.formatSquare(gx, gy);
      hoverPopup.style.left = `${Math.max(8, e.clientX - 68)}px`;
      hoverPopup.style.top = `${Math.max(8, e.clientY - 26)}px`;
      hoverPopup.classList.remove('hidden');
    });

    this.renderer.minimapCanvas.addEventListener('mouseleave', () => {
      const hoverPopup = document.getElementById('hover-square-popup');
      if (hoverPopup) hoverPopup.classList.add('hidden');
    });
  }

  computeDragPath(start, end, toolId) {
    const points = [];
    const isZone = toolId && toolId.startsWith('zone_');

    if (isZone) {
      const minX = Math.min(start.x, end.x);
      const maxX = Math.max(start.x, end.x);
      const minY = Math.min(start.y, end.y);
      const maxY = Math.max(start.y, end.y);
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (this.world.getTile(x, y)) points.push({ x, y });
        }
      }
    } else {
      const dx = end.x >= start.x ? 1 : -1;
      for (let x = start.x; x !== end.x + dx; x += dx) {
        if (this.world.getTile(x, start.y)) points.push({ x, y: start.y });
      }
      const dy = end.y >= start.y ? 1 : -1;
      for (let y = start.y + dy; y !== end.y + dy; y += dy) {
        if (this.world.getTile(end.x, y)) points.push({ x: end.x, y });
      }
    }
    return points;
  }

  applyToolAt(x, y) {
    const res = this.world.placeTool(x, y, this.activeTool);
    if (res.ok) {
      if (this.activeTool === 'demolish') window.cyberAudio.playDemolish();
      else window.cyberAudio.playPlace();
      this.world.checkTier4Rings();
    } else {
      window.cyberAudio.playError();
      this.world.addAlert(`${res.reason} at ${this.world.formatSquare(x, y)}`, 'warn', { x, y });
    }
    this.updateHUD();
    const tile = this.world.getTile(x, y);
    if (tile) this.updateInspector(tile);
  }

  // ==================== HUD & INSPECTOR REFRESH ====================
  updateHUD() {
    document.getElementById('hud-city-name').value = this.world.cityName;
    document.getElementById('hud-pop').textContent = this.world.population.toLocaleString();
    document.getElementById('hud-date').textContent =
      `${this.world.year}.${String(this.world.month).padStart(2, '0')}.${String(this.world.day).padStart(2, '0')}`;
    document.getElementById('hud-money').textContent = `$${this.world.money.toLocaleString()}`;

    const trendEl = document.getElementById('hud-trend');
    const net = this.world.stats.netTrend;
    trendEl.textContent = `${net >= 0 ? '▲ +' : '▼ '}$${net.toLocaleString()}/mo`;
    trendEl.className = `budget-trend ${net >= 0 ? 'pos' : 'neg'}`;

    const pGen = this.world.stats.powerGenerated;
    const pUse = this.world.stats.powerConsumed;
    const pEl = this.getElementById ? document.getElementById('hud-power') : document.querySelector('#hud-power');
    if (pEl) {
      pEl.textContent = `${pUse} / ${pGen} MW`;
      pEl.style.color = pUse > pGen ? '#f87171' : '#facc15';
    }

    const wEl = document.getElementById('hud-water');
    if (wEl) {
      const wCov = this.world.stats.waterCoverage ?? 100;
      wEl.textContent = `${wCov}% 💧`;
      wEl.style.color = wCov < 70 ? '#f87171' : '#38bdf8';
    }

    const moraleWrap = document.getElementById('mayor-top-hud-morale');
    const moraleLbl = document.getElementById('hud-morale-label');
    const moraleVal = document.getElementById('hud-morale');
    if (this.world.playerRole === 'police') {
      if (moraleWrap) moraleWrap.classList.remove('hidden');
      const crimePct = this.world.stats?.avgCrime ?? 0;
      if (moraleLbl) moraleLbl.textContent = 'CITY CRIME';
      if (moraleVal) {
        moraleVal.textContent = `${crimePct}%`;
        moraleVal.style.color = crimePct <= 15 ? '#4ade80' : (crimePct <= 35 ? '#fbbf24' : '#f43f5e');
      }
    } else if (this.world.playerRole === 'businessman' || this.world.playerRole === 'journalist') {
      if (moraleWrap) moraleWrap.classList.add('hidden');
    } else {
      if (moraleWrap) moraleWrap.classList.remove('hidden');
      if (moraleLbl) moraleLbl.textContent = 'MORALE';
      if (moraleVal) {
        moraleVal.textContent = `${this.world.stats.avgMorale}%`;
        moraleVal.style.color = '#e879f9';
      }
    }

    this.updateDemandBar('rci-res', this.world.demand.res);
    this.updateDemandBar('rci-comm', this.world.demand.comm);
    this.updateDemandBar('rci-ind', this.world.demand.ind);

    document.getElementById('stat-tax-income').textContent = `+$${this.world.stats.taxIncome}`;
    const statCorpTax = document.getElementById('stat-corp-tax');
    if (statCorpTax) statCorpTax.textContent = `+$${(this.world.stats.corpTaxIncome || 0).toLocaleString()}`;
    document.getElementById('stat-upkeep').textContent = `-$${this.world.stats.upkeepCost}`;

    const taxSliderEl = document.getElementById('tax-slider');
    const taxValEl = document.getElementById('tax-rate-val');
    if (taxSliderEl) taxSliderEl.value = this.world.taxRate;
    if (taxValEl) taxValEl.textContent = `${this.world.taxRate}%`;

    const corpTaxSlider = document.getElementById('corp-tax-slider');
    const corpTaxVal = document.getElementById('corp-tax-rate-val');
    if (corpTaxSlider) corpTaxSlider.value = this.world.corpTaxRate ?? 5;
    if (corpTaxVal) corpTaxVal.textContent = `${this.world.corpTaxRate ?? 5}%`;

    const bizSubSlider = document.getElementById('business-subsidy-slider');
    const bizSubVal = document.getElementById('business-subsidy-val');
    if (bizSubSlider) bizSubSlider.value = this.world.businessSubsidy || 0;
    if (bizSubVal) bizSubVal.textContent = `${this.world.businessSubsidy || 0}%`;

    // Update Business Man Ownership Map Summary Card & Top HUD Bar if playing as Business Man
    const bs = this.world.businessStats;
    const bmHudName = document.getElementById('bm-hud-name');
    const bmHudMoney = document.getElementById('bm-hud-money');
    const bmHudTotalInc = document.getElementById('bm-hud-total-inc');
    const bmHudLoanPmt = document.getElementById('bm-hud-loan-pmt');
    const bmHudNetFlow = document.getElementById('bm-hud-net-flow');
    const bmHudNetWorth = document.getElementById('bm-hud-networth');
    const netFlow = bs.netMonthlyCashFlow ?? ((bs.monthlyIncome || 0) - (bs.monthlyLoanPayments || 0));
    if (bmHudName) bmHudName.textContent = (this.world.businessmanName || 'Vance').toUpperCase();
    if (bmHudMoney) bmHudMoney.textContent = `$${this.world.businessMoney.toLocaleString()}`;
    if (bmHudTotalInc) bmHudTotalInc.textContent = `+$${(bs.monthlyIncome || 0).toLocaleString()}/mo`;
    if (bmHudLoanPmt) bmHudLoanPmt.textContent = `-$${(bs.monthlyLoanPayments || 0).toLocaleString()}/mo`;
    if (bmHudNetFlow) {
      bmHudNetFlow.textContent = `${netFlow >= 0 ? '+' : ''}$${netFlow.toLocaleString()}/mo`;
      bmHudNetFlow.style.color = netFlow >= 0 ? '#4ade80' : '#f43f5e';
    }
    if (bmHudNetWorth) bmHudNetWorth.textContent = `$${(bs.netWorth || this.world.businessMoney).toLocaleString()}`;

    const bmCashEl = document.getElementById('bm-map-cash');
    const bmCommIncEl = document.getElementById('bm-map-comm-income');
    const bmIndIncEl = document.getElementById('bm-map-ind-income');
    const bmIncEl = document.getElementById('bm-map-income');
    const bmLoanPmtEl = document.getElementById('bm-map-loan-pmt');
    const bmNetFlowEl = document.getElementById('bm-map-net-flow');
    const bmDebtEl = document.getElementById('bm-map-debt');
    const bmCreditEl = document.getElementById('bm-map-credit');
    const bmOwnedEl = document.getElementById('bm-map-owned');
    const bmMayorEl = document.getElementById('bm-map-mayor-type');
    const bmCorpTaxRateEl = document.getElementById('bm-map-corp-tax-rate');
    const bmCorpTaxPaidEl = document.getElementById('bm-map-corp-tax-paid');
    const bmBizSubEl = document.getElementById('bm-map-biz-sub');
    const bmMapOwnedListEl = document.getElementById('bm-map-owned-list');

    if (bmCashEl) bmCashEl.textContent = `$${this.world.businessMoney.toLocaleString()}`;
    if (bmCommIncEl) bmCommIncEl.textContent = `+$${(bs.commIncome || 0).toLocaleString()}/mo`;
    if (bmIndIncEl) bmIndIncEl.textContent = `+$${(bs.indIncome || 0).toLocaleString()}/mo`;
    if (bmIncEl) bmIncEl.textContent = `+$${(bs.monthlyIncome || 0).toLocaleString()}/mo`;
    if (bmLoanPmtEl) bmLoanPmtEl.textContent = `-$${(bs.monthlyLoanPayments || 0).toLocaleString()}/mo`;
    if (bmCorpTaxRateEl) bmCorpTaxRateEl.textContent = `${this.world.corpTaxRate ?? 5}%`;
    if (bmCorpTaxPaidEl) bmCorpTaxPaidEl.textContent = `-$${(bs.monthlyCorpTax || 0).toLocaleString()}/mo`;
    if (bmNetFlowEl) {
      bmNetFlowEl.textContent = `${netFlow >= 0 ? '+' : ''}$${netFlow.toLocaleString()}/mo`;
      bmNetFlowEl.style.color = netFlow >= 0 ? '#4ade80' : '#f43f5e';
    }
    if (bmDebtEl) bmDebtEl.textContent = `$${(bs.totalDebt || 0).toLocaleString()}`;
    if (bmCreditEl) bmCreditEl.textContent = `$${Math.round((bs.availableCredit || 0) / 1000).toLocaleString()}K`;
    if (bmOwnedEl) {
      bmOwnedEl.textContent = `${bs.ownedCount} (${bs.commOwned || 0} Comm / ${bs.indOwned || 0} Ind)`;
    }
    if (bmMayorEl) {
      bmMayorEl.textContent = `${this.world.mayorName} (${(this.world.aiMayorAlignment === 'corrupt' ? 'CORRUPT' : 'MORAL')})`;
      bmMayorEl.style.color = this.world.aiMayorAlignment === 'corrupt' ? '#c084fc' : '#4ade80';
    }
    if (bmBizSubEl) bmBizSubEl.textContent = `${this.world.businessSubsidy || 0}%`;


    if (bmMapOwnedListEl) {
      const list = bs.ownedList || bs.properties || [];
      if (list.length === 0) {
        bmMapOwnedListEl.innerHTML = `<div style="font-size:10px;color:#94a3b8;padding:4px;">Click any Commercial or Industrial building on this map to buy & manage it!</div>`;
      } else {
        bmMapOwnedListEl.innerHTML = list.map(p => {
          const isGood = p.mode === 'good' || p.ethics === 'good';
          const badgeCol = isGood ? '#4ade80' : '#c084fc';
          const zoneBadge = p.zoneType === 'comm' ? 'COMM' : 'IND';
          const sq = this.world.formatSquare(p.x, p.y);
          return `<div class="bm-map-owned-row" data-gx="${p.x}" data-gy="${p.y}" style="display:flex;justify-content:space-between;align-items:center;padding:4px 6px;border-bottom:1px solid rgba(148,163,184,0.12);font-size:10px;cursor:pointer;" title="Click to focus on map">
            <div>
              <strong style="color:#f8fafc;">${p.name}</strong>
              <span style="color:#94a3b8;margin-left:4px;">[${zoneBadge} L${p.scale || p.level} • ${sq}]</span>
            </div>
            <div style="text-align:right;">
              <span style="color:${badgeCol};font-weight:700;margin-right:6px;">${isGood ? 'GOOD' : 'CORRUPT'}</span>
              <strong style="color:#4ade80;">+$${p.income.toLocaleString()}/mo</strong>
            </div>
          </div>`;
        }).join('');
        bmMapOwnedListEl.querySelectorAll('.bm-map-owned-row').forEach(row => {
          row.addEventListener('click', () => {
            const gx = Number(row.getAttribute('data-gx'));
            const gy = Number(row.getAttribute('data-gy'));
            window.cyberAudio.playClick();
            this.renderer.centerCameraOn(gx, gy);
            this.renderer.selectedTile = { x: gx, y: gy };
            const t = this.world.getTile(gx, gy);
            if (t) this.updateInspector(t);
          });
        });
      }
    }

    if (this.world.playerRole === 'police') {
      this.updatePoliceHUD();
    } else if (this.world.playerRole === 'journalist') {
      this.updateJournalistHUD();
    }

    this.drawMiniGraph();

    const alertBox = document.getElementById('alert-ticker');
    if (alertBox && this.world.alerts.length > 0) {
      const recent = this.world.alerts.slice(0, 4);
      alertBox.innerHTML = recent.map((al, idx) => {
        const hasCoords = Boolean(al.coords && typeof al.coords.x === 'number');
        return `<div class="alert-feed-item ${hasCoords ? 'clickable' : ''}" data-alert-idx="${idx}" title="${hasCoords ? `Click to jump to ${al.coords.label}` : ''}">
          <span class="alert-tag ${al.type}">[${al.date}]</span> ${al.text}
        </div>`;
      }).join('');
      alertBox.querySelectorAll('.alert-feed-item.clickable').forEach(el => {
        el.addEventListener('click', () => {
          const idx = Number(el.getAttribute('data-alert-idx'));
          const al = this.world.alerts[idx];
          if (al && al.coords) {
            window.cyberAudio.playClick();
            this.renderer.centerCameraOn(al.coords.x, al.coords.y);
            this.renderer.selectedTile = { x: al.coords.x, y: al.coords.y };
            const t = this.world.getTile(al.coords.x, al.coords.y);
            if (t) this.updateInspector(t);
          }
        });
      });
    }

    if (this.streetView) {
      this.streetView.updateStreetHUD();
    }
  }

  updateDemandBar(id, val) {
    const bar = document.getElementById(id);
    if (!bar) return;
    const pct = Math.max(5, Math.min(100, Math.round((val + 100) * 0.5)));
    bar.style.height = `${pct}%`;
  }

  showMapJumpPopup(gx, gy, clientX, clientY) {
    const popup = document.getElementById('map-jump-popup');
    if (!popup) return;
    this.pendingJumpTarget = { x: gx, y: gy };
    popup.classList.remove('hidden');
    const pw = popup.offsetWidth || 155;
    const ph = popup.offsetHeight || 38;
    const left = Math.max(10, Math.min(window.innerWidth - pw - 10, clientX + 12));
    const top = Math.max(10, Math.min(window.innerHeight - ph - 10, clientY - ph * 0.5));
    popup.style.left = `${Math.round(left)}px`;
    popup.style.top = `${Math.round(top)}px`;
    window.cyberAudio.playClick();
  }

  hideMapJumpPopup() {
    const popup = document.getElementById('map-jump-popup');
    if (popup) popup.classList.add('hidden');
    this.pendingJumpTarget = null;
  }

  updateJournalistHUD() {
    if (this.world.playerRole !== 'journalist') return;
    if (typeof this.world.ensureJournalistActiveStories === 'function') {
      this.world.ensureJournalistActiveStories();
    }
    const cfg = CONFIG.JOURNALIST || {};
    const net = this.world.getJournalistNetworkDef();
    const trust = this.world.journalistTrust || 0;
    const cash = this.world.journalistMoney || 0;
    const readyStories = this.world.journalistReadyStories || [];
    const readyCount = readyStories.length;

    const mogulTrustReq = cfg.mogulTrust ?? 30000;
    const mogulCashReq = cfg.mogulCash ?? 1500000;
    const mogulPct = Math.min(100, Math.max(
      Math.round((trust / mogulTrustReq) * 100),
      Math.round((cash / mogulCashReq) * 100)
    ));
    const isMogul = this.world.isMediaMogulUnlocked();

    const setTxt = (id, txt, col) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = txt;
      if (col) el.style.color = col;
    };

    setTxt('jour-hud-name', (this.world.journalistName || 'Sloane').toUpperCase());
    setTxt('jour-hud-trust', `★ ${trust.toLocaleString()}`);
    setTxt('jour-hud-cash', `$${cash.toLocaleString()}`);
    setTxt('jour-hud-network', `T${net.tier} (${net.trustMult.toFixed(1)}×)`);
    setTxt('jour-hud-ready', `${readyCount} READY`, readyCount > 0 ? '#fde047' : '#94a3b8');

    const hudNewsBtn = document.getElementById('btn-jour-hud-newsroom');
    if (hudNewsBtn) {
      hudNewsBtn.textContent = `📰 NEWSROOM (${readyCount})`;
      hudNewsBtn.className = `cyber-btn small ${readyCount > 0 ? 'accent' : 'primary'}`;
    }

    setTxt('jour-map-tier-label', `TIER ${net.tier}`);
    setTxt('jour-map-trust', `★ ${trust.toLocaleString()}`);
    setTxt('jour-map-cash', `$${cash.toLocaleString()}`);
    setTxt('jour-map-mogul', isMogul ? '👑 UNLOCKED' : `${mogulPct}%`, isMogul ? '#4ade80' : '#fde047');

    // Qualitative direction-of-travel momentum ONLY (never reveals exact % or cap!)
    const mTrend = this.world.getJournalistImpactTrend('mayor');
    const bTrend = this.world.getJournalistImpactTrend('businessman');
    const cTrend = this.world.getJournalistImpactTrend('crime');
    setTxt('jour-trend-mayor', mTrend.label, mTrend.color);
    setTxt('jour-trend-biz', bTrend.label, bTrend.color);
    setTxt('jour-trend-crime', cTrend.label, cTrend.color);

    const mapNewsBtn = document.getElementById('btn-jour-map-open-newsroom');
    if (mapNewsBtn) {
      mapNewsBtn.textContent = `📰 NEWSROOM PUBLISHING DESK (${readyCount} READY)`;
    }
  }

  updateInspector(tile) {
    const box = document.getElementById('tile-inspector-content');
    if (!tile) return;

    const isBM = this.world.playerRole === 'businessman';
    const isPolice = this.world.playerRole === 'police';
    const isJournalist = this.world.playerRole === 'journalist';
    const sqCoord = this.world.formatSquare(tile.x, tile.y);

    // ==================== JOURNALIST PRESS BEAT & HOTSPOT TELEMETRY ====================
    if (isJournalist) {
      const b = tile.building;
      const isRoad = this.world.isRoadSurface(tile);
      let title = `SECTOR ${sqCoord} // ${tile.terrain.toUpperCase()}`;
      if (b) {
        title = `${this.world.getBuildingDisplayLabel(tile)} ${sqCoord}`;
      }

      const match = this.world.findActiveHotspotMatch ? this.world.findActiveHotspotMatch(tile) : null;
      let html = `<div class="insp-row"><span>Map Square:</span> <strong style="color:#00f5d4">${sqCoord}</strong></div>`;

      if (match && match.story && match.hotspot) {
        const st = match.story;
        const hs = match.hotspot;
        const stageLbl = this.world.getJournalistStageLabel ? this.world.getJournalistStageLabel(st.step || 1) : `CLUE ${st.step || 1}`;
        const found = st.stepCollectedCount || 0;
        const needed = st.stepTargetCount || (st.currentHotspots?.length || 1);
        html += `
          <div style="margin:6px 0;padding:7px 8px;background:rgba(15,28,54,0.94);border:1.5px solid ${st.color || '#fde047'};border-radius:6px;">
            <div style="font-size:11px;font-weight:800;color:${st.color || '#fde047'};">${st.icon} ${stageLbl} (${found}/${needed} FOUND) • ${(hs.itemLabel || 'LEAD').toUpperCase()}</div>
            <div style="font-size:10.5px;font-weight:700;color:#fff;margin-top:2px;">${st.title} (${st.beatLabel})</div>
            <div style="font-size:9.5px;color:#cbd5e1;margin-top:3px;line-height:1.35;">${hs.cluePrompt}</div>
            <div style="font-size:9px;color:#7dd3fc;margin-top:4px;">Double-click to jump here &amp; press <strong>[E]</strong> to log this clue. Rewards unlock when you publish the finished story!</div>
          </div>
        `;
      }

      html += `
        <div class="insp-row"><span>Local Crime:</span> <strong style="color:${tile.crime >= 40 ? '#f43f5e' : '#38bdf8'};">${tile.crime}%</strong></div>
        <div class="insp-row"><span>Air Pollution:</span> <strong>${tile.pollution}%</strong></div>
        <div class="insp-row"><span>Citizen Morale:</span> <strong>${tile.morale}%</strong></div>
      `;

      if (b && b.id === 'news_hq') {
        const readyCount = (this.world.journalistReadyStories || []).length;
        html += `
          <button id="btn-insp-jour-newsroom" class="cyber-btn small accent" style="width:100%;margin-top:7px;">📰 OPEN NEWSROOM (${readyCount} READY)</button>
        `;
      }

      html += `<div style="font-size:9.5px;color:#7dd3fc;margin-top:6px;">Tip: <strong>Double-click</strong> any spot on the map to Jump to location.</div>`;

      box.innerHTML = `<div class="insp-title">${title}</div>${html}`;
      document.getElementById('btn-insp-jour-newsroom')?.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.streetView.openNewsroomCommandModal('main');
      });
      return;
    }

    // ==================== POLICE CHIEF CRIME & PATROL TELEMETRY ====================
    if (isPolice) {
      let title = `SECTOR ${sqCoord} // ${tile.terrain.toUpperCase()}`;
      if (tile.building) {
        const b = tile.building;
        const def = CONFIG.TOOLS[b.id];
        if (b.category === 'zones') {
          const zLvl = CONFIG.ZONE_LEVELS[b.zoneType]?.[b.level];
          title = zLvl ? `${zLvl.name} ${sqCoord}` : `${def ? def.name : b.id} ${sqCoord}`;
        } else {
          title = `${def ? def.name : b.id} ${sqCoord}`;
        }
      }

      const effInfo = this.world.getPoliceDistanceEffectiveness(tile.x, tile.y);
      const effPct = Math.round(effInfo.effectiveness * 100);
      const effColor = effPct >= 80 ? '#4ade80' : (effPct >= 55 ? '#facc15' : '#f43f5e');
      const patrolInfo = (this.world.policeTilePatrol || {})[`${tile.x},${tile.y}`];
      const hasPatrol = Boolean(patrolInfo && patrolInfo.daysLeft > 0);
      const patrolRedPct = hasPatrol ? Math.round((CONFIG.POLICE_CHIEF?.patrolCrimeReduction ?? 0.85) * (patrolInfo.effectiveness || 1) * 100) : 0;

      const activeCrackdowns = (this.world.policeSuppressionZones || []).filter(
        z => (z.daysRemaining || 0) > 0 && Math.hypot(tile.x - z.x, tile.y - z.y) <= (z.radius || 10)
      );
      const unitsHere = (this.world.policeAssignments || []).filter(a => a.x === tile.x && a.y === tile.y);
      const staff = this.world.getPoliceStaffSummary();
      const crimeCol = tile.crime >= 50 ? '#f43f5e' : (tile.crime >= 25 ? '#fbbf24' : '#4ade80');

      let html = `
        <div class="insp-row"><span>Map Square:</span> <strong style="color:#00f5d4">${sqCoord}</strong></div>
        <div class="insp-row"><span>Live Crime Rate:</span> <strong style="color:${crimeCol};font-size:13px;">${tile.crime}%</strong></div>
        <div class="insp-row"><span>Station Distance:</span> <strong>${effInfo.dist >= 90 ? 'No Station' : `${effInfo.dist} sq`}</strong></div>
        <div class="insp-row"><span>Officer Effectiveness:</span> <strong style="color:${effColor};">${effPct}%</strong></div>
        <div class="insp-row"><span>Patrol Coverage:</span> <strong style="color:${hasPatrol ? '#38bdf8' : '#f87171'};">${hasPatrol ? `ACTIVE (${patrolInfo.daysLeft}d left • -${patrolRedPct}%)` : 'UNPATROLLED'}</strong></div>
        <div class="insp-row"><span>2-Yr Crackdowns Here:</span> <strong style="color:${activeCrackdowns.length > 0 ? '#4ade80' : '#94a3b8'};">${activeCrackdowns.length > 0 ? `${activeCrackdowns.length} Active (-20% each)` : 'None'}</strong></div>
      `;

      if (tile.building && tile.building.exposedCorruptByPolice) {
        html += `<div class="insp-row"><span>Intel Flag:</span> <strong style="color:#c084fc;">⚠ EXPOSED CORRUPT BUSINESS</strong></div>`;
      }

      if (unitsHere.length > 0) {
        html += `<div style="margin-top:6px;padding:6px;background:rgba(15,23,42,0.85);border:1px solid #38bdf8;border-radius:4px;">`;
        unitsHere.forEach(u => {
          const uLabel = u.type === 'investigate'
            ? `🔍 Detective x${u.officers} (${Math.round(u.progress || 0)}%)`
            : `🛡 Patrol x${u.officers}`;
          html += `<div class="insp-row"><span>Stationed Unit:</span> <strong style="color:${u.type === 'investigate' ? '#f59e0b' : '#38bdf8'};">${uLabel}</strong></div>`;
        });
        html += `</div>`;
      }

      html += `
        <div style="display:flex;gap:6px;margin-top:8px;">
          <button id="btn-insp-police-patrol" class="cyber-btn small primary ${staff.availableStaff < 1 ? 'unaffordable' : ''}" style="flex:1;">🛣 PLOT BEAT</button>
          <button id="btn-insp-police-inv" class="cyber-btn small accent ${staff.availableStaff < 1 ? 'unaffordable' : ''}" style="flex:1;">🔍 DETECTIVE</button>
        </div>
        <div style="display:flex;gap:6px;margin-top:5px;">
          ${unitsHere.length > 0 ? `<button id="btn-insp-police-recall" class="cyber-btn small danger" style="flex:1;">↩ RECALL HERE</button>` : ''}
          <button id="btn-insp-police-walk" class="cyber-btn small" style="flex:1;">🚶 WALK HERE</button>
        </div>
      `;

      box.innerHTML = `<div class="insp-title">${title}</div>${html}`;

      document.getElementById('btn-insp-police-patrol')?.addEventListener('click', () => {
        if (window.cyberAudio) window.cyberAudio.playClick();
        const st = this.world.getPoliceStationAtTile(tile.x, tile.y);
        this.startPoliceBeatPlotting(st || null);
      });
      document.getElementById('btn-insp-police-inv')?.addEventListener('click', () => {
        const res = this.world.assignPoliceOfficer(tile.x, tile.y, 'investigate');
        if (res.ok) window.cyberAudio.playPlace();
        else { window.cyberAudio.playError(); this.world.addAlert(res.reason || 'No officers available.', 'warn'); }
        this.updateHUD();
        this.updateInspector(tile);
      });
      document.getElementById('btn-insp-police-recall')?.addEventListener('click', () => {
        if (this.world.recallPoliceAtTile(tile.x, tile.y).ok) {
          window.cyberAudio.playClick();
          this.updateHUD();
          this.updateInspector(tile);
        }
      });
      document.getElementById('btn-insp-police-walk')?.addEventListener('click', () => {
        window.cyberAudio.playUpgrade();
        this.streetView.syncOutsideTile(tile.x, tile.y);
        this.setGameMode('street');
      });
      return;
    }

    // ==================== BUSINESS MAN PROPERTY & MARKET TELEMETRY ====================
    if (isBM) {
      let title = `SECTOR ${sqCoord} // ${tile.terrain.toUpperCase()}`;
      let html = `<div class="insp-row"><span>Map Square:</span> <strong style="color:#00f5d4">${sqCoord}</strong></div>`;

      if (tile.building) {
        const b = tile.building;
        const def = CONFIG.TOOLS[b.id];

        if (b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
          const zLvl = CONFIG.ZONE_LEVELS[b.zoneType][b.level];
          const info = this.world.getBusinessPropertyInfo(tile);
          const isComm = b.zoneType === 'comm';
          title = zLvl ? zLvl.name : def.name;

          html += `
            <div class="insp-row"><span>Sector Type:</span> <strong style="color:${isComm ? '#38bdf8' : '#fbbf24'}">${isComm ? 'COMMERCIAL' : 'INDUSTRIAL'} (Scale L${info.scale}/4)</strong></div>
            <div class="insp-row"><span>Active Subsidy:</span> <strong style="color:#4ade80">+${info.subsidyPct}% (Mayor ${this.world.mayorName})</strong></div>
            <div class="insp-row"><span>Local Morale:</span> <strong style="color:${tile.morale >= 75 ? '#4ade80' : '#fbbf24'}">${tile.morale}%</strong></div>
          `;

          const availCredit = this.world.businessStats?.availableCredit ?? Infinity;
          const canAffordLoan = this.world.businessMoney >= info.downPayment && info.loanPrincipal <= availCredit;
          const canAffordCash = this.world.businessMoney >= info.buyCost;
          const canAffordUpgrade = this.world.businessMoney >= info.upgradeDownPayment && info.upgradeLoanPrincipal <= availCredit;
          const canAffordPayoff = this.world.businessMoney >= info.loanBalance;

          if (!info.owned) {
            const netGoodLoan = info.goodIncome - info.estMonthlyLoanPayment;
            const netCorruptLoan = info.corruptIncome - info.estMonthlyLoanPayment;
            html += `
              <div style="margin-top:8px;padding:8px;background:rgba(15,23,42,0.88);border:1px solid #fbbf24;border-radius:4px;">
                <div class="insp-row"><span>Market Value (10x Yr):</span> <strong style="color:#fde047;">$${info.buyCost.toLocaleString()}</strong></div>
                <div class="insp-row"><span>20% Down Payment:</span> <strong style="color:#38bdf8;font-size:12px;">$${info.downPayment.toLocaleString()}</strong></div>
                <div class="insp-row"><span>Mortgage (80% Loan):</span> <strong style="color:#f87171;">-$${info.estMonthlyLoanPayment.toLocaleString()}/mo</strong></div>
                <div class="insp-row"><span>Good Gross / Net:</span> <strong style="color:#4ade80;">+$${info.goodIncome.toLocaleString()} (${netGoodLoan >= 0 ? '+' : ''}$${netGoodLoan.toLocaleString()}/mo)</strong></div>
                <div class="insp-row"><span>Corrupt Gross / Net:</span> <strong style="color:#c084fc;">+$${info.corruptIncome.toLocaleString()} (+$${netCorruptLoan.toLocaleString()}/mo)</strong></div>
                <div style="font-size:9.5px;color:#94a3b8;margin-top:6px;">Buy with 20% Down or Full Cash:</div>
                <div style="display:flex;gap:6px;margin-top:4px;">
                  <button id="btn-map-buy-good" class="cyber-btn small primary ${!canAffordLoan ? 'unaffordable' : ''}" style="flex:1;">🟢 MORAL ($${info.downPayment.toLocaleString()})</button>
                  <button id="btn-map-buy-corrupt" class="cyber-btn small corrupt-purple ${!canAffordLoan ? 'unaffordable' : ''}" style="flex:1;">🟣 CORRUPT ($${info.downPayment.toLocaleString()})</button>
                </div>
                <div style="display:flex;gap:6px;margin-top:5px;">
                  <button id="btn-map-cash-good" class="cyber-btn small primary ${!canAffordCash ? 'unaffordable' : ''}" style="flex:1;">💵 GOOD ($${info.buyCost.toLocaleString()})</button>
                  <button id="btn-map-cash-corrupt" class="cyber-btn small corrupt-purple ${!canAffordCash ? 'unaffordable' : ''}" style="flex:1;">💵 CORRUPT ($${info.buyCost.toLocaleString()})</button>
                </div>
              </div>
            `;
          } else {
            const isGood = info.ethics === 'good';
            const netNow = info.netCurrentIncome;
            html += `
              <div style="margin-top:8px;padding:8px;background:rgba(15,23,42,0.88);border:1px solid ${isGood ? '#4ade80' : '#a855f7'};border-radius:4px;">
                <div class="insp-row"><span>Status:</span> <strong style="color:${isGood ? '#4ade80' : '#c084fc'}">★ OWNED (${isGood ? 'GOOD' : 'CORRUPT 2X'})</strong></div>
                <div class="insp-row"><span>Gross Revenue:</span> <strong style="color:#38bdf8;">+$${info.currentIncome.toLocaleString()}/mo</strong></div>
                ${info.loanBalance > 0
                  ? `<div class="insp-row"><span>Loan Balance:</span> <strong style="color:#f87171;">$${info.loanBalance.toLocaleString()} (-$${info.loanMonthlyPayment.toLocaleString()}/mo)</strong></div>`
                  : `<div class="insp-row"><span>Mortgage Status:</span> <strong style="color:#4ade80;">DEBT-FREE ✓</strong></div>`
                }
                <div class="insp-row"><span>Net Cash Flow:</span> <strong style="color:${netNow >= 0 ? '#4ade80' : '#f87171'};font-size:12px;">${netNow >= 0 ? '+' : ''}$${netNow.toLocaleString()}/mo</strong></div>
                <div style="display:flex;gap:6px;margin-top:8px;">
                  <button id="btn-map-set-good" class="cyber-btn small ${isGood ? 'primary' : ''}" style="flex:1;">🟢 GOOD</button>
                  <button id="btn-map-set-corrupt" class="cyber-btn small ${!isGood ? 'corrupt-purple' : ''}" style="flex:1;">🟣 CORRUPT</button>
                </div>
                ${info.canUpgrade
                  ? `<button id="btn-map-upgrade-biz" class="cyber-btn small accent ${!canAffordUpgrade ? 'unaffordable' : ''}" style="width:100%;margin-top:6px;">
                      ⬆ UPGRADE L${info.scale + 1} ($${info.upgradeDownPayment.toLocaleString()})
                    </button>`
                  : `<div style="text-align:center;color:#fde047;font-size:10px;font-weight:700;margin-top:6px;">★ MAXIMUM SCALE L4</div>`
                }
                ${info.loanBalance > 0
                  ? `<button id="btn-map-payoff-loan" class="cyber-btn small ${!canAffordPayoff ? 'unaffordable' : ''}" style="width:100%;margin-top:5px;">
                      💰 PAY OFF LOAN ($${info.loanBalance.toLocaleString()})
                    </button>`
                  : ''
                }
              </div>
            `;
          }

          html += `
            <div style="display:flex;gap:6px;margin-top:8px;">
              <button id="btn-map-quick-popup" class="cyber-btn small" style="flex:1;">⚡ DEAL POPUP</button>
              <button id="btn-insp-walk-here" class="cyber-btn small" style="flex:1;">🚶 STREET VIEW</button>
            </div>
          `;
        } else if (b.isHomeResidence) {
          title = `${(this.world.businessmanName || 'VANCE').toUpperCase()}'S RESIDENCE HQ`;
          html += `
            <div class="insp-row"><span>Property:</span> <strong style="color:#facc15">🏠 PRIVATE RESIDENCE HQ</strong></div>
            <div class="insp-row"><span>Owned Businesses:</span> <strong>${this.world.businessStats.ownedCount}</strong></div>
            <div class="insp-row"><span>Total Monthly Income:</span> <strong style="color:#4ade80">+$${this.world.businessStats.monthlyIncome.toLocaleString()}/mo</strong></div>
            <button id="btn-map-open-hq" class="cyber-btn small primary" style="width:100%;margin-top:8px;">💼 OPEN PORTFOLIO LEDGER</button>
            <button id="btn-insp-walk-here" class="cyber-btn small" style="width:100%;margin-top:6px;">🚶 STEP OUTSIDE HQ</button>
          `;
        } else if (b.category === 'zones' && b.zoneType === 'res') {
          const zLvl = CONFIG.ZONE_LEVELS.res[b.level];
          title = zLvl ? zLvl.name : def.name;
          html += `
            <div class="insp-row"><span>District:</span> <strong style="color:#6ee7b7">RESIDENTIAL (L${Math.max(1, b.level)})</strong></div>
            <div class="insp-row"><span>Local Customers:</span> <strong>${b.pop} Residents</strong></div>
            <div class="insp-row"><span>Neighborhood Morale:</span> <strong>${tile.morale}%</strong></div>
            <div style="font-size:10px;color:#94a3b8;margin-top:6px;">Residential zones cannot be purchased, but higher nearby population & morale boost your Commercial demand.</div>
            <button id="btn-insp-walk-here" class="cyber-btn small" style="width:100%;margin-top:8px;">🚶 WALK TO THIS BUILDING</button>
          `;
        } else {
          title = def ? def.name : b.id;
          const isRoadTile = this.world.isRoadSurface(tile);
          html += `
            <div class="insp-row"><span>Facility:</span> <strong>${title}</strong></div>
            <div class="insp-row"><span>Local Morale:</span> <strong>${tile.morale}%</strong></div>
            <div class="insp-row"><span>Air Pollution:</span> <strong>${tile.pollution}%</strong></div>
            <button id="btn-insp-walk-here" class="cyber-btn small" style="width:100%;margin-top:8px;">${isRoadTile ? '🚶 WALK ON THIS STREET' : '🚶 WALK TO THIS BUILDING'}</button>
          `;
        }
      } else {
        html += `
          <div class="insp-row"><span>Status:</span> <span style="color:#94a3b8;">Undeveloped ${tile.terrain}</span></div>
          <div style="font-size:10px;color:#94a3b8;margin-top:6px;">AI Mayor ${this.world.mayorName} manages city zoning & construction. Click any Commercial (Blue) or Industrial (Amber) building to buy it!</div>
        `;
      }

      box.innerHTML = `<div class="insp-title">${title}</div>${html}`;

      const handleMapBuy = (ethics, useLoan) => {
        const checkInfo = this.world.getBusinessPropertyInfo(tile);
        if (!checkInfo) return;
        const availCred = this.world.businessStats?.availableCredit ?? Infinity;
        if (useLoan && (this.world.businessMoney < checkInfo.downPayment || checkInfo.loanPrincipal > availCred)) return;
        if (!useLoan && this.world.businessMoney < checkInfo.buyCost) return;
        const res = this.world.buyBusinessAt(tile.x, tile.y, ethics, useLoan);
        if (res.ok) {
          window.cyberAudio.playUpgrade();
          this.updateHUD();
          this.updateInspector(tile);
        }
      };

      document.getElementById('btn-map-buy-good')?.addEventListener('click', () => handleMapBuy('good', true));
      document.getElementById('btn-map-buy-corrupt')?.addEventListener('click', () => handleMapBuy('corrupt', true));
      document.getElementById('btn-map-cash-good')?.addEventListener('click', () => handleMapBuy('good', false));
      document.getElementById('btn-map-cash-corrupt')?.addEventListener('click', () => handleMapBuy('corrupt', false));

      document.getElementById('btn-map-payoff-loan')?.addEventListener('click', () => {
        const checkInfo = this.world.getBusinessPropertyInfo(tile);
        if (!checkInfo || this.world.businessMoney < checkInfo.loanBalance) return;
        const res = this.world.payOffBusinessLoanAt(tile.x, tile.y);
        if (res.ok) {
          window.cyberAudio.playUpgrade();
          this.updateHUD();
          this.updateInspector(tile);
        }
      });

      document.getElementById('btn-map-set-good')?.addEventListener('click', () => {
        if (this.world.setBusinessEthicsAt(tile.x, tile.y, 'good').ok) {
          window.cyberAudio.playClick();
          this.updateHUD();
          this.updateInspector(tile);
        }
      });

      document.getElementById('btn-map-set-corrupt')?.addEventListener('click', () => {
        if (this.world.setBusinessEthicsAt(tile.x, tile.y, 'corrupt').ok) {
          window.cyberAudio.playClick();
          this.updateHUD();
          this.updateInspector(tile);
        }
      });

      document.getElementById('btn-map-upgrade-biz')?.addEventListener('click', () => {
        const checkInfo = this.world.getBusinessPropertyInfo(tile);
        const availCred = this.world.businessStats?.availableCredit ?? Infinity;
        if (!checkInfo || this.world.businessMoney < checkInfo.upgradeDownPayment || checkInfo.upgradeLoanPrincipal > availCred) return;
        const res = this.world.upgradeBusinessAt(tile.x, tile.y);
        if (res.ok) {
          window.cyberAudio.playUpgrade();
          this.updateHUD();
          this.updateInspector(tile);
        }
      });

      document.getElementById('btn-map-quick-popup')?.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.streetView.openBusinessPropertyPopup({
          tile,
          building: tile.building,
          gridX: tile.x,
          gridY: tile.y,
          slotIndex: tile.x + tile.y
        });
      });

      document.getElementById('btn-map-open-hq')?.addEventListener('click', () => {
        window.cyberAudio.playClick();
        this.streetView.openPortfolioModal();
      });

      document.getElementById('btn-insp-walk-here')?.addEventListener('click', () => {
        window.cyberAudio.playUpgrade();
        this.streetView.syncOutsideTile(tile.x, tile.y);
        this.setGameMode('street');
      });
      return;
    }

    // ==================== MAYOR MUNICIPAL TELEMETRY ====================
    let title = `TERRAIN: ${tile.terrain.toUpperCase()} ${sqCoord}`;
    let detail = `<div class="insp-row"><span>Map Square:</span> <strong style="color:#00f5d4">${sqCoord}</strong></div>`;

    if (tile.building) {
      const b = tile.building;
      const def = CONFIG.TOOLS[b.id];
      if (b.category === 'zones') {
        const zLvl = CONFIG.ZONE_LEVELS[b.zoneType][b.level];
        title = zLvl ? zLvl.name : def.name;
        detail = `
          <div class="insp-row"><span>Zone Scale:</span> <strong>Scale L${Math.max(1, b.level)}${b.level === 4 ? ' ★ MAX' : ' / 4'}</strong></div>
          <div class="insp-row"><span>Occupancy:</span> <strong>${b.pop} / ${b.maxPop}</strong></div>
        `;

        if (b.zoneType === 'comm' || b.zoneType === 'ind') {
          const info = this.world.getBusinessPropertyInfo(tile);
          const ownerTag = b.ownedByPlayer
            ? `<strong style="color:#4ade80">★ OWNED BY ${(this.world.businessmanName || 'VANCE').toUpperCase()} (${b.businessEthics === 'corrupt' ? 'CORRUPT 2X' : 'GOOD'})</strong>`
            : `<strong style="color:#fbbf24">UNOWNED ($${info.buyCost.toLocaleString()})</strong>`;
          detail += `<div class="insp-row"><span>Ownership:</span> ${ownerTag}</div>`;
        } else if (b.isHomeResidence) {
          detail += `<div class="insp-row"><span>Ownership:</span> <strong style="color:#facc15">🏠 ${(this.world.businessmanName || 'VANCE').toUpperCase()}'S HOME RESIDENCE HQ</strong></div>`;
        }
      } else {
        title = def ? def.name : b.id;
      }

      const util = this.world.getBuildingUtilityStatus(tile);
      let statusLabel = 'OPERATIONAL ✓';
      let statusColor = '#4ade80';
      if (!util.operational) {
        statusColor = '#f43f5e';
        if (b.id === 'water_pump' && !b.hasWaterSource) {
          statusLabel = 'OFFLINE (NO WATER IN RANGE)';
        } else if (util.needsPower && !util.hasPower && util.needsWater && !util.hasWater) {
          statusLabel = 'OFFLINE (NO POWER & NO WATER)';
        } else if (util.needsPower && !util.hasPower) {
          statusLabel = 'OFFLINE (NO POWER)';
        } else if (util.needsWater && !util.hasWater) {
          statusLabel = 'OFFLINE (NO WATER)';
        } else {
          statusLabel = 'OFFLINE';
        }
      }
      detail += `<div class="insp-row"><span>Facility Status:</span> <strong style="color:${statusColor}">${statusLabel}</strong></div>`;

      if (b.category === 'zones' && b.level > 0 && (!tile.powered || !tile.watered)) {
        const degNotes = [];
        if (!tile.powered) degNotes.push('3%/day level drop risk (No Power)');
        if (!tile.watered) degNotes.push(`50% every 3d level drop (${b.noWaterDays || 0}d no water)`);
        detail += `<div class="insp-row"><span>Degradation:</span> <strong style="color:#fb923c">${degNotes.join(' • ')}</strong></div>`;
      }

      if (b.id === 'water_pump') {
        detail += `<div class="insp-row"><span>Water Source (R:6):</span> <strong style="color:${b.hasWaterSource !== false ? '#38bdf8' : '#f43f5e'}">${b.hasWaterSource !== false ? 'RIVER/LAKE IN RANGE 💧' : 'NO WATER IN RANGE!'}</strong></div>`;
      } else if (b.id === 'bus_station') {
        detail += `<div class="insp-row"><span>Transit Effect:</span> <strong style="color:#38bdf8">-20% Traffic (Radius 8)</strong></div>`;
      } else if (b.id === 'railway_station') {
        detail += `<div class="insp-row"><span>Transit Effect:</span> <strong style="color:#38bdf8">Rail Entry/Exit • -30% Traffic</strong></div>`;
      }

      if (b.id === 'city_hall') {
        detail += `<button id="btn-insp-walk-street" class="cyber-btn small accent" style="width:100%;margin:6px 0;">🏛 ENTER MAYOR'S OFFICE</button>`;
      }
    }

    const hasRailHere = this.world.hasRail(tile);
    detail += `
      <div class="insp-row"><span>Power Status:</span> <strong style="color:${tile.powered ? '#4ade80' : '#f87171'}">${tile.powered ? 'ENERGIZED ⚡' : 'UNPOWERED'}</strong></div>
      <div class="insp-row"><span>Underground Cable:</span> <strong>${tile.undergroundPower ? 'INSTALLED' : 'None'}</strong></div>
      <div class="insp-row"><span>Water Supply:</span> <strong style="color:${tile.watered ? '#38bdf8' : '#fb923c'}">${tile.watered ? (tile.pipeWatered ? 'PIPED WATER 💧' : 'NATURAL WATER') : 'UNWATERED'}</strong></div>
      <div class="insp-row"><span>Underground Pipe:</span> <strong>${tile.undergroundWater ? 'INSTALLED 💧' : 'None'}</strong></div>
      ${hasRailHere ? `<div class="insp-row"><span>Raised Rail:</span> <strong style="color:#38bdf8">OVERHEAD TRACK 🚝</strong></div>` : ''}
      <div class="insp-row"><span>Citizen Morale:</span> <strong style="color:${tile.morale >= 90 ? '#e879f9' : '#38bdf8'}">${tile.morale}% ${tile.morale >= 90 ? '(Tier-4 Ready!)' : ''}</strong></div>
      <div class="insp-row"><span>Healthcare:</span> <strong>${tile.health}%</strong></div>
      <div class="insp-row"><span>Pollution:</span> <strong>${tile.pollution}%</strong></div>
      <div class="insp-row"><span>Crime Rate:</span> <strong>${tile.crime}%</strong></div>
      <div class="insp-row"><span>Traffic Load:</span> <strong>${tile.traffic}%</strong></div>
    `;

    box.innerHTML = `<div class="insp-title">${title}</div>${detail}`;

    const walkBtn = document.getElementById('btn-insp-walk-street');
    if (walkBtn) {
      walkBtn.addEventListener('click', () => {
        window.cyberAudio.playUpgrade();
        this.streetView.indoorMayorX = 0.22;
        this.setGameMode('indoor');
      });
    }
  }

  drawMiniGraph() {
    const c = document.getElementById('mini-graph-canvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const W = c.width;
    const H = c.height;
    ctx.clearRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.15)';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.5);
    ctx.lineTo(W, H * 0.5);
    ctx.stroke();

    const popArr = this.world.stats.historyPop;
    const morArr = this.world.stats.historyMorale;
    if (popArr.length < 2) return;

    const maxPop = Math.max(100, ...popArr);
    ctx.strokeStyle = '#00f5d4';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    popArr.forEach((v, i) => {
      const x = (i / (popArr.length - 1)) * W;
      const y = H - (v / maxPop) * (H - 8) - 4;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    morArr.forEach((v, i) => {
      const x = (i / (morArr.length - 1)) * W;
      const y = H - (v / 100) * (H - 8) - 4;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  // ==================== 2-YEAR ELECTION CYCLE: ODD-YEAR ADVISOR PROMPT & EVEN-YEAR ELECTION RESULTS ====================
  syncSpeedButtons() {
    document.querySelectorAll('.speed-btn').forEach(b => {
      b.classList.toggle('active', Number(b.getAttribute('data-speed')) === this.world.speed);
    });
  }

  // Jan 1 of Odd Years (Mayor): Pause the game, drag the Mayor to their Advisor in the Mayor's Office, and show the Advisor menu
  handleOddYearAdvisorPrompt() {
    this.world.speed = 0;
    this.syncSpeedButtons();
    if (window.cyberAudio) window.cyberAudio.playUpgrade();

    this.streetView.indoorMayorX = 0.72; // Right beside the Campaign Advisor
    this.streetView.mayorDir = 1;
    this.setGameMode('indoor');
    this.streetView.mayorFrame = 'R';
    this.streetView.openElectionDetailsModal(true);
    this.updateHUD();
  }

  // Jan 1 of Odd Years (Business Man, ONLY when running for Mayor): Pause, drag to Executive Tablet, and open campaign options
  handleOddYearBMTabletPrompt() {
    this.world.speed = 0;
    this.syncSpeedButtons();
    if (window.cyberAudio) window.cyberAudio.playUpgrade();

    this.streetView.indoorMayorX = 0.50; // Right beside the Coffee-Table Tablet
    this.streetView.indoorSpawnDir = 'R';
    this.setGameMode('indoor');
    this.streetView.openBusinessTabletModal(true);
    this.updateHUD();
  }

  // Jan 1 of Odd Years (Police Chief, ONLY when running for Mayor): Pause, enter Police HQ Desk, and open Main campaign options
  handleOddYearPolicePrompt() {
    this.world.speed = 0;
    this.syncSpeedButtons();
    if (window.cyberAudio) window.cyberAudio.playUpgrade();

    this.streetView.indoorMayorX = 0.56;
    this.streetView.indoorSpawnDir = 'L';
    this.setGameMode('indoor');
    this.streetView.openPoliceHQCommandModal('main', true);
    this.updateHUD();
  }

  // Jan 1 of Even Years: Display official election results & handle role transitions on Mayor defeat or victory
  openElectionResultModal(result) {
    this.world.speed = 0;
    this.syncSpeedButtons();

    const modal = document.getElementById('election-result-modal');
    const titleEl = document.getElementById('election-result-title');
    const subEl = document.getElementById('election-result-subtitle');
    const bodyEl = document.getElementById('election-result-body');
    const actionsEl = document.getElementById('election-result-actions');
    if (!modal || !bodyEl || !actionsEl) return;

    const challengerPct = Math.max(0, Number((100 - result.votePct).toFixed(2)));
    const voteColor = result.mayorWon ? '#4ade80' : '#f43f5e';

    if (result.wasPlayerMayor) {
      if (result.mayorWon) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (titleEl) titleEl.textContent = `🎉 MAYOR ${result.mayorName.toUpperCase()} RE-ELECTED!`;
        if (subEl) subEl.textContent = `JANUARY 1, ${result.year} MUNICIPAL ELECTION VICTORY`;
        bodyEl.innerHTML = `
          <div style="background:rgba(15,28,54,0.92);border:1.5px solid #4ade80;border-radius:8px;padding:14px;margin-bottom:10px;">
            <div style="font-size:13px;color:#e2e8f0;margin-bottom:10px;">
              Congratulations, <strong>Mayor ${result.mayorName}</strong>! The citizens of <strong>${this.world.cityName}</strong> have re-elected you for another two-year term.
            </div>
            <div class="insp-row"><span>Mayor ${result.mayorName} (Incumbent):</span> <strong style="color:#4ade80;font-size:15px;">${result.votePct.toFixed(1)}% ✓</strong></div>
            <div class="insp-row"><span>Opposition Challenger:</span> <strong style="color:#94a3b8;">${challengerPct.toFixed(1)}%</strong></div>
          </div>
        `;
        actionsEl.innerHTML = `
          <button id="btn-election-continue-mayor" class="cyber-btn accent">🏛 CONTINUE GOVERNING AS MAYOR</button>
        `;
        document.getElementById('btn-election-continue-mayor')?.addEventListener('click', () => {
          if (window.cyberAudio) window.cyberAudio.playClick();
          modal.classList.add('hidden');
          this.world.speed = 1;
          this.syncSpeedButtons();
          this.updateHUD();
        });
      } else {
        const isResign = Boolean(result.mayorResigned);
        if (window.cyberAudio) {
          if (isResign) window.cyberAudio.playUpgrade();
          else window.cyberAudio.playAlert();
        }
        if (titleEl) {
          titleEl.textContent = isResign
            ? `🏛 MAYOR ${result.mayorName.toUpperCase()} STEPPED DOWN`
            : (result.mayorBarredByImpeachment
              ? `⚖ BARRED BY IMPEACHMENT — NEW MAYOR ELECTED`
              : `🗳 ELECTION DEFEAT — NEW MAYOR ELECTED`);
        }
        if (subEl) {
          subEl.textContent = isResign
            ? `JANUARY 1, ${result.year} END OF TERM • RETIRE INTO PUBLIC LIFE`
            : `JANUARY 1, ${result.year} MUNICIPAL ELECTION • CHOOSE YOUR NEW ROLE`;
        }
        bodyEl.innerHTML = isResign
          ? `
            <div style="background:rgba(15,28,54,0.92);border:1.5px solid #38bdf8;border-radius:8px;padding:14px;margin-bottom:12px;">
              <div style="font-size:13px;color:#e2e8f0;margin-bottom:10px;line-height:1.5;">
                <strong>Mayor ${result.mayorName}</strong> retired at the end of their term. New Computer Mayor <strong>Mayor ${result.newAiName}</strong> has taken office at City Hall. Confirm your transition into public life in <strong>${this.world.cityName}</strong>:
              </div>
            </div>
          `
          : `
            <div style="background:rgba(15,28,54,0.92);border:1.5px solid #f43f5e;border-radius:8px;padding:14px;margin-bottom:12px;">
              <div style="font-size:13px;color:#e2e8f0;margin-bottom:10px;line-height:1.5;">
                <strong>Mayor ${result.mayorName}</strong> lost the ${result.year} municipal election. New Computer Mayor <strong>Mayor ${result.newAiName}</strong> has taken office at City Hall. Life goes on in <strong>${this.world.cityName}</strong> — choose which role you will transition into:
              </div>
              <div class="insp-row"><span>Mayor ${result.mayorName} (You):</span> <strong style="color:#f43f5e;font-size:14px;">${result.votePct.toFixed(1)}%</strong></div>
              <div class="insp-row"><span>Mayor ${result.newAiName} (Winner):</span> <strong style="color:#4ade80;font-size:14px;">${challengerPct.toFixed(1)}% ✓</strong></div>
            </div>
          `;
        actionsEl.innerHTML = `
          <button id="btn-election-switch-bm" class="cyber-btn accent">💼 CONTINUE AS BUSINESS MAN (PLAY NOW)</button>
          <button id="btn-election-switch-police" class="cyber-btn primary">🚓 CONTINUE AS POLICE CHIEF (PLAY NOW)</button>
          <button id="btn-election-switch-journalist" class="cyber-btn primary" style="border-color:#22d3ee;color:#cffafe;">📰 CONTINUE AS JOURNALIST (PLAY NOW)</button>
        `;
        const keptPlayerName = result.mayorName || this.world.mayorName || 'Charles';
        document.getElementById('btn-election-switch-journalist')?.addEventListener('click', () => {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          modal.classList.add('hidden');
          this.world.playerRole = 'journalist';
          this.world.journalistName = keptPlayerName;
          this.world.mayorName = result.newAiName || 'Victoria';
          this.world.aiMayorAlignment = result.newAiAlign || (Math.random() < 0.5 ? 'good' : 'corrupt');
          this.world.activeCampaignOptions = {};
          this.world.paidThisMonth = {};
          this.world.campaignMonthsActive = {};
          if (!this.world.hasPlayedJournalistBefore) {
            this.world.resetJournalistState();
          }
          this.world.hasPlayedJournalistBefore = true;
          this.world.recalculateAll();
          const hq = this.world.findNewsHQ();
          if (hq) this.renderer.centerCameraOn(hq.cx, hq.cy);
          this.streetView.syncFromNewsHQ();
          this.setGameMode('street');
          this.world.speed = 1;
          this.syncSpeedButtons();
          this.updateHUD();
        });
        document.getElementById('btn-election-switch-police')?.addEventListener('click', () => {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          modal.classList.add('hidden');
          this.world.playerRole = 'police';
          this.world.policeChiefName = keptPlayerName;
          this.world.mayorName = result.newAiName || 'Victoria';
          this.world.aiMayorAlignment = result.newAiAlign || (Math.random() < 0.5 ? 'good' : 'corrupt');
          this.world.activeCampaignOptions = {};
          this.world.paidThisMonth = {};
          this.world.campaignMonthsActive = {};
          if (!this.world.hasPlayedPoliceBefore) {
            this.world.resetPoliceChiefState();
          }
          this.world.hasPlayedPoliceBefore = true;
          this.world.recalculateAll();
          const hq = this.world.findPoliceChiefHQ();
          if (hq) this.renderer.centerCameraOn(hq.cx, hq.cy);
          this.streetView.syncFromPoliceHQ();
          this.setGameMode('street');
          this.world.speed = 1;
          this.syncSpeedButtons();
          this.updateHUD();
        });
        const finalizeSwitchToBusinessman = (resumePrevious) => {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          modal.classList.add('hidden');
          this.world.playerRole = 'businessman';
          this.world.hasPlayedBusinessmanBefore = true;
          this.world.mayorName = result.newAiName || 'Victoria';
          this.world.aiMayorAlignment = result.newAiAlign || (Math.random() < 0.5 ? 'good' : 'corrupt');
          this.world.activeCampaignOptions = {};
          this.world.paidThisMonth = {};
          this.world.campaignMonthsActive = {};
          if (resumePrevious && this.world.previousPlayerBusinessState) {
            this.world.restorePlayerBusinessSnapshot();
            this.world.businessmanName = keptPlayerName;
          } else {
            this.world.resetBusinessEmpireForFreshStart(keptPlayerName);
          }
          this.world.selectAICampaignOptions();
          this.world.findHomeResidence();
          this.world.recalculateAll();
          this.streetView.syncFromHomeResidence();
          this.setGameMode('street');
          this.world.speed = 1;
          this.syncSpeedButtons();
          this.updateHUD();
        };

        document.getElementById('btn-election-switch-bm')?.addEventListener('click', () => {
          if (this.world.hasPlayedBusinessmanBefore && this.world.previousPlayerBusinessState) {
            if (window.cyberAudio) window.cyberAudio.playClick();
            const snap = this.world.previousPlayerBusinessState;
            const prevCash = Number(snap.businessMoney || 0).toLocaleString();
            const prevCount = (snap.properties || []).length;
            if (titleEl) titleEl.textContent = '💼 RETURN TO BUSINESS MAN';
            if (subEl) subEl.textContent = 'PICK UP YOUR PREVIOUS EMPIRE OR START FRESH';
            bodyEl.innerHTML = `
              <div style="background:rgba(15,28,54,0.92);border:1.5px solid #fde047;border-radius:8px;padding:14px;margin-bottom:12px;">
                <div style="font-size:13px;color:#e2e8f0;margin-bottom:8px;line-height:1.5;">
                  You previously played as Business Man <strong>${snap.businessmanName || 'Vance'}</strong> in this city. Would you like to resume with your previous cash and buildings, or start fresh?
                </div>
                <div class="insp-row"><span>Saved Previous Cash:</span> <strong style="color:#4ade80;">$${prevCash}</strong></div>
                <div class="insp-row"><span>Saved Owned Properties:</span> <strong style="color:#38bdf8;">${prevCount} Building(s)</strong></div>
              </div>
            `;
            actionsEl.innerHTML = `
              <button id="btn-bm-resume-prev" class="cyber-btn accent">💼 RESUME PREVIOUS EMPIRE ($${prevCash} • ${prevCount} Properties)</button>
              <button id="btn-bm-start-fresh" class="cyber-btn primary">🆕 START FRESH AS BUSINESS MAN ($${(CONFIG.BUSINESS_STARTING_CASH || 30000).toLocaleString()})</button>
            `;
            document.getElementById('btn-bm-resume-prev')?.addEventListener('click', () => finalizeSwitchToBusinessman(true));
            document.getElementById('btn-bm-start-fresh')?.addEventListener('click', () => finalizeSwitchToBusinessman(false));
          } else {
            finalizeSwitchToBusinessman(false);
          }
        });
      }
    } else {
      // Computer was Mayor
      if (result.playerElectedMayor) {
        if (window.cyberAudio) window.cyberAudio.playUpgrade();
        if (titleEl) titleEl.textContent = `🏛 YOU WON THE MAYORAL ELECTION!`;
        if (subEl) subEl.textContent = `JANUARY 1, ${result.year} • ${result.mayorName.toUpperCase()} ELECTED MAYOR`;
        bodyEl.innerHTML = `
          <div style="background:rgba(15,28,54,0.92);border:1.5px solid #4ade80;border-radius:8px;padding:14px;margin-bottom:10px;">
            <div style="font-size:13px;color:#e2e8f0;margin-bottom:10px;line-height:1.5;">
              Incumbent Computer Mayor <strong>${result.oldMayorName}</strong> lost the election with only <strong>${result.votePct.toFixed(1)}%</strong> of the vote! Because you ran for office, <strong>${result.mayorName}</strong> is now the new <strong>Mayor of ${this.world.cityName}</strong>!
            </div>
            <div class="insp-row"><span>${result.mayorName} (You — Winner):</span> <strong style="color:#4ade80;font-size:15px;">${challengerPct.toFixed(1)}% ✓</strong></div>
            <div class="insp-row"><span>Incumbent Mayor ${result.oldMayorName}:</span> <strong style="color:#f43f5e;">${result.votePct.toFixed(1)}%</strong></div>
          </div>
        `;
        actionsEl.innerHTML = `
          <button id="btn-election-take-mayor-office" class="cyber-btn accent">🏛 TAKE OFFICE AS MAYOR OF ${this.world.cityName.toUpperCase()}</button>
        `;
        document.getElementById('btn-election-take-mayor-office')?.addEventListener('click', () => {
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          modal.classList.add('hidden');
          const prevRole = this.world.playerRole;
          const newMayorName = result.mayorName || 'Vance';
          if (prevRole === 'businessman') {
            // Save the player's Business Man empire so they can choose to resume it if they later lose the Mayor role
            this.world.savePlayerBusinessSnapshot();
            // Spawn a fresh AI Business Man to operate in the city while the player governs as Mayor
            this.world.aiBusinessmanAlignment = Math.random() < 0.5 ? 'good' : 'corrupt';
            this.world.aiBusinessmanStance = 'neutral';
            this.world.aiBusinessmanActivity = 'Scouting Properties';
            this.world.resetBusinessEmpireForFreshStart(this.world.pickRandomAIMayorName(newMayorName));
          } else if (prevRole === 'police') {
            // Preserve the player's Police Chief progress & hand the precinct desk to a fresh AI Chief while in City Hall
            this.world.hasPlayedPoliceBefore = true;
            this.world.policeChiefName = this.world.pickRandomPoliceChiefName(newMayorName);
            this.world.aiPoliceAlignment = Math.random() < 0.5 ? 'good' : 'corrupt';
          }
          this.world.playerRole = 'mayor';
          this.world.mayorName = newMayorName;
          this.world.activeCampaignOptions = {};
          this.world.paidThisMonth = {};
          this.world.campaignMonthsActive = {};
          this.world.mayorStanding = null;
          this.streetView.indoorMayorX = 0.55;
          this.setGameMode('indoor');
          this.world.speed = 1;
          this.syncSpeedButtons();
          this.updateHUD();
        });
      } else {
        if (window.cyberAudio) window.cyberAudio.playClick();
        if (titleEl) {
          titleEl.textContent = result.mayorWon
            ? `🗳 AI MAYOR ${result.mayorName.toUpperCase()} RE-ELECTED`
            : `🗳 NEW AI MAYOR ${result.mayorName.toUpperCase()} ELECTED`;
        }
        if (subEl) subEl.textContent = `JANUARY 1, ${result.year} MUNICIPAL ELECTION REPORT`;
        const summaryMsg = result.mayorWon
          ? `Incumbent Computer Mayor <strong>${result.mayorName}</strong> won re-election with <strong>${result.votePct.toFixed(1)}%</strong> of the vote.`
          : `Incumbent Computer Mayor <strong>${result.oldMayorName}</strong> lost with <strong>${result.votePct.toFixed(1)}%</strong> of the vote! New Computer Mayor <strong>Mayor ${result.mayorName}</strong> (${result.newAiAlign === 'corrupt' ? 'Corrupt' : 'Moral'}) has taken office at City Hall.`;

        bodyEl.innerHTML = `
          <div style="background:rgba(15,28,54,0.92);border:1.5px solid ${voteColor};border-radius:8px;padding:14px;margin-bottom:10px;">
            <div style="font-size:13px;color:#e2e8f0;margin-bottom:10px;line-height:1.5;">${summaryMsg}</div>
            <div class="insp-row"><span>Incumbent Vote Share:</span> <strong style="color:${voteColor};">${result.votePct.toFixed(1)}%</strong></div>
            <div class="insp-row"><span>Challenger Vote Share:</span> <strong>${challengerPct.toFixed(1)}%</strong></div>
          </div>
        `;
        actionsEl.innerHTML = `
          <button id="btn-election-ack-ai" class="cyber-btn primary">✓ CONTINUE</button>
        `;
        document.getElementById('btn-election-ack-ai')?.addEventListener('click', () => {
          if (window.cyberAudio) window.cyberAudio.playClick();
          modal.classList.add('hidden');
          this.world.speed = 1;
          this.syncSpeedButtons();
          this.updateHUD();
        });
      }
    }

    modal.classList.remove('hidden');
  }

  // ==================== POLICE CHIEF COMMAND, STATION BEAT PLOTTER & 4-TAB DEDUCTION CASES ====================
  setPoliceClickMode(mode) {
    this.policeClickMode = mode || 'popup';
    document.querySelectorAll('[data-police-click-mode]').forEach(b => {
      b.classList.toggle('primary', b.getAttribute('data-police-click-mode') === this.policeClickMode);
    });
    if (this.policeClickMode === 'patrol') {
      this.startPoliceBeatPlotting(null, false);
    } else {
      this.cancelPoliceBeatDraft(false);
    }
  }

  startPoliceBeatPlotting(preselectedStation = null, updateModeBtn = true) {
    const staff = this.world.getPoliceStaffSummary();
    if (staff.availableStaff < 1) {
      if (window.cyberAudio) window.cyberAudio.playError();
      this.world.addAlert(`No available officers (${staff.assignedStaff}/${staff.totalStaff} deployed). Recall a unit before plotting a new beat.`, 'warn');
      return;
    }
    this.policeClickMode = 'patrol';
    if (updateModeBtn) {
      document.querySelectorAll('[data-police-click-mode]').forEach(b => {
        b.classList.toggle('primary', b.getAttribute('data-police-click-mode') === 'patrol');
      });
    }
    this.renderer.policePlotMode = true;
    if (preselectedStation) {
      const anchor = this.world.findStationRoadAnchor(preselectedStation);
      this.renderer.policeRouteDraft = {
        station: preselectedStation,
        anchor,
        waypoints: [],
        previewRoute: anchor ? [anchor] : [],
        hoverSegment: [],
        hoveringReturnStation: false
      };
    } else {
      this.renderer.policeRouteDraft = {
        station: null,
        anchor: null,
        waypoints: [],
        previewRoute: [],
        hoverSegment: [],
        hoveringReturnStation: false
      };
    }
    this.updatePoliceBeatBuilderUI();
  }

  cancelPoliceBeatDraft(resetMode = true) {
    this.renderer.policePlotMode = false;
    this.renderer.policeRouteDraft = null;
    document.getElementById('police-beat-builder-bar')?.classList.add('hidden');
    if (resetMode && this.policeClickMode === 'patrol') {
      this.policeClickMode = 'popup';
      document.querySelectorAll('[data-police-click-mode]').forEach(b => {
        b.classList.toggle('primary', b.getAttribute('data-police-click-mode') === 'popup');
      });
    }
  }

  undoPoliceBeatPoint() {
    const draft = this.renderer.policeRouteDraft;
    if (!draft || !draft.station) return;
    if (draft.waypoints.length > 0) {
      draft.waypoints.pop();
      const built = this.world.buildBeatRouteFromPoints(draft.station, draft.waypoints, false);
      draft.previewRoute = built ? built.routeTiles : (draft.anchor ? [draft.anchor] : []);
      draft.hoverSegment = [];
      draft.hoveringReturnStation = false;
    } else {
      draft.station = null;
      draft.anchor = null;
      draft.previewRoute = [];
      draft.hoverSegment = [];
      draft.hoveringReturnStation = false;
    }
    this.updatePoliceBeatBuilderUI();
  }

  finishPoliceBeatDraft() {
    const draft = this.renderer.policeRouteDraft;
    if (!draft || !draft.station || !draft.waypoints || draft.waypoints.length === 0) return;
    const res = this.world.createPolicePatrolBeat(draft.station, draft.waypoints);
    if (res.ok) {
      if (window.cyberAudio) window.cyberAudio.playUpgrade();
      this.cancelPoliceBeatDraft(true);
      this.updateHUD();
      if (this.renderer.selectedTile) {
        const t = this.world.getTile(this.renderer.selectedTile.x, this.renderer.selectedTile.y);
        if (t) this.updateInspector(t);
      }
    } else {
      if (window.cyberAudio) window.cyberAudio.playError();
      this.world.addAlert(res.reason || 'Unable to launch patrol beat.', 'warn');
    }
  }

  handlePoliceBeatClick(gx, gy) {
    if (!this.renderer.policeRouteDraft) {
      this.startPoliceBeatPlotting(null, false);
    }
    const draft = this.renderer.policeRouteDraft;
    if (!draft) return;

    const clickedStation = this.world.getPoliceStationAtTile(gx, gy);

    // Step 1: Must click a Police Station first to start the beat!
    if (!draft.station) {
      if (!clickedStation) {
        if (window.cyberAudio) window.cyberAudio.playError();
        this.world.addAlert('Click any Police Station first to begin plotting a patrol beat loop!', 'warn');
        return;
      }
      const anchor = this.world.findStationRoadAnchor(clickedStation);
      draft.station = clickedStation;
      draft.anchor = anchor;
      draft.waypoints = [];
      draft.previewRoute = anchor ? [anchor] : [];
      draft.hoverSegment = [];
      draft.hoveringReturnStation = false;
      if (window.cyberAudio) window.cyberAudio.playPlace();
      this.updatePoliceBeatBuilderUI();
      return;
    }

    // Step 3: Clicking back on the SAME Police Station (after >= 1 waypoint) closes & launches the loop!
    const isSameStation = clickedStation && clickedStation.x === draft.station.x && clickedStation.y === draft.station.y;
    const isAnchorTile = draft.anchor && gx === draft.anchor.x && gy === draft.anchor.y;
    if ((isSameStation || isAnchorTile) && draft.waypoints.length >= 1) {
      this.finishPoliceBeatDraft();
      return;
    }

    // Step 2: Add a road waypoint along the streets
    const clickedTile = this.world.getTile(gx, gy);
    let targetPt = null;
    if (this.world.isRoadSurface(clickedTile)) {
      targetPt = { x: gx, y: gy };
    } else {
      const snapped = this.world.findNearestRoadTile(gx, gy, 1);
      const snapTile = snapped ? this.world.getTile(snapped.x, snapped.y) : null;
      if (snapTile && this.world.isRoadSurface(snapTile)) {
        targetPt = snapped;
      }
    }

    if (!targetPt) {
      if (window.cyberAudio) window.cyberAudio.playError();
      this.world.addAlert('Click road tiles to plot your patrol route, then click back on the starting Police Station!', 'warn');
      return;
    }

    const lastPt = draft.waypoints.length > 0 ? draft.waypoints[draft.waypoints.length - 1] : draft.anchor;
    if (lastPt && lastPt.x === targetPt.x && lastPt.y === targetPt.y) return;

    draft.waypoints.push(targetPt);
    const built = this.world.buildBeatRouteFromPoints(draft.station, draft.waypoints, false);
    draft.previewRoute = built ? built.routeTiles : draft.previewRoute;
    draft.hoverSegment = [];
    draft.hoveringReturnStation = false;
    if (window.cyberAudio) window.cyberAudio.playPlace();
    this.updatePoliceBeatBuilderUI();
  }

  updatePoliceBeatHover(gx, gy) {
    const draft = this.renderer.policeRouteDraft;
    if (!draft || !draft.station || !draft.anchor) return;
    const lastPt = draft.waypoints.length > 0 ? draft.waypoints[draft.waypoints.length - 1] : draft.anchor;
    const hoveredStation = this.world.getPoliceStationAtTile(gx, gy);
    const isSameStation = hoveredStation && hoveredStation.x === draft.station.x && hoveredStation.y === draft.station.y;

    if (isSameStation && draft.waypoints.length >= 1) {
      draft.hoverSegment = this.world.computeRoadPath(lastPt.x, lastPt.y, draft.anchor.x, draft.anchor.y);
      draft.hoveringReturnStation = true;
      return;
    }

    draft.hoveringReturnStation = false;
    const ht = this.world.getTile(gx, gy);
    let targetPt = null;
    if (this.world.isRoadSurface(ht)) {
      targetPt = { x: gx, y: gy };
    } else {
      const snapped = this.world.findNearestRoadTile(gx, gy, 1);
      const snapTile = snapped ? this.world.getTile(snapped.x, snapped.y) : null;
      if (snapTile && this.world.isRoadSurface(snapTile)) targetPt = snapped;
    }

    if (targetPt) {
      draft.hoverSegment = this.world.computeRoadPath(lastPt.x, lastPt.y, targetPt.x, targetPt.y);
    } else {
      draft.hoverSegment = [];
    }
  }

  updatePoliceBeatBuilderUI() {
    const bar = document.getElementById('police-beat-builder-bar');
    const stepEl = document.getElementById('beat-builder-step');
    const statsEl = document.getElementById('beat-builder-stats');
    const btnUndo = document.getElementById('btn-beat-undo');
    const btnComplete = document.getElementById('btn-beat-complete');
    if (!bar) return;

    const draft = this.renderer.policeRouteDraft;
    if (!this.renderer.policePlotMode || !draft) {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');

    if (!draft.station) {
      if (stepEl) stepEl.textContent = '🛣 PLOT PATROL BEAT: CLICK ANY POLICE STATION TO START';
      if (statsEl) statsEl.textContent = 'Start at a station, click road points along your route, then click back on the SAME station to close the loop.';
      if (btnUndo) btnUndo.disabled = true;
      if (btnComplete) btnComplete.disabled = true;
      return;
    }

    const wpCount = draft.waypoints.length;
    const stSq = this.world.formatSquare(draft.station.x, draft.station.y);
    if (btnUndo) btnUndo.disabled = false;
    if (btnComplete) btnComplete.disabled = wpCount < 1;

    if (wpCount === 0) {
      if (stepEl) stepEl.textContent = `🚓 STATION ${stSq} LOCKED — NOW CLICK ROAD WAYPOINTS ALONG THE STREETS`;
      if (statsEl) statsEl.textContent = 'Click road tiles to trace your patrol path. When ready, click back on this same station to launch!';
    } else {
      const fullEst = this.world.buildBeatRouteFromPoints(draft.station, draft.waypoints, true);
      const loopDays = fullEst ? fullEst.estLoopDays : 0;
      const totalTiles = fullEst ? fullEst.totalTiles : 0;
      const avgEff = fullEst ? fullEst.avgEffPct : 100;
      const withinWeek = loopDays <= 7.0;
      const statusBadge = withinWeek
        ? `<strong style="color:#4ade80;">✓ FULL 7-DAY COVERAGE</strong>`
        : `<strong style="color:#fbbf24;">⚠ OVER 7 DAYS (CONSIDER 2ND CAR OR SHORTER LOOP)</strong>`;
      if (stepEl) stepEl.textContent = `🛣 STATION ${stSq} • ${wpCount} WAYPOINT${wpCount === 1 ? '' : 'S'} — CLICK MORE ROADS OR CLICK STATION TO CLOSE LOOP`;
      if (statsEl) {
        statsEl.innerHTML = `Full Loop: <strong style="color:#00f5d4;">${totalTiles} road tiles</strong> • Est. <strong style="color:#fff;">~${loopDays} days/loop</strong> • Avg Eff: <strong>${avgEff}%</strong> • ${statusBadge}`;
      }
    }
  }

  bindPoliceControls() {
    // Quick Click Dispatch Mode buttons in the Left Command Card
    document.querySelectorAll('[data-police-click-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (window.cyberAudio) window.cyberAudio.playClick();
        const mode = btn.getAttribute('data-police-click-mode') || 'popup';
        this.setPoliceClickMode(mode);
      });
    });

    // Floating Patrol Beat Builder Bar buttons
    document.getElementById('btn-beat-undo')?.addEventListener('click', () => {
      if (window.cyberAudio) window.cyberAudio.playClick();
      this.undoPoliceBeatPoint();
    });
    document.getElementById('btn-beat-complete')?.addEventListener('click', () => {
      this.finishPoliceBeatDraft();
    });
    document.getElementById('btn-beat-cancel')?.addEventListener('click', () => {
      if (window.cyberAudio) window.cyberAudio.playClick();
      this.cancelPoliceBeatDraft(true);
    });

    const openCasesHandler = () => {
      if (window.cyberAudio) window.cyberAudio.playClick();
      this.openPoliceCaseModal();
    };
    document.getElementById('btn-police-hud-cases')?.addEventListener('click', openCasesHandler);
    document.getElementById('btn-police-open-cases')?.addEventListener('click', openCasesHandler);

    // Police Dispatch Modal Buttons
    document.getElementById('btn-dispatch-patrol')?.addEventListener('click', () => {
      const tile = this.activePoliceDispatchTile;
      document.getElementById('police-dispatch-modal')?.classList.add('hidden');
      if (window.cyberAudio) window.cyberAudio.playClick();
      const st = tile ? this.world.getPoliceStationAtTile(tile.x, tile.y) : null;
      this.startPoliceBeatPlotting(st || null, true);
    });

    document.getElementById('btn-dispatch-investigate')?.addEventListener('click', () => {
      const tile = this.activePoliceDispatchTile;
      if (!tile) return;
      const res = this.world.assignPoliceOfficer(tile.x, tile.y, 'investigate');
      if (res.ok) {
        if (window.cyberAudio) window.cyberAudio.playPlace();
      } else {
        if (window.cyberAudio) window.cyberAudio.playError();
        this.world.addAlert(res.reason || 'No officers available.', 'warn', { x: tile.x, y: tile.y });
      }
      this.updateHUD();
      this.updateInspector(tile);
      this.openPoliceDispatchModal(tile);
    });

    document.getElementById('btn-dispatch-recall')?.addEventListener('click', () => {
      const tile = this.activePoliceDispatchTile;
      if (!tile) return;
      if (this.world.recallPoliceAtTile(tile.x, tile.y).ok) {
        if (window.cyberAudio) window.cyberAudio.playClick();
        this.updateHUD();
        this.updateInspector(tile);
        this.openPoliceDispatchModal(tile);
      }
    });

    document.getElementById('btn-dispatch-walk')?.addEventListener('click', () => {
      const tile = this.activePoliceDispatchTile;
      document.getElementById('police-dispatch-modal')?.classList.add('hidden');
      if (!tile) return;
      if (window.cyberAudio) window.cyberAudio.playUpgrade();
      this.streetView.syncOutsideTile(tile.x, tile.y);
      this.setGameMode('street');
    });

    document.getElementById('btn-close-police-dispatch')?.addEventListener('click', () => {
      if (window.cyberAudio) window.cyberAudio.playClick();
      document.getElementById('police-dispatch-modal')?.classList.add('hidden');
    });

    document.getElementById('btn-close-police-case')?.addEventListener('click', () => {
      if (window.cyberAudio) window.cyberAudio.playClick();
      document.getElementById('police-case-modal')?.classList.add('hidden');
      this.updateHUD();
    });
  }

  updatePoliceHUD() {
    const staff = this.world.getPoliceStaffSummary();
    const allCases = this.world.policePendingCases || [];
    const readyCount = allCases.filter(c => c.status === 'awaiting_chief').length;
    const crackdownCount = (this.world.policeSuppressionZones || []).filter(z => (z.daysRemaining || 0) > 0).length;
    const avgCrime = this.world.stats.avgCrime || 0;
    const coveragePct = this.world.stats.patrolCoveragePct || 0;
    const grade = this.world.stats.crimeGrade || 'B';
    const crimeCol = avgCrime >= 45 ? '#f43f5e' : (avgCrime >= 25 ? '#fbbf24' : '#4ade80');
    const gradeCol = (grade === 'S' || grade === 'A') ? '#4ade80' : (grade === 'B' || grade === 'C' ? '#fbbf24' : '#f43f5e');
    const chiefLabel = `CHIEF ${(this.world.policeChiefName || 'Mercer').toUpperCase()}`;

    const setEl = (id, text, color) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = text;
      if (color) el.style.color = color;
    };

    setEl('police-hud-name', chiefLabel);
    setEl('police-hud-credibility', `★ ${(this.world.policeCredibility ?? 50).toLocaleString()}`);
    setEl('police-hud-funds', `$${(this.world.policeMoney ?? 5000).toLocaleString()}`);
    setEl('police-hud-staff', `${staff.availableStaff} / ${staff.totalStaff} READY`, staff.availableStaff > 0 ? '#4ade80' : '#fbbf24');
    setEl('police-hud-crime', `${avgCrime}%`, crimeCol);
    setEl('police-hud-grade', `[${grade}]`, gradeCol);

    const hudCasesBtn = document.getElementById('btn-police-hud-cases');
    if (hudCasesBtn) {
      hudCasesBtn.textContent = readyCount > 0
        ? `📋 REPORT READY (${readyCount}!)`
        : `⚖ CASES (${allCases.length})`;
      hudCasesBtn.classList.toggle('accent', readyCount > 0);
      hudCasesBtn.classList.toggle('primary', readyCount === 0);
      hudCasesBtn.classList.toggle('police-pulse-btn', readyCount > 0);
    }

    setEl('police-map-stations', `${staff.onlineStations}/${staff.totalStations} STATION${staff.totalStations === 1 ? '' : 'S'}`);
    setEl('police-map-credibility', `★ ${(this.world.policeCredibility ?? 50).toLocaleString()}`);
    setEl('police-map-funds', `$${(this.world.policeMoney ?? 5000).toLocaleString()}`);
    setEl('police-map-staff', `${staff.availableStaff} / ${staff.totalStaff}`);
    setEl('police-map-patrol-count', `${staff.patrolOfficers}`);
    setEl('police-map-inv-count', `${staff.investigateOfficers}`);
    setEl('police-map-avg-crime', `${avgCrime}%`, crimeCol);
    setEl('police-map-coverage', `${coveragePct}% COV`, coveragePct >= 60 ? '#4ade80' : '#38bdf8');
    setEl('police-map-grade', `GRADE ${grade}`, gradeCol);
    setEl('police-map-zones-count', `${crackdownCount}`);

    const mapCasesBtn = document.getElementById('btn-police-open-cases');
    if (mapCasesBtn) {
      mapCasesBtn.textContent = readyCount > 0
        ? `📋 ${readyCount} DETECTIVE REPORT${readyCount === 1 ? '' : 'S'} READY!`
        : `⚖ CASE FILES (${allCases.length} ACTIVE)`;
      mapCasesBtn.classList.toggle('police-pulse-btn', readyCount > 0);
    }

    // Active Patrol Beat Loops & Detective Assignments List
    const assignListEl = document.getElementById('police-assignments-list');
    if (assignListEl) {
      const list = this.world.policeAssignments || [];
      if (list.length === 0) {
        assignListEl.innerHTML = `<div style="font-size:10px;color:#94a3b8;padding:4px;">Select <strong>🛣 PLOT BEAT</strong> to click a Police Station + road loop, or <strong>🔍 DETECTIVE</strong> to launch a 4-tab investigation!</div>`;
      } else {
        assignListEl.innerHTML = list.map(a => {
          const isInv = a.type === 'investigate';
          if (!isInv && a.mode === 'beat_loop') {
            const loopDays = a.estLoopDays || 0;
            const cars = a.officers || 1;
            const effLoop = Math.round((loopDays / Math.max(1, cars)) * 10) / 10;
            const loopCol = effLoop <= 7 ? '#4ade80' : '#fbbf24';
            return `<div class="police-assign-row" style="display:flex;justify-content:space-between;align-items:center;gap:4px;padding:3px 4px;border-bottom:1px solid rgba(148,163,184,0.14);font-size:10px;">
              <span class="police-focus-btn" data-gx="${a.x}" data-gy="${a.y}" style="cursor:pointer;flex:1;" title="Focus beat loop">
                <strong style="color:#38bdf8;">🛡 ${a.name || 'BEAT'} ×${cars}</strong>
                <span style="color:${loopCol};margin-left:3px;">(~${effLoop}d)</span>
              </span>
              <button class="cyber-btn small primary police-add-car-btn" data-aid="${a.id}" style="padding:1px 5px;font-size:9px;" title="Add staggered cruiser to this loop">+1</button>
              <button class="cyber-btn small danger police-recall-btn" data-aid="${a.id}" style="padding:1px 5px;font-size:9px;" title="Recall 1 cruiser">↩</button>
            </div>`;
          }

          const sq = this.world.formatSquare(a.x, a.y);
          const linkedCase = isInv ? allCases.find(c => c.assignmentId === a.id) : null;
          let statusTxt = isInv ? `Scout ${Math.round(a.progress || 0)}%` : `Patrol`;
          let tagCol = isInv ? '#c084fc' : '#38bdf8';
          if (linkedCase) {
            if (linkedCase.status === 'awaiting_chief') {
              statusTxt = `TAB ${linkedCase.maxUnlockedStage} READY!`;
              tagCol = '#fde047';
            } else {
              statusTxt = `Tab ${(linkedCase.maxUnlockedStage || 1) + 1} (${Math.round(linkedCase.fieldProgress || 0)}%)`;
              tagCol = '#f59e0b';
            }
          }
          return `<div class="police-assign-row" style="display:flex;justify-content:space-between;align-items:center;gap:4px;padding:3px 4px;border-bottom:1px solid rgba(148,163,184,0.14);font-size:10px;">
            <span class="${linkedCase ? 'police-open-case-row' : 'police-focus-btn'}" data-cid="${linkedCase ? linkedCase.id : ''}" data-gx="${a.x}" data-gy="${a.y}" style="cursor:pointer;flex:1;" title="${linkedCase ? 'Open 4-tab Case File' : 'Click to focus map'}">
              <strong style="color:${tagCol};">🔍 ${statusTxt}</strong>
              <span style="color:#cbd5e1;margin-left:3px;">${sq}</span>
            </span>
            <button class="cyber-btn small danger police-recall-btn" data-aid="${a.id}" style="padding:1px 5px;font-size:9px;" title="Recall detective">↩</button>
          </div>`;
        }).join('');

        assignListEl.querySelectorAll('.police-focus-btn').forEach(el => {
          el.addEventListener('click', () => {
            const gx = Number(el.getAttribute('data-gx'));
            const gy = Number(el.getAttribute('data-gy'));
            if (window.cyberAudio) window.cyberAudio.playClick();
            this.renderer.centerCameraOn(gx, gy);
            this.renderer.selectedTile = { x: gx, y: gy };
            const t = this.world.getTile(gx, gy);
            if (t) this.updateInspector(t);
          });
        });

        assignListEl.querySelectorAll('.police-open-case-row').forEach(el => {
          el.addEventListener('click', () => {
            const cid = el.getAttribute('data-cid');
            if (window.cyberAudio) window.cyberAudio.playClick();
            this.openPoliceCaseModal(cid || null);
          });
        });

        assignListEl.querySelectorAll('.police-add-car-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const aid = btn.getAttribute('data-aid');
            const res = this.world.addOfficerToPatrolBeat(aid);
            if (res.ok) {
              if (window.cyberAudio) window.cyberAudio.playPlace();
              this.updateHUD();
            } else {
              if (window.cyberAudio) window.cyberAudio.playError();
              this.world.addAlert(res.reason || 'No available officers.', 'warn');
            }
          });
        });

        assignListEl.querySelectorAll('.police-recall-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const aid = btn.getAttribute('data-aid');
            if (this.world.recallPoliceAssignment(aid, true).ok) {
              if (window.cyberAudio) window.cyberAudio.playClick();
              this.updateHUD();
              if (this.renderer.selectedTile) {
                const t = this.world.getTile(this.renderer.selectedTile.x, this.renderer.selectedTile.y);
                if (t) this.updateInspector(t);
              }
            }
          });
        });
      }
    }

    // Active 2-Year Repeat Offender Crackdown Circles List
    const crackEl = document.getElementById('police-crackdowns-list');
    if (crackEl) {
      const zones = (this.world.policeSuppressionZones || []).filter(z => (z.daysRemaining || 0) > 0);
      if (zones.length === 0) {
        crackEl.innerHTML = `<div style="font-size:10px;color:#94a3b8;padding:3px;">Solve a 3-stage Repeat Offender case & Jail them on Tab 4 to create a 2-year -20% crime circle (R=10).</div>`;
      } else {
        crackEl.innerHTML = zones.map(z => {
          const sq = this.world.formatSquare(z.x, z.y);
          const monthsLeft = Math.max(1, Math.ceil((z.daysRemaining || 0) / 30));
          return `<div class="police-crack-row" data-gx="${z.x}" data-gy="${z.y}" style="display:flex;justify-content:space-between;padding:3px 4px;border-bottom:1px solid rgba(74,222,128,0.14);font-size:10px;cursor:pointer;" title="Click to focus crackdown zone">
            <span style="color:#86efac;"><strong>-20%</strong> ${sq} (R:${z.radius || 10})</span>
            <span style="color:#cbd5e1;">${monthsLeft} mo left</span>
          </div>`;
        }).join('');
        crackEl.querySelectorAll('.police-crack-row').forEach(el => {
          el.addEventListener('click', () => {
            const gx = Number(el.getAttribute('data-gx'));
            const gy = Number(el.getAttribute('data-gy'));
            if (window.cyberAudio) window.cyberAudio.playClick();
            this.renderer.centerCameraOn(gx, gy);
          });
        });
      }
    }
  }

  openPoliceDispatchModal(tile) {
    if (!tile) return;
    this.activePoliceDispatchTile = tile;
    const modal = document.getElementById('police-dispatch-modal');
    const titleEl = document.getElementById('police-dispatch-title');
    const subEl = document.getElementById('police-dispatch-subtitle');
    const bodyEl = document.getElementById('police-dispatch-body');
    const btnPatrol = document.getElementById('btn-dispatch-patrol');
    const btnInv = document.getElementById('btn-dispatch-investigate');
    const btnRecall = document.getElementById('btn-dispatch-recall');
    if (!modal || !bodyEl) return;

    const sq = this.world.formatSquare(tile.x, tile.y);
    const effInfo = this.world.getPoliceDistanceEffectiveness(tile.x, tile.y);
    const effPct = Math.round(effInfo.effectiveness * 100);
    const effCol = effPct >= 80 ? '#4ade80' : (effPct >= 55 ? '#facc15' : '#f43f5e');
    const staff = this.world.getPoliceStaffSummary();
    const patrolInfo = (this.world.policeTilePatrol || {})[`${tile.x},${tile.y}`];
    const hasPatrol = Boolean(patrolInfo && patrolInfo.daysLeft > 0);
    const patrolEffRed = Math.round((CONFIG.POLICE_CHIEF?.patrolCrimeReduction ?? 0.85) * effInfo.effectiveness * 100);
    const unitsHere = (this.world.policeAssignments || []).filter(a => a.x === tile.x && a.y === tile.y);
    const crimeCol = tile.crime >= 50 ? '#f43f5e' : (tile.crime >= 25 ? '#fbbf24' : '#4ade80');
    const isStation = Boolean(this.world.getPoliceStationAtTile(tile.x, tile.y));

    let locName = tile.terrain.toUpperCase();
    if (tile.building) {
      const b = tile.building;
      const def = CONFIG.TOOLS[b.id];
      if (b.category === 'zones') {
        locName = CONFIG.ZONE_LEVELS[b.zoneType]?.[b.level]?.name || (def ? def.name : b.id);
      } else {
        locName = def ? def.name : b.id;
      }
    }

    if (titleEl) titleEl.textContent = isStation ? `PRECINCT STATION ${sq}` : `DISPATCH TO ${sq}`;
    if (subEl) subEl.textContent = `${locName.toUpperCase()} • AVAILABLE OFFICERS: ${staff.availableStaff} / ${staff.totalStaff}`;

    bodyEl.innerHTML = `
      <div class="insp-row"><span>Live Sector Crime Rate:</span> <strong style="color:${crimeCol};font-size:13px;">${tile.crime}%</strong></div>
      <div class="insp-row"><span>Distance to Nearest Station:</span> <strong>${effInfo.dist >= 90 ? 'None' : `${effInfo.dist} squares`}</strong></div>
      <div class="insp-row"><span>Distance Effectiveness:</span> <strong style="color:${effCol};font-size:13px;">${effPct}%</strong></div>
      <div class="insp-row"><span>Current Patrol Coverage:</span> <strong style="color:${hasPatrol ? '#38bdf8' : '#f87171'};">${hasPatrol ? `Active (${patrolInfo.daysLeft}d remaining)` : 'Unpatrolled'}</strong></div>
      <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(56,189,248,0.25);font-size:11px;color:#cbd5e1;line-height:1.5;">
        <div><strong style="color:#38bdf8;">🛣 Plot Patrol Beat Loop:</strong> Start from a Police Station, click road points along your beat, and return to the same station. Cruiser loops daily sweeping <strong style="color:#4ade80;">-${patrolEffRed}%</strong> crime for <strong>7 days</strong> as it passes!</div>
        <div style="margin-top:4px;"><strong style="color:#f59e0b;">🔍 Assign Detective (R:6):</strong> Launches a <strong>4-Tab Investigation Puzzle</strong> (Tabs 1–3 clues: 2/3 → 2/3 → 1/3) unlocking Tab 4 to <strong>Jail (-20% R:10 for 2 yrs)</strong> or <strong>Take Bribe</strong>.</div>
      </div>
      ${unitsHere.length > 0 ? `
        <div style="margin-top:8px;padding:6px 8px;background:rgba(30,41,59,0.85);border:1px solid #38bdf8;border-radius:4px;font-size:11px;">
          <strong style="color:#93c5fd;">Units Stationed Here:</strong>
          ${unitsHere.map(u => `<div>• ${u.type === 'investigate' ? `🔍 Detective ×${u.officers}` : `🛡 ${u.name || 'Patrol'} ×${u.officers}`}</div>`).join('')}
        </div>
      ` : ''}
    `;

    if (btnPatrol) {
      btnPatrol.textContent = isStation ? '🛣 START PATROL BEAT FROM THIS STATION' : '🛣 PLOT PATROL BEAT LOOP';
      btnPatrol.classList.toggle('unaffordable', staff.availableStaff < 1);
    }
    if (btnInv) btnInv.classList.toggle('unaffordable', staff.availableStaff < 1);
    if (btnRecall) btnRecall.classList.toggle('hidden', unitsHere.length === 0);

    modal.classList.remove('hidden');
  }

  // Progressive 4-Tab Investigation Logic Puzzle Modal:
  // - Tab 1 unlocked first; Tab 2 unlocks as default with Tab 1 clickable to review;
  // - Tab 3 unlocks as default with Tabs 1 & 2 clickable; Tab 4 unlocks as focus after Tab 3 succeeds!
  // - Picking a wrong choice immediately closes the case and shows the detective's explanation.
  openPoliceCaseModal(focusCaseId = null, forcedTab = null, closedFailurePayload = null) {
    const modal = document.getElementById('police-case-modal');
    const bodyEl = document.getElementById('police-case-body');
    const titleEl = document.getElementById('police-case-title');
    if (!modal || !bodyEl) return;

    const cases = this.world.policePendingCases || [];
    const intel = this.world.policeIntelLog || [];

    // Currency Banner
    let html = `
      <div style="display:flex;gap:10px;margin-bottom:10px;">
        <div style="flex:1;background:rgba(15,23,42,0.9);border:1px solid #38bdf8;border-radius:6px;padding:7px 10px;">
          <div style="font-size:10px;color:#93c5fd;">CREDIBILITY (CURRENCY 1)</div>
          <div style="font-size:17px;font-weight:800;color:#38bdf8;">★ ${(this.world.policeCredibility ?? 50).toLocaleString()}</div>
        </div>
        <div style="flex:1;background:rgba(15,23,42,0.9);border:1px solid #4ade80;border-radius:6px;padding:7px 10px;">
          <div style="font-size:10px;color:#86efac;">PERSONAL FUNDS (CURRENCY 2)</div>
          <div style="font-size:17px;font-weight:800;color:#4ade80;">$${(this.world.policeMoney ?? 5000).toLocaleString()}</div>
        </div>
      </div>
    `;

    // If a case just closed due to a wrong choice, display the crisp closure explanation first!
    if (closedFailurePayload && closedFailurePayload.caseSnapshot) {
      const fc = closedFailurePayload.caseSnapshot;
      const failTab = (closedFailurePayload.stageIndex ?? 0) + 1;
      const failStage = fc.stages?.[closedFailurePayload.stageIndex];
      if (titleEl) titleEl.textContent = `CASE CLOSED: ${fc.title.toUpperCase()}`;
      html += `
        <div class="police-case-failed-box">
          <div style="font-size:14px;font-weight:800;color:#fda4af;margin-bottom:6px;">✕ CASE CLOSED — TRAIL GONE COLD (TAB ${failTab}/4)</div>
          <div style="font-size:12px;color:#e2e8f0;margin-bottom:8px;">
            <strong>Your Order:</strong> ${failStage?.chosenLabel || 'Unknown directive'}
          </div>
          <div style="font-size:12.5px;color:#ffe4e6;line-height:1.5;background:rgba(15,23,42,0.7);padding:10px;border-radius:6px;border-left:3px solid #f43f5e;">
            <strong>Detective Report:</strong> "${closedFailurePayload.failReason || 'That lead contradicted our clues and the target vanished.'}"
          </div>
          <div style="font-size:11px;color:#fda4af;margin-top:8px;">
            Penalty: <strong>-${failTab === 3 ? 4 : 2} Credibility</strong>${failTab === 3 ? ' & <strong>+10% local crime heat for 14 days</strong>' : ''}. Your detective has returned to scouting for a fresh lead.
          </div>
          <button id="btn-police-ack-closed" class="cyber-btn small primary" style="margin-top:10px;width:100%;">
            ${cases.length > 0 ? '→ VIEW REMAINING ACTIVE CASES' : '✓ ACKNOWLEDGE & RETURN TO CRIME MAP'}
          </button>
        </div>
      `;
    } else if (cases.length === 0) {
      if (titleEl) titleEl.textContent = 'ACTIVE INVESTIGATIONS & CASE FILES';
      html += `
        <div style="background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.35);border-radius:6px;padding:14px;margin-bottom:12px;font-size:12px;color:#cbd5e1;line-height:1.55;">
          <strong>No active investigation cases yet.</strong><br/>
          Select <strong>🔍 DETECTIVE</strong> on the Crime Command Map and click a neighborhood, Commercial/Industrial block, or City Hall. Detectives will gather clues and open a <strong>4-Tab Case File</strong> (Tab 1 → Tab 2 → Tab 3 → Tab 4 Verdict)!
        </div>
      `;
    } else {
      // Pick active case: explicit focusCaseId > currently selected if still open > first awaiting_chief > first active
      let activeCase = focusCaseId ? cases.find(c => c.id === focusCaseId) : null;
      if (!activeCase && this.activePoliceCaseId) {
        activeCase = cases.find(c => c.id === this.activePoliceCaseId) || null;
      }
      if (!activeCase) {
        activeCase = cases.find(c => c.status === 'awaiting_chief') || cases[0];
      }
      this.activePoliceCaseId = activeCase.id;

      const maxTab = Math.max(1, Math.min(4, activeCase.maxUnlockedStage || 1));
      const viewingTab = (forcedTab && forcedTab >= 1 && forcedTab <= maxTab) ? forcedTab : maxTab;
      this.activePoliceCaseTab = viewingTab;

      if (titleEl) titleEl.textContent = activeCase.title.toUpperCase();

      // Multi-case switcher pills if more than 1 case is open
      if (cases.length > 1) {
        html += `<div class="police-case-switcher">` + cases.map(c => {
          const isAct = c.id === activeCase.id;
          const isRdy = c.status === 'awaiting_chief';
          const badge = isRdy ? `TAB ${c.maxUnlockedStage} READY` : `Field ${Math.round(c.fieldProgress || 0)}%`;
          return `<button class="police-case-pill ${isAct ? 'active' : ''} ${isRdy ? 'ready' : ''}" data-switch-cid="${c.id}">
            ${isRdy ? '📋' : '🔍'} ${c.offenderLabel || c.title} (${badge})
          </button>`;
        }).join('') + `</div>`;
      }

      // 4-Tab Header Bar (Tabs 1..maxTab unlocked; Tabs beyond maxTab locked!)
      const tabDefs = [
        { num: 1, title: 'TAB 1: INITIAL LEAD', sub: '2 of 3 work' },
        { num: 2, title: 'TAB 2: FOLLOW-UP', sub: '2 of 3 work' },
        { num: 3, title: 'TAB 3: FINAL STRATEGY', sub: '1 of 3 works' },
        { num: 4, title: 'TAB 4: VERDICT', sub: 'Jail or Bribe' }
      ];
      html += `<div class="police-case-tabs">` + tabDefs.map(td => {
        const unlocked = td.num <= maxTab;
        const completed = td.num < 4 && activeCase.stages?.[td.num - 1]?.outcome === 'success';
        const isCurrent = td.num === viewingTab;
        const cls = [
          'police-tab-btn',
          isCurrent ? 'active' : '',
          completed ? 'completed' : '',
          !unlocked ? 'locked' : ''
        ].filter(Boolean).join(' ');
        const icon = !unlocked ? '🔒' : (completed ? '✓' : (td.num === 4 ? '⚖' : '📋'));
        return `<button class="${cls}" data-case-tab="${td.num}" ${!unlocked ? 'disabled' : ''}>
          <div>${icon} ${td.title}</div>
          <div style="font-size:9.5px;opacity:0.85;margin-top:2px;">${!unlocked ? 'Locked' : (completed ? 'Completed (Review)' : td.sub)}</div>
        </button>`;
      }).join('') + `</div>`;

      // Field Work Banner if Detective is currently out investigating the next tab
      if (activeCase.status === 'field_work') {
        const pct = Math.min(99, Math.round(activeCase.fieldProgress || 0));
        html += `
          <div style="background:rgba(30,20,56,0.9);border:1px solid #c084fc;border-radius:6px;padding:9px 12px;margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;font-size:11px;color:#e9d5ff;font-weight:700;margin-bottom:4px;">
              <span>🔍 Detective following your Tab ${maxTab} directive in the field...</span>
              <span>Tab ${maxTab + 1} unlocks at 100% (${pct}%)</span>
            </div>
            <div style="height:6px;background:rgba(15,23,42,0.9);border-radius:4px;overflow:hidden;">
              <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#38bdf8,#c084fc);"></div>
            </div>
          </div>
        `;
      }

      // Render Selected Tab Body (Tabs 1-3 vs Tab 4 Verdict)
      if (viewingTab <= 3) {
        const stageIdx = viewingTab - 1;
        const stg = activeCase.stages?.[stageIdx];
        if (stg) {
          const isCompleted = stg.outcome === 'success';
          const canChoose = !isCompleted && viewingTab === maxTab && activeCase.status === 'awaiting_chief';
          const sq = this.world.formatSquare(activeCase.x, activeCase.y);

          html += `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:11px;color:#7dd3fc;">
              <span><strong>DETECTIVE BRIEFING — TAB ${viewingTab} OF 4</strong> • SECTOR ${sq}</span>
              <span style="color:${isCompleted ? '#4ade80' : '#fde047'};font-weight:700;">
                ${isCompleted ? '✓ REVIEWING COMPLETED TAB' : (viewingTab === 3 ? '⚠ FINAL DEDUCTION (ONLY 1 OF 3 SUCCEEDS)' : '2 OF 3 DIRECTIVES SUCCEED')}
              </span>
            </div>
            <div class="police-detective-brief">
              "${stg.brief}"
            </div>
            <div class="police-clue-callout">
              🔎 ${stg.clue}
            </div>
          `;

          if (viewingTab > 1 && canChoose) {
            html += `<div style="font-size:10.5px;color:#93c5fd;margin-bottom:8px;">💡 Tip: Click <strong>Tab 1</strong>${viewingTab === 3 ? ' or <strong>Tab 2</strong>' : ''} above anytime to review earlier detective statements &amp; clues before choosing!</div>`;
          }

          html += `<div class="police-choice-list">` + (stg.options || []).map(opt => {
            const wasPicked = stg.chosenOptionId === opt.id;
            const cls = [
              'police-choice-card',
              !canChoose ? 'readonly' : '',
              wasPicked && stg.outcome === 'success' ? 'chosen-ok' : '',
              wasPicked && stg.outcome === 'fail' ? 'chosen-fail' : ''
            ].filter(Boolean).join(' ');
            const badge = wasPicked && stg.outcome === 'success'
              ? `<span style="color:#4ade80;font-size:10px;font-weight:800;">✓ YOUR PICK (SUCCEEDED)</span>`
              : (canChoose ? `<span style="color:#38bdf8;font-size:10px;font-weight:700;">SELECT →</span>` : '');
            return `
              <button class="${cls}" data-choice-cid="${activeCase.id}" data-stage-idx="${stageIdx}" data-opt-id="${opt.id}" ${!canChoose ? 'disabled' : ''}>
                <div class="police-choice-title">
                  <span>${opt.label}</span>
                  ${badge}
                </div>
                <div class="police-choice-detail">${opt.detail}</div>
              </button>
            `;
          }).join('') + `</div>`;
        }
      } else {
        // TAB 4: VERDICT SHOWDOWN (Arrest/Jail vs. Confront & Take Bribe)
        const sq = this.world.formatSquare(activeCase.x, activeCase.y);
        const isRepeat = activeCase.kind === 'repeat_offender';
        const isBiz = activeCase.kind === 'corrupt_business';
        const cleanBtnText = isRepeat
          ? `⚖ ARREST & JAIL OFFENDERS (+${activeCase.credibilityGain} Credibility • 2-Yr -20% Crime Circle R:10)`
          : (isBiz
            ? `⚖ ARREST & EXPOSE CORRUPT BUSINESS (+${activeCase.credibilityGain} Credibility • Stops Crime Spike)`
            : `⚖ INDICT MAYOR CORRUPTION SCHEME (+${activeCase.credibilityGain} Credibility)`);
        const bribeBtnText = isRepeat
          ? `💜 CONFRONT & TAKE BRIBE (+$${(activeCase.bribeAmount || 5000).toLocaleString()} Personal Funds • -${activeCase.credibilityPenaltyOnBribe || 7} Cred • No Crime Bonus)`
          : `💜 CONFRONT & TAKE HUSH MONEY (+$${(activeCase.bribeAmount || 5000).toLocaleString()} Personal Funds • -${activeCase.credibilityPenaltyOnBribe || 8} Cred)`;

        html += `
          <div style="background:rgba(6,36,28,0.92);border:1.5px solid #4ade80;border-radius:8px;padding:12px 14px;margin-bottom:10px;">
            <div style="font-size:12px;font-weight:800;color:#86efac;margin-bottom:4px;">⚖ ALL 3 INVESTIGATION STAGES SOLVED — FINAL VERDICT (SECTOR ${sq})</div>
            <div style="font-size:12.5px;color:#e2e8f0;line-height:1.5;">${activeCase.stage4?.arrestSummary || 'Your detectives nailed the case cold. Issue your final verdict, Chief!'}</div>
          </div>
          <div style="background:rgba(36,14,58,0.9);border:1px solid #a855f7;border-radius:8px;padding:10px 14px;margin-bottom:12px;font-size:12px;color:#e9d5ff;line-height:1.5;font-style:italic;">
            💜 ${activeCase.stage4?.bribeOfferFlavor || 'The suspect quietly offers a steep cash bribe to make the case disappear.'}
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <button class="cyber-btn primary police-case-resolve-btn" data-cid="${activeCase.id}" data-choice="jail">${cleanBtnText}</button>
            <button class="cyber-btn corrupt-purple police-case-resolve-btn" data-cid="${activeCase.id}" data-choice="bribe">${bribeBtnText}</button>
          </div>
        `;
      }
    }

    // Recent Intel & Closed Case Archive
    if (intel.length > 0) {
      html += `
        <div style="margin-top:14px;border-top:1px solid rgba(56,189,248,0.25);padding-top:10px;">
          <div style="font-size:10.5px;font-weight:700;color:#93c5fd;margin-bottom:6px;">RECENT CASE ARCHIVE:</div>
          <div style="max-height:115px;overflow-y:auto;">
            ${intel.slice(0, 8).map(it => {
              const col = it.outcome === 'bribe' ? '#c084fc' : (it.outcome === 'failed' ? '#f87171' : '#4ade80');
              return `<div style="font-size:10.5px;padding:3px 6px;border-bottom:1px solid rgba(148,163,184,0.12);display:flex;justify-content:space-between;gap:8px;">
                <span style="color:#e2e8f0;"><strong>[${it.date}]</strong> ${it.title}</span>
                <span style="color:${col};text-align:right;">${it.summary}</span>
              </div>`;
            }).join('')}
          </div>
        </div>
      `;
    }

    bodyEl.innerHTML = html;

    // Wire failure acknowledgment button
    document.getElementById('btn-police-ack-closed')?.addEventListener('click', () => {
      if (window.cyberAudio) window.cyberAudio.playClick();
      if ((this.world.policePendingCases || []).length > 0) {
        this.openPoliceCaseModal();
      } else {
        modal.classList.add('hidden');
        this.updateHUD();
      }
    });

    // Wire multi-case switcher pills
    bodyEl.querySelectorAll('[data-switch-cid]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (window.cyberAudio) window.cyberAudio.playClick();
        const cid = btn.getAttribute('data-switch-cid');
        this.openPoliceCaseModal(cid, null);
      });
    });

    // Wire 4-Tab navigation buttons (review earlier tabs or jump back to newest unlocked tab!)
    bodyEl.querySelectorAll('[data-case-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        if (window.cyberAudio) window.cyberAudio.playClick();
        const tabNum = Number(btn.getAttribute('data-case-tab')) || 1;
        this.openPoliceCaseModal(this.activePoliceCaseId, tabNum);
      });
    });

    // Wire Stage 1, 2, 3 deductive choice cards
    bodyEl.querySelectorAll('[data-choice-cid]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const cid = btn.getAttribute('data-choice-cid');
        const stgIdx = Number(btn.getAttribute('data-stage-idx'));
        const optId = btn.getAttribute('data-opt-id');
        const res = this.world.submitPoliceCaseChoice(cid, stgIdx, optId);
        if (!res.ok) return;

        this.updateHUD();
        if (this.renderer.selectedTile) {
          const t = this.world.getTile(this.renderer.selectedTile.x, this.renderer.selectedTile.y);
          if (t) this.updateInspector(t);
        }

        if (res.failed) {
          if (window.cyberAudio) window.cyberAudio.playError();
          this.openPoliceCaseModal(null, null, res);
        } else if (res.unlockedVerdict) {
          // Stage 3 succeeded -> immediately focus Tab 4 (Verdict)!
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          this.openPoliceCaseModal(cid, 4);
        } else {
          // Stage 1 or 2 succeeded -> detective goes to field work; keep viewing completed tab + field progress!
          if (window.cyberAudio) window.cyberAudio.playUpgrade();
          this.openPoliceCaseModal(cid, stgIdx + 1);
        }
      });
    });

    // Wire Tab 4 Verdict buttons (Arrest/Jail vs. Confront & Take Bribe)
    bodyEl.querySelectorAll('.police-case-resolve-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = btn.getAttribute('data-cid');
        const choice = btn.getAttribute('data-choice') || 'jail';
        const res = this.world.resolvePoliceCase(cid, choice);
        if (res.ok) {
          if (window.cyberAudio) {
            if (choice === 'bribe') window.cyberAudio.playClick();
            else window.cyberAudio.playUpgrade();
          }
          this.activePoliceCaseId = null;
          this.updateHUD();
          if (this.renderer.selectedTile) {
            const t = this.world.getTile(this.renderer.selectedTile.x, this.renderer.selectedTile.y);
            if (t) this.updateInspector(t);
          }
          this.openPoliceCaseModal();
        }
      });
    });

    modal.classList.remove('hidden');
  }
}

window.GameUI = GameUI;
