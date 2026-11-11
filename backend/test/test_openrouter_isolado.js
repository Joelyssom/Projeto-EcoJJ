const fs = require("fs");
const path = require("path");

// Carrega variáveis de ambiente do backend/.env sem alterar o arquivo
const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  const dotenv = require("dotenv");
  dotenv.config({ path: envPath });
}

/**
 * Sanitiza textos para exibição segura em logs, garantindo que credenciais não sejam impressas.
 */
function sanitizar(texto, chave) {
  if (!texto || typeof texto !== "string") return "";
  if (chave && chave.length > 5) {
    return texto.split(chave).join("[CHAVE_OCULTA]");
  }
  return texto;
}

/**
 * Executa uma chamada de texto à API do OpenRouter.
 */
async function testarTexto(apiKey, model) {
  console.log(`\n=================================================================`);
  console.log(`ETAPA 1: Teste de Conectividade de TEXTO`);
  console.log(`Modelo: ${model}`);
  console.log(`=================================================================`);
  const endpoint = "https://openrouter.ai/api/v1/chat/completions";
  const inicio = Date.now();

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "HTTP-Referer": "http://localhost:3001",
        "X-Title": "EcoJJ Sustentabilidade",
      },
      body: JSON.stringify({
        model: model,
        messages: [
          {
            role: "user",
            content: "Você é o assistente inteligente do EcoJJ. Responda em uma única frase curta confirmando sua prontidão para identificação de materiais recicláveis.",
          },
        ],
        // Nemotron 3.5 Super VL utiliza tokens de raciocínio (reasoning), requer margem de tokens
        max_tokens: 500,
        temperature: 0.1,
      }),
    });

    const tempoMs = Date.now() - inicio;
    const rawText = await response.text();

    console.log(`HTTP Status: ${response.status} ${response.statusText} (${tempoMs}ms)`);

    if (!response.ok) {
      console.error("❌ Retorno de erro da API na requisição de texto:");
      console.error(sanitizar(rawText, apiKey));
      return { sucesso: false, status: response.status, rawText };
    }

    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      console.error("❌ Resposta da API não é um JSON válido:", rawText);
      return { sucesso: false, status: response.status, rawText };
    }

    const choice = data.choices?.[0];
    const respostaTexto = choice?.message?.content?.trim();
    const tokens = data.usage;

    console.log("✔ Resposta de texto recebida do modelo:");
    console.log(`"${respostaTexto}"`);
    if (tokens) {
      const reasoningTokens = tokens.completion_tokens_details?.reasoning_tokens || 0;
      console.log(`Tokens utilizados: prompt=${tokens.prompt_tokens}, resposta=${tokens.completion_tokens} (inclui ${reasoningTokens} de raciocínio interno), total=${tokens.total_tokens}`);
    }

    return { sucesso: Boolean(respostaTexto), status: response.status, respostaTexto, data };
  } catch (error) {
    console.error("❌ Erro na requisição de texto:", error.message);
    return { sucesso: false, erro: error.message };
  }
}

/**
 * Executa uma chamada de visão multimodal (imagem local em Base64) à API do OpenRouter.
 */
