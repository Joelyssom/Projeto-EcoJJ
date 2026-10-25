const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");

const TEST_DB_PATH = path.join(__dirname, "test_interesses_chat.db");
if (fs.existsSync(TEST_DB_PATH)) {
  fs.unlinkSync(TEST_DB_PATH);
}
process.env.DB_PATH = TEST_DB_PATH;
process.env.JWT_SECRET = "ecojj-test-secret-icp";

const app = require("../server");
const db = require("../database");

let server;
let baseUrl;
let tokenDoador;
let idDoador;
let tokenReceptor;
let idReceptor;
let tokenTerceiro;
let idMaterial;
let idInteresse;
let idConversa;

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  // Usuário 1: Doador
  const resD = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nome: "Doador Sustentável",
      email: "doador@example.com",
      senha: "senhaSegura123",
      tipo: "comum"
    })
  });
  const dataD = await resD.json();
  idDoador = dataD.usuario.id;

  const loginD = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "doador@example.com",
      senha: "senhaSegura123"
    })
  });
  tokenDoador = (await loginD.json()).token;

  // Usuário 2: Receptor
  const resR = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nome: "Receptor Reciclador",
      email: "receptor@example.com",
      senha: "senhaSegura123",
      tipo: "empresa",
      razaoSocial: "Receptor Reciclagem LTDA",
      cnpj: "22.333.444/0001-55"
    })
  });
  const dataR = await resR.json();
  idReceptor = dataR.usuario.id;

  const loginR = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "receptor@example.com",
      senha: "senhaSegura123"
    })
  });
  tokenReceptor = (await loginR.json()).token;

  // Usuário 3: Terceiro (sem relação com o material)
  const resT = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nome: "Terceiro Usuario",
      email: "terceiro@example.com",
      senha: "senhaSegura123",
      tipo: "comum"
    })
  });
  tokenTerceiro = (await (await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "terceiro@example.com",
      senha: "senhaSegura123"
    })
  })).json()).token;

  // Cria um material pelo doador
  const matRes = await fetch(`${baseUrl}/api/materiais`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenDoador}`
    },
    body: JSON.stringify({
      titulo: "Sucata de Vidro Limpo",
      categoria: "Vidro",
      quantidade: "30 kg",
      estado: "Bom",
      localizacao: "Manaíra, João Pessoa - PB"
    })
  });
  idMaterial = (await matRes.json()).material.id;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  if (fs.existsSync(TEST_DB_PATH)) {
    try { fs.unlinkSync(TEST_DB_PATH); } catch {}
  }
});

describe("Interesses e Negociações", () => {
  test("Impede que o anunciante manifeste interesse no próprio material", async () => {
    const res = await fetch(`${baseUrl}/api/interesses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({
        material_id: idMaterial,
        proposta_coleta: "Tentando comprar de mim mesmo"
      })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.erro, "Você não pode manifestar interesse no seu próprio material.");
  });

  test("Receptor consegue manifestar interesse com sucesso", async () => {
    const res = await fetch(`${baseUrl}/api/interesses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenReceptor}`
      },
      body: JSON.stringify({
        material_id: idMaterial,
        proposta_coleta: "Posso retirar amanhã às 14h"
      })
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.ok(data.interesse);
    idInteresse = data.interesse.id;
    assert.equal(data.interesse.material_id, idMaterial);
    assert.equal(data.interesse.interessado_id, idReceptor);
    assert.equal(data.interesse.status, "aguardando");
  });

  test("Impede interesse duplicado em andamento pelo mesmo usuário", async () => {
    const res = await fetch(`${baseUrl}/api/interesses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenReceptor}`
      },
      body: JSON.stringify({
        material_id: idMaterial,
        proposta_coleta: "Duplicado"
      })
    });

    assert.equal(res.status, 409);
  });

  test("Doador lista interesse recebido e Receptor lista enviado", async () => {
    const resRecebidos = await fetch(`${baseUrl}/api/interesses/recebidos`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    const listaRecebidos = await resRecebidos.json();
    assert.ok(listaRecebidos.some((i) => i.id === idInteresse));

    const resEnviados = await fetch(`${baseUrl}/api/interesses/enviados`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    const listaEnviados = await resEnviados.json();
    assert.ok(listaEnviados.some((i) => i.id === idInteresse));
  });

  test("Doador aceita interesse e material transiciona para 'reservado'", async () => {
    const res = await fetch(`${baseUrl}/api/interesses/${idInteresse}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ status: "aceito" })
    });

    assert.equal(res.status, 200);

    const matRes = await fetch(`${baseUrl}/api/materiais/${idMaterial}`);
    const materialAtual = await matRes.json();
    assert.equal(materialAtual.status, "reservado");
  });

  test("Conclusão do interesse gera histórico e finaliza anúncio", async () => {
    const res = await fetch(`${baseUrl}/api/interesses/${idInteresse}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ status: "concluido" })
    });

    assert.equal(res.status, 200);

    const histRes = await fetch(`${baseUrl}/api/historico`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    const historico = await histRes.json();
    assert.ok(historico.length > 0);
    assert.equal(historico[0].material_id, idMaterial);
  });
});

describe("Chat e Mensagens Persistentes", () => {
  test("Recupera conversas vinculadas ao usuário autenticado", async () => {
    const res = await fetch(`${baseUrl}/api/chat/conversas`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    assert.equal(res.status, 200);
    const conversas = await res.json();
    assert.ok(conversas.length > 0);
    idConversa = conversas[0].id;
  });

  test("Participante envia nova mensagem e ela fica persistida", async () => {
    const res = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ texto: "Material pronto para coleta!" })
    });

    assert.equal(res.status, 201);
    const msg = await res.json();
    assert.equal(msg.texto, "Material pronto para coleta!");
    assert.equal(msg.autor, "eu");

    // Consulta mensagens pelo receptor
    const resRec = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    const msgsRec = await resRec.json();
    assert.ok(msgsRec.some((m) => m.texto === "Material pronto para coleta!"));
  });

  test("Usuário terceiro não consegue acessar conversa alheia", async () => {
    const res = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      headers: { Authorization: `Bearer ${tokenTerceiro}` }
    });
    assert.equal(res.status, 403);
  });
});

describe("Perfil, Estatísticas Reais e LGPD", () => {
  test("Retorna perfil com estatísticas calculadas pelo banco", async () => {
    const res = await fetch(`${baseUrl}/api/usuarios/perfil`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.usuario);
    assert.ok(data.estatisticas);
    assert.equal(data.estatisticas.publicacoes, 1);
    assert.equal(data.estatisticas.coletas, 1);
  });

  test("Permite atualizar informações do perfil", async () => {
    const res = await fetch(`${baseUrl}/api/usuarios/perfil`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({
        telefone: "(83) 98888-7777",
        cidade: "João Pessoa",
        estado: "PB",
        bio: "Entusiasta da reciclagem e economia circular."
      })
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.usuario.telefone, "(83) 98888-7777");
    assert.equal(data.usuario.bio, "Entusiasta da reciclagem e economia circular.");
  });

  test("Exportação de dados pessoais (Portabilidade LGPD Art. 18)", async () => {
    const res = await fetch(`${baseUrl}/api/usuarios/meus-dados`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.titular);
    assert.ok(Array.isArray(data.publicacoes));
    assert.ok(Array.isArray(data.transacoes));
  });
});
