import { TRANSIT_MODES, LINE_PALETTE } from './modes.js';
import { haversineKm, countWaterCrossings } from './geo.js';
import { buildCityDemandModel } from './cities.js';

export function getRushMultiplier(timeOfDayMin) {
  const hr = (timeOfDayMin % 1440) / 60;
  // Morning rush 7-9:30, Evening rush 16:30-19, Night lull 22-5:30
  if (hr >= 6.5 && hr < 9.5) {
    const peak = 1 - Math.abs(hr - 8.0) / 1.5;
    return 1.0 + 0.35 * Math.max(0, peak);
  }
  if (hr >= 16.0 && hr < 19.5) {
    const peak = 1 - Math.abs(hr - 17.75) / 1.75;
    return 1.0 + 0.38 * Math.max(0, peak);
  }
  if (hr >= 21.5 || hr < 5.5) {
    return 0.42;
  }
  return 0.9;
}

export function getTimePeriodLabel(timeOfDayMin) {
  const hr = (timeOfDayMin % 1440) / 60;
  if (hr >= 6.5 && hr < 9.5) return 'Morning Rush';
  if (hr >= 9.5 && hr < 16.0) return 'Midday';
  if (hr >= 16.0 && hr < 19.5) return 'Evening Rush';
  if (hr >= 19.5 && hr < 22.0) return 'Evening';
  return 'Night';
}

