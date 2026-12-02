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
const materiaisRoutes = require("../routes/materiais");

// Minimal valid JPEG buffer for multipart upload tests
const validJpegBuffer = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
  0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x08,
  0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0a,
  0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12, 0x13, 0x0f, 0x14, 0x1d,
  0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20, 0x24, 0x2e, 0x27, 0x20, 0x22,
  0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29, 0x2c, 0x30, 0x31, 0x34, 0x34, 0x34,
  0x1f, 0x27, 0x39, 0x3d, 0x38, 0x32, 0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0,
  0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4,
  0x00, 0x1f, 0x00, 0x00, 0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06,
  0x07, 0x08, 0x09, 0x0a, 0x0b, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00,
  0x3f, 0x00, 0xbf, 0x00, 0xff, 0xd9,
]);

function criarFormDataMaterial(campos = {}, incluirImagem = true) {
  const form = new FormData();
  const base = {
    titulo: "Caixas de Papelão Ondulado",
    categoria: "Papel",
    quantidade: "50 kg",
    estado: "Bom",
    descricao: "Caixas desmontadas prontas para fardamento.",
    localizacao: "Tambaú, João Pessoa - PB",
    forma_coleta: "Posso entregar",
    latitude: "-7.115",
    longitude: "-34.823",
    ...campos,
  };

  for (const [chave, valor] of Object.entries(base)) {
    if (valor !== undefined && valor !== null) {
      form.append(chave, String(valor));
    }
  }

  if (incluirImagem) {
    form.append("imagens", new Blob([validJpegBuffer], { type: "image/jpeg" }), "material.jpg");
  }

  return form;
}

materiaisRoutes.setUploadHandler(async () => ({
  secure_url: "https://res.cloudinary.com/ecojj-test/image/upload/v1/material-teste.jpg",
}));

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
  test("Cria anúncio completo com sucesso para usuário autenticado", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: criarFormDataMaterial()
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
    assert.ok(data.material.imagem);
  });

  test("Cria anúncio completo mesmo sem descrição opcional", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: criarFormDataMaterial({ descricao: "" })
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.material.descricao, "");
  });

  test("Rejeita criação de anúncio sem imagem", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: criarFormDataMaterial({}, false)
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro);
  });

  test("Rejeita criação de anúncio sem nome do material", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: criarFormDataMaterial({ titulo: "" })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro);
  });

  test("Rejeita criação de anúncio sem categoria", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: criarFormDataMaterial({ categoria: "" })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro);
  });

  test("Rejeita criação de anúncio sem quantidade aproximada", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: criarFormDataMaterial({ quantidade: "" })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro);
  });

  test("Rejeita criação de anúncio sem estado de conservação", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: criarFormDataMaterial({ estado: "" })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro);
  });

  test("Rejeita criação de anúncio sem forma de coleta/entrega", async () => {
    const res = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: criarFormDataMaterial({ forma_coleta: "" })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.erro);
  });

  test("Rejeita criação de anúncio sem localização no mapa", async () => {
    const resSemCoords = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: criarFormDataMaterial({ latitude: "", longitude: "", localizacao: "" })
    });

    assert.equal(resSemCoords.status, 400);
    const dataSemCoords = await resSemCoords.json();
    assert.ok(dataSemCoords.erro);

    const resCoordsInvalidas = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUsuarioA}`
      },
      body: criarFormDataMaterial({ latitude: "0", longitude: "0" })
    });

    assert.equal(resCoordsInvalidas.status, 400);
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
