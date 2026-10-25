const express = require("express");
const path = require("path");
const fs = require("fs");
const router = express.Router();

const db = require("../database");
const autenticarToken = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

// Categorias válidas aceitas pela aplicação
const CATEGORIAS_VALIDAS = [
  "Papel",
  "Plástico",
  "Vidro",
  "Metal",
  "Eletrônicos",
  "Outros"
];

// Helper para formatar o objeto de material para retorno consistente
function formatarMaterial(item) {
  const imagens = db
    .prepare("SELECT id, caminho, principal FROM material_imagens WHERE material_id = ? ORDER BY principal DESC, id ASC")
    .all(item.id);

  const imagemPrincipal =
    imagens.length > 0 ? imagens[0].caminho : null;

  return {
    id: item.id,
    titulo: item.titulo,
    material: item.titulo, // Compatibilidade com frontend existente
    categoria: item.categoria,
    quantidade: item.quantidade,
    estado: item.estado,
    descricao: item.descricao || "",
    localizacao: item.localizacao,
    latitude: item.latitude,
    longitude: item.longitude,
    forma_coleta: item.forma_coleta,
    coleta: item.forma_coleta, // Compatibilidade
    status: item.status,
    criadoEm: item.criadoEm,
    atualizadoEm: item.atualizadoEm,
    imagem: imagemPrincipal,
    imagens: imagens.map((img) => img.caminho),
    usuario_id: item.usuario_id,
    usuario: item.usuario_nome || "Usuário EcoJJ",
    tipoUsuario: item.usuario_tipo === "empresa" ? "Empresa" : "Pessoa",
    verificada: item.usuario_tipo === "empresa"
  };
}

