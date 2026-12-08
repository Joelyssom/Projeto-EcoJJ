import { useState, useEffect, useCallback } from "react";
import api, { getImageUrl } from "../services/api";
import { useNotificacao } from "../context/notificacaoContext";
import { mensagemAmigavel } from "../utils/validacao";
import LinkPerfilUsuario from "../components/LinkPerfilUsuario";

function Interesses({ onAbrirChat, onAbrirPerfil }) {
  const { notificar, confirmar } = useNotificacao();
  const [abaAtiva, setAbaAtiva] = useState("recebidos"); // 'recebidos' ou 'enviados'
  const [recebidos, setRecebidos] = useState([]);
  const [enviados, setEnviados] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const carregarInteresses = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const [resRec, resEnv] = await Promise.all([
        api.get("/interesses/recebidos"),
        api.get("/interesses/enviados")
      ]);
      setRecebidos(resRec);
      setEnviados(resEnv);
    } catch (err) {
      setErro(err.message || "Erro ao carregar lista de interesses.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      api.get("/interesses/recebidos"),
      api.get("/interesses/enviados")
    ])
      .then(([resRec, resEnv]) => {
        if (isMounted) {
          setRecebidos(resRec);
          setEnviados(resEnv);
          setCarregando(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setErro(err.message || "Erro ao carregar lista de interesses.");
          setCarregando(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  async function atualizarStatus(id, novoStatus) {
    try {
      await api.patch(`/interesses/${id}/status`, { status: novoStatus });
      await carregarInteresses();
      const mensagensStatus = {
        aceito: "Proposta aceita com sucesso!",
        recusado: "Proposta recusada.",
        concluido: "Coleta marcada como concluída!",
        cancelado: "Interesse cancelado.",
      };
      notificar.sucesso(
        mensagensStatus[novoStatus] || "Alteração realizada com sucesso!"
      );
    } catch (err) {
      notificar.erro(
        mensagemAmigavel(err, "Não foi possível concluir a operação.")
      );
    }
  }

  const listaAtual = abaAtiva === "recebidos" ? recebidos : enviados;

  return (
    <div className="page-container">
      <div className="page-title">
        <span className="badge">🤝 Negociações</span>

        <h1>Interesses e Propostas</h1>

        <p>Gerencie as solicitações recebidas em seus anúncios e os interesses que você enviou.</p>
      </div>

      <div style={{ display: "flex", gap: "10px", marginBottom: "25px" }}>
        <button
          type="button"
          onClick={() => setAbaAtiva("recebidos")}
          className={abaAtiva === "recebidos" ? "primary-button" : "secondary-button"}
          style={{ padding: "10px 20px" }}
        >
          📥 Recebidos ({recebidos.length})
        </button>

        <button
          type="button"
          onClick={() => setAbaAtiva("enviados")}
          className={abaAtiva === "enviados" ? "primary-button" : "secondary-button"}
          style={{ padding: "10px 20px" }}
        >
          📤 Enviados ({enviados.length})
        </button>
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
        <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-light)" }}>
          ⏳ Carregando dados do servidor...
        </div>
      ) : listaAtual.length === 0 ? (
        <div
          style={{
            background: "white",
            padding: "40px 20px",
            borderRadius: "14px",
            border: "1px solid var(--border)",
            textAlign: "center"
          }}
        >
          <div style={{ fontSize: "36px", marginBottom: "10px" }}>🤝</div>
          <h3>Nenhum interesse {abaAtiva === "recebidos" ? "recebido" : "enviado"} no momento</h3>
          <p style={{ color: "var(--text-light)", marginTop: "6px" }}>
            {abaAtiva === "recebidos"
              ? "Quando alguém manifestar interesse em seus materiais anunciados, eles aparecerão aqui."
              : "Você ainda não manifestou interesse em nenhum material disponível."}
          </p>
        </div>
      ) : (
        <div className="interest-list">
          {listaAtual.map((item) => {
            const fotoUrl = item.imagem ? getImageUrl(item.imagem) : null;

            return (
              <div className="interest-card" key={item.id}>
                <div
                  className="interest-icon"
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
                      alt={item.material_titulo}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    <span>♻️</span>
                  )}
                </div>

                <div className="interest-info">
                  <strong>{item.material}</strong>

                  <span>
                    {abaAtiva === "recebidos" ? "Solicitado por: " : "Anunciado por: "}
                    <LinkPerfilUsuario
                      usuarioId={
                        abaAtiva === "recebidos" ? item.interessado_id : item.anunciante_id
                      }
                      onAbrirPerfil={onAbrirPerfil}
                      style={{ fontWeight: "bold", textDecoration: "underline" }}
                    >
                      {abaAtiva === "recebidos"
                        ? item.interessado_nome
                        : item.anunciante_nome}
                    </LinkPerfilUsuario>
                  </span>

                  <small>
                    Forma de coleta proposta:{" "}
                    <strong>{item.proposta_coleta || item.coleta || "A combinar"}</strong>
                  </small>

                  <div style={{ fontSize: "11px", color: "var(--text-light)", marginTop: "4px" }}>
                    Data: {new Date(item.criadoEm).toLocaleDateString("pt-BR")}
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px", alignItems: "flex-end" }}>
                  {item.status === "aguardando" && (
                    <span className="waiting">⏳ Aguardando resposta</span>
                  )}

                  {item.status === "aceito" && (
                    <span className="status" style={{ background: "#e8f5e9", color: "#2e7d32" }}>
                      ✓ Proposta Aceita (Reservado)
                    </span>
                  )}

                  {item.status === "concluido" && (
                    <span className="status" style={{ background: "#ede7f6", color: "#512da8" }}>
                      ✓ Coleta Concluída
                    </span>
                  )}

                  {item.status === "recusado" && (
                    <span style={{ color: "var(--danger)", fontWeight: "bold", fontSize: "13px" }}>
                      ✕ Recusado
                    </span>
                  )}

                  {item.status === "cancelado" && (
                    <span style={{ color: "var(--text-light)", fontSize: "13px" }}>
                      Cancelado
                    </span>
                  )}

                  {/* Ações para o dono do material */}
                  {abaAtiva === "recebidos" && item.status === "aguardando" && (
                    <div className="interest-actions">
                      <button
                        type="button"
                        className="primary-small"
                        onClick={() => atualizarStatus(item.id, "aceito")}
                      >
                        Aceitar proposta
                      </button>

                      <button
                        type="button"
                        className="danger-small"
                        onClick={() => atualizarStatus(item.id, "recusado")}
                      >
                        Recusar
                      </button>
                    </div>
                  )}

                  {abaAtiva === "recebidos" && item.status === "aceito" && (
                    <button
                      type="button"
                      className="primary-small"
                      style={{ background: "#2e7d32" }}
                      onClick={async () => {
                        const confirmado = await confirmar({
                          titulo: "Confirmar conclusão",
                          mensagem:
                            "Confirmar que a coleta deste material foi finalizada com sucesso?",
                          textoConfirmar: "Confirmar",
                          textoCancelar: "Cancelar",
                        });
                        if (confirmado) {
                          atualizarStatus(item.id, "concluido");
                        }
                      }}
                    >
                      ✓ Marcar como Concluído
                    </button>
                  )}

                  {/* Ações para o interessado */}
                  {abaAtiva === "enviados" && item.status === "aguardando" && (
                    <button
                      type="button"
                      className="danger-small"
                      onClick={async () => {
                        const confirmado = await confirmar({
                          titulo: "Cancelar interesse",
                          mensagem: "Deseja cancelar seu interesse neste material?",
                          textoConfirmar: "Cancelar interesse",
                          textoCancelar: "Voltar",
                          perigoso: true,
                        });
                        if (confirmado) {
                          atualizarStatus(item.id, "cancelado");
                        }
                      }}
                    >
                      Cancelar interesse
                    </button>
                  )}

                  {/* Botão de chat */}
                  {onAbrirChat && (
                    <button
                      type="button"
                      className="secondary-button"
                      style={{ padding: "6px 12px", fontSize: "12px", marginTop: "4px" }}
                      onClick={() =>
                        onAbrirChat({
                          id: item.material_id,
                          titulo: item.material_titulo,
                          material: item.material_titulo,
                          conversa_id: item.conversa_id
                        })
                      }
                    >
                      💬 Abrir conversa
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Interesses;