export function formatClock(timeOfDayMin) {
  const total = Math.floor(timeOfDayMin) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function createGameState(city, saved = null) {
  const flows = buildCityDemandModel(city);
  const state = {
    city,
    flows,
    cash: saved?.cash ?? city.startingCash,
    sandbox: saved?.sandbox ?? false,
    day: saved?.day ?? 1,
    timeOfDayMin: saved?.timeOfDayMin ?? 7 * 60 + 15, // Start at 07:15 AM Rush
    speed: 1, // 0 = paused, 1, 2, 5
    stations: saved?.stations ? JSON.parse(JSON.stringify(saved.stations)) : [],
    lines: saved?.lines ? JSON.parse(JSON.stringify(saved.lines)) : [],
    builtTrackKeys: saved?.builtTrackKeys ? [...saved.builtTrackKeys] : [],
    nextStationSeq: saved?.nextStationSeq ?? 1,
    nextLineSeq: saved?.nextLineSeq ?? 1,
    corridorState: {},
    metrics: {
      totalTripsPerHr: 0,
      carSharePct: 100,
      congestionPct: 75,
      transitRidershipPerHr: 0,
      modeShares: {
        car: 100,
        bike: 0,
        bus: 0,
        tram: 0,
        light_rail: 0,
        commuter_rail: 0
      },
      fareRevPerHr: 0,
      opCostPerHr: 0,
      grantPerHr: 0,
      netIncomePerHr: 0,
      daytimeCarSharePct: 100,
      daytimeCongestionPct: 75
    },
    levelWon: saved?.levelWon ?? false,
    starsEarned: saved?.starsEarned ?? 0
  };

  for (const c of city.corridors) {
    state.corridorState[c.id] = {
      id: c.id,
      name: c.name,
      capacityPerHr: c.capacityPerHr,
      baseSpeedKmh: c.baseSpeedKmh,
      volumePerHr: c.capacityPerHr * 1.15,
      vcRatio: 1.15,
      congestionFactor: 1.8,
      congestionPct: 68
    };
  }

  recomputeSimulation(state, 0);
  return state;
}

export function trackKey(aId, bId, modeId) {
  return aId < bId ? `${modeId}:${aId}:${bId}` : `${modeId}:${bId}:${aId}`;
}

export function suggestStationName(state, lat, lng) {
  let nearest = null;
  let bestDist = Infinity;
  for (const z of state.city.zones) {
    const d = haversineKm({ lat, lng }, z);
    if (d < bestDist) {
      bestDist = d;
      nearest = z;
    }
  }
  const base = nearest && bestDist < 3.5 ? nearest.name.split('/')[0].trim() : 'Station';
  const existing = state.stations.filter((s) => s.name.startsWith(base)).length;
  if (existing === 0) return base;
  const suffixes = ['East', 'West', 'North', 'South', 'Hub', 'Central', 'Jct'];
  if (existing - 1 < suffixes.length) return `${base} ${suffixes[existing - 1]}`;
  return `${base} #${existing + 1}`;
}

export function estimateSegmentCost(state, p1, p2, modeId, aStationId = null, bStationId = null) {
  const mode = TRANSIT_MODES[modeId];
  const distKm = Math.max(0.15, haversineKm(p1, p2));
  const crossings = countWaterCrossings(p1, p2, state.city.waterways);
  const alreadyBuilt =
    aStationId &&
    bStationId &&
    state.builtTrackKeys.includes(trackKey(aStationId, bStationId, modeId));

  if (alreadyBuilt) {
    return { distKm, crossings, trackCost: 0, reusedTrack: true };
  }
  // Base track cost + bridge surcharge if crossing river/bay
  const multiplier = crossings > 0 ? 1 + crossings * (mode.bridgeMultiplier - 1) : 1;
  const trackCost = Math.round(distKm * mode.trackCostPerKm * multiplier);
  return { distKm, crossings, trackCost, reusedTrack: false };
}

export function addStation(state, lat, lng, modeId, customName = null) {
  const mode = TRANSIT_MODES[modeId];
  if (!state.sandbox && state.cash < mode.stationCost) {
    return { ok: false, error: `Need $${mode.stationCost.toLocaleString()} to build ${mode.shortName} station.` };
  }
  const station = {
    id: `st_${state.nextStationSeq++}`,
    name: customName || suggestStationName(state, lat, lng),
    lat,
    lng,
    waitingPax: 0,
    boardingsPerHr: 0
  };
  if (!state.sandbox) state.cash -= mode.stationCost;
  state.stations.push(station);
  return { ok: true, station, cost: mode.stationCost };
}

export function createVehicleInstance(line, index, totalCount) {
  const progress = totalCount > 0 ? (index / totalCount) % 1 : 0;
  return {
    id: `v_${line.id}_${Date.now()}_${index}`,
    progress,
    paxLoad: 0
  };
}

export function createLine(state, modeId, stationIds, name = null, color = null, isLoop = false) {
  if (stationIds.length < 2) {
    return { ok: false, error: 'A line needs at least 2 stations.' };
  }
  const mode = TRANSIT_MODES[modeId];

  // Calculate track costs for unbuilt segments
  let totalTrackCost = 0;
  const newKeys = [];
  const segPairs = [];
  for (let i = 1; i < stationIds.length; i++) {
    segPairs.push([stationIds[i - 1], stationIds[i]]);
  }
  if (isLoop && stationIds.length >= 3) {
    segPairs.push([stationIds[stationIds.length - 1], stationIds[0]]);
  }

  for (const [aId, bId] of segPairs) {
    const a = state.stations.find((s) => s.id === aId);
    const b = state.stations.find((s) => s.id === bId);
    if (!a || !b) continue;
    const est = estimateSegmentCost(state, a, b, modeId, aId, bId);
    const k = trackKey(aId, bId, modeId);
    if (!est.reusedTrack && !newKeys.includes(k)) {
      totalTrackCost += est.trackCost;
      newKeys.push(k);
    }
  }

  // Starts with 2 vehicles (or 1 if cash is tight)
  let initialVehicles = 2;
  if (!state.sandbox && state.cash < totalTrackCost + mode.vehicleCost * 2) {
    if (state.cash >= totalTrackCost + mode.vehicleCost) {
      initialVehicles = 1;
    } else {
      return {
        ok: false,
        error: `Need $${(totalTrackCost + mode.vehicleCost).toLocaleString()} (Track + 1 ${mode.shortName}).`
      };
    }
  }

  if (!state.sandbox) {
    state.cash -= totalTrackCost + mode.vehicleCost * initialVehicles;
  }
  for (const k of newKeys) {
    if (!state.builtTrackKeys.includes(k)) state.builtTrackKeys.push(k);
  }

  const seq = state.nextLineSeq++;
  const palette = mode.defaultLineColors || LINE_PALETTE;
  const line = {
    id: `ln_${seq}`,
    name: name || `${mode.shortName} Line ${seq}`,
    modeId,
    color: color || palette[(seq - 1) % palette.length],
    stationIds: [...stationIds],
    isLoop: Boolean(isLoop && stationIds.length >= 3),
    vehicles: [],
    stats: {
      lengthKm: 0,
      roundTripMin: 10,
      headwayMin: 5,
      capacityPerHr: mode.capacity,
      ridersPerHr: 0,
      loadFactor: 0,
      fareRevPerHr: 0,
      opCostPerHr: 0,
      avgSegmentCongestion: 1.0
    }
  };

  for (let i = 0; i < initialVehicles; i++) {
    line.vehicles.push(createVehicleInstance(line, i, initialVehicles));
  }

  state.lines.push(line);
  recomputeSimulation(state, 0);
  return { ok: true, line, cost: totalTrackCost + mode.vehicleCost * initialVehicles };
}

export function appendStationToLine(state, lineId, newStationId) {
  const line = state.lines.find((l) => l.id === lineId);
  if (!line) return { ok: false, error: 'Line not found.' };
  const lastId = line.stationIds[line.stationIds.length - 1];
  if (lastId === newStationId) return { ok: false, error: 'Already at this station.' };

  const a = state.stations.find((s) => s.id === lastId);
  const b = state.stations.find((s) => s.id === newStationId);
  if (!a || !b) return { ok: false, error: 'Station not found.' };

  const est = estimateSegmentCost(state, a, b, line.modeId, lastId, newStationId);
  if (!state.sandbox && state.cash < est.trackCost) {
    return { ok: false, error: `Need $${est.trackCost.toLocaleString()} for track extension.` };
  }
  if (!state.sandbox) state.cash -= est.trackCost;
  const k = trackKey(lastId, newStationId, line.modeId);
  if (!est.reusedTrack && !state.builtTrackKeys.includes(k)) {
    state.builtTrackKeys.push(k);
  }
  line.stationIds.push(newStationId);
  recomputeSimulation(state, 0);
  return { ok: true, cost: est.trackCost };
}

export function addVehicleToLine(state, lineId) {
  const line = state.lines.find((l) => l.id === lineId);
  if (!line) return { ok: false, error: 'Line not found.' };
  const mode = TRANSIT_MODES[line.modeId];
  if (!state.sandbox && state.cash < mode.vehicleCost) {
    return { ok: false, error: `Need $${mode.vehicleCost.toLocaleString()} for another ${mode.shortName}.` };
  }
  if (!state.sandbox) state.cash -= mode.vehicleCost;
  const n = line.vehicles.length + 1;
  // Redistribute slightly or place at staggered offset
  line.vehicles.push(createVehicleInstance(line, n - 1, n));
  recomputeSimulation(state, 0);
  return { ok: true, cost: mode.vehicleCost };
}

export function removeVehicleFromLine(state, lineId) {
  const line = state.lines.find((l) => l.id === lineId);
  if (!line || line.vehicles.length <= 1) {
    return { ok: false, error: 'Keep at least 1 vehicle on the line (or delete the line).' };
  }
  const mode = TRANSIT_MODES[line.modeId];
  line.vehicles.pop();
  if (!state.sandbox) {
    state.cash += Math.round(mode.vehicleCost * 0.65);
  }
  recomputeSimulation(state, 0);
  return { ok: true };
}

export function toggleLineLoop(state, lineId) {
  const line = state.lines.find((l) => l.id === lineId);
  if (!line || line.stationIds.length < 3) {
    return { ok: false, error: 'Need at least 3 stations for a loop.' };
  }
  if (!line.isLoop) {
    const first = state.stations.find((s) => s.id === line.stationIds[0]);
    const last = state.stations.find((s) => s.id === line.stationIds[line.stationIds.length - 1]);
    const est = estimateSegmentCost(state, last, first, line.modeId, last.id, first.id);
    if (!state.sandbox && state.cash < est.trackCost) {
      return { ok: false, error: `Need $${est.trackCost.toLocaleString()} to close loop.` };
    }
    if (!state.sandbox) state.cash -= est.trackCost;
    const k = trackKey(last.id, first.id, line.modeId);
    if (!est.reusedTrack && !state.builtTrackKeys.includes(k)) {
      state.builtTrackKeys.push(k);
    }
    line.isLoop = true;
  } else {
    line.isLoop = false;
  }
  recomputeSimulation(state, 0);
  return { ok: true };
}

export function deleteLine(state, lineId) {
  const idx = state.lines.findIndex((l) => l.id === lineId);
  if (idx === -1) return { ok: false };
  const line = state.lines[idx];
  const mode = TRANSIT_MODES[line.modeId];
  // Refund 65% of vehicles
  if (!state.sandbox) {
    state.cash += Math.round(line.vehicles.length * mode.vehicleCost * 0.65);
  }
  state.lines.splice(idx, 1);
  // Clean up orphan stations? Keep stations so player can reuse them, or provide deleteStation
  recomputeSimulation(state, 0);
  return { ok: true };
}

export function deleteStation(state, stationId) {
  // Only delete if not used by any line, OR remove from lines (deleting lines with <2 stations)
  for (let i = state.lines.length - 1; i >= 0; i--) {
    const l = state.lines[i];
    if (l.stationIds.includes(stationId)) {
      l.stationIds = l.stationIds.filter((id) => id !== stationId);
      if (l.stationIds.length < 2) {
        const mode = TRANSIT_MODES[l.modeId];
        if (!state.sandbox) state.cash += Math.round(l.vehicles.length * mode.vehicleCost * 0.65);
        state.lines.splice(i, 1);
      }
    }
  }
  const stIdx = state.stations.findIndex((s) => s.id === stationId);
  if (stIdx !== -1) {
    state.stations.splice(stIdx, 1);
    if (!state.sandbox) state.cash += 8000;
  }
  recomputeSimulation(state, 0);
  return { ok: true };
}

/**
 * Compute line geometry metrics, speed under road congestion, headway, and capacity.
 */
function updateLineSpecs(state) {
  const stationMap = new Map(state.stations.map((s) => [s.id, s]));
  // Compute city average congestion factor for street-running modes (Bus/Tram)
  const corridors = Object.values(state.corridorState);
  const avgCong =
    corridors.length > 0
      ? corridors.reduce((s, c) => s + c.congestionFactor, 0) / corridors.length
      : 1.0;

  for (const line of state.lines) {
    const mode = TRANSIT_MODES[line.modeId];
    const pts = line.stationIds.map((id) => stationMap.get(id)).filter(Boolean);
    let oneWayKm = 0;
    for (let i = 1; i < pts.length; i++) {
      oneWayKm += haversineKm(pts[i - 1], pts[i]);
    }
    if (line.isLoop && pts.length >= 3) {
      oneWayKm += haversineKm(pts[pts.length - 1], pts[0]);
    }

    const effectiveSpeedKmh =
      mode.speedKmh / (1 + mode.roadSensitivity * (avgCong - 1));

    const dwellTotalMin = ((pts.length * mode.dwellSec) / 60);
    const runMin = (oneWayKm / Math.max(5, effectiveSpeedKmh)) * 60;
    const roundTripMin = line.isLoop
      ? Math.max(3, runMin + dwellTotalMin + 1.5)
      : Math.max(4, 2 * (runMin + dwellTotalMin) + 3.0);

    const vCount = Math.max(1, line.vehicles.length);
    const headwayMin = roundTripMin / vCount;
    const departuresPerHr = 60 / headwayMin;
    const capacityPerHr = departuresPerHr * mode.capacity;
    const opCostPerHr = (vCount * mode.operatingCostPerHour + oneWayKm * (mode.trackCostPerKm * 0.00025)) * 2.5;

    line.stats.lengthKm = oneWayKm;
    line.stats.effectiveSpeedKmh = effectiveSpeedKmh;
    line.stats.roundTripMin = roundTripMin;
    line.stats.headwayMin = headwayMin;
    line.stats.capacityPerHr = capacityPerHr;
    line.stats.opCostPerHr = opCostPerHr;
    line.stats.avgSegmentCongestion = avgCong;
  }
}

/**
 * Shortest generalized-cost path across all transit lines & transfers for a single origin zone.
 * Uses a fast binary-heap/array Dijkstra over station & line-stop nodes.
 */
function findPathsFromZone(state, originZone, stationMap) {
  const stations = state.stations;
  if (stations.length === 0 || state.lines.length === 0) return new Map();

  // Build graph node indices dynamically
  // Node 0: originZone
  // Node 1..S: station concourses S:<stationId>
  // Remaining nodes: L:<lineId>:<stationIdxInLine>
  const stIndex = new Map();
  stations.forEach((s, idx) => stIndex.set(s.id, 1 + idx));

  const lineNodes = new Map(); // `${line.id}:${pos}` -> nodeIdx
  const nodeMeta = [{ kind: 'origin' }];
  stations.forEach((s) => nodeMeta.push({ kind: 'station', stationId: s.id }));

  for (const line of state.lines) {
    for (let p = 0; p < line.stationIds.length; p++) {
      const idx = nodeMeta.length;
      lineNodes.set(`${line.id}:${p}`, idx);
      nodeMeta.push({ kind: 'lineStop', line, pos: p, stationId: line.stationIds[p] });
    }
  }

  const N = nodeMeta.length;
  const adj = Array.from({ length: N }, () => []);

  // Origin -> reachable stations
  for (const st of stations) {
    const dKm = haversineKm(originZone, st);
    if (dKm <= 1.45) {
      const walkMin = (dKm / 4.8) * 60;
      adj[0].push({ to: stIndex.get(st.id), cost: walkMin, edgeKind: 'walk' });
    }
  }

  // Station <-> LineStop & LineStop <-> LineStop
  for (const line of state.lines) {
    const mode = TRANSIT_MODES[line.modeId];
    const waitMin = line.modeId === 'bike' ? Math.min(1.5, line.stats.headwayMin * 0.12) : Math.min(28, line.stats.headwayMin * 0.5);
    const loadFactor = line.stats.loadFactor || 0;
    const crowdPenalty = loadFactor > 1.0 ? Math.min(30, (loadFactor - 1.0) * 14) : 0;
    const boardCost = waitMin + crowdPenalty + mode.comfortBonusMin;

    const len = line.stationIds.length;
    for (let p = 0; p < len; p++) {
      const stId = line.stationIds[p];
      const sNode = stIndex.get(stId);
      const lNode = lineNodes.get(`${line.id}:${p}`);

      // Board at station
      adj[sNode].push({ to: lNode, cost: Math.max(0.5, boardCost), edgeKind: 'board', lineId: line.id, stationId: stId });
      // Alight to transfer at station
      adj[lNode].push({ to: sNode, cost: mode.transferPenaltyMin, edgeKind: 'transfer' });

      // Connect along line
      const nextPos = p + 1 < len ? p + 1 : line.isLoop ? 0 : -1;
      if (nextPos !== -1) {
        const stA = stationMap.get(line.stationIds[p]);
        const stB = stationMap.get(line.stationIds[nextPos]);
        if (stA && stB) {
          const segKm = haversineKm(stA, stB);
          const rideMin = (segKm / Math.max(5, line.stats.effectiveSpeedKmh)) * 60 + mode.dwellSec / 60;
          const nextNode = lineNodes.get(`${line.id}:${nextPos}`);
          adj[lNode].push({ to: nextNode, cost: rideMin, edgeKind: 'ride', lineId: line.id, segKm, modeId: line.modeId });
          adj[nextNode].push({ to: lNode, cost: rideMin, edgeKind: 'ride', lineId: line.id, segKm, modeId: line.modeId });
        }
      }
    }
  }

  // Dijkstra
  const dist = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  const prevEdge = new Array(N).fill(null);
  const visited = new Uint8Array(N);
  dist[0] = 0;

  // Simple priority queue (N is small: typically < 250 nodes)
  const pq = [[0, 0]];
  while (pq.length > 0) {
    // Pop min
    let minIdx = 0;
    for (let i = 1; i < pq.length; i++) {
      if (pq[i][0] < pq[minIdx][0]) minIdx = i;
    }
    const [d, u] = pq[minIdx];
    pq[minIdx] = pq[pq.length - 1];
    pq.pop();

    if (visited[u]) continue;
    visited[u] = 1;

    const edges = adj[u];
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const nd = d + e.cost;
      if (nd < dist[e.to]) {
        dist[e.to] = nd;
        prev[e.to] = u;
        prevEdge[e.to] = e;
        pq.push([nd, e.to]);
      }
    }
  }

  // Evaluate best alighting node for each destination zone
  const zoneResults = new Map();
  for (const destZone of state.city.zones) {
    if (destZone.id === originZone.id) continue;
    let bestTotal = Infinity;
    let bestEndNode = -1;

    for (let u = 1 + stations.length; u < N; u++) {
      if (dist[u] === Infinity) continue;
      const meta = nodeMeta[u];
      const st = stationMap.get(meta.stationId);
      if (!st) continue;
      const dKm = haversineKm(st, destZone);
      if (dKm <= 1.45) {
        const walkMin = (dKm / 4.8) * 60;
        const total = dist[u] + walkMin;
        if (total < bestTotal) {
          bestTotal = total;
          bestEndNode = u;
        }
      }
    }

    if (bestEndNode !== -1) {
      // Reconstruct legs & mode distance breakdown
      const usedLines = new Set();
      const boardStations = new Set();
      const modeKm = {};
      let bikeKm = 0;
      let cur = bestEndNode;
      while (cur > 0) {
        const e = prevEdge[cur];
        if (!e) break;
        if (e.edgeKind === 'ride') {
          usedLines.add(e.lineId);
          modeKm[e.modeId] = (modeKm[e.modeId] || 0) + e.segKm;
          if (e.modeId === 'bike') bikeKm += e.segKm;
        } else if (e.edgeKind === 'board') {
          boardStations.add(e.stationId);
        }
        cur = prev[cur];
      }

      // Apply bike distance fatigue penalty if bike leg exceeds idealMaxKm
      if (bikeKm > TRANSIT_MODES.bike.idealMaxKm) {
        bestTotal += (bikeKm - TRANSIT_MODES.bike.idealMaxKm) * TRANSIT_MODES.bike.beyondMaxPenaltyPerKm;
      }

      if (usedLines.size > 0) {
        zoneResults.set(destZone.id, {
          costMin: bestTotal,
          usedLines: [...usedLines],
          boardStations: [...boardStations],
          modeKm
        });
      }
    }
  }
  return zoneResults;
}