async function testarImagem(apiKey, model, caminhoImagem) {
  console.log(`\n=================================================================`);
  console.log(`ETAPA 2: Teste de Análise de IMAGEM (Visão Multimodal)`);
  console.log(`Modelo: ${model}`);
  console.log(`Arquivo de imagem local: ${path.basename(caminhoImagem)}`);
  console.log(`=================================================================`);

  if (!fs.existsSync(caminhoImagem)) {
    console.error("❌ Arquivo de imagem não encontrado:", caminhoImagem);
    return { sucesso: false, erro: "Imagem não encontrada" };
  }

  const stats = fs.statSync(caminhoImagem);
  console.log(`Tamanho do arquivo: ${(stats.size / 1024).toFixed(2)} KB`);

  const ext = path.extname(caminhoImagem).toLowerCase();
  const mimeType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  const buffer = fs.readFileSync(caminhoImagem);
  const base64Data = buffer.toString("base64");
  const dataUri = `data:${mimeType};base64,${base64Data}`;

  const endpoint = "https://openrouter.ai/api/v1/chat/completions";
  const inicio = Date.now();

  try {
    const promptVisual = `Você é o assistente inteligente de triagem e reciclagem do projeto EcoJJ (João Pessoa - PB).
Analise com atenção a fotografia fornecida e identifique o material reciclável presente nela.

Responda estritamente no seguinte formato estruturado:
- Material Identificado: [nome específico do material visível]
- Categoria: [escolha exatamente uma entre: Papel, Plástico, Vidro, Metal, Eletrônicos ou Outros]
- Estado de Conservação: [Bom, Regular ou Usado]
- Descrição: [1 ou 2 frases curtas com características visíveis e dica ecológica de conservação ou descarte]`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "HTTP-Referer": "http://localhost:3001",
        "X-Title": "EcoJJ Sustentabilidade",
      },
      body: JSON.stringify({
        model: model,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: promptVisual,
              },
              {
                type: "image_url",
                image_url: {
                  url: dataUri,
                },
              },
            ],
          },
        ],
        // Nemotron 3.5 Super VL realiza reasoning extenso antes de emitir o texto final
        max_tokens: 900,
        temperature: 0.1,
      }),
    });

    const tempoMs = Date.now() - inicio;
    const rawText = await response.text();

    console.log(`HTTP Status: ${response.status} ${response.statusText} (${tempoMs}ms)`);

    if (!response.ok) {
      console.error("❌ Retorno de erro na análise visual:");
      console.error(sanitizar(rawText, apiKey));
      return { sucesso: false, status: response.status, rawText };
    }

    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      console.error("❌ Resposta da API não é um JSON válido:", rawText);
      return { sucesso: false, status: response.status, rawText };
    }

    const choice = data.choices?.[0];
    const analiseTexto = choice?.message?.content?.trim();
    const tokens = data.usage;

    console.log("✔ Conteúdo retornado pela análise de imagem:");
    console.log("-----------------------------------------------------------------");
    console.log(analiseTexto);
    console.log("-----------------------------------------------------------------");

    if (tokens) {
      const reasoningTokens = tokens.completion_tokens_details?.reasoning_tokens || 0;
      console.log(`Tokens utilizados: prompt=${tokens.prompt_tokens}, resposta=${tokens.completion_tokens} (inclui ${reasoningTokens} de raciocínio interno), total=${tokens.total_tokens}`);
    }

    // Avaliação da qualidade e completude da resposta
    const contemMaterial = /Material Identificado/i.test(analiseTexto);
    const contemCategoria = /Categoria/i.test(analiseTexto);
    const contemEstado = /Estado/i.test(analiseTexto);
    const contemDescricao = /Descri/i.test(analiseTexto);

    const qualidadeVisual = contemMaterial && contemCategoria && contemEstado && contemDescricao;

    return {
      sucesso: Boolean(analiseTexto),
      status: response.status,
      analiseTexto,
      qualidadeVisual,
      data,
    };
  } catch (error) {
    console.error("❌ Erro na requisição visual:", error.message);
    return { sucesso: false, erro: error.message };
  }
}

async function main() {
  console.log("=================================================================");
  console.log("TESTE ISOLADO: NVIDIA NEMOTRON 3.5 SUPER VL (GRATUITO) NO ECOJJ");
  console.log("=================================================================");

  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  // Alvo definido para nvidia/nemotron-3.5-super-vl:free conforme solicitado, sem alterar o .env
  const targetModel = "nvidia/nemotron-3.5-super-vl:free";

  if (!apiKey) {
    console.error("❌ OPENROUTER_API_KEY não encontrada no arquivo backend/.env.");
    process.exit(1);
  }

  console.log(`✔ Chave OPENROUTER_API_KEY carregada do .env (${apiKey.length} caracteres, valor seguro ocultado).`);
  console.log(`✔ Modelo de teste: ${targetModel}`);
  console.log(`✔ Arquivo .env preservado intacto (sem alterações permanentes).`);

  // Imagem real de material reciclável presente em backend/uploads
  const uploadsDir = path.join(__dirname, "..", "uploads");
  const candidatos = [
    path.join(uploadsDir, "1793646038376-679819206.jpg"), // Caixas de Papelão
    path.join(uploadsDir, "1793153776119-807808713.png"), // Garrafa de vidro
    path.join(uploadsDir, "1793201767075-983273584.jpg"), // Sacolas plásticas
  ];

  const imagemTeste = candidatos.find((c) => fs.existsSync(c));

  if (!imagemTeste) {
    console.error("❌ Nenhuma imagem de teste encontrada em backend/uploads.");
    process.exit(1);
  }

  // 1. Teste de Texto
  const resTexto = await testarTexto(apiKey, targetModel);

  // 2. Teste de Imagem com fotografia real
  let resImagem = null;
  if (resTexto.sucesso) {
    resImagem = await testarImagem(apiKey, targetModel, imagemTeste);
  } else {
    console.log("⚠️ Pulando teste de imagem devido à falha no teste de texto.");
  }

  console.log("\n=================================================================");
  console.log("RELATÓRIO DE RESULTADOS DO MODELO " + targetModel);
  console.log("=================================================================");
  console.log(`1. Status do Teste de Texto: ${resTexto.sucesso ? `✔ APROVADO (HTTP ${resTexto.status})` : `❌ REPROVADO (HTTP ${resTexto.status || "Erro"})`}`);
  if (resImagem) {
    console.log(`2. Status do Teste de Imagem: ${resImagem.sucesso ? `✔ APROVADO (HTTP ${resImagem.status})` : `❌ REPROVADO (HTTP ${resImagem.status || "Erro"})`}`);
    console.log(`3. Identificação Completa (Material, Categoria, Estado, Descrição): ${resImagem.qualidadeVisual ? "✔ APROVADA" : "❌ REPROVADA"}`);
  }
}

main();
