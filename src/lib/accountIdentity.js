export const defaultResetPassword = 'eng12345';

export function usernameEmail(username) {
  const normalized = username.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(normalized)
    ? `${normalized}@login.eng-hub-dws.pages.dev`
    : null;
}
