
import { useState } from "react";
import api from "../services/api";
import { EMAIL_REGEX } from "../utils/validacao";

function Login({ onLogin, onCadastro, onRecuperarSenha }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [carregando, setCarregando] = useState(false);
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

  async function entrar(e) {
    e.preventDefault();
    setErro("");

    const novosErros = {};
    const emailLimpo = email.trim();
    if (!emailLimpo) {
      novosErros.email = "Informe seu e-mail.";
    } else if (!EMAIL_REGEX.test(emailLimpo)) {
      novosErros.email = "Informe um e-mail válido.";
    }

    if (!senha) {
      novosErros.senha = "Informe sua senha.";
    }

    if (Object.keys(novosErros).length > 0) {
      setErrosCampos(novosErros);
      return;
    }

    setErrosCampos({});
    setCarregando(true);

    try {
      const dados = await api.post("/auth/login", { email: emailLimpo, senha });

      localStorage.setItem("ecojj_token", dados.token);
      localStorage.setItem("ecojj_usuario", JSON.stringify(dados.usuario));

      onLogin(dados.usuario);
    } catch (err) {
      setErro(err.message || "Erro ao fazer login.");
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

        <h1>Entrar</h1>

        <p className="auth-description">
          Acesse a plataforma de reciclagem e reaproveitamento de materiais.
        </p>

        {erro && (
          <div
            className="auth-error-message"
            style={{
              color: "var(--danger)",
              marginBottom: "15px",
              fontSize: "14px",
              fontWeight: "bold",
            }}
          >
            ⚠️ {erro}
          </div>
        )}

        <form onSubmit={entrar} noValidate>
          <label htmlFor="login-email">E-mail</label>
          <input
            id="login-email"
            type="email"
            placeholder="seu@email.com"
            value={email}
            className={errosCampos.email ? "field-error" : ""}
            aria-invalid={Boolean(errosCampos.email)}
            onChange={(e) => {
              setEmail(e.target.value);
              limparErroCampo("email");
            }}
          />
          {errosCampos.email && (
            <span className="field-error-text">{errosCampos.email}</span>
          )}

          <label htmlFor="login-senha">Senha</label>
          <div style={{ position: "relative" }}>
            <input
              id="login-senha"
              type={mostrarSenha ? "text" : "password"}
              placeholder="••••••••"
              value={senha}
              className={errosCampos.senha ? "field-error" : ""}
              aria-invalid={Boolean(errosCampos.senha)}
              onChange={(e) => {
                setSenha(e.target.value);
                limparErroCampo("senha");
              }}
              style={{ width: "100%", paddingRight: "42px" }}
            />

            <button
              type="button"
              onClick={() => setMostrarSenha((prev) => !prev)}
              aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
              title={mostrarSenha ? "Ocultar senha" : "Ver senha"}
              style={{
                position: "absolute",
                right: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                background: "none",
                border: "none",
                padding: "4px",
                cursor: "pointer",
                color: "var(--text-light, #666)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {mostrarSenha ? (
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              ) : (
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>
          {errosCampos.senha && (
            <span className="field-error-text">{errosCampos.senha}</span>
          )}

          <div style={{ textAlign: "right", margin: "10px 0 18px" }}>
            <button
              type="button"
              onClick={() => onRecuperarSenha?.(email)}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                color: "var(--primary)",
                cursor: "pointer",
                fontSize: "14px",
                fontWeight: "600",
              }}
            >
              Esqueceu sua senha?
            </button>
          </div>

          <button
            type="submit"
            className="primary-button"
            disabled={carregando}
          >
            {carregando ? "Entrando..." : "Entrar"}
          </button>
        </form>

        <div className="auth-divider">ou</div>

        <button
          type="button"
          className="secondary-button"
          onClick={onCadastro}
        >
          Criar uma conta
        </button>
      </div>
    </div>
  );
}

export default Login;