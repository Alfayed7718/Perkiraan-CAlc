// Setiap langkah membaca jawaban, lalu menggambar pertanyaan berikutnya.
(() => {
  const $ = (selector) => document.querySelector(selector);
  const rupiah = new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0
  });

  // Semua jawaban disimpan dalam satu objek agar total selalu mudah dihitung.
  const budget = { income: 0, installments: [], expenses: [], goals: [] };
  let step = 'income';
  let toastTimer;

  const money = (amount) => rupiah.format(amount || 0);
  // Nominal rupiah tidak memakai pecahan; titik dan spasi hanya pemisah ribuan.
  function parseMoney(value) {
    const digits = String(value).trim().replace(/[.\s]/g, '');
    if (!/^\d+$/.test(digits)) return NaN;
    const amount = Number(digits);
    return Number.isSafeInteger(amount) ? amount : NaN;
  }

  const total = (items) => items.reduce((sum, item) => sum + item.amount, 0);
  const monthlySaving = (goal) => Math.ceil(goal.amount / goal.months);
  const durationLabel = (months) => months % 12 === 0
    ? `${months / 12} tahun`
    : `${months} bulan`;

  // Membuat pesan singkat sementara, misalnya setelah data berhasil ditambah.
  function toast(message) {
    const element = $('#toast');
    element.textContent = message;
    element.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove('show'), 2200);
  }

  // Amankan teks pengguna dengan textContent; angka harus lebih besar dari nol.
  function readEntry(nameSelector, amountSelector) {
    const name = $(nameSelector).value.trim();
    const amount = parseMoney($(amountSelector).value);
    if (!name || !Number.isFinite(amount) || amount <= 0) {
      $('#form-error').textContent = !name
        ? 'Tuliskan nama biaya terlebih dahulu.'
        : 'Masukkan nominal yang lebih besar dari nol.';
      return null;
    }
    $('#form-error').textContent = '';
    return { name, amount };
  }

  // Header langkah memberi tahu pengguna posisi mereka di dalam sesi tanya jawab.
  function progressMarkup(number, label) {
    return `<div class="wizard-progress"><span>LANGKAH ${number} DARI 6</span><strong>${label}</strong><div class="progress-track"><i style="width:${Math.round(number / 6 * 100)}%"></i></div></div>`;
  }

  function renderIncome() {
    $('#app-view').innerHTML = `
      <section class="wizard-card">
        ${progressMarkup(1, 'Pemasukan')}
        <p class="eyebrow">MULAI DARI SINI</p>
        <h2>Berapa total pemasukan<br>bulananmu?</h2>
        <p class="question-hint">Hitung gaji dan pemasukan rutin yang kamu terima setiap bulan.</p>
        <label class="field-label" for="income-input">Total pemasukan per bulan</label>
        <div class="money-input"><span>Rp</span><input id="income-input" type="text" inputmode="decimal" autocomplete="off" placeholder="Contoh: 5.000.000" autofocus></div>
        <p class="form-error" id="form-error" aria-live="polite"></p>
        <div class="wizard-actions"><span class="privacy-note">Jawabanmu hanya dipakai untuk menghitung rencana.</span><button class="button button-dark" id="next-button">Lanjutkan <span>→</span></button></div>
      </section>`;
    $('#next-button').addEventListener('click', () => {
      const amount = parseMoney($('#income-input').value);
      if (!Number.isFinite(amount) || amount <= 0) { $('#form-error').textContent = 'Masukkan pemasukan yang lebih besar dari nol.'; return; }
      budget.income = amount;
      step = 'installment-choice';
      render();
    });
    $('#income-input').addEventListener('keydown', (event) => { if (event.key === 'Enter') $('#next-button').click(); });
  }

  // Cicilan dan tabungan memakai pilihan Iya/Tidak sesuai alur yang diminta.
  function renderChoice({ number, title, description, yes, no }) {
    $('#app-view').innerHTML = `
      <section class="wizard-card choice-card">
        ${progressMarkup(number, number === 2 ? 'Cicilan' : 'Menabung')}
        <p class="eyebrow">${number === 2 ? 'KOMITMEN BULANAN' : 'TUJUAN KEUANGAN'}</p>
        <h2>${title}</h2><p class="question-hint">${description}</p>
        <div class="choice-buttons"><button class="choice-button" id="yes-button" type="button"><span class="choice-icon">✓</span><span><strong>Iya</strong><small>${number === 2 ? 'Saya punya cicilan' : 'Saya ingin menabung'}</small></span><b>→</b></button><button class="choice-button" id="no-button" type="button"><span class="choice-icon no-icon">×</span><span><strong>Tidak</strong><small>${number === 2 ? 'Tidak ada cicilan bulanan' : 'Belum ada tujuan tabungan'}</small></span><b>→</b></button></div>
        <button class="back-button" id="back-button" type="button">← Kembali</button>
      </section>`;
    $('#yes-button').addEventListener('click', yes);
    $('#no-button').addEventListener('click', no);
    $('#back-button').addEventListener('click', () => { step = number === 2 ? 'income' : 'expenses'; render(); });
  }

  // Pengguna dapat menambah beberapa cicilan atau pengeluaran sebelum melanjutkan.
  function renderItems(kind) {
    const isInstallment = kind === 'installments';
    const number = isInstallment ? 3 : 4;
    const collection = budget[kind];
    const heading = isInstallment ? 'Berapa cicilan bulananmu?' : 'Apa saja pengeluaran wajibmu?';
    const detail = isInstallment
      ? 'Tambahkan nama cicilan dan nominal yang harus dibayar setiap bulan.'
      : 'Misalnya biaya tempat tinggal, makan, listrik, transportasi, atau tagihan rutin.';
    const label = isInstallment ? 'Cicilan' : 'Pengeluaran wajib';

    $('#app-view').innerHTML = `
      <section class="wizard-card item-step">
        ${progressMarkup(number, label)}
        <p class="eyebrow">${isInstallment ? 'PEMBAYARAN BERJALAN' : 'KEBUTUHAN BULANAN'}</p>
        <h2>${heading}</h2><p class="question-hint">${detail}</p>
        <div class="entry-form"><label class="sr-only" for="entry-name">Nama biaya</label><input id="entry-name" type="text" maxlength="50" placeholder="Contoh: ${isInstallment ? 'Cicilan motor' : 'Sewa tempat tinggal'}"><label class="sr-only" for="entry-amount">Nominal bulanan</label><div class="money-input compact"><span>Rp</span><input id="entry-amount" type="text" inputmode="decimal" autocomplete="off" placeholder="Contoh: 500.000"></div><button class="add-button" id="add-entry" type="button" aria-label="Tambah ${label.toLowerCase()}">+</button></div>
        <p class="form-error" id="form-error" aria-live="polite"></p>
        <div class="added-list" id="added-list"></div>
        <div class="step-total"><span>Total ${label.toLowerCase()} per bulan</span><strong>${money(total(collection))}</strong></div>
        <div class="wizard-actions"><button class="back-button" id="back-button" type="button">← Kembali</button><button class="button button-dark" id="next-button">Lanjutkan <span>→</span></button></div>
        <p class="skip-hint ${!isInstallment ? 'required-hint' : ''}">${isInstallment ? (collection.length ? 'Kamu bisa langsung lanjut jika sudah selesai.' : 'Jika tidak ada, langsung pilih lanjutkan.') : 'Wajib diisi: tambahkan minimal satu pengeluaran bulanan sebelum lanjut.'}</p>
      </section>`;

    drawAddedItems(kind);
    $('#add-entry').addEventListener('click', () => {
      const entry = readEntry('#entry-name', '#entry-amount');
      if (!entry) return;
      collection.push(entry);
      renderItems(kind);
      toast(`${label} ditambahkan.`);
      $('#entry-name').focus();
    });
    $('#entry-amount').addEventListener('keydown', (event) => { if (event.key === 'Enter') $('#add-entry').click(); });
    $('#entry-name').addEventListener('keydown', (event) => { if (event.key === 'Enter') $('#add-entry').click(); });
    $('#back-button').addEventListener('click', () => { step = 'installment-choice'; render(); });
    $('#next-button').addEventListener('click', () => {
      // Setidaknya satu kebutuhan wajib harus tercatat sebelum membuat ringkasan.
      if (!isInstallment && collection.length === 0) {
        $('#form-error').textContent = 'Tambahkan minimal satu pengeluaran wajib untuk melanjutkan.';
        $('#entry-name').focus();
        return;
      }
      step = isInstallment ? 'expenses' : 'savings-choice';
      render();
    });
  }

  // Daftar jawaban sementara juga menyediakan tombol hapus untuk koreksi cepat.
  function drawAddedItems(kind) {
    const list = $('#added-list');
    if (!budget[kind].length) {
      list.innerHTML = '<p class="empty-list">Belum ada yang ditambahkan.</p>';
      return;
    }
    list.innerHTML = budget[kind].map((item, index) => `
      <div class="added-item"><span><i></i>${escapeHtml(item.name)}</span><strong>${money(item.amount)}</strong><button type="button" data-remove="${index}" aria-label="Hapus ${escapeHtml(item.name)}">×</button></div>`).join('');
    list.querySelectorAll('[data-remove]').forEach((button) => button.addEventListener('click', () => {
      budget[kind].splice(Number(button.dataset.remove), 1);
      renderItems(kind);
    }));
  }

  // Nama dari input ditampilkan sebagai teks, bukan sebagai HTML yang dapat dijalankan.
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  }

  function renderSavings() {
    $('#app-view').innerHTML = `
      <section class="wizard-card item-step">
        ${progressMarkup(6, 'Tujuan tabungan')}
        <p class="eyebrow">SEDIKIT DEMI SEDIKIT</p>
        <h2>Kamu ingin menabung<br>untuk apa?</h2>
        <p class="question-hint">Tentukan target dan kapan ingin mencapainya. Setoran per bulan dihitung otomatis dari kedua jawaban tersebut.</p>
        <div class="goal-entry-form">
          <label class="sr-only" for="goal-name">Nama tujuan tabungan</label><input id="goal-name" type="text" maxlength="50" placeholder="Contoh: Beli HP">
          <label class="sr-only" for="goal-amount">Nominal target</label><div class="money-input compact"><span>Rp</span><input id="goal-amount" type="text" inputmode="decimal" autocomplete="off" placeholder="Contoh: 5.000.000"></div>
          <label class="sr-only" for="goal-duration">Durasi menabung</label><div class="duration-input"><input id="goal-duration" type="number" min="1" max="60" value="3" aria-label="Lama menabung"><select id="goal-unit" aria-label="Satuan durasi"><option value="years">Tahun</option><option value="months">Bulan</option></select></div>
          <button class="add-button" id="add-goal" type="button" aria-label="Tambah tujuan tabungan">+</button>
        </div>
        <p class="form-error" id="form-error" aria-live="polite"></p>
        <div class="added-list" id="added-list"></div>
        <div class="wizard-actions"><button class="back-button" id="back-button" type="button">← Kembali</button><button class="button button-dark" id="next-button">Lihat ringkasan <span>→</span></button></div>
        <p class="skip-hint">Kamu bisa langsung lanjut jika belum ingin menentukan tujuan.</p>
      </section>`;
    drawAddedGoals();
    $('#add-goal').addEventListener('click', () => {
      const entry = readEntry('#goal-name', '#goal-amount');
      if (!entry) return;
      const duration = Number($('#goal-duration').value);
      if (!Number.isInteger(duration) || duration < 1 || duration > 60) {
        $('#form-error').textContent = 'Durasi harus antara 1 bulan dan 60 tahun.';
        return;
      }
      entry.months = duration * ($('#goal-unit').value === 'years' ? 12 : 1);
      budget.goals.push(entry);
      renderSavings();
      toast('Tujuan tabungan ditambahkan.');
      $('#goal-name').focus();
    });
    $('#goal-name').addEventListener('keydown', (event) => { if (event.key === 'Enter') $('#add-goal').click(); });
    $('#goal-amount').addEventListener('keydown', (event) => { if (event.key === 'Enter') $('#add-goal').click(); });
    $('#back-button').addEventListener('click', () => { step = 'savings-choice'; render(); });
    $('#next-button').addEventListener('click', () => { step = 'result'; render(); });
  }

  function drawAddedGoals() {
    const list = $('#added-list');
    if (!budget.goals.length) {
      list.innerHTML = '<p class="empty-list">Belum ada tujuan tabungan.</p>';
      return;
    }
    list.innerHTML = budget.goals.map((goal, index) => `
      <div class="added-item goal-added"><span><i></i>${escapeHtml(goal.name)} <small>${durationLabel(goal.months)} · setor ${money(monthlySaving(goal))} / bln</small></span><strong>Target ${money(goal.amount)}</strong><button type="button" data-remove="${index}" aria-label="Hapus ${escapeHtml(goal.name)}">×</button></div>`).join('');
    list.querySelectorAll('[data-remove]').forEach((button) => button.addEventListener('click', () => {
      budget.goals.splice(Number(button.dataset.remove), 1);
      renderSavings();
    }));
  }

  // Saran hanya muncul jika pengeluaran, cicilan, dan setoran lebih besar dari gaji.
  function savingsSuggestions(balance) {
    if (balance >= 0) return '<div class="advice-card good"><span>✓</span><p>Rencanamu masih sesuai pemasukan. Sisakan sebagian saldo sebagai dana tak terduga agar anggaran tetap fleksibel.</p></div>';
    const gap = Math.abs(balance);
    const ideas = [];
    if (total(budget.expenses)) {
      ideas.push('Tinjau pengeluaran fleksibel seperti langganan yang jarang dipakai, makan di luar, dan belanja nonprioritas. Pertahankan kebutuhan pokok dan biaya kesehatan.');
      ideas.push('Bandingkan pilihan yang lebih hemat untuk kebutuhan rutin, misalnya menyiapkan makan atau menggabungkan perjalanan jika memungkinkan.');
    }
    if (total(budget.installments)) ideas.push('Hubungi pemberi pinjaman untuk menanyakan opsi resmi seperti perubahan jadwal atau restrukturisasi. Hindari mengambil pinjaman baru untuk menutup cicilan lama.');
    if (budget.goals.length) ideas.push('Pertimbangkan memperpanjang waktu mencapai target tabungan atau mengurangi setoran sementara. Hindari menghentikan dana darurat bila itu menjadi prioritasmu.');
    if (!ideas.length) ideas.push('Catat kebutuhan pokok dan biaya rutin yang belum masuk, lalu cari penghematan pada pos yang bisa diubah tanpa mengganggu kesehatan atau kebutuhan dasar.');
    return `<div class="advice-card warning"><span>!</span><div><strong>Perlu penyesuaian sekitar ${money(gap)} per bulan.</strong><ul>${ideas.map((idea) => `<li>${idea}</li>`).join('')}</ul><p>Mulai dari pos yang paling fleksibel. Hindari mengurangi kebutuhan dasar atau mengambil utang baru.</p></div></div>`;
  }

  function renderResult() {
    const expenses = total(budget.expenses);
    const installments = total(budget.installments);
    const savings = budget.goals.reduce((sum, goal) => sum + monthlySaving(goal), 0);
    const outgo = expenses + installments + savings;
    const balance = budget.income - outgo;
    const allocation = budget.income ? Math.round(outgo / budget.income * 100) : 0;
    const rows = (items) => items.length ? items.map((item) => `<div class="result-row"><span>${escapeHtml(item.name)}</span><strong>${money(item.amount)}</strong></div>`).join('') : '<p class="empty-list">Tidak ada.</p>';
    const goals = budget.goals.length ? budget.goals.map((goal) => `<div class="result-row"><span>${escapeHtml(goal.name)}<small>Target ${money(goal.amount)} dalam ${durationLabel(goal.months)}</small></span><strong>${money(monthlySaving(goal))} / bln</strong></div>`).join('') : '<p class="empty-list">Belum ada tujuan tabungan.</p>';
    $('#app-view').innerHTML = `
      <section class="result-view">
        <div class="result-heading"><div><p class="eyebrow">GAMBARAN BESAR</p><h2>Ringkasan keuanganmu</h2><p class="question-hint">Berikut perkiraan rencana pengeluaran bulanan berdasarkan jawabanmu.</p></div><span class="result-spark">✦</span></div>
        <div class="summary-grid">
          <article class="summary-card income-card"><span class="card-label">Pemasukan per bulan</span><strong>${money(budget.income)}</strong><small>Uang yang diterima</small></article>
          <article class="summary-card expense-card"><span class="card-label">Cicilan + pengeluaran</span><strong>${money(installments + expenses)}</strong><small>Tagihan dan kebutuhan wajib</small></article>
          <article class="summary-card saving-card"><span class="card-label">Setoran tabungan / bulan</span><strong>${money(savings)}</strong><small>Akumulasi semua target</small></article>
          <article class="summary-card balance-card ${balance < 0 ? 'negative' : ''}"><span class="card-label">Sisa uang per bulan</span><strong>${money(balance)}</strong><small>${balance < 0 ? 'Kekurangan dari rencana' : 'Setelah semua rencana'}</small></article>
        </div>
        <div class="budget-track-wrap"><div class="budget-track-label"><span>Alokasi pemasukan</span><strong>${allocation}% terencana</strong></div><div class="budget-track"><span class="${allocation > 100 ? 'over' : ''}" style="width:${Math.min(allocation, 100)}%"></span></div><p>${balance < 0 ? `Rencana melebihi pemasukan sebesar ${money(Math.abs(balance))}.` : `${money(balance)} tersisa dari pemasukan bulan ini.`}</p></div>
        <div class="result-columns">
          <section class="result-section"><h3>Cicilan bulanan</h3>${rows(budget.installments)}<div class="section-total"><span>Total cicilan</span><strong>${money(installments)}</strong></div></section>
          <section class="result-section"><h3>Pengeluaran wajib</h3>${rows(budget.expenses)}<div class="section-total"><span>Total pengeluaran</span><strong>${money(expenses)}</strong></div></section>
          <section class="result-section"><h3>Tujuan menabung</h3>${goals}<div class="section-total"><span>Setoran tabungan / bulan</span><strong>${money(savings)}</strong></div></section>
        </div>
        ${savingsSuggestions(balance)}
        <div class="result-actions"><button class="button button-outline" id="restart-button">↻ Mulai lagi</button><button class="button button-dark" id="download-pdf">↓ Unduh ringkasan PDF</button></div>
      </section>`;
    $('#restart-button').addEventListener('click', restart);
    $('#download-pdf').addEventListener('click', downloadPdf);
  }

  // Bersihkan teks untuk font standar PDF dan lindungi karakter khusus PDF.
  function plainPdfText(value) {
    return String(value).replace(/\u00a0/g, ' ').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, '');
  }

  function escapePdfText(value) {
    return plainPdfText(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  }

  // Buat tabel PDF lanskap agar nama biaya dan nominal muat dengan jelas.
  function createBudgetPdf(rows) {
    const columns = [
      { title: 'KATEGORI', width: 100, limit: 14 },
      { title: 'RINCIAN', width: 250, limit: 38 },
      { title: 'NILAI / TARGET', width: 145, limit: 22 },
      { title: 'DURASI', width: 80, limit: 12 },
      { title: 'PER BULAN', width: 160, limit: 24 }
    ];
    const pageWidth = 842;
    const tableWidth = columns.reduce((sum, column) => sum + column.width, 0);
    const startX = (pageWidth - tableWidth) / 2;
    const pages = [];
    let page = [];
    let y = 510;

    function addHeader() {
      page = [
        '0.13 0.22 0.19 rg BT /F2 18 Tf 50 555 Td (DTabung - RINGKASAN KEUANGAN BULANAN) Tj ET',
        '0.38 0.45 0.40 rg BT /F1 10 Tf 50 537 Td (Perkiraan anggaran berdasarkan jawaban yang dimasukkan) Tj ET'
      ];
      y = 510;
      let x = startX;
      columns.forEach((column) => {
        page.push(`q 0.91 0.94 0.90 rg ${x} ${y - 28} ${column.width} 28 re f Q`);
        page.push(`q 0.73 G ${x} ${y - 28} ${column.width} 28 re S Q`);
        page.push(`0.16 0.24 0.20 rg BT /F2 7 Tf ${x + 5} ${y - 18} Td (${column.title}) Tj ET`);
        x += column.width;
      });
      y -= 28;
    }

    function wrapCell(value, limit) {
      const words = plainPdfText(value).split(/\s+/);
      const lines = [];
      let line = '';
      words.forEach((word) => {
        if (line && `${line} ${word}`.length > limit) { lines.push(line); line = word; }
        else line = line ? `${line} ${word}` : word;
      });
      lines.push(line);
      return lines;
    }

    addHeader();
    rows.forEach((row) => {
      const cells = row.values.map((value, index) => wrapCell(value, columns[index].limit));
      const height = Math.max(28, Math.max(...cells.map((lines) => lines.length)) * 11 + 12);
      if (y - height < 42) { pages.push(page); addHeader(); }
      const font = row.total ? '/F2' : '/F1';
      let x = startX;
      columns.forEach((column, columnIndex) => {
        page.push(`q 0.78 G ${x} ${y - height} ${column.width} ${height} re S Q`);
        cells[columnIndex].forEach((line, lineIndex) => {
          page.push(`0.16 0.22 0.19 rg BT ${font} 8 Tf ${x + 5} ${y - 17 - lineIndex * 11} Td (${escapePdfText(line)}) Tj ET`);
        });
        x += column.width;
      });
      y -= height;
    });
    pages.push(page);

    // Rakit objek halaman dan tabel referensi PDF.
    const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
    const pageIds = [];
    pages.forEach((commands) => {
      const stream = commands.join('\n');
      const streamId = objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      pageIds.push(objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} 595] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamId} 0 R >>`));
    });
    objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; });
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new Blob([new TextEncoder().encode(pdf)], { type: 'application/pdf' });
  }

  // Siapkan setiap biaya sebagai satu baris tabel dan sertakan total akhir.
  function downloadPdf() {
    const savingTotal = budget.goals.reduce((sum, goal) => sum + monthlySaving(goal), 0);
    const plannedTotal = total(budget.installments) + total(budget.expenses) + savingTotal;
    const balance = budget.income - plannedTotal;
    const rows = [
      { values: ['PEMASUKAN', 'Total pemasukan bulanan', money(budget.income), '-', money(budget.income)] },
      ...budget.installments.map((item) => ({ values: ['CICILAN', item.name, money(item.amount), 'Bulanan', money(item.amount)] })),
      { values: ['TOTAL CICILAN', 'Jumlah cicilan per bulan', money(total(budget.installments)), '-', money(total(budget.installments))], total: true },
      ...budget.expenses.map((item) => ({ values: ['WAJIB', item.name, money(item.amount), 'Bulanan', money(item.amount)] })),
      { values: ['TOTAL WAJIB', 'Jumlah pengeluaran wajib', money(total(budget.expenses)), '-', money(total(budget.expenses))], total: true },
      ...budget.goals.map((goal) => ({ values: ['TABUNGAN', goal.name, money(goal.amount), durationLabel(goal.months), money(monthlySaving(goal))] })),
      { values: ['TOTAL RENCANA', 'Total dana yang dialokasikan per bulan', '', '-', money(plannedTotal)], total: true },
      { values: ['SISA UANG', 'Pemasukan setelah seluruh rencana', '', '-', money(balance)], total: true }
    ];
    const url = URL.createObjectURL(createBudgetPdf(rows));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ringkasan-keuangan-DTabung.pdf';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Ringkasan PDF berhasil diunduh.');
  }
  // Mulai lagi mengosongkan jawaban sehingga pengguna dapat membuat skenario baru.
  function restart() {
    budget.income = 0;
    budget.installments = [];
    budget.expenses = [];
    budget.goals = [];
    step = 'income';
    render();
  }

  // Pengendali utama: memilih tampilan yang cocok untuk langkah aktif.
  function render() {
    if (step === 'income') return renderIncome();
    if (step === 'installment-choice') return renderChoice({
      number: 2, title: 'Apakah kamu mempunyai cicilan?',
      description: 'Masukkan total pembayaran rutin seperti cicilan kendaraan, rumah, atau pinjaman.',
      yes: () => { step = 'installments'; render(); },
      no: () => { budget.installments = []; step = 'expenses'; render(); }
    });
    if (step === 'installments') return renderItems('installments');
    if (step === 'expenses') return renderItems('expenses');
    if (step === 'savings-choice') return renderChoice({
      number: 5, title: 'Apakah kamu ingin menabung?',
      description: 'Kalau ada target yang ingin dicapai, kami bantu perkirakan setoran rutin per bulannya.',
      yes: () => { step = 'savings'; render(); },
      no: () => { budget.goals = []; step = 'result'; render(); }
    });
    if (step === 'savings') return renderSavings();
    if (step === 'result') return renderResult();
  }

  render();
})();
