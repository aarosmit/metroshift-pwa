import { CITIES } from './cities.js';
import { TRANSIT_MODES } from './modes.js';
import { haversineKm } from './geo.js';
import {
  createGameState,
  stepSimulation,
  recomputeSimulation,
  addStation,
  createLine,
  addVehicleToLine,
  removeVehicleFromLine,
  toggleLineLoop,
  deleteLine,
  deleteStation,
  estimateSegmentCost
} from './simulation.js';
import { loadProgress, saveProgress, serializeGameState } from './storage.js';
import { MapView } from './mapView.js';
import {
  renderHud,
  renderModeStrip,
  renderBuildBanner,
  renderLinesSheet,
  renderStatsSheet,
  renderCitiesSheet,
  renderStationInspector,
  showToast,
  playTone,
  formatMoney
} from './ui.js';

let progress = loadProgress();
let currentCity = CITIES[0];
let state = null;
let mapView = null;

// UI State
let activeTool = 'inspect'; // 'inspect' | 'build'
let activeSheet = null; // null | 'lines' | 'stats' | 'cities' | 'station' | 'help'
let selectedStationId = null;
let deferredInstallPrompt = null;

const buildDraft = {
  active: false,
  modeId: 'light_rail',
  stationIds: [],
  createdStationIds: [], // stations newly placed during this draft (for Undo refund/cleanup)
  estCost: 0
};

function computeDraftCost() {
  if (!buildDraft.active || buildDraft.stationIds.length < 2) {
    buildDraft.estCost = 0;
    return;
  }
  const mode = TRANSIT_MODES[buildDraft.modeId];
  let trackTotal = 0;
  for (let i = 1; i < buildDraft.stationIds.length; i++) {
    const a = state.stations.find((s) => s.id === buildDraft.stationIds[i - 1]);
    const b = state.stations.find((s) => s.id === buildDraft.stationIds[i]);
    if (a && b) {
      const est = estimateSegmentCost(state, a, b, buildDraft.modeId, a.id, b.id);
      trackTotal += est.trackCost;
    }
  }
  buildDraft.estCost = trackTotal + mode.vehicleCost * 2;
}

function openSheet(kind, title, extraData = null) {
  activeSheet = kind;
  const sheet = document.getElementById('bottom-sheet');
  document.getElementById('sheet-title').textContent = title;
  sheet.classList.remove('hidden');
  requestAnimationFrame(() => sheet.classList.add('open'));

  if (kind === 'lines') {
    renderLinesSheet(state, sheetActions);
  } else if (kind === 'stats') {
    renderStatsSheet(state);
  } else if (kind === 'cities') {
    renderCitiesSheet(currentCity.id, progress, state.sandbox, sheetActions);
  } else if (kind === 'station' && extraData) {
    selectedStationId = extraData.id;
    renderStationInspector(extraData, state, sheetActions);
  } else if (kind === 'help') {
    renderHelpSheet();
  }
  updateNavHighlight();
}

function closeSheet() {
  activeSheet = null;
  selectedStationId = null;
  const sheet = document.getElementById('bottom-sheet');
  sheet.classList.remove('open');
  setTimeout(() => {
    if (!activeSheet) sheet.classList.add('hidden');
  }, 240);
  updateNavHighlight();
  mapView.renderState(state, buildDraft, selectedStationId);
}

