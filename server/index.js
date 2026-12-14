import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

const dataPath = path.join(__dirname, 'data', 'commuteData.json');

function readDatabase() {
  const raw = fs.readFileSync(dataPath, 'utf-8');
  return JSON.parse(raw);
}

function writeDatabase(data) {
  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2), 'utf-8');
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'SDG-13 Compare Your Commute JSON API' });
});

// Full dataset endpoint
app.get('/api/commute-data', (_req, res) => {
  try {
    const db = readDatabase();
    res.json(db);
  } catch (err) {
    res.status(500).json({ error: 'Failed to read commute JSON store' });
  }
});

// Calculation engine endpoint (SDG 13 Problem Statement 1 + EV + Cab Comparison)
app.post('/api/calculate', (req, res) => {
  try {
    const db = readDatabase();
    const {
      distanceKm = 10,
      fuelConfigKey = 'petrol_compact',
      carpoolKey = 'solo',
      gridKey = 'standard_grid',
      frequencyKey = 'daily_5',
      trafficFactor = 1.0
    } = req.body || {};

    const dist = Math.max(0.5, Math.min(100, Number(distanceKm) || 10));
    const fuelMult = db.fuelMultipliers[fuelConfigKey]?.factor ?? 1.0;
    const carpoolDiv = db.carpoolDivisors[carpoolKey]?.divisor ?? 1;
    const gridMult = db.gridMultipliers[gridKey]?.factor ?? 1.0;
    const freqMult = db.frequencyOptions[frequencyKey]?.multiplier ?? 20;
    const tFactor = Math.max(0.7, Math.min(2.0, Number(trafficFactor) || 1.0));

    const ef = db.emissionFactorsKgPerKm;

    // Car (Petrol Solo / Configured)
    const carEmissions = Number(((dist * ef.car_petrol.kgPerKm * fuelMult) / carpoolDiv).toFixed(2));
    const carCost = Math.round(ef.car_petrol.baseFareInr + dist * ef.car_petrol.perKmFareInr * tFactor);
    const carTimeMins = Math.round(((dist / ef.car_petrol.speedKmh) * 60) * tFactor);

    // EV Car
    const evCarEmissions = Number(((dist * ef.car_ev.kgPerKm) / carpoolDiv).toFixed(2));
    const evCarCost = Math.round(ef.car_ev.baseFareInr + dist * ef.car_ev.perKmFareInr * (0.92 + 0.08 * tFactor));
    const evCarTimeMins = Math.round(((dist / ef.car_ev.speedKmh) * 60) * (0.95 + 0.05 * tFactor));

    // Bus (Standard Transit)
    const busEmissions = Number((dist * ef.bus_diesel.kgPerKm).toFixed(2));
    const busCost = Math.round(ef.bus_diesel.baseFareInr + dist * ef.bus_diesel.perKmFareInr);
    const busTimeMins = Math.round(((dist / ef.bus_diesel.speedKmh) * 60) * (0.9 + 0.1 * tFactor));

    // Bengaluru EV Bus
    const evBusEmissions = Number((dist * ef.bus_ev_blr.kgPerKm).toFixed(2));
    const evBusCost = Math.round(ef.bus_ev_blr.baseFareInr + dist * ef.bus_ev_blr.perKmFareInr);
    const evBusTimeMins = Math.round(((dist / ef.bus_ev_blr.speedKmh) * 60) * (0.9 + 0.1 * tFactor));

    // Metro
    const metroEmissions = Number((dist * ef.metro.kgPerKm * gridMult).toFixed(2));
    const metroCost = Math.round(ef.metro.baseFareInr + dist * ef.metro.perKmFareInr);
    const metroTimeMins = Math.round((dist / ef.metro.speedKmh) * 60);

    const options = [
      {
        id: 'car',
        mode: 'CAR',
        title: 'Car (Solo Drive)',
        subtitle: db.fuelMultipliers[fuelConfigKey]?.label || 'Petrol, Compact, 1.2L',
        emissionsKg: carEmissions,
        costInr: carCost,
        timeMins: carTimeMins,
        tag: 'Highest Footprint',
        recommended: false
      },
      {
        id: 'bus',
        mode: 'BUS',
        title: 'Bus (Transit)',
        subtitle: 'Public Road Transit • Shortest Road Path',
        emissionsKg: busEmissions,
        costInr: busCost,
        timeMins: busTimeMins,
        tag: 'Medium Footprint',
        recommended: false
      },
      {
        id: 'metro',
        mode: 'METRO',
        title: 'Metro (Rapid Transit)',
        subtitle: 'Grade-Separated Rail • Zero Road Congestion',
        emissionsKg: metroEmissions,
        costInr: metroCost,
        timeMins: metroTimeMins,
        tag: 'Lowest Carbon • Fastest',
        recommended: true
      },
      {
        id: 'ev_bus',
        mode: 'EV BUS',
        title: 'Bengaluru EV Bus (BMTC E-Bus)',
        subtitle: 'Zero Tailpipe Emission • Active BLR Corridors',
        emissionsKg: evBusEmissions,
        costInr: evBusCost,
        timeMins: evBusTimeMins,
        tag: 'SDG 13 Eco EV Pick',
        recommended: false
      },
      {
        id: 'ev_car',
        mode: 'EV CAR',
        title: 'EV Cab / Electric Car',
        subtitle: 'Lower Lifecycle CO2e vs Petrol Sedan',
        emissionsKg: evCarEmissions,
        costInr: evCarCost,
        timeMins: evCarTimeMins,
        tag: 'Low-Emission Cab',
        recommended: false
      }
    ];

    const sortedByEmissions = [...options].sort((a, b) => a.emissionsKg - b.emissionsKg);
    const lowest = sortedByEmissions[0];
    const highest = sortedByEmissions[sortedByEmissions.length - 1];

    const savedVsHighestKg = Number(Math.max(0, highest.emissionsKg - lowest.emissionsKg).toFixed(2));
    const savedPercent = highest.emissionsKg > 0
      ? Number(((savedVsHighestKg / highest.emissionsKg) * 100).toFixed(1))
      : 0;

    // Also compute savings vs Car (Solo) for the default card comparison
    const carOption = options.find((o) => o.id === 'car') || highest;
    const savedVsCarKg = Number(Math.max(0, carOption.emissionsKg - lowest.emissionsKg).toFixed(2));
    const savedVsCarPercent = carOption.emissionsKg > 0
      ? Number(((savedVsCarKg / carOption.emissionsKg) * 100).toFixed(1))
      : 0;

    const monthlySavedKg = Number((savedVsCarKg * freqMult).toFixed(1));

    // Cab comparison across Uber, Ola, Rapido
    const cabQuotes = db.cabPlatforms.map((plat) => {
      const rawFare = (plat.baseFare + dist * plat.perKmRate) * plat.surgeMultiplier * (0.85 + 0.15 * tFactor);
      const minFare = Math.round(rawFare * 0.94);
      const maxFare = Math.round(rawFare * 1.08);
      const estFare = Math.round(rawFare);
      const estCo2Kg = Number((dist * ef.car_petrol.kgPerKm).toFixed(2));
      const evEstCo2Kg = Number((dist * ef.car_ev.kgPerKm).toFixed(2));
      return {
        ...plat,
        estFareInr: estFare,
        fareRangeText: `₹${minFare} – ₹${maxFare}`,
        estCo2Kg,
        evEstCo2Kg,
        co2SavedWithEvKg: Number((estCo2Kg - evEstCo2Kg).toFixed(2))
      };
    });

    const sortedCabs = [...cabQuotes].sort((a, b) => a.estFareInr - b.estFareInr);
    const cheapestCab = sortedCabs[0];
    const priciestCab = sortedCabs[sortedCabs.length - 1];
    const effectivePitchRange = `₹${Math.max(35, cheapestCab.estFareInr - 8)} – ₹${cheapestCab.estFareInr + 18}`;

    res.json({
      distanceKm: dist,
      options,
      lowestEmissionOption: lowest,
      highestEmissionOption: highest,
      savedVsHighestKg,
      savedPercent,
      savedVsCarKg,
      savedVsCarPercent,
      monthlySavedKg,
      equivalentSeedlings10Yr: Number((savedVsCarKg * 1.33).toFixed(1)),
      equivalentSmartphonesCharged: Number((savedVsCarKg * 8.1).toFixed(1)),
      cabComparison: {
        quotes: sortedCabs,
        bestPlatform: cheapestCab,
        highestPlatform: priciestCab,
        effectivePitchRangeInr: effectivePitchRange
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Calculation error' });
  }
});

// Persist logged commute to JSON store
app.post('/api/log-commute', (req, res) => {
  try {
    const db = readDatabase();
    const { modeTitle, distanceKm, co2SavedKg } = req.body || {};
    const me = db.leaderboard.find((x) => x.student.includes('Alex Rivera'));
    if (me && typeof co2SavedKg === 'number') {
      me.co2SavedKg = Number((me.co2SavedKg + Math.max(0, co2SavedKg)).toFixed(1));
      writeDatabase(db);
    }
    res.json({
      ok: true,
      logged: { modeTitle, distanceKm, co2SavedKg, timestamp: new Date().toISOString() },
      updatedLeaderboard: db.leaderboard
    });
  } catch (err) {
    res.status(500).json({ error: 'Could not persist commute log' });
  }
});

// Serve the production Vite build when deployed as a single web service.
const clientDistPath = path.resolve(__dirname, '../dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`SDG-13 Commute JSON API server running at http://localhost:${PORT}`);
});
