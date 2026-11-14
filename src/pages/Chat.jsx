import { useState, useEffect, useRef, useCallback } from "react";
import api from "../services/api";

function Chat({ material }) {
  const [conversas, setConversas] = useState([]);
  const [conversaAtiva, setConversaAtiva] = useState(null);
  const [mensagens, setMensagens] = useState([]);
  const [textoMensagem, setTextoMensagem] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);

  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    let isMounted = true;

    async function inicializar() {
      try {
        const data = await api.get("/chat/conversas");
        if (!isMounted) return;
        setConversas(data);

        if (material) {
          if (material.conversa_id) {
            const match = data.find((c) => c.id === material.conversa_id);
            if (match) {
              setConversaAtiva(match);
              setCarregando(false);
              return;
            }
          }

          try {
            const res = await api.post("/chat/iniciar", { material_id: material.id });
            const novaLista = await api.get("/chat/conversas");
            if (!isMounted) return;
            setConversas(novaLista);
            const selecionada = novaLista.find((c) => c.id === res.id);
            if (selecionada) setConversaAtiva(selecionada);
          } catch {
            if (data.length > 0) setConversaAtiva(data[0]);
          }
        } else if (data.length > 0) {
          setConversaAtiva(data[0]);
        }
      } catch (err) {
        console.warn("Erro ao carregar conversas:", err.message);
      } finally {
        if (isMounted) setCarregando(false);
      }
    }

    inicializar();

    return () => {
      isMounted = false;
    };
  }, [material]);

  // Carrega mensagens da conversa ativa
  const carregarMensagens = useCallback(async (conversaId) => {
    if (!conversaId) return;
    try {
      const data = await api.get(`/chat/conversas/${conversaId}/mensagens`);
      setMensagens(data);
    } catch (err) {
      console.warn("Erro ao carregar mensagens:", err.message);
    }
  }, []);

  useEffect(() => {
    if (!conversaAtiva) return;
    let isMounted = true;

    api
      .get(`/chat/conversas/${conversaAtiva.id}/mensagens`)
      .then((data) => {
        if (isMounted) setMensagens(data);
      })
      .catch((err) => console.warn(err.message));

    return () => {
      isMounted = false;
    };
  }, [conversaAtiva]);

  useEffect(() => {
    scrollToBottom();
  }, [mensagens]);

  // Atualização periódica de novas mensagens a cada 5 segundos
  useEffect(() => {
    if (!conversaAtiva) return;
    const interval = setInterval(() => {
      carregarMensagens(conversaAtiva.id);
    }, 5000);
    return () => clearInterval(interval);
  }, [conversaAtiva, carregarMensagens]);

  async function enviarMensagem(e) {
    if (e) e.preventDefault();
    if (!textoMensagem.trim() || !conversaAtiva || enviando) return;

    setEnviando(true);
    const textoParaEnviar = textoMensagem.trim();
    setTextoMensagem("");

    try {
      const novaMsg = await api.post(
        `/chat/conversas/${conversaAtiva.id}/mensagens`,
        { texto: textoParaEnviar }
      );
      setMensagens((prev) => [...prev, novaMsg]);
      // Atualiza lista lateral de conversas
      api.get("/chat/conversas").then(setConversas).catch(() => {});
    } catch (err) {
      alert(err.message || "Não foi possível enviar a mensagem.");
      setTextoMensagem(textoParaEnviar);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="chat-page">
      <div className="chat-list">
        <h2>Mensagens</h2>

        {carregando ? (
          <div style={{ padding: "20px", color: "var(--text-light)", fontSize: "14px" }}>
            ⏳ Carregando conversas...
          </div>
        ) : conversas.length === 0 ? (
          <div style={{ padding: "20px", color: "var(--text-light)", fontSize: "13px" }}>
            💬 Nenhuma conversa ativa no momento.
            <br />
            Manifeste interesse em um material ou receba propostas para iniciar uma conversa.
          </div>
        ) : (
          conversas.map((c) => {
            const isAtiva = conversaAtiva && conversaAtiva.id === c.id;
            return (
              <div
                key={c.id}
                className={`chat-preview ${isAtiva ? "active" : ""}`}
                onClick={() => setConversaAtiva(c)}
              >
                <div className="chat-avatar" style={{ overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {c.outro_usuario?.foto ? (
                    <img
                      src={c.outro_usuario.foto}
                      alt={c.outro_usuario?.nome}
                      style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }}
                    />
                  ) : (
                    c.outro_usuario?.tipo === "empresa" ? "🏢" : "👤"
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <strong>{c.outro_usuario?.nome || "Usuário"}</strong>
                    {c.nao_lidas > 0 && (
                      <span
                        style={{
                          background: "var(--primary)",
                          color: "white",
                          borderRadius: "10px",
                          padding: "1px 6px",
                          fontSize: "10px",
                          fontWeight: "bold"
                        }}
                      >
                        {c.nao_lidas}
                      </span>
                    )}
                  </div>
                  <span style={{ display: "block", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }}>
                    📦 {c.material}
                  </span>
                  <small style={{ color: "var(--text-light)", fontSize: "11px" }}>
                    {c.ultima_mensagem}
                  </small>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="chat-window">
        {conversaAtiva ? (
          <>
            <div className="chat-header">
              <div className="chat-avatar" style={{ overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {conversaAtiva.outro_usuario?.foto ? (
                  <img
                    src={conversaAtiva.outro_usuario.foto}
                    alt={conversaAtiva.outro_usuario?.nome}
                    style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }}
                  />
                ) : (
                  conversaAtiva.outro_usuario?.tipo === "empresa" ? "🏢" : "👤"
                )}
              </div>

              <div>
                <strong>{conversaAtiva.outro_usuario?.nome || "Usuário"}</strong>
                <span>Sobre: {conversaAtiva.material}</span>
              </div>
            </div>

            <div className="messages">
              {mensagens.length === 0 ? (
                <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-light)" }}>
                  Envie a primeira mensagem para combinar a coleta deste material.
                </div>
              ) : (
                mensagens.map((msg) => (
                  <div
                    key={msg.id}
                    className={msg.mine || msg.autor === "eu" ? "message mine" : "message"}
                  >
                    <div>{msg.texto}</div>
                    <div
                      style={{
                        fontSize: "10px",
                        opacity: 0.75,
                        textAlign: "right",
                        marginTop: "4px"
                      }}
                    >
                      {new Date(msg.criadoEm).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            <form className="chat-input" onSubmit={enviarMensagem}>
              <input
                value={textoMensagem}
                onChange={(e) => setTextoMensagem(e.target.value)}
                placeholder="Digite sua mensagem de combinação..."
                disabled={enviando}
              />
              <button type="submit" disabled={enviando || !textoMensagem.trim()}>
                ➤
              </button>
            </form>
          </>
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              color: "var(--text-light)"
            }}
          >
            Selecione uma conversa para visualizar as mensagens.
          </div>
        )}
      </div>
    </div>
  );
}

export default Chat;