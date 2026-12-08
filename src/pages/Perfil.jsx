import { useState, useEffect } from "react";
import api, { getImageUrl } from "../services/api";
import { useNotificacao } from "../context/notificacaoContext";
import { mensagemAmigavel } from "../utils/validacao";

const FATOR_IMPACTO = {
  co2PorColeta: 0.5,     // kg de CO2 evitado por item coletado
  aguaPorColeta: 1.2,    // litros de água poupados
  residuosPorColeta: 1.0 // kg de resíduos destinados corretamente
};

function Perfil({
  usuario: usuarioProp,
  onAtualizarUsuario,
  onLogout,
  onEditarMaterial,
  onMateriaisAtualizados
}) {
  const { notificar, confirmar } = useNotificacao();

  const [dadosPerfil, setDadosPerfil] = useState(null);
  const [estatisticas, setEstatisticas] = useState({
    publicacoes: 0,
    coletas: 0,
    avaliacao: 5.0
  });
  const [carregando, setCarregando] = useState(true);
  const [meusMateriais, setMeusMateriais] = useState([]);
  const [carregandoMateriais, setCarregandoMateriais] = useState(true);
  const [excluindoMaterialId, setExcluindoMaterialId] = useState(null);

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
  const [erro, setErro] = useState("");
  const [errosEdicao, setErrosEdicao] = useState({});
  const [errosSenha, setErrosSenha] = useState({});
  const [errosExclusao, setErrosExclusao] = useState({});

  function limparErro(setter, campo) {
    setter((prev) => {
      if (!prev[campo]) return prev;
      const copia = { ...prev };
      delete copia[campo];
      return copia;
    });
  }

  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const [data, listaMateriais] = await Promise.all([
          api.get("/usuarios/perfil"),
          api.get("/materiais/meus").catch(() => [])
        ]);
        if (!ativo) return;
        setDadosPerfil(data.usuario);
        setEstatisticas(data.estatisticas);
        setMeusMateriais(Array.isArray(listaMateriais) ? listaMateriais : []);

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
          setCarregandoMateriais(false);
        }
      }
    })();

    return () => {
      ativo = false;
    };
  }, []);

  async function excluirMinhaPublicacao(mat) {
    const titulo = mat.titulo || mat.material || "este material";
    const confirmado = await confirmar({
      titulo: "Excluir publicação",
      mensagem: `Deseja realmente excluir "${titulo}"? Esta ação não pode ser desfeita.`,
      textoConfirmar: "Excluir",
      textoCancelar: "Cancelar",
      perigoso: true
    });

    if (!confirmado) return;

    setExcluindoMaterialId(mat.id);
    try {
      await api.delete(`/materiais/${mat.id}`);
      setMeusMateriais((prev) => prev.filter((item) => item.id !== mat.id));
      if (mat.status === "disponivel") {
        setEstatisticas((prev) => ({
          ...prev,
          publicacoes: Math.max(0, Number(prev.publicacoes || 0) - 1)
        }));
      }
      if (onMateriaisAtualizados) {
        onMateriaisAtualizados();
      }
      notificar.sucesso("Publicação excluída com sucesso!");
    } catch (err) {
      notificar.erro(
        mensagemAmigavel(err, "Não foi possível excluir a publicação.")
      );
    } finally {
      setExcluindoMaterialId(null);
    }
  }

  function handleFotoChange(e) {
    const file = e.target.files?.[0];
    if (file) {
      setFotoArquivo(file);
      setFotoPreview(URL.createObjectURL(file));
    }
  }

  async function salvarEdicao(e) {
    e.preventDefault();
    setErro("");
    setMensagemSucesso("");

    const novosErros = {};
    if (!nome.trim()) {
      novosErros.nome = "Informe seu nome.";
    }
    if (isEmpresa && !razaoSocial.trim()) {
      novosErros.razaoSocial = "Informe a razão social.";
    }

    if (Object.keys(novosErros).length > 0) {
      setErrosEdicao(novosErros);
      return;
    }

    setErrosEdicao({});
    setSalvando(true);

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
        nome: nome.trim(),
        telefone,
        cidade,
        estado,
        bio,
        razaoSocial: razaoSocial.trim(),
        categoria
      };

      const res = await api.put("/usuarios/perfil", payload);
      const finalUsuario = res?.usuario || usuarioAtualizado;

      setDadosPerfil(finalUsuario);
      const msgSucessoTexto = "Alterações salvas!";
      setMensagemSucesso(msgSucessoTexto);
      notificar.sucesso(msgSucessoTexto);

      setEditando(false);
      setFotoArquivo(null);
      setFotoPreview(null);

      if (onAtualizarUsuario && finalUsuario) {
        onAtualizarUsuario(finalUsuario);
      }
    } catch (err) {
      const msgErro = mensagemAmigavel(
        err,
        "Não foi possível salvar as alterações."
      );
      setErro(msgErro);
      notificar.erro(msgErro);
    } finally {
      setSalvando(false);
    }
  }

  async function alterarSenha(e) {
    e.preventDefault();
    setErro("");
    setMensagemSucesso("");

    const novosErros = {};
    if (!senhaAtual) {
      novosErros.senhaAtual = "Informe sua senha atual.";
    }
    if (!novaSenha) {
      novosErros.novaSenha = "Informe a nova senha.";
    } else if (novaSenha.length < 6) {
      novosErros.novaSenha = "A nova senha deve ter no mínimo 6 caracteres.";
    }

    if (Object.keys(novosErros).length > 0) {
      setErrosSenha(novosErros);
      return;
    }

    setErrosSenha({});
    setSalvando(true);

    try {
      await api.post("/usuarios/alterar-senha", { senhaAtual, novaSenha });
      const msgSucessoTexto = "Senha alterada com sucesso!";
      setMensagemSucesso(msgSucessoTexto);
      notificar.sucesso(msgSucessoTexto);

      setMostrarModalSenha(false);
      setSenhaAtual("");
      setNovaSenha("");
    } catch (err) {
      const msgErro = mensagemAmigavel(err, "Não foi possível alterar a senha.");
      setErro(msgErro);
      notificar.erro(msgErro);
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
      notificar.sucesso("Dados exportados com sucesso!");
    } catch {
      notificar.erro("Não foi possível exportar seus dados.");
    }
  }

  async function excluirContaLGPD(e) {
    e.preventDefault();
    if (!senhaExclusao) {
      setErrosExclusao({ senhaExclusao: "Informe sua senha para confirmar." });
      return;
    }

    const confirmado = await confirmar({
      titulo: "Excluir conta definitivamente",
      mensagem:
        "Atenção: essa ação é definitiva e removerá permanentemente seu cadastro, anúncios e histórico de mensagens. Deseja prosseguir?",
      textoConfirmar: "Excluir conta",
      textoCancelar: "Cancelar",
      perigoso: true,
    });

    if (!confirmado) {
      return;
    }

    setErrosExclusao({});
    setSalvando(true);
    try {
      await api.delete("/usuarios/conta", {
        headers: { "Content-Type": "application/json" },
        data: { senha: senhaExclusao }
      });
      notificar.sucesso("Sua conta foi excluída com sucesso.");
      if (onLogout) onLogout();
    } catch (err) {
      notificar.erro(
        mensagemAmigavel(err, "Não foi possível excluir a conta.")
      );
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
          <form onSubmit={salvarEdicao} noValidate>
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

            <label htmlFor="perfil-nome">Nome completo / Responsável</label>
            <input
              id="perfil-nome"
              value={nome}
              className={errosEdicao.nome ? "field-error" : ""}
              aria-invalid={Boolean(errosEdicao.nome)}
              onChange={(e) => {
                setNome(e.target.value);
                limparErro(setErrosEdicao, "nome");
              }}
            />
            {errosEdicao.nome && (
              <span className="field-error-text">{errosEdicao.nome}</span>
            )}

            <label htmlFor="perfil-telefone">Telefone / WhatsApp</label>
            <input id="perfil-telefone" placeholder="(83) 98888-7777" value={telefone} onChange={(e) => setTelefone(e.target.value)} />

            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "10px" }}>
              <div>
                <label htmlFor="perfil-cidade">Cidade</label>
                <input id="perfil-cidade" placeholder="João Pessoa" value={cidade} onChange={(e) => setCidade(e.target.value)} />
              </div>
              <div>
                <label htmlFor="perfil-estado">Estado</label>
                <input id="perfil-estado" placeholder="PB" value={estado} maxLength={2} onChange={(e) => setEstado(e.target.value.toUpperCase())} />
              </div>
            </div>

            <label htmlFor="perfil-bio">Biografia / Descrição pessoal</label>
            <textarea id="perfil-bio" placeholder="Fale um pouco sobre seu interesse em reciclagem..." rows="3" value={bio} onChange={(e) => setBio(e.target.value)} />

            {isEmpresa && (
              <>
                <label htmlFor="perfil-razao">Razão Social</label>
                <input
                  id="perfil-razao"
                  value={razaoSocial}
                  className={errosEdicao.razaoSocial ? "field-error" : ""}
                  aria-invalid={Boolean(errosEdicao.razaoSocial)}
                  onChange={(e) => {
                    setRazaoSocial(e.target.value);
                    limparErro(setErrosEdicao, "razaoSocial");
                  }}
                />
                {errosEdicao.razaoSocial && (
                  <span className="field-error-text">{errosEdicao.razaoSocial}</span>
                )}
                <label htmlFor="perfil-categoria">Categoria de Atuação</label>
                <input id="perfil-categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} />
              </>
            )}

            <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
              <button
                type="button"
                className="secondary-button"
                style={{ flex: 1 }}
                onClick={() => {
                  setEditando(false);
                  setErrosEdicao({});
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

          {/* Seção Meus materiais publicados */}
          <div style={{ background: "white", padding: "25px", borderRadius: "14px", border: "1px solid var(--border)", marginTop: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "8px" }}>
              <h3 style={{ margin: 0 }}>📦 Meus materiais publicados</h3>
              <span style={{ fontSize: "13px", color: "var(--text-light)" }}>
                {meusMateriais.length} {meusMateriais.length === 1 ? "publicação" : "publicações"}
              </span>
            </div>

            {carregandoMateriais ? (
              <p style={{ fontSize: "14px", color: "var(--text-light)", margin: 0 }}>
                Carregando suas publicações...
              </p>
            ) : meusMateriais.length === 0 ? (
              <div style={{ background: "#f8faf9", border: "1px dashed var(--border)", borderRadius: "12px", padding: "24px", textAlign: "center" }}>
                <p style={{ margin: 0, fontSize: "14px", color: "var(--text-light)" }}>
                  Você ainda não publicou nenhum material reciclável.
                </p>
              </div>
            ) : (
              <div style={{ display: "grid", gap: "14px" }}>
                {meusMateriais.map((mat) => {
                  const fotoUrl = mat.imagem ? getImageUrl(mat.imagem) : null;
                  const statusLabel =
                    mat.status === "reservado"
                      ? "Reservado"
                      : mat.status === "concluido"
                      ? "Coletado"
                      : "Disponível";

                  return (
                    <div
                      key={mat.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "16px",
                        padding: "14px",
                        borderRadius: "12px",
                        border: "1px solid var(--border)",
                        background: "#ffffff",
                        flexWrap: "wrap"
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "14px", flex: "1 1 260px", minWidth: 0 }}>
                        <div
                          style={{
                            width: "76px",
                            height: "76px",
                            borderRadius: "10px",
                            background: "#f4f7f5",
                            overflow: "hidden",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0
                          }}
                        >
                          {fotoUrl ? (
                            <img
                              src={fotoUrl}
                              alt={mat.titulo || mat.material}
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : (
                            <span style={{ fontSize: "28px" }}>♻️</span>
                          )}
                        </div>

                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
                            <span className="badge" style={{ fontSize: "11px" }}>{mat.categoria}</span>
                            <span
                              className="status"
                              style={{
                                fontSize: "11px",
                                background:
                                  mat.status === "reservado"
                                    ? "#fff8e1"
                                    : mat.status === "concluido"
                                    ? "#ede7f6"
                                    : undefined,
                                color:
                                  mat.status === "reservado"
                                    ? "#f57f17"
                                    : mat.status === "concluido"
                                    ? "#512da8"
                                    : undefined
                              }}
                            >
                              {statusLabel}
                            </span>
                          </div>

                          <strong style={{ display: "block", fontSize: "15px", color: "var(--text)", marginBottom: "4px" }}>
                            {mat.titulo || mat.material}
                          </strong>

                          <div style={{ fontSize: "13px", color: "var(--text-light)", display: "flex", gap: "12px", flexWrap: "wrap" }}>
                            <span>Quantidade: <strong>{mat.quantidade}</strong></span>
                            <span>Conservação: <strong>{mat.estado || "Bom"}</strong></span>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: "8px", alignItems: "center", flexShrink: 0 }}>
                        <button
                          type="button"
                          className="secondary-button"
                          style={{ padding: "8px 14px", fontSize: "13px" }}
                          onClick={() => onEditarMaterial && onEditarMaterial(mat)}
                          disabled={excluindoMaterialId === mat.id}
                        >
                          ✏️ Editar
                        </button>
                        <button
                          type="button"
                          className="danger-small"
                          style={{ padding: "8px 14px", fontSize: "13px" }}
                          onClick={() => excluirMinhaPublicacao(mat)}
                          disabled={excluindoMaterialId === mat.id}
                        >
                          {excluindoMaterialId === mat.id ? "Excluindo..." : "🗑️ Excluir"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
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
            <form onSubmit={alterarSenha} noValidate>
              <label htmlFor="perfil-senha-atual">Senha atual</label>
              <input
                id="perfil-senha-atual"
                type="password"
                value={senhaAtual}
                className={errosSenha.senhaAtual ? "field-error" : ""}
                aria-invalid={Boolean(errosSenha.senhaAtual)}
                onChange={(e) => {
                  setSenhaAtual(e.target.value);
                  limparErro(setErrosSenha, "senhaAtual");
                }}
              />
              {errosSenha.senhaAtual && (
                <span className="field-error-text">{errosSenha.senhaAtual}</span>
              )}

              <label htmlFor="perfil-nova-senha">Nova senha (mínimo 6 caracteres)</label>
              <input
                id="perfil-nova-senha"
                type="password"
                value={novaSenha}
                className={errosSenha.novaSenha ? "field-error" : ""}
                aria-invalid={Boolean(errosSenha.novaSenha)}
                onChange={(e) => {
                  setNovaSenha(e.target.value);
                  limparErro(setErrosSenha, "novaSenha");
                }}
              />
              {errosSenha.novaSenha && (
                <span className="field-error-text">{errosSenha.novaSenha}</span>
              )}

              <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
                <button
                  type="button"
                  className="secondary-button"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: "44px",
                    marginTop: 0,
                    padding: "0 10px",
                    fontSize: "13px",
                    lineHeight: 1.2,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    textAlign: "center",
                  }}
                  onClick={() => {
                    setMostrarModalSenha(false);
                    setErrosSenha({});
                  }}
                  disabled={salvando}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: "44px",
                    marginTop: 0,
                    padding: "0 10px",
                    fontSize: "13px",
                    lineHeight: 1.2,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    textAlign: "center",
                  }}
                  disabled={salvando}
                >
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
            <form onSubmit={excluirContaLGPD} noValidate>
              <label htmlFor="perfil-senha-exclusao">Confirme sua senha</label>
              <input
                id="perfil-senha-exclusao"
                type="password"
                value={senhaExclusao}
                className={errosExclusao.senhaExclusao ? "field-error" : ""}
                aria-invalid={Boolean(errosExclusao.senhaExclusao)}
                onChange={(e) => {
                  setSenhaExclusao(e.target.value);
                  limparErro(setErrosExclusao, "senhaExclusao");
                }}
              />
              {errosExclusao.senhaExclusao && (
                <span className="field-error-text">{errosExclusao.senhaExclusao}</span>
              )}
              <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
                <button
                  type="button"
                  className="secondary-button"
                  style={{ flex: 1 }}
                  onClick={() => {
                    setMostrarModalExclusao(false);
                    setErrosExclusao({});
                  }}
                  disabled={salvando}
                >
                  Cancelar
                </button>
                <button type="submit" className="danger-small" style={{ flex: 1, padding: "12px", background: "var(--danger)", color: "white" }} disabled={salvando}>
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