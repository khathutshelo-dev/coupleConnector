// Redirect to dashboard if already logged in
if (localStorage.getItem('token')) {
  window.location.href = '/dashboard';
}

function switchTab(tab) {
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const tabLogin = document.getElementById('tabLogin');
  const tabRegister = document.getElementById('tabRegister');
  const indicator = document.getElementById('tabIndicator');

  hideMessages();

  if (tab === 'login') {
    loginForm.classList.add('active');
    registerForm.classList.remove('active');
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    indicator.classList.remove('move-right');
  } else {
    registerForm.classList.add('active');
    loginForm.classList.remove('active');
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    indicator.classList.add('move-right');
  }
}

function showError(msg) {
  const el = document.getElementById('errorMsg');
  el.textContent = msg;
  el.classList.add('show');
  document.getElementById('successMsg').classList.remove('show');
}

function showSuccess(msg) {
  const el = document.getElementById('successMsg');
  el.textContent = msg;
  el.classList.add('show');
  document.getElementById('errorMsg').classList.remove('show');
}

function hideMessages() {
  document.getElementById('errorMsg').classList.remove('show');
  document.getElementById('successMsg').classList.remove('show');
}

function setLoading(which, isLoading) {
  const btn = document.getElementById(which + 'Btn');
  const spinner = document.getElementById(which + 'Spinner');
  const text = document.getElementById(which + 'BtnText');
  btn.disabled = isLoading;
  if (isLoading) {
    spinner.classList.add('show');
    text.style.opacity = '0.6';
  } else {
    spinner.classList.remove('show');
    text.style.opacity = '1';
  }
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  hideMessages();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  setLoading('login', true);
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error || 'Login failed.');
      setLoading('login', false);
      return;
    }
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    showSuccess('Welcome back! Redirecting...');
    setTimeout(() => { window.location.href = '/dashboard'; }, 600);
  } catch (err) {
    showError('Network error. Please check your connection.');
    setLoading('login', false);
  }
});

document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  hideMessages();
  const name = document.getElementById('registerName').value.trim();
  const email = document.getElementById('registerEmail').value.trim();
  const password = document.getElementById('registerPassword').value;

  if (password.length < 6) {
    showError('Password must be at least 6 characters.');
    return;
  }

  setLoading('register', true);
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error || 'Registration failed.');
      setLoading('register', false);
      return;
    }
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    showSuccess('Account created! Redirecting...');
    setTimeout(() => { window.location.href = '/dashboard'; }, 600);
  } catch (err) {
    showError('Network error. Please check your connection.');
    setLoading('register', false);
  }
});
