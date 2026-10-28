
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const router = express.Router();

const { pool } = require("../database");
const autenticarToken = require("../middleware/authMiddleware");
const { getJwtSecret } = require("../jwtConfig");

function obterSegredoJWT() {
  return getJwtSecret();
}

router.post("/register", async (req, res) => {
  try {
    const { nome, email, senha, tipo, razaoSocial, cnpj } = req.body;

    if (!nome || !email || !senha || !tipo) {
      return res.status(400).json({
        erro: "Preencha nome, email, senha e tipo de usuário.",
      });
    }

    if (!["comum", "empresa"].includes(tipo)) {
      return res.status(400).json({
        erro: "Tipo de usuário inválido.",
      });
    }

    if (tipo === "empresa" && (!razaoSocial || !cnpj)) {
      return res.status(400).json({
        erro: "Empresas devem informar razão social e CNPJ.",
      });
    }

    const emailNormalizado = email.trim().toLowerCase();

    const [usuariosExistentes] = await pool.execute(
      "SELECT id FROM usuarios WHERE LOWER(email) = ? LIMIT 1",
      [emailNormalizado]
    );

    if (usuariosExistentes.length > 0) {
      return res.status(409).json({
        erro: "Este email já está cadastrado.",
      });
    }

    const senhaHash = await bcrypt.hash(senha, 10);

    const [resultado] = await pool.execute(
      `INSERT INTO usuarios
        (nome, email, senha, tipo, razaoSocial, cnpj)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        nome.trim(),
        emailNormalizado,
        senhaHash,
        tipo,
        razaoSocial || null,
        cnpj || null,
      ]
    );

    return res.status(201).json({
      mensagem: "Usuário cadastrado com sucesso.",
      usuario: {
        id: resultado.insertId,
        nome: nome.trim(),
        email: emailNormalizado,
        tipo,
        razaoSocial: razaoSocial || null,
        cnpj: cnpj || null,
      },
    });
  } catch (error) {
    console.error("Erro no cadastro:", error.message);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        erro: "Este email já está cadastrado.",
      });
    }

    return res.status(500).json({
      erro: "Erro interno ao cadastrar usuário.",
    });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, senha } = req.body;

    if (!email || !senha) {
      return res.status(400).json({
        erro: "Informe email e senha.",
      });
    }

    const [usuarios] = await pool.execute(
      `SELECT id, nome, email, senha, tipo
       FROM usuarios
       WHERE LOWER(email) = ?
       LIMIT 1`,
      [email.trim().toLowerCase()]
    );

    if (usuarios.length === 0) {
      return res.status(401).json({
        erro: "Email ou senha inválidos.",
      });
    }

    const usuario = usuarios[0];
    const senhaCorreta = await bcrypt.compare(senha, usuario.senha);

    if (!senhaCorreta) {
      return res.status(401).json({
        erro: "Email ou senha inválidos.",
      });
    }

    const token = jwt.sign(
      { id: usuario.id, tipo: usuario.tipo },
      obterSegredoJWT(),
      { expiresIn: "24h" }
    );

    return res.json({
      mensagem: "Login realizado com sucesso.",
      token,
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        tipo: usuario.tipo,
      },
    });
  } catch (error) {
    console.error("Erro no login:", error.message);

    return res.status(500).json({
      erro: "Erro interno ao realizar login.",
    });
  }
});

router.get("/me", autenticarToken, async (req, res) => {
  try {
    const [usuarios] = await pool.execute(
      `SELECT id, nome, email, tipo, razaoSocial, cnpj,
              categoria, telefone, cidade, estado, bio, criadoEm
       FROM usuarios
       WHERE id = ?
       LIMIT 1`,
      [req.usuario.id]
    );

    if (usuarios.length === 0) {
      return res.status(404).json({
        erro: "Usuário não encontrado.",
      });
    }

    return res.json({ usuario: usuarios[0] });
  } catch (error) {
    console.error("Erro ao buscar usuário:", error.message);

    return res.status(500).json({
      erro: "Erro interno ao buscar usuário.",
    });
  }
});

module.exports = router;
