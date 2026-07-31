/* app.js — منطق تطبيق "دفتري" */

const EXPENSE_CATEGORIES = ['إيجار المحل', 'كهرباء', 'مياه', 'رواتب وعمالة', 'صيانة', 'نقل وتوصيل', 'أخرى'];

const state = {
  view: 'pos',
  cart: [],           // [{productId, name, price, qty}]
  posCategory: 'الكل',
  posQuery: '',
  invQuery: '',
  expCategory: 'الكل',
  reportRange: 'today',
  settings: DB.getSettings(),
};

/* ============ Helpers ============ */
function money(n) {
  const v = Number(n) || 0;
  return v.toLocaleString('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function currency() { return state.settings.currency || 'ج.م'; }
function fmtMoney(n) { return `${money(n)} ${currency()}`; }
function todayISO() { return new Date().toISOString().slice(0, 10); }
function nowISO() { return new Date().toISOString(); }
function initials(name) {
  return (name || '?').trim().slice(0, 2);
}
function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ============ Navigation ============ */
function switchView(name) {
  state.view = name;
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.dataset.view === name));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  if (name === 'pos') renderPOS();
  if (name === 'inventory') renderInventory();
  if (name === 'expenses') renderExpenses();
  if (name === 'reports') renderReports();
  if (name === 'settings') renderSettingsForm();
}

function initNav() {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
}

/* ============ Modal ============ */
function openModal(html) {
  document.getElementById('modalSheet').innerHTML = html;
  document.getElementById('modalOverlay').hidden = false;
}
function closeModal() {
  document.getElementById('modalOverlay').hidden = true;
  document.getElementById('modalSheet').innerHTML = '';
}
document.getElementById('modalOverlay').addEventListener('click', (e) => {
  if (e.target.id === 'modalOverlay') closeModal();
});

/* ================================================================
   POS VIEW
   ================================================================ */
function getProductCategories() {
  const cats = new Set(DB.getProducts().map(p => p.category).filter(Boolean));
  return ['الكل', ...cats];
}

function renderPOS() {
  renderPosChips();
  renderProductGrid();
  renderCart();
}

function renderPosChips() {
  const wrap = document.getElementById('posCategoryChips');
  const cats = getProductCategories();
  wrap.innerHTML = '';
  cats.forEach(c => {
    const chip = el(`<button class="chip ${c === state.posCategory ? 'active' : ''}">${c}</button>`);
    chip.addEventListener('click', () => { state.posCategory = c; renderPosChips(); renderProductGrid(); });
    wrap.appendChild(chip);
  });
}

function renderProductGrid() {
  const grid = document.getElementById('posProductGrid');
  let products = DB.getProducts();
  if (state.posCategory !== 'الكل') products = products.filter(p => p.category === state.posCategory);
  if (state.posQuery.trim()) {
    const q = state.posQuery.trim().toLowerCase();
    products = products.filter(p => (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q));
  }
  grid.innerHTML = '';
  if (!products.length) {
    grid.appendChild(el(`<div class="empty-state small" style="grid-column:1/-1">
      <p>لا توجد منتجات مطابقة</p>
      <span>أضف منتجات من تبويب المخزون</span>
    </div>`));
    return;
  }
  products.forEach(p => {
    const low = Number(p.qty) <= Number(p.minQty ?? 3);
    const out = Number(p.qty) <= 0;
    const card = el(`
      <div class="product-card ${out ? 'out-of-stock' : ''}">
        <div class="product-card-icon">${initials(p.name)}</div>
        <div class="product-card-name">${escapeHtml(p.name)}</div>
        <div class="product-card-footer">
          <span class="product-card-price">${fmtMoney(p.price)}</span>
        </div>
        <div class="product-card-stock ${low ? 'low' : ''}">${out ? 'نفد المخزون' : `متوفر: ${p.qty}`}</div>
      </div>`);
    if (!out) card.addEventListener('click', () => addToCart(p));
    grid.appendChild(card);
  });
}

function addToCart(product) {
  const existing = state.cart.find(i => i.productId === product.id);
  const currentQty = existing ? existing.qty : 0;
  if (currentQty + 1 > Number(product.qty)) {
    toast('الكمية المتاحة في المخزون غير كافية');
    return;
  }
  if (existing) existing.qty += 1;
  else state.cart.push({ productId: product.id, name: product.name, price: Number(product.price), qty: 1 });
  renderCart();
}

