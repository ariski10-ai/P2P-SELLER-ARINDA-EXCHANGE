// State sementara untuk menyimpan hasil kalkulasi terakhir sebelum disimpan ke buku kas
let currentCalculation = null;

// Ambil riwayat transaksi dari localStorage (jika ada)
let ledgerData = JSON.parse(localStorage.getItem('bybitP2PLedger')) || [];

// Helper format mata uang Rupiah
const formatIDR = (number) => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(number);
};

// Elemen DOM
const form = document.getElementById('p2p-form');
const btnSave = document.getElementById('btn-save');
const btnExport = document.getElementById('btn-export');
const btnClear = document.getElementById('btn-clear');

// 1. Proses Kalkulasi Profit & Spread
form.addEventListener('submit', function(e) {
  e.preventDefault();

  const buyPrice = parseFloat(document.getElementById('buy-price').value);
  const sellPrice = parseFloat(document.getElementById('sell-price').value);
  const volume = parseFloat(document.getElementById('usdt-volume').value);
  const makerFeePercent = parseFloat(document.getElementById('maker-fee').value);
  const bankFee = parseFloat(document.getElementById('bank-fee').value) || 0;
  const note = document.getElementById('order-note').value.trim() || 'Order P2P';
    if (![buyPrice, sellPrice, volume, makerFeePercent].every(Number.isFinite)) {
    alert('Isi harga beli, harga jual, volume, dan maker fee dulu.');
    btnSave.disabled = true;
    currentCalculation = null;
    return;
  }
  if (buyPrice <= 0 || sellPrice <= 0 || volume <= 0) {
    alert('Harga beli, harga jual, dan volume harus lebih besar dari nol.');
    btnSave.disabled = true;
    currentCalculation = null;
    return;
  }
  if (makerFeePercent < 0 || makerFeePercent > 100 || bankFee < 0) {
    alert('Fee tidak boleh negatif, dan maker fee maksimal 100%.');
    btnSave.disabled = true;
    currentCalculation = null;
    return;
  }
  if (sellPrice < buyPrice) {
    const lanjut = confirm('Harga jual lebih rendah dari harga beli, transaksi ini akan rugi. Tetap hitung?');
    if (!lanjut) {
      btnSave.disabled = true;
      currentCalculation = null;
      return;
    }
  }
  // Perhitungan inti
  const totalCapital = buyPrice * volume;
  const grossRevenue = sellPrice * volume;
  const grossSpreadPerUnit = sellPrice - buyPrice;
  const grossSpreadPercent = (grossSpreadPerUnit / buyPrice) * 100;

  // Potongan fee Bybit (dihitung dalam nilai IDR dari volume jual) + biaya transfer bank
  const bybitFeeIDR = grossRevenue * (makerFeePercent / 100);
  const totalFees = bybitFeeIDR + bankFee;

  // Profit bersih & ROI
  const netProfit = (grossRevenue - totalCapital) - totalFees;
  const netROI = (netProfit / totalCapital) * 100;

  // Update tampilan hasil
  document.getElementById('res-capital').textContent = formatIDR(totalCapital);
  document.getElementById('res-spread').textContent = `${formatIDR(grossSpreadPerUnit)} (${grossSpreadPercent.toFixed(2)}%)`;
  document.getElementById('res-fees').textContent = `- ${formatIDR(totalFees)}`;
  
  const netProfitEl = document.getElementById('res-net-profit');
  netProfitEl.textContent = formatIDR(netProfit);
  netProfitEl.style.color = netProfit >= 0 ? '#34d399' : '#f87171';
  
  document.getElementById('res-roi').textContent = `ROI Bersih: ${netROI.toFixed(2)}%`;

  // Simpan objek transaksi ke memori sementara & aktifkan tombol Simpan
  currentCalculation = {
    id: Date.now(),
    timestamp: new Date().toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }),
    note,
    volume,
    buyPrice,
    sellPrice,
    totalFees,
    netProfit
  };

  btnSave.disabled = false;
});

