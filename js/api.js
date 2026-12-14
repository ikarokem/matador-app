/**
 * Klien HTTP & Cache SWR untuk Google Apps Script REST API
 * - POST wajib Content-Type: text/plain;charset=utf-8 (hindari CORS preflight).
 * - Timeout via AbortController (25 detik read, 90 detik write).
 * - Retry otomatis untuk operasi baca & idempotency reqId untuk operasi tulis.
 */
window.MatadorAPI = (() => {
  const CACHE_PREFIX = 'matador:v1:';
  const FRESH_TTL_MS = 60 * 1000;

  function genReqId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
  }

  function getSessionToken() {
    try {
      return localStorage.getItem(CACHE_PREFIX + 'token') || '';
    } catch (e) {
      return '';
    }
  }

  function getUserIdScope() {
    try {
      const u = JSON.parse(localStorage.getItem(CACHE_PREFIX + 'user') || '{}');
      return u.id || 'anon';
    } catch (e) {
      return 'anon';
    }
  }

  const Store = {
    get(key) {
      try {
        const raw = localStorage.getItem(`${CACHE_PREFIX}u:${getUserIdScope()}:${key}`);
        if (!raw) return null;
        return JSON.parse(raw);
      } catch (e) {
        return null;
      }
    },
    set(key, data) {
      try {
        localStorage.setItem(
          `${CACHE_PREFIX}u:${getUserIdScope()}:${key}`,
          JSON.stringify({ ts: Date.now(), data })
        );
      } catch (e) {}
    },
    isFresh(entry, ttlMs = FRESH_TTL_MS) {
      return entry && entry.ts && (Date.now() - entry.ts < ttlMs);
    },
    clearUserCache() {
      const prefix = `${CACHE_PREFIX}u:${getUserIdScope()}:`;
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith(prefix)) localStorage.removeItem(k);
      });
    }
  };

  async function postRaw(url, bodyObj, { isWrite = false, timeoutMs } = {}) {
    const timeout = timeoutMs || (isWrite ? 90000 : 25000);
    const maxAttempts = isWrite ? 1 : 2;
    let lastError;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      const t0 = performance.now();

      try {
        const res = await fetch(url, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(bodyObj),
          signal: controller.signal
        });
        clearTimeout(timer);

        const json = await res.json();
        const totalMs = Math.round(performance.now() - t0);
        if (json && typeof json.ms === 'number') {
          window.MatadorPerf = { total: totalMs, server: json.ms, net: Math.max(0, totalMs - json.ms) };
        }

        if (json && json.code === 'UNAUTHORIZED') {
          window.dispatchEvent(new CustomEvent('matador:unauthorized', { detail: json }));
        }
        return json;
      } catch (err) {
        clearTimeout(timer);
        lastError = err;
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 600 * attempt));
        }
      }
    }

    throw new Error(
      lastError && lastError.name === 'AbortError'
        ? 'Koneksi habis waktu. Periksa jaringan seluler Anda.'
        : (lastError ? lastError.message : 'Gagal terhubung ke server GAS.')
    );
  }

  async function callEndpoint_(key, label, action, data = {}, options = {}) {
    const ep = window.MatadorConfig.getEndpoints();
    const url = ep[key];
    if (!url || url.includes('GANTI_DENGAN_ID')) {
      throw new Error(`URL ${label} belum dikonfigurasi.`);
    }
    const payload = {
      action,
      token: options.skipToken ? '' : getSessionToken(),
      reqId: options.isWrite ? (options.reqId || genReqId()) : undefined,
      data
    };
    return postRaw(url, payload, options);
  }

  return {
    Store,
    genReqId,
    callCore: (a, d, o) => callEndpoint_('CORE_API_URL', 'Matador Core', a, d, o),
    callKaryawan: (a, d, o) => callEndpoint_('KARYAWAN_API_URL', 'Data Karyawan', a, d, o),
    callCuti: (a, d, o) => callEndpoint_('CUTI_API_URL', 'Ijin/Cuti', a, d, o),
    callShift: (a, d, o) => callEndpoint_('SHIFT_API_URL', 'Jadwal Shift', a, d, o),
    callAbsensi: (a, d, o) => callEndpoint_('ABSENSI_API_URL', 'Absensi Backup', a, d, o),
    callStok: (appCode, a, d, o) => callEndpoint_(
      appCode === 'stok-beverage' ? 'STOK_BEVERAGE_API_URL' : 'STOK_CONSUMABLE_API_URL',
      appCode === 'stok-beverage' ? 'Stok Beverage' : 'Stok Consumable',
      a, d, o
    ),
    callPettyCash: (a, d, o) => callEndpoint_('PETTY_CASH_API_URL', 'Petty Cash', a, d, o),
    callProject: (a, d, o) => callEndpoint_('PROJECT_API_URL', 'Monitoring Project', a, d, o)
  };
})();
