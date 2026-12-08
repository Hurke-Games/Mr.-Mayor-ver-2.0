// Game Configuration, Buildings, Zone Progression, and Palette
// Building names use classic civic/urban terminology (no "cyber" prefixes)
const CONFIG = {
  GRID_SIZE: 56,
  TILE_WIDTH: 64,
  TILE_HEIGHT: 32,
  STARTING_CASH: 5000,
  DEFAULT_TAX_RATE: 9, // 9% Income Tax
  DEFAULT_CORP_TAX_RATE: 5, // 5% Corporate Tax (0-5% has no election penalty)

  // Zone Level Capacities & Visual Names
  ZONE_LEVELS: {
    res: {
      0: { name: 'Residential Zone Plot', maxPop: 0, taxBase: 0, sideSign: 'CONSTRUCTION' },
      1: { name: 'Suburban Cottages (L1)', maxPop: 40, taxBase: 12, sideSign: 'TOWNHOUSES' },
      2: { name: 'Brick Apartment Complex (L2)', maxPop: 140, taxBase: 36, sideSign: 'APARTMENTS' },
      3: { name: 'High-Rise Residential Tower (L3)', maxPop: 360, taxBase: 85, sideSign: 'RESIDENCES' },
      4: { name: 'Grand Condo Complex (L4 Ring)', maxPop: 720, taxBase: 190, sideSign: 'GRAND CONDOS' } // 2x pop & economic potential
    },
    comm: {
      0: { name: 'Commercial Zone Plot', maxPop: 0, taxBase: 0, sideSign: 'RETAIL LOT' },
      1: { name: 'Neighborhood Bakery, Cafe & Grocery (L1)', maxPop: 35, taxBase: 18, sideSign: 'BAKERY' },
      2: { name: 'Midtown Shopping Center (L2)', maxPop: 130, taxBase: 52, sideSign: 'GROCERY STORE' },
      3: { name: 'Downtown Commerce Block (L3)', maxPop: 340, taxBase: 125, sideSign: 'COMMERCE HUB' },
      4: { name: 'Grand Glass Skyscraper (L4 Ring)', maxPop: 680, taxBase: 270, sideSign: 'CENTRAL TOWER' } // 2x jobs & economic potential
    },
    ind: {
      0: { name: 'Industrial Zone Plot', maxPop: 0, taxBase: 0, pollution: 2, sideSign: 'INDUSTRIAL LOT' },
      1: { name: 'Freight Warehouses (L1)', maxPop: 45, taxBase: 16, pollution: 18, sideSign: 'WAREHOUSE' },
      2: { name: 'Manufacturing Factory (L2)', maxPop: 150, taxBase: 46, pollution: 38, sideSign: 'FACTORY WORKS' },
      3: { name: 'Heavy Steel Foundry (L3)', maxPop: 380, taxBase: 110, pollution: 65, sideSign: 'STEEL FOUNDRY' },
      4: { name: 'Grand Industrial Complex (L4)', maxPop: 760, taxBase: 230, pollution: 85, sideSign: 'INDUSTRIAL COMPLEX' }
    }
  },

  // Business Man Mode Configuration (Realistic 10x Annual Valuation + 20% Down Commercial Mortgages)
  // Commercial L1 = $1,000/mo ($12k/yr -> $120,000 Market Value, $24,000 20% Down Payment)
  // Industrial L1 = $1,500/mo ($18k/yr -> $180,000 Market Value, $36,000 20% Down Payment)
  BUSINESS_STARTING_CASH: 30000,
  BUSINESS_LOAN: {
    downPaymentPct: 0.20,  // 20% down payment when financing
    annualInterestRate: 0.065, // 6.5% APR commercial mortgage
    termMonths: 240,       // 20-year amortization
    maxLtvCollateralMult: 4.5 // Max total debt allowed relative to Net Worth / Equity
  },
  // Business Man Mayoral Campaign Multipliers (easy to tune up/down!)
  BUSINESS_CAMPAIGN: {
    costMultiplier: 4,     // 4x the Mayor's monthly campaign cost
    impactMultiplier: 5    // 5x the Mayor's monthly election vote impact
  },
  // Business Man Political Influence Configuration (Politics / Police / Media)
  BUSINESS_INFLUENCE: {
    campaignDollarsPer5Pct: 12000000, // $12,000,000 net = 5% vote swing ($1M/mo for 12 months)
    donateCampaignMin: 100,
    donateCampaignMax: 1000000,
    fundOppositionMin: 100,           // No upper cap (infinite spend allowed)
    cityDonationPresets: [25000, 100000, 500000],
    oppositeAlignmentMaxShift: 3,     // Max 3% policy shift when opposite alignment
    commissionPuffPieces: { cost: 12000, monthlyVoteMod: 0.15 },
    fundPolicePrecinct: { cost: 15000, crimeDelta: -12 },
    encourageDissent: { cost: 15000, moraleDelta: -6, monthlyVoteMod: 0.15 },
    leakCityHallScandal: { cost: 20000, monthlyVoteMod: 0.25 },
    orchestratePoliceSlowdown: { cost: 18000, crimeDelta: 18 }
  },
  // Mayor Community & Commerce Executive Actions (tunable!)
  MAYOR_COMMUNITY: {
    cityAudit: { cost: 2500, clearMonths: 12 },                        // One-time audit: strips silent 3% tax break for 12 months
    enforceStandards: { cost: 1200 },                                  // Monthly (Moral): halves corrupt business morale & pollution penalties
    weedOutCorruption: { cost: 1500, detectChance: 0.03, fineBaseMult: 8 }, // Monthly (Moral): 3%/mo per corrupt biz -> fine = 8x baseIncome (does not go to City Funds)
    permitFreeze: { cost: 1800, incomePenaltyPct: 0.15 },              // Monthly (Corrupt): blocks buying/upgrading & -15% business revenue
    antiBusinessFakeNews: { cost: 2200, incomePenaltyPct: 0.20 },      // Monthly (Corrupt): -20% business revenue & anti-business News Feed stories
    backroomDeal: { kickbackPct: 0.04, taxBreakPct: 3 }                // Toggle (Corrupt): formal 3% corp tax break in exchange for 4% monthly kickback to City Funds
  },
  BUSINESS_SCALES: {
    comm: {
      1: { level: 1, label: 'Level 1 (Small Shop)', buyCost: 120000, upgradeCost: 72000, baseIncome: 1000 },
      2: { level: 2, label: 'Level 2 (Midtown Store)', buyCost: 264000, upgradeCost: 138000, baseIncome: 2200 },
      3: { level: 3, label: 'Level 3 (Commerce Hub)', buyCost: 540000, upgradeCost: 270000, baseIncome: 4500 },
      4: { level: 4, label: 'Max Level 4 (Commercial Tower)', buyCost: 1080000, upgradeCost: 0, baseIncome: 9000 }
    },
    ind: {
      1: { level: 1, label: 'Level 1 (Warehouse)', buyCost: 180000, upgradeCost: 108000, baseIncome: 1500 },
      2: { level: 2, label: 'Level 2 (Factory Works)', buyCost: 396000, upgradeCost: 210000, baseIncome: 3300 },
      3: { level: 3, label: 'Level 3 (Steel Foundry)', buyCost: 816000, upgradeCost: 402000, baseIncome: 6800 },
      4: { level: 4, label: 'Max Level 4 (Industrial Complex)', buyCost: 1620000, upgradeCost: 0, baseIncome: 13500 }
    },
    // Fallback by level
    1: { level: 1, label: 'Level 1', buyCost: 120000, upgradeCost: 72000, baseIncome: 1000 },
    2: { level: 2, label: 'Level 2', buyCost: 264000, upgradeCost: 138000, baseIncome: 2200 },
    3: { level: 3, label: 'Level 3', buyCost: 540000, upgradeCost: 270000, baseIncome: 4500 },
    4: { level: 4, label: 'Max Level 4', buyCost: 1080000, upgradeCost: 0, baseIncome: 9000 }
  },

  // Toolbar Categories
  CATEGORIES: [
    { id: 'zones', label: 'ZONING', icon: '⬡', color: '#4ade80' },
    { id: 'roads', label: 'TRANSIT', icon: '╬', color: '#38bdf8' },
    { id: 'power', label: 'POWER', icon: '⚡', color: '#facc15' },
    { id: 'civic', label: 'CIVIC', icon: '🛡', color: '#c084fc' },
    { id: 'edu', label: 'EDU & MORALE', icon: '★', color: '#f472b6' },
    { id: 'special', label: 'SPECIAL PROJECTS', icon: '🏆', color: '#f43f5e' },
    { id: 'env', label: 'ECO & WATER', icon: '❖', color: '#2dd4bf' },
    { id: 'demolish', label: 'BULLDOZE', icon: '✕', color: '#f87171' }
  ],

  // Buildable Tools & Structures
  TOOLS: {
    // ZONES (Light green for Res, Medium blue for Comm, Amber/Orange for Ind)
    zone_res: {
      id: 'zone_res',
      category: 'zones',
      name: 'Residential Zone',
      sideSign: 'APARTMENTS',
      cost: 25,
      upkeep: 0,
      powerUse: 5,
      color: '#6ee7b7', // Light green
      stroke: '#34d399',
      desc: 'Light-green zone for citizens. Evolves L1 Suburbs → L2 Apartments → L3 High-Rise. Surround any tile with 8 L3 plots at ≥90% morale for Tier-4 Condo Complex (2x pop/tax)!'
    },
    zone_comm: {
      id: 'zone_comm',
      category: 'zones',
      name: 'Commercial Zone',
      sideSign: 'BAKERY & CAFE',
      cost: 35,
      upkeep: 0,
      powerUse: 8,
      color: '#38bdf8', // Medium blue
      stroke: '#0284c7',
      desc: 'Medium-blue zone for shops & offices. Evolves L1 Bakery/Grocery/Cafe → L2 Shopping Center → L3 Downtown. Surround any tile with 8 L3 plots at ≥90% morale for Tier-4 Skyscraper!'
    },
    zone_ind: {
      id: 'zone_ind',
      category: 'zones',
      name: 'Industrial Zone',
      sideSign: 'FACTORY',
      cost: 30,
      upkeep: 0,
      powerUse: 12,
      color: '#fbbf24', // Amber
      stroke: '#f59e0b',
      desc: 'Industrial manufacturing sector. Evolves L1 Warehouses → L2 Factories → L3 Foundry. Generates tax revenue and pollution.'
    },

    // ROADS & TRANSIT
    road: {
      id: 'road',
      category: 'roads',
      name: 'City Road',
      cost: 10,
      upkeep: 1,
      powerUse: 0,
      trafficCap: 100,
      color: '#0f172a',
      stroke: '#38bdf8',
      desc: 'Standard interconnected asphalt street for cars, buses, and delivery trucks. Automatically forms bridges over rivers ($20).'
    },
    avenue: {
      id: 'avenue',
      category: 'roads',
      name: 'Main Avenue',
      cost: 25,
      upkeep: 2,
      powerUse: 1,
      trafficCap: 240,
      color: '#1e293b',
      stroke: '#00f5d4',
      desc: 'Dual-lane boulevard with median divide. Handles 2.4x traffic capacity and boosts nearby commercial flow.'
    },
    highway: {
      id: 'highway',
      category: 'roads',
      name: 'Express Highway',
      cost: 55,
      upkeep: 4,
      powerUse: 2,
      trafficCap: 500,
      color: '#1e1b4b',
      stroke: '#e879f9',
      desc: 'High-speed elevated expressway for heavy metropolitan traffic. Greatly reduces congestion across long distances.'
    },
    monorail: {
      id: 'monorail',
      category: 'roads',
      name: 'Raised Rail Track',
      cost: 40,
      upkeep: 3,
      powerUse: 3,
      trafficCap: 350,
      color: '#164e63',
      stroke: '#22d3ee',
      desc: 'Elevated rail tracks that can be built directly over roads or on open land. Connect with Railway Stations where roads and rail cross!'
    },
    bus_station: {
      id: 'bus_station',
      category: 'roads',
      name: 'Bus Station',
      sideSign: 'BUS STATION',
      cost: 160,
      upkeep: 10,
      powerUse: 8,
      trafficReductionPct: 20,
      moraleBoost: 10,
      radius: 8,
      color: '#38bdf8',
      stroke: '#00f5d4',
      desc: 'Dispatches municipal shuttle buses across an 8-tile range, lowering traffic by 20% within its coverage radius.'
    },
    railway_station: {
      id: 'railway_station',
      category: 'roads',
      name: 'Railway Station (2x2)',
      sideSign: 'RAIL STATION',
      size: 2,
      cost: 220,
      upkeep: 14,
      powerUse: 12,
      trafficCap: 350,
      trafficReductionPct: 30,
      moraleBoost: 18,
      radius: 10,
      color: '#06b6d4',
      stroke: '#22d3ee',
      desc: '2x2 entry and exit terminal for the Raised Rail system. Place over or right alongside where roads and raised rail cross!'
    },

    // POWER & ELECTRICAL
    powerline_above: {
      id: 'powerline_above',
      category: 'power',
      name: 'Pylon Power Lines',
      sideSign: 'POWER GRID',
      cost: 8,
      upkeep: 0,
      powerUse: 0,
      color: '#fef08a',
      stroke: '#eab308',
      desc: 'Above-ground electrical power lines on steel pylons. Only power lines transport electricity (roads do not transport power).'
    },
    powerline_under: {
      id: 'powerline_under',
      category: 'power',
      name: 'Underground Power Conduit',
      cost: 18,
      upkeep: 0,
      powerUse: 0,
      color: '#fde047',
      stroke: '#ca8a04',
      desc: 'Subterranean electrical cable that can go under roads, buildings, and parks to transport power across streets!'
    },
    wind_plant: {
      id: 'wind_plant',
      category: 'power',
      name: 'Wind Turbine Array',
      sideSign: 'WIND POWER',
      cost: 220,
      upkeep: 8,
      powerGen: 180,
      pollution: 0,
      color: '#67e8f9',
      stroke: '#06b6d4',
      desc: 'Clean spinning wind turbines. Generates 180 MW of clean zero-pollution electricity.'
    },
    solar_plant: {
      id: 'solar_plant',
      category: 'power',
      name: 'Solar Collector Array (2x2)',
      sideSign: 'SOLAR STATION',
      size: 2,
      cost: 420,
      upkeep: 14,
      powerGen: 380,
      pollution: 0,
      color: '#fde047',
      stroke: '#38bdf8',
      desc: '2x2 high-efficiency photovoltaic glass array. Generates 380 MW of zero-pollution power.'
    },
    coal_plant: {
      id: 'coal_plant',
      category: 'power',
      name: 'Coal Power Station (2x2)',
      sideSign: 'POWER STATION',
      size: 2,
      cost: 550,
      upkeep: 28,
      powerGen: 950,
      pollution: 75,
      radius: 6,
      color: '#f97316',
      stroke: '#ea580c',
      desc: '2x2 heavy generator with twin smokestacks. Produces 950 MW at low cost, but emits heavy pollution.'
    },
    nuclear_plant: {
      id: 'nuclear_plant',
      category: 'power',
      name: 'Nuclear Power Plant (3x3)',
      sideSign: 'NUCLEAR PLANT',
      size: 3,
      cost: 1400,
      upkeep: 65,
      powerGen: 2600,
      pollution: 8,
      radius: 4,
      color: '#22d3ee',
      stroke: '#a855f7',
      desc: '3x3 reactor complex with hyperbolic cooling tower and containment dome. Generates 2,600 MW with minimal pollution.'
    },

    // CIVIC & EMERGENCY SERVICES
    police: {
      id: 'police',
      category: 'civic',
      name: 'Police Station (2x2)',
      sideSign: 'POLICE DEPT',
      size: 2,
      cost: 280,
      upkeep: 18,
      powerUse: 15,
      crimeReduction: 85,
      radius: 9,
      color: '#3b82f6',
      stroke: '#60a5fa',
      desc: '2x2 precinct headquarters that deploys patrol cruisers and suppresses crime in a 9-tile radius.'
    },
    fire: {
      id: 'fire',
      category: 'civic',
      name: 'Fire & Rescue Station',
      sideSign: 'FIRE & RESCUE',
      cost: 240,
      upkeep: 15,
      powerUse: 12,
      moraleBoost: 12,
      crimeReduction: 20,
      radius: 8,
      color: '#ef4444',
      stroke: '#f87171',
      desc: 'Protects industrial and dense residential sectors from hazards, improving neighborhood safety and morale.'
    },
    hospital: {
      id: 'hospital',
      category: 'civic',
      name: 'General Hospital',
      sideSign: 'HOSPITAL',
      cost: 360,
      upkeep: 24,
      powerUse: 25,
      healthBoost: 90,
      moraleBoost: 18,
      radius: 10,
      color: '#10b981',
      stroke: '#34d399',
      desc: 'Provides advanced healthcare coverage in a 10-tile radius. Crucial for reaching 90%+ citizen morale and max population.'
    },
    city_hall: {
      id: 'city_hall',
      category: 'civic',
      name: 'City Hall & Plaza (2x2)',
      sideSign: 'CITY HALL',
      size: 2,
      cost: 800,
      upkeep: 35,
      powerUse: 30,
      moraleBoost: 30,
      crimeReduction: 30,
      radius: 14,
      color: '#e879f9',
      stroke: '#f0abfc',
      desc: 'Grand 2x2 civic headquarters with monument plaza. Enter City Hall from the street to access the full City Planning Map!'
    },
    news_hq: {
      id: 'news_hq',
      category: 'civic',
      name: 'City News Broadcast HQ (2x2)',
      sideSign: 'CITY NEWS',
      size: 2,
      cost: 650,
      upkeep: 20,
      powerUse: 18,
      moraleBoost: 15,
      radius: 10,
      color: '#38bdf8',
      stroke: '#7dd3fc',
      desc: '2x2 cyberpunk Broadcast Newsroom HQ. Journalists walk the streets to gather scoops & AI interviews, then return here to publish stories and bend city politics!'
    },

    // EDUCATION & ENTERTAINMENT / MORALE
    school: {
      id: 'school',
      category: 'edu',
      name: 'Public School & Playground (2x2)',
      sideSign: 'CITY SCHOOL',
      size: 2,
      cost: 220,
      upkeep: 14,
      powerUse: 10,
      moraleBoost: 22,
      healthBoost: 15,
      radius: 8,
      color: '#fb7185',
      stroke: '#fda4af',
      desc: '2x2 neighborhood school with playground. Raises residential satisfaction and commercial workforce skill.'
    },
    university: {
      id: 'university',
      category: 'edu',
      name: 'State University (2x2)',
      sideSign: 'UNI CAMPUS',
      size: 2,
      cost: 520,
      upkeep: 30,
      powerUse: 25,
      moraleBoost: 32,
      crimeReduction: 25,
      radius: 11,
      color: '#a855f7',
      stroke: '#c084fc',
      desc: 'Advanced research campus. Boosts morale, lowers crime, and accelerates Tier-3 & Tier-4 commercial/industrial upgrades.'
    },
    // SPECIAL PROJECTS
    stadium: {
      id: 'stadium',
      category: 'special',
      name: 'City Stadium (5x5)',
      sideSign: 'CITY STADIUM',
      size: 5,
      cost: 750,
      upkeep: 40,
      powerUse: 45,
      moraleBoost: 55,
      radius: 15,
      color: '#f43f5e',
      stroke: '#38bdf8',
      desc: 'Colossal 5x5 Special Project arena with flickering floodlights. Provides a massive +55 entertainment & morale boost in a 15-tile radius!'
    },

    // ECO, SCRUBBERS & WATER
    park: {
      id: 'park',
      category: 'env',
      name: 'City Park & Plaza',
      sideSign: 'CITY PARK',
      cost: 45,
      upkeep: 2,
      powerUse: 1,
      pollutionReduction: 28,
      moraleBoost: 20,
      radius: 4,
      color: '#34d399',
      stroke: '#10b981',
      desc: 'Lush trees and fountain plaza. Absorbs local pollution and makes an ideal centerpiece for a Tier-4 3x3 ring!'
    },
    scrubber: {
      id: 'scrubber',
      category: 'env',
      name: 'Air Scrubber Tower',
      sideSign: 'AIR PURIFIER',
      cost: 260,
      upkeep: 16,
      powerUse: 20,
      pollutionReduction: 85,
      radius: 7,
      color: '#2dd4bf',
      stroke: '#14b8a6',
      desc: 'Industrial air purifier. Neutralizes heavy factory and coal plant pollution in a 7-tile radius.'
    },
    water_pump: {
      id: 'water_pump',
      category: 'env',
      name: 'Water Pumping Station',
      sideSign: 'WATER WORKS',
      cost: 180,
      upkeep: 10,
      powerUse: 10,
      healthBoost: 25,
      pollutionReduction: 20,
      radius: 6,
      color: '#0ea5e9',
      stroke: '#38bdf8',
      desc: 'Requires a water square (river or lake) within its 6-tile range to operate! Connect Underground Water Pipes to deliver water across the city.'
    },
    water_pipe: {
      id: 'water_pipe',
      category: 'env',
      name: 'Underground Water Pipe',
      cost: 12,
      upkeep: 0,
      powerUse: 0,
      color: '#38bdf8',
      stroke: '#0284c7',
      desc: 'Subterranean water pipe that runs under roads, buildings, and water to deliver clean water from an active Water Pumping Station.'
    },

    // DEMOLISH
    demolish: {
      id: 'demolish',
      category: 'demolish',
      name: 'Demolish / Bulldoze',
      cost: 5,
      upkeep: 0,
      color: '#ef4444',
      stroke: '#f87171',
      desc: 'Clears buildings, roads, raised rail, or underground power/water conduits on the selected tile.'
    }
  },

  // Data Overlays (Mayor Municipal Overlays vs Business Man Investment Overlays)
  OVERLAYS: [
    { id: 'none', name: 'Normal View', key: '1', color: '#38bdf8' },
    { id: 'power', name: 'Electrical Grid', key: '2', color: '#facc15' },
    { id: 'water', name: 'Water View', key: '3', color: '#0ea5e9' },
    { id: 'pollution', name: 'Pollution', key: '4', color: '#a3e635' },
    { id: 'crime', name: 'Crime Rate', key: '5', color: '#f87171' },
    { id: 'traffic', name: 'Traffic Flow', key: '6', color: '#fb923c' },
    { id: 'health', name: 'Healthcare', key: '7', color: '#34d399' },
    { id: 'morale', name: 'Entertainment / Morale', key: '8', color: '#e879f9' }
  ],

  BUSINESS_OVERLAYS: [
    { id: 'none', name: 'For Sale', key: '1', color: '#ffffff' },
    { id: 'biz_upgradable', name: 'Upgradable', key: '2', color: '#fb923c' },
    { id: 'biz_owned', name: 'Owned', key: '3', color: '#4ade80' }
  ],

  // Police Chief Configuration (Two Currencies: Uncapped Credibility + Personal Funds)
  POLICE_CHIEF: {
    startingFunds: 5000,
    startingCredibility: 100,           // Uncapped Credibility currency
    monthlySalary: 1200,
    officersPerStation: 6,
    patrolRadius: 6,
    patrolSweepRadius: 3,               // Moving patrol cruiser sweeps road + adjacent blocks (radius 3)
    patrolTilesPerDay: 5.0,             // Road tiles traversed per in-game day along plotted beat loop
    patrolDurationDays: 7,              // 1 week of 85% crime suppression after a patrol passes
    patrolCrimeReduction: 0.85,
    investigationRadius: 6,
    stageFieldDays: [4, 5, 5],          // In-game days detective works in the field per stage (scaled by effectiveness)
    repeatOffenderRadius: 10,           // Radius ~10 city squares
    repeatOffenderCrimeReduction: 0.20, // 20% crime reduction when jailed
    repeatOffenderDurationDays: 720,    // 2 in-game years (24 months * 30 days)
    bribeCrimeHeatDays: 21,             // Taking a bribe emboldens local offenders for 3 weeks
    failedStingHeatDays: 14,            // Blown Stage 3 sting sparks 2 weeks of local crime heat
    fullEffDist: 6,                     // 100% effectiveness within 6 squares of operational station
    effDecayPerTile: 0.025,             // Lowers smoothly with distance from nearest station
    minEffectiveness: 0.25,
    // Precinct Oversight & Most Wanted Crises
    oversightFailMonthsTrigger: 3,      // 3 consecutive Grade F months triggers City Council No-Confidence Hearing
    oversightDefendCredCost: 200,       // Clean Chief defends record with ★ Credibility
    oversightBribeFundsCost: 15000,     // Corrupt Chief bribes councilors with $ Funds
    mostWantedCrimeThreshold: 45,       // Spawn Most Wanted Syndicate boss case when city crime > 45%
    corruptionCrimeSurgePct: 0.20,      // +20% citywide crime when corruption reports leak/fail
    corruptionCrimeSurgeMonths: 6,
    bmCorruptFailureLossPct: 0.15,      // -15% Business Man income for 6 months on corrupt failures/exposures
    bmCorruptFailureLossMonths: 6
  },

  // Police Chief Precinct Upgrades (Single-Currency: Buy with ★ Credibility OR $ Personal Funds)
  POLICE_UPGRADES: {
    interceptorCruisers: {
      id: 'interceptorCruisers',
      name: 'Interceptor Patrol Cruisers',
      credCost: 300,
      cashCost: 18000,
      patrolSpeedBonus: 1.5,            // +1.5 tiles/day patrol loop speed
      desc: 'Upgrades patrol fleet speed (+1.5 tiles/day) so beats cover wider city loops inside 7 days.'
    },
    forensicsLab: {
      id: 'forensicsLab',
      name: 'Cyber-Forensics Lab',
      credCost: 400,
      cashCost: 24000,
      stageDaysReduction: 1,            // -1 field day per detective stage ([4,5,5] -> [3,4,4])
      desc: 'Cuts detective field turnaround by 1 day per case stage across all precincts.'
    },
    dispatchGrid: {
      id: 'dispatchGrid',
      name: 'Citywide Dispatch Grid',
      credCost: 500,
      cashCost: 30000,
      fullEffDistBonus: 3,              // +3 tiles full-effectiveness radius (6 -> 9)
      desc: 'Expands 100% precinct effectiveness radius by +3 city squares around every operational station.'
    }
  },

  // Police Chief Inter-Role Influence (Exclusively Credibility OR Exclusively Personal Funds)
  POLICE_INFLUENCE: {
    actionCooldownMonths: 6,            // Shared 6-month cooldown on Investigate / Plant Evidence per target
    plantBackfireChance: 0.20,          // 20% chance Plant Evidence leaks -> +20% citywide crime + -40 ★
    lobbyFailMomentum: 0.05,            // +5% cumulative lobby chance per failed attempt (resets on build)
    // Mayor Tab — Clean (Credibility ONLY)
    endorseMayor: { credMonthly: 120, voteBonus: 5, lobbyBonus: 0.10, monthlyGrant: 500 },
    lobbyStationCred: { credCost: 1000, baseChance: 0.10, sameAlignMult: 3 },
    investigateMayor: { credCost: 250, badPressMonths: 6, votePenalty: 15, impeachIneligibleChance: 0.20 },
    // Mayor Tab — Corrupt (Personal Funds ONLY)
    buryCityHallTips: { monthlyIncome: 2500 },
    lobbyStationFunds: { cashCost: 50000, baseChance: 0.10, sameAlignMult: 3 },
    plantEvidenceMayor: { cashCost: 15000, badPressMonths: 6, votePenalty: 15, impeachIneligibleChance: 0.20 },
    // Business Man Tab — Clean (Credibility ONLY)
    commercialEscorts: { credMonthly: 80, profitBoostPct: 0.12, commPatrolBonus: 0.15, gradeASRebateCred: 20 },
    investigateBusiness: { credCost: 180, profitLossMonths: 6, profitLossPct: 0.20, finePerBiz: 3000, shutdownChance: 0.35 },
    // Business Man Tab — Corrupt (Personal Funds ONLY)
    protectionPact: { baseMonthlyIncome: 2000, perCorruptBizIncome: 400 },
    plantEvidenceBusiness: { cashCost: 12000, profitLossMonths: 6, profitLossPct: 0.20, finePerBiz: 3000, shutdownChance: 0.35, maxTargets: 4 },
    // Mayor Anti-Police-Chief No-Confidence Vote
    mayorNoConfidence: { cityCost: 6000, cooldownMonths: 12, baseSuccessChance: 0.30 }
  },

  POLICE_OVERLAYS: [
    { id: 'crime', name: 'Crime & Dispatch Map', key: '1', color: '#f43f5e' },
    { id: 'patrols', name: 'Patrol Coverage (7d)', key: '2', color: '#38bdf8' },
    { id: 'investigations', name: 'Investigations & Crackdowns', key: '3', color: '#c084fc' }
  ],

  // Wild Card Journalist Configuration (Street-First Reporting + Carry-Over Pivots + 3x Media Mogul Kingmaker)
  JOURNALIST: {
    startingFunds: 2500,
    startingTrust: 100,                 // Uncapped Trust (★) currency
    monthlyStipend: 800,
    maxNotebookLeads: 5,
    editionCooldownDays: 10,
    // Career Carry-Over Pivot Thresholds
    pivotChiefTrust: 10000,             // 10,000 ★ Trust -> Apply to become Police Chief (carries Trust -> Credibility!)
    pivotBizCash: 500000,               // $500,000 Cash -> Become Business Man (carries full Cash!)
    // Media Mogul / Paragon Unlock Thresholds (3x pivot thresholds!)
    mogulTrust: 30000,                  // 3x 10,000 ★ = 30,000 ★ Trust (Paragon of the Community)
    mogulCash: 1500000,                 // 3x $500,000 = $1,500,000 Cash (Shadow Media Mogul)
    // 3 Newsroom Network Growth Tiers (Single-Currency: Buy with ★ Trust OR $ Cash)
    networkTiers: [
      { tier: 1, name: 'Street Freelancer Desk', trustMult: 1.0, cashMult: 1.0, credCost: 0, cashCost: 0 },
      { tier: 2, name: 'City Gazette Bureau', trustMult: 1.8, cashMult: 1.8, credCost: 2200, cashCost: 85000 },
      { tier: 3, name: 'Cyber Holo-News Network', trustMult: 3.0, cashMult: 3.0, credCost: 6500, cashCost: 240000 }
    ],
    // Multi-Hotspot Funnel Investigative Story Chains & Non-Compounding Base % Stacking
    storyImpactStep: 0.03,              // ±3% base modifier per published story (additive, non-compounding)
    storyImpactCap: 0.30,               // Caps multiplier to 0.70x - 1.30x (10 stories)
    annualMaxCarryover: 0.09,           // Yearly rollover cuts max stack to 0.91x - 1.09x (0, ±0.03, ±0.06, ±0.09)
    maxReadyStories: 10,
    storyBaseTrust: 260,                // Awarded ONLY on Moral publication (x Network Tier)
    storyBaseCash: 15000,               // Awarded ONLY on Corrupt publication (x Network Tier)
    exclusiveInterviewBaseTrust: 420,
    exclusiveInterviewBaseCash: 25000,
    storyStageRanges: {
      1: [3, 5],                        // Clue 1: randomly 3 to 5 leads spread across the city
      2: [2, 4],                        // Clue 2: randomly 2 to 4 corroborating leads
      3: [1, 2]                         // Finish: randomly 1 or 2 final proofs to close the story
    },
    storyBeats: {
      mayor: {
        topic: 'mayor',
        label: 'City Hall Beat',
        icon: '🏛',
        color: '#facc15',
        titles: [
          'Municipal Budget Trail',
          'City Hall Zoning & Permits',
          'Public Works Contract Review',
          'Tax Policy & Civic Promises'
        ],
        steps: [
          'Talk to local residents and civic staff about City Hall services and tax priorities.',
          'Cross-check municipal contractor records, permits, and neighborhood feedback.',
          'Verify the final budget & policy ledger at City Hall and key civic hubs.'
        ],
        stageItems: {
          1: ['Resident Petition', 'Tax Assessment Notice', 'Utility Complaint', 'Council Flyer', 'Neighborhood Tip'],
          2: ['Contractor Invoice', 'Zoning Permit Filing', 'Vendor Bid Sheet', 'Budget Memo'],
          3: ['City Hall Ledger', 'Mayoral Audit File']
        }
      },
      businessman: {
        topic: 'businessman',
        label: 'Corporate Beat',
        icon: '💼',
        color: '#38bdf8',
        titles: [
          'Corporate Margin Audit',
          'Supply Chain & Labor Conditions',
          'Commercial District Expansion',
          'Factory Compliance & Profits'
        ],
        steps: [
          'Gather initial workplace tips, receipts, and dockside notes across business districts.',
          'Trace shipping manifests, smog logs, and payroll sheets across a second wave of sites.',
          'Verify the final executive books and filings at flagship corporate holdings.'
        ],
        stageItems: {
          1: ['Employee Tip', 'Storefront Receipt', 'Shift Schedule', 'Customer Report', 'Loading Dock Note'],
          2: ['Shipping Manifest', 'Smog Sensor Log', 'Payroll Ledger', 'Supplier Contract'],
          3: ['Executive Books', 'Corporate Tax Filing']
        }
      },
      crime: {
        topic: 'crime',
        label: 'Precinct & Street Beat',
        icon: '🚓',
        color: '#f43f5e',
        titles: [
          'Neighborhood Patrol Response',
          'Precinct Case-File Audit',
          'Street Safety & Enforcement',
          'Night-Shift Dispatch Accountability'
        ],
        steps: [
          'Collect eyewitness accounts, call logs, and camera leads across street blocks.',
          'Verify patrol gaps, cruiser logs, and street informant reports in affected sectors.',
          'Confirm final enforcement records and case archives near Precinct HQ.'
        ],
        stageItems: {
          1: ['Witness Statement', '911 Call Log', 'Alley Cam Footage', 'Shopkeeper Report', 'Street Evidence'],
          2: ['Patrol Gap Report', 'Cruiser GPS Trace', 'Incident Blotter', 'Informant Tip'],
          3: ['Precinct Case Archive', 'Dispatch Command Log']
        }
      }
    },
    // Story & Wild Card Influence Modifiers
    mayorHelpVoteBonus: 10,             // +10% election vote boost for Mayor (6 mo)
    mayorHurtVotePenalty: 15,           // -15% election vote hit on Mayor (6 mo)
    bizHelpProfitPct: 0.15,             // +15% Business Man profit boost (6 mo)
    bizHurtProfitPct: 0.20,             // -20% Business Man profit loss (6 mo)
    policeHelpCrimePct: 0.15,           // -15% citywide crime (citizens cooperate with police, 6 mo)
    policeHurtCrimePct: 0.15,           // +15% citywide crime (fearmongering & distrust, 6 mo)
    // Costs for direct Newsroom Influence Actions (Clean ★ Trust ONLY vs Corrupt $ Cash ONLY)
    mayorSpotlightCost: 300,
    mayorExposeCost: 450,
    mayorPuffIncomeMonthly: 3000,
    mayorHitPieceCost: 18000,
    bizFeatureCost: 250,
    bizWatchdogCost: 400,
    bizGreenwashIncomeMonthly: 3500,    // Halves corrupt factory pollution morale penalty!
    bizSmearCost: 15000,
    policeProfileCost: 250,
    policeAccountabilityCost: 400,
    policeFearmongerBurstCash: 18000,   // Big ad payout + spikes crime panic!
    policeBuryScandalIncomeMonthly: 2500,
    // Media Mogul Shadow Kingmaker Directives (Always visible, greyed out until 30k ★ OR $1.5M!)
    kingmakerMayorTrustCost: 2500,
    kingmakerMayorCashCost: 100000,
    kingmakerChiefTrustCost: 2000,
    kingmakerChiefCashCost: 80000,
    kingmakerCooldownMonths: 12
  },

  JOURNALIST_OVERLAYS: [
    { id: 'beat_mayor', name: 'City Hall Beat', key: '1', color: '#facc15' },
    { id: 'beat_businessman', name: 'Corporate Beat', key: '2', color: '#38bdf8' },
    { id: 'beat_crime', name: 'Precinct & Street Beat', key: '3', color: '#f43f5e' }
  ]
};

window.CONFIG = CONFIG;
