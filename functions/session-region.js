// Explicit opt-in. Never send the IP or precise coordinates to the client.
export function onRequestPost({ request }) {
  const { city, region, country } = request.cf || {};
  const place = [
    ...new Set([city, region, country].filter((x) => typeof x === 'string' && x && x !== 'XX' && x !== 'T1')),
  ]
    .join(', ')
    .slice(0, 120);
  return Response.json({ place: place || null }, { headers: { 'Cache-Control': 'private, no-store' } });
}