function renderHelpSheet() {
  const body = document.getElementById('sheet-body');
  body.innerHTML = `
    <div class="help-content">
      <h4>How to Solve City Traffic</h4>
      <ol>
        <li><strong>Watch the Red Corridors:</strong> Thick red/magenta highways mean heavy car gridlock.</li>
        <li><strong>Tap Build &amp; Pick a Mode:</strong>
          <ul>
            <li>🚲 <strong>Bikeways</strong>: Ultra-cheap for short &lt;4 km city hops.</li>
            <li>🚌 <strong>Buses</strong>: Cheap feeders, but slowed by road traffic until cars clear.</li>
            <li>🚊 <strong>Trams</strong>: Dedicated streetcars for dense corridors.</li>
            <li>🚈 <strong>Light Rail</strong>: Fast metro backbone, immune to traffic.</li>
            <li>🚆 <strong>Commuter Rail</strong>: High-speed suburban heavy rail.</li>
          </ul>
        </li>
        <li><strong>Build Transfers (NIMBY Style):</strong> Tap an existing station while building a new line to create an interchange hub! Commuters will transfer across Bikes, Buses, and Rail automatically.</li>
        <li><strong>Watch Crowding &amp; Headways:</strong> Open <strong>Lines</strong> to add vehicles when load exceeds 100%, or close loops for continuous service!</li>
      </ol>
      <div class="help-toggles">
        <button class="btn-sm" id="btn-toggle-sound">Sound: ${progress.soundEnabled ? 'ON 🔊' : 'OFF 🔇'}</button>
        <button class="btn-sm" id="btn-toggle-theme">Map Style: ${progress.mapTheme === 'dark' ? 'Dark 🌙' : 'Light ☀️'}</button>
      </div>
    </div>
  `;
  document.getElementById('btn-toggle-sound').onclick = () => {
    progress.soundEnabled = !progress.soundEnabled;
    saveProgress(progress);
    renderHelpSheet();
  };
  document.getElementById('btn-toggle-theme').onclick = () => {
    progress.mapTheme = progress.mapTheme === 'dark' ? 'light' : 'dark';
    saveProgress(progress);
    mapView.setTheme(progress.mapTheme);
    renderHelpSheet();
  };
}

function updateNavHighlight() {
  document.getElementById('nav-inspect').classList.toggle('active', activeTool === 'inspect' && !activeSheet);
  document.getElementById('nav-build').classList.toggle('active', activeTool === 'build');
  document.getElementById('nav-lines').classList.toggle('active', activeSheet === 'lines');
  document.getElementById('nav-stats').classList.toggle('active', activeSheet === 'stats');
  document.getElementById('nav-cities').classList.toggle('active', activeSheet === 'cities');
}

function enterBuildMode(modeId = buildDraft.modeId, initialStationId = null) {
  closeSheet();
  activeTool = 'build';
  buildDraft.active = true;
  buildDraft.modeId = modeId;
  buildDraft.stationIds = initialStationId ? [initialStationId] : [];
  buildDraft.createdStationIds = [];
  computeDraftCost();

  document.getElementById('mode-strip').classList.remove('hidden');
  renderModeStrip(buildDraft.modeId, (newMode) => {
    buildDraft.modeId = newMode;
    computeDraftCost();
    renderModeStrip(buildDraft.modeId, () => {});
    // rebind cleanly via enterBuildMode helper
    setBuildModeType(newMode);
  });
  renderBuildBanner(buildDraft, state, buildActions);
  mapView.renderState(state, buildDraft, selectedStationId);
  updateNavHighlight();
}

function setBuildModeType(newMode) {
  buildDraft.modeId = newMode;
  computeDraftCost();
  renderModeStrip(buildDraft.modeId, setBuildModeType);
  renderBuildBanner(buildDraft, state, buildActions);
  mapView.renderState(state, buildDraft, selectedStationId);
}

function exitBuildMode(refundUnusedDraftStations = true) {
  if (refundUnusedDraftStations && buildDraft.createdStationIds.length > 0) {
    // Refund and remove stations created only during cancelled draft if not used by any committed line
    for (const stId of [...buildDraft.createdStationIds]) {
      const usedByLine = state.lines.some((l) => l.stationIds.includes(stId));
      if (!usedByLine) {
        const idx = state.stations.findIndex((s) => s.id === stId);
        if (idx !== -1) {
          state.stations.splice(idx, 1);
          if (!state.sandbox) {
            state.cash += TRANSIT_MODES[buildDraft.modeId].stationCost;
          }
        }
      }
    }
  }
  buildDraft.active = false;
  buildDraft.stationIds = [];
  buildDraft.createdStationIds = [];
  buildDraft.estCost = 0;
  activeTool = 'inspect';
  document.getElementById('mode-strip').classList.add('hidden');
  renderBuildBanner(buildDraft, state, buildActions);
  renderHud(state);
  mapView.renderState(state, buildDraft, selectedStationId);
  updateNavHighlight();
}

