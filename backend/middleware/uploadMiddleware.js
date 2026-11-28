const path = require("path");
const multer = require("multer");

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const tiposPermitidos = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
  const extensoesPermitidas = [".jpg", ".jpeg", ".png", ".webp"];

  const ext = path.extname(file.originalname).toLowerCase();

  if (tiposPermitidos.includes(file.mimetype) && extensoesPermitidas.includes(ext)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        "Formato de arquivo inválido. Permitido apenas imagens JPEG, PNG ou WebP."
      ),
      false
    );
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // Limite de 5MB
  }
});

module.exports = upload;