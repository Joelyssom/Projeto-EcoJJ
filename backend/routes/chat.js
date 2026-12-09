
const express = require("express");
const crypto = require("crypto");
const cloudinary = require("cloudinary").v2;
const router = express.Router();

const { pool } = require("../database");
const autenticarToken = require("../middleware/authMiddleware");
const { chatUpload, validarAnexoChat } = require("../middleware/chatUploadMiddleware");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

function enviarAnexoParaCloudinary(buffer, { resourceType, ext }) {
  return new Promise((resolve, reject) => {
    const sufixo = resourceType === "raw" && ext ? ext : "";
    const publicId = `${crypto.randomUUID()}${sufixo}`;
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "ecojj/chat",
        public_id: publicId,
        resource_type: resourceType || "auto",
        use_filename: false,
        unique_filename: false,
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    stream.end(buffer);
  });
}

async function removerAnexoDoCloudinary(publicId, resourceType = "image") {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType || "image",
    });
  } catch (err) {
    console.warn("Aviso ao remover anexo do Cloudinary:", err.message);
  }
}

let uploadAnexoHandler = enviarAnexoParaCloudinary;
let deleteAnexoHandler = removerAnexoDoCloudinary;

function setAnexoHandlers(uploadFn, deleteFn) {
  uploadAnexoHandler = uploadFn || enviarAnexoParaCloudinary;
  deleteAnexoHandler = deleteFn || removerAnexoDoCloudinary;
}

function receberAnexoChat(req, res, next) {
  chatUpload.single("arquivo")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          erro: "O arquivo excede o limite máximo permitido de 30 MB.",
        });
      }
      return res.status(400).json({ erro: err.message });
    }
    next();
  });
}

// Formata as mensagens para o frontend
function formatarMensagem(msg, usuarioId) {
  const minhaMensagem = Number(msg.remetente_id) === Number(usuarioId);
  const cancelada = Boolean(msg.cancelada);
  const tipo = cancelada ? "texto" : msg.tipo || "texto";
  const temAnexo = !cancelada && Boolean(msg.anexo_url);

  return {
    id: msg.id,
    conversa_id: msg.conversa_id,
    remetente_id: msg.remetente_id,
    remetente_nome: msg.remetente_nome,
    remetente_foto: msg.remetente_foto || null,
    texto: cancelada ? "Mensagem cancelada" : msg.texto,
    tipo,
    anexo: temAnexo
      ? {
          tipo,
          url: msg.anexo_url,
          nome: msg.anexo_nome || "Arquivo",
          mime: msg.anexo_mime || "application/octet-stream",
          tamanho:
            msg.anexo_tamanho !== null && msg.anexo_tamanho !== undefined
              ? Number(msg.anexo_tamanho)
              : null,
        }
      : null,
    lida: Boolean(msg.lida),
    editada: !cancelada && Boolean(msg.editada),
    editadaEm: !cancelada ? msg.editadaEm || null : null,
    cancelada,
    canceladaEm: msg.canceladaEm || null,
    criadoEm: msg.criadoEm,
    mine: minhaMensagem,
    autor: minhaMensagem ? "eu" : "outro"
  };
}

// Verifica o status de bloqueio entre dois usuários
async function obterStatusBloqueio(executor, usuarioA, usuarioB) {
  const a = Number(usuarioA);
  const b = Number(usuarioB);
  if (!a || !b || a === b) {
    return { bloqueado: false, eu_bloqueei: false, bloqueado_por_outro: false };
  }

  const [rows] = await executor.execute(
    `SELECT bloqueador_id, bloqueado_id
     FROM usuarios_bloqueados
     WHERE (bloqueador_id = ? AND bloqueado_id = ?)
        OR (bloqueador_id = ? AND bloqueado_id = ?)`,
    [a, b, b, a]
  );

  const euBloqueei = rows.some((r) => Number(r.bloqueador_id) === a);
  const bloqueadoPorOutro = rows.some((r) => Number(r.bloqueador_id) === b);

  return {
    bloqueado: euBloqueei || bloqueadoPorOutro,
    eu_bloqueei: euBloqueei,
    bloqueado_por_outro: bloqueadoPorOutro
  };
}

