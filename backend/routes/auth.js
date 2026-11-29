require("dotenv").config();

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const router = express.Router();

const { pool } = require("../database");
const autenticarToken = require("../middleware/authMiddleware");
const { getJwtSecret } = require("../jwtConfig");

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

function obterSegredoJWT() {
  return getJwtSecret();
}

function extrairEmailRemetente(remetenteBruto) {
  if (!remetenteBruto) return "";
  const match = String(remetenteBruto).match(/<([^>]+)>/);
  return (match ? match[1] : String(remetenteBruto)).trim();
}

function extrairNomeRemetente(remetenteBruto) {
  if (!remetenteBruto) return "Suporte EcoJJ";
  const match = String(remetenteBruto).match(/^"?([^"<]+)"?\s*</);
  return (match ? match[1] : process.env.BREVO_SENDER_NAME || "Suporte EcoJJ").trim();
}

function criarTransporterBrevoPadrao() {
  return {
    async sendMail(options) {
      const apiKey = process.env.BREVO_API_KEY;
      if (!apiKey) {
        throw new Error("BREVO_API_KEY não configurada no ambiente.");
      }

      const remetenteConfigurado =
        process.env.BREVO_SENDER_EMAIL ||
        process.env.SMTP_FROM ||
        process.env.SMTP_USER;

      const senderEmail = extrairEmailRemetente(remetenteConfigurado);
      const senderName =
        process.env.BREVO_SENDER_NAME || extrairNomeRemetente(remetenteConfigurado);

      if (!senderEmail) {
        throw new Error("E-mail remetente do Brevo não configurado.");
      }

      const destinatarios = Array.isArray(options.to) ? options.to : [options.to];
      const toList = destinatarios
        .filter(Boolean)
        .map((endereco) => ({ email: String(endereco).trim() }));

      if (toList.length === 0) {
        throw new Error("Destinatário de e-mail inválido.");
      }

      const payload = {
        sender: {
          name: senderName,
          email: senderEmail,
        },
        to: toList,
        subject: options.subject,
        textContent: options.text,
        htmlContent: options.html,
      };

      const replyToEmail = extrairEmailRemetente(options.replyTo || senderEmail);
      if (replyToEmail) {
        payload.replyTo = { email: replyToEmail };
      }

      const response = await fetch(BREVO_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": apiKey,
        },
        body: JSON.stringify(payload),
      });

      const dadosResposta = await response.json().catch(() => ({}));

      if (!response.ok) {
        const detalhe =
          dadosResposta.message ||
          dadosResposta.error ||
          `HTTP ${response.status}`;
        throw new Error(`Falha no envio via Brevo API: ${detalhe}`);
      }

      return {
        messageId: dadosResposta.messageId || "brevo-enviado",
      };
    },
  };
}

let transporter = criarTransporterBrevoPadrao();

function setTransporter(novoTransporter) {
  transporter = novoTransporter || criarTransporterBrevoPadrao();
}

function gerarHashCodigo(codigo) {
  return crypto.createHash("sha256").update(codigo).digest("hex");
}

