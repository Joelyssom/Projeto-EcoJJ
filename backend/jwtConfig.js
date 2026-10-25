function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  const isProduction = process.env.NODE_ENV === "production";

  if (!secret) {
    if (isProduction) {
      throw new Error("JWT_SECRET não está definido no ambiente de produção.");
    }
    return "ecojj-chave-secreta-desenvolvimento";
  }

  if (isProduction && secret === "ecojj-chave-secreta-desenvolvimento") {
    throw new Error("Uso de chave JWT insegura em ambiente de produção não permitido.");
  }

  return secret;
}

module.exports = { getJwtSecret };
