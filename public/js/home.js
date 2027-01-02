document.addEventListener('DOMContentLoaded', () => {
  // Sticky navbar shadow on scroll
  const topNav = document.getElementById('topNav');
  const navCollapse = document.getElementById('mainNav');
  const navLinks = document.querySelectorAll('#mainNav .nav-link');

  const updateNavShadow = () => {
    if (!topNav) return;
    topNav.classList.toggle('scrolled', window.scrollY > 12);
  };
  updateNavShadow();
  window.addEventListener('scroll', updateNavShadow, { passive: true });

  // Auto-close mobile menu and highlight clicked nav link
  navLinks.forEach((link) => {
    link.addEventListener('click', () => {
      navLinks.forEach((l) => l.classList.remove('active'));
      link.classList.add('active');
      if (navCollapse && navCollapse.classList.contains('show') && window.bootstrap) {
        window.bootstrap.Collapse.getOrCreateInstance(navCollapse).hide();
      }
    });
  });

  // ScrollSpy so active pill smoothly follows current section
  const sections = ['home', 'features', 'ai-engine', 'how-it-works', 'preview']
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if (sections.length && 'IntersectionObserver' in window) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const targetHref = `#${entry.target.id}`;
            navLinks.forEach((link) => {
              link.classList.toggle('active', link.getAttribute('href') === targetHref);
            });
          }
        });
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0.05 }
    );
    sections.forEach((s) => spy.observe(s));
  }

  // Smooth scroll-reveal animations
  const reveals = document.querySelectorAll('.ft-reveal');
  if (reveals.length && 'IntersectionObserver' in window) {
    const revealObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            revealObs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    reveals.forEach((el) => revealObs.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('visible'));
  }

  // Update navbar buttons if user is already signed in
  const user = FinTrackAPI.getUser();
  if (user) {
    const authNav = document.getElementById('nav-auth-actions');
    if (authNav) {
      const target = user.role === 'admin' ? 'admin.html' : 'dashboard.html';
      authNav.innerHTML = `
        <a href="${target}" class="btn btn-ft-primary btn-sm px-3 py-2">
          <i class="bi bi-speedometer2 me-1"></i> Open Dashboard
        </a>
      `;
    }
  }

  // Hero gradient sparkline chart
  const heroCanvas = document.getElementById('heroSparklineChart');
  if (heroCanvas && window.Chart) {
    const ctx = heroCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 165);
    grad.addColorStop(0, 'rgba(5, 150, 105, 0.28)');
    grad.addColorStop(1, 'rgba(5, 150, 105, 0.0)');

    new Chart(heroCanvas, {
      type: 'line',
      data: {
        labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        datasets: [
          {
            label: 'Net Savings',
            data: [18500, 22400, 26100, 24800, 31500, 43101],
            borderColor: '#059669',
            backgroundColor: grad,
            fill: true,
            tension: 0.42,
            borderWidth: 2.75,
            pointRadius: 3.5,
            pointHoverRadius: 5.5,
            pointBackgroundColor: '#ffffff',
            pointBorderColor: '#059669',
            pointBorderWidth: 2.5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0b1120',
            padding: 10,
            cornerRadius: 8,
            displayColors: false,
            callbacks: {
              label: (item) => `Net Savings: ₹${Number(item.raw).toLocaleString('en-IN')}`
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11, family: 'Plus Jakarta Sans' }, color: '#64748b' } },
          y: { display: false, beginAtZero: false }
        }
      }
    });
  }

  // Interactive Dashboard Preview Charts
  const previewTrendCanvas = document.getElementById('previewTrendChart');
  const previewPieCanvas = document.getElementById('previewCategoryChart');

  const sampleData = {
    monthly: {
      income: [52000, 52000, 55000, 65000, 58000, 70000],
      expense: [30100, 27400, 28900, 34200, 31500, 26899],
      categories: ['Housing', 'Food & Dining', 'Transport', 'Utilities', 'Entertainment', 'Other'],
      catValues: [14000, 5650, 2350, 1950, 1100, 1849],
      kpiBalance: '₹1,63,001',
      kpiIncome: '₹70,000',
      kpiExpense: '₹26,899',
      kpiSavings: '61.6%',
      periodBadge: 'Last 6 Months'
    },
    quarterly: {
      income: [159000, 193000],
      expense: [86400, 92599],
      categories: ['Housing', 'Food & Dining', 'Travel', 'Utilities', 'Shopping', 'Other'],
      catValues: [42000, 18400, 12500, 7800, 6900, 4999],
      kpiBalance: '₹1,63,001',
      kpiIncome: '₹1,93,000',
      kpiExpense: '₹92,599',
      kpiSavings: '52.0%',
      periodBadge: 'Q3 vs Q4 Comparison'
    }
  };

  let trendChart;
  let pieChart;

  const renderPreview = (mode) => {
    const d = sampleData[mode];
    const labels = mode === 'monthly' ? ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] : ['Q3 (Jul–Sep)', 'Q4 (Oct–Dec)'];

    document.getElementById('previewKpiBalance').textContent = d.kpiBalance;
    document.getElementById('previewKpiIncome').textContent = d.kpiIncome;
    document.getElementById('previewKpiExpense').textContent = d.kpiExpense;
    document.getElementById('previewKpiSavings').textContent = d.kpiSavings;
    const badge = document.getElementById('previewPeriodBadge');
    if (badge) badge.textContent = d.periodBadge;

    if (trendChart) trendChart.destroy();
    if (previewTrendCanvas && window.Chart) {
      trendChart = new Chart(previewTrendCanvas, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Income',
              data: d.income,
              backgroundColor: '#059669',
              borderRadius: 7,
              maxBarThickness: 30
            },
            {
              label: 'Expense',
              data: d.expense,
              backgroundColor: '#fb7185',
              borderRadius: 7,
              maxBarThickness: 30
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top', align: 'end', labels: { boxWidth: 10, usePointStyle: true } },
            tooltip: {
              backgroundColor: '#0b1120',
              padding: 10,
              cornerRadius: 8
            }
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#64748b' } },
            y: {
              border: { display: false },
              grid: { color: '#f1f5f9' },
              ticks: { color: '#64748b', callback: (val) => `₹${(val / 1000).toFixed(0)}k` }
            }
          }
        }
      });
    }

    if (pieChart) pieChart.destroy();
    if (previewPieCanvas && window.Chart) {
      pieChart = new Chart(previewPieCanvas, {
        type: 'doughnut',
        data: {
          labels: d.categories,
          datasets: [
            {
              data: d.catValues,
              backgroundColor: ['#0b1120', '#059669', '#4f46e5', '#f59e0b', '#06b6d4', '#94a3b8'],
              borderWidth: 2,
              borderColor: '#ffffff'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '68%',
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 9, usePointStyle: true, padding: 11, font: { size: 11 } } },
            tooltip: {
              backgroundColor: '#0b1120',
              padding: 10,
              cornerRadius: 8
            }
          }
        }
      });
    }
  };

  renderPreview('monthly');

  document.querySelectorAll('[data-preview-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-preview-mode]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderPreview(btn.dataset.previewMode);
    });
  });

  // Check API health badge cleanly when running under Express server
  fetch('/api/health')
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((data) => {
      const badge = document.getElementById('dbStatusBadge');
      if (!badge) return;
      if (data.database === 'connected') {
        badge.innerHTML =
          '<span class="ft-status-pill"><span class="rounded-circle bg-success d-inline-block" style="width:7px;height:7px;"></span>API &amp; MongoDB Connected</span>';
      } else {
        badge.innerHTML =
          '<span class="ft-status-pill"><span class="rounded-circle bg-warning d-inline-block" style="width:7px;height:7px;"></span>Preview Mode · Connect MongoDB</span>';
      }
    })
    .catch(() => {});
});
