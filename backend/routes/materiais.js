const express = require("express");
const path = require("path");
const fs = require("fs");
const cloudinary = require("cloudinary").v2;
const router = express.Router();

const { pool } = require("../database");
const autenticarToken = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

function enviarBufferParaCloudinary(buffer, pasta = "ecojj/materiais") {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: pasta,
        resource_type: "image",
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    stream.end(buffer);
  });
}

let uploadBufferHandler = enviarBufferParaCloudinary;

function setUploadHandler(fn) {
  uploadBufferHandler = fn || enviarBufferParaCloudinary;
}

const CATEGORIAS_VALIDAS = [
  "Papel",
  "Plástico",
  "Vidro",
  "Metal",
  "Eletrônicos",
  "Outros",
];

const ESTADOS_VALIDOS = ["Bom", "Regular", "Usado"];

function normalizarOpcaoValida(valor, opcoesValidas) {
  if (typeof valor !== "string") return "";
  const limpo = valor.trim().normalize("NFC");
  if (!limpo) return "";
  const encontrado = opcoesValidas.find(
    (op) => op.localeCompare(limpo, "pt-BR", { sensitivity: "base" }) === 0
  );
  return encontrado || "";
}

async function formatarMaterial(item) {
  const [imagens] = await pool.execute(
    `SELECT id, caminho, principal
     FROM material_imagens
     WHERE material_id = ?
     ORDER BY principal DESC, id ASC`,
    [item.id]
  );

  const imagemPrincipal = imagens.length ? imagens[0].caminho : null;

  return {
    id: item.id,
    titulo: item.titulo,
    material: item.titulo,
    categoria: item.categoria,
    quantidade: item.quantidade,
    estado: item.estado,
    descricao: item.descricao || "",
    localizacao: item.localizacao,
    latitude: item.latitude,
    longitude: item.longitude,
    forma_coleta: item.forma_coleta,
    coleta: item.forma_coleta,
    status: item.status,
    criadoEm: item.criadoEm,
    atualizadoEm: item.atualizadoEm,
    imagem: imagemPrincipal,
    imagens: imagens.map((img) => img.caminho),
    usuario_id: item.usuario_id,
    usuario: item.usuario_nome || "Usuário EcoJJ",
    usuario_foto: item.usuario_foto || null,
    tipoUsuario: item.usuario_tipo === "empresa" ? "Empresa" : "Pessoa",
    verificada: item.usuario_tipo === "empresa",
  };
}

