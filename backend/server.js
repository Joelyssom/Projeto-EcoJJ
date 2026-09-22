const express = require("express");
const cors = require("cors");
require("dotenv").config();

const authRoutes = require("./routes/auth");

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/auth", authRoutes);

app.get("/", (req, res) => {
  res.json({
    sistema: "EcoJJ",
    status: "online",
    mensagem: "API EcoJJ funcionando"
  });
});

app.get("/api/status", (req, res) => {
  res.json({
    sucesso: true,
    sistema: "EcoJJ",
    ambiente: "desenvolvimento"
  });
});

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(
    `EcoJJ API rodando em http://localhost:${PORT}`
  );
});