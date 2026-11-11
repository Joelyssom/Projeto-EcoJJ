const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "ecojj-test-secret-ia-suite";
process.env.OPENROUTER_API_KEY = "test-fake-openrouter-key-12345";
process.env.OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";

const app = require("../server");

let server;
let baseUrl;
let tokenAutenticado;

// Minimal valid JPEG image buffer (starts with FF D8 FF)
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

// Fake non-image buffer
const invalidFileBuffer = Buffer.from("Este arquivo nao e uma imagem valida de forma alguma");

const realFetch = globalThis.fetch;
let currentMockHandler = null;

before(async () => {
  tokenAutenticado = jwt.sign(
    { id: 999, email: "tester-ia@ecojj.com", nome: "Tester IA", tipo: "comum" },
    process.env.JWT_SECRET
  );

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  // Intercepta chamadas de fetch para mockar apenas a API do OpenRouter
  globalThis.fetch = async (url, options) => {
    const urlStr = typeof url === "string" ? url : url.toString();
    if (urlStr.includes("openrouter.ai")) {
      if (currentMockHandler) {
        return currentMockHandler(urlStr, options);
      }
      throw new Error("Chamada à API OpenRouter não mockada no teste.");
    }
    return realFetch(url, options);
  };
});

after(async () => {
  globalThis.fetch = realFetch;
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  currentMockHandler = null;
});

/**
 * Mock helper que retorna resposta no formato OpenRouter (choices[0].message.content).
 */
function helperMockOpenRouter(resultadoOuString, status = 200) {
  currentMockHandler = async () => {
    if (status !== 200) {
      return {
        ok: false,
        status,
        text: async () =>
          typeof resultadoOuString === "string"
            ? resultadoOuString
            : JSON.stringify(resultadoOuString),
      };
    }

    const conteudo =
      typeof resultadoOuString === "string"
        ? resultadoOuString
        : JSON.stringify(resultadoOuString);

    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: conteudo,
            },
          },
        ],
      }),
    };
  };
}

