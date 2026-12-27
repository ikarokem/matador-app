/**
 * MATADOR SPA — Tahap 1 (Core, Portal, Login, Data Karyawan, Hak Akses, Log, Pengaturan)
 */
(() => {
  const { callCore, callKaryawan, callCuti, callShift, callAbsensi, callStok, callPettyCash, callProject, Store } = window.MatadorAPI;
  const Auth = window.MatadorAuth;
  const Export = window.MatadorExport;

  const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  const state = {
    route: '#/portal',
    karyawanList: [],
    leaders: [],
    karyawanRole: '',
    searchQuery: '',
    filterJabatan: '',
    filterStatus: '',
    karShowAll: false,
    accessData: null,
    accSearch: '',
    accFilterJabatan: '',
    accFilterApp: '',
    accShowAll: false,
    showPortalLogs: false,
    logs: [],
    logFilterApp: '',
    settings: null,
    summary: null,
    installPrompt: null,
    theme: localStorage.getItem('matador:v1:theme') || 'light'
  };

  // ==========================================================================
  // UTILITAS UI & KEAMANAN DOM
  // ==========================================================================
  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTanggalId(val) {
    if (!val) return '-';
    const s = String(val).trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const idx = parseInt(m[2], 10) - 1;
      return `${m[3]} ${MONTHS_ID[idx] || m[2]} ${m[1]}`;
    }
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      const dd = String(parsed.getDate()).padStart(2, '0');
      const mm = MONTHS_ID[parsed.getMonth()] || '';
      return `${dd} ${mm} ${parsed.getFullYear()}`;
    }
    return esc(s);
  }

  function formatWaktuWib(str) {
    return formatTanggalId(str);
  }

  function toast(message, type = 'info') {
    const root = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3600);
  }

  function openModal(title, bodyHtml, isLarge = false) {
    const root = document.getElementById('modalRoot');
    root.innerHTML = `
      <div class="modal-backdrop" id="modalBackdrop">
        <div class="modal-box ${isLarge ? 'modal-lg' : ''}" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(title)}</h3>
            <button type="button" class="btn btn-secondary btn-icon" id="modalCloseBtn" aria-label="Tutup">✕</button>
          </div>
          <div id="modalBody">${bodyHtml}</div>
        </div>
      </div>
    `;
    document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });
  }

  function closeModal() {
    document.getElementById('modalRoot').innerHTML = '';
  }

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem('matador:v1:theme', state.theme);
  }

  function iconSvg(name) {
    const map = {
      home: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>',
      users: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
      shield: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
      list: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
      settings: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
      user: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
      calendar: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
      clock: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
      'map-pin': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
      cup: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/></svg>',
      box: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>',
      wallet: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M16 12h4"/></svg>',
      chart: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/></svg>'
    };
    return map[name] || map.box;
  }

  // ==========================================================================
  // NAVIGASI & ROUTER
  // ==========================================================================
  function getNavItems() {
    const cfg = window.MatadorConfig;
    const items = [
      { hash: '#/portal', label: 'Home', icon: 'home', show: true },
      { hash: '#/cuti', label: 'Ijin/Cuti', icon: 'calendar', show: Boolean(Auth.getAppRole('ijin-cuti')) && cfg.isAppConfigured('ijin-cuti') },
      { hash: '#/absensi', label: 'Absensi', icon: 'map-pin', show: Boolean(Auth.getAppRole('absensi-backup')) && cfg.isAppConfigured('absensi-backup') },
      { hash: '#/shift', label: 'Shift', icon: 'clock', show: Boolean(Auth.getAppRole('jadwal-shift')) && cfg.isAppConfigured('jadwal-shift') },
      { hash: '#/karyawan', label: 'Karyawan', icon: 'users', show: Boolean(Auth.getAppRole('data-karyawan')) && cfg.isAppConfigured('data-karyawan') },
      { hash: '#/hak-akses', label: 'Hak Akses', icon: 'shield', show: Auth.isSupervisor() },
      { hash: '#/log', label: 'Log', icon: 'list', show: Auth.isSupervisor() },
      { hash: '#/pengaturan', label: 'Pengaturan', icon: 'settings', show: Auth.isSupervisor() },
      { hash: '#/profil', label: 'Profil', icon: 'user', show: true }
    ];
    return items.filter((i) => i.show);
  }

  function navigate(hash) {
    if (window.location.hash === hash) {
      renderApp();
    } else {
      window.location.hash = hash;
    }
  }

  function isStandaloneMode() {
    return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function getCompanyName() {
    const pub = Auth.getPublicSettings() || {};
    return pub.namaPerusahaan || localStorage.getItem('matador:v1:companyName') || 'Matador Operasional';
  }

  function cacheCompanyName(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    try {
      localStorage.setItem('matador:v1:companyName', clean);
      const cur = Auth.getPublicSettings() || {};
      cur.namaPerusahaan = clean;
      localStorage.setItem('matador:v1:settings', JSON.stringify(cur));
    } catch (e) {}
  }

  function renderShell(contentHtml) {
    const user = Auth.getUser() || {};
    const navItems = getNavItems();
    const pubSettings = Auth.getPublicSettings();
    const companyName = getCompanyName();
    const currentHash = state.route;

    const sidebarNavHtml = navItems
      .map(
        (n) => `
        <button type="button" class="sidebar-item ${currentHash === n.hash ? 'active' : ''}" data-nav="${n.hash}">
          ${iconSvg(n.icon)}
          <span>${esc(n.label)}</span>
        </button>`
      )
      .join('');

    const profilItem = navItems.find((n) => n.hash === '#/profil');
    const baseBottom = navItems
      .filter((n) => n.hash !== '#/profil')
      .slice(0, 5)
      .map((n) => {
        if (Auth.isSupervisor() && n.hash === '#/karyawan' && window.MatadorConfig.isAppConfigured('petty-cash')) {
          return { hash: '#/petty-cash', label: 'Petty Cash', icon: 'wallet', show: true };
        }
        return n;
      });
    const bottomNavItems = profilItem ? [...baseBottom, profilItem] : baseBottom;

    const bottomNavHtml = bottomNavItems
      .map(
        (n) => `
        <button type="button" class="bottom-nav-item ${currentHash === n.hash ? 'active' : ''}" data-nav="${n.hash}">
          ${iconSvg(n.icon)}
          <span>${esc(n.label)}</span>
        </button>`
      )
      .join('');

    document.getElementById('appRoot').innerHTML = `
      <div class="app-shell with-nav">
        <aside class="sidebar">
          <div>
            <div class="topbar-brand">
              <div class="brand-badge">M</div>
              <div>
                <div class="brand-title" style="font-size:1.08rem;">Matador</div>
                <div style="font-size:0.78rem; font-weight:700; color:#93C5FD;">${esc(companyName)}</div>
              </div>
            </div>
            <nav class="sidebar-nav">${sidebarNavHtml}</nav>
          </div>
          <div style="border-top:1px solid rgba(255,255,255,0.14); padding-top:14px;">
            <div style="font-size:0.84rem; font-weight:700;">${esc(user.nama)}</div>
            <div style="font-size:0.75rem; opacity:0.75;" class="tabular">ID ${esc(user.id)} · ${esc(user.jabatan)}</div>
            <div style="display:flex; gap:8px; margin-top:10px;">
              <button type="button" class="btn btn-secondary btn-sm" id="btnToggleThemeSide" style="flex:1;">
                ${state.theme === 'dark' ? '☀️ Terang' : '🌙 Gelap'}
              </button>
              <button type="button" class="btn btn-danger btn-sm" id="btnLogoutSide">Keluar</button>
            </div>
          </div>
        </aside>

        <div style="flex:1; display:flex; flex-direction:column; min-width:0;">
          <header class="topbar mobile-only">
            <div class="topbar-brand">
              <div class="brand-badge">M</div>
              <div style="min-width:0;">
                <div class="brand-title" style="font-size:1.02rem; line-height:1.15;">Matador</div>
                <div style="font-size:0.76rem; font-weight:700; color:#93C5FD; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(companyName)}</div>
                <div style="font-size:0.7rem; opacity:0.8; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(user.nama)} (${esc(user.id)})</div>
              </div>
            </div>
            <div class="topbar-actions">
              <button type="button" class="btn btn-ghost btn-icon" id="btnInstallTop" style="display:${!isStandaloneMode() ? 'inline-flex' : 'none'};" title="Pasang Aplikasi di HP">📲</button>
              <button type="button" class="btn btn-ghost btn-icon" id="btnToggleThemeTop" title="Ubah Tema">
                ${state.theme === 'dark' ? '☀️' : '🌙'}
              </button>
              ${Auth.isSupervisor() ? `<button type="button" class="btn btn-ghost btn-icon" id="btnSettingsTop" title="Pengaturan">${iconSvg('settings')}</button>` : ''}
            </div>
          </header>

          <main class="main-content">${contentHtml}</main>
        </div>

        <nav class="bottom-nav">${bottomNavHtml}</nav>
      </div>
    `;

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.getAttribute('data-nav')));
    });

    const toggleTheme = () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      renderApp();
    };
    document.getElementById('btnToggleThemeSide')?.addEventListener('click', toggleTheme);
    document.getElementById('btnToggleThemeTop')?.addEventListener('click', toggleTheme);
    document.getElementById('btnSettingsTop')?.addEventListener('click', () => navigate('#/pengaturan'));
    document.getElementById('btnLogoutSide')?.addEventListener('click', handleLogout);
    document.getElementById('btnInstallTop')?.addEventListener('click', triggerPwaInstall);
  }

  // ==========================================================================
  // HALAMAN LOGIN
  // ==========================================================================
  function renderLogin() {
    const configured = window.MatadorConfig.isConfigured();
    document.getElementById('appRoot').innerHTML = `
      <div class="login-wrap">
        <div class="login-card">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:18px;">
            <div style="display:flex; align-items:center; gap:12px;">
              <div class="brand-badge" style="width:44px; height:44px; font-size:1.25rem;">M</div>
              <div>
                <h1 style="font-size:1.35rem;">Matador</h1>
                <div id="loginCompanyName" style="font-size:0.84rem; font-weight:700; color:var(--blue-primary);">${esc(getCompanyName())}</div>
                <div style="font-size:0.8rem; color:var(--text-muted);">Masuk dengan ID Karyawan 8 digit</div>
              </div>
            </div>
            <button type="button" class="btn btn-secondary btn-icon" id="btnLoginTheme" title="Mode Gelap/Terang">
              ${state.theme === 'dark' ? '☀️' : '🌙'}
            </button>
          </div>

          ${!configured ? `
            <div class="alert alert-warning">
              <strong>Server GAS belum terhubung.</strong> Klik tombol <em>Atur URL Server</em> di bawah untuk memasukkan URL deploy <code>Matador Core</code> dan <code>Data Karyawan</code>.
            </div>
          ` : ''}

          <form id="loginForm">
            <div class="form-group">
              <label class="form-label" for="loginId">ID Karyawan (8 digit)</label>
              <input type="text" id="loginId" class="form-control tabular" inputmode="numeric" maxlength="8" placeholder="Contoh: 00000001" required autocomplete="username">
            </div>
            <div class="form-group">
              <label class="form-label" for="loginPin">PIN (6 digit)</label>
              <div style="display:flex; gap:8px;">
                <input type="password" id="loginPin" class="form-control tabular" inputmode="numeric" maxlength="6" placeholder="••••••" required autocomplete="current-password">
                <button type="button" class="btn btn-secondary btn-icon" id="togglePinBtn" title="Lihat PIN">👁️</button>
              </div>
            </div>
            <button type="submit" class="btn btn-primary" id="btnLoginSubmit" style="width:100%; margin-top:4px;">
              Masuk ke Portal
            </button>
          </form>

          ${!isStandaloneMode() ? `
            <div style="margin-top:16px; padding-top:14px; border-top:1px solid var(--border-color); display:flex; justify-content:center;">
              <button type="button" class="btn btn-secondary btn-sm" id="btnInstallLogin" style="width:100%;">📲 Pasang di HP</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    document.getElementById('btnLoginTheme').addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      renderLogin();
    });

    document.getElementById('togglePinBtn').addEventListener('click', () => {
      const inp = document.getElementById('loginPin');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('btnInstallLogin')?.addEventListener('click', triggerPwaInstall);

    if (configured && !state.publicConfigFetched) {
      state.publicConfigFetched = true;
      const coreUrl = window.MatadorConfig.getEndpoints().CORE_API_URL;
      if (coreUrl && !coreUrl.includes('GANTI_DENGAN_ID')) {
        fetch(`${coreUrl}${coreUrl.includes('?') ? '&' : '?'}action=publicConfig`)
          .then((r) => r.json())
          .then((j) => {
            const nm = j && j.success && j.data && j.data.namaPerusahaan;
            if (nm) {
              cacheCompanyName(nm);
              const el = document.getElementById('loginCompanyName');
              if (el) el.textContent = nm;
            }
          })
          .catch(() => {});
      }
    }

    document.getElementById('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('loginId').value.trim();
      const pin = document.getElementById('loginPin').value.trim();
      if (!/^\d{8}$/.test(id)) {
        toast('ID Karyawan harus tepat 8 digit angka.', 'warning');
        return;
      }
      if (!/^\d{6}$/.test(pin)) {
        toast('PIN harus 6 digit angka.', 'warning');
        return;
      }

      const btn = document.getElementById('btnLoginSubmit');
      btn.disabled = true;
      btn.textContent = 'Memeriksa sesi...';

      try {
        const res = await callCore('login', { id, pin }, { skipToken: true });
        if (!res.success) {
          toast(res.message || 'Login gagal.', 'danger');
          return;
        }
        state.karyawanList = [];
        state.leaders = [];
        state.karyawanRole = '';
        state.accessData = null;
        state.logs = [];
        state.settings = null;
        Auth.saveSession(res.data);
        if (res.data.publicSettings && res.data.publicSettings.namaPerusahaan) {
          cacheCompanyName(res.data.publicSettings.namaPerusahaan);
        }
        state.summary = res.data.summary;
        toast('Selamat datang, ' + res.data.user.nama + '!', 'success');
        navigate('#/portal');
      } catch (err) {
        toast(err.message, 'danger');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Masuk ke Portal';
      }
    });
  }

  function showEndpointConfigModal() {
    const ep = window.MatadorConfig.getEndpoints();
    const fields = [
      { id: 'CORE_API_URL', label: 'Matador Core (/exec)', placeholder: 'Wajib' },
      { id: 'KARYAWAN_API_URL', label: 'Data Karyawan (/exec)', placeholder: 'Wajib' },
      { id: 'CUTI_API_URL', label: 'Ijin / Cuti (/exec)', placeholder: 'Tahap 2' },
      { id: 'ABSENSI_API_URL', label: 'Absensi Backup (/exec)', placeholder: 'Tahap 3' },
      { id: 'STOK_BEVERAGE_API_URL', label: 'Stok Beverage (/exec)', placeholder: 'Tahap 4' },
      { id: 'STOK_CONSUMABLE_API_URL', label: 'Stok Consumable (/exec)', placeholder: 'Tahap 4' },
      { id: 'PETTY_CASH_API_URL', label: 'Petty Cash (/exec)', placeholder: 'Tahap 4' },
      { id: 'SHIFT_API_URL', label: 'Jadwal Shift (/exec) — Opsional / Menyusul', placeholder: 'Kosongkan jika menyusul' },
      { id: 'PROJECT_API_URL', label: 'Monitoring Project (/exec) — Opsional / Menyusul', placeholder: 'Kosongkan jika menyusul' }
    ];
    openModal(
      'Pengaturan URL Server GAS',
      `
      <div class="alert alert-info">
        Masukkan URL hasil <strong>Deploy Web App (/exec)</strong>. Modul yang belum dibuat boleh dikosongkan atau dibiarkan untuk menyusul.
      </div>
      <form id="endpointForm">
        ${fields.map((f) => {
          const val = (ep[f.id] || '').includes('GANTI_DENGAN_ID') ? '' : (ep[f.id] || '');
          return `
            <div class="form-group">
              <label class="form-label" for="ep_${f.id}">${esc(f.label)}</label>
              <input type="url" id="ep_${f.id}" class="form-control" value="${esc(val)}" placeholder="https://script.google.com/macros/s/.../exec (${esc(f.placeholder)})">
            </div>
          `;
        }).join('')}
        <button type="submit" class="btn btn-primary" style="width:100%;">Simpan URL Server</button>
      </form>
      `
    );

    document.getElementById('endpointForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const updated = {};
      fields.forEach((f) => { updated[f.id] = document.getElementById(`ep_${f.id}`).value; });
      window.MatadorConfig.saveEndpoints(updated);
      closeModal();
      toast('URL server berhasil disimpan.', 'success');
      if (Auth.isLoggedIn()) renderApp();
      else renderLogin();
    });
  }

  // ==========================================================================
  // HALAMAN PORTAL & DASHBOARD RINGKASAN
  // ==========================================================================
  function svgPieChart(slices, options = {}) {
    const size = 180;
    const cx = 90;
    const cy = 90;
    const r = 74;
    const total = slices.reduce((acc, x) => acc + (x.count || 0), 0);
    if (total <= 0) {
      return `<div style="text-align:center; padding:32px 10px; color:var(--text-muted); font-size:0.85rem;">Belum ada data</div>`;
    }

    const nonZero = slices.filter((x) => (x.count || 0) > 0);
    let paths = '';
    if (nonZero.length === 1) {
      const it = nonZero[0];
      paths = `
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="${it.color}" stroke="#ffffff" stroke-width="1.5">
          <title>${esc(it.label)}: ${esc(it.count)} (${esc(it.pct)}%)</title>
        </circle>
        ${options.labelMode === 'valueAndPct'
          ? `<text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="#ffffff" font-size="13" font-weight="800">${esc(it.count)};</text>
             <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="#ffffff" font-size="13" font-weight="800">${esc(it.pct)}%</text>`
          : `<text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="#ffffff" font-size="14" font-weight="800">${esc(it.count)}</text>`
        }
      `;
    } else {
      let startAngle = -Math.PI / 2;
      nonZero.forEach((it) => {
        const frac = it.count / total;
        const angle = frac * Math.PI * 2;
        const endAngle = startAngle + angle;
        const x1 = cx + r * Math.cos(startAngle);
        const y1 = cy + r * Math.sin(startAngle);
        const x2 = cx + r * Math.cos(endAngle);
        const y2 = cy + r * Math.sin(endAngle);
        const largeArc = angle > Math.PI ? 1 : 0;

        const mid = startAngle + angle / 2;
        const lx = cx + (r * 0.6) * Math.cos(mid);
        const ly = cy + (r * 0.6) * Math.sin(mid);

        let labelSvg = '';
        if (frac >= 0.08) {
          if (options.labelMode === 'valueAndPct') {
            labelSvg = `
              <text x="${lx.toFixed(1)}" y="${(ly - 5).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="800" style="pointer-events:none;">${esc(it.count)};</text>
              <text x="${lx.toFixed(1)}" y="${(ly + 11).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="800" style="pointer-events:none;">${esc(it.pct)}%</text>
            `;
          } else {
            labelSvg = `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700" style="pointer-events:none;">${esc(it.count)}</text>`;
          }
        }

        paths += `
          <path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${it.color}" stroke="#ffffff" stroke-width="1.5">
            <title>${esc(it.label)}: ${esc(it.count)} (${esc(it.pct)}%)</title>
          </path>
          ${labelSvg}
        `;
        startAngle = endAngle;
      });
    }

    return `<svg viewBox="0 0 ${size} ${size}" style="width:100%; max-width:175px; height:auto; display:block; margin:0 auto;">${paths}</svg>`;
  }

  function renderKomposisiPekerjaHtml(kp) {
    if (!kp) return '';
    const usiaColors = ['#9cd3a7', '#86c67c', '#18b018', '#158a4b'];
    const usia = kp.usia || [];
    const maxUsia = Math.max(1, ...usia.map((u) => u.count || 0));
    const yStep = maxUsia <= 10 ? 2 : maxUsia <= 25 ? 5 : maxUsia <= 60 ? 10 : Math.ceil(maxUsia / 6 / 10) * 10;
    const yMax = Math.max(yStep * 5, Math.ceil(maxUsia / yStep) * yStep);

    const chartLeft = 36;
    const chartRight = 304;
    const chartTop = 22;
    const chartBottom = 150;
    const plotW = chartRight - chartLeft;
    const plotH = chartBottom - chartTop;

    let gridSvg = '';
    for (let i = 0; i <= 5; i++) {
      const y = chartBottom - (plotH * i) / 5;
      gridSvg += `<line x1="${chartLeft}" y1="${y.toFixed(1)}" x2="${chartRight}" y2="${y.toFixed(1)}" stroke="var(--border-color)" stroke-width="1" />`;
    }

    const barSlot = plotW / Math.max(1, usia.length);
    const barW = Math.min(34, barSlot * 0.56);
    let barsSvg = '';
    usia.forEach((u, idx) => {
      const cnt = Number(u.count || 0);
      const h = cnt > 0 ? Math.max(4, (cnt / yMax) * plotH) : 2;
      const x = chartLeft + idx * barSlot + (barSlot - barW) / 2;
      const y = chartBottom - h;
      const cxLabel = x + barW / 2;
      const col = usiaColors[idx % usiaColors.length];
      barsSvg += `
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${col}">
          <title>${esc(u.label)}: ${esc(cnt)} pekerja</title>
        </rect>
        <text x="${cxLabel.toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" fill="currentColor" font-size="12" font-weight="800">${esc(cnt)}</text>
        <text x="${cxLabel.toFixed(1)}" y="${(chartBottom + 15).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="10.5" font-weight="600">${esc(u.label)}</text>
      `;
    });

    const usiaSvg = `
      <svg viewBox="0 0 315 174" style="width:100%; height:auto; display:block; color:var(--text-main);">
        <text x="14" y="88" text-anchor="middle" fill="var(--text-muted)" font-size="10.5" font-weight="700" transform="rotate(-90 14 88)">Jumlah pekerja</text>
        ${gridSvg}
        ${barsSvg}
      </svg>
    `;

    const jabPalette = ['#3b82f6', '#f97316', '#94a3b8', '#f59e0b', '#0ea5e9', '#16a34a', '#1e3a8a', '#7c2d12', '#8b5cf6', '#ec4899', '#14b8a6', '#64748b'];
    const jabSlices = (kp.jabatan || []).map((j, idx) => ({
      ...j,
      color: jabPalette[idx % jabPalette.length]
    }));

    const genderColors = { 'Laki-laki': '#0284c7', 'Perempuan': '#e04fb2' };
    const genderSlices = (kp.gender || []).map((g) => ({
      ...g,
      color: genderColors[g.label] || '#64748b'
    }));

    return `
      <div style="margin-bottom:18px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
          <h2 style="font-size:1.05rem; margin:0;">Komposisi Pekerja Aktif (${esc(kp.totalAktif || 0)})</h2>
        </div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:14px;">
          <div class="card" style="margin:0;">
            <h3 style="font-size:0.98rem; text-align:center; margin-bottom:8px;">Jumlah Pekerja Kelompok Usia</h3>
            ${usiaSvg}
            <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:10px; margin-top:6px; font-size:0.78rem;">
              ${usia.map((u, idx) => `
                <span style="display:inline-flex; align-items:center; gap:5px;">
                  <span style="width:10px; height:10px; border-radius:2px; background:${usiaColors[idx % usiaColors.length]}; display:inline-block;"></span>
                  <span>${esc(u.label)}: <strong>${esc(u.count)}</strong></span>
                </span>
              `).join('')}
            </div>
            ${kp.usiaBelumDiisi > 0 ? `<div style="text-align:center; font-size:0.74rem; color:var(--text-muted); margin-top:6px;">* ${esc(kp.usiaBelumDiisi)} karyawan belum mengisi Tanggal Lahir</div>` : ''}
          </div>

          <div class="card" style="margin:0;">
            <h3 style="font-size:0.98rem; text-align:center; margin-bottom:8px;">Jabatan</h3>
            ${svgPieChart(jabSlices, { labelMode: 'value' })}
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(120px, 1fr)); gap:5px 10px; margin-top:10px; font-size:0.78rem;">
              ${jabSlices.length === 0 ? '<span style="color:var(--text-muted);">Belum ada data</span>' : jabSlices.map((j) => `
                <div style="display:flex; align-items:center; gap:5px; overflow:hidden;">
                  <span style="width:9px; height:9px; border-radius:2px; background:${j.color}; flex-shrink:0;"></span>
                  <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${esc(j.label)}: ${esc(j.count)} (${esc(j.pct)}%)">${esc(j.label)}: <strong>${esc(j.count)}</strong> (${esc(j.pct)}%)</span>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="card" style="margin:0;">
            <h3 style="font-size:0.98rem; text-align:center; margin-bottom:8px;">Komposisi Jenis Kelamin</h3>
            ${svgPieChart(genderSlices, { labelMode: 'valueAndPct' })}
            <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:14px; margin-top:10px; font-size:0.82rem;">
              ${genderSlices.map((g) => `
                <span style="display:inline-flex; align-items:center; gap:6px;">
                  <span style="width:10px; height:10px; border-radius:2px; background:${g.color}; display:inline-block;"></span>
                  <span>${esc(g.label)}: <strong>${esc(g.count)}</strong> (${esc(g.pct)}%)</span>
                </span>
              `).join('')}
            </div>
            ${kp.genderBelumDiisi > 0 ? `<div style="text-align:center; font-size:0.74rem; color:var(--text-muted); margin-top:6px;">* ${esc(kp.genderBelumDiisi)} karyawan belum mengisi Jenis Kelamin</div>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  async function renderPortal() {
    const user = Auth.getUser();
    const apps = Auth.getApps();
    const cachedSummary = Store.get('portal_summary');
    if (cachedSummary && cachedSummary.data) {
      state.summary = cachedSummary.data;
    }

    const s = state.summary || {
      totalKaryawanAktif: '-',
      totalAnggotaTim: '-',
      isSupervisor: Auth.isSupervisor(),
      logTerbaru: []
    };

    const roleLabel = Auth.isSupervisor()
      ? 'Supervisor'
      : Object.values(Auth.getAccessMap()).includes('Leader')
        ? 'Leader'
        : 'Karyawan';

    const cutiPendingCount = Number(s.cutiMenunggu || 0);
    const stokMinCount = Number(s.stokMenipis || 0);
    const statsHtml = (Auth.isSupervisor() || roleLabel === 'Leader') ? `
      <div class="grid-stats">
        <div class="stat-card">
          <div class="stat-label">Karyawan Aktif</div>
          <div class="stat-value tabular">${esc(s.totalKaryawanAktif)}</div>
          <div class="stat-sub">Nonaktif: ${esc(s.totalKaryawanNonaktif ?? 0)}</div>
        </div>
        <div class="stat-card ${cutiPendingCount > 0 ? 'stat-card-clickable' : ''}" ${cutiPendingCount > 0 ? 'id="cardStatCutiMenunggu" role="button" tabindex="0" title="Klik untuk menindaklanjuti pengajuan cuti menunggu"' : ''}>
          <div class="stat-label">Cuti Menunggu</div>
          <div class="stat-value tabular" style="color:${cutiPendingCount > 0 ? 'var(--warning)' : 'var(--text-main)'};">
            ${esc(s.cutiMenunggu ?? 0)}
          </div>
          <div class="stat-sub">${cutiPendingCount > 0 ? '<span style="color:var(--blue-primary); font-weight:700;">Klik untuk proses →</span> · ' : ''}Cuti hari ini: ${esc(s.cutiHariIni ?? 0)}</div>
        </div>
        <div class="stat-card ${stokMinCount > 0 ? 'stat-card-clickable' : ''}" ${stokMinCount > 0 ? 'id="cardStatStokMin" role="button" tabindex="0" title="Klik untuk membuka halaman stok di bawah minimum"' : ''}>
          <div class="stat-label">Stok di Bawah Min</div>
          <div class="stat-value tabular" style="color:${stokMinCount > 0 ? 'var(--danger)' : 'var(--success)'};">
            ${esc(s.stokMenipis ?? 0)}
          </div>
          <div class="stat-sub">${stokMinCount > 0 ? '<span style="color:var(--blue-primary); font-weight:700;">Klik untuk cek stok →</span> · ' : ''}Proyek terlambat: ${esc(s.proyekTerlambat ?? 0)}</div>
        </div>
        ${Auth.isSupervisor() ? `
        <div class="stat-card">
          <div class="stat-label">Saldo Petty Cash</div>
          <div class="stat-value stat-value-rp tabular" style="color:var(--blue-primary);">
            ${s.saldoPettyCash !== null && s.saldoPettyCash !== undefined ? 'Rp ' + Number(s.saldoPettyCash).toLocaleString('id-ID') : '-'}
          </div>
          <div class="stat-sub">Anggota tim: ${esc(s.totalAnggotaTim)}</div>
        </div>` : `
        <div class="stat-card">
          <div class="stat-label">Anggota Tim</div>
          <div class="stat-value tabular">${esc(s.totalAnggotaTim ?? 0)}</div>
          <div class="stat-sub">Unit kerja terdaftar</div>
        </div>`}
      </div>
    ` : '';

    const trenCuti = (s.trenCutiBulanan && s.trenCutiBulanan.length > 0) ? s.trenCutiBulanan : [];
    const trenSeries = [
      { key: 'cuti', label: 'Cuti', color: '#5B9BD5' },
      { key: 'sakit', label: 'Sakit', color: '#ED7D31' },
      { key: 'khusus', label: 'Khusus', color: '#EAB308' },
      { key: 'ijin', label: 'Ijin', color: '#70AD47' }
    ];
    const trenNormalized = trenCuti.map((t) => {
      const hasBreakdown = t.cuti !== undefined || t.sakit !== undefined || t.ijin !== undefined || t.khusus !== undefined;
      return {
        label: t.label,
        cuti: Number(hasBreakdown ? (t.cuti || 0) : (t.jumlah || 0)),
        sakit: Number(t.sakit || 0),
        ijin: Number(t.ijin || 0),
        khusus: Number(t.khusus || 0)
      };
    });
    const maxTrenVal = Math.max(1, ...trenNormalized.flatMap((t) => [t.cuti, t.sakit, t.ijin, t.khusus]));
    const trenTotals = trenSeries.reduce((acc, sr) => {
      acc[sr.key] = trenNormalized.reduce((sum, t) => sum + (t[sr.key] || 0), 0);
      return acc;
    }, {});

    function renderTren6BulanSvg() {
      const svgW = 540;
      const svgH = 195;
      const left = 22;
      const right = 528;
      const top = 26;
      const bottom = 162;
      const plotW = right - left;
      const plotH = bottom - top;
      const count = Math.max(1, trenNormalized.length);
      const groupW = plotW / count;
      const barGap = count > 8 ? 1.5 : (count > 6 ? 2 : 3);
      const barW = Math.min(14, Math.max(5.5, Math.floor((groupW - 8 - (trenSeries.length - 1) * barGap) / trenSeries.length)));
      const groupBarsW = trenSeries.length * barW + (trenSeries.length - 1) * barGap;
      const valFontSize = count > 8 ? '8.5' : (count > 6 ? '9.5' : '10.5');
      const lblFontSize = count > 9 ? '10' : '11.5';

      let grid = '';
      for (let i = 0; i <= 4; i++) {
        const y = bottom - (plotH * i) / 4;
        grid += `<line x1="${left}" y1="${y.toFixed(1)}" x2="${right}" y2="${y.toFixed(1)}" stroke="var(--border-color)" stroke-width="1" />`;
      }

      let bars = '';
      trenNormalized.forEach((m, idx) => {
        const gx = left + idx * groupW + (groupW - groupBarsW) / 2;
        const gCenter = left + idx * groupW + groupW / 2;

        trenSeries.forEach((sr, sIdx) => {
          const val = m[sr.key] || 0;
          const h = val > 0 ? Math.max(5, (val / maxTrenVal) * plotH) : 2;
          const bx = gx + sIdx * (barW + barGap);
          const by = bottom - h;
          const cx = bx + barW / 2;
          bars += `
            <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" rx="3" fill="${sr.color}" opacity="${val > 0 ? '1' : '0.22'}">
              <title>${esc(m.label)} · ${esc(sr.label)}: ${esc(val)} hari</title>
            </rect>
            ${val > 0 ? `<text x="${cx.toFixed(1)}" y="${(by - 4).toFixed(1)}" text-anchor="middle" fill="currentColor" font-size="${valFontSize}" font-weight="800">${esc(val)}</text>` : ''}
          `;
        });
        bars += `<text x="${gCenter.toFixed(1)}" y="${(bottom + 18).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="${lblFontSize}" font-weight="700">${esc(m.label)}</text>`;
      });

      return `
        <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%; height:auto; display:block; color:var(--text-main);">
          ${grid}
          ${bars}
        </svg>
      `;
    }

    const proyekRingkas = (s.proyekRingkas && s.proyekRingkas.length > 0) ? s.proyekRingkas : [];

    const trenChartHtml = (Auth.isSupervisor() || roleLabel === 'Leader') && (trenNormalized.length > 0 || proyekRingkas.length > 0) ? `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:14px; margin-bottom:18px;">
        ${trenNormalized.length > 0 ? `
          <div class="card" style="margin:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px;">
              <h3 style="font-size:1rem;">Tren Hari Absensi (${trenNormalized.length > 1 ? `${esc(trenNormalized[0].label)} – ${esc(trenNormalized[trenNormalized.length - 1].label)}` : `${trenNormalized.length} Bulan`})</h3>
              <span class="badge badge-blue">Ijin/Cuti</span>
            </div>
            ${renderTren6BulanSvg()}
            <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:10px 14px; margin-top:6px; font-size:0.78rem;">
              ${trenSeries.map((sr) => `
                <span style="display:inline-flex; align-items:center; gap:5px;">
                  <span style="width:10px; height:10px; border-radius:2px; background:${sr.color}; display:inline-block;"></span>
                  <span>${esc(sr.label)}: <strong class="tabular">${esc(trenTotals[sr.key] || 0)}</strong> hr</span>
                </span>
              `).join('')}
            </div>
          </div>
        ` : ''}
        ${proyekRingkas.length > 0 ? `
          <div class="card" style="margin:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
              <h3 style="font-size:1rem;">Progres Proyek Aktif</h3>
              <span class="badge badge-blue">Project</span>
            </div>
            <div style="display:grid; gap:10px;">
              ${proyekRingkas.map((pr) => `
                <div>
                  <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:3px;">
                    <span>${esc(pr.nama)}</span>
                    <strong class="tabular">${esc(pr.progres)}%</strong>
                  </div>
                  <div style="height:8px; background:var(--bg-subtle); border-radius:999px; overflow:hidden;">
                    <div style="height:100%; width:${esc(pr.progres)}%; background:var(--blue-primary);"></div>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    ` : '';

    const ROUTE_BY_APP = {
      'data-karyawan': '#/karyawan',
      'ijin-cuti': '#/cuti',
      'jadwal-shift': '#/shift',
      'absensi-backup': '#/absensi',
      'stok-beverage': '#/stok-beverage',
      'stok-consumable': '#/stok-consumable',
      'petty-cash': '#/petty-cash',
      'monitoring-project': '#/project'
    };

    const APP_DISPLAY_ORDER = {
      'ijin-cuti': 1,
      'absensi-backup': 2,
      'jadwal-shift': 3,
      'data-karyawan': 4,
      'stok-beverage': 5,
      'stok-consumable': 6,
      'petty-cash': 7,
      'monitoring-project': 8
    };
    const sortedApps = apps.slice().sort((a, b) =>
      (APP_DISPLAY_ORDER[a.kode] || 99) - (APP_DISPLAY_ORDER[b.kode] || 99)
    );

    const appsHtml = sortedApps.length === 0
      ? `<div class="card"><p style="margin:0; color:var(--text-muted);">Belum ada aplikasi yang diberikan kepada akun Anda. Hubungi Supervisor.</p></div>`
      : `<div class="grid-apps">
          ${sortedApps.map((app) => {
            const configured = window.MatadorConfig.isAppConfigured(app.kode);
            const isActive = Boolean(ROUTE_BY_APP[app.kode]) && configured;
            const badgeStatus = isActive
              ? '<span class="badge badge-success">● Aktif</span>'
              : '<span class="badge badge-neutral">Menyusul</span>';
            return `
              <div class="app-card ${isActive ? 'clickable' : 'soon'}" data-app-code="${esc(app.kode)}" data-app-url="${esc(app.url || '')}">
                <div class="app-card-head">
                  <div style="display:flex; gap:12px; align-items:center;">
                    <div class="app-icon-box">${iconSvg(app.ikon)}</div>
                    <div>
                      <h3 style="font-size:1rem;">${esc(app.nama)}</h3>
                      <span class="badge badge-blue" style="margin-top:4px;">${esc(app.peran)}</span>
                    </div>
                  </div>
                  ${badgeStatus}
                </div>
                <p style="margin:0; font-size:0.85rem; color:var(--text-muted);">${esc(app.deskripsi)}</p>
                <div style="display:flex; justify-content:flex-end;">
                  <span style="font-size:0.82rem; font-weight:700; color:var(--blue-primary);">
                    ${isActive ? 'Buka Aplikasi →' : 'Belum diatur URL'}
                  </span>
                </div>
              </div>
            `;
          }).join('')}
        </div>`;

    const recentLogsTableHtml = (s.logTerbaru && s.logTerbaru.length > 0) ? `
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Waktu</th><th>ID Pelaku</th><th>Aplikasi</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            ${s.logTerbaru.map((l) => `
              <tr>
                <td class="tabular">${formatWaktuWib(l.waktu)}</td>
                <td><span class="id-pill">${esc(l.idPelaku)}</span></td>
                <td>${esc(l.aplikasi)}</td>
                <td><span class="badge badge-blue">${esc(l.aksi)}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : '<p style="margin:0; color:var(--text-muted); font-size:0.88rem;">Belum ada log aktivitas tercatat.</p>';

    const recentLogsHtml = Auth.isSupervisor() ? `
      <div class="card" style="margin-top:18px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:${state.showPortalLogs ? '12px' : '0'};" id="portalLogsHeader">
          <h3 style="font-size:1rem; margin:0;">Log Aktivitas Terbaru</h3>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="btnTogglePortalLogs">${state.showPortalLogs ? '🙈 Sembunyikan Log' : '👁️ Tampilkan Log'}</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnAllLogs">Lihat Semua</button>
          </div>
        </div>
        <div id="portalLogsBody" style="display:${state.showPortalLogs ? 'block' : 'none'};">
          ${recentLogsTableHtml}
        </div>
      </div>
    ` : '';

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.4rem;">Halo, ${esc(user.nama)}</h1>
          <div style="color:var(--text-muted); font-size:0.88rem;">
            ID <span class="tabular" style="font-weight:700;">${esc(user.id)}</span> · ${esc(user.jabatan)} · <span class="badge badge-blue">${esc(roleLabel)}</span>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${Auth.isSupervisor() ? `<button type="button" class="btn btn-secondary btn-sm" id="btnShareInstallLink">📲 Link Pasang HP</button>` : ''}
          <button type="button" class="btn btn-secondary btn-sm" id="btnRefreshPortal">↻ Segarkan</button>
        </div>
      </div>

      ${statsHtml}
      ${Auth.isSupervisor() ? renderKomposisiPekerjaHtml(s.komposisiPekerja) : ''}
      ${trenChartHtml}

      <div style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
        <h2 style="font-size:1.05rem;">Aplikasi Tersedia (${apps.length})</h2>
      </div>
      ${appsHtml}
      ${recentLogsHtml}
    `);

    document.querySelectorAll('[data-app-code]').forEach((card) => {
      card.addEventListener('click', () => {
        const kode = card.getAttribute('data-app-code');
        const url = card.getAttribute('data-app-url');
        if (ROUTE_BY_APP[kode] && window.MatadorConfig.isAppConfigured(kode)) {
          navigate(ROUTE_BY_APP[kode]);
        } else if (ROUTE_BY_APP[kode]) {
          toast('URL aplikasi ini belum diatur. Tambahkan lewat Pengaturan URL Server jika sudah siap.', 'info');
        } else if (url) {
          window.open(url, '_blank', 'noopener');
        } else {
          toast('Modul ini belum tersedia.', 'info');
        }
      });
    });

    document.getElementById('cardStatCutiMenunggu')?.addEventListener('click', () => {
      if (window.MatadorConfig.isAppConfigured('ijin-cuti') && (Auth.isSupervisor() || Auth.getAppRole('ijin-cuti'))) {
        window.__matadorCutiTargetTab = { tab: 'pengajuan', filterStatus: 'Menunggu' };
        navigate('#/cuti');
      } else {
        toast('Anda belum memiliki akses atau URL Ijin / Cuti belum diatur.', 'warning');
      }
    });

    document.getElementById('cardStatStokMin')?.addEventListener('click', async () => {
      const hasBev = window.MatadorConfig.isAppConfigured('stok-beverage') && (Auth.isSupervisor() || Auth.getAppRole('stok-beverage'));
      const hasCon = window.MatadorConfig.isAppConfigured('stok-consumable') && (Auth.isSupervisor() || Auth.getAppRole('stok-consumable'));
      if (hasBev && !hasCon) return navigate('#/stok-beverage');
      if (!hasBev && hasCon) return navigate('#/stok-consumable');
      if (!hasBev && !hasCon) {
        toast('Anda belum memiliki akses atau URL Stok belum diatur.', 'warning');
        return;
      }

      const bevCached = Store.get('stok_stok-beverage')?.data;
      const conCached = Store.get('stok_stok-consumable')?.data;
      openModal(
        'Stok di Bawah Minimum',
        `
        <p style="margin-top:0; font-size:0.88rem; color:var(--text-muted);">Pilih gudang stok yang ingin dibuka untuk tindak lanjut:</p>
        <div style="display:grid; gap:10px;">
          <button type="button" class="btn btn-primary" id="btnGoStokBev" style="justify-content:space-between;">
            <span>🥤 Stok Beverage</span>
            <span id="lblCountBev" class="badge" style="background:rgba(255,255,255,0.2); color:#fff;">
              ${bevCached ? `${esc(bevCached.stokMenipis || 0)} menipis` : 'Memuat...'}
            </span>
          </button>
          <button type="button" class="btn btn-secondary" id="btnGoStokCon" style="justify-content:space-between;">
            <span>📦 Stok Consumable</span>
            <span id="lblCountCon" class="badge badge-neutral">
              ${conCached ? `${esc(conCached.stokMenipis || 0)} menipis` : 'Memuat...'}
            </span>
          </button>
        </div>
        `
      );
      document.getElementById('btnGoStokBev')?.addEventListener('click', () => { closeModal(); navigate('#/stok-beverage'); });
      document.getElementById('btnGoStokCon')?.addEventListener('click', () => { closeModal(); navigate('#/stok-consumable'); });

      Promise.allSettled([
        callStok('stok-beverage', 'bootstrap', {}),
        callStok('stok-consumable', 'bootstrap', {})
      ]).then(([rBev, rCon]) => {
        if (rBev.status === 'fulfilled' && rBev.value?.success && rBev.value?.data) {
          Store.set('stok_stok-beverage', rBev.value.data);
          const el = document.getElementById('lblCountBev');
          if (el) el.textContent = `${rBev.value.data.stokMenipis || 0} menipis`;
        }
        if (rCon.status === 'fulfilled' && rCon.value?.success && rCon.value?.data) {
          Store.set('stok_stok-consumable', rCon.value.data);
          const el = document.getElementById('lblCountCon');
          if (el) el.textContent = `${rCon.value.data.stokMenipis || 0} menipis`;
        }
      });
    });

    document.getElementById('btnTogglePortalLogs')?.addEventListener('click', () => {
      state.showPortalLogs = !state.showPortalLogs;
      const body = document.getElementById('portalLogsBody');
      const header = document.getElementById('portalLogsHeader');
      const btn = document.getElementById('btnTogglePortalLogs');
      if (body) body.style.display = state.showPortalLogs ? 'block' : 'none';
      if (header) header.style.marginBottom = state.showPortalLogs ? '12px' : '0';
      if (btn) btn.textContent = state.showPortalLogs ? '🙈 Sembunyikan Log' : '👁️ Tampilkan Log';
    });
    document.getElementById('btnAllLogs')?.addEventListener('click', () => navigate('#/log'));
    document.getElementById('btnShareInstallLink')?.addEventListener('click', showShareInstallLinkModal);
    document.getElementById('btnRefreshPortal').addEventListener('click', () => refreshPortalBootstrap(true));

    // SWR background refresh jika cache basi
    if (!Store.isFresh(cachedSummary)) {
      refreshPortalBootstrap(false);
    }
  }

  async function refreshPortalBootstrap(showToast = false) {
    try {
      const res = await callCore('portalBootstrap', {});
      if (res.success && res.data) {
        state.karyawanList = [];
        state.leaders = [];
        state.karyawanRole = '';
        state.accessData = null;
        state.logs = [];
        state.settings = null;
        Auth.saveSession(res.data);
        if (res.data.publicSettings && res.data.publicSettings.namaPerusahaan) {
          cacheCompanyName(res.data.publicSettings.namaPerusahaan);
        }
        state.summary = res.data.summary;
        if (state.route === '#/portal') renderPortal();
        if (showToast) toast('Halaman Home berhasil disegarkan.', 'success');
      }
    } catch (err) {
      if (showToast) toast(err.message, 'danger');
    }
  }

  // ==========================================================================
  // HALAMAN DATA KARYAWAN
  // ==========================================================================
  async function renderKaryawan() {
    const cached = Store.get('karyawan_list');
    if (cached && cached.data && state.karyawanList.length === 0) {
      state.karyawanList = cached.data.items || [];
      state.leaders = cached.data.leaders || [];
      state.karyawanRole = cached.data.role || Auth.getAppRole('data-karyawan');
    }

    const role = state.karyawanRole || Auth.getAppRole('data-karyawan');
    const isSup = role === 'Supervisor';
    const jabatanSet = [...new Set(state.karyawanList.map((k) => k.jabatan).filter(Boolean))].sort();

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Data Karyawan</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">
            Hak Anda: <span class="badge badge-blue">${esc(role || 'Terbatas')}</span>
          </div>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          ${isSup ? `
            <button type="button" class="btn btn-primary btn-sm" id="btnAddKaryawan">+ Tambah</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnImportKaryawan">⬆️ Impor Excel/CSV</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnResetAllPins" title="Setel seluruh PIN karyawan ke 6 digit terakhir NIK">🔑 PIN Default NIK</button>
          ` : ''}
          <button type="button" class="btn btn-secondary btn-sm" id="btnExportXlsx">⬇️ Excel (.xlsx)</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnPrintPdf">🖨️ PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnReloadKar">↻</button>
        </div>
      </div>

      <div class="toolbar">
        <input type="search" id="searchKar" class="form-control search-box" placeholder="Cari ID 8 digit, nama, jabatan, atau divisi..." value="${esc(state.searchQuery)}">
        <select id="filterJabatan" class="form-control" style="max-width:190px;">
          <option value="">Semua Jabatan</option>
          ${jabatanSet.map((j) => `<option value="${esc(j)}" ${state.filterJabatan === j ? 'selected' : ''}>${esc(j)}</option>`).join('')}
        </select>
        <select id="filterStatus" class="form-control" style="max-width:150px;">
          <option value="">Semua Status</option>
          <option value="Aktif" ${state.filterStatus === 'Aktif' ? 'selected' : ''}>Aktif</option>
          <option value="Nonaktif" ${state.filterStatus === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
        </select>
        <button type="button" class="btn btn-secondary btn-sm" id="btnToggleKarAll">${state.karShowAll ? '🙈 Sembunyikan Data' : '👁️ Tampilkan Semua'}</button>
      </div>

      <div id="karyawanTableArea"></div>
    `);

    renderKaryawanTable();

    const searchEl = document.getElementById('searchKar');
    let searchTimer;
    searchEl.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.searchQuery = e.target.value.trim().toLowerCase();
        renderKaryawanTable();
      }, 250);
    });

    document.getElementById('filterJabatan').addEventListener('change', (e) => {
      state.filterJabatan = e.target.value;
      renderKaryawanTable();
    });

    document.getElementById('filterStatus').addEventListener('change', (e) => {
      state.filterStatus = e.target.value;
      renderKaryawanTable();
    });

    document.getElementById('btnToggleKarAll').addEventListener('click', () => {
      state.karShowAll = !state.karShowAll;
      if (!state.karShowAll) {
        state.searchQuery = '';
        state.filterJabatan = '';
        state.filterStatus = '';
        searchEl.value = '';
        document.getElementById('filterJabatan').value = '';
        document.getElementById('filterStatus').value = '';
      }
      document.getElementById('btnToggleKarAll').textContent = state.karShowAll ? '🙈 Sembunyikan Data' : '👁️ Tampilkan Semua';
      renderKaryawanTable();
    });

    document.getElementById('btnReloadKar').addEventListener('click', () => fetchKaryawanList(true));
    document.getElementById('btnAddKaryawan')?.addEventListener('click', () => showKaryawanFormModal(null));
    document.getElementById('btnImportKaryawan')?.addEventListener('click', showImportModal);
    document.getElementById('btnResetAllPins')?.addEventListener('click', async () => {
      if (!confirm('Setel ulang PIN SEMUA karyawan (termasuk Supervisor) menjadi 6 digit terakhir NIK masing-masing?')) return;
      const btn = document.getElementById('btnResetAllPins');
      btn.disabled = true;
      btn.textContent = 'Memproses...';
      try {
        const res = await callCore('resetAllDefaultPins', {}, { isWrite: true });
        if (!res.success) {
          toast(res.message || 'Gagal mereset seluruh PIN.', 'danger');
          return;
        }
        toast(res.message, 'success');
      } catch (err) {
        toast(err.message, 'danger');
      } finally {
        btn.disabled = false;
        btn.textContent = '🔑 PIN Default NIK';
      }
    });
    document.getElementById('btnExportXlsx').addEventListener('click', async () => {
      const rows = getFilteredKaryawan();
      try {
        await Export.exportKaryawanXlsx(rows);
        toast('File Excel berhasil diunduh (kolom ID diformat teks).', 'success');
      } catch (err) {
        toast(err.message, 'warning');
      }
    });
    document.getElementById('btnPrintPdf').addEventListener('click', () => window.print());

    if (!Store.isFresh(cached) || state.karyawanList.length === 0) {
      fetchKaryawanList(false);
    }
  }

  function getFilteredKaryawan() {
    return state.karyawanList.filter((k) => {
      if (state.filterJabatan && k.jabatan !== state.filterJabatan) return false;
      if (state.filterStatus && k.statusAktif !== state.filterStatus) return false;
      if (state.searchQuery) {
        const hay = `${k.id} ${k.nama} ${k.jabatan} ${k.divisi}`.toLowerCase();
        if (!hay.includes(state.searchQuery)) return false;
      }
      return true;
    });
  }

  function renderKaryawanTable() {
    const area = document.getElementById('karyawanTableArea');
    if (!area) return;
    const hasFilter = Boolean(state.karShowAll || state.searchQuery || state.filterJabatan || state.filterStatus);
    if (!hasFilter) {
      area.innerHTML = `
        <div class="card" style="text-align:center; padding:28px 18px;">
          <p style="margin:0 0 12px; color:var(--text-muted);">Data karyawan disembunyikan secara default. Gunakan pencarian, pilih filter <strong>Jabatan</strong> / <strong>Status</strong>, atau klik tombol di bawah untuk menampilkan seluruh data.</p>
          <button type="button" class="btn btn-primary btn-sm" id="btnKarShowInline">👁️ Tampilkan Semua Data (${esc(state.karyawanList.length)})</button>
        </div>
      `;
      document.getElementById('btnKarShowInline')?.addEventListener('click', () => {
        state.karShowAll = true;
        const tgl = document.getElementById('btnToggleKarAll');
        if (tgl) tgl.textContent = '🙈 Sembunyikan Data';
        renderKaryawanTable();
      });
      return;
    }

    const rows = getFilteredKaryawan();
    const isSup = (state.karyawanRole || Auth.getAppRole('data-karyawan')) === 'Supervisor';

    if (rows.length === 0) {
      area.innerHTML = `<div class="card"><p style="margin:0; color:var(--text-muted);">Belum ada data karyawan yang sesuai filter.</p></div>`;
      return;
    }

    area.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID Karyawan</th>
              <th>Nama</th>
              <th>Jabatan</th>
              <th>Divisi</th>
              <th>Jenis Kelamin</th>
              <th>Tgl Lahir</th>
              <th>ID Leader</th>
              <th>No. HP</th>
              <th>No. Darurat</th>
              <th>Status</th>
              <th>Tgl Masuk</th>
              ${isSup ? '<th class="no-print">Aksi</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${rows.map((k) => `
              <tr>
                <td><span class="id-pill">${esc(k.id)}</span></td>
                <td><strong>${esc(k.nama)}</strong></td>
                <td>${esc(k.jabatan)}</td>
                <td>${esc(k.divisi)}</td>
                <td>${esc(k.jenisKelamin || '-')}</td>
                <td class="tabular">${k.tanggalLahir ? formatTanggalId(k.tanggalLahir) : '-'}</td>
                <td class="tabular">${k.idLeader ? `<span class="id-pill">${esc(k.idLeader)}</span>` : '-'}</td>
                <td class="tabular">${esc(k.noHp || '-')}</td>
                <td class="tabular">${esc(k.noDarurat || '-')}</td>
                <td>
                  <span class="badge ${k.statusAktif === 'Aktif' ? 'badge-success' : 'badge-danger'}">
                    ${k.statusAktif === 'Aktif' ? '✓ Aktif' : '✕ Nonaktif'}
                  </span>
                </td>
                <td class="tabular">${formatTanggalId(k.tanggalMasuk)}</td>
                ${isSup ? `
                  <td class="no-print" style="white-space:nowrap;">
                    <button type="button" class="btn btn-secondary btn-sm" data-edit-kar="${esc(k.id)}">Ubah</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-reset-pin="${esc(k.id)}">Reset PIN</button>
                    <button type="button" class="btn ${k.statusAktif === 'Aktif' ? 'btn-danger' : 'btn-primary'} btn-sm" data-toggle-kar="${esc(k.id)}">
                      ${k.statusAktif === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </td>
                ` : ''}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div style="font-size:0.8rem; color:var(--text-muted); margin-top:8px;">Menampilkan ${rows.length} dari ${state.karyawanList.length} karyawan</div>
    `;

    area.querySelectorAll('[data-edit-kar]').forEach((b) => {
      b.addEventListener('click', () => {
        const target = state.karyawanList.find((x) => x.id === b.getAttribute('data-edit-kar'));
        if (target) showKaryawanFormModal(target);
      });
    });

    area.querySelectorAll('[data-reset-pin]').forEach((b) => {
      b.addEventListener('click', () => handleResetPinKaryawan(b.getAttribute('data-reset-pin')));
    });

    area.querySelectorAll('[data-toggle-kar]').forEach((b) => {
      b.addEventListener('click', () => handleToggleStatusKaryawan(b.getAttribute('data-toggle-kar')));
    });
  }

  async function fetchKaryawanList(showToast) {
    try {
      const res = await callKaryawan('listKaryawan', {});
      if (!res.success) {
        toast(res.message || 'Gagal memuat data karyawan.', 'danger');
        return;
      }
      state.karyawanList = res.data.items || [];
      state.leaders = res.data.leaders || [];
      state.karyawanRole = res.data.role || '';
      Store.set('karyawan_list', res.data);
      if (state.route === '#/karyawan') renderKaryawan();
      if (showToast) toast('Data karyawan diperbarui.', 'success');
    } catch (err) {
      if (showToast) toast(err.message, 'danger');
    }
  }

  function showKaryawanFormModal(existing) {
    const isEdit = Boolean(existing);
    const k = existing || {
      id: '', nama: '', jabatan: '', divisi: '', idLeader: '', noHp: '', statusAktif: 'Aktif',
      tanggalMasuk: new Date().toISOString().slice(0, 10)
    };

    const leaderOptions = state.leaders
      .filter((l) => l.id !== k.id)
      .map((l) => `<option value="${esc(l.id)}" ${k.idLeader === l.id ? 'selected' : ''}>${esc(l.id)} — ${esc(l.nama)} (${esc(l.jabatan)})</option>`)
      .join('');

    openModal(
      isEdit ? `Ubah Data Karyawan (${k.id})` : 'Tambah Karyawan Baru',
      `
      <form id="karForm">
        <div class="form-group">
          <label class="form-label" for="fId">ID Karyawan (8 digit angka)</label>
          <input type="text" id="fId" class="form-control tabular" inputmode="numeric" maxlength="8" value="${esc(k.id)}" ${isEdit ? 'readonly style="opacity:0.7;"' : 'required'} placeholder="Contoh: 00000123">
          <div class="form-hint">${isEdit ? 'ID Karyawan bersifat tetap dan tidak dapat diubah.' : 'Angka nol di depan dijaga otomatis sebagai teks.'}</div>
        </div>
        <div class="form-group">
          <label class="form-label" for="fNama">Nama Lengkap</label>
          <input type="text" id="fNama" class="form-control" value="${esc(k.nama)}" required>
        </div>
        <div class="form-group">
          <label class="form-label" for="fJabatan">Jabatan</label>
          <input type="text" id="fJabatan" class="form-control" value="${esc(k.jabatan)}" required>
        </div>
        <div class="form-group">
          <label class="form-label" for="fDivisi">Divisi / Tim</label>
          <input type="text" id="fDivisi" class="form-control" value="${esc(k.divisi)}" required>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="fGender">Jenis Kelamin</label>
            <select id="fGender" class="form-control">
              <option value="">-- Pilih --</option>
              <option value="Laki-laki" ${k.jenisKelamin === 'Laki-laki' ? 'selected' : ''}>Laki-laki</option>
              <option value="Perempuan" ${k.jenisKelamin === 'Perempuan' ? 'selected' : ''}>Perempuan</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="fTglLahir">Tanggal Lahir</label>
            <input type="date" id="fTglLahir" class="form-control" value="${esc(k.tanggalLahir || '')}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="fLeader">Leader Langsung (opsional)</label>
          <select id="fLeader" class="form-control">
            <option value="">-- Tanpa Leader --</option>
            ${leaderOptions}
          </select>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="fHp">No. HP</label>
            <input type="tel" id="fHp" class="form-control tabular" value="${esc(k.noHp)}" placeholder="08xxxxxxxxxx">
          </div>
          <div class="form-group">
            <label class="form-label" for="fNoDarurat">No. Darurat</label>
            <input type="tel" id="fNoDarurat" class="form-control tabular" value="${esc(k.noDarurat || '')}" placeholder="08xxxxxxxxxx">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="fTglMasuk">Tanggal Masuk</label>
          <input type="date" id="fTglMasuk" class="form-control" value="${esc(k.tanggalMasuk)}">
        </div>
        <div class="form-group">
          <label class="form-label" for="fStatus">Status Aktif</label>
          <select id="fStatus" class="form-control">
            <option value="Aktif" ${k.statusAktif === 'Aktif' ? 'selected' : ''}>Aktif</option>
            <option value="Nonaktif" ${k.statusAktif === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
          </select>
        </div>
        ${!isEdit ? `
          <div class="form-group">
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:0.88rem;">
              <input type="checkbox" id="fAutoGrant" checked>
              <span>Otomatis beri akses Data Karyawan (Ijin/Cuti, Absensi &amp; Jadwal Shift selalu diberikan otomatis)</span>
            </label>
          </div>
        ` : ''}
        <button type="submit" class="btn btn-primary" id="btnSaveKar" style="width:100%;">
          ${isEdit ? 'Simpan Perubahan' : 'Simpan Karyawan & Buat PIN'}
        </button>
      </form>
      `
    );

    document.getElementById('karForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        id: document.getElementById('fId').value.trim(),
        nama: document.getElementById('fNama').value.trim(),
        jabatan: document.getElementById('fJabatan').value.trim(),
        divisi: document.getElementById('fDivisi').value.trim(),
        idLeader: document.getElementById('fLeader').value.trim(),
        noHp: document.getElementById('fHp').value.trim(),
        noDarurat: document.getElementById('fNoDarurat').value.trim(),
        jenisKelamin: document.getElementById('fGender').value,
        tanggalLahir: document.getElementById('fTglLahir').value,
        tanggalMasuk: document.getElementById('fTglMasuk').value,
        statusAktif: document.getElementById('fStatus').value,
        autoGrantPortal: isEdit ? undefined : document.getElementById('fAutoGrant').checked
      };

      if (!/^\d{8}$/.test(payload.id)) {
        toast('ID Karyawan harus tepat 8 digit angka.', 'warning');
        return;
      }

      const btn = document.getElementById('btnSaveKar');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';

      try {
        const res = await callKaryawan(isEdit ? 'updateKaryawan' : 'createKaryawan', payload, { isWrite: true });
        if (!res.success) {
          toast(res.message || 'Gagal menyimpan.', 'danger');
          return;
        }
        closeModal();
        await fetchKaryawanList(false);
        if (!isEdit && res.data && res.data.pinSementara) {
          showTemporaryPinModal(res.data.id, res.data.nama, res.data.pinSementara);
        } else {
          toast(res.message, 'success');
        }
      } catch (err) {
        toast(err.message, 'danger');
      } finally {
        btn.disabled = false;
      }
    });
  }

  function showTemporaryPinModal(id, nama, pin) {
    openModal(
      'PIN Awal / Sementara Berhasil Dibuat',
      `
      <div class="alert alert-warning">
        Catat dan berikan PIN ini kepada karyawan yang bersangkutan. Demi keamanan, PIN mentah <strong>tidak disimpan di sheet maupun log</strong> dan hanya muncul sekali ini.
      </div>
      <div class="card" style="text-align:center; background:var(--bg-subtle);">
        <div style="font-size:0.85rem; color:var(--text-muted);">${esc(nama)} (ID: ${esc(id)})</div>
        <div class="tabular" style="font-size:2rem; font-weight:800; letter-spacing:0.2em; margin:10px 0; color:var(--blue-primary);">${esc(pin)}</div>
        <button type="button" class="btn btn-primary btn-sm" id="btnCopyPin">Salin ID & PIN</button>
      </div>
      `
    );
    document.getElementById('btnCopyPin').addEventListener('click', () => {
      navigator.clipboard?.writeText(`ID: ${id}\nPIN: ${pin}`);
      toast('ID dan PIN disalin ke clipboard.', 'success');
    });
  }

  async function handleResetPinKaryawan(id) {
    const k = state.karyawanList.find((x) => x.id === id);
    if (!confirm(`Reset PIN untuk ${k ? k.nama : id}? PIN lama tidak akan berlaku lagi.`)) return;
    try {
      const res = await callKaryawan('resetPin', { id }, { isWrite: true });
      if (!res.success) {
        toast(res.message, 'danger');
        return;
      }
      showTemporaryPinModal(res.data.id, res.data.nama, res.data.pinSementara);
    } catch (err) {
      toast(err.message, 'danger');
    }
  }

  async function handleToggleStatusKaryawan(id) {
    const k = state.karyawanList.find((x) => x.id === id);
    if (!k) return;
    const aksi = k.statusAktif === 'Aktif' ? 'menonaktifkan' : 'mengaktifkan kembali';
    if (!confirm(`Yakin ingin ${aksi} ${k.nama} (${k.id})?`)) return;
    try {
      const res = await callKaryawan('toggleStatus', { id }, { isWrite: true });
      if (!res.success) {
        toast(res.message, 'danger');
        return;
      }
      toast(res.message, 'success');
      fetchKaryawanList(false);
    } catch (err) {
      toast(err.message, 'danger');
    }
  }

  function showImportModal() {
    let parsedRows = [];
    openModal(
      'Impor Data Karyawan (Excel / CSV)',
      `
      <div class="alert alert-info">
        Pastikan kolom <strong>ID</strong> berisi tepat 8 digit angka dan disimpan sebagai <strong>Teks</strong> agar angka nol di depan tidak hilang.
      </div>
      <div style="display:flex; gap:8px; margin-bottom:14px; flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary btn-sm" id="btnDlTemplate">⬇️ Unduh Template Excel</button>
      </div>
      <div class="form-group">
        <label class="form-label" for="importFile">Pilih File (.xlsx atau .csv)</label>
        <input type="file" id="importFile" class="form-control" accept=".xlsx,.xls,.csv">
      </div>
      <div class="form-group">
        <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:0.88rem;">
          <input type="checkbox" id="importAutoGrant" checked>
          <span>Otomatis beri akses Data Karyawan (Ijin/Cuti, Absensi &amp; Jadwal Shift selalu diberikan otomatis)</span>
        </label>
      </div>
      <div id="importPreviewArea"></div>
      <button type="button" class="btn btn-primary hidden" id="btnRunImport" style="width:100%; margin-top:12px;">
        Impor Sekarang
      </button>
      `,
      true
    );

    document.getElementById('btnDlTemplate').addEventListener('click', () => Export.downloadImportTemplate());

    document.getElementById('importFile').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const preview = document.getElementById('importPreviewArea');
      preview.innerHTML = '<p>Membaca berkas...</p>';
      try {
        parsedRows = await Export.parseImportFile(file);
        if (parsedRows.length === 0) {
          preview.innerHTML = '<div class="alert alert-danger">Berkas kosong atau format kolom tidak terbaca.</div>';
          return;
        }
        const existingSet = new Set(state.karyawanList.map((k) => k.id));
        const validCount = parsedRows.filter((r) => /^\d{8}$/.test(r.id) && r.nama && !existingSet.has(r.id)).length;
        preview.innerHTML = `
          <div style="margin-bottom:8px; font-size:0.86rem;">
            Total terbaca: <strong>${parsedRows.length}</strong> baris · Siap impor: <strong style="color:var(--success);">${validCount}</strong> baris
          </div>
          <div class="table-wrap" style="max-height:240px; overflow:auto;">
            <table>
              <thead><tr><th>ID</th><th>Nama</th><th>Jabatan</th><th>Divisi</th><th>Validasi</th></tr></thead>
              <tbody>
                ${parsedRows.slice(0, 50).map((r) => {
                  let statusHtml = '<span class="badge badge-success">Siap</span>';
                  if (!/^\d{8}$/.test(r.id)) statusHtml = '<span class="badge badge-danger">ID bukan 8 digit</span>';
                  else if (!r.nama) statusHtml = '<span class="badge badge-danger">Nama kosong</span>';
                  else if (existingSet.has(r.id)) statusHtml = '<span class="badge badge-warning">Sudah terdaftar</span>';
                  return `<tr><td class="tabular">${esc(r.id)}</td><td>${esc(r.nama)}</td><td>${esc(r.jabatan)}</td><td>${esc(r.divisi)}</td><td>${statusHtml}</td></tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        `;
        const btnRun = document.getElementById('btnRunImport');
        btnRun.classList.remove('hidden');
        btnRun.disabled = validCount === 0;
      } catch (err) {
        preview.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
      }
    });

    document.getElementById('btnRunImport').addEventListener('click', async () => {
      const btn = document.getElementById('btnRunImport');
      btn.disabled = true;
      btn.textContent = 'Mengimpor ke Google Sheets...';
      try {
        const res = await callKaryawan('importBatch', {
          rows: parsedRows,
          autoGrantPortal: document.getElementById('importAutoGrant').checked
        }, { isWrite: true });

        if (!res.success) {
          toast(res.message, 'danger');
          btn.disabled = false;
          btn.textContent = 'Impor Sekarang';
          return;
        }

        const creds = res.data.credentials || [];
        document.getElementById('modalBody').innerHTML = `
          <div class="alert alert-success">${esc(res.message)}</div>
          ${creds.length > 0 ? `
            <p style="font-size:0.88rem;">Unduh daftar PIN sementara di bawah ini sekarang (hanya tersedia satu kali setelah impor):</p>
            <button type="button" class="btn btn-primary" id="btnDlCreds" style="width:100%;">⬇️ Unduh Daftar PIN Sementara (.csv)</button>
          ` : ''}
        `;
        document.getElementById('btnDlCreds')?.addEventListener('click', () => {
          Export.exportCsv(
            ['ID Karyawan', 'Nama', 'Divisi', 'PIN Sementara'],
            creds.map((c) => [c.id, c.nama, c.divisi, c.pinSementara]),
            'PIN_Sementara_Karyawan_Matador.csv'
          );
        });
        fetchKaryawanList(false);
      } catch (err) {
        toast(err.message, 'danger');
        btn.disabled = false;
        btn.textContent = 'Impor Sekarang';
      }
    });
  }

  // ==========================================================================
  // HALAMAN HAK AKSES (SUPERVISOR)
  // ==========================================================================
  async function renderHakAkses() {
    if (!Auth.isSupervisor()) {
      navigate('#/portal');
      return;
    }

    const cached = Store.get('access_data');
    if (cached && cached.data && !state.accessData) {
      state.accessData = cached.data;
    }

    const d = state.accessData || { hakAkses: [], karyawan: [], katalogAplikasi: [] };
    const karyawanSumber = (d.karyawan && d.karyawan.length > 0) ? d.karyawan : (state.karyawanList || []);
    const karMap = {};
    karyawanSumber.forEach((k) => { karMap[k.id] = k; });
    const jabatanSet = [...new Set(karyawanSumber.map((k) => String(k.jabatan || '').trim()).filter(Boolean))].sort();
    const katalogList = (d.katalogAplikasi && d.katalogAplikasi.length > 0) ? d.katalogAplikasi : (Auth.getApps() || []);
    const appLabelMap = {};
    katalogList.forEach((app) => {
      if (app && app.kode) appLabelMap[app.kode] = app.nama || app.kode;
    });
    const appSet = [...new Set([
      ...katalogList.map((app) => app.kode),
      ...(d.hakAkses || []).map((a) => a.aplikasi)
    ].filter(Boolean))].sort();

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Manajemen Hak Akses</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">Pilih satu karyawan untuk mengatur banyak aplikasi sekaligus atau hapus akses</div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="btnAddAccess">+ Atur Hak Akses</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnGrantDefaultAccessAll" title="Beri akses default Ijin/Cuti, Absensi & Jadwal Shift ke semua karyawan">✨ Akses Default Semua</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnRefreshAccess">↻</button>
        </div>
      </div>

      <div class="toolbar">
        <input type="search" id="searchAcc" class="form-control search-box" placeholder="Cari ID, nama karyawan, jabatan, atau aplikasi..." value="${esc(state.accSearch)}">
        <select id="filterAccJabatan" class="form-control" style="max-width:190px;">
          <option value="">Semua Jabatan</option>
          ${jabatanSet.map((j) => `<option value="${esc(j)}" ${state.accFilterJabatan === j ? 'selected' : ''}>${esc(j)}</option>`).join('')}
        </select>
        <select id="filterAccApp" class="form-control" style="max-width:210px;">
          <option value="">Semua Aplikasi</option>
          ${appSet.map((app) => `<option value="${esc(app)}" ${state.accFilterApp === app ? 'selected' : ''}>${esc(appLabelMap[app] ? `${appLabelMap[app]} (${app})` : app)}</option>`).join('')}
        </select>
        <button type="button" class="btn btn-secondary btn-sm" id="btnToggleAccAll">${state.accShowAll ? '🙈 Sembunyikan Data' : '👁️ Tampilkan Semua'}</button>
      </div>

      <div id="hakAksesTableArea"></div>
    `);

    const searchEl = document.getElementById('searchAcc');
    let debounceTimer = null;
    searchEl.addEventListener('input', (e) => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        state.accSearch = e.target.value.trim().toLowerCase();
        renderHakAksesTable();
      }, 250);
    });
    document.getElementById('filterAccJabatan').addEventListener('change', (e) => {
      state.accFilterJabatan = e.target.value;
      renderHakAksesTable();
    });
    document.getElementById('filterAccApp').addEventListener('change', (e) => {
      state.accFilterApp = e.target.value;
      renderHakAksesTable();
    });
    document.getElementById('btnToggleAccAll').addEventListener('click', () => {
      state.accShowAll = !state.accShowAll;
      if (!state.accShowAll) {
        state.accSearch = '';
        state.accFilterJabatan = '';
        state.accFilterApp = '';
        searchEl.value = '';
        document.getElementById('filterAccJabatan').value = '';
        document.getElementById('filterAccApp').value = '';
      }
      document.getElementById('btnToggleAccAll').textContent = state.accShowAll ? '🙈 Sembunyikan Data' : '👁️ Tampilkan Semua';
      renderHakAksesTable();
    });
    document.getElementById('btnRefreshAccess').addEventListener('click', () => fetchAccessList(true));
    document.getElementById('btnAddAccess').addEventListener('click', () => showAccessModal(null));
    document.getElementById('btnGrantDefaultAccessAll').addEventListener('click', async () => {
      if (!confirm('Berikan hak akses default (Ijin/Cuti, Absensi, Jadwal Shift) kepada SEMUA karyawan tanpa terkecuali? Hak Supervisor/Leader yang sudah ada tetap dipertahankan.')) return;
      const btn = document.getElementById('btnGrantDefaultAccessAll');
      btn.disabled = true;
      btn.textContent = 'Memproses...';
      try {
        const res = await callCore('grantDefaultAccessAll', {}, { isWrite: true });
        if (!res.success) {
          toast(res.message || 'Gagal memberi akses default.', 'danger');
          return;
        }
        toast(res.message, 'success');
        await fetchAccessList(false);
      } catch (err) {
        toast(err.message, 'danger');
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ Akses Default Semua';
      }
    });

    renderHakAksesTable();

    const perluMuatUlang = !Store.isFresh(cached)
      || !state.accessData
      || (d.karyawan || []).length === 0
      || (d.katalogAplikasi || []).length === 0;
    if (perluMuatUlang) {
      fetchAccessList(false);
    }
  }

  function renderHakAksesTable() {
    const area = document.getElementById('hakAksesTableArea');
    if (!area) return;
    const d = state.accessData || { hakAkses: [], karyawan: [] };
    if (!state.accessData) {
      area.innerHTML = `<div class="card"><p style="margin:0; color:var(--text-muted);">Memuat data hak akses...</p></div>`;
      return;
    }

    const karMap = {};
    (d.karyawan || []).forEach((k) => { karMap[k.id] = k; });

    const hasFilter = Boolean(state.accShowAll || state.accSearch || state.accFilterJabatan || state.accFilterApp);
    if (!hasFilter) {
      area.innerHTML = `
        <div class="card" style="text-align:center; padding:28px 18px;">
          <p style="margin:0 0 12px; color:var(--text-muted);">Data hak akses disembunyikan secara default. Gunakan pencarian, pilih filter <strong>Jabatan</strong> / <strong>Aplikasi</strong>, atau klik tombol di bawah untuk menampilkan seluruh data.</p>
          <button type="button" class="btn btn-primary btn-sm" id="btnAccShowInline">👁️ Tampilkan Semua Data (${esc((d.hakAkses || []).length)})</button>
        </div>
      `;
      document.getElementById('btnAccShowInline')?.addEventListener('click', () => {
        state.accShowAll = true;
        const tgl = document.getElementById('btnToggleAccAll');
        if (tgl) tgl.textContent = '🙈 Sembunyikan Data';
        renderHakAksesTable();
      });
      return;
    }

    const rows = (d.hakAkses || []).filter((a) => {
      const k = karMap[a.id] || {};
      if (state.accFilterJabatan && String(k.jabatan || '').trim() !== state.accFilterJabatan) return false;
      if (state.accFilterApp && a.aplikasi !== state.accFilterApp) return false;
      if (state.accSearch) {
        const hay = `${a.id} ${k.nama || ''} ${k.jabatan || ''} ${a.aplikasi} ${a.peran}`.toLowerCase();
        if (!hay.includes(state.accSearch)) return false;
      }
      return true;
    });

    if (rows.length === 0) {
      area.innerHTML = `<div class="card"><p style="margin:0; color:var(--text-muted);">Belum ada data hak akses yang sesuai filter.</p></div>`;
      return;
    }

    area.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>ID</th><th>Nama Karyawan</th><th>Jabatan</th><th>Aplikasi</th><th>Peran</th><th>Diubah Oleh</th><th>Tanggal</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            ${rows.map((a) => {
              const k = karMap[a.id] || {};
              return `
                <tr>
                  <td><span class="id-pill">${esc(a.id)}</span></td>
                  <td><strong>${esc(k.nama || '-')}</strong></td>
                  <td>${esc(k.jabatan || '-')}</td>
                  <td>${esc(a.aplikasi)}</td>
                  <td><span class="badge ${a.peran === 'Supervisor' ? 'badge-blue' : a.peran === 'Leader' ? 'badge-warning' : 'badge-neutral'}">${esc(a.peran)}</span></td>
                  <td class="tabular">${esc(a.diubahOleh || '-')}</td>
                  <td class="tabular">${formatTanggalId(a.waktu)}</td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-secondary btn-sm" data-edit-acc="${esc(a.id)}">Ubah / Kelola</button>
                    <button type="button" class="btn btn-danger btn-sm" data-del-acc="${esc(a.id)}|${esc(a.aplikasi)}" title="Cabut akses">🗑️ Delete</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    area.querySelectorAll('[data-edit-acc]').forEach((b) => {
      b.addEventListener('click', () => {
        showAccessModal(b.getAttribute('data-edit-acc'));
      });
    });
    area.querySelectorAll('[data-del-acc]').forEach((b) => {
      b.addEventListener('click', async () => {
        const [id, aplikasi] = b.getAttribute('data-del-acc').split('|');
        const nama = (karMap[id] && karMap[id].nama) || id;
        if (!confirm(`Cabut hak akses "${aplikasi}" dari ${nama}?`)) return;
        try {
          const res = await callCore('saveAccess', { id, aplikasi, peran: 'CABUT' }, { isWrite: true });
          if (!res.success) return toast(res.message, 'danger');
          toast(res.message, 'success');
          fetchAccessList(false);
        } catch (err) {
          toast(err.message, 'danger');
        }
      });
    });
  }

  async function fetchAccessList(showToast) {
    try {
      const res = await callCore('getAccessList', {});
      if (!res.success) {
        toast(res.message, 'danger');
        return;
      }
      state.accessData = res.data;
      Store.set('access_data', res.data);
      if (state.route === '#/hak-akses') renderHakAkses();
      if (showToast) toast('Daftar hak akses diperbarui.', 'success');
    } catch (err) {
      if (showToast) toast(err.message, 'danger');
    }
  }

  function showAccessModal(targetIdInit) {
    const d = state.accessData || { hakAkses: [], karyawan: [], katalogAplikasi: [] };
    const karList = d.karyawan || [];
    if (karList.length === 0) {
      toast('Data karyawan belum tersedia.', 'warning');
      return;
    }

    const selectedIdInit = targetIdInit || karList[0].id;
    const karOptions = karList
      .map((k) => `<option value="${esc(k.id)}" ${selectedIdInit === k.id ? 'selected' : ''}>${esc(k.id)} — ${esc(k.nama)} (${esc(k.divisi)})</option>`)
      .join('');

    const apps = d.katalogAplikasi || [];

    openModal(
      targetIdInit ? 'Ubah / Cabut Hak Akses Karyawan' : 'Atur Hak Akses Multi-Aplikasi',
      `
      <form id="accessForm">
        <div class="form-group">
          <label class="form-label" for="accKar">Karyawan</label>
          <select id="accKar" class="form-control" ${targetIdInit ? 'disabled' : 'required'}>
            ${karOptions}
          </select>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
          <label class="form-label" style="margin:0;">Pilih Aplikasi & Peran</label>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn btn-secondary btn-sm" id="btnAccCheckAll">Pilih Semua</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnAccUncheckAll">Kosongkan</button>
          </div>
        </div>

        <div id="accAppsChecklist" style="display:grid; gap:8px; margin-bottom:14px;"></div>

        <button type="submit" class="btn btn-primary" id="btnSaveAcc" style="width:100%;">Simpan Perubahan Hak Akses</button>
      </form>
      `,
      true
    );

    const renderChecklistForEmployee = (empId) => {
      const existingMap = {};
      (d.hakAkses || []).forEach((a) => {
        if (a.id === empId) existingMap[a.aplikasi] = a.peran;
      });
      const box = document.getElementById('accAppsChecklist');
      box.innerHTML = apps.map((app) => {
        const curRole = existingMap[app.kode] || '';
        const checked = Boolean(curRole);
        return `
          <div class="access-row-item">
            <label style="display:flex; align-items:center; gap:10px; cursor:pointer; flex:1;">
              <input type="checkbox" class="acc-chk" data-app="${esc(app.kode)}" ${checked ? 'checked' : ''} style="width:18px; height:18px;">
              <div>
                <div style="font-weight:600; font-size:0.9rem;">${esc(app.nama)}</div>
                <div style="font-size:0.75rem; color:var(--text-muted);">${esc(app.kode)}</div>
              </div>
            </label>
            <div style="display:flex; align-items:center; gap:6px;">
              <select class="form-control acc-role-sel" data-role-app="${esc(app.kode)}" style="min-height:36px; width:auto; padding:4px 10px; font-size:0.84rem;" ${checked ? '' : 'disabled'}>
                <option value="Karyawan" ${curRole === 'Karyawan' || !curRole ? 'selected' : ''}>Karyawan</option>
                <option value="Leader" ${curRole === 'Leader' ? 'selected' : ''}>Leader</option>
                <option value="Supervisor" ${curRole === 'Supervisor' ? 'selected' : ''}>Supervisor</option>
              </select>
              ${checked ? `<button type="button" class="btn btn-danger btn-sm acc-del-btn" data-del-item="${esc(app.kode)}" title="Cabut akses ini">Delete</button>` : ''}
            </div>
          </div>
        `;
      }).join('');

      box.querySelectorAll('.acc-chk').forEach((chk) => {
        chk.addEventListener('change', () => {
          const code = chk.getAttribute('data-app');
          const sel = box.querySelector(`[data-role-app="${code}"]`);
          if (sel) sel.disabled = !chk.checked;
        });
      });

      box.querySelectorAll('.acc-del-btn').forEach((btnDel) => {
        btnDel.addEventListener('click', () => {
          const code = btnDel.getAttribute('data-del-item');
          const chk = box.querySelector(`.acc-chk[data-app="${code}"]`);
          const sel = box.querySelector(`[data-role-app="${code}"]`);
          if (chk) chk.checked = false;
          if (sel) sel.disabled = true;
          btnDel.remove();
        });
      });
    };

    renderChecklistForEmployee(selectedIdInit);

    document.getElementById('accKar').addEventListener('change', (e) => {
      renderChecklistForEmployee(e.target.value);
    });

    document.getElementById('btnAccCheckAll').addEventListener('click', () => {
      document.querySelectorAll('#accAppsChecklist .acc-chk').forEach((chk) => {
        chk.checked = true;
        const sel = document.querySelector(`[data-role-app="${chk.getAttribute('data-app')}"]`);
        if (sel) sel.disabled = false;
      });
    });

    document.getElementById('btnAccUncheckAll').addEventListener('click', () => {
      document.querySelectorAll('#accAppsChecklist .acc-chk').forEach((chk) => {
        chk.checked = false;
        const sel = document.querySelector(`[data-role-app="${chk.getAttribute('data-app')}"]`);
        if (sel) sel.disabled = true;
      });
    });

    document.getElementById('accessForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const empId = targetIdInit || document.getElementById('accKar').value;
      const items = apps.map((app) => {
        const chk = document.querySelector(`.acc-chk[data-app="${app.kode}"]`);
        const sel = document.querySelector(`[data-role-app="${app.kode}"]`);
        return {
          aplikasi: app.kode,
          peran: chk && chk.checked ? sel.value : 'CABUT'
        };
      });

      const btn = document.getElementById('btnSaveAcc');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
      try {
        const res = await callCore('saveAccessBatch', { id: empId, items }, { isWrite: true });
        if (!res.success) {
          toast(res.message, 'danger');
          return;
        }
        closeModal();
        toast(res.message, 'success');
        fetchAccessList(false);
      } catch (err) {
        toast(err.message, 'danger');
      } finally {
        btn.disabled = false;
      }
    });
  }

  // ==========================================================================
  // HALAMAN LOG AKTIVITAS (SUPERVISOR)
  // ==========================================================================
  async function renderLogs() {
    if (!Auth.isSupervisor()) {
      navigate('#/portal');
      return;
    }

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Log Aktivitas Sistem</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">Jejak perubahan data penting & hak akses (WIB)</div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="btnRefreshLogs">↻ Muat Ulang</button>
      </div>

      <div class="toolbar">
        <select id="logFilterApp" class="form-control" style="max-width:240px;">
          <option value="">Semua Aplikasi</option>
          <option value="matador-core" ${state.logFilterApp === 'matador-core' ? 'selected' : ''}>Matador Core</option>
          <option value="data-karyawan" ${state.logFilterApp === 'data-karyawan' ? 'selected' : ''}>Data Karyawan</option>
          <option value="ijin-cuti" ${state.logFilterApp === 'ijin-cuti' ? 'selected' : ''}>Ijin / Cuti</option>
          <option value="jadwal-shift" ${state.logFilterApp === 'jadwal-shift' ? 'selected' : ''}>Jadwal Shift</option>
          <option value="absensi-backup" ${state.logFilterApp === 'absensi-backup' ? 'selected' : ''}>Absensi Backup</option>
          <option value="stok-beverage" ${state.logFilterApp === 'stok-beverage' ? 'selected' : ''}>Stok Beverage</option>
          <option value="stok-consumable" ${state.logFilterApp === 'stok-consumable' ? 'selected' : ''}>Stok Consumable</option>
          <option value="petty-cash" ${state.logFilterApp === 'petty-cash' ? 'selected' : ''}>Petty Cash</option>
          <option value="monitoring-project" ${state.logFilterApp === 'monitoring-project' ? 'selected' : ''}>Monitoring Project</option>
        </select>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Waktu</th><th>ID Pelaku</th><th>Aplikasi</th><th>Aksi</th><th>Sebelum</th><th>Sesudah</th></tr>
          </thead>
          <tbody>
            ${state.logs.length === 0
              ? '<tr><td colspan="6" style="color:var(--text-muted);">Belum ada log atau sedang memuat...</td></tr>'
              : state.logs.map((l) => `
                <tr>
                  <td class="tabular" style="white-space:nowrap;">${formatWaktuWib(l.waktu)}</td>
                  <td><span class="id-pill">${esc(l.idPelaku)}</span></td>
                  <td>${esc(l.aplikasi)}</td>
                  <td><span class="badge badge-blue">${esc(l.aksi)}</span></td>
                  <td style="max-width:220px; word-break:break-word; font-size:0.78rem;">${esc(l.dataSebelum || '-')}</td>
                  <td style="max-width:220px; word-break:break-word; font-size:0.78rem;">${esc(l.dataSesudah || '-')}</td>
                </tr>
              `).join('')}
          </tbody>
        </table>
      </div>
    `);

    document.getElementById('logFilterApp').addEventListener('change', (e) => {
      state.logFilterApp = e.target.value;
      fetchLogs(false);
    });
    document.getElementById('btnRefreshLogs').addEventListener('click', () => fetchLogs(true));

    if (state.logs.length === 0) fetchLogs(false);
  }

  async function fetchLogs(showToast) {
    try {
      const res = await callCore('getLogs', { aplikasi: state.logFilterApp, limit: 150 });
      if (!res.success) {
        toast(res.message, 'danger');
        return;
      }
      state.logs = res.data || [];
      if (state.route === '#/log') renderLogs();
      if (showToast) toast('Log aktivitas diperbarui.', 'success');
    } catch (err) {
      if (showToast) toast(err.message, 'danger');
    }
  }

  // ==========================================================================
  // HALAMAN PENGATURAN PUSAT (SUPERVISOR)
  // ==========================================================================
  async function renderPengaturan() {
    if (!Auth.isSupervisor()) {
      navigate('#/portal');
      return;
    }

    const s = state.settings || {};
    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Pengaturan Matador Core</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">Konfigurasi global perusahaan, sesi, dan URL modul</div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="btnShareInstallLinkSup">📲 Link Pasang HP</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnOpenEndpointConfigSup">⚙️ Atur URL Server GAS</button>
        </div>
      </div>

      <form id="settingsForm" class="card" style="max-width:640px;">
        <div class="form-group">
          <label class="form-label" for="sCompany">Nama Perusahaan / Unit</label>
          <input type="text" id="sCompany" class="form-control" value="${esc(s.nama_perusahaan || 'Matador Operasional')}">
        </div>
        <div class="form-group">
          <label class="form-label" for="sSession">Masa Berlaku Sesi (Jam)</label>
          <input type="number" id="sSession" class="form-control tabular" min="1" max="8760" value="${esc(s.durasi_sesi_jam || '12')}">
          <div class="form-hint">Maksimal 8760 jam (1 tahun).</div>
        </div>
        <div class="form-group">
          <label class="form-label" for="sCuti">Jatah Cuti Tahunan (Hari)</label>
          <input type="number" id="sCuti" class="form-control tabular" min="0" max="60" value="${esc(s.jatah_cuti_tahunan || '12')}">
        </div>
        <div class="form-group">
          <label class="form-label" for="sBentrok">Batas Peringatan Bentrok Cuti per Tim</label>
          <input type="number" id="sBentrok" class="form-control tabular" min="1" max="20" value="${esc(s.batas_bentrok_cuti || '2')}">
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="sLat">Latitude Lokasi Kerja</label>
            <input type="text" id="sLat" class="form-control tabular" value="${esc(s.lokasi_kerja_lat || '')}" placeholder="-6.200000">
          </div>
          <div class="form-group">
            <label class="form-label" for="sLng">Longitude Lokasi Kerja</label>
            <input type="text" id="sLng" class="form-control tabular" value="${esc(s.lokasi_kerja_lng || '')}" placeholder="106.816666">
          </div>
          <div class="form-group">
            <label class="form-label" for="sRad">Radius (meter)</label>
            <input type="number" id="sRad" class="form-control tabular" min="10" max="200" value="${esc(Math.min(200, Math.max(10, Number(s.radius_lokasi_meter || 150))))}">
            <div class="form-hint">Maksimal 200 meter dari lokasi kantor; absen di luar radius akan diberi peringatan.</div>
          </div>
        </div>
        <button type="submit" class="btn btn-primary" id="btnSaveSet">Simpan Pengaturan</button>
      </form>
    `);

    document.getElementById('btnShareInstallLinkSup')?.addEventListener('click', showShareInstallLinkModal);
    document.getElementById('btnOpenEndpointConfigSup')?.addEventListener('click', showEndpointConfigModal);

    document.getElementById('settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSaveSet');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
      try {
        const res = await callCore('saveSettings', {
          settings: {
            nama_perusahaan: document.getElementById('sCompany').value.trim(),
            durasi_sesi_jam: document.getElementById('sSession').value.trim(),
            jatah_cuti_tahunan: document.getElementById('sCuti').value.trim(),
            batas_bentrok_cuti: document.getElementById('sBentrok').value.trim(),
            lokasi_kerja_lat: document.getElementById('sLat').value.trim(),
            lokasi_kerja_lng: document.getElementById('sLng').value.trim(),
            radius_lokasi_meter: String(Math.min(200, Math.max(10, Math.round(Number(document.getElementById('sRad').value.trim()) || 150))))
          }
        }, { isWrite: true });
        if (!res.success) {
          toast(res.message, 'danger');
          return;
        }
        state.settings = res.data;
        if (res.data && res.data.nama_perusahaan) {
          cacheCompanyName(res.data.nama_perusahaan);
        }
        toast('Pengaturan berhasil disimpan.', 'success');
        renderPengaturan();
      } catch (err) {
        toast(err.message, 'danger');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Simpan Pengaturan';
      }
    });

    if (!state.settings) {
      callCore('getSettings', {}).then((res) => {
        if (res.success) {
          state.settings = res.data;
          if (state.route === '#/pengaturan') renderPengaturan();
        }
      }).catch(() => {});
    }
  }

  // ==========================================================================
  // HALAMAN PROFIL & KEAMANAN
  // ==========================================================================
  function renderProfil() {
    const user = Auth.getUser() || {};
    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Profil & Keamanan Akun</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">Kelola nomor kontak dan PIN masuk Anda</div>
        </div>
      </div>

      <div style="display:grid; gap:16px; max-width:640px;">
        <div class="card">
          <h3 style="font-size:1rem; margin-bottom:12px;">Informasi Karyawan</h3>
          <div style="display:grid; gap:8px; font-size:0.9rem;">
            <div><strong>ID Karyawan:</strong> <span class="id-pill">${esc(user.id)}</span></div>
            <div><strong>Nama:</strong> ${esc(user.nama)}</div>
            <div><strong>Jabatan / Divisi:</strong> ${esc(user.jabatan)} · ${esc(user.divisi)}</div>
            <div><strong>Jenis Kelamin:</strong> ${esc(user.jenisKelamin || '-')}</div>
            <div><strong>Tanggal Lahir:</strong> ${user.tanggalLahir ? formatTanggalId(user.tanggalLahir) : '-'}</div>
            <div><strong>Tanggal Masuk:</strong> ${formatTanggalId(user.tanggalMasuk)}</div>
          </div>

          <form id="profileHpForm" style="margin-top:14px; padding-top:14px; border-top:1px solid var(--border-color);">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div class="form-group">
                <label class="form-label" for="pNoHp">Nomor HP</label>
                <input type="tel" id="pNoHp" class="form-control tabular" value="${esc(user.noHp || '')}" placeholder="08xxxxxxxxxx">
              </div>
              <div class="form-group">
                <label class="form-label" for="pNoDarurat">Nomor Darurat</label>
                <input type="tel" id="pNoDarurat" class="form-control tabular" value="${esc(user.noDarurat || '')}" placeholder="08xxxxxxxxxx">
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-sm" id="btnSaveHp">Perbarui Kontak</button>
          </form>
        </div>

        <div class="card">
          <h3 style="font-size:1rem; margin-bottom:12px;">Ganti PIN (6 digit)</h3>
          <form id="changePinForm">
            <div class="form-group">
              <label class="form-label" for="pOldPin">PIN Lama</label>
              <input type="password" id="pOldPin" class="form-control tabular" inputmode="numeric" maxlength="6" required>
            </div>
            <div class="form-group">
              <label class="form-label" for="pNewPin">PIN Baru (6 digit angka)</label>
              <input type="password" id="pNewPin" class="form-control tabular" inputmode="numeric" maxlength="6" required>
            </div>
            <button type="submit" class="btn btn-primary btn-sm" id="btnSavePin">Ubah PIN</button>
          </form>
        </div>

        <div class="card" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <strong>Tampilan & Sesi</strong>
            <div style="font-size:0.82rem; color:var(--text-muted);">Atur mode terang/gelap atau keluar dari semua perangkat</div>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="btnProfTheme">${state.theme === 'dark' ? '☀️ Terang' : '🌙 Gelap'}</button>
            <button type="button" class="btn btn-danger btn-sm" id="btnProfLogout">Keluar Sesi</button>
          </div>
        </div>
      </div>
    `);

    document.getElementById('profileHpForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const noHp = document.getElementById('pNoHp').value.trim();
      const noDarurat = document.getElementById('pNoDarurat').value.trim();
      const btn = document.getElementById('btnSaveHp');
      btn.disabled = true;
      try {
        const res = await callKaryawan('updateMyProfile', { noHp, noDarurat }, { isWrite: true });
        if (!res.success) {
          toast(res.message, 'danger');
          return;
        }
        const curUser = Auth.getUser();
        curUser.noHp = noHp;
        curUser.noDarurat = noDarurat;
        localStorage.setItem('matador:v1:user', JSON.stringify(curUser));
        toast(res.message, 'success');
      } catch (err) {
        toast(err.message, 'danger');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('changePinForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pinLama = document.getElementById('pOldPin').value.trim();
      const pinBaru = document.getElementById('pNewPin').value.trim();
      if (!/^\d{6}$/.test(pinBaru)) {
        toast('PIN baru harus tepat 6 digit angka.', 'warning');
        return;
      }
      const btn = document.getElementById('btnSavePin');
      btn.disabled = true;
      try {
        const res = await callCore('changeMyPin', { pinLama, pinBaru }, { isWrite: true });
        if (!res.success) {
          toast(res.message, 'danger');
          return;
        }
        e.target.reset();
        toast(res.message, 'success');
      } catch (err) {
        toast(err.message, 'danger');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('btnProfTheme').addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      renderProfil();
    });
    document.getElementById('btnProfLogout').addEventListener('click', handleLogout);
  }

  async function handleLogout() {
    try {
      await callCore('logout', {});
    } catch (e) {}
    Auth.clearSession();
    state.karyawanList = [];
    state.leaders = [];
    state.karyawanRole = '';
    state.accessData = null;
    state.logs = [];
    state.settings = null;
    state.summary = null;
    toast('Anda telah keluar.', 'info');
    navigate('#/login');
  }

  // ==========================================================================
  // RENDER UTAMA & EVENT GLOBAL
  // ==========================================================================
  function renderApp() {
    const hash = window.location.hash || '#/portal';
    if (!Auth.isLoggedIn()) {
      state.route = '#/login';
      renderLogin();
      return;
    }

    if (hash === '#/login') {
      navigate('#/portal');
      return;
    }

    state.route = hash;
    const sharedDeps = {
      renderShell,
      callCuti,
      callShift,
      callAbsensi,
      callStok,
      callPettyCash,
      callProject,
      Store,
      Auth,
      toast,
      openModal,
      closeModal,
      formatTanggalId,
      Export
    };
    switch (hash) {
      case '#/cuti':
        window.MatadorCuti.render(sharedDeps);
        break;
      case '#/shift':
        window.MatadorShift.render(sharedDeps);
        break;
      case '#/absensi':
        window.MatadorAbsensi.render(sharedDeps);
        break;
      case '#/stok-beverage':
        window.MatadorStok.render(sharedDeps, 'stok-beverage');
        break;
      case '#/stok-consumable':
        window.MatadorStok.render(sharedDeps, 'stok-consumable');
        break;
      case '#/petty-cash':
        window.MatadorPettyCash.render(sharedDeps);
        break;
      case '#/project':
        window.MatadorProject.render(sharedDeps);
        break;
      case '#/karyawan':
        renderKaryawan();
        break;
      case '#/hak-akses':
        renderHakAkses();
        break;
      case '#/log':
        renderLogs();
        break;
      case '#/pengaturan':
        renderPengaturan();
        break;
      case '#/profil':
        renderProfil();
        break;
      case '#/portal':
      default:
        state.route = '#/portal';
        renderPortal();
        break;
    }
  }

  function getInstallLinkUrl() {
    return `${window.location.origin}${window.location.pathname}?install=1`;
  }

  function showShareInstallLinkModal() {
    const link = getInstallLinkUrl();
    const waText = `Halo tim, silakan pasang aplikasi Matador di HP dengan membuka link ini melalui Google Chrome (Android) atau Safari (iPhone):\n${link}`;
    openModal(
      'Bagikan Link Pasang Matador di HP',
      `
      <div class="alert alert-info" style="margin-bottom:12px;">
        Bagikan link di bawah ke grup WhatsApp karyawan. Saat link dibuka di HP, layar pemasangan aplikasi akan langsung terbuka otomatis.
      </div>
      <div class="form-group">
        <label class="form-label" for="shareInstallUrlInput">Link Khusus Instalasi</label>
        <input type="text" id="shareInstallUrlInput" class="form-control" value="${esc(link)}" readonly>
      </div>
      <div class="form-group">
        <label class="form-label" for="shareInstallWaMsg">Contoh Pesan untuk Grup WhatsApp</label>
        <textarea id="shareInstallWaMsg" class="form-control" rows="3" readonly>${esc(waText)}</textarea>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" id="btnCopyShareWa" style="flex:1;">📋 Salin Pesan &amp; Link</button>
        <button type="button" class="btn btn-secondary" id="btnCopyShareUrlOnly">🔗 Salin Link Saja</button>
        <a class="btn btn-secondary" href="https://wa.me/?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener">💬 Kirim WA</a>
      </div>
      `
    );

    document.getElementById('btnCopyShareWa').addEventListener('click', () => {
      navigator.clipboard?.writeText(waText);
      toast('Pesan dan link instalasi disalin!', 'success');
    });
    document.getElementById('btnCopyShareUrlOnly').addEventListener('click', () => {
      navigator.clipboard?.writeText(link);
      toast('Link instalasi disalin!', 'success');
    });
  }

  function clearInstallQueryParam() {
    if (window.location.search.includes('install=')) {
      try {
        window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash || ''}`);
      } catch (e) {}
    }
  }

  function openInstallGuideModal() {
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const isInApp = /WhatsApp|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent);
    const link = getInstallLinkUrl();

    openModal(
      'Pasang Aplikasi Matador di HP',
      `
      <div id="installPromptReadyBox" class="card" style="background:rgba(37,99,235,0.08); border-color:rgba(37,99,235,0.28); margin-bottom:12px; display:${state.installPrompt ? 'block' : 'none'};">
        <div style="font-weight:700; margin-bottom:6px;">Siap Dipasang di Perangkat Ini!</div>
        <div style="font-size:0.86rem; color:var(--text-muted); margin-bottom:10px;">Tekan tombol di bawah untuk langsung menambahkan ikon Matador ke layar utama HP Anda.</div>
        <button type="button" class="btn btn-primary" id="btnModalInstallNow" style="width:100%;">📲 Pasang Aplikasi Sekarang</button>
      </div>

      ${isInApp ? `
        <div class="alert alert-warning" style="margin-bottom:12px;">
          <strong>Link dibuka dari dalam aplikasi (WhatsApp/IG).</strong> Tekan menu <strong>⋮</strong> atau ikon bagikan lalu pilih <strong>Buka di Chrome / Safari</strong> agar instalasi dapat berjalan.
          <div style="margin-top:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="btnCopyLinkInApp">📋 Salin Link untuk Chrome/Safari</button>
          </div>
        </div>
      ` : `
        <div class="alert alert-info" style="margin-bottom:12px;">
          ${state.installPrompt
            ? 'Atau pasang manual lewat menu browser jika dialog tidak muncul.'
            : 'Ikuti 3 langkah singkat di bawah ini untuk menambahkan Matador ke layar utama HP Anda:'}
        </div>
      `}

      ${isIos ? `
        <div class="card" style="background:var(--bg-subtle); margin-bottom:10px;">
          <strong>Untuk iPhone / iPad (Safari):</strong>
          <ol style="margin:8px 0 0 18px; padding:0; display:grid; gap:6px; font-size:0.9rem;">
            <li>Tekan tombol <strong>Bagikan / Share</strong> (ikon kotak dengan panah ke atas di bagian bawah Safari).</li>
            <li>Pilih <strong>Tambahkan ke Layar Utama</strong> (<em>Add to Home Screen</em>).</li>
            <li>Tekan <strong>Tambah</strong> (<em>Add</em>) di kanan atas.</li>
          </ol>
        </div>
      ` : `
        <div class="card" style="background:var(--bg-subtle); margin-bottom:10px;">
          <strong>Untuk Android (Google Chrome / Edge):</strong>
          <ol style="margin:8px 0 0 18px; padding:0; display:grid; gap:6px; font-size:0.9rem;">
            <li>Tekan tombol menu titik tiga <strong>⋮</strong> di pojok kanan atas browser.</li>
            <li>Pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Instal aplikasi</strong>.</li>
            <li>Tekan <strong>Instal</strong> / <strong>Tambahkan</strong> untuk memunculkan ikon Matador di HP.</li>
          </ol>
        </div>
      `}
      `
    );

    document.getElementById('btnModalInstallNow')?.addEventListener('click', async () => {
      if (!state.installPrompt) return;
      state.installPrompt.prompt();
      const { outcome } = await state.installPrompt.userChoice;
      if (outcome === 'accepted') {
        state.installPrompt = null;
        clearInstallQueryParam();
        closeModal();
        renderApp();
      }
    });

    document.getElementById('btnCopyLinkInApp')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(link);
      toast('Link disalin. Buka Google Chrome/Safari lalu tempelkan.', 'success');
    });
  }

  async function triggerPwaInstall() {
    if (state.installPrompt) {
      state.installPrompt.prompt();
      const { outcome } = await state.installPrompt.userChoice;
      if (outcome === 'accepted') {
        state.installPrompt = null;
        clearInstallQueryParam();
        renderApp();
      }
      return;
    }
    openInstallGuideModal();
  }

  // Inisialisasi PWA, Offline Detector, Theme & Router
  applyTheme(state.theme);

  window.addEventListener('hashchange', renderApp);
  window.addEventListener('matador:unauthorized', () => {
    Auth.clearSession();
    toast('Sesi berakhir. Silakan login kembali.', 'warning');
    navigate('#/login');
  });

  const updateOfflineUi = () => {
    const banner = document.getElementById('offlineBanner');
    if (banner) banner.classList.toggle('hidden', navigator.onLine);
  };
  window.addEventListener('online', updateOfflineUi);
  window.addEventListener('offline', updateOfflineUi);
  updateOfflineUi();

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.installPrompt = e;
    const btnTop = document.getElementById('btnInstallTop');
    const btnLogin = document.getElementById('btnInstallLogin');
    const promptBox = document.getElementById('installPromptReadyBox');
    if (btnTop) btnTop.style.display = 'inline-flex';
    if (btnLogin) btnLogin.style.display = 'inline-flex';
    if (promptBox) promptBox.style.display = 'block';
  });

  if ('serviceWorker' in navigator) {
    let swRefreshed = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!swRefreshed) {
        swRefreshed = true;
        window.location.reload();
      }
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    });
  }

  renderApp();

  if (new URLSearchParams(window.location.search).get('install') === '1' || window.location.hash === '#/install') {
    if (isStandaloneMode()) {
      clearInstallQueryParam();
      toast('Aplikasi Matador sudah terpasang di HP ini.', 'success');
    } else {
      setTimeout(() => openInstallGuideModal(), 150);
    }
  }
})();
