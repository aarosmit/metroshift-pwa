import { haversineKm, pointToSegmentKm } from './geo.js';

export const CITIES = [
  {
    id: 'portland',
    level: 1,
    name: 'Portland, OR',
    subtitle: 'River Bridges & Valley Corridors',
    difficulty: 'Starter',
    description:
      'Willamette River bridges bottleneck commuters heading into Downtown and Pearl District. Combine bikes, buses, streetcars, and MAX-style light rail.',
    center: [45.5202, -122.6742],
    zoom: 12,
    startingCash: 2600000,
    municipalGrantPerHr: 32000,
    targets: {
      carSharePct: 45,
      congestionPct: 38,
      threeStarCarSharePct: 32
    },
    waterways: [
      {
        name: 'Willamette River',
        points: [
          [45.585, -122.742],
          [45.552, -122.690],
          [45.525, -122.669],
          [45.502, -122.668],
          [45.465, -122.662]
        ]
      }
    ],
    zones: [
      { id: 'downtown', name: 'Downtown / Pioneer Sq', lat: 45.5189, lng: -122.6793, type: 'core', pop: 28, jobs: 135 },
      { id: 'pearl', name: 'Pearl District', lat: 45.5308, lng: -122.6815, type: 'core', pop: 42, jobs: 75 },
      { id: 'lloyd', name: 'Lloyd District', lat: 45.5316, lng: -122.6545, type: 'hub', pop: 32, jobs: 78 },
      { id: 'hawthorne', name: 'SE Hawthorne', lat: 45.5122, lng: -122.6254, type: 'residential', pop: 82, jobs: 28 },
      { id: 'stjohns', name: 'St. Johns', lat: 45.5906, lng: -122.7544, type: 'residential', pop: 62, jobs: 18 },
      { id: 'gateway', name: 'Gateway / Eastport', lat: 45.5320, lng: -122.5632, type: 'residential', pop: 96, jobs: 32 },
      { id: 'beaverton', name: 'Beaverton', lat: 45.4871, lng: -122.8037, type: 'residential', pop: 112, jobs: 48 },
      { id: 'tigard', name: 'Tigard / Lake Oswego', lat: 45.4312, lng: -122.7715, type: 'residential', pop: 85, jobs: 30 },
      { id: 'sellwood', name: 'Sellwood', lat: 45.4642, lng: -122.6518, type: 'residential', pop: 58, jobs: 18 },
      { id: 'ohsu', name: 'OHSU / South Waterfront', lat: 45.4988, lng: -122.6855, type: 'university', pop: 24, jobs: 66 },
      { id: 'alberta', name: 'Alberta Arts / NE', lat: 45.5589, lng: -122.6485, type: 'residential', pop: 68, jobs: 24 },
      { id: 'pdx', name: 'PDX Airport / Columbia', lat: 45.5887, lng: -122.5951, type: 'airport', pop: 18, jobs: 74 },
      { id: 'lents', name: 'Lents / Foster-Powell', lat: 45.4815, lng: -122.5690, type: 'residential', pop: 74, jobs: 22 },
      { id: 'milwaukie', name: 'Milwaukie / Oak Grove', lat: 45.4465, lng: -122.6390, type: 'residential', pop: 64, jobs: 26 },
      { id: 'hillsboro', name: 'Hillsboro / Orenco', lat: 45.5229, lng: -122.9150, type: 'hub', pop: 98, jobs: 68 }
    ],
    corridors: [
      {
        id: 'us26',
        name: 'US-26 Sunset Tunnel',
        capacityPerHr: 1650,
        baseSpeedKmh: 62,
        points: [[45.4871, -122.8037], [45.507, -122.735], [45.517, -122.692], [45.5189, -122.6793]]
      },
      {
        id: 'i84',
        name: 'I-84 Banfield Fwy',
        capacityPerHr: 1800,
        baseSpeedKmh: 68,
        points: [[45.5320, -122.5632], [45.532, -122.615], [45.5316, -122.6545], [45.524, -122.667]]
      },
      {
        id: 'i5_north',
        name: 'I-5 Rose Quarter & River',
        capacityPerHr: 1950,
        baseSpeedKmh: 64,
        points: [[45.575, -122.682], [45.538, -122.672], [45.521, -122.667], [45.502, -122.679]]
      },
      {
        id: 'hawthorne_br',
        name: 'Hawthorne & Burnside Bridges',
        capacityPerHr: 1200,
        baseSpeedKmh: 40,
        points: [[45.5122, -122.6254], [45.513, -122.667], [45.5189, -122.6793]]
      },
      {
        id: 'i5_south',
        name: 'I-5 South / Barbur Blvd',
        capacityPerHr: 1600,
        baseSpeedKmh: 62,
        points: [[45.4312, -122.7715], [45.468, -122.725], [45.4988, -122.6855], [45.515, -122.682]]
      },
      {
        id: 'hw99e',
        name: 'SE McLoughlin / 99E',
        capacityPerHr: 1150,
        baseSpeedKmh: 46,
        points: [[45.4642, -122.6518], [45.492, -122.658], [45.515, -122.663]]
      }
    ]
  },

  {
    id: 'sanfrancisco',
    level: 2,
    name: 'San Francisco, CA',
    subtitle: 'Bay Approaches & Dense Neighborhoods',
    difficulty: 'Medium',
    description:
      'Peninsula pinch points funnel cars onto Market St, 19th Ave, and the Bay Bridge. Build high-capacity streetcars, bikes, and rapid rail.',
    center: [37.768, -122.435],
    zoom: 12,
    startingCash: 3400000,
    municipalGrantPerHr: 48000,
    targets: {
      carSharePct: 38,
      congestionPct: 33,
      threeStarCarSharePct: 26
    },
    waterways: [
      {
        name: 'San Francisco Bay',
        points: [
          [37.825, -122.480],
          [37.812, -122.405],
          [37.785, -122.375],
          [37.735, -122.372]
        ]
      }
    ],
    zones: [
      { id: 'fidi', name: 'FiDi / Embarcadero', lat: 37.7936, lng: -122.3965, type: 'core', pop: 32, jobs: 185 },
      { id: 'civic', name: 'Civic Center / SoMa', lat: 37.7793, lng: -122.4193, type: 'core', pop: 55, jobs: 135 },
      { id: 'mission', name: 'Mission District', lat: 37.7599, lng: -122.4148, type: 'residential', pop: 95, jobs: 48 },
      { id: 'marina', name: 'Marina / Presidio', lat: 37.8015, lng: -122.4368, type: 'residential', pop: 68, jobs: 26 },
      { id: 'richmond', name: 'Inner/Outer Richmond', lat: 37.7798, lng: -122.4847, type: 'residential', pop: 98, jobs: 24 },
      { id: 'sunset', name: 'Sunset District', lat: 37.7535, lng: -122.4945, type: 'residential', pop: 112, jobs: 22 },
      { id: 'daly', name: 'Daly City / Peninsula', lat: 37.7058, lng: -122.4619, type: 'residential', pop: 118, jobs: 34 },
      { id: 'ucsf', name: 'Mission Bay / UCSF', lat: 37.7681, lng: -122.3915, type: 'university', pop: 40, jobs: 88 },
      { id: 'oakland', name: 'East Bay / Bay Bridge', lat: 37.8120, lng: -122.3050, type: 'hub', pop: 145, jobs: 65 },
      { id: 'northbeach', name: 'North Beach / Chinatown', lat: 37.8040, lng: -122.4120, type: 'core', pop: 58, jobs: 62 },
      { id: 'haight', name: 'Haight / Cole Valley', lat: 37.7692, lng: -122.4481, type: 'residential', pop: 76, jobs: 28 },
      { id: 'noe', name: 'Noe Valley / Glen Park', lat: 37.7465, lng: -122.4315, type: 'residential', pop: 72, jobs: 20 },
      { id: 'bayview', name: 'Bayview / Hunters Point', lat: 37.7305, lng: -122.3910, type: 'residential', pop: 68, jobs: 36 },
      { id: 'sfsu', name: 'SFSU / Stonestown', lat: 37.7219, lng: -122.4782, type: 'university', pop: 54, jobs: 48 },
      { id: 'sfo', name: 'SFO Airport / Millbrae', lat: 37.6213, lng: -122.3790, type: 'airport', pop: 32, jobs: 115 }
    ],
    corridors: [
      {
        id: 'bay_bridge',
        name: 'I-80 Bay Bridge',
        capacityPerHr: 2300,
        baseSpeedKmh: 65,
        points: [[37.8120, -122.3050], [37.804, -122.362], [37.788, -122.392]]
      },
      {
        id: 'market_vanness',
        name: 'Market St & Van Ness',
        capacityPerHr: 1500,
        baseSpeedKmh: 36,
        points: [[37.8015, -122.4368], [37.7793, -122.4193], [37.7936, -122.3965]]
      },
      {
        id: 'us101_sf',
        name: 'US-101 Central / Mission',
        capacityPerHr: 2050,
        baseSpeedKmh: 62,
        points: [[37.7058, -122.4619], [37.742, -122.415], [37.768, -122.405], [37.783, -122.396]]
      },
      {
        id: 'hwy1_19th',
        name: '19th Ave / Park Presidio',
        capacityPerHr: 1450,
        baseSpeedKmh: 42,
        points: [[37.7058, -122.4619], [37.7535, -122.475], [37.7798, -122.473], [37.8015, -122.448]]
      },
      {
        id: 'geary',
        name: 'Geary Blvd Corridor',
        capacityPerHr: 1300,
        baseSpeedKmh: 38,
        points: [[37.7798, -122.4847], [37.783, -122.445], [37.786, -122.412]]
      }
    ]
  },

  {
    id: 'nyc',
    level: 3,
    name: 'New York City, NY',
    subtitle: 'Hudson Tunnels & East River Crossings',
    difficulty: 'Hard',
    description:
      'Massive commuter pressure across Hudson tunnels and East River bridges. Only high-frequency Light Rail & Commuter Rail can tame Manhattan gridlock.',
    center: [40.735, -73.985],
    zoom: 12,
    startingCash: 5200000,
    municipalGrantPerHr: 72000,
    targets: {
      carSharePct: 30,
      congestionPct: 28,
      threeStarCarSharePct: 20
    },
    waterways: [
      {
        name: 'Hudson River',
        points: [[40.820, -73.968], [40.765, -74.005], [40.715, -74.020], [40.680, -74.030]]
      },
      {
        name: 'East River',
        points: [[40.790, -73.922], [40.755, -73.958], [40.712, -73.975], [40.688, -74.008]]
      }
    ],
    zones: [
      { id: 'midtown', name: 'Midtown Manhattan', lat: 40.7549, lng: -73.9840, type: 'core', pop: 55, jobs: 265 },
      { id: 'fidi_ny', name: 'Lower Manhattan / FiDi', lat: 40.7075, lng: -74.0113, type: 'core', pop: 42, jobs: 175 },
      { id: 'ues', name: 'Upper East Side', lat: 40.7736, lng: -73.9566, type: 'residential', pop: 125, jobs: 48 },
      { id: 'uws', name: 'Upper West Side', lat: 40.7870, lng: -73.9754, type: 'residential', pop: 118, jobs: 44 },
      { id: 'lic', name: 'Long Island City / Astoria', lat: 40.7540, lng: -73.9360, type: 'residential', pop: 132, jobs: 58 },
      { id: 'williamsburg', name: 'Williamsburg', lat: 40.7128, lng: -73.9570, type: 'residential', pop: 112, jobs: 42 },
      { id: 'bk_dt', name: 'Downtown Brooklyn', lat: 40.6928, lng: -73.9860, type: 'hub', pop: 120, jobs: 96 },
      { id: 'parkslope', name: 'Park Slope / South BK', lat: 40.6710, lng: -73.9790, type: 'residential', pop: 115, jobs: 28 },
      { id: 'jersey', name: 'Hoboken / Jersey City', lat: 40.7350, lng: -74.0380, type: 'hub', pop: 155, jobs: 62 },
      { id: 'harlem', name: 'Harlem / Morningside', lat: 40.8116, lng: -73.9465, type: 'residential', pop: 145, jobs: 52 },
      { id: 'chelsea', name: 'Chelsea / West Village', lat: 40.7420, lng: -74.0018, type: 'core', pop: 78, jobs: 128 },
      { id: 'eastvillage', name: 'East Village / LES', lat: 40.7265, lng: -73.9815, type: 'residential', pop: 105, jobs: 56 },
      { id: 'astoria', name: 'Astoria / Ditmars', lat: 40.7720, lng: -73.9175, type: 'residential', pop: 118, jobs: 38 },
      { id: 'bushwick', name: 'Bushwick / Bed-Stuy', lat: 40.6944, lng: -73.9213, type: 'residential', pop: 148, jobs: 42 },
      { id: 'jacksonhts', name: 'Jackson Heights / Elmhurst', lat: 40.7466, lng: -73.8913, type: 'hub', pop: 162, jobs: 58 }
    ],
    corridors: [
      {
        id: 'lincoln_tunnel',
        name: 'Lincoln Tunnel / I-495',
        capacityPerHr: 2500,
        baseSpeedKmh: 50,
        points: [[40.7350, -74.0380], [40.761, -74.022], [40.759, -73.998], [40.7549, -73.9840]]
      },
      {
        id: 'holland_tunnel',
        name: 'Holland Tunnel / Canal St',
        capacityPerHr: 2100,
        baseSpeedKmh: 45,
        points: [[40.7350, -74.0380], [40.727, -74.022], [40.722, -74.006], [40.7075, -74.0113]]
      },
      {
        id: 'queensboro',
        name: 'Queensboro Bridge',
        capacityPerHr: 2200,
        baseSpeedKmh: 48,
        points: [[40.7540, -73.9360], [40.757, -73.956], [40.759, -73.972], [40.7549, -73.9840]]
      },
      {
        id: 'bk_bridge',
        name: 'Brooklyn & Manhattan Bridges',
        capacityPerHr: 2400,
        baseSpeedKmh: 46,
        points: [[40.6928, -73.9860], [40.706, -73.994], [40.7075, -74.0113]]
      },
      {
        id: 'bqe',
        name: 'I-278 BQE Corridor',
        capacityPerHr: 2600,
        baseSpeedKmh: 58,
        points: [[40.6710, -73.9790], [40.6928, -73.9860], [40.7128, -73.9570], [40.7540, -73.9360]]
      },
      {
        id: 'fdr',
        name: 'FDR Drive / Midtown Ave',
        capacityPerHr: 2300,
        baseSpeedKmh: 52,
        points: [[40.7736, -73.9566], [40.7549, -73.972], [40.722, -73.976], [40.7075, -74.0113]]
      }
    ]
  },

  {
    id: 'tokyo',
    level: 4,
    name: 'Tokyo, Japan',
    subtitle: 'Yamanote Core & Suburban Mega-Flows',
    difficulty: 'Expert',
    description:
      'Enormous commuter volumes pour into Tokyo Station, Shinjuku, and Shibuya. Build an interconnected loop + radial commuter rail masterpiece.',
    center: [35.680, 139.735],
    zoom: 12,
    startingCash: 7600000,
    municipalGrantPerHr: 95000,
    targets: {
      carSharePct: 24,
      congestionPct: 24,
      threeStarCarSharePct: 16
    },
    waterways: [
      {
        name: 'Sumida River & Bay',
        points: [
          [35.735, 139.812],
          [35.702, 139.792],
          [35.662, 139.776],
          [35.622, 139.765]
        ]
      }
    ],
    zones: [
      { id: 'tokyo_st', name: 'Tokyo Station / Marunouchi', lat: 35.6812, lng: 139.7671, type: 'core', pop: 35, jobs: 280 },
      { id: 'shinjuku', name: 'Shinjuku', lat: 35.6896, lng: 139.7006, type: 'core', pop: 75, jobs: 235 },
      { id: 'shibuya', name: 'Shibuya', lat: 35.6580, lng: 139.7016, type: 'core', pop: 68, jobs: 185 },
      { id: 'ikebukuro', name: 'Ikebukuro', lat: 35.7295, lng: 139.7109, type: 'hub', pop: 135, jobs: 125 },
      { id: 'ueno', name: 'Ueno / Akihabara', lat: 35.7141, lng: 139.7774, type: 'hub', pop: 112, jobs: 115 },
      { id: 'shinagawa', name: 'Shinagawa', lat: 35.6285, lng: 139.7387, type: 'hub', pop: 105, jobs: 145 },
      { id: 'odaiba', name: 'Odaiba / Toyosu', lat: 35.6290, lng: 139.7790, type: 'residential', pop: 88, jobs: 72 },
      { id: 'kichijoji', name: 'West Tokyo / Nakano-Suginami', lat: 35.7040, lng: 139.6350, type: 'residential', pop: 185, jobs: 48 },
      { id: 'setagaya', name: 'Setagaya South', lat: 35.6350, lng: 139.6520, type: 'residential', pop: 175, jobs: 38 },
      { id: 'adachi', name: 'Kita-Senju / Northeast', lat: 35.7495, lng: 139.8050, type: 'residential', pop: 165, jobs: 42 },
      { id: 'roppongi', name: 'Roppongi / Minato', lat: 35.6628, lng: 139.7314, type: 'core', pop: 58, jobs: 175 },
      { id: 'ginza', name: 'Ginza / Shimbashi', lat: 35.6655, lng: 139.7585, type: 'core', pop: 42, jobs: 195 },
      { id: 'bunkyo', name: 'Hongo / Todai (Bunkyo)', lat: 35.7130, lng: 139.7540, type: 'university', pop: 85, jobs: 110 },
      { id: 'asakusa', name: 'Asakusa / Oshiage', lat: 35.7118, lng: 139.8055, type: 'residential', pop: 125, jobs: 68 },
      { id: 'meguro', name: 'Meguro / Ebisu', lat: 35.6415, lng: 139.7155, type: 'residential', pop: 118, jobs: 82 },
      { id: 'haneda', name: 'Haneda / Kamata', lat: 35.5610, lng: 139.7480, type: 'airport', pop: 92, jobs: 145 }
    ],
    corridors: [
      {
        id: 'shuto_c1',
        name: 'Shuto Expy C1 Inner Loop',
        capacityPerHr: 3200,
        baseSpeedKmh: 56,
        points: [[35.6812, 139.7671], [35.698, 139.745], [35.676, 139.726], [35.658, 139.748], [35.6812, 139.7671]]
      },
      {
        id: 'shuto_4',
        name: 'Shuto Rt 4 Shinjuku Expy',
        capacityPerHr: 2900,
        baseSpeedKmh: 62,
        points: [[35.7040, 139.6350], [35.6896, 139.7006], [35.6812, 139.7671]]
      },
      {
        id: 'shuto_3',
        name: 'Shuto Rt 3 Shibuya Line',
        capacityPerHr: 2800,
        baseSpeedKmh: 60,
        points: [[35.6350, 139.6520], [35.6580, 139.7016], [35.668, 139.735]]
      },
      {
        id: 'shuto_5',
        name: 'Shuto Rt 5 Ikebukuro',
        capacityPerHr: 2700,
        baseSpeedKmh: 58,
        points: [[35.7295, 139.7109], [35.705, 139.738], [35.688, 139.756]]
      },
      {
        id: 'rainbow_bay',
        name: 'Rainbow Bridge & Bayshore',
        capacityPerHr: 2500,
        baseSpeedKmh: 64,
        points: [[35.6290, 139.7790], [35.634, 139.756], [35.6285, 139.7387]]
      },
      {
        id: 'yamanote_ne',
        name: 'Meiji / Showa Dori NE',
        capacityPerHr: 2400,
        baseSpeedKmh: 48,
        points: [[35.7495, 139.8050], [35.7141, 139.7774], [35.6812, 139.7671]]
      }
    ]
  },

  {
    id: 'losangeles',
    level: 5,
    name: 'Los Angeles, CA',
    subtitle: 'Freeway Sprawl Boss',
    difficulty: 'Master',
    description:
      'Polycentric sprawl and massive freeway interchanges (I-405, I-10, US-101). Tame the car capital with rapid commuter rail, LRT spines, and local feeders!',
    center: [34.045, -118.320],
    zoom: 11,
    startingCash: 9200000,
    municipalGrantPerHr: 115000,
    targets: {
      carSharePct: 34,
      congestionPct: 30,
      threeStarCarSharePct: 24
    },
    waterways: [
      {
        name: 'LA River Channel',
        points: [[34.150, -118.360], [34.105, -118.268], [34.045, -118.225], [33.975, -118.210]]
      }
    ],
    zones: [
      { id: 'dtla', name: 'Downtown LA', lat: 34.0522, lng: -118.2437, type: 'core', pop: 48, jobs: 210 },
      { id: 'ktown', name: 'Koreatown / Mid-Wilshire', lat: 34.0618, lng: -118.3005, type: 'core', pop: 128, jobs: 112 },
      { id: 'hollywood', name: 'Hollywood', lat: 34.0983, lng: -118.3267, type: 'hub', pop: 110, jobs: 95 },
      { id: 'westwood', name: 'Westwood / UCLA', lat: 34.0689, lng: -118.4452, type: 'university', pop: 96, jobs: 132 },
      { id: 'santamonica', name: 'Santa Monica', lat: 34.0195, lng: -118.4912, type: 'hub', pop: 108, jobs: 98 },
      { id: 'culver', name: 'Culver City', lat: 34.0211, lng: -118.3965, type: 'residential', pop: 92, jobs: 68 },
      { id: 'lax', name: 'LAX / El Segundo', lat: 33.9416, lng: -118.4085, type: 'airport', pop: 54, jobs: 148 },
      { id: 'pasadena', name: 'Pasadena', lat: 34.1478, lng: -118.1445, type: 'residential', pop: 145, jobs: 76 },
      { id: 'burbank', name: 'Burbank / North Hollywood', lat: 34.1680, lng: -118.3520, type: 'residential', pop: 152, jobs: 72 },
      { id: 'inglewood', name: 'Inglewood / South LA', lat: 33.9617, lng: -118.3531, type: 'residential', pop: 165, jobs: 48 },
      { id: 'silverlake', name: 'Silver Lake / Echo Park', lat: 34.0869, lng: -118.2702, type: 'residential', pop: 96, jobs: 44 },
      { id: 'beverlyhills', name: 'Beverly Hills / Century City', lat: 34.0650, lng: -118.4050, type: 'hub', pop: 78, jobs: 138 },
      { id: 'usc', name: 'USC / Exposition Park', lat: 34.0224, lng: -118.2851, type: 'university', pop: 88, jobs: 108 },
      { id: 'venice', name: 'Venice / Marina del Rey', lat: 33.9850, lng: -118.4695, type: 'residential', pop: 92, jobs: 52 },
      { id: 'glendale', name: 'Glendale / Eagle Rock', lat: 34.1425, lng: -118.2551, type: 'residential', pop: 132, jobs: 74 },
      { id: 'eastla', name: 'East LA / Boyle Heights', lat: 34.0239, lng: -118.1720, type: 'residential', pop: 148, jobs: 54 }
    ],
    corridors: [
      {
        id: 'i10',
        name: 'I-10 Santa Monica Fwy',
        capacityPerHr: 3200,
        baseSpeedKmh: 72,
        points: [[34.0195, -118.4912], [34.026, -118.396], [34.036, -118.305], [34.0522, -118.2437]]
      },
      {
        id: 'i405',
        name: 'I-405 Sepulveda Pass',
        capacityPerHr: 3400,
        baseSpeedKmh: 70,
        points: [[34.155, -118.465], [34.0689, -118.452], [34.0211, -118.415], [33.9416, -118.395]]
      },
      {
        id: 'us101_la',
        name: 'US-101 Hollywood Fwy',
        capacityPerHr: 3000,
        baseSpeedKmh: 68,
        points: [[34.1680, -118.3520], [34.0983, -118.3267], [34.068, -118.275], [34.0522, -118.2437]]
      },
      {
        id: 'i110',
        name: 'I-110 Harbor & Arroyo Fwy',
        capacityPerHr: 2800,
        baseSpeedKmh: 66,
        points: [[34.1478, -118.1445], [34.095, -118.205], [34.0522, -118.2437], [33.9617, -118.285]]
      },
      {
        id: 'wilshire',
        name: 'Wilshire Blvd Spine',
        capacityPerHr: 1900,
        baseSpeedKmh: 38,
        points: [[34.0195, -118.4912], [34.0689, -118.4452], [34.0618, -118.3005], [34.0522, -118.2437]]
      },
      {
        id: 'i105',
        name: 'I-105 Century / LAX Link',
        capacityPerHr: 2700,
        baseSpeedKmh: 70,
        points: [[33.9416, -118.4085], [33.945, -118.3531], [33.948, -118.280]]
      }
    ]
  }
];

