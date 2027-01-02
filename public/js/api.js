const FinTrackAPI = (() => {
  const TOKEN_KEY = 'fintrack_token';
  const USER_KEY = 'fintrack_user';

  const getToken = () => localStorage.getItem(TOKEN_KEY);
  const getUser = () => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  };

  const saveSession = (token, user) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  };

  const clearSession = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  };

  const request = async (endpoint, options = {}) => {
    const token = getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(options.headers || {})
    };

    const res = await fetch(endpoint, { ...options, headers });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const err = new Error(data.message || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  };

  const formatMoney = (amount, currency = 'INR') => {
    const num = Number(amount) || 0;
    const locale = currency === 'INR' ? 'en-IN' : 'en-US';
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0
    }).format(num);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const getCurrentMonth = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  };

  const showToast = (message, type = 'success') => {
    let container = document.getElementById('ft-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'ft-toast-container';
      container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
      container.style.zIndex = '1100';
      document.body.appendChild(container);
    }

    const bgClass =
      type === 'danger' ? 'text-bg-danger' : type === 'warning' ? 'text-bg-warning' : 'text-bg-success';

    const el = document.createElement('div');
    el.className = `toast align-items-center ${bgClass} border-0 show mb-2 shadow`;
    el.setAttribute('role', 'alert');
    el.innerHTML = `
      <div class="d-flex">
        <div class="toast-body fw-medium">${message}</div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" aria-label="Close"></button>
      </div>
    `;
    el.querySelector('.btn-close').addEventListener('click', () => el.remove());
    container.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  };

  const logout = () => {
    clearSession();
    window.location.href = 'login.html';
  };

  const requireAuth = ({ admin = false } = {}) => {
    const token = getToken();
    const user = getUser();
    if (!token || !user) {
      window.location.href = 'login.html';
      return null;
    }
    if (admin && user.role !== 'admin') {
      window.location.href = 'dashboard.html';
      return null;
    }
    return user;
  };

  return {
    getToken,
    getUser,
    saveSession,
    clearSession,
    request,
    formatMoney,
    formatDate,
    getCurrentMonth,
    showToast,
    logout,
    requireAuth
  };
})();
