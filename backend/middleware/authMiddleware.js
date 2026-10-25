const jwt = require("jsonwebtoken");
const { getJwtSecret } = require("../jwtConfig");

function autenticarToken(req, res, next) {
  try {
    const autorizacao = req.headers.authorization;

    if (!autorizacao) {
      return res.status(401).json({
        erro: "Token de autenticação não informado."
      });
    }

    const partes = autorizacao.split(" ");

    if (partes.length !== 2 || partes[0] !== "Bearer") {
      return res.status(401).json({
        erro: "Formato do token inválido."
      });
    }

    const token = partes[1];
    let segredo;
    try {
      segredo = getJwtSecret();
    } catch (configError) {
      console.error("Erro na configuração do JWT:", configError.message);
      return res.status(500).json({
        erro: "Erro interno no servidor."
      });
    }

    const usuario = jwt.verify(token, segredo);
    req.usuario = usuario;

    next();
  } catch {
    return res.status(401).json({
      erro: "Token inválido ou expirado."
    });
  }
}

module.exports = autenticarToken;