
const express = require("express");
const router = express.Router();

const { pool } = require("../database");
const autenticarToken = require("../middleware/authMiddleware");
const chatRoutes = require("./chat");

// Consulta completa dos dados de um interesse
const SQL_INTERESSE = `
  SELECT
    i.*,
    m.titulo AS material_titulo,
    m.categoria AS material_categoria,
    m.quantidade AS material_quantidade,
    m.forma_coleta AS material_coleta,
    (
      SELECT caminho
      FROM material_imagens
      WHERE material_id = m.id
      ORDER BY principal DESC, id ASC
      LIMIT 1
    ) AS material_imagem,
    m.usuario_id AS anunciante_id,
    u_anunc.nome AS anunciante_nome,
    u_inter.nome AS interessado_nome,
    (
      SELECT c.id
      FROM conversas c
      WHERE c.material_id = m.id
        AND c.anunciante_id = m.usuario_id
        AND c.interessado_id = i.interessado_id
      ORDER BY c.id ASC
      LIMIT 1
    ) AS conversa_id
  FROM interesses i
  JOIN materiais m ON i.material_id = m.id
  JOIN usuarios u_anunc ON m.usuario_id = u_anunc.id
  JOIN usuarios u_inter ON i.interessado_id = u_inter.id
`;

// Mantém o formato esperado pelo frontend
function formatarInteresse(item) {
  return {
    id: item.id,
    material_id: item.material_id,
    material: `${item.material_titulo} — ${item.material_quantidade}`,
    material_titulo: item.material_titulo,
    categoria: item.material_categoria,
    quantidade: item.material_quantidade,
    imagem: item.material_imagem || null,
    interessado_id: item.interessado_id,
    interessado_nome: item.interessado_nome,
    anunciante_id: item.anunciante_id,
    anunciante_nome: item.anunciante_nome,
    solicitante: item.interessado_nome,
    proposta_coleta: item.proposta_coleta,
    coleta: item.proposta_coleta || item.material_coleta || "A combinar",
    status: item.status,
    conversa_id: item.conversa_id || null,
    criadoEm: item.criadoEm,
    atualizadoEm: item.atualizadoEm
  };
}

// 1. Enviar interesse em um material
router.post("/", autenticarToken, async (req, res) => {
  const { material_id, proposta_coleta } = req.body;

  const materialId = Number(material_id);
  const usuarioId = Number(req.usuario.id);

  if (!Number.isInteger(materialId) || materialId <= 0) {
    return res.status(400).json({
      erro: "ID do material inválido."
    });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Bloqueia o material durante a operação
    const [materiais] = await connection.execute(
      "SELECT * FROM materiais WHERE id = ? FOR UPDATE",
      [materialId]
    );

    const material = materiais[0];

    if (!material) {
      await connection.rollback();
      return res.status(404).json({
        erro: "Material não encontrado."
      });
    }

    if (Number(material.usuario_id) === usuarioId) {
      await connection.rollback();
      return res.status(400).json({
        erro: "Você não pode manifestar interesse no seu próprio material."
      });
    }

    const statusBloqueio = await chatRoutes.obterStatusBloqueio(
      connection,
      usuarioId,
      material.usuario_id
    );
    if (statusBloqueio.bloqueado) {
      await connection.rollback();
      return res.status(403).json({
        erro: statusBloqueio.eu_bloqueei
          ? "Você bloqueou este usuário. Desbloqueie para manifestar interesse."
          : "Não é possível manifestar interesse neste material."
      });
    }

    if (!["disponivel", "reservado"].includes(material.status)) {
      await connection.rollback();
      return res.status(400).json({
        erro: "Este material não está mais disponível para negociação."
      });
    }

    const [existentes] = await connection.execute(
      `SELECT id
       FROM interesses
       WHERE material_id = ?
         AND interessado_id = ?
         AND status IN ('aguardando', 'aceito')
       LIMIT 1`,
      [materialId, usuarioId]
    );

    if (existentes.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        erro: "Você já possui uma manifestação de interesse em andamento para este material."
      });
    }

    const propostaFinal =
      (typeof proposta_coleta === "string" && proposta_coleta.trim()) ||
      material.forma_coleta ||
      "A combinar";

    // Cria o interesse
    const [resultado] = await connection.execute(
      `INSERT INTO interesses
       (material_id, interessado_id, proposta_coleta, status)
       VALUES (?, ?, ?, 'aguardando')`,
      [materialId, usuarioId, propostaFinal]
    );

    const novoInteresseId = resultado.insertId;

    // Procura conversa já existente
    const [conversas] = await connection.execute(
      `SELECT id
       FROM conversas
       WHERE material_id = ?
         AND anunciante_id = ?
         AND interessado_id = ?
       ORDER BY id ASC
       LIMIT 1`,
      [materialId, material.usuario_id, usuarioId]
    );

    // Cria conversa e mensagem automática se necessário
    if (conversas.length === 0) {
      const [resultadoConversa] = await connection.execute(
        `INSERT INTO conversas
         (material_id, anunciante_id, interessado_id)
         VALUES (?, ?, ?)`,
        [materialId, material.usuario_id, usuarioId]
      );

      const mensagem =
        `Olá! Demonstrei interesse no seu material "${material.titulo}". ` +
        `Forma de coleta proposta: ${propostaFinal}.`;

      await connection.execute(
        `INSERT INTO mensagens
         (conversa_id, remetente_id, texto)
         VALUES (?, ?, ?)`,
        [resultadoConversa.insertId, usuarioId, mensagem]
      );
    }

    await connection.commit();

    const [interesses] = await pool.execute(
      `${SQL_INTERESSE} WHERE i.id = ?`,
      [novoInteresseId]
    );

    return res.status(201).json({
      mensagem: "Interesse enviado com sucesso.",
      interesse: formatarInteresse(interesses[0])
    });
  } catch (error) {
    await connection.rollback();
    console.error("Erro ao enviar interesse:", error);

    return res.status(500).json({
      erro: "Erro ao registrar interesse."
    });
  } finally {
    connection.release();
  }
});

