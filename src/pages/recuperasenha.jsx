
import { useState } from "react";
import api from "../services/api";

function RecuperarSenha({ emailInicial = "", onVoltar }) {
  const [etapa, setEtapa] = useState(1);
  const [email, setEmail] = useState(emailInicial);
  const [codigo, setCodigo] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");

  async function enviarCodigo(e) {
    e.preventDefault();
    setErro("");
    setMensagem("");
    setCarregando(true);

    try {
      const resposta = await api.post("/auth/forgot-password", {
        email,
      });

      setMensagem(
        resposta.message ||
          "Se o e-mail estiver cadastrado, você receberá um código de recuperação."
      );
      setEtapa(2);
    } catch (err) {
      setErro(err.message || "Não foi possível solicitar o código.");
    } finally {
      setCarregando(false);
    }
  }

  async function verificarCodigo(e) {
    e.preventDefault();
    setErro("");
    setMensagem("");
    setCarregando(true);

    try {
      const resposta = await api.post("/auth/verify-reset-code", {
        email,
        codigo,
      });

      setMensagem(resposta.message || "Código validado!");
      setEtapa(3);
    } catch (err) {
      setErro(err.message || "Código inválido ou expirado.");
    } finally {
      setCarregando(false);
    }
  }

  async function redefinirSenha(e) {
    e.preventDefault();
    setErro("");
    setMensagem("");

    if (novaSenha.length < 8) {
      setErro("A nova senha precisa ter pelo menos 8 caracteres.");
      return;
    }

    if (novaSenha !== confirmarSenha) {
      setErro("As senhas não coincidem.");
      return;
    }

    setCarregando(true);

    try {
      const resposta = await api.post("/auth/reset-password", {
        email,
        codigo,
        novaSenha,
      });

      setMensagem(
        resposta.message ||
          "Senha alterada com sucesso! Você já pode entrar com a nova senha."
      );
      setEtapa(4);
    } catch (err) {
      setErro(err.message || "Não foi possível alterar a senha.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <span>♻️</span> EcoJJ
        </div>

        <h1>Recuperar senha</h1>

        <p className="auth-description">
          {etapa === 1 && "Informe seu e-mail para receber o código de recuperação."}
          {etapa === 2 && "Digite o código de seis dígitos enviado ao seu e-mail."}
          {etapa === 3 && "Crie uma nova senha para sua conta."}
          {etapa === 4 && "Sua senha foi atualizada."}
        </p>

        {erro && (
          <div
            role="alert"
            style={{ color: "var(--danger)", marginBottom: 15, fontSize: 14 }}
          >
            ⚠️ {erro}
          </div>
        )}

        {mensagem && (
          <div
            role="status"
            style={{ marginBottom: 15, fontSize: 14 }}
          >
            {mensagem}
          </div>
        )}

        {etapa === 1 && (
          <form onSubmit={enviarCodigo}>
            <label htmlFor="recuperar-email">E-mail cadastrado</label>
            <input
              id="recuperar-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
              required
            />

            <button className="primary-button" disabled={carregando}>
              {carregando ? "Enviando..." : "Enviar código"}
            </button>
          </form>
        )}

        {etapa === 2 && (
          <form onSubmit={verificarCodigo}>
            <label htmlFor="recuperar-codigo">Código de recuperação</label>
            <input
              id="recuperar-codigo"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              value={codigo}
              onChange={(e) =>
                setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="000000"
              required
            />

            <button className="primary-button" disabled={carregando}>
              {carregando ? "Verificando..." : "Verificar código"}
            </button>

            <button
              type="button"
              className="secondary-button"
              style={{ marginTop: 10 }}
              onClick={() => {
                setEtapa(1);
                setErro("");
                setMensagem("");
              }}
            >
              Voltar ao e-mail
            </button>
          </form>
        )}

        {etapa === 3 && (
          <form onSubmit={redefinirSenha}>
            <label htmlFor="nova-senha">Nova senha</label>
            <input
              id="nova-senha"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={novaSenha}
              onChange={(e) => setNovaSenha(e.target.value)}
              placeholder="Mínimo de 8 caracteres"
              required
            />

            <label htmlFor="confirmar-senha">Confirmar nova senha</label>
            <input
              id="confirmar-senha"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={confirmarSenha}
              onChange={(e) => setConfirmarSenha(e.target.value)}
              placeholder="Digite a senha novamente"
              required
            />

            <button className="primary-button" disabled={carregando}>
              {carregando ? "Alterando..." : "Redefinir senha"}
            </button>
          </form>
        )}

        {etapa === 4 && (
          <button className="primary-button" onClick={onVoltar}>
            Voltar ao login
          </button>
        )}

        {etapa !== 4 && (
          <button
            type="button"
            className="secondary-button"
            style={{ marginTop: 12 }}
            onClick={onVoltar}
          >
            Cancelar e voltar ao login
          </button>
        )}
      </div>
    </div>
  );
}

export default RecuperarSenha;
