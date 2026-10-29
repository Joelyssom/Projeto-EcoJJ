const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const jwt = require("jsonwebtoken");

// Use an isolated database file for testing
const TEST_DB_PATH = path.join(__dirname, "test_ecojj.db");
if (fs.existsSync(TEST_DB_PATH)) {
  fs.unlinkSync(TEST_DB_PATH);
}
process.env.DB_PATH = TEST_DB_PATH;
process.env.JWT_SECRET = "ecojj-test-secret-key";

// Require app and database after setting DB_PATH
const app = require("../server");
const db = require("../database");

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => {
    server.close(() => resolve());
  });
  db.close();
  if (fs.existsSync(TEST_DB_PATH)) {
    try {
      fs.unlinkSync(TEST_DB_PATH);
    } catch {
      // Ignore if file lock temporarily persists on Windows
    }
  }
});

describe("1. Inicialização do servidor", () => {
  test("O servidor inicializa e escuta conexões HTTP", () => {
    assert.ok(server);
    assert.ok(server.listening);
    assert.ok(baseUrl);
  });
});

describe("2. Respostas de GET / e GET /api/status", () => {
  test("GET / retorna status online e mensagem da API", async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.sistema, "EcoJJ");
    assert.equal(data.status, "online");
    assert.equal(data.mensagem, "API EcoJJ funcionando");
  });

  test("GET /api/status retorna sucesso e dados do ambiente", async () => {
    const res = await fetch(`${baseUrl}/api/status`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.sucesso, true);
    assert.equal(data.sistema, "EcoJJ");
    assert.ok(data.ambiente);
  });
});

describe("3. Cadastro válido", () => {
  test("Cadastra usuário comum com sucesso e sem expor senha", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Ana Silva",
        email: "ana.silva@example.com",
        senha: "senhaSegura123",
        tipo: "comum"
      })
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.mensagem, "Usuário cadastrado com sucesso.");
    assert.ok(data.usuario);
    assert.ok(data.usuario.id);
    assert.equal(data.usuario.nome, "Ana Silva");
    assert.equal(data.usuario.email, "ana.silva@example.com");
    assert.equal(data.usuario.tipo, "comum");
    assert.equal(data.usuario.razaoSocial, null);
    assert.equal(data.usuario.cnpj, null);
    assert.equal(data.usuario.senha, undefined);
    assert.equal(data.usuario.senhaHash, undefined);
  });

  test("Cadastra usuário empresa com sucesso e armazena dados empresariais", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Roberto Mendes",
        email: "contato@reciclajp.com",
        senha: "empresaSegura123",
        tipo: "empresa",
        razaoSocial: "Recicla JP LTDA",
        cnpj: "12.345.678/0001-90",
        categoria: "Reciclagem"
      })
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.mensagem, "Usuário cadastrado com sucesso.");
    assert.ok(data.usuario);
    assert.equal(data.usuario.nome, "Roberto Mendes");
    assert.equal(data.usuario.email, "contato@reciclajp.com");
    assert.equal(data.usuario.tipo, "empresa");
    assert.equal(data.usuario.razaoSocial, "Recicla JP LTDA");
    assert.equal(data.usuario.cnpj, "12.345.678/0001-90");
    assert.equal(data.usuario.categoria, "Reciclagem");
    assert.equal(data.usuario.senha, undefined);
  });
});

describe("4. Rejeição de cadastro incompleto e inválido", () => {
  test("Rejeita requisição com campos obrigatórios ausentes", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Sem Email",
        senha: "123456"
      })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro);
  });

  test("Rejeita formato de e-mail inválido", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Email Invalido",
        email: "email-sem-arroba",
        senha: "123456",
        tipo: "comum"
      })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.erro, "Formato de e-mail inválido.");
  });

  test("Rejeita tipo de conta inválido", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Tipo Invalido",
        email: "tipo@example.com",
        senha: "123456",
        tipo: "admin"
      })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.erro, "Tipo de conta inválido. Deve ser 'comum' ou 'empresa'.");
  });

  test("Rejeita senha curta com menos de 8 caracteres", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Senha Curta",
        email: "senha.curta@example.com",
        senha: "123",
        tipo: "comum"
      })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.erro, "A senha deve ter pelo menos 8 caracteres.");
  });

  test("Rejeita cadastro de empresa sem Razão Social e CNPJ", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Empresa Incompleta",
        email: "empresa.incompleta@example.com",
        senha: "empresaSenha123",
        tipo: "empresa"
      })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.erro, "Razão social e CNPJ são obrigatórios para conta empresarial.");
  });
});

describe("5. Rejeição de e-mail duplicado", () => {
  test("Rejeita cadastro com e-mail já existente", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Outra Ana",
        email: "ana.silva@example.com", // Mesmo email já cadastrado
        senha: "outraSenha123",
        tipo: "comum"
      })
    });

    assert.equal(res.status, 409);
    const data = await res.json();
    assert.equal(data.erro, "Este e-mail já está cadastrado.");
  });

  test("Rejeita e-mail duplicado independente de maiúsculas/minúsculas", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Ana Upper",
        email: "ANA.SILVA@EXAMPLE.COM",
        senha: "outraSenha123",
        tipo: "comum"
      })
    });

    assert.equal(res.status, 409);
    const data = await res.json();
    assert.equal(data.erro, "Este e-mail já está cadastrado.");
  });
});

