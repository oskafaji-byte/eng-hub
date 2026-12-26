// Pages API calls use explicit credentials. Reject cross-site browser writes before body parsing.
export function permittedSource(request) {
  if (['GET','HEAD'].includes(request.method)) return true;
  const site = request.headers.get('Sec-Fetch-Site');
  const origin = request.headers.get('Origin');
  if (site && site !== 'same-origin') return false;
  if (origin !== null) return origin === new URL(request.url).origin;
  return !!(request.headers.get('Authorization') || request.headers.get('X-EngHub-Session') || request.headers.get('apikey'));
}

// Only for requests constructed with server-configured Supabase endpoints.
export function serviceFetch(input, options) {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid service URL');
  // Older Workers compatibility dates reject redirect: 'error' before sending the request.
  return fetch(input, { ...options, redirect: 'manual' }).then(response => {
    if (response.type === 'opaqueredirect' || [301,302,303,307,308].includes(response.status)) {
      throw new Error('Service redirect refused');
    }
    return response;
  });
}
