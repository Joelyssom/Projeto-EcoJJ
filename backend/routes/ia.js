const express = require("express");
const fs = require("fs");
const router = express.Router();

const autenticarToken = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

const CATEGORIAS = [
  "Papel",
  "Plástico",
  "Vidro",
  "Metal",
  "Eletrônicos",
  "Outros",
];

function removerArquivo(caminho) {
  if (caminho && fs.existsSync(caminho)) {
    try {
      fs.unlinkSync(caminho);
    } catch (error) {
      console.error("Erro ao remover arquivo temporário:", error.message);
    }
  }
}

router.post(
  "/identificar-material",
  autenticarToken,
  (req, res, next) => {
    upload.single("imagem")(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          erro: err.message || "Não foi possível receber a imagem.",
        });
      }
      next();
    });
  },
  async (req, res) => {
    const file = req.file;

    try {
      const apiKey = process.env.GEMINI_API_KEY;

      if (!file) {
        return res.status(400).json({
          erro: "Envie uma foto do material para análise.",
        });
      }

      if (!apiKey || !apiKey.trim()) {
        return res.status(503).json({
          configurado: false,
          erro: "A IA não está configurada no servidor.",
          instrucoes: "Configure GEMINI_API_KEY no arquivo .env da pasta backend.",
        });
      }

      const tiposPermitidos = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/heic",
        "image/heif",
      ];

      if (!tiposPermitidos.includes(file.mimetype)) {
        return res.status(400).json({
          erro: "Formato não suportado. Envie uma imagem JPG, PNG ou WEBP.",
        });
      }

      const buffer = fs.readFileSync(file.path);
      const base64Data = buffer.toString("base64");

      const promptTexto = `
Você é um assistente de reciclagem da plataforma EcoJJ.
Analise a imagem enviada e identifique o material que aparece nela.

Responda somente com um objeto JSON válido, sem Markdown, contendo:
{
  "material": "nome específico do material",
  "categoria": "Papel, Plástico, Vidro, Metal, Eletrônicos ou Outros",
  "confianca": "alta, media ou baixa",
  "percentual": 90,
  "descricao": "descrição curta e uma dica de conservação ou descarte",
  "incerteza": false
}

Regras:
- Use somente uma das categorias permitidas.
- Não invente materiais que não sejam visíveis.
- O percentual deve ser um número entre 0 e 100 e representa uma estimativa de confiança.
- Se a imagem estiver borrada, não mostrar o material ou não permitir identificação razoável, use categoria "Outros", confiança "baixa", percentual abaixo de 50 e incerteza true.
- Diferencie o material visível de suposições sobre sua composição.
- Escreva em português do Brasil.
`;

      const endpoint =
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";

      const aiResponse = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey.trim(),
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: promptTexto },
                {
                  inlineData: {
                    mimeType: file.mimetype,
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
            maxOutputTokens: 500,
          },
        }),
      });

      if (!aiResponse.ok) {
        const errorText = await aiResponse.text();
        console.error("Erro da API Gemini:", aiResponse.status, errorText);

        return res.status(502).json({
          configurado: true,
          erro: "A solicitação ou o modelo de IA não foi aceito. Verifique a configuração da API Gemini.",
        });
      }

      const aiData = await aiResponse.json();

      const rawText =
        aiData.candidates?.[0]?.content?.parts
          ?.map((part) => part.text || "")
          .join("")
          .trim() || "";

      if (!rawText) {
        return res.status(502).json({
          configurado: true,
          erro: "A IA não retornou uma identificação. Tente outra foto.",
        });
      }

      let resultado;

      try {
        resultado = JSON.parse(
          rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
        );
      } catch {
        return res.status(502).json({
          configurado: true,
          erro: "A resposta da IA veio em formato inválido. Tente novamente.",
        });
      }

      if (
        typeof resultado.material !== "string" ||
        !CATEGORIAS.includes(resultado.categoria) ||
        !["alta", "media", "baixa"].includes(resultado.confianca) ||
        typeof resultado.descricao !== "string"
      ) {
        return res.status(502).json({
          configurado: true,
          erro: "A IA retornou dados incompletos. Tente outra foto.",
        });
      }

      const percentual = Number(resultado.percentual);

      resultado.percentual = Number.isFinite(percentual)
        ? Math.max(0, Math.min(100, percentual))
        : 0;

      resultado.incerteza = Boolean(resultado.incerteza);

      return res.json({
        configurado: true,
        resultado,
      });
    } catch (error) {
      console.error("Erro ao identificar material:", error.message);

      return res.status(500).json({
        erro: "Erro interno ao processar a imagem.",
      });
    } finally {
      removerArquivo(file?.path);
    }
  }
);

module.exports = router;