function changeCartQty(productId, delta) {
  const item = state.cart.find(i => i.productId === productId);
  if (!item) return;
  const product = DB.getProducts().find(p => p.id === productId);
  const newQty = item.qty + delta;
  if (newQty <= 0) {
    state.cart = state.cart.filter(i => i.productId !== productId);
  } else if (product && newQty > Number(product.qty)) {
    toast('الكمية المتاحة في المخزون غير كافية');
    return;
  } else {
    item.qty = newQty;
  }
  renderCart();
}

function renderCart() {
  const list = document.getElementById('cartList');
  const emptyMsg = document.getElementById('cartEmpty');
  list.innerHTML = '';
  if (!state.cart.length) {
    list.appendChild(emptyMsg || el(`<div class="empty-state small" id="cartEmpty"><p>لم تُضف أي منتجات بعد</p><span>اضغط على منتج من القائمة لإضافته للفاتورة</span></div>`));
  } else {
    state.cart.forEach(item => {
      const row = el(`
        <div class="cart-row-item">
          <span class="cname">${escapeHtml(item.name)}</span>
          <div class="qty-stepper">
            <button data-act="minus">−</button>
            <span>${item.qty}</span>
            <button data-act="plus">+</button>
          </div>
          <span class="cprice">${fmtMoney(item.price * item.qty)}</span>
        </div>`);
      row.querySelector('[data-act=minus]').addEventListener('click', () => changeCartQty(item.productId, -1));
      row.querySelector('[data-act=plus]').addEventListener('click', () => changeCartQty(item.productId, 1));
      list.appendChild(row);
    });
  }
  const count = state.cart.reduce((s, i) => s + i.qty, 0);
  const total = state.cart.reduce((s, i) => s + i.qty * i.price, 0);
  document.getElementById('cartCount').textContent = count;
  document.getElementById('cartTotal').textContent = money(total);
  document.getElementById('checkoutBtn').disabled = state.cart.length === 0;
}

function checkout() {
  if (!state.cart.length) return;
  const total = state.cart.reduce((s, i) => s + i.qty * i.price, 0);
  const sale = {
    dateISO: nowISO(),
    items: state.cart.map(i => ({ productId: i.productId, name: i.name, price: i.price, qty: i.qty })),
    total,
  };
  DB.addSale(sale);
  state.cart.forEach(i => DB.adjustStock(i.productId, -i.qty));
  state.cart = [];
  renderCart();
  renderProductGrid();
  toast(`تم إتمام البيع بقيمة ${fmtMoney(total)}`);
}

/* ================================================================
   INVENTORY VIEW
   ================================================================ */
function renderInventory() {
  const products = DB.getProducts();
  const list = document.getElementById('inventoryList');
  const emptyState = document.getElementById('inventoryEmpty');
  let filtered = products;
  if (state.invQuery.trim()) {
    const q = state.invQuery.trim().toLowerCase();
    filtered = filtered.filter(p => (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q));
  }

  document.getElementById('invTotalCount').textContent = products.length;
  document.getElementById('invLowCount').textContent = products.filter(p => Number(p.qty) <= Number(p.minQty ?? 3)).length;
  const totalValue = products.reduce((s, p) => s + Number(p.qty) * Number(p.cost || p.price || 0), 0);
  document.getElementById('invTotalValue').textContent = money(totalValue);

  list.innerHTML = '';
  emptyState.hidden = products.length !== 0;
  if (!filtered.length && products.length) {
    list.appendChild(el(`<div class="empty-state small"><p>لا توجد نتائج</p><span>جرّب كلمة بحث أخرى</span></div>`));
    return;
  }

  filtered.forEach(p => {
    const low = Number(p.qty) <= Number(p.minQty ?? 3);
    const row = el(`
      <div class="item-row">
        <div class="item-avatar ${low ? 'danger' : ''}">${initials(p.name)}</div>
        <div class="item-body">
          <div class="item-title">${escapeHtml(p.name)}</div>
          <div class="item-sub">${p.category ? escapeHtml(p.category) + ' · ' : ''}الكمية: ${p.qty}${low ? '' : ''}</div>
          ${low ? `<span class="item-tag">مخزون منخفض</span>` : ''}
        </div>
        <div class="item-meta">
          <div class="item-price">${fmtMoney(p.price)}</div>
        </div>
        <div class="item-actions">
          <button class="icon-btn" data-act="edit" title="تعديل">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="icon-btn danger" data-act="del" title="حذف">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
          </button>
        </div>
      </div>`);
    row.querySelector('[data-act=edit]').addEventListener('click', () => openProductModal(p));
    row.querySelector('[data-act=del]').addEventListener('click', () => {
      if (confirm(`حذف "${p.name}" من المخزون؟`)) { DB.deleteProduct(p.id); renderInventory(); toast('تم حذف المنتج'); }
    });
    list.appendChild(row);
  });
}