const buildActions = {
  finishLine(isLoop = false) {
    if (buildDraft.stationIds.length < 2) return;
    const res = createLine(state, buildDraft.modeId, buildDraft.stationIds, null, null, isLoop);
    if (!res.ok) {
      showToast(res.error, 'error');
      playTone(progress.soundEnabled, 220, 0.12, 'sawtooth');
      return;
    }
    playTone(progress.soundEnabled, 660, 0.12, 'triangle');
    setTimeout(() => playTone(progress.soundEnabled, 880, 0.14, 'triangle'), 80);
    showToast(`${res.line.name} launched! (${formatMoney(res.cost)})`, 'success');
    buildDraft.createdStationIds = [];
    buildDraft.stationIds = [];
    buildDraft.estCost = 0;
    exitBuildMode(false);
    persistCityState();
    checkVictoryPopup();
  },
  undoDraftStop() {
    if (buildDraft.stationIds.length === 0) return;
    const removedId = buildDraft.stationIds.pop();
    const createdIdx = buildDraft.createdStationIds.indexOf(removedId);
    if (createdIdx !== -1) {
      buildDraft.createdStationIds.splice(createdIdx, 1);
      const usedByLine = state.lines.some((l) => l.stationIds.includes(removedId));
      if (!usedByLine) {
        const stIdx = state.stations.findIndex((s) => s.id === removedId);
        if (stIdx !== -1) {
          state.stations.splice(stIdx, 1);
          if (!state.sandbox) state.cash += TRANSIT_MODES[buildDraft.modeId].stationCost;
        }
      }
    }
    computeDraftCost();
    renderHud(state);
    renderBuildBanner(buildDraft, state, buildActions);
    mapView.renderState(state, buildDraft, selectedStationId);
  },
  cancelBuild() {
    exitBuildMode(true);
  }
};

const sheetActions = {
  addVehicle(lineId) {
    const res = addVehicleToLine(state, lineId);
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    playTone(progress.soundEnabled, 580, 0.08);
    renderLinesSheet(state, sheetActions);
    renderHud(state);
    mapView.renderState(state, buildDraft, selectedStationId);
    persistCityState();
  },
  removeVehicle(lineId) {
    const res = removeVehicleFromLine(state, lineId);
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    playTone(progress.soundEnabled, 380, 0.08);
    renderLinesSheet(state, sheetActions);
    renderHud(state);
    mapView.renderState(state, buildDraft, selectedStationId);
    persistCityState();
  },
  toggleLoop(lineId) {
    const res = toggleLineLoop(state, lineId);
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    playTone(progress.soundEnabled, 520, 0.08);
    renderLinesSheet(state, sheetActions);
    renderHud(state);
    mapView.renderState(state, buildDraft, selectedStationId);
    persistCityState();
  },
  deleteLine(lineId) {
    deleteLine(state, lineId);
    showToast('Line removed (65% vehicle value refunded)', 'info');
    renderLinesSheet(state, sheetActions);
    renderHud(state);
    mapView.renderState(state, buildDraft, selectedStationId);
    persistCityState();
  },
  startLineFromStation(stationId) {
    enterBuildMode(buildDraft.modeId, stationId);
  },
  deleteStation(stationId) {
    deleteStation(state, stationId);
    showToast('Station demolished', 'info');
    closeSheet();
    renderHud(state);
    mapView.renderState(state, buildDraft, selectedStationId);
    persistCityState();
  },
  selectCity(cityId) {
    if (cityId === currentCity.id) {
      closeSheet();
      return;
    }
    loadCity(cityId);
    closeSheet();
  },
  toggleSandbox() {
    state.sandbox = !state.sandbox;
    recomputeSimulation(state, 0);
    renderHud(state);
    renderCitiesSheet(currentCity.id, progress, state.sandbox, sheetActions);
    persistCityState();
  },
  resetCurrentCity() {
    delete progress.citySaves[currentCity.id];
    saveProgress(progress);
    loadCity(currentCity.id, true);
    closeSheet();
    showToast(`Reset ${currentCity.name}`, 'info');
  }
};

