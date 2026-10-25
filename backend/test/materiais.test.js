const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");

const TEST_DB_PATH = path.join(__dirname, "test_materiais.db");
if (fs.existsSync(TEST_DB_PATH)) {
  fs.unlinkSync(TEST_DB_PATH);
}
process.env.DB_PATH = TEST_DB_PATH;
process.env.JWT_SECRET = "ecojj-test-secret-materiais";

const app = require("../server");
const db = require("../database");

let server;
let baseUrl;
let tokenUsuarioA;
let idUsuarioA;
let tokenUsuarioB;
let idUsuarioB;
let idMaterialCriado;

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  // Cadastra e autentica Usuário A
  const resA = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nome: "Anunciante Eco",
      email: "anunciante@example.com",
      senha: "senhaSegura123",
      tipo: "comum"
    })
  });
  const dataA = await resA.json();
  idUsuarioA = dataA.usuario.id;

  const loginResA = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "anunciante@example.com",
      senha: "senhaSegura123"
    })
  });
  const loginDataA = await loginResA.json();
  tokenUsuarioA = loginDataA.token;

  // Cadastra e autentica Usuário B
  const resB = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nome: "Comprador Eco",
      email: "comprador@example.com",
      senha: "senhaSegura123",
      tipo: "empresa",
      razaoSocial: "Reciclagem B LTDA",
      cnpj: "11.222.333/0001-44",
      categoria: "Reciclagem"
    })
  });
  const dataB = await resB.json();
  idUsuarioB = dataB.usuario.id;

  const loginResB = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "comprador@example.com",
      senha: "senhaSegura123"
    })
  });
  const loginDataB = await loginResB.json();
  tokenUsuarioB = loginDataB.token;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  if (fs.existsSync(TEST_DB_PATH)) {
    try { fs.unlinkSync(TEST_DB_PATH); } catch {}
  }
});

describe("Materiais - CRUD e Controle de Acesso", () => {
  test("Cria anúncio com sucesso para usuário autenticado", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: JSON.stringify({
        titulo: "Caixas de Papelão Ondulado",
        categoria: "Papel",
        quantidade: "50 kg",
        estado: "Bom",
        descricao: "Caixas desmontadas prontas para fardamento.",
        localizacao: "Tambaú, João Pessoa - PB",
        forma_coleta: "Posso entregar",
        latitude: -7.115,
        longitude: -34.823
      })
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.ok(data.material);
    assert.ok(data.material.id);
    idMaterialCriado = data.material.id;
    assert.equal(data.material.titulo, "Caixas de Papelão Ondulado");
    assert.equal(data.material.categoria, "Papel");
    assert.equal(data.material.usuario_id, idUsuarioA);
    assert.equal(data.material.status, "disponivel");
  });

  test("Rejeita criação de anúncio sem campos obrigatórios", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: JSON.stringify({
        descricao: "Sem título nem categoria"
      })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro);
  });

  test("Rejeita criação de anúncio sem autenticação", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        titulo: "Material Anônimo",
        categoria: "Plástico",
        quantidade: "10 kg"
      })
    });

    assert.equal(res.status, 401);
  });

  test("Outro usuário consegue listar o anúncio publicado", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`);
    assert.equal(res.status, 200);
    const lista = await res.json();
    assert.ok(Array.isArray(lista));
    const encontrado = lista.find((m) => m.id === idMaterialCriado);
    assert.ok(encontrado);
    assert.equal(encontrado.titulo, "Caixas de Papelão Ondulado");
  });

  test("Filtra anúncios por categoria", async () => {
    const resPapel = await fetch(`${baseUrl}/api/materiais?categoria=Papel`);
    const itensPapel = await resPapel.json();
    assert.ok(itensPapel.some((m) => m.id === idMaterialCriado));

    const resVidro = await fetch(`${baseUrl}/api/materiais?categoria=Vidro`);
    const itensVidro = await resVidro.json();
    assert.equal(itensVidro.some((m) => m.id === idMaterialCriado), false);
  });

  test("Consulta detalhes do material pelo ID", async () => {
    const res = await fetch(`${baseUrl}/api/materiais/${idMaterialCriado}`);
    assert.equal(res.status, 200);
    const material = await res.json();
    assert.equal(material.id, idMaterialCriado);
    assert.equal(material.usuario, "Anunciante Eco");
  });

  test("Permite que o proprietário edite seu próprio anúncio", async () => {
    const res = await fetch(`${baseUrl}/api/materiais/${idMaterialCriado}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: JSON.stringify({
        quantidade: "65 kg",
        descricao: "Atualizado: peso total verificado de 65 kg."
      })
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.material.quantidade, "65 kg");
  });

  test("Impede que outro usuário edite o anúncio alheio", async () => {
    const res = await fetch(`${baseUrl}/api/materiais/${idMaterialCriado}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenUsuarioB}`
      },
      body: JSON.stringify({
        quantidade: "1000 kg"
      })
    });

    assert.equal(res.status, 403);
    const data = await res.json();
    assert.equal(data.erro, "Acesso negado. Você só pode alterar seus próprios anúncios.");
  });

  test("Impede que outro usuário exclua o anúncio alheio", async () => {
    const res = await fetch(`${baseUrl}/api/materiais/${idMaterialCriado}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenUsuarioB}` }
    });

    assert.equal(res.status, 403);
  });

  test("Permite que o proprietário exclua seu próprio anúncio", async () => {
    const res = await fetch(`${baseUrl}/api/materiais/${idMaterialCriado}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenUsuarioA}` }
    });

    assert.equal(res.status, 200);

    // Confirma que não é mais retornado
    const resChecagem = await fetch(`${baseUrl}/api/materiais/${idMaterialCriado}`);
    assert.equal(resChecagem.status, 404);
  });
});