/**
 * Deterministically build Origin-Destination (OD) commuter demand flows
 * and map each OD pair to the highway/bridge corridors cars use between them.
 */
export function buildCityDemandModel(city) {
  const flows = [];
  const zones = city.zones;

  // Scale overall city trip generation to match corridor capacities cleanly
  // so baseline traffic starts congested (around 65%–92% congestion index!)
  const totalCorridorCap = city.corridors.reduce((s, c) => s + c.capacityPerHr, 0);

  const rawPairs = [];
  let rawSum = 0;

  for (let i = 0; i < zones.length; i++) {
    for (let j = 0; j < zones.length; j++) {
      if (i === j) continue;
      const o = zones[i];
      const d = zones[j];
      const distKm = Math.max(1.2, haversineKm(o, d));
      // Gravity model: origin population * destination jobs / distance^0.55
      const weight = (o.pop * d.jobs) / Math.pow(distKm, 0.55);
      rawSum += weight;

      // Match corridors closest to the midpoint + corridor alignment between O and D
      const mid = { lat: (o.lat + d.lat) / 2, lng: (o.lng + d.lng) / 2 };
      const scored = city.corridors.map((c) => {
        let minMid = Infinity;
        let minO = Infinity;
        let minD = Infinity;
        for (let k = 1; k < c.points.length; k++) {
          minMid = Math.min(minMid, pointToSegmentKm(mid, c.points[k - 1], c.points[k]));
          minO = Math.min(minO, pointToSegmentKm(o, c.points[k - 1], c.points[k]));
          minD = Math.min(minD, pointToSegmentKm(d, c.points[k - 1], c.points[k]));
        }
        return { id: c.id, dist: minMid + 0.45 * (minO + minD) };
      });
      scored.sort((a, b) => a.dist - b.dist);
      // Pick up to 2 relevant corridors
      const matched = scored
        .filter((s, idx) => idx === 0 || s.dist < scored[0].dist * 1.45)
        .slice(0, 2)
        .map((s) => s.id);

      rawPairs.push({
        id: `${o.id}->${d.id}`,
        fromId: o.id,
        toId: d.id,
        from: o,
        to: d,
        distKm,
        weight,
        corridors: matched
      });
    }
  }

  // Baseline car demand ~ 1.45x total corridor capacity at rush peak, ~1.12x average
  const targetTotalTripsPerHr = totalCorridorCap * 1.18;

  for (const p of rawPairs) {
    const tripsPerHr = (p.weight / rawSum) * targetTotalTripsPerHr;
    if (tripsPerHr >= 8) {
      flows.push({
        id: p.id,
        fromId: p.fromId,
        toId: p.toId,
        distKm: p.distKm,
        tripsPerHr,
        corridors: p.corridors
      });
    }
  }

  return flows;
}
