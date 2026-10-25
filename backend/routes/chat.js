const express = require("express");
const router = express.Router();

const db = require("../database");
const autenticarToken = require("../middleware/authMiddleware");

// 1. Listar todas as conversas do usuário autenticado
router.get("/conversas", autenticarToken, (req, res) => {
  try {
    const usuarioId = req.usuario.id;

    const sql = `
      SELECT
        c.id,
        c.material_id,
        c.criadoEm,
        m.titulo AS material_titulo,
        m.quantidade AS material_quantidade,
        (SELECT caminho FROM material_imagens WHERE material_id = m.id ORDER BY principal DESC LIMIT 1) AS material_imagem,
        CASE
          WHEN c.anunciante_id = ? THEN u_inter.id
          ELSE u_anunc.id
        END AS outro_usuario_id,
        CASE
          WHEN c.anunciante_id = ? THEN u_inter.nome
          ELSE u_anunc.nome
        END AS outro_usuario_nome,
        CASE
          WHEN c.anunciante_id = ? THEN u_inter.tipo
          ELSE u_anunc.tipo
        END AS outro_usuario_tipo,
        (
          SELECT texto FROM mensagens
          WHERE conversa_id = c.id
          ORDER BY criadoEm DESC LIMIT 1
        ) AS ultima_mensagem,
        (
          SELECT criadoEm FROM mensagens
          WHERE conversa_id = c.id
          ORDER BY criadoEm DESC LIMIT 1
        ) AS ultima_mensagem_data,
        (
          SELECT COUNT(*) FROM mensagens
          WHERE conversa_id = c.id AND remetente_id != ? AND lida = 0
        ) AS nao_lidas
      FROM conversas c
      LEFT JOIN materiais m ON c.material_id = m.id
      JOIN usuarios u_anunc ON c.anunciante_id = u_anunc.id
      JOIN usuarios u_inter ON c.interessado_id = u_inter.id
      WHERE c.anunciante_id = ? OR c.interessado_id = ?
      ORDER BY COALESCE(ultima_mensagem_data, c.criadoEm) DESC
    `;

    const conversas = db.prepare(sql).all(
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId
    );

    return res.json(
      conversas.map((c) => ({
        id: c.id,
        material_id: c.material_id,
        material: c.material_titulo || "Material",
        material_quantidade: c.material_quantidade,
        imagem: c.material_imagem || null,
        outro_usuario: {
          id: c.outro_usuario_id,
          nome: c.outro_usuario_nome,
          tipo: c.outro_usuario_tipo
        },
        ultima_mensagem: c.ultima_mensagem || "Conversa iniciada",
        ultima_data: c.ultima_mensagem_data || c.criadoEm,
        nao_lidas: c.nao_lidas
      }))
    );
  } catch (error) {
    console.error("Erro ao listar conversas:", error);
    return res.status(500).json({ erro: "Erro ao consultar conversas." });
  }
});

// 2. Iniciar ou recuperar conversa para um material
router.post("/iniciar", autenticarToken, (req, res) => {
  try {
    const { material_id } = req.body;

    if (!material_id) {
      return res.status(400).json({ erro: "ID do material não informado." });
    }

    const material = db
      .prepare("SELECT * FROM materiais WHERE id = ?")
      .get(material_id);

    if (!material) {
      return res.status(404).json({ erro: "Material não encontrado." });
    }

    if (material.usuario_id === req.usuario.id) {
      return res.status(400).json({
        erro: "Você não pode abrir conversa sobre seu próprio anúncio."
      });
    }

    let conversa = db
      .prepare(`
        SELECT id FROM conversas
        WHERE material_id = ? AND anunciante_id = ? AND interessado_id = ?
      `)
      .get(material_id, material.usuario_id, req.usuario.id);

    if (!conversa) {
      const resultado = db
        .prepare(`
          INSERT INTO conversas (material_id, anunciante_id, interessado_id)
          VALUES (?, ?, ?)
        `)
        .run(material_id, material.usuario_id, req.usuario.id);

      conversa = { id: Number(resultado.lastInsertRowid) };
    }

    return res.json({ id: conversa.id });
  } catch (error) {
    console.error("Erro ao iniciar conversa:", error);
    return res.status(500).json({ erro: "Erro ao iniciar conversa." });
  }
});

