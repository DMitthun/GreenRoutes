import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Calculator,
  Route,
  BarChart3,
  PiggyBank,
  Award,
  Settings,
  Download,
  Share2,
  Moon,
  Sun,
  Bell,
  Sparkles,
  Car,
  Bus,
  Train,
  Zap,
  Info,
  CheckCircle2,
  Plus,
  Trash2
} from 'lucide-react';
import {
  CalculationResult,
  CommuteDataset,
  GeoPoint,
  MultiLegItem,
  NavTabId
} from './types/commute';
import { GoogleStyleMap } from './components/GoogleStyleMap';
import { CabComparisonModal } from './components/CabComparisonModal';

const NAV_ITEMS: { id: NavTabId; label: string; icon: React.ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
  { id: 'calculator', label: 'Journey Calculator', icon: <Calculator size={17} /> },
  { id: 'multileg', label: 'Multi-Leg Planner', icon: <Route size={17} /> },
  { id: 'analytics', label: 'Emissions Analytics', icon: <BarChart3 size={17} /> },
  { id: 'savings', label: 'Savings Tracker', icon: <PiggyBank size={17} /> },
  { id: 'leaderboard', label: 'Leaderboard & Badges', icon: <Award size={17} /> },
  { id: 'settings', label: 'Settings', icon: <Settings size={17} /> }
];

