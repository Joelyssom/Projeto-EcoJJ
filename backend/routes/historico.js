const express = require("express");
const router = express.Router();

const db = require("../database");
const autenticarToken = require("../middleware/authMiddleware");

// 1. Listar histórico real de transações e coletas concluídas
router.get("/", autenticarToken, (req, res) => {
  try {
    const usuarioId = req.usuario.id;

    const sql = `
      SELECT
        h.*,
        u_doador.nome AS doador_nome,
        u_receptor.nome AS receptor_nome,
        (SELECT caminho FROM material_imagens WHERE material_id = h.material_id ORDER BY principal DESC LIMIT 1) AS material_imagem
      FROM historico h
      JOIN usuarios u_doador ON h.doador_id = u_doador.id
      JOIN usuarios u_receptor ON h.receptor_id = u_receptor.id
      WHERE h.doador_id = ? OR h.receptor_id = ?
      ORDER BY h.dataConclusao DESC
    `;

    const itens = db.prepare(sql).all(usuarioId, usuarioId);

    return res.json(
      itens.map((item) => ({
        id: item.id,
        material_id: item.material_id,
        material: item.titulo_material,
        imagem: item.material_imagem || null,
        doador: item.doador_nome,
        receptor: item.receptor_nome,
        papel: item.doador_id === usuarioId ? "doador" : "receptor",
        status: item.status,
        dataConclusao: item.dataConclusao,
        avaliacao: item.avaliacao,
        comentario: item.comentario
      }))
    );
  } catch (error) {
    console.error("Erro ao consultar histórico:", error);
    return res.status(500).json({ erro: "Erro ao consultar histórico." });
  }
});

// 2. Registrar avaliação sobre a negociação/coleta
router.post("/:id/avaliar", autenticarToken, (req, res) => {
  try {
    const { id } = req.params;
    const { avaliacao, comentario } = req.body;

    const nota = parseInt(avaliacao, 10);
    if (isNaN(nota) || nota < 1 || nota > 5) {
      return res.status(400).json({
        erro: "Avaliação inválida. Deve ser uma nota entre 1 e 5."
      });
    }

    const item = db.prepare("SELECT * FROM historico WHERE id = ?").get(id);
    if (!item) {
      return res.status(404).json({ erro: "Registro de histórico não encontrado." });
    }

    if (item.doador_id !== req.usuario.id && item.receptor_id !== req.usuario.id) {
      return res.status(403).json({
        erro: "Acesso negado. Você só pode avaliar negociações das quais participou."
      });
    }

    db.prepare(`
      UPDATE historico
      SET avaliacao = ?, comentario = ?
      WHERE id = ?
    `).run(nota, comentario ? comentario.trim() : null, id);

    return res.json({ mensagem: "Avaliação registrada com sucesso." });
  } catch (error) {
    console.error("Erro ao registrar avaliação:", error);
    return res.status(500).json({ erro: "Erro ao registrar avaliação." });
  }
});

module.exports = router;
