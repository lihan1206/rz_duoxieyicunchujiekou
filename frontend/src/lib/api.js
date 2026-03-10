const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8207";
const TOKEN_KEY = "protocol_bridge_token";
const USER_KEY = "protocol_bridge_user";

export function getStoredToken() {
  return window.localStorage.getItem(TOKEN_KEY) || "";
}

export function getStoredUser() {
  const raw = window.localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function clearSession() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

export function saveSession(token, user) {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    let message = "请求失败，请稍后重试。";
    try {
      const data = await response.json();
      message = data.detail || message;
    } catch {
      message = "服务暂时不可用，请稍后刷新页面。";
    }

    if (response.status === 401) {
      clearSession();
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

export const api = {
  login: (payload) => request("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  getCurrentUser: () => request("/api/auth/me"),
  getStats: () => request("/api/stats"),
  getData: () => request("/api/data"),
  getDevices: () => request("/api/devices"),
  getConfigs: () => request("/api/configs"),
  createConfig: (payload) =>
    request("/api/configs", { method: "POST", body: JSON.stringify(payload) }),
  updateConfig: (id, payload) =>
    request(`/api/configs/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteConfig: (id) => request(`/api/configs/${id}`, { method: "DELETE" }),
};