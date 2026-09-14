import { useState } from "react";

import Login from "./pages/Login";
import Cadastro from "./pages/Cadastro";
import Dashboard from "./pages/Dashboard";
import Publicar from "./pages/Publicar";
import MaterialDetalhes from "./pages/MaterialDetalhes";
import Interesses from "./pages/Interesses";
import Chat from "./pages/Chat";
import Historico from "./pages/Historico";
import Perfil from "./pages/Perfil";

import "./App.css";

function App() {
  const [tela, setTela] = useState("login");
  const [usuario, setUsuario] = useState(null);
  const [materialSelecionado, setMaterialSelecionado] = useState(null);

  function fazerLogin(dados) {
    setUsuario(dados);
    setTela("dashboard");
  }

  function fazerLogout() {
    setUsuario(null);
    setTela("login");
  }

  function abrirMaterial(material) {
    setMaterialSelecionado(material);
    setTela("detalhes");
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

    return (
      <Login
        onLogin={fazerLogin}
        onCadastro={() => setTela("cadastro")}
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
            <button onClick={() => setTela("dashboard")}>
              Início
            </button>

            <button onClick={() => setTela("publicar")}>
              Publicar
            </button>

            <button onClick={() => setTela("interesses")}>
              Interesses
            </button>

            <button onClick={() => setTela("chat")}>
              Mensagens
            </button>

            <button onClick={() => setTela("historico")}>
              Histórico
            </button>

            <button onClick={() => setTela("perfil")}>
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
  onMaterialClick={abrirMaterial}
  onPublicar={() => setTela("publicar")}
/>
        )}

        {tela === "publicar" && (
          <Publicar onPublicar={() => setTela("dashboard")} />
        )}

        {tela === "detalhes" && (
          <MaterialDetalhes
            material={materialSelecionado}
            onVoltar={() => setTela("dashboard")}
            onInteresse={() => setTela("chat")}
          />
        )}

        {tela === "interesses" && (
          <Interesses />
        )}

        {tela === "chat" && (
          <Chat />
        )}

        {tela === "historico" && (
          <Historico />
        )}

        {tela === "perfil" && (
          <Perfil usuario={usuario} />
        )}
      </main>
    </div>
  );
}

export default App;