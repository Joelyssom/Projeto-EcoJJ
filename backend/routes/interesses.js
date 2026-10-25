const express = require("express");
const router = express.Router();

const db = require("../database");
const autenticarToken = require("../middleware/authMiddleware");

// Helper para formatar interesse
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
router.post("/", autenticarToken, (req, res) => {
  try {
    const { material_id, proposta_coleta } = req.body;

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
        erro: "Você não pode manifestar interesse no seu próprio material."
      });
    }

    if (material.status !== "disponivel" && material.status !== "reservado") {
      return res.status(400).json({
        erro: "Este material não está mais disponível para negociação."
      });
    }

    // Impede duplicidade ativa
    const interesseExistente = db
      .prepare(`
        SELECT id FROM interesses
        WHERE material_id = ? AND interessado_id = ? AND status IN ('aguardando', 'aceito')
      `)
      .get(material_id, req.usuario.id);

    if (interesseExistente) {
      return res.status(409).json({
        erro: "Você já possui uma manifestação de interesse em andamento para este material."
      });
    }

    const propostaFinal = (proposta_coleta || material.forma_coleta || "A combinar").trim();

    // Transação: cria interesse e assegura que a conversa exista
    const novoInteresseId = db.transaction(() => {
      const stmt = db.prepare(`
        INSERT INTO interesses (material_id, interessado_id, proposta_coleta, status)
        VALUES (?, ?, ?, 'aguardando')
      `);
      const resultado = stmt.run(material_id, req.usuario.id, propostaFinal);
      const intId = Number(resultado.lastInsertRowid);

      // Localiza ou cria a conversa entre anunciante e interessado para este material
      let conversa = db
        .prepare(`
          SELECT id FROM conversas
          WHERE material_id = ? AND anunciante_id = ? AND interessado_id = ?
        `)
        .get(material_id, material.usuario_id, req.usuario.id);

      if (!conversa) {
        const resConv = db
          .prepare(`
            INSERT INTO conversas (material_id, anunciante_id, interessado_id)
            VALUES (?, ?, ?)
          `)
          .run(material_id, material.usuario_id, req.usuario.id);
        const convId = Number(resConv.lastInsertRowid);

        // Mensagem inicial automática de abertura de interesse
        db.prepare(`
          INSERT INTO mensagens (conversa_id, remetente_id, texto)
          VALUES (?, ?, ?)
        `).run(
          convId,
          req.usuario.id,
          `Olá! Demonstrei interesse no seu material "${material.titulo}". Forma de coleta proposta: ${propostaFinal}.`
        );
      }

      return intId;
    })();

    const interesseCompleto = db
      .prepare(`
        SELECT
          i.*,
          m.titulo AS material_titulo,
          m.categoria AS material_categoria,
          m.quantidade AS material_quantidade,
          m.forma_coleta AS material_coleta,
          (SELECT caminho FROM material_imagens WHERE material_id = m.id ORDER BY principal DESC LIMIT 1) AS material_imagem,
          m.usuario_id AS anunciante_id,
          u_anunc.nome AS anunciante_nome,
          u_inter.nome AS interessado_nome,
          c.id AS conversa_id
        FROM interesses i
        JOIN materiais m ON i.material_id = m.id
        JOIN usuarios u_anunc ON m.usuario_id = u_anunc.id
        JOIN usuarios u_inter ON i.interessado_id = u_inter.id
        LEFT JOIN conversas c ON (c.material_id = m.id AND c.anunciante_id = m.usuario_id AND c.interessado_id = i.interessado_id)
        WHERE i.id = ?
      `)
      .get(novoInteresseId);

    return res.status(201).json({
      mensagem: "Interesse enviado com sucesso.",
      interesse: formatarInteresse(interesseCompleto)
    });
  } catch (error) {
    console.error("Erro ao enviar interesse:", error);
    return res.status(500).json({ erro: "Erro ao registrar interesse." });
  }
});

// 2. Consultar interesses recebidos (em materiais publicados pelo usuário)
router.get("/recebidos", autenticarToken, (req, res) => {
  try {
    const sql = `
      SELECT
        i.*,
        m.titulo AS material_titulo,
        m.categoria AS material_categoria,
        m.quantidade AS material_quantidade,
        m.forma_coleta AS material_coleta,
        (SELECT caminho FROM material_imagens WHERE material_id = m.id ORDER BY principal DESC LIMIT 1) AS material_imagem,
        m.usuario_id AS anunciante_id,
        u_anunc.nome AS anunciante_nome,
        u_inter.nome AS interessado_nome,
        c.id AS conversa_id
      FROM interesses i
      JOIN materiais m ON i.material_id = m.id
      JOIN usuarios u_anunc ON m.usuario_id = u_anunc.id
      JOIN usuarios u_inter ON i.interessado_id = u_inter.id
      LEFT JOIN conversas c ON (c.material_id = m.id AND c.anunciante_id = m.usuario_id AND c.interessado_id = i.interessado_id)
      WHERE m.usuario_id = ?
      ORDER BY i.criadoEm DESC
    `;
    const lista = db.prepare(sql).all(req.usuario.id);
    return res.json(lista.map(formatarInteresse));
  } catch (error) {
    console.error("Erro ao listar interesses recebidos:", error);
    return res.status(500).json({ erro: "Erro ao consultar interesses." });
  }
});

