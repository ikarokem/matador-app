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

  async function parseFingerprintFile(file) {
    const name = file.name.toLowerCase();
    let rawObjects = [];
    if (name.endsWith('.csv')) {
      rawObjects = parseCsvText(await file.text());
    } else {
      const XLSX = await loadXlsx();
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: false });
      rawObjects = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { raw: false, defval: '' });
    }
    const pick = (obj, keys) => {
      const foundKey = Object.keys(obj).find((k) => keys.includes(k.trim().toLowerCase()));
      return foundKey ? String(obj[foundKey] || '').trim() : '';
    };
    return rawObjects.map((row) => ({
      tanggal: pick(row, ['tanggal', 'tgl', 'date']),
      idKaryawan: pick(row, ['id', 'id karyawan', 'id_karyawan', 'nik']),
      jamMasuk: pick(row, ['jam masuk', 'masuk', 'clock in', 'in']),
      jamPulang: pick(row, ['jam pulang', 'pulang', 'clock out', 'out'])
    })).filter((r) => r.tanggal && r.idKaryawan);
  }

  return {
    exportKaryawanXlsx,
    exportRekapCutiXlsx,
    exportCsv,
    downloadImportTemplate,
    parseImportFile,
    parseFingerprintFile
  };
})();
