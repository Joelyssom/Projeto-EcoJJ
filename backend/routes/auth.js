const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const router = express.Router();
const autenticarToken = require("../middleware/authMiddleware");

// Array em memória conforme especificação
const usuarios = [];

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

    const usuarioExistente = usuarios.find(
      (usuario) => usuario.email === email
    );

    if (usuarioExistente) {
      return res.status(409).json({
        erro: "Este e-mail já está cadastrado."
      });
    }

    const senhaHash = await bcrypt.hash(senha, 10);

    const usuario = {
      id: usuarios.length + 1,
      nome,
      email,
      senha: senhaHash,
      tipo,
      razaoSocial: tipo === "empresa" ? razaoSocial || null : null,
      cnpj: tipo === "empresa" ? cnpj || null : null,
      categoria: tipo === "empresa" ? categoria || null : null
    };

    usuarios.push(usuario);

    res.status(201).json({
      mensagem: "Usuário cadastrado com sucesso.",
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
    console.error("Erro no cadastro:", error);
    res.status(500).json({
      erro: "Erro interno no servidor."
    });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, senha } = req.body;

    if (!email || !senha) {
      return res.status(400).json({
        erro: "Informe e-mail e senha."
      });
    }

    const usuario = usuarios.find(
      (item) => item.email === email
    );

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

    const token = jwt.sign(
      {
        id: usuario.id,
        tipo: usuario.tipo
      },
      process.env.JWT_SECRET || "ecojj-chave-secreta-desenvolvimento",
      {
        expiresIn: "24h"
      }
    );

    res.json({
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
    res.status(500).json({
      erro: "Erro interno no servidor."
    });
  }
});

router.get("/me", autenticarToken, (req, res) => {
  try {
    const usuario = usuarios.find(
      (item) => item.id === req.usuario.id
    );

    if (!usuario) {
      return res.status(404).json({
        erro: "Usuário não encontrado."
      });
    }

    res.json({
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
    res.status(500).json({
      erro: "Erro interno no servidor."
    });
  }
});

module.exports = router;