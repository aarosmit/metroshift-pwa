import { TRANSIT_MODES, MODE_ORDER } from './modes.js';
import { CITIES } from './cities.js';
import { formatClock, getTimePeriodLabel } from './simulation.js';

export function formatMoney(n) {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}k`;
  return `${sign}$${Math.round(abs)}`;
}

export function playTone(enabled, freq = 520, duration = 0.07, type = 'sine') {
  if (!enabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!playTone.ctx) playTone.ctx = new AudioCtx();
    const ctx = playTone.ctx;
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (_) {}
}

export function showToast(msg, kind = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = msg;
  container.appendChild(el);
  requestAnimationFrame(() => el.classList.add('visible'));
  setTimeout(() => {
    el.classList.remove('visible');
    setTimeout(() => el.remove(), 260);
  }, 2800);
}

export function renderHud(state) {
  const m = state.metrics;
  const targets = state.city.targets;

  document.getElementById('hud-city-name').textContent = state.city.name;
  document.getElementById('hud-cash').textContent = state.sandbox ? '∞ Sandbox' : formatMoney(state.cash);

  const netEl = document.getElementById('hud-net');
  if (state.sandbox) {
    netEl.textContent = `${m.transitRidershipPerHr.toLocaleString()} pax/h`;
    netEl.className = 'hud-sub neutral';
  } else {
    const sign = m.netIncomePerHr >= 0 ? '+' : '';
    netEl.textContent = `${sign}${formatMoney(m.netIncomePerHr)}/h`;
    netEl.className = `hud-sub ${m.netIncomePerHr >= 0 ? 'pos' : 'neg'}`;
  }

  document.getElementById('hud-clock').textContent = formatClock(state.timeOfDayMin);
  const period = getTimePeriodLabel(state.timeOfDayMin);
  const periodEl = document.getElementById('hud-period');
  periodEl.textContent = `D${state.day} · ${period}`;
  periodEl.className = `hud-sub ${period.includes('Rush') ? 'rush' : ''}`;

  // Speed buttons
  document.querySelectorAll('[data-speed]').forEach((btn) => {
    const sp = Number(btn.dataset.speed);
    btn.classList.toggle('active', state.speed === sp);
  });

  // Car share & Congestion gauges
  const carOk = m.carSharePct <= targets.carSharePct;
  const congOk = m.congestionPct <= targets.congestionPct;

  const carVal = document.getElementById('hud-car-val');
  carVal.textContent = `${m.carSharePct.toFixed(0)}% / ≤${targets.carSharePct}%`;
  carVal.className = carOk ? 'ok' : '';
  document.getElementById('hud-car-bar').style.width = `${Math.min(100, m.carSharePct)}%`;
  document.getElementById('hud-car-bar').style.background = carOk ? '#22c55e' : m.carSharePct > 65 ? '#ef4444' : '#f59e0b';

  const congVal = document.getElementById('hud-cong-val');
  congVal.textContent = `${m.congestionPct.toFixed(0)}% / ≤${targets.congestionPct}%`;
  congVal.className = congOk ? 'ok' : '';
  document.getElementById('hud-cong-bar').style.width = `${Math.min(100, m.congestionPct)}%`;
  document.getElementById('hud-cong-bar').style.background = congOk ? '#22c55e' : m.congestionPct > 65 ? '#ef4444' : '#f97316';

  // Lines badge
  const linesCount = document.getElementById('nav-lines-count');
  if (linesCount) linesCount.textContent = String(state.lines.length);
}

export function renderModeStrip(activeModeId, onSelectMode) {
  const strip = document.getElementById('mode-strip');
  strip.innerHTML = '';
  for (const id of MODE_ORDER) {
    const mode = TRANSIT_MODES[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mode-chip ${activeModeId === id ? 'active' : ''}`;
    btn.style.setProperty('--mode-color', mode.color);
    btn.innerHTML = `
      <span class="mode-icon">${mode.icon}</span>
      <span class="mode-meta">
        <strong>${mode.shortName}</strong>
        <small>${formatMoney(mode.stationCost)} · ${mode.speedKmh}km/h</small>
      </span>
    `;
    btn.addEventListener('click', () => onSelectMode(id));
    strip.appendChild(btn);
  }
}

