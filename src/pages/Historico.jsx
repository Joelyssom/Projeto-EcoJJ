import { useState, useEffect } from "react";
import api, { getImageUrl } from "../services/api";
import { useNotificacao } from "../context/notificacaoContext";
import { mensagemAmigavel } from "../utils/validacao";
import LinkPerfilUsuario from "../components/LinkPerfilUsuario";

function Historico({ onAbrirPerfil }) {
  const { notificar } = useNotificacao();
  const [itens, setItens] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  async function carregarHistorico() {
    setCarregando(true);
    setErro("");
    try {
      const data = await api.get("/historico");
      setItens(data);
    } catch (err) {
      setErro(err.message || "Erro ao consultar histórico.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    let isMounted = true;
    api
      .get("/historico")
      .then((data) => {
        if (isMounted) {
          setItens(data);
          setCarregando(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setErro(err.message || "Erro ao consultar histórico.");
          setCarregando(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  async function avaliarNegociacao(id, nota) {
    try {
      await api.post(`/historico/${id}/avaliar`, { avaliacao: nota });
      await carregarHistorico();
      notificar.sucesso("Avaliação registrada com sucesso!");
    } catch (err) {
      notificar.erro(
        mensagemAmigavel(err, "Não foi possível registrar a avaliação.")
      );
    }
  }

  return (
    <div className="page-container">
      <div className="page-title">
        <span className="badge">📋 Histórico Real</span>

        <h1>Meu Histórico de Coletas</h1>

        <p>Acompanhe suas doações e coletas de materiais concluídas na rede EcoJJ.</p>
      </div>

      {erro && (
        <div
          style={{
            background: "#ffebee",
            color: "var(--danger)",
            padding: "12px",
            borderRadius: "8px",
            marginBottom: "20px",
            fontWeight: "bold"
          }}
        >
          ⚠️ {erro}
        </div>
      )}

      {carregando ? (
        <div style={{ textAlign: "center", padding: "40px", color: "var(--text-light)" }}>
          ⏳ Carregando registros do banco de dados...
        </div>
      ) : itens.length === 0 ? (
        <div
          style={{
            background: "white",
            padding: "40px 20px",
            borderRadius: "14px",
            border: "1px solid var(--border)",
            textAlign: "center"
          }}
        >
          <div style={{ fontSize: "36px", marginBottom: "10px" }}>🌱</div>
          <h3>Nenhuma coleta concluída ainda</h3>
          <p style={{ color: "var(--text-light)", marginTop: "6px" }}>
            Assim que você anunciar e concluir a entrega de um material, ou quando coletar materiais de outros participantes, o registro oficial aparecerá aqui.
          </p>
        </div>
      ) : (
        itens.map((item) => {
          const fotoUrl = item.imagem ? getImageUrl(item.imagem) : null;

          return (
            <div className="history-card" key={item.id} style={{ alignItems: "center" }}>
              <div
                className="history-icon"
                style={{
                  overflow: "hidden",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "#f0fdf4"
                }}
              >
                {fotoUrl ? (
                  <img
                    src={fotoUrl}
                    alt={item.material}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <span>♻️</span>
                )}
              </div>

              <div style={{ flex: 1 }}>
                <strong>{item.material}</strong>

                <span>
                  {item.papel === "doador" ? "Coletado por: " : "Doado por: "}
                  <LinkPerfilUsuario
                    usuarioId={item.papel === "doador" ? item.receptor_id : item.doador_id}
                    onAbrirPerfil={onAbrirPerfil}
                    style={{ fontWeight: "bold", textDecoration: "underline" }}
                  >
                    {item.papel === "doador" ? item.receptor : item.doador}
                  </LinkPerfilUsuario>
                </span>

                <small>
                  {new Date(item.dataConclusao).toLocaleDateString("pt-BR", {
                    month: "long",
                    year: "numeric",
                    day: "numeric"
                  })}
                </small>
              </div>

              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px" }}>
                <span className="completed">✓ Concluído</span>

                {item.avaliacao ? (
                  <span style={{ fontSize: "13px", color: "#f57f17", fontWeight: "bold" }}>
                    ⭐ {item.avaliacao} / 5
                  </span>
                ) : (
                  <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                    <span style={{ fontSize: "11px", color: "var(--text-light)" }}>Avaliar:</span>
                    {[1, 2, 3, 4, 5].map((nota) => (
                      <button
                        key={nota}
                        type="button"
                        onClick={() => avaliarNegociacao(item.id, nota)}
                        style={{
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          fontSize: "14px",
                          padding: "1px"
                        }}
                        title={`Avaliar com ${nota} estrela(s)`}
                      >
                        ⭐
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export default Historico;
 