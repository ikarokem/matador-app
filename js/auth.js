/**
 * Manajemen Sesi & Helper RBAC Frontend Matador
 * Catatan: Pemeriksaan peran di sini hanya untuk UX UI.
 * Validasi hak akses mutlak tetap dijalankan di sisi server GAS.
 */
window.MatadorAuth = (() => {
  const PREFIX = 'matador:v1:';

  function saveSession(bootstrapData) {
    if (bootstrapData.token) {
      localStorage.setItem(PREFIX + 'token', bootstrapData.token);
    }
    if (bootstrapData.exp) {
      localStorage.setItem(PREFIX + 'exp', String(bootstrapData.exp));
    }
    localStorage.setItem(PREFIX + 'user', JSON.stringify(bootstrapData.user || {}));
    localStorage.setItem(PREFIX + 'access', JSON.stringify(bootstrapData.accessMap || {}));
    localStorage.setItem(PREFIX + 'isSupervisor', bootstrapData.isSupervisor ? '1' : '0');
    localStorage.setItem(PREFIX + 'apps', JSON.stringify(bootstrapData.apps || []));
    localStorage.setItem(PREFIX + 'settings', JSON.stringify(bootstrapData.publicSettings || {}));
    if (bootstrapData.summary) {
      window.MatadorAPI.Store.set('portal_summary', bootstrapData.summary);
    }
  }

  function clearSession() {
    window.MatadorAPI.Store.clearUserCache();
    ['token', 'exp', 'user', 'access', 'isSupervisor', 'apps', 'settings'].forEach((k) => {
      localStorage.removeItem(PREFIX + k);
    });
  }

  function isLoggedIn() {
    const token = localStorage.getItem(PREFIX + 'token');
    const exp = Number(localStorage.getItem(PREFIX + 'exp') || 0);
    if (!token) return false;
    if (exp && exp < Date.now()) {
      clearSession();
      return false;
    }
    return true;
  }

  function getUser() {
    try { return JSON.parse(localStorage.getItem(PREFIX + 'user') || 'null'); } catch (e) { return null; }
  }

  function getAccessMap() {
    try { return JSON.parse(localStorage.getItem(PREFIX + 'access') || '{}'); } catch (e) { return {}; }
  }

  function getApps() {
    try { return JSON.parse(localStorage.getItem(PREFIX + 'apps') || '[]'); } catch (e) { return []; }
  }

  function getPublicSettings() {
    try { return JSON.parse(localStorage.getItem(PREFIX + 'settings') || '{}'); } catch (e) { return {}; }
  }

  function isSupervisor() {
    return localStorage.getItem(PREFIX + 'isSupervisor') === '1';
  }

  function getAppRole(appCode) {
    if (isSupervisor()) return 'Supervisor';
    const map = getAccessMap();
    return map[appCode] || '';
  }

  return {
    saveSession,
    clearSession,
    isLoggedIn,
    getUser,
    getAccessMap,
    getApps,
    getPublicSettings,
    isSupervisor,
    getAppRole
  };
})();