export function renderBuildBanner(buildDraft, state, actions) {
  const banner = document.getElementById('build-banner');
  if (!buildDraft.active) {
    banner.classList.add('hidden');
    return;
  }
  banner.classList.remove('hidden');
  const mode = TRANSIT_MODES[buildDraft.modeId];
  const stCount = buildDraft.stationIds.length;
  const infoEl = document.getElementById('build-banner-info');

  if (stCount === 0) {
    infoEl.innerHTML = `<strong>${mode.icon} New ${mode.name}</strong><span>Tap map or a station to place Stop 1 (${formatMoney(mode.stationCost)})</span>`;
  } else if (stCount === 1) {
    infoEl.innerHTML = `<strong>${mode.icon} ${mode.name} · 1 stop</strong><span>Tap next location or existing station to connect</span>`;
  } else {
    infoEl.innerHTML = `<strong>${mode.icon} ${mode.name} · ${stCount} stops</strong><span>Tap more stops, or Finish (${formatMoney(buildDraft.estCost)} est.)</span>`;
  }

  const finishBtn = document.getElementById('btn-build-finish');
  const loopBtn = document.getElementById('btn-build-loop');
  const undoBtn = document.getElementById('btn-build-undo');

  finishBtn.disabled = stCount < 2;
  loopBtn.disabled = stCount < 3;
  undoBtn.disabled = stCount < 1;

  finishBtn.onclick = () => actions.finishLine(false);
  loopBtn.onclick = () => actions.finishLine(true);
  undoBtn.onclick = () => actions.undoDraftStop();
  document.getElementById('btn-build-cancel').onclick = () => actions.cancelBuild();
}