function compararCodigosSeguro(hashCalculado, hashArmazenado) {
  try {
    const bufA = Buffer.from(hashCalculado, "hex");
    const bufB = Buffer.from(hashArmazenado, "hex");
    if (bufA.length !== bufB.length) {
      return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

// CADASTRO
router.post("/register", async (req, res) => {
  try {
    const { nome, email, senha, tipo, razaoSocial, cnpj, categoria } = req.body;

    if (!nome || !email || !senha || !tipo) {
      return res.status(400).json({
        erro: "Preencha nome, email, senha e tipo de usuário.",
      });
    }

    const emailNormalizado = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailNormalizado)) {
      return res.status(400).json({
        erro: "Formato de e-mail inválido.",
      });
    }

    if (!["comum", "empresa"].includes(tipo)) {
      return res.status(400).json({
        erro: "Tipo de conta inválido. Deve ser 'comum' ou 'empresa'.",
      });
    }

    if (String(senha).length < 8) {
      return res.status(400).json({
        erro: "A senha deve ter pelo menos 8 caracteres.",
      });
    }

    if (tipo === "empresa" && (!razaoSocial || !cnpj)) {
      return res.status(400).json({
        erro: "Razão social e CNPJ são obrigatórios para conta empresarial.",
      });
    }

    const [usuariosExistentes] = await pool.execute(
      "SELECT id FROM usuarios WHERE LOWER(email) = ? LIMIT 1",
      [emailNormalizado]
    );

    if (usuariosExistentes.length > 0) {
      return res.status(409).json({
        erro: "Este e-mail já está cadastrado.",
      });
    }

    const senhaHash = await bcrypt.hash(senha, 10);

    const [resultado] = await pool.execute(
      `INSERT INTO usuarios
        (nome, email, senha, tipo, razaoSocial, cnpj, categoria)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        nome.trim(),
        emailNormalizado,
        senhaHash,
        tipo,
        razaoSocial || null,
        cnpj || null,
        categoria || null,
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
        categoria: categoria || null,
      },
    });
  } catch (error) {
    console.error("Erro no cadastro:", error.message);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        erro: "Este e-mail já está cadastrado.",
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
        erro: "E-mail ou senha inválidos.",
      });
    }

    const usuario = usuarios[0];
    const senhaCorreta = await bcrypt.compare(senha, usuario.senha);

    if (!senhaCorreta) {
      return res.status(401).json({
        erro: "E-mail ou senha inválidos.",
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
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailNormalizado)) {
      return res.status(400).json({
        erro: "Informe um email válido.",
      });
    }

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

    // Limite de taxa (rate limit de 1 minuto entre solicitações no mesmo usuário)
    const [solicitacaoRecente] = await pool.execute(
      `SELECT criado_em FROM recuperacao_senha
       WHERE usuario_id = ? AND criado_em > DATE_SUB(NOW(), INTERVAL 1 MINUTE)
       LIMIT 1`,
      [usuario.id]
    );

    if (solicitacaoRecente.length > 0 && process.env.NODE_ENV !== "test") {
      return res.status(429).json({
        erro: "Aguarde 1 minuto antes de solicitar um novo código.",
      });
    }

    const codigo = crypto.randomInt(100000, 1000000).toString();
    const codigoHash = gerarHashCodigo(codigo);

    await pool.execute(
      "DELETE FROM recuperacao_senha WHERE usuario_id = ?",
      [usuario.id]
    );

    await pool.execute(
      `INSERT INTO recuperacao_senha
        (usuario_id, codigo_hash, expira_em, tentativas)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE), 0)`,
      [usuario.id, codigoHash]
    );

    try {
      const remetentePadrao =
        process.env.BREVO_SENDER_EMAIL ||
        process.env.SMTP_FROM ||
        process.env.SMTP_USER ||
        "contato@ecojj.com";

      await transporter.sendMail({
        from: `"Suporte EcoJJ" <${extrairEmailRemetente(remetentePadrao)}>`,
        replyTo: extrairEmailRemetente(remetentePadrao),
        to: usuario.email,
        subject: "Seu código de acesso - EcoJJ",
        text: `Olá, ${usuario.nome}!\n\nRecebemos uma solicitação para redefinir a senha da sua conta na plataforma EcoJJ.\n\nSeu código de verificação é: ${codigo}\n\nEste código é válido por 10 minutos. Caso não tenha feito esta solicitação, basta desconsiderar esta mensagem.\n\nAtenciosamente,\nEquipe de Suporte EcoJJ - João Pessoa, PB`,
        html: `
          <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e0e0e0; border-radius: 10px; background-color: #ffffff; color: #333333;">
            <div style="text-align: center; padding-bottom: 16px; border-bottom: 1px solid #eeeeee;">
              <h2 style="color: #2e7d32; margin: 0; font-size: 24px;">EcoJJ</h2>
              <p style="margin: 4px 0 0; font-size: 12px; color: #777777;">Plataforma de Reciclagem Inteligente</p>
            </div>
            
            <div style="padding: 20px 0;">
              <p style="font-size: 15px; margin-top: 0;">Olá, <strong>${usuario.nome}</strong>!</p>
              <p style="font-size: 14px; line-height: 1.5; color: #555555;">
                Recebemos uma solicitação para redefinir a senha de acesso à sua conta no <strong>EcoJJ</strong>. Utilize o código de verificação abaixo para continuar:
              </p>
              
              <div style="background-color: #f1f8e9; border: 1px solid #c5e1a5; font-size: 30px; font-weight: bold; letter-spacing: 8px; text-align: center; padding: 16px; color: #1b5e20; border-radius: 8px; margin: 24px 0;">
                ${codigo}
              </div>
              
              <p style="font-size: 13px; line-height: 1.5; color: #666666;">
                Por segurança, este código expira em <strong>10 minutos</strong>. Se você não solicitou essa alteração, pode ignorar este e-mail com segurança.
              </p>
            </div>
            
            <div style="padding-top: 16px; border-top: 1px solid #eeeeee; font-size: 12px; color: #888888; text-align: center;">
              <p style="margin: 0;">Equipe de Suporte EcoJJ • João Pessoa e Região</p>
              <p style="margin: 4px 0 0;">Esta é uma mensagem automática, mas você pode responder se precisar de ajuda.</p>
            </div>
          </div>
        `,
      });
    } catch (emailError) {
      await pool.execute(
        "DELETE FROM recuperacao_senha WHERE usuario_id = ?",
        [usuario.id]
      );

      console.error("DETALHE DO ERRO NO ENVIO DE E-MAIL:", emailError);
      console.error("Erro ao enviar código por email:", emailError.message);

      return res.status(500).json({
        erro: "Não foi possível enviar o email de recuperação. Verifique o serviço de e-mail.",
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
      !/^\d{6}$/.test(codigo.trim())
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
    const codigoHash = gerarHashCodigo(codigo.trim());
    const codigoValido = compararCodigosSeguro(codigoHash, registro.codigo_hash);

    if (!codigoValido) {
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
    const { email, codigo, novaSenha, confirmarSenha } = req.body;

    if (!email || typeof codigo !== "string" || !novaSenha) {
      return res.status(400).json({
        erro: "Informe email, código e nova senha.",
      });
    }

    if (!/^\d{6}$/.test(codigo.trim())) {
      return res.status(400).json({
        erro: "O código deve ter 6 dígitos.",
      });
    }

    if (typeof novaSenha !== "string" || novaSenha.length < 8) {
      return res.status(400).json({
        erro: "A nova senha deve ter pelo menos 8 caracteres.",
      });
    }

    if (confirmarSenha && confirmarSenha !== novaSenha) {
      return res.status(400).json({
        erro: "As senhas não coincidem.",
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
    const codigoHash = gerarHashCodigo(codigo.trim());
    const codigoValido = compararCodigosSeguro(codigoHash, registro.codigo_hash);

    if (!codigoValido) {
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

router.setTransporter = setTransporter;

module.exports = router;