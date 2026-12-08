const express = require("express");
const bcrypt = require("bcryptjs");
const path = require("path");
const fs = require("fs");
const cloudinary = require("cloudinary").v2;

const router = express.Router();

const { pool } = require("../database");
const autenticarToken = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");
const chatRoutes = require("./chat");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

function enviarFotoPerfilParaCloudinary(buffer, pasta = "ecojj/perfis") {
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

function receberFotoPerfil(req, res, next) {
  upload.single("foto")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ erro: err.message });
    }
    next();
  });
}

// Campos do perfil próprio do usuário (incluindo a foto)
const SQL_PERFIL = `
  SELECT
    id, nome, email, tipo, razaoSocial, cnpj,
    categoria, telefone, cidade, estado, bio, foto, criadoEm
  FROM usuarios
`;

// Campos estritamente públicos para visualização de perfil por terceiros
const SQL_PERFIL_PUBLICO = `
  SELECT
    id, nome, tipo, razaoSocial, categoria, cidade, estado, bio, foto, criadoEm
  FROM usuarios
`;

// 1. Obter perfil e estatísticas
router.get("/perfil", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);

    const [usuarios] = await pool.execute(
      `${SQL_PERFIL} WHERE id = ?`,
      [usuarioId]
    );

    if (usuarios.length === 0) {
      return res.status(404).json({
        erro: "Usuário não encontrado."
      });
    }

    const [publicacoes] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM materiais
       WHERE usuario_id = ?`,
      [usuarioId]
    );

    const [coletas] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM historico
       WHERE doador_id = ? OR receptor_id = ?`,
      [usuarioId, usuarioId]
    );

    const [avaliacoes] = await pool.execute(
      `SELECT ROUND(AVG(avaliacao), 1) AS media
       FROM historico
       WHERE (doador_id = ? OR receptor_id = ?)
         AND avaliacao IS NOT NULL`,
      [usuarioId, usuarioId]
    );

    const media = avaliacoes[0].media;

    return res.json({
      usuario: usuarios[0],
      estatisticas: {
        publicacoes: Number(publicacoes[0].total),
        coletas: Number(coletas[0].total),
        avaliacao: media !== null ? Number(media) : 5.0
      }
    });
  } catch (error) {
    console.error("Erro ao obter perfil:", error);

    return res.status(500).json({
      erro: "Erro ao consultar perfil."
    });
  }
});

// 1.5 Upload da foto de perfil para o Cloudinary
router.post("/foto", autenticarToken, receberFotoPerfil, async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        erro: "Envie uma imagem de perfil válida."
      });
    }

    const usuarioId = Number(req.usuario.id);
    const resultadoUpload = await enviarFotoPerfilParaCloudinary(req.file.buffer);
    const urlFoto = resultadoUpload.secure_url;

    await pool.execute(
      "UPDATE usuarios SET foto = ? WHERE id = ?",
      [urlFoto, usuarioId]
    );

    const [atualizados] = await pool.execute(
      `${SQL_PERFIL} WHERE id = ?`,
      [usuarioId]
    );

    return res.json({
      mensagem: "Foto de perfil atualizada com sucesso.",
      foto: urlFoto,
      usuario: atualizados[0]
    });
  } catch (error) {
    console.error("Erro ao enviar foto de perfil:", error);

    return res.status(500).json({
      erro: "Erro ao salvar foto de perfil."
    });
  }
});

