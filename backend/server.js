const path = require("path");
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { inicializarBanco } = require("./database");

const authRoutes = require("./routes/auth");
const materiaisRoutes = require("./routes/materiais");
const interessesRoutes = require("./routes/interesses");
const chatRoutes = require("./routes/chat");
const historicoRoutes = require("./routes/historico");
const usuariosRoutes = require("./routes/usuarios");
const iaRoutes = require("./routes/ia");

const app = express();

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim())
  : [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:5174",
      "http://127.0.0.1:5174",
      "http://localhost:3000",
      "https://projeto-ecojj-6kb5ha7o4-eco-jj.vercel.app",
      "https://projeto-ecojj-git-principal-eco-jj.vercel.app",
    ];

app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        origin.endsWith(".vercel.app") ||
        process.env.NODE_ENV !== "production"
      ) {
        return callback(null, true);
      }

      return callback(
        new Error("Origem não permitida pela política de CORS."),
        false
      );
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use("/api/auth", authRoutes);
app.use("/api/materiais", materiaisRoutes);
app.use("/api/interesses", interessesRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/historico", historicoRoutes);
app.use("/api/usuarios", usuariosRoutes);
app.use("/api/ia", iaRoutes);

app.get("/", (req, res) => {
  res.json({
    sistema: "EcoJJ",
    status: "online",
    mensagem: "API EcoJJ funcionando",
    versao: "2.0.0",
  });
});

app.get("/api/status", (req, res) => {
  res.json({
    sucesso: true,
    sistema: "EcoJJ",
    ambiente: process.env.NODE_ENV || "desenvolvimento",
    dataHora: new Date().toISOString(),
  });
});

app.use((err, req, res, next) => {
  console.error("Erro interno capturado:", err.message);

  if (err.name === "MulterError") {
    return res.status(400).json({
      erro: `Erro no upload: ${err.message}`,
    });
  }

  return res.status(500).json({
    erro: err.message || "Erro interno no servidor.",
  });
});

const PORT = process.env.PORT || 3001;

async function iniciarServidor() {
  try {
    await inicializarBanco();

    app.listen(PORT, () => {
      console.log(`EcoJJ API rodando em http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Erro ao inicializar o MySQL:", error.message);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  iniciarServidor();
}

module.exports = app;