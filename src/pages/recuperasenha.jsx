
import { useState } from "react";
import api from "../services/api";
import { useNotificacao } from "../context/notificacaoContext";
import { EMAIL_REGEX } from "../utils/validacao";

function RecuperarSenha({ emailInicial = "", onVoltar }) {
  const { notificar } = useNotificacao();

  const [etapa, setEtapa] = useState(1);
  const [email, setEmail] = useState(emailInicial);
  const [codigo, setCodigo] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [errosCampos, setErrosCampos] = useState({});

  function limparErroCampo(campo) {
    setErrosCampos((prev) => {
      if (!prev[campo]) return prev;
      const copia = { ...prev };
      delete copia[campo];
      return copia;
    });
  }

  function obterDados(resposta) {
    return resposta?.data ?? resposta;
  }

  function obterMensagemErro(err, mensagemPadrao) {
    return (
      err.response?.data?.erro ||
      err.response?.data?.mensagem ||
      err.message ||
      mensagemPadrao
    );
  }

  async function enviarCodigo(e) {
    if (e && e.preventDefault) e.preventDefault();

    setErro("");
    setMensagem("");

    const emailLimpo = email.trim().toLowerCase();

    if (!emailLimpo) {
      setErrosCampos({ email: "Informe seu e-mail." });
      return;
    }
    if (!EMAIL_REGEX.test(emailLimpo)) {
      setErrosCampos({ email: "Informe um e-mail válido." });
      return;
    }

    setErrosCampos({});
    setCarregando(true);

    try {
      const resposta = await api.post("/auth/forgot-password", {
        email: emailLimpo,
      });

      const dados = obterDados(resposta);

      setMensagem(
        dados?.mensagem ||
          dados?.message ||
          "Se o e-mail estiver cadastrado, você receberá um código de recuperação."
      );

      setEtapa(2);
    } catch (err) {
      setErro(
        obterMensagemErro(
          err,
          "Não foi possível solicitar o código de recuperação."
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  async function verificarCodigo(e) {
    e.preventDefault();

    setErro("");
    setMensagem("");

    const codigoLimpo = codigo.trim();

    if (!/^\d{6}$/.test(codigoLimpo)) {
      setErrosCampos({ codigo: "O código de recuperação deve ter 6 dígitos numéricos." });
      return;
    }

    setErrosCampos({});
    setCarregando(true);

    try {
      const resposta = await api.post("/auth/verify-reset-code", {
        email: email.trim().toLowerCase(),
        codigo: codigoLimpo,
      });

      const dados = obterDados(resposta);

      setMensagem(
        dados?.mensagem ||
          dados?.message ||
          "Código verificado. Você pode cadastrar uma nova senha."
      );

      setEtapa(3);
    } catch (err) {
      setErro(
        obterMensagemErro(
          err,
          "Código inválido, expirado ou limite de tentativas atingido."
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  async function redefinirSenha(e) {
    e.preventDefault();

    setErro("");
    setMensagem("");

    const novosErros = {};
    if (!novaSenha || novaSenha.length < 8) {
      novosErros.novaSenha = "A nova senha precisa ter pelo menos 8 caracteres.";
    }
    if (!confirmarSenha) {
      novosErros.confirmarSenha = "Confirme a nova senha.";
    } else if (novaSenha !== confirmarSenha) {
      novosErros.confirmarSenha = "As senhas não coincidem.";
    }

    if (Object.keys(novosErros).length > 0) {
      setErrosCampos(novosErros);
      return;
    }

    setErrosCampos({});
    setCarregando(true);

    try {
      const resposta = await api.post("/auth/reset-password", {
        email: email.trim().toLowerCase(),
        codigo: codigo.trim(),
        novaSenha,
        confirmarSenha,
      });

      const dados = obterDados(resposta);

      setMensagem(
        dados?.mensagem ||
          dados?.message ||
          "Senha alterada com sucesso! Faça login com sua nova senha."
      );
      notificar.sucesso("Senha alterada com sucesso!");

      setEtapa(4);
    } catch (err) {
      setErro(
        obterMensagemErro(
          err,
          "Não foi possível alterar a senha."
        )
      );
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
          {etapa === 1 &&
            "Informe seu e-mail para receber o código de recuperação."}

          {etapa === 2 &&
            "Digite o código de seis dígitos enviado ao seu e-mail."}

          {etapa === 3 &&
            "Crie uma nova senha para sua conta."}

          {etapa === 4 &&
            "Sua senha foi atualizada com sucesso!"}
        </p>

        {erro && (
          <div
            role="alert"
            style={{
              color: "var(--danger)",
              marginBottom: 15,
              fontSize: 14,
              fontWeight: "600",
            }}
          >
            ⚠️ {erro}
          </div>
        )}

        {mensagem && (
          <div
            role="status"
            style={{
              color: etapa === 4 ? "#2e7d32" : "var(--text-color, #333)",
              backgroundColor: etapa === 4 ? "#e8f5e9" : "#f5f5f5",
              padding: "10px 14px",
              borderRadius: "6px",
              marginBottom: 15,
              fontSize: 14,
            }}
          >
            {mensagem}
          </div>
        )}

        {etapa === 1 && (
          <form onSubmit={enviarCodigo} noValidate>
            <label htmlFor="recuperar-email">
              E-mail cadastrado
            </label>

            <input
              id="recuperar-email"
              type="email"
              value={email}
              className={errosCampos.email ? "field-error" : ""}
              aria-invalid={Boolean(errosCampos.email)}
              onChange={(e) => {
                setEmail(e.target.value);
                limparErroCampo("email");
              }}
              placeholder="seu@email.com"
            />
            {errosCampos.email && (
              <span className="field-error-text">{errosCampos.email}</span>
            )}

            <button
              type="submit"
              className="primary-button"
              disabled={carregando}
              style={{ marginTop: 15 }}
            >
              {carregando ? "Enviando..." : "Enviar código"}
            </button>
          </form>
        )}

        {etapa === 2 && (
          <form onSubmit={verificarCodigo} noValidate>
            <label htmlFor="recuperar-codigo">
              Código de recuperação (6 dígitos)
            </label>

            <input
              id="recuperar-codigo"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={codigo}
              className={errosCampos.codigo ? "field-error" : ""}
              aria-invalid={Boolean(errosCampos.codigo)}
              onChange={(e) => {
                setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6));
                limparErroCampo("codigo");
              }}
              placeholder="000000"
            />
            {errosCampos.codigo && (
              <span className="field-error-text">{errosCampos.codigo}</span>
            )}

            <button
              type="submit"
              className="primary-button"
              disabled={carregando}
              style={{ marginTop: 15 }}
            >
              {carregando ? "Verificando..." : "Verificar código"}
            </button>

            <div style={{ display: "flex", gap: "10px", marginTop: 12 }}>
              <button
                type="button"
                className="secondary-button"
                style={{ flex: 1 }}
                disabled={carregando}
                onClick={enviarCodigo}
              >
                Reenviar código
              </button>

              <button
                type="button"
                className="secondary-button"
                style={{ flex: 1 }}
                disabled={carregando}
                onClick={() => {
                  setEtapa(1);
                  setErro("");
                  setMensagem("");
                  setErrosCampos({});
                }}
              >
                Alterar e-mail
              </button>
            </div>
          </form>
        )}

        {etapa === 3 && (
          <form onSubmit={redefinirSenha} noValidate>
            <label htmlFor="nova-senha">
              Nova senha
            </label>

            <input
              id="nova-senha"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={novaSenha}
              className={errosCampos.novaSenha ? "field-error" : ""}
              aria-invalid={Boolean(errosCampos.novaSenha)}
              onChange={(e) => {
                setNovaSenha(e.target.value);
                limparErroCampo("novaSenha");
              }}
              placeholder="Mínimo de 8 caracteres"
            />
            {errosCampos.novaSenha && (
              <span className="field-error-text">{errosCampos.novaSenha}</span>
            )}

            <label
              htmlFor="confirmar-senha"
              style={{ marginTop: 10 }}
            >
              Confirmar nova senha
            </label>

            <input
              id="confirmar-senha"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={confirmarSenha}
              className={errosCampos.confirmarSenha ? "field-error" : ""}
              aria-invalid={Boolean(errosCampos.confirmarSenha)}
              onChange={(e) => {
                setConfirmarSenha(e.target.value);
                limparErroCampo("confirmarSenha");
              }}
              placeholder="Digite a senha novamente"
            />
            {errosCampos.confirmarSenha && (
              <span className="field-error-text">{errosCampos.confirmarSenha}</span>
            )}

            <button
              type="submit"
              className="primary-button"
              disabled={carregando}
              style={{ marginTop: 15 }}
            >
              {carregando ? "Alterando..." : "Redefinir senha"}
            </button>
          </form>
        )}

        {etapa === 4 && (
          <button
            type="button"
            className="primary-button"
            style={{ marginTop: 10 }}
            onClick={onVoltar}
          >
            Voltar para o login
          </button>
        )}

        {etapa !== 4 && (
          <button
            type="button"
            className="secondary-button"
            style={{ marginTop: 14 }}
            disabled={carregando}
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
