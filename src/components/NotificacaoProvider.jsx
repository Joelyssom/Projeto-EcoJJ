import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { NotificacaoContext } from "../context/notificacaoContext";

const ICONES_TIPO = {
  sucesso: "✓",
  erro: "!",
  info: "i",
};

const DURACAO_PADRAO_MS = 3500;

export function NotificacaoProvider({ children }) {
  const [notificacoes, setNotificacoes] = useState([]);
  const [confirmacao, setConfirmacao] = useState(null);

  const timersRef = useRef(new Map());
  const confirmResolverRef = useRef(null);
  const nextIdRef = useRef(1);

  const removerNotificacao = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setNotificacoes((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const adicionarNotificacao = useCallback(
    (tipo, mensagem, duracao = DURACAO_PADRAO_MS) => {
      if (!mensagem) return;
      const id = nextIdRef.current++;

      setNotificacoes((prev) => {
        const atualizadas = [...prev, { id, tipo, mensagem }];
        return atualizadas.slice(-4);
      });

      const timer = setTimeout(() => {
        removerNotificacao(id);
      }, duracao);

      timersRef.current.set(id, timer);
    },
    [removerNotificacao]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const notificar = useMemo(
    () => ({
      sucesso: (mensagem, duracao) =>
        adicionarNotificacao("sucesso", mensagem, duracao),
      erro: (mensagem, duracao) =>
        adicionarNotificacao("erro", mensagem, duracao),
      info: (mensagem, duracao) =>
        adicionarNotificacao("info", mensagem, duracao),
    }),
    [adicionarNotificacao]
  );

  const responderConfirmacao = useCallback((resultado) => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(resultado);
      confirmResolverRef.current = null;
    }
    setConfirmacao(null);
  }, []);

  const confirmar = useCallback((opcoes = {}) => {
    return new Promise((resolve) => {
      if (confirmResolverRef.current) {
        confirmResolverRef.current(false);
      }
      confirmResolverRef.current = resolve;
      setConfirmacao({
        titulo: opcoes.titulo || "Confirmar ação",
        mensagem: opcoes.mensagem || "Deseja continuar com esta operação?",
        textoConfirmar: opcoes.textoConfirmar || "Confirmar",
        textoCancelar: opcoes.textoCancelar || "Cancelar",
        perigoso: Boolean(opcoes.perigoso),
      });
    });
  }, []);

  useEffect(() => {
    if (!confirmacao) return;
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        responderConfirmacao(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmacao, responderConfirmacao]);

  const valor = useMemo(
    () => ({
      notificar,
      confirmar,
    }),
    [notificar, confirmar]
  );

  return (
    <NotificacaoContext.Provider value={valor}>
      {children}

      {notificacoes.length > 0 && (
        <div
          className="ecojj-toast-container"
          aria-live="polite"
          aria-atomic="false"
        >
          {notificacoes.map((item) => (
            <div
              key={item.id}
              className={`ecojj-toast ecojj-toast-${item.tipo}`}
              role="status"
            >
              <span className="ecojj-toast-icon" aria-hidden="true">
                {ICONES_TIPO[item.tipo] || "i"}
              </span>
              <span className="ecojj-toast-message">{item.mensagem}</span>
              <button
                type="button"
                className="ecojj-toast-ok"
                onClick={() => removerNotificacao(item.id)}
              >
                OK
              </button>
            </div>
          ))}
        </div>
      )}

      {confirmacao && (
        <div
          className="ecojj-confirm-backdrop"
          onClick={() => responderConfirmacao(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ecojj-confirm-title"
        >
          <div
            className="auth-card ecojj-confirm-card"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="ecojj-confirm-title"
              style={{
                marginTop: 0,
                marginBottom: "10px",
                color: confirmacao.perigoso ? "var(--danger)" : "var(--text)",
              }}
            >
              {confirmacao.titulo}
            </h3>
            <p
              style={{
                fontSize: "14px",
                color: "var(--text-light)",
                lineHeight: 1.5,
                margin: "0 0 20px",
              }}
            >
              {confirmacao.mensagem}
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => responderConfirmacao(false)}
              >
                {confirmacao.textoCancelar}
              </button>
              <button
                type="button"
                className={
                  confirmacao.perigoso ? "danger-confirm-button" : "primary-button"
                }
                style={{ marginTop: 0 }}
                onClick={() => responderConfirmacao(true)}
              >
                {confirmacao.textoConfirmar}
              </button>
            </div>
          </div>
        </div>
      )}
    </NotificacaoContext.Provider>
  );
}

export default NotificacaoProvider;
