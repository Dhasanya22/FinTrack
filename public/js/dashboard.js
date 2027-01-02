document.addEventListener('DOMContentLoaded', () => {
  const user = FinTrackAPI.requireAuth();
  if (!user) return;

  const currency = user.currency || 'INR';
  const fmt = (n) => FinTrackAPI.formatMoney(n, currency);
  const esc = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Bonus', 'Investment', 'Gift', 'Other'];
  const EXPENSE_CATEGORIES = [
    'Housing',
    'Food & Dining',
    'Transport',
    'Utilities',
    'Entertainment',
    'Education',
    'Healthcare',
    'Shopping',
    'Travel',
    'Other'
  ];

  // User info in sidebar
  document.getElementById('sidebarUserName').textContent = user.name;
  document.getElementById('sidebarUserEmail').textContent = user.email;
  if (user.role === 'admin') {
    document.getElementById('adminNavLink').classList.remove('d-none');
  }

  document.getElementById('logoutBtn').addEventListener('click', FinTrackAPI.logout);
  document.getElementById('sidebarToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // Month Picker
  const monthPicker = document.getElementById('monthPicker');
  monthPicker.value = FinTrackAPI.getCurrentMonth();

  // State
  let currentTransactions = [];
  let trendChart;
  let categoryChart;
  const txModal = new bootstrap.Modal(document.getElementById('txModal'));
  const contributeModal = new bootstrap.Modal(document.getElementById('contributeModal'));

  const headings = {
    overview: 'Financial Overview',
    transactions: 'Transaction History',
    budgets: 'Monthly Budget Planning',
    savings: 'Savings Goal Tracker',
    reports: 'Monthly Reports',
    ai: 'AI Insights & Assistant'
  };

  let lastPredictedBudget = 0;

  const switchSection = (name) => {
    document.querySelectorAll('.app-section').forEach((s) => s.classList.add('d-none'));
    document.getElementById(`sec-${name}`).classList.remove('d-none');
    document.querySelectorAll('.ft-sidebar-link[data-section]').forEach((b) => {
      b.classList.toggle('active', b.dataset.section === name);
    });
    document.getElementById('sectionHeading').textContent = headings[name] || 'Dashboard';
    document.getElementById('sidebar').classList.remove('open');
  };

  document.querySelectorAll('.ft-sidebar-link[data-section]').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.dataset.section));
  });
  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.dataset.jump));
  });

  const populateCategories = (type, selected) => {
    const select = document.getElementById('txCategory');
    const list = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    select.innerHTML = list
      .map((c) => `<option value="${esc(c)}" ${c === selected ? 'selected' : ''}>${esc(c)}</option>`)
      .join('');
  };

  document.querySelectorAll('input[name="txType"]').forEach((r) => {
    r.addEventListener('change', (e) => populateCategories(e.target.value));
  });

  document.getElementById('openAddTxBtn').addEventListener('click', () => {
    document.getElementById('txForm').reset();
    document.getElementById('txId').value = '';
    document.getElementById('txModalTitle').textContent = 'Add Transaction';
    document.getElementById('txTypeExpense').checked = true;
    document.getElementById('txDate').value = new Date().toISOString().split('T')[0];
    populateCategories('expense');
  });

  // Load Summary (KPIs + Charts + Report)
  const loadSummary = async () => {
    const month = monthPicker.value;
    const data = await FinTrackAPI.request(`/api/transactions/summary?month=${month}`);

    document.getElementById('kpiBalance').textContent = fmt(data.totalBalance);
    document.getElementById('kpiIncome').textContent = fmt(data.monthlyIncome);
    document.getElementById('kpiExpense').textContent = fmt(data.monthlyExpense);
    document.getElementById('kpiSavings').textContent = fmt(data.monthlySavings);
    document.getElementById('kpiSavingsRate').textContent = `${data.savingsRate}% savings rate`;

    const budgetNote = document.getElementById('kpiBudgetNote');
    if (data.overallBudget > 0) {
      const pct = Math.round((data.monthlyExpense / data.overallBudget) * 100);
      budgetNote.textContent = `${pct}% of ${fmt(data.overallBudget)} budget`;
      budgetNote.className = pct > 100 ? 'small mt-1 text-danger fw-semibold' : 'small mt-1 text-muted';
    } else {
      budgetNote.textContent = 'No overall budget set';
      budgetNote.className = 'small mt-1 text-muted';
    }

    // Trend Chart
    const trendCanvas = document.getElementById('trendChart');
    if (trendChart) trendChart.destroy();
    trendChart = new Chart(trendCanvas, {
      type: 'bar',
      data: {
        labels: data.monthlyTrend.map((m) => m.label),
        datasets: [
          {
            label: 'Income',
            data: data.monthlyTrend.map((m) => m.income),
            backgroundColor: '#059669',
            borderRadius: 6,
            maxBarThickness: 28
          },
          {
            label: 'Expense',
            data: data.monthlyTrend.map((m) => m.expense),
            backgroundColor: '#f87171',
            borderRadius: 6,
            maxBarThickness: 28
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', align: 'end', labels: { usePointStyle: true, boxWidth: 10 } } },
        scales: {
          x: { grid: { display: false } },
          y: { grid: { color: '#f1f5f9' } }
        }
      }
    });

    // Category Doughnut Chart
    const catCanvas = document.getElementById('categoryChart');
    const emptyMsg = document.getElementById('categoryEmpty');
    if (categoryChart) categoryChart.destroy();

    if (!data.categoryBreakdown.length) {
      emptyMsg.classList.remove('d-none');
    } else {
      emptyMsg.classList.add('d-none');
      categoryChart = new Chart(catCanvas, {
        type: 'doughnut',
        data: {
          labels: data.categoryBreakdown.map((c) => c.category),
          datasets: [
            {
              data: data.categoryBreakdown.map((c) => c.total),
              backgroundColor: ['#0f172a', '#059669', '#4f46e5', '#f59e0b', '#06b6d4', '#ec4899', '#94a3b8'],
              borderWidth: 2,
              borderColor: '#ffffff'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, usePointStyle: true } } }
        }
      });
    }

    // Reports Tab Data
    document.getElementById('reportMonthSubtitle').textContent = `Summary for ${data.month}`;
    document.getElementById('repIncome').textContent = fmt(data.monthlyIncome);
    document.getElementById('repExpense').textContent = fmt(data.monthlyExpense);
    document.getElementById('repSavings').textContent = fmt(data.monthlySavings);

    const repBody = document.getElementById('reportCategoryBody');
    if (!data.categoryBreakdown.length) {
      repBody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-3">No expense data for this month.</td></tr>';
    } else {
      repBody.innerHTML = data.categoryBreakdown
        .map((c) => {
          const share = data.monthlyExpense > 0 ? ((c.total / data.monthlyExpense) * 100).toFixed(1) : '0.0';
          return `
            <tr>
              <td class="fw-semibold">${esc(c.category)}</td>
              <td class="text-center">${c.count}</td>
              <td class="text-end tabular-nums fw-semibold">${fmt(c.total)}</td>
              <td class="text-end tabular-nums">${share}%</td>
            </tr>
          `;
        })
        .join('');
    }
  };

  // Load Transactions
  const loadTransactions = async () => {
    const params = new URLSearchParams({ month: monthPicker.value });
    const type = document.getElementById('txTypeFilter').value;
    const category = document.getElementById('txCategoryFilter').value;
    const search = document.getElementById('txSearch').value.trim();

    if (type) params.set('type', type);
    if (category && category !== 'All') params.set('category', category);
    if (search) params.set('search', search);

    const data = await FinTrackAPI.request(`/api/transactions?${params.toString()}`);
    currentTransactions = data.transactions;

    // Recent (Overview)
    const recentBody = document.getElementById('recentTxBody');
    if (!currentTransactions.length) {
      recentBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">No transactions yet for this month. Click "Add Entry" to begin!</td></tr>';
    } else {
      recentBody.innerHTML = currentTransactions
        .slice(0, 6)
        .map(
          (tx) => `
          <tr>
            <td><span class="badge ${tx.type === 'income' ? 'ft-badge-income' : 'ft-badge-expense'} rounded-pill">${esc(tx.type)}</span></td>
            <td class="fw-semibold">${esc(tx.title)}</td>
            <td class="text-muted">${esc(tx.category)}</td>
            <td class="text-muted">${FinTrackAPI.formatDate(tx.date)}</td>
            <td class="text-end fw-bold tabular-nums ${tx.type === 'income' ? 'text-success' : 'text-danger'}">
              ${tx.type === 'income' ? '+' : '-'}${fmt(tx.amount)}
            </td>
          </tr>
        `
        )
        .join('');
    }

    // Full Table
    const txBody = document.getElementById('txTableBody');
    if (!currentTransactions.length) {
      txBody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">No matching transactions found.</td></tr>';
      return;
    }

    txBody.innerHTML = currentTransactions
      .map(
        (tx) => `
        <tr>
          <td class="text-muted text-nowrap">${FinTrackAPI.formatDate(tx.date)}</td>
          <td>
            <div class="fw-semibold">${esc(tx.title)}</div>
            ${tx.notes ? `<div class="text-muted" style="font-size:0.76rem;">${esc(tx.notes)}</div>` : ''}
          </td>
          <td><span class="badge ${tx.type === 'income' ? 'ft-badge-income' : 'ft-badge-expense'} rounded-pill">${esc(tx.type)}</span></td>
          <td>${esc(tx.category)}</td>
          <td class="text-muted">${esc(tx.paymentMethod)}</td>
          <td class="text-end fw-bold tabular-nums ${tx.type === 'income' ? 'text-success' : 'text-danger'}">
            ${tx.type === 'income' ? '+' : '-'}${fmt(tx.amount)}
          </td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-secondary py-0 px-2 me-1" data-edit="${esc(tx._id)}" title="Edit"><i class="bi bi-pencil"></i></button>
            <button class="btn btn-sm btn-outline-danger py-0 px-2" data-del="${esc(tx._id)}" title="Delete"><i class="bi bi-trash"></i></button>
          </td>
        </tr>
      `
      )
      .join('');

    txBody.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tx = currentTransactions.find((t) => t._id === btn.dataset.edit);
        if (!tx) return;
        document.getElementById('txId').value = tx._id;
        document.getElementById('txModalTitle').textContent = 'Edit Transaction';
        document.getElementById(tx.type === 'income' ? 'txTypeIncome' : 'txTypeExpense').checked = true;
        populateCategories(tx.type, tx.category);
        document.getElementById('txTitle').value = tx.title;
        document.getElementById('txAmount').value = tx.amount;
        document.getElementById('txDate').value = new Date(tx.date).toISOString().split('T')[0];
        document.getElementById('txMethod').value = tx.paymentMethod || 'UPI';
        document.getElementById('txNotes').value = tx.notes || '';
        txModal.show();
      });
    });

    txBody.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this transaction?')) return;
        try {
          await FinTrackAPI.request(`/api/transactions/${btn.dataset.del}`, { method: 'DELETE' });
          FinTrackAPI.showToast('Transaction deleted.');
          await refreshAll();
        } catch (err) {
          FinTrackAPI.showToast(err.message, 'danger');
        }
      });
    });
  };

  // Load Budgets
  const loadBudgets = async () => {
    const month = monthPicker.value;
    document.getElementById('budgetMonthLabel').textContent = month;
    const data = await FinTrackAPI.request(`/api/budgets?month=${month}`);
    const list = document.getElementById('budgetsList');

    if (!data.budgets.length) {
      list.innerHTML = '<div class="text-muted small py-3 text-center">No budgets set for this month yet. Add one on the left!</div>';
      return;
    }

    list.innerHTML = data.budgets
      .map((b) => {
        const barWidth = Math.min(b.percentUsed, 100);
        const color = b.percentUsed > 100 ? 'bg-danger' : b.percentUsed >= 80 ? 'bg-warning' : 'bg-success';
        return `
          <div class="border rounded-3 p-3">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <div>
                <span class="fw-bold">${esc(b.category)}</span>
                <span class="text-muted small ms-2">${b.percentUsed}% used</span>
              </div>
              <div class="d-flex align-items-center gap-2">
                <span class="small fw-semibold tabular-nums">${fmt(b.spent)} / ${fmt(b.limit)}</span>
                <button class="btn btn-sm btn-link text-danger p-0" data-del-budget="${esc(b._id)}" title="Remove">
                  <i class="bi bi-x-circle"></i>
                </button>
              </div>
            </div>
            <div class="progress" style="height: 8px;">
              <div class="progress-bar ${color}" style="width: ${barWidth}%;"></div>
            </div>
            <div class="small mt-1 ${b.remaining < 0 ? 'text-danger fw-semibold' : 'text-muted'}">
              ${b.remaining < 0 ? `Over budget by ${fmt(Math.abs(b.remaining))}` : `${fmt(b.remaining)} remaining`}
            </div>
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('[data-del-budget]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await FinTrackAPI.request(`/api/budgets/${btn.dataset.delBudget}`, { method: 'DELETE' });
          FinTrackAPI.showToast('Budget removed.');
          await refreshAll();
        } catch (err) {
          FinTrackAPI.showToast(err.message, 'danger');
        }
      });
    });
  };

  // Load Savings Goals
  const loadGoals = async () => {
    const data = await FinTrackAPI.request('/api/savings');
    const grid = document.getElementById('goalsGrid');

    if (!data.goals.length) {
      grid.innerHTML = '<div class="col-12"><div class="ft-card p-4 text-center text-muted small">No savings goals yet. Create your first goal on the left!</div></div>';
      return;
    }

    grid.innerHTML = data.goals
      .map((g) => {
        const pct = Math.min(Math.round((g.currentAmount / g.targetAmount) * 100), 100);
        return `
          <div class="col-md-6">
            <div class="ft-card p-3 h-100 d-flex flex-column justify-content-between">
              <div>
                <div class="d-flex justify-content-between align-items-start mb-2">
                  <div>
                    <h6 class="fw-bold mb-0">${esc(g.title)}</h6>
                    <div class="text-muted small">${g.targetDate ? `Target: ${FinTrackAPI.formatDate(g.targetDate)}` : 'Flexible timeline'}</div>
                  </div>
                  <button class="btn btn-sm btn-link text-danger p-0" data-del-goal="${esc(g._id)}" title="Delete">
                    <i class="bi bi-trash"></i>
                  </button>
                </div>
                <div class="d-flex justify-content-between small mb-1 tabular-nums">
                  <span class="fw-semibold text-success">${fmt(g.currentAmount)}</span>
                  <span class="text-muted">of ${fmt(g.targetAmount)} (${pct}%)</span>
                </div>
                <div class="progress mb-3" style="height: 9px;">
                  <div class="progress-bar bg-success" style="width: ${pct}%;"></div>
                </div>
              </div>
              <button class="btn btn-ft-outline btn-sm w-100" data-contrib="${esc(g._id)}" data-title="${esc(g.title)}">
                <i class="bi bi-plus-circle me-1"></i> Add Contribution
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-contrib]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('contribGoalId').value = btn.dataset.contrib;
        document.getElementById('contribGoalName').textContent = `Goal: ${btn.dataset.title}`;
        document.getElementById('contribAmount').value = '';
        contributeModal.show();
      });
    });

    grid.querySelectorAll('[data-del-goal]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this savings goal?')) return;
        try {
          await FinTrackAPI.request(`/api/savings/${btn.dataset.delGoal}`, { method: 'DELETE' });
          FinTrackAPI.showToast('Savings goal deleted.');
          await loadGoals();
        } catch (err) {
          FinTrackAPI.showToast(err.message, 'danger');
        }
      });
    });
  };

  // Transaction Form Submit
  document.getElementById('txForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('txId').value;
    const type = document.querySelector('input[name="txType"]:checked').value;
    const payload = {
      type,
      title: document.getElementById('txTitle').value.trim(),
      amount: Number(document.getElementById('txAmount').value),
      date: document.getElementById('txDate').value,
      category: document.getElementById('txCategory').value,
      paymentMethod: document.getElementById('txMethod').value,
      notes: document.getElementById('txNotes').value.trim()
    };

    try {
      if (id) {
        await FinTrackAPI.request(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        FinTrackAPI.showToast('Transaction updated!');
      } else {
        await FinTrackAPI.request('/api/transactions', { method: 'POST', body: JSON.stringify(payload) });
        FinTrackAPI.showToast('Transaction added!');
      }
      txModal.hide();
      await refreshAll();
    } catch (err) {
      FinTrackAPI.showToast(err.message, 'danger');
    }
  });

  // Budget Form Submit
  document.getElementById('budgetForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await FinTrackAPI.request('/api/budgets', {
        method: 'POST',
        body: JSON.stringify({
          month: monthPicker.value,
          category: document.getElementById('budgetCategory').value,
          limit: Number(document.getElementById('budgetLimit').value)
        })
      });
      document.getElementById('budgetLimit').value = '';
      FinTrackAPI.showToast('Budget saved!');
      await refreshAll();
    } catch (err) {
      FinTrackAPI.showToast(err.message, 'danger');
    }
  });

  // Goal Form Submit
  document.getElementById('goalForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await FinTrackAPI.request('/api/savings', {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('goalTitle').value.trim(),
          targetAmount: Number(document.getElementById('goalTarget').value),
          currentAmount: Number(document.getElementById('goalCurrent').value) || 0,
          targetDate: document.getElementById('goalDate').value || undefined
        })
      });
      e.target.reset();
      FinTrackAPI.showToast('Savings goal created!');
      await loadGoals();
    } catch (err) {
      FinTrackAPI.showToast(err.message, 'danger');
    }
  });

  // Contribution Submit
  document.getElementById('contributeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('contribGoalId').value;
    const amount = Number(document.getElementById('contribAmount').value);
    try {
      await FinTrackAPI.request(`/api/savings/${id}/contribute`, {
        method: 'PATCH',
        body: JSON.stringify({ amount })
      });
      contributeModal.hide();
      FinTrackAPI.showToast('Contribution added!');
      await loadGoals();
    } catch (err) {
      FinTrackAPI.showToast(err.message, 'danger');
    }
  });

  // CSV Export
  document.getElementById('exportCsvBtn').addEventListener('click', () => {
    if (!currentTransactions.length) {
      return FinTrackAPI.showToast('No transactions to export for this month.', 'warning');
    }
    const header = ['Date', 'Type', 'Title', 'Category', 'Payment Method', 'Amount', 'Notes'];
    const rows = currentTransactions.map((t) => [
      new Date(t.date).toISOString().split('T')[0],
      t.type,
      `"${String(t.title).replace(/"/g, '""')}"`,
      `"${String(t.category).replace(/"/g, '""')}"`,
      t.paymentMethod,
      t.amount,
      `"${String(t.notes || '').replace(/"/g, '""')}"`
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FinTrack-Report-${monthPicker.value}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('applyTxFilterBtn').addEventListener('click', loadTransactions);
  monthPicker.addEventListener('change', () => refreshAll());

  // Render markdown-lite (**bold**) safely after HTML escaping
  const renderRichText = (raw) =>
    esc(raw).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');

  // Load AI Insights (Python ML / Statistical Engine)
  const loadAIInsights = async () => {
    const month = monthPicker.value;
    try {
      const data = await FinTrackAPI.request(`/api/ai/insights?month=${month}`);
      const ea = data.expenseAnalyzer;
      const bp = data.budgetPrediction;
      const us = data.unusualSpending;
      const recs = data.savingRecommendations || [];

      // Health Score Banner
      document.getElementById('aiHealthRing').style.setProperty('--score', ea.healthScore);
      document.getElementById('aiHealthScore').textContent = ea.healthScore;
      document.getElementById('aiHealthLabel').textContent = `Financial Health: ${ea.healthLabel}`;
      document.getElementById('aiEngineBadge').textContent =
        data.engine === 'python-ai-v1' ? 'Python AI Engine' : 'Smart Analytics Engine';
      document.getElementById('aiTrendSummary').textContent =
        `Savings Rate: ${ea.savingsRate}% · Expense trend is ${ea.trendDirection}`;

      // Essential vs Discretionary
      document.getElementById('aiEssentialText').textContent = `${fmt(ea.essentialSpend)} (${ea.essentialPercent}%)`;
      document.getElementById('aiEssentialBar').style.width = `${ea.essentialPercent}%`;
      document.getElementById('aiDiscretionaryText').textContent = `${fmt(ea.discretionarySpend)} (${ea.discretionaryPercent}%)`;
      document.getElementById('aiDiscretionaryBar').style.width = `${ea.discretionaryPercent}%`;

      // Recurring expenses
      const recEl = document.getElementById('aiRecurringList');
      if (!ea.recurringExpenses.length) {
        recEl.innerHTML = '<div>No recurring expenses detected yet (needs same title across 2+ months).</div>';
      } else {
        recEl.innerHTML = ea.recurringExpenses
          .map(
            (r) => `
            <div class="d-flex justify-content-between align-items-center bg-light rounded-3 px-3 py-2">
              <span class="fw-medium text-dark">${esc(r.title)} <span class="text-muted">(${r.monthsSeen} mo)</span></span>
              <span class="fw-semibold tabular-nums text-dark">${fmt(r.averageAmount)}/mo</span>
            </div>
          `
          )
          .join('');
      }

      // Smart Budget Prediction
      lastPredictedBudget = bp.predictedOverallBudget || 0;
      document.getElementById('aiPredictedBudget').textContent = fmt(lastPredictedBudget);
      document.getElementById('aiPredConfidence').textContent = `${bp.confidence} confidence`;
      document.getElementById('aiPredMethod').textContent = `${bp.method} · ${bp.monthsAnalyzed} mo analyzed`;
      const applyBtn = document.getElementById('applyPredictedBudgetBtn');
      applyBtn.classList.toggle('d-none', lastPredictedBudget <= 0);

      const predBody = document.getElementById('aiPredCategoryBody');
      if (!bp.categories.length) {
        predBody.innerHTML = '<tr><td colspan="3" class="text-center text-muted py-3">Add expenses to unlock category predictions.</td></tr>';
      } else {
        predBody.innerHTML = bp.categories
          .map(
            (c) => `
            <tr>
              <td class="fw-semibold">${esc(c.category)}</td>
              <td class="text-end tabular-nums text-muted">${fmt(c.averageMonthly)}</td>
              <td class="text-end tabular-nums fw-bold text-primary">${fmt(c.predictedNextMonth)}</td>
            </tr>
          `
          )
          .join('');
      }

      // Unusual Spending Detection
      document.getElementById('aiAnomalyCount').textContent = `${us.count} flagged`;
      const anomEl = document.getElementById('aiAnomaliesList');
      if (!us.items.length) {
        anomEl.innerHTML = '<div class="alert alert-success py-2 px-3 mb-0 small"><i class="bi bi-check-circle me-1"></i>No unusual spending spikes detected!</div>';
      } else {
        anomEl.innerHTML = us.items
          .map(
            (a) => `
            <div class="border rounded-3 p-2 px-3 ${a.severity === 'high' ? 'border-danger border-opacity-50 bg-danger bg-opacity-10' : 'bg-warning bg-opacity-10 border-warning border-opacity-50'}">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <span class="fw-bold text-dark">${esc(a.title)} <span class="badge ${a.severity === 'high' ? 'text-bg-danger' : 'text-bg-warning'} ms-1">${esc(a.severity)}</span></span>
                <span class="fw-bold tabular-nums text-danger">${fmt(a.amount)}</span>
              </div>
              <div class="text-muted" style="font-size:0.78rem;">${esc(a.reason)}</div>
            </div>
          `
          )
          .join('');
      }

      // Saving Recommendations
      const recsEl = document.getElementById('aiRecommendationsList');
      recsEl.innerHTML = recs
        .map((r) => {
          const badge =
            r.priority === 'high' ? 'text-bg-danger' : r.priority === 'medium' ? 'text-bg-warning' : 'text-bg-success';
          return `
            <div class="border rounded-3 p-2 px-3">
              <div class="d-flex justify-content-between align-items-center gap-2 mb-1">
                <span class="fw-bold text-dark">${esc(r.title)}</span>
                <span class="badge ${badge} rounded-pill text-uppercase" style="font-size:0.65rem;">${esc(r.priority)}</span>
              </div>
              <div class="text-muted" style="font-size:0.8rem;">${esc(r.detail)}</div>
            </div>
          `;
        })
        .join('');
    } catch (err) {
      document.getElementById('aiHealthLabel').textContent = 'AI Insights unavailable';
      document.getElementById('aiTrendSummary').textContent = err.message;
    }
  };

  // Apply Suggested Overall Budget in 1 click
  document.getElementById('applyPredictedBudgetBtn').addEventListener('click', async () => {
    if (lastPredictedBudget <= 0) return;
    try {
      await FinTrackAPI.request('/api/budgets', {
        method: 'POST',
        body: JSON.stringify({
          month: monthPicker.value,
          category: 'Overall',
          limit: Math.round(lastPredictedBudget)
        })
      });
      FinTrackAPI.showToast(`Applied AI budget of ${fmt(lastPredictedBudget)}!`);
      await refreshAll();
    } catch (err) {
      FinTrackAPI.showToast(err.message, 'danger');
    }
  });

  document.getElementById('refreshAiBtn').addEventListener('click', loadAIInsights);

  // AI Financial Assistant Chat
  const chatWindow = document.getElementById('aiChatWindow');
  const chatInput = document.getElementById('aiChatInput');
  const chatSendBtn = document.getElementById('aiChatSendBtn');

  const appendChat = (text, role) => {
    const bubble = document.createElement('div');
    bubble.className = `ft-chat-msg ${role === 'user' ? 'ft-chat-user' : 'ft-chat-ai'}`;
    bubble.innerHTML = role === 'user' ? esc(text) : renderRichText(text);
    chatWindow.appendChild(bubble);
    chatWindow.scrollTop = chatWindow.scrollHeight;
    return bubble;
  };

  const askAssistant = async (question) => {
    if (!question) return;
    appendChat(question, 'user');
    chatInput.value = '';
    chatSendBtn.disabled = true;
    const thinking = appendChat('Analyzing your transactions...', 'ai');

    try {
      const data = await FinTrackAPI.request('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({ question, month: monthPicker.value })
      });
      thinking.innerHTML = renderRichText(data.answer);
      const sourceLabel =
        data.source === 'gemini-ai'
          ? 'Gemini AI + Your Data'
          : data.source === 'python-ai-engine'
            ? 'Python AI Engine'
            : 'Data-Grounded AI';
      document.getElementById('aiChatSource').textContent = sourceLabel;
    } catch (err) {
      thinking.textContent = `Error: ${err.message}`;
    } finally {
      chatSendBtn.disabled = false;
      chatWindow.scrollTop = chatWindow.scrollHeight;
    }
  };

  document.getElementById('aiChatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    askAssistant(chatInput.value.trim());
  });

  document.querySelectorAll('[data-ai-q]').forEach((chip) => {
    chip.addEventListener('click', () => askAssistant(chip.dataset.aiQ));
  });

  const refreshAll = async () => {
    try {
      await Promise.all([loadSummary(), loadTransactions(), loadBudgets(), loadGoals(), loadAIInsights()]);
    } catch (err) {
      if (err.status === 401) return FinTrackAPI.logout();
      FinTrackAPI.showToast(err.message, 'danger');
    }
  };

  populateCategories('expense');
  refreshAll();
});
