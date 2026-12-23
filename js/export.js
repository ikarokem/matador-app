/**
 * Utilitas Impor & Ekspor Excel (.xlsx) / CSV / PDF
 * Menjamin kolom ID Karyawan & ID Leader bertipe TEKS ('@')
 * agar angka nol di depan tidak hilang dan LOOKUP Excel tetap akurat.
 */
window.MatadorExport = (() => {
  const XLSX_CDN = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
  let _xlsxLoading = null;

  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (_xlsxLoading) return _xlsxLoading;
    _xlsxLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = XLSX_CDN;
      s.onload = () => resolve(window.XLSX);
      s.onerror = () => reject(new Error('Gagal memuat modul Excel. Gunakan format CSV atau periksa internet.'));
      document.head.appendChild(s);
    });
    return _xlsxLoading;
  }

  async function exportKaryawanXlsx(rows, filename = 'Data_Karyawan_Matador.xlsx') {
    const XLSX = await loadXlsx();
    const headers = ['ID', 'Nama', 'Jabatan', 'Divisi', 'Jenis Kelamin', 'Tanggal Lahir', 'ID Leader', 'No. HP', 'No. Darurat', 'Status Aktif', 'Tanggal Masuk'];
    const aoa = [headers];
    rows.forEach((r) => {
      aoa.push([
        String(r.id || ''),
        String(r.nama || ''),
        String(r.jabatan || ''),
        String(r.divisi || ''),
        String(r.jenisKelamin || ''),
        String(r.tanggalLahir || ''),
        String(r.idLeader || ''),
        String(r.noHp || ''),
        String(r.noDarurat || ''),
        String(r.statusAktif || ''),
        String(r.tanggalMasuk || '')
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Paksa kolom ID (0), ID Leader (6), No. HP (7), No. Darurat (8) bertipe teks '@'
    const textCols = [0, 6, 7, 8];
    for (let r = 0; r < aoa.length; r++) {
      textCols.forEach((c) => {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (ws[addr]) {
          ws[addr].t = 's';
          ws[addr].v = String(aoa[r][c]);
          ws[addr].z = '@';
        }
      });
    }
    ws['!cols'] = [
      { wch: 12 }, { wch: 24 }, { wch: 18 }, { wch: 16 },
      { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 16 },
      { wch: 16 }, { wch: 12 }, { wch: 14 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Karyawan');
    XLSX.writeFile(wb, filename);
  }

  function exportCsv(headers, rows, filename) {
    const escapeCsv = (val) => {
      const s = String(val === undefined || val === null ? '' : val);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [headers.map(escapeCsv).join(',')];
    rows.forEach((r) => lines.push(r.map(escapeCsv).join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function downloadImportTemplate() {
    const sample = [
      {
        id: '00000101',
        nama: 'Budi Santoso',
        jabatan: 'Barista',
        divisi: 'Operasional',
        jenisKelamin: 'Laki-laki',
        tanggalLahir: '1994-05-15',
        idLeader: '00000001',
        noHp: '081234567890',
        noDarurat: '081987654321',
        statusAktif: 'Aktif',
        tanggalMasuk: '2026-12-01'
      }
    ];
    try {
      await exportKaryawanXlsx(sample, 'Template_Impor_Karyawan_Matador.xlsx');
    } catch (e) {
      exportCsv(
        ['ID', 'Nama', 'Jabatan', 'Divisi', 'Jenis Kelamin', 'Tanggal Lahir', 'ID Leader', 'No. HP', 'No. Darurat', 'Status Aktif', 'Tanggal Masuk'],
        [['00000101', 'Budi Santoso', 'Barista', 'Operasional', 'Laki-laki', '1994-05-15', '00000001', '081234567890', '081987654321', 'Aktif', '2026-12-01']],
        'Template_Impor_Karyawan_Matador.csv'
      );
    }
  }

  function parseCsvText(text) {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter((l) => l.trim() !== '');
    if (lines.length < 2) return [];
    const parseLine = (line) => {
      const res = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"'; i++;
        } else if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          res.push(cur.trim()); cur = '';
        } else {
          cur += ch;
        }
      }
      res.push(cur.trim());
      return res;
    };
    const headers = parseLine(lines[0]);
    return lines.slice(1).map((line) => {
      const vals = parseLine(line);
      const obj = {};
      headers.forEach((h, i) => { obj[h] = vals[i] !== undefined ? vals[i] : ''; });
      return obj;
    });
  }

  async function parseImportFile(file) {
    const name = file.name.toLowerCase();
    let rawObjects = [];

    if (name.endsWith('.csv')) {
      const text = await file.text();
      rawObjects = parseCsvText(text);
    } else {
      const XLSX = await loadXlsx();
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', raw: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      rawObjects = XLSX.utils.sheet_to_json(ws, { raw: false, defval: '' });
    }

    const pick = (obj, keys) => {
      const foundKey = Object.keys(obj).find((k) => keys.includes(k.trim().toLowerCase()));
      return foundKey ? String(obj[foundKey] || '').trim() : '';
    };

    return rawObjects.map((row) => ({
      id: pick(row, ['id', 'id karyawan', 'id_karyawan']),
      nama: pick(row, ['nama', 'nama lengkap']),
      jabatan: pick(row, ['jabatan']),
      divisi: pick(row, ['divisi', 'tim']),
      jenisKelamin: pick(row, ['jenis kelamin', 'jenis_kelamin', 'gender', 'kelamin']),
      tanggalLahir: pick(row, ['tanggal lahir', 'tgl lahir', 'tanggal_lahir', 'tgl_lahir']),
      idLeader: pick(row, ['id leader', 'id_leader', 'leader']),
      noHp: pick(row, ['no. hp', 'no hp', 'hp', 'telepon']),
      noDarurat: pick(row, ['no. darurat', 'no darurat', 'no_darurat', 'kontak darurat', 'telepon darurat']),
      statusAktif: pick(row, ['status aktif', 'status']) || 'Aktif',
      tanggalMasuk: pick(row, ['tanggal masuk', 'tgl masuk', 'tanggal_masuk'])
    }));
  }

  async function exportRekapCutiXlsx(rows, filename = 'Rekap_Cuti_Matador.xlsx') {
    const XLSX = await loadXlsx();
    const headers = ['ID', 'Nama', 'Jabatan', 'Divisi', 'Tahun', 'Jatah', 'Terpakai', 'Sisa', 'Cuti', 'Sakit', 'Ijin', 'Khusus', 'Total Hari'];
    const aoa = [headers];
    rows.forEach((r) => {
      aoa.push([
        String(r.id || ''),
        String(r.nama || ''),
        String(r.jabatan || ''),
        String(r.divisi || ''),
        Number(r.tahun || 0),
        Number(r.jatah || 0),
        Number(r.terpakai || 0),
        Number(r.sisa || 0),
        Number(r.hariCuti || 0),
        Number(r.hariSakit || 0),
        Number(r.hariIjin || 0),
        Number(r.hariKhusus || 0),
        Number(r.totalHari || 0)
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    for (let r = 0; r < aoa.length; r++) {
      const addr = XLSX.utils.encode_cell({ r, c: 0 });
      if (ws[addr]) {
        ws[addr].t = 's';
        ws[addr].v = String(aoa[r][0]);
        ws[addr].z = '@';
      }
    }
    ws['!cols'] = [
      { wch: 12 }, { wch: 24 }, { wch: 16 }, { wch: 14 },
      { wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 8 },
      { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 10 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'RekapCuti');
    XLSX.writeFile(wb, filename);
  }

  async function parseFingerprintFile(file, options = {}) {
    const res = await convertFingerprintInput(file, options);
    return res.rows;
  }

  function detectDelimiter(lines) {
    const sample = lines.slice(0, 5).join('\n');
    const tabCount = (sample.match(/\t/g) || []).length;
    const semiCount = (sample.match(/;/g) || []).length;
    const commaCount = (sample.match(/,/g) || []).length;
    if (tabCount > 0 && tabCount >= semiCount && tabCount >= commaCount) return '\t';
    if (semiCount > commaCount) return ';';
    return ',';
  }

  function parseDelimitedMatrix(text) {
    const lines = String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((l) => l.trim() !== '');
    if (lines.length === 0) return [];
    const delim = detectDelimiter(lines);
    const parseLine = (line) => {
      if (delim === '\t') return line.split('\t').map((c) => c.trim());
      const res = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"'; i++;
        } else if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === delim && !inQuotes) {
          res.push(cur.trim()); cur = '';
        } else {
          cur += ch;
        }
      }
      res.push(cur.trim());
      return res;
    };
    return lines.map(parseLine);
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function parseTimeStr(val, XLSX) {
    if (val === undefined || val === null || val === '') return '';
    if (typeof val === 'number' && !isNaN(val)) {
      if (XLSX && XLSX.SSF && XLSX.SSF.parse_date_code) {
        const dc = XLSX.SSF.parse_date_code(val);
        if (dc) return `${pad2(dc.H || 0)}:${pad2(dc.M || 0)}:${pad2(dc.S || 0)}`;
      }
      const totalSec = Math.round((val % 1) * 86400);
      const h = Math.floor(totalSec / 3600) % 24;
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
      return `${pad2(val.getHours())}:${pad2(val.getMinutes())}:${pad2(val.getSeconds())}`;
    }
    const s = String(val).trim();
    const m = s.match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*(AM|PM))?$/i);
    if (!m) return s;
    let hh = Number(m[1]);
    const mm = Number(m[2]);
    const ss = Number(m[3] || 0);
    const ap = (m[4] || '').toUpperCase();
    if (ap === 'PM' && hh < 12) hh += 12;
    if (ap === 'AM' && hh === 12) hh = 0;
    if (hh > 23 || mm > 59 || ss > 59) return s;
    return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
  }

  function parseDateTimeParts(val, dateOrder = 'DMY', XLSX = null) {
    if (val === undefined || val === null || val === '') return null;
    if (typeof val === 'number' && !isNaN(val)) {
      let y, mo, d, H, M, S;
      if (XLSX && XLSX.SSF && XLSX.SSF.parse_date_code) {
        const dc = XLSX.SSF.parse_date_code(val);
        if (!dc || !dc.y) return null;
        ({ y, m: mo, d, H, M, S } = dc);
      } else {
        const dt = new Date(Math.round((val - 25569) * 86400 * 1000));
        if (isNaN(dt.getTime())) return null;
        y = dt.getUTCFullYear();
        mo = dt.getUTCMonth() + 1;
        d = dt.getUTCDate();
        H = dt.getUTCHours();
        M = dt.getUTCMinutes();
        S = dt.getUTCSeconds();
      }
      return {
        date: `${y}-${pad2(mo)}-${pad2(d)}`,
        time: `${pad2(H || 0)}:${pad2(M || 0)}:${pad2(S || 0)}`,
        seconds: (H || 0) * 3600 + (M || 0) * 60 + (S || 0)
      };
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
      const H = val.getHours();
      const M = val.getMinutes();
      const S = val.getSeconds();
      return {
        date: `${val.getFullYear()}-${pad2(val.getMonth() + 1)}-${pad2(val.getDate())}`,
        time: `${pad2(H)}:${pad2(M)}:${pad2(S)}`,
        seconds: H * 3600 + M * 60 + S
      };
    }

    const s = String(val).trim();
    let y, mo, d, H = 0, M = 0, S = 0, ap = '';
    const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*(AM|PM))?)?$/i);
    if (iso) {
      y = Number(iso[1]);
      mo = Number(iso[2]);
      d = Number(iso[3]);
      if (iso[4] !== undefined) {
        H = Number(iso[4]); M = Number(iso[5]); S = Number(iso[6] || 0); ap = (iso[7] || '').toUpperCase();
      }
    } else {
      const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*(AM|PM))?)?$/i);
      if (!dmy) return null;
      const p1 = Number(dmy[1]);
      const p2 = Number(dmy[2]);
      y = Number(dmy[3]);
      if (y < 100) y += 2000;
      if (p1 > 12) {
        d = p1; mo = p2;
      } else if (p2 > 12) {
        mo = p1; d = p2;
      } else if (dateOrder === 'MDY') {
        mo = p1; d = p2;
      } else {
        d = p1; mo = p2;
      }
      if (dmy[4] !== undefined) {
        H = Number(dmy[4]); M = Number(dmy[5]); S = Number(dmy[6] || 0); ap = (dmy[7] || '').toUpperCase();
      }
    }

    if (ap === 'PM' && H < 12) H += 12;
    if (ap === 'AM' && H === 12) H = 0;
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || H > 23 || M > 59 || S > 59) return null;
    return {
      date: `${y}-${pad2(mo)}-${pad2(d)}`,
      time: `${pad2(H)}:${pad2(M)}:${pad2(S)}`,
      seconds: H * 3600 + M * 60 + S
    };
  }

  async function readFingerprintMatrix(input) {
    if (input && typeof input === 'object' && typeof input.text === 'string') {
      return { matrix: parseDelimitedMatrix(input.text), XLSX: window.XLSX || null };
    }
    const name = (input.name || '').toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.txt')) {
      return { matrix: parseDelimitedMatrix(await input.text()), XLSX: window.XLSX || null };
    }
    const XLSX = await loadXlsx();
    const wb = XLSX.read(await input.arrayBuffer(), { type: 'array', raw: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    return { matrix, XLSX };
  }

  function convertFingerprintMatrix(matrix, XLSX, options = {}) {
    const dateOrder = options.dateOrder === 'MDY' ? 'MDY' : 'DMY';
    const cutoffStr = options.cutoffTime || '12:00';
    const [ch, cm] = cutoffStr.split(':').map(Number);
    const cutoffSeconds = ((isNaN(ch) ? 12 : ch) * 3600) + ((isNaN(cm) ? 0 : cm) * 60);
    const dedupSec = Math.max(0, Number(options.dedupMinutes ?? 30)) * 60;

    const nonEmpty = (matrix || []).filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));
    if (nonEmpty.length === 0) {
      return { mode: 'EMPTY', rawCount: 0, dupMergedCount: 0, invalidCount: 0, rows: [] };
    }

    const ID_KEYS = ['id', 'id karyawan', 'id_karyawan', 'nik', 'pin', 'no id', 'no. id', 'emp id', 'user id'];
    const NAMA_KEYS = ['nama', 'name', 'nama karyawan', 'nama lengkap'];
    const WAKTU_KEYS = ['waktu', 'time', 'date/time', 'datetime', 'tanggal waktu', 'tanggal/waktu', 'scan', 'scan time', 'timestamp'];
    const TGL_KEYS = ['tanggal', 'tgl', 'date'];
    const MASUK_KEYS = ['jam masuk', 'masuk', 'clock in', 'in', 'masuk (fp)', 'jam masuk (fp)'];
    const PULANG_KEYS = ['jam pulang', 'pulang', 'clock out', 'out', 'pulang (fp)', 'jam pulang (fp)'];
    const STATUS_KEYS = ['status scan', 'status'];
    const JAM_KEYS = ['jam', 'clock', 'pukul'];

    let headerIdx = -1;
    for (let i = 0; i < Math.min(10, nonEmpty.length); i++) {
      const cols = nonEmpty[i].map((c) => String(c ?? '').trim().toLowerCase());
      const hasId = cols.some((c) => ID_KEYS.includes(c));
      const hasTimeOrDate = cols.some((c) => WAKTU_KEYS.includes(c) || TGL_KEYS.includes(c) || MASUK_KEYS.includes(c));
      if (hasId && hasTimeOrDate) {
        headerIdx = i;
        break;
      }
    }

    let headers = [];
    let dataRows = [];
    if (headerIdx !== -1) {
      headers = nonEmpty[headerIdx].map((c) => String(c ?? '').trim().toLowerCase());
      dataRows = nonEmpty.slice(headerIdx + 1);
    } else {
      // Tanpa baris header: deteksi pola tempelan langsung (NIK | Nama | Waktu) atau (NIK | Waktu)
      const first = nonEmpty[0];
      const looksLikeId = /^\d{4,12}$/.test(String(first[0] ?? '').trim());
      if (looksLikeId && first.length >= 3 && parseDateTimeParts(first[2], dateOrder, XLSX)) {
        headers = ['nik', 'nama', 'waktu'];
        dataRows = nonEmpty;
      } else if (looksLikeId && first.length === 2 && parseDateTimeParts(first[1], dateOrder, XLSX)) {
        headers = ['nik', 'waktu'];
        dataRows = nonEmpty;
      } else {
        return { mode: 'UNKNOWN', rawCount: 0, dupMergedCount: 0, invalidCount: nonEmpty.length, rows: [] };
      }
    }

    const findCol = (keys) => headers.findIndex((h) => keys.includes(h));
    const idxId = findCol(ID_KEYS);
    const idxNama = findCol(NAMA_KEYS);
    const idxWaktu = findCol(WAKTU_KEYS);
    const idxTgl = findCol(TGL_KEYS);
    const idxMasuk = findCol(MASUK_KEYS);
    const idxPulang = findCol(PULANG_KEYS);
    const idxStatus = findCol(STATUS_KEYS);
    const idxJam = findCol(JAM_KEYS);

    const sortByNama = (arr) => arr.sort((a, b) => {
      const na = String(a.nama || a.idKaryawan || '');
      const nb = String(b.nama || b.idKaryawan || '');
      return na.localeCompare(nb, 'id', { sensitivity: 'base' })
        || String(a.idKaryawan || '').localeCompare(String(b.idKaryawan || ''))
        || String(a.tanggal || '').localeCompare(String(b.tanggal || ''));
    });

    // Format Matador (sudah memiliki kolom Tanggal + Masuk/Pulang)
    if (idxTgl !== -1 && (idxMasuk !== -1 || idxPulang !== -1)) {
      const rows = [];
      let invalidCount = 0;
      dataRows.forEach((r) => {
        const idKaryawan = String(r[idxId] ?? '').trim();
        const dt = parseDateTimeParts(r[idxTgl], dateOrder, XLSX);
        const tanggal = dt ? dt.date : String(r[idxTgl] ?? '').trim();
        if (!tanggal || !idKaryawan) { invalidCount++; return; }
        const jamMasuk = idxMasuk !== -1 ? parseTimeStr(r[idxMasuk], XLSX) : '';
        const jamPulang = idxPulang !== -1 ? parseTimeStr(r[idxPulang], XLSX) : '';
        const rawStatus = idxStatus !== -1 ? String(r[idxStatus] ?? '').trim().toLowerCase() : '';
        if (rawStatus === 'hanya manual' && !jamMasuk && !jamPulang) return;
        if (!jamMasuk && !jamPulang) return;
        const nama = idxNama !== -1 ? String(r[idxNama] ?? '').trim() : '';
        let statusScan = 'Kosong';
        if (jamMasuk && jamPulang) statusScan = 'Lengkap';
        else if (jamMasuk) statusScan = 'Hanya Masuk';
        else if (jamPulang) statusScan = 'Hanya Pulang';
        rows.push({ tanggal, idKaryawan, nama, jamMasuk, jamPulang, jumlahScan: (jamMasuk ? 1 : 0) + (jamPulang ? 1 : 0), statusScan });
      });
      sortByNama(rows);
      return { mode: 'MATADOR', rawCount: dataRows.length, dupMergedCount: 0, invalidCount, rows };
    }

    // Format Log Mentah Mesin Fingerprint (NIK, Nama, Waktu) atau (NIK, Tanggal, Jam)
    if (idxId === -1 || (idxWaktu === -1 && (idxTgl === -1 || idxJam === -1))) {
      return { mode: 'UNKNOWN', rawCount: 0, dupMergedCount: 0, invalidCount: dataRows.length, rows: [] };
    }

    const grouped = {};
    let rawCount = 0;
    let invalidCount = 0;

    dataRows.forEach((r) => {
      const idKaryawan = String(r[idxId] ?? '').trim();
      if (!idKaryawan) { invalidCount++; return; }
      let parsedDt = null;
      if (idxWaktu !== -1) {
        parsedDt = parseDateTimeParts(r[idxWaktu], dateOrder, XLSX);
      } else {
        const dPart = parseDateTimeParts(r[idxTgl], dateOrder, XLSX);
        const tStr = parseTimeStr(r[idxJam], XLSX);
        const tm = tStr.match(/^(\d{2}):(\d{2}):(\d{2})$/);
        if (dPart && tm) {
          parsedDt = {
            date: dPart.date,
            time: tStr,
            seconds: Number(tm[1]) * 3600 + Number(tm[2]) * 60 + Number(tm[3])
          };
        }
      }
      if (!parsedDt) { invalidCount++; return; }
      rawCount++;
      const nama = idxNama !== -1 ? String(r[idxNama] ?? '').trim() : '';
      const key = `${parsedDt.date}::${idKaryawan}`;
      if (!grouped[key]) {
        grouped[key] = { tanggal: parsedDt.date, idKaryawan, nama, taps: [] };
      } else if (!grouped[key].nama && nama) {
        grouped[key].nama = nama;
      }
      grouped[key].taps.push({ seconds: parsedDt.seconds, time: parsedDt.time });
    });

    let dupMergedCount = 0;
    const rows = Object.keys(grouped).sort().map((key) => {
      const g = grouped[key];
      const sorted = g.taps.slice().sort((a, b) => a.seconds - b.seconds);
      const clusters = [];
      sorted.forEach((tap) => {
        const lastCluster = clusters[clusters.length - 1];
        if (!lastCluster || (tap.seconds - lastCluster[lastCluster.length - 1].seconds) > dedupSec) {
          clusters.push([tap]);
        } else {
          lastCluster.push(tap);
          dupMergedCount++;
        }
      });

      let jamMasuk = '';
      let jamPulang = '';
      let statusScan = 'Lengkap';
      if (clusters.length === 1) {
        const only = clusters[0][0];
        if (only.seconds < cutoffSeconds) {
          jamMasuk = only.time;
          statusScan = 'Hanya Masuk';
        } else {
          jamPulang = only.time;
          statusScan = 'Hanya Pulang';
        }
      } else if (clusters.length >= 2) {
        jamMasuk = clusters[0][0].time;
        const last = clusters[clusters.length - 1];
        jamPulang = last[last.length - 1].time;
        statusScan = 'Lengkap';
      }

      return {
        tanggal: g.tanggal,
        idKaryawan: g.idKaryawan,
        nama: g.nama,
        jamMasuk,
        jamPulang,
        jumlahScan: sorted.length,
        statusScan
      };
    });

    sortByNama(rows);
    return { mode: 'RAW_LOG', rawCount, dupMergedCount, invalidCount, rows };
  }

  async function convertFingerprintInput(input, options = {}) {
    const { matrix, XLSX } = await readFingerprintMatrix(input);
    return {
      ...convertFingerprintMatrix(matrix, XLSX, options),
      _matrix: matrix,
      _xlsx: XLSX
    };
  }

  async function exportFingerprintMatadorXlsx(rows, filename = 'Fingerprint_Matador.xlsx') {
    const XLSX = await loadXlsx();
    const headers = ['Nama', 'ID Karyawan', 'Tanggal', 'Masuk (FP)', 'Pulang (FP)', 'Masuk (Manual)', 'Pulang (Manual)', 'Kehadiran', 'Keterangan / Alasan', 'Status Pencocokan'];
    const aoa = [headers];
    rows.forEach((r) => {
      aoa.push([
        String(r.nama || ''),
        String(r.idKaryawan || ''),
        String(r.tanggal || ''),
        String(r.fpMasuk !== undefined ? r.fpMasuk : (r.jamMasuk || '')),
        String(r.fpPulang !== undefined ? r.fpPulang : (r.jamPulang || '')),
        String(r.manualMasuk || ''),
        String(r.manualPulang || ''),
        String(r.kehadiran || ''),
        String(r.keteranganAlasan || r.manualAlasan || ''),
        String(r.matchLabel || r.hasilPencocokan || '')
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const textCols = [1, 2, 3, 4, 5, 6];
    for (let r = 0; r < aoa.length; r++) {
      textCols.forEach((c) => {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (ws[addr]) {
          ws[addr].t = 's';
          ws[addr].v = String(aoa[r][c]);
          ws[addr].z = '@';
        }
      });
    }
    ws['!cols'] = [
      { wch: 26 }, { wch: 13 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 13 }, { wch: 13 }, { wch: 18 }, { wch: 24 }, { wch: 32 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'FingerprintMatador');
    XLSX.writeFile(wb, filename);
  }

  return {
    exportKaryawanXlsx,
    exportRekapCutiXlsx,
    exportCsv,
    downloadImportTemplate,
    parseImportFile,
    parseFingerprintFile,
    convertFingerprintInput,
    convertFingerprintMatrix,
    exportFingerprintMatadorXlsx
  };
})();
