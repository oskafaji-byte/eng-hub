export const defaultResetPassword = 'eng12345';

export function normalizeLogin(username) {
  return username.trim().toLowerCase().replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15));
}

export function usernameEmail(username) {
  const normalized = normalizeLogin(username);
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(normalized)
    ? `${normalized}@login.eng-hub-dws.pages.dev`
    : null;
}
