import { useState } from "react";

function Cadastro({ onCadastro, onVoltar }) {
  const [tipo, setTipo] = useState("pessoa");

  return (
    <div className="auth-page">

      <div className="auth-card cadastro-card">

        <div className="auth-logo">
          ♻️ <strong>EcoJJ</strong>
        </div>

        <h1>Crie sua conta</h1>

        <p className="auth-description">
          Faça parte da rede de reaproveitamento.
        </p>

        <div className="account-type">

          <button
            className={tipo === "pessoa" ? "selected" : ""}
            onClick={() => setTipo("pessoa")}
          >
            👤 Pessoa
          </button>

          <button
            className={tipo === "empresa" ? "selected" : ""}
            onClick={() => setTipo("empresa")}
          >
            🏢 Empresa
          </button>

        </div>

        <label>Nome</label>
        <input placeholder="Seu nome" />

        <label>E-mail</label>
        <input type="email" placeholder="seu@email.com" />

        {tipo === "empresa" && (
          <>
            <label>Razão social</label>
            <input placeholder="Razão social" />

            <label>CNPJ</label>
            <input placeholder="00.000.000/0000-00" />

            <label>Categoria de atuação</label>
            <input placeholder="Ex.: Reciclagem" />
          </>
        )}

        <label>Senha</label>
        <input type="password" placeholder="Crie uma senha" />

        <button
          className="primary-button"
          onClick={onCadastro}
        >
          Criar conta
        </button>

        <button
          className="back-button"
          onClick={onVoltar}
        >
          ← Voltar para login
        </button>

      </div>

    </div>
  );
}

export default Cadastro;