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
const materiaisRoutes = require("../routes/materiais");

materiaisRoutes.setUploadHandler(async () => ({
  secure_url: "https://res.cloudinary.com/ecojj-test/image/upload/v1/vidro-teste.jpg",
}));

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
  const matForm = new FormData();
  matForm.append("titulo", "Sucata de Vidro Limpo");
  matForm.append("categoria", "Vidro");
  matForm.append("quantidade", "30 kg");
  matForm.append("estado", "Bom");
  matForm.append("forma_coleta", "Posso entregar");
  matForm.append("localizacao", "Manaíra, João Pessoa - PB");
  matForm.append("latitude", "-7.101");
  matForm.append("longitude", "-34.835");
  matForm.append("imagens", new Blob([validJpegBuffer], { type: "image/jpeg" }), "vidro.jpg");

  const matRes = await fetch(`${baseUrl}/api/materiais`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenDoador}`
    },
    body: matForm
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

  test("Receptor ainda não demonstrou interesse inicialmente", async () => {
    const res = await fetch(`${baseUrl}/api/interesses/verificar/${idMaterial}`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.jaDemonstrouInteresse, false);
    assert.equal(data.interesse, null);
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

  test("Verificação confirma interesse já enviado para o usuário e falso para outro usuário", async () => {
    const resReceptor = await fetch(`${baseUrl}/api/interesses/verificar/${idMaterial}`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    assert.equal(resReceptor.status, 200);
    const dataReceptor = await resReceptor.json();
    assert.equal(dataReceptor.jaDemonstrouInteresse, true);
    assert.equal(dataReceptor.interesse.id, idInteresse);

    const resTerceiro = await fetch(`${baseUrl}/api/interesses/verificar/${idMaterial}`, {
      headers: { Authorization: `Bearer ${tokenTerceiro}` }
    });
    assert.equal(resTerceiro.status, 200);
    const dataTerceiro = await resTerceiro.json();
    assert.equal(dataTerceiro.jaDemonstrouInteresse, false);

    const resSemAuth = await fetch(`${baseUrl}/api/interesses/verificar/${idMaterial}`);
    assert.equal(resSemAuth.status, 401);
  });

  test("Impede interesse duplicado em andamento pelo mesmo usuário e não cria registro duplicado", async () => {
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

    const resEnviados = await fetch(`${baseUrl}/api/interesses/enviados`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    const enviados = await resEnviados.json();
    const registrosMesmoMaterial = enviados.filter((i) => i.material_id === idMaterial);
    assert.equal(registrosMesmoMaterial.length, 1);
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
  before(async () => {
    // Cria um novo anúncio e interesse ativo para garantir conversa disponível no chat
    const chatMatForm = new FormData();
    chatMatForm.append("titulo", "Papelão para Chat");
    chatMatForm.append("categoria", "Papel");
    chatMatForm.append("quantidade", "15 kg");
    chatMatForm.append("estado", "Bom");
    chatMatForm.append("forma_coleta", "Retirada no local");
    chatMatForm.append("localizacao", "Tambaú, João Pessoa - PB");
    chatMatForm.append("latitude", "-7.115");
    chatMatForm.append("longitude", "-34.823");
    chatMatForm.append("imagens", new Blob([validJpegBuffer], { type: "image/jpeg" }), "papelao.jpg");

    const matRes = await fetch(`${baseUrl}/api/materiais`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenDoador}` },
      body: chatMatForm
    });
    const chatMaterialId = (await matRes.json()).material.id;

    await fetch(`${baseUrl}/api/interesses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenReceptor}`
      },
      body: JSON.stringify({
        material_id: chatMaterialId,
        proposta_coleta: "Posso buscar hoje à tarde"
      })
    });
  });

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
    assert.equal(data.estatisticas.publicacoes, 2);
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