// 2. Atualizar informações do perfil
router.put("/perfil", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);

    const {
      nome,
      telefone,
      cidade,
      estado,
      bio,
      razaoSocial,
      categoria,
      foto
    } = req.body || {};
    if (
      nome !== undefined &&
      (typeof nome !== "string" || !nome.trim())
    ) {
      return res.status(400).json({
        erro: "O nome não pode ser vazio."
      });
    }

    const [usuarios] = await pool.execute(
      "SELECT tipo FROM usuarios WHERE id = ?",
      [usuarioId]
    );

    if (usuarios.length === 0) {
      return res.status(404).json({
        erro: "Usuário não encontrado."
      });
    }

    const tipoUsuario = usuarios[0].tipo;

    const limparTexto = (valor) => {
      if (typeof valor !== "string") return null;
      return valor.trim() || null;
    };

    await pool.execute(
      `UPDATE usuarios
       SET
          nome = COALESCE(?, nome),
          telefone = COALESCE(?, telefone),
          cidade = COALESCE(?, cidade),
          estado = COALESCE(?, estado),
          bio = COALESCE(?, bio),
          razaoSocial = COALESCE(?, razaoSocial),
          categoria = COALESCE(?, categoria),
          foto = COALESCE(?, foto)
       WHERE id = ?`,
      [
        nome !== undefined ? nome.trim() : null,
        telefone !== undefined ? limparTexto(telefone) : null,
        cidade !== undefined ? limparTexto(cidade) : null,
        estado !== undefined ? limparTexto(estado) : null,
        bio !== undefined ? limparTexto(bio) : null,
        tipoUsuario === "empresa" && razaoSocial !== undefined
          ? limparTexto(razaoSocial)
          : null,
        tipoUsuario === "empresa" && categoria !== undefined
          ? limparTexto(categoria)
          : null,
        foto !== undefined ? foto : null,
        usuarioId
      ]
    );

    const [atualizados] = await pool.execute(
      `${SQL_PERFIL} WHERE id = ?`,
      [usuarioId]
    );

    return res.json({
      mensagem: "Perfil atualizado com sucesso.",
      usuario: atualizados[0]
    });
  } catch (error) {
    console.error("Erro ao atualizar perfil:", error);

    return res.status(500).json({
      erro: "Erro ao atualizar dados do perfil."
    });
  }
});

// 3. Alterar senha
router.post("/alterar-senha", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);
    const { senhaAtual, novaSenha } = req.body;

    if (
      typeof senhaAtual !== "string" ||
      !senhaAtual ||
      typeof novaSenha !== "string" ||
      !novaSenha
    ) {
      return res.status(400).json({
        erro: "Informe a senha atual e a nova senha."
      });
    }

    if (novaSenha.length < 6) {
      return res.status(400).json({
        erro: "A nova senha deve ter no mínimo 6 caracteres."
      });
    }

    const [usuarios] = await pool.execute(
      "SELECT senha FROM usuarios WHERE id = ?",
      [usuarioId]
    );

    if (usuarios.length === 0) {
      return res.status(404).json({
        erro: "Usuário não encontrado."
      });
    }

    const senhaValida = await bcrypt.compare(
      senhaAtual,
      usuarios[0].senha
    );

    if (!senhaValida) {
      return res.status(401).json({
        erro: "Senha atual incorreta."
      });
    }

    const novaHash = await bcrypt.hash(novaSenha, 10);

    await pool.execute(
      "UPDATE usuarios SET senha = ? WHERE id = ?",
      [novaHash, usuarioId]
    );

    return res.json({
      mensagem: "Senha alterada com sucesso."
    });
  } catch (error) {
    console.error("Erro ao alterar senha:", error);

    return res.status(500).json({
      erro: "Erro ao atualizar senha."
    });
  }
});

// 4. Exportar dados pessoais (LGPD)
router.get("/meus-dados", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);

    const [perfis] = await pool.execute(
      `${SQL_PERFIL} WHERE id = ?`,
      [usuarioId]
    );

    if (perfis.length === 0) {
      return res.status(404).json({
        erro: "Usuário não encontrado."
      });
    }

    const [publicacoes] = await pool.execute(
      "SELECT * FROM materiais WHERE usuario_id = ?",
      [usuarioId]
    );

    const [interesses] = await pool.execute(
      "SELECT * FROM interesses WHERE interessado_id = ?",
      [usuarioId]
    );

    const [transacoes] = await pool.execute(
      `SELECT * FROM historico
       WHERE doador_id = ? OR receptor_id = ?`,
      [usuarioId, usuarioId]
    );

    return res.json({
      termo: "Exportação de Dados Pessoais (LGPD Art. 18, V)",
      geradoEm: new Date().toISOString(),
      titular: perfis[0],
      publicacoes,
      interesses,
      transacoes
    });
  } catch (error) {
    console.error("Erro ao exportar dados:", error);

    return res.status(500).json({
      erro: "Erro ao gerar exportação de dados."
    });
  }
});

