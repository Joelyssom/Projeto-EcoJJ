const path = require("path");
const multer = require("multer");

const MB = 1024 * 1024;

const LIMITES_CATEGORIA = {
  imagem: 10 * MB,
  gif: 10 * MB,
  video: 30 * MB,
  documento: 10 * MB, // Compatível com o limite de 10 MB para arquivos raw no plano gratuito do Cloudinary
};

const MAX_UPLOAD_BYTES = Math.max(...Object.values(LIMITES_CATEGORIA));

const FORMATOS_PERMITIDOS = {
  ".jpg": { mimes: ["image/jpeg", "image/jpg"], categoria: "imagem", tipo: "imagem" },
  ".jpeg": { mimes: ["image/jpeg", "image/jpg"], categoria: "imagem", tipo: "imagem" },
  ".png": { mimes: ["image/png"], categoria: "imagem", tipo: "imagem" },
  ".webp": { mimes: ["image/webp"], categoria: "imagem", tipo: "imagem" },
  ".gif": { mimes: ["image/gif"], categoria: "gif", tipo: "gif" },
  ".mp4": { mimes: ["video/mp4"], categoria: "video", tipo: "video" },
  ".webm": { mimes: ["video/webm"], categoria: "video", tipo: "video" },
  ".mov": { mimes: ["video/quicktime"], categoria: "video", tipo: "video" },
  ".pdf": { mimes: ["application/pdf"], categoria: "documento", tipo: "documento" },
  ".txt": { mimes: ["text/plain"], categoria: "documento", tipo: "documento" },
  ".doc": { mimes: ["application/msword"], categoria: "documento", tipo: "documento" },
  ".docx": {
    mimes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    categoria: "documento",
    tipo: "documento",
  },
  ".xls": { mimes: ["application/vnd.ms-excel"], categoria: "documento", tipo: "documento" },
  ".xlsx": {
    mimes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    categoria: "documento",
    tipo: "documento",
  },
  ".ppt": { mimes: ["application/vnd.ms-powerpoint"], categoria: "documento", tipo: "documento" },
  ".pptx": {
    mimes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
    categoria: "documento",
    tipo: "documento",
  },
};

function temPrefixo(buffer, bytes, offset = 0) {
  if (!buffer || buffer.length < offset + bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buffer[offset + i] !== bytes[i]) return false;
  }
  return true;
}

function verificarConteudoReal(buffer, ext) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return false;

  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return temPrefixo(buffer, [0xff, 0xd8, 0xff]);
    case ".png":
      return temPrefixo(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case ".webp":
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
        buffer.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case ".gif": {
      const header = buffer.subarray(0, 6).toString("ascii");
      return header === "GIF87a" || header === "GIF89a";
    }
    case ".mp4":
      return buffer.length >= 8 && buffer.subarray(4, 8).toString("ascii") === "ftyp";
    case ".mov": {
      if (buffer.length < 8) return false;
      const atom = buffer.subarray(4, 8).toString("ascii");
      return ["ftyp", "moov", "mdat", "wide", "free"].includes(atom);
    }
    case ".webm":
      return temPrefixo(buffer, [0x1a, 0x45, 0xdf, 0xa3]);
    case ".pdf":
      return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
    case ".txt": {
      // Rejeita arquivos binários (com bytes nulos) ou assinaturas executáveis comuns
      if (buffer.includes(0x00)) return false;
      const inicio = buffer.subarray(0, 4).toString("ascii");
      if (inicio.startsWith("MZ") || inicio === "\x7fELF") return false;
      return true;
    }
    case ".doc":
    case ".xls":
    case ".ppt":
      return temPrefixo(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case ".docx":
    case ".xlsx":
    case ".pptx":
      return (
        temPrefixo(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
        temPrefixo(buffer, [0x50, 0x4b, 0x05, 0x06])
      );
    default:
      return false;
  }
}

function sanitizarNomeArquivo(nomeOriginal) {
  const base = path.basename(String(nomeOriginal || "arquivo"));
  const limpo = base
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  if (!limpo) return "arquivo";
  return limpo.slice(0, 150);
}

/**
 * Valida extensão, MIME type, correspondência entre ambos, conteúdo real (magic bytes) e tamanho por categoria.
 */
function validarAnexoChat(file) {
  if (!file || !file.buffer) {
    return { valido: false, erro: "Nenhum arquivo válido foi enviado." };
  }

  const ext = path.extname(file.originalname || "").toLowerCase();
  const regra = FORMATOS_PERMITIDOS[ext];
  if (!regra) {
    return {
      valido: false,
      erro: "Formato de arquivo não permitido no chat.",
    };
  }

  const mime = String(file.mimetype || "").toLowerCase().split(";")[0].trim();
  if (!regra.mimes.includes(mime)) {
    return {
      valido: false,
      erro: "O tipo MIME informado não corresponde à extensão do arquivo.",
    };
  }

  if (!verificarConteudoReal(file.buffer, ext)) {
    return {
      valido: false,
      erro: "O conteúdo do arquivo não corresponde ao formato declarado ou está corrompido.",
    };
  }

  const limite = LIMITES_CATEGORIA[regra.categoria];
  if (file.size > limite || file.buffer.length > limite) {
    const limiteMb = Math.round(limite / MB);
    return {
      valido: false,
      erro: `O arquivo excede o limite de ${limiteMb} MB permitido para esta categoria.`,
    };
  }

  const resourceType =
    regra.categoria === "video"
      ? "video"
      : regra.categoria === "documento"
      ? "raw"
      : "image";

  return {
    valido: true,
    ext,
    mime,
    tipo: regra.tipo,
    categoria: regra.categoria,
    resourceType,
    nomeSeguro: sanitizarNomeArquivo(file.originalname),
    tamanho: file.buffer.length,
  };
}

const chatUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
  },
});

module.exports = {
  chatUpload,
  validarAnexoChat,
  sanitizarNomeArquivo,
  LIMITES_CATEGORIA,
  FORMATOS_PERMITIDOS,
};
