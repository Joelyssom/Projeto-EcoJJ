import { useState, useEffect } from "react";
import api, { getImageUrl } from "../services/api";
import { useNotificacao } from "../context/notificacaoContext";
import { mensagemAmigavel } from "../utils/validacao";

const FATOR_IMPACTO = {
  co2PorColeta: 0.5,
  aguaPorColeta: 1.2,
  residuosPorColeta: 1.0,
};

function resolverFotoUrl(rawFoto) {
  if (!rawFoto) return null;
  if (rawFoto.startsWith("data:") || rawFoto.startsWith("http")) {
    return rawFoto;
  }
  return getImageUrl(rawFoto);
}

function PerfilPublico({
  usuarioId,
  usuarioLogado,
  onVoltar,
  onMaterialClick,
  onIniciarConversa,
}) {
  const { notificar, confirmar } = useNotificacao();
  const [dadosPerfil, setDadosPerfil] = useState(null);
  const [estatisticas, setEstatisticas] = useState({
    publicacoes: 0,
    coletas: 0,
    avaliacao: 5.0,
  });
  const [materiais, setMateriais] = useState([]);
  const [bloqueio, setBloqueio] = useState({
    bloqueado: false,
    eu_bloqueei: false,
    bloqueado_por_outro: false,
  });
  const [alterandoBloqueio, setAlterandoBloqueio] = useState(false);
  const [carregando, setCarregando] = useState(Boolean(usuarioId));
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!usuarioId) {
      return;
    }

    let ativo = true;

    api
      .get(`/usuarios/${usuarioId}/publico`)
      .then((data) => {
        if (!ativo) return;
        setDadosPerfil(data.usuario || null);
        setEstatisticas(
          data.estatisticas || { publicacoes: 0, coletas: 0, avaliacao: 5.0 }
        );
        setMateriais(Array.isArray(data.materiais) ? data.materiais : []);
        setBloqueio(
          data.bloqueio || {
            bloqueado: false,
            eu_bloqueei: false,
            bloqueado_por_outro: false,
          }
        );
      })
      .catch((err) => {
        if (!ativo) return;
        setErro(err.message || "Não foi possível carregar o perfil.");
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });

    return () => {
      ativo = false;
    };
  }, [usuarioId]);

  if (!usuarioId) {
    return (
      <div className="page-container">
        <button type="button" className="back-button" onClick={onVoltar}>
          ← Voltar
        </button>
        <div
          style={{
            background: "#ffebee",
            color: "var(--danger)",
            padding: "16px",
            borderRadius: "10px",
            fontWeight: "bold",
          }}
        >
          ⚠️ Usuário não identificado.
        </div>
      </div>
    );
  }

  if (carregando) {
    return (
      <div className="page-container">
        <button type="button" className="back-button" onClick={onVoltar}>
          ← Voltar
        </button>
        <div style={{ textAlign: "center", padding: "40px", color: "var(--text-light)" }}>
          ⏳ Carregando perfil...
        </div>
      </div>
    );
  }

  if (erro || !dadosPerfil) {
    return (
      <div className="page-container">
        <button type="button" className="back-button" onClick={onVoltar}>
          ← Voltar
        </button>
        <div
          style={{
            background: "#ffebee",
            color: "var(--danger)",
            padding: "16px",
            borderRadius: "10px",
            fontWeight: "bold",
          }}
        >
          ⚠️ {erro || "Perfil não encontrado."}
        </div>
      </div>
    );
  }

  const isEmpresa = dadosPerfil.tipo === "empresa";
  const isProprioUsuario =
    usuarioLogado && Number(usuarioLogado.id) === Number(dadosPerfil.id);
  const fotoPerfilUrl = resolverFotoUrl(dadosPerfil.foto);

  const impactoTotal = {
    co2: (estatisticas.coletas * FATOR_IMPACTO.co2PorColeta).toFixed(1),
    agua: (estatisticas.coletas * FATOR_IMPACTO.aguaPorColeta).toFixed(1),
    peso: (estatisticas.coletas * FATOR_IMPACTO.residuosPorColeta).toFixed(1),
  };

  async function handleBloquear() {
    if (!dadosPerfil?.id || alterandoBloqueio) return;

    const confirmado = await confirmar({
      titulo: "Bloquear usuário",
      mensagem: `Deseja bloquear ${dadosPerfil.nome || "este usuário"}? A interação com este usuário será limitada: vocês não poderão iniciar novas conversas nem enviar novas mensagens enquanto o bloqueio estiver ativo.`,
      textoConfirmar: "Bloquear",
      textoCancelar: "Cancelar",
      perigoso: true,
    });
    if (!confirmado) return;

    setAlterandoBloqueio(true);
    try {
      await api.post("/chat/bloqueios", { usuario_id: dadosPerfil.id });
      setBloqueio((prev) => ({
        ...prev,
        bloqueado: true,
        eu_bloqueei: true,
      }));
      notificar.sucesso("Usuário bloqueado.");
    } catch (err) {
      notificar.erro(
        mensagemAmigavel(err, "Não foi possível bloquear o usuário.")
      );
    } finally {
      setAlterandoBloqueio(false);
    }
  }

  async function handleDesbloquear() {
    if (!dadosPerfil?.id || alterandoBloqueio) return;

    setAlterandoBloqueio(true);
    try {
      await api.delete(`/chat/bloqueios/${dadosPerfil.id}`);
      setBloqueio((prev) => ({
        ...prev,
        eu_bloqueei: false,
        bloqueado: prev.bloqueado_por_outro,
      }));
      notificar.sucesso("Usuário desbloqueado.");
    } catch (err) {
      notificar.erro(
        mensagemAmigavel(err, "Não foi possível desbloquear o usuário.")
      );
    } finally {
      setAlterandoBloqueio(false);
    }
  }

  return (
    <div className="page-container">
      <button type="button" className="back-button" onClick={onVoltar}>
        ← Voltar
      </button>

      <div className="profile-card">
        <div
          className="profile-avatar"
          style={{
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {fotoPerfilUrl ? (
            <img
              src={fotoPerfilUrl}
              alt={dadosPerfil.nome}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            dadosPerfil.nome?.charAt(0)?.toUpperCase() || "U"
          )}
        </div>

        <div className="profile-info">
          <h2>{dadosPerfil.nome || "Usuário EcoJJ"}</h2>

          {(dadosPerfil.cidade || dadosPerfil.estado) && (
            <p style={{ fontSize: "13px", color: "var(--text-light)" }}>
              📍 {dadosPerfil.cidade || ""}
              {dadosPerfil.cidade && dadosPerfil.estado ? " - " : ""}
              {dadosPerfil.estado || ""}
            </p>
          )}

          {dadosPerfil.criadoEm && (
            <p style={{ fontSize: "12px", color: "var(--text-light)", marginTop: "2px" }}>
              Membro desde{" "}
              {new Date(dadosPerfil.criadoEm).toLocaleDateString("pt-BR", {
                month: "long",
                year: "numeric",
              })}
            </p>
          )}

          {dadosPerfil.bio && (
            <p style={{ fontSize: "13px", fontStyle: "italic", marginTop: "6px" }}>
              "{dadosPerfil.bio}"
            </p>
          )}

          <div style={{ marginTop: "8px" }}>
            <span className="profile-type">
              {isEmpresa ? "🏢 Empresa Verificada" : "👤 Pessoa Física"}
            </span>
          </div>

          {isEmpresa && (dadosPerfil.razaoSocial || dadosPerfil.categoria) && (
            <div
              className="empresa-details"
              style={{ marginTop: "12px", fontSize: "14px", color: "var(--text-light)" }}
            >
              {dadosPerfil.razaoSocial && (
                <div>
                  <strong>Razão Social:</strong> {dadosPerfil.razaoSocial}
                </div>
              )}
              {dadosPerfil.categoria && (
                <div>
                  <strong>Categoria:</strong> {dadosPerfil.categoria}
                </div>
              )}
            </div>
          )}
        </div>

        {!isProprioUsuario && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {bloqueio.bloqueado && (
              <span
                className="chat-blocked-badge"
                style={{ alignSelf: "flex-start", fontSize: "11px", padding: "3px 10px" }}
              >
                {bloqueio.eu_bloqueei ? "🚫 Usuário bloqueado" : "🚫 Interação bloqueada"}
              </span>
            )}

            {onIniciarConversa && (
              <button
                type="button"
                className="primary-button"
                disabled={bloqueio.bloqueado}
                title={
                  bloqueio.bloqueado
                    ? "Não é possível iniciar conversa enquanto houver bloqueio."
                    : "Iniciar conversa"
                }
                style={
                  bloqueio.bloqueado
                    ? { opacity: 0.55, cursor: "not-allowed" }
                    : undefined
                }
                onClick={() => onIniciarConversa(dadosPerfil.id)}
              >
                💬 Iniciar conversa
              </button>
            )}

            {bloqueio.eu_bloqueei ? (
              <button
                type="button"
                className="secondary-button"
                disabled={alterandoBloqueio}
                onClick={handleDesbloquear}
                style={{
                  background: "white",
                  border: "1px solid var(--primary)",
                  color: "var(--primary)",
                  borderRadius: "8px",
                  padding: "8px 14px",
                  fontSize: "13px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                {alterandoBloqueio ? "Desbloqueando..." : "🔓 Desbloquear usuário"}
              </button>
            ) : (
              <button
                type="button"
                disabled={alterandoBloqueio}
                onClick={handleBloquear}
                style={{
                  background: "white",
                  border: "1px solid #ffcdd2",
                  color: "var(--danger)",
                  borderRadius: "8px",
                  padding: "8px 14px",
                  fontSize: "13px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                {alterandoBloqueio ? "Bloqueando..." : "🚫 Bloquear usuário"}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="profile-stats">
        <div>
          <strong>{estatisticas.publicacoes}</strong>
          <span>Publicações</span>
        </div>
        <div>
          <strong>{estatisticas.coletas}</strong>
          <span>Materiais coletados</span>
        </div>
        <div>
          <strong>★ {estatisticas.avaliacao || "5.0"}</strong>
          <span>Média de avaliação</span>
        </div>
      </div>

      <div
        style={{
          background: "white",
          padding: "20px",
          borderRadius: "14px",
          border: "1px solid var(--border)",
          marginTop: "20px",
        }}
      >
        <h3 style={{ marginBottom: "15px", fontSize: "16px", color: "var(--text)" }}>
          🌍 Impacto Ambiental Estimado
        </h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: "12px",
            textAlign: "center",
          }}
        >
          <div style={{ background: "#f4f9f4", padding: "12px", borderRadius: "10px" }}>
            <span style={{ display: "block", fontSize: "18px", fontWeight: "bold", color: "#2e7d32" }}>
              {impactoTotal.co2} kg
            </span>
            <span style={{ fontSize: "12px", color: "var(--text-light)" }}>CO₂ Evitado</span>
          </div>
          <div style={{ background: "#f0f4f8", padding: "12px", borderRadius: "10px" }}>
            <span style={{ display: "block", fontSize: "18px", fontWeight: "bold", color: "#1565c0" }}>
              {impactoTotal.agua} L
            </span>
            <span style={{ fontSize: "12px", color: "var(--text-light)" }}>Água Poupada</span>
          </div>
          <div style={{ background: "#fdf8f0", padding: "12px", borderRadius: "10px" }}>
            <span style={{ display: "block", fontSize: "18px", fontWeight: "bold", color: "#e65100" }}>
              {impactoTotal.peso} kg
            </span>
            <span style={{ fontSize: "12px", color: "var(--text-light)" }}>Resíduos Destinados</span>
          </div>
        </div>
      </div>

      <div
        style={{
          background: "white",
          padding: "25px",
          borderRadius: "14px",
          border: "1px solid var(--border)",
          marginTop: "20px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "16px",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          <h3 style={{ margin: 0 }}>📦 Materiais publicados</h3>
          <span style={{ fontSize: "13px", color: "var(--text-light)" }}>
            {materiais.length} {materiais.length === 1 ? "publicação" : "publicações"}
          </span>
        </div>

        {materiais.length === 0 ? (
          <div
            style={{
              background: "#f8faf9",
              border: "1px dashed var(--border)",
              borderRadius: "12px",
              padding: "24px",
              textAlign: "center",
            }}
          >
            <p style={{ margin: 0, fontSize: "14px", color: "var(--text-light)" }}>
              Este usuário ainda não possui materiais publicados.
            </p>
          </div>
        ) : (
          <div style={{ display: "grid", gap: "14px" }}>
            {materiais.map((mat) => {
              const fotoUrl = mat.imagem ? getImageUrl(mat.imagem) : null;
              const statusLabel =
                mat.status === "reservado"
                  ? "Reservado"
                  : mat.status === "concluido"
                  ? "Coletado"
                  : "Disponível";

              return (
                <div
                  key={mat.id}
                  onClick={() => onMaterialClick && onMaterialClick(mat)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onMaterialClick && onMaterialClick(mat);
                    }
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "16px",
                    padding: "14px",
                    borderRadius: "12px",
                    border: "1px solid var(--border)",
                    background: "#ffffff",
                    flexWrap: "wrap",
                    cursor: onMaterialClick ? "pointer" : "default",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "14px",
                      flex: "1 1 260px",
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        width: "76px",
                        height: "76px",
                        borderRadius: "10px",
                        background: "#f4f7f5",
                        overflow: "hidden",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {fotoUrl ? (
                        <img
                          src={fotoUrl}
                          alt={mat.titulo || mat.material}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        <span style={{ fontSize: "28px" }}>♻️</span>
                      )}
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          flexWrap: "wrap",
                          marginBottom: "4px",
                        }}
                      >
                        <span className="badge" style={{ fontSize: "11px" }}>
                          {mat.categoria}
                        </span>
                        <span
                          className="status"
                          style={{
                            fontSize: "11px",
                            background:
                              mat.status === "reservado"
                                ? "#fff8e1"
                                : mat.status === "concluido"
                                ? "#ede7f6"
                                : undefined,
                            color:
                              mat.status === "reservado"
                                ? "#f57f17"
                                : mat.status === "concluido"
                                ? "#512da8"
                                : undefined,
                          }}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      <strong
                        style={{
                          display: "block",
                          fontSize: "15px",
                          color: "var(--text)",
                          marginBottom: "4px",
                        }}
                      >
                        {mat.titulo || mat.material}
                      </strong>

                      <div
                        style={{
                          fontSize: "13px",
                          color: "var(--text-light)",
                          display: "flex",
                          gap: "12px",
                          flexWrap: "wrap",
                        }}
                      >
                        <span>
                          Quantidade: <strong>{mat.quantidade}</strong>
                        </span>
                        <span>
                          Conservação: <strong>{mat.estado || "Bom"}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  <span
                    style={{
                      fontSize: "13px",
                      fontWeight: "bold",
                      color: "var(--primary-dark)",
                      flexShrink: 0,
                    }}
                  >
                    Ver detalhes →
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default PerfilPublico;
