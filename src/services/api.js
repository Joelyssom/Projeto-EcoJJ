const rawApiUrl =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  "https://projeto-ecojj.onrender.com/api";

const normalizedUrl = rawApiUrl.replace(/\/+$/, "");
const API_BASE_URL = normalizedUrl.endsWith("/api")
  ? normalizedUrl
  : `${normalizedUrl}/api`;

function getServerBaseUrl() {
  try {
    const url = new URL(API_BASE_URL);
    return `${url.protocol}//${url.host}`;
  } catch {
    return "https://projeto-ecojj.onrender.com";
  }
}

export function getImageUrl(caminho) {
  if (!caminho) return null;
  if (caminho.startsWith("http://") || caminho.startsWith("https://")) {
    return caminho;
  }
  const baseUrl = getServerBaseUrl();
  const cleanPath = caminho.startsWith("/") ? caminho : `/${caminho}`;
  return `${baseUrl}${cleanPath}`;
}

async function request(endpoint, options = {}) {
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${cleanEndpoint}`;

  const token = localStorage.getItem("ecojj_token");
  const headers = { ...options.headers };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let body = options.body;
  if (body && !(body instanceof FormData) && typeof body === "object") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      body
    });

    const contentType = response.headers.get("content-type");
    let data;
    if (contentType && contentType.includes("application/json")) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    if (!response.ok) {
      if (response.status === 401) {
        window.dispatchEvent(new CustomEvent("ecojj:unauthorized"));
      }

      const mensagemErro =
        (data && typeof data === "object" && (data.erro || data.mensagem)) ||
        (typeof data === "string" && data.trim()) ||
        `Erro ${response.status}: ${response.statusText}`;

      const error = new Error(mensagemErro);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (error) {
    if (!error.status) {
      error.message =
        "Não foi possível conectar ao servidor EcoJJ. Verifique se a API está online.";
    }
    throw error;
  }
}

export const api = {
  get(endpoint, options) {
    return request(endpoint, { ...options, method: "GET" });
  },
  post(endpoint, body, options) {
    return request(endpoint, { ...options, method: "POST", body });
  },
  put(endpoint, body, options) {
    return request(endpoint, { ...options, method: "PUT", body });
  },
  patch(endpoint, body, options) {
    return request(endpoint, { ...options, method: "PATCH", body });
  },
  delete(endpoint, options) {
    return request(endpoint, { ...options, method: "DELETE" });
  },
  upload(endpoint, formData, options) {
    return request(endpoint, { ...options, method: "POST", body: formData });
  },
  getBaseUrl() {
    return API_BASE_URL;
  },
  getImageUrl
};

export default api;
