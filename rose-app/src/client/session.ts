const key = 'rose:session';
let local = '';
export function saveSession(value: string) {
  local = value;
  try { window.localStorage.setItem(key, value); } catch { /* private browsing */ }
}
export function sessionHeaders() {
  let value = local;
  try { value = window.localStorage.getItem(key) ?? local; } catch { /* private browsing */ }
  return { 'X-Rose-Session': value };
}