export default function App() {
  const [dataset, setDataset] = useState<CommuteDataset | null>(null);
  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');
  const [darkMode, setDarkMode] = useState(false);

  // Journey state
  const [distanceKm, setDistanceKm] = useState<number>(10.0);
  const [origin, setOrigin] = useState<GeoPoint>({
    name: 'Home (Jayanagar 4th Block, Bengaluru)',
    lat: 12.9254,
    lng: 77.5938
  });
  const [originInput, setOriginInput] = useState(origin.name);
  const [destinationInput, setDestinationInput] = useState('');
  const [placeSearchBusy, setPlaceSearchBusy] = useState<'origin' | 'destination' | null>(null);
  const [placeSearchError, setPlaceSearchError] = useState('');
  const [destination, setDestination] = useState<GeoPoint>({
    name: 'College Campus (RVCE / Bengaluru Tech Hub)',
    lat: 12.9237,
    lng: 77.4987
  });
  const [frequencyKey, setFrequencyKey] = useState<string>('daily_5');
  const [fuelConfigKey, setFuelConfigKey] = useState<string>('petrol_compact');
  const [carpoolKey, setCarpoolKey] = useState<string>('solo');
  const [gridKey, setGridKey] = useState<string>('standard_grid');
  const [trafficFactor, setTrafficFactor] = useState<number>(1.0);
  const [mapModeFilter, setMapModeFilter] = useState<'ALL' | 'BUS' | 'CAR' | 'METRO' | 'EV'>('ALL');

  // Calculation results from JSON backend
  const [calcResult, setCalcResult] = useState<CalculationResult | null>(null);
  const [cabModalOpen, setCabModalOpen] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Multi-leg planner state
  const [legs, setLegs] = useState<MultiLegItem[]>([
    { id: '1', legName: 'Leg 1: Home to Feeder Bus / Metro', mode: 'ev_bus', distanceKm: 2.5 },
    { id: '2', legName: 'Leg 2: Rapid Transit Corridor', mode: 'metro', distanceKm: 6.0 },
    { id: '3', legName: 'Leg 3: Hub to College Gate', mode: 'bus_ev_blr', distanceKm: 1.5 }
  ]);
  const [emissionTargetKg, setEmissionTargetKg] = useState<number>(0.6);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 3200);
  };

  // Load initial JSON dataset from backend
  useEffect(() => {
    fetch('/api/commute-data')
      .then((r) => r.json())
      .then((data: CommuteDataset) => {
        setDataset(data);
        if (data?.hackathon?.demoScenario) {
          setOrigin(data.hackathon.demoScenario.origin);
          setDestination(data.hackathon.demoScenario.destination);
          setOriginInput(data.hackathon.demoScenario.origin.name);
          setDestinationInput(data.hackathon.demoScenario.destination.name);
          setDistanceKm(data.hackathon.demoScenario.distanceKm);
        }
      })
      .catch(() => showToast('Start backend server on :4000 for live JSON persistence'));
  }, []);

  useEffect(() => setOriginInput(origin.name), [origin.name]);
  useEffect(() => setDestinationInput(destination.name), [destination.name]);

  const findTypedPlace = async (target: 'origin' | 'destination') => {
    const query = (target === 'origin' ? originInput : destinationInput).trim();
    if (!query) {
      setPlaceSearchError(`Enter a ${target === 'origin' ? 'pickup' : 'destination'} place first.`);
      return;
    }
    setPlaceSearchBusy(target);
    setPlaceSearchError('');
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`);
      if (!response.ok) throw new Error('Place search is temporarily unavailable. Please try again.');
      const matches = await response.json();
      if (!matches.length) throw new Error(`We couldn’t find “${query}”. Try adding a city or area.`);
      const match = matches[0];
      const point: GeoPoint = {
        name: match.display_name.split(',').slice(0, 3).join(','),
        lat: Number(match.lat),
        lng: Number(match.lon)
      };
      if (target === 'origin') setOrigin(point); else setDestination(point);
    } catch (error) {
      setPlaceSearchError(error instanceof Error ? error.message : 'Could not find that place.');
    } finally {
      setPlaceSearchBusy(null);
    }
  };

  // Recalculate whenever parameters change
  const runCalculation = async (overrideDist?: number) => {
    const targetDist = overrideDist ?? distanceKm;
    try {
      const res = await fetch('/api/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          distanceKm: targetDist,
          fuelConfigKey,
          carpoolKey,
          gridKey,
          frequencyKey,
          trafficFactor
        })
      });
      const json: CalculationResult = await res.json();
      setCalcResult(json);
    } catch {
      // Local deterministic fallback if backend isn't reachable yet
      const carCo2 = Number(((targetDist * 0.182) / (carpoolKey === 'duo' ? 2 : carpoolKey === 'squad' ? 3 : 1)).toFixed(2));
      const busCo2 = Number((targetDist * 0.068).toFixed(2));
      const metroCo2 = Number((targetDist * 0.024).toFixed(2));
      const evBusCo2 = Number((targetDist * 0.022).toFixed(2));
      const evCarCo2 = Number((targetDist * 0.052).toFixed(2));
      const savedCar = Number(Math.max(0, carCo2 - metroCo2).toFixed(2));

      setCalcResult({
        distanceKm: targetDist,
        options: [
          {
            id: 'car',
            mode: 'CAR',
            title: 'Car (Solo Drive)',
            subtitle: 'Petrol, Compact, 1.2L',
            emissionsKg: carCo2,
            costInr: Math.round(65 + targetDist * 18.5 * trafficFactor),
            timeMins: Math.round((targetDist / 24) * 60 * trafficFactor),
            tag: 'Highest Footprint',
            recommended: false
          },
          {
            id: 'bus',
            mode: 'BUS',
            title: 'Bus (Transit)',
            subtitle: 'Shortest Road Path • Public Transit',
            emissionsKg: busCo2,
            costInr: Math.round(10 + targetDist * 2),
            timeMins: Math.round((targetDist / 17.1) * 60),
            tag: 'Medium Footprint',
            recommended: false
          },
          {
            id: 'metro',
            mode: 'METRO',
            title: 'Metro (Rapid Transit)',
            subtitle: 'Zero Traffic • Lowest Carbon',
            emissionsKg: metroCo2,
            costInr: Math.round(10 + targetDist * 1.5),
            timeMins: Math.round((targetDist / 30) * 60),
            tag: 'Lowest Carbon • Fastest',
            recommended: true
          },
          {
            id: 'ev_bus',
            mode: 'EV BUS',
            title: 'Bengaluru EV Bus',
            subtitle: 'Zero Tailpipe CO2 • BMTC E-Bus',
            emissionsKg: evBusCo2,
            costInr: Math.round(12 + targetDist * 2.2),
            timeMins: Math.round((targetDist / 18.5) * 60),
            tag: 'Eco EV Transit',
            recommended: false
          },
          {
            id: 'ev_car',
            mode: 'EV CAR',
            title: 'EV Cab / Electric Car',
            subtitle: 'Low-Emission Ride Option',
            emissionsKg: evCarCo2,
            costInr: Math.round(55 + targetDist * 15),
            timeMins: Math.round((targetDist / 25) * 60),
            tag: 'Low-Emission Cab',
            recommended: false
          }
        ],
        lowestEmissionOption: {
          id: 'metro',
          mode: 'METRO',
          title: 'Metro',
          subtitle: 'Rapid Transit',
          emissionsKg: metroCo2,
          costInr: Math.round(10 + targetDist * 1.5),
          timeMins: Math.round((targetDist / 30) * 60),
          tag: 'Best Choice',
          recommended: true
        },
        highestEmissionOption: {
          id: 'car',
          mode: 'CAR',
          title: 'Car (Solo)',
          subtitle: 'Solo Drive',
          emissionsKg: carCo2,
          costInr: Math.round(65 + targetDist * 18.5),
          timeMins: Math.round((targetDist / 24) * 60),
          tag: 'Warning',
          recommended: false
        },
        savedVsHighestKg: savedCar,
        savedPercent: carCo2 > 0 ? Number(((savedCar / carCo2) * 100).toFixed(1)) : 0,
        savedVsCarKg: savedCar,
        savedVsCarPercent: carCo2 > 0 ? Number(((savedCar / carCo2) * 100).toFixed(1)) : 0,
        monthlySavedKg: Number((savedCar * 20).toFixed(1)),
        equivalentSeedlings10Yr: Number((savedCar * 1.33).toFixed(1)),
        equivalentSmartphonesCharged: Number((savedCar * 8.1).toFixed(1)),
        cabComparison: {
          quotes: [
            {
              id: 'rapido',
              name: 'Rapido',
              serviceName: 'Rapido Cab / Auto-Lite',
              surgeMultiplier: 1.04,
              perKmRate: 14,
              baseFare: 32,
              etaMins: 3,
              deepLinkBase: 'https://www.rapido.bike/',
              note: 'Fastest pickup near campus gates',
              estFareInr: Math.round((32 + targetDist * 14) * 1.04),
              fareRangeText: `₹${Math.round((32 + targetDist * 14) * 0.98)} – ₹${Math.round((32 + targetDist * 14) * 1.12)}`,
              estCo2Kg: carCo2,
              evEstCo2Kg: evCarCo2,
              co2SavedWithEvKg: Number((carCo2 - evCarCo2).toFixed(2))
            },
            {
              id: 'ola',
              name: 'Ola',
              serviceName: 'Ola Mini / Prime',
              surgeMultiplier: 1.12,
              perKmRate: 16.2,
              baseFare: 42,
              etaMins: 6,
              deepLinkBase: 'https://book.olacabs.com/',
              note: 'Competitive Bengaluru ride fare',
              estFareInr: Math.round((42 + targetDist * 16.2) * 1.12),
              fareRangeText: `₹${Math.round((42 + targetDist * 16.2) * 1.05)} – ₹${Math.round((42 + targetDist * 16.2) * 1.2)}`,
              estCo2Kg: carCo2,
              evEstCo2Kg: evCarCo2,
              co2SavedWithEvKg: Number((carCo2 - evCarCo2).toFixed(2))
            },
            {
              id: 'uber',
              name: 'Uber',
              serviceName: 'Uber Go / Premier',
              surgeMultiplier: 1.18,
              perKmRate: 17.5,
              baseFare: 48,
              etaMins: 4,
              deepLinkBase: 'https://m.uber.com/ul/?action=setPickup',
              note: 'Reliable campus drop-off',
              estFareInr: Math.round((48 + targetDist * 17.5) * 1.18),
              fareRangeText: `₹${Math.round((48 + targetDist * 17.5) * 1.1)} – ₹${Math.round((48 + targetDist * 17.5) * 1.26)}`,
              estCo2Kg: carCo2,
              evEstCo2Kg: evCarCo2,
              co2SavedWithEvKg: Number((carCo2 - evCarCo2).toFixed(2))
            }
          ],
          bestPlatform: {
            id: 'rapido',
            name: 'Rapido',
            serviceName: 'Rapido Cab / Auto-Lite',
            surgeMultiplier: 1.04,
            perKmRate: 14,
            baseFare: 32,
            etaMins: 3,
            deepLinkBase: 'https://www.rapido.bike/',
            note: 'Lowest fare & quick student dispatch',
            estFareInr: Math.round((32 + targetDist * 14) * 1.04),
            fareRangeText: `₹${Math.round((32 + targetDist * 14) * 0.98)} – ₹${Math.round((32 + targetDist * 14) * 1.12)}`,
            estCo2Kg: carCo2,
            evEstCo2Kg: evCarCo2,
            co2SavedWithEvKg: Number((carCo2 - evCarCo2).toFixed(2))
          },
          highestPlatform: {
            id: 'uber',
            name: 'Uber',
            serviceName: 'Uber Go / Premier',
            surgeMultiplier: 1.18,
            perKmRate: 17.5,
            baseFare: 48,
            etaMins: 4,
            deepLinkBase: 'https://m.uber.com/ul/?action=setPickup',
            note: 'Reliable campus drop-off',
            estFareInr: Math.round((48 + targetDist * 17.5) * 1.18),
            fareRangeText: `₹${Math.round((48 + targetDist * 17.5) * 1.1)} – ₹${Math.round((48 + targetDist * 17.5) * 1.26)}`,
            estCo2Kg: carCo2,
            evEstCo2Kg: evCarCo2,
            co2SavedWithEvKg: Number((carCo2 - evCarCo2).toFixed(2))
          },
          effectivePitchRangeInr: `₹${Math.max(45, Math.round((32 + targetDist * 14) * 0.98))} – ₹${Math.round((32 + targetDist * 14) * 1.22)}`
        }
      });
    }
  };

  useEffect(() => {
    runCalculation();
  }, [distanceKm, fuelConfigKey, carpoolKey, gridKey, frequencyKey, trafficFactor]);

  const handleLogCommute = async (modeTitle: string, co2Saved: number) => {
    try {
      const res = await fetch('/api/log-commute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modeTitle, distanceKm, co2SavedKg: co2Saved })
      });
      const data = await res.json();
      if (data?.updatedLeaderboard && dataset) {
        setDataset({ ...dataset, leaderboard: data.updatedLeaderboard });
      }
      showToast(`Logged ${modeTitle} trip (+${co2Saved} kg CO₂e saved) to JSON store!`);
    } catch {
      showToast(`Logged ${modeTitle} trip locally!`);
    }
  };

  const handleExportCsv = () => {
    if (!calcResult) return;
    const rows = [
      ['Mode', 'Distance (km)', 'Emissions (kg CO2e)', 'Est Cost (INR)', 'Est Time (mins)'],
      ...calcResult.options.map((o) => [
        o.title,
        String(calcResult.distanceKm),
        String(o.emissionsKg),
        String(o.costInr),
        String(o.timeMins)
      ])
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sdg13-commute-${calcResult.distanceKm}km.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported commute comparison CSV!');
  };

  // Multi-leg total emissions
  const multiLegSummary = useMemo(() => {
    const rateMap: Record<string, number> = {
      car_petrol: 0.182,
      car_ev: 0.052,
      bus_diesel: 0.068,
      bus_ev_blr: 0.022,
      metro: 0.024,
      ev_bus: 0.022
    };
    const totalKm = legs.reduce((acc, l) => acc + l.distanceKm, 0);
    const totalKg = Number(
      legs.reduce((acc, l) => acc + l.distanceKm * (rateMap[l.mode] ?? 0.05), 0).toFixed(3)
    );
    const exceeds = totalKg > emissionTargetKg;
    return { totalKm, totalKg, exceeds };
  }, [legs, emissionTargetKg]);

  const maxBarEmissions = useMemo(() => {
    if (!calcResult) return 2;
    return Math.max(0.5, ...calcResult.options.map((o) => o.emissionsKg));
  }, [calcResult]);

  const animateDepthClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const control = (event.target as HTMLElement).closest<HTMLElement>(
      'button, a, input, select, [role="button"], .leaflet-interactive, .leaflet-marker-icon'
    );
    if (!control || control.matches(':disabled, [aria-disabled="true"]')) return;
    control.classList.remove('gm-depth-pop');
    void control.offsetWidth;
    control.classList.add('gm-depth-pop');
    window.setTimeout(() => control.classList.remove('gm-depth-pop'), 540);
  };

  return (
    <div className={`gm-app ${darkMode ? 'dark' : ''}`} onClickCapture={animateDepthClick}>
      <div className="gm-world-backdrop" aria-hidden="true">
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="routeGlow" x1="0" x2="1"><stop stopColor="#22d3ee" /><stop offset=".52" stopColor="#59f0b8" /><stop offset="1" stopColor="#8bffcf" /></linearGradient>
          </defs>
          <g className="gm-world-grid">
            {/* Natural Earth inspired continent outlines, drawn in a Robinson-like world layout. */}
            <path d="M100 238 117 217 144 207 164 190 197 193 220 181 252 187 267 202 300 200 322 214 349 215 362 231 388 235 405 252 396 269 375 278 364 297 347 304 338 326 319 337 305 356 289 366 282 388 263 396 255 420 237 428 232 447 213 445 205 424 191 418 180 398 161 395 151 374 135 365 129 343 116 330 120 313 103 298 111 281 97 267Z" />
            <path d="M352 411 370 408 383 419 389 435 407 443 412 461 430 472 427 492 439 509 431 528 437 547 423 567 420 592 405 611 400 640 384 665 376 699 362 729 349 761 332 748 324 719 318 687 306 665 307 638 295 616 298 592 285 568 289 547 275 526 283 508 281 485 295 466 302 445 321 436 332 419Z" />
            <path d="M419 268 432 252 451 246 461 231 480 225 495 211 517 207 529 194 549 191 561 202 553 216 535 222 526 238 508 246 496 264 477 270 465 285 447 287 435 280Z" />
            <path d="M571 230 584 218 598 222 602 235 590 245 579 241Z" />
            <path d="M598 282 612 270 626 277 632 293 626 307 612 306 604 296Z" />
            <path d="M638 309 656 294 675 297 690 309 705 305 722 316 741 314 756 328 774 328 790 344 803 363 798 386 786 401 780 423 762 438 754 462 737 481 732 509 714 531 705 560 688 585 680 619 664 648 651 632 646 601 632 579 634 551 622 529 625 503 612 484 616 460 603 444 609 420 598 404 601 379 589 360 595 340 586 322Z" />
            <path d="M646 278 657 266 670 270 671 283 660 291Z" />
            <path d="M686 250 701 238 720 241 734 233 753 238 772 225 796 229 814 218 840 223 859 215 879 222 900 218 920 230 943 227 962 239 983 232 1000 245 1022 240 1042 253 1060 252 1076 269 1095 272 1108 288 1128 296 1142 312 1160 319 1171 339 1160 357 1142 362 1125 351 1107 357 1088 345 1072 353 1054 341 1037 346 1017 332 1000 337 982 323 963 329 943 313 924 318 905 301 888 308 870 292 851 297 834 281 816 286 799 270 780 276 762 258 743 263 728 248 707 254Z" />
            <path d="M1055 361 1072 358 1088 371 1104 382 1119 396 1135 403 1145 418 1160 426 1165 442 1180 452 1183 469 1196 481 1190 496 1177 490 1168 477 1153 470 1142 455 1127 447 1119 432 1102 427 1092 412 1078 405 1070 390 1059 381Z" />
            <path d="M1196 566 1218 555 1242 559 1262 568 1284 571 1302 587 1314 605 1307 624 1292 636 1272 638 1254 650 1232 644 1215 633 1198 626 1184 609 1184 589Z" />
            <path d="M1244 340 1255 328 1263 339 1261 355 1253 368 1246 362Z M1281 375 1290 369 1298 379 1293 392Z" />
            <path d="M684 650 692 662 690 681 684 695 679 680Z" />
            <path d="M281 185 287 178 293 184 289 192Z M306 177 312 172 318 178 313 185Z M122 199 130 193 139 197 135 205Z" />
          </g>
          <g className="gm-world-links">
            <path d="M255 328 Q479 180 720 250 T1025 312 T1255 346" />
            <path d="M377 496 Q535 360 720 250 T1030 404 T1240 594" />
            <path d="M720 250 Q830 377 1025 312 T1130 442" />
            <path d="M255 328 Q441 478 548 573 T680 447 T1025 312" />
          </g>
          <path className="gm-world-route" d="M255 328 Q480 154 720 250 T1025 312 T1255 346" />
          <g className="gm-world-nodes">
            <circle cx="255" cy="328" r="7" /><circle cx="377" cy="496" r="5" /><circle cx="548" cy="573" r="6" />
            <circle cx="720" cy="250" r="5" /><circle cx="680" cy="447" r="7" /><circle cx="890" cy="280" r="5" />
            <circle cx="1025" cy="312" r="6" /><circle cx="1130" cy="442" r="5" /><circle cx="1255" cy="346" r="7" />
            <circle cx="1240" cy="594" r="5" />
          </g>
        </svg>
        <div className="gm-world-scan" />
      </div>
      {/* Left Sidebar (matches reference layout & subtags) */}
      <aside className="gm-sidebar">
        <div className="gm-brand">
          <div className="gm-brand-logo">
            <Zap size={20} />
          </div>
          <div>
            <div className="gm-brand-title">Compare Your Commute</div>
            <div className="gm-brand-sub">SDG 13 Mini Hackathon</div>
          </div>
        </div>

        <nav className="gm-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`gm-nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="gm-sidebar-footer">
          <div className="gm-avatar">AR</div>
          <div>
            <div className="gm-user-name">Alex Rivera • Student User</div>
            <div className="gm-user-role">Active Commuter • SDG 13</div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="gm-main">
        {/* Top Header */}
        <header className="gm-topbar">
          <div>
            <h1 className="gm-page-title">Compare Your Commute — Student Carbon Estimator</h1>
            <div className="gm-meta-pills">
              <span className="gm-meta-tag">Event 4: Code the Shift</span>
              <span className="gm-meta-tag green">SDG 13: Climate Action</span>
              <span className="gm-meta-tag">Demo Mode: {distanceKm.toFixed(1)} km Journey</span>
            </div>
          </div>

          <div className="gm-header-actions">
            <button type="button" className="gm-top-btn" onClick={handleExportCsv}>
              <Download size={14} /> Export Report (PDF/CSV)
            </button>
            <button
              type="button"
              className="gm-top-btn"
              onClick={() =>
                showToast(
                  `Shareable SDG-13 summary: ${calcResult?.lowestEmissionOption.title} saves ${calcResult?.savedVsCarKg} kg CO₂e over ${distanceKm} km!`
                )
              }
            >
              <Share2 size={14} /> Share Impact
            </button>
            <button
              type="button"
              className="gm-top-btn"
              onClick={() => setDarkMode((d) => !d)}
            >
              {darkMode ? <Sun size={14} /> : <Moon size={14} />}
              {darkMode ? 'Light Mode' : 'Toggle Dark Mode'}
            </button>
            <button
              type="button"
              className="gm-top-btn"
              onClick={() =>
                showToast('2 alerts: Namma Metro & BMTC EV Bus save up to 87% CO₂e vs Solo Car.')
              }
            >
              <Bell size={14} /> Notifications (2)
            </button>
          </div>
        </header>

        {statusToast && (
          <div className="gm-toast">
            <CheckCircle2 size={16} />
            <span>{statusToast}</span>
          </div>
        )}

        {/* TAB 1: DASHBOARD (Exact 4 KPI Cards + 3-Column Bento Grid) */}
        {activeTab === 'dashboard' && calcResult && (
          <>
            {/* Top 4 KPI Strip */}
            <section className="gm-kpi-grid">
              <div className="gm-kpi-card kpi-green">
                <div className="gm-kpi-top">
                  <span>Lowest Emission Option</span>
                  <span className="gm-badge-green">Best Choice ★</span>
                </div>
                <div className="gm-kpi-value">{calcResult.lowestEmissionOption.title}</div>
                <div className="gm-kpi-sub">({calcResult.lowestEmissionOption.emissionsKg} kg CO₂e)</div>
              </div>

              <div className="gm-kpi-card kpi-amber">
                <div className="gm-kpi-top">
                  <span>Highest Emission Option</span>
                  <span className="gm-badge-red">Warning</span>
                </div>
                <div className="gm-kpi-value">{calcResult.highestEmissionOption.title}</div>
                <div className="gm-kpi-sub">({calcResult.highestEmissionOption.emissionsKg} kg CO₂e)</div>
              </div>

              <div className="gm-kpi-card kpi-teal">
                <div className="gm-kpi-top">
                  <span>Potential Carbon Savings</span>
                  <span className="gm-badge-outline">Saved vs Car</span>
                </div>
                <div className="gm-kpi-value">{calcResult.savedVsCarKg} kg CO₂e</div>
                <div className="gm-kpi-sub">({calcResult.savedVsCarPercent}% Saved)</div>
              </div>

              <div className="gm-kpi-card kpi-blue">
                <div className="gm-kpi-top">
                  <span>Monthly Student Impact</span>
                  <span className="gm-badge-muted">Eco Commuter</span>
                </div>
                <div className="gm-kpi-value">{calcResult.monthlySavedKg} kg CO₂e Saved</div>
                <div className="gm-progress-track">
                  <div className="gm-progress-fill" style={{ width: '78%' }} />
                </div>
                <div className="gm-kpi-sub">Progress to Level 3 Eco Rank</div>
              </div>
            </section>

            {/* 3-Column Bento Workspace */}
            <section className="gm-bento-grid">
              {/* Column 1: 1. Journey Parameters & Travel Modes */}
              <div className="gm-panel">
                <h2 className="gm-panel-title">1. Journey Parameters & Travel Modes</h2>

                <div className="gm-field">
                  <div className="gm-field-row">
                    <label>Distance Input</label>
                    <div className="gm-num-box">
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        max="50"
                        value={distanceKm}
                        onChange={(e) => setDistanceKm(Number(e.target.value) || 0)}
                      />
                      <span>km</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="50"
                    step="0.5"
                    value={distanceKm}
                    onChange={(e) => setDistanceKm(Number(e.target.value))}
                    className="gm-slider"
                  />
                  <div className="gm-range-labels">
                    <span>0 km</span>
                    <span>50 km</span>
                  </div>
                </div>

                <div className="gm-trip-entry">
                  <div className="gm-trip-entry-heading">
                    <span className="gm-trip-route-icon"><span /></span>
                    <div><strong>Where are you going?</strong><small>Enter a pickup and destination</small></div>
                  </div>
                  <form className="gm-trip-fields" onSubmit={(event) => { event.preventDefault(); void findTypedPlace('origin'); void findTypedPlace('destination'); }}>
                    <label className="gm-trip-field">
                      <span className="gm-trip-dot pickup-dot" />
                      <span className="gm-trip-field-copy"><small>FROM</small><input aria-label="Pickup location" placeholder="Pickup location" value={originInput} onChange={(event) => setOriginInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void findTypedPlace('origin'); } }} /></span>
                      <button type="button" className="gm-trip-set" onClick={() => void findTypedPlace('origin')} disabled={placeSearchBusy === 'origin'}>{placeSearchBusy === 'origin' ? 'Finding…' : 'Set'}</button>
                    </label>
                    <div className="gm-trip-connector" />
                    <label className="gm-trip-field">
                      <span className="gm-trip-dot destination-dot" />
                      <span className="gm-trip-field-copy"><small>TO</small><input aria-label="Destination location" placeholder="Where to?" value={destinationInput} onChange={(event) => setDestinationInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void findTypedPlace('destination'); } }} /></span>
                      <button type="button" className="gm-trip-set" onClick={() => void findTypedPlace('destination')} disabled={placeSearchBusy === 'destination'}>{placeSearchBusy === 'destination' ? 'Finding…' : 'Set'}</button>
                    </label>
                    <button type="submit" className="gm-trip-go" disabled={placeSearchBusy !== null}>{placeSearchBusy ? 'Finding places…' : 'Show my route'}</button>
                  </form>
                  <div className="gm-trip-current"><span>{origin.name}</span><b>→</b><span>{destination.name}</span></div>
                  {placeSearchError && <div className="gm-trip-error" role="status">{placeSearchError}</div>}
                </div>

                <div className="gm-field">
                  <label>Travel Frequency</label>
                  <select
                    value={frequencyKey}
                    onChange={(e) => setFrequencyKey(e.target.value)}
                    className="gm-select"
                  >
                    {dataset &&
                      Object.entries(dataset.frequencyOptions).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="gm-sub-heading">Advanced Config</div>

                <div className="gm-field">
                  <label>Fuel Type / Vehicle Size</label>
                  <select
                    value={fuelConfigKey}
                    onChange={(e) => setFuelConfigKey(e.target.value)}
                    className="gm-select"
                  >
                    {dataset &&
                      Object.entries(dataset.fuelMultipliers).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="gm-field">
                  <label>Carpooling Factor</label>
                  <select
                    value={carpoolKey}
                    onChange={(e) => setCarpoolKey(e.target.value)}
                    className="gm-select"
                  >
                    {dataset &&
                      Object.entries(dataset.carpoolDivisors).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="gm-field">
                  <label>Transit Electricity Mix / Traffic</label>
                  <select
                    value={gridKey}
                    onChange={(e) => setGridKey(e.target.value)}
                    className="gm-select"
                  >
                    {dataset &&
                      Object.entries(dataset.gridMultipliers).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                  </select>
                </div>

                <button
                  type="button"
                  className="gm-calc-btn"
                  onClick={() => {
                    runCalculation();
                    showToast(`Calculated commute emissions for ${distanceKm.toFixed(1)} km!`);
                  }}
                >
                  <Sparkles size={16} /> Calculate & Compare Journey
                </button>

                <div className="gm-sample-note">
                  <Info size={14} />
                  <span>
                    <strong>Sample Data:</strong> Using Hackathon SDG 13 emission factors + EV & Cab quotes
                  </span>
                </div>
              </div>

              {/* Column 2: 2. Travel Mode Comparison + CO2 vs Time Chart */}
              <div className="gm-panel">
                <h2 className="gm-panel-title">
                  2. Travel Mode Comparison (For {calcResult.distanceKm.toFixed(0)} km)
                </h2>

                <div className="gm-mode-stack">
                  {calcResult.options.map((opt) => {
                    const pct = Math.min(100, Math.round((opt.emissionsKg / maxBarEmissions) * 100));
                    const isCarFamily = opt.id === 'car' || opt.id === 'ev_car';
                    const isBusFamily = opt.id === 'bus' || opt.id === 'ev_bus';
                    const barClass =
                      opt.id === 'car'
                        ? 'bar-red'
                        : opt.id === 'ev_car'
                        ? 'bar-teal'
                        : opt.id === 'bus'
                        ? 'bar-amber'
                        : opt.id === 'ev_bus'
                        ? 'bar-emerald'
                        : 'bar-blue';

                    return (
                      <div key={opt.id} className={`gm-mode-card mode-${opt.id}`}>
                        <div className="gm-mode-header">
                          <span className={`gm-mode-pill ${barClass}`}>{opt.mode}</span>
                          {opt.recommended && (
                            <span className="gm-rec-pill">RECOMMENDED</span>
                          )}
                          {isCarFamily && (
                            <button
                              type="button"
                              className="gm-cab-compare-link"
                              onClick={() => setCabModalOpen(true)}
                            >
                              Compare Uber / Ola / Rapido →
                            </button>
                          )}
                        </div>

                        <div className="gm-mode-body">
                          <div className="gm-mode-icon-box">
                            {opt.id === 'car' || opt.id === 'ev_car' ? (
                              <Car size={22} />
                            ) : opt.id === 'bus' || opt.id === 'ev_bus' ? (
                              <Bus size={22} />
                            ) : (
                              <Train size={22} />
                            )}
                          </div>

                          <div className="gm-mode-info">
                            <div className="gm-mode-title-row">
                              <strong>{opt.title}</strong>
                              <span className="gm-mode-co2">{opt.emissionsKg} kg CO₂e</span>
                            </div>
                            <div className="gm-mode-meta">
                              <span>
                                Time: {opt.timeMins} mins • Cost: ₹{opt.costInr}
                              </span>
                              <span className="gm-mode-tag">{opt.tag}</span>
                            </div>
                            <div className="gm-meter-track">
                              <div className={`gm-meter-fill ${barClass}`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        </div>

                        <div className="gm-mode-actions">
                          <button
                            type="button"
                            className="gm-mini-btn"
                            onClick={() =>
                              handleLogCommute(
                                opt.title,
                                Number(Math.max(0, calcResult.highestEmissionOption.emissionsKg - opt.emissionsKg).toFixed(2))
                              )
                            }
                          >
                            Log This Trip
                          </button>
                          {isBusFamily && (
                            <button
                              type="button"
                              className="gm-mini-btn"
                              onClick={() => setActiveTab('savings')}
                            >
                              Bengaluru EV Buses
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Horizontal Bar Chart: CO2 Emissions vs Commute Time */}
                <div className="gm-chart-box">
                  <div className="gm-chart-title">CO₂ Emissions (kg) vs Commute Time (mins)</div>
                  {calcResult.options.slice(0, 4).map((o) => (
                    <div key={o.id} className="gm-bar-row">
                      <span className="gm-bar-label">{o.mode}</span>
                      <div className="gm-bar-bg">
                        <div
                          className={`gm-bar-fg ${
                            o.id === 'car'
                              ? 'bar-red'
                              : o.id === 'bus'
                              ? 'bar-amber'
                              : o.id === 'ev_bus'
                              ? 'bar-emerald'
                              : 'bar-blue'
                          }`}
                          style={{
                            width: `${Math.min(100, Math.round((o.emissionsKg / maxBarEmissions) * 100))}%`
                          }}
                        />
                      </div>
                      <span className="gm-bar-val">
                        {o.emissionsKg}kg / {o.timeMins}m
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Column 3: Savings Breakdown + Interactive Google-Style Map + SDG 13 Steps */}
              <div className="gm-right-stack">
                <div className="gm-panel">
                  <div className="gm-panel-title">Climate Action & Savings Breakdown</div>
                  <div className="gm-big-save">
                    Save {calcResult.savedVsCarKg} kg CO₂e ({calcResult.savedVsCarPercent}%)
                  </div>
                  <div className="gm-muted-sm">
                    by choosing <strong>{calcResult.lowestEmissionOption.title}</strong> over Solo Car
                  </div>

                  <div className="gm-donut-row">
                    <div
                      className="gm-donut"
                      style={{
                        background: `conic-gradient(#1a73e8 0% 22%, #f9ab00 22% 52%, #ea4335 52% 100%)`
                      }}
                    >
                      <div className="gm-donut-hole">CO₂e</div>
                    </div>
                    <div className="gm-equiv-list">
                      <div className="gm-equiv-title">
                        {calcResult.savedVsCarKg} kg CO₂ saved is equivalent to:
                      </div>
                      <div>🌱 {calcResult.equivalentSeedlings10Yr} tree seedlings grown for 10 years</div>
                      <div>🔋 {calcResult.equivalentSmartphonesCharged} smartphones charged</div>
                      <button
                        type="button"
                        className="gm-cab-pill-btn"
                        onClick={() => setCabModalOpen(true)}
                      >
                        🚕 Cab Fare Pitch: {calcResult.cabComparison.effectivePitchRangeInr} (Compare)
                      </button>
                    </div>
                  </div>
                </div>

                {/* Interactive Map Card */}
                <div className="gm-panel gm-map-panel">
                  <div className="gm-map-header-row">
                    <h2 className="gm-panel-title" style={{ marginBottom: 0 }}>
                      Interactive Route Map
                    </h2>
                    <div className="gm-filter-pills">
                      {(['ALL', 'BUS', 'CAR', 'METRO', 'EV'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          className={`gm-filter-chip ${mapModeFilter === f ? 'active' : ''}`}
                          onClick={() => setMapModeFilter(f)}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  <GoogleStyleMap
                    origin={origin}
                    destination={destination}
                    onSelectOrigin={(pt) => {
                      setOrigin(pt);
                      showToast(`Origin updated: ${pt.name}`);
                    }}
                    onSelectDestination={(pt) => {
                      setDestination(pt);
                      showToast(`Destination updated: ${pt.name}`);
                    }}
                    onRouteDistanceComputed={(roadKm) => {
                      if (Math.abs(roadKm - distanceKm) > 0.3) {
                        setDistanceKm(roadKm);
                      }
                    }}
                    activeModeFilter={mapModeFilter}
                    trafficFactor={trafficFactor}
                  />
                </div>

                {/* SDG 13 Impact & Actionable Steps */}
                <div className="gm-panel">
                  <h2 className="gm-panel-title">SDG 13 Impact & Actionable Steps</h2>
                  <div className="gm-sdg-callout">
                    <CheckCircle2 size={16} />
                    <span>
                      Choosing Metro or EV Bus saves up to <strong>{calcResult.monthlySavedKg} kg CO₂</strong>/month!
                    </span>
                  </div>
                  <div className="gm-muted-sm" style={{ marginTop: 8 }}>
                    SDG 13 Student Challenge — 85% towards Campus Green Badge
                  </div>
                  <div className="gm-progress-track" style={{ marginTop: 8 }}>
                    <div className="gm-progress-fill" style={{ width: '85%' }} />
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {/* TAB 2: JOURNEY CALCULATOR */}
        {activeTab === 'calculator' && calcResult && (
          <section className="gm-panel">
            <h2 className="gm-panel-title">Journey Calculator — Live Traffic, EV & Cab Fare Engine</h2>
            <p className="gm-muted">
              Adjust distance, traffic congestion multiplier, and compare every commute option + Uber/Ola/Rapido fares.
            </p>
            <div className="gm-two-col">
              <div className="gm-field">
                <label>Journey Distance (km): {distanceKm.toFixed(1)} km</label>
                <input
                  type="range"
                  min="1"
                  max="50"
                  step="0.5"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(Number(e.target.value))}
                  className="gm-slider"
                />
              </div>
              <div className="gm-field">
                <label>Traffic Factor ({trafficFactor.toFixed(2)}x)</label>
                <input
                  type="range"
                  min="0.8"
                  max="1.7"
                  step="0.05"
                  value={trafficFactor}
                  onChange={(e) => setTrafficFactor(Number(e.target.value))}
                  className="gm-slider"
                />
              </div>
            </div>

            <div className="gm-table-wrap">
              <table className="gm-table">
                <thead>
                  <tr>
                    <th>Mode</th>
                    <th>CO₂e (kg)</th>
                    <th>Est. Cost</th>
                    <th>Est. Time</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {calcResult.options.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <strong>{o.title}</strong> — <span className="gm-muted-sm">{o.subtitle}</span>
                      </td>
                      <td>{o.emissionsKg} kg</td>
                      <td>₹{o.costInr}</td>
                      <td>{o.timeMins} mins</td>
                      <td>
                        {(o.id === 'car' || o.id === 'ev_car') && (
                          <button
                            type="button"
                            className="gm-mini-btn"
                            onClick={() => setCabModalOpen(true)}
                          >
                            Compare Cabs
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: MULTI-LEG PLANNER */}
        {activeTab === 'multileg' && (
          <section className="gm-panel">
            <h2 className="gm-panel-title">Multi-Leg Commute & Emissions Target Planner</h2>
            <p className="gm-muted">
              Combine feeder EV buses, Metro corridors, and campus legs to stay under your student CO₂e budget.
            </p>

            <div className="gm-two-col" style={{ marginBottom: 16 }}>
              <div className="gm-field">
                <label>Target Emissions Cap (kg CO₂e): {emissionTargetKg.toFixed(2)} kg</label>
                <input
                  type="range"
                  min="0.1"
                  max="2.5"
                  step="0.05"
                  value={emissionTargetKg}
                  onChange={(e) => setEmissionTargetKg(Number(e.target.value))}
                  className="gm-slider"
                />
              </div>
              <div className="gm-stat-box">
                <div>
                  Total Leg Distance: <strong>{multiLegSummary.totalKm.toFixed(1)} km</strong>
                </div>
                <div>
                  Total Estimated Emissions:{' '}
                  <strong className={multiLegSummary.exceeds ? 'text-red' : 'text-green'}>
                    {multiLegSummary.totalKg} kg CO₂e
                  </strong>
                </div>
              </div>
            </div>

            {legs.map((leg) => (
              <div key={leg.id} className="gm-leg-row">
                <input
                  type="text"
                  value={leg.legName}
                  onChange={(e) =>
                    setLegs((prev) =>
                      prev.map((item) => (item.id === leg.id ? { ...item, legName: e.target.value } : item))
                    )
                  }
                  className="gm-input"
                />
                <select
                  value={leg.mode}
                  onChange={(e) =>
                    setLegs((prev) =>
                      prev.map((item) => (item.id === leg.id ? { ...item, mode: e.target.value } : item))
                    )
                  }
                  className="gm-select"
                >
                  <option value="ev_bus">Bengaluru EV Bus (0.022 kg/km)</option>
                  <option value="metro">Metro (0.024 kg/km)</option>
                  <option value="bus_diesel">Standard Bus (0.068 kg/km)</option>
                  <option value="car_ev">EV Car (0.052 kg/km)</option>
                  <option value="car_petrol">Petrol Car (0.182 kg/km)</option>
                </select>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={leg.distanceKm}
                  onChange={(e) =>
                    setLegs((prev) =>
                      prev.map((item) =>
                        item.id === leg.id ? { ...item, distanceKm: Number(e.target.value) || 0 } : item
                      )
                    )
                  }
                  className="gm-num-input"
                />
                <button
                  type="button"
                  className="gm-icon-btn"
                  onClick={() => setLegs((prev) => prev.filter((item) => item.id !== leg.id))}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}

            <button
              type="button"
              className="gm-top-btn"
              style={{ marginTop: 12 }}
              onClick={() =>
                setLegs((prev) => [
                  ...prev,
                  {
                    id: String(Date.now()),
                    legName: `Leg ${prev.length + 1}: Campus Connection`,
                    mode: 'ev_bus',
                    distanceKm: 2.0
                  }
                ])
              }
            >
              <Plus size={14} /> Add Journey Leg
            </button>
          </section>
        )}

        {/* TAB 4: EMISSIONS ANALYTICS */}
        {activeTab === 'analytics' && calcResult && (
          <section className="gm-panel">
            <h2 className="gm-panel-title">Emissions Analytics — SDG 13 Comparison</h2>
            <p className="gm-muted">
              Lowest emission option: <strong>{calcResult.lowestEmissionOption.title}</strong> (
              {calcResult.lowestEmissionOption.emissionsKg} kg CO₂e) vs Highest:{' '}
              <strong>{calcResult.highestEmissionOption.title}</strong> (
              {calcResult.highestEmissionOption.emissionsKg} kg CO₂e). Savings:{' '}
              <strong>{calcResult.savedVsHighestKg} kg CO₂e</strong> ({calcResult.savedPercent}%).
            </p>
            <div className="gm-analytics-cards">
              {calcResult.options.map((o) => (
                <div key={o.id} className="gm-stat-card">
                  <div className="gm-stat-label">{o.title}</div>
                  <div className="gm-stat-num">{o.emissionsKg} kg CO₂e</div>
                  <div className="gm-muted-sm">
                    {o.timeMins} mins • ₹{o.costInr}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 5: SAVINGS TRACKER & BENGALURU EV BUSES */}
        {activeTab === 'savings' && dataset && (
          <section className="gm-panel">
            <h2 className="gm-panel-title">Savings Tracker & Bengaluru EV Bus Corridors</h2>
            <p className="gm-muted">
              Active zero-tailpipe electric bus corridors in Bengaluru helping students cut daily commute emissions.
            </p>
            <div className="gm-ev-grid">
              {dataset.bangaloreEvBuses.map((b) => (
                <div key={b.routeCode} className="gm-ev-card">
                  <div className="gm-ev-top">
                    <span className="gm-badge-green">{b.routeCode}</span>
                    <span className="gm-muted-sm">Every ~{b.headwayMins} mins</span>
                  </div>
                  <div className="gm-ev-corridor">{b.corridor}</div>
                  <div className="gm-muted-sm">{b.fleetType}</div>
                  <div className="gm-ev-foot">
                    <span>Fare: {b.fareRangeInr}</span>
                    <strong className="text-green">Saves ~{b.co2SavedPer10KmKg} kg / 10 km</strong>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 6: LEADERBOARD & BADGES */}
        {activeTab === 'leaderboard' && dataset && (
          <section className="gm-panel">
            <h2 className="gm-panel-title">Student Climate Leaderboard & SDG 13 Badges</h2>
            <div className="gm-table-wrap">
              <table className="gm-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Student</th>
                    <th>Department</th>
                    <th>CO₂e Saved</th>
                    <th>Badge</th>
                  </tr>
                </thead>
                <tbody>
                  {dataset.leaderboard.map((row) => (
                    <tr key={row.student}>
                      <td>#{row.rank}</td>
                      <td>
                        <strong>{row.student}</strong>
                      </td>
                      <td>{row.dept}</td>
                      <td>{row.co2SavedKg} kg CO₂e</td>
                      <td>
                        <span className="gm-badge-green">{row.badge}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 7: SETTINGS */}
        {activeTab === 'settings' && (
          <section className="gm-panel">
            <h2 className="gm-panel-title">Settings — Map APIs, EV Preferences & JSON Store</h2>
            <p className="gm-muted">
              This project uses 100% free, key-free open map & routing endpoints (OpenStreetMap tiles, Esri World Imagery satellite tiles, and OSRM road routing) paired with a local JSON backend (<code>server/data/commuteData.json</code>).
            </p>
            <div className="gm-settings-list">
              <div>
                <strong>Map Tiles (Roadmap):</strong> https://{'{s}'}.tile.openstreetmap.org/{'{z}'}/{'{x}'}/{'{y}'}.png (Free, No Key)
              </div>
              <div>
                <strong>Map Tiles (Satellite):</strong> Esri World Imagery REST Tiles (Free, No Key)
              </div>
              <div>
                <strong>Shortest Road Path Engine:</strong> OSRM Public Routing API (Free, No Key)
              </div>
              <div>
                <strong>Backend Persistence:</strong> Express + <code>server/data/commuteData.json</code> on port 4000
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Cab Comparison Modal (Uber / Ola / Rapido + EV Option + Official Redirect) */}
      {calcResult && (
        <CabComparisonModal
          isOpen={cabModalOpen}
          onClose={() => setCabModalOpen(false)}
          origin={origin}
          destination={destination}
          distanceKm={calcResult.distanceKm}
          quotes={calcResult.cabComparison.quotes}
          bestPlatform={calcResult.cabComparison.bestPlatform}
          effectivePitchRangeInr={calcResult.cabComparison.effectivePitchRangeInr}
        />
      )}
    </div>
  );
}