function handleMapOrZoneTap(lat, lng, zone = null) {
  if (activeTool !== 'build' || !buildDraft.active) {
    if (zone) {
      showToast(`${zone.name} · Pop ${zone.pop}k · Jobs ${zone.jobs}k`, 'info');
    } else if (activeSheet) {
      closeSheet();
    }
    return;
  }

  // Check if tapping very close (< 0.45 km) to an existing station — snap to it!
  let nearStation = null;
  let bestD = 0.45;
  for (const st of state.stations) {
    const d = haversineKm({ lat, lng }, st);
    if (d < bestD) {
      bestD = d;
      nearStation = st;
    }
  }

  if (nearStation) {
    handleStationTap(nearStation);
    return;
  }

  const customName = zone ? zone.name.split('/')[0].trim() : null;
  const res = addStation(state, lat, lng, buildDraft.modeId, customName);
  if (!res.ok) {
    showToast(res.error, 'error');
    playTone(progress.soundEnabled, 220, 0.12, 'sawtooth');
    return;
  }
  playTone(progress.soundEnabled, 520 + buildDraft.stationIds.length * 45, 0.08);
  buildDraft.stationIds.push(res.station.id);
  buildDraft.createdStationIds.push(res.station.id);
  computeDraftCost();
  renderHud(state);
  renderBuildBanner(buildDraft, state, buildActions);
  mapView.renderState(state, buildDraft, selectedStationId);
}

function handleStationTap(station) {
  if (activeTool === 'build' && buildDraft.active) {
    const lastId = buildDraft.stationIds[buildDraft.stationIds.length - 1];
    if (lastId === station.id) {
      showToast('Tap a different station or map point to connect', 'info');
      return;
    }
    // If tapping the very first station when >= 3 stops, offer closing loop directly!
    if (buildDraft.stationIds.length >= 3 && buildDraft.stationIds[0] === station.id) {
      buildActions.finishLine(true);
      return;
    }
    buildDraft.stationIds.push(station.id);
    playTone(progress.soundEnabled, 600, 0.08);
    computeDraftCost();
    renderBuildBanner(buildDraft, state, buildActions);
    mapView.renderState(state, buildDraft, selectedStationId);
    return;
  }

  openSheet('station', 'Station Details', station);
  mapView.renderState(state, buildDraft, station.id);
}

let victoryShownThisSession = false;

function checkVictoryPopup() {
  if (state.levelWon && !victoryShownThisSession) {
    victoryShownThisSession = true;
    const prevStars = progress.starsByCity[currentCity.id] || 0;
    progress.starsByCity[currentCity.id] = Math.max(prevStars, state.starsEarned);
    progress.unlockedLevel = Math.max(progress.unlockedLevel, Math.min(CITIES.length, currentCity.level + 1));
    saveProgress(progress);

    const modal = document.getElementById('victory-modal');
    const starStr = '★'.repeat(state.starsEarned) + '☆'.repeat(3 - state.starsEarned);
    document.getElementById('victory-stars').textContent = starStr;
    document.getElementById('victory-city').textContent = `${currentCity.name} Traffic Solved!`;
    document.getElementById('victory-summary').textContent = `Car Share dropped to ${state.metrics.daytimeCarSharePct.toFixed(1)}% and road congestion fell to ${state.metrics.daytimeCongestionPct.toFixed(1)}%!`;

    const nextCity = CITIES.find((c) => c.level === currentCity.level + 1);
    const nextBtn = document.getElementById('btn-victory-next');
    if (nextCity) {
      nextBtn.style.display = 'inline-flex';
      nextBtn.textContent = `Next: ${nextCity.name} →`;
      nextBtn.onclick = () => {
        modal.classList.add('hidden');
        loadCity(nextCity.id);
      };
    } else {
      nextBtn.style.display = 'none';
    }

    document.getElementById('btn-victory-keep').onclick = () => modal.classList.add('hidden');
    modal.classList.remove('hidden');
    playTone(progress.soundEnabled, 523, 0.12);
    setTimeout(() => playTone(progress.soundEnabled, 659, 0.12), 110);
    setTimeout(() => playTone(progress.soundEnabled, 784, 0.2), 220);
  }
}

function persistCityState() {
  progress.citySaves[currentCity.id] = serializeGameState(state);
  saveProgress(progress);
}

function loadCity(cityId, forceFresh = false) {
  const city = CITIES.find((c) => c.id === cityId) || CITIES[0];
  currentCity = city;
  const saved = forceFresh ? null : progress.citySaves[city.id] || null;
  state = createGameState(city, saved);
  victoryShownThisSession = Boolean(state.levelWon);

  if (buildDraft.active) exitBuildMode(false);

  if (mapView) {
    mapView.loadCityGeometry(city);
    mapView.renderState(state, buildDraft, selectedStationId);
  }
  renderHud(state);
  updateNavHighlight();
}

