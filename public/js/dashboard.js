// ---------- Auth guard ----------
const token = localStorage.getItem('token');
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');

if (!token || !currentUser) {
  window.location.href = '/';
}

// ---------- State ----------
let state = {
  user: null,
  partner: null,
  couple: null,
  map: null,
  myMarker: null,
  partnerMarker: null,
  socket: null,
  watchId: null
};

// ---------- Toast helper ----------
function toast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.classList.add('fade-out');
    setTimeout(() => el.remove(), 300);
  }, 3800);
}

function authHeaders() {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
}

async function apiCall(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { ...authHeaders(), ...(options.headers || {}) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      logout();
    }
    throw new Error(data.error || 'Something went wrong.');
  }
  return data;
}

// ---------- Logout ----------
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  if (state.socket) state.socket.disconnect();
  if (state.watchId) navigator.geolocation.clearWatch(state.watchId);
  window.location.href = '/';
}
document.getElementById('logoutBtn').addEventListener('click', logout);
document.getElementById('refreshBtn').addEventListener('click', () => location.reload());

// ---------- Avatar initials ----------
function initials(name) {
  if (!name) return '?';
  return name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
}

// ---------- Load profile ----------
async function loadProfile() {
  const data = await apiCall('/api/couple/me');
  state.user = data.user;
  state.partner = data.partner;
  state.couple = data.couple;

  document.getElementById('myInviteCode').textContent = state.user.inviteCode;

  if (!state.user.coupleId) {
    document.getElementById('connectCard').classList.remove('hidden');
    document.getElementById('connectedContent').classList.add('hidden');
  } else {
    document.getElementById('connectCard').classList.add('hidden');
    document.getElementById('connectedContent').classList.remove('hidden');
    renderPartner();
    initMap();
    renderAnniversary();
    loadMessages();
  }

  document.getElementById('loadingOverlay').style.opacity = '0';
  setTimeout(() => document.getElementById('loadingOverlay').style.display = 'none', 400);
}

// ---------- Render partner info ----------
function renderPartner() {
  if (!state.partner) return;
  const avatar = document.getElementById('partnerAvatar');
  avatar.style.background = state.partner.avatar_color || '#845ef7';
  avatar.innerHTML = initials(state.partner.name) + '<span class="status-dot" id="partnerStatusDot"></span>';
  document.getElementById('partnerName').textContent = state.partner.name;
  updatePartnerStatus(state.partner.is_online);
}

function updatePartnerStatus(isOnline) {
  const dot = document.getElementById('partnerStatusDot');
  const sub = document.getElementById('partnerSub');
  if (!dot) return;
  if (isOnline) {
    dot.classList.add('online');
    sub.textContent = 'Online now 💚';
  } else {
    dot.classList.remove('online');
    const t = state.partner?.location_updated_at;
    sub.textContent = t ? `Last seen ${timeAgo(t)}` : 'Offline';
  }
}

function timeAgo(dateStr) {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

// ---------- Connect form ----------
document.getElementById('copyCodeBtn').addEventListener('click', () => {
  navigator.clipboard.writeText(state.user.inviteCode).then(() => {
    toast('Invite code copied! 💌', 'success');
  });
});

document.getElementById('connectForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = document.getElementById('partnerCodeInput').value.trim();
  if (!code) return;
  const btn = document.getElementById('connectBtn');
  btn.disabled = true;
  btn.textContent = 'Connecting...';
  try {
    const data = await apiCall('/api/couple/connect', {
      method: 'POST',
      body: JSON.stringify({ inviteCode: code })
    });
    toast(data.message, 'success');
    if (state.socket) state.socket.emit('couple:refresh');
    setTimeout(() => location.reload(), 800);
  } catch (err) {
    toast(err.message, 'error');
    btn.disabled = false;
    btn.textContent = 'Connect';
  }
});

