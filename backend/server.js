const path = require("path");
const express = require("express");
const cors = require("cors");
require("dotenv").config();

// Inicialização e migrações do banco de dados
require("./database");

const authRoutes = require("./routes/auth");
const materiaisRoutes = require("./routes/materiais");
const interessesRoutes = require("./routes/interesses");
const chatRoutes = require("./routes/chat");
const historicoRoutes = require("./routes/historico");
const usuariosRoutes = require("./routes/usuarios");
const iaRoutes = require("./routes/ia");

const app = express();

// Configuração flexível de CORS para desenvolvimento e produção
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim())
  : ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"];

app.use(
  cors({
    origin: (origin, callback) => {
      // Permite requisições sem origin (como mobile apps, curl, testes) ou se estiver na lista
      if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV !== "production") {
        return callback(null, true);
      }
      return callback(new Error("Origem não permitida pela política de CORS."), false);
    },
    credentials: true
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir arquivos estáticos de upload de imagens de forma segura
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Rotas da API
app.use("/api/auth", authRoutes);
app.use("/api/materiais", materiaisRoutes);
app.use("/api/interesses", interessesRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/historico", historicoRoutes);
app.use("/api/usuarios", usuariosRoutes);
app.use("/api/ia", iaRoutes);

// Health check e status
app.get("/", (req, res) => {
  res.json({
    sistema: "EcoJJ",
    status: "online",
    mensagem: "API EcoJJ funcionando",
    versao: "2.0.0"
  });
});

app.get("/api/status", (req, res) => {
  res.json({
    sucesso: true,
    sistema: "EcoJJ",
    ambiente: process.env.NODE_ENV || "desenvolvimento",
    dataHora: new Date().toISOString()
  });
});

// Middleware de tratamento de erros global
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error("Erro interno capturado:", err.message);
  if (err.name === "MulterError") {
    return res.status(400).json({ erro: `Erro no upload: ${err.message}` });
  }
  return res.status(500).json({
    erro: err.message || "Erro interno no servidor."
  });
});

const PORT = process.env.PORT || 3001;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`EcoJJ API rodando em http://localhost:${PORT}`);
  });
}

module.exports = app;