// 1. Listar conversas do usuário
router.get("/conversas", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);

    const sql = `
      SELECT
        c.id,
        c.material_id,
        c.criadoEm,
        m.titulo AS material_titulo,
        m.quantidade AS material_quantidade,
        (
          SELECT caminho
          FROM material_imagens
          WHERE material_id = m.id
          ORDER BY principal DESC, id ASC
          LIMIT 1
        ) AS material_imagem,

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

        CASE
          WHEN c.anunciante_id = ? THEN u_inter.foto
          ELSE u_anunc.foto
        END AS outro_usuario_foto,

        (
          SELECT CASE
            WHEN cancelada = 1 THEN 'Mensagem cancelada'
            WHEN tipo = 'imagem' AND (texto IS NULL OR texto = '') THEN '📷 Foto'
            WHEN tipo = 'gif' AND (texto IS NULL OR texto = '') THEN '🎞️ GIF'
            WHEN tipo = 'video' AND (texto IS NULL OR texto = '') THEN '🎥 Vídeo'
            WHEN tipo = 'documento' AND (texto IS NULL OR texto = '') THEN '📄 Documento'
            ELSE texto
          END
          FROM mensagens
          WHERE conversa_id = c.id
            AND NOT EXISTS (
              SELECT 1 FROM mensagens_ocultas mo
              WHERE mo.mensagem_id = mensagens.id AND mo.usuario_id = ?
            )
          ORDER BY criadoEm DESC, id DESC
          LIMIT 1
        ) AS ultima_mensagem,

        (
          SELECT criadoEm
          FROM mensagens
          WHERE conversa_id = c.id
            AND NOT EXISTS (
              SELECT 1 FROM mensagens_ocultas mo
              WHERE mo.mensagem_id = mensagens.id AND mo.usuario_id = ?
            )
          ORDER BY criadoEm DESC, id DESC
          LIMIT 1
        ) AS ultima_mensagem_data,

        (
          SELECT COUNT(*)
          FROM mensagens
          WHERE conversa_id = c.id
            AND remetente_id <> ?
            AND lida = 0
            AND cancelada = 0
            AND NOT EXISTS (
              SELECT 1 FROM mensagens_ocultas mo
              WHERE mo.mensagem_id = mensagens.id AND mo.usuario_id = ?
            )
        ) AS nao_lidas,

        EXISTS (
          SELECT 1 FROM usuarios_bloqueados ub
          WHERE ub.bloqueador_id = ?
            AND ub.bloqueado_id = CASE
              WHEN c.anunciante_id = ? THEN u_inter.id
              ELSE u_anunc.id
            END
        ) AS eu_bloqueei,

        EXISTS (
          SELECT 1 FROM usuarios_bloqueados ub
          WHERE ub.bloqueado_id = ?
            AND ub.bloqueador_id = CASE
              WHEN c.anunciante_id = ? THEN u_inter.id
              ELSE u_anunc.id
            END
        ) AS bloqueado_por_outro

      FROM conversas c
      LEFT JOIN materiais m ON c.material_id = m.id
      JOIN usuarios u_anunc ON c.anunciante_id = u_anunc.id
      JOIN usuarios u_inter ON c.interessado_id = u_inter.id

      WHERE (c.anunciante_id = ? OR c.interessado_id = ?)
        AND NOT EXISTS (
          SELECT 1 FROM conversas_ocultas co
          WHERE co.conversa_id = c.id AND co.usuario_id = ?
        )

      ORDER BY
        COALESCE(ultima_mensagem_data, c.criadoEm) DESC,
        c.id DESC
    `;

    const [conversas] = await pool.execute(sql, [
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId,
      usuarioId
    ]);

    return res.json(
      conversas.map((c) => {
        const euBloqueei = Boolean(c.eu_bloqueei);
        const bloqueadoPorOutro = Boolean(c.bloqueado_por_outro);

        return {
          id: c.id,
          material_id: c.material_id,
          material: c.material_titulo || (c.material_id ? "Material" : "Conversa direta"),
          material_quantidade: c.material_quantidade,
          imagem: c.material_imagem || null,
          outro_usuario: {
            id: c.outro_usuario_id,
            nome: c.outro_usuario_nome,
            tipo: c.outro_usuario_tipo,
            foto: c.outro_usuario_foto || null
          },
          bloqueio: {
            bloqueado: euBloqueei || bloqueadoPorOutro,
            eu_bloqueei: euBloqueei,
            bloqueado_por_outro: bloqueadoPorOutro
          },
          ultima_mensagem: c.ultima_mensagem || "Conversa iniciada",
          ultima_data: c.ultima_mensagem_data || c.criadoEm,
          nao_lidas: Number(c.nao_lidas)
        };
      })
    );
  } catch (error) {
    console.error("Erro ao listar conversas:", error);
    return res.status(500).json({ erro: "Erro ao consultar conversas." });
  }
});