// ---------- Map ----------
function initMap() {
  state.map = L.map('map', { zoomControl: true, attributionControl: true }).setView([20, 0], 2);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(state.map);

  const myIcon = L.divIcon({
    className: '',
    html: `<div style="width:34px;height:34px;border-radius:50%;background:#ff6b9d;border:3px solid white;box-shadow:0 4px 10px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;font-size:16px;">🧑</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
  });
  const partnerIcon = L.divIcon({
    className: '',
    html: `<div style="width:34px;height:34px;border-radius:50%;background:#845ef7;border:3px solid white;box-shadow:0 4px 10px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;font-size:16px;">💜</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
  });

  const bounds = [];

  if (state.user.lat && state.user.lng) {
    state.myMarker = L.marker([state.user.lat, state.user.lng], { icon: myIcon }).addTo(state.map).bindPopup('You');
    bounds.push([state.user.lat, state.user.lng]);
  }
  if (state.partner && state.partner.lat && state.partner.lng) {
    state.partnerMarker = L.marker([state.partner.lat, state.partner.lng], { icon: partnerIcon }).addTo(state.map).bindPopup(state.partner.name);
    bounds.push([state.partner.lat, state.partner.lng]);
  }

  if (bounds.length > 0) {
    state.map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
  }

  state.myIcon = myIcon;
  state.partnerIcon = partnerIcon;

  startGeolocation();
}

function startGeolocation() {
  if (!navigator.geolocation) {
    toast('Geolocation is not supported on this device.', 'error');
    return;
  }

  navigator.geolocation.getCurrentPosition(handlePosition, handleGeoError, {
    enableHighAccuracy: true, timeout: 10000
  });

  state.watchId = navigator.geolocation.watchPosition(handlePosition, handleGeoError, {
    enableHighAccuracy: true,
    maximumAge: 10000,
    timeout: 15000
  });
}

let lastSent = 0;
function handlePosition(position) {
  const { latitude, longitude } = position.coords;

  if (state.myMarker) {
    state.myMarker.setLatLng([latitude, longitude]);
  } else if (state.map) {
    state.myMarker = L.marker([latitude, longitude], { icon: state.myIcon }).addTo(state.map).bindPopup('You');
    state.map.setView([latitude, longitude], 13);
  }

  // Throttle network updates to once every 5 seconds
  const now = Date.now();
  if (now - lastSent > 5000) {
    lastSent = now;
    if (state.socket && state.socket.connected) {
      state.socket.emit('location:update', { lat: latitude, lng: longitude });
    }
  }
}

function handleGeoError(err) {
  console.warn('Geolocation error:', err.message);
  if (err.code === 1) {
    toast('Please allow location access to share your location. 📍', 'error');
  }
}

// ---------- Anniversary ----------
function renderAnniversary() {
  const setSection = document.getElementById('anniversarySetSection');
  const countdownSection = document.getElementById('anniversaryCountdownSection');

  if (state.couple && state.couple.anniversaryDate) {
    setSection.classList.add('hidden');
    countdownSection.classList.remove('hidden');
    renderCountdown(state.couple.anniversaryDate);
  } else {
    setSection.classList.remove('hidden');
    countdownSection.classList.add('hidden');
  }
}

function renderCountdown(dateStr) {
  const anniversary = new Date(dateStr);
  const today = new Date();

  // Days together since anniversary date
  const startYear = anniversary.getFullYear();
  const msTogether = today - new Date(startYear, anniversary.getMonth(), anniversary.getDate());
  let daysTogether = Math.floor(msTogether / 86400000);

  // Next occurrence of the anniversary
  let next = new Date(today.getFullYear(), anniversary.getMonth(), anniversary.getDate());
  if (next < today) next.setFullYear(today.getFullYear() + 1);
  const msUntil = next - today;
  const daysUntil = Math.ceil(msUntil / 86400000);
  const hoursUntil = Math.floor((msUntil / 3600000) % 24);
  const minsUntil = Math.floor((msUntil / 60000) % 60);

  document.getElementById('countdownBoxes').innerHTML = `
    <div class="count-box"><div class="num">${daysUntil}</div><div class="label">Days</div></div>
    <div class="count-box"><div class="num">${hoursUntil}</div><div class="label">Hours</div></div>
    <div class="count-box"><div class="num">${minsUntil}</div><div class="label">Mins</div></div>
  `;

  const yearsTogether = today.getFullYear() - startYear - (today < new Date(today.getFullYear(), anniversary.getMonth(), anniversary.getDate()) ? 1 : 0);
  document.getElementById('togetherText').textContent =
    daysTogether >= 0 ? `Until your next anniversary 💗 (${yearsTogether >= 0 ? yearsTogether : 0} years together so far)` : 'Counting down to your first anniversary! 💗';
}

document.getElementById('saveAnniversaryBtn').addEventListener('click', async () => {
  const val = document.getElementById('anniversaryInput').value;
  if (!val) { toast('Please pick a date first.', 'error'); return; }
  try {
    const data = await apiCall('/api/couple/anniversary', {
      method: 'POST',
      body: JSON.stringify({ anniversaryDate: val })
    });
    state.couple = state.couple || {};
    state.couple.anniversaryDate = data.anniversaryDate;
    toast('Anniversary saved! 💍', 'success');
    renderAnniversary();
  } catch (err) {
    toast(err.message, 'error');
  }
});

