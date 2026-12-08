import { useState } from "react";
import MapaMateriais from "../components/MapaMateriais";
import LinkPerfilUsuario from "../components/LinkPerfilUsuario";
import { getImageUrl } from "../services/api";

function Dashboard({
  materiais = [],
  carregando = false,
  onMaterialClick,
  onPublicar,
  onAbrirPerfil
}) {
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("Todos");
  const [modoVisualizacao, setModoVisualizacao] = useState("grade"); // 'grade' ou 'mapa'

  const filtrados = materiais.filter((item) => {
    const nomeOuDesc =
      (item.titulo || item.material || "").toLowerCase();
    const desc = (item.descricao || "").toLowerCase();
    const termoBusca = busca.toLowerCase().trim();

    const textoOk =
      !termoBusca ||
      nomeOuDesc.includes(termoBusca) ||
      desc.includes(termoBusca) ||
      (item.categoria && item.categoria.toLowerCase().includes(termoBusca));

    const categoriaOk =
      categoria === "Todos" || item.categoria === categoria;

    return textoOk && categoriaOk;
  });

  // Cálculo do Impacto Coletivo Global baseado nos materiais cadastrados na plataforma
  const totalMateriaisGlobal = materiais.length;
  const impactoGlobal = {
    co2: (totalMateriaisGlobal * 0.5).toFixed(1),
    agua: (totalMateriaisGlobal * 1.2).toFixed(1),
    residuos: (totalMateriaisGlobal * 1.0).toFixed(1)
  };

  return (
    <div className="page-container">
      <section className="dashboard-hero">
        <div>
          <span className="badge">♻️ Marketplace de reaproveitamento</span>

          <h1>
            Encontre materiais.
            <br />
            <span>Faça a diferença.</span>
          </h1>

          <p>
            Conecte-se com pessoas e empresas em João Pessoa e Região para doar, coletar e reaproveitar materiais recicláveis.
          </p>
        </div>

        <div className="hero-action-card">
          <div className="hero-action-icon">📸</div>

          <h3>Tem um material?</h3>

          <p>Fotografe, identifique com IA e anuncie gratuitamente na rede.</p>

          <button className="primary-button" onClick={onPublicar}>
            Publicar material
          </button>
        </div>
      </section>

      {/* SEÇÃO DE IMPACTO COLETIVO DA COMUNIDADE */}
      <section style={{ background: "linear-gradient(135deg, #e8f5e9 0%, #f1f8e9 100%)", padding: "20px 25px", borderRadius: "16px", border: "1px solid #c8e6c9", margin: "25px 0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "20px" }}>
        <div>
          <h3 style={{ color: "#2e7d32", fontSize: "18px", marginBottom: "4px" }}>🌱 Impacto Coletivo em João Pessoa e Região</h3>
          <p style={{ fontSize: "13px", color: "var(--text-light)", margin: 0 }}>
            Veja o que a nossa comunidade já ajudou a preservar através do EcoJJ:
          </p>
        </div>
        <div style={{ display: "flex", gap: "25px", flexWrap: "wrap" }}>
          <div style={{ textAlign: "center" }}>
            <span style={{ display: "block", fontSize: "18px", fontWeight: "bold", color: "#2e7d32" }}>{impactoGlobal.co2} kg</span>
            <span style={{ fontSize: "11px", color: "var(--text-light)", textTransform: "uppercase" }}>CO₂ Evitado</span>
          </div>
          <div style={{ textAlign: "center" }}>
            <span style={{ display: "block", fontSize: "18px", fontWeight: "bold", color: "#1565c0" }}>{impactoGlobal.agua} L</span>
            <span style={{ fontSize: "11px", color: "var(--text-light)", textTransform: "uppercase" }}>Água Poupada</span>
          </div>
          <div style={{ textAlign: "center" }}>
            <span style={{ display: "block", fontSize: "18px", fontWeight: "bold", color: "#e65100" }}>{impactoGlobal.residuos} kg</span>
            <span style={{ fontSize: "11px", color: "var(--text-light)", textTransform: "uppercase" }}>Resíduos Reciclados</span>
          </div>
        </div>
      </section>

      <section className="search-section">
        <div className="search-box">
          🔍
          <input
            placeholder="Buscar por caixas, garrafas, sucata, cobre, vidros..."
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
            "Eletrônicos",
            "Outros"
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

      <section className="section-header" style={{ alignItems: "center" }}>
        <div>
          <h2>Materiais disponíveis em João Pessoa e Região</h2>
          <p>
            Anúncios reais cadastrados no banco de dados.
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <div
            style={{
              display: "flex",
              background: "white",
              borderRadius: "8px",
              border: "1px solid var(--border)",
              overflow: "hidden"
            }}
          >
            <button
              type="button"
              onClick={() => setModoVisualizacao("grade")}
              style={{
                padding: "8px 14px",
                border: "none",
                background: modoVisualizacao === "grade" ? "var(--primary)" : "transparent",
                color: modoVisualizacao === "grade" ? "white" : "var(--text)",
                fontWeight: "bold",
                fontSize: "13px",
                cursor: "pointer"
              }}
            >
              📋 Grade ({filtrados.length})
            </button>

            <button
              type="button"
              onClick={() => setModoVisualizacao("mapa")}
              style={{
                padding: "8px 14px",
                border: "none",
                background: modoVisualizacao === "mapa" ? "var(--primary)" : "transparent",
                color: modoVisualizacao === "mapa" ? "white" : "var(--text)",
                fontWeight: "bold",
                fontSize: "13px",
                cursor: "pointer"
              }}
            >
              🗺️ Ver no Mapa
            </button>
          </div>
        </div>
      </section>

      {carregando ? (
        <div style={{ textAlign: "center", padding: "50px 20px", color: "var(--text-light)" }}>
          <div style={{ fontSize: "28px", marginBottom: "10px" }}>⏳</div>
          Carregando materiais do banco de dados...
        </div>
      ) : modoVisualizacao === "mapa" ? (
        <MapaMateriais
          materiais={filtrados}
          onMaterialClick={onMaterialClick}
        />
      ) : filtrados.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "50px 20px",
            background: "white",
            borderRadius: "14px",
            border: "1px solid var(--border)",
            margin: "20px 0"
          }}
        >
          <div style={{ fontSize: "40px", marginBottom: "12px" }}>📦</div>
          <h3>Nenhum material encontrado</h3>
          <p style={{ color: "var(--text-light)", maxWidth: "400px", margin: "8px auto 20px" }}>
            Não encontramos nenhum anúncio para a busca ou filtro selecionado. Seja o primeiro a anunciar!
          </p>
          <button className="primary-button" onClick={onPublicar}>
            Publicar novo material
          </button>
        </div>
      ) : (
        <section className="materials-grid">
          {filtrados.map((item) => {
            const fotoUrl = item.imagem ? getImageUrl(item.imagem) : null;
            
            // Tratamento robusto da foto do usuário no card da listagem
            const rawFotoCard = item.usuario_foto || item.avatar || item.usuario_imagem;
            const fotoUsuarioCardUrl = rawFotoCard 
              ? (rawFotoCard.startsWith("data:") || rawFotoCard.startsWith("http") ? rawFotoCard : getImageUrl(rawFotoCard))
              : null;

            return (
              <article
                className="material-card"
                key={item.id}
                onClick={() => onMaterialClick(item)}
              >
                <div className="material-image" style={{ overflow: "hidden", position: "relative" }}>
                  {fotoUrl ? (
                    <img
                      src={fotoUrl}
                      alt={item.titulo || item.material}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover"
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        height: "100%",
                        background: "#f0fdf4",
                        color: "var(--primary)"
                      }}
                    >
                      <span style={{ fontSize: "38px" }}>♻️</span>
                      <span style={{ fontSize: "12px", fontWeight: "bold", marginTop: "4px" }}>
                        {item.categoria}
                      </span>
                    </div>
                  )}

                  <span
                    style={{
                      position: "absolute",
                      top: "10px",
                      left: "10px",
                      background: "rgba(0,0,0,0.65)",
                      color: "white",
                      fontSize: "11px",
                      fontWeight: "bold",
                      padding: "3px 8px",
                      borderRadius: "6px"
                    }}
                  >
                    {item.categoria}
                  </span>
                </div>

                <div className="material-card-body">
                  <div className="material-category">{item.categoria}</div>

                  <h3>{item.titulo || item.material}</h3>

                  <strong>{item.quantidade}</strong>

                  <p>
                    📍 {item.localizacao || "João Pessoa - PB"}
                  </p>

                  <div className="material-footer" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <LinkPerfilUsuario
                      usuarioId={item.usuario_id}
                      onAbrirPerfil={onAbrirPerfil}
                      style={{ display: "flex", alignItems: "center", gap: "6px", overflow: "hidden" }}
                    >
                      <div style={{ width: "24px", height: "24px", borderRadius: "50%", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", background: "#eee", flexShrink: 0 }}>
                        {fotoUsuarioCardUrl ? (
                          <img
                            src={fotoUsuarioCardUrl}
                            alt={item.usuario}
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          />
                        ) : (
                          <span style={{ fontSize: "12px" }}>{item.tipoUsuario === "Empresa" ? "🏢" : "👤"}</span>
                        )}
                      </div>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "13px" }}>
                        {item.usuario}
                        {item.verificada && <small> ✓ empresa</small>}
                      </span>
                    </LinkPerfilUsuario>

                    <span
                      className="status"
                      style={{
                        flexShrink: 0,
                        background:
                          item.status === "reservado"
                            ? "#fff8e1"
                            : item.status === "concluido"
                            ? "#ede7f6"
                            : undefined,
                        color:
                          item.status === "reservado"
                            ? "#f57f17"
                            : item.status === "concluido"
                            ? "#512da8"
                            : undefined
                      }}
                    >
                      {item.status === "reservado"
                        ? "Reservado"
                        : item.status === "concluido"
                        ? "Coletado"
                        : "Disponível"}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

export default Dashboard;