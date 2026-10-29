const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");

const TEST_DB_PATH = path.join(__dirname, "test_recuperacao.db");
if (fs.existsSync(TEST_DB_PATH)) {
  try {
    fs.unlinkSync(TEST_DB_PATH);
  } catch {}
}
process.env.DB_PATH = TEST_DB_PATH;
process.env.JWT_SECRET = "ecojj-test-secret-recuperacao";
process.env.NODE_ENV = "test";

const app = require("../server");
const authRoutes = require("../routes/auth");
const { pool } = require("../database");

let server;
let baseUrl;
const emailsEnviados = [];

const mockTransporter = {
  deveFalhar: false,
  sendMail: async (options) => {
    if (mockTransporter.deveFalhar) {
      throw new Error("Falha simulada na entrega do serviço SMTP.");
    }
    emailsEnviados.push(options);
    return { messageId: "mocked-id-123" };
  },
};

authRoutes.setTransporter(mockTransporter);

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  if (pool && pool.close) {
    pool.close();
  }
  if (fs.existsSync(TEST_DB_PATH)) {
    try {
      fs.unlinkSync(TEST_DB_PATH);
    } catch {}
  }
});

beforeEach(() => {
  emailsEnviados.length = 0;
  mockTransporter.deveFalhar = false;
});

function extrairCodigoDoEmail(emailMsg) {
  const match = (emailMsg.text || "").match(/\b\d{6}\b/);
  return match ? match[0] : null;
}