describe("Perfis Públicos e Chat Direto (Etapa 1)", () => {
  test("Rejeita acesso ao perfil público sem autenticação", async () => {
    const res = await fetch(`${baseUrl}/api/usuarios/${idDoador}/publico`);
    assert.equal(res.status, 401);
  });

  test("Retorna 404 para perfil público inexistente", async () => {
    const res = await fetch(`${baseUrl}/api/usuarios/999999/publico`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    assert.equal(res.status, 404);
  });

  test("Retorna perfil público com materiais e estatísticas, sem expor dados privados", async () => {
    const res = await fetch(`${baseUrl}/api/usuarios/${idDoador}/publico`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });

    assert.equal(res.status, 200);
    const data = await res.json();

    assert.equal(data.usuario.id, idDoador);
    assert.equal(data.usuario.nome, "Doador Sustentável");
    assert.equal(data.usuario.cidade, "João Pessoa");
    assert.equal(data.usuario.estado, "PB");
    assert.equal(data.usuario.bio, "Entusiasta da reciclagem e economia circular.");

    // Garante que informações privadas não são enviadas pela API pública
    assert.equal(data.usuario.email, undefined);
    assert.equal(data.usuario.telefone, undefined);
    assert.equal(data.usuario.cnpj, undefined);
    assert.equal(data.usuario.senha, undefined);

    assert.equal(data.estatisticas.publicacoes, 2);
    assert.equal(data.estatisticas.coletas, 1);
    assert.ok(Array.isArray(data.materiais));
    assert.equal(data.materiais.length, 2);
    assert.ok(data.materiais[0].titulo);
    assert.ok(data.materiais[0].categoria);
    assert.equal(data.materiais[0].usuario_id, idDoador);
  });

  test("Retorna perfil público de usuário empresa sem materiais publicados inicialmente", async () => {
    const res = await fetch(`${baseUrl}/api/usuarios/${idReceptor}/publico`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.usuario.id, idReceptor);
    assert.equal(data.usuario.tipo, "empresa");
    assert.equal(data.usuario.razaoSocial, "Receptor Reciclagem LTDA");
    assert.equal(data.usuario.cnpj, undefined);
    assert.equal(data.estatisticas.publicacoes, 0);
    assert.deepEqual(data.materiais, []);
  });

  test("Perfil público de empresa exibe múltiplas publicações somente do usuário correto e permite abrir detalhes", async () => {
    const publicarMaterialEmpresa = async (titulo, categoria, descricao) => {
      const form = new FormData();
      form.append("titulo", titulo);
      form.append("categoria", categoria);
      form.append("quantidade", "50 kg");
      form.append("estado", "Bom");
      form.append("descricao", descricao);
      form.append("forma_coleta", "Retirada no local");
      form.append("localizacao", "Centro, João Pessoa - PB");
      form.append("latitude", "-7.119");
      form.append("longitude", "-34.845");
      form.append("imagens", new Blob([validJpegBuffer], { type: "image/jpeg" }), "empresa.jpg");

      const r = await fetch(`${baseUrl}/api/materiais`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenReceptor}` },
        body: form
      });
      assert.equal(r.status, 201);
      return (await r.json()).material;
    };

    const matEmp1 = await publicarMaterialEmpresa(
      "Papelão Prensado Lote A",
      "Papel",
      "Fardos de papelão seco"
    );
    const matEmp2 = await publicarMaterialEmpresa(
      "Plástico PET Transparente",
      "Plástico",
      "Garrafas PET selecionadas"
    );

    // Perfil público da empresa retorna apenas seus 2 materiais
    const resEmp = await fetch(`${baseUrl}/api/usuarios/${idReceptor}/publico`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    assert.equal(resEmp.status, 200);
    const dataEmp = await resEmp.json();

    assert.equal(dataEmp.estatisticas.publicacoes, 2);
    assert.equal(dataEmp.materiais.length, 2);
    for (const mat of dataEmp.materiais) {
      assert.equal(mat.usuario_id, idReceptor);
      assert.equal(mat.tipoUsuario, "Empresa");
      assert.equal(mat.verificada, true);
      assert.ok(mat.titulo);
      assert.ok(mat.categoria);
      assert.ok(mat.descricao);
      assert.ok(mat.imagem);
    }

    const idsEmpresa = dataEmp.materiais.map((m) => m.id);
    assert.ok(idsEmpresa.includes(matEmp1.id));
    assert.ok(idsEmpresa.includes(matEmp2.id));
    assert.ok(!idsEmpresa.includes(idMaterial));

    // Perfil público do doador (pessoa) continua isolado, sem os materiais da empresa
    const resDoador = await fetch(`${baseUrl}/api/usuarios/${idDoador}/publico`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    assert.equal(resDoador.status, 200);
    const dataDoador = await resDoador.json();
    assert.equal(dataDoador.usuario.tipo, "comum");
    assert.equal(dataDoador.materiais.length, 2);
    for (const mat of dataDoador.materiais) {
      assert.equal(mat.usuario_id, idDoador);
      assert.ok(!idsEmpresa.includes(mat.id));
    }

    // Abertura dos detalhes de um material retornado no perfil público
    const resDetalhe = await fetch(`${baseUrl}/api/materiais/${matEmp1.id}`);
    assert.equal(resDetalhe.status, 200);
    const detalhe = await resDetalhe.json();
    assert.equal(detalhe.id, matEmp1.id);
    assert.equal(detalhe.usuario_id, idReceptor);

    // Funcionamento normal do próprio perfil (/api/usuarios/perfil e /api/materiais/meus)
    const [resMeuPerfil, resMeusMateriais] = await Promise.all([
      fetch(`${baseUrl}/api/usuarios/perfil`, {
        headers: { Authorization: `Bearer ${tokenReceptor}` }
      }),
      fetch(`${baseUrl}/api/materiais/meus`, {
        headers: { Authorization: `Bearer ${tokenReceptor}` }
      })
    ]);
    assert.equal(resMeuPerfil.status, 200);
    assert.equal(resMeusMateriais.status, 200);
    const meusMateriais = await resMeusMateriais.json();
    assert.equal(meusMateriais.length, 2);
    assert.ok(meusMateriais.every((m) => m.usuario_id === idReceptor));
  });

  test("Inicia conversa diretamente pelo perfil e reutiliza sem duplicar", async () => {
    const res1 = await fetch(`${baseUrl}/api/chat/iniciar`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenReceptor}`
      },
      body: JSON.stringify({ destinatario_id: idDoador })
    });

    assert.equal(res1.status, 200);
    const data1 = await res1.json();
    assert.ok(data1.id);

    // Segunda chamada no sentido inverso deve retornar a mesma conversa direta
    const res2 = await fetch(`${baseUrl}/api/chat/iniciar`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ destinatario_id: idReceptor })
    });

    assert.equal(res2.status, 200);
    const data2 = await res2.json();
    assert.equal(data2.id, data1.id);
  });

  test("Impede iniciar conversa consigo mesmo ou com destinatário inexistente", async () => {
    const resSelf = await fetch(`${baseUrl}/api/chat/iniciar`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ destinatario_id: idDoador })
    });
    assert.equal(resSelf.status, 400);

    const resNotFound = await fetch(`${baseUrl}/api/chat/iniciar`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ destinatario_id: 999999 })
    });
    assert.equal(resNotFound.status, 404);
  });

  test("Mantém compatibilidade com início de conversa por material_id", async () => {
    const res = await fetch(`${baseUrl}/api/chat/iniciar`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenTerceiro}`
      },
      body: JSON.stringify({ material_id: idMaterial })
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.id);
  });

  test("Histórico retorna doador_id e receptor_id para navegação de perfis", async () => {
    const res = await fetch(`${baseUrl}/api/historico`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });

    assert.equal(res.status, 200);
    const itens = await res.json();
    assert.ok(itens.length > 0);
    assert.equal(itens[0].doador_id, idDoador);
    assert.equal(itens[0].receptor_id, idReceptor);
  });
});

describe("Gerenciamento de Mensagens no Chat (Etapa 2)", () => {
  let msgDoadorId;
  let msgReceptorId;
  let msgParaCancelarId;

  test("Envia mensagens e preserva funcionamento de mensagens antigas", async () => {
    const resAntigas = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    assert.equal(resAntigas.status, 200);
    const antigas = await resAntigas.json();
    assert.ok(antigas.length > 0);
    assert.equal(antigas[0].editada, false);
    assert.equal(antigas[0].cancelada, false);

    const res1 = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ texto: "Mensagem original do doador" })
    });
    assert.equal(res1.status, 201);
    msgDoadorId = (await res1.json()).id;

    const res2 = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenReceptor}`
      },
      body: JSON.stringify({ texto: "Mensagem do receptor" })
    });
    assert.equal(res2.status, 201);
    msgReceptorId = (await res2.json()).id;

    const res3 = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ texto: "Conteúdo sigiloso para cancelar" })
    });
    assert.equal(res3.status, 201);
    msgParaCancelarId = (await res3.json()).id;
  });

  test("Remetente edita a própria mensagem e ambos veem atualizada", async () => {
    const resEdit = await fetch(`${baseUrl}/api/chat/mensagens/${msgDoadorId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ texto: "Mensagem editada pelo doador" })
    });
    assert.equal(resEdit.status, 200);
    const editada = await resEdit.json();
    assert.equal(editada.texto, "Mensagem editada pelo doador");
    assert.equal(editada.editada, true);
    assert.ok(editada.editadaEm);

    // Receptor também vê a mensagem editada
    const resRec = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    const msgsRec = await resRec.json();
    const encontrada = msgsRec.find((m) => m.id === msgDoadorId);
    assert.equal(encontrada.texto, "Mensagem editada pelo doador");
    assert.equal(encontrada.editada, true);
  });

  test("Usuário não consegue editar mensagem de outra pessoa", async () => {
    const res = await fetch(`${baseUrl}/api/chat/mensagens/${msgReceptorId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ texto: "Tentativa indevida" })
    });
    assert.equal(res.status, 403);
  });

  test("Remetente cancela envio para todos, ocultando conteúdo original e bloqueando edição", async () => {
    const resCancel = await fetch(`${baseUrl}/api/chat/mensagens/${msgParaCancelarId}/para-todos`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    assert.equal(resCancel.status, 200);
    const cancelada = await resCancel.json();
    assert.equal(cancelada.cancelada, true);
    assert.equal(cancelada.texto, "Mensagem cancelada");
    assert.ok(cancelada.canceladaEm);

    // Receptor também não recebe o texto original
    const resRec = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    const msgsRec = await resRec.json();
    const encontrada = msgsRec.find((m) => m.id === msgParaCancelarId);
    assert.equal(encontrada.cancelada, true);
    assert.equal(encontrada.texto, "Mensagem cancelada");

    // Não permite editar mensagem já cancelada
    const resEditCancelada = await fetch(`${baseUrl}/api/chat/mensagens/${msgParaCancelarId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ texto: "Tentativa após cancelar" })
    });
    assert.equal(resEditCancelada.status, 400);
  });

  test("Usuário não consegue cancelar mensagem de outra pessoa", async () => {
    const res = await fetch(`${baseUrl}/api/chat/mensagens/${msgReceptorId}/para-todos`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    assert.equal(res.status, 403);
  });

  test("Usuário oculta mensagem somente para si e ela continua visível para o outro", async () => {
    const resOcultar = await fetch(`${baseUrl}/api/chat/mensagens/${msgReceptorId}/para-mim`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    assert.equal(resOcultar.status, 200);

    // Doador não vê mais após recarregar
    const resDoador = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    const msgsDoador = await resDoador.json();
    assert.equal(msgsDoador.some((m) => m.id === msgReceptorId), false);

    // Receptor continua vendo normalmente
    const resRec = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    const msgsRec = await resRec.json();
    assert.equal(msgsRec.some((m) => m.id === msgReceptorId), true);
  });

  test("Usuário não participante não consegue editar, cancelar ou ocultar mensagens alheias", async () => {
    const resEdit = await fetch(`${baseUrl}/api/chat/mensagens/${msgDoadorId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenTerceiro}`
      },
      body: JSON.stringify({ texto: "Invasão" })
    });
    assert.equal(resEdit.status, 403);

    const resCancel = await fetch(`${baseUrl}/api/chat/mensagens/${msgDoadorId}/para-todos`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenTerceiro}` }
    });
    assert.equal(resCancel.status, 403);

    const resOcultar = await fetch(`${baseUrl}/api/chat/mensagens/${msgDoadorId}/para-mim`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenTerceiro}` }
    });
    assert.equal(resOcultar.status, 403);
  });
});

describe("Bloqueio de Usuários e Exclusão de Conversas (Etapa 3)", () => {
  test("1 e 2. Usuário consegue bloquear outro, mas não a si mesmo", async () => {
    // Não pode bloquear a si próprio
    const resSelf = await fetch(`${baseUrl}/api/chat/bloqueios`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ usuario_id: idDoador })
    });
    assert.equal(resSelf.status, 400);

    // Doador bloqueia Receptor
    const resBlock = await fetch(`${baseUrl}/api/chat/bloqueios`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ usuario_id: idReceptor })
    });
    assert.equal(resBlock.status, 201);

    // Lista de bloqueios do Doador contém Receptor
    const resLista = await fetch(`${baseUrl}/api/chat/bloqueios`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    assert.equal(resLista.status, 200);
    const lista = await resLista.json();
    assert.equal(lista.some((b) => b.bloqueado_id === idReceptor), true);

    // Perfil público reflete o bloqueio individual
    const resPerfil = await fetch(`${baseUrl}/api/usuarios/${idReceptor}/publico`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    const perfil = await resPerfil.json();
    assert.equal(perfil.bloqueio.bloqueado, true);
    assert.equal(perfil.bloqueio.eu_bloqueei, true);
    assert.equal(perfil.bloqueio.bloqueado_por_outro, false);
  });

  test("3. Não é possível criar bloqueios duplicados", async () => {
    const resDup = await fetch(`${baseUrl}/api/chat/bloqueios`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ usuario_id: idReceptor })
    });
    assert.equal(resDup.status, 409);
  });

  test("5, 6 e 7. Usuário bloqueado não envia mensagem nem inicia conversa, e histórico é preservado", async () => {
    // Receptor (bloqueado) tenta enviar mensagem na conversa existente
    const resMsgBloqueado = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenReceptor}`
      },
      body: JSON.stringify({ texto: "Tentativa bloqueada" })
    });
    assert.equal(resMsgBloqueado.status, 403);

    // Doador (quem bloqueou) também não pode enviar mensagem enquanto bloqueado
    const resMsgBloqueador = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenDoador}`
      },
      body: JSON.stringify({ texto: "Tentativa do bloqueador" })
    });
    assert.equal(resMsgBloqueador.status, 403);

    // Receptor não consegue iniciar conversa direta com quem o bloqueou
    const resIniciarDireta = await fetch(`${baseUrl}/api/chat/iniciar`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenReceptor}`
      },
      body: JSON.stringify({ destinatario_id: idDoador })
    });
    assert.equal(resIniciarDireta.status, 403);

    // Receptor não consegue iniciar conversa por material com quem o bloqueou
    const resIniciarMaterial = await fetch(`${baseUrl}/api/chat/iniciar`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenReceptor}`
      },
      body: JSON.stringify({ material_id: idMaterial })
    });
    assert.equal(resIniciarMaterial.status, 403);

    // Histórico anterior continua preservado para ambos
    const resHist = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    assert.equal(resHist.status, 200);
    const msgs = await resHist.json();
    assert.equal(msgs.length > 0, true);
  });

  test("13. Terceiro não consegue alterar bloqueio de outro usuário", async () => {
    const resTerceiroDesbloqueia = await fetch(`${baseUrl}/api/chat/bloqueios/${idReceptor}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenTerceiro}` }
    });
    assert.equal(resTerceiroDesbloqueia.status, 404);

    // Bloqueio do Doador sobre Receptor continua ativo
    const resPerfil = await fetch(`${baseUrl}/api/usuarios/${idReceptor}/publico`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    const perfil = await resPerfil.json();
    assert.equal(perfil.bloqueio.eu_bloqueei, true);
  });

  test("4. Usuário consegue desbloquear e interação é restaurada", async () => {
    const resUnblock = await fetch(`${baseUrl}/api/chat/bloqueios/${idReceptor}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    assert.equal(resUnblock.status, 200);

    // Receptor volta a poder enviar mensagem normalmente
    const resMsg = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenReceptor}`
      },
      body: JSON.stringify({ texto: "Mensagem após desbloqueio" })
    });
    assert.equal(resMsg.status, 201);
  });

  test("8, 9, 10, 11, 12 e 13. Exclusão de conversa oculta só para quem pediu e preserva mensagens e acesso do outro", async () => {
    // Terceiro não participante não consegue excluir conversa alheia
    const resTerceiroExclui = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenTerceiro}` }
    });
    assert.equal(resTerceiroExclui.status, 403);

    // Doador exclui a conversa da sua lista
    const resExcluir = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    assert.equal(resExcluir.status, 200);

    // Conversa desaparece para o Doador (inclusive após nova consulta / atualização de página)
    const resConvDoador = await fetch(`${baseUrl}/api/chat/conversas`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    const convsDoador = await resConvDoador.json();
    assert.equal(convsDoador.some((c) => c.id === idConversa), false);

    // Conversa continua aparecendo normalmente para o Receptor
    const resConvReceptor = await fetch(`${baseUrl}/api/chat/conversas`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    const convsReceptor = await resConvReceptor.json();
    assert.equal(convsReceptor.some((c) => c.id === idConversa), true);

    // Mensagens não foram apagadas do banco e a mensagem ocultada pelo Doador na Etapa 2 continua oculta
    const resMsgsReceptor = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      headers: { Authorization: `Bearer ${tokenReceptor}` }
    });
    const msgsReceptor = await resMsgsReceptor.json();
    assert.equal(msgsReceptor.length > 0, true);

    // Nova mensagem enviada pelo Receptor faz a conversa reaparecer para o Doador sem apagar histórico
    const resNovaMsg = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenReceptor}`
      },
      body: JSON.stringify({ texto: "Olá novamente!" })
    });
    assert.equal(resNovaMsg.status, 201);

    const resConvDoadorDepois = await fetch(`${baseUrl}/api/chat/conversas`, {
      headers: { Authorization: `Bearer ${tokenDoador}` }
    });
    const convsDoadorDepois = await resConvDoadorDepois.json();
    assert.equal(convsDoadorDepois.some((c) => c.id === idConversa), true);
  });
});