export function renderLinesSheet(state, actions) {
  const body = document.getElementById('sheet-body');
  if (state.lines.length === 0) {
    body.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🚇</div>
        <h4>No Transit Lines Yet</h4>
        <p>Tap <strong>Build</strong> below, pick a mode (🚲 Bike, 🚌 Bus, 🚊 Tram, 🚈 Light Rail, or 🚆 Commuter Rail), and tap 2+ neighborhoods on the map to launch your first line!</p>
      </div>
    `;
    return;
  }

  body.innerHTML = '';
  for (const line of state.lines) {
    const mode = TRANSIT_MODES[line.modeId];
    const st = line.stats;
    const loadPct = Math.round((st.loadFactor || 0) * 100);
    const crowded = loadPct > 95;
    const netLine = Math.round(st.fareRevPerHr - st.opCostPerHr);

    const card = document.createElement('div');
    card.className = 'line-card';
    card.innerHTML = `
      <div class="line-card-head">
        <div class="line-badge" style="background:${line.color};">${mode.icon}</div>
        <div class="line-title-col">
          <div class="line-name">${line.name} ${line.isLoop ? '<span class="tag">LOOP</span>' : ''}</div>
          <div class="line-sub">${line.stationIds.length} stops · ${st.lengthKm.toFixed(1)} km · Every ${st.headwayMin.toFixed(1)} min</div>
        </div>
        <div class="line-profit ${netLine >= 0 ? 'pos' : 'neg'}">${netLine >= 0 ? '+' : ''}${formatMoney(netLine)}/h</div>
      </div>

      <div class="line-metrics-grid">
        <div><small>Ridership</small><strong>${Math.round(st.ridersPerHr).toLocaleString()}/h</strong></div>
        <div><small>Capacity</small><strong>${Math.round(st.capacityPerHr).toLocaleString()}/h</strong></div>
        <div><small>Load</small><strong class="${crowded ? 'warn' : ''}">${loadPct}%${crowded ? ' ⚠️' : ''}</strong></div>
        <div><small>Fleet (${mode.shortName})</small><strong>${line.vehicles.length}</strong></div>
      </div>

      <div class="line-actions">
        <button class="btn-sm" data-act="sub-veh">− Vehicle</button>
        <button class="btn-sm primary" data-act="add-veh">+ Vehicle (${formatMoney(mode.vehicleCost)})</button>
        ${line.stationIds.length >= 3 ? `<button class="btn-sm" data-act="loop">${line.isLoop ? 'Unloop' : 'Make Loop'}</button>` : ''}
        <button class="btn-sm danger" data-act="del">Delete</button>
      </div>
    `;

    card.querySelector('[data-act="add-veh"]').onclick = () => actions.addVehicle(line.id);
    card.querySelector('[data-act="sub-veh"]').onclick = () => actions.removeVehicle(line.id);
    const loopBtn = card.querySelector('[data-act="loop"]');
    if (loopBtn) loopBtn.onclick = () => actions.toggleLoop(line.id);
    card.querySelector('[data-act="del"]').onclick = () => actions.deleteLine(line.id);
    body.appendChild(card);
  }
}

export function renderStatsSheet(state) {
  const body = document.getElementById('sheet-body');
  const m = state.metrics;
  const targets = state.city.targets;
  const ms = m.modeShares;

  const modeRows = [
    { key: 'car', label: '🚗 Private Cars', pct: ms.car, color: '#ef4444' },
    { key: 'bike', label: '🚲 Bikeways', pct: ms.bike, color: TRANSIT_MODES.bike.color },
    { key: 'bus', label: '🚌 City Buses', pct: ms.bus, color: TRANSIT_MODES.bus.color },
    { key: 'tram', label: '🚊 Trams', pct: ms.tram, color: TRANSIT_MODES.tram.color },
    { key: 'light_rail', label: '🚈 Light Rail', pct: ms.light_rail, color: TRANSIT_MODES.light_rail.color },
    { key: 'commuter_rail', label: '🚆 Commuter Rail', pct: ms.commuter_rail, color: TRANSIT_MODES.commuter_rail.color }
  ];

  const stackedSegments = modeRows
    .filter((r) => r.pct > 0.3)
    .map((r) => `<div style="width:${r.pct}%;background:${r.color};" title="${r.label}: ${r.pct}%"></div>`)
    .join('');

  const corridors = Object.values(state.corridorState).sort((a, b) => b.congestionPct - a.congestionPct);

  body.innerHTML = `
    <div class="stats-section">
      <h4>City Objectives — ${state.city.name}</h4>
      <div class="goal-pills">
        <div class="goal-pill ${m.carSharePct <= targets.carSharePct ? 'met' : ''}">
          <span>Car Share</span>
          <strong>${m.carSharePct.toFixed(1)}% / ≤${targets.carSharePct}%</strong>
        </div>
        <div class="goal-pill ${m.congestionPct <= targets.congestionPct ? 'met' : ''}">
          <span>Road Congestion</span>
          <strong>${m.congestionPct.toFixed(1)}% / ≤${targets.congestionPct}%</strong>
        </div>
      </div>
      <p class="hint-text">3★ Master Target: Car Share ≤ ${targets.threeStarCarSharePct}% using 2+ transit modes (evaluated 06:00–21:00).</p>
    </div>

    <div class="stats-section">
      <h4>Mode Split (${m.totalTripsPerHr.toLocaleString()} trips/hr)</h4>
      <div class="stacked-bar">${stackedSegments}</div>
      <div class="mode-share-list">
        ${modeRows
          .map(
            (r) => `
          <div class="share-row">
            <span><i class="dot" style="background:${r.color};"></i>${r.label}</span>
            <strong>${r.pct.toFixed(1)}%</strong>
          </div>`
          )
          .join('')}
      </div>
    </div>

    <div class="stats-section">
      <h4>Budget Breakdown (per hour)</h4>
      <div class="budget-grid">
        <div><small>Fare Revenue</small><strong class="pos">+${formatMoney(m.fareRevPerHr)}</strong></div>
        <div><small>City Traffic Grant</small><strong class="pos">+${formatMoney(m.grantPerHr)}</strong></div>
        <div><small>Operations</small><strong class="neg">-${formatMoney(m.opCostPerHr)}</strong></div>
        <div><small>Net Cashflow</small><strong class="${m.netIncomePerHr >= 0 ? 'pos' : 'neg'}">${m.netIncomePerHr >= 0 ? '+' : ''}${formatMoney(m.netIncomePerHr)}</strong></div>
      </div>
    </div>

    <div class="stats-section">
      <h4>Highway & Bridge Bottlenecks</h4>
      <div class="corridor-list">
        ${corridors
          .map((c) => {
            const col = c.congestionPct < 35 ? '#22c55e' : c.congestionPct < 60 ? '#eab308' : c.congestionPct < 80 ? '#f97316' : '#ef4444';
            return `
              <div class="corridor-row">
                <div class="corridor-info">
                  <span>${c.name}</span>
                  <small>${Math.round(c.volumePerHr).toLocaleString()} / ${c.capacityPerHr.toLocaleString()} cars/h</small>
                </div>
                <div class="corridor-gauge">
                  <div class="gauge-bg"><div class="gauge-fill" style="width:${c.congestionPct}%;background:${col};"></div></div>
                  <strong style="color:${col};">${c.congestionPct}%</strong>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderCitiesSheet(currentCityId, progress, currentSandbox, actions) {
  const body = document.getElementById('sheet-body');
  body.innerHTML = `
    <div class="sandbox-row">
      <div>
        <strong>Sandbox Mode (Unlimited Funds)</strong>
        <small>Experiment freely without budget limits on the current city</small>
      </div>
      <button class="btn-sm ${currentSandbox ? 'primary' : ''}" id="btn-toggle-sandbox">${currentSandbox ? 'ON' : 'OFF'}</button>
    </div>
    <div class="sandbox-row">
      <div>
        <strong>Reset Current City</strong>
        <small>Clear all stations & lines in ${CITIES.find((c) => c.id === currentCityId)?.name}</small>
      </div>
      <button class="btn-sm danger" id="btn-reset-city">Reset</button>
    </div>
    <div class="cities-list" id="cities-list"></div>
  `;

  document.getElementById('btn-toggle-sandbox').onclick = () => actions.toggleSandbox();
  document.getElementById('btn-reset-city').onclick = () => actions.resetCurrentCity();

  const list = document.getElementById('cities-list');
  for (const city of CITIES) {
    const stars = progress.starsByCity[city.id] || 0;
    const isCurrent = city.id === currentCityId;
    const unlocked = city.level <= progress.unlockedLevel || stars > 0 || true; // Allow playing any city level freely, show progression badge!
    const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const hasSave = Boolean(progress.citySaves[city.id]?.lines?.length);

    const card = document.createElement('div');
    card.className = `city-card ${isCurrent ? 'active' : ''}`;
    card.innerHTML = `
      <div class="city-card-top">
        <div>
          <span class="level-badge">Level ${city.level} · ${city.difficulty}</span>
          <h4>${city.name}</h4>
          <small class="city-sub">${city.subtitle}</small>
        </div>
        <div class="stars ${stars > 0 ? 'lit' : ''}">${starStr}</div>
      </div>
      <p>${city.description}</p>
      <div class="city-card-foot">
        <span>Goal: Cars ≤${city.targets.carSharePct}% · Cong ≤${city.targets.congestionPct}% · Budget ${formatMoney(city.startingCash)}</span>
        <button class="btn-sm ${isCurrent ? '' : 'primary'}" ${!unlocked ? 'disabled' : ''}>
          ${isCurrent ? 'Playing' : hasSave ? 'Resume' : 'Play'}
        </button>
      </div>
    `;
    card.querySelector('button').onclick = () => actions.selectCity(city.id);
    list.appendChild(card);
  }
}

export function renderStationInspector(station, state, actions) {
  const body = document.getElementById('sheet-body');
  const serving = state.lines.filter((l) => l.stationIds.includes(station.id));
  body.innerHTML = `
    <div class="inspector-card">
      <div class="inspector-head">
        <div>
          <h4>📍 ${station.name}</h4>
          <small>Waiting passengers: <strong>${station.waitingPax}</strong> · Boardings: <strong>${Math.round(station.boardingsPerHr)}/hr</strong></small>
        </div>
      </div>
      <div class="serving-list">
        ${
          serving.length === 0
            ? '<p class="hint-text">No lines stop here yet. Start a line or extend one to this station!</p>'
            : serving
                .map((l) => {
                  const m = TRANSIT_MODES[l.modeId];
                  return `<div class="serving-pill" style="border-left:4px solid ${l.color};">${m.icon} ${l.name} (${Math.round(l.stats.ridersPerHr)} pax/h)</div>`;
                })
                .join('')
        }
      </div>
      <div class="inspector-actions">
        <button class="btn-sm primary" id="btn-st-start-line">Start New Line Here</button>
        <button class="btn-sm danger" id="btn-st-delete">Demolish Station</button>
      </div>
    </div>
  `;
  document.getElementById('btn-st-start-line').onclick = () => actions.startLineFromStation(station.id);
  document.getElementById('btn-st-delete').onclick = () => actions.deleteStation(station.id);
}
