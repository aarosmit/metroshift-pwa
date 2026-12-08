import { TRANSIT_MODES } from './modes.js';
import { interpolatePolyline } from './geo.js';
import { estimateSegmentCost } from './simulation.js';

function congestionColor(pct) {
  if (pct < 32) return '#22c55e'; // free flow green
  if (pct < 55) return '#eab308'; // moderate yellow
  if (pct < 75) return '#f97316'; // heavy orange
  if (pct < 90) return '#ef4444'; // severe red
  return '#c026d3'; // gridlock magenta
}

export class MapView {
  constructor(containerId, callbacks) {
    this.containerId = containerId;
    this.callbacks = callbacks; // onMapTap, onStationTap, onZoneTap, onLineTap, onCorridorTap
    this.map = null;
    this.tileLayer = null;
    this.theme = 'dark';

    this.waterLayer = null;
    this.corridorLayer = null;
    this.zoneLayer = null;
    this.trackLayer = null;
    this.draftLayer = null;
    this.stationLayer = null;
    this.vehicleLayer = null;

    this.corridorPolylines = new Map();
    this.vehicleMarkers = new Map();
    this.lastState = null;
    this.lastBuildDraft = null;
  }

  init(city, theme = 'dark') {
    this.theme = theme;
    this.map = L.map(this.containerId, {
      center: city.center,
      zoom: city.zoom,
      zoomControl: false,
      attributionControl: true,
      tap: true,
      tapTolerance: 18
    });

    this.setTheme(theme);

    this.waterLayer = L.layerGroup().addTo(this.map);
    this.corridorLayer = L.layerGroup().addTo(this.map);
    this.zoneLayer = L.layerGroup().addTo(this.map);
    this.trackLayer = L.layerGroup().addTo(this.map);
    this.draftLayer = L.layerGroup().addTo(this.map);
    this.stationLayer = L.layerGroup().addTo(this.map);
    this.vehicleLayer = L.layerGroup().addTo(this.map);

    this.map.on('click', (e) => {
      if (this.callbacks.onMapTap) {
        this.callbacks.onMapTap(e.latlng.lat, e.latlng.lng);
      }
    });

    this.loadCityGeometry(city);
  }

  setTheme(theme) {
    this.theme = theme;
    const container = document.getElementById(this.containerId);
    if (container) {
      container.classList.toggle('dark-tiles', theme === 'dark');
    }
    if (this.tileLayer) {
      this.map.removeLayer(this.tileLayer);
    }
    const url = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

    this.tileLayer = L.tileLayer(url, {
      maxZoom: 18,
      minZoom: 9,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(this.map);
  }

  loadCityGeometry(city) {
    this.map.setView(city.center, city.zoom, { animate: true });
    this.waterLayer.clearLayers();
    this.corridorLayer.clearLayers();
    this.zoneLayer.clearLayers();
    this.corridorPolylines.clear();
    this.vehicleMarkers.clear();
    this.vehicleLayer.clearLayers();

    // Subtle river/waterway markers so bridge multipliers are legible
    for (const w of city.waterways || []) {
      L.polyline(w.points, {
        color: '#0ea5e9',
        weight: 8,
        opacity: 0.22,
        dashArray: '10, 8',
        interactive: false
      }).addTo(this.waterLayer);
    }

    // Road corridors
    for (const c of city.corridors) {
      const glow = L.polyline(c.points, {
        color: '#ef4444',
        weight: 12,
        opacity: 0.18,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false
      }).addTo(this.corridorLayer);

      const core = L.polyline(c.points, {
        color: '#ef4444',
        weight: 5,
        opacity: 0.82,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(this.corridorLayer);

      core.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (this.callbacks.onCorridorTap) this.callbacks.onCorridorTap(c.id);
      });

      this.corridorPolylines.set(c.id, { glow, core, def: c });
    }

    // Demand Zones
    for (const z of city.zones) {
      const totalActivity = z.pop + z.jobs;
      const radius = Math.max(10, Math.min(20, 8 + totalActivity / 22));
      const color =
        z.type === 'core'
          ? '#f43f5e'
          : z.type === 'hub'
          ? '#f59e0b'
          : z.type === 'university'
          ? '#8b5cf6'
          : z.type === 'airport'
          ? '#06b6d4'
          : '#38bdf8';

      const marker = L.circleMarker([z.lat, z.lng], {
        radius,
        color,
        weight: 2,
        opacity: 0.9,
        fillColor: color,
        fillOpacity: 0.22
      }).addTo(this.zoneLayer);

      const shortName = z.name.split('/')[0].trim();
      marker.bindTooltip(shortName, {
        permanent: true,
        direction: 'bottom',
        offset: [0, radius - 2],
        className: 'zone-label'
      });

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (this.callbacks.onZoneTap) this.callbacks.onZoneTap(z);
      });
    }
  }

