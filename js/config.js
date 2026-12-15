/**
 * Konfigurasi Publik Frontend Matador
 * ATURAN KEAMANAN: Jangan pernah menyimpan token, PIN, atau secret di file ini.
 * Hanya URL Web App GAS (/exec) yang boleh berada di sini.
 */
window.MATADOR_DEFAULT_CONFIG = {
  CORE_API_URL: 'https://script.google.com/macros/s/AKfycbzISnJkFLlEj9bZH5k-3arXhgRpPsyRNwiJsMmX-itH4ZkYLox7-l483JkM2HTyG931XA/exec',
  KARYAWAN_API_URL: 'https://script.google.com/macros/s/AKfycbwmOypKzYko3T77ip6UTUPgRojTYdHweq5RMu2tVahWOafU2qT27UAsqNVZmp-a1hEjEQ/exec',
  CUTI_API_URL: 'https://script.google.com/macros/s/AKfycbxlEqd-TVGmkGaf5GwhwGoQioCK8Q30ot_EoVXGlro3MAdi-eKAb_kJPi_SNuFwBkRjjQ/exec',
  SHIFT_API_URL: 'https://script.google.com/macros/s/AKfycbz5hfIwnFuImVGNq_b0_C_VWKA6jd6Kh9AstwqtGGc_qiaopZOhRRHD304r1eezSH3h/exec',
  ABSENSI_API_URL: 'https://script.google.com/macros/s/AKfycby_ircAH-G6g2aphCO6uuxo3plj1kpdAAZ8butf0YLdZGGZpuioKbQ3Xe2Ax-NlgIFn/exec',
  STOK_BEVERAGE_API_URL: 'https://script.google.com/macros/s/AKfycbx-Y-6GH39HxgMh7WKPFc0IYmqfQbLW8qSPiGdO6eoUUwOW3-O00vVZIGvceoAtfU-5/exec',
  STOK_CONSUMABLE_API_URL: 'https://script.google.com/macros/s/AKfycbwnqG79yrXmfQVg7M1Tx3K0EIc2Q8OheQrVX_dm8kDDtARyCaLkqC-RkDq2DUzkblgr/exec',
  PETTY_CASH_API_URL: 'https://script.google.com/macros/s/AKfycbyXV--VzMr5A1Bej4SXbMxoWNvEShT_P9GMbTo1ZftKKeZL3Pb8Kvjirjz3lNzizRKu/exec',
  PROJECT_API_URL: 'https://script.google.com/macros/s/AKfycbygiYbsIa0zuNk8-ED48OtHVnQh4YM2Wz3A8YYx_LoOq5HQjltxL61cLO6NA5TFqwK9/exec',
  APP_VERSION: '2.0.0-lengkap'
};

window.MatadorConfig = {
  STORAGE_KEY: 'matador:v1:endpoints',

  getEndpoints() {
    const def = window.MATADOR_DEFAULT_CONFIG;
    const pick = (savedVal, defVal) => {
      const s = String(savedVal || '').trim();
      if (!s || s.includes('GANTI_DENGAN_ID')) return defVal.trim();
      return s;
    };
    try {
      const saved = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '{}');
      return {
        CORE_API_URL: pick(saved.CORE_API_URL, def.CORE_API_URL),
        KARYAWAN_API_URL: pick(saved.KARYAWAN_API_URL, def.KARYAWAN_API_URL),
        CUTI_API_URL: pick(saved.CUTI_API_URL, def.CUTI_API_URL),
        SHIFT_API_URL: pick(saved.SHIFT_API_URL, def.SHIFT_API_URL),
        ABSENSI_API_URL: pick(saved.ABSENSI_API_URL, def.ABSENSI_API_URL),
        STOK_BEVERAGE_API_URL: pick(saved.STOK_BEVERAGE_API_URL, def.STOK_BEVERAGE_API_URL),
        STOK_CONSUMABLE_API_URL: pick(saved.STOK_CONSUMABLE_API_URL, def.STOK_CONSUMABLE_API_URL),
        PETTY_CASH_API_URL: pick(saved.PETTY_CASH_API_URL, def.PETTY_CASH_API_URL),
        PROJECT_API_URL: pick(saved.PROJECT_API_URL, def.PROJECT_API_URL)
      };
    } catch (e) {
      return { ...def };
    }
  },

  saveEndpoints(obj) {
    const clean = {};
    Object.keys(obj || {}).forEach((k) => { clean[k] = String(obj[k] || '').trim(); });
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(clean));
  },

  APP_ENDPOINT_MAP: {
    'data-karyawan': 'KARYAWAN_API_URL',
    'ijin-cuti': 'CUTI_API_URL',
    'jadwal-shift': 'SHIFT_API_URL',
    'absensi-backup': 'ABSENSI_API_URL',
    'stok-beverage': 'STOK_BEVERAGE_API_URL',
    'stok-consumable': 'STOK_CONSUMABLE_API_URL',
    'petty-cash': 'PETTY_CASH_API_URL',
    'monitoring-project': 'PROJECT_API_URL'
  },

  isAppConfigured(appCode) {
    const key = this.APP_ENDPOINT_MAP[appCode];
    if (!key) return false;
    const ep = this.getEndpoints();
    const val = ep[key] || '';
    return Boolean(val && !val.includes('GANTI_DENGAN_ID'));
  },

  isConfigured() {
    const ep = this.getEndpoints();
    return Boolean(
      ep.CORE_API_URL && !ep.CORE_API_URL.includes('GANTI_DENGAN_ID') &&
      ep.KARYAWAN_API_URL && !ep.KARYAWAN_API_URL.includes('GANTI_DENGAN_ID')
    );
  }
};