/**
 * Compute corridor congestion, mode split, ridership, revenue & level evaluation.
 */
export function recomputeSimulation(state, dtHours = 0) {
  const rushMult = getRushMultiplier(state.timeOfDayMin);
  const stationMap = new Map(state.stations.map((s) => [s.id, s]));
  const zoneMap = new Map(state.city.zones.map((z) => [z.id, z]));

  // Reset per-tick accumulators
  for (const st of state.stations) {
    st.boardingsPerHr = 0;
  }
  for (const line of state.lines) {
    line.stats.ridersPerHr = 0;
    line.stats.fareRevPerHr = 0;
  }

  // Two quick equilibrium passes so car congestion and transit mode-choice settle cleanly
  const passes = state.lines.length > 0 ? 2 : 1;
  let totalTripsPerHr = 0;
  let carTripsTotal = 0;
  const modeTrips = { bike: 0, bus: 0, tram: 0, light_rail: 0, commuter_rail: 0 };

  // Precompute shortest transit paths per origin zone once (since line speeds update after pass 1)
  for (let pass = 0; pass < passes; pass++) {
    updateLineSpecs(state);

    const pathCache = new Map();
    if (state.lines.length > 0) {
      for (const oz of state.city.zones) {
        pathCache.set(oz.id, findPathsFromZone(state, oz, stationMap));
      }
    }

    // Reset corridor volume accumulators
    const corVol = {};
    for (const c of state.city.corridors) corVol[c.id] = 0;

    totalTripsPerHr = 0;
    carTripsTotal = 0;
    for (const k of Object.keys(modeTrips)) modeTrips[k] = 0;
    for (const st of state.stations) st.boardingsPerHr = 0;
    for (const line of state.lines) {
      line.stats.ridersPerHr = 0;
      line.stats.fareRevPerHr = 0;
    }

    for (const flow of state.flows) {
      const demand = flow.tripsPerHr * rushMult;
      totalTripsPerHr += demand;

      // Car travel cost on assigned corridors
      let avgSpeed = 0;
      let avgCong = 0;
      for (const cid of flow.corridors) {
        const cs = state.corridorState[cid];
        avgSpeed += cs ? cs.baseSpeedKmh : 50;
        avgCong += cs ? cs.congestionFactor : 1.2;
      }
      const nCor = Math.max(1, flow.corridors.length);
      avgSpeed /= nCor;
      avgCong /= nCor;

      const destZone = zoneMap.get(flow.toId);
      const parkingPenalty = destZone?.type === 'core' ? 22.0 : destZone?.type === 'hub' ? 16.5 : 12.0;
      const urbanCarSpeed = Math.max(16, avgSpeed * 0.54);
      const carCostMin = ((flow.distKm * 1.28) / urbanCarSpeed) * 60 * Math.max(1.2, avgCong) + parkingPenalty;

      const transitPath = pathCache.get(flow.fromId)?.get(flow.toId);
      let transitShare = 0;
      if (transitPath) {
        // Logit mode choice: fast, frequent transit captures commuters from cars
        const diff = transitPath.costMin - carCostMin;
        transitShare = 1 / (1 + Math.exp(0.15 * diff));
        transitShare = Math.max(0.03, Math.min(0.95, transitShare));
      }

      const transitPax = demand * transitShare;
      const carPax = demand - transitPax;
      carTripsTotal += carPax;

      // Add car volume to road corridors (average 1.15 pax per car)
      const carsOnFlow = carPax / 1.15;
      const perCorridorCars = carsOnFlow / nCor;
      for (const cid of flow.corridors) {
        corVol[cid] = (corVol[cid] || 0) + perCorridorCars;
      }

      // Attribute transit ridership across used lines & modes
      if (transitPath && transitPax > 0) {
        const totalModeKm = Object.values(transitPath.modeKm).reduce((a, b) => a + b, 0) || 1;
        for (const [mId, km] of Object.entries(transitPath.modeKm)) {
          modeTrips[mId] = (modeTrips[mId] || 0) + transitPax * (km / totalModeKm);
        }

        for (const lid of transitPath.usedLines) {
          const line = state.lines.find((l) => l.id === lid);
          if (line) {
            line.stats.ridersPerHr += transitPax;
            const mode = TRANSIT_MODES[line.modeId];
            const legKm = transitPath.modeKm[line.modeId] || flow.distKm / transitPath.usedLines.length;
            line.stats.fareRevPerHr += transitPax * (mode.farePerRide + legKm * mode.farePerKm) * 4.5;
          }
        }

        for (const stId of transitPath.boardStations) {
          const st = stationMap.get(stId);
          if (st) st.boardingsPerHr += transitPax / transitPath.boardStations.length;
        }
      }
    }

    // Update corridor V/C and congestion factors
    for (const c of state.city.corridors) {
      const cs = state.corridorState[c.id];
      const vol = corVol[c.id] || 0;
      const vc = vol / Math.max(1, c.capacityPerHr);
      cs.volumePerHr = vol;
      cs.vcRatio = vc;
      // Smooth BPR-style congestion curve
      cs.congestionFactor = Math.min(4.6, 1 + 0.85 * Math.pow(vc, 2.5));
      cs.congestionPct = Math.min(100, Math.round((vc / 1.35) * 100));
    }

    // Update line load factors for pass 2 feedback
    for (const line of state.lines) {
      line.stats.loadFactor = line.stats.ridersPerHr / Math.max(1, line.stats.capacityPerHr);
    }
  }

  // Update station waiting passengers (proportional to boardings & headway/loadFactor)
  for (const st of state.stations) {
    const serving = state.lines.filter((l) => l.stationIds.includes(st.id));
    if (serving.length === 0) {
      st.waitingPax = 0;
    } else {
      const avgHeadway = serving.reduce((s, l) => s + l.stats.headwayMin, 0) / serving.length;
      const maxLoad = Math.max(...serving.map((l) => l.stats.loadFactor));
      const crowdMult = maxLoad > 1 ? 1 + (maxLoad - 1) * 2.5 : 1;
      st.waitingPax = Math.round((st.boardingsPerHr * (avgHeadway / 60) * 0.55) * crowdMult);
    }
  }

  // Advance vehicle positions along routes if dtHours > 0
  if (dtHours > 0) {
    for (const line of state.lines) {
      const cyclesPerHr = 60 / Math.max(1, line.stats.roundTripMin);
      const deltaProg = cyclesPerHr * dtHours;
      const mode = TRANSIT_MODES[line.modeId];
      const avgLoadPerVeh = Math.min(
        mode.capacity * 1.25,
        Math.round((line.stats.ridersPerHr / Math.max(1, line.vehicles.length)) * (line.stats.headwayMin / 60) * 0.65)
      );
      for (const v of line.vehicles) {
        v.progress = (v.progress + deltaProg) % 1;
        v.paxLoad = Math.round(avgLoadPerVeh);
      }
    }
  }

  // Citywide metrics
  const carSharePct = totalTripsPerHr > 0 ? (carTripsTotal / totalTripsPerHr) * 100 : 100;
  const corList = Object.values(state.corridorState);
  const congestionPct =
    corList.length > 0
      ? corList.reduce((s, c) => s + c.congestionPct, 0) / corList.length
      : 0;

  let fareRevPerHr = 0;
  let opCostPerHr = 0;
  for (const l of state.lines) {
    fareRevPerHr += l.stats.fareRevPerHr;
    opCostPerHr += l.stats.opCostPerHr;
  }

  // City pays a traffic-relief municipal grant proportional to how much car traffic you've solved!
  const carReductionRatio = Math.max(0, (100 - carSharePct) / 100);
  const grantPerHr = Math.round(state.city.municipalGrantPerHr * (0.25 + 1.45 * carReductionRatio));
  const netIncomePerHr = fareRevPerHr + grantPerHr - opCostPerHr;

  if (dtHours > 0 && !state.sandbox) {
    state.cash += netIncomePerHr * dtHours;
  }

  state.metrics.totalTripsPerHr = Math.round(totalTripsPerHr);
  state.metrics.carSharePct = Math.round(carSharePct * 10) / 10;
  state.metrics.congestionPct = Math.round(congestionPct * 10) / 10;
  state.metrics.transitRidershipPerHr = Math.round(totalTripsPerHr - carTripsTotal);
  state.metrics.fareRevPerHr = Math.round(fareRevPerHr);
  state.metrics.opCostPerHr = Math.round(opCostPerHr);
  state.metrics.grantPerHr = grantPerHr;
  state.metrics.netIncomePerHr = Math.round(netIncomePerHr);

  const safeTot = Math.max(1, totalTripsPerHr);
  state.metrics.modeShares = {
    car: Math.round((carTripsTotal / safeTot) * 1000) / 10,
    bike: Math.round((modeTrips.bike / safeTot) * 1000) / 10,
    bus: Math.round((modeTrips.bus / safeTot) * 1000) / 10,
    tram: Math.round((modeTrips.tram / safeTot) * 1000) / 10,
    light_rail: Math.round((modeTrips.light_rail / safeTot) * 1000) / 10,
    commuter_rail: Math.round((modeTrips.commuter_rail / safeTot) * 1000) / 10
  };

  // Track daytime metrics (06:00 - 21:00) for fair victory evaluation
  const hr = (state.timeOfDayMin % 1440) / 60;
  if (hr >= 6 && hr <= 21) {
    state.metrics.daytimeCarSharePct = state.metrics.carSharePct;
    state.metrics.daytimeCongestionPct = state.metrics.congestionPct;
  }

  // Check victory conditions (during daytime rush/active hours, with at least 1 active line)
  const targets = state.city.targets;
  if (
    !state.levelWon &&
    state.lines.length > 0 &&
    hr >= 6 &&
    hr <= 21 &&
    state.metrics.daytimeCarSharePct <= targets.carSharePct &&
    state.metrics.daytimeCongestionPct <= targets.congestionPct
  ) {
    state.levelWon = true;
    const usedModes = new Set(state.lines.map((l) => l.modeId)).size;
    let stars = 1;
    if (state.metrics.daytimeCarSharePct <= (targets.carSharePct + targets.threeStarCarSharePct) / 2) {
      stars = 2;
    }
    if (state.metrics.daytimeCarSharePct <= targets.threeStarCarSharePct && usedModes >= 2) {
      stars = 3;
    }
    state.starsEarned = Math.max(state.starsEarned, stars);
  }
}

export function stepSimulation(state, realDeltaSec) {
  if (state.speed === 0) return false;
  // At 1x speed: 1 real second = 2.5 game minutes (full day in ~9.5 min, rush hour dynamic!)
  const simDeltaMin = realDeltaSec * 2.5 * state.speed;
  const dtHours = simDeltaMin / 60;

  state.timeOfDayMin += simDeltaMin;
  if (state.timeOfDayMin >= 1440) {
    state.timeOfDayMin -= 1440;
    state.day += 1;
  }

  recomputeSimulation(state, dtHours);
  return true;
}
