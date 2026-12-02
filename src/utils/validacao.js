export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function coordenadaValida(posicao) {
  if (!Array.isArray(posicao) || posicao.length !== 2) return false;
  const [lat, lng] = posicao;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

export function mensagemAmigavel(erroBruto, fallback = "Ocorreu um erro. Tente novamente.") {
  const texto =
    typeof erroBruto === "string"
      ? erroBruto.trim()
      : erroBruto?.message?.trim() || "";

  if (!texto) return fallback;

  const contemTermoTecnico =
    /\b(HTTP\s*\d{3}|status\s*\d{3}|Erro\s*\d{3}|SQL|MySQL|SQLite|SELECT|INSERT|UPDATE|DELETE|API|fetch|ECONNREFUSED|NetworkError|banco de dados)\b/i.test(
      texto
    );

  if (contemTermoTecnico) {
    return fallback;
  }

  return texto;
}
