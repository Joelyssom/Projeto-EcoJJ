import { useState } from "react";

function Login({ onLogin, onCadastro }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");

  function entrar(e) {
    e.preventDefault();

    onLogin({
      nome: "João",
      email
    });
  }

  return (
    <div className="auth-page">

      <div className="auth-card">

        <div className="auth-logo">
          ♻️ <strong>EcoJJ</strong>
        </div>

        <h1>Bem-vindo de volta</h1>

        <p className="auth-description">
          Entre na sua conta para encontrar ou oferecer materiais.
        </p>

        <form onSubmit={entrar}>

          <label>E-mail</label>

          <input
            type="email"
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label>Senha</label>

          <input
            type="password"
            placeholder="Digite sua senha"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            required
          />

          <button className="primary-button">
            Entrar
          </button>

        </form>

        <button className="forgot-button">
          Esqueci minha senha
        </button>

        <div className="auth-divider">
          Ainda não possui uma conta?
        </div>

        <button
          className="secondary-button"
          onClick={onCadastro}
        >
          Criar conta
        </button>

      </div>

    </div>
  );
}

export default Login;