// 2. Simpan Transaksi ke Buku Kas (LocalStorage)
btnSave.addEventListener('click', function() {
  if (!currentCalculation) return;

  ledgerData.unshift(currentCalculation); // Tambahkan ke baris paling atas
  saveAndRenderLedger();

  // Reset form catatan & nonaktifkan tombol simpan agar tidak double-input
  document.getElementById('order-note').value = '';
  btnSave.disabled = true;
  currentCalculation = null;
});

// 3. Render Tabel & Hitung Total Akumulasi
function saveAndRenderLedger() {
  localStorage.setItem('bybitP2PLedger', JSON.stringify(ledgerData));
  const tbody = document.getElementById('ledger-body');

  if (ledgerData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-row">Belum ada transaksi tersimpan hari ini.</td></tr>';
    document.getElementById('total-accumulated-profit').textContent = 'Rp 0';
    document.getElementById('total-accumulated-volume').textContent = '0 USDT';
    return;
  }

  // Hitung total menggunakan array.reduce()
  const totalProfit = ledgerData.reduce((sum, item) => sum + item.netProfit, 0);
  const totalVolume = ledgerData.reduce((sum, item) => sum + item.volume, 0);

  document.getElementById('total-accumulated-profit').textContent = formatIDR(totalProfit);
  document.getElementById('total-accumulated-volume').textContent = `${totalVolume.toLocaleString('id-ID')} USDT`;

  // Render baris tabel
  tbody.innerHTML = ledgerData.map(item => `
    <tr>
      <td>${item.timestamp}</td>
      <td>${item.note}</td>
      <td>${item.volume} USDT</td>
      <td>${formatIDR(item.buyPrice)} / ${formatIDR(item.sellPrice)}</td>
      <td class="text-danger">${formatIDR(item.totalFees)}</td>
      <td style="color: ${item.netProfit >= 0 ? '#34d399' : '#f87171'}; font-weight: bold;">
        ${formatIDR(item.netProfit)}
      </td>
      <td>
        <button class="btn-delete-row" onclick="deleteRow(${item.id})">Hapus</button>
      </td>
    </tr>
  `).join('');
    if (window.__allocReady) updateProfitAllocation();
    if (window.syncToCloud) window.syncToCloud();
}

// 4. Hapus 1 Baris Transaksi
window.deleteRow = function(id) {
  ledgerData = ledgerData.filter(item => item.id !== id);
  saveAndRenderLedger();
};

// 5. Reset Seluruh Buku Kas
btnClear.addEventListener('click', function() {
  if (confirm('Yakin ingin menghapus seluruh catatan transaksi di browser ini?')) {
    ledgerData = [];
    saveAndRenderLedger();
  }
});

btnExport.addEventListener('click', async function() {
  if (ledgerData.length === 0) {
    alert('Tidak ada data untuk di-export.');
    return;
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Laporan P2P');

  sheet.columns = [
    { header: 'Waktu', key: 'timestamp', width: 20 },
    { header: 'Catatan', key: 'note', width: 28 },
    { header: 'Volume (USDT)', key: 'volume', width: 16 },
    { header: 'Harga Beli (IDR)', key: 'buyPrice', width: 18 },
    { header: 'Harga Jual (IDR)', key: 'sellPrice', width: 18 },
    { header: 'Total Fee (IDR)', key: 'totalFees', width: 16 },
    { header: 'Net Profit (IDR)', key: 'netProfit', width: 18 }
  ];

  ledgerData.forEach(row => {
    sheet.addRow({
      timestamp: row.timestamp,
      note: row.note,
      volume: row.volume,
      buyPrice: row.buyPrice,
      sellPrice: row.sellPrice,
      totalFees: Math.round(row.totalFees),
      netProfit: Math.round(row.netProfit)
    });
  });

  // Baris total dengan rumus Excel
  const totalRow = sheet.addRow({
    note: 'TOTAL',
    volume: { formula: `SUM(C2:C${ledgerData.length + 1})` },
    totalFees: { formula: `SUM(F2:F${ledgerData.length + 1})` },
    netProfit: { formula: `SUM(G2:G${ledgerData.length + 1})` }
  });
  totalRow.font = { bold: true };

  // Header: tebal, latar gelap, tulisan putih, rata tengah
  sheet.getRow(1).eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb:
'1F2937' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  sheet.getRow(1).height = 24;

  // Format angka dan garis tabel
  sheet.eachRow((row, rowNumber) => {
    row.eachCell(cell => {
      cell.border = {
        top: { style: 'thin' }, left: { style: 'thin' },
        bottom: { style: 'thin' }, right: { style: 'thin' }
      };
    });
    if (rowNumber > 1) {
      row.getCell('volume').numFmt = '#,##0.0000';
      ['buyPrice', 'sellPrice', 'totalFees', 'netProfit'].forEach(key => {
        row.getCell(key).numFmt = '"Rp" #,##0';
      });
      const profitCell = row.getCell('netProfit');
      if (rowNumber <= ledgerData.length + 1) {
        profitCell.font = { bold: true, color: { argb:
ledgerData[rowNumber - 2].netProfit >= 0 ? '059669' : 'DC2626' } };
      }
    }
  });

  sheet.autoFilter = { from: 'A1', to: `G${ledgerData.length + 1}` };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true,
fitToWidth: 1, fitToHeight: 0 };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type:
'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Laporan_P2P_Bybit_${new Date().toISOString().slice(0,
10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
});