  renderState(state, buildDraft = null, selectedStationId = null) {
    this.lastState = state;
    this.lastBuildDraft = buildDraft;

    // 1. Update corridor congestion visuals
    for (const [id, layers] of this.corridorPolylines.entries()) {
      const cs = state.corridorState[id];
      if (!cs) continue;
      const col = congestionColor(cs.congestionPct);
      const weight = 4 + Math.min(5, (cs.vcRatio || 0) * 3);
      layers.core.setStyle({ color: col, weight });
      layers.glow.setStyle({ color: col, weight: weight + 8, opacity: cs.congestionPct > 50 ? 0.25 : 0.12 });
    }

    // 2. Render transit tracks/lines
    this.trackLayer.clearLayers();
    const stationMap = new Map(state.stations.map((s) => [s.id, s]));

    for (const line of state.lines) {
      const mode = TRANSIT_MODES[line.modeId];
      const pts = line.stationIds.map((id) => stationMap.get(id)).filter(Boolean).map((s) => [s.lat, s.lng]);
      if (line.isLoop && pts.length >= 3) {
        pts.push(pts[0]);
      }
      if (pts.length < 2) continue;

      // Dark backing casing for readability
      L.polyline(pts, {
        color: '#0f172a',
        weight: mode.lineWeight + 3,
        opacity: 0.75,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false
      }).addTo(this.trackLayer);

      const poly = L.polyline(pts, {
        color: line.color,
        weight: mode.lineWeight,
        opacity: 0.95,
        dashArray: mode.dashArray,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(this.trackLayer);

      poly.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (this.callbacks.onLineTap) this.callbacks.onLineTap(line.id);
      });
    }

    // 3. Render draft line preview & coverage ring when building
    this.draftLayer.clearLayers();
    if (buildDraft && buildDraft.active) {
      const mode = TRANSIT_MODES[buildDraft.modeId];
      const draftPts = buildDraft.stationIds
        .map((id) => stationMap.get(id))
        .filter(Boolean)
        .map((s) => [s.lat, s.lng]);

      if (draftPts.length >= 2) {
        L.polyline(draftPts, {
          color: mode.color,
          weight: mode.lineWeight + 1,
          opacity: 0.85,
          dashArray: '8, 8'
        }).addTo(this.draftLayer);
      }
      // Show catchment circle on the last placed draft station
      if (draftPts.length >= 1) {
        const lastPt = draftPts[draftPts.length - 1];
        L.circle(lastPt, {
          radius: mode.walkRadiusKm * 1000,
          color: mode.color,
          weight: 1.5,
          opacity: 0.55,
          fillColor: mode.color,
          fillOpacity: 0.08,
          interactive: false
        }).addTo(this.draftLayer);
      }
      // Also show catchment previews for all existing stations faintly when building
      for (const st of state.stations) {
        if (buildDraft.stationIds.includes(st.id)) continue;
        L.circle([st.lat, st.lng], {
          radius: mode.walkRadiusKm * 1000,
          color: '#94a3b8',
          weight: 1,
          opacity: 0.25,
          fillOpacity: 0,
          dashArray: '4, 6',
          interactive: false
        }).addTo(this.draftLayer);
      }
    }

    // 4. Render stations
    this.stationLayer.clearLayers();
    for (const st of state.stations) {
      const servingLines = state.lines.filter((l) => l.stationIds.includes(st.id));
      const inDraft = buildDraft?.active && buildDraft.stationIds.includes(st.id);
      const isSelected = selectedStationId === st.id;
      const crowded = st.waitingPax > 65;

      const ringColor = inDraft
        ? '#facc15'
        : servingLines.length > 0
        ? servingLines[0].color
        : '#94a3b8';

      const iconHtml = `
        <div class="station-pin ${inDraft ? 'in-draft' : ''} ${isSelected ? 'selected' : ''} ${servingLines.length > 1 ? 'interchange' : ''}"
             style="--ring-color:${ringColor};">
          <div class="station-dot"></div>
          ${st.waitingPax >= 12 ? `<span class="station-pax ${crowded ? 'crowded' : ''}">${st.waitingPax}</span>` : ''}
        </div>
      `;

      const marker = L.marker([st.lat, st.lng], {
        icon: L.divIcon({
          className: 'station-marker-wrap',
          html: iconHtml,
          iconSize: [34, 34],
          iconAnchor: [17, 17]
        })
      }).addTo(this.stationLayer);

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (this.callbacks.onStationTap) this.callbacks.onStationTap(st);
      });
    }

    // 5. Update animated vehicles
    this.renderVehicles(state);
  }

  renderVehicles(state) {
    const stationMap = new Map(state.stations.map((s) => [s.id, s]));
    const activeVehIds = new Set();

    for (const line of state.lines) {
      const mode = TRANSIT_MODES[line.modeId];
      const pts = line.stationIds.map((id) => stationMap.get(id)).filter(Boolean).map((s) => [s.lat, s.lng]);
      if (pts.length < 2) continue;
      if (line.isLoop && pts.length >= 3) {
        pts.push(pts[0]);
      }

      for (const v of line.vehicles) {
        activeVehIds.add(v.id);
        let t = v.progress;
        if (!line.isLoop) {
          // Out-and-back shuttle: 0..0.5 forward, 0.5..1 backward
          t = t < 0.5 ? t * 2 : (1 - t) * 2;
        }
        const pos = interpolatePolyline(pts, t);

        let marker = this.vehicleMarkers.get(v.id);
        if (!marker) {
          const vIcon = L.divIcon({
            className: 'vehicle-marker-wrap',
            html: `<div class="vehicle-pill" style="background:${line.color};border-color:#0f172a;">${mode.icon}</div>`,
            iconSize: [22, 22],
            iconAnchor: [11, 11]
          });
          marker = L.marker([pos.lat, pos.lng], { icon: vIcon, interactive: false }).addTo(this.vehicleLayer);
          this.vehicleMarkers.set(v.id, marker);
        } else {
          marker.setLatLng([pos.lat, pos.lng]);
        }
      }
    }

    // Remove deleted vehicles
    for (const [id, marker] of this.vehicleMarkers.entries()) {
      if (!activeVehIds.has(id)) {
        this.vehicleLayer.removeLayer(marker);
        this.vehicleMarkers.delete(id);
      }
    }
  }

  panTo(lat, lng) {
    if (this.map) this.map.panTo([lat, lng], { animate: true });
  }

  zoomIn() {
    if (this.map) this.map.zoomIn();
  }

  zoomOut() {
    if (this.map) this.map.zoomOut();
  }
}

export function previewNewSegment(state, lastStationId, targetLatLng, modeId) {
  const lastSt = state.stations.find((s) => s.id === lastStationId);
  if (!lastSt) return null;
  return estimateSegmentCost(state, lastSt, targetLatLng, modeId);
}
