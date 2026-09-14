function Historico() {

  return (
    <div className="page-container">

      <div className="page-title">

        <span className="badge">
          📋 Histórico
        </span>

        <h1>Meu histórico</h1>

        <p>
          Acompanhe seus materiais e negociações.
        </p>

      </div>

      <div className="history-card">

        <div className="history-icon">
          📦
        </div>

        <div>
          <strong>Papelão — 20 kg</strong>

          <span>
            Coleta concluída
          </span>

          <small>
            Setembro de 2026
          </small>
        </div>

        <span className="completed">
          ✓ Concluído
        </span>

      </div>

      <div className="history-card">

        <div className="history-icon">
          🧴
        </div>

        <div>
          <strong>Garrafas PET — 8 kg</strong>

          <span>
            Publicação encerrada
          </span>

          <small>
            Agosto de 2026
          </small>
        </div>

        <span className="completed">
          ✓ Concluído
        </span>

      </div>

    </div>
  );
}

export default Historico;