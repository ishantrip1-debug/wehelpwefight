// Shared client-side helpers (no framework — plain JS).

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong.');
    err.data = data;
    throw err;
  }
  return data;
}

function fmtDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function urgencyLabel(u) {
  return {
    none: 'Nothing flagged',
    monitor: 'Worth keeping an eye on',
    talk_to_doctor_soon: 'Talk to a doctor soon',
    see_doctor_promptly: 'See a doctor promptly',
  }[u] || u;
}

async function requireAuthOrRedirect() {
  try {
    const { user } = await api('/api/me');
    return user;
  } catch {
    window.location.href = '/index.html';
    return null;
  }
}

async function logout() {
  await api('/api/logout', { method: 'POST' });
  window.location.href = '/index.html';
}
