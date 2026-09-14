function Interesses() {

  return (
    <div className="page-container">

      <div className="page-title">

        <span className="badge">
          🤝 Negociações
        </span>

        <h1>Interesses</h1>

        <p>
          Gerencie os interesses recebidos e enviados.
        </p>

      </div>

      <div className="interest-list">

        <div className="interest-card">

          <div className="interest-icon">
            📦
          </div>

          <div className="interest-info">

            <strong>Papelão — 20 kg</strong>

            <span>
              Maria demonstrou interesse
            </span>

            <small>
              Forma de coleta: Buscar
            </small>

          </div>

          <div className="interest-actions">

            <button className="primary-small">
              Aceitar
            </button>

            <button className="danger-small">
              Recusar
            </button>

          </div>

        </div>

        <div className="interest-card">

          <div className="interest-icon">
            🧴
          </div>

          <div className="interest-info">

            <strong>Garrafas PET — 8 kg</strong>

            <span>
              Interesse enviado
            </span>

            <small>
              Aguardando resposta
            </small>

          </div>

          <span className="waiting">
            Aguardando
          </span>

        </div>

      </div>

    </div>
  );
}

export default Interesses;