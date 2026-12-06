// 3-Stage Deductive Investigation Logic Puzzle Library for Police Chief Mode
// Structure per case:
//   Tab 1 (Stage 1): Detective Initial Report + Clue #1 -> 3 choices (2 succeed, 1 fails)
//   Tab 2 (Stage 2): Detective Follow-Up + Clue #2      -> 3 choices (2 succeed, 1 fails)
//   Tab 3 (Stage 3): Final Breakthrough + Clue #3       -> 3 final strategies (ONLY 1 succeeds, 2 fail)
//   Tab 4 (Stage 4): Verdict Showdown                   -> Arrest/Jail vs. Confront & Take Bribe

const POLICE_CASE_TEMPLATES = {
  repeat_offender: [
    {
      templateId: 'ro_dockside_ghosts',
      offenderLabel: 'The Dockside Ghost Crew',
      title: 'Repeat Offenders: The Dockside Ghost Crew',
      stage1: {
        brief: 'Chief, witnesses at {sector} saw masked burglars hit three storefronts in ten minutes—all using a rusted white box van with a rattling muffler, never a car. No locks were picked; every rear steel door was pried open with a hydraulic spreader.',
        clue: 'CLUE #1: Crew uses a noisy white box van and forces rear steel doors with a hydraulic tool—never lockpicks.',
        options: [
          {
            id: 's1_a',
            label: 'Canvas Late-Night Repair Garages for a White Box Van',
            detail: 'Check local mechanics for a white van with exhaust trouble and heavy hydraulic gear.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Trace Hydraulic Spreader Purchases & Tool Rentals',
            detail: 'Pull rental logs and industrial hardware receipts for heavy hydraulic spreaders.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Sweep Known Master Locksmiths & Lockpick Fences',
            detail: 'Interrogate covert locksmiths who sell precision tension wrenches and bump keys.',
            ok: false,
            failReason: 'Dead end! Clue #1 explicitly noted no locks were picked—they pried doors with a hydraulic spreader. The crew vanished while we chased locksmiths.'
          }
        ]
      },
      stage2: {
        brief: 'Good call, Chief—that lead paid off! We tracked the van to a blind alley off {sector}. A night janitor overheard the crew argue: they refuse to touch digital electronics because of GPS trackers, only hauling boxed liquor and copper piping—and they only move cargo when the rain starts so street cameras blur.',
        clue: 'CLUE #2: Crew only steals non-GPS goods (liquor & copper) and strictly operates during rainy nights.',
        options: [
          {
            id: 's2_a',
            label: 'Audit Scrap Yards & Cash-Only Beverage Wholesalers',
            detail: 'Watch unlicensed metal recyclers and back-room liquor buyers for sudden bulk deliveries.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Cross-Reference Past Rainstorm Dates with Rear-Alley Break-Ins',
            detail: 'Map their exact storm-night pattern to predict which delivery depot they hit next.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Plant GPS-Tracked Smartphones as Bait in Front Display Windows',
            detail: 'Leave high-end phones in glass storefronts to ping their hideout.',
            ok: false,
            failReason: 'Busted lead! Clue #2 established they refuse to touch GPS electronics and hit rear steel doors, not front displays. They spotted the trap and relocated.'
          }
        ]
      },
      stage3: {
        brief: 'We have their next target nailed down near {sector}, Chief! An informant confirmed the white box van is idling behind the wholesale depot right now, waiting for tonight\'s 2:00 AM thunderstorm to roll in before they load up copper coils through the rear bay door. Give us the final takedown order!',
        clue: 'CLUE #3: Next hit is tonight at 2:00 AM during the thunderstorm at the depot\'s rear loading bay.',
        options: [
          {
            id: 's3_a',
            label: 'Storm-Night Rear-Bay Ambush at 2:00 AM Blocking the Van',
            detail: 'Hide cruisers inside the rear alley at 2:00 AM during the storm, wait for the hydraulic spreader on the back door, and box in the white van.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Broad-Daylight Front-Entrance Raid at 1:00 PM',
            detail: 'Send SWAT through the depot front doors during sunny lunch hours to catch them scouting.',
            ok: false,
            failReason: 'Sting blown! Clues #2 & #3 proved the crew only moves at 2:00 AM during rainstorms at the rear loading bay. The daylight raid hit an empty warehouse and tipped them off.'
          },
          {
            id: 's3_c',
            label: 'Wait for a GPS Signal from Stolen Electronics Before Moving In',
            detail: 'Hold units back until stolen laptops or phones transmit from their safehouse.',
            ok: false,
            failReason: 'Sting blown! Clue #2 confirmed they never steal GPS electronics—they hauled off the copper and vanished into the storm while units waited for a ping that never came.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'The Ghost Crew is boxed in behind the loading bay with the white van full of copper coils and the hydraulic spreader in hand. Jailing them clears this syndicate out of {sector} for 2 full years!',
        bribeOfferFlavor: 'Their ringleader slides an unmarked duffel of cash across the hood: "Look the other way for five minutes, Chief, and nobody gets hurt—and your private fund gets a lot heavier."'
      }
    },
    {
      templateId: 'ro_midnight_chopshop',
      offenderLabel: 'Metrovale Chop-Shop Ring',
      title: 'Repeat Offenders: Metrovale Chop-Shop Ring',
      stage1: {
        brief: 'Chief, a string of luxury commuter sedans vanished near {sector}. Every theft happened in underground parking decks—never curbside streets—and security footage shows the thieves towing cars silently with an electric flatbed, not hotwiring ignitions.',
        clue: 'CLUE #1: Thieves steal cars only from underground garages using a quiet electric flatbed—never hotwiring.',
        options: [
          {
            id: 's1_a',
            label: 'Check Underground Garage Gate Logs for Unregistered Flatbeds',
            detail: 'Pull clearance-bar and entry camera logs from nearby underground decks.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Trace Commercial Electric Tow-Rig Charging Stations',
            detail: 'Inspect industrial high-voltage chargers capable of powering heavy electric flatbeds.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Stake Out Curbside Street Parking for Teenage Hotwire Crews',
            detail: 'Watch open street blocks for slim-jim tools and smashed steering columns.',
            ok: false,
            failReason: 'Wrong trail! Clue #1 confirmed they only target underground garages with an electric flatbed, never hotwiring curbside cars. The ring dismantled three more sedans untouched.'
          }
        ]
      },
      stage2: {
        brief: 'Your directive worked, Chief! Gate logs pinned down a rented electric flatbed operating out of {sector}. Tire residue shows blue industrial epoxy dust—the kind used only on warehouse bay floors—and the parts aren\'t sold locally; they\'re crated for dawn freight departures.',
        clue: 'CLUE #2: Chop shop has blue epoxy warehouse flooring and ships crated parts out right at dawn.',
        options: [
          {
            id: 's2_a',
            label: 'Inspect Industrial Warehouses with Blue Epoxy Floors near {sector}',
            detail: 'Cross-reference commercial lease records for recently painted epoxy service bays.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Monitor Pre-Dawn Freight Outbound Manifests',
            detail: 'Flag suspicious auto-part crates scheduled for 5:00 AM loading.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Raid Local Used-Car Dealerships Selling Intact Vehicles',
            detail: 'Check open-air car lots for resold stolen sedans during afternoon hours.',
            ok: false,
            failReason: 'Dead end! Clue #2 showed the cars are stripped into crates for dawn freight, not resold intact on local lots. The crew got spooked and cleared out.'
          }
        ]
      },
      stage3: {
        brief: 'Breakthrough, Chief! We isolated Bay 9 near {sector}—blue epoxy floor, electric flatbed parked inside, and three stripped sedans currently being packed into crates for the 5:30 AM freight truck. How do we execute the final bust?',
        clue: 'CLUE #3: Bay 9 holds the electric flatbed and stripped parts; the freight truck arrives at 5:30 AM sharp.',
        options: [
          {
            id: 's3_a',
            label: 'Execute a 5:15 AM Warrant Raid on Bay 9 Right Before Crate Loading',
            detail: 'Seal Bay 9\'s roll-up doors at 5:15 AM while the crew, electric flatbed, and stripped crates are all inside.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Wait Until Noon and Pull Over Curbside Sedans on Main Street',
            detail: 'Run random license plate checks on midday street traffic.',
            ok: false,
            failReason: 'Sting blown! By noon the 5:30 AM freight truck had already hauled the crates out of the city, leaving Bay 9 spotless.'
          },
          {
            id: 's3_c',
            label: 'Cut Power to Local Used-Car Lots Tonight at 9:00 PM',
            detail: 'Stage a decoy raid at retail dealerships far from the industrial bay.',
            ok: false,
            failReason: 'Sting blown! Clues #2 & #3 proved the ring operates out of Bay 9 for dawn freight, not retail car lots. They packed up and fled.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'Bay 9 is locked down! Your officers caught the entire Chop-Shop Ring red-handed with the electric flatbed and tagged crates. Jailing them slashes crime across a 10-square radius for 2 years!',
        bribeOfferFlavor: 'The chop-shop boss wipes grease off his hands and smiles: "Every crate here is worth forty grand, Chief. Take a clean cut now and we\'ll pretend Bay 9 was just an empty lease."'
      }
    },
    {
      templateId: 'ro_neon_extortion',
      offenderLabel: 'Neon Alley Protection Racket',
      title: 'Repeat Offenders: Neon Alley Protection Racket',
      stage1: {
        brief: 'Chief, five shopkeepers around {sector} reported extortion threats. The enforcers never use phones or leave written notes—the same two men walk in wearing red leather jackets every Tuesday evening and demand cash in person.',
        clue: 'CLUE #1: Two enforcers in red leather jackets collect extortion money in person on Tuesday evenings—no phones or notes.',
        options: [
          {
            id: 's1_a',
            label: 'Place Plainclothes Officers Inside Shops on Tuesday Evening',
            detail: 'Wait discreetly behind counters on Tuesday night to photograph the two red-jacket enforcers.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Pull Sidewalk Street-Cam Footage Around {sector} from Past Tuesdays',
            detail: 'Track where the two red-jacket suspects walk immediately after leaving the shops.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Subpoena Telecom Wiretaps & Handwriting Forensics Labs',
            detail: 'Intercept text messages and analyze extortion ransom notes.',
            ok: false,
            failReason: 'Dead end! Clue #1 clearly noted they never use phones or written notes—everything is done in person on Tuesdays. The crew caught wind of the investigation and went underground.'
          }
        ]
      },
      stage2: {
        brief: 'Solid instinct, Chief! Our surveillance tailed the two enforcers from {sector} straight to a backroom billiards hall. A nervous bartender tipped us off: the enforcers hand their cash bags directly to the syndicate boss in the cellar, and the boss never steps foot inside the retail shops himself.',
        clue: 'CLUE #2: Enforcers deliver Tuesday cash bags directly to the racket boss in the billiards hall cellar.',
        options: [
          {
            id: 's2_a',
            label: 'Mark Serial Numbers on Tuesday Shop Cash Before Collection',
            detail: 'Give cooperative shopkeepers UV-marked bills so the cash can be traced directly into the boss\'s hands.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Stake Out the Billiards Hall Cellar Entrance on Tuesday Night',
            detail: 'Document the exact handoff time when the red-jacket enforcers enter the basement.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Wait for the Racket Boss to Personally Threaten a Shopkeeper',
            detail: 'Hold off all arrests until the boss walks into a storefront himself.',
            ok: false,
            failReason: 'Dead end! Clue #2 confirmed the boss never visits retail shops—he stays in the billiards cellar. Weeks passed and witnesses backed out.'
          }
        ]
      },
      stage3: {
        brief: 'Everything is aligned, Chief! Tonight is Tuesday. The shopkeepers around {sector} handed over UV-marked bills twenty minutes ago, and our spotter just saw both red-jacket enforcers walk down into the billiards hall cellar where the boss is counting the take. What\'s the final play?',
        clue: 'CLUE #3: UV-marked Tuesday cash is inside the billiards cellar with the enforcers and boss right now.',
        options: [
          {
            id: 's3_a',
            label: 'Raid the Billiards Hall Cellar Immediately & Seize the Marked Cash',
            detail: 'Hit both cellar exits right now to catch the boss and enforcers holding the UV-marked extortion money.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Arrest Only the Enforcers Tomorrow Morning & Skip the Cellar',
            detail: 'Let tonight pass and pick up the two street guys separately on Wednesday.',
            ok: false,
            failReason: 'Sting blown! By Wednesday morning the cash was laundered and the racket boss had vanished with zero evidence tying him to the extortion.'
          },
          {
            id: 's3_c',
            label: 'Wait for a Phone Wiretap Confession Before Entering the Hall',
            detail: 'Stay outside until the boss calls a shopkeeper over a tapped line.',
            ok: false,
            failReason: 'Sting blown! Clue #1 proved this syndicate never uses phones! The boss left out the back alley while units waited for a call.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'Direct hit in the billiards cellar! The racket boss and both enforcers are in cuffs with UV-marked bills glowing on the table. Jailing them protects {sector} for 2 years!',
        bribeOfferFlavor: 'The syndicate boss taps a thick stack of unmarked bills in his coat: "Shopkeepers pay us for peace, Chief. Let me walk out the back stairwell and this envelope funds your private accounts."'
      }
    },
    {
      templateId: 'ro_vault_breakers',
      offenderLabel: 'Rooftop Vault-Breaker Crew',
      title: 'Repeat Offenders: Rooftop Vault-Breaker Crew',
      stage1: {
        brief: 'Chief, a high-skill burglary crew hit two commercial safes near {sector}. No street alarms tripped because they dropped through skylight vents from neighboring rooftops using climbing harnesses and thermal lances—never touching ground-floor doors.',
        clue: 'CLUE #1: Crew enters strictly through rooftop skylights with climbing gear and thermal lances—ignoring street doors.',
        options: [
          {
            id: 's1_a',
            label: 'Inspect Adjoining Rooftops for Anchor Marks & Burned Slag',
            detail: 'Sweep roof hatches and AC units near {sector} for climbing rope scuffs and thermal residue.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Trace Thermal Lance Oxygen Cylinders & Rappelling Gear Sales',
            detail: 'Query industrial welding suppliers and mountaineering outfitters for cash bulk buyers.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Dust Ground-Floor Sidewalk Door Handles for Crowbar Marks',
            detail: 'Focus forensics strictly on street-level entryways and basement grates.',
            ok: false,
            failReason: 'Dead end! Clue #1 established they drop in from rooftop skylights and never touch ground-floor doors. Rain washed away the roof evidence while we checked sidewalks.'
          }
        ]
      },
      stage2: {
        brief: 'Smart order, Chief! Roof forensics found fresh orange nylon fibers and a dropped blueprint showing they always strike during the 11:00 PM building power-test window when skylight motion sensors reset—and they escape across the elevated skywalk toward the east garage.',
        clue: 'CLUE #2: Crew strikes during the 11:00 PM sensor-reset window and escapes across the rooftop skywalk.',
        options: [
          {
            id: 's2_a',
            label: 'Pull Upcoming 11:00 PM Commercial Power-Test Schedules',
            detail: 'Identify which vault-equipped building near {sector} runs its sensor reset tonight.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Place Silent Thermal Cameras Along the Rooftop Skywalk',
            detail: 'Monitor the elevated escape bridge without alerting the crew.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Station Uniformed Patrols Only on the Ground Lobby at 2:00 PM',
            detail: 'Guard daytime lobby traffic and ignore nighttime rooftops.',
            ok: false,
            failReason: 'Dead end! Clue #2 showed they operate at 11:00 PM on rooftops and escape over the skywalk. They slipped past the daytime lobby watch completely.'
          }
        ]
      },
      stage3: {
        brief: 'We got \'em pinned, Chief! The Nexus Credit office at {sector} runs its 11:00 PM sensor reset tonight, and our rooftop thermal cam just caught three climbers strapping into harnesses on the adjacent roof! Give the final call!',
        clue: 'CLUE #3: Three climbers are prepping on the roof right now for the 11:00 PM skylight drop and skywalk escape.',
        options: [
          {
            id: 's3_a',
            label: 'Seal the Rooftop Skywalk & Drop Tactical Units on the Roof at 11:00 PM',
            detail: 'Block their skywalk escape route and trap them on the roof as they breach the skylight at 11:00 PM.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Lock the Ground-Floor Lobby Doors and Wait Until Morning',
            detail: 'Assume they will walk out the street lobby at sunrise.',
            ok: false,
            failReason: 'Sting blown! Clues #1 & #2 proved they never use ground doors—they cut the vault and escaped right across the unguarded rooftop skywalk.'
          },
          {
            id: 's3_c',
            label: 'Blast Sirens on the Street at 10:30 PM to Scare Them Down',
            detail: 'Roll marked cruisers with full sirens up to the curb early.',
            ok: false,
            failReason: 'Sting blown! Rolling sirens 30 minutes early warned the climbers before they even touched the skylight, letting them flee empty-handed with zero charges.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'Clean rooftop sweep! The Vault-Breaker Crew is surrounded on the skywalk with thermal lances and uncut bonds. Jailing them puts a 2-year -20% crime shield over {sector}!',
        bribeOfferFlavor: 'The crew leader unzips a pouch of untraceable bearer certificates: "No violence, Chief—just step off the skywalk and ten grand in bearer paper is yours."'
      }
    },
    {
      templateId: 'ro_transit_smugglers',
      offenderLabel: 'Transit Tunnel Smuggling Ring',
      title: 'Repeat Offenders: Transit Tunnel Smuggling Ring',
      stage1: {
        brief: 'Chief, contraband is flooding {sector}, yet our highway roadblocks haven\'t caught a single truck. Dockworkers swear the smugglers bypass roads entirely by hiding crates inside maintenance railcars on the commuter line after the last passenger train.',
        clue: 'CLUE #1: Smugglers bypass highways completely, moving contraband on late-night rail maintenance cars.',
        options: [
          {
            id: 's1_a',
            label: 'Audit Overnight Rail Maintenance Dispatch Logs',
            detail: 'Check which unscheduled utility railcars rolled past {sector} after midnight.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Interview Night-Shift Signal Operators Along the Rail Line',
            detail: 'Find out who has been overriding track switches after passenger service closes.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Set Up Heavy Highway Weigh-Station Roadblocks for Semi-Trucks',
            detail: 'Search every eighteen-wheeler on the surface avenues during rush hour.',
            ok: false,
            failReason: 'Dead end! Clue #1 explicitly warned they bypass highways completely using overnight rail maintenance cars. Smugglers cleared the tracks while we stopped innocent trucks.'
          }
        ]
      },
      stage2: {
        brief: 'Right on target, Chief! Signal logs revealed a rogue maintenance car stopping for exactly eight minutes at the abandoned Junction-4 siding near {sector} every Friday at 1:30 AM—and the crew uses handheld green flashlights to signal the unloading van.',
        clue: 'CLUE #2: Rogue railcar unloads at Junction-4 siding every Friday at 1:30 AM using green signal lights.',
        options: [
          {
            id: 's2_a',
            label: 'Scout Access Roads & Sightlines Around Junction-4 Siding',
            detail: 'Map covert positions around the abandoned siding before Friday night.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Place an Undercover Spotter Near the Junction-4 Track Switch',
            detail: 'Confirm the green flashlight signal and railcar arrival at 1:30 AM Friday.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Board Daytime Commuter Passenger Trains Searching Briefcases',
            detail: 'Check commuter luggage during the 8:00 AM morning rush.',
            ok: false,
            failReason: 'Dead end! Clue #1 & #2 proved shipments move on maintenance cars at 1:30 AM Friday, not daytime passenger trains. Commuters were furious and the ring paused operations.'
          }
        ]
      },
      stage3: {
        brief: 'It\'s Friday 1:25 AM at Junction-4 near {sector}, Chief! The unscheduled maintenance railcar just rolled onto the siding, and someone by the fence flashed a green light twice. What\'s the final takedown order?',
        clue: 'CLUE #3: The rogue maintenance car and unloading crew are active at Junction-4 right now (Friday 1:25 AM).',
        options: [
          {
            id: 's3_a',
            label: 'Box In Junction-4 Siding & Seize the Railcar Mid-Unload Now',
            detail: 'Converge silently on Junction-4 as the crates come off the maintenance railcar, blocking both track and alley.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Divert Units to Highway Toll Booths Four Miles Away',
            detail: 'Hope the smugglers switch to highway semi-trucks tonight.',
            ok: false,
            failReason: 'Sting blown! Clues #1–#3 proved the contraband was right there on the Junction-4 rail siding—they unloaded cleanly and disappeared.'
          },
          {
            id: 's3_c',
            label: 'Wait Until Saturday Afternoon to Inspect the Empty Siding',
            detail: 'Avoid night operations and look for leftover footprints tomorrow.',
            ok: false,
            failReason: 'Sting blown! Waiting until Saturday afternoon let the entire Friday 1:30 AM shipment vanish without a trace.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'Junction-4 is secured! Your officers seized the entire contraband railcar and arrested the smuggling ring. Jailing them delivers a 2-year -20% crime reduction around {sector}!',
        bribeOfferFlavor: 'The smuggling coordinator whispers behind the railcar: "One missed inspection report, Chief, and our syndicate transfers a hefty cash bonus straight to you."'
      }
    },
    {
      templateId: 'ro_chem_peddlers',
      offenderLabel: 'Back-Alley Chem Syndicate',
      title: 'Repeat Offenders: Back-Alley Chem Syndicate',
      stage1: {
        brief: 'Chief, street crime around {sector} spiked after an illicit chem lab started operating nearby. Chemical tests show the batches contain sweet almond-scented solvent—produced only in temperature-controlled cold storage, never outdoors or in hot basements.',
        clue: 'CLUE #1: Lab uses almond-scented solvent requiring refrigerated cold-storage rooms—never hot basements.',
        options: [
          {
            id: 's1_a',
            label: 'Check Vacant Cold-Storage & Meat-Locker Leases near {sector}',
            detail: 'Pull utility bills for refrigerated commercial units drawing heavy overnight cooling power.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Trace Bulk Almond-Solvent Drum Deliveries',
            detail: 'Follow wholesale chemical distributor invoices delivered within 6 blocks.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Raid Boiler Rooms & Steam-Heated Tenement Basements',
            detail: 'Search the hottest furnace basements in residential apartments.',
            ok: false,
            failReason: 'Dead end! Clue #1 confirmed the solvent requires refrigerated cold storage, never hot boiler basements. The syndicate heard the sirens and packed up the lab.'
          }
        ]
      },
      stage2: {
        brief: 'Bingo, Chief! Power spikes led us to an old ice-house locker near {sector} smelling faintly of sweet almonds. A delivery driver confessed the chemists only cook when the nearby factory shift-whistle masks their generator noise—strictly between 10:00 PM and Midnight—and courier runners pick up via the rear ice-chute.',
        clue: 'CLUE #2: Chemists cook only 10:00 PM–Midnight in the ice-house locker and pass packages out the rear ice-chute.',
        options: [
          {
            id: 's2_a',
            label: 'Surveil the Ice-House Rear Ice-Chute Between 10:00 PM and Midnight',
            detail: 'Log courier handoffs and confirm the chemists are inside during the shift-whistle window.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Prepare a Hazmat & Tactical Entry Warrant for the Ice-House',
            detail: 'Stage sealed respirators and warrant paperwork for the late-evening cook window.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Inspect the Ice-House During 9:00 AM Breakfast Hours',
            detail: 'Knock on the front door mid-morning hoping to catch active cooking.',
            ok: false,
            failReason: 'Dead end! Clue #2 confirmed they only cook between 10:00 PM and Midnight. The morning knock alerted the lookout and they scrubbed the locker clean.'
          }
        ]
      },
      stage3: {
        brief: 'It\'s 10:40 PM at {sector}, Chief! The factory shift-whistle is blowing, almond solvent fumes are venting from the ice-house, and two couriers just walked up to the rear ice-chute. Give us the final strategy!',
        clue: 'CLUE #3: Active cook in progress right now (10:40 PM) inside the ice-house with couriers at the rear ice-chute.',
        options: [
          {
            id: 's3_a',
            label: 'Cover the Rear Ice-Chute & Breach the Ice-House Locker Now with Hazmat Gear',
            detail: 'Nab the couriers at the rear chute while tactical teams enter the cold locker mid-cook at 10:40 PM.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Wait Until 3:00 PM Tomorrow Afternoon for a Daylight Walkthrough',
            detail: 'Avoid night operations and inspect the ice-house during business hours.',
            ok: false,
            failReason: 'Sting blown! Clues #2 & #3 proved the lab only cooks 10 PM–Midnight. By 3 PM tomorrow the cold locker was empty and cleaned.'
          },
          {
            id: 's3_c',
            label: 'Sweep Boiler Basements Three Blocks Away Instead',
            detail: 'Split the team to raid hot apartment basements.',
            ok: false,
            failReason: 'Sting blown! Clue #1 ruled out hot basements from the very start. The syndicate escaped out the rear chute while units were out of position.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'Lab shut down cold! The chemists and couriers are in custody with full physical evidence. Jailing them slashes crime across {sector} by 20% for 2 years!',
        bribeOfferFlavor: 'The syndicate chemist gestures toward an insulated cash box: "Our margins are enormous, Chief. Seal the warrant in your desk and take a hefty envelope instead."'
      }
    }
  ],

  corrupt_business: [
    {
      templateId: 'cb_double_books',
      title: 'Corrupt Business Probe: {bizName}',
      stage1: {
        brief: 'Chief, citizens near {sector} tipped us off that {ownerName}\'s {bizName} is running illegal off-the-books operations. A former clerk told us the storefront cash registers look spotless—all the dirty transactions are recorded in a separate red paper ledger locked in the manager\'s back office, never on the public POS computers.',
        clue: 'CLUE #1: Storefront computers are clean; illegal transactions are kept in a physical red paper ledger in the back office.',
        options: [
          {
            id: 's1_a',
            label: 'Interview Former Clerks About the Back-Office Red Ledger',
            detail: 'Gather sworn witness statements describing where the red ledger is stored and who signs it.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Monitor After-Hours Couriers Entering the Back Office Door',
            detail: 'Watch who delivers off-the-books cash envelopes to the manager\'s office.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Audit Only the Public Front-Counter Cash Register Receipts',
            detail: 'Issue a polite request for the standard front-counter POS computer printouts.',
            ok: false,
            failReason: 'Dead end! Clue #1 warned that the front-counter computers are completely clean—requesting them only alerted {ownerName}\'s manager to burn the red paper ledger.'
          }
        ]
      },
      stage2: {
        brief: 'Good move, Chief! Witnesses confirmed the manager updates that red ledger every Sunday night at 8:00 PM after the building closes, and hides it inside a hollow filing cabinet behind the boiler room—never taking it home.',
        clue: 'CLUE #2: The red ledger never leaves the building; the manager updates it Sunday at 8:00 PM and hides it in the back cabinet.',
        options: [
          {
            id: 's2_a',
            label: 'Prepare a Narrow Search Warrant Specifically for the Back Office & Filing Cabinet',
            detail: 'Have a judge sign a warrant citing the sworn clerk testimony and exact hiding spot.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Confirm the Manager Enters Alone at 8:00 PM Sunday',
            detail: 'Keep silent watch on the rear entrance so we time the warrant cleanly.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Search the Manager\'s Private Home Across Town',
            detail: 'Spend our single warrant searching their personal apartment.',
            ok: false,
            failReason: 'Dead end! Clue #2 established the ledger never leaves the building. Searching their home turned up nothing and gave {ownerName}\'s lawyers time to scrub the office.'
          }
        ]
      },
      stage3: {
        brief: 'It\'s Sunday 8:10 PM at {bizName} ({sector}), Chief! Lights just clicked on in the manager\'s back office, and our spotter confirmed the manager is alone at the desk with the red ledger open. What is our final move?',
        clue: 'CLUE #3: Manager is inside the back office right now (Sunday 8:10 PM) actively updating the red ledger.',
        options: [
          {
            id: 's3_a',
            label: 'Serve the Back-Office Warrant Now & Seize the Red Paper Ledger',
            detail: 'Enter immediately at 8:10 PM Sunday and secure both the desk and the hollow filing cabinet.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Wait Until Monday Noon and Inspect the Front Cash Registers',
            detail: 'Conduct a routine daytime inspection of the public POS terminals.',
            ok: false,
            failReason: 'Case blown! Clues #1 & #2 proved the front registers are clean and the red ledger is hidden away—Monday\'s routine visit found zero evidence.'
          },
          {
            id: 's3_c',
            label: 'Send a Formal Letter Asking {ownerName} to Mail In Financial Records',
            detail: 'Give the company 10 business days to submit voluntary spreadsheets.',
            ok: false,
            failReason: 'Case blown! Giving advance notice let them destroy the physical red ledger and hand over spotless front-computer printouts.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'The red paper ledger is bagged as evidence! Exposing {ownerName}\'s {bizName} shuts down its corrupt crime spillover and boosts your Credibility!',
        bribeOfferFlavor: '{ownerName}\'s fixer meets you in the hallway with a sleek briefcase: "Losing that ledger costs us a fortune, Chief. Misplace the file and take a generous hush-money payout instead."'
      }
    },
    {
      templateId: 'cb_kickback_dock',
      title: 'Corrupt Business Probe: {bizName}',
      stage1: {
        brief: 'Chief, complaints around {sector} point to illegal dumping and unlicensed kickbacks at {ownerName}\'s {bizName}. Neighbors noticed unmarked black tankers sneaking into the loading dock exclusively during the 3:00 AM graveyard shift—never during daytime deliveries.',
        clue: 'CLUE #1: Illegal black tankers visit the loading dock strictly during the 3:00 AM graveyard shift.',
        options: [
          {
            id: 's1_a',
            label: 'Install Covert Night-Vision Cameras Facing the Loading Dock',
            detail: 'Capture license plates and tanker markings at 3:00 AM without tipping off security.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Sample Storm-Drain Runoff Behind {bizName} at 4:00 AM',
            detail: 'Test fresh chemical residue right after the graveyard tanker leaves.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Check Daytime Delivery Vans at 11:00 AM',
            detail: 'Inspect standard daytime parcel vans arriving at the main gate.',
            ok: false,
            failReason: 'Dead end! Clue #1 confirmed the black tankers only arrive at 3:00 AM. Daytime checks found only legitimate parcels and spooked the site foreman.'
          }
        ]
      },
      stage2: {
        brief: 'Nice work, Chief! Night-vision footage caught the black tanker driver handing a brass gate key to the night supervisor—and lab tests proved the waste matches forbidden industrial sludge billed under a fake "Landscaping Fee" on {bizName}\'s vendor sheets.',
        clue: 'CLUE #2: Illegal tanker disposal is disguised as a fake "Landscaping Fee" signed by the night supervisor.',
        options: [
          {
            id: 's2_a',
            label: 'Subpoena Vendor Invoices Listed Under "Landscaping Fees"',
            detail: 'Trace the shell landscaping contractor receiving monthly payoffs from {ownerName}.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Track the Black Tanker Back to Its Shell Depot After 3:00 AM',
            detail: 'Establish the chain of custody from the illegal waste depot straight to {bizName}.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Focus Only on Payroll Records for Daytime Receptionists',
            detail: 'Audit regular employee timecards while ignoring vendor billing.',
            ok: false,
            failReason: 'Dead end! Clue #2 showed the payoff was hidden in "Landscaping Fee" vendor invoices and the night supervisor\'s handoff, not daytime payroll.'
          }
        ]
      },
      stage3: {
        brief: 'We\'re ready to spring the trap at {bizName} ({sector}), Chief! Our covert cam just spotted the black tanker backing into the dock at 3:05 AM, and we have the forged "Landscaping Fee" invoices matching tonight\'s date. What\'s the final order?',
        clue: 'CLUE #3: The black tanker is unloading right now at 3:05 AM with matching forged "Landscaping Fee" invoices.',
        options: [
          {
            id: 's3_a',
            label: 'Block the Loading Dock at 3:05 AM & Seize the Tanker + Landscaping Invoices',
            detail: 'Catch the night supervisor and black tanker mid-dump and match them to the forged vendor sheets.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Schedule a Courtesy Safety Walkthrough Next Tuesday Afternoon',
            detail: 'Give management a week\'s notice for a daytime inspection.',
            ok: false,
            failReason: 'Case blown! Clues #1 & #3 proved the illegal dumping only happens at 3:00 AM—by Tuesday afternoon the dock was power-washed clean.'
          },
          {
            id: 's3_c',
            label: 'Subpoena Only Daytime Receptionist Timecards',
            detail: 'Ignore the tanker and try to build a case on payroll records.',
            ok: false,
            failReason: 'Case blown! Clue #2 proved the fraud ran through fake "Landscaping Fee" vendor invoices, not payroll. The tanker drove away untouched.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'Caught red-handed at 3:05 AM! The illegal tanker, sludge samples, and forged invoices nail {ownerName}\'s {bizName}. Exposing them neutralizes their crime spike and boosts your Credibility!',
        bribeOfferFlavor: 'The night supervisor hands you a burner phone—{ownerName} is on the line: "Let that tanker roll out quietly, Chief, and I\'ll deposit a very generous consultancy fee into your personal funds."'
      }
    },
    {
      templateId: 'cb_counterfeit_vault',
      title: 'Corrupt Business Probe: {bizName}',
      stage1: {
        brief: 'Chief, street vendors near {sector} are complaining that {ownerName}\'s {bizName} is fencing stolen goods behind a false storefront wall. Customers never see the contraband—items are brought in exclusively inside unmarked green produce crates through the side alley.',
        clue: 'CLUE #1: Stolen goods enter through the side alley inside unmarked green produce crates and are hidden behind a false wall.',
        options: [
          {
            id: 's1_a',
            label: 'Stake Out the Side Alley for Unmarked Green Produce Crates',
            detail: 'Track who drops off the green crates and count how many go in versus come out.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Pull Architectural Floorplans of {bizName} to Spot Hidden Wall Space',
            detail: 'Compare the original city blueprints against the smaller interior room dimensions.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Send Undercover Officers to Browse Public Retail Shelves',
            detail: 'Walk through the front showroom looking for stolen goods on display.',
            ok: false,
            failReason: 'Dead end! Clue #1 explicitly noted customers never see contraband on public shelves—it\'s behind a false wall. The browsing officers tipped off the floor manager.'
          }
        ]
      },
      stage2: {
        brief: 'Blueprint check confirmed a 12-foot hidden room behind the stockroom wall at {bizName} ({sector})! A delivery courier flipped and told us the false wall latch is triggered by flipping Breaker Switch #4, and buyers arrive via the side alley every Thursday at 9:00 PM.',
        clue: 'CLUE #2: Hidden room behind stockroom opens via Breaker Switch #4; fence buyers meet in the side alley Thursday at 9:00 PM.',
        options: [
          {
            id: 's2_a',
            label: 'Secure a Blueprint-Backed Warrant Naming the Hidden Stockroom',
            detail: 'Include the 12-foot architectural discrepancy so officers can legally breach the false wall.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Monitor the Side Alley Thursday Night for Fence Buyers',
            detail: 'Wait until buyers enter so we catch both the seller and the fenced inventory.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Close the Front Sidewalk on Monday Morning for a Tax Audit',
            detail: 'Inspect front-end sales tax stickers during regular Monday shopping hours.',
            ok: false,
            failReason: 'Dead end! Clue #2 established the fence meets Thursday at 9:00 PM in the side alley. A Monday front-door audit gave them days to empty the hidden room.'
          }
        ]
      },
      stage3: {
        brief: 'It\'s Thursday 9:05 PM at {bizName} ({sector}), Chief! Two green produce crates just went in the side alley door, and three known fence buyers followed right behind them. What\'s the final call?',
        clue: 'CLUE #3: Green crates and three fence buyers are inside the hidden stockroom right now (Thursday 9:05 PM).',
        options: [
          {
            id: 's3_a',
            label: 'Block the Side Alley Now, Flip Breaker #4 & Raid the Hidden Stockroom',
            detail: 'Execute the warrant immediately at 9:05 PM Thursday and pop the false wall latch to seize the stolen goods.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Send Officers Only to Browse the Public Front Showroom',
            detail: 'Check public merchandise racks and leave the stockroom sealed.',
            ok: false,
            failReason: 'Case blown! Clues #1 & #2 proved all stolen goods sit behind the Breaker #4 false wall, never on public racks. The buyers slipped out the side alley.'
          },
          {
            id: 's3_c',
            label: 'Wait Until Next Monday Morning to Serve the Warrant',
            detail: 'Let tonight\'s Thursday buyers leave and inspect the shop next week.',
            ok: false,
            failReason: 'Case blown! By Monday morning the Thursday fence buyers had cleared out every single green crate.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'Breaker #4 popped the false wall right open! Stolen merchandise and fence buyers are in custody. Exposing {ownerName}\'s {bizName} cuts local crime and boosts your Credibility!',
        bribeOfferFlavor: 'The shop manager whispers over the hidden room\'s threshold: "Close that wall back up, Chief, and {ownerName} will make sure a thick cash payout lands in your pocket tonight."'
      }
    }
  ],

  corrupt_mayor: [
    {
      templateId: 'cm_slush_contract',
      title: 'City Hall Corruption Probe: Mayor {mayorName}',
      stage1: {
        brief: 'Chief, a whistleblower inside City Hall near {sector} claims Mayor {mayorName} is tied to {scheme}. Official city budget spreadsheets look balanced on the surface—the kickbacks are routed through "Emergency Consulting Vouchers" signed by the Deputy Chief of Staff, never Mayor {mayorName}\'s own pen.',
        clue: 'CLUE #1: Official budgets look clean; kickbacks are hidden in "Emergency Consulting Vouchers" signed by the Deputy.',
        options: [
          {
            id: 's1_a',
            label: 'Pull All "Emergency Consulting Vouchers" Approved by the Deputy',
            detail: 'Trace every voucher authorized outside normal municipal bidding.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Meet the City Hall Whistleblower Off-Site for Voucher Copies',
            detail: 'Secure copies of the Deputy\'s emergency disbursements away from City Hall cameras.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Examine Only Mayor {mayorName}\'s Public Signed Budget Press Releases',
            detail: 'Review public city budget summaries looking for the Mayor\'s direct signature.',
            ok: false,
            failReason: 'Dead end! Clue #1 warned that public budgets look clean and the Mayor never signs the vouchers directly. Poking around public press offices tipped off City Hall.'
          }
        ]
      },
      stage2: {
        brief: 'That worked, Chief! The Deputy\'s vouchers funneled $40,000 to a shell LLC whose sole mail drop is a private locker at the Downtown Post Annex. A clerk verified the Deputy picks up the envelope every Wednesday at 7:00 AM before City Hall opens—and hands it off in the City Hall subterranean parking garage.',
        clue: 'CLUE #2: Shell LLC kickbacks arrive at the Post Annex locker; Deputy hands them off Wednesday at 7:00 AM in the City Hall garage.',
        options: [
          {
            id: 's2_a',
            label: 'Photograph the Wednesday 7:00 AM Garage Handoff from an Unmarked Van',
            detail: 'Document the exact exchange between the Deputy and Mayor {mayorName}\'s liaison.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Subpoena Ownership Records for the Downtown Post Annex Locker',
            detail: 'Link the shell LLC mailbox directly to {scheme}.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Confront the Mayor Publicly at a 2:00 PM Press Conference Without Proof',
            detail: 'Accuse Mayor {mayorName} on live television before documenting the handoff.',
            ok: false,
            failReason: 'Dead end! Without the Wednesday 7:00 AM handoff proof or locker records, Mayor {mayorName} dismissed the claim as partisan gossip and shredded the vouchers.'
          }
        ]
      },
      stage3: {
        brief: 'Final piece is in place, Chief! It\'s Wednesday 6:55 AM. Locker records tie the shell LLC directly to {scheme}, and our covert camera just watched the Deputy grab the cash pouch from the Post Annex and walk into the City Hall subterranean garage to meet Mayor {mayorName}\'s fixer! What\'s our final strategy?',
        clue: 'CLUE #3: Deputy is carrying the shell LLC cash pouch into the City Hall garage right now (Wednesday 6:55 AM).',
        options: [
          {
            id: 's3_a',
            label: 'Intercept the Garage Handoff at 7:00 AM & Impound the Voucher Trail',
            detail: 'Catch the cash pouch mid-handoff with camera evidence and the Post Annex records already locked in.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Hold a Press Conference Tomorrow Afternoon Without Intercepting the Cash',
            detail: 'Skip the garage bust and rely on unverified rumors.',
            ok: false,
            failReason: 'Case blown! Letting the Wednesday 7:00 AM pouch slip away left zero physical proof—City Hall buried the scandal before noon.'
          },
          {
            id: 's3_c',
            label: 'Ask Mayor {mayorName}\'s Public Budget Office to Self-Audit',
            detail: 'Hand our suspicions over to the Mayor\'s own staff.',
            ok: false,
            failReason: 'Case blown! Clue #1 proved the public budget office hides the vouchers—they instantly cleared themselves and closed the trail.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'Airtight City Hall dossier! You caught the garage handoff cold and tied {scheme} straight to Mayor {mayorName}. Filing the formal Corruption Indictment earns massive Credibility!',
        bribeOfferFlavor: 'Mayor {mayorName}\'s fixer steps out of the shadows holding the cash pouch: "City Hall has a long memory, Chief. Bury this dossier and ten grand in quiet funds is yours—plus a very grateful Mayor."'
      }
    },
    {
      templateId: 'cm_zoning_payoff',
      title: 'City Hall Corruption Probe: Mayor {mayorName}',
      stage1: {
        brief: 'Chief, our detectives near {sector} uncovered rumors that Mayor {mayorName}\'s administration is using {scheme} to extort kickbacks. No bribes go through municipal bank accounts—they\'re disguised as overpriced "charity art auctions" hosted at a private rooftop lounge.',
        clue: 'CLUE #1: Kickbacks avoid city banks completely and are laundered through private rooftop "charity art auctions."',
        options: [
          {
            id: 's1_a',
            label: 'Pull Guest Lists & Winning Bid Receipts from the Rooftop Art Auctions',
            detail: 'Look for shell bidders paying ten times market value for worthless sketches.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Place an Undercover Detective as a Waiter at the Private Lounge',
            detail: 'Listen in on auction side-deals tied to {scheme}.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Audit Only Standard Municipal Utility & Payroll Bank Accounts',
            detail: 'Review ordinary city treasury ledgers for cash deposits.',
            ok: false,
            failReason: 'Dead end! Clue #1 made clear no bribes touch city bank accounts—they run through rooftop art auctions. The lounge cancelled its next event after hearing of our audit.'
          }
        ]
      },
      stage2: {
        brief: 'Brilliant call, Chief! Our undercover waiter recorded a broker bragging that the "charity" keeps zero percent—all proceeds go straight into a numbered safe-deposit vault at Harbor Trust Bank every Friday evening right after the auction closes at 10:00 PM.',
        clue: 'CLUE #2: Auction proceeds go directly to a Harbor Trust Bank safe-deposit vault Friday nights after 10:00 PM.',
        options: [
          {
            id: 's2_a',
            label: 'Obtain a Financial Warrant for the Harbor Trust Safe-Deposit Vault',
            detail: 'Use the undercover waiter\'s recording to freeze the vault the moment Friday\'s deposit lands.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Trace the Fake Charity\'s Tax-Exempt Filing Back to City Hall Aides',
            detail: 'Prove the charity is a paper front controlled by Mayor {mayorName}\'s circle.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Raid Legitimate Public Museums Across Metrovale',
            detail: 'Seize ordinary art galleries that have no connection to the rooftop lounge.',
            ok: false,
            failReason: 'Dead end! Clue #1 & #2 proved this is a private rooftop lounge scam funneling into Harbor Trust, not public museums. The scandal blew up in our face.'
          }
        ]
      },
      stage3: {
        brief: 'Friday 10:15 PM, Chief! The rooftop auction just sold a blank canvas for $50,000, and our tail confirmed the broker is walking into Harbor Trust Bank\'s night-deposit wing right now with the auction check and cash envelope! What\'s your final call?',
        clue: 'CLUE #3: Broker is depositing the fake auction proceeds at Harbor Trust right now (Friday 10:15 PM).',
        options: [
          {
            id: 's3_a',
            label: 'Execute the Harbor Trust Vault Warrant Now & Link It to the Undercover Tape',
            detail: 'Seize the fake charity proceeds at Harbor Trust right as the broker opens the vault.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Audit City Hall Payroll Checks Next Week Instead',
            detail: 'Ignore Harbor Trust and re-check municipal payroll.',
            ok: false,
            failReason: 'Case blown! Clue #1 proved municipal bank accounts are clean—the broker emptied the Harbor Trust vault before Monday.'
          },
          {
            id: 's3_c',
            label: 'Send Uniformed Officers to Confiscate Paintings from Public Museums',
            detail: 'Create a loud media spectacle at city museums.',
            ok: false,
            failReason: 'Case blown! Public museums had nothing to do with the rooftop scam, letting the broker vanish with the vault cash.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'Vault frozen and taped confession locked! Tying {scheme} to Mayor {mayorName}\'s fake charity earns huge Credibility for your department!',
        bribeOfferFlavor: 'A discreet envelope slides across the bank marble: "Don\'t make an enemy of City Hall, Chief. Drop the Harbor Trust filing and pocket ten grand in quiet compensation."'
      }
    },
    {
      templateId: 'cm_whisper_network',
      title: 'City Hall Corruption Probe: Mayor {mayorName}',
      stage1: {
        brief: 'Chief, informants near {sector} say Mayor {mayorName}\'s aides are orchestrating {scheme} off-site. They never discuss deals inside City Hall offices out of fear of bugs—instead, aides meet contractors at the Pier-7 Diner booth every Monday at dawn.',
        clue: 'CLUE #1: Aides never discuss deals inside City Hall; they meet contractors at Pier-7 Diner Monday at dawn.',
        options: [
          {
            id: 's1_a',
            label: 'Seat an Undercover Detective in the Adjacent Booth at Pier-7 Diner Monday Dawn',
            detail: 'Record the breakfast conversation and photograph any folders exchanged.',
            ok: true
          },
          {
            id: 's1_b',
            label: 'Pull Pier-7 Parking Lot Cameras from the Last Four Mondays at Dawn',
            detail: 'Identify every contractor vehicle meeting Mayor {mayorName}\'s aides.',
            ok: true
          },
          {
            id: 's1_c',
            label: 'Request Permission to Sweep City Hall Conference Rooms for Tapes',
            detail: 'Assume the deals happen inside official City Hall meeting rooms.',
            ok: false,
            failReason: 'Dead end! Clue #1 explicitly noted they never discuss deals inside City Hall. Asking to sweep City Hall tipped off the aides and they stopped going to Pier-7.'
          }
        ]
      },
      stage2: {
        brief: 'Bullseye, Chief! Our Pier-7 recording caught the aide promising favors linked to {scheme} in exchange for encrypted hardware keys—not cash—left inside a rented boat locker at Slip 14 right after the Monday breakfast.',
        clue: 'CLUE #2: Payoffs aren\'t cash—they are encrypted crypto hardware keys dropped in Boat Locker Slip 14 right after Monday breakfast.',
        options: [
          {
            id: 's2_a',
            label: 'Place Slip 14 Under Covert Watch & Prepare a Digital Seizure Warrant',
            detail: 'Ensure cyber-forensics can image the hardware key the moment it\'s dropped.',
            ok: true
          },
          {
            id: 's2_b',
            label: 'Trace Marina Rental Records for Boat Locker Slip 14',
            detail: 'Confirm which City Hall aide holds the second key to Slip 14.',
            ok: true
          },
          {
            id: 's2_c',
            label: 'Set Up a Currency-Sniffing Dog Team Looking for Cash Suitcases',
            detail: 'Search contractors strictly for stacks of physical dollar bills.',
            ok: false,
            failReason: 'Dead end! Clue #2 established payoffs are encrypted hardware keys, not paper cash. Dogs walked right past the pocket-sized drive and the trail went cold.'
          }
        ]
      },
      stage3: {
        brief: 'Monday 7:10 AM, Chief! The Pier-7 breakfast just wrapped up, and our spotter watched the contractor drop a tiny encrypted hardware key into Boat Locker Slip 14—and Mayor {mayorName}\'s aide is walking down the dock toward Slip 14 right now! Give the final command!',
        clue: 'CLUE #3: Hardware key is inside Boat Locker Slip 14 and the aide is retrieving it right now (Monday 7:10 AM).',
        options: [
          {
            id: 's3_a',
            label: 'Move In at Slip 14 as the Aide Unlocks the Locker & Seize the Hardware Key',
            detail: 'Catch the aide in possession of the encrypted key backed by the Pier-7 recording and rental records.',
            ok: true
          },
          {
            id: 's3_b',
            label: 'Ignore the Marina & Raid City Hall Conference Rooms at Noon',
            detail: 'Search official conference rooms for paper cash.',
            ok: false,
            failReason: 'Case blown! Clues #1 & #2 proved deals happen at Pier-7 and payoffs are hardware keys at Slip 14—City Hall conference rooms were completely clean.'
          },
          {
            id: 's3_c',
            label: 'Wait for a Cash Suitcase Delivery Next Month',
            detail: 'Let the hardware key go and wait for physical money.',
            ok: false,
            failReason: 'Case blown! Clue #2 proved they never use paper cash—the aide wiped the locker and walked away scot-free.'
          }
        ]
      },
      stage4: {
        arrestSummary: 'Hardware key seized right off the dock! Combined with the Pier-7 audio, your City Hall corruption dossier against Mayor {mayorName} is ironclad (+Credibility)!',
        bribeOfferFlavor: 'The aide lowers his voice on the quiet pier: "Leave that locker unlocked and look away, Chief. Ten grand in clean funds transfers tonight—and nobody at City Hall comes after your budget."'
      }
    }
  ]
};

function shuffleCaseOptions(options) {
  const arr = options.map(o => ({ ...o }));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function interpolateCaseText(str, vars) {
  if (!str) return '';
  return String(str).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : `{${k}}`));
}

function buildPoliceInvestigationCase(kind, context = {}) {
  const pool = POLICE_CASE_TEMPLATES[kind] || POLICE_CASE_TEMPLATES.repeat_offender;
  const recentIds = context.recentTemplateIds || [];
  let candidates = pool.filter(t => !recentIds.includes(t.templateId));
  if (candidates.length === 0) candidates = pool;
  const tpl = candidates[Math.floor(Math.random() * candidates.length)];

  const vars = {
    sector: context.sector || '(x22,y22)',
    ownerName: context.ownerName || 'Vance',
    bizName: context.bizName || 'Commercial Shop',
    mayorName: context.mayorName || 'Charles',
    scheme: context.scheme || 'off-the-books municipal payoffs'
  };

  const buildStage = (st, stageNum) => ({
    stageNum,
    brief: interpolateCaseText(st.brief, vars),
    clue: interpolateCaseText(st.clue, vars),
    options: shuffleCaseOptions(st.options).map(opt => ({
      id: opt.id,
      label: interpolateCaseText(opt.label, vars),
      detail: interpolateCaseText(opt.detail, vars),
      ok: Boolean(opt.ok),
      failReason: opt.failReason ? interpolateCaseText(opt.failReason, vars) : ''
    })),
    chosenOptionId: null,
    chosenLabel: null,
    outcome: null, // null | 'success' | 'fail'
    failReason: ''
  });

  return {
    templateId: tpl.templateId,
    offenderLabel: tpl.offenderLabel ? interpolateCaseText(tpl.offenderLabel, vars) : (context.targetLabel || 'Suspect'),
    title: interpolateCaseText(tpl.title, vars),
    stages: [
      buildStage(tpl.stage1, 1),
      buildStage(tpl.stage2, 2),
      buildStage(tpl.stage3, 3)
    ],
    stage4: {
      arrestSummary: interpolateCaseText(tpl.stage4.arrestSummary, vars),
      bribeOfferFlavor: interpolateCaseText(tpl.stage4.bribeOfferFlavor, vars)
    }
  };
}

window.POLICE_CASE_TEMPLATES = POLICE_CASE_TEMPLATES;
window.buildPoliceInvestigationCase = buildPoliceInvestigationCase;
