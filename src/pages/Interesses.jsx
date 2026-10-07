import { useState } from "react";

function Interesses({ interesses: interessesIniciais }) {
  const [lista, setLista] = useState(
    interessesIniciais || [
      {
        id: 1,
        material: "Papelão — 20 kg",
        solicitante: "Maria demonstrou interesse",
        coleta: "Buscar",
        status: "recebido",
        icone: "📦"
      },
      {
        id: 2,
        material: "Garrafas PET — 8 kg",
        solicitante: "Interesse enviado",
        coleta: "Posso entregar",
        status: "aguardando",
        icone: "🧴"
      }
    ]
  );

  function aceitar(id) {
    setLista(
      lista.map((item) =>
        item.id === id ? { ...item, status: "aceito" } : item
      )
    );
  }

  function recusar(id) {
    setLista(
      lista.map((item) =>
        item.id === id ? { ...item, status: "recusado" } : item
      )
    );
  }

  return (
    <div className="page-container">
      <div className="page-title">
        <span className="badge">🤝 Negociações</span>

        <h1>Interesses</h1>

        <p>Gerencie os interesses recebidos e enviados.</p>
      </div>

      <div className="interest-list">
        {lista.map((item) => (
          <div className="interest-card" key={item.id}>
            <div className="interest-icon">
              {item.icone || "♻️"}
            </div>

            <div className="interest-info">
              <strong>{item.material}</strong>

              <span>{item.solicitante}</span>

              <small>Forma de coleta: {item.coleta || "A combinar"}</small>
            </div>

            {item.status === "recebido" && (
              <div className="interest-actions">
                <button
                  type="button"
                  className="primary-small"
                  onClick={() => aceitar(item.id)}
                >
                  Aceitar
                </button>

                <button
                  type="button"
                  className="danger-small"
                  onClick={() => recusar(item.id)}
                >
                  Recusar
                </button>
              </div>
            )}

            {item.status === "aguardando" && (
              <span className="waiting">Aguardando</span>
            )}

            {item.status === "aceito" && (
              <span className="status">✓ Aceito</span>
            )}

            {item.status === "recusado" && (
              <span style={{ color: "var(--danger)", fontWeight: "bold" }}>
                ✕ Recusado
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default Interesses;