describe("Recuperação de Senha por E-mail - EcoJJ", () => {
  const usuarioTeste = {
    nome: "Carlos Reciclador",
    email: "carlos.reciclador@example.com",
    senhaOriginal: "senhaAntigaOriginal123",
    novaSenha: "novaSenhaForte456",
  };

  test("Configuração inicial: cadastra usuário para testes de recuperação", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: usuarioTeste.nome,
        email: usuarioTeste.email,
        senha: usuarioTeste.senhaOriginal,
        tipo: "comum",
      }),
    });

    assert.equal(res.status, 201);
  });

  // 1. Solicitação de recuperação com e-mail válido
  test("1. Solicitação de recuperação com e-mail válido envia código por e-mail", async () => {
    const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: usuarioTeste.email }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.mensagem);
    assert.equal(emailsEnviados.length, 1);
    assert.equal(emailsEnviados[0].to, usuarioTeste.email);

    const codigo = extrairCodigoDoEmail(emailsEnviados[0]);
    assert.ok(codigo);
    assert.match(codigo, /^\d{6}$/);
  });

  // 2. Resposta segura para e-mail não cadastrado
  test("2. Resposta segura para e-mail não cadastrado (não revela se conta existe)", async () => {
    const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "inexistente.total@example.com" }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.mensagem);
    // Nenhum e-mail deve ser disparado para conta inexistente
    assert.equal(emailsEnviados.length, 0);
  });

  // 3. Falha no envio do e-mail
  test("3. Falha no envio do e-mail registra erro 500 e descarta código gerado", async () => {
    mockTransporter.deveFalhar = true;

    const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: usuarioTeste.email }),
    });

    assert.equal(res.status, 500);
    const data = await res.json();
    assert.ok(data.erro);
    assert.ok(data.erro.includes("email"));

    // Verifica que o código não foi persistido
    const [registros] = await pool.execute(
      `SELECT r.* FROM recuperacao_senha r
       INNER JOIN usuarios u ON u.id = r.usuario_id
       WHERE LOWER(u.email) = ?`,
      [usuarioTeste.email]
    );
    assert.equal(registros.length, 0);
  });

  // 4. Código correto
  test("4. Validação de código correto avança com sucesso", async () => {
    // Solicita novo código
    await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: usuarioTeste.email }),
    });

    const codigo = extrairCodigoDoEmail(emailsEnviados[0]);
    assert.ok(codigo);

    const res = await fetch(`${baseUrl}/api/auth/verify-reset-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        codigo,
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.mensagem);
  });

  // 5. Código incorreto
  test("5. Rejeita código incorreto com erro e incrementa tentativas", async () => {
    const res = await fetch(`${baseUrl}/api/auth/verify-reset-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        codigo: "000000",
      }),
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro);

    const [registros] = await pool.execute(
      `SELECT r.tentativas FROM recuperacao_senha r
       INNER JOIN usuarios u ON u.id = r.usuario_id
       WHERE LOWER(u.email) = ?`,
      [usuarioTeste.email]
    );
    assert.ok(registros.length > 0);
    assert.ok(registros[0].tentativas > 0);
  });

  // 6. Código expirado
  test("6. Rejeita código expirado", async () => {
    // Força data de expiração no passado
    await pool.execute(
      `UPDATE recuperacao_senha
       SET expira_em = datetime('now', '-5 minutes', 'localtime')
       WHERE usuario_id = (SELECT id FROM usuarios WHERE LOWER(email) = ?)`,
      [usuarioTeste.email]
    );

    const [regs] = await pool.execute(
      `SELECT r.codigo_hash FROM recuperacao_senha r
       INNER JOIN usuarios u ON u.id = r.usuario_id
       WHERE LOWER(u.email) = ?`,
      [usuarioTeste.email]
    );

    const res = await fetch(`${baseUrl}/api/auth/verify-reset-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        codigo: "123456",
      }),
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro.includes("expirado") || data.erro.includes("inválido"));
  });

  // 7. Limite de tentativas
  test("7. Bloqueia código após atingir o limite de tentativas", async () => {
    // Solicita novo código
    await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: usuarioTeste.email }),
    });

    const codigoCorreto = extrairCodigoDoEmail(emailsEnviados[0]);

    // Executa tentativas incorretas até estourar o limite (5 tentativas)
    for (let i = 0; i < 5; i++) {
      await fetch(`${baseUrl}/api/auth/verify-reset-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: usuarioTeste.email,
          codigo: "999999",
        }),
      });
    }

    // Mesmo enviando o código correto, agora deve ser rejeitado por limite
    const resTentativaCorreta = await fetch(
      `${baseUrl}/api/auth/verify-reset-code`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: usuarioTeste.email,
          codigo: codigoCorreto,
        }),
      }
    );

    assert.equal(resTentativaCorreta.status, 400);
  });

  // 8. Redefinição com senhas divergentes
  test("8. Rejeita redefinição quando confirmação de senha diverge", async () => {
    await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: usuarioTeste.email }),
    });

    const codigo = extrairCodigoDoEmail(emailsEnviados[0]);

    const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        codigo,
        novaSenha: "novaSenhaSegura123",
        confirmarSenha: "senhaDiferenteTotal",
      }),
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.erro, "As senhas não coincidem.");
  });

  let codigoRedefinidoValido;

  // 9. Redefinição com senha abaixo do mínimo
  test("9. Rejeita redefinição com senha abaixo de 8 caracteres", async () => {
    await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: usuarioTeste.email }),
    });

    const codigo = extrairCodigoDoEmail(emailsEnviados[0]);

    const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        codigo,
        novaSenha: "123",
        confirmarSenha: "123",
      }),
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.erro, "A nova senha deve ter pelo menos 8 caracteres.");
  });

  // 10. Redefinição bem-sucedida
  test("10. Redefine senha com sucesso", async () => {
    await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: usuarioTeste.email }),
    });

    codigoRedefinidoValido = extrairCodigoDoEmail(emailsEnviados[0]);

    const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        codigo: codigoRedefinidoValido,
        novaSenha: usuarioTeste.novaSenha,
        confirmarSenha: usuarioTeste.novaSenha,
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.mensagem);
    assert.ok(data.mensagem.includes("sucesso"));
  });

  // 11. Tentativa de reutilizar o código
  test("11. Impede a reutilização de um código após a redefinição", async () => {
    const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        codigo: codigoRedefinidoValido,
        novaSenha: "outraTentativaSenha123",
      }),
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro);
  });

  // 12. Login com a nova senha
  test("12. Consegue realizar login com a nova senha redefinida", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        senha: usuarioTeste.novaSenha,
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.token);
    assert.ok(data.usuario);
    assert.equal(data.usuario.email, usuarioTeste.email);
  });

  // 13. Login com a senha antiga
  test("13. Falha ao tentar logar com a senha antiga", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        senha: usuarioTeste.senhaOriginal,
      }),
    });

    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.erro, "E-mail ou senha inválidos.");
  });

  // 14. Regressão no cadastro e no login existentes
  test("14. Regressão: cadastro, login e rota protegida continuam íntegros", async () => {
    const novoEmail = "usuario.regressao@example.com";
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Usuário Regressão",
        email: novoEmail,
        senha: "senhaRegressao123",
        tipo: "comum",
      }),
    });
    assert.equal(regRes.status, 201);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: novoEmail,
        senha: "senhaRegressao123",
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginData = await loginRes.json();
    assert.ok(loginData.token);

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginData.token}` },
    });
    assert.equal(meRes.status, 200);
    const meData = await meRes.json();
    assert.equal(meData.usuario.email, novoEmail);
  });

  // 15. Compatibilidade entre o frontend e as respostas reais da API
  test("15. Compatibilidade frontend: payloads e campos de resposta esperados", async () => {
    // 1. forgot-password retorna objeto com 'mensagem'
    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: usuarioTeste.email }),
    });
    const forgotData = await forgotRes.json();
    assert.equal(typeof forgotData.mensagem, "string");

    // 2. verify-reset-code retorna objeto com 'mensagem'
    const codigo = extrairCodigoDoEmail(emailsEnviados[0]);
    const verifyRes = await fetch(`${baseUrl}/api/auth/verify-reset-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        codigo,
      }),
    });
    const verifyData = await verifyRes.json();
    assert.equal(typeof verifyData.mensagem, "string");

    // 3. reset-password retorna objeto com 'mensagem'
    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        codigo,
        novaSenha: "outraNovaSenha123",
      }),
    });
    const resetData = await resetRes.json();
    assert.equal(typeof resetData.mensagem, "string");

    // 4. Erros retornam objeto com 'erro'
    const erroRes = await fetch(`${baseUrl}/api/auth/verify-reset-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: usuarioTeste.email,
        codigo: "000000",
      }),
    });
    const erroData = await erroRes.json();
    assert.equal(typeof erroData.erro, "string");
  });
});
