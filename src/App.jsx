
import { useState, useEffect, useCallback } from "react";

import Login from "./pages/Login";
import Cadastro from "./pages/Cadastro";
import Dashboard from "./pages/Dashboard";
import * as PublicarModule from "./pages/Publicar";
import MaterialDetalhes from "./pages/MaterialDetalhes";
import Interesses from "./pages/Interesses";
import Chat from "./pages/Chat";
import Historico from "./pages/Historico";
import Perfil from "./pages/Perfil";
import PerfilPublico from "./pages/PerfilPublico";
import RecuperarSenha from "./pages/recuperasenha";

import api from "./services/api";
import { useNotificacao } from "./context/notificacaoContext";
import { mensagemAmigavel } from "./utils/validacao";
import "./App.css";

const Publicar = PublicarModule.default || PublicarModule.Publicar;
const DETALHES_STORAGE_KEY = "ecojj_detalhes_material_id";

function App() {
  const { notificar } = useNotificacao();

  const [usuario, setUsuario] = useState(() => {
    try {
      const token = localStorage.getItem("ecojj_token");
      const usuarioSalvo = localStorage.getItem("ecojj_usuario");

      return token && usuarioSalvo ? JSON.parse(usuarioSalvo) : null;
    } catch {
      return null;
    }
  });

  const [tela, setTela] = useState(() => {
    const token = localStorage.getItem("ecojj_token");
    const usuarioSalvo = localStorage.getItem("ecojj_usuario");

    return token && usuarioSalvo ? "dashboard" : "login";
  });

  const [materialSelecionado, setMaterialSelecionado] = useState(null);
  const [materialEmEdicao, setMaterialEmEdicao] = useState(null);
  const [chatMaterial, setChatMaterial] = useState(null);
  const [perfilPublicoId, setPerfilPublicoId] = useState(null);
  const [telaAnteriorPerfil, setTelaAnteriorPerfil] = useState("dashboard");
  const [emailRecuperacao, setEmailRecuperacao] = useState("");

  const [listaMateriais, setListaMateriais] = useState([]);
  const [carregandoMateriais, setCarregandoMateriais] = useState(true);

  // Guarda a quantidade exata de mensagens não lidas
  const [totalNaoLidas, setTotalNaoLidas] = useState(0);

  const carregarMateriais = useCallback(async () => {
    try {
      const data = await api.get("/materiais");
      setListaMateriais(data);
    } catch (err) {
      console.warn("Aviso ao carregar materiais do backend:", err.message);
    } finally {
      setCarregandoMateriais(false);
    }
  }, []);

  // Consulta a rota real do chat.js e soma o campo `nao_lidas`
  const verificarMensagensNaoLidas = useCallback(async () => {
    if (!usuario) return;
    try {
      const conversas = await api.get("/chat/conversas");
      if (Array.isArray(conversas)) {
        const soma = conversas.reduce(
          (acc, conv) => acc + (Number(conv.nao_lidas) || 0),
          0
        );
        setTotalNaoLidas(soma);
      }
    } catch {
      // Silencia erros de checagem em segundo plano
    }
  }, [usuario]);

  function navegarPara(novaTela) {
    if (novaTela !== "detalhes") {
      sessionStorage.removeItem(DETALHES_STORAGE_KEY);
    }
    if (novaTela !== "editar-material") {
      setMaterialEmEdicao(null);
    }
    setTela(novaTela);
  }

  function fazerLogout() {
    localStorage.removeItem("ecojj_token");
    localStorage.removeItem("ecojj_usuario");
    sessionStorage.removeItem(DETALHES_STORAGE_KEY);

    setUsuario(null);
    setMaterialSelecionado(null);
    setMaterialEmEdicao(null);
    setChatMaterial(null);
    setTotalNaoLidas(0);
    setTela("login");
  }

  useEffect(() => {
    let isMounted = true;
    const token = localStorage.getItem("ecojj_token");

    if (token) {
      api
        .get("/auth/me")
        .then((data) => {
          if (isMounted && data && data.usuario) {
            setUsuario(data.usuario);

            localStorage.setItem(
              "ecojj_usuario",
              JSON.stringify(data.usuario)
            );
          }
        })
        .catch(() => {
          if (isMounted) fazerLogout();
        });
    }

    api
      .get("/materiais")
      .then((data) => {
        if (isMounted) {
          setListaMateriais(data);
          setCarregandoMateriais(false);

          const materialAbertoId = sessionStorage.getItem(DETALHES_STORAGE_KEY);
          if (token && materialAbertoId && Array.isArray(data)) {
            const encontrado = data.find(
              (item) => String(item.id) === String(materialAbertoId)
            );
            if (encontrado) {
              setMaterialSelecionado(encontrado);
              setTela("detalhes");
            } else {
              sessionStorage.removeItem(DETALHES_STORAGE_KEY);
            }
          }
        }
      })
      .catch((err) => {
        console.warn("Aviso ao carregar materiais:", err.message);

        if (isMounted) {
          setCarregandoMateriais(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Verifica novas mensagens ao entrar e a cada 8 segundos
  useEffect(() => {
    if (!usuario) return;
    const inicio = setTimeout(verificarMensagensNaoLidas, 0);
    const intervalo = setInterval(verificarMensagensNaoLidas, 8000);
    return () => {
      clearTimeout(inicio);
      clearInterval(intervalo);
    };
  }, [usuario, verificarMensagensNaoLidas]);

  useEffect(() => {
    function handleUnauthorized() {
      fazerLogout();
    }

    window.addEventListener("ecojj:unauthorized", handleUnauthorized);

    return () => {
      window.removeEventListener("ecojj:unauthorized", handleUnauthorized);
    };
  }, []);

  function fazerLogin(dados) {
    setUsuario(dados);
    navegarPara("dashboard");
    carregarMateriais();
  }

  function abrirMaterial(material) {
    setMaterialSelecionado(material);
    if (material?.id) {
      sessionStorage.setItem(DETALHES_STORAGE_KEY, String(material.id));
    }
    setTela("detalhes");
  }

  function abrirPerfilUsuario(usuarioId) {
    if (!usuarioId) return;
    if (usuario && Number(usuarioId) === Number(usuario.id)) {
      navegarPara("perfil");
      return;
    }
    setTelaAnteriorPerfil(tela !== "perfil-publico" ? tela : "dashboard");
    setPerfilPublicoId(usuarioId);
    navegarPara("perfil-publico");
  }

  function iniciarConversaComUsuario(destinatarioId) {
    if (!destinatarioId) return;
    setChatMaterial({ destinatario_id: destinatarioId });
    navegarPara("chat");
  }

  function handleMaterialPublicado() {
    carregarMateriais();
    navegarPara("dashboard");
    notificar.sucesso("Material publicado com sucesso!");
  }

  function handleMaterialEditado() {
    carregarMateriais();
    setMaterialEmEdicao(null);
    navegarPara("perfil");
    notificar.sucesso("Material atualizado com sucesso!");
  }

  async function excluirMaterial(id) {
    try {
      await api.delete(`/materiais/${id}`);
      await carregarMateriais();
      navegarPara("dashboard");
      notificar.sucesso("Publicação excluída com sucesso!");
    } catch (err) {
      notificar.erro(
        mensagemAmigavel(err, "Não foi possível excluir a publicação.")
      );
    }
  }

  async function demonstrarInteresse(material, proposta) {
    try {
      await api.post("/interesses", {
        material_id: material.id,
        proposta_coleta: proposta,
      });

      notificar.sucesso("Interesse enviado com sucesso!");
    } catch (err) {
      notificar.erro(
        mensagemAmigavel(err, "Não foi possível enviar o interesse.")
      );
      throw err;
    }
  }

  function handleAtualizarUsuario(novoUsuario) {
    setUsuario(novoUsuario);

    localStorage.setItem(
      "ecojj_usuario",
      JSON.stringify(novoUsuario)
    );
  }

  if (!usuario) {
    if (tela === "cadastro") {
      return (
        <Cadastro
          onCadastro={() => setTela("login")}
          onVoltar={() => setTela("login")}
        />
      );
    }

    if (tela === "recuperar-senha") {
      return (
        <RecuperarSenha
          emailInicial={emailRecuperacao}
          onVoltar={() => setTela("login")}
        />
      );
    }

    return (
      <Login
        onLogin={fazerLogin}
        onCadastro={() => setTela("cadastro")}
        onRecuperarSenha={(emailPreenchido) => {
          setEmailRecuperacao(emailPreenchido || "");
          setTela("recuperar-senha");
        }}
      />
    );
  }

  return (
    <div className="app">
      <header className="main-header">
        <div className="header-content">
          <button
            className="logo"
            onClick={() => navegarPara("dashboard")}
          >
            <span>♻️</span> EcoJJ
          </button>

          <nav className="main-nav">
            <button
              onClick={() => {
                navegarPara("dashboard");
                carregarMateriais();
              }}
              style={{
                fontWeight: tela === "dashboard" ? "bold" : "normal",
              }}
            >
              Início
            </button>

            <button
              onClick={() => navegarPara("publicar")}
              style={{
                fontWeight: tela === "publicar" ? "bold" : "normal",
              }}
            >
              Publicar
            </button>

            <button
              onClick={() => navegarPara("interesses")}
              style={{
                fontWeight: tela === "interesses" ? "bold" : "normal",
              }}
            >
              Interesses
            </button>

            <button
              onClick={() => {
                setChatMaterial(null);
                navegarPara("chat");
                // Atualiza a contagem logo após abrir o chat
                setTimeout(verificarMensagensNaoLidas, 1500);
              }}
              style={{
                fontWeight: tela === "chat" ? "bold" : "normal",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              Mensagens
              {totalNaoLidas > 0 && (
                <span
                  style={{
                    background: "#e53935",
                    color: "white",
                    fontSize: "11px",
                    fontWeight: "bold",
                    minWidth: "18px",
                    height: "18px",
                    padding: "0 5px",
                    borderRadius: "999px",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    lineHeight: 1,
                  }}
                >
                  {totalNaoLidas}
                </span>
              )}
            </button>

            <button
              onClick={() => navegarPara("historico")}
              style={{
                fontWeight: tela === "historico" ? "bold" : "normal",
              }}
            >
              Histórico
            </button>

            <button
              onClick={() => navegarPara("perfil")}
              style={{
                fontWeight: tela === "perfil" ? "bold" : "normal",
              }}
            >
              Perfil
            </button>
          </nav>

          <div className="header-user">
            <span>Olá, {usuario.nome}</span>

            <button
              className="logout-button"
              onClick={fazerLogout}
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <main>
        {tela === "dashboard" && (
          <Dashboard
            materiais={listaMateriais}
            carregando={carregandoMateriais}
            onMaterialClick={abrirMaterial}
            onPublicar={() => navegarPara("publicar")}
            onAbrirPerfil={abrirPerfilUsuario}
          />
        )}

        {tela === "publicar" && Publicar && (
          <Publicar onPublicar={handleMaterialPublicado} />
        )}

        {tela === "editar-material" && Publicar && materialEmEdicao && (
          <Publicar
            key={materialEmEdicao.id}
            materialParaEditar={materialEmEdicao}
            onPublicar={handleMaterialEditado}
            onCancelarEdicao={() => navegarPara("perfil")}
          />
        )}

        {tela === "detalhes" && (
          <MaterialDetalhes
            key={materialSelecionado?.id}
            material={materialSelecionado}
            usuarioLogado={usuario}
            onVoltar={() => navegarPara("dashboard")}
            onInteresse={demonstrarInteresse}
            onAbrirChat={(material) => {
              setChatMaterial(material);
              navegarPara("chat");
            }}
            onAbrirPerfil={abrirPerfilUsuario}
            onExcluir={excluirMaterial}
          />
        )}

        {tela === "interesses" && (
          <Interesses
            onAbrirChat={(material) => {
              setChatMaterial(material);
              navegarPara("chat");
            }}
            onAbrirPerfil={abrirPerfilUsuario}
          />
        )}

        {tela === "chat" && (
          <Chat
            material={chatMaterial}
            onAbrirPerfil={abrirPerfilUsuario}
          />
        )}

        {tela === "historico" && <Historico onAbrirPerfil={abrirPerfilUsuario} />}

        {tela === "perfil" && (
          <Perfil
            usuario={usuario}
            onAtualizarUsuario={handleAtualizarUsuario}
            onLogout={fazerLogout}
            onEditarMaterial={(material) => {
              setMaterialEmEdicao(material);
              navegarPara("editar-material");
            }}
            onMateriaisAtualizados={carregarMateriais}
          />
        )}

        {tela === "perfil-publico" && (
          <PerfilPublico
            key={perfilPublicoId}
            usuarioId={perfilPublicoId}
            usuarioLogado={usuario}
            onVoltar={() => navegarPara(telaAnteriorPerfil || "dashboard")}
            onMaterialClick={abrirMaterial}
            onIniciarConversa={iniciarConversaComUsuario}
          />
        )}
      </main>
    </div>
  );
}

export default App;