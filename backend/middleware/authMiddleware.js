const jwt = require("jsonwebtoken");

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

    const segredo = process.env.JWT_SECRET || "ecojj-dev-secret";

    const usuario = jwt.verify(token, segredo);

    req.usuario = usuario;

    next();
  } catch (error) {
    return res.status(401).json({
      erro: "Token inválido ou expirado."
    });
  }
}

module.exports = autenticarToken;