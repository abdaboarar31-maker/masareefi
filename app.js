(() => {
  const STORE = 'masareefi.v4.items';
  const BUDGET_KEY = 'masareefi.v4.budget';
  const CATS_KEY = 'masareefi.v4.cats';

  const defaultCategories = [
    { name: 'طعام', icon: '🍔' },
    { name: 'مواصلات', icon: '⛽' },
    { name: 'تسوق', icon: '🛍️' },
    { name: 'فواتير', icon: '⚡' }
  ];

  let items = [];
  let categories = [...defaultCategories];
  let budget = Number(localStorage.getItem(BUDGET_KEY)) || 3000;

  try {
    items = JSON.parse(localStorage.getItem(STORE) || '[]');
    const savedCats = JSON.parse(localStorage.getItem(CATS_KEY) || 'null');
    if (Array.isArray(savedCats) && savedCats.length) categories = savedCats;
  } catch {
    items = [];
  }

  const $ = s => document.querySelector(s);
  const list = $('#txList');
  const empty = $('#emptyState');
  const overlay = $('#overlay');
  const toast = $('#toast');

  let editingId = null;
  let formType = 'expense';
  let selectedCat = categories[0]?.name || 'طعام';
  let typeFilter = 'all';
  let searchQuery = '';

  const makeId = () => (crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : (Date.now().toString(36) + Math.random().toString(36).slice(2, 7));

  const fmtDate = d => new Intl.DateTimeFormat('ar', { day: 'numeric', month: 'short' }).format(new Date(d + 'T12:00:00'));
  const fmtMoney = n => `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(n)} ₪`;

  const getCatIcon = name => {
    if (name === 'دخل') return '💰';
    const found = categories.find(c => c.name === name);
    return found ? found.icon : '📌';
  };

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  function renderCategoryGrid() {
    const grid = $('#catGrid');
    grid.innerHTML = categories.map(c => `
      <button type="button" class="cat-option ${c.name === selectedCat ? 'selected' : ''}" data-cat="${c.name}">
        <span class="cat-icon">${c.icon}</span>
        <span>${c.name}</span>
      </button>
    `).join('');
  }

  function syncFormType() {
    document.querySelectorAll('.type-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.type === formType);
    });
    $('#catField').style.display = formType === 'expense' ? 'block' : 'none';
  }

  function syncCategorySelection(cat) {
    const exists = categories.some(c => c.name === cat);
    selectedCat = exists ? cat : (categories[0]?.name || 'طعام');
    renderCategoryGrid();
  }

  function openNewModal(presetType = 'expense') {
    editingId = null;
    $('#formTitle').textContent = 'إضافة عملية';
    $('#submitBtn').textContent = 'حفظ العملية';
    $('#txForm').reset();
    formType = presetType;
    syncFormType();
    syncCategorySelection(categories[0]?.name || 'طعام');
    const now = new Date();
    $('#txDate').value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    overlay.classList.add('open');
    setTimeout(() => $('#txTitle').focus(), 80);
  }

  function openEditModal(item) {
    editingId = item.id;
    $('#formTitle').textContent = 'تعديل العملية';
    $('#submitBtn').textContent = 'حفظ التعديلات';
    formType = item.type;
    syncFormType();
    $('#txTitle').value = item.title;
    $('#txAmount').value = item.amount;
    $('#txDate').value = item.date;
    syncCategorySelection(item.cat);
    overlay.classList.add('open');
    setTimeout(() => $('#txTitle').focus(), 80);
  }

  function closeModal() {
    overlay.classList.remove('open');
    editingId = null;
  }

  function render() {
    items.sort((a, b) => b.date.localeCompare(a.date));

    const expenses = items.filter(x => x.type === 'expense').reduce((s, x) => s + Number(x.amount), 0);
    const income = items.filter(x => x.type === 'income').reduce((s, x) => s + Number(x.amount), 0);
    const net = income - expenses;
    const remaining = Math.max(0, budget - expenses);
    const pct = Math.min(100, Math.round((expenses / budget) * 100));

    $('#totalExpenses').textContent = fmtMoney(expenses);
    $('#miniExpense').textContent = fmtMoney(expenses);
    $('#totalIncome').textContent = fmtMoney(income);
    $('#netBalance').textContent = `الصافي: ${net >= 0 ? '+' : ''}${fmtMoney(net)}`;
    $('#limitLabel').textContent = fmtMoney(budget);
    $('#budgetPercent').textContent = `${pct}% من الحد`;
    $('#remainingText').textContent = expenses > budget
      ? `تجاوزت الميزانية بـ ${fmtMoney(expenses - budget)}`
      : `المتبقي من الميزانية: ${fmtMoney(remaining)}`;

    const bar = $('#progressBar');
    bar.style.width = `${pct}%`;
    bar.classList.toggle('over', expenses > budget);
    $('#budgetInput').value = budget;

    const q = searchQuery.trim().toLowerCase();
    const visible = items.filter(x => {
      const matchType = typeFilter === 'all' || x.type === typeFilter;
      const matchSearch = !q || x.title.toLowerCase().includes(q) || x.cat.toLowerCase().includes(q);
      return matchType && matchSearch;
    });

    $('#countLabel').textContent = `${visible.length} عمليات`;

    if (!visible.length) {
      list.innerHTML = '';
      list.append(empty);
      empty.style.display = 'block';
    } else {
      empty.style.display = 'none';
      list.innerHTML = '';
      visible.forEach(item => {
        const isExp = item.type === 'expense';
        const el = document.createElement('article');
        el.className = 'tx-item';
        el.innerHTML = `
          <div class="cat-badge">${getCatIcon(item.cat)}</div>
          <div class="tx-main">
            <div class="tx-title"></div>
            <div class="tx-meta">
              <span>${item.cat}</span>
              <span>·</span>
              <span>${fmtDate(item.date)}</span>
            </div>
          </div>
          <div class="tx-amount ${isExp ? 'expense' : 'income'}">${isExp ? '-' : '+'}${fmtMoney(item.amount)}</div>
          <div class="tx-actions">
            <button class="edit-btn" aria-label="تعديل" title="تعديل" data-edit="${item.id}">✎</button>
            <button class="del-btn" aria-label="حذف" title="حذف" data-del="${item.id}">×</button>
          </div>
        `;
        el.querySelector('.tx-title').textContent = item.title;
        list.append(el);
      });
    }

    renderStats(expenses);
  }

  function renderStats(totalExp) {
    const box = $('#categoryBreakdown');
    box.innerHTML = categories.map(c => {
      const sum = items.filter(x => x.type === 'expense' && x.cat === c.name).reduce((a, b) => a + Number(b.amount), 0);
      const ratio = totalExp > 0 ? Math.round((sum / totalExp) * 100) : 0;
      return `
        <div class="cat-stat">
          <div class="cat-stat-top">
            <span>${c.icon} ${c.name} (${ratio}%)</span>
            <strong style="color:var(--gold)">${fmtMoney(sum)}</strong>
          </div>
          <div class="cat-bar-bg">
            <div class="cat-bar-fill" style="width:${ratio}%"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function persist() {
    localStorage.setItem(STORE, JSON.stringify(items));
    render();
  }

  $('#newBtn').addEventListener('click', () => openNewModal('expense'));
  $('#quickAddIncome').addEventListener('click', () => openNewModal('income'));
  $('#closeBtn').addEventListener('click', closeModal);
  overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  $('#typeSwitch').addEventListener('click', e => {
    const btn = e.target.closest('.type-btn');
    if (!btn) return;
    formType = btn.dataset.type;
    syncFormType();
  });

  $('#catGrid').addEventListener('click', e => {
    const btn = e.target.closest('.cat-option');
    if (!btn) return;
    syncCategorySelection(btn.dataset.cat);
  });

  $('#txForm').addEventListener('submit', e => {
    e.preventDefault();
    const title = $('#txTitle').value.trim();
    const amount = Number($('#txAmount').value);
    const date = $('#txDate').value;
    if (!title || amount <= 0 || !date) return;

    const payload = {
      type: formType,
      title,
      cat: formType === 'income' ? 'دخل' : selectedCat,
      amount,
      date
    };

    if (editingId) {
      items = items.map(x => x.id === editingId ? { ...x, ...payload } : x);
      persist();
      closeModal();
      showToast('تم تحديث العملية');
    } else {
      items.push({ id: makeId(), ...payload });
      persist();
      closeModal();
      showToast(formType === 'income' ? 'تم تسجيل الدخل' : 'تم تسجيل المصروف');
    }
  });

  list.addEventListener('click', e => {
    const editBtn = e.target.closest('[data-edit]');
    if (editBtn) {
      const found = items.find(x => x.id === editBtn.dataset.edit);
      if (found) openEditModal(found);
      return;
    }
    const delBtn = e.target.closest('[data-del]');
    if (delBtn) {
      items = items.filter(x => x.id !== delBtn.dataset.del);
      persist();
      showToast('تم حذف العملية');
    }
  });

  $('#typeFilters').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    document.querySelectorAll('#typeFilters .chip').forEach(x => x.classList.remove('active'));
    chip.classList.add('active');
    typeFilter = chip.dataset.type;
    render();
  });

  $('#searchInput').addEventListener('input', e => {
    searchQuery = e.target.value;
    render();
  });

  $('#saveBudgetBtn').addEventListener('click', () => {
    const val = Number($('#budgetInput').value);
    if (val >= 100) {
      budget = val;
      localStorage.setItem(BUDGET_KEY, String(budget));
      render();
      showToast('تم تحديث الحد الشهري');
    }
  });

  $('#addCatBtn').addEventListener('click', () => {
    const name = $('#newCatName').value.trim();
    const icon = $('#newCatIcon').value.trim() || '📌';
    if (!name) return showToast('اكتب اسم الفئة أولاً');
    if (categories.some(c => c.name === name)) return showToast('هذه الفئة موجودة بالفعل');

    categories.push({ name, icon });
    localStorage.setItem(CATS_KEY, JSON.stringify(categories));
    $('#newCatName').value = '';
    $('#newCatIcon').value = '';
    renderCategoryGrid();
    render();
    showToast(`تمت إضافة فئة "${name}"`);
  });

  $('#exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ budget, categories, items }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'masareefi-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير النسخة الاحتياطية');
  });

  $('#resetBtn').addEventListener('click', () => {
    if (!items.length) return showToast('السجل فارغ بالفعل');
    items = [];
    persist();
    showToast('تم مسح جميع العمليات');
  });

  document.querySelectorAll('.nav').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav').forEach(x => x.classList.toggle('active', x === btn));
      const tab = btn.dataset.tab;
      $('#homeView').classList.toggle('view-hidden', tab !== 'home');
      $('#statsView').classList.toggle('view-hidden', tab !== 'stats');
      $('#settingsView').classList.toggle('view-hidden', tab !== 'settings');
      $('#newBtn').style.display = tab === 'home' ? 'flex' : 'none';
    });
  });

  function updateClock() {
    const now = new Date();
    $('#todayDate').textContent = new Intl.DateTimeFormat('ar', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
    $('#clock').textContent = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(now);
  }

  renderCategoryGrid();
  updateClock();
  setInterval(updateClock, 30000);
  render();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();