function initApp() {
  const initialCity = CITIES[0];
  const saved = progress.citySaves[initialCity.id] || null;
  state = createGameState(initialCity, saved);
  victoryShownThisSession = Boolean(state.levelWon);

  mapView = new MapView('map', {
    onMapTap: (lat, lng) => handleMapOrZoneTap(lat, lng, null),
    onZoneTap: (z) => handleMapOrZoneTap(z.lat, z.lng, z),
    onStationTap: (st) => handleStationTap(st),
    onLineTap: () => {
      if (!buildDraft.active) openSheet('lines', 'Transit Lines');
    },
    onCorridorTap: (cid) => {
      const cs = state.corridorState[cid];
      if (cs && !buildDraft.active) {
        showToast(`${cs.name}: ${cs.congestionPct}% congested (${Math.round(cs.volumePerHr)}/${cs.capacityPerHr} cars/h)`, cs.congestionPct > 70 ? 'error' : 'info');
      }
    }
  });

  mapView.init(initialCity, progress.mapTheme);
  mapView.renderState(state, buildDraft, selectedStationId);
  renderHud(state);

  // Speed controls
  document.querySelectorAll('[data-speed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.speed = Number(btn.dataset.speed);
      renderHud(state);
    });
  });

  // Top city pill opens City Levels
  document.getElementById('hud-city-pill').addEventListener('click', () => {
    openSheet('cities', 'Select City Level');
  });

  // Bottom navigation buttons
  document.getElementById('nav-inspect').addEventListener('click', () => {
    if (buildDraft.active) exitBuildMode(true);
    if (activeSheet) closeSheet();
  });

  document.getElementById('nav-build').addEventListener('click', () => {
    if (buildDraft.active) {
      exitBuildMode(true);
    } else {
      enterBuildMode(buildDraft.modeId);
    }
  });

  document.getElementById('nav-lines').addEventListener('click', () => {
    if (activeSheet === 'lines') closeSheet();
    else openSheet('lines', 'Transit Lines');
  });

  document.getElementById('nav-stats').addEventListener('click', () => {
    if (activeSheet === 'stats') closeSheet();
    else openSheet('stats', 'Traffic & Mode Split');
  });

  document.getElementById('nav-cities').addEventListener('click', () => {
    if (activeSheet === 'cities') closeSheet();
    else openSheet('cities', 'City Levels & Options');
  });

  document.getElementById('btn-help').addEventListener('click', () => {
    if (activeSheet === 'help') closeSheet();
    else openSheet('help', 'Guide & Settings');
  });

  document.getElementById('btn-sheet-close').addEventListener('click', closeSheet);
  document.getElementById('btn-zoom-in').addEventListener('click', () => mapView.zoomIn());
  document.getElementById('btn-zoom-out').addEventListener('click', () => mapView.zoomOut());

  // Simulation loop: smooth 20Hz vehicle updates + 1Hz full metric/UI sync + 5s autosave
  let lastTs = performance.now();
  let uiAccum = 0;
  let saveAccum = 0;

  function tick(now) {
    const dtSec = Math.min(0.25, (now - lastTs) / 1000);
    lastTs = now;

    if (state.speed > 0) {
      stepSimulation(state, dtSec);
      mapView.renderVehicles(state);

      uiAccum += dtSec;
      saveAccum += dtSec;

      if (uiAccum >= 0.65) {
        uiAccum = 0;
        renderHud(state);
        // Update corridor colors smoothly
        mapView.renderState(state, buildDraft, selectedStationId);
        if (activeSheet === 'lines') renderLinesSheet(state, sheetActions);
        else if (activeSheet === 'stats') renderStatsSheet(state);
        checkVictoryPopup();
      }

      if (saveAccum >= 5) {
        saveAccum = 0;
        persistCityState();
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // PWA Service Worker & Install Prompt
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const installBtn = document.getElementById('btn-install-pwa');
    if (installBtn) {
      installBtn.classList.remove('hidden');
      installBtn.onclick = async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        installBtn.classList.add('hidden');
      };
    }
  });
}

document.addEventListener('DOMContentLoaded', initApp);
