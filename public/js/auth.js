document.addEventListener('DOMContentLoaded', () => {
  const alertBox = document.getElementById('authAlert');

  const showError = (msg) => {
    alertBox.textContent = msg;
    alertBox.classList.remove('d-none');
  };

  const hideError = () => {
    alertBox.classList.add('d-none');
  };

  // Redirect if already authenticated
  const existingUser = FinTrackAPI.getUser();
  if (existingUser && FinTrackAPI.getToken()) {
    window.location.href = existingUser.role === 'admin' ? 'admin.html' : 'dashboard.html';
    return;
  }

  // Login Handler
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideError();

      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const btn = document.getElementById('loginBtn');

      if (!email || !password) {
        return showError('Please enter both email and password.');
      }

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing in...';

      try {
        const data = await FinTrackAPI.request('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });

        FinTrackAPI.saveSession(data.token, data.user);
        window.location.href = data.user.role === 'admin' ? 'admin.html' : 'dashboard.html';
      } catch (err) {
        showError(err.message);
      } finally {
        btn.disabled = false;
        btn.innerHTML = 'Sign In <i class="bi bi-arrow-right ms-1"></i>';
      }
    });
  }

  // Register Handler
  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideError();

      const name = document.getElementById('name').value.trim();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const currency = document.getElementById('currency').value;
      const btn = document.getElementById('registerBtn');

      if (!name || !email || password.length < 6) {
        return showError('Please fill in all fields (password must be at least 6 characters).');
      }

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Creating account...';

      try {
        const data = await FinTrackAPI.request('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, currency })
        });

        FinTrackAPI.saveSession(data.token, data.user);
        window.location.href = 'dashboard.html';
      } catch (err) {
        showError(err.message);
      } finally {
        btn.disabled = false;
        btn.innerHTML = 'Create Free Account <i class="bi bi-arrow-right ms-1"></i>';
      }
    });
  }
});
