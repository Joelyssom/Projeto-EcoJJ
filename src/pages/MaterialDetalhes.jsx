function MaterialDetalhes({
  material,
  onVoltar,
  onInteresse
}) {

  if (!material) return null;

  return (
    <div className="page-container">

      <button
        className="back-button"
        onClick={onVoltar}
      >
        ← Voltar para materiais
      </button>

      <div className="detail-layout">

        <div className="detail-image">
          {material.imagem}
        </div>

        <div className="detail-content">

          <span className="badge">
            {material.categoria}
          </span>

          <h1>{material.material}</h1>

          <div className="detail-quantity">
            {material.quantidade}
          </div>

          <p>
            {material.descricao}
          </p>

          <div className="detail-info">

            <div>
              <span>Estado</span>
              <strong>{material.estado}</strong>
            </div>

            <div>
              <span>Localização</span>
              <strong>{material.localizacao}</strong>
            </div>

            <div>
              <span>Distância aproximada</span>
              <strong>{material.distancia}</strong>
            </div>

            <div>
              <span>Forma de coleta</span>
              <strong>{material.coleta}</strong>
            </div>

          </div>

          <div className="seller-card">

            <div className="seller-avatar">
              {material.tipoUsuario === "Empresa"
                ? "🏢"
                : "👤"}
            </div>

            <div>
              <strong>{material.usuario}</strong>

              <span>
                {material.tipoUsuario}

                {material.verificada &&
                  " · Empresa verificada"}
              </span>
            </div>

          </div>

          <button
            className="primary-button full-button"
            onClick={onInteresse}
          >
            Tenho interesse
          </button>

        </div>

      </div>

    </div>
  );
}

export default MaterialDetalhes;