// 2. Iniciar ou recuperar conversa (por material_id ou direto por destinatario_id)
router.post("/iniciar", autenticarToken, async (req, res) => {
  const temMaterial = req.body.material_id !== undefined && req.body.material_id !== null && req.body.material_id !== "";
  const temDestinatario = req.body.destinatario_id !== undefined && req.body.destinatario_id !== null && req.body.destinatario_id !== "";
  const materialId = Number(req.body.material_id);
  const destinatarioId = Number(req.body.destinatario_id);
  const usuarioId = Number(req.usuario.id);

  if (!temMaterial && temDestinatario) {
    if (!Number.isInteger(destinatarioId) || destinatarioId <= 0) {
      return res.status(400).json({ erro: "ID do destinatário inválido." });
    }

    if (destinatarioId === usuarioId) {
      return res.status(400).json({ erro: "Você não pode iniciar uma conversa consigo mesmo." });
    }

    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();

      const [destinatarios] = await connection.execute(
        "SELECT id FROM usuarios WHERE id = ?",
        [destinatarioId]
      );

      if (destinatarios.length === 0) {
        await connection.rollback();
        return res.status(404).json({ erro: "Usuário destinatário não encontrado." });
      }

      const statusBloqueio = await obterStatusBloqueio(connection, usuarioId, destinatarioId);
      if (statusBloqueio.eu_bloqueei) {
        await connection.rollback();
        return res.status(403).json({
          erro: "Você bloqueou este usuário. Desbloqueie para iniciar uma conversa."
        });
      }
      if (statusBloqueio.bloqueado_por_outro) {
        await connection.rollback();
        return res.status(403).json({
          erro: "Não é possível iniciar uma conversa com este usuário."
        });
      }

      const [conversasExistentes] = await connection.execute(
        `SELECT id
         FROM conversas
         WHERE material_id IS NULL
           AND (
             (anunciante_id = ? AND interessado_id = ?)
             OR (anunciante_id = ? AND interessado_id = ?)
           )
         ORDER BY id ASC
         LIMIT 1`,
        [destinatarioId, usuarioId, usuarioId, destinatarioId]
      );

      let conversaId;
      if (conversasExistentes.length > 0) {
        conversaId = conversasExistentes[0].id;
        await connection.execute(
          `DELETE FROM conversas_ocultas WHERE conversa_id = ? AND usuario_id = ?`,
          [conversaId, usuarioId]
        );
      } else {
        const [resultado] = await connection.execute(
          `INSERT INTO conversas (material_id, anunciante_id, interessado_id) VALUES (NULL, ?, ?)`,
          [destinatarioId, usuarioId]
        );
        conversaId = resultado.insertId;
      }

      await connection.commit();
      return res.json({ id: conversaId });
    } catch (error) {
      if (connection) await connection.rollback();
      console.error("Erro ao iniciar conversa direta:", error);
      return res.status(500).json({ erro: "Erro ao iniciar conversa." });
    } finally {
      if (connection) connection.release();
    }
  }

  if (!Number.isInteger(materialId) || materialId <= 0) {
    return res.status(400).json({ erro: "ID do material inválido." });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [materiais] = await connection.execute(
      "SELECT * FROM materiais WHERE id = ? FOR UPDATE",
      [materialId]
    );

    if (materiais.length === 0) {
      await connection.rollback();
      return res.status(404).json({ erro: "Material não encontrado." });
    }

    const material = materiais[0];

    if (Number(material.usuario_id) === usuarioId) {
      await connection.rollback();
      return res.status(400).json({ erro: "Você não pode abrir conversa sobre seu próprio anúncio." });
    }

    const statusBloqueio = await obterStatusBloqueio(connection, usuarioId, material.usuario_id);
    if (statusBloqueio.eu_bloqueei) {
      await connection.rollback();
      return res.status(403).json({
        erro: "Você bloqueou este usuário. Desbloqueie para iniciar uma conversa."
      });
    }
    if (statusBloqueio.bloqueado_por_outro) {
      await connection.rollback();
      return res.status(403).json({
        erro: "Não é possível iniciar uma conversa com este usuário."
      });
    }

    const [conversas] = await connection.execute(
      `SELECT id FROM conversas WHERE material_id = ? AND anunciante_id = ? AND interessado_id = ? ORDER BY id ASC LIMIT 1`,
      [materialId, material.usuario_id, usuarioId]
    );

    let conversaId;
    if (conversas.length > 0) {
      conversaId = conversas[0].id;
      await connection.execute(
        `DELETE FROM conversas_ocultas WHERE conversa_id = ? AND usuario_id = ?`,
        [conversaId, usuarioId]
      );
    } else {
      const [resultado] = await connection.execute(
        `INSERT INTO conversas (material_id, anunciante_id, interessado_id) VALUES (?, ?, ?)`,
        [materialId, material.usuario_id, usuarioId]
      );
      conversaId = resultado.insertId;
    }

    await connection.commit();
    return res.json({ id: conversaId });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Erro ao iniciar conversa:", error);
    return res.status(500).json({ erro: "Erro ao iniciar conversa." });
  } finally {
    if (connection) connection.release();
  }
});