// 3. Consultar interesses enviados pelo usuário
router.get("/enviados", autenticarToken, (req, res) => {
  try {
    const sql = `
      SELECT
        i.*,
        m.titulo AS material_titulo,
        m.categoria AS material_categoria,
        m.quantidade AS material_quantidade,
        m.forma_coleta AS material_coleta,
        (SELECT caminho FROM material_imagens WHERE material_id = m.id ORDER BY principal DESC LIMIT 1) AS material_imagem,
        m.usuario_id AS anunciante_id,
        u_anunc.nome AS anunciante_nome,
        u_inter.nome AS interessado_nome,
        c.id AS conversa_id
      FROM interesses i
      JOIN materiais m ON i.material_id = m.id
      JOIN usuarios u_anunc ON m.usuario_id = u_anunc.id
      JOIN usuarios u_inter ON i.interessado_id = u_inter.id
      LEFT JOIN conversas c ON (c.material_id = m.id AND c.anunciante_id = m.usuario_id AND c.interessado_id = i.interessado_id)
      WHERE i.interessado_id = ?
      ORDER BY i.criadoEm DESC
    `;
    const lista = db.prepare(sql).all(req.usuario.id);
    return res.json(lista.map(formatarInteresse));
  } catch (error) {
    console.error("Erro ao listar interesses enviados:", error);
    return res.status(500).json({ erro: "Erro ao consultar interesses." });
  }
});

// 4. Atualizar status de interesse (aceitar, recusar, cancelar, concluir)
router.patch("/:id/status", autenticarToken, (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const statusValidos = ["aceito", "recusado", "cancelado", "concluido"];
    if (!status || !statusValidos.includes(status.toLowerCase())) {
      return res.status(400).json({
        erro: "Status inválido. Escolha entre: aceito, recusado, cancelado ou concluido."
      });
    }

    const novoStatus = status.toLowerCase();

    const interesse = db
      .prepare(`
        SELECT i.*, m.usuario_id AS anunciante_id, m.titulo AS material_titulo
        FROM interesses i
        JOIN materiais m ON i.material_id = m.id
        WHERE i.id = ?
      `)
      .get(id);

    if (!interesse) {
      return res.status(404).json({ erro: "Registro de interesse não encontrado." });
    }

    const isAnunciante = interesse.anunciante_id === req.usuario.id;
    const isInteressado = interesse.interessado_id === req.usuario.id;

    if (!isAnunciante && !isInteressado) {
      return res.status(403).json({ erro: "Acesso negado a este interesse." });
    }

    // Regras de autorização por transição de status
    if ((novoStatus === "aceito" || novoStatus === "recusado") && !isAnunciante) {
      return res.status(403).json({
        erro: "Apenas o proprietário do material pode aceitar ou recusar o interesse."
      });
    }

    if (novoStatus === "cancelado" && !isInteressado && !isAnunciante) {
      return res.status(403).json({
        erro: "Apenas o interessado ou o anunciante pode cancelar a proposta."
      });
    }

    // Executa em transação atômica
    db.transaction(() => {
      db.prepare(`
        UPDATE interesses
        SET status = ?, atualizadoEm = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(novoStatus, id);

      if (novoStatus === "aceito") {
        // Reserva o material para este interessado
        db.prepare(`
          UPDATE materiais
          SET status = 'reservado', atualizadoEm = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(interesse.material_id);
      } else if (novoStatus === "recusado" || novoStatus === "cancelado") {
        // Se não houver outros interesses aceitos para este material, volta para 'disponivel'
        const outrosAceitos = db
          .prepare("SELECT id FROM interesses WHERE material_id = ? AND status = 'aceito' AND id != ?")
          .get(interesse.material_id, id);

        if (!outrosAceitos) {
          db.prepare(`
            UPDATE materiais
            SET status = 'disponivel', atualizadoEm = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(interesse.material_id);
        }
      } else if (novoStatus === "concluido") {
        // Conclui material e gera registro em histórico
        db.prepare(`
          UPDATE materiais
          SET status = 'concluido', atualizadoEm = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(interesse.material_id);

        db.prepare(`
          INSERT INTO historico (material_id, titulo_material, doador_id, receptor_id, status)
          VALUES (?, ?, ?, ?, 'concluido')
        `).run(
          interesse.material_id,
          interesse.material_titulo,
          interesse.anunciante_id,
          interesse.interessado_id
        );
      }
    })();

    return res.json({
      mensagem: `Status atualizado para '${novoStatus}'.`,
      id: Number(id),
      status: novoStatus
    });
  } catch (error) {
    console.error("Erro ao atualizar status do interesse:", error);
    return res.status(500).json({ erro: "Erro ao atualizar status." });
  }
});

module.exports = router;
