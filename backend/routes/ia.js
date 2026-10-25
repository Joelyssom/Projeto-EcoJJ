const express = require("express");
const fs = require("fs");
const router = express.Router();

const autenticarToken = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

router.post(
  "/identificar-material",
  autenticarToken,
  (req, res, next) => {
    upload.single("imagem")(req, res, (err) => {
      if (err) {
        return res.status(400).json({ erro: err.message });
      }
      next();
    });
  },
  async (req, res) => {
    const file = req.file;

    try {
      const apiKey = process.env.GEMINI_API_KEY;

      if (!apiKey || !apiKey.trim()) {
        // Se arquivo temporário foi enviado sem IA configurada, limpa-o
        if (file && fs.existsSync(file.path)) {
          try { fs.unlinkSync(file.path); } catch {}
        }

        return res.json({
          configurado: false,
          mensagem:
            "O serviço de Inteligência Artificial não está ativo no servidor. Para habilitá-lo, defina GEMINI_API_KEY no arquivo .env do backend.",
          instrucoes:
            "Obtenha uma chave no Google AI Studio (https://aistudio.google.com/) e configure GEMINI_API_KEY no backend."
        });
      }

      if (!file) {
        return res.status(400).json({
          erro: "Por favor, envie uma foto do material para análise da IA."
        });
      }

      // Lê arquivo em Base64
      const buffer = fs.readFileSync(file.path);
      const base64Data = buffer.toString("base64");
      const mimeType = file.mimetype;

      // Limpa o arquivo temporário após carregar o buffer
      try { fs.unlinkSync(file.path); } catch {}

      const promptTexto = `
Você é o assistente especialista em reciclagem e sustentabilidade da plataforma EcoJJ.
Analise a fotografia fornecida e identifique o tipo de material reciclável presente.
Retorne ESTRITAMENTE um objeto JSON sem cercas markdown (\`\`\`json) contendo:
{
  "material": "Nome comum do material (ex.: Garrafas PET, Caixas de Papelão, Sucata de Alumínio, Potes de Vidro)",
  "categoria": "Exatamente uma das seguintes: Papel, Plástico, Vidro, Metal, Eletrônicos, Outros",
  "confianca": "alta|media|baixa",
  "percentual": 92.5,
  "descricao": "Breve descrição do material e dicas de conservação/descarte limpo",
  "incerteza": false
}
Se a imagem não contiver materiais identificáveis ou estiver muito borrada, preencha "incerteza": true e "categoria": "Outros".
`;

      const requestBody = {
        contents: [
          {
            parts: [
              { text: promptTexto },
              {
                inlineData: {
                  mimeType,
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 500
        }
      };

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

      const aiResponse = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody)
      });

      if (!aiResponse.ok) {
        const errorText = await aiResponse.text();
        console.error("Erro na resposta do provedor de IA:", errorText);
        return res.status(502).json({
          configurado: true,
          erro: "Falha na comunicação com o serviço de visão computacional da IA."
        });
      }

      const aiData = await aiResponse.json();
      const rawText =
        aiData.candidates?.[0]?.content?.parts?.[0]?.text || "";

      // Limpa possíveis marcações de markdown
      const cleanedText = rawText
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim();

      let parsed;
      try {
        parsed = JSON.parse(cleanedText);
      } catch {
        parsed = {
          material: "Material Reciclável Diversos",
          categoria: "Outros",
          confianca: "baixa",
          percentual: 50,
          descricao: "Não foi possível estruturar a resposta da IA. Por favor, preencha manualmente.",
          incerteza: true
        };
      }

      return res.json({
        configurado: true,
        resultado: parsed
      });
    } catch (error) {
      if (file && fs.existsSync(file.path)) {
        try { fs.unlinkSync(file.path); } catch {}
      }
      console.error("Erro no processamento da IA:", error);
      return res.status(500).json({
        erro: "Erro interno no processamento de identificação do material."
      });
    }
  }
);

module.exports = router;
