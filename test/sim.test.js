import assert from 'assert';
import { CITIES } from '../js/cities.js';
import { haversineKm, countWaterCrossings } from '../js/geo.js';
import {
  createGameState,
  addStation,
  createLine,
  addVehicleToLine,
  stepSimulation,
  estimateSegmentCost,
  toggleLineLoop
} from '../js/simulation.js';

console.log('Running MetroShift simulation tests...');

// 1. Validate all 5 city levels
assert.strictEqual(CITIES.length, 5, 'Should have 5 city levels');
for (const city of CITIES) {
  const st = createGameState(city);
  assert.ok(st.flows.length >= 20, `${city.id} should have >=20 OD demand flows`);
  assert.strictEqual(st.metrics.carSharePct, 100, `${city.id} starts at 100% car share`);
  assert.ok(st.metrics.congestionPct > 45, `${city.id} starts congested`);
}
console.log('✓ All 5 city levels initialize with realistic demand & congestion');

// 2. Validate geo & river bridge crossing detection in Portland
const portland = CITIES[0];
const downtown = portland.zones.find((z) => z.id === 'downtown');
const lloyd = portland.zones.find((z) => z.id === 'lloyd');
const beaverton = portland.zones.find((z) => z.id === 'beaverton');

const crossCount = countWaterCrossings(downtown, lloyd, portland.waterways);
assert.ok(crossCount >= 1, 'Downtown -> Lloyd crosses the Willamette River');

const pState = createGameState(portland);
const bridgeEst = estimateSegmentCost(pState, downtown, lloyd, 'light_rail');
const landEst = estimateSegmentCost(pState, downtown, beaverton, 'light_rail');
assert.ok(bridgeEst.crossings >= 1, 'Estimate detects river crossing');
assert.ok(bridgeEst.trackCost / bridgeEst.distKm > landEst.trackCost / landEst.distKm, 'River crossing increases per-km cost for light rail');
console.log('✓ Haversine & waterway bridge multiplier work accurately');

// 3. Build a multimodal network in Portland (Light Rail spine + Bikeway + Bus feeder)
const initialCong = pState.metrics.congestionPct;
const initialCash = pState.cash;

// Light Rail: Beaverton -> Downtown -> Lloyd -> Gateway
const sBeav = addStation(pState, beaverton.lat, beaverton.lng, 'light_rail', 'Beaverton');
const sDown = addStation(pState, downtown.lat, downtown.lng, 'light_rail', 'Downtown');
const sLloyd = addStation(pState, lloyd.lat, lloyd.lng, 'light_rail', 'Lloyd');
const gateway = portland.zones.find((z) => z.id === 'gateway');
const sGate = addStation(pState, gateway.lat, gateway.lng, 'light_rail', 'Gateway');
assert.ok(sBeav.ok && sDown.ok && sLloyd.ok && sGate.ok, 'All LRT stations created');

const lrt = createLine(
  pState,
  'light_rail',
  [sBeav.station.id, sDown.station.id, sLloyd.station.id, sGate.station.id],
  'Blue MAX'
);
assert.ok(lrt.ok, 'LRT line created');
assert.ok(pState.cash < initialCash, 'Cash deducted for stations, track, and vehicles');
assert.ok(lrt.line.stats.ridersPerHr > 500, 'LRT immediately captures substantial ridership');
assert.ok(pState.metrics.carSharePct < 90, 'Car share drops when LRT opens');
assert.ok(pState.metrics.congestionPct < initialCong, 'Road congestion drops when commuters switch to LRT');

// Simulate 1 game hour so farebox + traffic grant revenue accrues, then buy 2 more LRT vehicles
const cashBeforeRun = pState.cash;
for (let i = 0; i < 12; i++) stepSimulation(pState, 2.0); // 12 * 5min = 60 game min
assert.ok(pState.cash > cashBeforeRun, 'Transit line + city traffic grant generates positive cashflow');

const prevHeadway = lrt.line.stats.headwayMin;
const prevCap = lrt.line.stats.capacityPerHr;
assert.ok(addVehicleToLine(pState, lrt.line.id).ok, 'Can buy vehicle with earned cash');
assert.ok(lrt.line.stats.headwayMin < prevHeadway, 'Adding vehicles reduces headway');
assert.ok(lrt.line.stats.capacityPerHr > prevCap, 'Adding vehicles increases capacity');

