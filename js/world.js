// City World State, Terrain Generation, Simulation Mechanics & Overlays
class CityWorld {
  constructor(size = CONFIG.GRID_SIZE) {
    this.size = size;
    this.cityName = 'METROVALE';
    this.mayorName = 'Charles';
    this.playerRole = 'mayor'; // 'mayor' | 'businessman' | 'police'
    this.businessmanName = 'Vance';
    this.businessMoney = CONFIG.BUSINESS_STARTING_CASH || 30000;
    this.policeChiefName = 'Mercer';
    this.policeMoney = CONFIG.POLICE_CHIEF?.startingFunds ?? 5000;          // Currency 1: Personal Funds ($)
    this.policeCredibility = CONFIG.POLICE_CHIEF?.startingCredibility ?? 100; // Currency 2: Uncapped Credibility (★)
    this.policeMoralScore = 10;       // >= 0 => 'good' (Moral Chief), < 0 => 'corrupt' (Corrupt Chief)
    this.policeInfluence = this.createDefaultPoliceInfluence();
    this.policeActiveCampaignOptions = {};
    this.policePaidThisMonth = {};
    this.policeCampaignMonthsActive = {};
    this.pendingOddYearPolicePrompt = false;
    this.policeAssignments = [];      // Patrol beat loops & Detective investigation posts
    this.policeSuppressionZones = []; // [{ id, x, y, radius: 10, reductionPct: 0.20, daysRemaining: 720, label }]
    this.policeCrimeHeatZones = [];   // [{ id, x, y, radius: 6, delta: 8..10, daysRemaining, label }]
    this.policePendingCases = [];     // Active 4-tab deductive cases
    this.policeIntelLog = [];         // Recent discoveries & closed/resolved cases
    this.policeTilePatrol = {};       // { "x,y": { daysLeft: 1..7, effectiveness: 0.25..1.0 } }
    this.policeRecentTemplates = [];  // Recently used case templateIds to prevent repeats
    this.policeNextId = 1;
    this.policeOverlayRefreshAccum = 0;
    this.policeNeedsOverlayRefresh = false;
    this.aiMayorAlignment = Math.random() < 0.5 ? 'good' : 'corrupt'; // 'good' or 'corrupt'
    this.aiBusinessmanAlignment = Math.random() < 0.5 ? 'good' : 'corrupt'; // 'good' or 'corrupt'
    this.aiBusinessmanStance = 'neutral'; // 'ally' | 'hedger' | 'rival' | 'neutral'
    this.aiBusinessmanActivity = 'Scouting Properties';
    this.aiPoliceAlignment = Math.random() < 0.5 ? 'good' : 'corrupt'; // 'good' or 'corrupt'
    this.aiPoliceStance = 'watchdog'; // 'ally' | 'watchdog' | 'hostile'
    this.aiPoliceActivity = 'Dispatching Patrols';
    this.aiPoliceRunningForMayor = false;
    this.policeUpgrades = { interceptorCruisers: false, forensicsLab: false, dispatchGrid: false };
    // Wild Card Journalist State
    this.journalistName = 'Sloane';
    this.journalistMoney = CONFIG.JOURNALIST?.startingFunds ?? 2500;
    this.journalistTrust = CONFIG.JOURNALIST?.startingTrust ?? 100;
    this.journalistMoralScore = 10;
    this.journalistNetworkTier = 1;
    this.journalistLeads = [];
    this.journalistActiveStories = [];
    this.journalistReadyStories = [];
    this.journalistPublishedStories = [];
    this.journalistLastEditionDay = -999;
    this.journalistInfluence = this.createDefaultJournalistInfluence();
    this.aiJournalistAlignment = Math.random() < 0.5 ? 'good' : 'corrupt';
    this.aiJournalistActivity = 'Hunting Street Scoops';
    this.hasPlayedBusinessmanBefore = false;
    this.hasPlayedPoliceBefore = false;
    this.hasPlayedJournalistBefore = false;
    this.previousPlayerBusinessState = null;
    this.businessSubsidy = 0; // 0% to 50% merged Commercial & Industrial Business Subsidy
    this.homeResidence = { x: 19, y: 25 };

    this.money = CONFIG.STARTING_CASH;
    this.taxRate = CONFIG.DEFAULT_TAX_RATE; // Income Tax Rate (1% to 20%)
    this.corpTaxRate = CONFIG.DEFAULT_CORP_TAX_RATE ?? 5; // Corporate Tax Rate (0% to 20%, paid by Business Man to City Funds)
    this.population = 0;
    this.commercialJobs = 0;
    this.industrialJobs = 0;

    // Business Man Portfolio & Loan Statistics
    this.businessStats = {
      ownedCount: 0,
      commOwned: 0,
      indOwned: 0,
      goodCount: 0,
      corruptCount: 0,
      commIncome: 0,
      indIncome: 0,
      monthlyIncome: 0,
      monthlyLoanPayments: 0,
      monthlyCorpTax: 0,
      netMonthlyCashFlow: 0,
      totalDebt: 0,
      creditLimit: 150000,
      availableCredit: 150000,
      netWorth: CONFIG.BUSINESS_STARTING_CASH || 30000,
      ownedList: [],
      properties: []
    };
    this.bmNegativeCashMonths = 0;

    // Time & Speed
    this.year = 2030;
    this.month = 1;
    this.day = 1;
    this.tickCount = 0;
    this.speed = 1; // 0 = paused, 1, 2, 4, 8

    // RCI Demands (-100 to +100)
    this.demand = { res: 75, comm: 45, ind: 60 };

    // Financial & Grid Statistics
    this.stats = {
      taxIncome: 0,
      corpTaxIncome: 0,
      upkeepCost: 0,
      netTrend: 0,
      powerGenerated: 0,
      powerConsumed: 0,
      avgMorale: 85,
      morale: 85,
      avgPollution: 0,
      avgCrime: 5,
      patrolCoveragePct: 0,
      crimeGrade: 'A',
      avgHealth: 75,
      avgTraffic: 0,
      waterCoverage: 100,
      wateredPct: 100,
      historyPop: [0],
      historyFunds: [CONFIG.STARTING_CASH],
      historyMorale: [85]
    };

    this.alerts = [];
    this.grid = [];
    this.rings = []; // Active 3x3 Tier-4 rings: { cx, cy, zoneType }

    // 2-Year Election Cycle & Moral vs Corrupt Campaign Tracking
    this.mayorStanding = null; // 'moral' | 'corrupt' | null
    this.activeCampaignOptions = {}; // { [optionId]: boolean } currently checked
    this.paidThisMonth = {};         // { [optionId]: boolean } whether current month's cost was paid
    this.campaignMonthsActive = {};  // { [optionId]: number (0..12) } months active during the 12-month cycle
    this.totalCampaignSpent = 0;
    this.playerRunningForMayor = false; // When player in another role (e.g. Business Man) runs for Mayor
    this.bmActiveCampaignOptions = {};  // Business Man challenger campaign options
    this.bmPaidThisMonth = {};
    this.bmCampaignMonthsActive = {};
    this.bmTotalCampaignSpent = 0;
    this.pendingOddYearAdvisorPrompt = false;  // Jan 1 of odd years: drag Mayor to advisor, pause & show menu
    this.pendingOddYearBMTabletPrompt = false; // Jan 1 of odd years (if running): drag Business Man to tablet, pause & show menu
    this.pendingElectionResult = null;         // Jan 1 of even years: election outcome payload
    // Anti-cheese 2-year running average for hidden Income Tax & Corporate Tax election penalties
    this.termTaxPenaltySum = 0;
    this.termTaxPenaltyMonths = 0;
    // Business Man Political / Police / Media Influence State
    this.bmInfluence = this.createDefaultBMInfluence();
    // Mayor Community & Commerce Executive State + End-of-Term Resignation
    this.mayorCommunity = this.createDefaultMayorCommunity();
    this.mayorResignAtEndOfTerm = false;
    this.mayorResignRole = 'businessman'; // 'businessman' | 'police' | 'journalist'
    this.aiBuildQueue = [];                   // Active AI Mayor blueprint construction queue
    this.aiBlocksBuilt = 0;                   // Count of 9x9 superblocks (7x7 enclosures) planned by AI Mayor
    this.aiCivicBoxesBuilt = 0;               // Count of 2x6 civic enclosures planned by AI Mayor (1 per 2 superblocks)

    this.initGrid();
    this.generateTerrain();
    this.placeStarterCityHall();
    this.recalculateAll();
  }

  get commSubsidy() {
    return this.businessSubsidy || 0;
  }
  set commSubsidy(val) {
    this.businessSubsidy = Math.max(0, Math.min(50, Number(val) || 0));
  }
  get indSubsidy() {
    return this.businessSubsidy || 0;
  }
  set indSubsidy(val) {
    this.businessSubsidy = Math.max(0, Math.min(50, Number(val) || 0));
  }

  // Hidden Election Vote Penalty (never displayed in UI):
  // - Income Tax (1-20%): -1.0% of the vote per 1% of Income Tax
  // - Corporate Tax (0-20%):
  //     * 0-5%: 0% penalty
  //     * 6-10%: -1.0% per percentage point above 5%
  //     * 11-20%: -1.5% per percentage point above 10%
  calculateHiddenTaxElectionPenalty(incomeTax = this.taxRate, corpTax = this.corpTaxRate) {
    const inc = Math.max(0, Math.min(20, Number(incomeTax) || 0));
    const corp = Math.max(0, Math.min(20, Number(corpTax) || 0));
    const incomePenalty = inc * 1.0;
    let corpPenalty = 0;
    if (corp > 5) {
      const midBand = Math.min(10, corp) - 5; // 1..5 -> 1% each
      const highBand = Math.max(0, corp - 10); // 11..20 -> 1.5% each
      corpPenalty = midBand * 1.0 + highBand * 1.5;
    }
    return Number((incomePenalty + corpPenalty).toFixed(2));
  }

  createDefaultBMInfluence() {
    return {
      // Support Mayor
      cityDonationsTotal: 0,
      supportGoodwill: 0, // 0..100 goodwill built from donations & support actions
      donateCampaignEnabled: false,
      donateCampaignMonthly: 10000, // $100 to $1,000,000/mo (election years only)
      donateCampaignPaidThisMonth: 0,
      donateCampaignPaidSum: 0, // Anti-cheese running total ($) for current election cycle
      commissionPuffPieces: false,
      commissionPuffPiecesPaid: false,
      puffPiecesMonths: 0,
      fundPolicePrecinct: false,
      fundPolicePrecinctPaid: false,
      // Oppose Mayor
      encourageDissent: false,
      encourageDissentPaid: false,
      encourageDissentMonths: 0,
      fundOppositionEnabled: false,
      fundOppositionMonthly: 10000, // $100 to Infinity (election years only)
      fundOppositionPaidThisMonth: 0,
      fundOppositionPaidSum: 0, // Anti-cheese running total ($) for current election cycle
      leakScandal: false,
      leakScandalPaid: false,
      leakScandalMonths: 0,
      policeSlowdown: false,
      policeSlowdownPaid: false,
      // Police Chief Cross-Role Interactions & Corrupt Failure Penalty
      policeProtectionPact: false,
      policeProtectionPaid: false,
      policeGoodwill: 0,
      corruptFailureLossMonths: 0,
      // Tracking
      totalInfluenceSpent: 0
    };
  }

  createDefaultMayorCommunity() {
    return {
      // Support Commerce
      backroomDeal: false,
      // Counter / Regulate Commerce
      auditClearMonths: 0,           // >0 means silent 3% business tax break is stripped
      enforceStandards: false,
      enforceStandardsPaid: false,
      weedOutCorruption: false,
      weedOutCorruptionPaid: false,
      permitFreeze: false,
      permitFreezePaid: false,
      antiBusinessFakeNews: false,
      antiBusinessFakeNewsPaid: false,
      // Tracking
      totalCommunitySpent: 0,
      corruptFinesIssued: 0,
      totalFinesLevied: 0
    };
  }

  createDefaultPoliceInfluence() {
    return {
      // Mayor Tab toggles & state
      endorseMayor: false,
      endorseMayorPaid: false,
      endorseMayorMonths: 0,
      buryCityHallTips: false,
      mayorBadPressMonths: 0,
      mayorBadPressPlanted: false,
      mayorIneligibleNextElection: false,
      mayorImpeachments: 0,
      mayorActionCooldownMonths: 0,
      mayorNoConfidenceCooldownMonths: 0,
      pendingStationLobby: false,
      aiPendingStationLobbyRequest: false,
      stationLobbiesWon: 0,
      lobbyFailStreak: 0,
      // Business Man Tab toggles & state
      commercialEscorts: false,
      commercialEscortsPaid: false,
      protectionPact: false,
      bizProfitPenaltyMonths: 0,
      bizPenaltyPlanted: false,
      bizActionCooldownMonths: 0,
      bizFinesLevied: 0,
      bizShutdownsCount: 0,
      // Oversight, Accountability & Corruption Crime Surge
      corruptionCrimeSurgeMonths: 0,
      consecutiveFailCrimeMonths: 0,
      oversightHearingPending: false,
      oversightPenaltyMonths: 0,
      // Latest Breaking Headline for News Feed
      lastHeadline: null
    };
  }

  createDefaultJournalistInfluence() {
    return {
      // Active Modifier Timers (6 months)
      mayorHelpVoteMonths: 0,
      mayorHurtVoteMonths: 0,
      mayorPuffPact: false,
      bizHelpProfitMonths: 0,
      bizHurtProfitMonths: 0,
      bizGreenwashPact: false,
      policeHelpCrimeMonths: 0,
      policeHurtCrimeMonths: 0,
      policeBuryPact: false,
      // Shadow Media Mogul Kingmaker State (Unlocked at 3x: 30,000 ★ Trust OR $1,500,000 Cash)
      kingmakerForcedMayorAlign: null, // 'good' | 'corrupt' | null
      kingmakerMayorCooldownMonths: 0,
      kingmakerChiefCooldownMonths: 0,
      // Cooldowns & Tracking
      mayorStoryCooldownMonths: 0,
      bizStoryCooldownMonths: 0,
      policeStoryCooldownMonths: 0,
      lastInterviewYear: { mayor: -1, businessman: -1, police: -1 },
      // Non-compounding base percentage mods (±0.03 per published story, capped ±0.30, annually cut to 0/±0.03/±0.06/±0.09)
      stackedMayorVoteMod: 0,
      stackedBizNetIncomeMod: 0,
      stackedCrimeMod: 0,
      editionsPublished: 0,
      lastHeadline: null
    };
  }

  createEmptyTile(x, y) {
    return {
      x,
      y,
      terrain: 'land', // 'land', 'river', 'lake', 'forest'
      elevation: 0,
      undergroundPower: false,
      undergroundWater: false,
      pipeWatered: false,
      elevatedRail: false,
      building: null, // null or { id, type, category, zoneType, level, pop, maxPop, construction, powered, watered, bridge, ringCenter }
      // Calculated overlay metrics (0 - 100)
      powered: false,
      watered: false,
      roadAccess: false,
      pollution: 0,
      crime: 0,
      traffic: 0,
      health: 50,
      morale: 75,
      landValue: 50,
      seed: Math.random()
    };
  }

  isRoadSurface(tile) {
    if (!tile || !tile.building) return false;
    if (tile.building.id === 'railway_station') {
      return Boolean(tile.building.hadUnderlyingRoad || (!tile.building.size && tile.building.underlyingRoad));
    }
    return ['road', 'avenue', 'highway'].includes(tile.building.id);
  }

  hasRail(tile) {
    if (!tile) return false;
    if (tile.elevatedRail) return true;
    if (!tile.building) return false;
    return (
      tile.building.id === 'monorail' ||
      tile.building.id === 'railway_station' ||
      Boolean(tile.building.hasElevatedRail)
    );
  }

  pumpHasWaterSource(x, y, radius = 6) {
    const rSq = radius * radius;
    const minY = Math.max(0, y - radius);
    const maxY = Math.min(this.size - 1, y + radius);
    const minX = Math.max(0, x - radius);
    const maxX = Math.min(this.size - 1, x + radius);
    for (let ny = minY; ny <= maxY; ny++) {
      for (let nx = minX; nx <= maxX; nx++) {
        const dSq = (nx - x) * (nx - x) + (ny - y) * (ny - y);
        if (dSq <= rSq) {
          const nt = this.grid[ny][nx];
          if (nt && (nt.terrain === 'river' || nt.terrain === 'lake')) {
            return true;
          }
        }
      }
    }
    return false;
  }

  initGrid() {
    this.grid = [];
    for (let y = 0; y < this.size; y++) {
      const row = [];
      for (let x = 0; x < this.size; x++) {
        row.push(this.createEmptyTile(x, y));
      }
      this.grid.push(row);
    }
  }

  getTile(x, y) {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return null;
    return this.grid[y][x];
  }

  // Convert internal 0-based grid (gx, gy) to player-facing 1-based square coordinates:
  // Bottom-left most square (gx = 0, gy = size - 1) is (x1,y1); top-right most square (gx = size - 1, gy = 0) is (x56,y56).
  getSquareCoords(gx, gy) {
    return {
      x: Math.max(1, Math.min(this.size, Math.round(gx) + 1)),
      y: Math.max(1, Math.min(this.size, this.size - Math.round(gy)))
    };
  }

  formatSquare(gx, gy) {
    const c = this.getSquareCoords(gx, gy);
    return `(x${c.x},y${c.y})`;
  }

  // Generate natural landscape: winding river, lake, and dense forest patches
  generateTerrain(seedOffset = null) {
    const s = seedOffset !== null ? seedOffset : Math.random() * 100;
    this.terrainSeed = s;

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        t.terrain = 'land';
        t.building = null;
        t.undergroundPower = false;
        t.undergroundWater = false;
        t.pipeWatered = false;
        t.elevatedRail = false;
      }
    }

    // 1. Winding River cutting across the terrain
    for (let y = 0; y < this.size; y++) {
      const wave = Math.sin((y / this.size) * Math.PI * 2.2 + s) * 6.5 +
                   Math.cos((y / this.size) * Math.PI * 4.0 + s * 0.5) * 2.2;
      const riverCenter = Math.floor(this.size * 0.68 + wave);
      const riverWidth = 2 + (Math.sin(y * 0.3 + s) > 0.5 ? 1 : 0);

      for (let dx = -1; dx <= riverWidth; dx++) {
        const rx = riverCenter + dx;
        const tile = this.getTile(rx, y);
        if (tile) {
          tile.terrain = 'river';
        }
      }
    }

    // 2. Scenic Lake nestled in lower-left quadrant
    const lakeX = Math.floor(this.size * 0.22);
    const lakeY = Math.floor(this.size * 0.76);
    for (let y = lakeY - 6; y <= lakeY + 6; y++) {
      for (let x = lakeX - 7; x <= lakeX + 7; x++) {
        const dist = Math.hypot((x - lakeX) * 0.85, (y - lakeY) * 1.1) +
                     Math.sin(x * 0.7 + y * 0.5 + s) * 1.4;
        if (dist < 5.2) {
          const tile = this.getTile(x, y);
          if (tile) tile.terrain = 'lake';
        }
      }
    }

    // 3. Dense Forest patches on land
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const tile = this.grid[y][x];
        if (tile.terrain !== 'land') continue;
        const n = Math.sin(x * 0.23 + s) * Math.cos(y * 0.23 + s * 1.3) +
                  Math.sin((x + y) * 0.14 - s) * 0.5;
        if (n > 0.52) {
          tile.terrain = 'forest';
        }
      }
    }
  }

  // Ensure every New City starts with a City Hall and an intersecting street block (while keeping full $5,000 cash)
  placeStarterCityHall() {
    const cx = 22;
    const cy = 24;
    for (let y = cy - 3; y <= cy + 3; y++) {
      for (let x = cx - 6; x <= cx + 6; x++) {
        const t = this.getTile(x, y);
        if (t && t.terrain !== 'river') t.terrain = 'land';
      }
    }
    // Main horizontal street in front of City Hall (y = cy)
    for (let x = cx - 6; x <= cx + 6; x++) {
      this.placeTool(x, cy, 'road', true);
    }
    // Intersecting 90-degree cross streets at cx - 5 and cx + 5
    for (let y = cy - 4; y <= cy + 4; y++) {
      this.placeTool(cx - 5, y, 'road', true);
      this.placeTool(cx + 5, y, 'road', true);
    }
    // Place 2x2 City Hall at (cx - 1, cy - 2) -> x=21..22, y=22..23,
    // 2x2 Police Station right between City Hall & Windmill at (cx - 3, cy - 2) -> x=19..20, y=22..23,
    // 2x2 <City Name> News Broadcast HQ directly east of City Hall at (cx + 1, cy - 2) -> x=23..24, y=22..23,
    // and Wind Turbine at (cx - 4, cy - 1) -> x=18, y=23
    this.placeTool(cx - 1, cy - 2, 'city_hall', true);
    this.placeTool(cx - 3, cy - 2, 'police', true);
    this.placeTool(cx + 1, cy - 2, 'news_hq', true);
    this.placeTool(cx - 4, cy - 1, 'wind_plant', true);

    // Place Water Pumping Station at (x29,y28) -> internal grid (gx = 28, gy = 28)
    // (Removed old starter water station that was at (x20,y33) -> (gx = 19, gy = 23))
    const pumpGx = 28; // x29
    const pumpGy = 28; // y28
    const pumpTile = this.getTile(pumpGx, pumpGy);
    if (pumpTile) pumpTile.terrain = 'land';
    if (!this.pumpHasWaterSource(pumpGx, pumpGy, 6)) {
      const springTile = this.getTile(pumpGx + 2, pumpGy);
      if (springTile) springTile.terrain = 'lake';
    }
    this.placeTool(pumpGx, pumpGy, 'water_pump', true);

    // Underground Power Conduits & Underground Water Pipes along main street (x-axis) up to x28 (gx = 27)
    for (let x = cx - 4; x <= 27; x++) {
      this.placeTool(x, cy - 1, 'powerline_under', true);
      this.placeTool(x, cy, 'powerline_under', true);
      this.placeTool(x, cy - 1, 'water_pipe', true);
      this.placeTool(x, cy, 'water_pipe', true);
    }
    // Underground Power Conduits & Underground Water Pipes from (x28,y28) to (x28,y32) -> gx = 27, gy = 24..28
    for (let gy = 24; gy <= 28; gy++) {
      this.placeTool(27, gy, 'powerline_under', true);
      this.placeTool(27, gy, 'water_pipe', true);
    }
    // Also place conduit & pipe at (x29,y28) (gx = 28, gy = 28) so the Water Pumping Station connects directly across the x-axis
    this.placeTool(pumpGx, pumpGy, 'powerline_under', true);
    this.placeTool(pumpGx, pumpGy, 'water_pipe', true);

    // Place a Starter Home Residence for Business Man mode + starter Commercial & Industrial zones along the street
    this.placeTool(cx - 2, cy + 1, 'zone_res', true);
    this.placeTool(cx - 2, cy + 1, 'powerline_under', true);
    const homeTile = this.getTile(cx - 2, cy + 1);
    if (homeTile && homeTile.building) {
      homeTile.building.construction = 0;
      homeTile.building.level = 1;
      homeTile.building.maxPop = CONFIG.ZONE_LEVELS.res[1].maxPop;
      homeTile.building.pop = homeTile.building.maxPop;
      homeTile.building.isHomeResidence = true;
      this.homeResidence = { x: cx - 2, y: cy + 1 };
    }

    this.placeTool(cx + 2, cy - 1, 'zone_comm', true);
    const startComm = this.getTile(cx + 2, cy - 1);
    if (startComm && startComm.building) {
      startComm.building.construction = 0;
      startComm.building.level = 1;
      startComm.building.maxPop = CONFIG.ZONE_LEVELS.comm[1].maxPop;
      startComm.building.pop = startComm.building.maxPop;
    }

    this.placeTool(cx + 3, cy - 1, 'zone_ind', true);
    const startInd = this.getTile(cx + 3, cy - 1);
    if (startInd && startInd.building) {
      startInd.building.construction = 0;
      startInd.building.level = 1;
      startInd.building.maxPop = CONFIG.ZONE_LEVELS.ind[1].maxPop;
      startInd.building.pop = startInd.building.maxPop;
    }

    this.recalculateAll();
  }

  findHomeResidence() {
    if (this.homeResidence) {
      const ht = this.getTile(this.homeResidence.x, this.homeResidence.y);
      if (ht && ht.building && ht.building.zoneType === 'res') {
        ht.building.isHomeResidence = true;
        return this.homeResidence;
      }
    }
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (t.building && t.building.isHomeResidence) {
          this.homeResidence = { x, y };
          return this.homeResidence;
        }
      }
    }
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (t.building && t.building.category === 'zones' && t.building.zoneType === 'res') {
          t.building.isHomeResidence = true;
          this.homeResidence = { x, y };
          return this.homeResidence;
        }
      }
    }
    return { x: 19, y: 25 };
  }

  findCityHall() {
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (t.building && t.building.id === 'city_hall') {
          if (t.building.size === 2 && t.building.originX !== undefined) {
            return { x: t.building.originX + 1, y: t.building.originY + 1 };
          }
          return { x, y };
        }
      }
    }
    // If no city hall exists, place a 2x2 City Hall at (21, 22) for free
    this.placeTool(21, 22, 'city_hall', true);
    return { x: 22, y: 23 };
  }

  // Finds the Police Station closest to City Hall (Police Chief's starting HQ on both maps)
  findPoliceChiefHQ() {
    const ch = this.findCityHall();
    let best = null;
    let bestDist = Infinity;

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (!t.building || t.building.id !== 'police') continue;
        if ((t.building.size || 1) > 1 && !t.building.isOrigin) continue;
        const sz = t.building.size || 1;
        const cx = x + (sz - 1) * 0.5;
        const cy = y + (sz - 1) * 0.5;
        const d = Math.hypot(cx - ch.x, cy - ch.y);
        if (d < bestDist) {
          bestDist = d;
          best = {
            originX: x,
            originY: y,
            cx,
            cy,
            size: sz,
            x: x + Math.floor(sz * 0.5),
            y: y + sz - 1
          };
        }
      }
    }

    if (best) return best;
    return { originX: ch.x - 2, originY: ch.y - 1, cx: ch.x - 1.5, cy: ch.y - 0.5, size: 2, x: ch.x - 2, y: ch.y };
  }

  resetPoliceChiefState() {
    const cfg = CONFIG.POLICE_CHIEF || {};
    this.policeMoney = cfg.startingFunds ?? 5000;
    this.policeCredibility = cfg.startingCredibility ?? 100;
    this.policeMoralScore = 10;
    this.policeInfluence = this.createDefaultPoliceInfluence();
    this.policeActiveCampaignOptions = {};
    this.policePaidThisMonth = {};
    this.policeCampaignMonthsActive = {};
    this.pendingOddYearPolicePrompt = false;
    this.policeAssignments = [];
    this.policeSuppressionZones = [];
    this.policeCrimeHeatZones = [];
    this.policePendingCases = [];
    this.policeIntelLog = [];
    this.policeTilePatrol = {};
    this.policeRecentTemplates = [];
    this.policeNextId = 1;
    this.policeOverlayRefreshAccum = 0;
    this.policeNeedsOverlayRefresh = false;
  }

  getPoliceAlignment() {
    if (this.playerRole !== 'police') {
      return this.aiPoliceAlignment === 'corrupt' ? 'corrupt' : 'good';
    }
    return (this.policeMoralScore ?? 10) < 0 ? 'corrupt' : 'good';
  }

  getActiveMayorAlignment() {
    if (this.playerRole === 'mayor') {
      if (this.mayorStanding === 'corrupt') return 'corrupt';
      const mc = this.mayorCommunity || {};
      if (mc.backroomDeal || mc.permitFreeze || mc.antiBusinessFakeNews) return 'corrupt';
      return 'good';
    }
    return this.aiMayorAlignment === 'corrupt' ? 'corrupt' : 'good';
  }

  getPoliceLobbyStationChance() {
    const cfg = CONFIG.POLICE_INFLUENCE || {};
    const lCfg = cfg.lobbyStationCred || { baseChance: 0.10, sameAlignMult: 3 };
    const sameAlign = this.getPoliceAlignment() === this.getActiveMayorAlignment();
    const base = sameAlign ? (lCfg.baseChance * lCfg.sameAlignMult) : lCfg.baseChance;
    const pi = this.policeInfluence || {};
    const momentum = (pi.lobbyFailStreak || 0) * (cfg.lobbyFailMomentum ?? 0.05);
    const endorseBonus = (pi.endorseMayor && pi.endorseMayorPaid) ? (cfg.endorseMayor?.lobbyBonus ?? 0.10) : 0;
    return Math.min(0.95, base + momentum + endorseBonus);
  }

  triggerCorruptionCrimeSurge(reasonText = 'Unconfirmed reports of corruption emboldened street gangs') {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const months = CONFIG.POLICE_CHIEF?.corruptionCrimeSurgeMonths ?? 6;
    this.policeInfluence.corruptionCrimeSurgeMonths = Math.max(this.policeInfluence.corruptionCrimeSurgeMonths || 0, months);
    this.addAlert(
      `🚨 CORRUPTION CRIME SURGE: ${reasonText}!`,
      'danger'
    );
  }

  triggerBusinessmanCorruptFailureLoss(reasonText = 'Exposed corrupt business practices triggered client boycotts') {
    if (!this.bmInfluence) this.bmInfluence = this.createDefaultBMInfluence();
    const months = CONFIG.POLICE_CHIEF?.bmCorruptFailureLossMonths ?? 6;
    this.bmInfluence.corruptFailureLossMonths = Math.max(this.bmInfluence.corruptFailureLossMonths || 0, months);
    this.addAlert(
      `💼 PUBLIC BACKLASH: ${reasonText}, hurting business revenues!`,
      'warn'
    );
  }

  buyPoliceUpgrade(upgradeId, currencyType = 'credibility') {
    const def = CONFIG.POLICE_UPGRADES?.[upgradeId];
    if (!def) return { ok: false, reason: 'Unknown precinct upgrade.' };
    if (!this.policeUpgrades) this.policeUpgrades = { interceptorCruisers: false, forensicsLab: false, dispatchGrid: false };
    if (this.policeUpgrades[upgradeId]) return { ok: false, reason: 'Already installed.' };
    if (currencyType === 'credibility') {
      if ((this.policeCredibility || 0) < def.credCost) {
        return { ok: false, reason: `Insufficient Credibility (${def.credCost.toLocaleString()} ★ required).` };
      }
      this.policeCredibility -= def.credCost;
      this.policeMoralScore = (this.policeMoralScore ?? 10) + 12;
    } else {
      if ((this.policeMoney || 0) < def.cashCost) {
        return { ok: false, reason: `Insufficient Personal Funds ($${def.cashCost.toLocaleString()} required).` };
      }
      this.policeMoney -= def.cashCost;
      this.policeMoralScore = (this.policeMoralScore ?? 10) - 12;
    }
    this.policeUpgrades[upgradeId] = true;
    this.addAlert(`🚓 PRECINCT UPGRADE INSTALLED: ${def.name} — ${def.desc}`, 'combo');
    this.recalculateAll();
    return { ok: true, upgradeId };
  }

  resolvePoliceOversightHearing(mode = 'defend') {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const pi = this.policeInfluence;
    if (!pi.oversightHearingPending) return { ok: false, reason: 'No active No-Confidence Hearing.' };
    const cfg = CONFIG.POLICE_CHIEF || {};
    if (mode === 'defend') {
      const cost = cfg.oversightDefendCredCost ?? 200;
      if ((this.policeCredibility || 0) < cost) {
        return { ok: false, reason: `Insufficient Credibility (${cost} ★ required).` };
      }
      this.policeCredibility -= cost;
      this.policeMoralScore = (this.policeMoralScore ?? 10) + 10;
      pi.oversightHearingPending = false;
      pi.consecutiveFailCrimeMonths = 0;
      this.addAlert(`⚖ NO-CONFIDENCE HEARING SURVIVED: Chief ${this.policeChiefName} defended precinct policy using ${cost} ★ Credibility!`, 'combo');
      return { ok: true, survived: true };
    }
    if (mode === 'bribe') {
      const cost = cfg.oversightBribeFundsCost ?? 15000;
      if ((this.policeMoney || 0) < cost) {
        return { ok: false, reason: `Insufficient Personal Funds ($${cost.toLocaleString()} required).` };
      }
      this.policeMoney -= cost;
      this.policeMoralScore = (this.policeMoralScore ?? 10) - 20;
      pi.oversightHearingPending = false;
      pi.consecutiveFailCrimeMonths = 0;
      if (Math.random() < (CONFIG.POLICE_INFLUENCE?.plantBackfireChance ?? 0.20)) {
        pi.oversightPenaltyMonths = Math.max(pi.oversightPenaltyMonths || 0, 6);
        this.triggerCorruptionCrimeSurge('Leaked council bribe during Precinct No-Confidence Hearing emboldened street crime');
        this.recalculateAll();
        return { ok: true, survived: false, backfired: true };
      }
      this.addAlert(`🟣 NO-CONFIDENCE HEARING QUASHED: Quiet $${cost.toLocaleString()} council payouts buried the vote.`, 'warn');
      return { ok: true, survived: true };
    }
    // Accept censure
    pi.oversightHearingPending = false;
    pi.consecutiveFailCrimeMonths = 0;
    pi.oversightPenaltyMonths = Math.max(pi.oversightPenaltyMonths || 0, 6);
    this.addAlert(`⚠ PRECINCT CENSURE APPLIED (6 mo): -1 officer slot cap and -10% Chief election support until crime improves.`, 'danger');
    this.recalculateAll();
    return { ok: true, survived: false };
  }

  // Mayor Anti-Police-Chief No-Confidence Vote (works against AI Police Chief when Player is Mayor, or against Player Chief when AI Mayor calls it)
  callMayorNoConfidenceOnChief(isAIMayor = false) {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const pi = this.policeInfluence;
    const cfg = CONFIG.POLICE_INFLUENCE?.mayorNoConfidence || { cityCost: 6000, cooldownMonths: 12, baseSuccessChance: 0.30 };
    if ((pi.mayorNoConfidenceCooldownMonths || 0) > 0) {
      return { ok: false, reason: `City Council No-Confidence Vote on cooldown (${pi.mayorNoConfidenceCooldownMonths} mo remaining).` };
    }
    if (!isAIMayor && this.money < cfg.cityCost) {
      return { ok: false, reason: `Insufficient City Funds ($${cfg.cityCost.toLocaleString()} required).` };
    }
    if (!isAIMayor) {
      this.money -= cfg.cityCost;
    } else if (this.money >= cfg.cityCost) {
      this.money -= cfg.cityCost;
    }
    pi.mayorNoConfidenceCooldownMonths = cfg.cooldownMonths ?? 12;

    if (this.playerRole === 'police') {
      // Trigger formal No-Confidence Hearing on the Player Police Chief
      pi.oversightHearingPending = true;
      pi.lastHeadline = {
        type: 'anti_mayor',
        tag: 'CITY COUNCIL // NO-CONFIDENCE HEARING',
        title: `MAYOR ${this.mayorName.toUpperCase()} CALLS NO-CONFIDENCE VOTE AGAINST CHIEF ${this.policeChiefName.toUpperCase()}!`,
        body: `City Hall moved to censure Chief ${this.policeChiefName} over city crime (${this.stats.avgCrime}% / Grade ${this.stats.crimeGrade || 'B'}). Open Police HQ to defend your record or bribe councilors!`
      };
      this.addAlert(
        `⚖ MAYOR ${this.mayorName} CALLED A NO-CONFIDENCE VOTE AGAINST YOU! Visit Police HQ Command Desk to defend your record or settle it!`,
        'danger'
      );
      return { ok: true, hearingTriggered: true };
    }

    // Player Mayor vs. AI Police Chief: Roll Council No-Confidence Vote!
    const grade = this.stats.crimeGrade || 'B';
    const crimeBonus = grade === 'F' ? 0.45 : (grade === 'D' ? 0.30 : (grade === 'C' ? 0.15 : 0));
    const corruptBonus = this.aiPoliceAlignment === 'corrupt' ? 0.20 : 0;
    const passChance = Math.min(0.90, (cfg.baseSuccessChance ?? 0.30) + crimeBonus + corruptBonus);
    const passed = Math.random() < passChance;
    const oldChief = this.policeChiefName || 'Mercer';

    if (passed) {
      const newChief = this.pickRandomPoliceChiefName(oldChief);
      const newAlign = Math.random() < 0.5 ? 'good' : 'corrupt';
      this.policeChiefName = newChief;
      this.aiPoliceAlignment = newAlign;
      this.aiPoliceStance = 'watchdog';
      this.aiPoliceActivity = 'Reviewing Precinct Rosters';
      this.aiPoliceRunningForMayor = false;
      this.policeMoralScore = newAlign === 'corrupt' ? -25 : 25;
      pi.mayorBadPressMonths = 0;
      pi.aiPendingStationLobbyRequest = false;
      pi.lastHeadline = {
        type: 'pro_mayor',
        tag: 'CITY COUNCIL // CHIEF REMOVED',
        title: `NO-CONFIDENCE VOTE PASSES: Police Chief ${oldChief} Ousted by City Hall!`,
        body: `City Council backed Mayor ${this.mayorName}'s no-confidence motion (${Math.round(passChance * 100)}% odds). Newly sworn-in Chief ${newChief} (${newAlign === 'corrupt' ? 'Corrupt' : 'Moral'}) now leads Metrovale P.D.!`
      };
      this.addAlert(
        `⚖ NO-CONFIDENCE VOTE PASSED (${Math.round(passChance * 100)}%)! Chief ${oldChief} removed — New Chief ${newChief} (${(newAlign === 'corrupt' ? 'CORRUPT' : 'MORAL')}) appointed!`,
        'combo'
      );
      this.recalculateAll();
      return { ok: true, passed: true, oldChief, newChief, newAlign, passChance };
    } else {
      pi.lastHeadline = {
        type: 'anti_mayor',
        tag: 'CITY COUNCIL // VOTE FAILED',
        title: `CHIEF ${oldChief.toUpperCase()} SURVIVES MAYOR'S NO-CONFIDENCE VOTE!`,
        body: `Mayor ${this.mayorName}'s attempt to oust Chief ${oldChief} fell short in City Council (${Math.round(passChance * 100)}% odds), emboldening precinct leadership.`
      };
      this.addAlert(
        `📋 NO-CONFIDENCE VOTE FAILED (${Math.round(passChance * 100)}%): Chief ${oldChief} survived the City Council vote!`,
        'warn'
      );
      return { ok: true, passed: false, oldChief, passChance };
    }
  }

  pickRandomPoliceChiefName(exclude = '') {
    const pool = ['Mercer', 'Kowalski', 'Vargas', 'Stryker', 'Chen', 'Reyes', 'Calhoun', 'Hollis', 'Sato', 'Novak'];
    const filtered = pool.filter(n => n.toLowerCase() !== String(exclude || '').toLowerCase());
    return filtered[Math.floor(Math.random() * filtered.length)] || 'Kowalski';
  }

  // Business Man -> AI Police Chief interactions (unlocks Business Man Tablet POLICE tab)
  donateToPoliceEquipmentByBM() {
    const cost = 15000;
    if ((this.businessMoney || 0) < cost) {
      return { ok: false, reason: `Insufficient Personal Cash ($${cost.toLocaleString()} required).` };
    }
    if (!this.bmInfluence) this.bmInfluence = this.createDefaultBMInfluence();
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    this.businessMoney -= cost;
    this.bmInfluence.policeGoodwill = Math.min(100, (this.bmInfluence.policeGoodwill || 0) + 40);
    this.bmInfluence.totalInfluenceSpent = (this.bmInfluence.totalInfluenceSpent || 0) + cost;
    if (this.aiPoliceAlignment === 'good' && (this.businessStats?.corruptCount || 0) === 0) {
      this.policeInfluence.commercialEscorts = true;
      this.policeInfluence.commercialEscortsPaid = true;
      this.addAlert(`🚓 PRECINCT EQUIPMENT DONATION ($15k): Moral Chief ${this.policeChiefName} deployed Commercial Security Escorts (+12% business profit)!`, 'combo');
    } else {
      this.addAlert(`🚓 PRECINCT EQUIPMENT DONATION ($15k): Precinct goodwill raised to ${this.bmInfluence.policeGoodwill}/100.`, 'info');
    }
    this.recalculateAll();
    return { ok: true, goodwill: this.bmInfluence.policeGoodwill };
  }

  setBusinessPoliceProtectionPact(enabled) {
    if (!this.bmInfluence) this.bmInfluence = this.createDefaultBMInfluence();
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const corruptCount = this.businessStats?.corruptCount || 0;
    const cfg = CONFIG.POLICE_INFLUENCE?.protectionPact || { baseMonthlyIncome: 2000, perCorruptBizIncome: 400 };
    const cost = cfg.baseMonthlyIncome + corruptCount * cfg.perCorruptBizIncome;

    if (!enabled) {
      this.bmInfluence.policeProtectionPact = false;
      this.bmInfluence.policeProtectionPaid = false;
      this.policeInfluence.protectionPact = false;
      return { ok: true, enabled: false };
    }

    // Attempting to bribe an Honest AI Police Chief BACKFIRES -> Corrupt Failure Income Loss!
    if (this.playerRole === 'businessman' && this.aiPoliceAlignment !== 'corrupt') {
      this.triggerBusinessmanCorruptFailureLoss(`Moral Chief ${this.policeChiefName} publicly rejected ${this.businessmanName}'s protection bribe`);
      this.policeInfluence.lastHeadline = {
        type: 'anti_mayor',
        tag: 'BRIBERY ATTEMPT EXPOSED',
        title: `CHIEF ${this.policeChiefName.toUpperCase()} REJECTS ${this.businessmanName.toUpperCase()}'S PROTECTION BRIBE!`,
        body: `Honest Police Chief ${this.policeChiefName} exposed an attempted payoff from Executive ${this.businessmanName}, triggering -15% business income loss for 6 months!`
      };
      this.recalculateAll();
      return { ok: false, backfired: true, reason: `Moral Chief ${this.policeChiefName} rejected your bribe and went public! (-15% Business Income for 6 mo)` };
    }

    if ((this.businessMoney || 0) < cost) {
      return { ok: false, reason: `Insufficient Personal Cash ($${cost.toLocaleString()}/mo required).` };
    }
    this.businessMoney -= cost;
    this.policeMoney = (this.policeMoney || 0) + cost;
    this.bmInfluence.policeProtectionPact = true;
    this.bmInfluence.policeProtectionPaid = true;
    this.policeInfluence.protectionPact = true;
    this.addAlert(`🟣 PROTECTION PACT ACTIVE ($${cost.toLocaleString()}/mo): Corrupt Chief ${this.policeChiefName} will look the other way on your Corrupt shops.`, 'warn');
    this.recalculateAll();
    return { ok: true, enabled: true, cost };
  }

  // ==================== POLICE CHIEF INTER-ROLE INFLUENCE (EXCLUSIVELY CREDIBILITY OR EXCLUSIVELY FUNDS) ====================
  setPoliceInfluenceToggle(key, enabled) {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const pi = this.policeInfluence;
    const cfg = CONFIG.POLICE_INFLUENCE || {};

    if (key === 'endorseMayor') {
      const cost = cfg.endorseMayor?.credMonthly ?? 120;
      if (enabled) {
        if (!pi.endorseMayorPaid) {
          if ((this.policeCredibility || 0) < cost) {
            return { ok: false, reason: `Insufficient Credibility (${cost.toLocaleString()} ★/mo required).` };
          }
          this.policeCredibility -= cost;
          pi.endorseMayorPaid = true;
          this.policeMoralScore = (this.policeMoralScore ?? 10) + 5;
        }
        pi.endorseMayor = true;
      } else {
        pi.endorseMayor = false;
        if (pi.endorseMayorPaid) {
          this.policeCredibility += cost;
          pi.endorseMayorPaid = false;
        }
      }
      this.recalculateTotals();
      return { ok: true, checked: pi.endorseMayor };
    }

    if (key === 'commercialEscorts') {
      const cost = cfg.commercialEscorts?.credMonthly ?? 80;
      if (enabled) {
        if (!pi.commercialEscortsPaid) {
          if ((this.policeCredibility || 0) < cost) {
            return { ok: false, reason: `Insufficient Credibility (${cost.toLocaleString()} ★/mo required).` };
          }
          this.policeCredibility -= cost;
          pi.commercialEscortsPaid = true;
          this.policeMoralScore = (this.policeMoralScore ?? 10) + 4;
        }
        pi.commercialEscorts = true;
      } else {
        pi.commercialEscorts = false;
        if (pi.commercialEscortsPaid) {
          this.policeCredibility += cost;
          pi.commercialEscortsPaid = false;
        }
      }
      this.recalculateAll();
      return { ok: true, checked: pi.commercialEscorts };
    }

    if (key === 'buryCityHallTips') {
      pi.buryCityHallTips = Boolean(enabled);
      if (enabled) this.policeMoralScore = (this.policeMoralScore ?? 10) - 8;
      return { ok: true, checked: pi.buryCityHallTips };
    }

    if (key === 'protectionPact') {
      pi.protectionPact = Boolean(enabled);
      if (enabled) this.policeMoralScore = (this.policeMoralScore ?? 10) - 8;
      return { ok: true, checked: pi.protectionPact };
    }

    return { ok: false, reason: 'Unknown Police Influence directive.' };
  }

  // Lobby Mayor for a New 2x2 Police Station:
  // Either 1,000 Credibility (Clean) OR $50,000 Personal Funds (Corrupt) -> 10% base chance, tripled to 30% if same alignment!
  lobbyPoliceStation(currencyType = 'credibility') {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const pi = this.policeInfluence;
    const cfg = CONFIG.POLICE_INFLUENCE || {};
    const useCred = currencyType === 'credibility';

    if (useCred) {
      const cost = cfg.lobbyStationCred?.credCost ?? 1000;
      if ((this.policeCredibility || 0) < cost) {
        return { ok: false, reason: `Insufficient Credibility (${cost.toLocaleString()} ★ required).` };
      }
      this.policeCredibility -= cost;
      this.policeMoralScore = (this.policeMoralScore ?? 10) + 12;
    } else {
      const cost = cfg.lobbyStationFunds?.cashCost ?? 50000;
      if ((this.policeMoney || 0) < cost) {
        return { ok: false, reason: `Insufficient Personal Funds ($${cost.toLocaleString()} required).` };
      }
      this.policeMoney -= cost;
      this.policeMoralScore = (this.policeMoralScore ?? 10) - 18;
    }

    const chance = this.getPoliceLobbyStationChance();
    const chancePct = Math.round(chance * 100);
    const sameAlign = this.getPoliceAlignment() === this.getActiveMayorAlignment();
    const complied = Math.random() < chance;

    if (complied) {
      pi.lobbyFailStreak = 0;
      pi.pendingStationLobby = true;
      pi.stationLobbiesWon = (pi.stationLobbiesWon || 0) + 1;
      const builtPos = this.buildLobbiedPoliceStation();
      const sqTxt = builtPos ? ` at ${this.formatSquare(builtPos.x, builtPos.y)}` : ' on the next build cycle';
      pi.lastHeadline = {
        type: 'pro_mayor',
        tag: 'PRECINCT EXPANSION APPROVED',
        title: `NEW POLICE STATION APPROVED: Mayor ${this.mayorName} Grants Chief ${this.policeChiefName}'s Petition!`,
        body: `Following ${useCred ? 'a high-credibility public petition' : 'a quiet City Hall funding deal'}, Mayor ${this.mayorName} authorized a brand-new 2x2 Police Station${sqTxt} (+6 officers)!`
      };
      this.addAlert(
        `🚓 STATION LOBBY SUCCEEDED (${chancePct}%${sameAlign ? ' SAME ALIGNMENT 3×' : ''})! Mayor ${this.mayorName} built a new Police Station${sqTxt} (+6 officers)!`,
        'combo',
        builtPos || null
      );
      this.recalculateAll();
      return { ok: true, complied: true, chancePct, builtPos };
    } else {
      pi.lobbyFailStreak = (pi.lobbyFailStreak || 0) + 1;
      const nextChancePct = Math.round(this.getPoliceLobbyStationChance() * 100);
      this.addAlert(
        `📋 STATION LOBBY REJECTED (${chancePct}% chance${sameAlign ? ' • Same Alignment' : ''}): Mayor ${this.mayorName} declined. Momentum +5% -> next attempt ${nextChancePct}%!`,
        'warn'
      );
      return { ok: true, complied: false, chancePct, nextChancePct };
    }
  }

  buildLobbiedPoliceStation() {
    // Find an open 2x2 land parcel near a road (preferring higher-crime districts!)
    let best = null;
    let bestScore = -Infinity;
    for (let y = 4; y < this.size - 5; y++) {
      for (let x = 4; x < this.size - 5; x++) {
        let canFit = true;
        let crimeSum = 0;
        let touchesRoad = false;
        for (let dy = 0; dy < 2 && canFit; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const t = this.getTile(x + dx, y + dy);
            if (!t || t.terrain === 'river' || t.terrain === 'lake' || t.building) {
              canFit = false;
              break;
            }
            crimeSum += (t.crime || 0);
          }
        }
        if (!canFit) continue;
        for (let dy = -1; dy <= 2; dy++) {
          for (let dx = -1; dx <= 2; dx++) {
            if (dx >= 0 && dx < 2 && dy >= 0 && dy < 2) continue;
            const nt = this.getTile(x + dx, y + dy);
            if (this.isRoadSurface(nt)) touchesRoad = true;
          }
        }
        if (!touchesRoad) continue;
        const distInfo = this.getPoliceDistanceEffectiveness(x, y);
        const score = crimeSum + Math.min(20, distInfo.dist) * 2.5;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
    if (best) {
      const res = this.placeTool(best.x, best.y, 'police', true);
      if (res.ok) {
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const st = this.getTile(best.x + dx, best.y + dy);
            if (st) {
              st.undergroundPower = true;
              st.undergroundWater = true;
              st.powered = true;
              st.watered = true;
            }
          }
        }
        if (this.policeInfluence) this.policeInfluence.pendingStationLobby = false;
        this.recalculateAll();
        return best;
      }
    }
    return null;
  }

  impeachAIMayor(reasonText = 'sweeping City Hall corruption findings') {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const oldName = this.mayorName || 'Charles';
    const newName = this.pickRandomAIMayorName(oldName);
    const newAlign = Math.random() < 0.5 ? 'good' : 'corrupt';
    this.mayorName = newName;
    this.aiMayorAlignment = newAlign;
    this.activeCampaignOptions = {};
    this.paidThisMonth = {};
    this.campaignMonthsActive = {};
    if (this.mayorCommunity) {
      this.mayorCommunity.backroomDeal = false;
      this.mayorCommunity.permitFreeze = false;
      this.mayorCommunity.antiBusinessFakeNews = false;
    }
    this.policeInfluence.mayorImpeachments = (this.policeInfluence.mayorImpeachments || 0) + 1;
    this.policeInfluence.mayorBadPressMonths = 0;
    this.policeInfluence.lastHeadline = {
      type: 'anti_mayor',
      tag: '🔴 BREAKING NEWS // IMPEACHMENT',
      title: `MAYOR ${oldName.toUpperCase()} IMPEACHED & REMOVED FROM OFFICE!`,
      body: `Following ${reasonText} led by Chief ${this.policeChiefName || 'Mercer'}, City Council voted to remove Mayor ${oldName} immediately. Interim Mayor ${newName} (${newAlign === 'corrupt' ? 'Corrupt' : 'Moral'}) has been sworn in!`
    };
    this.addAlert(
      `⚖ BREAKING: Mayor ${oldName} IMPEACHED & REMOVED FROM OFFICE! New Mayor ${newName} (${(newAlign === 'corrupt' ? 'CORRUPT' : 'MORAL')}) sworn in at City Hall!`,
      'combo'
    );
    this.recalculateAll();
    return { oldName, newName, newAlign };
  }

  // Clean (Credibility ONLY): Investigate Mayor -> -15% Election Bad Press (6 mo) + Impeachment Hearing Vote (20% Ineligible Next Election)
  investigateMayorFromHQ(isAI = false) {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const pi = this.policeInfluence;
    const allCfg = CONFIG.POLICE_INFLUENCE || {};
    const cfg = allCfg.investigateMayor || { credCost: 250, badPressMonths: 6, votePenalty: 15, impeachIneligibleChance: 0.20 };
    if ((pi.mayorActionCooldownMonths || 0) > 0) {
      return { ok: false, reason: `Mayor action on cooldown (${pi.mayorActionCooldownMonths} mo remaining).` };
    }
    if ((this.policeCredibility || 0) < cfg.credCost) {
      return { ok: false, reason: `Insufficient Credibility (${cfg.credCost.toLocaleString()} ★ required).` };
    }
    this.policeCredibility -= cfg.credCost;
    this.policeMoralScore = (this.policeMoralScore ?? 10) + 10;
    pi.mayorActionCooldownMonths = allCfg.actionCooldownMonths ?? 6;
    // Non-stacking repeat: refreshes 6-month -15% bad press window without escalating penalty
    pi.mayorBadPressMonths = cfg.badPressMonths || 6;
    pi.mayorBadPressPlanted = false;

    const mc = this.mayorCommunity || {};
    const activeCorruptPol = Boolean(mc.backroomDeal || mc.permitFreeze || mc.antiBusinessFakeNews);
    const activeCorruptCamp = Object.keys(this.activeCampaignOptions || {}).some(id => {
      if (!this.activeCampaignOptions[id]) return false;
      const opt = this.getCampaignOptions().find(o => o.id === id);
      return opt && opt.category === 'corrupt';
    });
    const isCorrupt = this.getActiveMayorAlignment() === 'corrupt' || activeCorruptPol || activeCorruptCamp;

    // Impeachment Hearing Vote: 20% chance Mayor is deemed INELIGIBLE to run in the next election (non-stacking)
    const hearingChance = cfg.impeachIneligibleChance ?? 0.20;
    const deemedIneligible = Math.random() < hearingChance;
    if (deemedIneligible) {
      pi.mayorIneligibleNextElection = true;
      pi.mayorImpeachments = (pi.mayorImpeachments || 0) + 1;
    }

    // When Mayor is Corrupt, reports of City Hall corruption also risk emboldening criminals (+20% crime)
    let crimeSurged = false;
    if (isCorrupt && Math.random() < 0.45) {
      crimeSurged = true;
      this.triggerCorruptionCrimeSurge(`Reports of corruption in Mayor ${this.mayorName}'s office emboldened criminals`);
    }

    pi.lastHeadline = {
      type: 'anti_mayor',
      tag: deemedIneligible ? '🔴 IMPEACHMENT HEARING // BARRED FROM RE-ELECTION' : 'PRECINCT INVESTIGATION // -15% BAD PRESS',
      title: deemedIneligible
        ? `IMPEACHMENT VOTE: Mayor ${this.mayorName.toUpperCase()} Deemed INELIGIBLE to Run Next Election!`
        : `CITY HALL PROBE: Chief ${this.policeChiefName || 'Mercer'} Hits Mayor ${this.mayorName || 'Charles'} with -15% Bad Press!`,
      body: deemedIneligible
        ? `Following Chief ${this.policeChiefName}'s precinct probe, City Council held an impeachment hearing and voted (20% threshold) to bar Mayor ${this.mayorName} from seeking re-election, alongside -15% election damage!`
        : `Chief ${this.policeChiefName}'s formal probe triggered 6 months of severe bad press (-15% election vote damage) and an impeachment hearing—Mayor ${this.mayorName} narrowly kept ballot eligibility.`
    };
    this.addAlert(
      deemedIneligible
        ? `⚖ IMPEACHMENT HEARING VOTE PASSED: Mayor ${this.mayorName} is INELIGIBLE to run in the next election amid severe bad press!`
        : `🔍 MAYOR INVESTIGATION: Severe bad press hit City Hall and an impeachment hearing was held (Mayor survived eligibility vote).`,
      deemedIneligible ? 'combo' : (isAI && this.playerRole === 'mayor' ? 'danger' : 'info')
    );
    this.recalculateAll();
    return { ok: true, deemedIneligible, isCorrupt, crimeSurged };
  }

  // Corrupt (Personal Funds ONLY): Plant Evidence on Mayor -> 20% Backfire (+20% Crime Surge!) OR -15% Bad Press + Impeachment Hearing (20% Ineligible)
  plantEvidenceOnMayor(isAI = false) {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const pi = this.policeInfluence;
    const allCfg = CONFIG.POLICE_INFLUENCE || {};
    const cfg = allCfg.plantEvidenceMayor || { cashCost: 15000, badPressMonths: 6, votePenalty: 15, impeachIneligibleChance: 0.20 };
    if ((pi.mayorActionCooldownMonths || 0) > 0) {
      return { ok: false, reason: `Mayor action on cooldown (${pi.mayorActionCooldownMonths} mo remaining).` };
    }
    if ((this.policeMoney || 0) < cfg.cashCost) {
      return { ok: false, reason: `Insufficient Personal Funds ($${cfg.cashCost.toLocaleString()} required).` };
    }
    this.policeMoney -= cfg.cashCost;
    this.policeMoralScore = (this.policeMoralScore ?? 10) - 22;
    pi.mayorActionCooldownMonths = allCfg.actionCooldownMonths ?? 6;

    // 20% Backfire Risk: Unconfirmed reports of police corruption leak -> +20% citywide crime!
    if (Math.random() < (allCfg.plantBackfireChance ?? 0.20)) {
      this.policeCredibility = Math.max(0, (this.policeCredibility || 0) - 40);
      this.triggerCorruptionCrimeSurge(`Unconfirmed reports of Chief ${this.policeChiefName} planting evidence on City Hall emboldened criminals`);
      pi.lastHeadline = {
        type: 'pro_mayor',
        tag: '🚨 PRECINCT SCANDAL // BACKFIRE',
        title: `SETUP EXPOSED: Rumors of Planted Police Evidence Spark +20% Citywide Crime Wave!`,
        body: `Whistleblowers leaked Chief ${this.policeChiefName}'s attempt to plant evidence against Mayor ${this.mayorName}. The setup failed, costing the Chief -40 ★ Credibility while criminals surge across Metrovale!`
      };
      this.recalculateAll();
      return { ok: true, backfired: true, deemedIneligible: false, planted: true };
    }

    // Non-stacking repeat: refreshes 6-month -15% bad press window
    pi.mayorBadPressMonths = cfg.badPressMonths || 6;
    pi.mayorBadPressPlanted = true;

    const hearingChance = cfg.impeachIneligibleChance ?? 0.20;
    const deemedIneligible = Math.random() < hearingChance;
    if (deemedIneligible) {
      pi.mayorIneligibleNextElection = true;
      pi.mayorImpeachments = (pi.mayorImpeachments || 0) + 1;
    }

    // Corrupt precinct/mayor scandal still risks +20% crime surge
    let crimeSurged = false;
    if (Math.random() < 0.35) {
      crimeSurged = true;
      this.triggerCorruptionCrimeSurge(`Rumors surrounding the Mayor ${this.mayorName} corruption scandal emboldened street gangs`);
    }

    pi.lastHeadline = {
      type: 'anti_mayor',
      tag: deemedIneligible ? '🔴 IMPEACHMENT HEARING // BARRED FROM RE-ELECTION' : 'CITY HALL SCANDAL // -15% BAD PRESS',
      title: deemedIneligible
        ? `BOMBSHELL IMPEACHMENT: Mayor ${this.mayorName.toUpperCase()} Barred From Next Election!`
        : `BOMBSHELL FILES: "Incriminating" Ledger Deals Mayor ${this.mayorName || 'Charles'} -15% Election Hit!`,
      body: deemedIneligible
        ? `Planted precinct evidence triggered an emergency City Council impeachment hearing — Council voted to bar Mayor ${this.mayorName} from running in the next election!`
        : `Leaked precinct evidence ignited 6 months of severe bad press (-15% election damage), though Mayor ${this.mayorName} narrowly survived the impeachment eligibility vote.`
    };
    this.addAlert(
      deemedIneligible
        ? `🟣 PLANTED EVIDENCE IMPEACHMENT VOTE: Mayor ${this.mayorName} deemed INELIGIBLE for next election amid severe bad press!`
        : `🟣 EVIDENCE PLANTED ON MAYOR ${this.mayorName}: Severe bad press hit City Hall and an impeachment hearing was held!`,
      'warn'
    );
    this.recalculateAll();
    return { ok: true, backfired: false, deemedIneligible, planted: true, crimeSurged };
  }

  // Clean (Credibility ONLY): Investigate Business Man -> -20% Profit Loss (6 mo) + Fines + 35% Shutdown on Corrupt Businesses + Corrupt Failure Loss!
  investigateBusinessmanFromHQ(isAI = false) {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const pi = this.policeInfluence;
    const allCfg = CONFIG.POLICE_INFLUENCE || {};
    const cfg = allCfg.investigateBusiness || { credCost: 180, profitLossMonths: 6, finePerBiz: 3000, shutdownChance: 0.35 };
    if ((pi.bizActionCooldownMonths || 0) > 0) {
      return { ok: false, reason: `Business Man action on cooldown (${pi.bizActionCooldownMonths} mo remaining).` };
    }
    if ((this.policeCredibility || 0) < cfg.credCost) {
      return { ok: false, reason: `Insufficient Credibility (${cfg.credCost.toLocaleString()} ★ required).` };
    }
    this.policeCredibility -= cfg.credCost;
    this.policeMoralScore = (this.policeMoralScore ?? 10) + 10;
    pi.bizActionCooldownMonths = allCfg.actionCooldownMonths ?? 6;
    pi.bizProfitPenaltyMonths = cfg.profitLossMonths || 6;
    pi.bizPenaltyPlanted = false;

    let totalFines = 0;
    let shutdownCount = 0;
    let corruptFound = 0;

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const b = this.grid[y][x]?.building;
        if (!b || !b.ownedByPlayer || b.businessEthics !== 'corrupt') continue;
        corruptFound++;
        b.exposedCorruptByPolice = true;
        const fine = cfg.finePerBiz ?? 3000;
        this.businessMoney = Math.max(0, (this.businessMoney || 0) - fine);
        this.money += fine;
        totalFines += fine;
        if (Math.random() < (cfg.shutdownChance ?? 0.35)) {
          b.ownedByPlayer = false;
          b.loanBalance = 0;
          b.loanMonthlyPayment = 0;
          b.businessEthics = 'good';
          b.exposedCorruptByPolice = false;
          shutdownCount++;
        }
      }
    }

    if (corruptFound > 0) {
      this.triggerBusinessmanCorruptFailureLoss(`${corruptFound} corrupt holding(s) exposed during Chief ${this.policeChiefName}'s commerce raid`);
    }

    pi.bizFinesLevied = (pi.bizFinesLevied || 0) + totalFines;
    pi.bizShutdownsCount = (pi.bizShutdownsCount || 0) + shutdownCount;
    pi.lastHeadline = {
      type: 'anti_mayor',
      tag: 'PRECINCT COMMERCE CRACKDOWN',
      title: `BUSINESS RAIDS: Executive ${this.businessmanName || 'Vance'} Hit with -20% Profit Slump${shutdownCount > 0 ? ` & ${shutdownCount} Business Shutdown${shutdownCount === 1 ? '' : 's'}!` : '!'}`,
      body: `Chief ${this.policeChiefName || 'Mercer'} audited ${this.businessmanName}'s empire, levying $${totalFines.toLocaleString()} in fines${shutdownCount > 0 ? ` and revoking licenses on ${shutdownCount} corrupt property(ies)—forcing rebuy` : ''}.`
    };
    this.addAlert(
      `🔍 BUSINESS INVESTIGATION: Profits damaged, $${totalFines.toLocaleString()} fined across ${corruptFound} corrupt shop(s), ${shutdownCount} shut down!`,
      isAI && this.playerRole === 'businessman' ? 'danger' : 'combo'
    );
    this.recalculateAll();
    return { ok: true, corruptFound, totalFines, shutdownCount };
  }

  // Corrupt (Personal Funds ONLY): Plant Evidence on Business Man -> 20% Backfire (+20% Crime Surge!) OR -20% Profit Loss + Fines + 35% Shutdowns
  plantEvidenceOnBusinessman(isAI = false) {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const pi = this.policeInfluence;
    const allCfg = CONFIG.POLICE_INFLUENCE || {};
    const cfg = allCfg.plantEvidenceBusiness || { cashCost: 12000, profitLossMonths: 6, finePerBiz: 3000, shutdownChance: 0.35, maxTargets: 4 };
    if ((pi.bizActionCooldownMonths || 0) > 0) {
      return { ok: false, reason: `Business Man action on cooldown (${pi.bizActionCooldownMonths} mo remaining).` };
    }
    if ((this.policeMoney || 0) < cfg.cashCost) {
      return { ok: false, reason: `Insufficient Personal Funds ($${cfg.cashCost.toLocaleString()} required).` };
    }
    this.policeMoney -= cfg.cashCost;
    this.policeMoralScore = (this.policeMoralScore ?? 10) - 20;
    pi.bizActionCooldownMonths = allCfg.actionCooldownMonths ?? 6;

    // 20% Backfire Risk: Unconfirmed reports of police corruption leak -> +20% citywide crime!
    if (Math.random() < (allCfg.plantBackfireChance ?? 0.20)) {
      this.policeCredibility = Math.max(0, (this.policeCredibility || 0) - 40);
      this.triggerCorruptionCrimeSurge(`Unconfirmed reports of Chief ${this.policeChiefName} framing ${this.businessmanName}'s businesses emboldened criminals`);
      pi.lastHeadline = {
        type: 'anti_mayor',
        tag: '🚨 PRECINCT SCANDAL // BACKFIRE',
        title: `FRAMED RAID LEAKED: Police Corruption Reports Trigger +20% Crime Surge!`,
        body: `Security footage exposed Chief ${this.policeChiefName}'s attempt to plant contraband at ${this.businessmanName}'s properties. No shops were fined, Chief lost -40 ★, and criminals are surging!`
      };
      this.recalculateAll();
      return { ok: true, backfired: true, targeted: 0, totalFines: 0, shutdownCount: 0 };
    }

    pi.bizProfitPenaltyMonths = cfg.profitLossMonths || 6;
    pi.bizPenaltyPlanted = true;

    const ownedTiles = [];
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const b = this.grid[y][x]?.building;
        if (b && b.ownedByPlayer && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
          ownedTiles.push(this.grid[y][x]);
        }
      }
    }

    // Target up to maxTargets owned properties (works even on Honest businesses!)
    const targets = ownedTiles.slice(0, cfg.maxTargets ?? 4);
    let totalFines = 0;
    let shutdownCount = 0;
    for (const t of targets) {
      const b = t.building;
      const fine = cfg.finePerBiz ?? 3000;
      this.businessMoney = Math.max(0, (this.businessMoney || 0) - fine);
      this.money += fine;
      totalFines += fine;
      if (Math.random() < (cfg.shutdownChance ?? 0.35)) {
        b.ownedByPlayer = false;
        b.loanBalance = 0;
        b.loanMonthlyPayment = 0;
        b.businessEthics = 'good';
        b.exposedCorruptByPolice = false;
        shutdownCount++;
      }
    }

    pi.bizFinesLevied = (pi.bizFinesLevied || 0) + totalFines;
    pi.bizShutdownsCount = (pi.bizShutdownsCount || 0) + shutdownCount;
    pi.lastHeadline = {
      type: 'anti_mayor',
      tag: 'CONTRABAND SEIZURE // BUSINESS SCANDAL',
      title: `RAIDS ROCK ${this.businessmanName?.toUpperCase() || 'VANCE'}'S EMPIRE: -20% Profit Crash${shutdownCount > 0 ? ` & ${shutdownCount} Seized!` : '!'}`,
      body: `Contraband "discovered" during precinct sweeps resulted in $${totalFines.toLocaleString()} in fines and ${shutdownCount} forced shutdown(s) across ${this.businessmanName || 'Vance'}'s holdings.`
    };
    this.addAlert(
      `🟣 EVIDENCE PLANTED ON BUSINESS MAN: Profits damaged, $${totalFines.toLocaleString()} fined, ${shutdownCount} business(es) shut down!`,
      isAI && this.playerRole === 'businessman' ? 'danger' : 'warn'
    );
    this.recalculateAll();
    return { ok: true, backfired: false, targeted: targets.length, totalFines, shutdownCount };
  }

  billPoliceInfluenceForNewMonth() {
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const pi = this.policeInfluence;
    const cfg = CONFIG.POLICE_INFLUENCE || {};

    if ((pi.mayorBadPressMonths || 0) > 0) pi.mayorBadPressMonths--;
    if ((pi.bizProfitPenaltyMonths || 0) > 0) pi.bizProfitPenaltyMonths--;
    if ((pi.mayorActionCooldownMonths || 0) > 0) pi.mayorActionCooldownMonths--;
    if ((pi.bizActionCooldownMonths || 0) > 0) pi.bizActionCooldownMonths--;
    if ((pi.mayorNoConfidenceCooldownMonths || 0) > 0) pi.mayorNoConfidenceCooldownMonths--;
    if ((pi.corruptionCrimeSurgeMonths || 0) > 0) pi.corruptionCrimeSurgeMonths--;
    if ((pi.oversightPenaltyMonths || 0) > 0) pi.oversightPenaltyMonths--;

    // Clean monthly Credibility toggles + concrete payoffs for the Chief!
    pi.endorseMayorPaid = false;
    if (pi.endorseMayor) {
      const cost = cfg.endorseMayor?.credMonthly ?? 120;
      if ((this.policeCredibility || 0) >= cost) {
        this.policeCredibility -= cost;
        pi.endorseMayorPaid = true;
        pi.endorseMayorMonths = (pi.endorseMayorMonths || 0) + 1;
        this.policeMoralScore = (this.policeMoralScore ?? 10) + 2;
        // Precinct Grant bonus from supporting City Hall
        this.policeMoney = (this.policeMoney || 0) + (cfg.endorseMayor?.monthlyGrant ?? 500);
      } else {
        pi.endorseMayor = false;
        if (this.playerRole === 'police') this.addAlert('Public Safety Endorsement turned off (insufficient Credibility).', 'warn');
      }
    }

    pi.commercialEscortsPaid = false;
    if (pi.commercialEscorts) {
      const cost = cfg.commercialEscorts?.credMonthly ?? 80;
      if ((this.policeCredibility || 0) >= cost) {
        this.policeCredibility -= cost;
        pi.commercialEscortsPaid = true;
        this.policeMoralScore = (this.policeMoralScore ?? 10) + 2;
        // Civic Safety Rebate when Crime Grade is A or S
        const g = this.stats?.crimeGrade || 'B';
        if (g === 'S' || g === 'A') {
          this.policeCredibility += (cfg.commercialEscorts?.gradeASRebateCred ?? 20);
        }
      } else {
        pi.commercialEscorts = false;
        if (this.playerRole === 'police') this.addAlert('Commercial Security Escorts turned off (insufficient Credibility).', 'warn');
      }
    }

    // Corrupt monthly Personal Funds income pacts (exclusively Funds, shifts alignment corrupt!)
    if (this.playerRole === 'police') {
      if (pi.buryCityHallTips) {
        this.policeMoney = (this.policeMoney || 0) + (cfg.buryCityHallTips?.monthlyIncome ?? 2500);
        this.policeMoralScore = (this.policeMoralScore ?? 10) - 3;
      }
      if (pi.protectionPact) {
        const corruptCount = this.businessStats?.corruptCount || 0;
        const pay = (cfg.protectionPact?.baseMonthlyIncome ?? 2000) + corruptCount * (cfg.protectionPact?.perCorruptBizIncome ?? 400);
        this.policeMoney = (this.policeMoney || 0) + pay;
        this.policeMoralScore = (this.policeMoralScore ?? 10) - 3;
      }
    }

    // Precinct Oversight tracking: 3 consecutive Grade F months -> City Council No-Confidence Hearing!
    const grade = this.stats?.crimeGrade || 'B';
    if (this.playerRole === 'police') {
      if (grade === 'F') {
        pi.consecutiveFailCrimeMonths = (pi.consecutiveFailCrimeMonths || 0) + 1;
        const trig = CONFIG.POLICE_CHIEF?.oversightFailMonthsTrigger ?? 3;
        if (pi.consecutiveFailCrimeMonths >= trig && !pi.oversightHearingPending) {
          this.callMayorNoConfidenceOnChief(true);
        }
      } else {
        pi.consecutiveFailCrimeMonths = 0;
      }
    }
  }

  // ==================== POLICE CHIEF RUNNING FOR MAYOR CAMPAIGN (EXCLUSIVE CURRENCY TRACKS) ====================
  getPoliceCampaignOptions() {
    return [
      // Moral Track (Paid EXCLUSIVELY in ★ Credibility)
      { id: 'chief_town_halls', name: 'Neighborhood Safety Town Halls', category: 'moral', currency: 'credibility', cost: 40, monthlyMod: 0.50 },
      { id: 'chief_crime_record', name: 'Broadcast Precinct Crime Record', category: 'moral', currency: 'credibility', cost: 80, monthlyMod: 0.90 },
      { id: 'chief_civic_coalition', name: 'First-Responder & Civic Endorsements', category: 'moral', currency: 'credibility', cost: 140, monthlyMod: 1.35 },
      // Corrupt Track (Paid EXCLUSIVELY in $ Personal Funds)
      { id: 'chief_slush_ads', name: 'Dark-Money Attack Ads', category: 'corrupt', currency: 'funds', cost: 4000, monthlyMod: 0.70 },
      { id: 'chief_whisper_smear', name: 'Leak Precinct Dossiers on Incumbent', category: 'corrupt', currency: 'funds', cost: 7500, monthlyMod: 1.15 },
      { id: 'chief_ballot_muscle', name: 'Precinct Union Ballot Pressure', category: 'corrupt', currency: 'funds', cost: 12000, monthlyMod: 1.65 }
    ];
  }

  getActivePoliceCampaignCategory() {
    const opts = this.getPoliceCampaignOptions();
    for (const o of opts) {
      if (this.policeActiveCampaignOptions?.[o.id]) return o.category;
    }
    return null;
  }

  togglePoliceCampaignOption(optId, checked) {
    if (this.year % 2 !== 1) return { ok: false, reason: 'Campaign options are only active in odd election years.' };
    if (!this.playerRunningForMayor) return { ok: false, reason: 'Check "Run for Mayor" first.' };
    const opt = this.getPoliceCampaignOptions().find(o => o.id === optId);
    if (!opt) return { ok: false, reason: 'Unknown campaign option.' };
    if (!this.policeActiveCampaignOptions) this.policeActiveCampaignOptions = {};
    if (!this.policePaidThisMonth) this.policePaidThisMonth = {};

    const activeCat = this.getActivePoliceCampaignCategory();
    if (checked && activeCat && activeCat !== opt.category) {
      return { ok: false, reason: 'Moral (Credibility) and Corrupt (Funds) campaign tracks are mutually exclusive.' };
    }

    if (checked) {
      if (!this.policePaidThisMonth[opt.id]) {
        if (opt.currency === 'credibility') {
          if ((this.policeCredibility || 0) < opt.cost) {
            return { ok: false, reason: `Insufficient Credibility (${opt.cost} ★/mo required).` };
          }
          this.policeCredibility -= opt.cost;
          this.policeMoralScore = (this.policeMoralScore ?? 10) + 5;
        } else {
          if ((this.policeMoney || 0) < opt.cost) {
            return { ok: false, reason: `Insufficient Personal Funds ($${opt.cost.toLocaleString()}/mo required).` };
          }
          this.policeMoney -= opt.cost;
          this.policeMoralScore = (this.policeMoralScore ?? 10) - 8;
        }
        this.policePaidThisMonth[opt.id] = true;
      }
      this.policeActiveCampaignOptions[opt.id] = true;
    } else {
      this.policeActiveCampaignOptions[opt.id] = false;
      if (this.policePaidThisMonth[opt.id]) {
        if (opt.currency === 'credibility') this.policeCredibility += opt.cost;
        else this.policeMoney += opt.cost;
        this.policePaidThisMonth[opt.id] = false;
      }
    }
    return { ok: true, checked };
  }

  billActivePoliceCampaignOptionsForNewMonth() {
    if (!this.playerRunningForMayor || this.playerRole !== 'police') return;
    if (!this.policeActiveCampaignOptions) this.policeActiveCampaignOptions = {};
    if (!this.policePaidThisMonth) this.policePaidThisMonth = {};
    for (const opt of this.getPoliceCampaignOptions()) {
      if (!this.policeActiveCampaignOptions[opt.id]) continue;
      if (opt.currency === 'credibility') {
        if ((this.policeCredibility || 0) >= opt.cost) {
          this.policeCredibility -= opt.cost;
          this.policePaidThisMonth[opt.id] = true;
        } else {
          this.policeActiveCampaignOptions[opt.id] = false;
          this.policePaidThisMonth[opt.id] = false;
          this.addAlert(`Campaign option "${opt.name}" turned off (insufficient Credibility).`, 'warn');
        }
      } else {
        if ((this.policeMoney || 0) >= opt.cost) {
          this.policeMoney -= opt.cost;
          this.policePaidThisMonth[opt.id] = true;
          // Tier 3 Corrupt Campaign ("Precinct Union Ballot Pressure") carries a 10%/mo media leak risk -> +20% crime surge
          if (opt.id === 'chief_ballot_muscle' && Math.random() < 0.10) {
            this.triggerCorruptionCrimeSurge('Leaked Precinct Union ballot-pressure memos emboldened street gangs');
          }
        } else {
          this.policeActiveCampaignOptions[opt.id] = false;
          this.policePaidThisMonth[opt.id] = false;
          this.addAlert(`Campaign option "${opt.name}" turned off (insufficient Personal Funds).`, 'warn');
        }
      }
    }
  }

  getPoliceStationAtTile(gx, gy) {
    const stations = this.getPoliceStationsList();
    for (const st of stations) {
      if (gx >= st.x && gx < st.x + st.size && gy >= st.y && gy < st.y + st.size) {
        return st;
      }
    }
    return null;
  }

  findNearestRoadTile(gx, gy, maxDist = 5) {
    const startTile = this.getTile(gx, gy);
    if (this.isRoadSurface(startTile)) return { x: gx, y: gy };
    let best = null;
    let bestD = Infinity;
    for (let r = 1; r <= maxDist; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const nt = this.getTile(gx + dx, gy + dy);
          if (this.isRoadSurface(nt)) {
            const d = Math.hypot(dx, dy);
            if (d < bestD) {
              bestD = d;
              best = { x: nt.x, y: nt.y };
            }
          }
        }
      }
      if (best) return best;
    }
    return { x: gx, y: gy };
  }

  findStationRoadAnchor(station) {
    if (!station) return null;
    const candidates = [];
    const sz = station.size || 2;
    // Check perimeter tiles touching the Police Station (preferring south/front road)
    for (let dy = -1; dy <= sz; dy++) {
      for (let dx = -1; dx <= sz; dx++) {
        if (dx >= 0 && dx < sz && dy >= 0 && dy < sz) continue;
        if ((dx === -1 || dx === sz) && (dy === -1 || dy === sz)) continue;
        const tx = station.x + dx;
        const ty = station.y + dy;
        const t = this.getTile(tx, ty);
        if (this.isRoadSurface(t)) {
          const priority = dy === sz ? 0 : (dx === sz || dx === -1 ? 1 : 2);
          candidates.push({ x: tx, y: ty, priority });
        }
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => a.priority - b.priority);
      return { x: candidates[0].x, y: candidates[0].y };
    }
    return this.findNearestRoadTile(Math.round(station.cx), Math.round(station.cy), 6);
  }

  // BFS shortest path along surface roads between two grid tiles (graceful fallback if disconnected)
  computeRoadPath(startX, startY, endX, endY) {
    if (startX === endX && startY === endY) return [{ x: startX, y: startY }];
    const key = (x, y) => `${x},${y}`;
    const startKey = key(startX, startY);
    const endKey = key(endX, endY);
    const visited = new Set([startKey]);
    const parent = new Map();
    const queue = [{ x: startX, y: startY }];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let found = false;

    while (queue.length > 0) {
      const cur = queue.shift();
      for (const [dx, dy] of dirs) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const nk = key(nx, ny);
        if (visited.has(nk)) continue;
        const nt = this.getTile(nx, ny);
        if (!nt) continue;
        if (nk === endKey) {
          parent.set(nk, cur);
          found = true;
          break;
        }
        if (!this.isRoadSurface(nt)) continue;
        visited.add(nk);
        parent.set(nk, cur);
        queue.push({ x: nx, y: ny });
      }
      if (found) break;
    }

    if (found) {
      const path = [{ x: endX, y: endY }];
      let k = endKey;
      while (parent.has(k)) {
        const prev = parent.get(k);
        path.push({ x: prev.x, y: prev.y });
        k = key(prev.x, prev.y);
      }
      path.reverse();
      return path;
    }

    // Fallback straight Manhattan path if roads aren't yet connected
    const fallback = [{ x: startX, y: startY }];
    let cx = startX;
    let cy = startY;
    while (cx !== endX) {
      cx += cx < endX ? 1 : -1;
      fallback.push({ x: cx, y: cy });
    }
    while (cy !== endY) {
      cy += cy < endY ? 1 : -1;
      fallback.push({ x: cx, y: cy });
    }
    return fallback;
  }

  buildBeatRouteFromPoints(station, waypoints = [], closeToStation = true) {
    const anchor = this.findStationRoadAnchor(station);
    if (!anchor) return null;
    const routeTiles = [{ x: anchor.x, y: anchor.y }];
    let prev = anchor;
    for (const wp of waypoints) {
      const seg = this.computeRoadPath(prev.x, prev.y, wp.x, wp.y);
      for (let i = 1; i < seg.length; i++) routeTiles.push(seg[i]);
      prev = wp;
    }
    if (closeToStation && waypoints.length > 0) {
      const retSeg = this.computeRoadPath(prev.x, prev.y, anchor.x, anchor.y);
      for (let i = 1; i < retSeg.length; i++) routeTiles.push(retSeg[i]);
    }
    const cfg = CONFIG.POLICE_CHIEF || {};
    const tilesPerDay = cfg.patrolTilesPerDay ?? 5.0;
    const totalTiles = Math.max(1, routeTiles.length - 1);
    const estLoopDays = Math.round((totalTiles / tilesPerDay) * 10) / 10;
    let effSum = 0;
    for (const pt of routeTiles) {
      effSum += this.getPoliceDistanceEffectiveness(pt.x, pt.y).effectiveness;
    }
    const avgEffPct = Math.round((effSum / Math.max(1, routeTiles.length)) * 100);
    return { anchor, routeTiles, totalTiles, estLoopDays, avgEffPct };
  }

  createPolicePatrolBeat(station, waypoints = []) {
    if (!station) return { ok: false, reason: 'Select an operational Police Station to start the patrol beat.' };
    if (!Array.isArray(waypoints) || waypoints.length === 0) {
      return { ok: false, reason: 'Click at least one road waypoint before returning to the station.' };
    }
    const summary = this.getPoliceStaffSummary();
    if (summary.availableStaff < 1) {
      return {
        ok: false,
        reason: `No available officers (${summary.assignedStaff}/${summary.totalStaff} deployed). Recall a unit or wait for more Police Stations.`
      };
    }

    const built = this.buildBeatRouteFromPoints(station, waypoints, true);
    if (!built || built.routeTiles.length < 2) {
      return { ok: false, reason: 'Unable to build a valid road loop from this station.' };
    }

    if (!Array.isArray(this.policeAssignments)) this.policeAssignments = [];
    const existingBeats = this.policeAssignments.filter(a => a.type === 'patrol').length;
    const beatObj = {
      id: `pa_${this.policeNextId++}`,
      type: 'patrol',
      mode: 'beat_loop',
      name: `BEAT-${existingBeats + 1}`,
      stationX: station.x,
      stationY: station.y,
      stationCx: station.cx,
      stationCy: station.cy,
      x: built.anchor.x,
      y: built.anchor.y,
      waypoints: waypoints.map(w => ({ x: w.x, y: w.y })),
      routeTiles: built.routeTiles,
      estLoopDays: built.estLoopDays,
      officers: 1,
      cruisers: [
        {
          routePos: 0,
          posX: built.routeTiles[0].x,
          posY: built.routeTiles[0].y,
          lastTileIdx: 0,
          trail: []
        }
      ],
      assignedDay: this.tickCount
    };

    this.policeAssignments.push(beatObj);
    // Initial sweep at the starting station anchor so the Crime Map immediately responds
    this.stampCruiserSweepAt(built.anchor.x, built.anchor.y);
    this.recalculateAll();
    this.addAlert(
      `🛡 ${beatObj.name} DISPATCHED from ${this.formatSquare(station.x, station.y)} (${built.totalTiles} road tiles • ~${built.estLoopDays}d/loop • ${built.avgEffPct}% avg eff.)`,
      'info',
      { x: built.anchor.x, y: built.anchor.y }
    );
    return { ok: true, assignment: beatObj };
  }

  addOfficerToPatrolBeat(assignmentId) {
    const summary = this.getPoliceStaffSummary();
    if (summary.availableStaff < 1) {
      return { ok: false, reason: 'No available officers to add to this patrol beat.' };
    }
    const beat = (this.policeAssignments || []).find(a => a.id === assignmentId && a.type === 'patrol');
    if (!beat) return { ok: false, reason: 'Patrol beat not found.' };
    beat.officers = (beat.officers || 1) + 1;
    const len = Math.max(1, (beat.routeTiles || []).length - 1);
    beat.cruisers = [];
    for (let i = 0; i < beat.officers; i++) {
      const startPos = (i * len) / beat.officers;
      const idx = Math.floor(startPos) % Math.max(1, (beat.routeTiles || []).length);
      const pt = (beat.routeTiles && beat.routeTiles[idx]) ? beat.routeTiles[idx] : { x: beat.x, y: beat.y };
      beat.cruisers.push({
        routePos: startPos,
        posX: pt.x,
        posY: pt.y,
        lastTileIdx: idx,
        trail: []
      });
      this.stampCruiserSweepAt(pt.x, pt.y);
    }
    this.recalculateAll();
    return { ok: true, assignment: beat };
  }

  stampCruiserSweepAt(tx, ty) {
    const cfg = CONFIG.POLICE_CHIEF || {};
    const rad = cfg.patrolSweepRadius ?? 3;
    const days = cfg.patrolDurationDays ?? 7;
    const { effectiveness } = this.getPoliceDistanceEffectiveness(tx, ty);
    const pi = this.policeInfluence || {};
    const escortsActive = Boolean(pi.commercialEscorts && pi.commercialEscortsPaid);
    const commBonus = escortsActive ? (CONFIG.POLICE_INFLUENCE?.commercialEscorts?.commPatrolBonus ?? 0.15) : 0;
    if (!this.policeTilePatrol) this.policeTilePatrol = {};
    this.applyRadialEffect(tx, ty, rad, (nt) => {
      const key = `${nt.x},${nt.y}`;
      const prev = this.policeTilePatrol[key];
      const isComm = nt.building && nt.building.zoneType === 'comm';
      const tileEff = Math.min(1.0, effectiveness + (isComm ? commBonus : 0));
      const nextEff = prev && prev.daysLeft >= days ? Math.max(prev.effectiveness, tileEff) : tileEff;
      this.policeTilePatrol[key] = { daysLeft: days, effectiveness: nextEff };
    });
  }

  // Smooth real-time movement for all Police Patrol Cruisers (both Player Chief & Autonomous AI Chief!)
  stepMovingPatrols(dt, speedMultiplier = 1) {
    if (!speedMultiplier || speedMultiplier <= 0) return;
    if (!Array.isArray(this.policeAssignments) || this.policeAssignments.length === 0) return;
    const cfg = CONFIG.POLICE_CHIEF || {};
    const speedBonus = this.policeUpgrades?.interceptorCruisers ? (CONFIG.POLICE_UPGRADES?.interceptorCruisers?.patrolSpeedBonus ?? 1.5) : 0;
    const tilesPerDay = (cfg.patrolTilesPerDay ?? 5.0) + speedBonus;
    const baseStepInterval = 1.35; // 1 in-game day = 1.35s at 1x speed (matches main.js)
    const tilesPerSec = (tilesPerDay / baseStepInterval) * speedMultiplier;
    const step = tilesPerSec * dt;

    for (const a of (this.policeAssignments || [])) {
      if (a.type !== 'patrol') continue;
      if (!Array.isArray(a.routeTiles) || a.routeTiles.length < 2) continue;
      const loopLen = a.routeTiles.length - 1;

      // Ensure cruisers array matches officer count (handles loaded legacy saves gracefully)
      if (!Array.isArray(a.cruisers) || a.cruisers.length !== (a.officers || 1)) {
        a.cruisers = [];
        const n = Math.max(1, a.officers || 1);
        for (let i = 0; i < n; i++) {
          const sp = (i * loopLen) / n;
          const idx = Math.floor(sp) % a.routeTiles.length;
          a.cruisers.push({
            routePos: sp,
            posX: a.routeTiles[idx].x,
            posY: a.routeTiles[idx].y,
            lastTileIdx: idx,
            trail: []
          });
        }
      }

      for (const c of a.cruisers) {
        c.routePos = (c.routePos + step) % loopLen;
        const idx = Math.floor(c.routePos);
        const frac = c.routePos - idx;
        const p0 = a.routeTiles[idx];
        const p1 = a.routeTiles[(idx + 1) % a.routeTiles.length];
        c.posX = p0.x + (p1.x - p0.x) * frac;
        c.posY = p0.y + (p1.y - p0.y) * frac;

        if (idx !== c.lastTileIdx) {
          if (!Array.isArray(c.trail)) c.trail = [];
          c.trail.unshift({ x: p0.x, y: p0.y });
          if (c.trail.length > 7) c.trail.length = 7;
          c.lastTileIdx = idx;
          this.stampCruiserSweepAt(p0.x, p0.y);
          this.policeNeedsOverlayRefresh = true;
        }
      }
    }

    if (this.policeNeedsOverlayRefresh) {
      this.policeOverlayRefreshAccum = (this.policeOverlayRefreshAccum || 0) + dt;
      if (this.policeOverlayRefreshAccum >= 0.35) {
        this.policeOverlayRefreshAccum = 0;
        this.policeNeedsOverlayRefresh = false;
        this.recalculateOverlays();
        this.recalculateTotals();
      }
    }
  }

  getPoliceStationsList() {
    const stations = [];
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (!t.building || t.building.id !== 'police') continue;
        if ((t.building.size || 1) > 1 && !t.building.isOrigin) continue;
        const sz = t.building.size || 1;
        const online = this.isBuildingOperational(t);
        stations.push({
          x,
          y,
          size: sz,
          cx: x + (sz - 1) * 0.5,
          cy: y + (sz - 1) * 0.5,
          online
        });
      }
    }
    return stations;
  }

  getPoliceStaffSummary() {
    const cfg = CONFIG.POLICE_CHIEF || {};
    const perStation = cfg.officersPerStation ?? 6;
    const stations = this.getPoliceStationsList();
    const onlineStations = stations.filter(s => s.online).length;
    const totalStations = stations.length;
    const rawStaff = Math.max(onlineStations > 0 ? onlineStations * perStation : (totalStations > 0 ? perStation : 0), 0);
    const censureCut = (this.policeInfluence?.oversightPenaltyMonths || 0) > 0 ? 1 : 0;
    const totalStaff = Math.max(rawStaff > 0 ? 1 : 0, rawStaff - censureCut);

    let patrolOfficers = 0;
    let investigateOfficers = 0;
    for (const a of (this.policeAssignments || [])) {
      const n = Math.max(1, a.officers || 1);
      if (a.type === 'investigate') investigateOfficers += n;
      else patrolOfficers += n;
    }
    const assignedStaff = patrolOfficers + investigateOfficers;
    const availableStaff = Math.max(0, totalStaff - assignedStaff);
    return {
      totalStations,
      onlineStations,
      totalStaff,
      patrolOfficers,
      investigateOfficers,
      assignedStaff,
      availableStaff
    };
  }

  // Distance-based effectiveness from the nearest Police Station (100% within 6 squares, decaying to 25% far away)
  getPoliceDistanceEffectiveness(x, y) {
    const cfg = CONFIG.POLICE_CHIEF || {};
    const stations = this.getPoliceStationsList();
    if (stations.length === 0) {
      return { dist: 99, effectiveness: cfg.minEffectiveness ?? 0.25, nearestStation: null };
    }
    const pool = stations.some(s => s.online) ? stations.filter(s => s.online) : stations;
    let bestDist = Infinity;
    let nearest = null;
    for (const st of pool) {
      const d = Math.hypot(x - st.cx, y - st.cy);
      if (d < bestDist) {
        bestDist = d;
        nearest = st;
      }
    }
    const gridBonus = this.policeUpgrades?.dispatchGrid ? (CONFIG.POLICE_UPGRADES?.dispatchGrid?.fullEffDistBonus ?? 3) : 0;
    const fullDist = (cfg.fullEffDist ?? 6) + gridBonus;
    const decay = cfg.effDecayPerTile ?? 0.025;
    const minEff = cfg.minEffectiveness ?? 0.25;
    let eff = Math.max(minEff, Math.min(1.0, 1.0 - Math.max(0, bestDist - fullDist) * decay));
    if (nearest && !nearest.online) eff = Math.max(minEff, eff * 0.5);
    return {
      dist: Math.round(bestDist * 10) / 10,
      effectiveness: Math.round(eff * 100) / 100,
      nearestStation: nearest
    };
  }

  assignPoliceOfficer(x, y, type = 'patrol') {
    const tile = this.getTile(x, y);
    if (!tile) return { ok: false, reason: 'Invalid tile.' };
    const summary = this.getPoliceStaffSummary();
    if (summary.availableStaff < 1) {
      return {
        ok: false,
        reason: `No available officers (${summary.assignedStaff}/${summary.totalStaff} deployed). Recall an officer or wait for more Police Stations.`
      };
    }

    const kind = type === 'investigate' ? 'investigate' : 'patrol';
    if (!Array.isArray(this.policeAssignments)) this.policeAssignments = [];
    let existing = this.policeAssignments.find(a => a.x === x && a.y === y && a.type === kind);
    if (existing) {
      existing.officers = (existing.officers || 1) + 1;
    } else {
      existing = {
        id: `pa_${this.policeNextId++}`,
        type: kind,
        x,
        y,
        officers: 1,
        progress: 0,
        assignedDay: this.tickCount
      };
      this.policeAssignments.push(existing);
    }

    // Immediate patrol sweep when assigning a patrol officer so the Crime Map updates right away!
    if (kind === 'patrol') {
      this.applyPatrolSweepFromAssignment(existing);
    }

    this.recalculateAll();
    return { ok: true, assignment: existing };
  }

  applyPatrolSweepFromAssignment(assignment) {
    const cfg = CONFIG.POLICE_CHIEF || {};
    const baseRad = cfg.patrolRadius ?? 6;
    const rad = Math.min(9, baseRad + Math.max(0, (assignment.officers || 1) - 1));
    const days = cfg.patrolDurationDays ?? 7;
    const { effectiveness } = this.getPoliceDistanceEffectiveness(assignment.x, assignment.y);
    if (!this.policeTilePatrol) this.policeTilePatrol = {};

    this.applyRadialEffect(assignment.x, assignment.y, rad, (nt) => {
      const key = `${nt.x},${nt.y}`;
      const prev = this.policeTilePatrol[key];
      const nextEff = prev && prev.daysLeft > 0 ? Math.max(prev.effectiveness, effectiveness) : effectiveness;
      this.policeTilePatrol[key] = { daysLeft: days, effectiveness: nextEff };
    });
  }

  recallPoliceAssignment(assignmentId, removeOne = false) {
    if (!Array.isArray(this.policeAssignments)) return { ok: false };
    const idx = this.policeAssignments.findIndex(a => a.id === assignmentId);
    if (idx === -1) return { ok: false };
    const target = this.policeAssignments[idx];
    if (removeOne && (target.officers || 1) > 1) {
      target.officers -= 1;
      if (target.type === 'patrol' && Array.isArray(target.cruisers) && target.cruisers.length > target.officers) {
        target.cruisers.pop();
      }
    } else {
      this.policeAssignments.splice(idx, 1);
    }
    this.recalculateAll();
    return { ok: true };
  }

  recallPoliceAtTile(x, y, type = null) {
    if (!Array.isArray(this.policeAssignments)) return { ok: false };
    const before = this.policeAssignments.length;
    this.policeAssignments = this.policeAssignments.filter(a => {
      if (a.x !== x || a.y !== y) return true;
      if (type && a.type !== type) return true;
      return false;
    });
    if (this.policeAssignments.length !== before) {
      this.recalculateAll();
      return { ok: true };
    }
    return { ok: false };
  }

  // Daily Police Chief operations: patrol decay, 2-year crackdown timers, crime heat decay, detective scouting & 4-tab case progression
  stepPoliceChiefOperations() {
    if (this.playerRole !== 'police') return;
    const cfg = CONFIG.POLICE_CHIEF || {};

    // 1. Decrement 7-day patrol timers across the city
    if (!this.policeTilePatrol) this.policeTilePatrol = {};
    for (const key of Object.keys(this.policeTilePatrol)) {
      const entry = this.policeTilePatrol[key];
      entry.daysLeft = (entry.daysLeft || 0) - 1;
      if (entry.daysLeft <= 0) {
        delete this.policeTilePatrol[key];
      }
    }

    // 2. Decrement 2-year (720-day) Repeat Offender crime suppression circles
    if (Array.isArray(this.policeSuppressionZones)) {
      for (let i = this.policeSuppressionZones.length - 1; i >= 0; i--) {
        const z = this.policeSuppressionZones[i];
        z.daysRemaining = (z.daysRemaining || 0) - 1;
        if (z.daysRemaining <= 0) {
          this.addAlert(
            `2-year crime reduction circle around ${this.formatSquare(z.x, z.y)} has expired (${z.label || 'Repeat Offender'}).`,
            'warn',
            { x: z.x, y: z.y }
          );
          this.policeSuppressionZones.splice(i, 1);
        }
      }
    }

    // 2.5 Decrement temporary Crime Heat Zones (bribe blowback or blown Stage 3 stings)
    if (Array.isArray(this.policeCrimeHeatZones)) {
      for (let i = this.policeCrimeHeatZones.length - 1; i >= 0; i--) {
        const hz = this.policeCrimeHeatZones[i];
        hz.daysRemaining = (hz.daysRemaining || 0) - 1;
        if (hz.daysRemaining <= 0) {
          this.policeCrimeHeatZones.splice(i, 1);
        }
      }
    }

    // 3. Enforce staff cap if a station went offline or was demolished
    const summary = this.getPoliceStaffSummary();
    if (summary.assignedStaff > summary.totalStaff && Array.isArray(this.policeAssignments)) {
      let excess = summary.assignedStaff - summary.totalStaff;
      while (excess > 0 && this.policeAssignments.length > 0) {
        const last = this.policeAssignments[this.policeAssignments.length - 1];
        if ((last.officers || 1) > 1) {
          last.officers -= 1;
          if (last.type === 'patrol' && Array.isArray(last.cruisers) && last.cruisers.length > last.officers) {
            last.cruisers.pop();
          }
        } else {
          this.policeAssignments.pop();
        }
        excess--;
      }
    }

    // 4. Keep static legacy patrol pins sweeping if loaded from an older save; moving loop patrols sweep via stepMovingPatrols()
    for (const a of (this.policeAssignments || [])) {
      if (a.type === 'patrol' && a.mode !== 'beat_loop') {
        this.applyPatrolSweepFromAssignment(a);
      }
    }

    // 5. Advance active 4-tab cases currently doing field work between Tabs 1 -> 2 -> 3
    const baseStageDays = cfg.stageFieldDays || [4, 5, 5];
    const labReduction = this.policeUpgrades?.forensicsLab ? (CONFIG.POLICE_UPGRADES?.forensicsLab?.stageDaysReduction ?? 1) : 0;
    const stageDays = baseStageDays.map(d => Math.max(2, d - labReduction));
    if (!Array.isArray(this.policePendingCases)) this.policePendingCases = [];
    for (const c of this.policePendingCases) {
      if (c.status !== 'field_work') continue;
      const linkedAssign = (this.policeAssignments || []).find(a => a.id === c.assignmentId && a.type === 'investigate');
      const officerCount = linkedAssign ? Math.max(1, linkedAssign.officers || 1) : 1;
      const { effectiveness } = this.getPoliceDistanceEffectiveness(c.x, c.y);
      const nextStageIdx = Math.min(2, c.maxUnlockedStage || 1); // 1 -> Stage 2, 2 -> Stage 3
      const baseDays = stageDays[nextStageIdx] || 5;
      const dailyGain = (100 / baseDays) * (0.55 + 0.65 * effectiveness) * (1 + (officerCount - 1) * 0.45);
      c.fieldProgress = Math.min(100, (c.fieldProgress || 0) + dailyGain);

      if (c.fieldProgress >= 100) {
        c.fieldProgress = 0;
        c.maxUnlockedStage = Math.min(3, (c.maxUnlockedStage || 1) + 1);
        c.status = 'awaiting_chief';
        const tabLabel = c.maxUnlockedStage === 2 ? 'TAB 2 (FOLLOW-UP CLUE)' : 'TAB 3 (FINAL STRATEGY)';
        this.addAlert(
          `📋 DETECTIVE RETURNED — ${tabLabel} READY on "${c.title}" at ${this.formatSquare(c.x, c.y)}! Open Case Files to direct the next move.`,
          'combo',
          { x: c.x, y: c.y }
        );
      }
    }

    // 6. Advance Detective scouting to open NEW 4-tab cases (1 active case per detective post at a time)
    const invRad = cfg.investigationRadius ?? 6;
    for (const a of (this.policeAssignments || [])) {
      if (a.type !== 'investigate') continue;
      const activeForPost = this.policePendingCases.some(c => c.assignmentId === a.id);
      if (activeForPost) continue;

      const { effectiveness } = this.getPoliceDistanceEffectiveness(a.x, a.y);
      const scoutDays = stageDays[0] || 4;
      const gain = (100 / scoutDays) * (0.55 + 0.65 * effectiveness) * (1 + (Math.max(1, a.officers || 1) - 1) * 0.45);
      a.progress = (a.progress || 0) + gain;

      if (a.progress >= 100) {
        a.progress = 0;
        if (this.policePendingCases.length >= 6) continue;
        this.triggerInvestigationDiscovery(a, invRad, effectiveness);
      }
    }

    // 6.5 High-Crime Crisis Event: Spawn a "Most Wanted" Syndicate Boss case when city crime exceeds 45%
    const mwThreshold = cfg.mostWantedCrimeThreshold ?? 45;
    if ((this.stats?.avgCrime || 0) > mwThreshold && this.tickCount % 25 === 0) {
      const hasBoss = this.policePendingCases.some(c => c.isMostWanted);
      if (!hasBoss && this.policePendingCases.length < 6) {
        let worstTile = null;
        for (let y = 3; y < this.size - 3; y++) {
          for (let x = 3; x < this.size - 3; x++) {
            const t = this.grid[y][x];
            if (t.building && t.building.category === 'zones' && (!worstTile || t.crime > worstTile.crime)) {
              worstTile = t;
            }
          }
        }
        if (worstTile) {
          const sq = this.formatSquare(worstTile.x, worstTile.y);
          const puzzle = typeof window.buildPoliceInvestigationCase === 'function'
            ? window.buildPoliceInvestigationCase('repeat_offender', { sector: sq, recentTemplateIds: this.policeRecentTemplates || [] })
            : null;
          const bossCase = {
            id: `case_${this.policeNextId++}`,
            assignmentId: 'most_wanted_crisis',
            kind: 'repeat_offender',
            isMostWanted: true,
            title: `🚨 MOST WANTED SYNDICATE: ${puzzle ? puzzle.offenderLabel : 'Iron Ghost Kingpin'} (${sq})`,
            offenderLabel: puzzle ? `${puzzle.offenderLabel} (Most Wanted)` : 'Most Wanted Syndicate Boss',
            x: worstTile.x,
            y: worstTile.y,
            maxUnlockedStage: 1,
            status: 'awaiting_chief',
            fieldProgress: 0,
            stages: puzzle ? puzzle.stages : [],
            stage4: puzzle ? puzzle.stage4 : { arrestSummary: 'Locking up this kingpin triggers a massive 3-year -25% crackdown!', bribeOfferFlavor: 'Massive $20,000 underworld payoff—at the cost of severe 30-day crime heat.' },
            credibilityGain: 160,
            bribeAmount: 20000,
            credibilityPenaltyOnBribe: 30,
            crimeReductionRadius: 12,
            crimeReductionPct: 0.25,
            durationDays: 1080, // 3 years!
            createdTick: this.tickCount
          };
          this.policePendingCases.push(bossCase);
          this.addAlert(
            `🚨 MOST WANTED CRISIS at ${sq}: City crime topped ${mwThreshold}%! Crack "${bossCase.title}" for +160 ★ & 3-yr -25% crackdown (or $20k bribe)!`,
            'danger',
            { x: worstTile.x, y: worstTile.y }
          );
        }
      }
    }

    // 7. Monthly Chief salary & uncapped Credibility standing tied to City Crime Control Grade
    if (this.day === 1) {
      this.policeMoney = (this.policeMoney || 0) + (cfg.monthlySalary ?? 1200);
      const grade = this.stats.crimeGrade || 'B';
      let credDelta = 0;
      if (grade === 'S') credDelta = 30;
      else if (grade === 'A') credDelta = 20;
      else if (grade === 'B') credDelta = 10;
      else if (grade === 'D') credDelta = -10;
      else if (grade === 'F') credDelta = -20;
      if (credDelta !== 0) {
        this.policeCredibility = Math.max(0, (this.policeCredibility || 0) + credDelta);
      }
    }
  }

  // ==================== AUTONOMOUS AI POLICE CHIEF (GOOD VS CORRUPT — ACTIVE WHEN PLAYER IS MAYOR OR BUSINESS MAN) ====================
  evaluateAIPoliceStance() {
    const chiefGood = this.aiPoliceAlignment !== 'corrupt';
    const mayorAlign = this.getActiveMayorAlignment();
    const bmCorruptCount = this.businessStats?.corruptCount || 0;
    const avgCrime = this.stats?.avgCrime || 0;

    if (this.playerRole === 'mayor') {
      if (chiefGood) {
        if (mayorAlign === 'corrupt') return 'hostile';
        if (avgCrime >= 32) return 'watchdog';
        return 'ally';
      } else {
        if (mayorAlign === 'corrupt' || this.policeInfluence?.buryCityHallTips) return 'ally';
        if (avgCrime >= 40) return 'watchdog';
        return 'hostile';
      }
    } else {
      // Player is Business Man
      if (chiefGood) {
        if (bmCorruptCount > 0) return 'hostile';
        if ((this.bmInfluence?.policeGoodwill || 0) >= 35) return 'ally';
        return 'watchdog';
      } else {
        if (this.bmInfluence?.policeProtectionPact && this.bmInfluence?.policeProtectionPaid) return 'ally';
        return 'hostile';
      }
    }
  }

  aiPoliceAutoAssignBeats() {
    const stations = this.getPoliceStationsList();
    if (stations.length === 0) return;
    const summary = this.getPoliceStaffSummary();
    const totalStaff = summary.totalStaff;
    if (totalStaff <= 0) return;

    const chiefGood = this.aiPoliceAlignment !== 'corrupt';
    // Good AI Chief allocates ~65% to Patrols / ~35% Detectives; Corrupt allocates ~35% Patrols / ~65% Detectives (bribe hunting!)
    const targetPatrols = Math.max(1, Math.round(totalStaff * (chiefGood ? 0.65 : 0.35)));
    const targetDetectives = Math.max(0, totalStaff - targetPatrols);

    // Clear broken beats if station count changed significantly
    const curPatrol = summary.patrolOfficers;
    const curDet = summary.investigateOfficers;
    if (curPatrol >= targetPatrols && curDet >= targetDetectives && summary.availableStaff === 0) return;

    // Collect high-crime road tiles for patrol loop waypoints
    const roadCandidates = [];
    for (let y = 3; y < this.size - 3; y++) {
      for (let x = 3; x < this.size - 3; x++) {
        const t = this.grid[y][x];
        if (!this.isRoadSurface(t)) continue;
        let score = t.crime || 5;
        // Corrupt AI Chief prefers patrolling near protection-paying commercial districts
        if (!chiefGood && this.bmInfluence?.policeProtectionPaid) {
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              const nt = this.getTile(x + dx, y + dy);
              if (nt?.building?.ownedByPlayer) score += 18;
            }
          }
        }
        roadCandidates.push({ x, y, score });
      }
    }
    roadCandidates.sort((a, b) => b.score - a.score);

    // 1. Dispatch Patrol Beats up to targetPatrols
    let neededPatrols = Math.max(0, targetPatrols - curPatrol);
    let stIdx = 0;
    while (neededPatrols > 0 && roadCandidates.length >= 2) {
      const st = stations[stIdx % stations.length];
      stIdx++;
      const anchor = this.findStationRoadAnchor(st);
      if (!anchor) break;
      // Pick 2 distinct high-crime road waypoints within reasonable loop distance (4..14 tiles)
      const nearRoads = roadCandidates.filter(r => {
        const d = Math.hypot(r.x - anchor.x, r.y - anchor.y);
        return d >= 4 && d <= 14;
      });
      if (nearRoads.length === 0) break;
      const wp1 = nearRoads[Math.min(nearRoads.length - 1, (stIdx * 3) % Math.min(nearRoads.length, 18))];
      const wp2 = nearRoads.find(r => Math.hypot(r.x - wp1.x, r.y - wp1.y) >= 4) || nearRoads[0];
      const waypoints = wp2 && (wp2.x !== wp1.x || wp2.y !== wp1.y)
        ? [{ x: wp1.x, y: wp1.y }, { x: wp2.x, y: wp2.y }]
        : [{ x: wp1.x, y: wp1.y }];
      const built = this.buildBeatRouteFromPoints(st, waypoints, true);
      if (!built || built.routeTiles.length < 2) break;
      if (!Array.isArray(this.policeAssignments)) this.policeAssignments = [];
      const existingBeats = this.policeAssignments.filter(a => a.type === 'patrol').length;
      const beatObj = {
        id: `pa_${this.policeNextId++}`,
        type: 'patrol',
        mode: 'beat_loop',
        name: `AI-BEAT-${existingBeats + 1}`,
        stationX: st.x,
        stationY: st.y,
        stationCx: st.cx,
        stationCy: st.cy,
        x: built.anchor.x,
        y: built.anchor.y,
        waypoints,
        routeTiles: built.routeTiles,
        estLoopDays: built.estLoopDays,
        avgEffPct: built.avgEffPct,
        officers: 1,
        cruisers: [{ routePos: 0, posX: built.anchor.x, posY: built.anchor.y, lastTileIdx: 0, trail: [] }],
        assignedDay: this.tickCount
      };
      this.policeAssignments.push(beatObj);
      this.stampCruiserSweepAt(built.anchor.x, built.anchor.y);
      neededPatrols--;
      if (stIdx > stations.length * 4) break;
    }

    // 2. Dispatch Detectives up to targetDetectives (targeting corrupt shops or high-crime blocks)
    let neededDet = Math.max(0, targetDetectives - curDet);
    let detTry = 0;
    while (neededDet > 0 && detTry < 8) {
      detTry++;
      const s = this.getPoliceStaffSummary();
      if (s.availableStaff < 1) break;
      let target = null;
      let bestScore = -1;
      for (let y = 3; y < this.size - 3; y++) {
        for (let x = 3; x < this.size - 3; x++) {
          const t = this.grid[y][x];
          if (!t.building || t.building.category !== 'zones') continue;
          const alreadyDet = (this.policeAssignments || []).some(a => a.type === 'investigate' && Math.hypot(a.x - x, a.y - y) < 5);
          if (alreadyDet) continue;
          let sc = (t.crime || 0);
          if (t.building.ownedByPlayer && t.building.businessEthics === 'corrupt') sc += 40;
          if (sc > bestScore) { bestScore = sc; target = { x, y }; }
        }
      }
      if (!target) break;
      this.policeAssignments.push({
        id: `pa_${this.policeNextId++}`,
        type: 'investigate',
        x: target.x,
        y: target.y,
        officers: 1,
        progress: 0,
        assignedDay: this.tickCount
      });
      neededDet--;
    }
  }

  aiPoliceResolveBackgroundCases() {
    const cfg = CONFIG.POLICE_CHIEF || {};
    const chiefGood = this.aiPoliceAlignment !== 'corrupt';
    const labReduction = this.policeUpgrades?.forensicsLab ? 1 : 0;
    const cycleDays = Math.max(8, 14 - labReduction * 3);

    for (const a of (this.policeAssignments || [])) {
      if (a.type !== 'investigate') continue;
      const { effectiveness } = this.getPoliceDistanceEffectiveness(a.x, a.y);
      const gain = (100 / cycleDays) * (0.60 + 0.55 * effectiveness) * (1 + (Math.max(1, a.officers || 1) - 1) * 0.4);
      a.progress = (a.progress || 0) + gain;
      if (a.progress < 100) continue;
      a.progress = 0;

      // Realistic ~70% solve rate on 3-stage cases
      if (Math.random() > 0.70) continue;

      if (chiefGood) {
        // Good AI Chief always JAILS -> spawns real 2-year -20% Crime Reduction Circle + earns ★ Credibility!
        this.policeCredibility = (this.policeCredibility || 0) + 85;
        this.policeMoralScore = (this.policeMoralScore ?? 20) + 6;
        if (!Array.isArray(this.policeSuppressionZones)) this.policeSuppressionZones = [];
        // Cap AI suppression zones so they stay clean
        if (this.policeSuppressionZones.length >= 10) this.policeSuppressionZones.shift();
        this.policeSuppressionZones.push({
          id: `sz_${this.policeNextId++}`,
          x: a.x,
          y: a.y,
          radius: cfg.repeatOffenderRadius ?? 10,
          reductionPct: cfg.repeatOffenderCrimeReduction ?? 0.20,
          daysRemaining: cfg.repeatOffenderDurationDays ?? 720,
          label: `Chief ${this.policeChiefName} Crackdown`
        });
        // Also expose any corrupt business in radius
        this.applyRadialEffect(a.x, a.y, 6, (nt) => {
          if (nt.building && nt.building.ownedByPlayer && nt.building.businessEthics === 'corrupt' && !nt.building.exposedCorruptByPolice) {
            nt.building.exposedCorruptByPolice = true;
          }
        });
      } else {
        // Corrupt AI Chief always TAKES BRIBES -> pockets $6k-$9.5k + spawns 21-day +8% local Crime Heat!
        const tile = this.getTile(a.x, a.y);
        const bribe = Math.round((5500 + (tile?.crime || 20) * 80) / 100) * 100;
        this.policeMoney = (this.policeMoney || 0) + bribe;
        this.policeMoralScore = (this.policeMoralScore ?? -20) - 6;
        if (!Array.isArray(this.policeCrimeHeatZones)) this.policeCrimeHeatZones = [];
        if (this.policeCrimeHeatZones.length >= 8) this.policeCrimeHeatZones.shift();
        this.policeCrimeHeatZones.push({
          id: `hz_${this.policeNextId++}`,
          x: a.x,
          y: a.y,
          radius: 6,
          delta: 8,
          daysRemaining: cfg.bribeCrimeHeatDays ?? 21,
          label: `Precinct Bribe Fallout`
        });
      }
    }
  }

  stepAIPoliceInfluence() {
    if (this.playerRole === 'police') return;
    if (!this.policeInfluence) this.policeInfluence = this.createDefaultPoliceInfluence();
    const pi = this.policeInfluence;
    const chiefGood = this.aiPoliceAlignment !== 'corrupt';
    const stance = this.evaluateAIPoliceStance();
    this.aiPoliceStance = stance;
    const isElectionYear = (this.year % 2 === 1);
    const avgCrime = this.stats?.avgCrime || 0;

    // 1. Buy Precinct Upgrades autonomously when flush with currency!
    const upgs = ['interceptorCruisers', 'forensicsLab', 'dispatchGrid'];
    for (const uid of upgs) {
      if (this.policeUpgrades?.[uid]) continue;
      const def = CONFIG.POLICE_UPGRADES?.[uid];
      if (!def) continue;
      if (chiefGood && (this.policeCredibility || 0) >= def.credCost + 300) {
        this.buyPoliceUpgrade(uid, 'credibility');
        break;
      } else if (!chiefGood && (this.policeMoney || 0) >= def.cashCost + 20000) {
        this.buyPoliceUpgrade(uid, 'funds');
        break;
      }
    }

    // 2. Good vs Corrupt Strategic Playbook against Player Mayor / Player Business Man
    if (chiefGood) {
      this.aiPoliceActivity = stance === 'ally' ? 'Supporting Public Safety' : (stance === 'hostile' ? 'Probing Corruption' : 'Dispatching Patrols');
      // Endorse Moral Mayor when aligned & affordable
      if (this.getActiveMayorAlignment() === 'good' && (this.policeCredibility || 0) >= 260) {
        if (!pi.endorseMayor) this.setPoliceInfluenceToggle('endorseMayor', true);
      } else if (pi.endorseMayor) {
        this.setPoliceInfluenceToggle('endorseMayor', false);
      }

      // Commercial Security Escorts if Business Man is 100% Ethical & goodwill is built
      if ((this.businessStats?.corruptCount || 0) === 0 && ((this.bmInfluence?.policeGoodwill || 0) >= 35 || this.policeCredibility >= 350)) {
        if (!pi.commercialEscorts) this.setPoliceInfluenceToggle('commercialEscorts', true);
      } else if (pi.commercialEscorts && (this.businessStats?.corruptCount || 0) > 0) {
        this.setPoliceInfluenceToggle('commercialEscorts', false);
      }

      // Lobby Mayor for a New Police Station when crime > 30%
      if (avgCrime >= 30 && (this.policeCredibility || 0) >= 1000) {
        if (this.playerRole === 'mayor') {
          if (!pi.aiPendingStationLobbyRequest) {
            pi.aiPendingStationLobbyRequest = true;
            this.addAlert(`🚓 CHIEF ${this.policeChiefName} (HONEST) LOBBIES FOR NEW STATION: City crime is ${avgCrime}%! Open Mayor's Desk -> PUBLIC SAFETY to approve or deny.`, 'warn');
          }
        } else {
          this.lobbyPoliceStation('credibility');
        }
      }

      // Investigate Corrupt Mayor (if cooldown ready)
      if (this.getActiveMayorAlignment() === 'corrupt' && (pi.mayorActionCooldownMonths || 0) <= 0 && (this.policeCredibility || 0) >= 250) {
        this.aiPoliceActivity = 'Investigating City Hall';
        this.investigateMayorFromHQ(true);
      }

      // Investigate Corrupt Business Man (if player/AI has corrupt shops & cooldown ready)
      if ((this.businessStats?.corruptCount || 0) > 0 && (pi.bizActionCooldownMonths || 0) <= 0 && (this.policeCredibility || 0) >= 180) {
        this.aiPoliceActivity = 'Raiding Corrupt Shops';
        this.investigateBusinessmanFromHQ(true);
      }
    } else {
      // CORRUPT AI POLICE CHIEF
      this.aiPoliceActivity = stance === 'ally' ? 'Collecting Protection' : (stance === 'hostile' ? 'Running Precinct Shakedowns' : 'Taking Street Bribes');
      if (pi.endorseMayor) this.setPoliceInfluenceToggle('endorseMayor', false);
      if (pi.commercialEscorts) this.setPoliceInfluenceToggle('commercialEscorts', false);

      // Corrupt income pacts
      pi.buryCityHallTips = (this.getActiveMayorAlignment() === 'corrupt');
      if (pi.buryCityHallTips) this.policeMoney = (this.policeMoney || 0) + 2500;

      // Plant Evidence on Moral Mayor in election years (or if hostile & flush with cash)
      if (this.getActiveMayorAlignment() === 'good' && (isElectionYear || stance === 'hostile') && (pi.mayorActionCooldownMonths || 0) <= 0 && (this.policeMoney || 0) >= 22000) {
        this.aiPoliceActivity = 'Framing City Hall';
        this.plantEvidenceOnMayor(true);
      }

      // Shake down Business Man if NOT paying Protection Pact!
      const payingProtection = Boolean(this.bmInfluence?.policeProtectionPact && this.bmInfluence?.policeProtectionPaid);
      if (!payingProtection && (this.businessStats?.ownedCount || 0) > 0 && (pi.bizActionCooldownMonths || 0) <= 0 && (this.policeMoney || 0) >= 18000) {
        this.aiPoliceActivity = 'Extorting Businesses';
        this.plantEvidenceOnBusinessman(true);
      }

      // Corrupt Lobby for Station if flush with cash
      if (avgCrime >= 35 && (this.policeMoney || 0) >= 60000) {
        if (this.playerRole === 'mayor') {
          if (!pi.aiPendingStationLobbyRequest) {
            pi.aiPendingStationLobbyRequest = true;
            this.addAlert(`🟣 CHIEF ${this.policeChiefName} (CORRUPT) DEMANDS NEW STATION: Open Mayor's Desk -> PUBLIC SAFETY to respond.`, 'warn');
          }
        } else {
          this.lobbyPoliceStation('funds');
        }
      }
    }

    // 3. Election Year: AI Police Chief decides whether to Run for Mayor!
    if (isElectionYear) {
      const wantRunGood = chiefGood && (this.getActiveMayorAlignment() === 'corrupt' || ['D', 'F'].includes(this.stats?.crimeGrade)) && (this.policeCredibility || 0) >= 320;
      const wantRunCorrupt = !chiefGood && this.getActiveMayorAlignment() === 'good' && (this.policeMoney || 0) >= 45000;
      if (wantRunGood || wantRunCorrupt) {
        if (!this.aiPoliceRunningForMayor) {
          this.aiPoliceRunningForMayor = true;
          this.addAlert(`🗳 ELECTION NEWS: Police Chief ${this.policeChiefName} (${chiefGood ? 'HONEST' : 'CORRUPT'}) has declared candidacy for Mayor!`, 'warn');
        }
        this.aiPoliceActivity = 'Running for Mayor!';
        const cat = chiefGood ? 'moral' : 'corrupt';
        if (!this.policeActiveCampaignOptions) this.policeActiveCampaignOptions = {};
        if (!this.policeCampaignMonthsActive) this.policeCampaignMonthsActive = {};
        for (const opt of this.getPoliceCampaignOptions()) {
          if (opt.category !== cat) {
            this.policeActiveCampaignOptions[opt.id] = false;
            continue;
          }
          const canAfford = opt.currency === 'credibility'
            ? (this.policeCredibility || 0) >= opt.cost + 80
            : (this.policeMoney || 0) >= opt.cost + 12000;
          if (canAfford) {
            if (opt.currency === 'credibility') this.policeCredibility -= opt.cost;
            else this.policeMoney -= opt.cost;
            this.policeActiveCampaignOptions[opt.id] = true;
            this.policeCampaignMonthsActive[opt.id] = (this.policeCampaignMonthsActive[opt.id] || 0) + 1;
          } else {
            this.policeActiveCampaignOptions[opt.id] = false;
          }
        }
      } else {
        this.aiPoliceRunningForMayor = false;
      }
    } else {
      this.aiPoliceRunningForMayor = false;
    }
  }

  stepAIPoliceChief() {
    if (this.playerRole === 'police') return;
    const cfg = CONFIG.POLICE_CHIEF || {};

    // 1. Decrement 7-day patrol timers, 2-yr suppression zones, and crime heat zones!
    if (!this.policeTilePatrol) this.policeTilePatrol = {};
    for (const key of Object.keys(this.policeTilePatrol)) {
      const entry = this.policeTilePatrol[key];
      entry.daysLeft = (entry.daysLeft || 0) - 1;
      if (entry.daysLeft <= 0) delete this.policeTilePatrol[key];
    }
    if (Array.isArray(this.policeSuppressionZones)) {
      for (let i = this.policeSuppressionZones.length - 1; i >= 0; i--) {
        this.policeSuppressionZones[i].daysRemaining = (this.policeSuppressionZones[i].daysRemaining || 0) - 1;
        if (this.policeSuppressionZones[i].daysRemaining <= 0) this.policeSuppressionZones.splice(i, 1);
      }
    }
    if (Array.isArray(this.policeCrimeHeatZones)) {
      for (let i = this.policeCrimeHeatZones.length - 1; i >= 0; i--) {
        this.policeCrimeHeatZones[i].daysRemaining = (this.policeCrimeHeatZones[i].daysRemaining || 0) - 1;
        if (this.policeCrimeHeatZones[i].daysRemaining <= 0) this.policeCrimeHeatZones.splice(i, 1);
      }
    }

    // 2. Keep Patrol Beats & Detectives deployed automatically
    if (this.tickCount <= 2 || this.tickCount % 15 === 0) {
      this.aiPoliceAutoAssignBeats();
    }

    // 3. Resolve background detective cases daily
    this.aiPoliceResolveBackgroundCases();

    // 4. Monthly salary, crime-grade credibility, and inter-role strategic playbook
    if (this.day === 1) {
      this.policeMoney = (this.policeMoney || 0) + (cfg.monthlySalary ?? 1200);
      const grade = this.stats?.crimeGrade || 'B';
      const credDelta = grade === 'S' ? 30 : (grade === 'A' ? 20 : (grade === 'B' ? 10 : (grade === 'D' ? -10 : (grade === 'F' ? -20 : 0))));
      if (credDelta !== 0) this.policeCredibility = Math.max(0, (this.policeCredibility || 0) + credDelta);
      this.stepAIPoliceInfluence();
    }
  }

  // ==================== WILD CARD JOURNALIST & AUTONOMOUS AI JOURNALIST ("<CITY NAME> NEWS") ====================
  resetJournalistState() {
    const cfg = CONFIG.JOURNALIST || {};
    this.journalistMoney = cfg.startingFunds ?? 2500;
    this.journalistTrust = cfg.startingTrust ?? 100;
    this.journalistMoralScore = 10;
    this.journalistNetworkTier = 1;
    this.journalistLeads = [];
    this.journalistActiveStories = [];
    this.journalistReadyStories = [];
    this.journalistPublishedStories = [];
    this.journalistLastEditionDay = -999;
    this.journalistInfluence = this.createDefaultJournalistInfluence();
  }

  getJournalistAlignment() {
    if (this.playerRole !== 'journalist') {
      return this.aiJournalistAlignment === 'corrupt' ? 'corrupt' : 'good';
    }
    return (this.journalistMoralScore ?? 10) < 0 ? 'corrupt' : 'good';
  }

  getJournalistNetworkDef() {
    const tiers = CONFIG.JOURNALIST?.networkTiers || [
      { tier: 1, name: 'Street Freelancer Desk', trustMult: 1.0, cashMult: 1.0, credCost: 0, cashCost: 0 }
    ];
    const t = Math.max(1, Math.min(tiers.length, this.journalistNetworkTier || 1));
    return tiers[t - 1];
  }

  isMediaMogulUnlocked() {
    const cfg = CONFIG.JOURNALIST || {};
    const trustReq = cfg.mogulTrust ?? 30000;   // 3x 10,000 ★ Trust pivot threshold
    const cashReq = cfg.mogulCash ?? 1500000;   // 3x $500,000 Cash pivot threshold
    return (this.journalistTrust || 0) >= trustReq || (this.journalistMoney || 0) >= cashReq;
  }

  findNewsHQ() {
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const b = this.grid[y][x]?.building;
        if (b && b.id === 'news_hq' && (!b.size || b.size === 1 || b.isOrigin)) {
          return { x, y, originX: x, originY: y, cx: x + 0.5, cy: y + 0.5, size: b.size || 2 };
        }
      }
    }
    const cx = Math.floor(this.size / 2);
    const cy = Math.floor(this.size / 2);
    return { x: cx + 1, y: cy - 2, originX: cx + 1, originY: cy - 2, cx: cx + 1.5, cy: cy - 1.5, size: 2 };
  }

  pickRandomJournalistName(exclude = '') {
    const pool = ['Sloane', 'Vega', 'Reyes', 'Kerr', 'Mendez', 'Hale', 'Park', 'Quill', 'Kessler', 'Lane'];
    const filtered = pool.filter(n => n.toLowerCase() !== String(exclude || '').toLowerCase());
    return filtered[Math.floor(Math.random() * filtered.length)] || 'Sloane';
  }

  // Qualitative direction-of-travel indicator for the Journalist (never reveals exact % or cap!)
  getJournalistImpactTrend(topic) {
    const ji = this.journalistInfluence || {};
    if (topic === 'mayor') {
      const v = Number(ji.stackedMayorVoteMod) || 0;
      if (v >= 0.15) return { label: '▲▲ SURGING', color: '#4ade80', dir: 1 };
      if (v > 0.001) return { label: '▲ RISING', color: '#86efac', dir: 1 };
      if (v <= -0.15) return { label: '▼▼ UNDER FIRE', color: '#f43f5e', dir: -1 };
      if (v < -0.001) return { label: '▼ SLIPPING', color: '#fb923c', dir: -1 };
      return { label: '— STEADY', color: '#94a3b8', dir: 0 };
    }
    if (topic === 'businessman') {
      const v = Number(ji.stackedBizNetIncomeMod) || 0;
      if (v >= 0.15) return { label: '▲▲ THRIVING', color: '#4ade80', dir: 1 };
      if (v > 0.001) return { label: '▲ RISING', color: '#86efac', dir: 1 };
      if (v <= -0.15) return { label: '▼▼ SQUEEZED', color: '#f43f5e', dir: -1 };
      if (v < -0.001) return { label: '▼ PRESSURED', color: '#fb923c', dir: -1 };
      return { label: '— STEADY', color: '#94a3b8', dir: 0 };
    }
    // Crime beat: negative mod = crime falling (good), positive mod = crime rising (bad)
    const v = Number(ji.stackedCrimeMod) || 0;
    if (v <= -0.15) return { label: '▼▼ FALLING', color: '#4ade80', dir: -1 };
    if (v < -0.001) return { label: '▼ COOLING', color: '#86efac', dir: -1 };
    if (v >= 0.15) return { label: '▲▲ SPIKING', color: '#f43f5e', dir: 1 };
    if (v > 0.001) return { label: '▲ CREEPING UP', color: '#fb923c', dir: 1 };
    return { label: '— STEADY', color: '#94a3b8', dir: 0 };
  }

  // Silently compress stacked base modifiers on Jan 1 to max ±0.09 (quantized to 0, ±0.03, ±0.06, ±0.09)
  applyAnnualJournalistStoryImpactDecay() {
    if (!this.journalistInfluence) this.journalistInfluence = this.createDefaultJournalistInfluence();
    const ji = this.journalistInfluence;
    const cap = CONFIG.JOURNALIST?.storyImpactCap ?? 0.30;
    const step = CONFIG.JOURNALIST?.storyImpactStep ?? 0.03;
    const compress = (raw) => {
      const clamped = Math.max(-cap, Math.min(cap, Number(raw) || 0));
      if (Math.abs(clamped) < 0.001) return 0;
      const quantizedSteps = Math.round((Math.abs(clamped) / cap) * 3); // 0, 1, 2, or 3
      return Number((Math.sign(clamped) * quantizedSteps * step).toFixed(2));
    };
    ji.stackedMayorVoteMod = compress(ji.stackedMayorVoteMod);
    ji.stackedBizNetIncomeMod = compress(ji.stackedBizNetIncomeMod);
    ji.stackedCrimeMod = compress(ji.stackedCrimeMod);
  }

  getTileFootprintRoadAccess(ox, oy, size = 1) {
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        const tx = ox + dx;
        const ty = oy + dy;
        const nbs = [[tx, ty - 1], [tx, ty + 1], [tx - 1, ty], [tx + 1, ty]];
        for (const [nx, ny] of nbs) {
          const nt = this.getTile(nx, ny);
          if (this.isRoadSurface(nt)) return true;
        }
      }
    }
    return false;
  }

  getBuildingDisplayLabel(tile) {
    if (!tile || !tile.building) return 'City Block';
    const b = tile.building;
    if (b.id === 'city_hall') return 'City Hall';
    if (b.id === 'police') return 'Metrovale Police Station';
    if (b.id === 'news_hq') return `${this.cityName || 'Metrovale'} News HQ`;
    const def = CONFIG.TOOLS[b.id];
    if (b.category === 'zones') {
      const zLvl = CONFIG.ZONE_LEVELS[b.zoneType]?.[b.level];
      return zLvl?.name || def?.name || 'District Building';
    }
    return def?.name || b.id;
  }

  // Roll random clue count for each stage: Clue 1 = 3..5, Clue 2 = 2..4, Finish (Step 3) = 1..2
  rollJournalistStageCount(step = 1) {
    const ranges = CONFIG.JOURNALIST?.storyStageRanges || { 1: [3, 5], 2: [2, 4], 3: [1, 2] };
    const [minC, maxC] = ranges[step] || [1, 2];
    return minC + Math.floor(Math.random() * (maxC - minC + 1));
  }

  // Pick a distinct, road-accessible building for a Journalist story beat & stage,
  // encouraging spatial spread away from sibling hotspots in the same stage
  pickJournalistHotspotTile(topic, step = 1, excludeKeys = new Set(), spreadAnchors = [], itemLabel = null) {
    const seen = new Set();
    const preferred = [];
    const fallback = [];
    const anchors = Array.isArray(spreadAnchors) ? spreadAnchors : (spreadAnchors ? [spreadAnchors] : []);

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (!t || !t.building) continue;
        const b = t.building;
        if (this.isRoadSurface(t) || b.id === 'news_hq' || b.id === 'water_pipe' || b.id === 'powerline_above' || b.id === 'powerline_under' || b.id === 'monorail') continue;
        const ox = b.originX ?? x;
        const oy = b.originY ?? y;
        const key = `${ox},${oy}`;
        if (seen.has(key) || excludeKeys.has(key)) continue;
        seen.add(key);

        const size = b.size || 1;
        if (!this.getTileFootprintRoadAccess(ox, oy, size)) continue;

        const originTile = this.getTile(ox, oy) || t;
        let score = Math.random() * 18;

        // Encourage random spatial spread across distinct neighborhoods instead of clumping
        if (anchors.length > 0) {
          let minD = Infinity;
          for (const a of anchors) {
            const d = Math.hypot(ox - a.x, oy - a.y);
            if (d < minD) minD = d;
          }
          if (minD >= 6) score += 22;
          else if (minD >= 4) score += 10;
          else if (minD < 3) score -= 28;
        }

        let isTopicMatch = false;
        if (topic === 'mayor') {
          if (step === 3 && b.id === 'city_hall') { isTopicMatch = true; score += 65; }
          else if (step === 3 && (b.category === 'civic' || b.category === 'utilities')) { isTopicMatch = true; score += 32; }
          else if (step === 2 && (b.category === 'civic' || b.category === 'utilities' || (b.category === 'zones' && b.zoneType === 'comm'))) { isTopicMatch = true; score += 20; }
          else if (b.category === 'civic' || b.id === 'city_hall' || b.category === 'utilities') { isTopicMatch = true; score += 18; }
          else if (b.category === 'zones' && (b.zoneType === 'res' || !originTile.powered || !originTile.watered)) { isTopicMatch = true; score += 18; }
        } else if (topic === 'businessman') {
          if (b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
            isTopicMatch = true;
            score += 20;
            if (b.ownedByPlayer) score += (step === 3 ? 42 : (step === 2 ? 18 : 10));
            if (step === 2 && (originTile.pollution || 0) >= 20) score += 12;
            if (step === 3 && (b.level || 1) >= 3) score += 14;
          }
        } else if (topic === 'crime') {
          if (step === 3 && b.id === 'police') { isTopicMatch = true; score += 65; }
          else if ((originTile.crime || 0) >= 18 || b.id === 'police') {
            isTopicMatch = true;
            score += 18 + Math.min(28, originTile.crime || 0) * 0.65;
          } else if (b.category === 'zones') {
            isTopicMatch = true;
            score += 10;
          }
        }

        const cand = { x: ox, y: oy, originX: ox, originY: oy, size, coordKey: key, tile: originTile, score };
        if (isTopicMatch) preferred.push(cand);
        else fallback.push(cand);
      }
    }

    const pool = preferred.length > 0 ? preferred : fallback;
    if (pool.length === 0) return null;
    pool.sort((a, b) => b.score - a.score);
    // Keep top candidate for Stage 3's signature landmark, add playful randomness for Steps 1 & 2
    const topK = (step === 3 && anchors.length === 0) ? 1 : Math.min(6, pool.length);
    const chosen = pool[Math.floor(Math.random() * topK)];
    const beatDef = CONFIG.JOURNALIST?.storyBeats?.[topic] || {};
    const stepHint = (beatDef.steps && beatDef.steps[step - 1]) || 'Follow the investigative trail on this block.';
    const defaultItems = beatDef.stageItems?.[step] || ['Story Lead'];
    const resolvedLabel = itemLabel || defaultItems[Math.floor(Math.random() * defaultItems.length)];

    return {
      x: chosen.originX,
      y: chosen.originY,
      originX: chosen.originX,
      originY: chosen.originY,
      size: chosen.size,
      coordKey: chosen.coordKey,
      sq: this.formatSquare(chosen.originX, chosen.originY),
      buildingName: this.getBuildingDisplayLabel(chosen.tile),
      itemLabel: resolvedLabel,
      cluePrompt: stepHint
    };
  }

  // Pick a spread-out batch of N distinct themed hotspots for Stage 1 (3-5), Stage 2 (2-4), or Finish (1-2)
  pickJournalistHotspotBatch(topic, step, count, excludeKeys = new Set()) {
    const beatDef = CONFIG.JOURNALIST?.storyBeats?.[topic] || {};
    const poolLabels = (beatDef.stageItems?.[step] || ['Story Lead']).slice();
    // Shuffle themed item labels so each hotspot in the batch gets a distinct clue name
    for (let i = poolLabels.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [poolLabels[i], poolLabels[j]] = [poolLabels[j], poolLabels[i]];
    }

    const batch = [];
    const localExclude = new Set(excludeKeys);
    const anchors = [];
    for (let i = 0; i < count; i++) {
      const label = poolLabels[i % poolLabels.length] || `Clue Lead #${i + 1}`;
      const hs = this.pickJournalistHotspotTile(topic, step, localExclude, anchors, label);
      if (!hs) break;
      batch.push(hs);
      localExclude.add(hs.coordKey);
      anchors.push({ x: hs.originX, y: hs.originY });
    }
    return batch;
  }

  createJournalistStoryChain(topic, excludeKeys = new Set()) {
    const cfg = CONFIG.JOURNALIST || {};
    const beatDef = cfg.storyBeats?.[topic] || { topic, label: 'City Beat', icon: '📰', color: '#38bdf8', titles: ['Investigative Report'] };
    const stage1Count = this.rollJournalistStageCount(1);
    const hotspots = this.pickJournalistHotspotBatch(topic, 1, stage1Count, excludeKeys);
    if (hotspots.length === 0) return null;

    const titles = beatDef.titles || ['City Investigation'];
    const title = titles[Math.floor(Math.random() * titles.length)];
    return {
      id: `story_${this.policeNextId++}`,
      topic,
      beatLabel: beatDef.label,
      icon: beatDef.icon || '📰',
      color: beatDef.color || '#38bdf8',
      title,
      step: 1,
      totalSteps: 3,
      stepTargetCount: hotspots.length,
      stepCollectedCount: 0,
      currentHotspots: hotspots,
      currentHotspot: hotspots[0] || null,
      cluesCollected: [],
      startedDay: this.tickCount,
      baseTrust: cfg.storyBaseTrust ?? 260,
      baseCash: cfg.storyBaseCash ?? 15000
    };
  }

  ensureJournalistActiveStories() {
    if (!Array.isArray(this.journalistActiveStories)) this.journalistActiveStories = [];
    if (!Array.isArray(this.journalistReadyStories)) this.journalistReadyStories = [];
    const topics = ['mayor', 'businessman', 'crime'];

    // Validate & migrate existing active stories (including legacy single-hotspot saves!)
    const usedKeys = new Set();
    for (const st of this.journalistActiveStories) {
      if (!st) continue;
      const stepNum = st.step || 1;
      if (!Array.isArray(st.currentHotspots) || st.currentHotspots.length === 0) {
        // Migrate legacy save or refill empty stage cleanly
        const targetN = this.rollJournalistStageCount(stepNum);
        const visited = new Set([...usedKeys, ...(st.cluesCollected || []).map(c => c.coordKey)]);
        const batch = this.pickJournalistHotspotBatch(st.topic, stepNum, targetN, visited);
        st.currentHotspots = batch;
        st.stepTargetCount = batch.length;
        st.stepCollectedCount = 0;
      } else {
        // Ensure target counts exist and re-anchor any demolished building cleanly
        if (!st.stepTargetCount || st.stepTargetCount < st.currentHotspots.length) {
          st.stepTargetCount = (st.stepCollectedCount || 0) + st.currentHotspots.length;
        }
        if (typeof st.stepCollectedCount !== 'number') st.stepCollectedCount = 0;
        const anchors = st.currentHotspots.map(h => ({ x: h.originX ?? h.x, y: h.originY ?? h.y }));
        for (let i = 0; i < st.currentHotspots.length; i++) {
          const hs = st.currentHotspots[i];
          const t = hs ? this.getTile(hs.originX ?? hs.x, hs.originY ?? hs.y) : null;
          if (!t || !t.building || this.isRoadSurface(t)) {
            const visited = new Set([
              ...usedKeys,
              ...(st.cluesCollected || []).map(c => c.coordKey),
              ...st.currentHotspots.filter(Boolean).map(h => h.coordKey)
            ]);
            const fresh = this.pickJournalistHotspotTile(st.topic, stepNum, visited, anchors, hs?.itemLabel);
            if (fresh) st.currentHotspots[i] = fresh;
          }
        }
      }
      st.currentHotspots = st.currentHotspots.filter(Boolean);
      st.currentHotspot = st.currentHotspots[0] || null;
      for (const hs of st.currentHotspots) {
        if (hs?.coordKey) usedKeys.add(hs.coordKey);
      }
    }

    // Ensure 1 active story chain per beat topic (City Hall Beat, Corporate Beat, Precinct & Street Beat)
    for (const topic of topics) {
      const exists = this.journalistActiveStories.some(s => s && s.topic === topic);
      if (!exists) {
        const chain = this.createJournalistStoryChain(topic, usedKeys);
        if (chain) {
          this.journalistActiveStories.push(chain);
          for (const hs of (chain.currentHotspots || [])) {
            if (hs?.coordKey) usedKeys.add(hs.coordKey);
          }
        }
      }
    }
    return this.journalistActiveStories;
  }

  // Returns { story, hotspot, hotspotIndex } if tile matches any active hotspot across all 3 beats
  findActiveHotspotMatch(tile) {
    if (!tile || !tile.building) return null;
    this.ensureJournalistActiveStories();
    const b = tile.building;
    const ox = b.originX ?? tile.x;
    const oy = b.originY ?? tile.y;
    const key = `${ox},${oy}`;
    for (const st of this.journalistActiveStories) {
      const list = st?.currentHotspots || [];
      const idx = list.findIndex(h => h && h.coordKey === key);
      if (idx >= 0) {
        return { story: st, hotspot: list[idx], hotspotIndex: idx };
      }
    }
    return null;
  }

  getActiveHotspotAtTile(tile) {
    const m = this.findActiveHotspotMatch(tile);
    return m ? m.story : null;
  }

  getJournalistStageLabel(step = 1) {
    if (step === 1) return 'CLUE 1';
    if (step === 2) return 'CLUE 2';
    return 'FINAL PROOF';
  }

  // Evaluate whether a tile on the street or map is an active Story Chain Hotspot
  evaluateTileScoop(tile) {
    const match = this.findActiveHotspotMatch(tile);
    if (!match) return null;
    const { story, hotspot: hs } = match;
    const stageLbl = this.getJournalistStageLabel(story.step || 1);
    const found = story.stepCollectedCount || 0;
    const needed = story.stepTargetCount || (story.currentHotspots?.length || 1);
    return {
      storyId: story.id,
      topic: story.topic,
      step: story.step,
      totalSteps: story.totalSteps || 3,
      stepCollectedCount: found,
      stepTargetCount: needed,
      itemLabel: hs.itemLabel || 'Story Lead',
      coordKey: hs.coordKey,
      x: hs.originX,
      y: hs.originY,
      color: story.color || '#38bdf8',
      icon: story.icon || '🔍',
      badge: `${story.icon || '🔍'} ${stageLbl} (${found}/${needed}) • ${hs.itemLabel || 'LEAD'}`,
      title: `${story.title} (${story.beatLabel})`,
      detail: hs.cluePrompt
    };
  }

  // Snapshot the verified truth ('moral' or 'corrupt') of the target beat when finishing the investigation
  getBeatVerifiedTruth(topic) {
    if (topic === 'mayor') {
      return this.getActiveMayorAlignment() === 'corrupt' ? 'corrupt' : 'moral';
    }
    if (topic === 'businessman') {
      return this.aiBusinessmanAlignment === 'corrupt' ? 'corrupt' : 'moral';
    }
    return this.getPoliceAlignment() === 'corrupt' ? 'corrupt' : 'moral';
  }

  // Investigate an active Story Hotspot (Clue 1: 3-5 leads -> Clue 2: 2-4 leads -> Finish: 1-2 proofs). ZERO reward until published!
  investigateJournalistHotspot(tile) {
    const cfg = CONFIG.JOURNALIST || {};
    const maxReady = cfg.maxReadyStories ?? 10;
    this.ensureJournalistActiveStories();
    const match = this.findActiveHotspotMatch(tile);
    if (!match) {
      return { ok: false, reason: 'No active story clue on this block. Check your 2D Beat Maps (1: City Hall, 2: Corporate, 3: Precinct & Street)!' };
    }

    const { story, hotspot: hs, hotspotIndex } = match;
    const stepNum = story.step || 1;
    const total = story.totalSteps || 3;
    const isFinalPick = stepNum >= total && (story.currentHotspots?.length || 0) <= 1;

    if (isFinalPick && (this.journalistReadyStories || []).length >= maxReady) {
      return {
        ok: false,
        reason: `Newsroom Publishing Queue is full (${maxReady}/${maxReady})! Return to ${this.cityName} News HQ to publish a completed story first.`
      };
    }

    // Record collected clue (NO currency awarded on pickup!)
    if (!Array.isArray(story.cluesCollected)) story.cluesCollected = [];
    story.cluesCollected.push({
      step: stepNum,
      x: hs.originX,
      y: hs.originY,
      coordKey: hs.coordKey,
      sq: hs.sq,
      buildingName: hs.buildingName,
      itemLabel: hs.itemLabel || 'Story Lead',
      note: hs.cluePrompt
    });

    story.currentHotspots.splice(hotspotIndex, 1);
    story.stepCollectedCount = (story.stepCollectedCount || 0) + 1;
    story.currentHotspot = story.currentHotspots[0] || null;

    const stageLbl = this.getJournalistStageLabel(stepNum);

    // 1. More hotspots remain in the current stage
    if (story.currentHotspots.length > 0) {
      const rem = story.currentHotspots.length;
      const msg = `${story.icon} ${stageLbl} (${story.stepCollectedCount}/${story.stepTargetCount}): Logged "${hs.itemLabel || 'Lead'}" — ${rem} more left on ${story.beatLabel}!`;
      this.addAlert(msg, 'info', { x: story.currentHotspots[0].originX, y: story.currentHotspots[0].originY });
      return { ok: true, completed: false, stageAdvanced: false, story, remaining: rem, message: msg };
    }

    // 2. Stage completed and moving to Clue 2 (2-4 leads) or Final Proof (1-2 proofs)
    if (stepNum < total) {
      const nextStep = stepNum + 1;
      const nextCount = this.rollJournalistStageCount(nextStep);
      const exclude = new Set(story.cluesCollected.map(c => c.coordKey));
      for (const other of this.journalistActiveStories) {
        if (other && other.id !== story.id) {
          for (const oh of (other.currentHotspots || [])) {
            if (oh?.coordKey) exclude.add(oh.coordKey);
          }
        }
      }
      const nextBatch = this.pickJournalistHotspotBatch(story.topic, nextStep, nextCount, exclude);
      story.step = nextStep;
      story.stepTargetCount = nextBatch.length;
      story.stepCollectedCount = 0;
      story.currentHotspots = nextBatch;
      story.currentHotspot = nextBatch[0] || null;

      const nextStageLbl = this.getJournalistStageLabel(nextStep);
      const msg = nextStep === 2
        ? `${story.icon} CLUE 1 COMPLETE! ${nextStageLbl} unlocked — find ${nextBatch.length} corroborating leads on the ${story.beatLabel} map!`
        : `${story.icon} CLUE 2 COMPLETE! ${nextStageLbl} unlocked — find ${nextBatch.length} final proof${nextBatch.length === 1 ? '' : 's'} on the ${story.beatLabel} map to finish "${story.title}"!`;
      this.addAlert(msg, 'info', nextBatch[0] ? { x: nextBatch[0].originX, y: nextBatch[0].originY } : null);
      return { ok: true, completed: false, stageAdvanced: true, story, nextHotspots: nextBatch, message: msg };
    }

    // 3. Final Proof stage finished -> Story Complete and ready to publish individually at News HQ!
    const truth = this.getBeatVerifiedTruth(story.topic);
    const targetName = story.topic === 'mayor'
      ? `Mayor ${this.mayorName || 'Charles'}`
      : (story.topic === 'businessman' ? `Executive ${this.businessmanName || 'Vance'}` : `Chief ${this.policeChiefName || 'Mercer'}`);
    const clueTotal = story.cluesCollected.length;

    const findingText = truth === 'corrupt'
      ? (story.topic === 'mayor'
          ? `${clueTotal}-clue investigation uncovers backroom favors & corruption around ${targetName}.`
          : (story.topic === 'businessman'
              ? `${clueTotal}-clue corporate audit reveals shady books & exploitative practices under ${targetName}.`
              : `${clueTotal}-clue street investigation uncovers compromised policing & backroom deals under ${targetName}.`))
      : (story.topic === 'mayor'
          ? `${clueTotal}-clue verification confirms clean books & honest civic leadership by ${targetName}.`
          : (story.topic === 'businessman'
              ? `${clueTotal}-clue corporate audit confirms ethical operations & fair practices by ${targetName}.`
              : `${clueTotal}-clue street check confirms honest patrols & clean enforcement by ${targetName}.`));

    const completedStory = {
      id: story.id,
      topic: story.topic,
      beatLabel: story.beatLabel,
      icon: story.icon,
      color: story.color,
      title: story.title,
      targetName,
      targetTruth: truth, // 'moral' | 'corrupt'
      isExclusive: false,
      findingSummary: findingText,
      clues: story.cluesCollected.slice(),
      completedDay: this.tickCount,
      baseTrust: story.baseTrust ?? (cfg.storyBaseTrust ?? 260),
      baseCash: story.baseCash ?? (cfg.storyBaseCash ?? 15000)
    };

    if (!Array.isArray(this.journalistReadyStories)) this.journalistReadyStories = [];
    this.journalistReadyStories.unshift(completedStory);
    this.journalistActiveStories = this.journalistActiveStories.filter(s => s && s.id !== story.id);
    this.ensureJournalistActiveStories();

    const doneMsg = `📰 STORY READY (${clueTotal} clues): "${completedStory.title}" — Verified ${truth === 'corrupt' ? 'CORRUPTION FOUND' : 'CLEAN / MORAL'}! Return to ${this.cityName} News HQ to publish.`;
    this.addAlert(doneMsg, 'combo');
    return { ok: true, completed: true, completedStory, message: doneMsg };
  }

  captureStreetScoop(tile) {
    return this.investigateJournalistHotspot(tile);
  }

  // Check whether the Journalist can interview a given AI leader this year (once per year per role)
  canInterviewAINPC(roleKey) {
    const cfg = CONFIG.JOURNALIST || {};
    const maxReady = cfg.maxReadyStories ?? 10;
    if (!Array.isArray(this.journalistReadyStories)) this.journalistReadyStories = [];
    if (!this.journalistInfluence) this.journalistInfluence = this.createDefaultJournalistInfluence();
    if (!this.journalistInfluence.lastInterviewYear) {
      this.journalistInfluence.lastInterviewYear = { mayor: -1, businessman: -1, police: -1 };
    }
    const roleNames = {
      mayor: `Mayor ${this.mayorName || 'Charles'}`,
      businessman: `Executive ${this.businessmanName || 'Vance'}`,
      police: `Chief ${this.policeChiefName || 'Mercer'}`
    };
    const targetName = roleNames[roleKey] || 'this official';
    if (this.journalistInfluence.lastInterviewYear[roleKey] === this.year) {
      return {
        ok: false,
        alreadyThisYear: true,
        reason: `You already interviewed ${targetName} in ${this.year}. You can only interview each leader once per year (next available in ${this.year + 1}).`
      };
    }
    if (this.journalistReadyStories.length >= maxReady) {
      return {
        ok: false,
        notebookFull: true,
        reason: `Newsroom Publishing Queue is full (${maxReady}/${maxReady})! Return to ${this.cityName} News HQ to publish a story first.`
      };
    }
    return { ok: true, targetName };
  }

  // Generate a 3-round investigative street interview for Mayor, Business Man, or Police Chief:
  // Round 1: 2 of 3 questions succeed | Round 2: 2 of 3 succeed | Round 3: 1 of 3 succeeds.
  // Never reveals pass/fail mid-interview — only at the end!
  generateJournalistInterviewSession(roleKey) {
    const shuffle = (arr) => {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const city = this.cityName || 'Metrovale';
    const mayorName = this.mayorName || 'Charles';
    const bmName = this.businessmanName || 'Vance';
    const chiefName = this.policeChiefName || 'Mercer';
    const bs = this.businessStats || {};
    const grade = this.stats?.crimeGrade || 'B';
    const morale = this.stats?.avgMorale ?? this.stats?.morale ?? 80;

    if (roleKey === 'mayor') {
      const align = this.getActiveMayorAlignment();
      const isCorrupt = align === 'corrupt';
      const scenarios = [
        {
          opening: `"I have two minutes before a council briefing, reporter. ${city} is moving forward and my office stands behind every decision on the ledger."`,
          cue: `Mayor ${mayorName} is gripping a thick budget binder with sticky notes protruding from the municipal contracts section.`,
          rounds: [
            {
              prompt: 'Opening Angle — How do you open the conversation to get them talking about City Hall operations?',
              cue: `Notice how Mayor ${mayorName} immediately referenced "the ledger" and municipal priorities (Income Tax ${this.taxRate}%, Corp Tax ${this.corpTaxRate ?? 5}%).`,
              options: [
                {
                  label: 'Ask about the city tax balance and public funding priorities',
                  detail: 'Frame it around how the budget serves neighborhoods and local growth.',
                  isCorrect: true,
                  reply: `"Look, balancing ${this.taxRate}% income tax with ${this.corpTaxRate ?? 5}% corporate tax is never simple. People think City Hall prints money, when half the job is managing who shows up to those private budget meetings."`
                },
                {
                  label: 'Ask about the contracts binder tucked under their arm',
                  detail: 'Reference the municipal vendor reviews currently circulating City Hall.',
                  isCorrect: true,
                  reply: `"Every contractor in ${city} wants priority review. Between ${bmName}'s proposals and infrastructure bids, my desk never clears—and not everyone plays by the textbook."`
                },
                {
                  label: 'Ask a fluff question about their favorite city park',
                  detail: 'Keep it light and personal to ease into small talk.',
                  isCorrect: false,
                  reply: `"Oh, every park in ${city} is a treasure! Citizens love our green spaces. Anyway, my staff is signaling—let's keep moving."`
                }
              ]
            },
            {
              prompt: 'Follow-Up Press — Narrow down how City Hall handles outside pressure and oversight.',
              cue: `Mayor ${mayorName}'s tone shifts whenever private meetings, donors, or public approval (${morale}%) come up.`,
              options: [
                {
                  label: 'Press on who actually gets closed-door meetings before policy votes',
                  detail: 'Ask how business leaders and campaign backers get on the Mayor\'s calendar.',
                  isCorrect: true,
                  reply: `"Everyone asks for a hearing. Some weeks it's civic groups, other weeks it's ${bmName}'s people or precinct brass. You learn fast who keeps promises and who only shows up in election years."`
                },
                {
                  label: 'Ask how they respond when approval dips or critics question their integrity',
                  detail: 'Test whether they get defensive about oversight and accountability.',
                  isCorrect: true,
                  reply: `"Approval sits at ${morale}% right now, and trust me, every rumor in this town hits my desk before lunch. ${isCorrupt ? 'Sometimes you have to cut practical deals behind closed doors to keep things moving.' : 'I keep our audits open so nobody can twist the numbers.'}"`
                },
                {
                  label: 'Ask whether they plan to repaint City Hall before next election',
                  detail: 'Pivot to superficial civic aesthetics and ribbon-cuttings.',
                  isCorrect: false,
                  reply: `"City Hall's facade looks iconic at night! Our maintenance crews do great work. One last question—I'm late for council."`
                }
              ]
            },
            {
              prompt: 'Final Cornering Question — One last shot to get verifiable operational intel on the record.',
              cue: `Look closely at the slip in their last answer: follow the money, audits, and decision trail—not generic election slogans.`,
              options: [
                {
                  label: 'Ask directly for the audit trail on subsidies and private donor concessions',
                  detail: 'Pin them to specifics on how business subsidies, tax breaks, and campaign deals are decided.',
                  isCorrect: true,
                  reply: isCorrupt
                    ? `"Off the record—you didn't hear it from me—if a deal keeps the right people happy and funds flowing, I don't lose sleep over paperwork."`
                    : `"Check the public clerk's ledger yourself—every subsidy and tax vote is documented line by line, and I refuse backroom kickbacks."`
                },
                {
                  label: 'Ask them to predict their exact vote percentage next election',
                  detail: 'Push for a bold campaign headline quote.',
                  isCorrect: false,
                  reply: `"Voters always have the final say on January 1st. I don't speculate on polls. Good day, reporter."`
                },
                {
                  label: 'Ask if they enjoy walking the sidewalks of Metrovale',
                  detail: 'Close with a soft human-interest angle.',
                  isCorrect: false,
                  reply: `"Nothing beats fresh city air between meetings. Thanks for stopping by—my aide will send you a press release."`
                }
              ]
            }
          ]
        }
      ];
      const pick = scenarios[Math.floor(Math.random() * scenarios.length)];
      return {
        roleKey,
        roleBadge: '🏛 MAYORAL STREET INTERVIEW',
        targetTitle: `Mayor ${mayorName}`,
        subtitle: `ONE INTERVIEW PER YEAR (${this.year}) • 3-ROUND INVESTIGATIVE EXCHANGE`,
        opening: pick.opening,
        cue: pick.cue,
        rounds: pick.rounds.map(r => ({ ...r, options: shuffle(r.options) })),
        currentRound: 0,
        allSucceeded: true,
        lastReply: pick.opening
      };
    }

    if (roleKey === 'businessman') {
      const align = this.aiBusinessmanAlignment === 'corrupt' ? 'corrupt' : 'good';
      const isCorrupt = align === 'corrupt';
      return {
        roleKey,
        roleBadge: '💼 CORPORATE STREET INTERVIEW',
        targetTitle: `Executive ${bmName}`,
        subtitle: `ONE INTERVIEW PER YEAR (${this.year}) • 3-ROUND INVESTIGATIVE EXCHANGE`,
        opening: `"Make it quick, press. Time is money, and I have ${bs.ownedCount || 0} properties to oversee across ${city}."`,
        cue: `Executive ${bmName} glances down at an encrypted finance tablet showing property margins and city subsidy rates.`,
        rounds: [
          {
            prompt: 'Opening Angle — How do you get Executive ' + bmName + ' talking about their business empire?',
            cue: `${bmName} immediately brought up property margins and expansion across ${city}.`,
            options: shuffle([
              {
                label: 'Ask about their expansion strategy and property margins',
                detail: 'Focus on commercial/industrial holdings and monthly cash flow.',
                isCorrect: true,
                reply: `"Every block in ${city} is either an appreciating asset or wasted concrete. With corporate tax at ${this.corpTaxRate ?? 5}% and subsidies at ${this.businessSubsidy || 0}%, you adapt or get bought out."`
              },
              {
                label: 'Ask how they deal with City Hall tax and subsidy policies',
                detail: 'Probe their working relationship with Mayor ' + mayorName + '.',
                isCorrect: true,
                reply: `"Mayor ${mayorName} sets the rules, and smart executives know how to read the room. Whether we cooperate or push back depends on how City Hall treats private enterprise."`
              },
              {
                label: 'Ask about their favorite luxury suit tailor',
                detail: 'Lead with a lifestyle puff-piece question.',
                isCorrect: false,
                reply: `"Flattering, reporter, though my wardrobe isn't a balance sheet. Get to the point if you want a quote."`
              }
            ])
          },
          {
            prompt: 'Follow-Up Press — Probe how their storefronts and factories actually operate behind the scenes.',
            cue: `Watch how ${bmName} reacts when you mention workplace conditions, compliance inspections, or revenue tricks.`,
            options: shuffle([
              {
                label: 'Ask about worker conditions, environmental filters, and compliance costs',
                detail: 'Compare clean operations against profit-maximizing shortcuts.',
                isCorrect: true,
                reply: isCorrupt
                  ? `"Regulations are just a line item for people who can't afford good accountants. Double margins don't come from hugging smokestacks."`
                  : `"Fair wages and clean filters cost more upfront, sure—but loyal neighborhoods and steady subsidies pay off long-term."`
              },
              {
                label: 'Ask whether Metrovale P.D. inspections affect their holdings',
                detail: 'Bring up Chief ' + chiefName + ' and precinct scrutiny on local businesses.',
                isCorrect: true,
                reply: `"Chief ${chiefName}'s cruisers roll past my storefronts every week. ${isCorrupt ? 'Let\'s just say smart owners budget for smooth relations.' : 'My books are spotless—inspectors can check any shift they like.'}"`
              },
              {
                label: 'Ask if they plan to sponsor a local parade float',
                detail: 'Shift toward harmless community PR talk.',
                isCorrect: false,
                reply: `"My PR intern handles parade banners. I have a call with my lenders in sixty seconds—last question."`
              }
            ])
          },
          {
            prompt: 'Final Cornering Question — Press for hard, publishable intel on their operating ledger.',
            cue: `One sharp question cuts straight to their actual business ethics and hidden holdings—avoid broad fluff.`,
            options: shuffle([
              {
                label: 'Challenge them on the exact split of clean vs. off-the-books operations in their ledger',
                detail: 'Confront them with specifics about operating standards, debt leverage, and City Hall influence.',
                isCorrect: true,
                reply: isCorrupt
                  ? `"You're sharper than the usual beat hacks. Fine—print whatever your lawyers let you, because my profits are twice what the moral crowd pulls in."`
                  : `"Every single holding I run is above board—clean operations, fair wages, and transparent taxes. Put that on your front page."`
              },
              {
                label: 'Ask if they enjoy living in Metrovale',
                detail: 'End with a polite hometown soundbite.',
                isCorrect: false,
                reply: `"Great skyline, busy streets. My car is here—talk to my spokesperson if you need a headshot."`
              },
              {
                label: 'Ask what advice they give to kids starting a lemonade stand',
                detail: 'Go for a breezy inspirational quote.',
                isCorrect: false,
                reply: `"Buy lemons cheap, sell high. That's all I have time for today, reporter."`
              }
            ])
          }
        ],
        currentRound: 0,
        allSucceeded: true,
        lastReply: `"Make it quick, press. Time is money, and I have ${bs.ownedCount || 0} properties to oversee across ${city}."`
      };
    }

    // Police Chief Interview
    const align = this.getPoliceAlignment();
    const isCorrupt = align === 'corrupt';
    return {
      roleKey: 'police',
      roleBadge: '🚓 PRECINCT STREET INTERVIEW',
      targetTitle: `Chief ${chiefName}`,
      subtitle: `ONE INTERVIEW PER YEAR (${this.year}) • 3-ROUND INVESTIGATIVE EXCHANGE`,
      opening: `"Keep your mic out of my face, reporter. I'm on patrol oversight—crime grade sits at ${grade} and my officers have streets to cover."`,
      cue: `Chief ${chiefName} keeps checking a coded precinct radio and glancing toward the nearest patrol cruiser.`,
      rounds: [
        {
          prompt: 'Opening Angle — How do you open the exchange with Chief ' + chiefName + '?',
          cue: `Chief ${chiefName} led with precinct manpower, crime grade (${grade}), and street coverage.`,
          options: shuffle([
            {
              label: 'Ask about patrol deployment and the city\'s current crime grade',
              detail: 'Focus on precinct staffing, response times, and hotspot coverage.',
              isCorrect: true,
              reply: `"City crime averages ${this.stats?.avgCrime || 0}% right now. Patrol beats only stretch as far as the stations City Hall approves, so we have to choose where detectives spend their hours."`
            },
            {
              label: 'Ask how detectives decide which cases get prosecuted vs. quietly shelved',
              detail: 'Probe precinct investigation priorities and evidence handling.',
              isCorrect: true,
              reply: `"Every detective brings me leads from neighborhoods, shops, even City Hall rumors. Deciding which files go to trial—and which don't—is the weight of the badge."`
            },
            {
              label: 'Ask what coffee brand they stock in the precinct breakroom',
              detail: 'Try casual banter to loosen them up.',
              isCorrect: false,
              reply: `"Burnt and black, like every precinct on Earth. If you don't have a real question, let me get back to work."`
            }
          ])
        },
        {
          prompt: 'Follow-Up Press — Dig into how the precinct handles political and corporate pressure.',
          cue: `Listen for how Chief ${chiefName} talks about City Hall, ${bmName}'s shops, and internal discipline.`,
          options: shuffle([
            {
              label: 'Ask whether Mayor ' + mayorName + ' or Executive ' + bmName + ' ever lean on investigations',
              detail: 'Test precinct independence from political and business money.',
              isCorrect: true,
              reply: isCorrupt
                ? `"Everyone in this city has an arrangement, reporter. You think a precinct runs purely on gold stars and speeches?"`
                : `"Nobody buys a badge in my precinct—not ${bmName}, not City Hall. If a detective finds hard proof, we make the arrest."`
            },
            {
              label: 'Ask about rumors of off-the-books envelopes and evidence tampering',
              detail: 'Watch whether they deflect or defend precinct accountability.',
              isCorrect: true,
              reply: isCorrupt
                ? `"Street talk is cheap. Some cases vanish because witnesses get smart—not everything needs to end in handcuffs."`
                : `"Internal logs are tight. Every closed case goes straight into the precinct archive with full credibility records."`
            },
            {
              label: 'Ask how shiny the new patrol cruiser paint job is',
              detail: 'Ask a soft equipment-showcase question.',
              isCorrect: false,
              reply: `"Fleet maintenance keeps them running. One more question before I radio in."`
            }
          ])
        },
        {
          prompt: 'Final Cornering Question — One final question to nail down verifiable precinct intel.',
          cue: `Pin them directly on case verdicts, hush-money offers, and where their loyalty lies—skip harmless PR.`,
          options: shuffle([
            {
              label: 'Press directly on their case-verdict record and whether bribes ever change outcomes',
              detail: 'Confront them with the gap between official arrests and backroom deals.',
              isCorrect: true,
              reply: isCorrupt
                ? `"Look around, reporter—this badge earns what the city won't pay me. Just make sure you know who patrols your block before you print."`
                : `"Check our arrest archive yourself: we jail repeat offenders, expose corrupt shops, and take zero hush money. Quote me on that."`
            },
            {
              label: 'Ask if they prefer day shifts or night shifts',
              detail: 'End with a harmless lifestyle question.',
              isCorrect: false,
              reply: `"Crime doesn't check a watch, and neither do I. We're done here, reporter."`
            },
            {
              label: 'Ask if they plan to host a precinct bake sale',
              detail: 'Try a lighthearted closing angle.',
              isCorrect: false,
              reply: `"No comment on pastries. Have a safe walk back to the newsroom."`
            }
          ])
        }
      ],
      currentRound: 0,
      allSucceeded: true,
      lastReply: `"Keep your mic out of my face, reporter. I'm on patrol oversight—crime grade sits at ${grade} and my officers have streets to cover."`
    };
  }

  // Resolve a completed 3-round street interview (marks once-per-year limit whether succeeded or failed!)
  resolveJournalistInterview(roleKey, succeeded) {
    if (!this.journalistInfluence) this.journalistInfluence = this.createDefaultJournalistInfluence();
    if (!this.journalistInfluence.lastInterviewYear) {
      this.journalistInfluence.lastInterviewYear = { mayor: -1, businessman: -1, police: -1 };
    }
    this.journalistInfluence.lastInterviewYear[roleKey] = this.year;
    const nextYear = this.year + 1;

    const roleNames = {
      mayor: `Mayor ${this.mayorName || 'Charles'}`,
      businessman: `Executive ${this.businessmanName || 'Vance'}`,
      police: `Chief ${this.policeChiefName || 'Mercer'}`
    };
    const targetName = roleNames[roleKey] || 'the official';

    if (!succeeded) {
      this.addAlert(`🎙 Interview with ${targetName} concluded — unable to learn anything useful. Next interview available in ${nextYear}.`, 'info');
      return {
        ok: true,
        succeeded: false,
        targetName,
        nextYear,
        summary: `${targetName} kept their guard up and stuck to rehearsed talking points. You were unable to learn anything useful from this interview.`
      };
    }

    // Success route: confirm alignment & file an Exclusive Ready-to-Publish Story (ZERO immediate payout — paid on publish!)
    const cfg = CONFIG.JOURNALIST || {};
    const maxReady = cfg.maxReadyStories ?? 10;
    if (!Array.isArray(this.journalistReadyStories)) this.journalistReadyStories = [];
    const topic = roleKey === 'police' ? 'crime' : roleKey;
    const beatDef = cfg.storyBeats?.[topic] || { label: 'Exclusive Beat', icon: '🎙', color: '#fde047' };
    const truth = this.getBeatVerifiedTruth(topic);

    let title = '';
    let findingSummary = '';
    if (roleKey === 'mayor') {
      const name = this.mayorName || 'Charles';
      title = `EXCLUSIVE INTERVIEW: Mayor ${name}`;
      findingSummary = truth === 'corrupt'
        ? `Off-mic slip confirms Mayor ${name} is CORRUPT (Income Tax ${this.taxRate}%, Corp Tax ${this.corpTaxRate ?? 5}%).`
        : `On-record exchange confirms Mayor ${name} is MORAL and running clean civic books (Approval ${this.stats?.avgMorale || 80}%).`;
    } else if (roleKey === 'businessman') {
      const name = this.businessmanName || 'Vance';
      const bs = this.businessStats || {};
      title = `EXCLUSIVE INTERVIEW: Executive ${name}`;
      findingSummary = truth === 'corrupt'
        ? `On-street ambush confirms Executive ${name} is CORRUPT across ${bs.ownedCount || 0} holdings (${bs.corruptCount || 0} Corrupt).`
        : `Direct interview confirms Executive ${name} is MORAL across ${bs.ownedCount || 0} holdings.`;
    } else if (roleKey === 'police') {
      const name = this.policeChiefName || 'Mercer';
      title = `EXCLUSIVE INTERVIEW: Chief ${name}`;
      findingSummary = truth === 'corrupt'
        ? `Press ambush confirms Chief ${name} is CORRUPT (${this.aiPoliceActivity || 'Taking Bribes'}). Crime Grade: ${this.stats?.crimeGrade || 'B'}.`
        : `Direct exchange confirms Chief ${name} is MORAL (${this.aiPoliceActivity || 'Dispatching Patrols'}). Crime Grade: ${this.stats?.crimeGrade || 'B'}.`;
    } else {
      return { ok: false, reason: 'No interviewee nearby.' };
    }

    const story = {
      id: `story_${this.policeNextId++}`,
      topic,
      beatLabel: 'Exclusive Interview',
      icon: '🎙',
      color: '#fde047',
      title,
      targetName,
      targetTruth: truth,
      isExclusive: true,
      findingSummary,
      clues: [],
      completedDay: this.tickCount,
      baseTrust: cfg.exclusiveInterviewBaseTrust ?? 420,
      baseCash: cfg.exclusiveInterviewBaseCash ?? 25000
    };

    if (this.journalistReadyStories.length < maxReady) {
      this.journalistReadyStories.unshift(story);
    }
    this.addAlert(`🎙 EXCLUSIVE STORY READY: ${story.title} — Return to ${this.cityName} News HQ to publish!`, 'combo');
    return { ok: true, succeeded: true, targetName, nextYear, story, lead: { title: story.title, detail: story.findingSummary } };
  }

  // Legacy direct wrapper (routes through yearly-gated resolver)
  interviewAINPC(roleKey) {
    const check = this.canInterviewAINPC(roleKey);
    if (!check.ok) return check;
    return this.resolveJournalistInterview(roleKey, true);
  }

  // Publish ONE individual completed story at News HQ.
  // 2x2 Truth x Framing Matrix:
  //   - publishAngle === 'moral' (Favorable/Moral Story): helps target AI (+3% base mod; -3% crime for Police)
  //       * If targetTruth === 'moral'   -> MORAL of you (pays ★ Trust)
  //       * If targetTruth === 'corrupt' -> CORRUPT of you (cover-up; pays $ Cash)
  //   - publishAngle === 'corrupt' (Corruption/Scandal Story): harms target AI (-3% base mod; +3% crime for Police)
  //       * If targetTruth === 'corrupt' -> MORAL of you (honest exposé; pays ★ Trust)
  //       * If targetTruth === 'moral'   -> CORRUPT of you (false smear; pays $ Cash)
  publishJournalistStory(storyId, publishAngle = 'moral') {
    if (!Array.isArray(this.journalistReadyStories)) this.journalistReadyStories = [];
    const idx = this.journalistReadyStories.findIndex(s => s && s.id === storyId);
    if (idx < 0) {
      return { ok: false, reason: 'Story not found in your Newsroom Publishing Queue.' };
    }
    const [story] = this.journalistReadyStories.splice(idx, 1);
    if (!this.journalistInfluence) this.journalistInfluence = this.createDefaultJournalistInfluence();
    const ji = this.journalistInfluence;
    const cfg = CONFIG.JOURNALIST || {};
    const net = this.getJournalistNetworkDef();
    const step = cfg.storyImpactStep ?? 0.03;
    const cap = cfg.storyImpactCap ?? 0.30;
    const clampMod = (v) => Number(Math.max(-cap, Math.min(cap, v)).toFixed(2));

    const truthIsCorrupt = story.targetTruth === 'corrupt';
    const angleIsFavorable = publishAngle === 'moral';
    const helpsAI = angleIsFavorable;
    const isJournalistMoral = (angleIsFavorable && !truthIsCorrupt) || (!angleIsFavorable && truthIsCorrupt);

    ji.editionsPublished = (ji.editionsPublished || 0) + 1;
    this.journalistLastEditionDay = this.tickCount;

    let earnedTrust = 0;
    let earnedCash = 0;
    if (isJournalistMoral) {
      earnedTrust = Math.round((story.baseTrust || cfg.storyBaseTrust || 260) * net.trustMult);
      this.journalistTrust = (this.journalistTrust || 0) + earnedTrust;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) + 12;
    } else {
      earnedCash = Math.round((story.baseCash || cfg.storyBaseCash || 15000) * net.cashMult);
      this.journalistMoney = (this.journalistMoney || 0) + earnedCash;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 16;
    }

    // Apply non-compounding additive base % mod (never revealed as exact % to Journalist!)
    let directionPhrase = '';
    if (story.topic === 'mayor') {
      ji.stackedMayorVoteMod = clampMod((Number(ji.stackedMayorVoteMod) || 0) + (helpsAI ? step : -step));
      directionPhrase = helpsAI ? `lifted ${story.targetName}'s public standing` : `damaged ${story.targetName}'s public standing`;
    } else if (story.topic === 'businessman') {
      ji.stackedBizNetIncomeMod = clampMod((Number(ji.stackedBizNetIncomeMod) || 0) + (helpsAI ? step : -step));
      directionPhrase = helpsAI ? `boosted ${story.targetName}'s commercial momentum` : `pressured ${story.targetName}'s bottom line`;
    } else {
      // Police / Crime beat: helping Police lowers crime, harming Police raises crime
      ji.stackedCrimeMod = clampMod((Number(ji.stackedCrimeMod) || 0) + (helpsAI ? -step : step));
      directionPhrase = helpsAI ? `bolstered precinct trust and calmed street crime` : `shook precinct confidence and fueled street unrest`;
    }

    const headlinePrefix = angleIsFavorable ? 'SPOTLIGHT' : 'EXPOSÉ';
    const fullHeadline = `${headlinePrefix}: ${story.title.toUpperCase()}`;
    const rewardText = isJournalistMoral
      ? `+${earnedTrust.toLocaleString()} ★ Public Trust`
      : `+$${earnedCash.toLocaleString()} Cash`;
    const ethicsTag = isJournalistMoral ? 'MORAL REPORTING' : 'CORRUPT SPIN';

    ji.lastHeadline = {
      type: helpsAI ? 'pro_mayor' : 'anti_mayor',
      tag: `${isJournalistMoral ? '📰' : '🟣'} ${this.cityName.toUpperCase()} NEWS // ${ethicsTag}`,
      title: fullHeadline,
      body: `Reporter ${this.journalistName} published "${story.title}" via ${net.name} — coverage ${directionPhrase} (${rewardText}).`
    };

    if (!Array.isArray(this.journalistPublishedStories)) this.journalistPublishedStories = [];
    this.journalistPublishedStories.unshift({
      edition: ji.editionsPublished,
      mode: isJournalistMoral ? 'clean' : 'corrupt',
      publishAngle,
      targetTruth: story.targetTruth,
      topic: story.topic,
      title: fullHeadline,
      directionPhrase,
      date: `${this.year}.${String(this.month).padStart(2, '0')}`,
      earnedTrust,
      earnedCash
    });
    if (this.journalistPublishedStories.length > 20) this.journalistPublishedStories.length = 20;

    this.addAlert(
      `${isJournalistMoral ? '📰' : '🟣'} PUBLISHED (${ethicsTag}): "${story.title}" — ${directionPhrase} (${rewardText})!`,
      isJournalistMoral ? 'combo' : 'warn'
    );

    this.recalculateAll();
    this.recalculateTotals();
    return {
      ok: true,
      story,
      isJournalistMoral,
      helpsAI,
      earnedTrust,
      earnedCash,
      directionPhrase
    };
  }

  // Backward-compatible wrapper if called by legacy code
  publishJournalistEdition(mode = 'clean') {
    if (!Array.isArray(this.journalistReadyStories) || this.journalistReadyStories.length === 0) {
      return { ok: false, reason: 'No completed stories ready to publish! Complete a 3-hotspot investigation first.' };
    }
    const first = this.journalistReadyStories[0];
    const truthIsCorrupt = first.targetTruth === 'corrupt';
    // Match requested ethical mode ('clean' -> moral of journalist; 'corrupt' -> corrupt of journalist)
    const angle = mode === 'clean'
      ? (truthIsCorrupt ? 'corrupt' : 'moral')
      : (truthIsCorrupt ? 'moral' : 'corrupt');
    return this.publishJournalistStory(first.id, angle);
  }

  upgradeJournalistNetwork(currencyType = 'trust') {
    const tiers = CONFIG.JOURNALIST?.networkTiers || [];
    const cur = this.journalistNetworkTier || 1;
    if (cur >= tiers.length) return { ok: false, reason: 'Already at maximum Cyber Holo-News Network tier!' };
    const next = tiers[cur]; // cur is 1-based, so index cur is next tier
    if (currencyType === 'trust') {
      if ((this.journalistTrust || 0) < next.credCost) {
        return { ok: false, reason: `Insufficient Trust (${next.credCost.toLocaleString()} ★ required).` };
      }
      this.journalistTrust -= next.credCost;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) + 15;
    } else {
      if ((this.journalistMoney || 0) < next.cashCost) {
        return { ok: false, reason: `Insufficient Cash ($${next.cashCost.toLocaleString()} required).` };
      }
      this.journalistMoney -= next.cashCost;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 15;
    }
    this.journalistNetworkTier = next.tier;
    this.addAlert(`📡 NEWSROOM UPGRADED TO TIER ${next.tier}: ${next.name} (${next.trustMult}× Edition Reach & Payouts)!`, 'combo');
    return { ok: true, tier: next.tier, name: next.name };
  }

  // Direct Wild Card Newsroom Influence Modifiers + 3x Media Mogul Kingmaker (Select Mayor / Select Police Chief)
  runJournalistAction(actionId, payload = {}) {
    if (!this.journalistInfluence) this.journalistInfluence = this.createDefaultJournalistInfluence();
    const ji = this.journalistInfluence;
    const cfg = CONFIG.JOURNALIST || {};

    // === MAYOR TAB ===
    if (actionId === 'mayor_spotlight') {
      if ((ji.mayorStoryCooldownMonths || 0) > 0) return { ok: false, reason: `Mayor story cooldown (${ji.mayorStoryCooldownMonths}m).` };
      const cost = cfg.mayorSpotlightCost ?? 300;
      if ((this.journalistTrust || 0) < cost) return { ok: false, reason: `Need ${cost} ★ Trust.` };
      this.journalistTrust -= cost;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) + 8;
      ji.mayorHelpVoteMonths = 6;
      ji.mayorHurtVoteMonths = 0;
      ji.mayorStoryCooldownMonths = 4;
      ji.lastHeadline = { type: 'pro_mayor', tag: '📰 CIVIC SPOTLIGHT', title: `${this.cityName.toUpperCase()} NEWS PRAISES MAYOR ${this.mayorName.toUpperCase()}!`, body: `Glowing civic coverage lifted Mayor ${this.mayorName}'s approval and election standing.` };
      this.addAlert(`📰 MAYOR SPOTLIGHT PUBLISHED: Favorable coverage boosted Mayor ${this.mayorName}'s standing!`, 'combo');
      this.recalculateAll();
      return { ok: true };
    }
    if (actionId === 'mayor_expose') {
      if ((ji.mayorStoryCooldownMonths || 0) > 0) return { ok: false, reason: `Mayor story cooldown (${ji.mayorStoryCooldownMonths}m).` };
      const cost = cfg.mayorExposeCost ?? 450;
      if ((this.journalistTrust || 0) < cost) return { ok: false, reason: `Need ${cost} ★ Trust.` };
      this.journalistTrust -= cost;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) + 10;
      ji.mayorHurtVoteMonths = 6;
      ji.mayorHelpVoteMonths = 0;
      ji.mayorStoryCooldownMonths = 4;
      ji.lastHeadline = { type: 'anti_mayor', tag: '🔴 CITY HALL EXPOSÉ', title: `INVESTIGATIVE BOMBSHELL HAMMERS MAYOR ${this.mayorName.toUpperCase()}!`, body: `${this.cityName} News exposed City Hall missteps, damaging Mayor ${this.mayorName}'s election odds.` };
      this.addAlert(`🔍 MAYOR EXPOSÉ PUBLISHED: City Hall hit with damaging investigative coverage!`, 'combo');
      this.recalculateAll();
      return { ok: true };
    }
    if (actionId === 'mayor_puff_toggle') {
      ji.mayorPuffPact = !ji.mayorPuffPact;
      if (ji.mayorPuffPact) this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 8;
      this.recalculateAll();
      return { ok: true, enabled: ji.mayorPuffPact };
    }
    if (actionId === 'mayor_hitpiece') {
      if ((ji.mayorStoryCooldownMonths || 0) > 0) return { ok: false, reason: `Mayor story cooldown (${ji.mayorStoryCooldownMonths}m).` };
      const cost = cfg.mayorHitPieceCost ?? 18000;
      if ((this.journalistMoney || 0) < cost) return { ok: false, reason: `Need $${cost.toLocaleString()} Cash.` };
      this.journalistMoney -= cost;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 18;
      ji.mayorStoryCooldownMonths = 4;
      if (Math.random() < 0.20) {
        this.journalistTrust = Math.max(0, (this.journalistTrust || 0) - 150);
        this.addAlert(`⚠ LIBEL BACKFIRE: Tabloid hit piece debunked—public Trust damaged!`, 'danger');
        return { ok: true, backfired: true };
      }
      ji.mayorHurtVoteMonths = 6;
      ji.mayorHelpVoteMonths = 0;
      ji.lastHeadline = { type: 'anti_mayor', tag: '🟣 TABLOID HIT PIECE', title: `SCANDAL BLITZ ROCKS MAYOR ${this.mayorName.toUpperCase()}!`, body: `Relentless tabloid attacks dragged Mayor ${this.mayorName}'s poll numbers down.` };
      this.addAlert(`🟣 TABLOID HIT PIECE PUBLISHED: Scandal coverage damaged Mayor ${this.mayorName}'s election standing!`, 'warn');
      this.recalculateAll();
      return { ok: true };
    }

    // === BUSINESS MAN TAB ===
    if (actionId === 'biz_feature') {
      if ((ji.bizStoryCooldownMonths || 0) > 0) return { ok: false, reason: `Business story cooldown (${ji.bizStoryCooldownMonths}m).` };
      const cost = cfg.bizFeatureCost ?? 250;
      if ((this.journalistTrust || 0) < cost) return { ok: false, reason: `Need ${cost} ★ Trust.` };
      this.journalistTrust -= cost;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) + 6;
      ji.bizHelpProfitMonths = 6;
      ji.bizHurtProfitMonths = 0;
      ji.bizStoryCooldownMonths = 4;
      ji.lastHeadline = { type: 'pro_mayor', tag: '📰 COMMERCE FEATURE', title: `SHOP LOCAL FEATURE BOOSTS ${this.businessmanName.toUpperCase()}'S BUSINESSES!`, body: `Positive press drove heavy customer foot traffic to ${this.businessmanName}'s holdings.` };
      this.addAlert(`📰 BUSINESS FEATURE PUBLISHED: Positive press boosted ${this.businessmanName}'s profits!`, 'combo');
      this.recalculateAll();
      return { ok: true };
    }
    if (actionId === 'biz_watchdog') {
      if ((ji.bizStoryCooldownMonths || 0) > 0) return { ok: false, reason: `Business story cooldown (${ji.bizStoryCooldownMonths}m).` };
      const cost = cfg.bizWatchdogCost ?? 400;
      if ((this.journalistTrust || 0) < cost) return { ok: false, reason: `Need ${cost} ★ Trust.` };
      this.journalistTrust -= cost;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) + 10;
      ji.bizHurtProfitMonths = 6;
      ji.bizHelpProfitMonths = 0;
      ji.bizStoryCooldownMonths = 4;
      // Also flag corrupt shops for Police Chief!
      let exposed = 0;
      for (let y = 0; y < this.size; y++) {
        for (let x = 0; x < this.size; x++) {
          const b = this.grid[y][x]?.building;
          if (b && b.ownedByPlayer && b.businessEthics === 'corrupt') {
            b.exposedCorruptByPolice = true;
            exposed++;
          }
        }
      }
      if (exposed > 0) this.triggerBusinessmanCorruptFailureLoss(`${this.cityName} News watchdog report exposed ${exposed} corrupt property(ies)`);
      ji.lastHeadline = { type: 'anti_mayor', tag: '🔴 CONSUMER WATCHDOG', title: `BOYCOTT HITS ${this.businessmanName.toUpperCase()}${exposed > 0 ? `: ${exposed} Corrupt Shops Exposed!` : '!'}`, body: `${this.cityName} News revealed consumer abuses, slashing ${this.businessmanName}'s revenues.` };
      this.addAlert(`🔍 WATCHDOG EXPOSÉ: Boycotts hit ${this.businessmanName}'s profits${exposed > 0 ? ` and exposed ${exposed} corrupt shop(s)!` : '!'}`, 'combo');
      this.recalculateAll();
      return { ok: true };
    }
    if (actionId === 'biz_greenwash_toggle') {
      ji.bizGreenwashPact = !ji.bizGreenwashPact;
      if (ji.bizGreenwashPact) this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 10;
      this.recalculateAll();
      return { ok: true, enabled: ji.bizGreenwashPact };
    }
    if (actionId === 'biz_smear') {
      if ((ji.bizStoryCooldownMonths || 0) > 0) return { ok: false, reason: `Business story cooldown (${ji.bizStoryCooldownMonths}m).` };
      const cost = cfg.bizSmearCost ?? 15000;
      if ((this.journalistMoney || 0) < cost) return { ok: false, reason: `Need $${cost.toLocaleString()} Cash.` };
      this.journalistMoney -= cost;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 16;
      ji.bizHurtProfitMonths = 6;
      ji.bizHelpProfitMonths = 0;
      ji.bizStoryCooldownMonths = 4;
      ji.lastHeadline = { type: 'anti_mayor', tag: '🟣 SHORT-SELLER SMEAR', title: `PANIC SELL-OFF SLAMS ${this.businessmanName.toUpperCase()}'S EMPIRE!`, body: `Sensationalized safety rumors cratered customer traffic across ${this.businessmanName}'s businesses.` };
      this.addAlert(`🟣 SMEAR CAMPAIGN PUBLISHED: Market panic hurt ${this.businessmanName}'s profits!`, 'warn');
      this.recalculateAll();
      return { ok: true };
    }

    // === POLICE CHIEF TAB ===
    if (actionId === 'police_profile') {
      if ((ji.policeStoryCooldownMonths || 0) > 0) return { ok: false, reason: `Police story cooldown (${ji.policeStoryCooldownMonths}m).` };
      const cost = cfg.policeProfileCost ?? 250;
      if ((this.journalistTrust || 0) < cost) return { ok: false, reason: `Need ${cost} ★ Trust.` };
      this.journalistTrust -= cost;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) + 8;
      ji.policeHelpCrimeMonths = 6;
      ji.policeHurtCrimeMonths = 0;
      ji.policeStoryCooldownMonths = 4;
      ji.lastHeadline = { type: 'pro_mayor', tag: '📰 HERO PRECINCT PROFILE', title: `CITIZENS RALLY BEHIND CHIEF ${this.policeChiefName.toUpperCase()}!`, body: `Neighborhood tip-line specials boosted cooperation with Metrovale P.D., helping drive citywide crime down.` };
      this.addAlert(`📰 HERO PRECINCT PROFILE: Public cooperation is helping lower citywide crime!`, 'combo');
      this.recalculateAll();
      return { ok: true };
    }
    if (actionId === 'police_accountability') {
      if ((ji.policeStoryCooldownMonths || 0) > 0) return { ok: false, reason: `Police story cooldown (${ji.policeStoryCooldownMonths}m).` };
      const cost = cfg.policeAccountabilityCost ?? 400;
      if ((this.journalistTrust || 0) < cost) return { ok: false, reason: `Need ${cost} ★ Trust.` };
      this.journalistTrust -= cost;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) + 8;
      ji.policeHurtCrimeMonths = 6;
      ji.policeHelpCrimeMonths = 0;
      ji.policeStoryCooldownMonths = 4;
      this.policeCredibility = Math.max(0, (this.policeCredibility || 0) - 50);
      ji.lastHeadline = { type: 'anti_mayor', tag: '🔴 PRECINCT ACCOUNTABILITY', title: `PRECINCT AUDIT EXPOSES GAPS: Public Distrust Strains Order!`, body: `Hard-hitting reporting damaged Chief ${this.policeChiefName}'s credibility while street unrest rose.` };
      this.addAlert(`🔍 PRECINCT REPORT PUBLISHED: Public distrust hurt Chief ${this.policeChiefName}'s standing and raised street crime!`, 'warn');
      this.recalculateAll();
      return { ok: true };
    }
    if (actionId === 'police_fearmonger') {
      if ((ji.policeStoryCooldownMonths || 0) > 0) return { ok: false, reason: `Police story cooldown (${ji.policeStoryCooldownMonths}m).` };
      const burst = cfg.policeFearmongerBurstCash ?? 18000;
      this.journalistMoney = (this.journalistMoney || 0) + burst;
      this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 18;
      ji.policeHurtCrimeMonths = 6;
      ji.policeHelpCrimeMonths = 0;
      ji.policeStoryCooldownMonths = 6;
      ji.lastHeadline = { type: 'anti_mayor', tag: '🟣 FEARMONGERING SPECIAL', title: `"STREETS OUT OF CONTROL!" Ratings Bonanza Fuels Citywide Panic!`, body: `Sensational crime-panic coverage drew massive ad revenue (+$${burst.toLocaleString()}) while stoking street unrest.` };
      this.addAlert(`🟣 FEARMONGERING SPECIAL AIRED: +$${burst.toLocaleString()} Ad Cash as street panic drives crime upward!`, 'warn');
      this.recalculateAll();
      return { ok: true };
    }
    if (actionId === 'police_bury_toggle') {
      ji.policeBuryPact = !ji.policeBuryPact;
      if (ji.policeBuryPact) this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 8;
      return { ok: true, enabled: ji.policeBuryPact };
    }

    // === 👑 MEDIA MOGUL KINGMAKER DIRECTIVES (Greyed out until 3x: 30,000 ★ Trust OR $1,500,000 Cash!) ===
    if (actionId === 'kingmaker_select_mayor') {
      if (!this.isMediaMogulUnlocked()) {
        return { ok: false, reason: `Locked! Reach Media Mogul status (30,000 ★ Trust OR $1,500,000 Cash — 3× pivot threshold) to hand-pick the Mayor.` };
      }
      if ((ji.kingmakerMayorCooldownMonths || 0) > 0) {
        return { ok: false, reason: `Kingmaker Mayor blitz on cooldown (${ji.kingmakerMayorCooldownMonths}m).` };
      }
      const desiredAlign = payload.desiredAlign === 'corrupt' ? 'corrupt' : 'good';
      const useCash = payload.currency === 'funds';
      if (useCash) {
        const cost = cfg.kingmakerMayorCashCost ?? 100000;
        if ((this.journalistMoney || 0) < cost) return { ok: false, reason: `Need $${cost.toLocaleString()} Cash.` };
        this.journalistMoney -= cost;
        this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 25;
      } else {
        const cost = cfg.kingmakerMayorTrustCost ?? 2500;
        if ((this.journalistTrust || 0) < cost) return { ok: false, reason: `Need ${cost.toLocaleString()} ★ Trust.` };
        this.journalistTrust -= cost;
        this.journalistMoralScore = (this.journalistMoralScore ?? 10) + 15;
      }
      ji.kingmakerForcedMayorAlign = desiredAlign;
      ji.kingmakerMayorCooldownMonths = cfg.kingmakerCooldownMonths ?? 12;
      ji.lastHeadline = {
        type: desiredAlign === 'good' ? 'pro_mayor' : 'anti_mayor',
        tag: '👑 MEDIA MOGUL KINGMAKER // MAYOR MANDATE',
        title: `SHADOW KINGMAKER: ${this.journalistName.toUpperCase()} BACKS A ${(desiredAlign === 'corrupt' ? 'CORRUPT' : 'MORAL')} MAYOR FOR CITY HALL!`,
        body: `${this.cityName}'s Media Mogul unleashed a massive -25% media blitz against opposing incumbents and locked in a ${(desiredAlign === 'corrupt' ? 'CORRUPT' : 'MORAL')} Mayor for the next election!`
      };
      this.addAlert(`👑 MEDIA MOGUL MANDATE: Next Mayor replacement locked to ${(desiredAlign === 'corrupt' ? 'CORRUPT' : 'MORAL')}!`, 'combo');
      this.recalculateAll();
      return { ok: true, desiredAlign };
    }

    if (actionId === 'kingmaker_select_chief') {
      if (!this.isMediaMogulUnlocked()) {
        return { ok: false, reason: `Locked! Reach Media Mogul status (30,000 ★ Trust OR $1,500,000 Cash — 3× pivot threshold) to hand-pick the Police Chief.` };
      }
      if ((ji.kingmakerChiefCooldownMonths || 0) > 0) {
        return { ok: false, reason: `Kingmaker Police Chief swap on cooldown (${ji.kingmakerChiefCooldownMonths}m).` };
      }
      const desiredAlign = payload.desiredAlign === 'corrupt' ? 'corrupt' : 'good';
      const useCash = payload.currency === 'funds';
      if (useCash) {
        const cost = cfg.kingmakerChiefCashCost ?? 80000;
        if ((this.journalistMoney || 0) < cost) return { ok: false, reason: `Need $${cost.toLocaleString()} Cash.` };
        this.journalistMoney -= cost;
        this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 25;
      } else {
        const cost = cfg.kingmakerChiefTrustCost ?? 2000;
        if ((this.journalistTrust || 0) < cost) return { ok: false, reason: `Need ${cost.toLocaleString()} ★ Trust.` };
        this.journalistTrust -= cost;
        this.journalistMoralScore = (this.journalistMoralScore ?? 10) + 15;
      }
      const oldChief = this.policeChiefName || 'Mercer';
      const newChief = this.pickRandomPoliceChiefName(oldChief);
      this.policeChiefName = newChief;
      this.aiPoliceAlignment = desiredAlign;
      this.policeMoralScore = desiredAlign === 'corrupt' ? -30 : 30;
      this.aiPoliceStance = 'watchdog';
      this.aiPoliceActivity = desiredAlign === 'corrupt' ? 'Collecting Protection' : 'Dispatching Patrols';
      ji.kingmakerChiefCooldownMonths = cfg.kingmakerCooldownMonths ?? 12;
      ji.lastHeadline = {
        type: desiredAlign === 'good' ? 'pro_mayor' : 'anti_mayor',
        tag: '👑 MEDIA MOGUL KINGMAKER // PRECINCT SHAKEUP',
        title: `KINGMAKER SHAKEUP: Chief ${oldChief} Ousted — ${(desiredAlign === 'corrupt' ? 'CORRUPT' : 'MORAL')} Chief ${newChief} Sworn In!`,
        body: `Under relentless media pressure from ${this.journalistName}, City Council replaced Chief ${oldChief} with hand-picked ${(desiredAlign === 'corrupt' ? 'CORRUPT' : 'MORAL')} Chief ${newChief}!`
      };
      this.addAlert(`👑 MEDIA MOGUL SHAKEUP: Replaced Chief ${oldChief} with hand-picked ${(desiredAlign === 'corrupt' ? 'CORRUPT' : 'MORAL')} Chief ${newChief}!`, 'combo');
      this.recalculateAll();
      return { ok: true, oldChief, newChief, desiredAlign };
    }

    return { ok: false, reason: 'Unknown Journalist directive.' };
  }

  // Carry-Over Pivot 1: $500,000+ Cash -> Become Business Man carrying full Cash!
  pivotJournalistToBusinessman() {
    const req = CONFIG.JOURNALIST?.pivotBizCash ?? 500000;
    if ((this.journalistMoney || 0) < req) {
      return { ok: false, reason: `Need at least $${req.toLocaleString()} Cash to pivot into Business Man (currently $${(this.journalistMoney || 0).toLocaleString()}).` };
    }
    const carryCash = Math.round(this.journalistMoney);
    const oldReporter = this.journalistName || 'Sloane';
    this.hasPlayedJournalistBefore = true;
    if (this.hasPlayedBusinessmanBefore && this.previousPlayerBusinessState) {
      this.restorePlayerBusinessSnapshot();
      this.businessMoney = Math.max(0, Math.round((this.businessMoney || 0) + carryCash));
    } else {
      this.businessMoney = carryCash;
    }
    this.hasPlayedBusinessmanBefore = true;
    this.businessmanName = oldReporter;
    this.playerRole = 'businessman';
    // Hand <City Name> News over to a fresh AI Journalist!
    this.journalistName = this.pickRandomJournalistName(oldReporter);
    this.aiJournalistAlignment = Math.random() < 0.5 ? 'good' : 'corrupt';
    this.aiJournalistActivity = 'Hunting Street Scoops';
    this.addAlert(`💼 CAREER PIVOT: ${oldReporter} invested $${carryCash.toLocaleString()} from ${this.cityName} News to become Metrovale's Business Tycoon! New AI Journalist ${this.journalistName} now runs the Newsroom.`, 'combo');
    this.recalculateAll();
    return { ok: true, carryCash };
  }

  // Carry-Over Pivot 2: 10,000+ ★ Trust -> Apply to become Police Chief carrying Trust over as Credibility!
  pivotJournalistToPoliceChief() {
    const req = CONFIG.JOURNALIST?.pivotChiefTrust ?? 10000;
    if ((this.journalistTrust || 0) < req) {
      return { ok: false, reason: `Need at least ${req.toLocaleString()} ★ Trust to become Police Chief (currently ${(this.journalistTrust || 0).toLocaleString()} ★).` };
    }
    const carryTrust = Math.round(this.journalistTrust);
    const oldReporter = this.journalistName || 'Sloane';
    this.hasPlayedJournalistBefore = true;
    this.policeChiefName = oldReporter;
    this.playerRole = 'police';
    if (!this.hasPlayedPoliceBefore) {
      this.resetPoliceChiefState();
      this.policeCredibility = carryTrust;
      this.policeMoralScore = 40;
    } else {
      this.policeCredibility = Math.round((this.policeCredibility || 0) + carryTrust);
    }
    this.hasPlayedPoliceBefore = true;
    // Hand <City Name> News over to a fresh AI Journalist!
    this.journalistName = this.pickRandomJournalistName(oldReporter);
    this.aiJournalistAlignment = Math.random() < 0.5 ? 'good' : 'corrupt';
    this.aiJournalistActivity = 'Hunting Street Scoops';
    this.addAlert(`🚓 CAREER PIVOT: Civic Journalist ${oldReporter} appointed Police Chief carrying ${carryTrust.toLocaleString()} ★ Trust as Credibility! New AI Journalist ${this.journalistName} now runs ${this.cityName} News.`, 'combo');
    this.recalculateAll();
    return { ok: true, carryTrust };
  }

  // Cross-Role 4th-Tab Actions (Mayor PUBLIC RELATIONS | Business Man MEDIA | Police Chief JOURNALIST)
  mayorMediaAction(type) {
    if (!this.journalistInfluence) this.journalistInfluence = this.createDefaultJournalistInfluence();
    const ji = this.journalistInfluence;
    if (type === 'press_conference') {
      if (this.money < 4000) return { ok: false, reason: 'Need $4,000 City Funds.' };
      this.money -= 4000;
      ji.mayorHelpVoteMonths = Math.max(ji.mayorHelpVoteMonths || 0, 4);
      ji.mayorHurtVoteMonths = 0;
      this.addAlert(`📰 PRESS CONFERENCE HELD ($4k): Positive coverage boosts Mayor approval & +10% vote (4 mo)!`, 'combo');
      this.recalculateAll();
      return { ok: true };
    }
    if (type === 'pay_puff_pieces') {
      if (this.aiJournalistAlignment !== 'corrupt') {
        this.triggerCorruptionCrimeSurge(`Moral Journalist ${this.journalistName} exposed Mayor ${this.mayorName}'s cash-for-coverage bribe`);
        ji.mayorHurtVoteMonths = 6;
        return { ok: false, reason: `Moral Journalist ${this.journalistName} rejected your hush money and published an exposé (-15% vote & +20% crime)!` };
      }
      if (this.money < 12000) return { ok: false, reason: 'Need $12,000 City Funds.' };
      this.money -= 12000;
      this.journalistMoney = (this.journalistMoney || 0) + 12000;
      ji.mayorPuffPact = true;
      ji.mayorHelpVoteMonths = 6;
      ji.mayorHurtVoteMonths = 0;
      this.addAlert(`🟣 MEDIA PAYOFF ($12k): Corrupt Journalist ${this.journalistName} running pro-Mayor puff pieces (+10% vote, 6 mo)!`, 'warn');
      this.recalculateAll();
      return { ok: true };
    }
    return { ok: false, reason: 'Unknown press directive.' };
  }

  bmMediaAction(type) {
    if (!this.journalistInfluence) this.journalistInfluence = this.createDefaultJournalistInfluence();
    const ji = this.journalistInfluence;
    if (type === 'sponsor_feature') {
      if ((this.businessMoney || 0) < 12000) return { ok: false, reason: 'Need $12,000 Personal Cash.' };
      this.businessMoney -= 12000;
      ji.bizHelpProfitMonths = Math.max(ji.bizHelpProfitMonths || 0, 6);
      ji.bizHurtProfitMonths = 0;
      this.addAlert(`📰 SPONSORED COMMUNITY FEATURE ($12k): +15% Business Profit boost (6 mo)!`, 'combo');
      this.recalculateAll();
      return { ok: true };
    }
    if (type === 'greenwash_toggle') {
      if (!ji.bizGreenwashPact && this.aiJournalistAlignment !== 'corrupt') {
        this.triggerBusinessmanCorruptFailureLoss(`Moral Journalist ${this.journalistName} exposed ${this.businessmanName}'s attempted Greenwashing payoff`);
        return { ok: false, reason: `Moral Journalist ${this.journalistName} exposed your Greenwash bribe! (-15% Business Income for 6 mo)` };
      }
      ji.bizGreenwashPact = !ji.bizGreenwashPact;
      this.addAlert(ji.bizGreenwashPact ? `🟣 GREENWASH / PR SPIN ACTIVE ($3,500/mo): Corrupt factory pollution morale penalty HALVED & +12% profit!` : `Greenwash / PR Spin turned off.`, 'warn');
      this.recalculateAll();
      return { ok: true, enabled: ji.bizGreenwashPact };
    }
    return { ok: false, reason: 'Unknown media directive.' };
  }

  policeMediaAction(type) {
    if (!this.journalistInfluence) this.journalistInfluence = this.createDefaultJournalistInfluence();
    const ji = this.journalistInfluence;
    if (type === 'crime_briefing') {
      if ((this.policeCredibility || 0) < 180) return { ok: false, reason: 'Need 180 ★ Credibility.' };
      this.policeCredibility -= 180;
      ji.policeHelpCrimeMonths = Math.max(ji.policeHelpCrimeMonths || 0, 6);
      ji.policeHurtCrimeMonths = 0;
      this.addAlert(`📰 CRIME BRIEFING AIRED (180 ★): Citizen tip-lines cut citywide crime by -15% (6 mo)!`, 'combo');
      this.recalculateAll();
      return { ok: true };
    }
    if (type === 'bury_leaks') {
      if (this.aiJournalistAlignment !== 'corrupt') {
        this.triggerCorruptionCrimeSurge(`Moral Journalist ${this.journalistName} exposed Chief ${this.policeChiefName}'s attempt to silence the press`);
        return { ok: false, reason: `Moral Journalist ${this.journalistName} refused your payoff and exposed the cover-up (+20% crime surge)!` };
      }
      if ((this.policeMoney || 0) < 10000) return { ok: false, reason: 'Need $10,000 Personal Funds.' };
      this.policeMoney -= 10000;
      this.journalistMoney = (this.journalistMoney || 0) + 10000;
      ji.policeBuryPact = true;
      ji.policeHurtCrimeMonths = 0;
      if (this.policeInfluence) this.policeInfluence.corruptionCrimeSurgeMonths = 0;
      this.addAlert(`🟣 PRESS PAYOFF ($10k): Corrupt Journalist ${this.journalistName} killed precinct scandal leaks!`, 'warn');
      this.recalculateAll();
      return { ok: true };
    }
    return { ok: false, reason: 'Unknown journalist directive.' };
  }

  billJournalistForNewMonth() {
    if (!this.journalistInfluence) this.journalistInfluence = this.createDefaultJournalistInfluence();
    const ji = this.journalistInfluence;
    const cfg = CONFIG.JOURNALIST || {};

    if ((ji.mayorHelpVoteMonths || 0) > 0) ji.mayorHelpVoteMonths--;
    if ((ji.mayorHurtVoteMonths || 0) > 0) ji.mayorHurtVoteMonths--;
    if ((ji.bizHelpProfitMonths || 0) > 0) ji.bizHelpProfitMonths--;
    if ((ji.bizHurtProfitMonths || 0) > 0) ji.bizHurtProfitMonths--;
    if ((ji.policeHelpCrimeMonths || 0) > 0) ji.policeHelpCrimeMonths--;
    if ((ji.policeHurtCrimeMonths || 0) > 0) ji.policeHurtCrimeMonths--;
    if ((ji.mayorStoryCooldownMonths || 0) > 0) ji.mayorStoryCooldownMonths--;
    if ((ji.bizStoryCooldownMonths || 0) > 0) ji.bizStoryCooldownMonths--;
    if ((ji.policeStoryCooldownMonths || 0) > 0) ji.policeStoryCooldownMonths--;
    if ((ji.kingmakerMayorCooldownMonths || 0) > 0) ji.kingmakerMayorCooldownMonths--;
    if ((ji.kingmakerChiefCooldownMonths || 0) > 0) ji.kingmakerChiefCooldownMonths--;

    // Monthly stipend + active corrupt PR retainers
    if (this.playerRole === 'journalist') {
      this.journalistMoney = (this.journalistMoney || 0) + (cfg.monthlyStipend ?? 800);
      if (ji.mayorPuffPact) {
        this.journalistMoney += (cfg.mayorPuffIncomeMonthly ?? 3000);
        this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 3;
      }
      if (ji.bizGreenwashPact) {
        this.journalistMoney += (cfg.bizGreenwashIncomeMonthly ?? 3500);
        this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 3;
      }
      if (ji.policeBuryPact) {
        this.journalistMoney += (cfg.policeBuryScandalIncomeMonthly ?? 2500);
        this.journalistMoralScore = (this.journalistMoralScore ?? 10) - 3;
      }
    } else if (ji.bizGreenwashPact) {
      // Player/AI Business Man pays monthly Greenwash fee to AI Journalist
      const fee = cfg.bizGreenwashIncomeMonthly ?? 3500;
      if ((this.businessMoney || 0) >= fee) {
        this.businessMoney -= fee;
        this.journalistMoney = (this.journalistMoney || 0) + fee;
      } else {
        ji.bizGreenwashPact = false;
      }
    }
  }

  // Autonomous AI Journalist (Good vs Corrupt) — active whenever player is Mayor, Business Man, or Police Chief!
  stepAIJournalist() {
    if (this.playerRole === 'journalist') return;
    if (this.day !== 1) return;
    if (!this.journalistInfluence) this.journalistInfluence = this.createDefaultJournalistInfluence();
    const ji = this.journalistInfluence;
    const isGood = this.aiJournalistAlignment !== 'corrupt';

    if (isGood) {
      this.aiJournalistActivity = 'Investigating City Hall';
      this.journalistTrust = (this.journalistTrust || 0) + 450;
      // Good AI Journalist exposes corrupt players or spotlights clean governance!
      if (this.getActiveMayorAlignment() === 'corrupt' && (ji.mayorStoryCooldownMonths || 0) <= 0 && Math.random() < 0.45) {
        ji.mayorHurtVoteMonths = 6;
        ji.mayorHelpVoteMonths = 0;
        ji.mayorStoryCooldownMonths = 6;
        ji.lastHeadline = { type: 'anti_mayor', tag: `📰 ${this.cityName.toUpperCase()} NEWS // EXPOSÉ`, title: `AI JOURNALIST ${this.journalistName.toUpperCase()} EXPOSES CORRUPT MAYOR!`, body: `Independent reporting from ${this.cityName} News hammered Mayor ${this.mayorName}'s re-election odds.` };
        this.addAlert(`📰 AI JOURNALIST ${this.journalistName} (MORAL) published a damaging Mayor Exposé!`, 'warn');
      } else if ((this.businessStats?.corruptCount || 0) > 0 && (ji.bizStoryCooldownMonths || 0) <= 0 && Math.random() < 0.45) {
        this.aiJournalistActivity = 'Exposing Corrupt Shops';
        ji.bizHurtProfitMonths = 6;
        ji.bizHelpProfitMonths = 0;
        ji.bizStoryCooldownMonths = 6;
        ji.lastHeadline = { type: 'anti_mayor', tag: `📰 ${this.cityName.toUpperCase()} NEWS // WATCHDOG`, title: `CONSUMER EXPOSÉ SLAMS ${this.businessmanName.toUpperCase()}'S CORRUPT SHOPS!`, body: `${this.journalistName} exposed corrupt business practices across Metrovale.` };
        this.addAlert(`📰 AI JOURNALIST ${this.journalistName} (MORAL) ran a Business Watchdog Exposé!`, 'warn');
      } else if (this.getPoliceAlignment() === 'good' && (ji.policeStoryCooldownMonths || 0) <= 0 && Math.random() < 0.35) {
        this.aiJournalistActivity = 'Profiling Metrovale P.D.';
        ji.policeHelpCrimeMonths = 6;
        ji.policeStoryCooldownMonths = 6;
        this.addAlert(`📰 AI JOURNALIST ${this.journalistName} (MORAL) aired a Hero Precinct Profile!`, 'info');
      } else {
        this.aiJournalistActivity = 'Hunting Street Scoops';
      }
    } else {
      // Corrupt AI Journalist chases ratings & cash!
      this.aiJournalistActivity = 'Spinning Tabloid Clickbait';
      this.journalistMoney = (this.journalistMoney || 0) + 18000;
      if ((ji.policeStoryCooldownMonths || 0) <= 0 && Math.random() < 0.35) {
        this.aiJournalistActivity = 'Airing Crime Fearmongering';
        ji.policeHurtCrimeMonths = 6;
        ji.policeStoryCooldownMonths = 8;
        ji.lastHeadline = { type: 'anti_mayor', tag: `🟣 ${this.cityName.toUpperCase()} TABLOID // PANIC`, title: `FEARMONGERING SPECIAL: Tabloid Panic Stokes City Crime!`, body: `Corrupt Journalist ${this.journalistName} hyped crime hysteria for ad ratings.` };
        this.addAlert(`🟣 AI JOURNALIST ${this.journalistName} (CORRUPT) aired Crime Fearmongering!`, 'warn');
      } else if (!ji.bizGreenwashPact && (this.businessStats?.ownedCount || 0) > 0 && (ji.bizStoryCooldownMonths || 0) <= 0 && Math.random() < 0.30) {
        this.aiJournalistActivity = 'Running Corporate Smears';
        ji.bizHurtProfitMonths = 6;
        ji.bizStoryCooldownMonths = 8;
        this.addAlert(`🟣 AI JOURNALIST ${this.journalistName} (CORRUPT) published a Tabloid Smear on ${this.businessmanName}!`, 'warn');
      }
    }
  }

  triggerInvestigationDiscovery(assignment, radius, effectiveness) {
    const cfg = CONFIG.POLICE_CHIEF || {};
    const ax = assignment.x;
    const ay = assignment.y;
    const alreadyQueuedCoord = (tx, ty, kind) =>
      (this.policePendingCases || []).some(c => c.kind === kind && Math.hypot(c.x - tx, c.y - ty) <= 3);

    if (!Array.isArray(this.policeRecentTemplates)) this.policeRecentTemplates = [];
    const registerTemplate = (tplId) => {
      if (!tplId) return;
      this.policeRecentTemplates.unshift(tplId);
      if (this.policeRecentTemplates.length > 6) this.policeRecentTemplates.length = 6;
    };

    // Check 1: Unexposed Corrupt Business within investigation radius
    let corruptBizTile = null;
    this.applyRadialEffect(ax, ay, radius, (nt) => {
      if (corruptBizTile) return;
      const b = nt.building;
      if (b && b.category === 'zones' && b.ownedByPlayer && b.businessEthics === 'corrupt' && !b.exposedCorruptByPolice) {
        if (!alreadyQueuedCoord(nt.x, nt.y, 'corrupt_business')) {
          corruptBizTile = nt;
        }
      }
    });

    if (corruptBizTile && Math.random() < (0.48 + 0.32 * effectiveness)) {
      const b = corruptBizTile.building;
      const zName = CONFIG.ZONE_LEVELS[b.zoneType]?.[Math.max(1, b.level || 1)]?.name || 'Business';
      const bribe = 6000 + (b.level || 1) * 2500;
      const sq = this.formatSquare(corruptBizTile.x, corruptBizTile.y);
      const puzzle = typeof window.buildPoliceInvestigationCase === 'function'
        ? window.buildPoliceInvestigationCase('corrupt_business', {
            sector: sq,
            ownerName: this.businessmanName || 'Vance',
            bizName: zName,
            targetLabel: zName,
            recentTemplateIds: this.policeRecentTemplates
          })
        : null;
      if (puzzle) registerTemplate(puzzle.templateId);

      const caseObj = {
        id: `case_${this.policeNextId++}`,
        assignmentId: assignment.id,
        kind: 'corrupt_business',
        title: puzzle ? puzzle.title : `Corrupt Business Probe: ${zName}`,
        offenderLabel: zName,
        x: corruptBizTile.x,
        y: corruptBizTile.y,
        maxUnlockedStage: 1,
        status: 'awaiting_chief',
        fieldProgress: 0,
        stages: puzzle ? puzzle.stages : [],
        stage4: puzzle ? puzzle.stage4 : { arrestSummary: '', bribeOfferFlavor: '' },
        credibilityGain: 75,
        bribeAmount: bribe,
        credibilityPenaltyOnBribe: 15,
        createdTick: this.tickCount
      };
      this.policePendingCases.push(caseObj);
      this.addAlert(
        `📋 NEW CASE (TAB 1/4 READY) at ${sq}: Detective opened "${caseObj.title}"! Open Case Files to review Clue #1.`,
        'combo',
        { x: corruptBizTile.x, y: corruptBizTile.y }
      );
      return;
    }

    // Check 2: Corrupt Mayor activity near City Hall or active corrupt schemes
    const ch = this.findCityHall();
    const distToHall = Math.hypot(ax - ch.x, ay - ch.y);
    const activeCorruptCampaign = Object.keys(this.activeCampaignOptions || {}).some(id => {
      if (!this.activeCampaignOptions[id]) return false;
      const opt = this.getCampaignOptions().find(o => o.id === id);
      return opt && opt.type === 'corrupt';
    });
    const mc = this.mayorCommunity || {};
    const activeCorruptPolicy = Boolean(mc.permitFreeze || mc.antiBusinessFakeNews || mc.backroomDeal);
    const mayorIsCorrupt = this.aiMayorAlignment === 'corrupt' || activeCorruptCampaign || activeCorruptPolicy;

    if (mayorIsCorrupt && (distToHall <= 12 || Math.random() < 0.24) && !alreadyQueuedCoord(ch.x, ch.y, 'corrupt_mayor') && Math.random() < (0.38 + 0.30 * effectiveness)) {
      const scheme = mc.backroomDeal
        ? 'a secret Backroom Kickback Deal'
        : mc.antiBusinessFakeNews
          ? 'an Anti-Business Fake News smear campaign'
          : mc.permitFreeze
            ? 'an unlawful Permit Freeze'
            : activeCorruptCampaign
              ? 'corrupt municipal election slush spending'
              : 'off-the-books City Hall payoffs';
      const sq = this.formatSquare(ch.x, ch.y);
      const puzzle = typeof window.buildPoliceInvestigationCase === 'function'
        ? window.buildPoliceInvestigationCase('corrupt_mayor', {
            sector: sq,
            mayorName: this.mayorName || 'Charles',
            scheme,
            targetLabel: `Mayor ${this.mayorName || 'Charles'}`,
            recentTemplateIds: this.policeRecentTemplates
          })
        : null;
      if (puzzle) registerTemplate(puzzle.templateId);

      const caseObj = {
        id: `case_${this.policeNextId++}`,
        assignmentId: assignment.id,
        kind: 'corrupt_mayor',
        title: puzzle ? puzzle.title : `City Hall Corruption Probe: Mayor ${this.mayorName || 'Charles'}`,
        offenderLabel: `Mayor ${this.mayorName || 'Charles'}`,
        x: ch.x,
        y: ch.y,
        maxUnlockedStage: 1,
        status: 'awaiting_chief',
        fieldProgress: 0,
        stages: puzzle ? puzzle.stages : [],
        stage4: puzzle ? puzzle.stage4 : { arrestSummary: '', bribeOfferFlavor: '' },
        credibilityGain: 110,
        bribeAmount: 10500,
        credibilityPenaltyOnBribe: 20,
        createdTick: this.tickCount
      };
      this.policePendingCases.push(caseObj);
      this.addAlert(
        `📋 CITY HALL CASE (TAB 1/4 READY): Detective opened "${caseObj.title}"! Open Case Files to review Clue #1.`,
        'combo',
        { x: ch.x, y: ch.y }
      );
      return;
    }

    // Check 3: Repeat Offender Syndicate Case -> 3-stage puzzle culminating in 2-Yr -20% Crime Circle (R=10) + Credibility OR Bribe!
    const tile = this.getTile(ax, ay);
    const localCrime = tile ? tile.crime : 25;
    const sq = this.formatSquare(ax, ay);
    const puzzle = typeof window.buildPoliceInvestigationCase === 'function'
      ? window.buildPoliceInvestigationCase('repeat_offender', {
          sector: sq,
          recentTemplateIds: this.policeRecentTemplates
        })
      : null;
    if (puzzle) registerTemplate(puzzle.templateId);

    const bribeAmt = Math.round((4800 + localCrime * 85) / 100) * 100;
    const caseObj = {
      id: `case_${this.policeNextId++}`,
      assignmentId: assignment.id,
      kind: 'repeat_offender',
      title: puzzle ? puzzle.title : `Repeat Offender Syndicate at ${sq}`,
      offenderLabel: puzzle ? puzzle.offenderLabel : 'Repeat Offender Ring',
      x: ax,
      y: ay,
      maxUnlockedStage: 1,
      status: 'awaiting_chief',
      fieldProgress: 0,
      stages: puzzle ? puzzle.stages : [],
      stage4: puzzle ? puzzle.stage4 : { arrestSummary: '', bribeOfferFlavor: '' },
      credibilityGain: 85,
      bribeAmount: bribeAmt,
      credibilityPenaltyOnBribe: 15,
      crimeReductionRadius: cfg.repeatOffenderRadius ?? 10,
      crimeReductionPct: cfg.repeatOffenderCrimeReduction ?? 0.20,
      durationDays: cfg.repeatOffenderDurationDays ?? 720,
      createdTick: this.tickCount
    };
    this.policePendingCases.push(caseObj);
    this.addAlert(
      `📋 NEW CASE (TAB 1/4 READY) at ${sq}: Detective opened "${caseObj.title}"! Open Case Files to direct the investigation.`,
      'combo',
      { x: ax, y: ay }
    );
  }

  // Submit the Chief's deductive order on Tab 1 (stageIndex 0), Tab 2 (1), or Tab 3 (2).
  // Wrong choice immediately closes the case and returns the failure explanation!
  submitPoliceCaseChoice(caseId, stageIndex, optionId) {
    if (!Array.isArray(this.policePendingCases)) return { ok: false, reason: 'No active cases.' };
    const idx = this.policePendingCases.findIndex(c => c.id === caseId);
    if (idx === -1) return { ok: false, reason: 'Case not found.' };
    const c = this.policePendingCases[idx];
    if (c.status !== 'awaiting_chief') return { ok: false, reason: 'Detective is currently out in the field.' };
    if ((stageIndex + 1) !== c.maxUnlockedStage) return { ok: false, reason: 'This stage has already been completed.' };
    const stageObj = c.stages?.[stageIndex];
    if (!stageObj) return { ok: false, reason: 'Stage data unavailable.' };
    const opt = (stageObj.options || []).find(o => o.id === optionId);
    if (!opt) return { ok: false, reason: 'Option not found.' };

    stageObj.chosenOptionId = opt.id;
    stageObj.chosenLabel = opt.label;

    if (opt.ok) {
      stageObj.outcome = 'success';
      if (stageIndex < 2) {
        c.status = 'field_work';
        c.fieldProgress = 0;
        this.addAlert(
          `✓ ORDER ACCEPTED on "${c.title}" (Tab ${stageIndex + 1}/4): Detective heading back to the field for Tab ${stageIndex + 2}...`,
          'info',
          { x: c.x, y: c.y }
        );
        return { ok: true, failed: false, unlockedVerdict: false, caseObj: c };
      } else {
        // Stage 3 Final Strategy succeeded -> Unlock Tab 4 (Verdict) immediately as the focus!
        c.maxUnlockedStage = 4;
        c.status = 'awaiting_chief';
        c.fieldProgress = 100;
        this.addAlert(
          `⚖ CASE CRACKED! "${c.title}" succeeded on Final Strategy — Tab 4 (Verdict) is ready for Arrest or Bribe!`,
          'combo',
          { x: c.x, y: c.y }
        );
        return { ok: true, failed: false, unlockedVerdict: true, caseObj: c };
      }
    }

    // Wrong option -> Immediately close the case!
    stageObj.outcome = 'fail';
    stageObj.failReason = opt.failReason || 'The lead contradicted the evidence and the suspect slipped away.';
    c.status = 'closed_failed';
    this.policePendingCases.splice(idx, 1);

    const credPenalty = stageIndex === 2 ? 4 : 2;
    this.policeCredibility = Math.max(0, (this.policeCredibility || 0) - credPenalty);

    if (stageIndex === 2) {
      if (!Array.isArray(this.policeCrimeHeatZones)) this.policeCrimeHeatZones = [];
      this.policeCrimeHeatZones.push({
        id: `hz_${this.policeNextId++}`,
        x: c.x,
        y: c.y,
        radius: 6,
        delta: 10,
        daysRemaining: CONFIG.POLICE_CHIEF?.failedStingHeatDays ?? 14,
        label: `Blown Sting (${c.offenderLabel || 'Suspects'})`
      });
    }

    if (!Array.isArray(this.policeIntelLog)) this.policeIntelLog = [];
    this.policeIntelLog.unshift({
      id: c.id,
      kind: c.kind,
      outcome: 'failed',
      title: c.title,
      summary: `Case closed on Tab ${stageIndex + 1}/4 (-${credPenalty} Cred${stageIndex === 2 ? ', +10% local heat for 14d' : ''}).`,
      x: c.x,
      y: c.y,
      date: `${this.year}.${String(this.month).padStart(2, '0')}`
    });
    if (this.policeIntelLog.length > 24) this.policeIntelLog.length = 24;

    this.addAlert(
      `✕ CASE CLOSED (FAILED) on Tab ${stageIndex + 1} for "${c.title}": ${stageObj.failReason}`,
      'warn',
      { x: c.x, y: c.y }
    );
    this.recalculateAll();
    return { ok: true, failed: true, stageIndex, failReason: stageObj.failReason, caseSnapshot: c };
  }

  resolvePoliceCase(caseId, choice = 'jail') {
    if (!Array.isArray(this.policePendingCases)) return { ok: false, reason: 'No pending cases.' };
    const idx = this.policePendingCases.findIndex(c => c.id === caseId);
    if (idx === -1) return { ok: false, reason: 'Case not found.' };
    const c = this.policePendingCases[idx];
    if ((c.maxUnlockedStage || 1) < 4 && Array.isArray(c.stages) && c.stages.length > 0) {
      return { ok: false, reason: 'Complete Tabs 1-3 before issuing a Tab 4 Verdict.' };
    }
    this.policePendingCases.splice(idx, 1);
    if (!Array.isArray(this.policeIntelLog)) this.policeIntelLog = [];

    if (choice === 'bribe') {
      const amt = c.bribeAmount || 5000;
      const pen = c.credibilityPenaltyOnBribe || 15;
      this.policeMoney = (this.policeMoney || 0) + amt;
      this.policeCredibility = Math.max(0, (this.policeCredibility || 0) - pen);
      this.policeMoralScore = (this.policeMoralScore ?? 10) - 20;
      if (!Array.isArray(this.policeCrimeHeatZones)) this.policeCrimeHeatZones = [];
      this.policeCrimeHeatZones.push({
        id: `hz_${this.policeNextId++}`,
        x: c.x,
        y: c.y,
        radius: 6,
        delta: 8,
        daysRemaining: CONFIG.POLICE_CHIEF?.bribeCrimeHeatDays ?? 21,
        label: `Bribed Offenders (${c.offenderLabel || 'Syndicate'})`
      });
      this.policeIntelLog.unshift({
        id: c.id,
        kind: c.kind,
        outcome: 'bribe',
        title: c.title,
        summary: `Took $${amt.toLocaleString()} bribe (-${pen} Cred; +8% local crime heat for 21d).`,
        x: c.x,
        y: c.y,
        date: `${this.year}.${String(this.month).padStart(2, '0')}`
      });
      this.addAlert(
        `💜 BRIBE ACCEPTED at ${this.formatSquare(c.x, c.y)}: Chief ${this.policeChiefName || 'Mercer'} pocketed +$${amt.toLocaleString()} (-${pen} Credibility, crime reduction forfeited & local crime emboldened).`,
        'warn',
        { x: c.x, y: c.y }
      );
    } else {
      const cred = c.credibilityGain || 75;
      this.policeCredibility = (this.policeCredibility || 0) + cred; // Uncapped Credibility!
      this.policeMoralScore = (this.policeMoralScore ?? 10) + 15;

      if (c.kind === 'repeat_offender') {
        if (!Array.isArray(this.policeSuppressionZones)) this.policeSuppressionZones = [];
        this.policeSuppressionZones.push({
          id: `sup_${this.policeNextId++}`,
          x: c.x,
          y: c.y,
          radius: c.crimeReductionRadius || 10,
          reductionPct: c.crimeReductionPct || 0.20,
          daysRemaining: c.durationDays || 720,
          label: c.offenderLabel || 'Repeat Offender'
        });
        this.policeIntelLog.unshift({
          id: c.id,
          kind: c.kind,
          outcome: 'jail',
          title: c.title,
          summary: `Jailed! -20% Crime (10-sq radius, 2 yrs) & +${cred} Credibility.`,
          x: c.x,
          y: c.y,
          date: `${this.year}.${String(this.month).padStart(2, '0')}`
        });
        this.addAlert(
          `⚖ OFFENDER JAILED at ${this.formatSquare(c.x, c.y)}! -20% Crime in a 10-square radius for 2 years (+${cred} Credibility).`,
          'info',
          { x: c.x, y: c.y }
        );
      } else if (c.kind === 'corrupt_business') {
        const t = this.getTile(c.x, c.y);
        if (t && t.building) {
          t.building.exposedCorruptByPolice = true;
        }
        this.policeIntelLog.unshift({
          id: c.id,
          kind: c.kind,
          outcome: 'expose',
          title: c.title,
          summary: `Exposed & neutralized corrupt business crime (+${cred} Credibility).`,
          x: c.x,
          y: c.y,
          date: `${this.year}.${String(this.month).padStart(2, '0')}`
        });
        this.addAlert(
          `⚖ CORRUPT BUSINESS EXPOSED at ${this.formatSquare(c.x, c.y)}! Its illegal crime spillover is neutralized (+${cred} Credibility).`,
          'info',
          { x: c.x, y: c.y }
        );
      } else {
        this.policeIntelLog.unshift({
          id: c.id,
          kind: c.kind,
          outcome: 'expose',
          title: c.title,
          summary: `Indicted Mayor corruption scheme (+${cred} Credibility).`,
          x: c.x,
          y: c.y,
          date: `${this.year}.${String(this.month).padStart(2, '0')}`
        });
        this.addAlert(
          `⚖ MAYOR CORRUPTION DOSSIER FILED! Chief ${this.policeChiefName || 'Mercer'} gained +${cred} Credibility.`,
          'info',
          { x: c.x, y: c.y }
        );
      }
    }

    if (this.policeIntelLog.length > 24) this.policeIntelLog.length = 24;
    this.recalculateAll();
    return { ok: true, resolvedCase: c, choice };
  }

  clearMultiTileBuildingAt(x, y) {
    const t = this.getTile(x, y);
    if (!t || !t.building) return;
    const b = t.building;
    const sz = b.size || 1;
    const ox = b.originX ?? x;
    const oy = b.originY ?? y;
    for (let dy = 0; dy < sz; dy++) {
      for (let dx = 0; dx < sz; dx++) {
        const sub = this.getTile(ox + dx, oy + dy);
        if (sub && sub.building && sub.building.id === b.id) {
          sub.building = null;
        }
      }
    }
  }

  // Place a tool on tile (x, y)
  placeTool(x, y, toolId, free = false) {
    const tile = this.getTile(x, y);
    if (!tile) return { ok: false, reason: 'Out of bounds' };
    const tool = CONFIG.TOOLS[toolId];
    if (!tool) return { ok: false, reason: 'Unknown tool' };
    const footprint = tool.size || 1;

    // Demolish tool
    if (toolId === 'demolish') {
      if (!tile.building && !tile.undergroundPower && !tile.undergroundWater && !tile.elevatedRail && tile.terrain !== 'forest') {
        return { ok: false, reason: 'Nothing to demolish here' };
      }
      if (!free && this.money < tool.cost) {
        return { ok: false, reason: 'Insufficient funds ($5 required)' };
      }
      if (!free) this.money -= tool.cost;

      if (tile.building) {
        if (tile.building.ringCenter) {
          this.breakRingAt(tile.building.ringCenter.x, tile.building.ringCenter.y);
        }
        if ((tile.building.size || 1) > 1) {
          this.clearMultiTileBuildingAt(x, y);
        } else {
          tile.building = null;
          tile.elevatedRail = false;
        }
      } else if (tile.elevatedRail) {
        tile.elevatedRail = false;
      } else if (tile.undergroundWater) {
        tile.undergroundWater = false;
      } else if (tile.undergroundPower) {
        tile.undergroundPower = false;
      } else if (tile.terrain === 'forest') {
        tile.terrain = 'land';
      }
      this.recalculateAll();
      return { ok: true, action: 'demolish' };
    }

    // Underground Power Conduit can be placed under ANY tile (even rivers, roads, or buildings)
    if (toolId === 'powerline_under') {
      if (tile.undergroundPower) {
        return { ok: false, reason: 'Underground power conduit already exists here' };
      }
      if (!free && this.money < tool.cost) {
        return { ok: false, reason: `Insufficient funds ($${tool.cost} needed)` };
      }
      if (!free) this.money -= tool.cost;
      tile.undergroundPower = true;
      this.recalculateAll();
      return { ok: true, action: 'place' };
    }

    // Underground Water Pipe can be placed under ANY tile (even rivers, roads, or buildings)
    if (toolId === 'water_pipe') {
      if (tile.undergroundWater) {
        return { ok: false, reason: 'Underground water pipe already exists here' };
      }
      if (!free && this.money < tool.cost) {
        return { ok: false, reason: `Insufficient funds ($${tool.cost} needed)` };
      }
      if (!free) this.money -= tool.cost;
      tile.undergroundWater = true;
      this.recalculateAll();
      return { ok: true, action: 'place' };
    }

    // Special Case: 2x2 Railway Station — can straddle or sit adjacent to where roads and raised rail cross!
    if (toolId === 'railway_station') {
      const sz = tool.size || 2;
      for (let dy = 0; dy < sz; dy++) {
        for (let dx = 0; dx < sz; dx++) {
          const sub = this.getTile(x + dx, y + dy);
          if (!sub) return { ok: false, reason: `Not enough space at map edge for ${sz}x${sz} Railway Station` };
          if (sub.terrain === 'river' || sub.terrain === 'lake') {
            return { ok: false, reason: `Cannot build ${sz}x${sz} Railway Station on water` };
          }
          if (sub.building && sub.building.id === 'railway_station') {
            return { ok: false, reason: 'Railway Station already built here' };
          }
          if (!free && sub.building && !['road', 'avenue', 'highway', 'monorail'].includes(sub.building.id)) {
            return { ok: false, reason: 'Railway Station footprint blocked — bulldoze existing buildings first' };
          }
        }
      }

      if (!free) {
        let hasRoadNear = false;
        let hasRailNear = false;
        for (let dy = -1; dy <= sz; dy++) {
          for (let dx = -1; dx <= sz; dx++) {
            const isCornerOutside = (dx < 0 || dx >= sz) && (dy < 0 || dy >= sz);
            if (isCornerOutside) continue;
            const ct = this.getTile(x + dx, y + dy);
            if (this.isRoadSurface(ct)) hasRoadNear = true;
            if (this.hasRail(ct)) hasRailNear = true;
          }
        }
        if (!hasRoadNear || !hasRailNear) {
          return { ok: false, reason: 'Railway Station must be placed where roads and raised rail cross or meet!' };
        }
        if (this.money < tool.cost) {
          return { ok: false, reason: `Insufficient funds ($${tool.cost} needed)` };
        }
        this.money -= tool.cost;
      }

      for (let dy = 0; dy < sz; dy++) {
        for (let dx = 0; dx < sz; dx++) {
          const sub = this.getTile(x + dx, y + dy);
          if (sub.building && (sub.building.size || 1) > 1) {
            this.clearMultiTileBuildingAt(x + dx, y + dy);
          }
          const hadRoad = Boolean(sub.building && ['road', 'avenue', 'highway'].includes(sub.building.id));
          const underlyingRoad = hadRoad ? sub.building.id : null;
          if (sub.terrain === 'forest') sub.terrain = 'land';
          sub.building = {
            id: 'railway_station',
            category: 'roads',
            size: sz,
            originX: x,
            originY: y,
            isOrigin: dx === 0 && dy === 0,
            isRenderAnchor: dx === sz - 1 && dy === sz - 1,
            hadUnderlyingRoad: hadRoad,
            underlyingRoad,
            hasElevatedRail: true,
            level: 1,
            pop: 0,
            maxPop: 0,
            construction: 0,
            bridge: false,
            placedTick: this.tickCount,
            variant: (x * 7 + y * 13) % 3
          };
          sub.elevatedRail = true;
        }
      }

      this.recalculateAll();
      return { ok: true, action: 'place', cost: tool.cost };
    }

    // Multi-tile (e.g. 2x2, 3x3, or 5x5) building validation & placement
    if (footprint > 1) {
      for (let dy = 0; dy < footprint; dy++) {
        for (let dx = 0; dx < footprint; dx++) {
          const sub = this.getTile(x + dx, y + dy);
          if (!sub) return { ok: false, reason: `Not enough space at map edge for ${footprint}x${footprint} building` };
          if (sub.terrain === 'river' || sub.terrain === 'lake') {
            return { ok: false, reason: `Cannot build ${footprint}x${footprint} structure on water` };
          }
          if (!free && sub.building) {
            return { ok: false, reason: `${footprint}x${footprint} footprint blocked — bulldoze existing structures first` };
          }
        }
      }

      if (!free && this.money < tool.cost) {
        return { ok: false, reason: `Insufficient funds ($${tool.cost} needed)` };
      }
      if (!free) this.money -= tool.cost;

      for (let dy = 0; dy < footprint; dy++) {
        for (let dx = 0; dx < footprint; dx++) {
          const sub = this.getTile(x + dx, y + dy);
          if (sub.building && (sub.building.size || 1) > 1) {
            this.clearMultiTileBuildingAt(x + dx, y + dy);
          }
          if (sub.terrain === 'forest') sub.terrain = 'land';
          sub.building = {
            id: toolId,
            category: tool.category,
            size: footprint,
            originX: x,
            originY: y,
            isOrigin: dx === 0 && dy === 0,
            isRenderAnchor: dx === footprint - 1 && dy === footprint - 1,
            level: 1,
            pop: 0,
            maxPop: 0,
            construction: 0,
            bridge: false,
            placedTick: this.tickCount,
            variant: (x * 7 + y * 13) % 3
          };
        }
      }

      this.recalculateAll();
      return { ok: true, action: 'place', cost: tool.cost };
    }

    // Water checks: only roads, avenues, highways, monorails, and above-ground powerlines can cross rivers as bridges/spans
    const isWater = tile.terrain === 'river' || tile.terrain === 'lake';
    const canBridge = ['road', 'avenue', 'highway', 'monorail', 'powerline_above'].includes(toolId);

    if (isWater && !canBridge) {
      return { ok: false, reason: 'Cannot build structures on water (only bridges & power lines)' };
    }
    if (isWater && tile.terrain === 'lake' && toolId !== 'powerline_above') {
      return { ok: false, reason: 'Bridges can only span across rivers' };
    }

    const actualCost = isWater ? tool.cost * 2 : tool.cost;

    // Special Case 1: Building Raised Rail (`monorail`) directly OVER an existing Road (`road`, `avenue`, `highway`)
    if (toolId === 'monorail' && tile.building && ['road', 'avenue', 'highway'].includes(tile.building.id)) {
      if (tile.building.hasElevatedRail || tile.elevatedRail) {
        return { ok: false, reason: 'Raised rail already built over this road' };
      }
      if (!free && this.money < actualCost) {
        return { ok: false, reason: `Insufficient funds ($${actualCost} needed)` };
      }
      if (!free) this.money -= actualCost;
      tile.building.hasElevatedRail = true;
      tile.elevatedRail = true;
      this.recalculateAll();
      return { ok: true, action: 'place', cost: actualCost };
    }

    // Special Case 2: Building a Road (`road`, `avenue`, `highway`) UNDER an existing Raised Rail (`monorail`)
    if (['road', 'avenue', 'highway'].includes(toolId) && tile.building && tile.building.id === 'monorail') {
      if (!free && this.money < actualCost) {
        return { ok: false, reason: `Insufficient funds ($${actualCost} needed)` };
      }
      if (!free) this.money -= actualCost;
      tile.building = {
        id: toolId,
        category: 'roads',
        hasElevatedRail: true,
        level: 1,
        pop: 0,
        maxPop: 0,
        construction: 0,
        bridge: isWater,
        placedTick: this.tickCount,
        variant: (x * 7 + y * 13) % 3
      };
      tile.elevatedRail = true;
      this.recalculateAll();
      return { ok: true, action: 'place', cost: actualCost };
    }

    // Check existing building
    const hadElevatedRail = Boolean(tile.elevatedRail || (tile.building && tile.building.hasElevatedRail));
    if (tile.building) {
      if (tile.building.id === toolId) {
        return { ok: false, reason: 'Already built here' };
      }
      const isRoadUpgrade =
        (tile.building.id === 'road' && (toolId === 'avenue' || toolId === 'highway')) ||
        (tile.building.id === 'avenue' && toolId === 'highway');
      const isEmptyZoneReplace = tile.building.category === 'zones' && tile.building.level === 0 && tool.category === 'zones';

      if (!isRoadUpgrade && !isEmptyZoneReplace) {
        return { ok: false, reason: 'Tile occupied — bulldoze first' };
      }
    }

    if (!free && this.money < actualCost) {
      return { ok: false, reason: `Insufficient funds ($${actualCost} needed)` };
    }

    if (!free) this.money -= actualCost;

    if (tile.terrain === 'forest') {
      tile.terrain = 'land';
    }

    if (tool.category === 'zones') {
      const zoneType = toolId.replace('zone_', ''); // 'res', 'comm', 'ind'
      tile.building = {
        id: toolId,
        category: 'zones',
        zoneType,
        level: 0,
        pop: 0,
        maxPop: 0,
        construction: 100,
        bridge: false,
        ringCenter: null,
        ringIndex: -1,
        placedTick: this.tickCount,
        variant: (x * 7 + y * 13) % 3
      };
    } else {
      const keepRail = toolId === 'monorail' || (['road', 'avenue', 'highway'].includes(toolId) && hadElevatedRail);
      tile.building = {
        id: toolId,
        category: tool.category,
        hasElevatedRail: keepRail,
        level: 1,
        pop: 0,
        maxPop: 0,
        construction: 0,
        bridge: isWater,
        placedTick: this.tickCount,
        variant: (x * 7 + y * 13) % 3
      };
      if (keepRail) tile.elevatedRail = true;
      if (toolId === 'water_pump') {
        const hasWaterSq = this.pumpHasWaterSource(x, y, tool.radius || 6);
        tile.building.hasWaterSource = hasWaterSq;
        if (!hasWaterSq && !free) {
          this.addAlert(`Water Pumping Station at ${this.formatSquare(x, y)} needs a water square (river or lake) within its 6-tile range to work!`, 'warn', { x, y });
        }
      }
    }

    this.recalculateAll();
    return { ok: true, action: 'place', cost: actualCost };
  }

  breakRingAt(cx, cy) {
    const offsets = [
      [-1, -1], [0, -1], [1, -1],
      [-1,  0],          [1,  0],
      [-1,  1], [0,  1], [1,  1]
    ];
    for (const [dx, dy] of offsets) {
      const t = this.getTile(cx + dx, cy + dy);
      if (t && t.building && t.building.ringCenter &&
          t.building.ringCenter.x === cx && t.building.ringCenter.y === cy) {
        t.building.ringCenter = null;
        t.building.ringIndex = -1;
        if (t.building.level === 4) {
          t.building.level = 3;
          const l3 = CONFIG.ZONE_LEVELS[t.building.zoneType][3];
          t.building.maxPop = l3.maxPop;
          t.building.pop = Math.min(t.building.pop, l3.maxPop);
        }
      }
    }
    this.rings = this.rings.filter(r => !(r.cx === cx && r.cy === cy));
  }

  recalculateAll() {
    // 1. Bootstrap power & water so mutually connected Power Plants <-> Water Pumping Stations can energize and water each other
    this.recalculatePower(true);
    this.recalculateWater();
    // 2. Enforce strict rule: Power Plants require Water (t.watered) to generate power; if unwatered, their power output turns off
    this.recalculatePower(false);
    this.recalculateWater();
    this.recalculateOverlays();
    this.recalculateTotals();
  }

  // Returns utility requirements & operational state for any building tile:
  // - Power Plants: need Water only (since they make power)
  // - Civic, Edu & Morale, Special Projects (Stadium), Air Scrubber, Bus Station, Railway Station, and Zones: need BOTH Power and Water
  // - City Park & Plaza (`park`): needs NEITHER Power nor Water
  // - Water Pumping Station (`water_pump`): needs Power only (and a water square in its 6-tile range to make water)
  // - Transit Roads (`road`, `avenue`, `highway`): need NEITHER Power nor Water
  // - Raised Rail (`monorail`): needs Power only (not Water)
  getBuildingUtilityStatus(tile) {
    if (!tile || !tile.building) {
      return { needsPower: false, needsWater: false, hasPower: true, hasWater: true, operational: true };
    }
    const b = tile.building;
    const id = b.id;
    const def = CONFIG.TOOLS[id];

    if (id === 'park' || ['road', 'avenue', 'highway', 'powerline_above'].includes(id)) {
      return { needsPower: false, needsWater: false, hasPower: true, hasWater: true, operational: true };
    }

    if (id === 'monorail') {
      return {
        needsPower: true,
        needsWater: false,
        hasPower: Boolean(tile.powered),
        hasWater: true,
        operational: Boolean(tile.powered)
      };
    }

    if (id === 'water_pump') {
      const hasSource = b.hasWaterSource !== false;
      return {
        needsPower: true,
        needsWater: false,
        hasPower: Boolean(tile.powered),
        hasWater: hasSource,
        operational: Boolean(tile.powered && hasSource)
      };
    }

    if (def && def.powerGen) {
      return {
        needsPower: false,
        needsWater: true,
        hasPower: Boolean(tile.watered),
        hasWater: Boolean(tile.watered),
        operational: Boolean(tile.watered)
      };
    }

    return {
      needsPower: true,
      needsWater: true,
      hasPower: Boolean(tile.powered),
      hasWater: Boolean(tile.watered),
      operational: Boolean(tile.powered && tile.watered)
    };
  }

  isBuildingOperational(tile) {
    return this.getBuildingUtilityStatus(tile).operational;
  }

  // Only power lines (powerline_above and powerline_under) and power plants transport electricity.
  // Roads do NOT transport power! Power plants require Water (t.watered) to generate electricity.
  recalculatePower(ignoreWaterRequirement = false) {
    let totalGen = 0;
    let totalUse = 0;
    const queue = [];
    const visited = new Set();

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        t.powered = false;
        if (t.building) {
          const def = CONFIG.TOOLS[t.building.id];
          if (def && def.powerGen) {
            const plantHasWater = ignoreWaterRequirement || Boolean(t.watered);
            if (plantHasWater) {
              if (!((t.building.size || 1) > 1 && !t.building.isOrigin)) {
                totalGen += def.powerGen;
              }
              t.powered = true;
              queue.push([x, y]);
              visited.add(`${x},${y}`);
            }
          }
          if (def && def.powerUse) {
            if ((t.building.size || 1) > 1 && !t.building.isOrigin) continue;
            const lvlMult = t.building.category === 'zones' ? Math.max(1, t.building.level) : 1;
            totalUse += def.powerUse * lvlMult;
          }
          if (t.building.hasElevatedRail && t.building.id !== 'monorail' && t.building.id !== 'railway_station') {
            totalUse += CONFIG.TOOLS.monorail.powerUse || 3;
          }
        }
      }
    }

    // 1. Propagate electricity ONLY through Power Plants, Pylon Power Lines (powerline_above), and Underground Power Conduits (undergroundPower)
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
    const energizedConductors = [];
    while (queue.length > 0) {
      const [cx, cy] = queue.shift();
      energizedConductors.push([cx, cy]);
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        const nt = this.getTile(nx, ny);
        if (!nt) continue;
        const key = `${nx},${ny}`;
        if (visited.has(key)) continue;

        const isPowerLineOrPlant =
          nt.undergroundPower ||
          Boolean(nt.building && (nt.building.id === 'powerline_above' || (CONFIG.TOOLS[nt.building.id]?.powerGen && (ignoreWaterRequirement || nt.watered))));

        if (isPowerLineOrPlant) {
          visited.add(key);
          nt.powered = true;
          queue.push([nx, ny]);
        }
      }
    }

    // 2. Energize buildings & zones within 1 tile of any energized power line / underground conduit / power plant
    // (Note: Roads do not transport power; buildings themselves do not conduct power across roads)
    for (const [cx, cy] of energizedConductors) {
      for (const [dx, dy] of dirs) {
        const nt = this.getTile(cx + dx, cy + dy);
        if (!nt || !nt.building) continue;
        // Power plants make power (they only require water, not external power)
        if (CONFIG.TOOLS[nt.building.id]?.powerGen) continue;
        // Roads do not transport or store power unless they have undergroundPower or raised rail
        if (['road', 'avenue', 'highway'].includes(nt.building.id) && !nt.undergroundPower && !nt.building.hasElevatedRail) {
          continue;
        }
        nt.powered = true;
        // If this is part of a multi-tile building (2x2 or 5x5), power the entire multi-tile footprint
        if ((nt.building.size || 1) > 1 && nt.building.originX !== undefined) {
          const ox = nt.building.originX;
          const oy = nt.building.originY;
          const sz = nt.building.size;
          for (let sdy = 0; sdy < sz; sdy++) {
            for (let sdx = 0; sdx < sz; sdx++) {
              const sub = this.getTile(ox + sdx, oy + sdy);
              if (sub) sub.powered = true;
            }
          }
        }
      }
    }

    this.stats.powerGenerated = totalGen;
    this.stats.powerConsumed = totalUse;
  }

  // Water Pumping Stations require Power (t.powered) and at least one water square (river or lake) within their range to operate,
  // and deliver water through connected Underground Water Pipes (undergroundWater). Underground Water Pipes do not need electricity.
  recalculateWater() {
    const queue = [];
    const visited = new Set();

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        t.pipeWatered = false;
        t.watered = (t.terrain === 'river' || t.terrain === 'lake');
      }
    }

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (t.building && t.building.id === 'water_pump') {
          const def = CONFIG.TOOLS.water_pump;
          const rad = def?.radius || 6;
          const hasWaterSquare = this.pumpHasWaterSource(x, y, rad);
          t.building.hasWaterSource = hasWaterSquare;

          if (t.powered && hasWaterSquare) {
            t.watered = true;
            t.pipeWatered = true;
            queue.push([x, y]);
            visited.add(`${x},${y}`);
            this.applyRadialEffect(x, y, rad, (nt) => {
              nt.watered = true;
            });
          }
        }
      }
    }

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
    const pressurizedPipes = [];
    while (queue.length > 0) {
      const [cx, cy] = queue.shift();
      pressurizedPipes.push([cx, cy]);
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        const nt = this.getTile(nx, ny);
        if (!nt) continue;
        const key = `${nx},${ny}`;
        if (visited.has(key)) continue;

        const isWaterPipe = nt.undergroundWater || Boolean(nt.building && nt.building.id === 'water_pump' && nt.powered && nt.building.hasWaterSource);
        if (isWaterPipe) {
          visited.add(key);
          nt.pipeWatered = true;
          nt.watered = true;
          queue.push([nx, ny]);
        }
      }
    }

    // Each pressurized Underground Water Pipe delivers water to tiles within 2 squares
    for (const [px, py] of pressurizedPipes) {
      this.applyRadialEffect(px, py, 2, (nt) => {
        nt.watered = true;
      });
    }

    // Propagate water across multi-tile footprints (2x2 and 5x5) if any tile of the footprint receives water
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (t.watered && t.building && (t.building.size || 1) > 1 && t.building.originX !== undefined) {
          const ox = t.building.originX;
          const oy = t.building.originY;
          const sz = t.building.size;
          for (let sdy = 0; sdy < sz; sdy++) {
            for (let sdx = 0; sdx < sz; sdx++) {
              const sub = this.getTile(ox + sdx, oy + sdy);
              if (sub) sub.watered = true;
            }
          }
        }
      }
    }
  }

  recalculateOverlays() {
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        t.pollution = 0;
        t.crime = 5;
        t.traffic = 0;
        t.health = t.watered ? 55 : 45;
        t.morale = t.watered ? 72 : 68;
        t.roadAccess = false;

        if (t.terrain === 'forest') t.pollution -= 8;
        if (t.terrain === 'river' || t.terrain === 'lake') {
          t.morale += 6;
        }
      }
    }

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        let foundRoad = false;
        for (let dy = -3; dy <= 3 && !foundRoad; dy++) {
          for (let dx = -3; dx <= 3 && !foundRoad; dx++) {
            const nt = this.getTile(x + dx, y + dy);
            if (this.isRoadSurface(nt)) {
              foundRoad = true;
            }
          }
        }
        t.roadAccess = foundRoad;
      }
    }

    let activeRailStationCount = 0;
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (t.building && t.building.id === 'railway_station' && (!((t.building.size || 1) > 1 && !t.building.isOrigin)) && t.powered && t.watered) {
          activeRailStationCount++;
        }
      }
    }

    const transitReducers = [];

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (!t.building) continue;
        const b = t.building;
        if ((b.size || 1) > 1 && !b.isOrigin) continue;
        const def = CONFIG.TOOLS[b.id];
        if (!def) continue;

        const isOnline = this.isBuildingOperational(t);

        if (b.category === 'zones') {
          const zDef = CONFIG.ZONE_LEVELS[b.zoneType][b.level];
          if (b.zoneType === 'ind' && zDef && zDef.pollution) {
            // Owned Good industrial businesses create 80% pollution; Corrupt ones create 120% pollution
            let pollMult = 1.0;
            if (b.ownedByPlayer) {
              const stdActive = Boolean(this.mayorCommunity?.enforceStandards && this.mayorCommunity?.enforceStandardsPaid);
              pollMult = b.businessEthics === 'corrupt' ? (stdActive ? 1.1 : 1.2) : 0.8;
            }
            const effPoll = zDef.pollution * pollMult;
            this.applyRadialEffect(x, y, 5, (nt, falloff) => {
              nt.pollution += effPoll * falloff;
              nt.morale -= effPoll * 0.35 * falloff;
            });
          }

          // Owned Business Ethics Morale & Crime Effects:
          // Good Commercial/Industrial improves city morale; Corrupt Commercial/Industrial harms morale and boosts local crime!
          if (b.ownedByPlayer && b.level > 0) {
            const stdActive = Boolean(this.mayorCommunity?.enforceStandards && this.mayorCommunity?.enforceStandardsPaid);
            const ethicsDelta = b.businessEthics === 'corrupt'
              ? Math.round((b.zoneType === 'ind' ? -18 : -14) * (stdActive ? 0.5 : 1.0))
              : (b.zoneType === 'comm' ? 14 : 12);
            this.applyRadialEffect(x, y, 6, (nt, falloff) => {
              nt.morale += ethicsDelta * falloff;
              if (b.businessEthics === 'corrupt' && !b.exposedCorruptByPolice) {
                nt.crime += 16 * falloff;
              }
            });
          }

          if (b.level > 0) {
            const popFactor = b.pop / 100;
            const policePressureMult = this.playerRole === 'police' ? 1.45 : 1.0;
            this.applyRadialEffect(x, y, 4, (nt, falloff) => {
              nt.crime += popFactor * (b.zoneType === 'ind' ? 9 : 6) * policePressureMult * falloff;
              if (this.isRoadSurface(nt)) {
                const cap = CONFIG.TOOLS[nt.building.id]?.trafficCap || 100;
                nt.traffic += (b.pop * 0.45 * falloff) * (100 / cap);
              }
            });
          }
        }

        // Power plants only emit pollution when operational (watered)
        if (def.pollution && def.pollution > 0 && isOnline) {
          const rad = def.radius || 6;
          const pCx = (b.size || 1) > 1 ? x + Math.floor(b.size / 2) : x;
          const pCy = (b.size || 1) > 1 ? y + Math.floor(b.size / 2) : y;
          this.applyRadialEffect(pCx, pCy, rad, (nt, falloff) => {
            nt.pollution += def.pollution * falloff;
            nt.morale -= def.pollution * 0.4 * falloff;
          });
        }

        // Raised rail over a road needs power (not water) to provide rail transit benefits
        if (this.hasRail(t) && t.powered) {
          const stationMult = activeRailStationCount > 0 ? 1.25 : 0.65;
          this.applyRadialEffect(x, y, 4, (nt, falloff) => {
            nt.morale += 8 * falloff * stationMult;
            nt.traffic = Math.max(0, nt.traffic - 18 * falloff * stationMult);
          });
        }

        if (!isOnline) continue;

        // Water Pumping Station requires a water square within its range to operate
        if (b.id === 'water_pump' && !b.hasWaterSource) {
          continue;
        }

        const cx = (b.size || 1) > 1 ? x + Math.floor(b.size / 2) : x;
        const cy = (b.size || 1) > 1 ? y + Math.floor(b.size / 2) : y;

        if (def.pollutionReduction) {
          const rad = def.radius || 5;
          this.applyRadialEffect(cx, cy, rad, (nt, falloff) => {
            nt.pollution -= def.pollutionReduction * falloff;
          });
        }

        if (def.crimeReduction) {
          // When playing as Police Chief, Police Stations supply active officer staff & modest local base presence
          // so active Patrols (85% for 1 week) and Jailed Repeat Offender Circles (-20% for 2 years) drive crime control!
          const isChiefStation = this.playerRole === 'police' && b.id === 'police';
          const rad = isChiefStation ? 4 : (def.radius || 8);
          const red = isChiefStation ? 12 : def.crimeReduction;
          this.applyRadialEffect(cx, cy, rad, (nt, falloff) => {
            nt.crime -= red * falloff;
            nt.morale += (red * 0.18) * falloff;
          });
        }

        if (def.healthBoost) {
          const rad = def.radius || 9;
          this.applyRadialEffect(cx, cy, rad, (nt, falloff) => {
            nt.health += def.healthBoost * falloff;
            if (b.id === 'water_pump') nt.watered = true;
          });
        }

        if (def.moraleBoost) {
          const rad = def.radius || 8;
          this.applyRadialEffect(cx, cy, rad, (nt, falloff) => {
            nt.morale += def.moraleBoost * falloff;
          });
        }

        // Bus Stations and Railway Stations require BOTH Power and Water (`isOnline` verified above)
        if (b.id === 'bus_station') {
          transitReducers.push({ x: cx, y: cy, radius: def.radius || 8, pct: 0.20 });
        } else if (b.id === 'railway_station') {
          transitReducers.push({ x: cx, y: cy, radius: def.radius || 10, pct: 0.30 });
        }
      }
    }

    // Apply Bus Station (-20% traffic in range) and Railway Station (-30% traffic in range) reductions
    for (const tr of transitReducers) {
      this.applyRadialEffect(tr.x, tr.y, tr.radius, (nt) => {
        if (nt.traffic > 0) {
          nt.traffic = nt.traffic * (1 - tr.pct);
        }
      });
    }

    const inf = this.bmInfluence || {};
    const infCfg = CONFIG.BUSINESS_INFLUENCE || {};
    const policeEquipDelta = (inf.fundPolicePrecinct && inf.fundPolicePrecinctPaid)
      ? (infCfg.fundPolicePrecinct?.crimeDelta ?? -12)
      : 0;
    const policeSlowdownDelta = (inf.policeSlowdown && inf.policeSlowdownPaid)
      ? (infCfg.orchestratePoliceSlowdown?.crimeDelta ?? 18)
      : 0;
    const dissentMoraleDelta = (inf.encourageDissent && inf.encourageDissentPaid)
      ? (infCfg.encourageDissent?.moraleDelta ?? -6)
      : 0;

    // Apply Police Chief Temporary Crime Heat Zones (bribe blowback or blown Stage 3 stings)
    if (Array.isArray(this.policeCrimeHeatZones) && this.policeCrimeHeatZones.length > 0) {
      for (const hz of this.policeCrimeHeatZones) {
        if ((hz.daysRemaining || 0) <= 0) continue;
        this.applyRadialEffect(hz.x, hz.y, hz.radius || 6, (nt, falloff) => {
          nt.crime += (hz.delta || 8) * falloff;
        });
      }
    }

    // Apply Police Chief Jailed Repeat Offender 2-Year Crime Reduction Circles (-20% crime, radius 10)
    if (Array.isArray(this.policeSuppressionZones) && this.policeSuppressionZones.length > 0) {
      for (const sz of this.policeSuppressionZones) {
        if ((sz.daysRemaining || 0) <= 0) continue;
        const pct = sz.reductionPct || 0.20;
        this.applyRadialEffect(sz.x, sz.y, sz.radius || 10, (nt) => {
          if (nt.crime > 0) {
            nt.crime = nt.crime * (1 - pct);
          }
        });
      }
    }

    // Apply Police Chief 1-Week Patrol Coverage (stops up to 85% of crime * distance effectiveness for 7 days after patrol!)
    const patrolMap = this.policeTilePatrol || {};
    const patrolRedMax = CONFIG.POLICE_CHIEF?.patrolCrimeReduction ?? 0.85;
    const crimeSurgeMult = (this.policeInfluence?.corruptionCrimeSurgeMonths || 0) > 0
      ? (1 + (CONFIG.POLICE_CHIEF?.corruptionCrimeSurgePct ?? 0.20))
      : 1.0;
    const ji = this.journalistInfluence || {};
    const jCfg = CONFIG.JOURNALIST || {};
    const stackedCrimeMult = Math.max(0.70, Math.min(1.30, 1 + (Number(ji.stackedCrimeMod) || 0)));
    const jourCrimeMult = ((ji.policeHelpCrimeMonths || 0) > 0
      ? (1 - (jCfg.policeHelpCrimePct ?? 0.15))
      : ((ji.policeHurtCrimeMonths || 0) > 0 ? (1 + (jCfg.policeHurtCrimePct ?? 0.15)) : 1.0)) * stackedCrimeMult;
    const pollMoraleFactor = ji.bizGreenwashPact ? 0.225 : 0.45;

    const taxPenalty = (this.taxRate - 9) * 2.5;
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        t.pollution = Math.max(0, Math.min(100, Math.round(t.pollution)));
        let rawCrime = (t.crime + policeEquipDelta + policeSlowdownDelta) * crimeSurgeMult * jourCrimeMult;
        const pInfo = patrolMap[`${x},${y}`];
        if (pInfo && pInfo.daysLeft > 0 && rawCrime > 0) {
          const eff = Math.max(0.25, Math.min(1.0, pInfo.effectiveness || 1.0));
          rawCrime = rawCrime * (1 - patrolRedMax * eff);
        }
        t.crime = Math.max(0, Math.min(100, Math.round(rawCrime)));
        t.traffic = Math.max(0, Math.min(100, Math.round(t.traffic)));
        t.health = Math.max(0, Math.min(100, Math.round(t.health - t.pollution * 0.25)));

        let m = t.morale + dissentMoraleDelta;
        m += (t.health - 50) * 0.28;
        m -= t.pollution * pollMoraleFactor;
        m -= t.crime * 0.4;
        m -= Math.max(0, t.traffic - 55) * 0.25;
        m -= taxPenalty;
        if (t.building && t.building.category === 'zones') {
          if (!t.powered) m -= 30;
          if (!t.watered) m -= 25;
        }
        t.morale = Math.max(0, Math.min(100, Math.round(m)));
      }
    }
  }

  applyRadialEffect(cx, cy, radius, callback) {
    const rSq = radius * radius;
    const minY = Math.max(0, cy - radius);
    const maxY = Math.min(this.size - 1, cy + radius);
    const minX = Math.max(0, cx - radius);
    const maxX = Math.min(this.size - 1, cx + radius);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dSq = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (dSq <= rSq) {
          const dist = Math.sqrt(dSq);
          const falloff = 1 - (dist / (radius + 0.5));
          callback(this.grid[y][x], falloff);
        }
      }
    }
  }

  checkTier4Rings() {
    const offsets = [
      [-1, -1], [0, -1], [1, -1],
      [-1,  0],          [1,  0],
      [-1,  1], [0,  1], [1,  1]
    ];

    for (let cy = 1; cy < this.size - 1; cy++) {
      for (let cx = 1; cx < this.size - 1; cx++) {
        const firstTile = this.getTile(cx - 1, cy - 1);
        if (!firstTile || !firstTile.building || firstTile.building.category !== 'zones') continue;

        const zType = firstTile.building.zoneType;
        if (zType !== 'res' && zType !== 'comm') continue;

        let validRing = true;
        let alreadyRingForThisCenter = true;

        for (let i = 0; i < 8; i++) {
          const [dx, dy] = offsets[i];
          const nt = this.getTile(cx + dx, cy + dy);
          if (!nt || !nt.building || nt.building.category !== 'zones' || nt.building.zoneType !== zType) {
            validRing = false;
            break;
          }
          const b = nt.building;
          if (b.ringCenter && (b.ringCenter.x !== cx || b.ringCenter.y !== cy)) {
            validRing = false;
            break;
          }
          if (!b.ringCenter || b.ringCenter.x !== cx || b.ringCenter.y !== cy) {
            alreadyRingForThisCenter = false;
          }
          const l3Max = CONFIG.ZONE_LEVELS[zType][3].maxPop;
          const isMaxLevel3 = (b.level === 3 && b.pop >= l3Max) || b.level === 4;
          const hasHighMorale = nt.morale >= 90;

          if (!isMaxLevel3 || !hasHighMorale || !nt.powered || !nt.watered) {
            validRing = false;
            break;
          }
        }

        if (validRing && !alreadyRingForThisCenter) {
          const l4Def = CONFIG.ZONE_LEVELS[zType][4];
          for (let i = 0; i < 8; i++) {
            const [dx, dy] = offsets[i];
            const nt = this.getTile(cx + dx, cy + dy);
            nt.building.level = 4;
            nt.building.maxPop = l4Def.maxPop;
            nt.building.pop = l4Def.maxPop;
            nt.building.ringCenter = { x: cx, y: cy };
            nt.building.ringIndex = i;
          }
          this.rings.push({ cx, cy, zoneType: zType });
          const label = zType === 'res' ? 'Tier-4 Grand Condo Complex' : 'Tier-4 Central Skyscraper Complex';
          this.addAlert(`MEGA-COMBO UNLOCKED: ${label} formed at ${this.formatSquare(cx, cy)}! Pop & Revenue DOUBLED!`, 'combo', { x: cx, y: cy });
          if (window.cyberAudio) window.cyberAudio.playMegaCombo();
        }
      }
    }
  }

  recalculateTotals() {
    let pop = 0;
    let commJobs = 0;
    let indJobs = 0;
    let taxRev = 0;
    let upkeep = 0;

    let zoneCount = 0;
    let wateredZoneCount = 0;
    let activeWaterPumps = 0;
    let totalWaterPumps = 0;
    let commTileCount = 0;
    let indTileCount = 0;
    let moraleSum = 0;
    let pollSum = 0;
    let crimeSum = 0;
    let healthSum = 0;
    let trafficSum = 0;
    let roadCount = 0;

    let ownedCount = 0;
    let commOwned = 0;
    let indOwned = 0;
    let goodCount = 0;
    let corruptCount = 0;
    let commIncome = 0;
    let indIncome = 0;
    let monthlyBusinessIncome = 0;
    let monthlyLoanPayments = 0;
    let totalBusinessDebt = 0;
    let propertyAssetValue = 0;
    const ownedProperties = [];

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        pollSum += t.pollution;
        if (!t.building) continue;
        const b = t.building;
        const def = CONFIG.TOOLS[b.id];
        if (def && def.upkeep) {
          if (!((b.size || 1) > 1 && !b.isOrigin)) {
            upkeep += def.upkeep;
          }
        }
        if (b.hasElevatedRail && b.id !== 'monorail' && b.id !== 'railway_station') {
          upkeep += CONFIG.TOOLS.monorail.upkeep || 3;
        }
        if (b.id === 'water_pump') {
          totalWaterPumps++;
          if (t.powered && b.hasWaterSource) activeWaterPumps++;
        }
        if (this.isRoadSurface(t)) {
          trafficSum += t.traffic;
          roadCount++;
        }
        if (b.category === 'zones') {
          zoneCount++;
          if (t.watered) wateredZoneCount++;
          moraleSum += t.morale;
          crimeSum += t.crime;
          healthSum += t.health;

          const subPct = (b.zoneType === 'comm' || b.zoneType === 'ind')
            ? (this.businessSubsidy || 0)
            : 0;
          const subsidyOutputMult = 1 + subPct / 100;

          if (b.level > 0 && t.powered) {
            const zDef = CONFIG.ZONE_LEVELS[b.zoneType][b.level] || CONFIG.ZONE_LEVELS[b.zoneType][3];
            const fillRatio = b.maxPop > 0 ? b.pop / b.maxPop : 0;
            const moraleMultiplier = 0.6 + (t.morale / 100) * 0.8;
            taxRev += zDef.taxBase * fillRatio * (this.taxRate / 9) * moraleMultiplier * subsidyOutputMult;
          }

          if (b.zoneType === 'res') pop += b.pop;
          else if (b.zoneType === 'comm') {
            commJobs += Math.round(b.pop * subsidyOutputMult);
            commTileCount++;
          } else if (b.zoneType === 'ind') {
            indJobs += Math.round(b.pop * subsidyOutputMult);
            indTileCount++;
          }

          if (b.ownedByPlayer && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
            ownedCount++;
            const ethics = b.businessEthics === 'corrupt' ? 'corrupt' : 'good';
            if (ethics === 'corrupt') corruptCount++;
            else goodCount++;

            const propInfo = this.getBusinessPropertyInfo(t);
            if (b.zoneType === 'comm') {
              commOwned++;
              commIncome += propInfo.currentIncome;
            } else {
              indOwned++;
              indIncome += propInfo.currentIncome;
            }
            const debt = Math.max(0, Math.round(b.loanBalance || 0));
            const loanPmt = debt > 0 ? Math.max(0, Math.round(b.loanMonthlyPayment || this.calculateMonthlyLoanPayment(debt))) : 0;
            monthlyBusinessIncome += propInfo.currentIncome;
            monthlyLoanPayments += loanPmt;
            totalBusinessDebt += debt;
            propertyAssetValue += propInfo.buyCost;
            const zDef = CONFIG.ZONE_LEVELS[b.zoneType]?.[Math.max(1, b.level)] || {};
            ownedProperties.push({
              x,
              y,
              name: zDef.name || (b.zoneType === 'comm' ? 'Commercial Business' : 'Industrial Business'),
              zoneType: b.zoneType,
              level: Math.max(1, b.level),
              ethics,
              income: propInfo.currentIncome,
              monthlyProfit: propInfo.currentIncome,
              loanBalance: debt,
              loanPayment: loanPmt,
              netProfit: propInfo.currentIncome - loanPmt,
              buyCost: propInfo.buyCost,
              upgradeCost: propInfo.upgradeCost,
              upgradeDownPayment: propInfo.upgradeDownPayment
            });
          }
        }
      }
    }

    // Subsidy municipal budget cost for the Mayor's treasury (merged Business Subsidy)
    const subsidyUpkeep = Math.round((commTileCount + indTileCount) * (this.businessSubsidy || 0) * 0.18);
    upkeep += subsidyUpkeep;

    this.population = Math.round(pop);
    this.commercialJobs = Math.round(commJobs);
    this.industrialJobs = Math.round(indJobs);

    const netBeforeCorpTax = monthlyBusinessIncome - monthlyLoanPayments;
    const corpTaxPct = Math.max(0, Math.min(20, Number(this.corpTaxRate) || 0));
    const estimatedCorpTax = netBeforeCorpTax > 0 ? Math.round(netBeforeCorpTax * (corpTaxPct / 100)) : 0;

    this.stats.taxIncome = Math.round(taxRev);
    this.stats.corpTaxIncome = estimatedCorpTax;
    this.stats.upkeepCost = Math.round(upkeep);
    this.stats.netTrend = this.stats.taxIncome - this.stats.upkeepCost;

    const netWorthVal = Math.max(0, Math.round((this.businessMoney || 0) + propertyAssetValue - totalBusinessDebt));
    const creditMult = CONFIG.BUSINESS_LOAN?.maxLtvCollateralMult || 4.5;
    const creditLimit = Math.max(150000, Math.round(netWorthVal * creditMult));
    const availableCredit = Math.max(0, creditLimit - totalBusinessDebt);

    this.businessStats = {
      ownedCount,
      commOwned,
      indOwned,
      goodCount,
      corruptCount,
      commIncome: Math.round(commIncome),
      indIncome: Math.round(indIncome),
      monthlyIncome: Math.round(monthlyBusinessIncome),
      monthlyLoanPayments: Math.round(monthlyLoanPayments),
      monthlyCorpTax: estimatedCorpTax,
      netMonthlyCashFlow: (() => {
        const rawNet = monthlyBusinessIncome - monthlyLoanPayments - estimatedCorpTax;
        const bizMod = Math.max(-0.30, Math.min(0.30, Number(this.journalistInfluence?.stackedBizNetIncomeMod) || 0));
        return Math.round(rawNet >= 0 ? rawNet * (1 + bizMod) : rawNet * (1 - bizMod));
      })(),
      totalDebt: Math.round(totalBusinessDebt),
      creditLimit,
      availableCredit,
      netWorth: Math.round((this.businessMoney || 0) + propertyAssetValue - totalBusinessDebt),
      ownedList: ownedProperties,
      properties: ownedProperties
    };

    const totalCells = this.size * this.size;
    this.stats.avgPollution = Math.round(pollSum / totalCells);
    this.stats.avgMorale = zoneCount > 0 ? Math.round(moraleSum / zoneCount) : 85;
    this.stats.morale = this.stats.avgMorale;
    this.stats.avgCrime = zoneCount > 0 ? Math.round(crimeSum / zoneCount) : 4;
    if (this.playerRole === 'police') {
      let patrolEligible = 0;
      let patrolCovered = 0;
      const pMap = this.policeTilePatrol || {};
      for (let py = 0; py < this.size; py++) {
        for (let px = 0; px < this.size; px++) {
          const pt = this.grid[py][px];
          if (pt.building && (this.isRoadSurface(pt) || pt.building.category === 'zones')) {
            patrolEligible++;
            const pe = pMap[`${px},${py}`];
            if (pe && pe.daysLeft > 0) patrolCovered++;
          }
        }
      }
      this.stats.patrolCoveragePct = patrolEligible > 0 ? Math.round((patrolCovered / patrolEligible) * 100) : 0;
      const ac = this.stats.avgCrime;
      this.stats.crimeGrade = ac <= 10 ? 'S' : (ac <= 18 ? 'A' : (ac <= 28 ? 'B' : (ac <= 40 ? 'C' : (ac <= 55 ? 'D' : 'F'))));
    }
    this.stats.avgHealth = zoneCount > 0 ? Math.round(healthSum / zoneCount) : 75;
    this.stats.avgTraffic = roadCount > 0 ? Math.round(trafficSum / roadCount) : 0;
    this.stats.waterCoverage = zoneCount > 0 ? Math.round((wateredZoneCount / zoneCount) * 100) : 100;
    this.stats.wateredPct = this.stats.waterCoverage;
    this.stats.activeWaterPumps = activeWaterPumps;
    this.stats.totalWaterPumps = totalWaterPumps;

    const totalJobs = this.commercialJobs + this.industrialJobs;
    const taxEffect = (9 - this.taxRate) * 5;
    const commSubBoost = (this.businessSubsidy || 0) * 0.65;
    const indSubBoost = (this.businessSubsidy || 0) * 0.65;

    this.demand.res = Math.max(-100, Math.min(100, Math.round(
      55 + (totalJobs - this.population * 0.85) * 0.08 + (this.stats.avgMorale - 65) * 0.7 + taxEffect
    )));
    this.demand.comm = Math.max(-100, Math.min(100, Math.round(
      40 + (this.population * 0.55 - this.commercialJobs) * 0.1 + (this.stats.avgMorale - 60) * 0.5 + taxEffect + commSubBoost
    )));
    this.demand.ind = Math.max(-100, Math.min(100, Math.round(
      50 + (this.population * 0.45 - this.industrialJobs) * 0.1 + taxEffect * 1.1 + indSubBoost
    )));
  }

  calculateMonthlyLoanPayment(principal) {
    if (!principal || principal <= 0) return 0;
    const annualRate = CONFIG.BUSINESS_LOAN?.annualInterestRate ?? 0.065;
    const termMonths = CONFIG.BUSINESS_LOAN?.termMonths ?? 240;
    const r = annualRate / 12;
    if (r <= 0) return Math.ceil(principal / termMonths);
    const factor = Math.pow(1 + r, termMonths);
    return Math.round((principal * r * factor) / (factor - 1));
  }

  // Returns pricing, 20% down payment, monthly loan payment, upgrade cost, and Good vs Corrupt income for any Commercial/Industrial tile
  getBusinessPropertyInfo(tile) {
    if (!tile || !tile.building || tile.building.category !== 'zones') return null;
    const b = tile.building;
    if (b.zoneType !== 'comm' && b.zoneType !== 'ind') return null;

    const scaleLvl = Math.max(1, Math.min(4, b.level || 1));
    const zoneScales = CONFIG.BUSINESS_SCALES?.[b.zoneType] || CONFIG.BUSINESS_SCALES;
    const scaleDef = zoneScales?.[scaleLvl] || {
      level: scaleLvl,
      label: `Level ${scaleLvl}`,
      buyCost: scaleLvl * 120000,
      upgradeCost: scaleLvl < 4 ? scaleLvl * 72000 : 0,
      baseIncome: b.zoneType === 'ind' ? 1500 * scaleLvl : 1000 * scaleLvl
    };

    const nextLvl = Math.min(4, scaleLvl + 1);
    const nextScaleDef = zoneScales?.[nextLvl] || scaleDef;

    const downPct = CONFIG.BUSINESS_LOAN?.downPaymentPct ?? 0.20;
    const downPayment = Math.round(scaleDef.buyCost * downPct);
    const loanPrincipal = Math.max(0, scaleDef.buyCost - downPayment);
    const estMonthlyLoanPayment = this.calculateMonthlyLoanPayment(loanPrincipal);

    const upgradeCost = scaleLvl < 4 ? scaleDef.upgradeCost : 0;
    const upgradeDownPayment = Math.round(upgradeCost * downPct);
    const upgradeLoanPrincipal = Math.max(0, upgradeCost - upgradeDownPayment);
    const estUpgradeLoanPayment = this.calculateMonthlyLoanPayment(upgradeLoanPrincipal);

    const subsidyPct = this.businessSubsidy || 0;
    const subMult = 1 + (subsidyPct / 100);
    const mc = this.mayorCommunity || {};
    const mcCfg = CONFIG.MAYOR_COMMUNITY || {};
    let mayorPenaltyMult = 1.0;
    if (mc.antiBusinessFakeNews && mc.antiBusinessFakeNewsPaid) {
      mayorPenaltyMult *= (1 - (mcCfg.antiBusinessFakeNews?.incomePenaltyPct ?? 0.20));
    }
    if (mc.permitFreeze && mc.permitFreezePaid) {
      mayorPenaltyMult *= (1 - (mcCfg.permitFreeze?.incomePenaltyPct ?? 0.15));
    }
    const pi = this.policeInfluence || {};
    const piCfg = CONFIG.POLICE_INFLUENCE || {};
    if ((pi.bizProfitPenaltyMonths || 0) > 0) {
      mayorPenaltyMult *= (1 - (piCfg.investigateBusiness?.profitLossPct ?? 0.20));
    }
    if ((this.bmInfluence?.corruptFailureLossMonths || 0) > 0) {
      mayorPenaltyMult *= (1 - (CONFIG.POLICE_CHIEF?.bmCorruptFailureLossPct ?? 0.15));
    }
    if (pi.commercialEscorts && pi.commercialEscortsPaid) {
      mayorPenaltyMult *= (1 + (piCfg.commercialEscorts?.profitBoostPct ?? 0.12));
    }
    const ji = this.journalistInfluence || {};
    const jCfg = CONFIG.JOURNALIST || {};
    if ((ji.bizHelpProfitMonths || 0) > 0) {
      mayorPenaltyMult *= (1 + (jCfg.bizHelpProfitPct ?? 0.15));
    }
    if (ji.bizGreenwashPact) {
      mayorPenaltyMult *= 1.12;
    }
    if ((ji.bizHurtProfitMonths || 0) > 0) {
      mayorPenaltyMult *= (1 - (jCfg.bizHurtProfitPct ?? 0.20));
    }
    const baseGoodIncome = scaleDef.baseIncome;
    const baseCorruptIncome = scaleDef.baseIncome * 2;
    const goodIncome = Math.round(baseGoodIncome * subMult * mayorPenaltyMult);
    const corruptIncome = Math.round(baseCorruptIncome * subMult * mayorPenaltyMult);
    const nextGoodIncome = Math.round(nextScaleDef.baseIncome * subMult);
    const nextCorruptIncome = Math.round(nextScaleDef.baseIncome * 2 * subMult);

    const currentEthics = b.businessEthics === 'corrupt' ? 'corrupt' : 'good';
    const baseSelected = currentEthics === 'corrupt' ? baseCorruptIncome : baseGoodIncome;
    const currentIncome = currentEthics === 'corrupt' ? corruptIncome : goodIncome;
    const subsidyBonus = currentIncome - baseSelected;
    const isOwned = Boolean(b.ownedByPlayer);
    const activeLoanBalance = isOwned ? Math.max(0, Math.round(b.loanBalance || 0)) : 0;
    const activeLoanPayment = activeLoanBalance > 0
      ? Math.max(0, Math.round(b.loanMonthlyPayment || this.calculateMonthlyLoanPayment(activeLoanBalance)))
      : 0;

    return {
      zoneType: b.zoneType,
      scale: scaleLvl,
      scaleLabel: scaleDef.label,
      buyCost: scaleDef.buyCost,
      downPayment,
      loanPrincipal,
      estMonthlyLoanPayment,
      upgradeCost,
      upgradeDownPayment,
      upgradeLoanPrincipal,
      estUpgradeLoanPayment,
      canUpgrade: scaleLvl < 4,
      subsidyPct,
      subsidyBonus,
      baseGoodIncome,
      baseCorruptIncome,
      goodIncome,
      corruptIncome,
      goodProfit: goodIncome,
      corruptProfit: corruptIncome,
      nextGoodIncome,
      nextCorruptIncome,
      currentIncome,
      loanBalance: activeLoanBalance,
      loanMonthlyPayment: activeLoanPayment,
      netCurrentIncome: currentIncome - activeLoanPayment,
      owned: isOwned,
      ownedByPlayer: isOwned,
      ethics: currentEthics
    };
  }

  buyBusinessAt(x, y, ethics = 'good', useLoan = true) {
    const tile = this.getTile(x, y);
    const info = this.getBusinessPropertyInfo(tile);
    if (!info) return { ok: false, reason: 'Only Commercial or Industrial zones can be purchased as businesses.' };
    if (info.ownedByPlayer) return { ok: false, reason: 'You already own this business.' };
    if (this.mayorCommunity?.permitFreeze && this.mayorCommunity?.permitFreezePaid) {
      return { ok: false, reason: 'City Hall has imposed a Permit Freeze! New business acquisitions are temporarily blocked.' };
    }

    const cashRequired = useLoan ? info.downPayment : info.buyCost;
    const newDebt = useLoan ? info.loanPrincipal : 0;

    if (this.businessMoney < cashRequired) {
      return {
        ok: false,
        reason: useLoan
          ? `Insufficient cash for 20% down payment ($${cashRequired.toLocaleString()} required).`
          : `Insufficient personal funds for full cash purchase ($${cashRequired.toLocaleString()} required).`
      };
    }

    if (useLoan && newDebt > (this.businessStats?.availableCredit ?? Infinity)) {
      return {
        ok: false,
        reason: `Bank loan denied! Loan of $${newDebt.toLocaleString()} exceeds your available credit line ($${(this.businessStats?.availableCredit || 0).toLocaleString()}). Pay down existing debt or grow Net Worth first.`
      };
    }

    this.businessMoney -= cashRequired;
    const b = tile.building;
    b.ownedByPlayer = true;
    b.businessEthics = ethics === 'corrupt' ? 'corrupt' : 'good';
    b.loanBalance = newDebt;
    b.loanMonthlyPayment = newDebt > 0 ? this.calculateMonthlyLoanPayment(newDebt) : 0;

    if (b.level === 0) {
      b.construction = 0;
      b.level = 1;
    }
    const zDef = CONFIG.ZONE_LEVELS[b.zoneType][b.level] || CONFIG.ZONE_LEVELS[b.zoneType][1];
    b.maxPop = zDef.maxPop;
    b.pop = Math.max(b.pop || 0, Math.round(zDef.maxPop * 0.85));

    this.recalculateAll();
    this.updateAIMayorSubsidies();
    this.recalculateTotals();
    return {
      ok: true,
      cost: cashRequired,
      financed: newDebt,
      monthlyPayment: b.loanMonthlyPayment,
      level: b.level,
      ethics: b.businessEthics
    };
  }

  upgradeBusinessAt(x, y, useLoan = true) {
    const tile = this.getTile(x, y);
    const info = this.getBusinessPropertyInfo(tile);
    if (!info || !info.ownedByPlayer) return { ok: false, reason: 'You must own this business to upgrade it.' };
    if (!info.canUpgrade) return { ok: false, reason: 'Already at maximum Scale 4!' };
    if (this.mayorCommunity?.permitFreeze && this.mayorCommunity?.permitFreezePaid) {
      return { ok: false, reason: 'City Hall has imposed a Permit Freeze! Business upgrades are temporarily blocked.' };
    }

    const cashRequired = useLoan ? info.upgradeDownPayment : info.upgradeCost;
    const addedDebt = useLoan ? info.upgradeLoanPrincipal : 0;

    if (this.businessMoney < cashRequired) {
      return {
        ok: false,
        reason: useLoan
          ? `Insufficient cash for 20% upgrade down payment ($${cashRequired.toLocaleString()} required).`
          : `Insufficient personal funds ($${cashRequired.toLocaleString()} required to upgrade with cash).`
      };
    }

    if (useLoan && addedDebt > (this.businessStats?.availableCredit ?? Infinity)) {
      return {
        ok: false,
        reason: `Bank construction loan denied! $${addedDebt.toLocaleString()} exceeds available credit ($${(this.businessStats?.availableCredit || 0).toLocaleString()}).`
      };
    }

    this.businessMoney -= cashRequired;
    const b = tile.building;
    b.level = Math.min(4, Math.max(1, b.level) + 1);
    b.construction = 0;
    if (addedDebt > 0) {
      b.loanBalance = Math.round((b.loanBalance || 0) + addedDebt);
      b.loanMonthlyPayment = this.calculateMonthlyLoanPayment(b.loanBalance);
    }

    const zDef = CONFIG.ZONE_LEVELS[b.zoneType][b.level] || CONFIG.ZONE_LEVELS[b.zoneType][3];
    b.maxPop = zDef.maxPop;
    b.pop = zDef.maxPop;

    this.recalculateAll();
    return { ok: true, cost: cashRequired, financed: addedDebt, newLevel: b.level };
  }

  payOffBusinessLoanAt(x, y) {
    const tile = this.getTile(x, y);
    if (!tile || !tile.building || !tile.building.ownedByPlayer) {
      return { ok: false, reason: 'Not an owned business.' };
    }
    const b = tile.building;
    const balance = Math.max(0, Math.round(b.loanBalance || 0));
    if (balance <= 0) return { ok: false, reason: 'This property has no active loan.' };
    if (this.businessMoney < balance) {
      return { ok: false, reason: `Insufficient cash ($${balance.toLocaleString()} required to pay off loan).` };
    }
    this.businessMoney -= balance;
    b.loanBalance = 0;
    b.loanMonthlyPayment = 0;
    this.recalculateTotals();
    return { ok: true, paid: balance };
  }

  processMonthlyBusinessFinances() {
    if (!this.businessStats) return;
    const annualRate = CONFIG.BUSINESS_LOAN?.annualInterestRate ?? 0.065;
    const monthlyRate = annualRate / 12;

    let totalGrossIncome = 0;
    let totalLoanPaid = 0;
    const mortgagedTiles = [];

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        const b = t?.building;
        if (!b || !b.ownedByPlayer || (b.zoneType !== 'comm' && b.zoneType !== 'ind')) continue;

        const info = this.getBusinessPropertyInfo(t);
        if (info) totalGrossIncome += info.currentIncome;

        if ((b.loanBalance || 0) > 0) {
          const interest = b.loanBalance * monthlyRate;
          const pmt = Math.min(b.loanBalance + interest, b.loanMonthlyPayment || this.calculateMonthlyLoanPayment(b.loanBalance));
          const principalPaid = Math.max(0, pmt - interest);
          b.loanBalance = Math.max(0, Math.round(b.loanBalance - principalPaid));
          if (b.loanBalance === 0) b.loanMonthlyPayment = 0;
          totalLoanPaid += Math.round(pmt);
          if (b.loanBalance > 0) {
            mortgagedTiles.push({ x, y, tile: t });
          }
        }
      }
    }

    const netBeforeCorpTax = totalGrossIncome - totalLoanPaid;
    const corpTaxPct = Math.max(0, Math.min(20, Number(this.corpTaxRate) || 0));
    // When playing as Mayor, if the AI Business Man has built support goodwill, it silently earns up to a 3% Corporate Tax discount
    // (the HUD still displays the full nominal estimate, while only the discounted amount actually hits City Funds)
    const mc = this.mayorCommunity || {};
    let effectiveCorpTaxPct = corpTaxPct;
    if (mc.backroomDeal) {
      const dealBreak = CONFIG.MAYOR_COMMUNITY?.backroomDeal?.taxBreakPct ?? 3;
      effectiveCorpTaxPct = Math.max(0, corpTaxPct - dealBreak);
    } else if (this.playerRole === 'mayor' && this.bmInfluence && (mc.auditClearMonths || 0) <= 0) {
      const maxSilentShift = CONFIG.BUSINESS_INFLUENCE?.oppositeAlignmentMaxShift ?? 3;
      const silentDiscount = Math.round((Math.min(100, this.bmInfluence.supportGoodwill || 0) / 100) * maxSilentShift);
      effectiveCorpTaxPct = Math.max(0, corpTaxPct - silentDiscount);
    }
    const corpTaxPaid = netBeforeCorpTax > 0 ? Math.round(netBeforeCorpTax * (effectiveCorpTaxPct / 100)) : 0;
    const kickbackPct = mc.backroomDeal ? (CONFIG.MAYOR_COMMUNITY?.backroomDeal?.kickbackPct ?? 0.04) : 0;
    const kickbackPaid = (mc.backroomDeal && netBeforeCorpTax > 0) ? Math.round(netBeforeCorpTax * kickbackPct) : 0;

    const rawNetBusinessCash = netBeforeCorpTax - corpTaxPaid - kickbackPaid;
    const jourBizNetMod = Math.max(-0.30, Math.min(0.30, Number(this.journalistInfluence?.stackedBizNetIncomeMod) || 0));
    const adjustedNetBusinessCash = Math.round(
      rawNetBusinessCash >= 0
        ? rawNetBusinessCash * (1 + jourBizNetMod)
        : rawNetBusinessCash * (1 - jourBizNetMod)
    );
    this.businessMoney += adjustedNetBusinessCash;
    if (corpTaxPaid + kickbackPaid > 0) {
      // Real cash flow: Corporate Tax (and any Backroom Deal kickback) goes directly into City Funds
      this.money += (corpTaxPaid + kickbackPaid);
    }

    // Weed Out Corruption: 3% monthly chance per corrupt business to detect & fine the Business Man (fine does NOT go to City Funds)
    this.processWeedOutCorruptionChecks();

    if (this.businessMoney < 0 && mortgagedTiles.length > 0) {
      this.bmNegativeCashMonths = (this.bmNegativeCashMonths || 0) + 1;
      if (this.bmNegativeCashMonths >= 3) {
        const foreclosed = mortgagedTiles[mortgagedTiles.length - 1];
        const fb = foreclosed.tile.building;
        fb.ownedByPlayer = false;
        fb.businessEthics = 'good';
        fb.loanBalance = 0;
        fb.loanMonthlyPayment = 0;
        this.bmNegativeCashMonths = 0;
        this.addAlert(
          `BANK FORECLOSURE at ${this.formatSquare(foreclosed.x, foreclosed.y)}! Cash remained negative for 3 months, so the bank repossessed your mortgaged property.`,
          'danger',
          { x: foreclosed.x, y: foreclosed.y }
        );
      } else {
        this.addAlert(
          `DEBT WARNING (${this.bmNegativeCashMonths}/3 months): Your personal cash is negative ($${this.businessMoney.toLocaleString()}). Switch to Corrupt mode or sell/upgrade to cover loan payments before foreclosure!`,
          'warn'
        );
      }
    } else {
      this.bmNegativeCashMonths = 0;
    }
  }

  setBusinessEthicsAt(x, y, ethics = 'good') {
    const tile = this.getTile(x, y);
    if (!tile || !tile.building || !tile.building.ownedByPlayer) {
      return { ok: false, reason: 'Not an owned business.' };
    }
    tile.building.businessEthics = ethics === 'corrupt' ? 'corrupt' : 'good';
    this.recalculateAll();
    this.updateAIMayorSubsidies();
    this.recalculateTotals();
    return { ok: true, ethics: tile.building.businessEthics };
  }

  // Returns Business Man's overall reputation vs AI Mayor's alignment ('aligned', 'opposite', or 'neutral')
  getBusinessMayorAlignmentStatus() {
    const { ownedCount, goodCount, corruptCount } = this.businessStats || {};
    const mayorIsGood = this.aiMayorAlignment !== 'corrupt';
    if (!ownedCount) {
      return { bmProfile: 'neutral', relation: 'neutral', alignmentMatch: 0 };
    }
    const netGoodRatio = (goodCount - corruptCount) / ownedCount; // +1 = all good, -1 = all corrupt
    const bmProfile = netGoodRatio > 0.05 ? 'good' : (netGoodRatio < -0.05 ? 'corrupt' : 'neutral');
    const alignmentMatch = mayorIsGood ? netGoodRatio : -netGoodRatio; // >0 aligned, <0 opposite
    const relation = alignmentMatch > 0.05 ? 'aligned' : (alignmentMatch < -0.05 ? 'opposite' : 'neutral');
    return { bmProfile, relation, alignmentMatch };
  }

  // AI Mayor adjusts Business Subsidy & Corporate Tax based on:
  // 1. General Good vs Corrupt alignment (natural friend vs natural foe)
  // 2. Support Mayor actions: capped at up to 3% policy shift if opposite alignment, compounding toward 0% tax / 50% subsidy if aligned
  // 3. Oppose Mayor actions: nudges AI Mayor to retaliate with higher Corporate Tax / lower Business Subsidy
  updateAIMayorSubsidies() {
    if (this.playerRole === 'mayor') return;
    const { ownedCount } = this.businessStats || {};
    const { relation, alignmentMatch } = this.getBusinessMayorAlignmentStatus();
    const inf = this.bmInfluence || {};
    const maxOppShift = CONFIG.BUSINESS_INFLUENCE?.oppositeAlignmentMaxShift ?? 3;

    // Base policy from alignment alone
    let targetSubsidy = ownedCount > 0 ? Math.round(20 + alignmentMatch * 20) : 15;
    let targetCorpTax = ownedCount > 0 ? Math.round(6 - alignmentMatch * 4) : 5;

    // Support goodwill factor (0..1)
    const goodwillRatio = Math.max(0, Math.min(1, (inf.supportGoodwill || 0) / 100));
    if (relation === 'opposite') {
      // Opposite alignment: support can shift Mayor's decisions by up to 3% in your favor
      const shift = Math.round(goodwillRatio * maxOppShift);
      targetSubsidy += shift;
      targetCorpTax -= shift;
    } else if (relation === 'aligned') {
      // Truly aligned: support compounds strongly toward 50% subsidy and 0% corporate tax
      targetSubsidy += Math.round(goodwillRatio * 15);
      targetCorpTax -= Math.round(goodwillRatio * 3);
    } else {
      targetSubsidy += Math.round(goodwillRatio * 6);
      targetCorpTax -= Math.round(goodwillRatio * 2);
    }

    // Active opposition hostility
    let opposeCount = 0;
    if (inf.encourageDissent && inf.encourageDissentPaid) opposeCount++;
    if (inf.leakScandal && inf.leakScandalPaid) opposeCount++;
    if (inf.policeSlowdown && inf.policeSlowdownPaid) opposeCount++;
    if (inf.fundOppositionEnabled && (inf.fundOppositionPaidThisMonth || 0) > 0) opposeCount++;

    if (opposeCount > 0) {
      targetSubsidy -= opposeCount * 5;
      targetCorpTax += opposeCount * 2;
    }

    const maxAiCorpTax = this.aiMayorAlignment === 'corrupt' ? 20 : 13;
    this.businessSubsidy = Math.max(0, Math.min(50, Math.round(targetSubsidy)));
    this.corpTaxRate = Math.max(0, Math.min(maxAiCorpTax, Math.round(targetCorpTax)));
  }

  // ==================== ROLE-SWITCH CONTINUITY (PREVIOUS PLAYER BUSINESS EMPIRE) ====================
  savePlayerBusinessSnapshot() {
    const props = [];
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const b = this.grid[y][x]?.building;
        if (b && b.ownedByPlayer && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
          props.push({
            x,
            y,
            ethics: b.businessEthics === 'corrupt' ? 'corrupt' : 'good',
            loanBalance: Math.max(0, Math.round(b.loanBalance || 0)),
            loanMonthlyPayment: Math.max(0, Math.round(b.loanMonthlyPayment || 0)),
            level: Math.max(1, b.level || 1)
          });
        }
      }
    }
    this.hasPlayedBusinessmanBefore = true;
    this.previousPlayerBusinessState = {
      businessmanName: this.businessmanName || 'Vance',
      businessMoney: Math.round(this.businessMoney || 0),
      properties: props
    };
  }

  clearAllOwnedBusinesses() {
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const b = this.grid[y][x]?.building;
        if (b && b.ownedByPlayer) {
          b.ownedByPlayer = false;
          b.businessEthics = 'good';
          b.loanBalance = 0;
          b.loanMonthlyPayment = 0;
        }
      }
    }
  }

  resetBusinessEmpireForFreshStart(newName = null) {
    this.clearAllOwnedBusinesses();
    if (newName) this.businessmanName = newName;
    this.businessMoney = CONFIG.BUSINESS_STARTING_CASH || 30000;
    this.bmNegativeCashMonths = 0;
    this.playerRunningForMayor = false;
    this.bmActiveCampaignOptions = {};
    this.bmPaidThisMonth = {};
    this.bmCampaignMonthsActive = {};
    this.bmTotalCampaignSpent = 0;
    this.bmInfluence = this.createDefaultBMInfluence();
    this.recalculateAll();
  }

  restorePlayerBusinessSnapshot() {
    if (!this.previousPlayerBusinessState) {
      this.resetBusinessEmpireForFreshStart();
      return;
    }
    this.clearAllOwnedBusinesses();
    const snap = this.previousPlayerBusinessState;
    this.businessmanName = snap.businessmanName || this.businessmanName || 'Vance';
    this.businessMoney = Math.max(0, Math.round(snap.businessMoney ?? (CONFIG.BUSINESS_STARTING_CASH || 30000)));
    this.bmNegativeCashMonths = 0;
    this.playerRunningForMayor = false;
    this.bmActiveCampaignOptions = {};
    this.bmPaidThisMonth = {};
    this.bmCampaignMonthsActive = {};
    this.bmTotalCampaignSpent = 0;
    this.bmInfluence = this.createDefaultBMInfluence();

    for (const p of (snap.properties || [])) {
      const t = this.getTile(p.x, p.y);
      const b = t?.building;
      if (b && b.category === 'zones' && (b.zoneType === 'comm' || b.zoneType === 'ind')) {
        b.ownedByPlayer = true;
        b.businessEthics = p.ethics === 'corrupt' ? 'corrupt' : 'good';
        b.loanBalance = Math.max(0, Math.round(p.loanBalance || 0));
        b.loanMonthlyPayment = Math.max(0, Math.round(p.loanMonthlyPayment || 0));
        if ((b.level || 0) < (p.level || 1)) {
          b.level = p.level;
          const zDef = CONFIG.ZONE_LEVELS[b.zoneType]?.[b.level];
          if (zDef) {
            b.maxPop = zDef.maxPop;
            b.pop = Math.max(b.pop || 0, Math.round(zDef.maxPop * 0.85));
          }
        }
      }
    }
    this.recalculateAll();
  }

  // ==================== AUTONOMOUS AI BUSINESS MAN (WHEN PLAYER IS MAYOR) ====================
  // Uses the exact same real estate, mortgage, influence, and challenger campaign systems as a human Business Man,
  // allocating up to 70% of monthly net income toward political influence (Support, Oppose, or Hedging).
  evaluateAIBusinessmanStance() {
    if (this.mayorCommunity?.backroomDeal && (this.corpTaxRate ?? 5) <= 10) {
      return 'ally';
    }
    const bmIsGood = this.aiBusinessmanAlignment !== 'corrupt';
    const mayorStand = this.mayorStanding; // 'moral' | 'corrupt' | null
    let aligned = 'neutral';
    if (mayorStand === 'moral') aligned = bmIsGood ? 'aligned' : 'opposite';
    else if (mayorStand === 'corrupt') aligned = bmIsGood ? 'opposite' : 'aligned';

    const corpTax = this.corpTaxRate ?? 5;
    const sub = this.businessSubsidy || 0;

    if (aligned === 'aligned') {
      if (corpTax >= 12) return 'rival';
      if (corpTax >= 8 && sub < 10) return 'hedger';
      return 'ally';
    }
    if (aligned === 'opposite') {
      // Opposite alignment: hedge if corp tax is moderate-to-high (buy the silent 3% break while opposing),
      // or go full hostile rival if taxes are punishing or election year push is on
      if (corpTax >= 6 && corpTax <= 13) return 'hedger';
      return 'rival';
    }
    // Neutral mayor (before first campaign choice): judge strictly by Corporate Tax & Business Subsidy
    if (corpTax <= 6 && sub >= 10) return 'ally';
    if (corpTax >= 10) return 'rival';
    if (corpTax >= 7) return 'hedger';
    return 'ally';
  }

  stepAIBusinessman() {
    if (this.playerRole === 'businessman') return;
    if (!this.bmInfluence) this.bmInfluence = this.createDefaultBMInfluence();
    const bmIsGood = this.aiBusinessmanAlignment !== 'corrupt';
    const preferredEthics = bmIsGood ? 'good' : 'corrupt';

    // 1. Debt safety: if cash is negative with mortgages, temporarily flip a Good property to Corrupt to avoid foreclosure
    if (this.businessMoney < 0 && this.businessStats.ownedCount > 0) {
      for (const prop of (this.businessStats.ownedList || [])) {
        if (prop.ethics === 'good') {
          this.setBusinessEthicsAt(prop.x, prop.y, 'corrupt');
          break;
        }
      }
    }

    // 2. Real Estate Acquisitions & Upgrades (every 4 ticks so growth feels steady and organic)
    if (this.tickCount % 4 === 0) {
      const availCredit = this.businessStats?.availableCredit ?? 0;

      // 2a. Pay off a mortgage if flush with excess cash
      if (this.businessMoney > 280000) {
        const mortgaged = (this.businessStats.ownedList || []).find(p => p.loanBalance > 0 && this.businessMoney - p.loanBalance >= 120000);
        if (mortgaged) {
          this.payOffBusinessLoanAt(mortgaged.x, mortgaged.y);
          this.aiBusinessmanActivity = 'Paying Off Mortgages';
        }
      }

      // 2b. Upgrade an existing owned business if affordable
      let didExpand = false;
      if (this.businessStats.ownedCount >= 2 && this.businessMoney >= 90000) {
        const upgradable = (this.businessStats.ownedList || []).find(p => p.level < 4);
        if (upgradable) {
          const tile = this.getTile(upgradable.x, upgradable.y);
          const info = this.getBusinessPropertyInfo(tile);
          if (info && info.canUpgrade) {
            if (this.businessMoney >= info.upgradeCost + 40000) {
              if (this.upgradeBusinessAt(upgradable.x, upgradable.y, false).ok) {
                didExpand = true;
                this.aiBusinessmanActivity = 'Upgrading Properties';
              }
            } else if (this.businessMoney >= info.upgradeDownPayment + 25000 && info.upgradeLoanPrincipal <= availCredit) {
              if (this.upgradeBusinessAt(upgradable.x, upgradable.y, true).ok) {
                didExpand = true;
                this.aiBusinessmanActivity = 'Financing Property Upgrades';
              }
            }
          }
        }
      }

      // 2c. Buy a new Commercial or Industrial property
      if (!didExpand && this.businessMoney >= 26000) {
        let bestCandidate = null;
        let bestScore = -Infinity;
        for (let y = 0; y < this.size; y++) {
          for (let x = 0; x < this.size; x++) {
            const t = this.grid[y][x];
            const b = t?.building;
            if (!b || b.ownedByPlayer || b.category !== 'zones' || (b.zoneType !== 'comm' && b.zoneType !== 'ind')) continue;
            if ((b.level || 0) < 1) continue;
            const info = this.getBusinessPropertyInfo(t);
            if (!info) continue;

            const canCash = this.businessMoney >= info.buyCost + 25000;
            const canLoan = this.businessMoney >= info.downPayment + 4000 && info.loanPrincipal <= availCredit;
            if (!canCash && !canLoan) continue;

            const estGross = preferredEthics === 'corrupt' ? info.corruptIncome : info.goodIncome;
            const netWithLoan = estGross - info.estMonthlyLoanPayment;
            if (!canCash && netWithLoan < 150) continue; // Only finance cash-flow positive properties

            const score = estGross + (b.level * 400) + (canCash ? 300 : 0);
            if (score > bestScore) {
              bestScore = score;
              bestCandidate = { x, y, useLoan: !canCash };
            }
          }
        }
        if (bestCandidate) {
          const res = this.buyBusinessAt(bestCandidate.x, bestCandidate.y, preferredEthics, bestCandidate.useLoan);
          if (res.ok) {
            this.aiBusinessmanActivity = 'Acquiring Real Estate';
          }
        }
      }
    }

    // 3. Political Influence & Election Decisions (run once per month on tick cadence, capped at 70% of monthly net income)
    if (this.tickCount % 6 === 0) {
      this.stepAIBusinessmanInfluence();
    }
  }

  stepAIBusinessmanInfluence() {
    if (this.playerRole === 'businessman') return;
    if (!this.bmInfluence) this.bmInfluence = this.createDefaultBMInfluence();

    const bs = this.businessStats || {};
    const stance = this.evaluateAIBusinessmanStance();
    this.aiBusinessmanStance = stance;

    const netMonthlyIncome = Math.max(0, (bs.monthlyIncome || 0) - (bs.monthlyLoanPayments || 0) - (bs.monthlyCorpTax || 0));
    const maxInfluenceBudget = Math.floor(netMonthlyIncome * 0.70); // Strictly up to 70% of net income
    const isElectionYear = (this.year % 2 === 1);
    const bmIsGood = this.aiBusinessmanAlignment !== 'corrupt';

    let remainingBudget = maxInfluenceBudget;
    const inf = this.bmInfluence;

    const wantToggle = (key, shouldEnable) => {
      const cost = this.getBusinessInfluenceToggleCost(key);
      if (shouldEnable && remainingBudget >= cost && this.businessMoney >= cost + 10000) {
        if (!inf[key]) {
          this.setBusinessInfluenceToggle(key, true);
        }
        if (inf[key]) remainingBudget -= cost;
      } else if (inf[key]) {
        this.setBusinessInfluenceToggle(key, false);
      }
    };

    if (stance === 'ally') {
      this.aiBusinessmanActivity = 'Supporting City Hall';
      // Turn off opposition & challenger candidacy
      wantToggle('encourageDissent', false);
      wantToggle('leakScandal', false);
      wantToggle('policeSlowdown', false);
      if (inf.fundOppositionEnabled) this.setBusinessCampaignFunding('oppose', false, 10000);
      if (this.playerRunningForMayor) this.setPlayerRunningForMayor(false);

      // Support Mayor within 70% budget
      wantToggle('commissionPuffPieces', true);
      wantToggle('fundPolicePrecinct', bmIsGood);

      // Periodic one-time City Fund donation if goodwill < 90 and cash is healthy
      if ((inf.supportGoodwill || 0) < 90 && this.businessMoney >= 95000 && remainingBudget >= 10000 && this.tickCount % 18 === 0) {
        const donAmt = this.businessMoney >= 250000 ? 100000 : 25000;
        this.donateFundsToCity(donAmt);
      }

      // Election year: allocate remaining budget to Donate to Campaign ($100..$1,000,000/mo)
      if (isElectionYear && remainingBudget >= 500 && this.businessMoney >= remainingBudget + 15000) {
        const campAmt = Math.min(1000000, Math.floor(remainingBudget / 100) * 100);
        this.setBusinessCampaignFunding('support', true, campAmt);
        this.aiBusinessmanActivity = 'Funding Mayor Campaign';
      } else if (inf.donateCampaignEnabled) {
        this.setBusinessCampaignFunding('support', false, 10000);
      }
    } else if (stance === 'hedger') {
      this.aiBusinessmanActivity = 'Lobbying & Hedging Bets';
      // Pragmatic Hedger: spend up to ~30% of budget on Support to secure the silent 3% Corp Tax concession,
      // and the remaining budget on Oppose to push the Mayor out!
      const needGoodwill = (inf.supportGoodwill || 0) < 85;
      wantToggle('commissionPuffPieces', needGoodwill);
      wantToggle('fundPolicePrecinct', false);
      if (needGoodwill && this.businessMoney >= 90000 && this.tickCount % 18 === 0) {
        this.donateFundsToCity(25000);
      }
      if (inf.donateCampaignEnabled) this.setBusinessCampaignFunding('support', false, 10000);

      wantToggle('encourageDissent', true);
      wantToggle('leakScandal', !bmIsGood || isElectionYear);
      wantToggle('policeSlowdown', !bmIsGood && isElectionYear);

      if (isElectionYear && remainingBudget >= 500 && this.businessMoney >= remainingBudget + 15000) {
        const oppAmt = Math.floor(remainingBudget / 100) * 100;
        this.setBusinessCampaignFunding('oppose', true, oppAmt);
      } else if (inf.fundOppositionEnabled) {
        this.setBusinessCampaignFunding('oppose', false, 10000);
      }
      if (this.playerRunningForMayor) this.setPlayerRunningForMayor(false);
    } else {
      // Hostile Rival
      this.aiBusinessmanActivity = isElectionYear ? 'Funding Opposition' : 'Opposing City Hall';
      wantToggle('commissionPuffPieces', false);
      wantToggle('fundPolicePrecinct', false);
      if (inf.donateCampaignEnabled) this.setBusinessCampaignFunding('support', false, 10000);

      wantToggle('encourageDissent', true);
      wantToggle('leakScandal', true);
      wantToggle('policeSlowdown', !bmIsGood);

      // Decide whether to Run for Mayor against the player in an election year
      if (isElectionYear && (this.businessMoney >= 45000 || maxInfluenceBudget >= 10000)) {
        if (!this.playerRunningForMayor) {
          this.setPlayerRunningForMayor(true);
        }
        this.aiBusinessmanActivity = 'Running for Mayor!';
        const targetCat = bmIsGood ? 'moral' : 'corrupt';
        for (const opt of this.getBusinessCampaignOptions()) {
          if (opt.category !== targetCat) {
            if (this.bmActiveCampaignOptions?.[opt.id]) {
              this.toggleBusinessCampaignOption(opt.id, false);
            }
            continue;
          }
          if (remainingBudget >= opt.cost && this.businessMoney >= opt.cost + 12000) {
            if (!this.bmActiveCampaignOptions?.[opt.id]) {
              this.toggleBusinessCampaignOption(opt.id, true);
            }
            if (this.bmActiveCampaignOptions?.[opt.id]) remainingBudget -= opt.cost;
          } else if (this.bmActiveCampaignOptions?.[opt.id]) {
            this.toggleBusinessCampaignOption(opt.id, false);
          }
        }
      } else if (this.playerRunningForMayor) {
        this.setPlayerRunningForMayor(false);
      }

      // Put any leftover budget in election years into Fund Opposition
      if (isElectionYear && remainingBudget >= 500 && this.businessMoney >= remainingBudget + 15000) {
        const oppAmt = Math.floor(remainingBudget / 100) * 100;
        this.setBusinessCampaignFunding('oppose', true, oppAmt);
      } else if (inf.fundOppositionEnabled) {
        this.setBusinessCampaignFunding('oppose', false, 10000);
      }
    }
  }

  // Autonomous Computer Mayor (Good vs. Corrupt Urban Planner):
  // - Builds 9x9 road superblocks (7x7 interior enclosure = 49 tiles):
  //   * Four 3x3 corner pods (Res/Comm with center Park, or Ind with center Air Scrubber)
  //   * Four "4th position" outer-edge midpoints: 2 Police Stations across from each other, 1 Bus Station, and 1 Fire Station
  //   * 9-spot inner cross in the middle: Parks, or Air Scrubbers when Industrial 3x3s are present
  // - Periodically boxes off 2x6 enclosures (4x8 or 8x4 road box) for Public School (2x2), State University (2x2), and General Hospitals (1x1)
  // - Builds Water Pumping Stations near water, Power Plants (clean Wind/Solar/Nuclear for Good; Coal for Corrupt),
  //   and connects all buildings with Underground Power Conduits (`powerline_under`) and Underground Water Pipes (`water_pipe`)
  stepAIMayor() {
    if (this.playerRole === 'mayor') return;

    if (!Array.isArray(this.aiBuildQueue)) this.aiBuildQueue = [];
    if (typeof this.aiBlocksBuilt !== 'number') this.aiBlocksBuilt = 0;

    const mayorIsGood = this.aiMayorAlignment !== 'corrupt';

    // 1. Adjust Business Subsidy, Corporate Tax, and Income Tax (with Crisis Response to Business Man sabotage)
    if (this.policeInfluence?.pendingStationLobby) {
      this.buildLobbiedPoliceStation();
    }
    this.updateAIMayorSubsidies();
    const bmInf = this.bmInfluence || {};
    const underSabotage = Boolean(
      (bmInf.encourageDissent && bmInf.encourageDissentPaid) ||
      (bmInf.policeSlowdown && bmInf.policeSlowdownPaid) ||
      (bmInf.leakScandal && bmInf.leakScandalPaid)
    );
    if (this.tickCount % 10 === 0) {
      if (mayorIsGood) {
        let targetTax = (this.money > 8000 && this.stats.netTrend > 250) ? 8 : 9;
        if (underSabotage || this.stats.avgMorale < 65) targetTax = Math.max(6, targetTax - 2);
        if (this.taxRate > targetTax) this.taxRate--;
        else if (this.taxRate < targetTax && this.money < 3000) this.taxRate++;
      } else {
        // Corrupt Mayor taxes higher (10-11%) to pad the treasury unless morale is critically low or sabotaged
        const electionDanger = (this.year % 2 === 1) && (this.stats.avgMorale < 58 || underSabotage);
        const targetTax = electionDanger ? 8 : (this.money < 6000 ? 11 : 10);
        if (this.taxRate < targetTax) this.taxRate++;
        else if (this.taxRate > targetTax) this.taxRate--;
      }
    }

    // 1b. AI Mayor Commerce Counter-Actions against the Player Business Man
    if (this.tickCount % 12 === 0) {
      this.stepAIMayorCommunityCounterActions(mayorIsGood, underSabotage);
    }

    // 2. Self-Healing Utility Pass: ensure active Water Pumping Station + connect any unpowered/unwatered buildings
    this.ensureAIUtilitiesAndWaterSupply();

    // 3. Ensure Power Generation stays ahead of city demand (Good = Wind/Solar/Nuclear; Corrupt = Coal/Wind)
    this.ensureAIPowerCapacity(mayorIsGood);

    // 4. Upgrade congested roads (Good upgrades at >=55% traffic; Corrupt waits until >=82% traffic)
    if (this.tickCount % 9 === 0 && this.money >= 900) {
      const trafficThreshold = mayorIsGood ? 55 : 82;
      for (let y = 4; y < this.size - 4; y++) {
        let upgraded = false;
        for (let x = 4; x < this.size - 4; x++) {
          const t = this.getTile(x, y);
          if (t && t.building && t.building.id === 'road' && t.traffic >= trafficThreshold) {
            this.placeTool(x, y, 'avenue');
            upgraded = true;
            break;
          }
        }
        if (upgraded) break;
      }
    }

    // Keep a safe treasury reserve (higher during odd election years for campaign options)
    const minReserve = (this.year % 2 === 1) ? (mayorIsGood ? 600 : 900) : 250;
    if (this.money <= minReserve) return;

    // 5. If the blueprint build queue is empty, plan the next 9x9 Superblock (7x7 enclosure) or 2x6 School/University/Hospital Enclosure.
    // Strict 2:1 ratio: builds TWO 7x7 enclosures (9x9 road blocks) for every ONE 2x6 enclosure (7x7 built twice as often as 2x6).
    if (this.aiBuildQueue.length === 0) {
      if (typeof this.aiCivicBoxesBuilt !== 'number') this.aiCivicBoxesBuilt = 0;
      const shouldBuild2x6CivicBox =
        this.aiBlocksBuilt >= 2 &&
        Math.floor(this.aiBlocksBuilt / 2) > this.aiCivicBoxesBuilt;

      let planned = false;
      if (shouldBuild2x6CivicBox) {
        planned = this.planNextAI2x6CivicBox(mayorIsGood);
        if (!planned) {
          // If no 2x6 site was available right now, advance civic counter so we don't get stuck and build a 7x7 instead
          this.aiCivicBoxesBuilt = Math.floor(this.aiBlocksBuilt / 2);
        }
      }
      if (!planned) {
        planned = this.planNextAI9x9Superblock(mayorIsGood);
      }
      if (!planned && !shouldBuild2x6CivicBox) {
        this.planNextAI2x6CivicBox(mayorIsGood);
      }
    }

    // 6. Execute affordable steps from the active blueprint queue
    this.executeAIBuildQueueSteps(minReserve);

    // 7. Connect nearby road gaps (1-3 tiles apart, e.g. small red box) & infill the starter downtown / Business Man's Home strip (bigger red box)
    if (this.tickCount % 3 === 0 && this.money > minReserve + 80) {
      this.connectNearbyAIRoadGaps();
    }
    if (this.tickCount % 4 === 0 && this.money > minReserve + 120) {
      this.infillStarterDowntownArea(mayorIsGood);
    }
  }

  // Connects (targetX, targetY) to the nearest energized underground/above-ground power line or power plant
  connectAIPowerToTile(targetX, targetY, free = false) {
    const startTile = this.getTile(targetX, targetY);
    if (!startTile) return;
    if (!startTile.undergroundPower && (free || this.money >= CONFIG.TOOLS.powerline_under.cost)) {
      this.placeTool(targetX, targetY, 'powerline_under', free);
    }
    if (startTile.powered) return;

    let bestSource = null;
    let bestDist = Infinity;
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        const isConductor = t.undergroundPower ||
          Boolean(t.building && (t.building.id === 'powerline_above' || CONFIG.TOOLS[t.building.id]?.powerGen));
        if (t.powered && isConductor) {
          const d = Math.abs(x - targetX) + Math.abs(y - targetY);
          if (d < bestDist) {
            bestDist = d;
            bestSource = { x, y };
          }
        }
      }
    }
    if (!bestSource) bestSource = { x: 22, y: 24 };

    let cx = bestSource.x;
    let cy = bestSource.y;
    while (cx !== targetX || cy !== targetY) {
      if (cx !== targetX) cx += (targetX > cx ? 1 : -1);
      else if (cy !== targetY) cy += (targetY > cy ? 1 : -1);
      const t = this.getTile(cx, cy);
      if (t && !t.undergroundPower) {
        if (!free && this.money < CONFIG.TOOLS.powerline_under.cost) break;
        this.placeTool(cx, cy, 'powerline_under', free);
      }
    }
  }

  // Connects (targetX, targetY) to the nearest pressurized Underground Water Pipe or active Water Pumping Station
  connectAIWaterToTile(targetX, targetY, free = false) {
    const startTile = this.getTile(targetX, targetY);
    if (!startTile) return;
    if (!startTile.undergroundWater && (free || this.money >= CONFIG.TOOLS.water_pipe.cost)) {
      this.placeTool(targetX, targetY, 'water_pipe', free);
    }
    if (startTile.watered && startTile.pipeWatered) return;

    let bestSource = null;
    let bestDist = Infinity;
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        const isPipeOrPump = t.undergroundWater || Boolean(t.building && t.building.id === 'water_pump');
        if (t.pipeWatered && isPipeOrPump) {
          const d = Math.abs(x - targetX) + Math.abs(y - targetY);
          if (d < bestDist) {
            bestDist = d;
            bestSource = { x, y };
          }
        }
      }
    }
    if (!bestSource) bestSource = { x: 28, y: 28 };

    let cx = bestSource.x;
    let cy = bestSource.y;
    while (cx !== targetX || cy !== targetY) {
      if (cx !== targetX) cx += (targetX > cx ? 1 : -1);
      else if (cy !== targetY) cy += (targetY > cy ? 1 : -1);
      const t = this.getTile(cx, cy);
      if (t && !t.undergroundWater) {
        if (!free && this.money < CONFIG.TOOLS.water_pipe.cost) break;
        this.placeTool(cx, cy, 'water_pipe', free);
      }
    }
  }

  // Prevents the AI Mayor from ever placing roads side-by-side (2x2 road squares) or tighter than 2 tiles between parallel roads
  canAIPlaceRoadAt(x, y, allowRiverBridge = true) {
    const t = this.getTile(x, y);
    if (!t || t.terrain === 'lake') return false;
    if (this.isRoadSurface(t)) return true;

    // Never form a 2x2 block of roads in any of the 4 quadrants around (x, y)
    const quads = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [qx, qy] of quads) {
      const r1 = this.isRoadSurface(this.getTile(x + qx, y));
      const r2 = this.isRoadSurface(this.getTile(x, y + qy));
      const r3 = this.isRoadSurface(this.getTile(x + qx, y + qy));
     if (r1 && r2 && r3) {
        return false;
      }
    }
    return true;
  }

  // Connects a new block corner (targetX, targetY) to the nearest existing road with road + underground power + underground water
  connectAIRoadAndUtilitiesToTile(targetX, targetY) {
    let bestRoad = null;
    let bestDist = Infinity;
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (this.isRoadSurface(t)) {
          const d = Math.abs(x - targetX) + Math.abs(y - targetY);
          if (d < bestDist) {
            bestDist = d;
            bestRoad = { x, y };
          }
        }
      }
    }
    if (!bestRoad) return;

    let cx = bestRoad.x;
    let cy = bestRoad.y;
    while (cx !== targetX || cy !== targetY) {
      if (cx !== targetX) cx += (targetX > cx ? 1 : -1);
      else if (cy !== targetY) cy += (targetY > cy ? 1 : -1);
      const t = this.getTile(cx, cy);
      if (!t) break;
      if (!t.building && t.terrain !== 'lake') {
        this.aiBuildQueue.push({ x: cx, y: cy, toolId: 'road', wirePower: true, wireWater: true, checkRoadSpacing: true });
      } else {
        this.aiBuildQueue.push({ x: cx, y: cy, toolId: null, wirePower: true, wireWater: true });
      }
    }
  }

  // Repairs any unpowered or unwatered buildings and builds a new Water Pumping Station near water if needed
  ensureAIUtilitiesAndWaterSupply() {
    // 1. Ensure at least one operational Water Pumping Station exists
    if ((this.stats.activeWaterPumps || 0) === 0 && this.money >= 220) {
      // First check if an existing water_pump just needs power or water source
      for (let y = 0; y < this.size; y++) {
        for (let x = 0; x < this.size; x++) {
          const t = this.grid[y][x];
          if (t.building && t.building.id === 'water_pump') {
            if (!t.powered) this.connectAIPowerToTile(x, y);
            if (!t.undergroundWater) this.placeTool(x, y, 'water_pipe');
            return;
          }
        }
      }
      // Otherwise build a new Water Pumping Station within 6 tiles of a river or lake
      let bestPumpSite = null;
      let bestDist = Infinity;
      for (let y = 6; y < this.size - 6; y++) {
        for (let x = 6; x < this.size - 6; x++) {
          const t = this.getTile(x, y);
          if (!t || t.building || t.terrain === 'river' || t.terrain === 'lake') continue;
          if (this.pumpHasWaterSource(x, y, 6)) {
            const d = Math.abs(x - 24) + Math.abs(y - 24);
            if (d < bestDist) {
              bestDist = d;
              bestPumpSite = { x, y };
            }
          }
        }
      }
      if (bestPumpSite) {
        const res = this.placeTool(bestPumpSite.x, bestPumpSite.y, 'water_pump');
        if (res.ok) {
          this.connectAIPowerToTile(bestPumpSite.x, bestPumpSite.y);
          this.connectAIWaterToTile(bestPumpSite.x, bestPumpSite.y);
          this.addAlert(
            `AI Mayor ${this.mayorName || 'Charles'} constructed a Water Pumping Station at ${this.formatSquare(bestPumpSite.x, bestPumpSite.y)}.`,
            'info',
            bestPumpSite
          );
          return;
        }
      }
    }

    // 2. Scan for any existing Power Plant, Water Pump, Civic, or Zone building missing water or power and wire it up
    if (this.money < 60) return;
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (!t.building) continue;
        if ((t.building.size || 1) > 1 && !t.building.isOrigin) continue;

        const req = this.getBuildingUtilityStatus(t);
        if (req.needsWater && !req.hasWater) {
          this.connectAIWaterToTile(x, y);
          return;
        }
        if (req.needsPower && !req.hasPower) {
          this.connectAIPowerToTile(x, y);
          return;
        }
      }
    }
  }

  // Ensures power generation stays ahead of consumption using alignment-appropriate power plants
  ensureAIPowerCapacity(mayorIsGood) {
    if (this.stats.powerConsumed + 35 < this.stats.powerGenerated) return;

    let plantId = 'wind_plant';
    if (mayorIsGood) {
      if (this.money >= 1650 && this.stats.powerConsumed >= 550) plantId = 'nuclear_plant';
      else if (this.money >= 520) plantId = 'solar_plant';
      else plantId = 'wind_plant';
    } else {
      // Corrupt Mayor favors high-output, polluting Coal Power Stations
      if (this.money >= 650) plantId = 'coal_plant';
      else plantId = 'wind_plant';
    }

    const plantCost = CONFIG.TOOLS[plantId]?.cost || 220;
    if (this.money < plantCost + 60) return;

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const queuedCoords = new Set((this.aiBuildQueue || []).map(s => `${s.x},${s.y}`));
    const findSiteForPlant = (pId) => {
      const fp = CONFIG.TOOLS[pId]?.size || 1;
      let candidate = null;
      let topScore = -Infinity;

      for (let y = 4; y <= this.size - 4 - fp; y++) {
        for (let x = 4; x <= this.size - 4 - fp; x++) {
          let clear = true;
          let wateredAny = false;
          let poweredAny = false;
          let adjRoad = false;
          let adjBuildings = 0;

          for (let dy = 0; dy < fp && clear; dy++) {
            for (let dx = 0; dx < fp && clear; dx++) {
              if (queuedCoords.has(`${x + dx},${y + dy}`)) { clear = false; break; }
              const sub = this.getTile(x + dx, y + dy);
              if (!sub || sub.building || sub.terrain === 'river' || sub.terrain === 'lake') {
                clear = false;
                break;
              }
              if (sub.watered) wateredAny = true;
              if (sub.powered) poweredAny = true;
              for (const [rdx, rdy] of dirs) {
                const nx = x + dx + rdx;
                const ny = y + dy + rdy;
                if (nx >= x && nx < x + fp && ny >= y && ny < y + fp) continue;
                const nt = this.getTile(nx, ny);
                if (this.isRoadSurface(nt)) adjRoad = true;
                if (nt?.building) adjBuildings++;
              }
            }
          }

          if (!clear || !adjRoad) continue;

          let score = 0;
          if (wateredAny) score += 50;
          if (poweredAny) score += 40;
          if (x >= 16 && x <= 28 && y >= 20 && y <= 28) {
            score += 120;
          }
          score += Math.min(4, adjBuildings) * 25;
          const distCenter = Math.abs(x - 22) + Math.abs(y - 24);
          score -= distCenter * 1.2;

          if (score > topScore) {
            topScore = score;
            candidate = { x, y };
          }
        }
      }
      return candidate;
    };

    let bestSite = findSiteForPlant(plantId);
    if (!bestSite && plantId === 'nuclear_plant') {
      plantId = 'solar_plant';
      bestSite = findSiteForPlant(plantId);
    }
    if (!bestSite && (plantId === 'solar_plant' || plantId === 'coal_plant')) {
      plantId = 'wind_plant';
      bestSite = findSiteForPlant(plantId);
    }

    if (bestSite) {
      const res = this.placeTool(bestSite.x, bestSite.y, plantId);
      if (res.ok) {
        this.connectAIWaterToTile(bestSite.x, bestSite.y);
        this.connectAIPowerToTile(bestSite.x, bestSite.y);
        // If Corrupt Mayor built a Coal Plant and has extra cash + high pollution, drop an Air Scrubber nearby
        const plantName = CONFIG.TOOLS[plantId]?.name || 'Power Plant';
        this.addAlert(
          `AI Mayor ${this.mayorName || 'Charles'} built a ${plantName} at ${this.formatSquare(bestSite.x, bestSite.y)}.`,
          'info',
          bestSite
        );
      }
    }
  }

  // Checks if a 9x9 area with top-left road corner at (bx, by) can host a 9x9 Road Block (7x7 interior enclosure)
  isValid9x9SuperblockSite(bx, by) {
    if (bx < 2 || by < 2 || bx + 8 >= this.size - 2 || by + 8 >= this.size - 2) return false;

    for (let dy = 0; dy <= 8; dy++) {
      for (let dx = 0; dx <= 8; dx++) {
        const x = bx + dx;
        const y = by + dy;
        const t = this.getTile(x, y);
        if (!t) return false;
        const isPerimeter = (dx === 0 || dx === 8 || dy === 0 || dy === 8);
        if (isPerimeter) {
          // Perimeter is a 9x9 road ring (cannot cross lakes/rivers or overwrite non-road buildings)
          if (t.terrain === 'lake' || t.terrain === 'river') return false;
          if (t.building && !this.isRoadSurface(t)) return false;

          // If this perimeter tile is not already an existing shared road, make sure we don't place it
          // 1 or 2 tiles parallel to another road outside the block (prevents double roads & tight road grids)
          if (!this.isRoadSurface(t)) {
            if (dy === 0 && (this.isRoadSurface(this.getTile(x, y - 1)) || this.isRoadSurface(this.getTile(x, y - 2)))) return false;
            if (dy === 8 && (this.isRoadSurface(this.getTile(x, y + 1)) || this.isRoadSurface(this.getTile(x, y + 2)))) return false;
            if (dx === 0 && (this.isRoadSurface(this.getTile(x - 1, y)) || this.isRoadSurface(this.getTile(x - 2, y)))) return false;
            if (dx === 8 && (this.isRoadSurface(this.getTile(x + 1, y)) || this.isRoadSurface(this.getTile(x + 2, y)))) return false;
          }
        } else {
          // 7x7 interior enclosure (49 tiles) must be buildable land/forest and empty
          if (t.terrain === 'river' || t.terrain === 'lake') return false;
          if (t.building) return false;
        }
      }
    }
    return true;
  }

  // Finds the best available (bx, by) for the next 9x9 Road Block (7x7 interior enclosure)
  findNext9x9SuperblockSite() {
    const candidates = [];
    // Primary 8-tile superblock lattice aligned with starter block edges (x = 1, 9, 17, 27, 29, 35, 37, 45; y = 4, 12, 16, 20, 24, 28, 36, 44)
    const latticeX = new Set([1, 9, 17, 19, 27, 29, 35, 37, 45]);
    const latticeY = new Set([4, 12, 16, 20, 24, 28, 32, 36, 44]);

    // Scan all valid 9x9 positions across the map (giving a strong bonus to lattice-aligned and road-sharing positions)
    for (let by = 2; by <= this.size - 11; by++) {
      for (let bx = 2; bx <= this.size - 11; bx++) {
        if (this.isValid9x9SuperblockSite(bx, by)) {
          let latticeBonus = 0;
          if (latticeX.has(bx)) latticeBonus += 25;
          if (latticeY.has(by)) latticeBonus += 25;
          candidates.push({ bx, by, latticeBonus });
        }
      }
    }

    if (candidates.length === 0) return null;

    // Score candidates: prefer sites that share existing perimeter road tiles and are close to City Hall (22, 24)
    let best = null;
    let bestScore = -Infinity;
    for (const c of candidates) {
      let existingRoadCount = 0;
      for (let i = 0; i <= 8; i++) {
        if (this.isRoadSurface(this.getTile(c.bx + i, c.by))) existingRoadCount++;
        if (this.isRoadSurface(this.getTile(c.bx + i, c.by + 8))) existingRoadCount++;
        if (this.isRoadSurface(this.getTile(c.bx, c.by + i))) existingRoadCount++;
        if (this.isRoadSurface(this.getTile(c.bx + 8, c.by + i))) existingRoadCount++;
      }
      const dist = Math.abs((c.bx + 4) - 22) + Math.abs((c.by + 4) - 24);
      const score = c.latticeBonus + existingRoadCount * 10 - dist * 1.5;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  // Plans a complete 9x9 Road Superblock (7x7 interior = 4x 3x3 corner pods, 2 opposite Police, 1 Bus Station, 1 Fire Station, 9-spot inner cross)
  planNextAI9x9Superblock(mayorIsGood) {
    const site = this.findNext9x9SuperblockSite();
    if (!site) return false;
    const { bx, by } = site;

    // 1. Connect (bx, by) to the existing road, power, and water networks
    this.connectAIRoadAndUtilitiesToTile(bx, by);

    // 2. Queue the 9x9 outer road perimeter + underground power & water trunk along the perimeter
    for (let x = bx; x <= bx + 8; x++) {
      this.aiBuildQueue.push({ x, y: by, toolId: 'road', wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x, y: by + 8, toolId: 'road', wirePower: true, wireWater: true });
    }
    for (let y = by + 1; y <= by + 7; y++) {
      this.aiBuildQueue.push({ x: bx, y, toolId: 'road', wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: bx + 8, y, toolId: 'road', wirePower: true, wireWater: true });
    }

    // Queue internal underground power & water grid lines through the 7x7 interior (cross + 3x3 centers)
    // so every single building in the 49-tile enclosure is 100% powered and watered
    for (let i = 1; i <= 7; i++) {
      this.aiBuildQueue.push({ x: bx + 4, y: by + i, toolId: null, wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: bx + i, y: by + 4, toolId: null, wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: bx + 2, y: by + i, toolId: null, wirePower: true, wireWater: false });
      this.aiBuildQueue.push({ x: bx + 6, y: by + i, toolId: null, wirePower: true, wireWater: false });
    }

    // 3. Choose the 4 Corner 3x3 Pods ([Top-Left, Top-Right, Bottom-Left, Bottom-Right]):
    // - 3 of the 4 3x3s are ALWAYS one of each regardless: 1 Residential, 1 Commercial, 1 Industrial
    // - The 4th 3x3 goes to whichever zone type currently has the highest RCI demand!
    const dRes = this.demand?.res ?? 50;
    const dComm = this.demand?.comm ?? 40;
    const dInd = this.demand?.ind ?? 45;

    let highestDemandZone = 'zone_res';
    if (dComm >= dRes && dComm >= dInd) {
      highestDemandZone = 'zone_comm';
    } else if (dInd >= dRes && dInd >= dComm) {
      highestDemandZone = 'zone_ind';
    } else {
      highestDemandZone = 'zone_res';
    }

    const baseCorners = ['zone_res', 'zone_comm', 'zone_ind', highestDemandZone];
    const rot = this.aiBlocksBuilt % 4;
    const cornerTypes = [
      baseCorners[(0 + rot) % 4],
      baseCorners[(1 + rot) % 4],
      baseCorners[(2 + rot) % 4],
      baseCorners[(3 + rot) % 4]
    ];

    const cornerCenters = [
      { cx: bx + 2, cy: by + 2, zoneId: cornerTypes[0] }, // Top-Left 3x3
      { cx: bx + 6, cy: by + 2, zoneId: cornerTypes[1] }, // Top-Right 3x3
      { cx: bx + 2, cy: by + 6, zoneId: cornerTypes[2] }, // Bottom-Left 3x3
      { cx: bx + 6, cy: by + 6, zoneId: cornerTypes[3] }  // Bottom-Right 3x3
    ];

    const queueCornerPod = (pod) => {
      // Center of 3x3: Park for Residential/Commercial, Air Scrubber for Industrial
      const centerTool = pod.zoneId === 'zone_ind' ? 'scrubber' : 'park';
      this.aiBuildQueue.push({
        x: pod.cx,
        y: pod.cy,
        toolId: centerTool,
        wirePower: true,
        wireWater: true
      });
      // 8 surrounding zone tiles of the 3x3
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          this.aiBuildQueue.push({
            x: pod.cx + dx,
            y: pod.cy + dy,
            toolId: pod.zoneId,
            wirePower: true,
            wireWater: true,
            initZone: true
          });
        }
      }
    };

    // Interleave the 4 corner 3x3 pods with the 4 outer-edge "4th position" civic/transit stations
    // Top-Left & Top-Right 3x3s
    queueCornerPod(cornerCenters[0]);
    queueCornerPod(cornerCenters[1]);

    // 4th Position Outer-Edge Slot 1 (Top midpoint) & Slot 4 (Right midpoint): Hospital & Fire Station (1x1)
    this.aiBuildQueue.push({ x: bx + 4, y: by + 1, toolId: 'hospital', wirePower: true, wireWater: true });
    this.aiBuildQueue.push({ x: bx + 7, y: by + 4, toolId: 'fire', wirePower: true, wireWater: true });

    // Bottom-Left & Bottom-Right 3x3s
    queueCornerPod(cornerCenters[2]);
    queueCornerPod(cornerCenters[3]);

    // 4th Position Outer-Edge Slot 2 (Bottom midpoint) & Slot 3 (Left midpoint): Park & Bus Station (1x1)
    this.aiBuildQueue.push({ x: bx + 4, y: by + 7, toolId: 'park', wirePower: true, wireWater: true });
    this.aiBuildQueue.push({ x: bx + 1, y: by + 4, toolId: 'bus_station', wirePower: true, wireWater: true });

    // 5. Queue the 9-Spot Inner Cross in the middle of the 7x7 enclosure:
    // Spots: (4,2), (4,3), (2,4), (3,4), (4,4), (5,4), (6,4), (4,5), (4,6)
    const hasIndTL = cornerTypes[0] === 'zone_ind';
    const hasIndTR = cornerTypes[1] === 'zone_ind';
    const hasIndBL = cornerTypes[2] === 'zone_ind';
    const hasIndBR = cornerTypes[3] === 'zone_ind';
    const anyIndInBlock = hasIndTL || hasIndTR || hasIndBL || hasIndBR;

    const innerCrossSpots = [
      { dx: 4, dy: 4, touchesInd: anyIndInBlock },
      { dx: 4, dy: 2, touchesInd: hasIndTL || hasIndTR },
      { dx: 4, dy: 3, touchesInd: hasIndTL || hasIndTR },
      { dx: 2, dy: 4, touchesInd: hasIndTL || hasIndBL },
      { dx: 3, dy: 4, touchesInd: hasIndTL || hasIndBL },
      { dx: 5, dy: 4, touchesInd: hasIndTR || hasIndBR },
      { dx: 6, dy: 4, touchesInd: hasIndTR || hasIndBR },
      { dx: 4, dy: 5, touchesInd: hasIndBL || hasIndBR },
      { dx: 4, dy: 6, touchesInd: hasIndBL || hasIndBR }
    ];

    innerCrossSpots.forEach((spot, idx) => {
      let crossTool = 'park';
      if (anyIndInBlock && spot.touchesInd) {
        // Place Air Scrubbers ("air filters") in the inner cross when Industrial 3x3s are present
        if (mayorIsGood) {
          crossTool = 'scrubber';
        } else {
          // Corrupt Mayor puts Air Scrubbers on the primary industrial cross spots and Parks on the odd ones to save upkeep
          crossTool = (idx % 2 === 0) ? 'scrubber' : 'park';
        }
      }
      this.aiBuildQueue.push({
        x: bx + spot.dx,
        y: by + spot.dy,
        toolId: crossTool,
        wirePower: true,
        wireWater: true
      });
    });

    this.aiBlocksBuilt++;
    this.addAlert(
      `AI Mayor ${this.mayorName || 'Charles'} broke ground on a 9x9 Superblock at ${this.formatSquare(bx + 4, by + 4)}.`,
      'info',
      { x: bx + 4, y: by + 4 }
    );
    return true;
  }

  // Checks if an 8x4 (horizontal 6x2 interior) or 4x8 (vertical 2x6 interior) road-boxed area is valid for School + University + Hospitals
  isValid2x6CivicBoxSite(ax, ay, horizontal = true) {
    const w = horizontal ? 7 : 3; // 0..7 (8 tiles) or 0..3 (4 tiles)
    const h = horizontal ? 3 : 7; // 0..3 (4 tiles) or 0..7 (8 tiles)
    if (ax < 2 || ay < 2 || ax + w >= this.size - 2 || ay + h >= this.size - 2) return false;

    for (let dy = 0; dy <= h; dy++) {
      for (let dx = 0; dx <= w; dx++) {
        const x = ax + dx;
        const y = ay + dy;
        const t = this.getTile(x, y);
        if (!t) return false;
        const isPerimeter = (dx === 0 || dx === w || dy === 0 || dy === h);
        if (isPerimeter) {
          if (t.terrain === 'lake' || t.terrain === 'river') return false;
          if (t.building && !this.isRoadSurface(t)) return false;

          // Prevent placing a new perimeter road 1 or 2 tiles parallel to another road outside the box
          if (!this.isRoadSurface(t)) {
            if (dy === 0 && (this.isRoadSurface(this.getTile(x, y - 1)) || this.isRoadSurface(this.getTile(x, y - 2)))) return false;
            if (dy === h && (this.isRoadSurface(this.getTile(x, y + 1)) || this.isRoadSurface(this.getTile(x, y + 2)))) return false;
            if (dx === 0 && (this.isRoadSurface(this.getTile(x - 1, y)) || this.isRoadSurface(this.getTile(x - 2, y)))) return false;
            if (dx === w && (this.isRoadSurface(this.getTile(x + 1, y)) || this.isRoadSurface(this.getTile(x + 2, y)))) return false;
          }
        } else {
          if (t.terrain === 'river' || t.terrain === 'lake') return false;
          if (t.building) return false;
        }
      }
    }
    return true;
  }

  // Periodically boxes off a 2x6 interior area with roads for a 2x2 Public School, 2x2 State University, and 1x1 General Hospitals
  planNextAI2x6CivicBox(mayorIsGood) {
    let bestSite = null;
    let bestScore = -Infinity;

    for (const horizontal of [true, false]) {
      const w = horizontal ? 7 : 3;
      const h = horizontal ? 3 : 7;
      for (let ay = 4; ay <= this.size - h - 3; ay++) {
        for (let ax = 4; ax <= this.size - w - 3; ax++) {
          if (!this.isValid2x6CivicBoxSite(ax, ay, horizontal)) continue;

          // Count how many perimeter tiles already have roads (so the 2x6 box snaps cleanly against a 9x9 superblock wall)
          let sharedRoads = 0;
          for (let dy = 0; dy <= h; dy++) {
            for (let dx = 0; dx <= w; dx++) {
              if (dx === 0 || dx === w || dy === 0 || dy === h) {
                if (this.isRoadSurface(this.getTile(ax + dx, ay + dy))) sharedRoads++;
              }
            }
          }
          if (sharedRoads === 0) continue;

          const dist = Math.abs(ax - 22) + Math.abs(ay - 24);
          const score = sharedRoads * 12 - dist * 1.4;
          if (score > bestScore) {
            bestScore = score;
            bestSite = { ax, ay, horizontal };
          }
        }
      }
    }

    if (!bestSite) return false;
    const { ax, ay, horizontal } = bestSite;
    const w = horizontal ? 7 : 3;
    const h = horizontal ? 3 : 7;

    // 1. Connect & queue outer road box + underground power & water around the 2x6 enclosure
    this.connectAIRoadAndUtilitiesToTile(ax, ay);
    for (let dy = 0; dy <= h; dy++) {
      for (let dx = 0; dx <= w; dx++) {
        if (dx === 0 || dx === w || dy === 0 || dy === h) {
          this.aiBuildQueue.push({ x: ax + dx, y: ay + dy, toolId: 'road', wirePower: true, wireWater: true });
        } else {
          this.aiBuildQueue.push({ x: ax + dx, y: ay + dy, toolId: null, wirePower: true, wireWater: true });
        }
      }
    }

    // 2. Fill the 2x6 interior (12 tiles = two 2x2 civic/edu hubs + four 1x1 slots for Hospitals, Wind & Parks)
    const includePoliceHub = ((this.aiCivicBoxesBuilt || 0) % 2 === 1);
    const second2x2Tool = includePoliceHub ? 'police' : 'university';
    const extraSlotTool = 'wind_plant';
    const fourthSlotTool = mayorIsGood ? 'hospital' : 'park';

    if (horizontal) {
      // Interior is dx = 1..6, dy = 1..2
      this.aiBuildQueue.push({ x: ax + 1, y: ay + 1, toolId: 'school', wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: ax + 3, y: ay + 1, toolId: second2x2Tool, wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: ax + 5, y: ay + 1, toolId: 'hospital', wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: ax + 6, y: ay + 1, toolId: fourthSlotTool, wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: ax + 5, y: ay + 2, toolId: extraSlotTool, wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: ax + 6, y: ay + 2, toolId: 'park', wirePower: true, wireWater: true });
    } else {
      // Interior is dx = 1..2, dy = 1..6
      this.aiBuildQueue.push({ x: ax + 1, y: ay + 1, toolId: 'school', wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: ax + 1, y: ay + 3, toolId: second2x2Tool, wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: ax + 1, y: ay + 5, toolId: 'hospital', wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: ax + 2, y: ay + 5, toolId: fourthSlotTool, wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: ax + 1, y: ay + 6, toolId: extraSlotTool, wirePower: true, wireWater: true });
      this.aiBuildQueue.push({ x: ax + 2, y: ay + 6, toolId: 'park', wirePower: true, wireWater: true });
    }

    this.aiCivicBoxesBuilt = (this.aiCivicBoxesBuilt || 0) + 1;
    this.addAlert(
      `AI Mayor ${this.mayorName || 'Charles'} boxed off a 2x6 Education & Hospital District at ${this.formatSquare(ax + 1, ay + 1)}.`,
      'info',
      { x: ax + 1, y: ay + 1 }
    );
    return true;
  }

  // Executes affordable steps from `this.aiBuildQueue` each simulation tick
  executeAIBuildQueueSteps(minReserve = 250) {
    let stepsDone = 0;
    const maxStepsPerTick = 5;

    while (this.aiBuildQueue.length > 0 && stepsDone < maxStepsPerTick) {
      const step = this.aiBuildQueue[0];
      const t = this.getTile(step.x, step.y);
      if (!t) {
        this.aiBuildQueue.shift();
        continue;
      }

      // Calculate required cash for this step
      let stepCost = 0;
      if (step.toolId) {
        const def = CONFIG.TOOLS[step.toolId];
        if (def) {
          const alreadyHasSame = t.building && (t.building.id === step.toolId || (step.toolId === 'road' && this.isRoadSurface(t)));
          if (!alreadyHasSame) {
            stepCost += (t.terrain === 'river' ? def.cost * 2 : def.cost);
          }
        }
      }
      if (step.wirePower && !t.undergroundPower) {
        stepCost += CONFIG.TOOLS.powerline_under.cost;
      }
      if (step.wireWater && !t.undergroundWater) {
        stepCost += CONFIG.TOOLS.water_pipe.cost;
      }

      // Wait for next tax cycle if treasury cannot afford this step while keeping minReserve
      if (this.money - stepCost < minReserve) {
        break;
      }

      this.aiBuildQueue.shift();

      if (step.wirePower && !t.undergroundPower) {
        this.placeTool(step.x, step.y, 'powerline_under');
      }
      if (step.wireWater && !t.undergroundWater) {
        this.placeTool(step.x, step.y, 'water_pipe');
      }

      if (step.toolId) {
        const skipRoad =
          step.toolId === 'road' &&
          (this.isRoadSurface(t) || (step.checkRoadSpacing && !this.canAIPlaceRoadAt(step.x, step.y, false)));
        if (!skipRoad && !t.building) {
          const res = this.placeTool(step.x, step.y, step.toolId);
          if (res.ok) {
            const placedTile = this.getTile(step.x, step.y);
            // If multi-tile (2x2 School or University), also wire all 4 sub-tiles with underground power & water
            const footprint = CONFIG.TOOLS[step.toolId]?.size || 1;
            if (footprint > 1) {
              for (let sdy = 0; sdy < footprint; sdy++) {
                for (let sdx = 0; sdx < footprint; sdx++) {
                  const sub = this.getTile(step.x + sdx, step.y + sdy);
                  if (sub && !sub.undergroundPower) this.placeTool(step.x + sdx, step.y + sdy, 'powerline_under', true);
                  if (sub && !sub.undergroundWater) this.placeTool(step.x + sdx, step.y + sdy, 'water_pipe', true);
                }
              }
            }
            if (step.initZone && placedTile && placedTile.building && placedTile.building.category === 'zones') {
              placedTile.building.construction = 0;
              placedTile.building.level = 1;
              const l1 = CONFIG.ZONE_LEVELS[placedTile.building.zoneType][1];
              placedTile.building.maxPop = l1.maxPop;
              placedTile.building.pop = Math.round(l1.maxPop * 0.7);
              this.recalculateAll();
            }
            stepsDone++;
          }
        }
      }
    }
  }

  // Connects ONLY true dead-end road stubs (1 road neighbor) straight ahead across a 1-2 tile land gap to an existing road,
  // while strictly forbidding parallel side-by-side roads, 2x2 road grids, or river road-flooding
  connectNearbyAIRoadGaps() {
    const queuedSet = new Set((this.aiBuildQueue || []).map(s => `${s.x},${s.y}`));
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    for (let y = 4; y < this.size - 4; y++) {
      for (let x = 4; x < this.size - 4; x++) {
        const t = this.getTile(x, y);
        if (!this.isRoadSurface(t) || t.terrain === 'river') continue;

        // Only extend a TRUE dead-end road tile (a road tile that has exactly 1 orthogonal road neighbor)
        const roadNeighbors = dirs.filter(([dx, dy]) => this.isRoadSurface(this.getTile(x + dx, y + dy)));
        if (roadNeighbors.length !== 1) continue;

        // Direction the dead-end road is already heading (opposite its single road neighbor)
        const dx = -roadNeighbors[0][0];
        const dy = -roadNeighbors[0][1];
        // Perpendicular direction to verify no parallel road is within 2 tiles on either side
        const px = dy;
        const py = dx;

        for (let gap = 1; gap <= 2; gap++) {
          const tx = x + dx * (gap + 1);
          const ty = y + dy * (gap + 1);
          const targetTile = this.getTile(tx, ty);
          if (!this.isRoadSurface(targetTile) || targetTile.terrain === 'river') continue;

          let canBridgeGap = true;
          const gapTiles = [];
          for (let step = 1; step <= gap; step++) {
            const gx = x + dx * step;
            const gy = y + dy * step;
            const gt = this.getTile(gx, gy);
            // Never place gap roads on rivers/lakes, on occupied/queued tiles, or where a parallel road is within 2 tiles
            if (!gt || gt.building || gt.terrain === 'river' || gt.terrain === 'lake' || queuedSet.has(`${gx},${gy}`)) {
              canBridgeGap = false;
              break;
            }
            const hasNearbyParallelRoad =
              this.isRoadSurface(this.getTile(gx + px, gy + py)) ||
              this.isRoadSurface(this.getTile(gx - px, gy - py)) ||
              this.isRoadSurface(this.getTile(gx + px * 2, gy + py * 2)) ||
              this.isRoadSurface(this.getTile(gx - px * 2, gy - py * 2));
            if (hasNearbyParallelRoad || !this.canAIPlaceRoadAt(gx, gy, false)) {
              canBridgeGap = false;
              break;
            }
            gapTiles.push({ x: gx, y: gy });
          }

          if (canBridgeGap && gapTiles.length > 0) {
            for (const pt of gapTiles) {
              if (this.money < 50) return;
              this.placeTool(pt.x, pt.y, 'road');
              if (!this.getTile(pt.x, pt.y)?.undergroundPower) {
                this.placeTool(pt.x, pt.y, 'powerline_under');
              }
              if (!this.getTile(pt.x, pt.y)?.undergroundWater) {
                this.placeTool(pt.x, pt.y, 'water_pipe');
              }
            }
            return;
          }
        }
      }
    }
  }

  // Fills the initial Starter Downtown & Business Man's Home area (x = 16..28, y = 19..29) with buildings
  // (without adding tight interior road loops) where pre-existing structures prevent a full 7x7 or 2x6 box from fitting
  infillStarterDowntownArea(mayorIsGood) {
    const queuedSet = new Set((this.aiBuildQueue || []).map(s => `${s.x},${s.y}`));

    // Find empty land tiles inside the starter downtown box (x = 16..28, y = 19..29)
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const candidates = [];

    for (let y = 19; y <= 29; y++) {
      for (let x = 16; x <= 28; x++) {
        if (queuedSet.has(`${x},${y}`)) continue;
        const t = this.getTile(x, y);
        if (!t || t.building || t.terrain === 'river' || t.terrain === 'lake') continue;

        let touchesRoad = false;
        let withinThreeOfRoad = false;
        for (let dy = -3; dy <= 3; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            if (this.isRoadSurface(this.getTile(x + dx, y + dy))) {
              withinThreeOfRoad = true;
              if (Math.abs(dx) + Math.abs(dy) === 1) touchesRoad = true;
            }
          }
        }
        if (!withinThreeOfRoad) continue;

        // Prioritize direct road-frontage tiles along the Business Man's Home strip first, then interior rows
        const isHomeStrip = (x >= 18 && x <= 26 && y >= 21 && y <= 27);
        const distHome = Math.abs(x - 20) + Math.abs(y - 25);
        const score = (isHomeStrip ? 100 : 40) + (touchesRoad ? 30 : 0) - distHome * 3;
        candidates.push({ x, y, score });
      }
    }

    if (candidates.length === 0) return;
    candidates.sort((a, b) => b.score - a.score);
    const pick = candidates[0];

    // 3. Choose the best building for this starter downtown slot:
    //    - Check if any neighbor is Industrial or a Coal Plant and lacks an Air Scrubber -> place 'scrubber'
    //    - Ensure the starter downtown core has at least 1 Police, 1 Fire, 1 Bus Station, and Parks
    //    - Otherwise build the highest-demand RCI zone ('zone_comm', 'zone_res', or 'zone_ind')
    let hasStarterPolice = false;
    let hasStarterFire = false;
    let hasStarterBus = false;
    let starterParks = 0;
    for (let y = 19; y <= 29; y++) {
      for (let x = 16; x <= 28; x++) {
        const b = this.getTile(x, y)?.building;
        if (!b) continue;
        if (b.id === 'police') hasStarterPolice = true;
        else if (b.id === 'fire') hasStarterFire = true;
        else if (b.id === 'bus_station') hasStarterBus = true;
        else if (b.id === 'park') starterParks++;
      }
    }

    const adjIndOrCoal = dirs.some(([dx, dy]) => {
      const nb = this.getTile(pick.x + dx, pick.y + dy)?.building;
      return nb && (nb.id === 'zone_ind' || nb.id === 'coal_plant');
    });
    const adjScrubber = dirs.some(([dx, dy]) => this.getTile(pick.x + dx, pick.y + dy)?.building?.id === 'scrubber');

    const canFit2x2AtPick =
      [0, 1].every(dy => [0, 1].every(dx => {
        const sub = this.getTile(pick.x + dx, pick.y + dy);
        return sub && !sub.building && sub.terrain !== 'river' && sub.terrain !== 'lake';
      }));

    let toolToPlace = 'zone_comm';
    if (adjIndOrCoal && !adjScrubber && this.money >= 320) {
      toolToPlace = 'scrubber';
    } else if (!hasStarterPolice && canFit2x2AtPick && this.money >= 350) {
      toolToPlace = 'police';
    } else if (!hasStarterFire && this.money >= 320) {
      toolToPlace = 'fire';
    } else if (!hasStarterBus && this.money >= 240) {
      toolToPlace = 'bus_station';
    } else if (starterParks < 2 && ((pick.x + pick.y) % 5 === 0)) {
      toolToPlace = 'park';
    } else {
      const dRes = this.demand?.res ?? 50;
      const dComm = this.demand?.comm ?? 40;
      const dInd = this.demand?.ind ?? 45;
      if (dComm >= dRes && dComm >= dInd) toolToPlace = 'zone_comm';
      else if (dInd >= dRes && dInd >= dComm) toolToPlace = 'zone_ind';
      else toolToPlace = 'zone_res';
    }

    const res = this.placeTool(pick.x, pick.y, toolToPlace);
    if (res.ok) {
      this.connectAIPowerToTile(pick.x, pick.y);
      this.connectAIWaterToTile(pick.x, pick.y);
      const placedTile = this.getTile(pick.x, pick.y);
      if (placedTile && placedTile.building && placedTile.building.category === 'zones') {
        placedTile.building.construction = 0;
        placedTile.building.level = 1;
        const l1 = CONFIG.ZONE_LEVELS[placedTile.building.zoneType][1];
        placedTile.building.maxPop = l1.maxPop;
        placedTile.building.pop = Math.round(l1.maxPop * 0.75);
        this.recalculateAll();
      }
    }
  }

  degradeZoneTile(x, y, t, reason) {
    if (!t || !t.building || t.building.category !== 'zones') return false;
    const b = t.building;
    if (b.level <= 0) return false;

    const sq = this.formatSquare(x, y);

    if (b.level === 4 && b.ringCenter) {
      // Break the Tier-4 3x3 ring (sets ring members back to Level 3)
      this.breakRingAt(b.ringCenter.x, b.ringCenter.y);
      this.addAlert(`Building at ${sq} lost Tier-4 status due to ${reason}!`, 'warn', { x, y });
      return true;
    }

    if (b.level === 1 && b.isHomeResidence) {
      b.pop = Math.max(4, Math.floor(b.pop * 0.6));
      return false;
    }

    b.level = Math.max(0, b.level - 1);
    if (b.level === 0) {
      b.maxPop = 0;
      b.pop = 0;
      b.construction = 100;
    } else {
      const zDef = CONFIG.ZONE_LEVELS[b.zoneType][b.level];
      b.maxPop = zDef ? zDef.maxPop : 40;
      b.pop = Math.min(b.pop, b.maxPop);
    }
    this.addAlert(`Building at ${sq} degraded to Level ${b.level} due to ${reason}!`, 'warn', { x, y });
    return true;
  }

  stepSimulation() {
    this.tickCount++;
    const daysInStep = 3;

    this.day += daysInStep;
    if (this.day > 30) {
      // 0. Anti-cheese: record this month's hidden Income Tax + Corporate Tax vote penalty into the 2-year term average
      this.termTaxPenaltySum = (this.termTaxPenaltySum || 0) + this.calculateHiddenTaxElectionPenalty();
      this.termTaxPenaltyMonths = (this.termTaxPenaltyMonths || 0) + 1;

      // 1. Record the month that just finished for any campaign options that were active & paid during an odd (election) year
      if (this.year % 2 === 1) {
        for (const opt of this.getCampaignOptions()) {
          if (this.activeCampaignOptions?.[opt.id] && this.paidThisMonth?.[opt.id]) {
            this.campaignMonthsActive[opt.id] = Math.min(12, (this.campaignMonthsActive[opt.id] || 0) + 1);
          }
        }
        if (this.playerRunningForMayor) {
          for (const opt of this.getBusinessCampaignOptions()) {
            if (this.bmActiveCampaignOptions?.[opt.id] && this.bmPaidThisMonth?.[opt.id]) {
              this.bmCampaignMonthsActive[opt.id] = Math.min(12, (this.bmCampaignMonthsActive[opt.id] || 0) + 1);
            }
          }
          if (this.playerRole === 'police') {
            for (const opt of this.getPoliceCampaignOptions()) {
              if (this.policeActiveCampaignOptions?.[opt.id] && this.policePaidThisMonth?.[opt.id]) {
                this.policeCampaignMonthsActive[opt.id] = Math.min(12, (this.policeCampaignMonthsActive[opt.id] || 0) + 1);
              }
            }
          }
        }
      }
      // Record completed month for Business Man's Influence options (anti-cheese accumulation)
      this.recordCompletedBusinessInfluenceMonth();

      this.day = 1;
      this.month++;
      if (this.month > 12) {
        this.month = 1;
        this.year++;
      }

      // 2. Add monthly city net trend & process Business Man gross revenue minus loan payments
      this.money += this.stats.netTrend;
      this.processMonthlyBusinessFinances();

      // 3. Two-Year Election Cycle Checks on Jan 1 (month === 1, day === 1):
      if (this.month === 1) {
        if (this.year % 2 === 0) {
          // Even Year Jan 1 -> Hold the Municipal Election! (Even years are non-election years after the Jan 1 vote)
          this.runMunicipalElection();
          this.activeCampaignOptions = {};
          this.campaignMonthsActive = {};
          this.paidThisMonth = {};
          this.bmActiveCampaignOptions = {};
          this.bmCampaignMonthsActive = {};
          this.bmPaidThisMonth = {};
          this.policeActiveCampaignOptions = {};
          this.policeCampaignMonthsActive = {};
          this.policePaidThisMonth = {};
        } else {
          // Odd Year Jan 1 -> Start of 12-Month Election Year!
          this.campaignMonthsActive = {};
          this.paidThisMonth = {};
          this.bmCampaignMonthsActive = {};
          this.bmPaidThisMonth = {};
          this.policeCampaignMonthsActive = {};
          this.policePaidThisMonth = {};
          if (this.playerRole === 'mayor') {
            this.billActiveCampaignOptionsForNewMonth();
            if (this.playerRunningForMayor) {
              this.billActiveBusinessCampaignOptionsForNewMonth();
            }
            this.speed = 0;
            this.pendingOddYearAdvisorPrompt = true;
          } else if (this.playerRole === 'police') {
            this.selectAICampaignOptions();
            if (this.playerRunningForMayor) {
              this.billActivePoliceCampaignOptionsForNewMonth();
              this.speed = 0;
              this.pendingOddYearPolicePrompt = true;
            }
          } else {
            this.selectAICampaignOptions();
            if (this.playerRunningForMayor) {
              this.billActiveBusinessCampaignOptionsForNewMonth();
              this.speed = 0;
              this.pendingOddYearBMTabletPrompt = true;
            }
          }
        }
        // Silently compress Journalist stacked base percentage modifiers annually (max 0.91x - 1.09x, quantized to 0/±0.03/±0.06/±0.09)
        this.applyAnnualJournalistStoryImpactDecay();
      } else if (this.year % 2 === 1) {
        // Months 2..12 of Odd (Election) Years -> Bill active campaign options for the new month
        this.paidThisMonth = {};
        this.bmPaidThisMonth = {};
        this.policePaidThisMonth = {};
        if (this.playerRole === 'police') {
          this.selectAICampaignOptions();
          if (this.playerRunningForMayor) {
            this.billActivePoliceCampaignOptionsForNewMonth();
          }
        } else if (this.playerRole !== 'mayor') {
          this.selectAICampaignOptions();
          if (this.playerRunningForMayor) {
            this.billActiveBusinessCampaignOptionsForNewMonth();
          }
        } else {
          this.billActiveCampaignOptionsForNewMonth();
          if (this.playerRunningForMayor) {
            this.billActiveBusinessCampaignOptionsForNewMonth();
          }
        }
      } else {
        // Months 2..12 of Even (Non-Election) Years -> No campaign spending
        this.paidThisMonth = {};
        this.bmPaidThisMonth = {};
        this.policePaidThisMonth = {};
      }

      // Bill active monthly Business Influence, Mayor Community & Police Chief Influence options
      this.billBusinessInfluenceForNewMonth();
      this.billMayorCommunityForNewMonth();
      this.billPoliceInfluenceForNewMonth();
      this.billJournalistForNewMonth();

      this.stats.historyPop.push(this.population);
      this.stats.historyFunds.push(this.money);
      this.stats.historyMorale.push(this.stats.avgMorale);
      if (this.stats.historyPop.length > 36) {
        this.stats.historyPop.shift();
        this.stats.historyFunds.shift();
        this.stats.historyMorale.shift();
      }
    } else {
      this.money += Math.round(this.stats.netTrend * 0.12);
    }

    let anyLevelUp = false;
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (!t.building || t.building.category !== 'zones') continue;
        const b = t.building;

        // Daily Building Degradation Checks (simulated across each elapsed in-game day):
        // - Power loss: 3% chance to drop back a level per in-game day
        // - Water loss: after 3 days without water, 50% chance to lose a level every 3 days
        let degradedThisTick = false;
        for (let d = 0; d < daysInStep; d++) {
          if (b.level <= 0) break;

          if (!t.powered) {
            b.noPowerDays = (b.noPowerDays || 0) + 1;
            if (Math.random() < 0.03) {
              if (this.degradeZoneTile(x, y, t, 'power loss')) {
                degradedThisTick = true;
              }
            }
          } else {
            b.noPowerDays = 0;
          }

          if (b.level <= 0) break;

          if (!t.watered) {
            b.noWaterDays = (b.noWaterDays || 0) + 1;
            if (b.noWaterDays >= 3 && (b.noWaterDays % 3 === 0)) {
              if (Math.random() < 0.50) {
                if (this.degradeZoneTile(x, y, t, 'water loss (3+ days)')) {
                  degradedThisTick = true;
                }
              }
            }
          } else {
            b.noWaterDays = 0;
          }
        }

        if (degradedThisTick || !t.powered || !t.watered || !t.roadAccess) continue;

        const subPct = (b.zoneType === 'comm' || b.zoneType === 'ind')
          ? (this.businessSubsidy || 0)
          : 0;
        const subSpeedMult = 1 + subPct / 40;

        if (b.level === 0) {
          b.construction = Math.max(0, b.construction - Math.round(35 * subSpeedMult));
          if (b.construction === 0) {
            b.level = 1;
            const l1 = CONFIG.ZONE_LEVELS[b.zoneType][1];
            b.maxPop = l1.maxPop;
            b.pop = Math.round(l1.maxPop * 0.45);
            anyLevelUp = true;
          }
          continue;
        }

        const demandVal = this.demand[b.zoneType] || 20;
        if (t.morale >= 45 && demandVal > -40) {
          const baseGrowth = Math.max(2, Math.round((t.morale / 15) + (demandVal / 25)));
          const growthRate = Math.round(baseGrowth * subSpeedMult);
          b.pop = Math.min(b.maxPop, b.pop + growthRate);
        } else if (t.morale < 30) {
          b.pop = Math.max(4, b.pop - 2);
        }

        if (b.level === 1 && b.pop >= b.maxPop && t.morale >= 62) {
          b.level = 2;
          const l2 = CONFIG.ZONE_LEVELS[b.zoneType][2];
          b.maxPop = l2.maxPop;
          b.pop = Math.round(b.pop * 1.25);
          anyLevelUp = true;
        } else if (b.level === 2 && b.pop >= b.maxPop && t.morale >= 76) {
          b.level = 3;
          const l3 = CONFIG.ZONE_LEVELS[b.zoneType][3];
          b.maxPop = l3.maxPop;
          b.pop = Math.round(b.pop * 1.25);
          anyLevelUp = true;
        }
      }
    }

    if (this.playerRole === 'businessman') {
      this.stepAIMayor();
      this.stepAIPoliceChief();
      this.stepAIJournalist();
    } else if (this.playerRole === 'mayor') {
      this.stepAIBusinessman();
      this.stepAIPoliceChief();
      this.stepAIJournalist();
    } else if (this.playerRole === 'police') {
      this.stepAIMayor();
      this.stepAIBusinessman();
      this.stepPoliceChiefOperations();
      this.stepAIJournalist();
    } else if (this.playerRole === 'journalist') {
      // Wild Card Journalist watches & manipulates ALL THREE other active AI roles!
      this.stepAIMayor();
      this.stepAIBusinessman();
      this.stepAIPoliceChief();
      this.ensureJournalistActiveStories();
    }

    this.recalculateAll();
    this.checkTier4Rings();
    this.recalculateTotals();

    if (anyLevelUp && Math.random() < 0.25 && window.cyberAudio) {
      window.cyberAudio.playUpgrade();
    }

    if (this.tickCount % 15 === 0) {
      this.checkCityAlerts();
    }
  }

  checkCityAlerts() {
    let offlinePowerPlant = null;
    let offlineWaterPump = null;
    let unpoweredTile = null;
    let unwateredTile = null;
    let worstTrafficTile = null;
    let worstPollutionTile = null;
    let worstCrimeTile = null;
    let worstHealthTile = null;

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (t.pollution >= 42 && (!worstPollutionTile || t.pollution > worstPollutionTile.pollution)) {
          worstPollutionTile = t;
        }
        if (!t.building) continue;
        const b = t.building;
        if ((b.size || 1) > 1 && !b.isOrigin) continue;

        const util = this.getBuildingUtilityStatus(t);
        const def = CONFIG.TOOLS[b.id];

        if (def && def.powerGen && !t.watered && !offlinePowerPlant) {
          offlinePowerPlant = t;
        } else if (b.id === 'water_pump' && (!t.powered || !b.hasWaterSource) && !offlineWaterPump) {
          offlineWaterPump = t;
        } else if (util.needsPower && !util.hasPower && !unpoweredTile) {
          unpoweredTile = t;
        } else if (util.needsWater && !util.hasWater && !unwateredTile) {
          unwateredTile = t;
        }

        if (this.isRoadSurface(t) && t.traffic >= 60 && (!worstTrafficTile || t.traffic > worstTrafficTile.traffic)) {
          worstTrafficTile = t;
        }

        if (b.category === 'zones' && b.level > 0) {
          if (t.crime >= 38 && (!worstCrimeTile || t.crime > worstCrimeTile.crime)) {
            worstCrimeTile = t;
          }
          if (t.health < 55 && (!worstHealthTile || t.health < worstHealthTile.health)) {
            worstHealthTile = t;
          }
        }
      }
    }

    if (offlinePowerPlant) {
      const sq = this.formatSquare(offlinePowerPlant.x, offlinePowerPlant.y);
      const name = CONFIG.TOOLS[offlinePowerPlant.building.id]?.name || 'Power Plant';
      this.addAlert(`POWER PLANT OFFLINE at ${sq}: ${name} has no water supply! Connect Underground Water Pipes.`, 'danger', { x: offlinePowerPlant.x, y: offlinePowerPlant.y });
    } else if (this.stats.powerConsumed > this.stats.powerGenerated && this.stats.powerConsumed > 0) {
      const target = unpoweredTile || { x: 22, y: 24 };
      const sq = this.formatSquare(target.x, target.y);
      this.addAlert(`POWER SHORTAGE near ${sq}! Demand (${this.stats.powerConsumed} MW) exceeds supply (${this.stats.powerGenerated} MW).`, 'danger', { x: target.x, y: target.y });
    } else if (offlineWaterPump) {
      const sq = this.formatSquare(offlineWaterPump.x, offlineWaterPump.y);
      const why = !offlineWaterPump.building.hasWaterSource ? 'no river/lake in 6-tile range' : 'unpowered';
      this.addAlert(`WATER PUMP OFFLINE at ${sq} (${why})!`, 'warn', { x: offlineWaterPump.x, y: offlineWaterPump.y });
    } else if (unpoweredTile) {
      const sq = this.formatSquare(unpoweredTile.x, unpoweredTile.y);
      const name = CONFIG.TOOLS[unpoweredTile.building.id]?.name || 'Building';
      this.addAlert(`No electricity at ${sq} (${name})! Connect power lines to prevent degradation.`, 'warn', { x: unpoweredTile.x, y: unpoweredTile.y });
    } else if (unwateredTile) {
      const sq = this.formatSquare(unwateredTile.x, unwateredTile.y);
      const name = CONFIG.TOOLS[unwateredTile.building.id]?.name || 'Building';
      this.addAlert(`No water supply at ${sq} (${name})! Connect Underground Water Pipes from a Water Pump.`, 'warn', { x: unwateredTile.x, y: unwateredTile.y });
    } else if (worstTrafficTile) {
      const sq = this.formatSquare(worstTrafficTile.x, worstTrafficTile.y);
      this.addAlert(`Heavy traffic (${worstTrafficTile.traffic}%) at ${sq}! Upgrade roads or place a Bus/Railway Station.`, 'warn', { x: worstTrafficTile.x, y: worstTrafficTile.y });
    } else if (worstPollutionTile) {
      const sq = this.formatSquare(worstPollutionTile.x, worstPollutionTile.y);
      this.addAlert(`High air pollution (${worstPollutionTile.pollution}%) at ${sq}! Deploy an Air Scrubber or City Park.`, 'warn', { x: worstPollutionTile.x, y: worstPollutionTile.y });
    } else if (worstCrimeTile) {
      const sq = this.formatSquare(worstCrimeTile.x, worstCrimeTile.y);
      this.addAlert(`Crime spike (${worstCrimeTile.crime}%) at ${sq}! Place a Police Station nearby.`, 'warn', { x: worstCrimeTile.x, y: worstCrimeTile.y });
    } else if (worstHealthTile && this.population > 300) {
      const sq = this.formatSquare(worstHealthTile.x, worstHealthTile.y);
      this.addAlert(`Low healthcare (${worstHealthTile.health}%) at ${sq}! Place a General Hospital or Water Station.`, 'info', { x: worstHealthTile.x, y: worstHealthTile.y });
    }
  }

  addAlert(text, type = 'info', coords = null) {
    if (this.alerts.length > 0 && this.alerts[0].text === text) return;
    const dateStr = `${this.year}.${String(this.month).padStart(2, '0')}`;
    this.alerts.unshift({
      text,
      type,
      date: dateStr,
      coords: coords ? { x: coords.x, y: coords.y, label: this.formatSquare(coords.x, coords.y) } : null,
      id: Date.now() + Math.random()
    });
    if (this.alerts.length > 18) this.alerts.pop();
    if (type === 'danger' && window.cyberAudio) {
      window.cyberAudio.playAlert();
    }
  }

  // ==================== ELECTION DETAILS, HAPPINESS BREAKDOWN & CAMPAIGN SPENDING ====================
  // Note: Monthly modifiers (.01% to .06%) are internal and never displayed to the player in the UI.
  getCampaignOptions() {
    return [
      // Moral Options
      {
        id: 'city_hall_tours',
        name: 'City Hall Tours',
        category: 'moral',
        cost: 500,
        monthlyMod: 0.01
      },
      {
        id: 'police_union_donation',
        name: 'Police Union Donation',
        category: 'moral',
        cost: 1200,
        monthlyMod: 0.02
      },
      {
        id: 'business_outreach',
        name: 'Business Outreach',
        category: 'moral',
        cost: 2500,
        monthlyMod: 0.03
      },
      {
        id: 'positive_campaign_ads',
        name: 'Positive Campaign Ads',
        category: 'moral',
        cost: 4000,
        monthlyMod: 0.04
      },
      // Corrupt Options
      {
        id: 'bribe_police_chief',
        name: 'Bribe Police Chief',
        category: 'corrupt',
        cost: 1200,
        monthlyMod: 0.04
      },
      {
        id: 'bribe_business_leaders',
        name: 'Bribe Business Leaders',
        category: 'corrupt',
        cost: 2500,
        monthlyMod: 0.05
      },
      {
        id: 'release_fake_news',
        name: 'Release Fake News',
        category: 'corrupt',
        cost: 4000,
        monthlyMod: 0.06
      }
    ];
  }

  resetCampaignState() {
    this.speed = 1;
    this.mayorStanding = null;
    this.hasPlayedBusinessmanBefore = false;
    this.hasPlayedPoliceBefore = false;
    this.hasPlayedJournalistBefore = false;
    this.previousPlayerBusinessState = null;
    this.activeCampaignOptions = {};
    this.paidThisMonth = {};
    this.campaignMonthsActive = {};
    this.totalCampaignSpent = 0;
    this.playerRunningForMayor = false;
    this.bmActiveCampaignOptions = {};
    this.bmPaidThisMonth = {};
    this.bmCampaignMonthsActive = {};
    this.bmTotalCampaignSpent = 0;
    this.pendingOddYearAdvisorPrompt = false;
    this.pendingOddYearBMTabletPrompt = false;
    this.pendingElectionResult = null;
    this.termTaxPenaltySum = 0;
    this.termTaxPenaltyMonths = 0;
    this.bmInfluence = this.createDefaultBMInfluence();
    this.mayorCommunity = this.createDefaultMayorCommunity();
    this.mayorResignAtEndOfTerm = false;
  }

  // Business Man Challenger Campaign Options:
  // Same as Mayor minus City Hall Tours, with Release Fake News renamed to "Bribe Journalist".
  // Costs are 4x Mayor cost and election impact is 5x Mayor impact (tunable in CONFIG.BUSINESS_CAMPAIGN).
  getBusinessCampaignOptions() {
    const costMult = CONFIG.BUSINESS_CAMPAIGN?.costMultiplier ?? 4;
    const impactMult = CONFIG.BUSINESS_CAMPAIGN?.impactMultiplier ?? 5;
    return this.getCampaignOptions()
      .filter(opt => opt.id !== 'city_hall_tours')
      .map(opt => {
        if (opt.id === 'release_fake_news') {
          return {
            id: 'bribe_journalist',
            name: 'Bribe Journalist',
            category: 'corrupt',
            cost: Math.round(opt.cost * costMult),
            monthlyMod: Number((opt.monthlyMod * impactMult).toFixed(4))
          };
        }
        return {
          id: opt.id,
          name: opt.name,
          category: opt.category,
          cost: Math.round(opt.cost * costMult),
          monthlyMod: Number((opt.monthlyMod * impactMult).toFixed(4))
        };
      });
  }

  getActiveBusinessCampaignCategory() {
    for (const opt of this.getBusinessCampaignOptions()) {
      if (this.bmActiveCampaignOptions?.[opt.id]) {
        return opt.category; // 'moral' or 'corrupt'
      }
    }
    return null;
  }

  clearBusinessCampaignOptions(refundCurrentMonth = true) {
    if (!this.bmActiveCampaignOptions) this.bmActiveCampaignOptions = {};
    if (!this.bmPaidThisMonth) this.bmPaidThisMonth = {};
    if (refundCurrentMonth) {
      for (const opt of this.getBusinessCampaignOptions()) {
        if (this.bmPaidThisMonth[opt.id]) {
          this.businessMoney += opt.cost;
          this.bmTotalCampaignSpent = Math.max(0, (this.bmTotalCampaignSpent || 0) - opt.cost);
        }
      }
    }
    this.bmActiveCampaignOptions = {};
    this.bmPaidThisMonth = {};
    this.bmCampaignMonthsActive = {};
  }

  setPlayerRunningForMayor(isRunning) {
    const nextVal = Boolean(isRunning);
    if (!nextVal && this.playerRunningForMayor) {
      this.clearBusinessCampaignOptions(true);
    }
    this.playerRunningForMayor = nextVal;
  }

  toggleBusinessCampaignOption(optionId, checked) {
    if (!this.playerRunningForMayor) {
      return { ok: false, reason: 'You must declare your candidacy for Mayor first.' };
    }
    if (this.year % 2 === 0) {
      return { ok: false, reason: 'Not an election year.' };
    }
    const options = this.getBusinessCampaignOptions();
    const opt = options.find(o => o.id === optionId);
    if (!opt) return { ok: false, reason: 'Unknown campaign option.' };

    if (!this.bmActiveCampaignOptions) this.bmActiveCampaignOptions = {};
    if (!this.bmPaidThisMonth) this.bmPaidThisMonth = {};
    if (!this.bmCampaignMonthsActive) this.bmCampaignMonthsActive = {};

    const activeCat = this.getActiveBusinessCampaignCategory();

    if (checked) {
      if (activeCat && activeCat !== opt.category) {
        return {
          ok: false,
          reason: `Cannot select ${opt.category === 'moral' ? 'Moral' : 'Corrupt'} options while ${activeCat === 'moral' ? 'Moral' : 'Corrupt'} options are selected!`
        };
      }
      if (!this.bmPaidThisMonth[optionId]) {
        if (this.businessMoney < opt.cost) {
          return {
            ok: false,
            reason: `Insufficient Personal Funds! ($${opt.cost.toLocaleString()} required for this month; Cash On Hand is $${this.businessMoney.toLocaleString()})`
          };
        }
        this.businessMoney -= opt.cost;
        this.bmPaidThisMonth[optionId] = true;
        this.bmTotalCampaignSpent = (this.bmTotalCampaignSpent || 0) + opt.cost;
      }
      this.bmActiveCampaignOptions[optionId] = true;
      return { ok: true, checked: true };
    } else {
      this.bmActiveCampaignOptions[optionId] = false;
      if (this.bmPaidThisMonth[optionId]) {
        this.businessMoney += opt.cost;
        this.bmPaidThisMonth[optionId] = false;
        this.bmTotalCampaignSpent = Math.max(0, (this.bmTotalCampaignSpent || 0) - opt.cost);
      }
      return { ok: true, checked: false };
    }
  }

  billActiveBusinessCampaignOptionsForNewMonth() {
    if (!this.playerRunningForMayor) return;
    if (!this.bmActiveCampaignOptions) this.bmActiveCampaignOptions = {};
    if (!this.bmPaidThisMonth) this.bmPaidThisMonth = {};

    for (const opt of this.getBusinessCampaignOptions()) {
      if (this.bmActiveCampaignOptions[opt.id]) {
        if (this.businessMoney >= opt.cost) {
          this.businessMoney -= opt.cost;
          this.bmPaidThisMonth[opt.id] = true;
          this.bmTotalCampaignSpent = (this.bmTotalCampaignSpent || 0) + opt.cost;
        } else {
          this.bmActiveCampaignOptions[opt.id] = false;
          this.bmPaidThisMonth[opt.id] = false;
          if (this.playerRole === 'businessman') {
            this.addAlert(
              `Challenger campaign option "${opt.name}" ($${opt.cost.toLocaleString()}/mo) was turned off due to insufficient personal cash.`,
              'warn'
            );
          }
        }
      }
    }
  }

  // ==================== BUSINESS MAN POLITICAL INFLUENCE SYSTEM ====================
  donateFundsToCity(amount) {
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    if (amt <= 0) return { ok: false, reason: 'Invalid donation amount.' };
    if (this.businessMoney < amt) {
      return { ok: false, reason: `Insufficient personal cash ($${amt.toLocaleString()} required).` };
    }
    if (!this.bmInfluence) this.bmInfluence = this.createDefaultBMInfluence();

    this.businessMoney -= amt;
    this.money += amt;
    this.bmInfluence.cityDonationsTotal = (this.bmInfluence.cityDonationsTotal || 0) + amt;
    this.bmInfluence.totalInfluenceSpent = (this.bmInfluence.totalInfluenceSpent || 0) + amt;
    // Every $25K donated adds +10 goodwill (capped at 100)
    const goodwillGain = Math.min(40, Math.max(4, Math.round((amt / 25000) * 10)));
    this.bmInfluence.supportGoodwill = Math.min(100, (this.bmInfluence.supportGoodwill || 0) + goodwillGain);

    this.updateAIMayorSubsidies();
    this.recalculateTotals();
    this.addAlert(
      `Executive ${this.businessmanName || 'Vance'} donated $${amt.toLocaleString()} directly to ${this.cityName}'s City Funds!`,
      'info'
    );
    return { ok: true, donated: amt };
  }

  getBusinessInfluenceToggleCost(key) {
    const cfg = CONFIG.BUSINESS_INFLUENCE || {};
    const map = {
      commissionPuffPieces: cfg.commissionPuffPieces?.cost ?? 12000,
      fundPolicePrecinct: cfg.fundPolicePrecinct?.cost ?? 15000,
      encourageDissent: cfg.encourageDissent?.cost ?? 15000,
      leakScandal: cfg.leakCityHallScandal?.cost ?? 20000,
      policeSlowdown: cfg.orchestratePoliceSlowdown?.cost ?? 18000
    };
    return map[key] || 15000;
  }

  setBusinessInfluenceToggle(key, checked) {
    if (!this.bmInfluence) this.bmInfluence = this.createDefaultBMInfluence();
    const paidKeyMap = {
      commissionPuffPieces: 'commissionPuffPiecesPaid',
      fundPolicePrecinct: 'fundPolicePrecinctPaid',
      encourageDissent: 'encourageDissentPaid',
      leakScandal: 'leakScandalPaid',
      policeSlowdown: 'policeSlowdownPaid'
    };
    const paidKey = paidKeyMap[key];
    if (!paidKey) return { ok: false, reason: 'Unknown influence option.' };

    const cost = this.getBusinessInfluenceToggleCost(key);
    const isSupport = (key === 'commissionPuffPieces' || key === 'fundPolicePrecinct');

    if (checked) {
      if (!this.bmInfluence[paidKey]) {
        if (this.businessMoney < cost) {
          return {
            ok: false,
            reason: `Insufficient Personal Funds! ($${cost.toLocaleString()}/mo required; Cash On Hand is $${this.businessMoney.toLocaleString()})`
          };
        }
        this.businessMoney -= cost;
        this.bmInfluence[paidKey] = true;
        this.bmInfluence.totalInfluenceSpent = (this.bmInfluence.totalInfluenceSpent || 0) + cost;
        if (isSupport) {
          this.bmInfluence.supportGoodwill = Math.min(100, (this.bmInfluence.supportGoodwill || 0) + 12);
        }
      }
      this.bmInfluence[key] = true;
    } else {
      this.bmInfluence[key] = false;
      if (this.bmInfluence[paidKey]) {
        // Refund current month if turned off in the same month
        this.businessMoney += cost;
        this.bmInfluence[paidKey] = false;
        this.bmInfluence.totalInfluenceSpent = Math.max(0, (this.bmInfluence.totalInfluenceSpent || 0) - cost);
      }
    }

    this.recalculateOverlays();
    this.updateAIMayorSubsidies();
    this.recalculateTotals();
    return { ok: true, checked };
  }

  // Election-Year Monthly Funding Sliders:
  // - side === 'support': Donate to Campaign ($100 to $1,000,000/mo, $12M = +5% vote)
  // - side === 'oppose': Fund Opposition ($100 to Infinity/mo, $12M = -5% vote)
  setBusinessCampaignFunding(side, enabled, monthlyAmount) {
    if (!this.bmInfluence) this.bmInfluence = this.createDefaultBMInfluence();
    const isElectionYear = (this.year % 2 === 1);
    const cfg = CONFIG.BUSINESS_INFLUENCE || {};

    const isSupport = side === 'support';
    const enabledKey = isSupport ? 'donateCampaignEnabled' : 'fundOppositionEnabled';
    const monthlyKey = isSupport ? 'donateCampaignMonthly' : 'fundOppositionMonthly';
    const paidKey = isSupport ? 'donateCampaignPaidThisMonth' : 'fundOppositionPaidThisMonth';

    let cleanAmt = Math.max(cfg.donateCampaignMin ?? 100, Math.round(Number(monthlyAmount) || 100));
    if (isSupport) {
      cleanAmt = Math.min(cfg.donateCampaignMax ?? 1000000, cleanAmt);
    }
    this.bmInfluence[monthlyKey] = cleanAmt;

    if (!isElectionYear) {
      this.bmInfluence[enabledKey] = false;
      return { ok: false, reason: 'Campaign funding is only active during election years (odd years).' };
    }

    const alreadyPaid = Math.max(0, Math.round(this.bmInfluence[paidKey] || 0));

    if (enabled) {
      const delta = cleanAmt - alreadyPaid;
      if (delta > 0) {
        if (this.businessMoney < delta) {
          return {
            ok: false,
            reason: `Insufficient Personal Funds! ($${delta.toLocaleString()} additional needed this month; Cash On Hand is $${this.businessMoney.toLocaleString()})`
          };
        }
        this.businessMoney -= delta;
        this.bmInfluence[paidKey] = cleanAmt;
        this.bmInfluence.totalInfluenceSpent = (this.bmInfluence.totalInfluenceSpent || 0) + delta;
        if (isSupport) {
          this.bmInfluence.supportGoodwill = Math.min(100, (this.bmInfluence.supportGoodwill || 0) + Math.min(25, Math.max(3, Math.round(cleanAmt / 40000))));
        }
      } else if (delta < 0) {
        // Lowered monthly slider in same month -> refund the difference
        const refund = -delta;
        this.businessMoney += refund;
        this.bmInfluence[paidKey] = cleanAmt;
        this.bmInfluence.totalInfluenceSpent = Math.max(0, (this.bmInfluence.totalInfluenceSpent || 0) - refund);
      }
      this.bmInfluence[enabledKey] = true;
    } else {
      this.bmInfluence[enabledKey] = false;
      if (alreadyPaid > 0) {
        this.businessMoney += alreadyPaid;
        this.bmInfluence[paidKey] = 0;
        this.bmInfluence.totalInfluenceSpent = Math.max(0, (this.bmInfluence.totalInfluenceSpent || 0) - alreadyPaid);
      }
    }

    this.updateAIMayorSubsidies();
    this.recalculateTotals();
    return { ok: true, enabled, amount: cleanAmt };
  }

  // Records the month that just finished into anti-cheese accumulators
  recordCompletedBusinessInfluenceMonth() {
    if (!this.bmInfluence) return;
    const inf = this.bmInfluence;
    if (this.year % 2 === 1) {
      if (inf.donateCampaignEnabled && (inf.donateCampaignPaidThisMonth || 0) > 0) {
        inf.donateCampaignPaidSum = (inf.donateCampaignPaidSum || 0) + inf.donateCampaignPaidThisMonth;
      }
      if (inf.fundOppositionEnabled && (inf.fundOppositionPaidThisMonth || 0) > 0) {
        inf.fundOppositionPaidSum = (inf.fundOppositionPaidSum || 0) + inf.fundOppositionPaidThisMonth;
      }
    }
    if (inf.commissionPuffPieces && inf.commissionPuffPiecesPaid) {
      inf.puffPiecesMonths = Math.min(24, (inf.puffPiecesMonths || 0) + 1);
    }
    if (inf.encourageDissent && inf.encourageDissentPaid) {
      inf.encourageDissentMonths = Math.min(24, (inf.encourageDissentMonths || 0) + 1);
    }
    if (inf.leakScandal && inf.leakScandalPaid) {
      inf.leakScandalMonths = Math.min(24, (inf.leakScandalMonths || 0) + 1);
    }
  }

  // Bills active Business Man Influence toggles & election-year campaign sliders at the start of each new month
  billBusinessInfluenceForNewMonth() {
    if (!this.bmInfluence) this.bmInfluence = this.createDefaultBMInfluence();
    const inf = this.bmInfluence;
    const isElectionYear = (this.year % 2 === 1);

    // Reset monthly paid flags
    inf.commissionPuffPiecesPaid = false;
    inf.fundPolicePrecinctPaid = false;
    inf.encourageDissentPaid = false;
    inf.leakScandalPaid = false;
    inf.policeSlowdownPaid = false;
    inf.donateCampaignPaidThisMonth = 0;
    inf.fundOppositionPaidThisMonth = 0;

    // 1. Bill ongoing monthly toggles
    const toggleKeys = [
      { key: 'commissionPuffPieces', paidKey: 'commissionPuffPiecesPaid', label: 'Commission Puff Pieces', support: true },
      { key: 'fundPolicePrecinct', paidKey: 'fundPolicePrecinctPaid', label: 'Fund Police Precinct Equipment', support: true },
      { key: 'encourageDissent', paidKey: 'encourageDissentPaid', label: 'Encourage Dissent', support: false },
      { key: 'leakScandal', paidKey: 'leakScandalPaid', label: 'Leak City Hall Scandal', support: false },
      { key: 'policeSlowdown', paidKey: 'policeSlowdownPaid', label: 'Orchestrate Police Slowdown', support: false }
    ];

    let anySupportPaid = false;
    for (const item of toggleKeys) {
      if (inf[item.key]) {
        const cost = this.getBusinessInfluenceToggleCost(item.key);
        if (this.businessMoney >= cost) {
          this.businessMoney -= cost;
          inf[item.paidKey] = true;
          inf.totalInfluenceSpent = (inf.totalInfluenceSpent || 0) + cost;
          if (item.support) {
            anySupportPaid = true;
            inf.supportGoodwill = Math.min(100, (inf.supportGoodwill || 0) + 6);
          }
        } else {
          inf[item.key] = false;
          if (this.playerRole === 'businessman') this.addAlert(`Influence option "${item.label}" ($${cost.toLocaleString()}/mo) turned off due to insufficient personal cash.`, 'warn');
        }
      }
    }

    // 2. Bill Election-Year Sliders (Donate to Campaign & Fund Opposition)
    if (isElectionYear) {
      if (inf.donateCampaignEnabled) {
        const amt = Math.max(100, Math.min(1000000, Math.round(inf.donateCampaignMonthly || 10000)));
        if (this.businessMoney >= amt) {
          this.businessMoney -= amt;
          inf.donateCampaignPaidThisMonth = amt;
          inf.totalInfluenceSpent = (inf.totalInfluenceSpent || 0) + amt;
          anySupportPaid = true;
          inf.supportGoodwill = Math.min(100, (inf.supportGoodwill || 0) + Math.min(20, Math.max(3, Math.round(amt / 50000))));
        } else {
          inf.donateCampaignEnabled = false;
          if (this.playerRole === 'businessman') this.addAlert(`Donate to Campaign ($${amt.toLocaleString()}/mo) turned off due to insufficient personal cash.`, 'warn');
        }
      }
      if (inf.fundOppositionEnabled) {
        const amt = Math.max(100, Math.round(inf.fundOppositionMonthly || 10000));
        if (this.businessMoney >= amt) {
          this.businessMoney -= amt;
          inf.fundOppositionPaidThisMonth = amt;
          inf.totalInfluenceSpent = (inf.totalInfluenceSpent || 0) + amt;
        } else {
          inf.fundOppositionEnabled = false;
          if (this.playerRole === 'businessman') this.addAlert(`Fund Opposition ($${amt.toLocaleString()}/mo) turned off due to insufficient personal cash.`, 'warn');
        }
      }
    } else {
      inf.donateCampaignEnabled = false;
      inf.fundOppositionEnabled = false;
    }

    // Gentle goodwill decay if no support actions are active this month
    if (!anySupportPaid && (inf.supportGoodwill || 0) > 0) {
      inf.supportGoodwill = Math.max(0, inf.supportGoodwill - 2);
    }

    // Decrement Corrupt Business Man Failure Income Loss timer & bill Police Protection Pact
    if ((inf.corruptFailureLossMonths || 0) > 0) inf.corruptFailureLossMonths--;
    if ((inf.policeGoodwill || 0) > 0) inf.policeGoodwill = Math.max(0, inf.policeGoodwill - 1);

    inf.policeProtectionPaid = false;
    if (inf.policeProtectionPact) {
      if (this.playerRole !== 'police' && this.aiPoliceAlignment !== 'corrupt') {
        inf.policeProtectionPact = false;
      } else {
        const corruptCount = this.businessStats?.corruptCount || 0;
        const pCfg = CONFIG.POLICE_INFLUENCE?.protectionPact || { baseMonthlyIncome: 2000, perCorruptBizIncome: 400 };
        const pCost = pCfg.baseMonthlyIncome + corruptCount * pCfg.perCorruptBizIncome;
        if ((this.businessMoney || 0) >= pCost) {
          this.businessMoney -= pCost;
          this.policeMoney = (this.policeMoney || 0) + pCost;
          inf.policeProtectionPaid = true;
          inf.totalInfluenceSpent = (inf.totalInfluenceSpent || 0) + pCost;
        } else {
          inf.policeProtectionPact = false;
          if (this.policeInfluence) this.policeInfluence.protectionPact = false;
          if (this.playerRole === 'businessman') this.addAlert(`Police Protection Pact ($${pCost.toLocaleString()}/mo) cancelled (insufficient cash).`, 'warn');
        }
      }
    }

    // Corrupt Business Man Sabotage Backfire Risk (12%/mo when running Leak Scandal or Police Slowdown):
    // Exposes corporate foul play -> -15% Business Income Loss (6 mo) + +20% Crime Surge!
    if ((inf.leakScandalPaid || inf.policeSlowdownPaid) && Math.random() < 0.12) {
      this.triggerBusinessmanCorruptFailureLoss(`Leaked corporate dirty-tricks trail tied back to ${this.businessmanName || 'Vance'}'s empire`);
      if (inf.policeSlowdownPaid) {
        this.triggerCorruptionCrimeSurge(`Exposed police slowdown bribes emboldened street gangs across Metrovale`);
      }
    }

    this.updateAIMayorSubsidies();
  }

  // ==================== MAYOR COMMUNITY & COMMERCE EXECUTIVE ACTIONS ====================
  getMayorCommunityToggleCost(key) {
    const cfg = CONFIG.MAYOR_COMMUNITY || {};
    const map = {
      enforceStandards: cfg.enforceStandards?.cost ?? 1200,
      weedOutCorruption: cfg.weedOutCorruption?.cost ?? 1500,
      permitFreeze: cfg.permitFreeze?.cost ?? 1800,
      antiBusinessFakeNews: cfg.antiBusinessFakeNews?.cost ?? 2200
    };
    return map[key] || 1500;
  }

  runMayorCityAudit() {
    if (!this.mayorCommunity) this.mayorCommunity = this.createDefaultMayorCommunity();
    const cfg = CONFIG.MAYOR_COMMUNITY?.cityAudit || { cost: 2500, clearMonths: 12 };
    if (this.money < cfg.cost) {
      return { ok: false, reason: `Insufficient City Funds ($${cfg.cost.toLocaleString()} required).` };
    }
    this.money -= cfg.cost;
    this.mayorCommunity.auditClearMonths = cfg.clearMonths ?? 12;
    this.mayorCommunity.totalCommunitySpent = (this.mayorCommunity.totalCommunitySpent || 0) + cfg.cost;

    // Recover a portion of any recent silent tax break
    let recovered = 0;
    if (this.bmInfluence && (this.bmInfluence.supportGoodwill || 0) > 0) {
      const bs = this.businessStats || {};
      const netInc = Math.max(0, (bs.monthlyIncome || 0) - (bs.monthlyLoanPayments || 0));
      recovered = Math.min(this.businessMoney, Math.round(netInc * 0.03 * 3));
      if (recovered > 0) {
        this.businessMoney -= recovered;
        this.money += recovered;
      }
      this.bmInfluence.supportGoodwill = 0;
    }

    this.recalculateTotals();
    this.addAlert(
      recovered > 0
        ? `CITY AUDIT COMPLETE: Recovered $${recovered.toLocaleString()} in underpaid Corporate Taxes and enforced full tax compliance for 12 months!`
        : `CITY AUDIT COMPLETE: Corporate tax compliance locked at full rate for 12 months.`,
      'info'
    );
    return { ok: true, recovered };
  }

  setMayorCommunityToggle(key, checked) {
    if (!this.mayorCommunity) this.mayorCommunity = this.createDefaultMayorCommunity();
    const mc = this.mayorCommunity;

    if (key === 'backroomDeal') {
      mc.backroomDeal = Boolean(checked);
      this.recalculateTotals();
      return { ok: true, checked: mc.backroomDeal };
    }

    const paidKeyMap = {
      enforceStandards: 'enforceStandardsPaid',
      weedOutCorruption: 'weedOutCorruptionPaid',
      permitFreeze: 'permitFreezePaid',
      antiBusinessFakeNews: 'antiBusinessFakeNewsPaid'
    };
    const paidKey = paidKeyMap[key];
    if (!paidKey) return { ok: false, reason: 'Unknown Mayor Community action.' };

    const cost = this.getMayorCommunityToggleCost(key);
    if (checked) {
      if (!mc[paidKey]) {
        if (this.money < cost) {
          return {
            ok: false,
            reason: `Insufficient City Funds! ($${cost.toLocaleString()}/mo required; Treasury has $${this.money.toLocaleString()})`
          };
        }
        this.money -= cost;
        mc[paidKey] = true;
        mc.totalCommunitySpent = (mc.totalCommunitySpent || 0) + cost;
      }
      mc[key] = true;
    } else {
      mc[key] = false;
      if (mc[paidKey]) {
        this.money += cost;
        mc[paidKey] = false;
        mc.totalCommunitySpent = Math.max(0, (mc.totalCommunitySpent || 0) - cost);
      }
    }

    this.recalculateOverlays();
    this.recalculateTotals();
    return { ok: true, checked };
  }

  billMayorCommunityForNewMonth() {
    if (!this.mayorCommunity) this.mayorCommunity = this.createDefaultMayorCommunity();
    const mc = this.mayorCommunity;
    if ((mc.auditClearMonths || 0) > 0) {
      mc.auditClearMonths = Math.max(0, mc.auditClearMonths - 1);
    }

    const items = [
      { key: 'enforceStandards', paidKey: 'enforceStandardsPaid', label: 'Enforce Environmental Standards' },
      { key: 'weedOutCorruption', paidKey: 'weedOutCorruptionPaid', label: 'Weed Out Corruption' },
      { key: 'permitFreeze', paidKey: 'permitFreezePaid', label: 'Permit Freeze / Red Tape' },
      { key: 'antiBusinessFakeNews', paidKey: 'antiBusinessFakeNewsPaid', label: 'Spread Anti-Business Fake News' }
    ];

    for (const it of items) {
      mc[it.paidKey] = false;
      if (mc[it.key]) {
        const cost = this.getMayorCommunityToggleCost(it.key);
        if (this.money >= cost) {
          this.money -= cost;
          mc[it.paidKey] = true;
          mc.totalCommunitySpent = (mc.totalCommunitySpent || 0) + cost;
        } else {
          mc[it.key] = false;
          if (this.playerRole === 'mayor') {
            this.addAlert(`Mayor directive "${it.label}" ($${cost.toLocaleString()}/mo) turned off due to insufficient City Funds.`, 'warn');
          }
        }
      }
    }
  }

  // Weed Out Corruption: 3% monthly chance per corrupt business of detection.
  // Fine = 8x baseIncome (e.g. $8,000 on L1 shop, $72,000 on L4 tower) — hurts noticeably without making Corrupt net less profitable than Good.
  // Fine is deducted from Business Man's cash and does NOT become City Funds.
  processWeedOutCorruptionChecks() {
    const mc = this.mayorCommunity;
    if (!mc || !mc.weedOutCorruption || !mc.weedOutCorruptionPaid) return;

    const cfg = CONFIG.MAYOR_COMMUNITY?.weedOutCorruption || { detectChance: 0.03, fineBaseMult: 8 };
    const chance = cfg.detectChance ?? 0.03;
    const fineMult = cfg.fineBaseMult ?? 8;

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        const b = t?.building;
        if (!b || !b.ownedByPlayer || b.businessEthics !== 'corrupt') continue;
        if (Math.random() < chance) {
          const info = this.getBusinessPropertyInfo(t);
          const baseInc = info?.baseGoodIncome || 1000;
          const fine = Math.round(baseInc * fineMult);
          this.businessMoney -= fine; // Does NOT go to this.money (City Funds)
          mc.corruptFinesIssued = (mc.corruptFinesIssued || 0) + 1;
          mc.totalFinesLevied = (mc.totalFinesLevied || 0) + fine;
          this.addAlert(
            `CORRUPTION BUST at ${this.formatSquare(x, y)}! Investigators caught corrupt practices and fined Executive ${this.businessmanName || 'Vance'} $${fine.toLocaleString()}!`,
            this.playerRole === 'mayor' ? 'combo' : 'danger',
            { x, y }
          );
        }
      }
    }
  }

  // AI Mayor autonomously uses Commerce counter-actions when playing as Business Man
  stepAIMayorCommunityCounterActions(mayorIsGood, underSabotage) {
    if (this.playerRole === 'mayor') return;
    if (!this.mayorCommunity) this.mayorCommunity = this.createDefaultMayorCommunity();
    const bs = this.businessStats || {};
    const hasCorruptBiz = (bs.corruptCount || 0) > 0;

    if (mayorIsGood) {
      // Good AI Mayor uses Moral oversight against Corrupt businesses if treasury is healthy
      this.setMayorCommunityToggle('enforceStandards', hasCorruptBiz && this.money >= 5000);
      this.setMayorCommunityToggle('weedOutCorruption', hasCorruptBiz && this.money >= 6500);
      this.setMayorCommunityToggle('permitFreeze', false);
      this.setMayorCommunityToggle('antiBusinessFakeNews', false);
      this.setMayorCommunityToggle('backroomDeal', false);
    } else {
      // Corrupt AI Mayor retaliates with Red Tape / Anti-Business Fake News if player is sabotaging or opposing
      this.setMayorCommunityToggle('enforceStandards', false);
      this.setMayorCommunityToggle('weedOutCorruption', false);
      this.setMayorCommunityToggle('antiBusinessFakeNews', underSabotage && this.money >= 6000);
      this.setMayorCommunityToggle('permitFreeze', underSabotage && this.playerRunningForMayor && this.money >= 7500);
    }
  }

  // Dynamic News Feed for the Mayor's Desk Holo-Console & Business Man's Living Room TV:
  // - Pro-Mayor propaganda appears ONLY when the Mayor (player or AI) is actively paying for "Release Fake News"
  // - Anti-Mayor hit pieces appear ONLY when the Business Man is actively paying for "Bribe Journalist"
  getCityNewsFeed() {
    const isElectionYear = (this.year % 2 === 1);
    const proMayorFakeActive = Boolean(
      isElectionYear &&
      this.activeCampaignOptions?.release_fake_news &&
      this.paidThisMonth?.release_fake_news
    );
    const inf = this.bmInfluence || {};
    const puffPiecesActive = Boolean(inf.commissionPuffPieces && inf.commissionPuffPiecesPaid);
    const scandalLeakActive = Boolean(inf.leakScandal && inf.leakScandalPaid);
    const antiBusinessFakeActive = Boolean(
      this.mayorCommunity?.antiBusinessFakeNews &&
      this.mayorCommunity?.antiBusinessFakeNewsPaid
    );
    const antiMayorFakeActive = Boolean(
      (isElectionYear &&
        this.playerRunningForMayor &&
        this.bmActiveCampaignOptions?.bribe_journalist &&
        this.bmPaidThisMonth?.bribe_journalist) ||
      scandalLeakActive
    );

    const mayor = this.mayorName || 'Charles';
    const bm = this.businessmanName || 'Vance';
    const city = this.cityName || 'METROVALE';
    const popStr = (this.population || 0).toLocaleString();
    const morale = this.stats.avgMorale ?? this.stats.morale ?? 85;
    const poll = this.stats.avgPollution ?? 0;
    const crime = this.stats.avgCrime ?? 0;
    const traffic = this.stats.avgTraffic ?? 0;
    const tax = this.taxRate ?? 9;

    const headlines = [];

    if (this.policeInfluence?.lastHeadline) {
      headlines.push(this.policeInfluence.lastHeadline);
    }

    if (puffPiecesActive) {
      headlines.push({
        type: 'pro_mayor',
        tag: 'COMMISSIONED FEATURE (PRO-MAYOR)',
        title: `METRO PROFILE: Mayor ${mayor}'s Parks & Infrastructure Earn Praise Across ${city}`,
        body: `Sponsored lifestyle columns spotlight Mayor ${mayor}'s stewardship of ${city}'s ${popStr} residents and highlight strong business optimism.`
      });
    }

    if (proMayorFakeActive) {
      headlines.push({
        type: 'pro_mayor',
        tag: 'SPONSORED PRO-MAYOR REPORT',
        title: `EXCLUSIVE: Mayor ${mayor} Hailed as Visionary Behind ${city}'s Boom (${popStr} Citizens!)`,
        body: `City Hall insiders credit Mayor ${mayor}'s leadership for keeping public morale at ${morale}% and steering ${city} toward unprecedented prosperity. Critics are dismissed as out-of-touch.`
      });
      headlines.push({
        type: 'pro_mayor',
        tag: 'BREAKING PRO-MAYOR SPIN',
        title: `POLL WATCH: Voters Rally Behind Mayor ${mayor} Ahead of Next Election`,
        body: `Favorable commentators praise the ${tax}% municipal tax plan and recent infrastructure rollouts as proof that ${city} cannot afford a change in City Hall leadership.`
      });
    }

    if (antiMayorFakeActive) {
      const topIssue = poll >= 20
        ? `${poll}% air pollution levels`
        : (traffic >= 35 ? `${traffic}% street congestion` : (crime >= 18 ? `${crime}% neighborhood crime` : `${tax}% municipal taxes`));
      headlines.push({
        type: 'anti_mayor',
        tag: 'INVESTIGATIVE EXPOSÉ (ANTI-MAYOR)',
        title: `SCANDAL AT CITY HALL: Mayor ${mayor} Under Fire Over ${topIssue}!`,
        body: `Hard-hitting columns slam Mayor ${mayor}'s administration for neglecting everyday citizens in ${city}, while business leader ${bm} gains traction as a bold alternative for Mayor.`
      });
      headlines.push({
        type: 'anti_mayor',
        tag: 'BREAKING ANTI-MAYOR PRESS',
        title: `OPINION: Is ${mayor}'s Administration Running Out of Steam in ${city}?`,
        body: `Anonymous sources question City Hall's budget priorities and urge voters to back fresh leadership on Jan 1 before ${city}'s growth stalls.`
      });
    }

    if (antiBusinessFakeActive) {
      headlines.push({
        type: 'anti_mayor',
        tag: 'CITY HALL BOYCOTT REPORT (ANTI-BUSINESS)',
        title: `CONSUMER ALERT: Shoppers Urged to Boycott Executive ${bm}'s Businesses Across ${city}!`,
        body: `Sensationalized reports question product quality at ${bm}'s commercial and industrial holdings, driving down customer foot traffic by 20%.`
      });
    }

    // Neutral live city headlines (always shown below breaking stories, or as main feed when no fake news is active)
    headlines.push({
      type: 'neutral',
      tag: `${city} DAILY BRIEF`,
      title: `City Census Update: ${city} Reaches ${popStr} Residents (${morale}% Approval)`,
      body: `Income Tax stands at ${tax}%, Corporate Tax at ${this.corpTaxRate ?? 5}%, and Business Subsidies at ${this.businessSubsidy || 0}%.`
    });
    headlines.push({
      type: 'neutral',
      tag: 'METRO TELEMETRY',
      title: `Power Grid Generating ${this.stats.powerGenerated || 0} MW • Water Coverage at ${this.stats.waterCoverage ?? 100}%`,
      body: `Citywide air pollution is averaging ${poll}% with an average crime index of ${crime}% across developed districts.`
    });

    return {
      isBreaking: proMayorFakeActive || antiMayorFakeActive || puffPiecesActive || antiBusinessFakeActive,
      proMayorFakeActive: proMayorFakeActive || puffPiecesActive,
      antiMayorFakeActive,
      headlines
    };
  }

  getActiveCampaignCategory() {
    const opts = this.getCampaignOptions();
    for (const opt of opts) {
      if (this.activeCampaignOptions?.[opt.id]) {
        return opt.category; // 'moral' or 'corrupt'
      }
    }
    return null;
  }

  // Toggle a campaign checkbox in the Advisor Menu:
  // - Moral and Corrupt options are mutually exclusive (picking any Moral locks out Corrupt and vice versa)
  // - Turning ON immediately deducts the monthly cost for the current month
  // - Turning OFF in the same month returns (refunds) the monthly cost and forfeits that month's gain
  toggleCampaignOption(optionId, checked) {
    if (this.year % 2 === 0) {
      return { ok: false, reason: 'Not an election year.' };
    }
    const options = this.getCampaignOptions();
    const opt = options.find(o => o.id === optionId);
    if (!opt) return { ok: false, reason: 'Unknown campaign option.' };

    if (!this.activeCampaignOptions) this.activeCampaignOptions = {};
    if (!this.paidThisMonth) this.paidThisMonth = {};
    if (!this.campaignMonthsActive) this.campaignMonthsActive = {};

    const activeCat = this.getActiveCampaignCategory();

    if (checked) {
      if (activeCat && activeCat !== opt.category) {
        return {
          ok: false,
          reason: `Cannot select ${opt.category === 'moral' ? 'Moral' : 'Corrupt'} options while ${activeCat === 'moral' ? 'Moral' : 'Corrupt'} options are selected!`
        };
      }
      if (!this.paidThisMonth[optionId]) {
        if (this.money < opt.cost) {
          return {
            ok: false,
            reason: `Insufficient City Funds! ($${opt.cost.toLocaleString()} required for this month; Treasury has $${this.money.toLocaleString()})`
          };
        }
        this.money -= opt.cost;
        this.paidThisMonth[optionId] = true;
        this.totalCampaignSpent = (this.totalCampaignSpent || 0) + opt.cost;
      }
      this.activeCampaignOptions[optionId] = true;
      this.mayorStanding = opt.category;
      return { ok: true, checked: true, standing: this.mayorStanding };
    } else {
      this.activeCampaignOptions[optionId] = false;
      if (this.paidThisMonth[optionId]) {
        // Return cost for the current month when turned off
        this.money += opt.cost;
        this.paidThisMonth[optionId] = false;
        this.totalCampaignSpent = Math.max(0, (this.totalCampaignSpent || 0) - opt.cost);
      }
      const remainingCat = this.getActiveCampaignCategory();
      if (remainingCat) {
        this.mayorStanding = remainingCat;
      }
      return { ok: true, checked: false, standing: this.mayorStanding };
    }
  }

  // Deducts the monthly cost from City Funds for all currently selected campaign options at the start of a new month
  billActiveCampaignOptionsForNewMonth() {
    if (!this.activeCampaignOptions) this.activeCampaignOptions = {};
    if (!this.paidThisMonth) this.paidThisMonth = {};

    for (const opt of this.getCampaignOptions()) {
      if (this.activeCampaignOptions[opt.id]) {
        if (this.money >= opt.cost) {
          this.money -= opt.cost;
          this.paidThisMonth[opt.id] = true;
          this.totalCampaignSpent = (this.totalCampaignSpent || 0) + opt.cost;
        } else {
          // Cannot afford this month -> automatically uncheck so treasury doesn't go negative
          this.activeCampaignOptions[opt.id] = false;
          this.paidThisMonth[opt.id] = false;
          if (this.playerRole === 'mayor') {
            this.addAlert(
              `Campaign option "${opt.name}" ($${opt.cost.toLocaleString()}/mo) was turned off due to insufficient City Funds.`,
              'warn'
            );
          }
        }
      }
    }
  }

  // Computer AI Mayor selects Moral or Corrupt campaign options based on its alignment and available treasury
  selectAICampaignOptions() {
    if (!this.activeCampaignOptions) this.activeCampaignOptions = {};
    if (!this.paidThisMonth) this.paidThisMonth = {};

    const targetCat = this.aiMayorAlignment === 'corrupt' ? 'corrupt' : 'moral';
    this.mayorStanding = targetCat;

    // Clear any options from the opposite category
    for (const opt of this.getCampaignOptions()) {
      if (opt.category !== targetCat) {
        this.activeCampaignOptions[opt.id] = false;
      }
    }

    // Smart Election-Year Spending: save cash when approval is comfortably high (>75%) and nobody is challenging/opposing;
    // go all-in when challenged or opposed by the Business Man!
    const inf = this.bmInfluence || {};
    const underThreat = Boolean(
      this.playerRunningForMayor ||
      inf.fundOppositionEnabled ||
      inf.leakScandal ||
      inf.encourageDissent ||
      (this.stats.avgMorale ?? 85) < 75
    );
    const reserveTarget = underThreat ? 1200 : 8000;

    for (const opt of this.getCampaignOptions()) {
      if (opt.category !== targetCat) continue;
      if (!underThreat && opt.cost >= 2500) {
        this.activeCampaignOptions[opt.id] = false;
        continue;
      }
      if (this.money - opt.cost >= reserveTarget) {
        this.activeCampaignOptions[opt.id] = true;
      } else {
        this.activeCampaignOptions[opt.id] = false;
      }
    }

    this.billActiveCampaignOptionsForNewMonth();
  }

  pickRandomAIMayorName(excludeName = '') {
    const names = ['Victoria', 'Arthur', 'Eleanor', 'Marcus', 'Diana', 'Sterling', 'Harold', 'Clara'];
    const filtered = names.filter(n => n.toLowerCase() !== String(excludeName || '').toLowerCase());
    return filtered[Math.floor(Math.random() * filtered.length)] || 'Victoria';
  }

  // Held every 2 years (even years) on Jan 1:
  // Base Vote % = Overall Public Opinion (this.stats.morale) +/- up to 3% random swing.
  // Campaign Modifiers: For each option in the Mayor's track over the 12 months, adds (monthsOn * mod) and subtracts ((12 - monthsOn) * mod).
  runMunicipalElection() {
    this.recalculateTotals();
    const publicOpinion = this.stats.morale ?? 85;
    const randomSwing = (Math.random() * 6) - 3; // -3% to +3%
    const baseVote = publicOpinion + randomSwing;

    const activeCat =
      this.getActiveCampaignCategory() ||
      this.mayorStanding ||
      (this.playerRole !== 'mayor' && this.aiMayorAlignment === 'corrupt' ? 'corrupt' : 'moral');

    let campaignDelta = 0;
    for (const opt of this.getCampaignOptions()) {
      if (opt.category !== activeCat) continue;
      const monthsOn = Math.min(12, Math.max(0, this.campaignMonthsActive?.[opt.id] || 0));
      const monthsOff = 12 - monthsOn;
      campaignDelta += (monthsOn * opt.monthlyMod) - (monthsOff * opt.monthlyMod);
    }

    // If the Business Man or Police Chief (human or AI) is running for Mayor, subtract their campaign impact from the incumbent Mayor's vote share
    let challengerDelta = 0;
    if (this.playerRunningForMayor) {
      if (this.playerRole === 'police') {
        const polCat = this.getActivePoliceCampaignCategory();
        for (const opt of this.getPoliceCampaignOptions()) {
          if (polCat && opt.category !== polCat) continue;
          const monthsOn = Math.min(12, Math.max(0, this.policeCampaignMonthsActive?.[opt.id] || 0));
          challengerDelta += monthsOn * opt.monthlyMod;
        }
        if ((this.policeInfluence?.oversightPenaltyMonths || 0) > 0) {
          challengerDelta = Math.max(0, challengerDelta - 10);
        }
      } else {
        const bmCat = this.getActiveBusinessCampaignCategory();
        for (const opt of this.getBusinessCampaignOptions()) {
          if (bmCat && opt.category !== bmCat) continue;
          const monthsOn = Math.min(12, Math.max(0, this.bmCampaignMonthsActive?.[opt.id] || 0));
          challengerDelta += monthsOn * opt.monthlyMod;
        }
      }
    } else if (this.aiPoliceRunningForMayor && this.playerRole !== 'police') {
      const polCat = this.aiPoliceAlignment === 'corrupt' ? 'corrupt' : 'moral';
      for (const opt of this.getPoliceCampaignOptions()) {
        if (opt.category !== polCat) continue;
        const monthsOn = Math.min(12, Math.max(0, this.policeCampaignMonthsActive?.[opt.id] || 0));
        challengerDelta += monthsOn * opt.monthlyMod;
      }
    }

    // Anti-cheese: use the running average of the hidden Income Tax + Corporate Tax penalties across the 2-year term
    const avgHiddenTaxPenalty = (this.termTaxPenaltyMonths || 0) > 0
      ? (this.termTaxPenaltySum / this.termTaxPenaltyMonths)
      : this.calculateHiddenTaxElectionPenalty();
    this.termTaxPenaltySum = 0;
    this.termTaxPenaltyMonths = 0;

    // Business Man Influence Election Modifiers (anti-cheese accumulated across the cycle):
    // - Donate to Campaign: $12,000,000 net = +5% vote for incumbent Mayor
    // - Fund Opposition: $12,000,000 net = -5% vote against incumbent Mayor (uncapped — can push vote to 0%)
    // - Commission Puff Pieces: +0.15% per active month
    // - Encourage Dissent: -0.15% per active month
    // - Leak City Hall Scandal: -0.25% per active month
    let influenceVoteDelta = 0;
    if (this.bmInfluence) {
      const inf = this.bmInfluence;
      const infCfg = CONFIG.BUSINESS_INFLUENCE || {};
      const dollarsPer5 = infCfg.campaignDollarsPer5Pct ?? 12000000;
      const supportDonationVote = ((inf.donateCampaignPaidSum || 0) / dollarsPer5) * 5;
      const opposeFundingVote = ((inf.fundOppositionPaidSum || 0) / dollarsPer5) * 5;
      const puffVote = (inf.puffPiecesMonths || 0) * (infCfg.commissionPuffPieces?.monthlyVoteMod ?? 0.15);
      const dissentVote = (inf.encourageDissentMonths || 0) * (infCfg.encourageDissent?.monthlyVoteMod ?? 0.15);
      const scandalVote = (inf.leakScandalMonths || 0) * (infCfg.leakCityHallScandal?.monthlyVoteMod ?? 0.25);

      influenceVoteDelta = supportDonationVote + puffVote - opposeFundingVote - dissentVote - scandalVote;

      // Reset election-cycle influence accumulators after the Jan 1 vote
      inf.donateCampaignPaidSum = 0;
      inf.donateCampaignPaidThisMonth = 0;
      inf.donateCampaignEnabled = false;
      inf.fundOppositionPaidSum = 0;
      inf.fundOppositionPaidThisMonth = 0;
      inf.fundOppositionEnabled = false;
      inf.puffPiecesMonths = 0;
      inf.encourageDissentMonths = 0;
      inf.leakScandalMonths = 0;
    }

    // Police Chief's handling of city crime directly affects the incumbent Mayor's vote share!
    const crimeGrade = this.stats?.crimeGrade || 'B';
    const crimeVoteMod = crimeGrade === 'S' ? 3 : (crimeGrade === 'A' ? 1 : (crimeGrade === 'B' ? 0 : (crimeGrade === 'C' ? -4 : (crimeGrade === 'D' ? -8 : -14))));
    influenceVoteDelta += crimeVoteMod;

    let mayorBarredByImpeachment = false;
    if (this.policeInfluence) {
      const pi = this.policeInfluence;
      if ((pi.endorseMayorMonths || 0) > 0) {
        influenceVoteDelta += Math.min(6, pi.endorseMayorMonths * 0.5);
        pi.endorseMayorMonths = 0;
      }
      if ((pi.mayorBadPressMonths || 0) > 0) {
        influenceVoteDelta -= (CONFIG.POLICE_INFLUENCE?.investigateMayor?.votePenalty ?? 15);
      }
      if (pi.mayorIneligibleNextElection) {
        mayorBarredByImpeachment = true;
        pi.mayorIneligibleNextElection = false;
      }
    }

    // Wild Card Journalist & Media Mogul Kingmaker Election Impact!
    let forcedKingmakerAlign = null;
    if (this.journalistInfluence) {
      const ji = this.journalistInfluence;
      const jCfg = CONFIG.JOURNALIST || {};
      if ((ji.mayorHelpVoteMonths || 0) > 0 || ji.mayorPuffPact) {
        influenceVoteDelta += (jCfg.mayorHelpVoteBonus ?? 10);
      }
      if ((ji.mayorHurtVoteMonths || 0) > 0) {
        influenceVoteDelta -= (jCfg.mayorHurtVotePenalty ?? 15);
      }
      if (ji.kingmakerForcedMayorAlign) {
        forcedKingmakerAlign = ji.kingmakerForcedMayorAlign;
        if (this.getActiveMayorAlignment() !== forcedKingmakerAlign) {
          influenceVoteDelta -= 25; // Massive Media Mogul Kingmaker blitz against opposing incumbent!
        } else {
          influenceVoteDelta += 18; // Kingmaker protects hand-picked aligned incumbent!
        }
        ji.kingmakerForcedMayorAlign = null;
      }
    }

    const aiChiefRan = Boolean(this.aiPoliceRunningForMayor && this.playerRole !== 'police');
    this.aiPoliceRunningForMayor = false;
    this.policeCampaignMonthsActive = {};

    const rawVotePreMod = Math.max(0, Math.min(100, baseVote + campaignDelta - challengerDelta - avgHiddenTaxPenalty + influenceVoteDelta));
    const stackedMayorMult = Math.max(0.70, Math.min(1.30, 1 + (Number(this.journalistInfluence?.stackedMayorVoteMod) || 0)));
    const rawVotePct = Math.max(0, Math.min(100, Number((rawVotePreMod * stackedMayorMult).toFixed(2))));
    const finalVotePct = mayorBarredByImpeachment ? 0 : rawVotePct;
    const mayorWon = !mayorBarredByImpeachment && finalVotePct >= 50;

    // Pause simulation so the player sees the election outcome
    this.speed = 0;

    if (this.playerRole === 'mayor') {
      if (this.mayorResignAtEndOfTerm) {
        const bmRanAgainstMayor = Boolean(this.playerRunningForMayor);
        const newAiAlign = bmRanAgainstMayor
          ? (this.aiBusinessmanAlignment === 'corrupt' ? 'corrupt' : 'good')
          : (Math.random() < 0.5 ? 'good' : 'corrupt');
        const newAiName = bmRanAgainstMayor
          ? (this.businessmanName || this.pickRandomAIMayorName(this.mayorName))
          : this.pickRandomAIMayorName(this.mayorName);
        const retireRole = this.mayorResignRole || 'businessman';
        this.mayorResignAtEndOfTerm = false;
        this.playerRunningForMayor = false;
        this.pendingElectionResult = {
          year: this.year,
          wasPlayerMayor: true,
          mayorWon: false,
          mayorResigned: true,
          retireRole,
          mayorName: this.mayorName || 'Charles',
          votePct: finalVotePct,
          newAiName,
          newAiAlign
        };
        this.addAlert(
          `END OF TERM ${this.year}: Mayor ${this.mayorName || 'Charles'} stepped down from City Hall to retire into public life. New Mayor ${newAiName} has taken office!`,
          'info'
        );
      } else if (mayorWon) {
        this.pendingElectionResult = {
          year: this.year,
          wasPlayerMayor: true,
          mayorWon: true,
          mayorName: this.mayorName || 'Charles',
          votePct: finalVotePct
        };
        this.addAlert(
          `ELECTION ${this.year}: Mayor ${this.mayorName || 'Charles'} won re-election with ${finalVotePct.toFixed(1)}% of the vote!`,
          'combo'
        );
      } else {
        const bmRanAgainstMayor = Boolean(this.playerRunningForMayor);
        const newAiAlign = bmRanAgainstMayor
          ? (this.aiBusinessmanAlignment === 'corrupt' ? 'corrupt' : 'good')
          : (aiChiefRan
            ? (this.aiPoliceAlignment === 'corrupt' ? 'corrupt' : 'good')
            : (Math.random() < 0.5 ? 'good' : 'corrupt'));
        const newAiName = bmRanAgainstMayor
          ? (this.businessmanName || this.pickRandomAIMayorName(this.mayorName))
          : (aiChiefRan
            ? (this.policeChiefName || this.pickRandomAIMayorName(this.mayorName))
            : this.pickRandomAIMayorName(this.mayorName));
        if (aiChiefRan && !bmRanAgainstMayor) {
          // Promoted AI Chief becomes Mayor; appoint a fresh AI Police Chief!
          this.policeChiefName = this.pickRandomPoliceChiefName(newAiName);
          this.aiPoliceAlignment = Math.random() < 0.5 ? 'good' : 'corrupt';
        }
        this.playerRunningForMayor = false;
        this.pendingElectionResult = {
          year: this.year,
          wasPlayerMayor: true,
          mayorWon: false,
          mayorBarredByImpeachment,
          mayorName: this.mayorName || 'Charles',
          votePct: finalVotePct,
          newAiName,
          newAiAlign
        };
        this.addAlert(
          mayorBarredByImpeachment
            ? `ELECTION ${this.year}: Mayor ${this.mayorName || 'Charles'} was BARRED from re-election by Impeachment Hearing! New Mayor ${newAiName} has taken City Hall.`
            : `ELECTION ${this.year}: Mayor ${this.mayorName || 'Charles'} received ${finalVotePct.toFixed(1)}% of the vote and lost the election!`,
          'danger'
        );
      }
    } else {
      // Computer AI Mayor is running
      if (mayorWon) {
        const playerRan = Boolean(this.playerRunningForMayor);
        this.playerRunningForMayor = false;
        this.pendingElectionResult = {
          year: this.year,
          wasPlayerMayor: false,
          mayorWon: true,
          mayorName: this.mayorName || 'Charles',
          aiAlign: this.aiMayorAlignment,
          votePct: finalVotePct,
          playerRan
        };
        this.addAlert(
          `ELECTION ${this.year}: Incumbent Mayor ${this.mayorName || 'Charles'} won re-election with ${finalVotePct.toFixed(1)}% of the vote.`,
          'info'
        );
      } else {
        // Computer Mayor lost!
        const oldMayorName = this.mayorName || 'Charles';
        if (this.playerRunningForMayor) {
          // Player ran for office from another role and is assumed the winner -> switches to Mayor role!
          const newPlayerMayor = this.playerRole === 'police'
            ? (this.policeChiefName || 'Mercer')
            : (this.businessmanName || 'Vance');
          this.playerRunningForMayor = false;
          this.pendingElectionResult = {
            year: this.year,
            wasPlayerMayor: false,
            mayorWon: false,
            playerElectedMayor: true,
            oldMayorName,
            mayorName: newPlayerMayor,
            votePct: finalVotePct
          };
          this.addAlert(
            `ELECTION ${this.year}: ${newPlayerMayor} defeated incumbent Mayor ${oldMayorName} (${finalVotePct.toFixed(1)}%) and is now Mayor of ${this.cityName}!`,
            'combo'
          );
        } else {
          // Replace Computer Mayor with Kingmaker's chosen alignment, AI Police Chief, or random AI Mayor
          const newAiAlign = forcedKingmakerAlign
            ? forcedKingmakerAlign
            : (aiChiefRan
              ? (this.aiPoliceAlignment === 'corrupt' ? 'corrupt' : 'good')
              : (Math.random() < 0.5 ? 'good' : 'corrupt'));
          const newAiName = aiChiefRan
            ? (this.policeChiefName || this.pickRandomAIMayorName(oldMayorName))
            : this.pickRandomAIMayorName(oldMayorName);
          if (aiChiefRan) {
            this.policeChiefName = this.pickRandomPoliceChiefName(newAiName);
            this.aiPoliceAlignment = Math.random() < 0.5 ? 'good' : 'corrupt';
          }
          this.mayorName = newAiName;
          this.aiMayorAlignment = newAiAlign;
          this.mayorStanding = newAiAlign === 'corrupt' ? 'corrupt' : 'moral';
          this.activeCampaignOptions = {};
          this.updateAIMayorSubsidies();
          this.pendingElectionResult = {
            year: this.year,
            wasPlayerMayor: false,
            mayorWon: false,
            mayorBarredByImpeachment,
            playerElectedMayor: false,
            oldMayorName,
            mayorName: newAiName,
            newAiAlign,
            votePct: finalVotePct
          };
          this.addAlert(
            mayorBarredByImpeachment
              ? `ELECTION ${this.year}: Mayor ${oldMayorName} was BARRED from re-election! New Mayor ${newAiName} has taken office.`
              : `ELECTION ${this.year}: Mayor ${oldMayorName} lost (${finalVotePct.toFixed(1)}%)! ${aiChiefRan ? `Former Police Chief ${newAiName}` : `New Mayor ${newAiName}`} has taken office.`,
            'warn'
          );
        }
      }
    }
  }

  getHappinessBreakdown() {
    let policeCount = 0;
    let fireCount = 0;
    let hospitalCount = 0;
    let schoolCount = 0;
    let uniCount = 0;
    let parkCount = 0;
    let stadiumCount = 0;
    let busStationCount = 0;
    let railStationCount = 0;
    let scrubberCount = 0;
    let unpoweredCount = 0;
    let unwateredCount = 0;
    let firstUnpoweredTile = null;
    let firstUnwateredTile = null;
    let highPollTile = null;
    let highCrimeTile = null;
    let highTrafficTile = null;
    let lowHealthTile = null;
    let goodBizCount = 0;
    let corruptBizCount = 0;
    let firstCorruptBizTile = null;
    let firstResTile = null;
    let firstCommTile = null;

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        if (!t.building) continue;
        const b = t.building;
        if ((b.size || 1) > 1 && !b.isOrigin) continue;

        const online = this.isBuildingOperational(t);
        if (b.id === 'police' && online) policeCount++;
        if (b.id === 'fire' && online) fireCount++;
        if (b.id === 'hospital' && online) hospitalCount++;
        if (b.id === 'school' && online) schoolCount++;
        if (b.id === 'university' && online) uniCount++;
        if (b.id === 'park') parkCount++;
        if (b.id === 'stadium' && online) stadiumCount++;
        if (b.id === 'bus_station' && online) busStationCount++;
        if (b.id === 'railway_station' && online) railStationCount++;
        if (b.id === 'scrubber' && online) scrubberCount++;

        if (b.category === 'zones') {
          if (b.zoneType === 'res' && !firstResTile) firstResTile = t;
          if (b.zoneType === 'comm' && !firstCommTile) firstCommTile = t;
          if (b.ownedByPlayer) {
            if (b.businessEthics === 'corrupt') {
              corruptBizCount++;
              if (!firstCorruptBizTile) firstCorruptBizTile = t;
            } else {
              goodBizCount++;
            }
          }
        }

        const req = this.getBuildingUtilityStatus(t);
        if (req.needsPower && !req.hasPower && (b.category !== 'zones' || (b.level || 0) >= 1)) {
          unpoweredCount++;
          if (!firstUnpoweredTile) firstUnpoweredTile = t;
        }
        if (req.needsWater && !req.hasWater && (b.category !== 'zones' || (b.level || 0) >= 1)) {
          unwateredCount++;
          if (!firstUnwateredTile) firstUnwateredTile = t;
        }

        if (t.pollution > (highPollTile?.pollution || 20)) highPollTile = t;
        if (t.crime > (highCrimeTile?.crime || 18)) highCrimeTile = t;
        if (t.traffic > (highTrafficTile?.traffic || 25)) highTrafficTile = t;
        if (b.category === 'zones' && b.zoneType === 'res' && (b.level || 0) >= 1) {
          if (!lowHealthTile || t.health < lowHealthTile.health) lowHealthTile = t;
        }
      }
    }

    const chPos = this.findCityHall();
    const chSq = this.formatSquare(chPos.x, chPos.y);
    const resSq = firstResTile ? this.formatSquare(firstResTile.x, firstResTile.y) : chSq;
    const commSq = firstCommTile ? this.formatSquare(firstCommTile.x, firstCommTile.y) : chSq;

    const happyCandidates = [];
    const unhappyCandidates = [];

    // --- POSITIVE (HAPPY) CANDIDATES ---
    const waterPct = this.stats.waterCoverage ?? this.stats.wateredPct ?? 100;
    if (waterPct >= 80) {
      happyCandidates.push({
        score: 95,
        title: 'Clean Municipal Water Supply',
        detail: `${waterPct}% of buildings receive fresh piped water from active pumping stations.`,
        impact: `+${Math.min(18, Math.round(waterPct * 0.16))}% Morale`
      });
    }

    if (this.stats.powerGenerated >= this.stats.powerConsumed && this.stats.powerGenerated > 0) {
      const surplus = this.stats.powerGenerated - this.stats.powerConsumed;
      happyCandidates.push({
        score: 90,
        title: 'Reliable Electrical Grid & Power Surplus',
        detail: `Power plants generate ${this.stats.powerGenerated} MW (${surplus} MW surplus above demand).`,
        impact: '+14% Morale'
      });
    }

    if (this.taxRate <= 10) {
      happyCandidates.push({
        score: 88 + (10 - this.taxRate) * 3,
        title: `Competitive & Fair Tax Rate (${this.taxRate}%)`,
        detail: 'Homeowners and local shopkeepers appreciate keeping municipal tax rates affordable.',
        impact: `+${Math.max(6, (12 - this.taxRate) * 2)}% Morale`
      });
    }

    if (policeCount + fireCount > 0 || this.stats.avgCrime < 25) {
      happyCandidates.push({
        score: 84 + (policeCount + fireCount) * 4,
        title: 'Public Safety & Emergency Response',
        detail: `${policeCount} Police and ${fireCount} Fire Station(s) keep city-wide crime down at ${this.stats.avgCrime}%.`,
        impact: '+12% Morale'
      });
    }

    if (schoolCount + uniCount > 0) {
      happyCandidates.push({
        score: 82 + (schoolCount + uniCount * 2) * 5,
        title: 'Public Education & University Campuses',
        detail: `${schoolCount} Public School(s) and ${uniCount} State University campus(es) uplift families.`,
        impact: `+${Math.min(24, schoolCount * 8 + uniCount * 12)}% Morale`
      });
    }

    if (stadiumCount > 0 || parkCount > 0) {
      happyCandidates.push({
        score: 80 + stadiumCount * 15 + parkCount * 3,
        title: stadiumCount > 0 ? 'City Stadium & Green Plazas' : 'Neighborhood Parks & Plazas',
        detail: `${stadiumCount > 0 ? 'The 5x5 City Stadium and ' : ''}${parkCount} City Park(s) provide recreation and clean air.`,
        impact: `+${Math.min(30, stadiumCount * 18 + parkCount * 4)}% Morale`
      });
    }

    if (hospitalCount > 0 || this.stats.avgHealth >= 65) {
      happyCandidates.push({
        score: 78 + hospitalCount * 6,
        title: 'Healthcare & Medical Coverage',
        detail: `${hospitalCount} General Hospital(s) maintain an average citizen health rating of ${this.stats.avgHealth}%.`,
        impact: '+11% Morale'
      });
    }

    if (busStationCount + railStationCount > 0 || this.stats.avgTraffic < 35) {
      happyCandidates.push({
        score: 75 + (busStationCount + railStationCount) * 5,
        title: 'Mass Transit & Commuter Network',
        detail: `${busStationCount} Bus Station(s) and ${railStationCount} Railway Station(s) ease daily commutes.`,
        impact: '+10% Morale'
      });
    }

    if (goodBizCount > 0) {
      happyCandidates.push({
        score: 77 + goodBizCount * 4,
        title: 'Ethical Local Businesses & Fair Wages',
        detail: `${goodBizCount} privately owned business(es) operate with high wages and eco-friendly standards.`,
        impact: `+${Math.min(20, goodBizCount * 5)}% Morale`
      });
    }

    // Fallback baseline happy items so there are always 5
    const fallbackHappy = [
      {
        score: 60,
        title: 'Active City Hall Leadership',
        detail: `Mayor ${this.mayorName || 'Charles'}'s administration maintains civic order and urban planning.`,
        impact: '+8% Morale'
      },
      {
        score: 58,
        title: 'Local Commercial & Industrial Jobs',
        detail: `Local zones provide ${this.commercialJobs + this.industrialJobs} jobs across Metrovale.`,
        impact: '+7% Morale'
      },
      {
        score: 55,
        title: 'Connected Street & Sidewalk Grid',
        detail: 'Pedestrian crosswalks and paved avenues keep neighborhoods accessible.',
        impact: '+6% Morale'
      },
      {
        score: 52,
        title: 'Clean Air & Environmental Balance',
        detail: `City-wide air pollution averages ${this.stats.avgPollution}% across districts.`,
        impact: '+5% Morale'
      },
      {
        score: 50,
        title: 'Balanced Municipal Treasury',
        detail: `City Hall maintains $${this.money.toLocaleString()} in reserve funds for civic growth.`,
        impact: '+5% Morale'
      }
    ];
    for (const fb of fallbackHappy) {
      if (happyCandidates.length < 5 && !happyCandidates.some(h => h.title === fb.title)) {
        happyCandidates.push(fb);
      }
    }

    // --- NEGATIVE (UNHAPPY) CANDIDATES (WITH SQUARE COORDINATES WHERE ISSUES OCCUR) ---
    if (unpoweredCount > 0) {
      const sq = firstUnpoweredTile ? this.formatSquare(firstUnpoweredTile.x, firstUnpoweredTile.y) : chSq;
      unhappyCandidates.push({
        score: 98,
        title: `Power Outages at ${sq} (${unpoweredCount} Unpowered)`,
        detail: `Building(s) starting at ${sq} lack electricity and risk 3% daily level degradation.`,
        impact: `-${Math.min(25, unpoweredCount * 4)}% Morale`
      });
    }

    if (unwateredCount > 0) {
      const sq = firstUnwateredTile ? this.formatSquare(firstUnwateredTile.x, firstUnwateredTile.y) : chSq;
      unhappyCandidates.push({
        score: 96,
        title: `Water Shortages at ${sq} (${unwateredCount} Unwatered)`,
        detail: `Building(s) near ${sq} lack piped water and face a 50% level drop risk every 3 days.`,
        impact: `-${Math.min(28, unwateredCount * 5)}% Morale`
      });
    }

    if (this.taxRate >= 10) {
      unhappyCandidates.push({
        score: 75 + (this.taxRate - 9) * 4,
        title: `High Municipal Tax Burden (${this.taxRate}%) near ${resSq}`,
        detail: `Taxpayers around ${resSq} complain that high city tax rates squeeze household budgets.`,
        impact: `-${Math.max(4, (this.taxRate - 8) * 3)}% Morale`
      });
    }

    if (highPollTile && highPollTile.pollution >= 25) {
      const sq = this.formatSquare(highPollTile.x, highPollTile.y);
      unhappyCandidates.push({
        score: 70 + highPollTile.pollution * 0.3,
        title: `Industrial Smog & Air Pollution near ${sq}`,
        detail: `Air pollution reaches ${highPollTile.pollution}% near ${sq} (${scrubberCount === 0 ? 'no Air Scrubbers active' : 'needs more Air Scrubbers or Parks'}).`,
        impact: `-${Math.max(5, Math.round(highPollTile.pollution * 0.18))}% Morale`
      });
    }

    if (highTrafficTile && highTrafficTile.traffic >= 28) {
      const sq = this.formatSquare(highTrafficTile.x, highTrafficTile.y);
      unhappyCandidates.push({
        score: 68 + highTrafficTile.traffic * 0.25,
        title: `Commuter Traffic Congestion at ${sq}`,
        detail: `Road congestion hits ${highTrafficTile.traffic}% at ${sq} — voters want Bus/Railway Stations or wider Avenues.`,
        impact: `-${Math.max(4, Math.round(highTrafficTile.traffic * 0.14))}% Morale`
      });
    }

    if (highCrimeTile && highCrimeTile.crime >= 20) {
      const sq = this.formatSquare(highCrimeTile.x, highCrimeTile.y);
      unhappyCandidates.push({
        score: 66 + highCrimeTile.crime * 0.3,
        title: `Neighborhood Crime Concerns at ${sq}`,
        detail: `Crime rate is ${highCrimeTile.crime}% around ${sq} — residents want closer Police Station coverage.`,
        impact: `-${Math.max(4, Math.round(highCrimeTile.crime * 0.16))}% Morale`
      });
    }

    if (corruptBizCount > 0) {
      const sq = firstCorruptBizTile ? this.formatSquare(firstCorruptBizTile.x, firstCorruptBizTile.y) : commSq;
      unhappyCandidates.push({
        score: 82 + corruptBizCount * 4,
        title: `Corrupt Business Conditions at ${sq} (${corruptBizCount} Active)`,
        detail: `Workers near ${sq} report harsh working conditions and elevated pollution at corrupt enterprises.`,
        impact: `-${Math.min(24, corruptBizCount * 6)}% Morale`
      });
    }

    if (stadiumCount === 0) {
      unhappyCandidates.push({
        score: 58,
        title: `Demand for a Major City Stadium near ${chSq}`,
        detail: `Sports fans around ${chSq} want a 5x5 City Stadium Special Project for major events.`,
        impact: '-5% Morale'
      });
    }

    if (hospitalCount === 0 || (lowHealthTile && lowHealthTile.health < 65)) {
      const sq = lowHealthTile ? this.formatSquare(lowHealthTile.x, lowHealthTile.y) : resSq;
      unhappyCandidates.push({
        score: 62,
        title: `Healthcare Access Gaps at ${sq}`,
        detail: `Residential blocks near ${sq} request closer General Hospital coverage.`,
        impact: '-6% Morale'
      });
    }

    if (busStationCount + railStationCount < 2) {
      unhappyCandidates.push({
        score: 54,
        title: `Calls for Expanded Public Transit near ${commSq}`,
        detail: `Commuters around ${commSq} want more Bus Stations and Raised Rail / Railway Stations.`,
        impact: '-4% Morale'
      });
    }

    // Fallback minor complaints so there are always 5 clear items ranked (each with square coordinates)
    const fallbackUnhappy = [
      {
        score: 48,
        title: `Requests for Lower Property Taxes at ${resSq}`,
        detail: `Even at ${this.taxRate}% tax, homeowner associations near ${resSq} lobby for a 1-2% tax cut.`,
        impact: '-3% Morale'
      },
      {
        score: 45,
        title: `Desire for More Neighborhood Parks near ${resSq}`,
        detail: `Citizens in blocks around ${resSq} welcome additional green space and plazas.`,
        impact: '-3% Morale'
      },
      {
        score: 42,
        title: `Late-Night Street Noise near ${commSq}`,
        detail: `Residents near commercial avenues at ${commSq} report evening traffic and delivery noise.`,
        impact: '-2% Morale'
      },
      {
        score: 40,
        title: `Higher Business Subsidies Wanted at ${commSq}`,
        detail: `Shopkeepers around ${commSq} lobby City Hall (${chSq}) for higher growth subsidies.`,
        impact: '-2% Morale'
      },
      {
        score: 38,
        title: `More Underground Utility Conduits Wanted near ${chSq}`,
        detail: `Urban beautification groups near ${chSq} prefer underground conduits over surface pylons.`,
        impact: '-2% Morale'
      }
    ];
    for (const fb of fallbackUnhappy) {
      if (unhappyCandidates.length < 5 && !unhappyCandidates.some(u => u.title === fb.title)) {
        unhappyCandidates.push(fb);
      }
    }

    happyCandidates.sort((a, b) => b.score - a.score);
    unhappyCandidates.sort((a, b) => b.score - a.score);

    return {
      overallHappiness: this.stats.avgMorale ?? this.stats.morale ?? 85,
      topHappy: happyCandidates.slice(0, 5),
      topUnhappy: unhappyCandidates.slice(0, 5)
    };
  }

  serialize() {
    const compactGrid = [];
    for (let y = 0; y < this.size; y++) {
      const row = [];
      for (let x = 0; x < this.size; x++) {
        const t = this.grid[y][x];
        row.push({
          tr: t.terrain,
          up: t.undergroundPower ? 1 : 0,
          uw: t.undergroundWater ? 1 : 0,
          er: t.elevatedRail ? 1 : 0,
          b: t.building ? { ...t.building } : null
        });
      }
      compactGrid.push(row);
    }
    return {
      version: 2,
      savedAt: new Date().toLocaleString(),
      cityName: this.cityName,
      mayorName: this.mayorName || 'Charles',
      playerRole: this.playerRole || 'mayor',
      businessmanName: this.businessmanName || 'Vance',
      businessMoney: this.businessMoney ?? (CONFIG.BUSINESS_STARTING_CASH || 20000),
      policeChiefName: this.policeChiefName || 'Mercer',
      policeMoney: this.policeMoney ?? (CONFIG.POLICE_CHIEF?.startingFunds ?? 5000),
      policeCredibility: this.policeCredibility ?? (CONFIG.POLICE_CHIEF?.startingCredibility ?? 100),
      policeMoralScore: this.policeMoralScore ?? 10,
      policeInfluence: this.policeInfluence ? { ...this.policeInfluence } : this.createDefaultPoliceInfluence(),
      policeActiveCampaignOptions: this.policeActiveCampaignOptions || {},
      policePaidThisMonth: this.policePaidThisMonth || {},
      policeCampaignMonthsActive: this.policeCampaignMonthsActive || {},
      policeAssignments: Array.isArray(this.policeAssignments) ? this.policeAssignments : [],
      policeSuppressionZones: Array.isArray(this.policeSuppressionZones) ? this.policeSuppressionZones : [],
      policeCrimeHeatZones: Array.isArray(this.policeCrimeHeatZones) ? this.policeCrimeHeatZones : [],
      policePendingCases: Array.isArray(this.policePendingCases) ? this.policePendingCases : [],
      policeIntelLog: Array.isArray(this.policeIntelLog) ? this.policeIntelLog : [],
      policeTilePatrol: this.policeTilePatrol || {},
      policeRecentTemplates: Array.isArray(this.policeRecentTemplates) ? this.policeRecentTemplates : [],
      policeNextId: this.policeNextId || 1,
      aiMayorAlignment: this.aiMayorAlignment || 'good',
      aiBusinessmanAlignment: this.aiBusinessmanAlignment || 'good',
      aiBusinessmanStance: this.aiBusinessmanStance || 'neutral',
      aiPoliceAlignment: this.aiPoliceAlignment || 'good',
      aiPoliceStance: this.aiPoliceStance || 'watchdog',
      aiPoliceActivity: this.aiPoliceActivity || 'Dispatching Patrols',
      aiPoliceRunningForMayor: Boolean(this.aiPoliceRunningForMayor),
      policeUpgrades: this.policeUpgrades ? { ...this.policeUpgrades } : { interceptorCruisers: false, forensicsLab: false, dispatchGrid: false },
      journalistName: this.journalistName || 'Sloane',
      journalistMoney: this.journalistMoney ?? (CONFIG.JOURNALIST?.startingFunds ?? 2500),
      journalistTrust: this.journalistTrust ?? (CONFIG.JOURNALIST?.startingTrust ?? 100),
      journalistMoralScore: this.journalistMoralScore ?? 10,
      journalistNetworkTier: this.journalistNetworkTier || 1,
      journalistLeads: Array.isArray(this.journalistLeads) ? this.journalistLeads : [],
      journalistActiveStories: Array.isArray(this.journalistActiveStories) ? this.journalistActiveStories : [],
      journalistReadyStories: Array.isArray(this.journalistReadyStories) ? this.journalistReadyStories : [],
      journalistPublishedStories: Array.isArray(this.journalistPublishedStories) ? this.journalistPublishedStories : [],
      journalistLastEditionDay: this.journalistLastEditionDay ?? -999,
      journalistInfluence: this.journalistInfluence ? { ...this.journalistInfluence } : this.createDefaultJournalistInfluence(),
      aiJournalistAlignment: this.aiJournalistAlignment || 'good',
      aiJournalistActivity: this.aiJournalistActivity || 'Hunting Street Scoops',
      hasPlayedBusinessmanBefore: Boolean(this.hasPlayedBusinessmanBefore),
      hasPlayedPoliceBefore: Boolean(this.hasPlayedPoliceBefore),
      hasPlayedJournalistBefore: Boolean(this.hasPlayedJournalistBefore),
      previousPlayerBusinessState: this.previousPlayerBusinessState || null,
      businessSubsidy: this.businessSubsidy ?? 0,
      commSubsidy: this.businessSubsidy ?? 0,
      indSubsidy: this.businessSubsidy ?? 0,
      homeResidence: this.homeResidence || { x: 19, y: 25 },
      money: this.money,
      taxRate: this.taxRate,
      corpTaxRate: this.corpTaxRate ?? (CONFIG.DEFAULT_CORP_TAX_RATE ?? 5),
      termTaxPenaltySum: this.termTaxPenaltySum || 0,
      termTaxPenaltyMonths: this.termTaxPenaltyMonths || 0,
      population: this.population,
      year: this.year,
      month: this.month,
      day: this.day,
      tickCount: this.tickCount,
      rings: this.rings,
      mayorStanding: this.mayorStanding || null,
      activeCampaignOptions: this.activeCampaignOptions || {},
      paidThisMonth: this.paidThisMonth || {},
      campaignMonthsActive: this.campaignMonthsActive || {},
      totalCampaignSpent: this.totalCampaignSpent || 0,
      playerRunningForMayor: Boolean(this.playerRunningForMayor),
      bmActiveCampaignOptions: this.bmActiveCampaignOptions || {},
      bmPaidThisMonth: this.bmPaidThisMonth || {},
      bmCampaignMonthsActive: this.bmCampaignMonthsActive || {},
      bmTotalCampaignSpent: this.bmTotalCampaignSpent || 0,
      bmInfluence: this.bmInfluence ? { ...this.bmInfluence } : this.createDefaultBMInfluence(),
      mayorCommunity: this.mayorCommunity ? { ...this.mayorCommunity } : this.createDefaultMayorCommunity(),
      mayorResignAtEndOfTerm: Boolean(this.mayorResignAtEndOfTerm),
      mayorResignRole: this.mayorResignRole || 'businessman',
      aiBuildQueue: Array.isArray(this.aiBuildQueue) ? this.aiBuildQueue : [],
      aiBlocksBuilt: this.aiBlocksBuilt || 0,
      aiCivicBoxesBuilt: this.aiCivicBoxesBuilt || 0,
      stats: this.stats,
      grid: compactGrid
    };
  }

  deserialize(data) {
    if (!data || !data.grid) return false;
    this.cityName = data.cityName || 'METROVALE';
    this.mayorName = data.mayorName || 'Charles';
    this.playerRole = data.playerRole || 'mayor';
    this.businessmanName = data.businessmanName || 'Vance';
    this.businessMoney = data.businessMoney ?? (CONFIG.BUSINESS_STARTING_CASH || 20000);
    this.policeChiefName = data.policeChiefName || 'Mercer';
    this.policeMoney = data.policeMoney ?? (CONFIG.POLICE_CHIEF?.startingFunds ?? 5000);
    this.policeCredibility = data.policeCredibility ?? (CONFIG.POLICE_CHIEF?.startingCredibility ?? 100);
    this.policeMoralScore = data.policeMoralScore ?? 10;
    this.policeInfluence = data.policeInfluence ? { ...this.createDefaultPoliceInfluence(), ...data.policeInfluence } : this.createDefaultPoliceInfluence();
    this.policeActiveCampaignOptions = data.policeActiveCampaignOptions || {};
    this.policePaidThisMonth = data.policePaidThisMonth || {};
    this.policeCampaignMonthsActive = data.policeCampaignMonthsActive || {};
    this.policeAssignments = Array.isArray(data.policeAssignments) ? data.policeAssignments : [];
    this.policeSuppressionZones = Array.isArray(data.policeSuppressionZones) ? data.policeSuppressionZones : [];
    this.policeCrimeHeatZones = Array.isArray(data.policeCrimeHeatZones) ? data.policeCrimeHeatZones : [];
    this.policePendingCases = Array.isArray(data.policePendingCases) ? data.policePendingCases : [];
    this.policeIntelLog = Array.isArray(data.policeIntelLog) ? data.policeIntelLog : [];
    this.policeTilePatrol = data.policeTilePatrol || {};
    this.policeRecentTemplates = Array.isArray(data.policeRecentTemplates) ? data.policeRecentTemplates : [];
    this.policeNextId = data.policeNextId || 1;
    this.aiMayorAlignment = data.aiMayorAlignment || 'good';
    this.aiBusinessmanAlignment = data.aiBusinessmanAlignment || (Math.random() < 0.5 ? 'good' : 'corrupt');
    this.aiBusinessmanStance = data.aiBusinessmanStance || 'neutral';
    this.aiPoliceAlignment = data.aiPoliceAlignment || (Math.random() < 0.5 ? 'good' : 'corrupt');
    this.aiPoliceStance = data.aiPoliceStance || 'watchdog';
    this.aiPoliceActivity = data.aiPoliceActivity || 'Dispatching Patrols';
    this.aiPoliceRunningForMayor = Boolean(data.aiPoliceRunningForMayor);
    this.policeUpgrades = data.policeUpgrades
      ? { interceptorCruisers: Boolean(data.policeUpgrades.interceptorCruisers), forensicsLab: Boolean(data.policeUpgrades.forensicsLab), dispatchGrid: Boolean(data.policeUpgrades.dispatchGrid) }
      : { interceptorCruisers: false, forensicsLab: false, dispatchGrid: false };
    this.journalistName = data.journalistName || 'Sloane';
    this.journalistMoney = data.journalistMoney ?? (CONFIG.JOURNALIST?.startingFunds ?? 2500);
    this.journalistTrust = data.journalistTrust ?? (CONFIG.JOURNALIST?.startingTrust ?? 100);
    this.journalistMoralScore = data.journalistMoralScore ?? 10;
    this.journalistNetworkTier = data.journalistNetworkTier || 1;
    this.journalistLeads = Array.isArray(data.journalistLeads) ? data.journalistLeads : [];
    this.journalistActiveStories = Array.isArray(data.journalistActiveStories) ? data.journalistActiveStories : [];
    this.journalistReadyStories = Array.isArray(data.journalistReadyStories) ? data.journalistReadyStories : [];
    this.journalistPublishedStories = Array.isArray(data.journalistPublishedStories) ? data.journalistPublishedStories : [];
    this.journalistLastEditionDay = data.journalistLastEditionDay ?? -999;
    this.journalistInfluence = data.journalistInfluence ? { ...this.createDefaultJournalistInfluence(), ...data.journalistInfluence } : this.createDefaultJournalistInfluence();
    this.aiJournalistAlignment = data.aiJournalistAlignment || (Math.random() < 0.5 ? 'good' : 'corrupt');
    this.aiJournalistActivity = data.aiJournalistActivity || 'Hunting Street Scoops';
    this.hasPlayedBusinessmanBefore = Boolean(data.hasPlayedBusinessmanBefore);
    this.hasPlayedPoliceBefore = Boolean(data.hasPlayedPoliceBefore);
    this.hasPlayedJournalistBefore = Boolean(data.hasPlayedJournalistBefore);
    this.previousPlayerBusinessState = data.previousPlayerBusinessState || null;
    this.businessSubsidy = data.businessSubsidy ?? Math.round(((data.commSubsidy ?? 0) + (data.indSubsidy ?? 0)) / 2);
    this.homeResidence = data.homeResidence || { x: 19, y: 25 };
    this.money = data.money ?? CONFIG.STARTING_CASH;
    this.taxRate = data.taxRate ?? CONFIG.DEFAULT_TAX_RATE;
    this.corpTaxRate = data.corpTaxRate ?? (CONFIG.DEFAULT_CORP_TAX_RATE ?? 5);
    this.termTaxPenaltySum = data.termTaxPenaltySum || 0;
    this.termTaxPenaltyMonths = data.termTaxPenaltyMonths || 0;
    this.year = data.year || 2088;
    this.month = data.month || 1;
    this.day = data.day || 1;
    this.tickCount = data.tickCount || 0;
    this.rings = data.rings || [];
    this.mayorStanding = data.mayorStanding || null;
    this.activeCampaignOptions = data.activeCampaignOptions || {};
    this.paidThisMonth = data.paidThisMonth || {};
    this.campaignMonthsActive = data.campaignMonthsActive || {};
    this.totalCampaignSpent = data.totalCampaignSpent || 0;
    this.playerRunningForMayor = Boolean(data.playerRunningForMayor);
    this.bmActiveCampaignOptions = data.bmActiveCampaignOptions || {};
    this.bmPaidThisMonth = data.bmPaidThisMonth || {};
    this.bmCampaignMonthsActive = data.bmCampaignMonthsActive || {};
    this.bmTotalCampaignSpent = data.bmTotalCampaignSpent || 0;
    this.bmInfluence = { ...this.createDefaultBMInfluence(), ...(data.bmInfluence || {}) };
    this.mayorCommunity = { ...this.createDefaultMayorCommunity(), ...(data.mayorCommunity || {}) };
    this.mayorResignAtEndOfTerm = Boolean(data.mayorResignAtEndOfTerm);
    this.mayorResignRole = data.mayorResignRole || 'businessman';
    this.aiBuildQueue = Array.isArray(data.aiBuildQueue) ? data.aiBuildQueue : [];
    this.aiBlocksBuilt = typeof data.aiBlocksBuilt === 'number' ? data.aiBlocksBuilt : 0;
    this.aiCivicBoxesBuilt = typeof data.aiCivicBoxesBuilt === 'number' ? data.aiCivicBoxesBuilt : 0;
    if (data.stats) this.stats = { ...this.stats, ...data.stats };

    this.size = data.grid.length;
    this.initGrid();
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const cell = data.grid[y][x];
        const t = this.grid[y][x];
        t.terrain = cell.tr || 'land';
        t.undergroundPower = !!cell.up;
        t.undergroundWater = !!cell.uw;
        t.elevatedRail = !!cell.er || Boolean(cell.b && (cell.b.id === 'monorail' || cell.b.id === 'railway_station' || cell.b.hasElevatedRail));
        t.building = cell.b || null;
      }
    }
    this.recalculateAll();
    return true;
  }

  // Build a thriving showcase metropolis (used for Showcase mode or instant demo)
  loadShowcaseMetropolis() {
    this.generateTerrain(4.2);
    this.cityName = 'METROVALE PRIME';
    this.money = 12450;
    this.year = 2094;
    this.month = 8;

    const cx = 22;
    const cy = 24;

    // Clear water in core downtown rectangle
    for (let y = 10; y <= 42; y++) {
      for (let x = 8; x <= 34; x++) {
        const t = this.getTile(x, y);
        if (t && t.terrain !== 'river') t.terrain = 'land';
      }
    }

    // Build interconnected grid of Roads, Avenues, Highways, and Bridge across the river
    for (let x = 8; x <= 46; x++) {
      this.placeTool(x, cy, 'avenue', true);
      this.placeTool(x, cy - 8, 'road', true);
      this.placeTool(x, cy + 8, 'road', true);
      this.placeTool(x, cy - 4, 'monorail', true);
    }
    for (let y = 10; y <= 42; y++) {
      this.placeTool(cx, y, 'highway', true);
      this.placeTool(cx - 8, y, 'avenue', true);
      this.placeTool(cx + 8, y, 'road', true);
      this.placeTool(cx - 12, y, 'road', true);
    }

    // Place Railway Stations at the road+rail crossings!
    this.placeTool(cx, cy - 4, 'railway_station', true);
    this.placeTool(cx - 8, cy - 4, 'railway_station', true);
    this.placeTool(cx + 8, cy - 4, 'railway_station', true);

    // Main Street buildings right along Avenue (y = cy - 1):
    // 2x2 City Hall at (cx - 2, cy - 2) -> spans x = cx-2..cx-1 (20..21), y = cy-2..cy-1 (22..23)
    this.placeTool(cx - 2, cy - 2, 'city_hall', true);
    // 2x2 <City Name> News Broadcast HQ right beside City Hall at (cx, cy - 2) -> spans x = 22..23, y = 22..23
    this.placeTool(cx, cy - 2, 'news_hq', true);
    this.placeTool(cx - 3, cy - 1, 'zone_comm', true); // Commercial shop
    this.placeTool(cx - 7, cy - 1, 'zone_comm', true); // Commercial shop (shifted west of Bus Station)
    this.placeTool(cx + 2, cy - 1, 'fire', true);      // 1x1 Fire & Rescue
    this.placeTool(cx + 3, cy - 1, 'hospital', true);  // 1x1 Hospital
    // 2x2 Police Station at (cx - 5, cy - 2) -> spans x = cx-5..cx-4 (17..18), y = cy-2..cy-1 (22..23)
    this.placeTool(cx - 5, cy - 2, 'police', true);
    // 2x2 Public School at (cx + 4, cy - 2) -> spans x = cx+4..cx+5 (26..27), y = cy-2..cy-1 (22..23)
    this.placeTool(cx + 4, cy - 2, 'school', true);
    // 2x2 State University moved right to (cx + 6, cy - 2) -> spans x = cx+6..cx+7 (28..29), y = cy-2..cy-1 (22..23)
    this.placeTool(cx + 6, cy - 2, 'university', true);
    // Bus Station on Main Street at (cx - 6, cy - 1)
    this.placeTool(cx - 6, cy - 1, 'bus_station', true);
    // Water Pumping Station at (x30,y44) -> internal grid (gx = 29, gy = 12) (removed the one that was at (x34,y33) -> (33, 23))
    const showcasePumpTile = this.getTile(29, 12);
    if (showcasePumpTile && showcasePumpTile.terrain !== 'land') showcasePumpTile.terrain = 'land';
    this.placeTool(29, 12, 'water_pump', true);
    this.placeTool(29, 12, 'powerline_under', true);
    this.placeTool(29, 12, 'water_pipe', true);
    // Colossal 5x5 City Stadium Special Project at (23, 33) -> spans x=23..27, y=33..37
    this.placeTool(23, 33, 'stadium', true);

    // Upgrade the main street commercial shops to Level 1
    for (const sx of [cx - 3, cx - 7]) {
      const st = this.getTile(sx, cy - 1);
      if (st && st.building && st.building.category === 'zones') {
        st.building.construction = 0;
        st.building.level = 1;
        st.building.maxPop = CONFIG.ZONE_LEVELS.comm[1].maxPop;
        st.building.pop = st.building.maxPop;
      }
    }

    // Power Grid (3x3 Nuclear at 11..13, 11..13 + 2x2 Coal at 15..16, 11..12 + 2x2 Solar at 17..18, 11..12 + Scrubber & Wind)
    this.placeTool(11, 11, 'nuclear_plant', true);
    this.placeTool(15, 11, 'coal_plant', true);
    this.placeTool(17, 11, 'solar_plant', true);
    this.placeTool(15, 13, 'scrubber', true);
    this.placeTool(16, 13, 'wind_plant', true);
    this.placeTool(17, 13, 'wind_plant', true);
    for (let x = 11; x <= cx; x++) {
      if (x !== 14) this.placeTool(x, 14, 'powerline_above', true);
      this.placeTool(x, 12, 'water_pipe', true);
    }
    for (let y = 12; y <= 36; y++) {
      this.placeTool(14, y, 'powerline_under', true);
      this.placeTool(14, y, 'water_pipe', true);
      this.placeTool(cx, y, 'powerline_under', true);
      this.placeTool(cx, y, 'water_pipe', true);
      this.placeTool(cx + 8, y, 'powerline_under', true);
      this.placeTool(cx + 8, y, 'water_pipe', true);
    }
    for (let x = 8; x <= 34; x++) {
      this.placeTool(x, cy, 'powerline_under', true);
      this.placeTool(x, cy - 1, 'powerline_under', true);
      this.placeTool(x, cy - 4, 'powerline_under', true);
      this.placeTool(x, cy + 8, 'powerline_under', true);
      this.placeTool(x, cy, 'water_pipe', true);
    }
    for (let y = cy - 6; y <= cy + 6; y++) {
      for (let x = cx - 7; x <= cx + 7; x++) {
        this.placeTool(x, y, 'powerline_under', true);
        this.placeTool(x, y, 'water_pipe', true);
      }
    }

    // Tier-4 Residential Condo Ring (3x3 around a Park at (cx - 5, cy - 5))
    const resCenter = { x: cx - 5, y: cy - 5 };
    this.placeTool(resCenter.x, resCenter.y, 'park', true);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const tx = resCenter.x + dx;
        const ty = resCenter.y + dy;
        this.placeTool(tx, ty, 'zone_res', true);
        this.placeTool(tx, ty, 'powerline_under', true);
        const tile = this.getTile(tx, ty);
        if (tile && tile.building) {
          tile.building.construction = 0;
          tile.building.level = 3;
          tile.building.maxPop = CONFIG.ZONE_LEVELS.res[3].maxPop;
          tile.building.pop = tile.building.maxPop;
        }
      }
    }

    // Tier-4 Commercial Skyscraper Ring (3x3 around a Park at (cx + 5, cy - 6))
    const commCenter = { x: cx + 5, y: cy - 6 };
    this.placeTool(commCenter.x, commCenter.y, 'park', true);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const tx = commCenter.x + dx;
        const ty = commCenter.y + dy;
        this.placeTool(tx, ty, 'zone_comm', true);
        this.placeTool(tx, ty, 'powerline_under', true);
        const tile = this.getTile(tx, ty);
        if (tile && tile.building) {
          tile.building.construction = 0;
          tile.building.level = 3;
          tile.building.maxPop = CONFIG.ZONE_LEVELS.comm[3].maxPop;
          tile.building.pop = tile.building.maxPop;
        }
      }
    }

    // Additional Level 1, 2, 3 Residential, Commercial, and Industrial districts
    this.placeTool(cx - 1, cy + 1, 'park', true);
    this.placeTool(cx + 1, cy + 1, 'zone_comm', true);
    const southComm = this.getTile(cx + 1, cy + 1);
    if (southComm && southComm.building) {
      southComm.building.construction = 0;
      southComm.building.level = 1;
      southComm.building.maxPop = CONFIG.ZONE_LEVELS.comm[1].maxPop;
      southComm.building.pop = southComm.building.maxPop;
    }
    for (let y = cy + 1; y <= cy + 6; y++) {
      for (let x = cx - 7; x <= cx - 2; x++) {
        this.placeTool(x, y, 'zone_res', true);
        const tile = this.getTile(x, y);
        if (tile && tile.building) {
          const lvl = ((x + y) % 3) + 1;
          tile.building.construction = 0;
          tile.building.level = lvl;
          tile.building.maxPop = CONFIG.ZONE_LEVELS.res[lvl].maxPop;
          tile.building.pop = Math.round(tile.building.maxPop * 0.9);
        }
      }
      for (let x = cx + 2; x <= cx + 7; x++) {
        this.placeTool(x, y, 'zone_comm', true);
        const tile = this.getTile(x, y);
        if (tile && tile.building) {
          const lvl = ((x + y) % 3) + 1;
          tile.building.construction = 0;
          tile.building.level = lvl;
          tile.building.maxPop = CONFIG.ZONE_LEVELS.comm[lvl].maxPop;
          tile.building.pop = Math.round(tile.building.maxPop * 0.9);
        }
      }
    }

    // Industrial Sector with scrubbers (reaching y = 23 right along Main Avenue so Industrial zones are directly accessible on Main Ave & West Ave)
    this.placeTool(11, 20, 'scrubber', true);
    for (let y = 17; y <= 23; y++) {
      for (let x = 9; x <= 13; x++) {
        if (x === 11 && y === 20) continue;
        this.placeTool(x, y, 'zone_ind', true);
        this.placeTool(x, y, 'powerline_under', true);
        const tile = this.getTile(x, y);
        if (tile && tile.building && tile.building.category === 'zones') {
          const lvl = ((x + y) % 3) + 1;
          tile.building.construction = 0;
          tile.building.level = lvl;
          tile.building.maxPop = CONFIG.ZONE_LEVELS.ind[lvl].maxPop;
          tile.building.pop = Math.round(tile.building.maxPop * 0.85);
        }
      }
    }

    // Designate Vance's Home Residence HQ on the South side of Main Avenue at (cx - 3, cy + 1) = (19, 25)
    const homeTile = this.getTile(cx - 3, cy + 1);
    if (homeTile && homeTile.building) {
      homeTile.building.isHomeResidence = true;
      this.homeResidence = { x: cx - 3, y: cy + 1 };
    }

    this.recalculateAll();
    this.checkTier4Rings();
    this.recalculateTotals();
    this.ensureJournalistActiveStories();
  }
}

window.CityWorld = CityWorld;
