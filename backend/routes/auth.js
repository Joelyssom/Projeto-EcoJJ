
require("dotenv").config();

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const router = express.Router();

const { pool } = require("../database");
const autenticarToken = require("../middleware/authMiddleware");
const { getJwtSecret } = require("../jwtConfig");

function obterSegredoJWT() {
  return getJwtSecret();
}

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 465),
  secure: Number(process.env.SMTP_PORT || 465) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

function gerarHashCodigo(codigo) {
  return crypto.createHash("sha256").update(codigo).digest("hex");
}

// CADASTRO
router.post("/register", async (req, res) => {
  try {
    const { nome, email, senha, tipo, razaoSocial, cnpj } = req.body;

    if (!nome || !email || !senha || !tipo) {
      return res.status(400).json({
        erro: "Preencha nome, email, senha e tipo de usuário.",
      });
    }

    if (String(senha).length < 8) {
      return res.status(400).json({
        erro: "A senha deve ter pelo menos 8 caracteres.",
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

// LOGIN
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

// BUSCAR PERFIL DO USUÁRIO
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

// 1. SOLICITAR CÓDIGO DE RECUPERAÇÃO
router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || typeof email !== "string") {
      return res.status(400).json({
        erro: "Informe um email válido.",
      });
    }

    const emailNormalizado = email.trim().toLowerCase();

    const [usuarios] = await pool.execute(
      "SELECT id, email, nome FROM usuarios WHERE LOWER(email) = ? LIMIT 1",
      [emailNormalizado]
    );

    // Mensagem genérica para não revelar se o email está cadastrado.
    const resposta = {
      mensagem:
        "Se o email estiver cadastrado, você receberá um código de recuperação.",
    };

    if (usuarios.length === 0) {
      return res.json(resposta);
    }

    const usuario = usuarios[0];
    const codigo = crypto.randomInt(100000, 1000000).toString();
    const codigoHash = gerarHashCodigo(codigo);
    const expiracao = new Date(Date.now() + 10 * 60 * 1000);

    await pool.execute(
      "DELETE FROM recuperacao_senha WHERE usuario_id = ?",
      [usuario.id]
    );

    await pool.execute(
      `INSERT INTO recuperacao_senha
        (usuario_id, codigo_hash, expira_em, tentativas)
       VALUES (?, ?, ?, 0)`,
      [usuario.id, codigoHash, expiracao]
    );

    try {
      await transporter.sendMail({
        from: process.env.SMTP_USER,
        to: usuario.email,
        subject: "Recuperação de senha - EcoJJ",
        text: `Olá, ${usuario.nome}!

Seu código de recuperação de senha do EcoJJ é: ${codigo}

Ele expira em 10 minutos. Se você não solicitou a recuperação, ignore este email.`,
      });
    } catch (emailError) {
      await pool.execute(
        "DELETE FROM recuperacao_senha WHERE usuario_id = ?",
        [usuario.id]
      );

      console.error("Erro ao enviar código por email:", emailError.message);

      return res.status(500).json({
        erro: "Não foi possível enviar o email. Verifique a configuração SMTP.",
      });
    }

    return res.json(resposta);
  } catch (error) {
    console.error("Erro ao solicitar recuperação:", error.message);

    return res.status(500).json({
      erro: "Erro interno ao solicitar recuperação de senha.",
    });
  }
});

// 2. VERIFICAR O CÓDIGO
router.post("/verify-reset-code", async (req, res) => {
  try {
    const { email, codigo } = req.body;

    if (
      !email ||
      typeof codigo !== "string" ||
      !/^\d{6}$/.test(codigo)
    ) {
      return res.status(400).json({
        erro: "Informe o email e o código de 6 dígitos.",
      });
    }

    const emailNormalizado = email.trim().toLowerCase();

    const [registros] = await pool.execute(
      `SELECT r.id, r.codigo_hash, r.tentativas
       FROM recuperacao_senha r
       INNER JOIN usuarios u ON u.id = r.usuario_id
       WHERE LOWER(u.email) = ?
         AND r.expira_em > NOW()
         AND r.tentativas < 5
       ORDER BY r.id DESC
       LIMIT 1`,
      [emailNormalizado]
    );

    if (registros.length === 0) {
      return res.status(400).json({
        erro: "Código inválido, expirado ou limite de tentativas atingido.",
      });
    }

    const registro = registros[0];
    const codigoHash = gerarHashCodigo(codigo);

    if (codigoHash !== registro.codigo_hash) {
      await pool.execute(
        "UPDATE recuperacao_senha SET tentativas = tentativas + 1 WHERE id = ?",
        [registro.id]
      );

      return res.status(400).json({
        erro: "Código inválido, expirado ou limite de tentativas atingido.",
      });
    }

    return res.json({
      mensagem: "Código verificado. Você pode cadastrar uma nova senha.",
    });
  } catch (error) {
    console.error("Erro ao verificar código:", error.message);

    return res.status(500).json({
      erro: "Erro interno ao verificar o código.",
    });
  }
});

// 3. CADASTRAR NOVA SENHA
router.post("/reset-password", async (req, res) => {
  try {
    const { email, codigo, novaSenha } = req.body;

    if (!email || typeof codigo !== "string" || !novaSenha) {
      return res.status(400).json({
        erro: "Informe email, código e nova senha.",
      });
    }

    if (!/^\d{6}$/.test(codigo)) {
      return res.status(400).json({
        erro: "O código deve ter 6 dígitos.",
      });
    }

    if (typeof novaSenha !== "string" || novaSenha.length < 8) {
      return res.status(400).json({
        erro: "A nova senha deve ter pelo menos 8 caracteres.",
      });
    }

    const emailNormalizado = email.trim().toLowerCase();

    const [registros] = await pool.execute(
      `SELECT r.id, r.usuario_id, r.codigo_hash
       FROM recuperacao_senha r
       INNER JOIN usuarios u ON u.id = r.usuario_id
       WHERE LOWER(u.email) = ?
         AND r.expira_em > NOW()
         AND r.tentativas < 5
       ORDER BY r.id DESC
       LIMIT 1`,
      [emailNormalizado]
    );

    if (registros.length === 0) {
      return res.status(400).json({
        erro: "Código inválido, expirado ou limite de tentativas atingido.",
      });
    }

    const registro = registros[0];

    if (gerarHashCodigo(codigo) !== registro.codigo_hash) {
      await pool.execute(
        "UPDATE recuperacao_senha SET tentativas = tentativas + 1 WHERE id = ?",
        [registro.id]
      );

      return res.status(400).json({
        erro: "Código inválido, expirado ou limite de tentativas atingido.",
      });
    }

    const novaSenhaHash = await bcrypt.hash(novaSenha, 10);

    await pool.execute(
      "UPDATE usuarios SET senha = ? WHERE id = ?",
      [novaSenhaHash, registro.usuario_id]
    );

    await pool.execute(
      "DELETE FROM recuperacao_senha WHERE usuario_id = ?",
      [registro.usuario_id]
    );

    return res.json({
      mensagem: "Senha alterada com sucesso. Faça login com sua nova senha.",
    });
  } catch (error) {
    console.error("Erro ao redefinir senha:", error.message);

    return res.status(500).json({
      erro: "Erro interno ao redefinir a senha.",
    });
  }
});

module.exports = router;