function openProductModal(product) {
  const isEdit = !!product;
  const p = product || { name: '', sku: '', category: '', price: '', cost: '', qty: '', minQty: 3 };
  const html = `
    <div class="modal-header">
      <h2>${isEdit ? 'تعديل منتج' : 'منتج جديد'}</h2>
      <button class="modal-close" id="mClose">×</button>
    </div>
    <form class="modal-body" id="productForm">
      <label>اسم المنتج
        <input type="text" id="pName" required value="${escapeAttr(p.name)}" placeholder="مثال: زجاجة مياه 1 لتر">
      </label>
      <div class="field-row">
        <label>سعر البيع
          <input type="number" id="pPrice" step="0.01" min="0" required value="${p.price}">
        </label>
        <label>سعر التكلفة
          <input type="number" id="pCost" step="0.01" min="0" value="${p.cost ?? ''}">
        </label>
      </div>
      <div class="field-row">
        <label>الكمية المتوفرة
          <input type="number" id="pQty" step="1" min="0" required value="${p.qty}">
        </label>
        <label>حد التنبيه للمخزون المنخفض
          <input type="number" id="pMinQty" step="1" min="0" value="${p.minQty ?? 3}">
        </label>
      </div>
      <div class="field-row">
        <label>الفئة
          <input type="text" id="pCategory" value="${escapeAttr(p.category || '')}" placeholder="مثال: مشروبات">
        </label>
        <label>الكود / الباركود
          <input type="text" id="pSku" value="${escapeAttr(p.sku || '')}" placeholder="اختياري">
        </label>
      </div>
      <div class="modal-actions">
        <button type="submit" class="btn btn-primary btn-block">${isEdit ? 'حفظ التعديلات' : 'إضافة المنتج'}</button>
      </div>
    </form>`;
  openModal(html);
  document.getElementById('mClose').addEventListener('click', closeModal);
  document.getElementById('productForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const data = {
      name: document.getElementById('pName').value.trim(),
      price: parseFloat(document.getElementById('pPrice').value) || 0,
      cost: parseFloat(document.getElementById('pCost').value) || 0,
      qty: parseInt(document.getElementById('pQty').value) || 0,
      minQty: parseInt(document.getElementById('pMinQty').value) || 0,
      category: document.getElementById('pCategory').value.trim(),
      sku: document.getElementById('pSku').value.trim(),
    };
    if (!data.name) return;
    if (isEdit) { DB.updateProduct(p.id, data); toast('تم حفظ التعديلات'); }
    else { DB.addProduct(data); toast('تمت إضافة المنتج'); }
    closeModal();
    renderInventory();
    if (state.view === 'pos') renderPOS();
  });
}

/* ================================================================
   EXPENSES VIEW
   ================================================================ */
function renderExpenseChips() {
  const wrap = document.getElementById('expenseCategoryChips');
  wrap.innerHTML = '';
  ['الكل', ...EXPENSE_CATEGORIES].forEach(c => {
    const chip = el(`<button class="chip ${c === state.expCategory ? 'active' : ''}">${c}</button>`);
    chip.addEventListener('click', () => { state.expCategory = c; renderExpenseChips(); renderExpenseList(); });
    wrap.appendChild(chip);
  });
}

