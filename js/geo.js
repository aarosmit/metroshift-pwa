const EARTH_RADIUS_KM = 6371;

export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineKm(a, b) {
  const lat1 = a.lat ?? a[0];
  const lng1 = a.lng ?? a[1];
  const lat2 = b.lat ?? b[0];
  const lng2 = b.lng ?? b[1];
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const sLat1 = Math.sin(dLat / 2);
  const sLng1 = Math.sin(dLng / 2);
  const h =
    sLat1 * sLat1 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sLng1 * sLng1;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function polylineLengthKm(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineKm(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Interpolate a position at normalized t in [0, 1] along a list of points.
 * Returns { lat, lng, bearingDeg }.
 */
export function interpolatePolyline(points, t) {
  if (!points || points.length === 0) return { lat: 0, lng: 0, bearingDeg: 0 };
  if (points.length === 1) {
    return {
      lat: points[0].lat ?? points[0][0],
      lng: points[0].lng ?? points[0][1],
      bearingDeg: 0
    };
  }

  const clamped = Math.max(0, Math.min(1, t));
  const segLengths = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = haversineKm(points[i - 1], points[i]);
    segLengths.push(d);
    total += d;
  }

  if (total <= 1e-6) {
    return {
      lat: points[0].lat ?? points[0][0],
      lng: points[0].lng ?? points[0][1],
      bearingDeg: 0
    };
  }

  let target = clamped * total;
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (target <= len || i === segLengths.length - 1) {
      const frac = len > 1e-9 ? target / len : 0;
      const p0 = points[i];
      const p1 = points[i + 1];
      const lat0 = p0.lat ?? p0[0];
      const lng0 = p0.lng ?? p0[1];
      const lat1 = p1.lat ?? p1[0];
      const lng1 = p1.lng ?? p1[1];
      return {
        lat: lat0 + (lat1 - lat0) * frac,
        lng: lng0 + (lng1 - lng0) * frac,
        bearingDeg: (Math.atan2(lng1 - lng0, lat1 - lat0) * 180) / Math.PI
      };
    }
    target -= len;
  }
  const last = points[points.length - 1];
  return { lat: last.lat ?? last[0], lng: last.lng ?? last[1], bearingDeg: 0 };
}

function orientation(ax, ay, bx, by, cx, cy) {
  const val = (by - ay) * (cx - bx) - (bx - ax) * (cy - by);
  if (Math.abs(val) < 1e-11) return 0;
  return val > 0 ? 1 : 2;
}

function onSegment(ax, ay, bx, by, cx, cy) {
  return (
    bx <= Math.max(ax, cx) + 1e-9 &&
    bx >= Math.min(ax, cx) - 1e-9 &&
    by <= Math.max(ay, cy) + 1e-9 &&
    by >= Math.min(ay, cy) - 1e-9
  );
}

export function segmentsIntersect(a1, a2, b1, b2) {
  const ax1 = a1.lng ?? a1[1], ay1 = a1.lat ?? a1[0];
  const ax2 = a2.lng ?? a2[1], ay2 = a2.lat ?? a2[0];
  const bx1 = b1.lng ?? b1[1], by1 = b1.lat ?? b1[0];
  const bx2 = b2.lng ?? b2[1], by2 = b2.lat ?? b2[0];

  const o1 = orientation(ax1, ay1, ax2, ay2, bx1, by1);
  const o2 = orientation(ax1, ay1, ax2, ay2, bx2, by2);
  const o3 = orientation(bx1, by1, bx2, by2, ax1, ay1);
  const o4 = orientation(bx1, by1, bx2, by2, ax2, ay2);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(ax1, ay1, bx1, by1, ax2, ay2)) return true;
  if (o2 === 0 && onSegment(ax1, ay1, bx2, by2, ax2, ay2)) return true;
  if (o3 === 0 && onSegment(bx1, by1, ax1, ay1, bx2, by2)) return true;
  if (o4 === 0 && onSegment(bx1, by1, ax2, ay2, bx2, by2)) return true;
  return false;
}

/**
 * Count how many city waterways (polylines) a segment [p1, p2] crosses.
 */
export function countWaterCrossings(p1, p2, waterways = []) {
  let crossings = 0;
  for (const w of waterways) {
    const pts = w.points || [];
    for (let i = 1; i < pts.length; i++) {
      if (segmentsIntersect(p1, p2, pts[i - 1], pts[i])) {
        crossings++;
        break; // count once per waterway polyline
      }
    }
  }
  return crossings;
}

/**
 * Distance in km from point P to segment AB (flat-earth local approximation, accurate at city scale).
 */
export function pointToSegmentKm(p, a, b) {
  const latP = p.lat ?? p[0];
  const lngP = p.lng ?? p[1];
  const latA = a.lat ?? a[0];
  const lngA = a.lng ?? a[1];
  const latB = b.lat ?? b[0];
  const lngB = b.lng ?? b[1];

  const cosLat = Math.cos(toRad((latA + latB) * 0.5));
  const dx = (lngB - lngA) * cosLat;
  const dy = latB - latA;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return haversineKm(p, a);

  const t = Math.max(
    0,
    Math.min(1, (((lngP - lngA) * cosLat) * dx + (latP - latA) * dy) / len2)
  );
  const proj = {
    lat: latA + t * (latB - latA),
    lng: lngA + t * (lngB - lngA)
  };
  return haversineKm(p, proj);
}

export function pointToPolylineKm(p, points) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const d = pointToSegmentKm(p, points[i - 1], points[i]);
    if (d < best) best = d;
  }
  return best;
}
