const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const router = express.Router();
const db = require("../database");
const autenticarToken = require("../middleware/authMiddleware");
const { getJwtSecret } = require("../jwtConfig");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post("/register", async (req, res) => {
  try {
    const {
      nome,
      email,
      senha,
      tipo,
      razaoSocial,
      cnpj,
      categoria
    } = req.body;

    if (!nome || !email || !senha || !tipo) {
      return res.status(400).json({
        erro: "Preencha todos os campos obrigatórios."
      });
    }

    if (
      typeof nome !== "string" || !nome.trim() ||
      typeof email !== "string" || !email.trim() ||
      typeof senha !== "string" || !senha ||
      typeof tipo !== "string" || !tipo.trim()
    ) {
      return res.status(400).json({
        erro: "Preencha todos os campos obrigatórios com dados válidos."
      });
    }

    const tipoNormalizado = tipo.trim().toLowerCase();
    if (tipoNormalizado !== "comum" && tipoNormalizado !== "empresa") {
      return res.status(400).json({
        erro: "Tipo de conta inválido. Deve ser 'comum' ou 'empresa'."
      });
    }

    const emailNormalizado = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(emailNormalizado)) {
      return res.status(400).json({
        erro: "Formato de e-mail inválido."
      });
    }

    if (senha.length < 6) {
      return res.status(400).json({
        erro: "A senha deve ter no mínimo 6 caracteres."
      });
    }

    let razaoSocialFinal = null;
    let cnpjFinal = null;
    let categoriaFinal = null;

    if (tipoNormalizado === "empresa") {
      if (
        !razaoSocial || typeof razaoSocial !== "string" || !razaoSocial.trim() ||
        !cnpj || typeof cnpj !== "string" || !cnpj.trim()
      ) {
        return res.status(400).json({
          erro: "Razão social e CNPJ são obrigatórios para conta empresarial."
        });
      }
      razaoSocialFinal = razaoSocial.trim();
      cnpjFinal = cnpj.trim();
      categoriaFinal = categoria && typeof categoria === "string" && categoria.trim()
        ? categoria.trim()
        : "Reciclagem";
    }

    const usuarioExistente = db
      .prepare("SELECT id FROM usuarios WHERE LOWER(email) = ?")
      .get(emailNormalizado);

    if (usuarioExistente) {
      return res.status(409).json({
        erro: "Este e-mail já está cadastrado."
      });
    }

    const senhaHash = await bcrypt.hash(senha, 10);

    const stmt = db.prepare(`
      INSERT INTO usuarios (nome, email, senha, tipo, razaoSocial, cnpj, categoria)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const resultado = stmt.run(
      nome.trim(),
      emailNormalizado,
      senhaHash,
      tipoNormalizado,
      razaoSocialFinal,
      cnpjFinal,
      categoriaFinal
    );

    const novoId = Number(resultado.lastInsertRowid);

    return res.status(201).json({
      mensagem: "Usuário cadastrado com sucesso.",
      usuario: {
        id: novoId,
        nome: nome.trim(),
        email: emailNormalizado,
        tipo: tipoNormalizado,
        razaoSocial: razaoSocialFinal,
        cnpj: cnpjFinal,
        categoria: categoriaFinal
      }
    });
  } catch (error) {
    if (
      error.code === "SQLITE_CONSTRAINT_UNIQUE" ||
      (error.message && error.message.includes("UNIQUE constraint failed"))
    ) {
      return res.status(409).json({
        erro: "Este e-mail já está cadastrado."
      });
    }

    console.error("Erro no cadastro:", error);
    return res.status(500).json({
      erro: "Erro interno no servidor."
    });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, senha } = req.body;

    if (!email || !senha || typeof email !== "string" || typeof senha !== "string" || !email.trim() || !senha) {
      return res.status(400).json({
        erro: "Informe e-mail e senha."
      });
    }

    const emailNormalizado = email.trim().toLowerCase();

    const usuario = db
      .prepare("SELECT * FROM usuarios WHERE LOWER(email) = ?")
      .get(emailNormalizado);

    if (!usuario) {
      return res.status(401).json({
        erro: "E-mail ou senha inválidos."
      });
    }

    const senhaValida = await bcrypt.compare(senha, usuario.senha);

    if (!senhaValida) {
      return res.status(401).json({
        erro: "E-mail ou senha inválidos."
      });
    }

    let segredo;
    try {
      segredo = getJwtSecret();
    } catch (configError) {
      console.error("Erro na configuração do JWT:", configError.message);
      return res.status(500).json({
        erro: "Erro interno no servidor."
      });
    }

    const token = jwt.sign(
      {
        id: usuario.id,
        tipo: usuario.tipo
      },
      segredo,
      {
        expiresIn: "24h"
      }
    );

    return res.json({
      mensagem: "Login realizado.",
      token,
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        tipo: usuario.tipo,
        razaoSocial: usuario.razaoSocial,
        cnpj: usuario.cnpj,
        categoria: usuario.categoria
      }
    });
  } catch (error) {
    console.error("Erro no login:", error);
    return res.status(500).json({
      erro: "Erro interno no servidor."
    });
  }
});

router.get("/me", autenticarToken, (req, res) => {
  try {
    const usuario = db
      .prepare(
        "SELECT id, nome, email, tipo, razaoSocial, cnpj, categoria FROM usuarios WHERE id = ?"
      )
      .get(req.usuario.id);

    if (!usuario) {
      return res.status(404).json({
        erro: "Usuário não encontrado."
      });
    }

    return res.json({
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        tipo: usuario.tipo,
        razaoSocial: usuario.razaoSocial,
        cnpj: usuario.cnpj,
        categoria: usuario.categoria
      }
    });
  } catch (error) {
    console.error("Erro ao buscar usuário logado:", error);
    return res.status(500).json({
      erro: "Erro interno no servidor."
    });
  }
});

module.exports = router;