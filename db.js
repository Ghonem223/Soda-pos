/* db.js — طبقة تخزين بسيطة فوق localStorage
   كل بيانات التطبيق تُخزَّن على جهاز المستخدم فقط، دون أي خادم خارجي. */

const DB_KEYS = {
  products: 'daftary_products',
  sales: 'daftary_sales',
  expenses: 'daftary_expenses',
  settings: 'daftary_settings',
};

const DB = {
  _read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      console.error('DB read error', key, e);
      return fallback;
    }
  },
  _write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error('DB write error', key, e);
      return false;
    }
  },

  uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  },

  // ---- Products ----
  getProducts() { return this._read(DB_KEYS.products, []); },
  saveProducts(list) { return this._write(DB_KEYS.products, list); },
  addProduct(p) {
    const list = this.getProducts();
    p.id = this.uid();
    list.unshift(p);
    this.saveProducts(list);
    return p;
  },
  updateProduct(id, patch) {
    const list = this.getProducts();
    const idx = list.findIndex(p => p.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...patch };
    this.saveProducts(list);
    return list[idx];
  },
  deleteProduct(id) {
    const list = this.getProducts().filter(p => p.id !== id);
    this.saveProducts(list);
  },
  adjustStock(id, delta) {
    const list = this.getProducts();
    const idx = list.findIndex(p => p.id === id);
    if (idx === -1) return;
    list[idx].qty = Math.max(0, (Number(list[idx].qty) || 0) + delta);
    this.saveProducts(list);
  },

  // ---- Sales ----
  getSales() { return this._read(DB_KEYS.sales, []); },
  saveSales(list) { return this._write(DB_KEYS.sales, list); },
  addSale(sale) {
    const list = this.getSales();
    sale.id = this.uid();
    list.unshift(sale);
    this.saveSales(list);
    return sale;
  },

  // ---- Expenses ----
  getExpenses() { return this._read(DB_KEYS.expenses, []); },
  saveExpenses(list) { return this._write(DB_KEYS.expenses, list); },
  addExpense(exp) {
    const list = this.getExpenses();
    exp.id = this.uid();
    list.unshift(exp);
    this.saveExpenses(list);
    return exp;
  },
  deleteExpense(id) {
    const list = this.getExpenses().filter(e => e.id !== id);
    this.saveExpenses(list);
  },

  // ---- Settings ----
  getSettings() {
    return this._read(DB_KEYS.settings, {
      storeName: 'دفتري',
      ownerName: '',
      currency: 'ج.م',
    });
  },
  saveSettings(s) { return this._write(DB_KEYS.settings, s); },

  // ---- Backup / restore ----
  exportAll() {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      products: this.getProducts(),
      sales: this.getSales(),
      expenses: this.getExpenses(),
      settings: this.getSettings(),
    };
  },
  importAll(data) {
    if (!data || typeof data !== 'object') throw new Error('ملف غير صالح');
    if (Array.isArray(data.products)) this.saveProducts(data.products);
    if (Array.isArray(data.sales)) this.saveSales(data.sales);
    if (Array.isArray(data.expenses)) this.saveExpenses(data.expenses);
    if (data.settings) this.saveSettings(data.settings);
  },
  wipeAll() {
    localStorage.removeItem(DB_KEYS.products);
    localStorage.removeItem(DB_KEYS.sales);
    localStorage.removeItem(DB_KEYS.expenses);
    // نُبقي الإعدادات (اسم المحل والعملة) بعد الحذف
  },
};
