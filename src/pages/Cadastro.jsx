import { useState } from "react";
import api from "../services/api";

function Cadastro({ onCadastro, onVoltar }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [tipo, setTipo] = useState("comum");
  const [razaoSocial, setRazaoSocial] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [categoria, setCategoria] = useState("Reciclagem");

  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");

  async function cadastrar(e) {
    e.preventDefault();
    setErro("");
    setCarregando(true);

    const dados = {
      nome,
      email,
      senha,
      tipo
    };

    if (tipo === "empresa") {
      dados.razaoSocial = razaoSocial;
      dados.cnpj = cnpj;
      dados.categoria = categoria;
    }

    try {
      await api.post("/auth/register", dados);

      alert("Conta criada com sucesso! Faça login para continuar.");
      onCadastro();
    } catch (err) {
      setErro(err.message || "Não foi possível realizar o cadastro.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card cadastro-card">
        <div className="auth-logo">
          <span>♻️</span> EcoJJ
        </div>

        <h1>Criar Conta</h1>

        <p className="auth-description">
          Junte-se à rede EcoJJ para negociar e reaproveitar materiais.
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

        <form onSubmit={cadastrar}>
          <label>Tipo de conta</label>
          <div className="account-type">
            <button
              type="button"
              className={tipo === "comum" ? "selected" : ""}
              onClick={() => setTipo("comum")}
            >
              👤 Pessoa Física / Autônomo
            </button>

            <button
              type="button"
              className={tipo === "empresa" ? "selected" : ""}
              onClick={() => setTipo("empresa")}
            >
              🏢 Empresa / Cooperativa
            </button>
          </div>

          <label htmlFor="cad-nome">
            {tipo === "empresa" ? "Nome do responsável" : "Nome completo"}
          </label>
          <input
            id="cad-nome"
            type="text"
            placeholder={tipo === "empresa" ? "Ex.: João Silva" : "Seu nome"}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            required
          />

          <label htmlFor="cad-email">E-mail</label>
          <input
            id="cad-email"
            type="email"
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label htmlFor="cad-senha">Senha</label>
          <input
            id="cad-senha"
            type="password"
            placeholder="•••••••• (mínimo 6 caracteres)"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            required
          />

          {tipo === "empresa" && (
            <>
              <label htmlFor="cad-razao">Razão Social ou Nome do Negócio</label>
              <input
                id="cad-razao"
                type="text"
                placeholder="Ex.: EcoRecicla Cooperativa ou JP Sucatas LTDA"
                value={razaoSocial}
                onChange={(e) => setRazaoSocial(e.target.value)}
                required
              />

              <label htmlFor="cad-cnpj">CNPJ</label>
              <input
                id="cad-cnpj"
                type="text"
                placeholder="00.000.000/0001-00"
                value={cnpj}
                onChange={(e) => setCnpj(e.target.value)}
                required
              />

              <label htmlFor="cad-categoria">Categoria de Atuação</label>
              <select
                id="cad-categoria"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                style={{
                  width: "100%",
                  border: "1px solid var(--border)",
                  borderRadius: "9px",
                  padding: "13px",
                  background: "white",
                  color: "var(--text)"
                }}
              >
                <option value="Reciclagem">Coleta e Reciclagem</option>
                <option value="Indústria">Indústria / Transformação</option>
                <option value="Comércio">Comércio / Reuso</option>
                <option value="ONG / Cooperativa">ONG / Cooperativa</option>
                <option value="Pequeno Negócio">Pequeno Negócio / Sucata</option>
              </select>
            </>
          )}

          <p
            style={{
              fontSize: "12px",
              color: "var(--text-light)",
              margin: "12px 0",
              lineHeight: "1.4"
            }}
          >
            🔒 <strong>Privacidade (LGPD):</strong> Ao cadastrar-se, você concorda que seus dados de contato serão utilizados exclusivamente para viabilizar negociações de reciclagem na plataforma.
          </p>

          <button
            type="submit"
            className="primary-button"
            disabled={carregando}
          >
            {carregando ? "Cadastrando..." : "Cadastrar"}
          </button>
        </form>

        <div className="auth-divider">ou</div>

        <button
          type="button"
          className="secondary-button"
          onClick={onVoltar}
        >
          Já tenho uma conta
        </button>
      </div>
    </div>
  );
}

export default Cadastro;
