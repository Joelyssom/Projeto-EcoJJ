import { useState } from "react";
import api from "../services/api";
import { useNotificacao } from "../context/notificacaoContext";
import { EMAIL_REGEX, mensagemAmigavel } from "../utils/validacao";

function Cadastro({ onCadastro, onVoltar }) {
  const { notificar } = useNotificacao();

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [tipo, setTipo] = useState("comum");
  const [razaoSocial, setRazaoSocial] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [categoria, setCategoria] = useState("Reciclagem");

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

  function validarFormulario() {
    const novosErros = {};

    if (!nome.trim()) {
      novosErros.nome =
        tipo === "empresa"
          ? "Informe o nome do responsável."
          : "Informe seu nome completo.";
    }

    const emailLimpo = email.trim();
    if (!emailLimpo) {
      novosErros.email = "Informe seu e-mail.";
    } else if (!EMAIL_REGEX.test(emailLimpo)) {
      novosErros.email = "Informe um e-mail válido.";
    }

    if (!senha) {
      novosErros.senha = "Informe uma senha.";
    } else if (senha.length < 8) {
      novosErros.senha = "A senha deve ter pelo menos 8 caracteres.";
    }

    if (tipo === "empresa") {
      if (!razaoSocial.trim()) {
        novosErros.razaoSocial = "Informe a razão social ou nome do negócio.";
      }
      if (!cnpj.trim()) {
        novosErros.cnpj = "Informe o CNPJ.";
      }
      if (!categoria.trim()) {
        novosErros.categoria = "Selecione a categoria de atuação.";
      }
    }

    return novosErros;
  }

  async function cadastrar(e) {
    e.preventDefault();
    setErro("");

    const novosErros = validarFormulario();
    if (Object.keys(novosErros).length > 0) {
      setErrosCampos(novosErros);
      return;
    }

    setErrosCampos({});
    setCarregando(true);

    const dados = {
      nome: nome.trim(),
      email: email.trim(),
      senha,
      tipo
    };

    if (tipo === "empresa") {
      dados.razaoSocial = razaoSocial.trim();
      dados.cnpj = cnpj.trim();
      dados.categoria = categoria;
    }

    try {
      await api.post("/auth/register", dados);

      notificar.sucesso("Cadastro realizado com sucesso!");
      onCadastro();
    } catch (err) {
      const msg = mensagemAmigavel(err, "Não foi possível realizar o cadastro.");
      setErro(msg);
      notificar.erro(msg);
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

        <form onSubmit={cadastrar} noValidate>
          <label>Tipo de conta</label>
          <div className="account-type">
            <button
              type="button"
              className={tipo === "comum" ? "selected" : ""}
              onClick={() => {
                setTipo("comum");
                limparErroCampo("razaoSocial");
                limparErroCampo("cnpj");
                limparErroCampo("categoria");
              }}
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
            className={errosCampos.nome ? "field-error" : ""}
            aria-invalid={Boolean(errosCampos.nome)}
            onChange={(e) => {
              setNome(e.target.value);
              limparErroCampo("nome");
            }}
          />
          {errosCampos.nome && (
            <span className="field-error-text">{errosCampos.nome}</span>
          )}

          <label htmlFor="cad-email">E-mail</label>
          <input
            id="cad-email"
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

          <label htmlFor="cad-senha">Senha</label>
          <input
            id="cad-senha"
            type="password"
            placeholder="•••••••• (mínimo 8 caracteres)"
            value={senha}
            className={errosCampos.senha ? "field-error" : ""}
            aria-invalid={Boolean(errosCampos.senha)}
            onChange={(e) => {
              setSenha(e.target.value);
              limparErroCampo("senha");
            }}
          />
          {errosCampos.senha && (
            <span className="field-error-text">{errosCampos.senha}</span>
          )}

          {tipo === "empresa" && (
            <>
              <label htmlFor="cad-razao">Razão Social ou Nome do Negócio</label>
              <input
                id="cad-razao"
                type="text"
                placeholder="Ex.: EcoRecicla Cooperativa ou JP Sucatas LTDA"
                value={razaoSocial}
                className={errosCampos.razaoSocial ? "field-error" : ""}
                aria-invalid={Boolean(errosCampos.razaoSocial)}
                onChange={(e) => {
                  setRazaoSocial(e.target.value);
                  limparErroCampo("razaoSocial");
                }}
              />
              {errosCampos.razaoSocial && (
                <span className="field-error-text">{errosCampos.razaoSocial}</span>
              )}

              <label htmlFor="cad-cnpj">CNPJ</label>
              <input
                id="cad-cnpj"
                type="text"
                placeholder="00.000.000/0001-00"
                value={cnpj}
                className={errosCampos.cnpj ? "field-error" : ""}
                aria-invalid={Boolean(errosCampos.cnpj)}
                onChange={(e) => {
                  setCnpj(e.target.value);
                  limparErroCampo("cnpj");
                }}
              />
              {errosCampos.cnpj && (
                <span className="field-error-text">{errosCampos.cnpj}</span>
              )}

              <label htmlFor="cad-categoria">Categoria de Atuação</label>
              <select
                id="cad-categoria"
                value={categoria}
                className={errosCampos.categoria ? "field-error" : ""}
                aria-invalid={Boolean(errosCampos.categoria)}
                onChange={(e) => {
                  setCategoria(e.target.value);
                  limparErroCampo("categoria");
                }}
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
              {errosCampos.categoria && (
                <span className="field-error-text">{errosCampos.categoria}</span>
              )}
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
