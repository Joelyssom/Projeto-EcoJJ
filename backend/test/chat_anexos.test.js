const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");

const TEST_DB_PATH = path.join(__dirname, "test_chat_anexos.db");
if (fs.existsSync(TEST_DB_PATH)) {
  fs.unlinkSync(TEST_DB_PATH);
}
process.env.DB_PATH = TEST_DB_PATH;
process.env.JWT_SECRET = "ecojj-test-secret-anexos";

const app = require("../server");
const db = require("../database");
const chatRoutes = require("../routes/chat");

const validJpegBuffer = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
  0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x08,
  0xff, 0xd9,
]);

const validGifBuffer = Buffer.concat([
  Buffer.from("GIF89a", "ascii"),
  Buffer.from([0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x3b]),
]);

const validMp4Buffer = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftypmp42", "ascii"),
  Buffer.from([0x00, 0x00, 0x00, 0x00]),
]);

const validPdfBuffer = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n", "ascii");
const validTxtBuffer = Buffer.from("Combinado para amanhã às 14h.", "utf8");
const fakeExeBuffer = Buffer.from("MZ\x90\x00\x03\x00\x00\x00", "binary");

let server;
let baseUrl;
let tokenUsuarioA;
let idUsuarioA;
let tokenUsuarioB;
let idUsuarioB;
let tokenTerceiro;
let idConversa;

let uploadCounter = 0;
let deletedPublicIds = [];
let mockUploadBehavior = null;

function resetAnexoMocks() {
  deletedPublicIds = [];
  mockUploadBehavior = null;
  chatRoutes.setAnexoHandlers(
    async (buffer, meta) => {
      if (mockUploadBehavior) {
        return mockUploadBehavior(buffer, meta);
      }
      uploadCounter += 1;
      const publicId = `ecojj/chat/test-anexo-${uploadCounter}`;
      const ext = meta?.ext || "";
      return {
        public_id: publicId,
        secure_url: `https://res.cloudinary.com/ecojj-test/${meta.resourceType}/upload/v1/${publicId}${ext}`,
      };
    },
    async (publicId, resourceType) => {
      deletedPublicIds.push({ publicId, resourceType });
    }
  );
}

async function enviarAnexoRequest({ token, conversaId, buffer, filename, mime, texto }) {
  const form = new FormData();
  const blob = new Blob([buffer], { type: mime });
  form.append("arquivo", blob, filename);
  if (texto !== undefined) {
    form.append("texto", texto);
  }

  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}/api/chat/conversas/${conversaId}/anexos`, {
    method: "POST",
    headers,
    body: form,
  });

  const data = await res.json();
  return { status: res.status, data };
}

before(async () => {
  resetAnexoMocks();

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  const registrarELogar = async (nome, email) => {
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome,
        email,
        senha: "senhaSegura123",
        tipo: "comum",
      }),
    });
    const regData = await reg.json();

    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, senha: "senhaSegura123" }),
    });
    const loginData = await login.json();
    return { id: regData.usuario.id, token: loginData.token };
  };

  const uA = await registrarELogar("Participante A", "parta@example.com");
  idUsuarioA = uA.id;
  tokenUsuarioA = uA.token;

  const uB = await registrarELogar("Participante B", "partb@example.com");
  idUsuarioB = uB.id;
  tokenUsuarioB = uB.token;

  const uT = await registrarELogar("Terceiro Invasor", "terceiro_anexo@example.com");
  tokenTerceiro = uT.token;

  const convRes = await fetch(`${baseUrl}/api/chat/iniciar`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenUsuarioA}`,
    },
    body: JSON.stringify({ destinatario_id: idUsuarioB }),
  });
  const convData = await convRes.json();
  idConversa = convData.id;
});

beforeEach(() => {
  resetAnexoMocks();
});

after(async () => {
  chatRoutes.setAnexoHandlers(null, null);
  await new Promise((resolve) => server.close(resolve));
  db.close();
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }
});