// 1. Listar materiais disponíveis (com suporte a busca e filtros)
router.get("/", (req, res) => {
  try {
    const { categoria, busca, status = "disponivel" } = req.query;

    let sql = `
      SELECT m.*, u.nome AS usuario_nome, u.tipo AS usuario_tipo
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

    const stmt = db.prepare(sql);
    const materiais = stmt.all(...params);

    return res.json(materiais.map(formatarMaterial));
  } catch (error) {
    console.error("Erro ao listar materiais:", error);
    return res.status(500).json({ erro: "Erro ao consultar materiais." });
  }
});

// 2. Listar materiais anunciados pelo usuário logado
router.get("/meus", autenticarToken, (req, res) => {
  try {
    const sql = `
      SELECT m.*, u.nome AS usuario_nome, u.tipo AS usuario_tipo
      FROM materiais m
      JOIN usuarios u ON m.usuario_id = u.id
      WHERE m.usuario_id = ?
      ORDER BY m.criadoEm DESC
    `;
    const materiais = db.prepare(sql).all(req.usuario.id);
    return res.json(materiais.map(formatarMaterial));
  } catch (error) {
    console.error("Erro ao listar meus materiais:", error);
    return res.status(500).json({ erro: "Erro ao consultar seus materiais." });
  }
});

// 3. Obter detalhes de um material pelo ID
router.get("/:id", (req, res) => {
  try {
    const { id } = req.params;
    const sql = `
      SELECT m.*, u.nome AS usuario_nome, u.tipo AS usuario_tipo, u.email AS usuario_email, u.telefone AS usuario_telefone
      FROM materiais m
      JOIN usuarios u ON m.usuario_id = u.id
      WHERE m.id = ?
    `;
    const item = db.prepare(sql).get(id);

    if (!item) {
      return res.status(404).json({ erro: "Material não encontrado." });
    }

    return res.json(formatarMaterial(item));
  } catch (error) {
    console.error("Erro ao consultar detalhes do material:", error);
    return res.status(500).json({ erro: "Erro ao consultar material." });
  }
});

// 4. Criar novo anúncio de material (com suporte a upload de fotos)
router.post(
  "/",
  autenticarToken,
  (req, res, next) => {
    upload.array("imagens", 5)(req, res, (err) => {
      if (err) {
        return res.status(400).json({ erro: err.message });
      }
      next();
    });
  },
  (req, res) => {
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
        longitude
      } = req.body;

      const tituloFinal = (titulo || material || "").trim();
      const categoriaFinal = (categoria || "").trim();
      const quantidadeFinal = (quantidade || "").trim();
      const estadoFinal = (estado || "Bom").trim();
      const localizacaoFinal = (localizacao || "João Pessoa - PB").trim();
      const coletaFinal = (forma_coleta || coleta || "A combinar").trim();
      const descricaoFinal = (descricao || "").trim();

      if (!tituloFinal || !categoriaFinal || !quantidadeFinal) {
        // Se arquivos foram enviados, limpa-os antes de retornar erro
        if (req.files && req.files.length > 0) {
          req.files.forEach((f) => {
            try { fs.unlinkSync(f.path); } catch {}
          });
        }
        return res.status(400).json({
          erro: "Título/material, categoria e quantidade são obrigatórios."
        });
      }

      const latFinal = latitude ? parseFloat(latitude) : null;
      const lngFinal = longitude ? parseFloat(longitude) : null;

      const stmtMaterial = db.prepare(`
        INSERT INTO materiais (
          usuario_id, titulo, categoria, quantidade, estado,
          descricao, localizacao, latitude, longitude, forma_coleta
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const resultado = stmtMaterial.run(
        req.usuario.id,
        tituloFinal,
        categoriaFinal,
        quantidadeFinal,
        estadoFinal,
        descricaoFinal,
        localizacaoFinal,
        latFinal,
        lngFinal,
        coletaFinal
      );

      const novoMaterialId = Number(resultado.lastInsertRowid);

      // Salva imagens enviadas
      if (req.files && req.files.length > 0) {
        const stmtImagem = db.prepare(`
          INSERT INTO material_imagens (material_id, caminho, principal)
          VALUES (?, ?, ?)
        `);

        req.files.forEach((file, index) => {
          const caminhoRelativo = `/uploads/${file.filename}`;
          stmtImagem.run(novoMaterialId, caminhoRelativo, index === 0 ? 1 : 0);
        });
      }

      // Busca o registro completo formatado
      const criado = db
        .prepare(`
          SELECT m.*, u.nome AS usuario_nome, u.tipo AS usuario_tipo
          FROM materiais m
          JOIN usuarios u ON m.usuario_id = u.id
          WHERE m.id = ?
        `)
        .get(novoMaterialId);

      return res.status(201).json({
        mensagem: "Material anunciado com sucesso.",
        material: formatarMaterial(criado)
      });
    } catch (error) {
      console.error("Erro ao criar anúncio de material:", error);
      return res.status(500).json({ erro: "Erro interno ao cadastrar material." });
    }
  }
);

// 5. Atualizar material próprio
router.put("/:id", autenticarToken, (req, res) => {
  try {
    const { id } = req.params;
    const materialExistente = db
      .prepare("SELECT * FROM materiais WHERE id = ?")
      .get(id);

    if (!materialExistente) {
      return res.status(404).json({ erro: "Material não encontrado." });
    }

    if (materialExistente.usuario_id !== req.usuario.id) {
      return res.status(403).json({
        erro: "Acesso negado. Você só pode alterar seus próprios anúncios."
      });
    }

    const {
      titulo,
      categoria,
      quantidade,
      estado,
      descricao,
      localizacao,
      forma_coleta,
      status,
      latitude,
      longitude
    } = req.body;

    const stmt = db.prepare(`
      UPDATE materiais
      SET
        titulo = COALESCE(?, titulo),
        categoria = COALESCE(?, categoria),
        quantidade = COALESCE(?, quantidade),
        estado = COALESCE(?, estado),
        descricao = COALESCE(?, descricao),
        localizacao = COALESCE(?, localizacao),
        forma_coleta = COALESCE(?, forma_coleta),
        status = COALESCE(?, status),
        latitude = COALESCE(?, latitude),
        longitude = COALESCE(?, longitude),
        atualizadoEm = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    stmt.run(
      titulo ? titulo.trim() : null,
      categoria ? categoria.trim() : null,
      quantidade ? quantidade.trim() : null,
      estado ? estado.trim() : null,
      typeof descricao === "string" ? descricao.trim() : null,
      localizacao ? localizacao.trim() : null,
      forma_coleta ? forma_coleta.trim() : null,
      status ? status.trim() : null,
      latitude !== undefined ? parseFloat(latitude) : null,
      longitude !== undefined ? parseFloat(longitude) : null,
      id
    );

    const atualizado = db
      .prepare(`
        SELECT m.*, u.nome AS usuario_nome, u.tipo AS usuario_tipo
        FROM materiais m
        JOIN usuarios u ON m.usuario_id = u.id
        WHERE m.id = ?
      `)
      .get(id);

    return res.json({
      mensagem: "Material atualizado com sucesso.",
      material: formatarMaterial(atualizado)
    });
  } catch (error) {
    console.error("Erro ao atualizar material:", error);
    return res.status(500).json({ erro: "Erro ao atualizar material." });
  }
});

// 6. Excluir material próprio e limpar arquivos associados
router.delete("/:id", autenticarToken, (req, res) => {
  try {
    const { id } = req.params;
    const materialExistente = db
      .prepare("SELECT * FROM materiais WHERE id = ?")
      .get(id);

    if (!materialExistente) {
      return res.status(404).json({ erro: "Material não encontrado." });
    }

    if (materialExistente.usuario_id !== req.usuario.id) {
      return res.status(403).json({
        erro: "Acesso negado. Você só pode excluir seus próprios anúncios."
      });
    }

    // Busca imagens associadas para remover arquivos do disco
    const imagens = db
      .prepare("SELECT caminho FROM material_imagens WHERE material_id = ?")
      .all(id);

    imagens.forEach((img) => {
      try {
        const nomeArquivo = path.basename(img.caminho);
        const caminhoAbsoluto = path.join(__dirname, "..", "uploads", nomeArquivo);
        if (fs.existsSync(caminhoAbsoluto)) {
          fs.unlinkSync(caminhoAbsoluto);
        }
      } catch (errLimpeza) {
        console.warn("Aviso ao remover arquivo de imagem:", errLimpeza.message);
      }
    });

    db.prepare("DELETE FROM materiais WHERE id = ?").run(id);

    return res.json({ mensagem: "Anúncio excluído com sucesso." });
  } catch (error) {
    console.error("Erro ao excluir material:", error);
    return res.status(500).json({ erro: "Erro ao excluir material." });
  }
});

module.exports = router;
