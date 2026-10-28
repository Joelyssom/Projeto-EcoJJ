
require("dotenv").config();

const mysql = require("mysql2/promise");

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "ecojj",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
});

async function inicializarBanco() {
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
        criadoEm DATETIME DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB
    `);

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
        lida TINYINT NOT NULL DEFAULT 0,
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

    await connection.query(`
      CREATE TABLE IF NOT EXISTS historico (
        id INT AUTO_INCREMENT PRIMARY KEY,
        material_id INT NULL,
        titulo_material VARCHAR(255) NOT NULL,
        doador_id INT NOT NULL,
        receptor_id INT NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'concluido',
        dataConclusao DATETIME DEFAULT CURRENT_TIMESTAMP,
        avaliacao INT NULL,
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

    console.log("Banco MySQL EcoJJ inicializado com sucesso.");
  } finally {
    connection.release();
  }
}

module.exports = { pool, inicializarBanco };