// 3. Listar mensagens de uma conversa
router.get("/conversas/:id/mensagens", autenticarToken, (req, res) => {
  try {
    const { id } = req.params;

    const conversa = db
      .prepare("SELECT * FROM conversas WHERE id = ?")
      .get(id);

    if (!conversa) {
      return res.status(404).json({ erro: "Conversa não encontrada." });
    }

    if (
      conversa.anunciante_id !== req.usuario.id &&
      conversa.interessado_id !== req.usuario.id
    ) {
      return res.status(403).json({
        erro: "Acesso negado. Você não participa desta conversa."
      });
    }

    // Marca mensagens como lidas
    db.prepare(`
      UPDATE mensagens
      SET lida = 1
      WHERE conversa_id = ? AND remetente_id != ? AND lida = 0
    `).run(id, req.usuario.id);

    const mensagens = db
      .prepare(`
        SELECT m.*, u.nome AS remetente_nome
        FROM mensagens m
        JOIN usuarios u ON m.remetente_id = u.id
        WHERE m.conversa_id = ?
        ORDER BY m.criadoEm ASC
      `)
      .all(id);

    return res.json(
      mensagens.map((msg) => ({
        id: msg.id,
        conversa_id: msg.conversa_id,
        remetente_id: msg.remetente_id,
        remetente_nome: msg.remetente_nome,
        texto: msg.texto,
        lida: Boolean(msg.lida),
        criadoEm: msg.criadoEm,
        mine: msg.remetente_id === req.usuario.id,
        autor: msg.remetente_id === req.usuario.id ? "eu" : "outro"
      }))
    );
  } catch (error) {
    console.error("Erro ao carregar mensagens:", error);
    return res.status(500).json({ erro: "Erro ao carregar mensagens." });
  }
});

// 4. Enviar mensagem em uma conversa
router.post("/conversas/:id/mensagens", autenticarToken, (req, res) => {
  try {
    const { id } = req.params;
    const { texto } = req.body;

    if (!texto || typeof texto !== "string" || !texto.trim()) {
      return res.status(400).json({ erro: "A mensagem não pode ser vazia." });
    }

    if (texto.trim().length > 2000) {
      return res.status(400).json({
        erro: "A mensagem excede o limite permitido de 2000 caracteres."
      });
    }

    const conversa = db
      .prepare("SELECT * FROM conversas WHERE id = ?")
      .get(id);

    if (!conversa) {
      return res.status(404).json({ erro: "Conversa não encontrada." });
    }

    if (
      conversa.anunciante_id !== req.usuario.id &&
      conversa.interessado_id !== req.usuario.id
    ) {
      return res.status(403).json({
        erro: "Acesso negado. Você não participa desta conversa."
      });
    }

    const resultado = db
      .prepare(`
        INSERT INTO mensagens (conversa_id, remetente_id, texto)
        VALUES (?, ?, ?)
      `)
      .run(id, req.usuario.id, texto.trim());

    const novaMensagem = db
      .prepare(`
        SELECT m.*, u.nome AS remetente_nome
        FROM mensagens m
        JOIN usuarios u ON m.remetente_id = u.id
        WHERE m.id = ?
      `)
      .get(resultado.lastInsertRowid);

    return res.status(201).json({
      id: novaMensagem.id,
      conversa_id: novaMensagem.conversa_id,
      remetente_id: novaMensagem.remetente_id,
      remetente_nome: novaMensagem.remetente_nome,
      texto: novaMensagem.texto,
      criadoEm: novaMensagem.criadoEm,
      mine: true,
      autor: "eu"
    });
  } catch (error) {
    console.error("Erro ao enviar mensagem:", error);
    return res.status(500).json({ erro: "Erro ao enviar mensagem." });
  }
});

module.exports = router;
