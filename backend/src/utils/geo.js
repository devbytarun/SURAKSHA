export const KNOWN_CITY_COORDS = {
  kullu: { lat: 31.9579, lng: 77.1095 },
  bhuntar: { lat: 31.8842, lng: 77.1511 },
  mandi: { lat: 31.7087, lng: 76.9318 },
  nerchowk: { lat: 31.664, lng: 76.915 },
  shimla: { lat: 31.1048, lng: 77.1734 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  jorhat: { lat: 26.7509, lng: 94.2037 },
  delhi: { lat: 28.6139, lng: 77.209 },
};

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(6371 * c * 100) / 100;
}

export function evaluateGeofence(
  volunteerLat,
  volunteerLng,
  accuracyMeters,
  siteLat,
  siteLng,
  serviceRadiusKm = 50
) {
  if (volunteerLat == null || volunteerLng == null || siteLat == null || siteLng == null) {
    return { distanceKm: null, fenceStatus: 'UNVERIFIED_GPS' };
  }

  const distanceKm = haversineKm(
    Number(volunteerLat),
    Number(volunteerLng),
    Number(siteLat),
    Number(siteLng)
  );
  const accuracyKm = (accuracyMeters != null ? Number(accuracyMeters) : 50) / 1000;

  if (distanceKm + accuracyKm <= serviceRadiusKm) {
    return { distanceKm, fenceStatus: 'INSIDE_FENCE' };
  }
  if (distanceKm - accuracyKm > serviceRadiusKm) {
    return { distanceKm, fenceStatus: 'OUTSIDE_FENCE' };
  }
  return { distanceKm, fenceStatus: 'BORDERLINE_REVIEW' };
}