// 1. Listar materiais com filtros
router.get("/", async (req, res) => {
  try {
    const { categoria, busca, status = "disponivel" } = req.query;

    let sql = `
      SELECT m.*, u.nome AS usuario_nome, u.tipo AS usuario_tipo, u.foto AS usuario_foto
      FROM materiais m
      JOIN usuarios u ON m.usuario_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (status && status !== "todos") {
      sql += " AND m.status = ?";
      params.push(status);
    }

    if (categoria && categoria !== "Todos") {
      sql += " AND m.categoria = ?";
      params.push(categoria);
    }

    if (busca && busca.trim()) {
      sql += " AND (LOWER(m.titulo) LIKE ? OR LOWER(m.descricao) LIKE ?)";
      const termo = `%${busca.trim().toLowerCase()}%`;
      params.push(termo, termo);
    }

    sql += " ORDER BY m.criadoEm DESC";

    const [materiais] = await pool.execute(sql, params);
    const resultado = await Promise.all(materiais.map(formatarMaterial));

    return res.json(resultado);
  } catch (error) {
    console.error("Erro ao listar materiais:", error);
    return res.status(500).json({ erro: "Erro ao consultar materiais." });
  }
});

// 2. Listar materiais do usuário logado
router.get("/meus", autenticarToken, async (req, res) => {
  try {
    const [materiais] = await pool.execute(
      `SELECT m.*, u.nome AS usuario_nome, u.tipo AS usuario_tipo, u.foto AS usuario_foto
       FROM materiais m
       JOIN usuarios u ON m.usuario_id = u.id
       WHERE m.usuario_id = ?
       ORDER BY m.criadoEm DESC`,
      [req.usuario.id]
    );

    const resultado = await Promise.all(materiais.map(formatarMaterial));
    return res.json(resultado);
  } catch (error) {
    console.error("Erro ao listar meus materiais:", error);
    return res.status(500).json({ erro: "Erro ao consultar seus materiais." });
  }
});

// 3. Consultar material por ID
router.get("/:id", async (req, res) => {
  try {
    const [materiais] = await pool.execute(
      `SELECT m.*, u.nome AS usuario_nome, u.tipo AS usuario_tipo, u.foto AS usuario_foto,
              u.email AS usuario_email, u.telefone AS usuario_telefone
       FROM materiais m
       JOIN usuarios u ON m.usuario_id = u.id
       WHERE m.id = ?
       LIMIT 1`,
      [req.params.id]
    );

    if (!materiais.length) {
      return res.status(404).json({ erro: "Material não encontrado." });
    }

    return res.json(await formatarMaterial(materiais[0]));
  } catch (error) {
    console.error("Erro ao consultar detalhes do material:", error);
    return res.status(500).json({ erro: "Erro ao consultar material." });
  }
});

// Middleware de upload
function receberImagens(req, res, next) {
  upload.array("imagens", 5)(req, res, (err) => {
    if (err) {
      return res.status(400).json({ erro: err.message });
    }
    next();
  });
}

// 4. Criar anúncio
router.post("/", autenticarToken, receberImagens, async (req, res) => {
  try {
    const {
      titulo,
      material,
      categoria,
      quantidade,
      estado,
      descricao,
      localizacao,
      forma_coleta,
      coleta,
      latitude,
      longitude,
    } = req.body;

    const arquivos = Array.isArray(req.files)
      ? req.files.filter((file) => file && file.buffer && file.buffer.length > 0)
      : [];

    if (arquivos.length === 0) {
      return res.status(400).json({
        erro: "A fotografia do material é obrigatória.",
      });
    }

    const tituloBruto = titulo !== undefined ? titulo : material;
    const tituloFinal = typeof tituloBruto === "string" ? tituloBruto.trim() : "";
    if (!tituloFinal) {
      return res.status(400).json({
        erro: "O nome do material é obrigatório.",
      });
    }

    const categoriaFinal = typeof categoria === "string" ? categoria.trim() : "";
    if (!categoriaFinal || !CATEGORIAS_VALIDAS.includes(categoriaFinal)) {
      return res.status(400).json({
        erro: "Selecione uma categoria válida para o material.",
      });
    }

    const quantidadeFinal =
      typeof quantidade === "string"
        ? quantidade.trim()
        : quantidade !== undefined && quantidade !== null
        ? String(quantidade).trim()
        : "";
    if (!quantidadeFinal) {
      return res.status(400).json({
        erro: "A quantidade aproximada é obrigatória.",
      });
    }

    const estadoFinal = typeof estado === "string" ? estado.trim() : "";
    if (!estadoFinal || !ESTADOS_VALIDOS.includes(estadoFinal)) {
      return res.status(400).json({
        erro: "O estado de conservação é obrigatório.",
      });
    }

    const coletaBruta = forma_coleta !== undefined ? forma_coleta : coleta;
    const coletaFinal = typeof coletaBruta === "string" ? coletaBruta.trim() : "";
    if (!coletaFinal) {
      return res.status(400).json({
        erro: "A forma de coleta ou entrega é obrigatória.",
      });
    }

    const temLatitude =
      latitude !== undefined && latitude !== null && String(latitude).trim() !== "";
    const temLongitude =
      longitude !== undefined && longitude !== null && String(longitude).trim() !== "";

    if (!temLatitude || !temLongitude) {
      return res.status(400).json({
        erro: "Selecione uma localização válida no mapa.",
      });
    }

    const latFinal = Number(latitude);
    const lngFinal = Number(longitude);

    if (
      !Number.isFinite(latFinal) ||
      !Number.isFinite(lngFinal) ||
      latFinal < -90 ||
      latFinal > 90 ||
      lngFinal < -180 ||
      lngFinal > 180 ||
      (latFinal === 0 && lngFinal === 0)
    ) {
      return res.status(400).json({ erro: "Latitude ou longitude inválida." });
    }

    const localizacaoFinal = typeof localizacao === "string" ? localizacao.trim() : "";
    if (!localizacaoFinal) {
      return res.status(400).json({
        erro: "O endereço da localização selecionada é obrigatório.",
      });
    }

    const descricaoFinal = typeof descricao === "string" ? descricao.trim() : "";

    const urlsEnviadas = [];

    for (const file of arquivos) {
      const uploadResult = await uploadBufferHandler(file.buffer);
      urlsEnviadas.push(uploadResult.secure_url);
    }

    const connection = await pool.getConnection();
    let novoMaterialId;

    try {
      await connection.beginTransaction();

      const [resultado] = await connection.execute(
        `INSERT INTO materiais (
          usuario_id, titulo, categoria, quantidade, estado,
          descricao, localizacao, latitude, longitude, forma_coleta
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.usuario.id,
          tituloFinal,
          categoriaFinal,
          quantidadeFinal,
          estadoFinal,
          descricaoFinal,
          localizacaoFinal,
          latFinal,
          lngFinal,
          coletaFinal,
        ]
      );

      novoMaterialId = resultado.insertId;

      for (const [index, urlImagem] of urlsEnviadas.entries()) {
        await connection.execute(
          `INSERT INTO material_imagens (material_id, caminho, principal)
           VALUES (?, ?, ?)`,
          [
            novoMaterialId,
            urlImagem,
            index === 0 ? 1 : 0,
          ]
        );
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const [criados] = await pool.execute(
      `SELECT m.*, u.nome AS usuario_nome, u.tipo AS usuario_tipo, u.foto AS usuario_foto
       FROM materiais m
       JOIN usuarios u ON m.usuario_id = u.id
       WHERE m.id = ?`,
      [novoMaterialId]
    );

    return res.status(201).json({
      mensagem: "Material anunciado com sucesso.",
      material: await formatarMaterial(criados[0]),
    });
  } catch (error) {
    console.error("Erro ao criar anúncio de material:", error);
    return res.status(500).json({ erro: "Erro interno ao cadastrar material." });
  }
});

