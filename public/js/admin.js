document.addEventListener('DOMContentLoaded', () => {
  const admin = FinTrackAPI.requireAuth({ admin: true });
  if (!admin) return;

  const esc = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const fmt = (n) => FinTrackAPI.formatMoney(n, 'INR');

  document.getElementById('adminName').textContent = admin.name;
  document.getElementById('logoutBtn').addEventListener('click', FinTrackAPI.logout);
  document.getElementById('sidebarToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  let catChart;

  const loadAdminData = async () => {
    try {
      const [stats, usersData] = await Promise.all([
        FinTrackAPI.request('/api/admin/stats'),
        FinTrackAPI.request('/api/admin/users')
      ]);

      document.getElementById('statUsers').textContent = stats.totalUsers;
      document.getElementById('statActiveUsers').textContent = `${stats.activeUsers} active`;
      document.getElementById('statTx').textContent = stats.totalTransactions;
      document.getElementById('statGoals').textContent = `${stats.totalGoals} savings goals`;
      document.getElementById('statIncome').textContent = fmt(stats.totalIncomeVolume);
      document.getElementById('statExpense').textContent = fmt(stats.totalExpenseVolume);

      const canvas = document.getElementById('adminCategoryChart');
      if (catChart) catChart.destroy();
      catChart = new Chart(canvas, {
        type: 'bar',
        data: {
          labels: stats.topCategories.map((c) => c.category),
          datasets: [
            {
              label: 'Total Spent',
              data: stats.topCategories.map((c) => c.total),
              backgroundColor: '#4f46e5',
              borderRadius: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          indexAxis: 'y',
          plugins: { legend: { display: false } },
          scales: { x: { grid: { color: '#f1f5f9' } }, y: { grid: { display: false } } }
        }
      });

      const tbody = document.getElementById('usersTableBody');
      tbody.innerHTML = usersData.users
        .map(
          (u) => `
          <tr>
            <td>
              <div class="fw-semibold">${esc(u.name)}</div>
              <div class="text-muted" style="font-size:0.75rem;">${esc(u.email)}</div>
            </td>
            <td><span class="badge ${u.role === 'admin' ? 'text-bg-dark' : 'bg-light text-dark border'}">${esc(u.role)}</span></td>
            <td class="text-center tabular-nums">${u.transactionCount}</td>
            <td>
              <span class="badge ${u.isActive ? 'ft-badge-income' : 'ft-badge-expense'} rounded-pill">
                ${u.isActive ? 'Active' : 'Disabled'}
              </span>
            </td>
            <td class="text-end text-nowrap">
              ${
                u.id === admin.id
                  ? '<span class="text-muted small">You</span>'
                  : `
                <button class="btn btn-sm btn-outline-secondary py-0 px-2 me-1" data-toggle="${esc(u.id)}">
                  ${u.isActive ? 'Disable' : 'Enable'}
                </button>
                <button class="btn btn-sm btn-outline-danger py-0 px-2" data-del="${esc(u.id)}">
                  <i class="bi bi-trash"></i>
                </button>
              `
              }
            </td>
          </tr>
        `
        )
        .join('');

      tbody.querySelectorAll('[data-toggle]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await FinTrackAPI.request(`/api/admin/users/${btn.dataset.toggle}/toggle`, { method: 'PATCH' });
            FinTrackAPI.showToast('User status updated.');
            loadAdminData();
          } catch (err) {
            FinTrackAPI.showToast(err.message, 'danger');
          }
        });
      });

      tbody.querySelectorAll('[data-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Delete this user and all their records?')) return;
          try {
            await FinTrackAPI.request(`/api/admin/users/${btn.dataset.del}`, { method: 'DELETE' });
            FinTrackAPI.showToast('User deleted.');
            loadAdminData();
          } catch (err) {
            FinTrackAPI.showToast(err.message, 'danger');
          }
        });
      });
    } catch (err) {
      if (err.status === 401) return FinTrackAPI.logout();
      FinTrackAPI.showToast(err.message, 'danger');
    }
  };

  document.getElementById('refreshAdminBtn').addEventListener('click', loadAdminData);
  loadAdminData();
});