document.getElementById('editAnniversaryBtn').addEventListener('click', () => {
  document.getElementById('anniversarySetSection').classList.remove('hidden');
  document.getElementById('anniversaryCountdownSection').classList.add('hidden');
  if (state.couple?.anniversaryDate) {
    document.getElementById('anniversaryInput').value = state.couple.anniversaryDate.split('T')[0];
  }
});

// ---------- Chat ----------
function renderMessage(msg, animate = true) {
  const container = document.getElementById('chatMessages');
  document.getElementById('chatEmptyState')?.remove();

  const isMine = msg.sender_id === state.user.id;
  const bubble = document.createElement('div');
  bubble.className = `msg-bubble ${isMine ? 'mine' : 'theirs'}`;
  const time = new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  bubble.innerHTML = `${escapeHtml(msg.message)}<span class="msg-time">${time}</span>`;
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function loadMessages() {
  try {
    const data = await apiCall('/api/couple/messages');
    if (data.messages.length === 0) return;
    document.getElementById('chatEmptyState')?.remove();
    data.messages.forEach(m => renderMessage(m));
  } catch (err) {
    console.error(err);
  }
}

document.getElementById('sendBtn').addEventListener('click', sendMessage);
document.getElementById('chatInput').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') sendMessage();
});

let typingTimeout;
document.getElementById('chatInput').addEventListener('input', () => {
  if (!state.socket) return;
  state.socket.emit('chat:typing', { isTyping: true });
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    state.socket.emit('chat:typing', { isTyping: false });
  }, 1500);
});

function sendMessage() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg || !state.socket) return;
  state.socket.emit('chat:message', { message: msg });
  input.value = '';
}

// ---------- Socket.io ----------
function initSocket() {
  state.socket = io({ auth: { token } });

  state.socket.on('connect', () => {
    console.log('Socket connected');
  });

  state.socket.on('partner:location', ({ lat, lng, updatedAt }) => {
    if (!state.map) return;
    if (state.partnerMarker) {
      state.partnerMarker.setLatLng([lat, lng]);
    } else {
      state.partnerMarker = L.marker([lat, lng], { icon: state.partnerIcon }).addTo(state.map).bindPopup(state.partner?.name || 'Partner');
    }
    if (state.partner) state.partner.location_updated_at = updatedAt;
  });

  state.socket.on('partner:online', () => {
    if (state.partner) state.partner.is_online = true;
    updatePartnerStatus(true);
    toast(`${state.partner?.name || 'Your partner'} is online 💚`, 'success');
  });

  state.socket.on('partner:offline', () => {
    if (state.partner) state.partner.is_online = false;
    updatePartnerStatus(false);
  });

  state.socket.on('chat:message', (msg) => {
    renderMessage(msg);
    if (msg.sender_id !== state.user.id) {
      document.getElementById('typingIndicator')?.remove();
    }
  });

  state.socket.on('chat:typing', ({ isTyping }) => {
    let indicator = document.getElementById('typingIndicator');
    const container = document.getElementById('chatMessages');
    if (isTyping) {
      if (!indicator) {
        indicator = document.createElement('div');
        indicator.className = 'typing-indicator show';
        indicator.id = 'typingIndicator';
        indicator.innerHTML = '<span></span><span></span><span></span>';
        container.appendChild(indicator);
        container.scrollTop = container.scrollHeight;
      }
    } else {
      indicator?.remove();
    }
  });

  state.socket.on('chat:error', ({ error }) => toast(error, 'error'));

  state.socket.on('couple:connected', () => {
    toast('You are connected! 🎉', 'success');
    setTimeout(() => location.reload(), 1000);
  });

  state.socket.on('connect_error', (err) => {
    console.error('Socket connection error:', err.message);
  });
}

// ---------- Init ----------
(async function init() {
  try {
    initSocket();
    await loadProfile();
    if (state.couple?.anniversaryDate) {
      setInterval(() => renderCountdown(state.couple.anniversaryDate), 60000);
    }
  } catch (err) {
    console.error(err);
    toast(err.message || 'Failed to load dashboard.', 'error');
    document.getElementById('loadingOverlay').style.display = 'none';
  }
})();