describe("Chat - Envio de Mídias e Arquivos (Etapa 4)", () => {
  test("1. Envio de imagem válido (JPEG) com legenda opcional", async () => {
    const { status, data } = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: validJpegBuffer,
      filename: "foto_material.jpg",
      mime: "image/jpeg",
      texto: "Foto do material separado",
    });

    assert.equal(status, 201);
    assert.equal(data.tipo, "imagem");
    assert.equal(data.texto, "Foto do material separado");
    assert.ok(data.anexo);
    assert.equal(data.anexo.tipo, "imagem");
    assert.equal(data.anexo.nome, "foto_material.jpg");
    assert.equal(data.anexo.mime, "image/jpeg");
    assert.equal(data.anexo.tamanho, validJpegBuffer.length);
    assert.ok(data.anexo.url.startsWith("https://"));
  });

  test("2. Envio de GIF válido sem legenda", async () => {
    const { status, data } = await enviarAnexoRequest({
      token: tokenUsuarioB,
      conversaId: idConversa,
      buffer: validGifBuffer,
      filename: "animacao.gif",
      mime: "image/gif",
    });

    assert.equal(status, 201);
    assert.equal(data.tipo, "gif");
    assert.equal(data.texto, "");
    assert.equal(data.anexo.tipo, "gif");
    assert.equal(data.anexo.nome, "animacao.gif");
    assert.equal(data.anexo.mime, "image/gif");
  });

  test("3. Envio de vídeo válido (MP4)", async () => {
    const { status, data } = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: validMp4Buffer,
      filename: "video_coleta.mp4",
      mime: "video/mp4",
    });

    assert.equal(status, 201);
    assert.equal(data.tipo, "video");
    assert.equal(data.anexo.tipo, "video");
    assert.equal(data.anexo.nome, "video_coleta.mp4");
    assert.equal(data.anexo.mime, "video/mp4");
  });

  test("4. Envio de documento válido (PDF e TXT)", async () => {
    const pdfRes = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: validPdfBuffer,
      filename: "comprovante.pdf",
      mime: "application/pdf",
    });
    assert.equal(pdfRes.status, 201);
    assert.equal(pdfRes.data.tipo, "documento");
    assert.equal(pdfRes.data.anexo.nome, "comprovante.pdf");

    const txtRes = await enviarAnexoRequest({
      token: tokenUsuarioB,
      conversaId: idConversa,
      buffer: validTxtBuffer,
      filename: "observacoes.txt",
      mime: "text/plain",
    });
    assert.equal(txtRes.status, 201);
    assert.equal(txtRes.data.tipo, "documento");
    assert.equal(txtRes.data.anexo.nome, "observacoes.txt");
  });

  test("5. Rejeição de formato não permitido (.exe, .js, .svg)", async () => {
    const exeRes = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: fakeExeBuffer,
      filename: "malicioso.exe",
      mime: "application/x-msdownload",
    });
    assert.equal(exeRes.status, 400);

    const jsRes = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: Buffer.from("alert(1);"),
      filename: "script.js",
      mime: "application/javascript",
    });
    assert.equal(jsRes.status, 400);

    const svgRes = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: Buffer.from("<svg onload=alert(1)></svg>"),
      filename: "vetor.svg",
      mime: "image/svg+xml",
    });
    assert.equal(svgRes.status, 400);
  });

  test("6. Rejeição de arquivo acima do limite da categoria", async () => {
    // Imagem > 10 MB
    const bigImage = Buffer.concat([
      validJpegBuffer,
      Buffer.alloc(10 * 1024 * 1024 + 100),
    ]);
    const imgRes = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: bigImage,
      filename: "grande.jpg",
      mime: "image/jpeg",
    });
    assert.equal(imgRes.status, 400);
    assert.match(imgRes.data.erro, /10 MB/i);

    // Documento > 10 MB
    const bigPdf = Buffer.concat([
      validPdfBuffer,
      Buffer.alloc(10 * 1024 * 1024 + 100),
    ]);
    const pdfRes = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: bigPdf,
      filename: "grande.pdf",
      mime: "application/pdf",
    });
    assert.equal(pdfRes.status, 400);
    assert.match(pdfRes.data.erro, /10 MB/i);

    // Vídeo > 30 MB
    const bigVideo = Buffer.concat([
      validMp4Buffer,
      Buffer.alloc(30 * 1024 * 1024 + 1024),
    ]);
    const vidRes = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: bigVideo,
      filename: "gigante.mp4",
      mime: "video/mp4",
    });
    assert.equal(vidRes.status, 400);
    assert.match(vidRes.data.erro, /30 MB/i);
  });

  test("7. Rejeição de extensão e MIME incompatíveis ou conteúdo adulterado", async () => {
    // Extensão .jpg mas MIME application/pdf
    const mismatchRes = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: validJpegBuffer,
      filename: "falso.jpg",
      mime: "application/pdf",
    });
    assert.equal(mismatchRes.status, 400);

    // Extensão .jpg e MIME image/jpeg, mas conteúdo executável MZ
    const spoofedRes = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: fakeExeBuffer,
      filename: "disfarce.jpg",
      mime: "image/jpeg",
    });
    assert.equal(spoofedRes.status, 400);
  });

  test("8. Usuário não autenticado não consegue enviar ou acessar anexos", async () => {
    const { status } = await enviarAnexoRequest({
      token: null,
      conversaId: idConversa,
      buffer: validJpegBuffer,
      filename: "sem_auth.jpg",
      mime: "image/jpeg",
    });
    assert.equal(status, 401);

    const getRes = await fetch(`${baseUrl}/api/chat/mensagens/1/anexo`);
    assert.equal(getRes.status, 401);
  });

  test("9. Usuário que não participa da conversa não consegue enviar nem acessar anexos", async () => {
    const sendRes = await enviarAnexoRequest({
      token: tokenTerceiro,
      conversaId: idConversa,
      buffer: validJpegBuffer,
      filename: "invasao.jpg",
      mime: "image/jpeg",
    });
    assert.equal(sendRes.status, 403);

    // Cria anexo legítimo e verifica que terceiro não acessa via endpoint protegido
    const criado = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: validJpegBuffer,
      filename: "privado.jpg",
      mime: "image/jpeg",
    });
    assert.equal(criado.status, 201);

    const getRes = await fetch(
      `${baseUrl}/api/chat/mensagens/${criado.data.id}/anexo`,
      {
        headers: { Authorization: `Bearer ${tokenTerceiro}` },
        redirect: "manual",
      }
    );
    assert.equal(getRes.status, 403);
  });

  test("10. Usuário bloqueado não consegue enviar anexos", async () => {
    const bloqRes = await fetch(`${baseUrl}/api/chat/bloqueios`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenUsuarioA}`,
      },
      body: JSON.stringify({ usuario_id: idUsuarioB }),
    });
    assert.equal(bloqRes.status, 201);

    const tentativaB = await enviarAnexoRequest({
      token: tokenUsuarioB,
      conversaId: idConversa,
      buffer: validJpegBuffer,
      filename: "bloqueado.jpg",
      mime: "image/jpeg",
    });
    assert.equal(tentativaB.status, 403);

    const tentativaA = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: validJpegBuffer,
      filename: "bloqueador.jpg",
      mime: "image/jpeg",
    });
    assert.equal(tentativaA.status, 403);

    // Desbloqueia para os testes seguintes
    const desbloqRes = await fetch(`${baseUrl}/api/chat/bloqueios/${idUsuarioB}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenUsuarioA}` },
    });
    assert.equal(desbloqRes.status, 200);
  });

  test("11, 12 e 13. Visibilidade para ambos, exclusão individual e cancelamento para todos", async () => {
    const enviado = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: validPdfBuffer,
      filename: "guia_reciclagem.pdf",
      mime: "application/pdf",
    });
    assert.equal(enviado.status, 201);
    const msgId = enviado.data.id;

    // 11. Aparece corretamente para os dois participantes
    const listaA = await (
      await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
        headers: { Authorization: `Bearer ${tokenUsuarioA}` },
      })
    ).json();
    const listaB = await (
      await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
        headers: { Authorization: `Bearer ${tokenUsuarioB}` },
      })
    ).json();

    assert.ok(listaA.some((m) => m.id === msgId && m.anexo?.nome === "guia_reciclagem.pdf"));
    assert.ok(listaB.some((m) => m.id === msgId && m.anexo?.nome === "guia_reciclagem.pdf"));

    // 12. Exclusão individual por B oculta apenas para B e não apaga do storage
    const ocultarB = await fetch(`${baseUrl}/api/chat/mensagens/${msgId}/para-mim`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenUsuarioB}` },
    });
    assert.equal(ocultarB.status, 200);
    assert.equal(deletedPublicIds.length, 0);

    const listaBApos = await (
      await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
        headers: { Authorization: `Bearer ${tokenUsuarioB}` },
      })
    ).json();
    const listaAApos = await (
      await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
        headers: { Authorization: `Bearer ${tokenUsuarioA}` },
      })
    ).json();
    assert.equal(listaBApos.some((m) => m.id === msgId), false);
    assert.equal(listaAApos.some((m) => m.id === msgId), true);

    // 13. Cancelamento para todos por A oculta o anexo para ambos e remove do storage
    const cancelarA = await fetch(`${baseUrl}/api/chat/mensagens/${msgId}/para-todos`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenUsuarioA}` },
    });
    assert.equal(cancelarA.status, 200);
    const canceladoData = await cancelarA.json();
    assert.equal(canceladoData.cancelada, true);
    assert.equal(canceladoData.anexo, null);
    assert.equal(canceladoData.tipo, "texto");
    assert.equal(deletedPublicIds.length, 1);

    const listaAFinal = await (
      await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
        headers: { Authorization: `Bearer ${tokenUsuarioA}` },
      })
    ).json();
    const msgCancelada = listaAFinal.find((m) => m.id === msgId);
    assert.equal(msgCancelada.cancelada, true);
    assert.equal(msgCancelada.anexo, null);
  });

  test("14, 15 e 17. Mensagens de texto antigas, polling sem duplicação, edição de texto e bloqueio de edição de anexo", async () => {
    const txtRes = await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenUsuarioA}`,
      },
      body: JSON.stringify({ texto: "Mensagem de texto original" }),
    });
    assert.equal(txtRes.status, 201);
    const txtMsg = await txtRes.json();
    assert.equal(txtMsg.tipo, "texto");
    assert.equal(txtMsg.anexo, null);

    // Edição de texto continua funcionando
    const editTxtRes = await fetch(`${baseUrl}/api/chat/mensagens/${txtMsg.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenUsuarioA}`,
      },
      body: JSON.stringify({ texto: "Mensagem de texto editada" }),
    });
    assert.equal(editTxtRes.status, 200);
    const editTxtData = await editTxtRes.json();
    assert.equal(editTxtData.texto, "Mensagem de texto editada");
    assert.equal(editTxtData.editada, true);

    // Edição de mensagem com anexo é rejeitada
    const anexoMsg = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: validJpegBuffer,
      filename: "nao_editavel.jpg",
      mime: "image/jpeg",
    });
    assert.equal(anexoMsg.status, 201);

    const editAnexoRes = await fetch(
      `${baseUrl}/api/chat/mensagens/${anexoMsg.data.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenUsuarioA}`,
        },
        body: JSON.stringify({ texto: "Tentativa de edição" }),
      }
    );
    assert.equal(editAnexoRes.status, 400);

    // Polling repetido não duplica mensagens
    const poll1 = await (
      await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
        headers: { Authorization: `Bearer ${tokenUsuarioB}` },
      })
    ).json();
    const poll2 = await (
      await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
        headers: { Authorization: `Bearer ${tokenUsuarioB}` },
      })
    ).json();

    assert.equal(poll1.length, poll2.length);
    const idsUnicos = new Set(poll2.map((m) => m.id));
    assert.equal(idsUnicos.size, poll2.length);
  });

  test("16. Falha no armazenamento não deixa mensagem incompleta no banco", async () => {
    const antes = await (
      await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
        headers: { Authorization: `Bearer ${tokenUsuarioA}` },
      })
    ).json();

    mockUploadBehavior = async () => {
      throw new Error("Falha simulada no Cloudinary");
    };

    const falhaRes = await enviarAnexoRequest({
      token: tokenUsuarioA,
      conversaId: idConversa,
      buffer: validJpegBuffer,
      filename: "falha_upload.jpg",
      mime: "image/jpeg",
    });
    assert.equal(falhaRes.status, 500);

    const depois = await (
      await fetch(`${baseUrl}/api/chat/conversas/${idConversa}/mensagens`, {
        headers: { Authorization: `Bearer ${tokenUsuarioA}` },
      })
    ).json();
    assert.equal(depois.length, antes.length);
  });
});
