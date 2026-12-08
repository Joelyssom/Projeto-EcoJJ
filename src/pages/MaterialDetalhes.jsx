import { useState, useEffect } from "react";
import api, { getImageUrl } from "../services/api";
import { useNotificacao } from "../context/notificacaoContext";
import LinkPerfilUsuario from "../components/LinkPerfilUsuario";

function MaterialDetalhes({
  material,
  usuarioLogado,
  onVoltar,
  onInteresse,
  onAbrirChat,
  onAbrirPerfil,
  onExcluir
}) {
  const { confirmar } = useNotificacao();
  const [propostaColeta, setPropostaColeta] = useState("");
  const [mostrarModalInteresse, setMostrarModalInteresse] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [interesseEnviado, setInteresseEnviado] = useState(false);
  const [verificandoInteresse, setVerificandoInteresse] = useState(true);

  const isDono = Boolean(
    material &&
      usuarioLogado &&
      (usuarioLogado.id === material.usuario_id ||
        usuarioLogado.nome === material.usuario)
  );
  const podeVerificarInteresse = Boolean(
    material?.id && usuarioLogado?.id && !isDono
  );

  useEffect(() => {
    if (!podeVerificarInteresse) {
      return;
    }

    let ativo = true;

    api
      .get(`/interesses/verificar/${material.id}`)
      .then((res) => {
        if (ativo) {
          setInteresseEnviado(Boolean(res?.jaDemonstrouInteresse));
          setVerificandoInteresse(false);
        }
      })
      .catch(() => {
        if (ativo) {
          setInteresseEnviado(false);
          setVerificandoInteresse(false);
        }
      });

    return () => {
      ativo = false;
    };
  }, [material?.id, podeVerificarInteresse]);

  if (!material) return null;

  const fotoUrl = material.imagem ? getImageUrl(material.imagem) : null;

  // Tratamento robusto para suportar imagens em Base64, URLs ou caminhos relativos
  const rawFoto = material.usuario_foto || material.avatar || material.usuario_imagem;
  const fotoUsuarioUrl = rawFoto
    ? (rawFoto.startsWith("data:") || rawFoto.startsWith("http") ? rawFoto : getImageUrl(rawFoto))
    : null;

  const botaoInteresseDesabilitado =
    interesseEnviado ||
    (podeVerificarInteresse && verificandoInteresse) ||
    material.status !== "disponivel";

  async function confirmarInteresse() {
    if (enviando || interesseEnviado) return;
    setEnviando(true);
    try {
      if (onInteresse) {
        await onInteresse(material, propostaColeta);
      }
      setInteresseEnviado(true);
      setPropostaColeta("");
      setMostrarModalInteresse(false);
    } catch (err) {
      if (err?.status === 409) {
        setInteresseEnviado(true);
        setMostrarModalInteresse(false);
      }
      // Erro notificado pelo sistema de notificações; mantém botão habilitado para nova tentativa
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="page-container">
      <button type="button" className="back-button" onClick={onVoltar}>
        ← Voltar para materiais
      </button>

      <div className="detail-layout">
        <div className="detail-image" style={{ background: "#f8f9fa", overflow: "hidden" }}>
          {fotoUrl ? (
            <img
              src={fotoUrl}
              alt={material.titulo || material.material}
              style={{
                width: "100%",
                height: "100%",
                maxHeight: "360px",
                objectFit: "contain",
                borderRadius: "10px"
              }}
            />
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                height: "260px",
                color: "var(--primary)"
              }}
            >
              <span style={{ fontSize: "64px" }}>♻️</span>
              <span style={{ fontSize: "16px", fontWeight: "bold", marginTop: "8px" }}>
                {material.categoria}
              </span>
            </div>
          )}
        </div>

        <div className="detail-content">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="badge">{material.categoria}</span>
            <span
              className="status"
              style={{
                background:
                  material.status === "reservado"
                    ? "#fff8e1"
                    : material.status === "concluido"
                    ? "#ede7f6"
                    : undefined,
                color:
                  material.status === "reservado"
                    ? "#f57f17"
                    : material.status === "concluido"
                    ? "#512da8"
                    : undefined
              }}
            >
              {material.status === "reservado"
                ? "Reservado"
                : material.status === "concluido"
                ? "Coletado / Finalizado"
                : "Disponível"}
            </span>
          </div>

          <h1>{material.titulo || material.material}</h1>

          <div className="detail-quantity">{material.quantidade}</div>

          <p style={{ whiteSpace: "pre-line", lineHeight: "1.6" }}>
            {material.descricao || "Sem descrição adicional informada pelo anunciante."}
          </p>

          <div className="detail-info">
            <div>
              <span>Estado</span>
              <strong>{material.estado || "Bom"}</strong>
            </div>

            <div>
              <span>Localização</span>
              <strong>{material.localizacao || "João Pessoa - PB"}</strong>
            </div>

            <div>
              <span>Forma de coleta</span>
              <strong>{material.forma_coleta || material.coleta || "A combinar"}</strong>
            </div>

            <div>
              <span>Publicado em</span>
              <strong>
                {material.criadoEm
                  ? new Date(material.criadoEm).toLocaleDateString("pt-BR")
                  : "Recentemente"}
              </strong>
            </div>
          </div>

          <LinkPerfilUsuario
            usuarioId={material.usuario_id}
            onAbrirPerfil={onAbrirPerfil}
            className="seller-card"
            style={{ display: "flex" }}
          >
            <div className="seller-avatar" style={{ overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {fotoUsuarioUrl ? (
                <img
                  src={fotoUsuarioUrl}
                  alt={material.usuario}
                  style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }}
                />
              ) : (
                material.tipoUsuario === "Empresa" ? "🏢" : "👤"
              )}
            </div>

            <div>
              <strong>{material.usuario}</strong>
              <span>
                {material.tipoUsuario}
                {material.verificada && " · Empresa verificada"}
              </span>
            </div>
          </LinkPerfilUsuario>

          {isDono ? (
            <div style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
              <button
                type="button"
                className="danger-small"
                style={{ padding: "12px 20px", fontSize: "14px" }}
                onClick={async () => {
                  const confirmado = await confirmar({
                    titulo: "Excluir publicação",
                    mensagem:
                      "Deseja realmente excluir este anúncio? Esta ação não pode ser desfeita.",
                    textoConfirmar: "Excluir",
                    textoCancelar: "Cancelar",
                    perigoso: true,
                  });
                  if (confirmado) {
                    onExcluir(material.id);
                  }
                }}
              >
                🗑️ Excluir meu anúncio
              </button>
            </div>
          ) : (
            <div style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
              <button
                type="button"
                className={interesseEnviado ? "interest-sent-button" : "primary-button"}
                style={{ flex: 1 }}
                onClick={() => {
                  if (!botaoInteresseDesabilitado) {
                    setMostrarModalInteresse(true);
                  }
                }}
                disabled={botaoInteresseDesabilitado}
              >
                {interesseEnviado
                  ? "✓ Interesse já enviado"
                  : material.status === "disponivel"
                  ? "🤝 Tenho interesse"
                  : "Anúncio indisponível"}
              </button>

              <button
                type="button"
                className="secondary-button"
                style={{ flex: 1 }}
                onClick={() => onAbrirChat(material)}
              >
                💬 Conversar no chat
              </button>
            </div>
          )}
        </div>
      </div>

      {mostrarModalInteresse && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999
          }}
        >
          <div
            className="auth-card"
            style={{ maxWidth: "450px", width: "90%", margin: 0 }}
          >
            <h3>Manifestar Interesse</h3>
            <p style={{ fontSize: "13px", color: "var(--text-light)", margin: "8px 0 16px" }}>
              Envie sua proposta de coleta para <strong>{material.usuario}</strong> sobre{" "}
              <strong>{material.titulo || material.material}</strong>.
            </p>

            <label>Como você pretende realizar a coleta?</label>
            <input
              type="text"
              placeholder="Ex.: Posso buscar amanhã às 15h em Manaíra"
              value={propostaColeta}
              onChange={(e) => setPropostaColeta(e.target.value)}
              style={{ marginBottom: "15px" }}
            />

            <div
              style={{
                display: "flex",
                gap: "10px",
                alignItems: "stretch",
                marginTop: "8px"
              }}
            >
              <button
                type="button"
                className="secondary-button"
                style={{
                  flex: "1 1 0",
                  width: "100%",
                  minWidth: 0,
                  height: "44px",
                  padding: "0 14px",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxSizing: "border-box"
                }}
                onClick={() => setMostrarModalInteresse(false)}
                disabled={enviando}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="primary-button"
                style={{
                  flex: "1 1 0",
                  width: "100%",
                  minWidth: 0,
                  height: "44px",
                  padding: "0 14px",
                  marginTop: 0,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxSizing: "border-box"
                }}
                onClick={confirmarInteresse}
                disabled={enviando}
              >
                {enviando ? "Enviando..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MaterialDetalhes;