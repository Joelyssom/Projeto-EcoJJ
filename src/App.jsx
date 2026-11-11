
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
import RecuperarSenha from "./pages/recuperasenha";

import api from "./services/api";
import "./App.css";

const Publicar = PublicarModule.default || PublicarModule.Publicar;

function App() {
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
  const [chatMaterial, setChatMaterial] = useState(null);
  const [emailRecuperacao, setEmailRecuperacao] = useState("");

  const [listaMateriais, setListaMateriais] = useState([]);
  const [carregandoMateriais, setCarregandoMateriais] = useState(true);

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

  function fazerLogout() {
    localStorage.removeItem("ecojj_token");
    localStorage.removeItem("ecojj_usuario");

    setUsuario(null);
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

    setCarregandoMateriais(true);

    api
      .get("/materiais")
      .then((data) => {
        if (isMounted) {
          setListaMateriais(data);
          setCarregandoMateriais(false);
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
    setTela("dashboard");
    carregarMateriais();
  }

  function abrirMaterial(material) {
    setMaterialSelecionado(material);
    setTela("detalhes");
  }

  function handleMaterialPublicado() {
    carregarMateriais();
    setTela("dashboard");
  }

  async function excluirMaterial(id) {
    try {
      await api.delete(`/materiais/${id}`);
      await carregarMateriais();
      setTela("dashboard");
    } catch (err) {
      alert(err.message || "Não foi possível excluir o anúncio.");
    }
  }

  async function demonstrarInteresse(material, proposta) {
    try {
      await api.post("/interesses", {
        material_id: material.id,
        proposta_coleta: proposta,
      });

      alert(
        "Interesse enviado com sucesso! A proposta foi registrada no banco de dados."
      );

      setChatMaterial(material);
      setTela("interesses");
    } catch (err) {
      alert(err.message || "Erro ao manifestar interesse.");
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
            onClick={() => setTela("dashboard")}
          >
            <span>♻️</span> EcoJJ
          </button>

          <nav className="main-nav">
            <button
              onClick={() => {
                setTela("dashboard");
                carregarMateriais();
              }}
              style={{
                fontWeight: tela === "dashboard" ? "bold" : "normal",
              }}
            >
              Início
            </button>

            <button
              onClick={() => setTela("publicar")}
              style={{
                fontWeight: tela === "publicar" ? "bold" : "normal",
              }}
            >
              Publicar
            </button>

            <button
              onClick={() => setTela("interesses")}
              style={{
                fontWeight: tela === "interesses" ? "bold" : "normal",
              }}
            >
              Interesses
            </button>

            <button
              onClick={() => {
                setChatMaterial(null);
                setTela("chat");
              }}
              style={{
                fontWeight: tela === "chat" ? "bold" : "normal",
              }}
            >
              Mensagens
            </button>

            <button
              onClick={() => setTela("historico")}
              style={{
                fontWeight: tela === "historico" ? "bold" : "normal",
              }}
            >
              Histórico
            </button>

            <button
              onClick={() => setTela("perfil")}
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
            onPublicar={() => setTela("publicar")}
          />
        )}

        {tela === "publicar" && Publicar && (
          <Publicar onPublicar={handleMaterialPublicado} />
        )}

        {tela === "detalhes" && (
          <MaterialDetalhes
            material={materialSelecionado}
            usuarioLogado={usuario}
            onVoltar={() => setTela("dashboard")}
            onInteresse={demonstrarInteresse}
            onAbrirChat={(material) => {
              setChatMaterial(material);
              setTela("chat");
            }}
            onExcluir={excluirMaterial}
          />
        )}

        {tela === "interesses" && (
          <Interesses
            onAbrirChat={(material) => {
              setChatMaterial(material);
              setTela("chat");
            }}
          />
        )}

        {tela === "chat" && (
          <Chat material={chatMaterial} />
        )}

        {tela === "historico" && <Historico />}

        {tela === "perfil" && (
          <Perfil
            usuario={usuario}
            onAtualizarUsuario={handleAtualizarUsuario}
            onLogout={fazerLogout}
          />
        )}
      </main>
    </div>
  );
}

export default App;
