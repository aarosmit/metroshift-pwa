const STORAGE_KEY = 'metroshift_save_v1';

function getStore() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch (_) {}
  return null;
}

export function loadProgress() {
  const store = getStore();
  if (!store) return { starsByCity: {}, citySaves: {}, unlockedLevel: 1, soundEnabled: true, mapTheme: 'dark' };
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return { starsByCity: {}, citySaves: {}, unlockedLevel: 1, soundEnabled: true, mapTheme: 'dark' };
    const parsed = JSON.parse(raw);
    return {
      starsByCity: parsed.starsByCity || {},
      citySaves: parsed.citySaves || {},
      unlockedLevel: parsed.unlockedLevel || 1,
      soundEnabled: parsed.soundEnabled !== false,
      mapTheme: parsed.mapTheme || 'dark'
    };
  } catch (_) {
    return { starsByCity: {}, citySaves: {}, unlockedLevel: 1, soundEnabled: true, mapTheme: 'dark' };
  }
}

export function saveProgress(progress) {
  const store = getStore();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (_) {}
}

export function serializeGameState(state) {
  return {
    cash: Math.round(state.cash),
    sandbox: state.sandbox,
    day: state.day,
    timeOfDayMin: state.timeOfDayMin,
    stations: state.stations.map((s) => ({
      id: s.id,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      waitingPax: s.waitingPax || 0,
      boardingsPerHr: s.boardingsPerHr || 0
    })),
    lines: state.lines.map((l) => ({
      id: l.id,
      name: l.name,
      modeId: l.modeId,
      color: l.color,
      stationIds: [...l.stationIds],
      isLoop: l.isLoop,
      vehicles: l.vehicles.map((v) => ({ id: v.id, progress: v.progress, paxLoad: v.paxLoad || 0 })),
      stats: { ...l.stats }
    })),
    builtTrackKeys: [...state.builtTrackKeys],
    nextStationSeq: state.nextStationSeq,
    nextLineSeq: state.nextLineSeq,
    levelWon: state.levelWon,
    starsEarned: state.starsEarned
  };
}
