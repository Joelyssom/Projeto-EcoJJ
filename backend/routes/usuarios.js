const express = require("express");
const bcrypt = require("bcryptjs");
const path = require("path");
const fs = require("fs");
const router = express.Router();

const db = require("../database");
const autenticarToken = require("../middleware/authMiddleware");

// 1. Obter perfil com estatísticas calculadas a partir do banco real
router.get("/perfil", autenticarToken, (req, res) => {
  try {
    const usuarioId = req.usuario.id;

    const usuario = db
      .prepare(`
        SELECT id, nome, email, tipo, razaoSocial, cnpj, categoria, telefone, cidade, estado, bio, criadoEm
        FROM usuarios
        WHERE id = ?
      `)
      .get(usuarioId);

    if (!usuario) {
      return res.status(404).json({ erro: "Usuário não encontrado." });
    }

    // Calcula estatísticas reais
    const contagemPublicacoes = db
      .prepare("SELECT COUNT(*) AS total FROM materiais WHERE usuario_id = ?")
      .get(usuarioId).total;

    const contagemColetas = db
      .prepare("SELECT COUNT(*) AS total FROM historico WHERE doador_id = ? OR receptor_id = ?")
      .get(usuarioId, usuarioId).total;

    const mediaObj = db
      .prepare("SELECT ROUND(AVG(avaliacao), 1) AS media FROM historico WHERE (doador_id = ? OR receptor_id = ?) AND avaliacao IS NOT NULL")
      .get(usuarioId, usuarioId);

    const mediaAvaliacao = mediaObj && mediaObj.media ? Number(mediaObj.media) : null;

    return res.json({
      usuario,
      estatisticas: {
        publicacoes: contagemPublicacoes,
        coletas: contagemColetas,
        avaliacao: mediaAvaliacao !== null ? mediaAvaliacao : 5.0
      }
    });
  } catch (error) {
    console.error("Erro ao obter perfil do usuário:", error);
    return res.status(500).json({ erro: "Erro ao consultar perfil." });
  }
});

// 2. Atualizar informações permitidas do perfil
router.put("/perfil", autenticarToken, (req, res) => {
  try {
    const usuarioId = req.usuario.id;
    const {
      nome,
      telefone,
      cidade,
      estado,
      bio,
      razaoSocial,
      categoria
    } = req.body;

    if (nome !== undefined && (!nome || typeof nome !== "string" || !nome.trim())) {
      return res.status(400).json({ erro: "O nome não pode ser vazio." });
    }

    const usuarioAtual = db
      .prepare("SELECT * FROM usuarios WHERE id = ?")
      .get(usuarioId);

    if (!usuarioAtual) {
      return res.status(404).json({ erro: "Usuário não encontrado." });
    }

    const stmt = db.prepare(`
      UPDATE usuarios
      SET
        nome = COALESCE(?, nome),
        telefone = COALESCE(?, telefone),
        cidade = COALESCE(?, cidade),
        estado = COALESCE(?, estado),
        bio = COALESCE(?, bio),
        razaoSocial = COALESCE(?, razaoSocial),
        categoria = COALESCE(?, categoria)
      WHERE id = ?
    `);

    stmt.run(
      nome ? nome.trim() : null,
      telefone !== undefined ? (telefone ? telefone.trim() : null) : null,
      cidade !== undefined ? (cidade ? cidade.trim() : null) : null,
      estado !== undefined ? (estado ? estado.trim() : null) : null,
      bio !== undefined ? (bio ? bio.trim() : null) : null,
      usuarioAtual.tipo === "empresa" && razaoSocial ? razaoSocial.trim() : null,
      usuarioAtual.tipo === "empresa" && categoria ? categoria.trim() : null,
      usuarioId
    );

    const atualizado = db
      .prepare(`
        SELECT id, nome, email, tipo, razaoSocial, cnpj, categoria, telefone, cidade, estado, bio, criadoEm
        FROM usuarios
        WHERE id = ?
      `)
      .get(usuarioId);

    return res.json({
      mensagem: "Perfil atualizado com sucesso.",
      usuario: atualizado
    });
  } catch (error) {
    console.error("Erro ao atualizar perfil:", error);
    return res.status(500).json({ erro: "Erro ao atualizar dados do perfil." });
  }
});

