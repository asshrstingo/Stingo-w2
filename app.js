(function(){
  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);
  const byId = id => document.getElementById(id);

  // PWA install & SW
  const installBtn = byId('installBtn');
  let deferredPrompt;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.style.display = 'inline-block';
  });
  installBtn && installBtn.addEventListener('click', async () => {
    if(!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    installBtn.style.display = 'none';
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js');
  }

  // الحالة العامة
  let ctx = { mode:'worker', name:'', slug:'', defaultCount:1 };

  // عناصر الواجهة
  const entryNameEl = byId('entryName');
  const entryDefaultCountEl = byId('entryDefaultCount');
  const enterBtn = byId('enterBtn');
  const entryError = byId('entryError');
  const contextBar = byId('contextBar');
  const contextText = byId('contextText');
  const switchBtn = byId('switchBtn');

  const monthEl = byId('month');
  const yearEl = byId('year');
  const defaultWageEl = byId('defaultWage');

  const buildBtn = byId('buildBtn');
  const tableContainer = byId('tableContainer');
  const grandTotalEl = byId('grandTotal');
  const extraSummaryEl = byId('extraSummary');

  const reportBtn = byId('reportBtn');
  const reportsPanel = byId('reportsPanel');
  const reportsContainer = byId('reportsContainer');

  const saveBtn = byId('saveBtn');
  const exportCsvBtn = byId('exportCsvBtn');
  const openPdfBtn = byId('openPdfBtn');
  const backupBtn = byId('backupBtn');
  const importInput = byId('importInput');
  const resetBtn = byId('resetBtn');

  // اختيار الوضع
  $$('input[name="mode"]').forEach(r => r.addEventListener('change', () => ctx.mode = r.value ));

  function slugify(s){ return (s||'').toString().trim().toLowerCase().replace(/\s+/g,'-').replace(/[^-\w\u0600-\u06FF]/g,''); }
  function storageKey(){ return ctx.slug ? `attendance_v5::${ctx.mode}::${ctx.slug}` : null; }

  // دخول المساحة
  enterBtn.addEventListener('click', () => {
    entryError.textContent = '';
    const name = entryNameEl.value.trim();
    const defCount = +entryDefaultCountEl.value || 1;
    if(!name) { entryError.textContent = 'اكتب الاسم أولاً'; return; }
    ctx.name = name; ctx.slug = slugify(name); ctx.defaultCount = defCount;
    if(!ctx.slug) { entryError.textContent = 'الاسم غير صالح'; return; }
    contextText.textContent = (ctx.mode==='worker'?'عامل رئيسي: ':'مكان عمل: ') + ctx.name;
    contextBar.classList.remove('hidden');
  });

  switchBtn.addEventListener('click', () => {
    contextBar.classList.add('hidden');
    ctx = { mode:'worker', name:'', slug:'', defaultCount:1 };
    entryNameEl.value=''; entryDefaultCountEl.value=1;
  });

  // توليد الجدول
  buildBtn.addEventListener('click', () => {
    if(!ctx.slug) { alert('ادخل الاسم أولاً'); return; }
    const m = +monthEl.value, y = +yearEl.value;
    if(!m || !y) { alert('أدخل الشهر والسنة'); return; }
    buildTable(y, m);
    loadState(); // بيانات محفوظة سابقاً إن وجدت
    recalc();
  });

  function weekdayName(date){
    const names = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
    return names[date.getDay()];
  }

  function buildTable(y,m){
    const days = new Date(y, m, 0).getDate();
    const table = document.createElement('table');
    table.className = 'table';
    const thirdHeader = (ctx.mode==='worker') ? 'مكان العمل' : 'ملاحظة';
    table.innerHTML = `
      <thead>
        <tr>
          <th>التاريخ</th>
          <th>اليوم</th>
          <th>${thirdHeader}</th>
          <th>عدد العمال</th>
          <th>اليومية (₪)</th>
          <th>المجموع (₪)</th>
          <th>+</th>
        </tr>
      </thead>
      <tbody></tbody>
      <tfoot>
        <tr>
          <td colspan="5">الإجمالي</td>
          <td id="totalCell">0</td>
          <td></td>
        </tr>
      </tfoot>
    `;
    const tbody = table.querySelector('tbody');
    tableContainer.innerHTML=''; tableContainer.appendChild(table);
    for(let d=1; d<=days; d++) {
      const date = new Date(y, m-1, d);
      const dayNum = date.getDay();
      if(dayNum===5 || dayNum===6) continue; // جمعة وسبت
      addRow(tbody, y, m, d);
    }
  }

  function addRow(tbody, y, m, d, rowData){
    const tr = document.createElement('tr');
    const dateStr = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const thirdCell = (ctx.mode==='worker')
      ? `<input type="text" class="siteInput" placeholder="مكان العمل">`
      : `<input type="text" class="noteInput" placeholder="ملاحظة">`;
    tr.innerHTML = `
      <td class="date">${dateStr}</td>
      <td class="day">${weekdayName(new Date(y, m-1, d))}</td>
      <td>${thirdCell}</td>
      <td><input type="number" min="0" step="1" class="count" placeholder="0" value="${ctx.defaultCount}"></td>
      <td><input type="number" min="0" step="0.01" class="wage" placeholder="0"></td>
      <td class="rowTotal">0</td>
      <td><button class="add-row">+</button></td>
    `;
    tbody.appendChild(tr);
    const wageInput = tr.querySelector('.wage');
    const countInput = tr.querySelector('.count');
    const addBtn = tr.querySelector('.add-row');
    wageInput.value = defaultWageEl.value || '';
    [wageInput, countInput].forEach(el => el.addEventListener('input', recalc));
    addBtn.addEventListener('click', () => { addRow(tbody, y, m, d); recalc(); });
    if(rowData){
      tr.querySelector('.count').value = rowData.count ?? ctx.defaultCount;
      tr.querySelector('.wage').value = rowData.wage ?? (defaultWageEl.value || '');
      if(ctx.mode==='worker' && rowData.site) tr.querySelector('.siteInput').value = rowData.site;
      if(ctx.mode==='site' && rowData.note) tr.querySelector('.noteInput').value = rowData.note;
    }
  }

  function collectRows(){
    const rows = [];
    $$('#tableContainer tbody tr').forEach(tr => {
      rows.push({
        date: tr.querySelector('.date').textContent,
        day: tr.querySelector('.day').textContent,
        site: tr.querySelector('.siteInput')?.value || '',
        note: tr.querySelector('.noteInput')?.value || '',
        count: +tr.querySelector('.count').value || 0,
        wage: +tr.querySelector('.wage').value || 0,
        total: +tr.querySelector('.rowTotal').textContent || 0
      });
    });
    return rows;
  }

  function uniqueKeyForRow(tr){ return tr.querySelector('.date').textContent; }
  function checkDuplicates(){
    const map = new Map();
    let hasDup = false;
    $$('#tableContainer tbody tr').forEach(tr => {
      tr.classList.remove('dup');
      const key = uniqueKeyForRow(tr);
      if(map.has(key)){ tr.classList.add('dup'); hasDup = true; }
      else map.set(key, true);
    });
    return hasDup;
  }

  function recalc(){
    let total = 0, daysWorked = 0, totalWorkers = 0;
    $$('#tableContainer tbody tr').forEach(tr => {
      const c = +tr.querySelector('.count').value || 0;
      const w = +tr.querySelector('.wage').value || 0;
      const rowTotal = c * w;
      tr.querySelector('.rowTotal').textContent = rowTotal.toFixed(2);
      total += rowTotal;
      if(c > 0) daysWorked += 1;
      totalWorkers += c;
    });
    const totalCell = byId('totalCell');
    if(totalCell) totalCell.textContent = total.toFixed(2);
    grandTotalEl.textContent = total ? `المجموع الكلي للشهر: ₪ ${total.toFixed(2)}` : '';
    extraSummaryEl.textContent = `عدد أيام الدوام: ${daysWorked} — مجموع عدد العمال: ${totalWorkers}`;
    checkDuplicates();
  }

  // تخزين
  function saveState(){
    const key = storageKey(); if(!key){ alert('ادخل الاسم أولاً'); return; }
    const state = { ctx, month:+monthEl.value||null, year:+yearEl.value||null, defaultWage:+defaultWageEl.value||0, rows: collectRows() };
    localStorage.setItem(key, JSON.stringify(state));
    alert('تم الحفظ لهذه المساحة.');
  }
  function loadState(){
    const key = storageKey(); if(!key) return;
    const raw = localStorage.getItem(key); if(!raw) return;
    try {
      const s = JSON.parse(raw);
      if(s.month) monthEl.value = s.month;
      if(s.year) yearEl.value = s.year;
      if(s.defaultWage) defaultWageEl.value = s.defaultWage;
      if(s.month && s.year) {
        buildTable(s.year, s.month);
        const tbody = $('#tableContainer tbody');
        const byDate = {};
        (s.rows||[]).forEach(r => { if(!byDate[r.date]) byDate[r.date]=[]; byDate[r.date].push(r); });
        Object.entries(byDate).forEach(([date,list])=>{
          const [yy,mm,dd] = date.split('-').map(Number);
          const have = Array.from(tbody.querySelectorAll('tr')).filter(tr => tr.querySelector('.date').textContent===date).length;
          for(let i=have; i<list.length; i++) addRow(tbody, yy, mm, dd);
          const rowsForDate = Array.from(tbody.querySelectorAll('tr')).filter(tr => tr.querySelector('.date').textContent===date);
          list.forEach((r, idx) => {
            const tr = rowsForDate[idx];
            tr.querySelector('.count').value = r.count || 0;
            tr.querySelector('.wage').value = r.wage || 0;
            if(ctx.mode==='worker') tr.querySelector('.siteInput').value = r.site || '';
            if(ctx.mode==='site') tr.querySelector('.noteInput').value = r.note || '';
          });
        });
      }
    } catch(e){ console.error(e); }
  }
  function backupJSON(){
    const key = storageKey(); if(!key){ alert('ادخل الاسم أولاً'); return; }
    const raw = localStorage.getItem(key) || '{}';
    const blob = new Blob([raw], {type:'application/json;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `backup_${ctx.mode}_${ctx.slug}.json`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }
  function importJSON(file){
    const reader = new FileReader();
    reader.onload = () => {
      try{
        const data = JSON.parse(reader.result);
        const key = storageKey(); if(!key){ alert('ادخل الاسم أولاً'); return; }
        localStorage.setItem(key, JSON.stringify(data));
        alert('تم الاستيراد لهذه المساحة.');
        location.reload();
      }catch(e){ alert('ملف غير صالح'); }
    };
    reader.readAsText(file, 'utf-8');
  }

  // CSV
  function exportCSV(){
    if(checkDuplicates()){ alert('هناك تكرار في نفس اليوم. أصلحه قبل التصدير.'); return; }
    const rows = collectRows();
    const headers = ['المساحة','التاريخ','اليوم','مكان العمل/ملاحظة','عدد العمال','اليومية','المجموع'];
    const lines = [headers.join(',')];
    rows.forEach(r => {
      const space = `${ctx.mode}:${ctx.name}`;
      const cell3 = (ctx.mode==='worker') ? r.site : r.note;
      const line = [space, r.date, r.day, cell3, r.count, r.wage, r.total]
        .map(v => `"${String(v).replace(/"/g,'""')}"`).join(',');
      lines.push(line);
    });
    const csv = lines.join('\n');
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href=url; a.download=`سجل_${ctx.mode}_${ctx.slug}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  // PDF (A4, أبيض، مع الملخص)
  function openPdfView(){
    if(checkDuplicates()){ alert('هناك تكرار في نفس اليوم. أصلحه قبل التصدير.'); return; }
    const rows = collectRows();
    const total = rows.reduce((s,r)=>s+(+r.total||0),0);
    const daysWorked = rows.reduce((s,r)=> s + ((+r.count||0) > 0 ? 1:0), 0);
    const totalWorkers = rows.reduce((s,r)=> s + (+r.count||0), 0);
    const title = (ctx.mode==='worker'?'تقرير العامل الرئيسي: ':'تقرير مكان العمل: ') + ctx.name;
    const cell3Title = (ctx.mode==='worker') ? 'مكان العمل' : 'ملاحظة';
    const y = +yearEl.value || ''; const m = +monthEl.value || '';

    let table = '<table style="width:100%;border-collapse:collapse;font-size:14px">';
    table += '<thead><tr>';
    ['التاريخ','اليوم',cell3Title,'عدد العمال','اليومية (₪)','المجموع (₪)'].forEach(h=>{
      table += `<th style="border:1px solid #ddd;padding:6px;background:#f3f3f3">${h}</th>`;
    });
    table += '</tr></thead><tbody>';
    rows.forEach(r=>{
      const cell3 = (ctx.mode==='worker') ? r.site : r.note;
      table += '<tr>' +
        [`${r.date}`, `${r.day}`, `${cell3||''}`, `${r.count}`, `${r.wage}`, `${(+r.total).toFixed(2)}`]
          .map(td=>`<td style="border:1px solid #ddd;padding:6px;text-align:center">${td}</td>`).join('') +
        '</tr>';
    });
    table += '</tbody>';
    table += `<tfoot>
      <tr><td colspan="5" style="border:1px solid #ddd;padding:6px;text-align:left"><strong>الإجمالي</strong></td><td style="border:1px solid #ddd;padding:6px;text-align:center"><strong>${total.toFixed(2)}</strong></td></tr>
      <tr><td colspan="6" style="border:1px solid #ddd;padding:6px;text-align:left">عدد أيام الدوام: ${daysWorked} — مجموع عدد العمال: ${totalWorkers}</td></tr>
    </tfoot>`;
    table += '</table>';

    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head>
      <meta charset="UTF-8">
      <title>PDF</title>
      <style>
        @page { size:A4; margin:12mm; }
        body { font-family:-apple-system,system-ui,'Segoe UI',Tahoma,Arial,'Noto Naskh Arabic','Noto Kufi Arabic',sans-serif; background:#ffffff;color:#000; }
        .head { display:flex; align-items:center; gap:10px; justify-content:space-between; }
        .brand { display:flex; align-items:center; gap:10px; }
        .brand .t1 { font-weight:800; font-size:18px; }
        .brand .t2 { color:#444; }
        img.logo { height:48px; border-radius:6px; }
        h1 { font-size:22px; margin:10px 0; }
        .muted { color:#666; }
      </style>
    </head><body>
      <div class="head">
        <div class="brand">
          <img class="logo" src="logo.jpeg" alt="logo">
          <div>
            <div class="t1">איובי לחשמל وشיפוצים</div>
            <div class="t2 muted">سجل الحضور اليومي</div>
          </div>
        </div>
        <div class="muted">التاريخ: ${new Date().toISOString().slice(0,10)}</div>
      </div>
      <h1>${title}</h1>
      <div class="muted">الشهر: ${m} / السنة: ${y}</div>
      ${table}
      <p class="muted">للحفظ كـ PDF: من مشاركة المتصفح اختر Print ثم Save as PDF (أو Create PDF).</p>
    </body></html>`;

    const w = window.open('', '_blank');
    w.document.open(); w.document.write(html); w.document.close();
  }

  // أحداث
  saveBtn.addEventListener('click', saveState);
  exportCsvBtn.addEventListener('click', exportCSV);
  openPdfBtn.addEventListener('click', openPdfView);
  backupBtn.addEventListener('click', backupJSON);
  importInput.addEventListener('change', e => { if(e.target.files[0]) importJSON(e.target.files[0]); });
  resetBtn.addEventListener('click', () => {
    if(!ctx.slug) { alert('ادخل الاسم أولاً'); return; }
    if(confirm('مسح بيانات هذه المساحة؟')) { localStorage.removeItem(storageKey()); location.reload(); }
  });

  // تهيئة
  byId('yearNow').textContent = new Date().getFullYear();
  const now = new Date(); monthEl.value = now.getMonth()+1; yearEl.value = now.getFullYear();
})();