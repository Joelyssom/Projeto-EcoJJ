import { useState, useEffect, useCallback } from "react";
import api from "../services/api";

function Perfil({ usuario: usuarioProp, onAtualizarUsuario, onLogout }) {
  const [dadosPerfil, setDadosPerfil] = useState(null);
  const [estatisticas, setEstatisticas] = useState({
    publicacoes: 0,
    coletas: 0,
    avaliacao: 5.0
  });
  const [carregando, setCarregando] = useState(true);

  // Estados de edição de perfil
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [cidade, setCidade] = useState("");
  const [estado, setEstado] = useState("");
  const [bio, setBio] = useState("");
  const [razaoSocial, setRazaoSocial] = useState("");
  const [categoria, setCategoria] = useState("");

  // Estados de alteração de senha
  const [mostrarModalSenha, setMostrarModalSenha] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");

  // Estados de exclusão LGPD
  const [mostrarModalExclusao, setMostrarModalExclusao] = useState(false);
  const [senhaExclusao, setSenhaExclusao] = useState("");

  const [salvando, setSalvando] = useState(false);
  const [mensagemSucesso, setMensagemSucesso] = useState("");
  const [erro, setErro] = useState("");

  const carregarPerfil = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const data = await api.get("/usuarios/perfil");
      setDadosPerfil(data.usuario);
      setEstatisticas(data.estatisticas);

      setNome(data.usuario.nome || "");
      setTelefone(data.usuario.telefone || "");
      setCidade(data.usuario.cidade || "");
      setEstado(data.usuario.estado || "");
      setBio(data.usuario.bio || "");
      setRazaoSocial(data.usuario.razaoSocial || "");
      setCategoria(data.usuario.categoria || "");
    } catch (err) {
      setErro(err.message || "Erro ao carregar perfil.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    api
      .get("/usuarios/perfil")
      .then((data) => {
        if (!isMounted) return;
        setDadosPerfil(data.usuario);
        setEstatisticas(data.estatisticas);

        setNome(data.usuario.nome || "");
        setTelefone(data.usuario.telefone || "");
        setCidade(data.usuario.cidade || "");
        setEstado(data.usuario.estado || "");
        setBio(data.usuario.bio || "");
        setRazaoSocial(data.usuario.razaoSocial || "");
        setCategoria(data.usuario.categoria || "");
        setCarregando(false);
      })
      .catch((err) => {
        if (isMounted) {
          setErro(err.message || "Erro ao carregar perfil.");
          setCarregando(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  async function salvarEdicao(e) {
    e.preventDefault();
    setSalvando(true);
    setErro("");
    setMensagemSucesso("");

    try {
      const res = await api.put("/usuarios/perfil", {
        nome,
        telefone,
        cidade,
        estado,
        bio,
        razaoSocial,
        categoria
      });

      setDadosPerfil(res.usuario);
      setMensagemSucesso("Perfil atualizado com sucesso no banco de dados.");
      setEditando(false);

      if (onAtualizarUsuario) {
        onAtualizarUsuario(res.usuario);
      }
    } catch (err) {
      setErro(err.message || "Erro ao salvar alterações.");
    } finally {
      setSalvando(false);
    }
  }

  async function alterarSenha(e) {
    e.preventDefault();
    setSalvando(true);
    setErro("");
    setMensagemSucesso("");

    try {
      await api.post("/usuarios/alterar-senha", { senhaAtual, novaSenha });
      setMensagemSucesso("Senha alterada com sucesso.");
      setMostrarModalSenha(false);
      setSenhaAtual("");
      setNovaSenha("");
    } catch (err) {
      setErro(err.message || "Erro ao alterar senha.");
    } finally {
      setSalvando(false);
    }
  }

  async function baixarMeusDadosLGPD() {
    try {
      const dados = await api.get("/usuarios/meus-dados");
      const blob = new Blob([JSON.stringify(dados, null, 2)], {
        type: "application/json"
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ecojj-dados-pessoais-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert("Erro ao exportar dados: " + err.message);
    }
  }

  async function excluirContaLGPD(e) {
    e.preventDefault();
    if (!senhaExclusao) return;

    if (
      !window.confirm(
        "Atenção: essa ação é definitiva e removerá permanentemente seu cadastro, anúncios e histórico de mensagens. Deseja prosseguir?"
      )
    ) {
      return;
    }

    setSalvando(true);
    try {
      await api.delete("/usuarios/conta", {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senha: senhaExclusao })
      });
      alert("Sua conta foi excluída com sucesso.");
      if (onLogout) onLogout();
    } catch (err) {
      alert("Erro ao excluir conta: " + err.message);
      setSalvando(false);
    }
  }

  const u = dadosPerfil || usuarioProp;
  const isEmpresa = u?.tipo === "empresa";

  return (
    <div className="page-container">
      <div className="page-title">
        <span className="badge">
          {isEmpresa ? "🏢 Conta Empresarial / Cooperativa" : "👤 Conta Pessoal"}
        </span>

        <h1>Meu Perfil</h1>
      </div>

      {mensagemSucesso && (
        <div
          style={{
            background: "#e8f5e9",
            color: "#2e7d32",
            padding: "12px",
            borderRadius: "8px",
            marginBottom: "15px",
            fontWeight: "bold"
          }}
        >
          ✓ {mensagemSucesso}
        </div>
      )}

      {erro && (
        <div
          style={{
            background: "#ffebee",
            color: "var(--danger)",
            padding: "12px",
            borderRadius: "8px",
            marginBottom: "15px",
            fontWeight: "bold"
          }}
        >
          ⚠️ {erro}
        </div>
      )}

      {carregando ? (
        <div style={{ textAlign: "center", padding: "40px", color: "var(--text-light)" }}>
          ⏳ Carregando dados do perfil...
        </div>
      ) : editando ? (
        <div className="form-card" style={{ maxWidth: "650px", margin: "0 auto 30px" }}>
          <h2>Editar Perfil</h2>

          <form onSubmit={salvarEdicao}>
            <label>Nome completo / Responsável</label>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
            />

            <label>Telefone / WhatsApp</label>
            <input
              placeholder="(83) 98888-7777"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
            />

            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "10px" }}>
              <div>
                <label>Cidade</label>
                <input
                  placeholder="João Pessoa"
                  value={cidade}
                  onChange={(e) => setCidade(e.target.value)}
                />
              </div>

              <div>
                <label>Estado</label>
                <input
                  placeholder="PB"
                  value={estado}
                  maxLength={2}
                  onChange={(e) => setEstado(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            <label>Biografia / Descrição pessoal</label>
            <textarea
              placeholder="Fale um pouco sobre seu interesse em reciclagem..."
              rows="3"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />

            {isEmpresa && (
              <>
                <label>Razão Social</label>
                <input
                  value={razaoSocial}
                  onChange={(e) => setRazaoSocial(e.target.value)}
                  required
                />

                <label>Categoria de Atuação</label>
                <input
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                />
              </>
            )}

            <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
              <button
                type="button"
                className="secondary-button"
                style={{ flex: 1 }}
                onClick={() => setEditando(false)}
                disabled={salvando}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="primary-button"
                style={{ flex: 1 }}
                disabled={salvando}
              >
                {salvando ? "Salvando..." : "Salvar Alterações"}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <>
          <div className="profile-card">
            <div className="profile-avatar">
              {u?.nome?.charAt(0)?.toUpperCase() || "U"}
            </div>

            <div className="profile-info">
              <h2>{u?.nome || "Usuário EcoJJ"}</h2>
              <p>{u?.email || "email@email.com"}</p>

              {u?.telefone && (
                <p style={{ fontSize: "13px", color: "var(--text)", marginTop: "4px" }}>
                  📞 {u.telefone}
                </p>
              )}

              {u?.cidade && (
                <p style={{ fontSize: "13px", color: "var(--text-light)" }}>
                  📍 {u.cidade}{u.estado ? ` - ${u.estado}` : ""}
                </p>
              )}

              {u?.bio && (
                <p style={{ fontSize: "13px", fontStyle: "italic", marginTop: "6px" }}>
                  "{u.bio}"
                </p>
              )}

              <div style={{ marginTop: "8px" }}>
                <span className="profile-type">
                  {isEmpresa ? "🏢 Empresa Verificada" : "👤 Pessoa Física"}
                </span>
              </div>

              {isEmpresa && (
                <div
                  className="empresa-details"
                  style={{
                    marginTop: "12px",
                    fontSize: "14px",
                    color: "var(--text-light)"
                  }}
                >
                  {u?.razaoSocial && (
                    <div>
                      <strong>Razão Social:</strong> {u.razaoSocial}
                    </div>
                  )}
                  {u?.cnpj && (
                    <div>
                      <strong>CNPJ:</strong> {u.cnpj}
                    </div>
                  )}
                  {u?.categoria && (
                    <div>
                      <strong>Categoria:</strong> {u.categoria}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setEditando(true)}
              >
                ✏️ Editar perfil
              </button>

              <button
                type="button"
                className="secondary-button"
                style={{ fontSize: "12px" }}
                onClick={() => setMostrarModalSenha(true)}
              >
                🔑 Alterar senha
              </button>
            </div>
          </div>

          <div className="profile-stats">
            <div>
              <strong>{estatisticas.publicacoes}</strong>
              <span>Publicações ativas</span>
            </div>

            <div>
              <strong>{estatisticas.coletas}</strong>
              <span>Materiais coletados</span>
            </div>

            <div>
              <strong>{estatisticas.avaliacao || "5.0"}</strong>
              <span>Média de avaliação</span>
            </div>
          </div>

          {/* Seção LGPD e Privacidade */}
          <div
            style={{
              background: "white",
              padding: "25px",
              borderRadius: "14px",
              border: "1px solid var(--border)",
              marginTop: "30px"
            }}
          >
            <h3>🔒 Privacidade e Seus Dados (LGPD)</h3>
            <p style={{ fontSize: "13px", color: "var(--text-light)", margin: "8px 0 16px", lineHeight: "1.5" }}>
              Conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você tem o direito de baixar uma cópia estruturada de todos os seus dados cadastrais e transações ou solicitar a exclusão definitiva da sua conta.
            </p>

            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="secondary-button"
                onClick={baixarMeusDadosLGPD}
              >
                📥 Baixar meus dados (JSON)
              </button>

              <button
                type="button"
                className="danger-small"
                style={{ padding: "10px 18px", fontSize: "13px" }}
                onClick={() => setMostrarModalExclusao(true)}
              >
                🗑️ Excluir minha conta
              </button>
            </div>
          </div>
        </>
      )}

      {/* Modal Alterar Senha */}
      {mostrarModalSenha && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999
          }}
        >
          <div className="auth-card" style={{ maxWidth: "400px", width: "90%", margin: 0 }}>
            <h3>Alterar Senha</h3>

            <form onSubmit={alterarSenha}>
              <label>Senha atual</label>
              <input
                type="password"
                required
                value={senhaAtual}
                onChange={(e) => setSenhaAtual(e.target.value)}
              />

              <label>Nova senha (mínimo 6 caracteres)</label>
              <input
                type="password"
                required
                value={novaSenha}
                onChange={(e) => setNovaSenha(e.target.value)}
              />

              <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
                <button
                  type="button"
                  className="secondary-button"
                  style={{ flex: 1 }}
                  onClick={() => setMostrarModalSenha(false)}
                  disabled={salvando}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  style={{ flex: 1 }}
                  disabled={salvando}
                >
                  {salvando ? "Alterando..." : "Salvar nova senha"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Exclusão de Conta */}
      {mostrarModalExclusao && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999
          }}
        >
          <div className="auth-card" style={{ maxWidth: "420px", width: "90%", margin: 0 }}>
            <h3 style={{ color: "var(--danger)" }}>Excluir Conta Definitivamente</h3>
            <p style={{ fontSize: "13px", color: "var(--text-light)", margin: "8px 0 16px" }}>
              Por segurança, digite sua senha para confirmar a exclusão de todos os seus dados.
            </p>

            <form onSubmit={excluirContaLGPD}>
              <label>Confirme sua senha</label>
              <input
                type="password"
                required
                value={senhaExclusao}
                onChange={(e) => setSenhaExclusao(e.target.value)}
              />

              <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
                <button
                  type="button"
                  className="secondary-button"
                  style={{ flex: 1 }}
                  onClick={() => setMostrarModalExclusao(false)}
                  disabled={salvando}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="danger-small"
                  style={{ flex: 1, padding: "12px", background: "var(--danger)", color: "white" }}
                  disabled={salvando || !senhaExclusao}
                >
                  {salvando ? "Excluindo..." : "Confirmar Exclusão"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Perfil;
