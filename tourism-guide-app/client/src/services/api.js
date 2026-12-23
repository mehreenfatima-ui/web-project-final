// One place for all calls to the backend.
// In production set VITE_API_URL (e.g. https://your-api.onrender.com/api); in dev the Vite proxy handles /api.
const BASE = import.meta.env.VITE_API_URL || "/api";

// Shown when the website cannot get an answer from our backend. In development the Vite proxy replies with an EMPTY error
// (no message) when the backend is not running, which used to appear as a vague "Something went wrong".
const BACKEND_DOWN = import.meta.env.DEV
  ? "Cannot reach the server. Make sure the backend is running (npm run dev) and check the terminal for an error. You can test it at http://localhost:5000/api/health"
  : "Cannot reach the server right now. Please try again in a moment.";

export async function api(path, { method = "GET", body, token } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(BACKEND_DOWN);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (data?.message) throw new Error(data.message);          // our backend explained the problem
    if (res.status >= 500) throw new Error(BACKEND_DOWN);      // an empty error: the request never reached our backend
    throw new Error(`The request failed (error ${res.status}).`);
  }
  return data ?? {};
}
