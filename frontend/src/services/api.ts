
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? "http://localhost:3000/api" : "/api")
).replace(/\/+$/, "");

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token =
    localStorage.getItem("token") ||
    sessionStorage.getItem("token");

  const headers = new Headers(options.headers);

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(
      `${API_BASE_URL}/${endpoint.replace(/^\/+/, "")}`,
      {
        ...options,
        headers,
      },
    );
  } catch {
    throw new Error(
      "Không thể kết nối máy chủ. Hãy kiểm tra Backend.",
    );
  }

  const contentType = response.headers.get("content-type") || "";

  const data = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text().catch(() => "");

  // Phiên đăng nhập hết hạn / bị thu hồi -> về trang đăng nhập
  if (response.status === 401 && token && !endpoint.includes("auth/")) {
    localStorage.removeItem("token");
    sessionStorage.removeItem("token");
    if (!window.location.pathname.startsWith("/signin")) {
      window.location.assign("/signin?expired=1");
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
