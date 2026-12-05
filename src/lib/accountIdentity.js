export const defaultResetPassword = 'eng12345';
export const studentAuthEmail = 'ordinary-users@login.eng-hub-dws.pages.dev';

export function usernameEmail(username) {
  const normalized = username.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(normalized) && normalized !== 'ordinary-users'
    ? `${normalized}@login.eng-hub-dws.pages.dev`
    : null;
}
