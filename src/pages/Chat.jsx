import { useState, useEffect, useRef, useCallback } from "react";
import api from "../services/api";
import { useNotificacao } from "../context/notificacaoContext";
import { mensagemAmigavel } from "../utils/validacao";

function formatarHora(dataValor) {
  if (!dataValor) return "";

  let data;
  if (dataValor instanceof Date) {
    data = dataValor;
  } else if (typeof dataValor === "string") {
    const temOffset =
      dataValor.endsWith("Z") ||
      /[+-]\d{2}:?\d{2}$/.test(dataValor.trim());
    const normalizada = temOffset
      ? dataValor.trim()
      : `${dataValor.trim().replace(" ", "T")}Z`;
    data = new Date(normalizada);
  } else {
    data = new Date(dataValor);
  }

  if (Number.isNaN(data.getTime())) return "";

  return data.toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Chat({ material, onAbrirPerfil }) {
  const { notificar, confirmar } = useNotificacao();
  const [conversas, setConversas] = useState([]);
  const [conversaAtiva, setConversaAtiva] = useState(null);
  const [mensagens, setMensagens] = useState([]);
  const [textoMensagem, setTextoMensagem] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [menuAbertoId, setMenuAbertoId] = useState(null);
  const [menuConversaAberto, setMenuConversaAberto] = useState(false);
  const [mensagemEditandoId, setMensagemEditandoId] = useState(null);
  const [textoEdicao, setTextoEdicao] = useState("");
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 650 : false
  );
  const [mostrarListaMobile, setMostrarListaMobile] = useState(true);

  // Estado para o Modal de Perfil Público
  const [perfilPublico, setPerfilPublico] = useState(null);

  const messagesEndRef = useRef(null);
  const prevMensagensLenRef = useRef(0);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    function handleResize() {
      setIsMobile(window.innerWidth <= 650);
    }
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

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
              setMostrarListaMobile(false);
              setCarregando(false);
              return;
            }
          }

          try {
            const payload = material.id
              ? { material_id: material.id }
              : { destinatario_id: material.destinatario_id };
            const res = await api.post("/chat/iniciar", payload);
            const novaLista = await api.get("/chat/conversas");
            if (!isMounted) return;
            setConversas(novaLista);
            const selecionada = novaLista.find((c) => c.id === res.id);
            if (selecionada) {
              setConversaAtiva(selecionada);
              setMostrarListaMobile(false);
            }
          } catch (err) {
            notificar.erro(
              mensagemAmigavel(err, "Não foi possível iniciar a conversa.")
            );
            if (data.length > 0) {
              setConversaAtiva(data[0]);
              setMostrarListaMobile(true);
            }
          }
        } else if (data.length > 0) {
          setConversaAtiva(data[0]);
          setMostrarListaMobile(true);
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
  }, [material, notificar]);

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
    if (mensagens.length > prevMensagensLenRef.current) {
      scrollToBottom();
    }
    prevMensagensLenRef.current = mensagens.length;
  }, [mensagens]);

  useEffect(() => {
    if (menuAbertoId === null && !menuConversaAberto) return;
    function fecharMenu() {
      setMenuAbertoId(null);
      setMenuConversaAberto(false);
    }
    document.addEventListener("click", fecharMenu);
    return () => document.removeEventListener("click", fecharMenu);
  }, [menuAbertoId, menuConversaAberto]);

  const atualizarConversas = useCallback(async () => {
    try {
      const lista = await api.get("/chat/conversas");
      setConversas(lista);
      setConversaAtiva((atual) => {
        if (!atual) return null;
        const atualizada = lista.find((c) => c.id === atual.id);
        return atualizada || atual;
      });
    } catch {
      // Silencia erros de polling em segundo plano
    }
  }, []);

  useEffect(() => {
    if (!conversaAtiva) return;
    const interval = setInterval(() => {
      carregarMensagens(conversaAtiva.id);
      atualizarConversas();
    }, 5000);
    return () => clearInterval(interval);
  }, [conversaAtiva, carregarMensagens, atualizarConversas]);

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
      api.get("/chat/conversas").then(setConversas).catch(() => {});
    } catch (error) {
      notificar.erro(
        mensagemAmigavel(error, "Não foi possível enviar a mensagem.")
      );
      setTextoMensagem(textoParaEnviar);
    } finally {
      setEnviando(false);
    }
  }

  async function abrirPerfilPublico(usuarioId) {
    if (!usuarioId) return;
    if (onAbrirPerfil) {
      onAbrirPerfil(usuarioId);
      return;
    }
    try {
      const data = await api.get(`/usuarios/${usuarioId}/publico`);
      setPerfilPublico(data);
    } catch {
      notificar.erro("Não foi possível carregar os dados do perfil.");
    }
  }

  function selecionarConversa(conversa) {
    setConversaAtiva(conversa);
    setMenuAbertoId(null);
    setMenuConversaAberto(false);
    setMensagemEditandoId(null);
    setTextoEdicao("");
    prevMensagensLenRef.current = 0;
    if (isMobile) {
      setMostrarListaMobile(false);
    }
  }

  async function bloquearUsuario(outroUsuario) {
    setMenuConversaAberto(false);
    if (!outroUsuario?.id) return;

    const confirmado = await confirmar({
      titulo: "Bloquear usuário",
      mensagem: `Deseja bloquear ${outroUsuario.nome || "este usuário"}? A interação com este usuário será limitada: vocês não poderão enviar novas mensagens nem iniciar novas conversas enquanto o bloqueio estiver ativo. O histórico anterior será preservado.`,
      textoConfirmar: "Bloquear",
      textoCancelar: "Cancelar",
      perigoso: true,
    });
    if (!confirmado) return;

    try {
      await api.post("/chat/bloqueios", { usuario_id: outroUsuario.id });
      await atualizarConversas();
      notificar.sucesso("Usuário bloqueado.");
    } catch (error) {
      notificar.erro(
        mensagemAmigavel(error, "Não foi possível bloquear o usuário.")
      );
    }
  }

  async function desbloquearUsuario(outroUsuario) {
    setMenuConversaAberto(false);
    if (!outroUsuario?.id) return;

    try {
      await api.delete(`/chat/bloqueios/${outroUsuario.id}`);
      await atualizarConversas();
      notificar.sucesso("Usuário desbloqueado.");
    } catch (error) {
      notificar.erro(
        mensagemAmigavel(error, "Não foi possível desbloquear o usuário.")
      );
    }
  }

  async function excluirConversa(conversa) {
    setMenuConversaAberto(false);
    if (!conversa?.id) return;

    const confirmado = await confirmar({
      titulo: "Excluir conversa",
      mensagem:
        "Esta conversa será removida da sua lista de conversas. O outro participante continuará vendo normalmente e as mensagens não serão apagadas.",
      textoConfirmar: "Excluir conversa",
      textoCancelar: "Voltar",
      perigoso: true,
    });
    if (!confirmado) return;

    try {
      await api.delete(`/chat/conversas/${conversa.id}`);
      const novaLista = conversas.filter((c) => c.id !== conversa.id);
      setConversas(novaLista);
      if (conversaAtiva && conversaAtiva.id === conversa.id) {
        setConversaAtiva(novaLista[0] || null);
        setMensagens([]);
        if (isMobile) {
          setMostrarListaMobile(true);
        }
      }
      notificar.sucesso("Conversa excluída da sua lista.");
    } catch (error) {
      notificar.erro(
        mensagemAmigavel(error, "Não foi possível excluir a conversa.")
      );
    }
  }

  async function copiarMensagem(msg) {
    setMenuAbertoId(null);
    if (msg.cancelada || !msg.texto) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(msg.texto);
      } else {
        const area = document.createElement("textarea");
        area.value = msg.texto;
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      notificar.sucesso("Mensagem copiada!");
    } catch {
      notificar.erro("Não foi possível copiar a mensagem.");
    }
  }

  function iniciarEdicao(msg) {
    setMenuAbertoId(null);
    setMensagemEditandoId(msg.id);
    setTextoEdicao(msg.texto || "");
  }

  function cancelarEdicao() {
    setMensagemEditandoId(null);
    setTextoEdicao("");
  }

  async function salvarEdicao(e, msgId) {
    if (e) e.preventDefault();
    const textoLimpo = textoEdicao.trim();
    if (!textoLimpo || salvandoEdicao) return;

    setSalvandoEdicao(true);
    try {
      const atualizada = await api.patch(`/chat/mensagens/${msgId}`, {
        texto: textoLimpo,
      });
      setMensagens((prev) =>
        prev.map((m) => (m.id === msgId ? atualizada : m))
      );
      setMensagemEditandoId(null);
      setTextoEdicao("");
      api.get("/chat/conversas").then(setConversas).catch(() => {});
    } catch (error) {
      notificar.erro(
        mensagemAmigavel(error, "Não foi possível editar a mensagem.")
      );
    } finally {
      setSalvandoEdicao(false);
    }
  }

  async function excluirMensagemParaMim(msg) {
    setMenuAbertoId(null);
    const confirmado = await confirmar({
      titulo: "Excluir para mim",
      mensagem:
        "Esta mensagem será ocultada apenas da sua visualização. O outro participante continuará vendo normalmente.",
      textoConfirmar: "Excluir para mim",
      textoCancelar: "Voltar",
    });
    if (!confirmado) return;

    try {
      await api.delete(`/chat/mensagens/${msg.id}/para-mim`);
      setMensagens((prev) => prev.filter((m) => m.id !== msg.id));
      if (mensagemEditandoId === msg.id) {
        cancelarEdicao();
      }
      api.get("/chat/conversas").then(setConversas).catch(() => {});
    } catch (error) {
      notificar.erro(
        mensagemAmigavel(error, "Não foi possível excluir a mensagem.")
      );
    }
  }

  async function cancelarEnvioParaTodos(msg) {
    setMenuAbertoId(null);
    const confirmado = await confirmar({
      titulo: "Cancelar envio para todos",
      mensagem:
        "Deseja cancelar o envio desta mensagem? O conteúdo será removido para todos os participantes.",
      textoConfirmar: "Cancelar envio",
      textoCancelar: "Voltar",
      perigoso: true,
    });
    if (!confirmado) return;

    try {
      const cancelada = await api.delete(`/chat/mensagens/${msg.id}/para-todos`);
      setMensagens((prev) =>
        prev.map((m) => (m.id === msg.id ? cancelada : m))
      );
      if (mensagemEditandoId === msg.id) {
        cancelarEdicao();
      }
      api.get("/chat/conversas").then(setConversas).catch(() => {});
    } catch (error) {
      notificar.erro(
        mensagemAmigavel(error, "Não foi possível cancelar o envio.")
      );
    }
  }

  const exibirLista = !isMobile || mostrarListaMobile;
  const exibirJanela = !isMobile || !mostrarListaMobile;

  return (
    <div className="chat-page">
      {exibirLista && (
        <div className="chat-list">
          <h2>Mensagens</h2>

          {carregando ? (
            <div style={{ padding: "20px", color: "var(--text-light)", fontSize: "14px" }}>
              ⏳ Carregando conversas...
            </div>
          ) : conversas.length === 0 ? (
            <div style={{ padding: "20px", color: "var(--text-light)", fontSize: "13px" }}>
              💬 Nenhuma conversa ativa no momento.
            </div>
          ) : (
            conversas.map((c) => {
              const isAtiva = conversaAtiva && conversaAtiva.id === c.id;
              return (
                <div
                  key={c.id}
                  className={`chat-preview ${isAtiva && !isMobile ? "active" : ""}`}
                  style={{ cursor: "pointer" }}
                  onClick={() => selecionarConversa(c)}
                >
                  <div
                    className="chat-avatar"
                    style={{ overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                    title="Ver perfil"
                    onClick={(e) => {
                      e.stopPropagation();
                      abrirPerfilPublico(c.outro_usuario?.id);
                    }}
                  >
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

                  <div style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                      <strong
                        style={{ cursor: "pointer", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                        onClick={(e) => {
                          e.stopPropagation();
                          abrirPerfilPublico(c.outro_usuario?.id);
                        }}
                      >
                        {c.outro_usuario?.nome || "Usuário"}
                      </strong>
                      {c.bloqueio?.bloqueado && (
                        <span className="chat-blocked-badge">Bloqueado</span>
                      )}
                      {c.nao_lidas > 0 && (
                        <span
                          style={{
                            background: "var(--primary)",
                            color: "white",
                            borderRadius: "10px",
                            padding: "1px 6px",
                            fontSize: "10px",
                            fontWeight: "bold",
                            flexShrink: 0
                          }}
                        >
                          {c.nao_lidas}
                        </span>
                      )}
                    </div>
                    <span style={{ display: "block", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }}>
                      📦 {c.material}
                    </span>
                    <small
                      style={{
                        color: "var(--text-light)",
                        fontSize: "11px",
                        display: "block",
                        textOverflow: "ellipsis",
                        overflow: "hidden",
                        whiteSpace: "nowrap",
                        marginTop: "2px"
                      }}
                    >
                      {c.ultima_mensagem}
                    </small>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {exibirJanela && (
        <div className="chat-window">
          {conversaAtiva ? (
            <>
              <div className="chat-header">
                {isMobile && (
                  <button
                    type="button"
                    className="mobile-back-chat-btn"
                    onClick={() => setMostrarListaMobile(true)}
                  >
                    ← Conversas
                  </button>
                )}

                <div
                  className="chat-avatar"
                  style={{ overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                  title="Ver perfil"
                  onClick={() => abrirPerfilPublico(conversaAtiva.outro_usuario?.id)}
                >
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

                <div
                  style={{ cursor: "pointer", minWidth: 0, flex: 1 }}
                  onClick={() => abrirPerfilPublico(conversaAtiva.outro_usuario?.id)}
                  title="Ver perfil"
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                    <strong style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {conversaAtiva.outro_usuario?.nome || "Usuário"}
                    </strong>
                    {conversaAtiva.bloqueio?.bloqueado && (
                      <span className="chat-blocked-badge">Bloqueado</span>
                    )}
                  </div>
                  <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    Sobre: {conversaAtiva.material}
                  </span>
                </div>

                <div className="chat-header-actions">
                  <button
                    type="button"
                    className="chat-header-menu-btn"
                    title="Opções da conversa"
                    aria-label="Opções da conversa"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuAbertoId(null);
                      setMenuConversaAberto((prev) => !prev);
                    }}
                  >
                    ⋮
                  </button>

                  {menuConversaAberto && (
                    <div
                      className="chat-header-menu"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setMenuConversaAberto(false);
                          abrirPerfilPublico(conversaAtiva.outro_usuario?.id);
                        }}
                      >
                        👤 Ver perfil
                      </button>

                      {conversaAtiva.bloqueio?.eu_bloqueei ? (
                        <button
                          type="button"
                          onClick={() => desbloquearUsuario(conversaAtiva.outro_usuario)}
                        >
                          🔓 Desbloquear usuário
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="danger-item"
                          onClick={() => bloquearUsuario(conversaAtiva.outro_usuario)}
                        >
                          🚫 Bloquear usuário
                        </button>
                      )}

                      <button
                        type="button"
                        className="danger-item"
                        onClick={() => excluirConversa(conversaAtiva)}
                      >
                        🗑️ Excluir conversa
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="messages">
                {mensagens.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-light)" }}>
                    Envie a primeira mensagem para combinar a coleta deste material.
                  </div>
                ) : (
                  mensagens.map((msg) => {
                    const isMine = msg.mine || msg.autor === "eu";
                    const estaEditando = mensagemEditandoId === msg.id;
                    const menuAberto = menuAbertoId === msg.id;

                    return (
                      <div
                        key={msg.id}
                        className={isMine ? "message mine" : "message"}
                      >
                        {!estaEditando && (
                          <button
                            type="button"
                            className="message-menu-btn"
                            title="Opções da mensagem"
                            aria-label="Opções da mensagem"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuAbertoId(menuAberto ? null : msg.id);
                            }}
                          >
                            ⋯
                          </button>
                        )}

                        {menuAberto && (
                          <div
                            className="message-menu"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {!msg.cancelada && (
                              <button
                                type="button"
                                onClick={() => copiarMensagem(msg)}
                              >
                                📋 Copiar
                              </button>
                            )}
                            {isMine && !msg.cancelada && (
                              <button
                                type="button"
                                onClick={() => iniciarEdicao(msg)}
                              >
                                ✏️ Editar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => excluirMensagemParaMim(msg)}
                            >
                              🙈 Excluir para mim
                            </button>
                            {isMine && !msg.cancelada && (
                              <button
                                type="button"
                                className="danger-item"
                                onClick={() => cancelarEnvioParaTodos(msg)}
                              >
                                🚫 Cancelar para todos
                              </button>
                            )}
                          </div>
                        )}

                        {estaEditando ? (
                          <form
                            className="message-edit-form"
                            onSubmit={(e) => salvarEdicao(e, msg.id)}
                          >
                            <input
                              value={textoEdicao}
                              onChange={(e) => setTextoEdicao(e.target.value)}
                              maxLength={2000}
                              disabled={salvandoEdicao}
                              autoFocus
                            />
                            <div className="message-edit-actions">
                              <button
                                type="button"
                                onClick={cancelarEdicao}
                                disabled={salvandoEdicao}
                                style={{ background: "#e0e0e0", color: "#333" }}
                              >
                                Cancelar
                              </button>
                              <button
                                type="submit"
                                disabled={salvandoEdicao || !textoEdicao.trim()}
                                style={{ background: "#1b5e20", color: "white" }}
                              >
                                {salvandoEdicao ? "Salvando..." : "Salvar"}
                              </button>
                            </div>
                          </form>
                        ) : msg.cancelada ? (
                          <div className="message-cancelled">
                            🚫 Mensagem cancelada
                          </div>
                        ) : (
                          <div>{msg.texto}</div>
                        )}

                        <div
                          style={{
                            fontSize: "10px",
                            opacity: 0.75,
                            textAlign: "right",
                            marginTop: "4px",
                          }}
                        >
                          {msg.editada && !msg.cancelada ? "Editada · " : ""}
                          {formatarHora(msg.criadoEm)}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {conversaAtiva.bloqueio?.bloqueado ? (
                <div className="chat-blocked-banner">
                  <span>
                    {conversaAtiva.bloqueio.eu_bloqueei
                      ? "🚫 Você bloqueou este usuário. Não é possível enviar mensagens."
                      : "🚫 Você não pode enviar mensagens para este usuário."}
                  </span>
                  {conversaAtiva.bloqueio.eu_bloqueei && (
                    <button
                      type="button"
                      onClick={() => desbloquearUsuario(conversaAtiva.outro_usuario)}
                    >
                      Desbloquear
                    </button>
                  )}
                </div>
              ) : (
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
              )}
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
      )}

      {/* Modal de Perfil Público */}
      {perfilPublico && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000
          }}
          onClick={() => setPerfilPublico(null)}
        >
          <div
            style={{
              background: "#fff",
              padding: "30px",
              borderRadius: "12px",
              width: "450px",
              maxWidth: "90%",
              boxShadow: "0 4px 20px rgba(0,0,0,0.15)",
              position: "relative"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setPerfilPublico(null)}
              style={{
                position: "absolute",
                top: "15px",
                right: "15px",
                background: "transparent",
                border: "none",
                fontSize: "18px",
                cursor: "pointer",
                fontWeight: "bold"
              }}
            >
              ✕
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: "20px", marginBottom: "20px" }}>
              <div
                style={{
                  width: "80px",
                  height: "80px",
                  borderRadius: "50%",
                  overflow: "hidden",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "#eee",
                  fontSize: "30px"
                }}
              >
                {perfilPublico.usuario.foto ? (
                  <img
                    src={perfilPublico.usuario.foto}
                    alt={perfilPublico.usuario.nome}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  perfilPublico.usuario.tipo === "empresa" ? "🏢" : "👤"
                )}
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: "18px" }}>{perfilPublico.usuario.nome}</h3>
                <span style={{ fontSize: "13px", color: "var(--text-light)" }}>
                  {perfilPublico.usuario.cidade && perfilPublico.usuario.estado
                    ? `${perfilPublico.usuario.cidade} - ${perfilPublico.usuario.estado}`
                    : "Localização não informada"}
                </span>
                <div style={{ marginTop: "5px" }}>
                  <span style={{ background: "#e1f5fe", color: "#0288d1", padding: "2px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: "bold" }}>
                    {perfilPublico.usuario.tipo === "empresa" ? "Empresa / Cooperativa" : "Usuário Comum"}
                  </span>
                </div>
              </div>
            </div>

            {perfilPublico.usuario.bio && (
              <p style={{ fontSize: "13px", fontStyle: "italic", color: "#555", marginBottom: "15px" }}>
                "{perfilPublico.usuario.bio}"
              </p>
            )}

            {perfilPublico.usuario.tipo === "empresa" && (
              <div style={{ background: "#f9f9f9", padding: "10px", borderRadius: "8px", fontSize: "12px", marginBottom: "15px" }}>
                <div><strong>Razão Social:</strong> {perfilPublico.usuario.razaoSocial || "Não informada"}</div>
                <div><strong>CNPJ:</strong> {perfilPublico.usuario.cnpj || "Não informado"}</div>
                <div><strong>Categoria:</strong> {perfilPublico.usuario.categoria || "Não informada"}</div>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px", textAlign: "center", borderTop: "1px solid #eee", paddingTop: "15px" }}>
              <div>
                <div style={{ fontSize: "18px", fontWeight: "bold", color: "var(--primary)" }}>{perfilPublico.estatisticas.publicacoes}</div>
                <div style={{ fontSize: "11px", color: "#777" }}>Publicações</div>
              </div>
              <div>
                <div style={{ fontSize: "18px", fontWeight: "bold", color: "var(--primary)" }}>{perfilPublico.estatisticas.coletas}</div>
                <div style={{ fontSize: "11px", color: "#777" }}>Coletas</div>
              </div>
              <div>
                <div style={{ fontSize: "18px", fontWeight: "bold", color: "var(--primary)" }}>★ {perfilPublico.estatisticas.avaliacao}</div>
                <div style={{ fontSize: "11px", color: "#777" }}>Avaliação</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Chat;