// 2. Consultar interesses recebidos
router.get("/recebidos", autenticarToken, async (req, res) => {
  try {
    const [lista] = await pool.execute(
      `${SQL_INTERESSE}
       WHERE m.usuario_id = ?
       ORDER BY i.criadoEm DESC, i.id DESC`,
      [req.usuario.id]
    );

    return res.json(lista.map(formatarInteresse));
  } catch (error) {
    console.error("Erro ao listar interesses recebidos:", error);

    return res.status(500).json({
      erro: "Erro ao consultar interesses."
    });
  }
});

// 3. Consultar interesses enviados
router.get("/enviados", autenticarToken, async (req, res) => {
  try {
    const [lista] = await pool.execute(
      `${SQL_INTERESSE}
       WHERE i.interessado_id = ?
       ORDER BY i.criadoEm DESC, i.id DESC`,
      [req.usuario.id]
    );

    return res.json(lista.map(formatarInteresse));
  } catch (error) {
    console.error("Erro ao listar interesses enviados:", error);

    return res.status(500).json({
      erro: "Erro ao consultar interesses."
    });
  }
});

// 3.5 Verificar se o usuário autenticado já demonstrou interesse ativo no material
router.get("/verificar/:materialId", autenticarToken, async (req, res) => {
  try {
    const materialId = Number(req.params.materialId);
    const usuarioId = Number(req.usuario.id);

    if (!Number.isInteger(materialId) || materialId <= 0) {
      return res.status(400).json({
        erro: "ID do material inválido."
      });
    }

    const [registros] = await pool.execute(
      `SELECT id, material_id, status, proposta_coleta, criadoEm
       FROM interesses
       WHERE material_id = ?
         AND interessado_id = ?
         AND status IN ('aguardando', 'aceito')
       ORDER BY id DESC
       LIMIT 1`,
      [materialId, usuarioId]
    );

    const interesse = registros[0] || null;

    return res.json({
      jaDemonstrouInteresse: Boolean(interesse),
      interesse
    });
  } catch (error) {
    console.error("Erro ao verificar interesse no material:", error);

    return res.status(500).json({
      erro: "Erro ao verificar interesse."
    });
  }
});

