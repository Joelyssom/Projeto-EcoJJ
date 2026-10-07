import { useState } from "react";

function Login({ onLogin, onCadastro }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");

  async function entrar(e) {
    e.preventDefault();
    setErro("");
    setCarregando(true);

    try {
      const resposta = await fetch("http://localhost:3001/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email, senha })
      });

      const dados = await resposta.json();

      if (!resposta.ok) {
        setErro(dados.erro || "Erro ao fazer login.");
        setCarregando(false);
        return;
      }

      localStorage.setItem("ecojj_token", dados.token);
      localStorage.setItem("ecojj_usuario", JSON.stringify(dados.usuario));

      onLogin(dados.usuario);
    } catch (err) {
      setErro("Não foi possível conectar ao servidor EcoJJ.");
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
              fontWeight: "bold"
            }}
          >
            ⚠️ {erro}
          </div>
        )}

        <form onSubmit={entrar}>
          <label htmlFor="login-email">E-mail</label>
          <input
            id="login-email"
            type="email"
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label htmlFor="login-senha">Senha</label>
          <input
            id="login-senha"
            type="password"
            placeholder="••••••••"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            required
          />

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