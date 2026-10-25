const path = require("path");
const Database = require("better-sqlite3");

const dbPath = process.env.DB_PATH || path.join(__dirname, "ecojj.db");
const db = new Database(dbPath);

// Ativa verificação de integridade referencial no SQLite
db.pragma("foreign_keys = ON");

function inicializarBanco() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha TEXT NOT NULL,
      tipo TEXT NOT NULL,
      razaoSocial TEXT,
      cnpj TEXT,
      categoria TEXT,
      telefone TEXT,
      cidade TEXT,
      estado TEXT,
      bio TEXT,
      criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS materiais (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      titulo TEXT NOT NULL,
      categoria TEXT NOT NULL,
      quantidade TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'Bom',
      descricao TEXT,
      localizacao TEXT NOT NULL DEFAULT 'João Pessoa - PB',
      latitude REAL,
      longitude REAL,
      forma_coleta TEXT NOT NULL DEFAULT 'A combinar',
      status TEXT NOT NULL DEFAULT 'disponivel',
      criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
      atualizadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS material_imagens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_id INTEGER NOT NULL REFERENCES materiais(id) ON DELETE CASCADE,
      caminho TEXT NOT NULL,
      principal INTEGER NOT NULL DEFAULT 1,
      criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS interesses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_id INTEGER NOT NULL REFERENCES materiais(id) ON DELETE CASCADE,
      interessado_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      proposta_coleta TEXT,
      status TEXT NOT NULL DEFAULT 'aguardando',
      criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
      atualizadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS conversas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_id INTEGER REFERENCES materiais(id) ON DELETE SET NULL,
      anunciante_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      interessado_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS mensagens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversa_id INTEGER NOT NULL REFERENCES conversas(id) ON DELETE CASCADE,
      remetente_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      texto TEXT NOT NULL,
      lida INTEGER NOT NULL DEFAULT 0,
      criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS historico (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_id INTEGER REFERENCES materiais(id) ON DELETE SET NULL,
      titulo_material TEXT NOT NULL,
      doador_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      receptor_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'concluido',
      dataConclusao DATETIME DEFAULT CURRENT_TIMESTAMP,
      avaliacao INTEGER,
      comentario TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_materiais_usuario ON materiais(usuario_id);
    CREATE INDEX IF NOT EXISTS idx_materiais_categoria ON materiais(categoria);
    CREATE INDEX IF NOT EXISTS idx_materiais_status ON materiais(status);
    CREATE INDEX IF NOT EXISTS idx_imagens_material ON material_imagens(material_id);
    CREATE INDEX IF NOT EXISTS idx_interesses_material ON interesses(material_id);
    CREATE INDEX IF NOT EXISTS idx_interesses_interessado ON interesses(interessado_id);
    CREATE INDEX IF NOT EXISTS idx_conversas_participantes ON conversas(anunciante_id, interessado_id);
    CREATE INDEX IF NOT EXISTS idx_mensagens_conversa ON mensagens(conversa_id);
    CREATE INDEX IF NOT EXISTS idx_historico_participantes ON historico(doador_id, receptor_id);
  `);

  // Migrações incrementais para colunas adicionadas à tabela 'usuarios'
  const colunasUsuarios = db
    .prepare("PRAGMA table_info(usuarios)")
    .all()
    .map((col) => col.name);

  if (!colunasUsuarios.includes("telefone")) {
    db.exec("ALTER TABLE usuarios ADD COLUMN telefone TEXT;");
  }
  if (!colunasUsuarios.includes("cidade")) {
    db.exec("ALTER TABLE usuarios ADD COLUMN cidade TEXT;");
  }
  if (!colunasUsuarios.includes("estado")) {
    db.exec("ALTER TABLE usuarios ADD COLUMN estado TEXT;");
  }
  if (!colunasUsuarios.includes("bio")) {
    db.exec("ALTER TABLE usuarios ADD COLUMN bio TEXT;");
  }
}

inicializarBanco();

module.exports = db;