function renderExpenseList() {
  const all = DB.getExpenses();
  let filtered = all;
  if (state.expCategory !== 'الكل') filtered = filtered.filter(e => e.category === state.expCategory);

  const today = todayISO();
  const monthPrefix = today.slice(0, 7);
  const todayTotal = all.filter(e => e.dateISO.slice(0, 10) === today).reduce((s, e) => s + Number(e.amount), 0);
  const monthTotal = all.filter(e => e.dateISO.slice(0, 7) === monthPrefix).reduce((s, e) => s + Number(e.amount), 0);
  document.getElementById('expTodayTotal').textContent = money(todayTotal);
  document.getElementById('expMonthTotal').textContent = money(monthTotal);

  const list = document.getElementById('expenseList');
  const emptyState = document.getElementById('expenseEmpty');
  list.innerHTML = '';
  emptyState.hidden = all.length !== 0;
  if (!filtered.length && all.length) {
    list.appendChild(el(`<div class="empty-state small"><p>لا توجد مصروفات في هذه الفئة</p></div>`));
    return;
  }
  filtered.forEach(e => {
    const row = el(`
      <div class="item-row">
        <div class="item-avatar danger">${initials(e.category)}</div>
        <div class="item-body">
          <div class="item-title">${escapeHtml(e.category)}</div>
          <div class="item-sub">${formatDateLabel(e.dateISO)}${e.note ? ' · ' + escapeHtml(e.note) : ''}</div>
        </div>
        <div class="item-meta">
          <div class="item-price danger">−${fmtMoney(e.amount)}</div>
        </div>
        <div class="item-actions">
          <button class="icon-btn danger" data-act="del" title="حذف">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
          </button>
        </div>
      </div>`);
    row.querySelector('[data-act=del]').addEventListener('click', () => {
      if (confirm('حذف هذا المصروف؟')) { DB.deleteExpense(e.id); renderExpenseList(); toast('تم حذف المصروف'); }
    });
    list.appendChild(row);
  });
}

function renderExpenses() {
  renderExpenseChips();
  renderExpenseList();
}

function openExpenseModal() {
  const html = `
    <div class="modal-header">
      <h2>مصروف جديد</h2>
      <button class="modal-close" id="mClose">×</button>
    </div>
    <form class="modal-body" id="expenseForm">
      <label>نوع المصروف
        <select id="eCategory">
          ${EXPENSE_CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('')}
        </select>
      </label>
      <label id="eCustomWrap" hidden>اسم المصروف
        <input type="text" id="eCustomName" placeholder="مثال: اشتراك إنترنت">
      </label>
      <div class="field-row">
        <label>المبلغ
          <input type="number" id="eAmount" step="0.01" min="0" required>
        </label>
        <label>التاريخ
          <input type="date" id="eDate" value="${todayISO()}">
        </label>
      </div>
      <label>ملاحظة (اختياري)
        <textarea id="eNote" rows="2" placeholder="تفاصيل إضافية..."></textarea>
      </label>
      <div class="modal-actions">
        <button type="submit" class="btn btn-primary btn-block">حفظ المصروف</button>
      </div>
    </form>`;
  openModal(html);
  document.getElementById('mClose').addEventListener('click', closeModal);
  const catSelect = document.getElementById('eCategory');
  const customWrap = document.getElementById('eCustomWrap');
  catSelect.addEventListener('change', () => {
    customWrap.hidden = catSelect.value !== 'أخرى';
  });
  document.getElementById('expenseForm').addEventListener('submit', (e) => {
    e.preventDefault();
    let category = catSelect.value;
    if (category === 'أخرى') {
      const custom = document.getElementById('eCustomName').value.trim();
      if (custom) category = custom;
    }
    const amount = parseFloat(document.getElementById('eAmount').value) || 0;
    if (amount <= 0) return;
    const dateVal = document.getElementById('eDate').value || todayISO();
    const note = document.getElementById('eNote').value.trim();
    DB.addExpense({ category, amount, dateISO: new Date(dateVal + 'T12:00:00').toISOString(), note });
    closeModal();
    renderExpenses();
    toast('تم تسجيل المصروف');
  });
}

/* ================================================================
   REPORTS VIEW
   ================================================================ */
function rangeDates(range) {
  const now = new Date();
  if (range === 'today') {
    return { from: new Date(now.getFullYear(), now.getMonth(), now.getDate()), to: now };
  }
  if (range === 'week') {
    const from = new Date(now); from.setDate(now.getDate() - 6); from.setHours(0, 0, 0, 0);
    return { from, to: now };
  }
  // month
  return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now };
}