async function enviarRequisicaoIA(imagemBuffer = validJpegBuffer, token = tokenAutenticado) {
  const formData = new FormData();
  const blob = new Blob([imagemBuffer], { type: "image/jpeg" });
  formData.append("imagem", blob, "foto-teste.jpg");

  const headers = {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await realFetch(`${baseUrl}/api/ia/identificar-material`, {
    method: "POST",
    headers,
    body: formData,
  });

  const data = await res.json();
  return { status: res.status, data };
}

describe("Testes da Rota de Inteligência Artificial (/api/ia/identificar-material)", () => {
  test("1. Identificação de plástico com sucesso", async () => {
    helperMockOpenRouter({
      status: "MATERIAL_IDENTIFICADO",
      material: "Garrafas PET",
      categoria: "Plástico",
      confianca: 96,
      quantidade: "12 unidades",
      estado: "Bom",
      descricao: "Garrafas PET transparentes e higienizadas.",
    });

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(status, 200);
    assert.equal(data.sucesso, true);
    assert.equal(data.status, "MATERIAL_IDENTIFICADO");
    assert.equal(data.material, "Garrafas PET");
    assert.equal(data.categoria, "Plástico");
    assert.equal(data.confianca, 96);
    assert.equal(data.quantidade, "12 unidades");
    assert.equal(data.estado, "Bom");
  });

  test("2. Identificação de papelão e normalização para 'Papel'", async () => {
    helperMockOpenRouter({
      status: "MATERIAL_IDENTIFICADO",
      material: "Caixas de Papelão",
      categoria: "Papelão Ondulado",
      confianca: 92,
      quantidade: "4 caixas",
      estado: "Regular",
      descricao: "Caixas de papelão desmontadas.",
    });

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(status, 200);
    assert.equal(data.sucesso, true);
    assert.equal(data.status, "MATERIAL_IDENTIFICADO");
    assert.equal(data.categoria, "Papel"); // Normalizado de Papelão para Papel
    assert.equal(data.material, "Caixas de Papelão");
    assert.equal(data.estado, "Regular");
  });

  test("3. Identificação de vidro e normalização de categoria", async () => {
    helperMockOpenRouter({
      status: "MATERIAL_IDENTIFICADO",
      material: "Garrafas de Vidro",
      categoria: "Vidro transparente",
      confianca: 89,
      quantidade: "6 garrafas",
      estado: "Bom",
      descricao: "Garrafas de vidro íntegras para reutilização.",
    });

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(status, 200);
    assert.equal(data.sucesso, true);
    assert.equal(data.status, "MATERIAL_IDENTIFICADO");
    assert.equal(data.categoria, "Vidro");
    assert.equal(data.confianca, 89);
  });

  test("4. Identificação de metal (alumínio) e normalização para 'Metal'", async () => {
    helperMockOpenRouter({
      status: "MATERIAL_IDENTIFICADO",
      material: "Latas de Refrigerante",
      categoria: "Alumínio",
      confianca: 95,
      quantidade: "30 unidades",
      estado: "Usado",
      descricao: "Latas de alumínio prensadas para reciclagem.",
    });

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(status, 200);
    assert.equal(data.sucesso, true);
    assert.equal(data.status, "MATERIAL_IDENTIFICADO");
    assert.equal(data.categoria, "Metal"); // Normalizado de Alumínio para Metal
    assert.equal(data.estado, "Usado");
  });

  test("5. Imagem sem material reciclável (MATERIAL_NAO_RECONHECIDO)", async () => {
    helperMockOpenRouter({
      status: "MATERIAL_NAO_RECONHECIDO",
      motivo: "A fotografia retrata uma paisagem natural sem itens recicláveis.",
      confianca: 0,
      material: null,
      categoria: null,
    });

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(status, 200);
    assert.equal(data.sucesso, true);
    assert.equal(data.status, "MATERIAL_NAO_RECONHECIDO");
    assert.equal(data.confianca, null);
    assert.equal(data.material, null);
    assert.ok(data.mensagem.includes("paisagem natural"));
  });

  test("6. Imagem inconclusiva ou de baixa visibilidade (IMAGEM_INCONCLUSIVA)", async () => {
    helperMockOpenRouter({
      status: "IMAGEM_INCONCLUSIVA",
      motivo: "A foto está excessivamente escura e desfocada.",
      confianca: 0,
      material: null,
      categoria: null,
    });

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(status, 200);
    assert.equal(data.sucesso, true);
    assert.equal(data.status, "IMAGEM_INCONCLUSIVA");
    assert.equal(data.confianca, null);
    assert.equal(data.material, null);
  });

  test("7. Resposta com categoria exótica tratada com segurança como 'Outros'", async () => {
    helperMockOpenRouter({
      status: "MATERIAL_IDENTIFICADO",
      material: "Item Incomum Desconhecido",
      categoria: "Material Galáctico",
      confianca: 60,
      quantidade: null,
      estado: null,
      descricao: "Item não catalogado.",
    });

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(status, 200);
    assert.equal(data.sucesso, true);
    assert.equal(data.status, "MATERIAL_IDENTIFICADO");
    assert.equal(data.categoria, "Outros"); // Mapeado com segurança para Outros
  });

  test("8. Resposta JSON corrompida ou inválida da IA é capturada", async () => {
    helperMockOpenRouter("<<<ESTA RESPOSTA NAO E UM JSON VALIDO>>>");

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(status, 502);
    assert.equal(data.sucesso, false);
    assert.ok(data.erro.includes("formato corrompido ou inválido"));
  });

  test("9. Falha de comunicação ou indisponibilidade do OpenRouter (HTTP 503)", async () => {
    helperMockOpenRouter({ error: { message: "The service is temporarily unavailable." } }, 503);

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(status, 503);
    assert.equal(data.sucesso, false);
    assert.ok(data.erro.includes("temporariamente instável"));
  });

  test("10. Rejeição de requisição sem autenticação JWT (HTTP 401)", async () => {
    const { status, data } = await enviarRequisicaoIA(validJpegBuffer, null);

    assert.equal(status, 401);
    assert.ok(data.erro.includes("Token de autenticação não informado"));
  });

  test("11. Validação de segurança de arquivo: rejeita arquivo com conteúdo falso (magic bytes)", async () => {
    const { status, data } = await enviarRequisicaoIA(invalidFileBuffer);

    assert.equal(status, 400);
    assert.equal(data.sucesso, false);
    assert.ok(data.erro.includes("não é uma imagem JPEG, PNG ou WebP válida"));
  });

  test("12. Trata modelo não encontrado ou indisponível no OpenRouter (HTTP 404)", async () => {
    helperMockOpenRouter({ error: { message: "nvidia/nemotron-3.5-super-vl:free is not found" } }, 404);

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(status, 502);
    assert.equal(data.sucesso, false);
    assert.ok(data.erro.includes("não foi encontrado ou não está disponível"));
  });

  test("13. Recupera com sucesso após falha transitória 503 na primeira tentativa (repetição automática)", async () => {
    let chamada = 0;
    currentMockHandler = async () => {
      chamada++;
      if (chamada === 1) {
        return {
          ok: false,
          status: 503,
          text: async () => JSON.stringify({ error: { message: "The model is overloaded. Please try again later." } }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  status: "MATERIAL_IDENTIFICADO",
                  material: "Garrafas PET",
                  categoria: "Plástico",
                  confianca: 92,
                  estado: "Bom",
                  descricao: "Identificado na segunda tentativa após retry automático.",
                }),
              },
            },
          ],
        }),
      };
    };

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(chamada, 2, "Deveria ter feito exatamente 2 tentativas (1 falha + 1 sucesso)");
    assert.equal(status, 200);
    assert.equal(data.sucesso, true);
    assert.equal(data.status, "MATERIAL_IDENTIFICADO");
    assert.equal(data.material, "Garrafas PET");
  });

  test("14. Não repete requisição para erro definitivo de modelo não encontrado (HTTP 404)", async () => {
    let chamada = 0;
    currentMockHandler = async () => {
      chamada++;
      return {
        ok: false,
        status: 404,
        text: async () => JSON.stringify({ error: { message: "Model not found" } }),
      };
    };

    const { status, data } = await enviarRequisicaoIA();

    assert.equal(chamada, 1, "Não deveria repetir para erro definitivo 404");
    assert.equal(status, 502);
  });
});