// Jalankan render pertama kali saat halaman dibuka
saveAndRenderLedger();
// --- TAMBAHAN LOGIKA ALOKASI PROFIT & KONTROL MODAL ---
const initialCapitalInput = document.getElementById('initial-capital');

// Muat modal awal tersimpan dari localStorage
const savedCapital = localStorage.getItem('bybitInitialCapital');
if (savedCapital) {
  initialCapitalInput.value = savedCapital;
}

// Dengarkan perubahan input Modal Awal secara real-time
initialCapitalInput.addEventListener('input', function() {
  localStorage.setItem('bybitInitialCapital', this.value);
  updateProfitAllocation();
});

// ==========================================
// REKAP SEMUA PEMASUKAN & ALOKASI DANA
// ==========================================
let extraIncomes = JSON.parse(localStorage.getItem('bybitExtraIncomes')) || [];
const nikahRatioInput = document.getElementById('nikah-ratio');
const multiIncomeForm = document.getElementById('multi-income-form');

// Muat rasio persentase tersimpan
if (nikahRatioInput) {
  const savedRatio = localStorage.getItem('bybitNikahRatio');
  if (savedRatio !== null) nikahRatioInput.value = savedRatio;

  nikahRatioInput.addEventListener('input', function() {
    localStorage.setItem('bybitNikahRatio', this.value);
    updateProfitAllocation();
  });
}

// Tambah pemasukan dari luar P2P (Engineering, Beras, Airdrop, dll)
if (multiIncomeForm) {
  multiIncomeForm.addEventListener('submit', function(e) {
    e.preventDefault();
    const source = document.getElementById('inc-source').value;
    const amount = parseFloat(document.getElementById('inc-amount').value);
    const note = document.getElementById('inc-note').value.trim() || source;

    if (isNaN(amount) || amount <= 0) return;

    extraIncomes.unshift({
      id: Date.now(),
      date: new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
      source,
      amount,
      note
    });

    localStorage.setItem('bybitExtraIncomes', JSON.stringify(extraIncomes));
    document.getElementById('inc-amount').value = '';
    document.getElementById('inc-note').value = '';
    updateProfitAllocation();
    if (window.syncToCloud) window.syncToCloud();
  });
}

window.deleteExtraIncome = function(id) {
  extraIncomes = extraIncomes.filter(item => item.id !== id);
  localStorage.setItem('bybitExtraIncomes', JSON.stringify(extraIncomes));
  updateProfitAllocation();
  if (window.syncToCloud) window.syncToCloud();
};