function renderReports() {
  document.querySelectorAll('.range-tab').forEach(t => t.classList.toggle('active', t.dataset.range === state.reportRange));
  const { from, to } = rangeDates(state.reportRange);
  const sales = DB.getSales().filter(s => { const d = new Date(s.dateISO); return d >= from && d <= to; });
  const expenses = DB.getExpenses().filter(e => { const d = new Date(e.dateISO); return d >= from && d <= to; });

  const salesTotal = sales.reduce((s, x) => s + Number(x.total), 0);
  const expTotal = expenses.reduce((s, x) => s + Number(x.amount), 0);
  const net = salesTotal - expTotal;

  document.getElementById('repSales').textContent = money(salesTotal);
  document.getElementById('repExpenses').textContent = money(expTotal);
  const netEl = document.getElementById('repNet');
  netEl.textContent = `${net < 0 ? '−' : ''}${money(Math.abs(net))} ${currency()}`;

  // bar chart: last 7 days sales
  const chart = document.getElementById('salesBarChart');
  chart.innerHTML = '';
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const total = DB.getSales().filter(s => s.dateISO.slice(0, 10) === key).reduce((s, x) => s + Number(x.total), 0);
    days.push({ key, total, label: d.toLocaleDateString('ar-EG', { weekday: 'short' }) });
  }
  const max = Math.max(...days.map(d => d.total), 1);
  days.forEach(d => {
    const h = Math.max(4, Math.round((d.total / max) * 92));
    const col = el(`<div class="bar-col"><div class="bar" style="height:${h}px" title="${money(d.total)}"></div><span class="bar-label">${d.label}</span></div>`);
    chart.appendChild(col);
  });

  // top products (within range)
  const topMap = {};
  sales.forEach(s => s.items.forEach(i => {
    topMap[i.name] = (topMap[i.name] || 0) + i.qty * i.price;
  }));
  const top = Object.entries(topMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topList = document.getElementById('topProductsList');
  topList.innerHTML = '';
  if (!top.length) {
    topList.appendChild(el(`<div class="empty-state small"><p>لا توجد مبيعات في هذه الفترة</p></div>`));
  } else {
    top.forEach(([name, total]) => {
      topList.appendChild(el(`
        <div class="item-row">
          <div class="item-avatar">${initials(name)}</div>
          <div class="item-body"><div class="item-title">${escapeHtml(name)}</div></div>
          <div class="item-meta"><div class="item-price success">${fmtMoney(total)}</div></div>
        </div>`));
    });
  }

  // low stock
  const lowStock = DB.getProducts().filter(p => Number(p.qty) <= Number(p.minQty ?? 3));
  const lowList = document.getElementById('lowStockList');
  lowList.innerHTML = '';
  if (!lowStock.length) {
    lowList.appendChild(el(`<div class="empty-state small"><p>لا توجد تنبيهات مخزون حاليًا</p></div>`));
  } else {
    lowStock.forEach(p => {
      lowList.appendChild(el(`
        <div class="item-row">
          <div class="item-avatar danger">${initials(p.name)}</div>
          <div class="item-body"><div class="item-title">${escapeHtml(p.name)}</div><div class="item-sub">متبقٍ: ${p.qty}</div></div>
          <div class="item-meta"><span class="item-tag">منخفض</span></div>
        </div>`));
    });
  }
}

/* ================================================================
   SETTINGS VIEW
   ================================================================ */
function renderSettingsForm() {
  document.getElementById('settingStoreName').value = state.settings.storeName || '';
  document.getElementById('settingOwnerName').value = state.settings.ownerName || '';
  document.getElementById('settingCurrency').value = state.settings.currency || 'ج.م';
}

