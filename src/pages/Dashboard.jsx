import { useState } from "react";
import { materiais as mockMateriais } from "../data/mockData";

function Dashboard({ materiais = mockMateriais, onMaterialClick, onPublicar }) {
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("Todos");

  const filtrados = materiais.filter((item) => {

    const texto =
      item.material.toLowerCase().includes(busca.toLowerCase()) ||
      item.categoria.toLowerCase().includes(busca.toLowerCase());

    const filtroCategoria =
      categoria === "Todos" ||
      item.categoria === categoria;

    return texto && filtroCategoria;
  });

  return (
    <div className="page-container">

      <section className="dashboard-hero">

        <div>
          <span className="badge">
            ♻️ Marketplace de reaproveitamento
          </span>

          <h1>
            Encontre materiais.
            <br />
            <span>Faça a diferença.</span>
          </h1>

          <p>
            Encontre materiais próximos a você ou publique
            aquilo que pode ser reaproveitado.
          </p>
        </div>

        <div className="hero-action-card">
          <div className="hero-action-icon">📸</div>

          <h3>Tem um material?</h3>

          <p>
            Identifique com IA e publique em poucos passos.
          </p>

          <button
         className="primary-button"
         onClick={onPublicar}
>
  Identificar material
</button>
        </div>

      </section>

      <section className="search-section">

        <div className="search-box">
          🔍

          <input
            placeholder="O que você está procurando?"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>

        <div className="categories">

          {[
            "Todos",
            "Papel",
            "Plástico",
            "Vidro",
            "Metal",
            "Eletrônicos"
          ].map((cat) => (

            <button
              key={cat}
              className={categoria === cat ? "category active" : "category"}
              onClick={() => setCategoria(cat)}
            >
              {cat}
            </button>

          ))}

        </div>

      </section>

      <section className="section-header">

        <div>
          <h2>Materiais perto de você</h2>

          <p>
            Encontre materiais disponíveis para reaproveitamento.
          </p>
        </div>

        <span>
          {filtrados.length} resultados
        </span>

      </section>

      <section className="materials-grid">

        {filtrados.map((material) => (

          <article
            className="material-card"
            key={material.id}
            onClick={() => onMaterialClick(material)}
          >

            <div className="material-image">
              {material.imagem}
            </div>

            <div className="material-card-body">

              <div className="material-category">
                {material.categoria}
              </div>

              <h3>{material.material}</h3>

              <strong>{material.quantidade}</strong>

              <p>
                📍 {material.distancia} · {material.localizacao}
              </p>

              <div className="material-footer">

                <span>
                  {material.tipoUsuario === "Empresa"
                    ? "🏢"
                    : "👤"}{" "}
                  {material.usuario}

                  {material.verificada && (
                    <small> ✓ verificada</small>
                  )}
                </span>

                <span className="status">
                  Disponível
                </span>

              </div>

            </div>

          </article>

        ))}

      </section>

    </div>
  );
}

export default Dashboard;