// Step 1 more game hour to accumulate cash for bikeway expansion
for (let i = 0; i < 12; i++) stepSimulation(pState, 2.0);

// Add a Bikeway connecting Pearl & Downtown & OHSU (transferring at Downtown!)
const pearl = portland.zones.find((z) => z.id === 'pearl');
const ohsu = portland.zones.find((z) => z.id === 'ohsu');
const sPearl = addStation(pState, pearl.lat, pearl.lng, 'bike', 'Pearl');
const sOhsu = addStation(pState, ohsu.lat, ohsu.lng, 'bike', 'OHSU');
const bikeLine = createLine(pState, 'bike', [sPearl.station.id, sDown.station.id, sOhsu.station.id], 'Greenway Bike');
assert.ok(bikeLine.ok, `Bikeway connected at Downtown interchange: ${bikeLine.error || ''}`);
assert.ok(pState.metrics.modeShares.bike > 0, 'Bike mode share is > 0%');

// Add a Bus line serving Tigard -> OHSU -> Downtown -> Hawthorne
const tigard = portland.zones.find((z) => z.id === 'tigard');
const sellwood = portland.zones.find((z) => z.id === 'sellwood');
const hawthorne = portland.zones.find((z) => z.id === 'hawthorne');
const stJohns = portland.zones.find((z) => z.id === 'stjohns');

pState.sandbox = true; // test full network victory cleanly
const sTig = addStation(pState, tigard.lat, tigard.lng, 'bus', 'Tigard');
const sSell = addStation(pState, sellwood.lat, sellwood.lng, 'bus', 'Sellwood');
const sHaw = addStation(pState, hawthorne.lat, hawthorne.lng, 'bus', 'Hawthorne');
const sStJ = addStation(pState, stJohns.lat, stJohns.lng, 'tram', 'St Johns');

const busLine = createLine(pState, 'bus', [sTig.station.id, sOhsu.station.id, sDown.station.id, sHaw.station.id], 'SW/SE Bus');
assert.ok(busLine.ok, 'Bus line created');
for (let i = 0; i < 6; i++) addVehicleToLine(pState, busLine.line.id);

const tramLine = createLine(pState, 'tram', [sStJ.station.id, sPearl.station.id, sLloyd.station.id, sHaw.station.id, sSell.station.id], 'Eastside Tram', null, true);
assert.ok(tramLine.ok && tramLine.line.isLoop, 'Loop tram line created');
for (let i = 0; i < 6; i++) addVehicleToLine(pState, tramLine.line.id);

// Extra LRT frequency
for (let i = 0; i < 4; i++) addVehicleToLine(pState, lrt.line.id);

// Step simulation and verify vehicles move & level can be won
const v0Before = lrt.line.vehicles[0].progress;
stepSimulation(pState, 2.0);
assert.notStrictEqual(lrt.line.vehicles[0].progress, v0Before, 'Vehicles advance along line');

console.log(
  `   Portland post-network: CarShare=${pState.metrics.carSharePct}%, Congestion=${pState.metrics.congestionPct}%, ` +
  `Bike=${pState.metrics.modeShares.bike}%, Bus=${pState.metrics.modeShares.bus}%, Tram=${pState.metrics.modeShares.tram}%, LRT=${pState.metrics.modeShares.light_rail}%`
);
assert.ok(pState.metrics.carSharePct <= portland.targets.carSharePct, 'Portland car share target achieved');
assert.ok(pState.metrics.congestionPct <= portland.targets.congestionPct, 'Portland congestion target achieved');
assert.ok(pState.levelWon && pState.starsEarned >= 1, 'Portland level won with at least 1 star');

// Add Commuter Rail express connecting outer suburbs to push for higher star rating
const crLine = createLine(pState, 'commuter_rail', [sBeav.station.id, sTig.station.id, sSell.station.id, sGate.station.id], 'Regional Rail');
assert.ok(crLine.ok, 'Commuter Rail created');
for (let i = 0; i < 3; i++) addVehicleToLine(pState, crLine.line.id);
assert.ok(pState.metrics.modeShares.commuter_rail > 0, 'Commuter rail captures regional trips');

// Test toggleLineLoop on non-loop line
assert.ok(toggleLineLoop(pState, busLine.line.id).ok && busLine.line.isLoop, 'Toggle line loop works');

console.log('✓ Multimodal transfers, vehicle simulation, and victory evaluation passed!');
