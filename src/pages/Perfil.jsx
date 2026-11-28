import { useState, useEffect } from "react";
import api from "../services/api";

const FATOR_IMPACTO = {
  co2PorColeta: 0.5,     // kg de CO2 evitado por item coletado
  aguaPorColeta: 1.2,    // litros de água poupados
  residuosPorColeta: 1.0 // kg de resíduos destinados corretamente
};

function Perfil({ usuario: usuarioProp, onAtualizarUsuario, onLogout }) {
  const [dadosPerfil, setDadosPerfil] = useState(null);
  const [estatisticas, setEstatisticas] = useState({
    publicacoes: 0,
    coletas: 0,
    avaliacao: 5.0
  });
  const [carregando, setCarregando] = useState(true);

  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [cidade, setCidade] = useState("");
  const [estado, setEstado] = useState("");
  const [bio, setBio] = useState("");
  const [razaoSocial, setRazaoSocial] = useState("");
  const [categoria, setCategoria] = useState("");

  // Estados para a foto de perfil
  const [fotoArquivo, setFotoArquivo] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);

  const [mostrarModalSenha, setMostrarModalSenha] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");

  const [mostrarModalExclusao, setMostrarModalExclusao] = useState(false);
  const [senhaExclusao, setSenhaExclusao] = useState("");

  const [salvando, setSalvando] = useState(false);
  const [mensagemSucesso, setMensagemSucesso] = useState("");

  // Estado para o Toast Flutuante
  const [toastAtivo, setToastAtivo] = useState(false);
  const [toastMensagem, setToastMensagem] = useState("");

  const [erro, setErro] = useState("");

  // Função para disparar o Toast flutuante
  function dispararToast(msg) {
    setToastMensagem(msg);
    setToastAtivo(true);
    setTimeout(() => {
      setToastAtivo(false);
    }, 4000);
  }

  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const data = await api.get("/usuarios/perfil");
        if (!ativo) return;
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
        if (!ativo) return;
        setErro(err.message || "Erro ao carregar perfil.");
      } finally {
        if (ativo) {
          setCarregando(false);
        }
      }
    })();

    return () => {
      ativo = false;
    };
  }, []);

  function handleFotoChange(e) {
    const file = e.target.files?.[0];
    if (file) {
      setFotoArquivo(file);
      setFotoPreview(URL.createObjectURL(file));
    }
  }

  async function salvarEdicao(e) {
    e.preventDefault();
    setSalvando(true);
    setErro("");
    setMensagemSucesso("");

    try {
      let usuarioAtualizado = dadosPerfil;

      // 1. Se o usuário escolheu uma nova foto, envia para o Cloudinary via /usuarios/foto
      if (fotoArquivo) {
        const formData = new FormData();
        formData.append("foto", fotoArquivo);

        const resFoto = await api.upload("/usuarios/foto", formData);
        if (resFoto?.usuario) {
          usuarioAtualizado = resFoto.usuario;
        } else if (resFoto?.foto) {
          usuarioAtualizado = { ...(usuarioAtualizado || {}), foto: resFoto.foto };
        }
      }

      // 2. Atualiza os demais dados do perfil (sem sobrescrever 'foto' com base64)
      const payload = {
        nome,
        telefone,
        cidade,
        estado,
        bio,
        razaoSocial,
        categoria
      };

      const res = await api.put("/usuarios/perfil", payload);
      const finalUsuario = res?.usuario || usuarioAtualizado;

      setDadosPerfil(finalUsuario);
      const msgSucessoTexto = "Perfil e foto atualizados com sucesso!";
      setMensagemSucesso(msgSucessoTexto);
      dispararToast(msgSucessoTexto);

      setEditando(false);
      setFotoArquivo(null);
      setFotoPreview(null);

      if (onAtualizarUsuario && finalUsuario) {
        onAtualizarUsuario(finalUsuario);
      }
    } catch (err) {
      console.error("DETALHE DO ERRO NO BACKEND:", err.response?.data || err);
      setErro(
        err.response?.data?.erro ||
        err.response?.data?.mensagem ||
        err.message ||
        "Erro ao atualizar dados do perfil."
      );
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
      const msgSucessoTexto = "Senha alterada com sucesso.";
      setMensagemSucesso(msgSucessoTexto);
      dispararToast(msgSucessoTexto);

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
        data: { senha: senhaExclusao }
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

  // Cálculo do Impacto Ambiental Estimado
  const totalColetas = estatisticas?.coletas || 0;
  const impactoTotal = {
    co2: (totalColetas * FATOR_IMPACTO.co2PorColeta).toFixed(1),
    agua: (totalColetas * FATOR_IMPACTO.aguaPorColeta).toFixed(1),
    peso: (totalColetas * FATOR_IMPACTO.residuosPorColeta).toFixed(1)
  };

  return (
    <div className="page-container" style={{ position: "relative" }}>

      {/* TOAST FLUTUANTE DE SUCESSO */}
      <div
        style={{
          position: "fixed",
          top: "20px",
          right: "20px",
          background: "#2e7d32",
          color: "white",
          padding: "14px 22px",
          borderRadius: "12px",
          boxShadow: "0 6px 20px rgba(0,0,0,0.15)",
          display: "flex",
          alignItems: "center",
          gap: "10px",
          zIndex: 99999,
          fontWeight: "600",
          fontSize: "14px",
          transition: "all 0.3s cubic-bezier(0.68, -0.55, 0.27, 1.55)",
          transform: toastAtivo ? "translateY(0) scale(1)" : "translateY(-20px) scale(0.9)",
          opacity: toastAtivo ? 1 : 0,
          pointerEvents: toastAtivo ? "auto" : "none"
        }}
      >
        <span style={{ fontSize: "18px" }}>✨</span>
        <span>{toastMensagem}</span>
      </div>

      <div className="page-title">
        <span className="badge">
          {isEmpresa ? "🏢 Conta Empresarial / Cooperativa" : "👤 Conta Pessoal"}
        </span>
        <h1>Meu Perfil</h1>
      </div>

      {mensagemSucesso && (
        <div style={{ background: "#e8f5e9", color: "#2e7d32", padding: "12px", borderRadius: "8px", marginBottom: "15px", fontWeight: "bold" }}>
          ✓ {mensagemSucesso}
        </div>
      )}

      {erro && (
        <div style={{ background: "#ffebee", color: "var(--danger)", padding: "12px", borderRadius: "8px", marginBottom: "15px", fontWeight: "bold" }}>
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
            <div style={{ textAlign: "center", marginBottom: "20px" }}>
              <div
                style={{
                  width: "90px",
                  height: "90px",
                  borderRadius: "50%",
                  margin: "0 auto 10px",
                  overflow: "hidden",
                  background: "#e0e0e0",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: "2px solid var(--border)"
                }}
              >
                {fotoPreview ? (
                  <img src={fotoPreview} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : u?.foto ? (
                  <img src={u.foto} alt="Perfil" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  <span style={{ fontSize: "28px", fontWeight: "bold", color: "#555" }}>
                    {nome?.charAt(0)?.toUpperCase() || "U"}
                  </span>
                )}
              </div>

              <label className="secondary-button" style={{ display: "inline-block", cursor: "pointer", fontSize: "13px", padding: "6px 12px" }}>
                📷 Escolher nova foto
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handleFotoChange} />
              </label>
            </div>

            <label>Nome completo / Responsável</label>
            <input value={nome} onChange={(e) => setNome(e.target.value)} required />

            <label>Telefone / WhatsApp</label>
            <input placeholder="(83) 98888-7777" value={telefone} onChange={(e) => setTelefone(e.target.value)} />

            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "10px" }}>
              <div>
                <label>Cidade</label>
                <input placeholder="João Pessoa" value={cidade} onChange={(e) => setCidade(e.target.value)} />
              </div>
              <div>
                <label>Estado</label>
                <input placeholder="PB" value={estado} maxLength={2} onChange={(e) => setEstado(e.target.value.toUpperCase())} />
              </div>
            </div>

            <label>Biografia / Descrição pessoal</label>
            <textarea placeholder="Fale um pouco sobre seu interesse em reciclagem..." rows="3" value={bio} onChange={(e) => setBio(e.target.value)} />

            {isEmpresa && (
              <>
                <label>Razão Social</label>
                <input value={razaoSocial} onChange={(e) => setRazaoSocial(e.target.value)} required />
                <label>Categoria de Atuação</label>
                <input value={categoria} onChange={(e) => setCategoria(e.target.value)} />
              </>
            )}

            <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
              <button
                type="button"
                className="secondary-button"
                style={{ flex: 1 }}
                onClick={() => {
                  setEditando(false);
                  setFotoPreview(null);
                  setFotoArquivo(null);
                }}
                disabled={salvando}
              >
                Cancelar
              </button>
              <button type="submit" className="primary-button" style={{ flex: 1 }} disabled={salvando}>
                {salvando ? "Salvando..." : "Salvar Alterações"}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <>
          <div className="profile-card">
            <div className="profile-avatar" style={{ overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {u?.foto ? (
                <img src={u.foto} alt="Avatar" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                u?.nome?.charAt(0)?.toUpperCase() || "U"
              )}
            </div>
            <div className="profile-info">
              <h2>{u?.nome || "Usuário EcoJJ"}</h2>
              <p>{u?.email || "email@email.com"}</p>
              {u?.telefone && <p style={{ fontSize: "13px", color: "var(--text)", marginTop: "4px" }}>📞 {u.telefone}</p>}
              {u?.cidade && (
                <p style={{ fontSize: "13px", color: "var(--text-light)" }}>
                  📍 {u.cidade}
                  {u.estado ? ` - ${u.estado}` : ""}
                </p>
              )}
              {u?.bio && <p style={{ fontSize: "13px", fontStyle: "italic", marginTop: "6px" }}>"{u.bio}"</p>}
              <div style={{ marginTop: "8px" }}>
                <span className="profile-type">{isEmpresa ? "🏢 Empresa Verificada" : "👤 Pessoa Física"}</span>
              </div>
              {isEmpresa && (
                <div className="empresa-details" style={{ marginTop: "12px", fontSize: "14px", color: "var(--text-light)" }}>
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
              <button type="button" className="secondary-button" onClick={() => setEditando(true)}>
                ✏️ Editar perfil
              </button>
              <button type="button" className="secondary-button" style={{ fontSize: "12px" }} onClick={() => setMostrarModalSenha(true)}>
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

          {/* Dashboard de Impacto Ambiental Estimado */}
          <div style={{ background: "white", padding: "20px", borderRadius: "14px", border: "1px solid var(--border)", marginTop: "20px" }}>
            <h3 style={{ marginBottom: "15px", fontSize: "16px", color: "var(--text)" }}>🌍 Seu Impacto Ambiental Estimado</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px", textAlign: "center" }}>
              <div style={{ background: "#f4f9f4", padding: "12px", borderRadius: "10px" }}>
                <span style={{ display: "block", fontSize: "18px", fontWeight: "bold", color: "#2e7d32" }}>{impactoTotal.co2} kg</span>
                <span style={{ fontSize: "12px", color: "var(--text-light)" }}>CO₂ Evitado</span>
              </div>
              <div style={{ background: "#f0f4f8", padding: "12px", borderRadius: "10px" }}>
                <span style={{ display: "block", fontSize: "18px", fontWeight: "bold", color: "#1565c0" }}>{impactoTotal.agua} L</span>
                <span style={{ fontSize: "12px", color: "var(--text-light)" }}>Água Poupada</span>
              </div>
              <div style={{ background: "#fdf8f0", padding: "12px", borderRadius: "10px" }}>
                <span style={{ display: "block", fontSize: "18px", fontWeight: "bold", color: "#e65100" }}>{impactoTotal.peso} kg</span>
                <span style={{ fontSize: "12px", color: "var(--text-light)" }}>Resíduos Destinados</span>
              </div>
            </div>
          </div>

          <div style={{ background: "white", padding: "25px", borderRadius: "14px", border: "1px solid var(--border)", marginTop: "30px" }}>
            <h3>🔒 Privacidade e Seus Dados (LGPD)</h3>
            <p style={{ fontSize: "13px", color: "var(--text-light)", margin: "8px 0 16px", lineHeight: "1.5" }}>
              Conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você tem o direito de baixar uma cópia estruturada de todos os seus dados cadastrais e transações ou solicitar a exclusão definitiva da sua conta.
            </p>
            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
              <button type="button" className="secondary-button" onClick={baixarMeusDadosLGPD}>
                📥 Baixar meus dados (JSON)
              </button>
              <button type="button" className="danger-small" style={{ padding: "10px 18px", fontSize: "13px" }} onClick={() => setMostrarModalExclusao(true)}>
                🗑️ Excluir minha conta
              </button>
            </div>
          </div>
        </>
      )}

      {mostrarModalSenha && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999 }}>
          <div className="auth-card" style={{ maxWidth: "400px", width: "90%", margin: 0 }}>
            <h3>Alterar Senha</h3>
            <form onSubmit={alterarSenha}>
              <label>Senha atual</label>
              <input type="password" required value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} />
              <label>Nova senha (mínimo 6 caracteres)</label>
              <input type="password" required value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} />
              <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
                <button type="button" className="secondary-button" style={{ flex: 1 }} onClick={() => setMostrarModalSenha(false)} disabled={salvando}>
                  Cancelar
                </button>
                <button type="submit" className="primary-button" style={{ flex: 1 }} disabled={salvando}>
                  {salvando ? "Alterando..." : "Salvar nova senha"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {mostrarModalExclusao && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999 }}>
          <div className="auth-card" style={{ maxWidth: "420px", width: "90%", margin: 0 }}>
            <h3 style={{ color: "var(--danger)" }}>Excluir Conta Definitivamente</h3>
            <p style={{ fontSize: "13px", color: "var(--text-light)", margin: "8px 0 16px" }}>
              Por segurança, digite sua senha para confirmar a exclusão de todos os seus dados.
            </p>
            <form onSubmit={excluirContaLGPD}>
              <label>Confirme sua senha</label>
              <input type="password" required value={senhaExclusao} onChange={(e) => setSenhaExclusao(e.target.value)} />
              <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
                <button type="button" className="secondary-button" style={{ flex: 1 }} onClick={() => setMostrarModalExclusao(false)} disabled={salvando}>
                  Cancelar
                </button>
                <button type="submit" className="danger-small" style={{ flex: 1, padding: "12px", background: "var(--danger)", color: "white" }} disabled={salvando || !senhaExclusao}>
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