// 4. Aceitar, recusar, cancelar ou concluir interesse
router.patch("/:id/status", autenticarToken, async (req, res) => {
  const interesseId = Number(req.params.id);
  const usuarioId = Number(req.usuario.id);
  const novoStatus =
    typeof req.body.status === "string"
      ? req.body.status.toLowerCase().trim()
      : "";

  const statusValidos = [
    "aceito",
    "recusado",
    "cancelado",
    "concluido"
  ];

  if (!Number.isInteger(interesseId) || interesseId <= 0) {
    return res.status(400).json({
      erro: "ID do interesse inválido."
    });
  }

  if (!statusValidos.includes(novoStatus)) {
    return res.status(400).json({
      erro: "Status inválido. Escolha entre: aceito, recusado, cancelado ou concluido."
    });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Localiza o material associado
    const [dados] = await connection.execute(
      `SELECT i.material_id
       FROM interesses i
       WHERE i.id = ?`,
      [interesseId]
    );

    if (dados.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        erro: "Registro de interesse não encontrado."
      });
    }

    // Bloqueia o material para evitar alterações simultâneas
    const [materiais] = await connection.execute(
      `SELECT id, usuario_id, titulo, status
       FROM materiais
       WHERE id = ?
       FOR UPDATE`,
      [dados[0].material_id]
    );

    if (materiais.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        erro: "Material não encontrado."
      });
    }

    const material = materiais[0];

    const [interesses] = await connection.execute(
      `SELECT *
       FROM interesses
       WHERE id = ?
       FOR UPDATE`,
      [interesseId]
    );

    const interesse = interesses[0];

    const isAnunciante =
      Number(material.usuario_id) === usuarioId;

    const isInteressado =
      Number(interesse.interessado_id) === usuarioId;

    if (!isAnunciante && !isInteressado) {
      await connection.rollback();
      return res.status(403).json({
        erro: "Acesso negado a este interesse."
      });
    }

    if (
      ["aceito", "recusado"].includes(novoStatus) &&
      !isAnunciante
    ) {
      await connection.rollback();
      return res.status(403).json({
        erro: "Apenas o proprietário do material pode aceitar ou recusar o interesse."
      });
    }

    if (novoStatus === "concluido" && !isAnunciante) {
      await connection.rollback();
      return res.status(403).json({
        erro: "Apenas o proprietário pode concluir a negociação."
      });
    }

    if (interesse.status === novoStatus) {
      await connection.rollback();
      return res.status(409).json({
        erro: "Este interesse já possui esse status."
      });
    }

    // Impede alterações em negociações encerradas
    if (
      ["recusado", "cancelado", "concluido"].includes(
        interesse.status
      )
    ) {
      await connection.rollback();
      return res.status(409).json({
        erro: "Este interesse já foi encerrado."
      });
    }

    if (
      novoStatus === "aceito" &&
      interesse.status !== "aguardando"
    ) {
      await connection.rollback();
      return res.status(400).json({
        erro: "Somente interesses aguardando podem ser aceitos."
      });
    }

    if (
      novoStatus === "recusado" &&
      interesse.status !== "aguardando"
    ) {
      await connection.rollback();
      return res.status(400).json({
        erro: "Somente interesses aguardando podem ser recusados."
      });
    }

    if (
      novoStatus === "concluido" &&
      interesse.status !== "aceito"
    ) {
      await connection.rollback();
      return res.status(400).json({
        erro: "É necessário aceitar o interesse antes de concluir."
      });
    }

    if (
      novoStatus === "aceito" &&
      material.status !== "disponivel"
    ) {
      await connection.rollback();
      return res.status(409).json({
        erro: "Este material não está disponível para reserva."
      });
    }

    if (
      novoStatus === "concluido" &&
      material.status !== "reservado"
    ) {
      await connection.rollback();
      return res.status(409).json({
        erro: "Este material não está reservado."
      });
    }

    // Atualiza o interesse
    await connection.execute(
      `UPDATE interesses
       SET status = ?, atualizadoEm = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [novoStatus, interesseId]
    );

    if (novoStatus === "aceito") {
      await connection.execute(
        `UPDATE materiais
         SET status = 'reservado',
             atualizadoEm = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [interesse.material_id]
      );
    }

    if (
      novoStatus === "recusado" ||
      novoStatus === "cancelado"
    ) {
      // Só libera o material se não existir outro aceite
      const [outrosAceitos] = await connection.execute(
        `SELECT id
         FROM interesses
         WHERE material_id = ?
           AND status = 'aceito'
           AND id <> ?
         LIMIT 1`,
        [interesse.material_id, interesseId]
      );

      if (
        outrosAceitos.length === 0 &&
        material.status === "reservado"
      ) {
        await connection.execute(
          `UPDATE materiais
           SET status = 'disponivel',
               atualizadoEm = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [interesse.material_id]
        );
      }
    }

    if (novoStatus === "concluido") {
      await connection.execute(
        `UPDATE materiais
         SET status = 'concluido',
             atualizadoEm = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [interesse.material_id]
      );

      await connection.execute(
        `INSERT INTO historico
         (material_id, titulo_material, doador_id, receptor_id, status)
         VALUES (?, ?, ?, ?, 'concluido')`,
        [
          interesse.material_id,
          material.titulo,
          material.usuario_id,
          interesse.interessado_id
        ]
      );
    }

    // Remove a conversa correspondente caso o status mude para recusado, cancelado ou concluido
    if (["recusado", "cancelado", "concluido"].includes(novoStatus)) {
      await connection.execute(
        `DELETE FROM conversas 
         WHERE material_id = ? AND interessado_id = ?`,
        [interesse.material_id, interesse.interessado_id]
      );
    }

    await connection.commit();

    return res.json({
      mensagem: `Status atualizado para '${novoStatus}'.`,
      id: interesseId,
      status: novoStatus
    });
  } catch (error) {
    await connection.rollback();
    console.error("Erro ao atualizar status do interesse:", error);

    return res.status(500).json({
      erro: "Erro ao atualizar status."
    });
  } finally {
    connection.release();
  }
});

module.exports = router;
