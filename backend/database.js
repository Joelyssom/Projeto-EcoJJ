require("dotenv").config();

const path = require("path");
let pool;
let inicializarBanco;

// Se DB_PATH estiver definido ou DB_DRIVER for sqlite, inicializa com better-sqlite3 (modo testes/local isolado)
const usarSqlite = Boolean(process.env.DB_PATH || process.env.DB_DRIVER === "sqlite");

if (usarSqlite) {
  const Database = require("better-sqlite3");
  const dbPath = process.env.DB_PATH || path.join(__dirname, "ecojj.db");
  const sqliteDb = new Database(dbPath);
  sqliteDb.pragma("foreign_keys = ON");

  function traduzirSql(sql) {
    let s = sql;
    // Substituições de funções específicas de data/hora do MySQL para SQLite
    s = s.replace(/DATE_ADD\(NOW\(\),\s*INTERVAL\s*10\s*MINUTE\)/gi, "datetime('now', '+10 minutes', 'localtime')");
    s = s.replace(/DATE_SUB\(NOW\(\),\s*INTERVAL\s*1\s*MINUTE\)/gi, "datetime('now', '-1 minute', 'localtime')");
    s = s.replace(/NOW\(\)/gi, "datetime('now', 'localtime')");
    s = s.replace(/\s*FOR\s+UPDATE/gi, "");
    return s;
  }

  async function execute(sql, params = []) {
    const s = traduzirSql(sql);
    const stmt = sqliteDb.prepare(s);
    if (/^\s*SELECT/i.test(s)) {
      const rows = stmt.all(...params);
      return [rows, []];
    } else {
      const info = stmt.run(...params);
      return [{ insertId: Number(info.lastInsertRowid), affectedRows: info.changes }, []];
    }
  }

  async function query(sql, params = []) {
    return execute(sql, params);
  }

  pool = {
    execute,
    query,
    getConnection: async () => ({
      query: (s, p) => execute(s, p),
      execute: (s, p) => execute(s, p),
      beginTransaction: async () => {
        try { sqliteDb.exec("BEGIN"); } catch {}
      },
      commit: async () => {
        try { sqliteDb.exec("COMMIT"); } catch {}
      },
      rollback: async () => {
        try { sqliteDb.exec("ROLLBACK"); } catch {}
      },
      release: () => {},
    }),
    close: () => sqliteDb.close(),
    end: () => sqliteDb.close(),
    _rawDb: sqliteDb,
  };

  inicializarBanco = async function () {
    sqliteDb.exec(`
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
        foto TEXT,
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
        tipo TEXT NOT NULL DEFAULT 'texto',
        anexo_url TEXT,
        anexo_public_id TEXT,
        anexo_resource_type TEXT,
        anexo_nome TEXT,
        anexo_mime TEXT,
        anexo_tamanho INTEGER,
        lida INTEGER NOT NULL DEFAULT 0,
        editada INTEGER NOT NULL DEFAULT 0,
        editadaEm DATETIME,
        cancelada INTEGER NOT NULL DEFAULT 0,
        canceladaEm DATETIME,
        criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS mensagens_ocultas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mensagem_id INTEGER NOT NULL REFERENCES mensagens(id) ON DELETE CASCADE,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(mensagem_id, usuario_id)
      );

      CREATE TABLE IF NOT EXISTS usuarios_bloqueados (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bloqueador_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        bloqueado_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(bloqueador_id, bloqueado_id)
      );

      CREATE TABLE IF NOT EXISTS conversas_ocultas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        conversa_id INTEGER NOT NULL REFERENCES conversas(id) ON DELETE CASCADE,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(conversa_id, usuario_id)
      );

      CREATE TABLE IF NOT EXISTS recuperacao_senha (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        codigo_hash TEXT NOT NULL,
        expira_em DATETIME NOT NULL,
        tentativas INTEGER NOT NULL DEFAULT 0,
        criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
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

      CREATE INDEX IF NOT EXISTS idx_recuperacao_usuario ON recuperacao_senha (usuario_id);
      CREATE INDEX IF NOT EXISTS idx_historico_participantes ON historico (doador_id, receptor_id);
      CREATE INDEX IF NOT EXISTS idx_materiais_usuario ON materiais(usuario_id);
      CREATE INDEX IF NOT EXISTS idx_materiais_categoria ON materiais(categoria);
      CREATE INDEX IF NOT EXISTS idx_materiais_status ON materiais(status);
      CREATE INDEX IF NOT EXISTS idx_imagens_material ON material_imagens(material_id);
      CREATE INDEX IF NOT EXISTS idx_interesses_material ON interesses(material_id);
      CREATE INDEX IF NOT EXISTS idx_interesses_interessado ON interesses(interessado_id);
      CREATE INDEX IF NOT EXISTS idx_conversas_participantes ON conversas(anunciante_id, interessado_id);
      CREATE INDEX IF NOT EXISTS idx_mensagens_conversa ON mensagens(conversa_id);
      CREATE INDEX IF NOT EXISTS idx_mensagens_ocultas_usuario ON mensagens_ocultas(usuario_id, mensagem_id);
      CREATE INDEX IF NOT EXISTS idx_bloqueios_bloqueador ON usuarios_bloqueados(bloqueador_id);
      CREATE INDEX IF NOT EXISTS idx_bloqueios_bloqueado ON usuarios_bloqueados(bloqueado_id);
      CREATE INDEX IF NOT EXISTS idx_conversas_ocultas_usuario ON conversas_ocultas(usuario_id, conversa_id);
    `);

    // Migração segura caso a tabela mensagens já exista sem as colunas de edição/cancelamento
    const colunasMensagens = sqliteDb.prepare("PRAGMA table_info(mensagens)").all().map((c) => c.name);
    if (!colunasMensagens.includes("editada")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN editada INTEGER NOT NULL DEFAULT 0");
    }
    if (!colunasMensagens.includes("editadaEm")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN editadaEm DATETIME");
    }
    if (!colunasMensagens.includes("cancelada")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN cancelada INTEGER NOT NULL DEFAULT 0");
    }
    if (!colunasMensagens.includes("canceladaEm")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN canceladaEm DATETIME");
    }
    if (!colunasMensagens.includes("tipo")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN tipo TEXT NOT NULL DEFAULT 'texto'");
    }
    if (!colunasMensagens.includes("anexo_url")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN anexo_url TEXT");
    }
    if (!colunasMensagens.includes("anexo_public_id")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN anexo_public_id TEXT");
    }
    if (!colunasMensagens.includes("anexo_resource_type")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN anexo_resource_type TEXT");
    }
    if (!colunasMensagens.includes("anexo_nome")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN anexo_nome TEXT");
    }
    if (!colunasMensagens.includes("anexo_mime")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN anexo_mime TEXT");
    }
    if (!colunasMensagens.includes("anexo_tamanho")) {
      sqliteDb.exec("ALTER TABLE mensagens ADD COLUMN anexo_tamanho INTEGER");
    }
  };

  inicializarBanco();
} else {
  const mysql = require("mysql2/promise");

  const dbHost = process.env.DB_HOST || "localhost";
  const dbPort = Number(process.env.DB_PORT || 3306);
  const dbUser = process.env.DB_USER || "root";
  const dbPassword = process.env.DB_PASSWORD || "";
  const dbName = process.env.DB_NAME || "ecojj";

  const usarSsl =
    process.env.DB_SSL === "true" ||
    dbHost.includes("tidbcloud.com");

  const sslConfig = usarSsl
    ? { minVersion: "TLSv1.2", rejectUnauthorized: true }
    : undefined;

  pool = mysql.createPool({
    host: dbHost,
    port: dbPort,
    user: dbUser,
    password: dbPassword,
    database: dbName,
    ssl: sslConfig,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: true,
  });

  pool.close = pool.end;

  inicializarBanco = async function () {
    // Garante que o banco de dados exista antes de abrir conexões pelo pool (essencial no TiDB Cloud)
    const nomeSeguro = dbName.replace(/[^a-zA-Z0-9_]/g, "");
    const bootstrapConn = await mysql.createConnection({
      host: dbHost,
      port: dbPort,
      user: dbUser,
      password: dbPassword,
      ssl: sslConfig,
    });

    try {
      await bootstrapConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${nomeSeguro}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    } finally {
      await bootstrapConn.end();
    }

    const connection = await pool.getConnection();

    try {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS usuarios (
          id INT AUTO_INCREMENT PRIMARY KEY,
          nome VARCHAR(255) NOT NULL,
          email VARCHAR(255) NOT NULL UNIQUE,
          senha VARCHAR(255) NOT NULL,
          tipo VARCHAR(50) NOT NULL,
          razaoSocial VARCHAR(255),
          cnpj VARCHAR(30),
          categoria VARCHAR(100),
          telefone VARCHAR(30),
          cidade VARCHAR(150),
          estado VARCHAR(100),
          bio TEXT,
          foto VARCHAR(500),
          criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB
      `);

      // Garante a coluna foto caso a tabela usuarios já exista sem ela
      const [colunasFoto] = await connection.query(
        `SHOW COLUMNS FROM usuarios LIKE 'foto'`
      );
      if (colunasFoto.length === 0) {
        await connection.query(
          `ALTER TABLE usuarios ADD COLUMN foto VARCHAR(500) AFTER bio`
        );
      }

      await connection.query(`
        CREATE TABLE IF NOT EXISTS materiais (
          id INT AUTO_INCREMENT PRIMARY KEY,
          usuario_id INT NOT NULL,
          titulo VARCHAR(255) NOT NULL,
          categoria VARCHAR(100) NOT NULL,
          quantidade VARCHAR(100) NOT NULL,
          estado VARCHAR(100) NOT NULL DEFAULT 'Bom',
          descricao TEXT,
          localizacao VARCHAR(255) NOT NULL DEFAULT 'João Pessoa - PB',
          latitude DOUBLE,
          longitude DOUBLE,
          forma_coleta VARCHAR(100) NOT NULL DEFAULT 'A combinar',
          status VARCHAR(50) NOT NULL DEFAULT 'disponivel',
          criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
          atualizadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
            ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_materiais_usuario (usuario_id),
          INDEX idx_materiais_categoria (categoria),
          INDEX idx_materiais_status (status),
          CONSTRAINT fk_materiais_usuario
            FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS material_imagens (
          id INT AUTO_INCREMENT PRIMARY KEY,
          material_id INT NOT NULL,
          caminho VARCHAR(500) NOT NULL,
          principal TINYINT NOT NULL DEFAULT 1,
          criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_imagens_material (material_id),
          CONSTRAINT fk_imagens_material
            FOREIGN KEY (material_id) REFERENCES materiais(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS interesses (
          id INT AUTO_INCREMENT PRIMARY KEY,
          material_id INT NOT NULL,
          interessado_id INT NOT NULL,
          proposta_coleta TEXT,
          status VARCHAR(50) NOT NULL DEFAULT 'aguardando',
          criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
          atualizadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
            ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_interesses_material (material_id),
          INDEX idx_interesses_interessado (interessado_id),
          CONSTRAINT fk_interesses_material
            FOREIGN KEY (material_id) REFERENCES materiais(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_interesses_usuario
            FOREIGN KEY (interessado_id) REFERENCES usuarios(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS conversas (
          id INT AUTO_INCREMENT PRIMARY KEY,
          material_id INT NULL,
          anunciante_id INT NOT NULL,
          interessado_id INT NOT NULL,
          criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_conversas_participantes
            (anunciante_id, interessado_id),
          CONSTRAINT fk_conversas_material
            FOREIGN KEY (material_id) REFERENCES materiais(id)
            ON DELETE SET NULL,
          CONSTRAINT fk_conversas_anunciante
            FOREIGN KEY (anunciante_id) REFERENCES usuarios(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_conversas_interessado
            FOREIGN KEY (interessado_id) REFERENCES usuarios(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS mensagens (
          id INT AUTO_INCREMENT PRIMARY KEY,
          conversa_id INT NOT NULL,
          remetente_id INT NOT NULL,
          texto TEXT NOT NULL,
          tipo VARCHAR(20) NOT NULL DEFAULT 'texto',
          anexo_url VARCHAR(1000) NULL,
          anexo_public_id VARCHAR(255) NULL,
          anexo_resource_type VARCHAR(30) NULL,
          anexo_nome VARCHAR(255) NULL,
          anexo_mime VARCHAR(150) NULL,
          anexo_tamanho INT NULL,
          lida TINYINT NOT NULL DEFAULT 0,
          editada TINYINT NOT NULL DEFAULT 0,
          editadaEm DATETIME NULL,
          cancelada TINYINT NOT NULL DEFAULT 0,
          canceladaEm DATETIME NULL,
          criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_mensagens_conversa (conversa_id),
          CONSTRAINT fk_mensagens_conversa
            FOREIGN KEY (conversa_id) REFERENCES conversas(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_mensagens_remetente
            FOREIGN KEY (remetente_id) REFERENCES usuarios(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      const colunasMensagens = [
        { nome: "tipo", sql: "ADD COLUMN tipo VARCHAR(20) NOT NULL DEFAULT 'texto' AFTER texto" },
        { nome: "anexo_url", sql: "ADD COLUMN anexo_url VARCHAR(1000) NULL AFTER tipo" },
        { nome: "anexo_public_id", sql: "ADD COLUMN anexo_public_id VARCHAR(255) NULL AFTER anexo_url" },
        { nome: "anexo_resource_type", sql: "ADD COLUMN anexo_resource_type VARCHAR(30) NULL AFTER anexo_public_id" },
        { nome: "anexo_nome", sql: "ADD COLUMN anexo_nome VARCHAR(255) NULL AFTER anexo_resource_type" },
        { nome: "anexo_mime", sql: "ADD COLUMN anexo_mime VARCHAR(150) NULL AFTER anexo_nome" },
        { nome: "anexo_tamanho", sql: "ADD COLUMN anexo_tamanho INT NULL AFTER anexo_mime" },
        { nome: "editada", sql: "ADD COLUMN editada TINYINT NOT NULL DEFAULT 0 AFTER lida" },
        { nome: "editadaEm", sql: "ADD COLUMN editadaEm DATETIME NULL AFTER editada" },
        { nome: "cancelada", sql: "ADD COLUMN cancelada TINYINT NOT NULL DEFAULT 0 AFTER editadaEm" },
        { nome: "canceladaEm", sql: "ADD COLUMN canceladaEm DATETIME NULL AFTER cancelada" },
      ];
      for (const col of colunasMensagens) {
        const [existe] = await connection.query(`SHOW COLUMNS FROM mensagens LIKE '${col.nome}'`);
        if (existe.length === 0) {
          await connection.query(`ALTER TABLE mensagens ${col.sql}`);
        }
      }

      await connection.query(`
        CREATE TABLE IF NOT EXISTS mensagens_ocultas (
          id INT AUTO_INCREMENT PRIMARY KEY,
          mensagem_id INT NOT NULL,
          usuario_id INT NOT NULL,
          criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_mensagem_usuario_oculta (mensagem_id, usuario_id),
          INDEX idx_mensagens_ocultas_usuario (usuario_id, mensagem_id),
          CONSTRAINT fk_ocultas_mensagem
            FOREIGN KEY (mensagem_id) REFERENCES mensagens(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_ocultas_usuario
            FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS usuarios_bloqueados (
          id INT AUTO_INCREMENT PRIMARY KEY,
          bloqueador_id INT NOT NULL,
          bloqueado_id INT NOT NULL,
          criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_bloqueio_unico (bloqueador_id, bloqueado_id),
          INDEX idx_bloqueios_bloqueador (bloqueador_id),
          INDEX idx_bloqueios_bloqueado (bloqueado_id),
          CONSTRAINT fk_bloqueio_bloqueador
            FOREIGN KEY (bloqueador_id) REFERENCES usuarios(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_bloqueio_bloqueado
            FOREIGN KEY (bloqueado_id) REFERENCES usuarios(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS conversas_ocultas (
          id INT AUTO_INCREMENT PRIMARY KEY,
          conversa_id INT NOT NULL,
          usuario_id INT NOT NULL,
          criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_conversa_usuario_oculta (conversa_id, usuario_id),
          INDEX idx_conversas_ocultas_usuario (usuario_id, conversa_id),
          CONSTRAINT fk_conversas_ocultas_conversa
            FOREIGN KEY (conversa_id) REFERENCES conversas(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_conversas_ocultas_usuario
            FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS historico (
          id INT AUTO_INCREMENT PRIMARY KEY,
          material_id INT NULL,
          titulo_material VARCHAR(255) NOT NULL,
          doador_id INT NOT NULL,
          receptor_id INT NOT NULL,
          status VARCHAR(50) NOT NULL DEFAULT 'concluido',
          dataConclusao DATETIME DEFAULT CURRENT_TIMESTAMP,
          avaliacao INT,
          comentario TEXT,
          INDEX idx_historico_participantes (doador_id, receptor_id),
          CONSTRAINT fk_historico_material
            FOREIGN KEY (material_id) REFERENCES materiais(id)
            ON DELETE SET NULL,
          CONSTRAINT fk_historico_doador
            FOREIGN KEY (doador_id) REFERENCES usuarios(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_historico_receptor
            FOREIGN KEY (receptor_id) REFERENCES usuarios(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      // Tabela usada para recuperar a senha por código enviado por email.
      await connection.query(`
        CREATE TABLE IF NOT EXISTS recuperacao_senha (
          id INT AUTO_INCREMENT PRIMARY KEY,
          usuario_id INT NOT NULL,
          codigo_hash VARCHAR(64) NOT NULL,
          expira_em DATETIME NOT NULL,
          tentativas INT NOT NULL DEFAULT 0,
          criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_recuperacao_usuario (usuario_id),
          CONSTRAINT fk_recuperacao_usuario
            FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      console.log("Banco MySQL EcoJJ inicializado com sucesso.");
    } finally {
      connection.release();
    }
  };
}

module.exports = {
  pool,
  inicializarBanco,
  close: () => pool.end && pool.end(),
};