// 3. Alteração segura de senha
router.post("/alterar-senha", autenticarToken, async (req, res) => {
  try {
    const usuarioId = req.usuario.id;
    const { senhaAtual, novaSenha } = req.body;

    if (!senhaAtual || !novaSenha) {
      return res.status(400).json({ erro: "Informe a senha atual e a nova senha." });
    }

    if (typeof novaSenha !== "string" || novaSenha.length < 6) {
      return res.status(400).json({ erro: "A nova senha deve ter no mínimo 6 caracteres." });
    }

    const usuario = db.prepare("SELECT senha FROM usuarios WHERE id = ?").get(usuarioId);
    if (!usuario) {
      return res.status(404).json({ erro: "Usuário não encontrado." });
    }

    const valida = await bcrypt.compare(senhaAtual, usuario.senha);
    if (!valida) {
      return res.status(401).json({ erro: "Senha atual incorreta." });
    }

    const novaHash = await bcrypt.hash(novaSenha, 10);
    db.prepare("UPDATE usuarios SET senha = ? WHERE id = ?").run(novaHash, usuarioId);

    return res.json({ mensagem: "Senha alterada com sucesso." });
  } catch (error) {
    console.error("Erro ao alterar senha:", error);
    return res.status(500).json({ erro: "Erro ao atualizar senha." });
  }
});

// 4. LGPD - Portabilidade de dados (exportação de todos os dados do titular)
router.get("/meus-dados", autenticarToken, (req, res) => {
  try {
    const usuarioId = req.usuario.id;

    const perfil = db
      .prepare(`
        SELECT id, nome, email, tipo, razaoSocial, cnpj, categoria, telefone, cidade, estado, bio, criadoEm
        FROM usuarios WHERE id = ?
      `)
      .get(usuarioId);

    const publicacoes = db
      .prepare("SELECT * FROM materiais WHERE usuario_id = ?")
      .all(usuarioId);

    const interesses = db
      .prepare("SELECT * FROM interesses WHERE interessado_id = ?")
      .all(usuarioId);

    const transacoes = db
      .prepare("SELECT * FROM historico WHERE doador_id = ? OR receptor_id = ?")
      .all(usuarioId, usuarioId);

    return res.json({
      termo: "Exportação de Dados Pessoais (LGPD Art. 18, V)",
      geradoEm: new Date().toISOString(),
      titular: perfil,
      publicacoes,
      interesses,
      transacoes
    });
  } catch (error) {
    console.error("Erro ao exportar dados LGPD:", error);
    return res.status(500).json({ erro: "Erro ao gerar exportação de dados." });
  }
});

// 5. LGPD - Direito à exclusão da conta e dados
router.delete("/conta", autenticarToken, async (req, res) => {
  try {
    const usuarioId = req.usuario.id;
    const { senha } = req.body;

    if (!senha) {
      return res.status(400).json({ erro: "Informe sua senha para confirmar a exclusão da conta." });
    }

    const usuario = db.prepare("SELECT senha FROM usuarios WHERE id = ?").get(usuarioId);
    if (!usuario) {
      return res.status(404).json({ erro: "Usuário não encontrado." });
    }

    const senhaCorreta = await bcrypt.compare(senha, usuario.senha);
    if (!senhaCorreta) {
      return res.status(401).json({ erro: "Senha incorreta. Não foi possível excluir a conta." });
    }

    // Busca imagens de materiais criados pelo usuário para limpeza segura
    const imagens = db
      .prepare(`
        SELECT mi.caminho
        FROM material_imagens mi
        JOIN materiais m ON mi.material_id = m.id
        WHERE m.usuario_id = ?
      `)
      .all(usuarioId);

    imagens.forEach((img) => {
      try {
        const nomeArquivo = path.basename(img.caminho);
        const caminhoAbsoluto = path.join(__dirname, "..", "uploads", nomeArquivo);
        if (fs.existsSync(caminhoAbsoluto)) {
          fs.unlinkSync(caminhoAbsoluto);
        }
      } catch {}
    });

    // Exclui usuário (tabelas dependentes serão limpas por CASCADE)
    db.prepare("DELETE FROM usuarios WHERE id = ?").run(usuarioId);

    return res.json({
      mensagem: "Sua conta e todos os dados associados foram excluídos com sucesso."
    });
  } catch (error) {
    console.error("Erro ao excluir conta LGPD:", error);
    return res.status(500).json({ erro: "Erro ao excluir conta." });
  }
});

module.exports = router;
