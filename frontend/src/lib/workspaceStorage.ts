const dev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
export const workspaceRoles = ['NGO', 'VOLUNTEER', 'ADMIN', 'HOSPITAL', 'REVIEWER', 'CSR'] as const;
export const workspaceEnabled = dev && typeof window !== 'undefined';
const requested = workspaceEnabled ? new URLSearchParams(window.location.search).get('workspaceRole') : null;
if (requested && workspaceRoles.some(role => role === requested)) {
  window.sessionStorage.setItem('suraksha_workspace_role', requested);
}
export const workspaceRole = workspaceEnabled ? window.sessionStorage.getItem('suraksha_workspace_role') : null;

// Ordinary browsing retains persistent storage; development role tabs are isolated.
export const localStorage: Storage = new Proxy({} as Storage, {
  get(_target, property) {
    const storage = workspaceRole ? globalThis.sessionStorage : globalThis.localStorage;
    const value = Reflect.get(storage, property, storage);
    return typeof value === 'function' ? value.bind(storage) : value;
  },
});