function updateProfitAllocation() {
  // 1. Hitung total profit bersih dari P2P
  const p2pProfit = Math.max(0, ledgerData.reduce((sum, item) => sum + item.netProfit, 0));
  
  // 2. Hitung total pemasukan dari sumber lain (Engineering, Beras, Airdrop)
  const otherProfit = extraIncomes.reduce((sum, item) => sum + item.amount, 0);
  
  // 3. Gabungkan semua pemasukan
  const grandTotal = p2pProfit + otherProfit;

  // 4. Hitung pembagian sesuai persentase yang diatur
  const pctNikah = nikahRatioInput ? Math.min(100, Math.max(0, parseFloat(nikahRatioInput.value) || 0)) : 50;
  const pctPemasukan = 100 - pctNikah;

  const nominalNikah = grandTotal * (pctNikah / 100);
  const nominalPemasukan = grandTotal * (pctPemasukan / 100);

  if (document.getElementById('grand-total-income')) {
    document.getElementById('grand-total-income').textContent = formatIDR(grandTotal);
    document.getElementById('income-source-breakdown').textContent = 
      `P2P: ${formatIDR(p2pProfit)} | Sumber Lain: ${formatIDR(otherProfit)}`;
    
    document.getElementById('label-pct-nikah').textContent = pctNikah;
    document.getElementById('label-pct-pemasukan').textContent = pctPemasukan;
    
    document.getElementById('alloc-nikah').textContent = formatIDR(nominalNikah);
    document.getElementById('alloc-pemasukan').textContent = formatIDR(nominalPemasukan);
  }
    const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = formatIDR(val);
  };
  setText('alloc-nikah2', grandTotal * 0.5);
  setText('alloc-modal', grandTotal * 0.3);
  setText('alloc-komisi', grandTotal * 0.2);
  const modalAwal = parseFloat(initialCapitalInput.value) || 0;
  setText('ending-capital', modalAwal + grandTotal);

  // 5. Render daftar riwayat pemasukan non-P2P
  const listEl = document.getElementById('multi-income-list');
  if (listEl) {
    if (extraIncomes.length === 0) {
      listEl.innerHTML = '';
    } else {
         listEl.innerHTML = `
      <div style="overflow-x:auto;">
      <table style="width:100%;border-collapse:collapse;font-size:13px;color:#f8fafc;">
        <thead>
          <tr style="background:rgba(255,255,255,.08);text-align:left;">
            <th style="padding:8px;">Tanggal</th>
            <th style="padding:8px;">Keterangan</th>
            <th style="padding:8px;text-align:right;">Jumlah</th>
            <th style="padding:8px;"></th>
          </tr>
        </thead>
        <tbody>
        ${extraIncomes.map(item => `
          <tr style="border-top:1px solid rgba(255,255,255,.12);">
            <td style="padding:8px;white-space:nowrap;">${item.date}</td>
            <td style="padding:8px;">${item.note}<br><small style="color:#94a3b8;">${item.source}</small></td>
            <td style="padding:8px;text-align:right;white-space:nowrap;color:#4ade80;">+ ${formatIDR(item.amount)}</td>
            <td style="padding:8px;"><button class="btn-delete-row" onclick="deleteExtraIncome(${item.id})">✕</button></td>
          </tr>`).join('')}
        </tbody>
      </table>
      </div>`;
    }
  }
}
// Panggil updateProfitAllocation() di dalam fungsi saveAndRenderLedger() yang sudah ada!
// Tambahkan baris ini di bagian paling bawah fungsi saveAndRenderLedger():
// updateProfitAllocation();
// --- TAMBAHAN LOGIKA ANTI-FRAUD CHECKLIST & CLIPBOARD API ---
const checkboxes = document.querySelectorAll('.fraud-check');
const releaseBanner = document.getElementById('release-status-banner');
const btnResetCheck = document.getElementById('btn-reset-check');

// Fungsi mengecek apakah seluruh checkbox sudah dicentang
function evaluateFraudChecklist() {
  const allChecked = Array.from(checkboxes).every(cb => cb.checked);

  if (allChecked) {
    releaseBanner.className = 'release-banner unlocked';
    releaseBanner.textContent = '✅ AMAN UNTUK RILIS KOIN — Semua syarat verifikasi terpenuhi!';
  } else {
    releaseBanner.className = 'release-banner locked';
    const remaining = Array.from(checkboxes).filter(cb => !cb.checked).length;
    releaseBanner.textContent = `🔒 DILARANG RILIS KOIN — Sisa ${remaining} verifikasi belum dicentang!`;
  }
}

checkboxes.forEach(cb => {
  cb.addEventListener('change', evaluateFraudChecklist);
});

