
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? "http://localhost:3000/api" : "/api")
).replace(/\/+$/, "");

// Bộ nhớ đệm GET ngắn hạn: chuyển trang qua lại không phải chờ tải lại.
// Mọi thao tác ghi (POST/PUT/DELETE) xóa sạch bộ nhớ đệm để số liệu luôn đúng.
const CACHE_TTL = 30_000;
const getCache = new Map<string, { at: number; promise: Promise<unknown> }>();

export function clearApiCache() {
  getCache.clear();
}

// Báo cho giao diện khi một yêu cầu chờ lâu (máy chủ đang khởi động)
let slowCount = 0;
function setSlow(delta: number) {
  slowCount = Math.max(0, slowCount + delta);
  window.dispatchEvent(new CustomEvent("api-slow", { detail: slowCount > 0 }));
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let slow = false;
  const slowTimer = window.setTimeout(() => {
    slow = true;
    setSlow(1);
  }, 3000);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    window.clearTimeout(slowTimer);
    if (slow) setSlow(-1);
  }
}

/** Đánh thức máy chủ + CSDL ngay khi mở trang (không chờ kết quả). */
export function warmUpServer() {
  fetch(`${API_BASE_URL}/warmup`, { cache: "no-store" }).catch(() => undefined);
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token =
    localStorage.getItem("token") ||
    sessionStorage.getItem("token");
  const method = (options.method || "GET").toUpperCase();
  const url = `${API_BASE_URL}/${endpoint.replace(/^\/+/, "")}`;

  if (method !== "GET") {
    clearApiCache();
    return sendRequest<T>(url, endpoint, options, token, method);
  }

  const key = `${token || ""} ${url}`;
  const hit = getCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    return hit.promise as Promise<T>;
  }
  const promise = sendRequest<T>(url, endpoint, options, token, method);
  getCache.set(key, { at: Date.now(), promise });
  promise.catch(() => getCache.delete(key));
  return promise;
}

async function sendRequest<T>(
  url: string,
  endpoint: string,
  options: RequestInit,
  token: string | null,
  method: string,
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response | undefined;
  // GET được thử lại 1 lần nếu mạng chập chờn hoặc máy chủ khởi động chậm
  const attempts = method === "GET" ? 2 : 1;

  for (let i = 0; i < attempts; i += 1) {
    try {
      response = await fetchWithTimeout(url, { ...options, headers }, method === "GET" ? 15000 : 30000);
      if (method === "GET" && response.status === 503 && i < attempts - 1) continue;
      break;
    } catch {
      if (i === attempts - 1) {
        throw new Error(
          "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
        );
      }
    }
  }
  if (!response) throw new Error("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");

  const contentType = response.headers.get("content-type") || "";

  const data = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text().catch(() => "");

  // Phiên đăng nhập hết hạn / bị thu hồi -> về trang đăng nhập, sau đó quay lại đúng trang
  if (response.status === 401 && token && !endpoint.includes("auth/")) {
    localStorage.removeItem("token");
    sessionStorage.removeItem("token");
    clearApiCache();
    if (!window.location.pathname.startsWith("/signin")) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.assign(`/signin?expired=1&next=${next}`);
    }
  }

  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null
        ? data?.error?.message ||
          data?.message ||
          data?.error ||
          `Lỗi máy chủ (${response.status})`
        : `Lỗi máy chủ (${response.status}): ${data}`;

    throw new Error(String(message));
  }

  return data as T;
}

/**
 * Tải file (vd. PDF) từ API kèm token đăng nhập và lưu về máy.
 */
export async function apiDownload(endpoint: string, fileName: string) {
  const token =
    localStorage.getItem("token") || sessionStorage.getItem("token");

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/${endpoint.replace(/^\/+/, "")}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new Error("Không thể kết nối máy chủ. Vui lòng thử lại.");
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error?.message || "Không tải được file.");
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
