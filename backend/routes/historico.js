
const express = require("express");
const router = express.Router();

const { pool } = require("../database");
const autenticarToken = require("../middleware/authMiddleware");

// 1. Listar histórico de transações e coletas concluídas
router.get("/", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);

    const sql = `
      SELECT
        h.*,
        u_doador.nome AS doador_nome,
        u_receptor.nome AS receptor_nome,
        (
          SELECT caminho
          FROM material_imagens
          WHERE material_id = h.material_id
          ORDER BY principal DESC, id ASC
          LIMIT 1
        ) AS material_imagem
      FROM historico h
      JOIN usuarios u_doador ON h.doador_id = u_doador.id
      JOIN usuarios u_receptor ON h.receptor_id = u_receptor.id
      WHERE h.doador_id = ? OR h.receptor_id = ?
      ORDER BY h.dataConclusao DESC, h.id DESC
    `;

    const [itens] = await pool.execute(sql, [
      usuarioId,
      usuarioId
    ]);

    return res.json(
      itens.map((item) => ({
        id: item.id,
        material_id: item.material_id,
        material: item.titulo_material,
        imagem: item.material_imagem || null,
        doador_id: item.doador_id,
        doador: item.doador_nome,
        receptor_id: item.receptor_id,
        receptor: item.receptor_nome,
        papel:
          Number(item.doador_id) === usuarioId
            ? "doador"
            : "receptor",
        status: item.status,
        dataConclusao: item.dataConclusao,
        avaliacao: item.avaliacao,
        comentario: item.comentario
      }))
    );
  } catch (error) {
    console.error("Erro ao consultar histórico:", error);

    return res.status(500).json({
      erro: "Erro ao consultar histórico."
    });
  }
});

// 2. Registrar ou atualizar avaliação de uma negociação
router.post("/:id/avaliar", autenticarToken, async (req, res) => {
  try {
    const historicoId = Number(req.params.id);
    const usuarioId = Number(req.usuario.id);
    const { avaliacao, comentario } = req.body;

    if (!Number.isInteger(historicoId) || historicoId <= 0) {
      return res.status(400).json({
        erro: "ID do histórico inválido."
      });
    }

    const nota = Number(avaliacao);

    if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
      return res.status(400).json({
        erro: "Avaliação inválida. Deve ser uma nota entre 1 e 5."
      });
    }

    if (
      comentario !== undefined &&
      comentario !== null &&
      typeof comentario !== "string"
    ) {
      return res.status(400).json({
        erro: "O comentário deve ser um texto."
      });
    }

    const [itens] = await pool.execute(
      "SELECT * FROM historico WHERE id = ?",
      [historicoId]
    );

    if (itens.length === 0) {
      return res.status(404).json({
        erro: "Registro de histórico não encontrado."
      });
    }

    const item = itens[0];

    if (
      Number(item.doador_id) !== usuarioId &&
      Number(item.receptor_id) !== usuarioId
    ) {
      return res.status(403).json({
        erro: "Acesso negado. Você só pode avaliar negociações das quais participou."
      });
    }

    const comentarioFinal =
      typeof comentario === "string" && comentario.trim()
        ? comentario.trim()
        : null;

    await pool.execute(
      `UPDATE historico
       SET avaliacao = ?, comentario = ?
       WHERE id = ?`,
      [nota, comentarioFinal, historicoId]
    );

    return res.json({
      mensagem: "Avaliação registrada com sucesso."
    });
  } catch (error) {
    console.error("Erro ao registrar avaliação:", error);

    return res.status(500).json({
      erro: "Erro ao registrar avaliação."
    });
  }
});

module.exports = router;