// Tombol reset checklist untuk order berikutnya
btnResetCheck.addEventListener('click', function() {
  checkboxes.forEach(cb => cb.checked = false);
  evaluateFraudChecklist();
});

// Fitur Salin Teks Otomatis (Clipboard API)
const copyButtons = document.querySelectorAll('.btn-copy');

copyButtons.forEach(btn => {
  btn.addEventListener('click', function() {
    const targetId = this.getAttribute('data-target');
    const textArea = document.getElementById(targetId);

    navigator.clipboard.writeText(textArea.value).then(() => {
      const originalText = this.textContent;
      this.textContent = '✓ Tersalin!';
      this.classList.add('copied');

      setTimeout(() => {
        this.textContent = originalText;
        this.classList.remove('copied');
      }, 1500);
    });
  });
});
window.__allocReady = true;
saveAndRenderLedger();
updateProfitAllocation();
window.__getState = () => ({
  ledgerData,
  extraIncomes,
  initialCapital: initialCapitalInput.value,
  nikahRatio: nikahRatioInput ? nikahRatioInput.value : '50',
  updatedAt: Date.now()
});

window.__applyState = (data) => {
  if (!data) return;
  window.__applyingRemote = true;
  if (Array.isArray(data.ledgerData)) ledgerData = data.ledgerData;
  if (Array.isArray(data.extraIncomes)) extraIncomes = data.extraIncomes;
  if (data.initialCapital != null) initialCapitalInput.value = data.initialCapital;
  if (data.nikahRatio != null && nikahRatioInput) nikahRatioInput.value = data.nikahRatio;
  localStorage.setItem('bybitP2PLedger', JSON.stringify(ledgerData));
  localStorage.setItem('bybitExtraIncomes', JSON.stringify(extraIncomes));
  saveAndRenderLedger();
  updateProfitAllocation();
  window.__applyingRemote = false;
};
window.showToast = function (pesan) {
  const t = document.getElementById('toast')
  if (!t) return
  t.textContent = pesan
  t.style.opacity = '1'
  t.style.transform = 'translateX(-50%) translateY(0)'
  clearTimeout(t._timer)
  t._timer = setTimeout(() => {
    t.style.opacity = '0'
    t.style.transform = 'translateX(-50%) translateY(80px)'
  }, 2200)
}
document.addEventListener('click', function (e) {
  const btn = e.target.closest('button')
  if (!btn) return
  const teks = btn.textContent.trim()
  if (teks.includes('Hitung Profit')) showToast('Profit dihitung')
  else if (teks.includes('Simpan ke Buku Kas')) showToast('Tersimpan ke buku kas')
  else if (teks.includes('Login')) showToast('Membuka login Google')
  else if (teks.includes('Logout')) showToast('Sudah logout')
  else showToast(teks)
})
let ratioAwal = null
let modalAwal = null
const inputRatio = document.getElementById('nikah-ratio')
const inputModal = document.getElementById('initial-capital')
inputRatio.addEventListener('focus', () => { if (ratioAwal === null) ratioAwal = inputRatio.value })
inputModal.addEventListener('focus', () => { if (modalAwal === null) modalAwal = inputModal.value })

document.getElementById('btn-simpan-ratio').onclick = function () {
  ratioAwal = inputRatio.value
  if (window.updateProfitAllocation) updateProfitAllocation()
  if (window.syncToCloud) syncToCloud()
  showToast('Porsi modal nikah tersimpan ' + ratioAwal + '%')
}
document.getElementById('btn-batal-ratio').onclick = function () {
  if (ratioAwal !== null) inputRatio.value = ratioAwal
  if (window.updateProfitAllocation) updateProfitAllocation()
  showToast('Perubahan persen dibatalkan')
}
document.getElementById('btn-simpan-modal').onclick = function () {
  modalAwal = inputModal.value
  if (window.updateProfitAllocation) updateProfitAllocation()
  if (window.syncToCloud) syncToCloud()
  showToast('Modal awal tersimpan')
}
document.getElementById('btn-batal-modal').onclick = function () {
  if (modalAwal !== null) inputModal.value = modalAwal
  if (window.updateProfitAllocation) updateProfitAllocation()
  showToast('Perubahan modal dibatalkan')
}