describe("6. Login válido", () => {
  test("Realiza login com credenciais corretas e retorna JWT válido e usuário", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "ana.silva@example.com",
        senha: "senhaSegura123"
      })
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.mensagem.includes("Login realizado"));
    assert.ok(data.token);
    assert.ok(data.usuario);
    assert.equal(data.usuario.email, "ana.silva@example.com");
    assert.equal(data.usuario.nome, "Ana Silva");
    assert.equal(data.usuario.senha, undefined);

    // Valida estrutura interna do token JWT
    const decodificado = jwt.verify(data.token, process.env.JWT_SECRET);
    assert.equal(decodificado.id, data.usuario.id);
    assert.equal(decodificado.tipo, "comum");
  });
});

describe("7. Rejeição de senha incorreta ou usuário inexistente", () => {
  test("Rejeita login com senha incorreta", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "ana.silva@example.com",
        senha: "senhaErradaIncorreta"
      })
    });

    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.erro, "E-mail ou senha inválidos.");
  });

  test("Rejeita login de usuário que não existe", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "inexistente@example.com",
        senha: "qualquerSenha"
      })
    });

    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.erro, "E-mail ou senha inválidos.");
  });
});

describe("8. Rejeição de acesso sem token", () => {
  test("Rejeita requisição a rota protegida sem header Authorization", async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.erro, "Token de autenticação não informado.");
  });

  test("Rejeita requisição com formato inválido de autorização", async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: "TokenInvalidoSemBearer" }
    });
    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.erro, "Formato do token inválido.");
  });
});

describe("9. Rejeição de token inválido ou expirado", () => {
  test("Rejeita token com assinatura inválida", async () => {
    const fakeToken = jwt.sign({ id: 999 }, "chave-errada-diferente");
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${fakeToken}` }
    });
    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.erro, "Token inválido ou expirado.");
  });

  test("Rejeita token expirado", async () => {
    const expiredToken = jwt.sign(
      { id: 1, tipo: "comum" },
      process.env.JWT_SECRET,
      { expiresIn: "-1s" }
    );
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${expiredToken}` }
    });
    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.erro, "Token inválido ou expirado.");
  });
});

describe("10. Retorno correto de GET /api/auth/me com token válido", () => {
  test("Retorna dados permitidos do usuário autenticado e omite senha", async () => {
    // Primeiro faz login para pegar o token
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "ana.silva@example.com",
        senha: "senhaSegura123"
      })
    });
    const loginData = await loginRes.json();
    const token = loginData.token;

    // Faz requisição a GET /me
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    assert.equal(meRes.status, 200);
    const meData = await meRes.json();
    assert.ok(meData.usuario);
    assert.equal(meData.usuario.id, loginData.usuario.id);
    assert.equal(meData.usuario.nome, "Ana Silva");
    assert.equal(meData.usuario.email, "ana.silva@example.com");
    assert.equal(meData.usuario.tipo, "comum");
    assert.equal(meData.usuario.senha, undefined);
    assert.equal(meData.usuario.senhaHash, undefined);
  });
});

describe("11. Persistência do usuário após reiniciar o servidor", () => {
  test("Dados cadastrados persistem em disco no SQLite após reiniciar servidor", async () => {
    // 1. Cadastra usuário 'persistente@example.com'
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Usuário Persistente",
        email: "persistente@example.com",
        senha: "senhaPersistente123",
        tipo: "comum"
      })
    });
    assert.equal(regRes.status, 201);

    // 2. Simula encerramento do servidor atual
    await new Promise((resolve) => server.close(resolve));

    // 3. Inicializa uma NOVA instância de servidor HTTP com o mesmo app e banco SQLite
    const novoServer = http.createServer(app);
    let novoBaseUrl;
    await new Promise((resolve) => {
      novoServer.listen(0, () => {
        const port = novoServer.address().port;
        novoBaseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    // 4. Executa login do usuário cadastrado anteriormente na nova instância
    const loginRes = await fetch(`${novoBaseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "persistente@example.com",
        senha: "senhaPersistente123"
      })
    });

    assert.equal(loginRes.status, 200);
    const loginData = await loginRes.json();
    assert.equal(loginData.usuario.email, "persistente@example.com");
    assert.equal(loginData.usuario.nome, "Usuário Persistente");
    assert.ok(loginData.token);

    // 5. Valida rota /me no novo servidor
    const meRes = await fetch(`${novoBaseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginData.token}` }
    });
    assert.equal(meRes.status, 200);
    const meData = await meRes.json();
    assert.equal(meData.usuario.email, "persistente@example.com");

    // Fecha o novo servidor
    await new Promise((resolve) => novoServer.close(resolve));

    // Reinicia server principal para permitir o hook 'after' fechar normalmente
    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });
});

const { getJwtSecret } = require("../jwtConfig");

describe("12. Proteção de chave JWT no ambiente", () => {
  test("Impede o uso silencioso de chave inexistente ou insegura em produção", () => {
    const originalEnv = process.env.NODE_ENV;
    const originalSecret = process.env.JWT_SECRET;
    try {
      process.env.NODE_ENV = "production";
      delete process.env.JWT_SECRET;
      assert.throws(() => getJwtSecret(), /JWT_SECRET não está definido/);

      process.env.JWT_SECRET = "ecojj-chave-secreta-desenvolvimento";
      assert.throws(() => getJwtSecret(), /Uso de chave JWT insegura/);
    } finally {
      process.env.NODE_ENV = originalEnv;
      process.env.JWT_SECRET = originalSecret;
    }
  });
});

