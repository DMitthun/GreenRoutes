export interface GeoPoint {
  name: string;
  lat: number;
  lng: number;
}

export interface CommuteOption {
  id: 'car' | 'bus' | 'metro' | 'ev_bus' | 'ev_car';
  mode: string;
  title: string;
  subtitle: string;
  emissionsKg: number;
  costInr: number;
  timeMins: number;
  tag: string;
  recommended: boolean;
}

export interface CabQuote {
  id: string;
  name: string;
  serviceName: string;
  surgeMultiplier: number;
  perKmRate: number;
  baseFare: number;
  etaMins: number;
  deepLinkBase: string;
  note: string;
  estFareInr: number;
  fareRangeText: string;
  estCo2Kg: number;
  evEstCo2Kg: number;
  co2SavedWithEvKg: number;
}

export interface CalculationResult {
  distanceKm: number;
  options: CommuteOption[];
  lowestEmissionOption: CommuteOption;
  highestEmissionOption: CommuteOption;
  savedVsHighestKg: number;
  savedPercent: number;
  savedVsCarKg: number;
  savedVsCarPercent: number;
  monthlySavedKg: number;
  equivalentSeedlings10Yr: number;
  equivalentSmartphonesCharged: number;
  cabComparison: {
    quotes: CabQuote[];
    bestPlatform: CabQuote;
    highestPlatform: CabQuote;
    effectivePitchRangeInr: string;
  };
}

export interface BangaloreEvBusRoute {
  routeCode: string;
  corridor: string;
  fleetType: string;
  headwayMins: number;
  co2SavedPer10KmKg: number;
  fareRangeInr: string;
  status: string;
}

export interface MultiLegItem {
  id: string;
  legName: string;
  mode: string;
  distanceKm: number;
}

export interface LeaderboardEntry {
  rank: number;
  student: string;
  dept: string;
  co2SavedKg: number;
  badge: string;
}

export interface CommuteDataset {
  hackathon: {
    event: string;
    track: string;
    problemNumber: number;
    problemTitle: string;
    defaultDistanceKm: number;
    demoScenario: {
      origin: GeoPoint;
      destination: GeoPoint;
      distanceKm: number;
    };
  };
  fuelMultipliers: Record<string, { label: string; factor: number }>;
  carpoolDivisors: Record<string, { label: string; divisor: number }>;
  gridMultipliers: Record<string, { label: string; factor: number }>;
  frequencyOptions: Record<string, { label: string; multiplier: number }>;
  bangaloreEvBuses: BangaloreEvBusRoute[];
  multiLegTemplates: MultiLegItem[];
  leaderboard: LeaderboardEntry[];
}

export type NavTabId =
  | 'dashboard'
  | 'calculator'
  | 'multileg'
  | 'analytics'
  | 'savings'
  | 'leaderboard'
  | 'settings';
