// Production: same site, vercel.json routes /api to the backend. `npm start` uses .env.development.
const API = process.env.REACT_APP_API_URL || "/api";

export async function fetchJson(path, options) {
  const res = await fetch(`${API}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Request failed (HTTP ${res.status})`);
  return data;
}