// 5. Atualizar anúncio próprio (com suporte opcional a nova imagem via multipart/form-data)
router.put("/:id", autenticarToken, receberImagens, async (req, res) => {
  try {
    const materialId = Number(req.params.id);
    if (!Number.isInteger(materialId) || materialId <= 0) {
      return res.status(400).json({ erro: "ID do material inválido." });
    }

    const [registros] = await pool.execute(
      "SELECT * FROM materiais WHERE id = ? LIMIT 1",
      [materialId]
    );

    const materialExistente = registros[0];

    if (!materialExistente) {
      return res.status(404).json({ erro: "Material não encontrado." });
    }

    if (Number(materialExistente.usuario_id) !== Number(req.usuario.id)) {
      return res.status(403).json({
        erro: "Acesso negado. Você só pode alterar seus próprios anúncios.",
      });
    }

    const {
      titulo,
      material,
      categoria,
      quantidade,
      estado,
      descricao,
      localizacao,
      forma_coleta,
      coleta,
      status,
      latitude,
      longitude,
    } = req.body || {};

    const tituloBruto = titulo !== undefined ? titulo : material;
    const tituloFinal =
      tituloBruto !== undefined
        ? typeof tituloBruto === "string"
          ? tituloBruto.trim()
          : ""
        : null;
    if (tituloFinal !== null && !tituloFinal) {
      return res.status(400).json({ erro: "O nome do material é obrigatório." });
    }

    const categoriaFinal =
      categoria !== undefined
        ? normalizarOpcaoValida(categoria, CATEGORIAS_VALIDAS)
        : null;
    if (categoriaFinal !== null && !categoriaFinal) {
      return res.status(400).json({
        erro: "Selecione uma categoria válida para o material.",
      });
    }

    const quantidadeFinal =
      quantidade !== undefined
        ? typeof quantidade === "string"
          ? quantidade.trim()
          : quantidade !== null
          ? String(quantidade).trim()
          : ""
        : null;
    if (quantidadeFinal !== null && !quantidadeFinal) {
      return res.status(400).json({
        erro: "A quantidade aproximada é obrigatória.",
      });
    }

    const estadoFinal =
      estado !== undefined
        ? normalizarOpcaoValida(estado, ESTADOS_VALIDOS)
        : null;
    if (estadoFinal !== null && !estadoFinal) {
      return res.status(400).json({
        erro: "O estado de conservação é obrigatório.",
      });
    }

    const coletaBruta = forma_coleta !== undefined ? forma_coleta : coleta;
    const coletaFinal =
      coletaBruta !== undefined
        ? typeof coletaBruta === "string"
          ? coletaBruta.trim()
          : ""
        : null;
    if (coletaFinal !== null && !coletaFinal) {
      return res.status(400).json({
        erro: "A forma de coleta ou entrega é obrigatória.",
      });
    }

    let latFinal = null;
    let lngFinal = null;
    const temLatitude =
      latitude !== undefined && latitude !== null && String(latitude).trim() !== "";
    const temLongitude =
      longitude !== undefined && longitude !== null && String(longitude).trim() !== "";

    if (temLatitude || temLongitude) {
      if (!temLatitude || !temLongitude) {
        return res.status(400).json({ erro: "Latitude ou longitude inválida." });
      }
      latFinal = Number(latitude);
      lngFinal = Number(longitude);
      if (
        !Number.isFinite(latFinal) ||
        !Number.isFinite(lngFinal) ||
        latFinal < -90 ||
        latFinal > 90 ||
        lngFinal < -180 ||
        lngFinal > 180 ||
        (latFinal === 0 && lngFinal === 0)
      ) {
        return res.status(400).json({ erro: "Latitude ou longitude inválida." });
      }
    }

    const localizacaoFinal =
      localizacao !== undefined
        ? typeof localizacao === "string"
          ? localizacao.trim()
          : ""
        : null;
    if (localizacaoFinal !== null && !localizacaoFinal) {
      return res.status(400).json({
        erro: "O endereço da localização selecionada é obrigatório.",
      });
    }

    const arquivos = Array.isArray(req.files)
      ? req.files.filter((file) => file && file.buffer && file.buffer.length > 0)
      : [];

    const urlsEnviadas = [];
    if (arquivos.length > 0) {
      try {
        for (const file of arquivos) {
          const uploadResult = await uploadBufferHandler(file.buffer);
          urlsEnviadas.push(uploadResult.secure_url);
        }
      } catch (uploadError) {
        console.error("Erro no upload de imagem ao atualizar material:", {
          id: materialId,
          usuarioId: req.usuario?.id,
          message: uploadError?.message,
          stack: uploadError?.stack,
        });
        return res.status(502).json({
          erro: "Não foi possível enviar a nova imagem do material. Tente novamente ou salve mantendo a foto atual.",
        });
      }
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await connection.execute(
        `UPDATE materiais SET
          titulo = COALESCE(?, titulo),
          categoria = COALESCE(?, categoria),
          quantidade = COALESCE(?, quantidade),
          estado = COALESCE(?, estado),
          descricao = COALESCE(?, descricao),
          localizacao = COALESCE(?, localizacao),
          forma_coleta = COALESCE(?, forma_coleta),
          status = COALESCE(?, status),
          latitude = COALESCE(?, latitude),
          longitude = COALESCE(?, longitude)
         WHERE id = ?`,
        [
          tituloFinal,
          categoriaFinal,
          quantidadeFinal,
          estadoFinal,
          typeof descricao === "string" ? descricao.trim() : null,
          localizacaoFinal,
          coletaFinal,
          typeof status === "string" && status.trim() ? status.trim() : null,
          latFinal,
          lngFinal,
          materialId,
        ]
      );

      // Só substitui as imagens se o usuário enviou novas; caso contrário preserva as atuais
      if (urlsEnviadas.length > 0) {
        await connection.execute(
          "DELETE FROM material_imagens WHERE material_id = ?",
          [materialId]
        );
        for (const [index, urlImagem] of urlsEnviadas.entries()) {
          await connection.execute(
            `INSERT INTO material_imagens (material_id, caminho, principal)
             VALUES (?, ?, ?)`,
            [materialId, urlImagem, index === 0 ? 1 : 0]
          );
        }
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const [atualizados] = await pool.execute(
      `SELECT m.*, u.nome AS usuario_nome, u.tipo AS usuario_tipo, u.foto AS usuario_foto
       FROM materiais m
       JOIN usuarios u ON m.usuario_id = u.id
       WHERE m.id = ?`,
      [materialId]
    );

    return res.json({
      mensagem: "Material atualizado com sucesso.",
      material: await formatarMaterial(atualizados[0]),
    });
  } catch (error) {
    console.error("Erro ao atualizar material:", {
      id: req.params?.id,
      usuarioId: req.usuario?.id,
      message: error?.message,
      code: error?.code,
      sqlMessage: error?.sqlMessage,
      stack: error?.stack,
    });
    return res.status(500).json({ erro: "Erro ao atualizar material." });
  }
});

// 6. Excluir anúncio próprio e arquivos locais legados (se existirem)
router.delete("/:id", autenticarToken, async (req, res) => {
  try {
    const { id } = req.params;

    const [registros] = await pool.execute(
      "SELECT * FROM materiais WHERE id = ? LIMIT 1",
      [id]
    );

    const materialExistente = registros[0];

    if (!materialExistente) {
      return res.status(404).json({ erro: "Material não encontrado." });
    }

    if (Number(materialExistente.usuario_id) !== Number(req.usuario.id)) {
      return res.status(403).json({
        erro: "Acesso negado. Você só pode excluir seus próprios anúncios.",
      });
    }

    const [imagens] = await pool.execute(
      "SELECT caminho FROM material_imagens WHERE material_id = ?",
      [id]
    );

    await pool.execute("DELETE FROM materiais WHERE id = ?", [id]);

    for (const img of imagens) {
      if (img.caminho && /^https?:\/\//i.test(img.caminho)) {
        continue;
      }

      try {
        const nomeArquivo = path.basename(img.caminho);
        const caminhoAbsoluto = path.join(
          __dirname,
          "..",
          "uploads",
          nomeArquivo
        );

        if (fs.existsSync(caminhoAbsoluto)) {
          fs.unlinkSync(caminhoAbsoluto);
        }
      } catch (error) {
        console.warn("Aviso ao remover imagem:", error.message);
      }
    }

    return res.json({ mensagem: "Anúncio excluído com sucesso." });
  } catch (error) {
    console.error("Erro ao excluir material:", error);
    return res.status(500).json({ erro: "Erro ao excluir material." });
  }
});

router.setUploadHandler = setUploadHandler;

module.exports = router;