function initSettings() {
  document.getElementById('settingsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    state.settings = {
      storeName: document.getElementById('settingStoreName').value.trim() || 'دفتري',
      ownerName: document.getElementById('settingOwnerName').value.trim(),
      currency: document.getElementById('settingCurrency').value,
    };
    DB.saveSettings(state.settings);
    document.getElementById('storeNameLabel').textContent = state.settings.storeName;
    toast('تم حفظ الإعدادات');
  });

  document.getElementById('exportDataBtn').addEventListener('click', () => {
    const data = DB.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daftary-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('تم تصدير النسخة الاحتياطية');
  });

  document.getElementById('importDataBtn').addEventListener('click', () => document.getElementById('importFileInput').click());
  document.getElementById('importFileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        DB.importAll(data);
        state.settings = DB.getSettings();
        toast('تم استيراد البيانات بنجاح');
        renderAllViews();
      } catch (err) {
        toast('تعذّر قراءة الملف، تأكد أنه ملف نسخة احتياطية صحيح');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  document.getElementById('loadSampleBtn').addEventListener('click', () => {
    if (DB.getProducts().length && !confirm('سيتم إضافة بيانات تجريبية فوق بياناتك الحالية، متابعة؟')) return;
    loadSampleData();
    toast('تم تحميل بيانات تجريبية');
    renderAllViews();
  });

  document.getElementById('resetDataBtn').addEventListener('click', () => {
    if (confirm('سيتم حذف جميع المنتجات والمبيعات والمصروفات نهائيًا. هل أنت متأكد؟')) {
      DB.wipeAll();
      state.cart = [];
      toast('تم حذف جميع البيانات');
      renderAllViews();
    }
  });
}

function loadSampleData() {
  const products = [
    { name: 'زجاجة مياه 1 لتر', category: 'مشروبات', price: 5, cost: 3, qty: 40, minQty: 10, sku: 'W001' },
    { name: 'شيبسي', category: 'سناكس', price: 10, cost: 6, qty: 25, minQty: 8, sku: 'S001' },
    { name: 'علبة تيشو', category: 'منظفات', price: 15, cost: 10, qty: 4, minQty: 5, sku: 'T001' },
    { name: 'صابون سائل', category: 'منظفات', price: 22, cost: 15, qty: 12, minQty: 4, sku: 'D001' },
    { name: 'شوكولاتة', category: 'سناكس', price: 12, cost: 7, qty: 30, minQty: 6, sku: 'C001' },
    { name: 'عصير مانجو', category: 'مشروبات', price: 8, cost: 5, qty: 2, minQty: 6, sku: 'J001' },
  ];
  products.forEach(p => DB.addProduct(p));

  const savedProducts = DB.getProducts();
  for (let i = 0; i < 10; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const pick = savedProducts[Math.floor(Math.random() * savedProducts.length)];
    const qty = 1 + Math.floor(Math.random() * 3);
    DB.addSale({
      dateISO: d.toISOString(),
      items: [{ productId: pick.id, name: pick.name, price: pick.price, qty }],
      total: pick.price * qty,
    });
  }

  DB.addExpense({ category: 'إيجار المحل', amount: 3000, dateISO: new Date(new Date().setDate(1)).toISOString(), note: 'إيجار الشهر' });
  DB.addExpense({ category: 'كهرباء', amount: 450, dateISO: nowISO(), note: '' });
  DB.addExpense({ category: 'رواتب وعمالة', amount: 1800, dateISO: nowISO(), note: 'راتب موظف' });
}

/* ================================================================
   Utilities
   ================================================================ */
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
function escapeAttr(str) { return escapeHtml(str); }
function formatDateLabel(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function renderAllViews() {
  renderPOS();
  renderInventory();
  renderExpenses();
  renderReports();
  renderSettingsForm();
}

/* ================================================================
   INIT
   ================================================================ */
function init() {
  document.getElementById('storeNameLabel').textContent = state.settings.storeName || 'دفتري';
  document.getElementById('todayDate').textContent = new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });

  initNav();
  initSettings();

  document.getElementById('posSearch').addEventListener('input', (e) => { state.posQuery = e.target.value; renderProductGrid(); });
  document.getElementById('invSearch').addEventListener('input', (e) => { state.invQuery = e.target.value; renderInventory(); });
  document.getElementById('clearCartBtn').addEventListener('click', () => { state.cart = []; renderCart(); });
  document.getElementById('checkoutBtn').addEventListener('click', checkout);

  document.getElementById('addProductBtn').addEventListener('click', () => openProductModal(null));
  document.getElementById('addProductBtnEmpty').addEventListener('click', () => openProductModal(null));

  document.getElementById('addExpenseBtn').addEventListener('click', openExpenseModal);
  document.getElementById('addExpenseBtnEmpty').addEventListener('click', openExpenseModal);

  document.querySelectorAll('.range-tab').forEach(tab => {
    tab.addEventListener('click', () => { state.reportRange = tab.dataset.range; renderReports(); });
  });

  renderAllViews();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

document.addEventListener('DOMContentLoaded', init);
