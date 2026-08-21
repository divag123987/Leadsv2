const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

let authToken = null;
export function setToken(t) {
  authToken = t;
  if (t) localStorage.setItem("ql_token", t);
  else localStorage.removeItem("ql_token");
}
export function loadToken() {
  authToken = localStorage.getItem("ql_token");
  return authToken;
}

async function request(path, { method = "GET", body, params } = {}) {
  let url = `${BASE_URL}${path}`;
  if (params) {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    ).toString();
    if (qs) url += `?${qs}`;
  }
  const res = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  login: (username, password) => request("/auth/login", { method: "POST", body: { username, password } }),
  me: () => request("/auth/me"),

  clients: {
    all: () => request("/clients"),
    mine: () => request("/clients/mine"),
    create: (payload) => request("/clients", { method: "POST", body: payload }),
    update: (id, payload) => request(`/clients/${id}`, { method: "PATCH", body: payload }),
    remove: (id) => request(`/clients/${id}`, { method: "DELETE" }),
  },

  users: {
    all: () => request("/users"),
    create: (payload) => request("/users", { method: "POST", body: payload }),
    update: (id, payload) => request(`/users/${id}`, { method: "PATCH", body: payload }),
    remove: (id) => request(`/users/${id}`, { method: "DELETE" }),
  },

  profile: {
    updateMe: (payload) => request("/profile/me", { method: "PATCH", body: payload }),
  },

  analytics: {
    clients: () => request("/analytics/clients"),
  },

  leads: {
    list: (type, { clientId, page, pageSize, search }) =>
      request(`/leads/${type}`, { params: { clientId, page, pageSize, search } }),
    export: (type, clientId) => request(`/leads/${type}/export`, { params: { clientId } }),
    create: (type, payload) => request(`/leads/${type}`, { method: "POST", body: payload }),
    bulkCreate: (type, clientId, records) =>
      request(`/leads/${type}/bulk`, { method: "POST", body: { clientId, records } }),
    updateStatus: (type, id, status) => request(`/leads/${type}/${id}`, { method: "PATCH", body: { status } }),
    setPriority: (type, id, priority) => request(`/leads/${type}/${id}/priority`, { method: "PATCH", body: { priority } }),
    remove: (type, id) => request(`/leads/${type}/${id}`, { method: "DELETE" }),
    priorityFeed: ({ clientId, page, pageSize }) => request(`/leads/priority`, { params: { clientId, page, pageSize } }),
  },
};