// 3. Listar mensagens de uma conversa
router.get("/conversas/:id/mensagens", autenticarToken, async (req, res) => {
  try {
    const conversaId = Number(req.params.id);
    const usuarioId = Number(req.usuario.id);

    if (!Number.isInteger(conversaId) || conversaId <= 0) {
      return res.status(400).json({ erro: "ID da conversa inválido." });
    }

    const [conversas] = await pool.execute("SELECT * FROM conversas WHERE id = ?", [conversaId]);
    if (conversas.length === 0) {
      return res.status(404).json({ erro: "Conversa não encontrada." });
    }

    const conversa = conversas[0];
    if (Number(conversa.anunciante_id) !== usuarioId && Number(conversa.interessado_id) !== usuarioId) {
      return res.status(403).json({ erro: "Acesso negado. Você não participa desta conversa." });
    }

    await pool.execute(
      `UPDATE mensagens SET lida = 1 WHERE conversa_id = ? AND remetente_id <> ? AND lida = 0`,
      [conversaId, usuarioId]
    );

    const [mensagens] = await pool.execute(
      `SELECT m.*, u.nome AS remetente_nome, u.foto AS remetente_foto
       FROM mensagens m
       JOIN usuarios u ON m.remetente_id = u.id
       WHERE m.conversa_id = ?
         AND NOT EXISTS (
           SELECT 1 FROM mensagens_ocultas mo
           WHERE mo.mensagem_id = m.id AND mo.usuario_id = ?
         )
       ORDER BY m.criadoEm ASC, m.id ASC`,
      [conversaId, usuarioId]
    );

    return res.json(mensagens.map((msg) => formatarMensagem(msg, usuarioId)));
  } catch (error) {
    console.error("Erro ao carregar mensagens:", error);
    return res.status(500).json({ erro: "Erro ao carregar mensagens." });
  }
});

// 4. Enviar mensagem
router.post("/conversas/:id/mensagens", autenticarToken, async (req, res) => {
  try {
    const conversaId = Number(req.params.id);
    const usuarioId = Number(req.usuario.id);
    const { texto } = req.body;

    if (!Number.isInteger(conversaId) || conversaId <= 0) {
      return res.status(400).json({ erro: "ID da conversa inválido." });
    }

    if (typeof texto !== "string" || !texto.trim()) {
      return res.status(400).json({ erro: "A mensagem não pode ser vazia." });
    }

    const mensagemFinal = texto.trim();
    if (mensagemFinal.length > 2000) {
      return res.status(400).json({ erro: "A mensagem excede o limite permitido de 2000 caracteres." });
    }

    const [conversas] = await pool.execute("SELECT * FROM conversas WHERE id = ?", [conversaId]);
    if (conversas.length === 0) {
      return res.status(404).json({ erro: "Conversa não encontrada." });
    }

    const conversa = conversas[0];
    if (Number(conversa.anunciante_id) !== usuarioId && Number(conversa.interessado_id) !== usuarioId) {
      return res.status(403).json({ erro: "Acesso negado. Você não participa desta conversa." });
    }

    const outroUsuarioId =
      Number(conversa.anunciante_id) === usuarioId
        ? Number(conversa.interessado_id)
        : Number(conversa.anunciante_id);

    const statusBloqueio = await obterStatusBloqueio(pool, usuarioId, outroUsuarioId);
    if (statusBloqueio.eu_bloqueei) {
      return res.status(403).json({
        erro: "Você bloqueou este usuário. Desbloqueie para enviar mensagens."
      });
    }
    if (statusBloqueio.bloqueado_por_outro) {
      return res.status(403).json({
        erro: "Você não pode enviar mensagens para este usuário."
      });
    }

    const [resultado] = await pool.execute(
      `INSERT INTO mensagens (conversa_id, remetente_id, texto) VALUES (?, ?, ?)`,
      [conversaId, usuarioId, mensagemFinal]
    );

    await pool.execute(
      `DELETE FROM conversas_ocultas WHERE conversa_id = ? AND usuario_id IN (?, ?)`,
      [conversaId, usuarioId, outroUsuarioId]
    );

    const [mensagens] = await pool.execute(
      `SELECT m.*, u.nome AS remetente_nome, u.foto AS remetente_foto FROM mensagens m JOIN usuarios u ON m.remetente_id = u.id WHERE m.id = ?`,
      [resultado.insertId]
    );

    return res.status(201).json(formatarMensagem(mensagens[0], usuarioId));
  } catch (error) {
    console.error("Erro ao enviar mensagem:", error);
    return res.status(500).json({ erro: "Erro ao enviar mensagem." });
  }
});