// 5. Excluir conta e dados associados
router.delete("/conta", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);
    const { senha } = req.body;

    if (typeof senha !== "string" || !senha) {
      return res.status(400).json({
        erro: "Informe sua senha para confirmar a exclusão da conta."
      });
    }

    const [usuarios] = await pool.execute(
      "SELECT senha FROM usuarios WHERE id = ?",
      [usuarioId]
    );

    if (usuarios.length === 0) {
      return res.status(404).json({
        erro: "Usuário não encontrado."
      });
    }

    const senhaCorreta = await bcrypt.compare(
      senha,
      usuarios[0].senha
    );

    if (!senhaCorreta) {
      return res.status(401).json({
        erro: "Senha incorreta. Não foi possível excluir a conta."
      });
    }

    const [imagens] = await pool.execute(
      `SELECT mi.caminho
       FROM material_imagens mi
       JOIN materiais m ON mi.material_id = m.id
       WHERE m.usuario_id = ?`,
      [usuarioId]
    );

    const [resultado] = await pool.execute(
      "DELETE FROM usuarios WHERE id = ?",
      [usuarioId]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        erro: "Usuário não encontrado."
      });
    }

    const pastaUploads = path.resolve(__dirname, "..", "uploads");

    for (const imagem of imagens) {
      if (imagem.caminho && /^https?:\/\//i.test(imagem.caminho)) {
        continue;
      }

      try {
        const nomeArquivo = path.basename(imagem.caminho);
        const caminhoAbsoluto = path.resolve(
          pastaUploads,
          nomeArquivo
        );

        if (
          path.dirname(caminhoAbsoluto) === pastaUploads &&
          fs.existsSync(caminhoAbsoluto) &&
          fs.statSync(caminhoAbsoluto).isFile()
        ) {
          fs.unlinkSync(caminhoAbsoluto);
        }
      } catch (erroArquivo) {
        console.error(
          "Não foi possível remover uma imagem:",
          erroArquivo.message
        );
      }
    }

    return res.json({
      mensagem: "Sua conta e todos os dados associados foram excluídos com sucesso."
    });
  } catch (error) {
    console.error("Erro ao excluir conta:", error);

    return res.status(500).json({
      erro: "Erro ao excluir conta."
    });
  }
});

// 6. Obter perfil público completo de um usuário (sem expor dados privados)
router.get("/:id/publico", autenticarToken, async (req, res) => {
  try {
    const usuarioId = Number(req.params.id);

    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      return res.status(400).json({ erro: "ID de usuário inválido." });
    }

    const [usuarios] = await pool.execute(
      `${SQL_PERFIL_PUBLICO} WHERE id = ?`,
      [usuarioId]
    );

    if (usuarios.length === 0) {
      return res.status(404).json({ erro: "Usuário não encontrado." });
    }

    const usuarioPublico = usuarios[0];

    const [publicacoes] = await pool.execute(
      `SELECT COUNT(*) AS total FROM materiais WHERE usuario_id = ?`,
      [usuarioId]
    );

    const [coletas] = await pool.execute(
      `SELECT COUNT(*) AS total FROM historico WHERE doador_id = ? OR receptor_id = ?`,
      [usuarioId, usuarioId]
    );

    const [avaliacoes] = await pool.execute(
      `SELECT ROUND(AVG(avaliacao), 1) AS media FROM historico WHERE (doador_id = ? OR receptor_id = ?) AND avaliacao IS NOT NULL`,
      [usuarioId, usuarioId]
    );

    const [materiaisBrutos] = await pool.execute(
      `SELECT m.*
       FROM materiais m
       WHERE m.usuario_id = ?
       ORDER BY m.criadoEm DESC`,
      [usuarioId]
    );

    const materiais = await Promise.all(
      materiaisBrutos.map(async (item) => {
        const [imagens] = await pool.execute(
          `SELECT id, caminho, principal
           FROM material_imagens
           WHERE material_id = ?
           ORDER BY principal DESC, id ASC`,
          [item.id]
        );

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
          imagem: imagens.length ? imagens[0].caminho : null,
          imagens: imagens.map((img) => img.caminho),
          usuario_id: item.usuario_id,
          usuario: usuarioPublico.nome || "Usuário EcoJJ",
          usuario_foto: usuarioPublico.foto || null,
          tipoUsuario: usuarioPublico.tipo === "empresa" ? "Empresa" : "Pessoa",
          verificada: usuarioPublico.tipo === "empresa",
        };
      })
    );

    const media = avaliacoes[0].media;
    const bloqueio = await chatRoutes.obterStatusBloqueio(
      pool,
      req.usuario.id,
      usuarioId
    );

    return res.json({
      usuario: usuarioPublico,
      estatisticas: {
        publicacoes: Number(publicacoes[0].total),
        coletas: Number(coletas[0].total),
        avaliacao: media !== null ? Number(media) : 5.0
      },
      materiais,
      bloqueio
    });
  } catch (error) {
    console.error("Erro ao buscar perfil público:", error);
    return res.status(500).json({ erro: "Erro ao consultar perfil público." });
  }
});

module.exports = router;