// 4.5 Enviar anexo (imagem, GIF, vídeo ou documento)
router.post("/conversas/:id/anexos", autenticarToken, receberAnexoChat, async (req, res) => {
  try {
    const conversaId = Number(req.params.id);
    const usuarioId = Number(req.usuario.id);
    const legendaRaw = typeof req.body?.texto === "string" ? req.body.texto.trim() : "";

    if (!Number.isInteger(conversaId) || conversaId <= 0) {
      return res.status(400).json({ erro: "ID da conversa inválido." });
    }

    if (legendaRaw.length > 2000) {
      return res.status(400).json({ erro: "A legenda excede o limite permitido de 2000 caracteres." });
    }

    if (!req.file) {
      return res.status(400).json({ erro: "Selecione um arquivo para enviar." });
    }

    const [conversas] = await pool.execute("SELECT * FROM conversas WHERE id = ?", [conversaId]);
    if (conversas.length === 0) {
      return res.status(404).json({ erro: "Conversa não encontrada." });
    }

    const conversa = conversas[0];
    if (Number(conversa.anunciante_id) !== usuarioId && Number(conversa.interessado_id) !== usuarioId) {
      return res.status(403).json({ erro: "Acesso negado. Você não participa desta conversa." });
    }

    const outroUsuarioId =
      Number(conversa.anunciante_id) === usuarioId
        ? Number(conversa.interessado_id)
        : Number(conversa.anunciante_id);

    const statusBloqueio = await obterStatusBloqueio(pool, usuarioId, outroUsuarioId);
    if (statusBloqueio.eu_bloqueei) {
      return res.status(403).json({
        erro: "Você bloqueou este usuário. Desbloqueie para enviar anexos."
      });
    }
    if (statusBloqueio.bloqueado_por_outro) {
      return res.status(403).json({
        erro: "Você não pode enviar anexos para este usuário."
      });
    }

    const validacao = validarAnexoChat(req.file);
    if (!validacao.valido) {
      return res.status(400).json({ erro: validacao.erro });
    }

    const resultadoUpload = await uploadAnexoHandler(req.file.buffer, {
      resourceType: validacao.resourceType,
      nomeSeguro: validacao.nomeSeguro,
      mime: validacao.mime,
      ext: validacao.ext,
    });

    if (!resultadoUpload || !resultadoUpload.secure_url) {
      return res.status(500).json({ erro: "Falha ao armazenar o arquivo enviado." });
    }

    const publicId = resultadoUpload.public_id || null;

    let resultadoInsert;
    try {
      [resultadoInsert] = await pool.execute(
        `INSERT INTO mensagens (
          conversa_id, remetente_id, texto, tipo,
          anexo_url, anexo_public_id, anexo_resource_type,
          anexo_nome, anexo_mime, anexo_tamanho
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          conversaId,
          usuarioId,
          legendaRaw,
          validacao.tipo,
          resultadoUpload.secure_url,
          publicId,
          validacao.resourceType,
          validacao.nomeSeguro,
          validacao.mime,
          validacao.tamanho,
        ]
      );
    } catch (erroBanco) {
      if (publicId) {
        await deleteAnexoHandler(publicId, validacao.resourceType);
      }
      throw erroBanco;
    }

    await pool.execute(
      `DELETE FROM conversas_ocultas WHERE conversa_id = ? AND usuario_id IN (?, ?)`,
      [conversaId, usuarioId, outroUsuarioId]
    );

    const [mensagens] = await pool.execute(
      `SELECT m.*, u.nome AS remetente_nome, u.foto AS remetente_foto
       FROM mensagens m
       JOIN usuarios u ON m.remetente_id = u.id
       WHERE m.id = ?`,
      [resultadoInsert.insertId]
    );

    return res.status(201).json(formatarMensagem(mensagens[0], usuarioId));
  } catch (error) {
    console.error("Erro ao enviar anexo:", error);
    return res.status(500).json({ erro: "Erro ao enviar anexo." });
  }
});

// 4.6 Acesso autorizado ao anexo de uma mensagem
router.get("/mensagens/:id/anexo", autenticarToken, async (req, res) => {
  try {
    const mensagemId = Number(req.params.id);
    const usuarioId = Number(req.usuario.id);

    if (!Number.isInteger(mensagemId) || mensagemId <= 0) {
      return res.status(400).json({ erro: "ID da mensagem inválido." });
    }

    const [registros] = await pool.execute(
      `SELECT m.*, c.anunciante_id, c.interessado_id
       FROM mensagens m
       JOIN conversas c ON m.conversa_id = c.id
       WHERE m.id = ?`,
      [mensagemId]
    );

    if (registros.length === 0) {
      return res.status(404).json({ erro: "Mensagem não encontrada." });
    }

    const msg = registros[0];
    if (Number(msg.anunciante_id) !== usuarioId && Number(msg.interessado_id) !== usuarioId) {
      return res.status(403).json({ erro: "Acesso negado. Você não participa desta conversa." });
    }

    const [oculta] = await pool.execute(
      `SELECT id FROM mensagens_ocultas WHERE mensagem_id = ? AND usuario_id = ?`,
      [mensagemId, usuarioId]
    );

    if (oculta.length > 0 || msg.cancelada || !msg.anexo_url) {
      return res.status(404).json({ erro: "Anexo não disponível." });
    }

    return res.redirect(msg.anexo_url);
  } catch (error) {
    console.error("Erro ao acessar anexo:", error);
    return res.status(500).json({ erro: "Erro ao acessar anexo." });
  }
});

// 5. Editar mensagem enviada (somente o remetente, se não cancelada)
router.patch("/mensagens/:id", autenticarToken, async (req, res) => {
  try {
    const mensagemId = Number(req.params.id);
    const usuarioId = Number(req.usuario.id);
    const { texto } = req.body || {};

    if (!Number.isInteger(mensagemId) || mensagemId <= 0) {
      return res.status(400).json({ erro: "ID da mensagem inválido." });
    }

    if (typeof texto !== "string" || !texto.trim()) {
      return res.status(400).json({ erro: "A mensagem não pode ser vazia." });
    }

    const mensagemFinal = texto.trim();
    if (mensagemFinal.length > 2000) {
      return res.status(400).json({ erro: "A mensagem excede o limite permitido de 2000 caracteres." });
    }

    const [registros] = await pool.execute(
      `SELECT m.*, c.anunciante_id, c.interessado_id
       FROM mensagens m
       JOIN conversas c ON m.conversa_id = c.id
       WHERE m.id = ?`,
      [mensagemId]
    );

    if (registros.length === 0) {
      return res.status(404).json({ erro: "Mensagem não encontrada." });
    }

    const msg = registros[0];
    if (Number(msg.anunciante_id) !== usuarioId && Number(msg.interessado_id) !== usuarioId) {
      return res.status(403).json({ erro: "Acesso negado. Você não participa desta conversa." });
    }

    if (Number(msg.remetente_id) !== usuarioId) {
      return res.status(403).json({ erro: "Você só pode editar suas próprias mensagens." });
    }

    if (msg.cancelada) {
      return res.status(400).json({ erro: "Não é possível editar uma mensagem cancelada." });
    }

    if (msg.tipo && msg.tipo !== "texto") {
      return res.status(400).json({ erro: "Mensagens com anexo não podem ser editadas." });
    }

    await pool.execute(
      `UPDATE mensagens
       SET texto = ?, editada = 1, editadaEm = NOW()
       WHERE id = ?`,
      [mensagemFinal, mensagemId]
    );

    const [atualizadas] = await pool.execute(
      `SELECT m.*, u.nome AS remetente_nome, u.foto AS remetente_foto
       FROM mensagens m
       JOIN usuarios u ON m.remetente_id = u.id
       WHERE m.id = ?`,
      [mensagemId]
    );

    return res.json(formatarMensagem(atualizadas[0], usuarioId));
  } catch (error) {
    console.error("Erro ao editar mensagem:", error);
    return res.status(500).json({ erro: "Erro ao editar mensagem." });
  }
});

// 6. Cancelar envio de mensagem para todos (somente o remetente)
router.delete("/mensagens/:id/para-todos", autenticarToken, async (req, res) => {
  try {
    const mensagemId = Number(req.params.id);
    const usuarioId = Number(req.usuario.id);

    if (!Number.isInteger(mensagemId) || mensagemId <= 0) {
      return res.status(400).json({ erro: "ID da mensagem inválido." });
    }

    const [registros] = await pool.execute(
      `SELECT m.*, c.anunciante_id, c.interessado_id
       FROM mensagens m
       JOIN conversas c ON m.conversa_id = c.id
       WHERE m.id = ?`,
      [mensagemId]
    );

    if (registros.length === 0) {
      return res.status(404).json({ erro: "Mensagem não encontrada." });
    }

    const msg = registros[0];
    if (Number(msg.anunciante_id) !== usuarioId && Number(msg.interessado_id) !== usuarioId) {
      return res.status(403).json({ erro: "Acesso negado. Você não participa desta conversa." });
    }

    if (Number(msg.remetente_id) !== usuarioId) {
      return res.status(403).json({ erro: "Você só pode cancelar o envio das suas próprias mensagens." });
    }

    if (!msg.cancelada) {
      if (msg.anexo_public_id) {
        const [outrasReferencias] = await pool.execute(
          `SELECT COUNT(*) AS total
           FROM mensagens
           WHERE anexo_public_id = ?
             AND id <> ?
             AND cancelada = 0`,
          [msg.anexo_public_id, mensagemId]
        );
        if (Number(outrasReferencias[0]?.total || 0) === 0) {
          await deleteAnexoHandler(msg.anexo_public_id, msg.anexo_resource_type || "image");
        }
      }

      await pool.execute(
        `UPDATE mensagens
         SET cancelada = 1,
             canceladaEm = NOW(),
             texto = '',
             tipo = 'texto',
             anexo_url = NULL,
             anexo_public_id = NULL,
             anexo_resource_type = NULL,
             anexo_nome = NULL,
             anexo_mime = NULL,
             anexo_tamanho = NULL
         WHERE id = ?`,
        [mensagemId]
      );
    }

    const [atualizadas] = await pool.execute(
      `SELECT m.*, u.nome AS remetente_nome, u.foto AS remetente_foto
       FROM mensagens m
       JOIN usuarios u ON m.remetente_id = u.id
       WHERE m.id = ?`,
      [mensagemId]
    );

    return res.json(formatarMensagem(atualizadas[0], usuarioId));
  } catch (error) {
    console.error("Erro ao cancelar mensagem:", error);
    return res.status(500).json({ erro: "Erro ao cancelar envio da mensagem." });
  }
});

// 7. Excluir (ocultar) mensagem apenas para o usuário autenticado
router.delete("/mensagens/:id/para-mim", autenticarToken, async (req, res) => {
  try {
    const mensagemId = Number(req.params.id);
    const usuarioId = Number(req.usuario.id);

    if (!Number.isInteger(mensagemId) || mensagemId <= 0) {
      return res.status(400).json({ erro: "ID da mensagem inválido." });
    }

    const [registros] = await pool.execute(
      `SELECT m.id, c.anunciante_id, c.interessado_id
       FROM mensagens m
       JOIN conversas c ON m.conversa_id = c.id
       WHERE m.id = ?`,
      [mensagemId]
    );

    if (registros.length === 0) {
      return res.status(404).json({ erro: "Mensagem não encontrada." });
    }

    const msg = registros[0];
    if (Number(msg.anunciante_id) !== usuarioId && Number(msg.interessado_id) !== usuarioId) {
      return res.status(403).json({ erro: "Acesso negado. Você não participa desta conversa." });
    }

    const [jaOculta] = await pool.execute(
      `SELECT id FROM mensagens_ocultas WHERE mensagem_id = ? AND usuario_id = ?`,
      [mensagemId, usuarioId]
    );

    if (jaOculta.length === 0) {
      await pool.execute(
        `INSERT INTO mensagens_ocultas (mensagem_id, usuario_id) VALUES (?, ?)`,
        [mensagemId, usuarioId]
      );
    }

    return res.json({
      mensagem: "Mensagem excluída para você.",
      id: mensagemId
    });
  } catch (error) {
    console.error("Erro ao excluir mensagem para mim:", error);
    return res.status(500).json({ erro: "Erro ao excluir mensagem." });
  }
});

// 8. Excluir (ocultar) conversa da lista do usuário autenticado
router.delete("/conversas/:id", autenticarToken, async (req, res) => {
  try {
    const conversaId = Number(req.params.id);
    const usuarioId = Number(req.usuario.id);

    if (!Number.isInteger(conversaId) || conversaId <= 0) {
      return res.status(400).json({ erro: "ID da conversa inválido." });
    }

    const [conversas] = await pool.execute("SELECT * FROM conversas WHERE id = ?", [conversaId]);
    if (conversas.length === 0) {
      return res.status(404).json({ erro: "Conversa não encontrada." });
    }

    const conversa = conversas[0];
    if (Number(conversa.anunciante_id) !== usuarioId && Number(conversa.interessado_id) !== usuarioId) {
      return res.status(403).json({ erro: "Acesso negado. Você não participa desta conversa." });
    }

    const [jaOculta] = await pool.execute(
      `SELECT id FROM conversas_ocultas WHERE conversa_id = ? AND usuario_id = ?`,
      [conversaId, usuarioId]
    );

    if (jaOculta.length === 0) {
      await pool.execute(
        `INSERT INTO conversas_ocultas (conversa_id, usuario_id) VALUES (?, ?)`,
        [conversaId, usuarioId]
      );
    }

    return res.json({
      mensagem: "Conversa excluída da sua lista.",
      id: conversaId
    });
  } catch (error) {
    console.error("Erro ao excluir conversa:", error);
    return res.status(500).json({ erro: "Erro ao excluir conversa." });
  }
});

// 9. Listar usuários bloqueados pelo usuário autenticado
router.get("/bloqueios", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);
    const [bloqueios] = await pool.execute(
      `SELECT ub.id, ub.bloqueado_id, ub.criadoEm, u.nome, u.tipo, u.foto
       FROM usuarios_bloqueados ub
       JOIN usuarios u ON ub.bloqueado_id = u.id
       WHERE ub.bloqueador_id = ?
       ORDER BY ub.criadoEm DESC, ub.id DESC`,
      [usuarioId]
    );

    return res.json(bloqueios);
  } catch (error) {
    console.error("Erro ao listar bloqueios:", error);
    return res.status(500).json({ erro: "Erro ao consultar usuários bloqueados." });
  }
});

// 10. Bloquear um usuário
router.post("/bloqueios", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);
    const bloqueadoId = Number(req.body?.usuario_id);

    if (!Number.isInteger(bloqueadoId) || bloqueadoId <= 0) {
      return res.status(400).json({ erro: "ID do usuário inválido." });
    }

    if (bloqueadoId === usuarioId) {
      return res.status(400).json({ erro: "Você não pode bloquear a si mesmo." });
    }

    const [usuarios] = await pool.execute("SELECT id FROM usuarios WHERE id = ?", [bloqueadoId]);
    if (usuarios.length === 0) {
      return res.status(404).json({ erro: "Usuário não encontrado." });
    }

    const [existente] = await pool.execute(
      `SELECT id FROM usuarios_bloqueados WHERE bloqueador_id = ? AND bloqueado_id = ?`,
      [usuarioId, bloqueadoId]
    );

    if (existente.length > 0) {
      return res.status(409).json({ erro: "Este usuário já está bloqueado." });
    }

    await pool.execute(
      `INSERT INTO usuarios_bloqueados (bloqueador_id, bloqueado_id) VALUES (?, ?)`,
      [usuarioId, bloqueadoId]
    );

    return res.status(201).json({
      mensagem: "Usuário bloqueado com sucesso.",
      bloqueado_id: bloqueadoId
    });
  } catch (error) {
    console.error("Erro ao bloquear usuário:", error);
    return res.status(500).json({ erro: "Erro ao bloquear usuário." });
  }
});

// 11. Desbloquear um usuário
router.delete("/bloqueios/:usuarioId", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);
    const bloqueadoId = Number(req.params.usuarioId);

    if (!Number.isInteger(bloqueadoId) || bloqueadoId <= 0) {
      return res.status(400).json({ erro: "ID do usuário inválido." });
    }

    const [resultado] = await pool.execute(
      `DELETE FROM usuarios_bloqueados WHERE bloqueador_id = ? AND bloqueado_id = ?`,
      [usuarioId, bloqueadoId]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: "Bloqueio não encontrado." });
    }

    return res.json({
      mensagem: "Usuário desbloqueado com sucesso.",
      bloqueado_id: bloqueadoId
    });
  } catch (error) {
    console.error("Erro ao desbloquear usuário:", error);
    return res.status(500).json({ erro: "Erro ao desbloquear usuário." });
  }
});

router.obterStatusBloqueio = obterStatusBloqueio;
router.setAnexoHandlers = setAnexoHandlers;

module.exports = router;