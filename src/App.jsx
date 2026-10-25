import { useState, useEffect } from "react";

import Login from "./pages/Login";
import Cadastro from "./pages/Cadastro";
import Dashboard from "./pages/Dashboard";
import Publicar from "./pages/Publicar";
import MaterialDetalhes from "./pages/MaterialDetalhes";
import Interesses from "./pages/Interesses";
import Chat from "./pages/Chat";
import Historico from "./pages/Historico";
import Perfil from "./pages/Perfil";

import { materiais as mockMateriais } from "./data/mockData";
import "./App.css";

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

  const [listaMateriais, setListaMateriais] = useState(() => {
    const salvos = localStorage.getItem("ecojj_materiais");
    return salvos ? JSON.parse(salvos) : mockMateriais;
  });

  const [listaInteresses, setListaInteresses] = useState(() => {
    const salvos = localStorage.getItem("ecojj_interesses");
    return salvos
      ? JSON.parse(salvos)
      : [
          {
            id: 101,
            material: "Papelão — 20 kg",
            solicitante: "Maria demonstrou interesse",
            coleta: "Buscar",
            status: "recebido",
            icone: "📦"
          },
          {
            id: 102,
            material: "Garrafas PET — 8 kg",
            solicitante: "Interesse enviado",
            coleta: "Posso entregar",
            status: "aguardando",
            icone: "🧴"
          }
        ];
  });

  const [chatMaterial, setChatMaterial] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("ecojj_token");
    if (!token) return;

    fetch("http://localhost:3001/api/auth/me", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
      .then((res) => {
        if (!res.ok) {
          fazerLogout();
        } else {
          return res.json();
        }
      })
      .then((data) => {
        if (data && data.usuario) {
          setUsuario(data.usuario);
          localStorage.setItem(
            "ecojj_usuario",
            JSON.stringify(data.usuario)
          );
        }
      })
      .catch(() => {
        // Keep local session if backend unreachable
      });
  }, []);

  useEffect(() => {
    localStorage.setItem("ecojj_materiais", JSON.stringify(listaMateriais));
  }, [listaMateriais]);

  useEffect(() => {
    localStorage.setItem("ecojj_interesses", JSON.stringify(listaInteresses));
  }, [listaInteresses]);

  function fazerLogin(dados) {
    setUsuario(dados);
    setTela("dashboard");
  }

  function fazerLogout() {
    localStorage.removeItem("ecojj_token");
    localStorage.removeItem("ecojj_usuario");
    setUsuario(null);
    setTela("login");
  }

  function abrirMaterial(material) {
    setMaterialSelecionado(material);
    setTela("detalhes");
  }

  function adicionarMaterial(novoMaterial) {
    const materialFormatado = {
      id: Date.now(),
      material: novoMaterial.material || "Material Diverso",
      categoria: novoMaterial.categoria || "Outros",
      quantidade: novoMaterial.quantidade || "A combinar",
      estado: novoMaterial.estado || "Bom",
      distancia: "1,2 km",
      localizacao: novoMaterial.localizacao || "João Pessoa - PB",
      descricao: novoMaterial.descricao || "Sem descrição informada.",
      coleta: novoMaterial.coleta || "A combinar",
      usuario: usuario ? usuario.nome : "Usuário",
      tipoUsuario:
        usuario && usuario.tipo === "empresa" ? "Empresa" : "Pessoa",
      verificada: usuario && usuario.tipo === "empresa",
      imagem:
        novoMaterial.categoria === "Papel"
          ? "📦"
          : novoMaterial.categoria === "Plástico"
          ? "🧴"
          : novoMaterial.categoria === "Metal"
          ? "🔩"
          : novoMaterial.categoria === "Vidro"
          ? "🫙"
          : "♻️"
    };

    setListaMateriais([materialFormatado, ...listaMateriais]);
    setTela("dashboard");
  }

  function demonstrarInteresse(material) {
    if (material) {
      const novoInteresse = {
        id: Date.now(),
        material: `${material.material} — ${material.quantidade}`,
        solicitante: `Interesse enviado para ${material.usuario}`,
        coleta: material.coleta,
        status: "aguardando",
        icone: material.imagem || "♻️"
      };
      setListaInteresses([novoInteresse, ...listaInteresses]);
      setChatMaterial(material);
    }
    setTela("chat");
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
          <button className="logo" onClick={() => setTela("dashboard")}>
            <span>♻️</span> EcoJJ
          </button>

          <nav className="main-nav">
            <button
              onClick={() => setTela("dashboard")}
              style={{
                fontWeight: tela === "dashboard" ? "bold" : "normal"
              }}
            >
              Início
            </button>

            <button
              onClick={() => setTela("publicar")}
              style={{
                fontWeight: tela === "publicar" ? "bold" : "normal"
              }}
            >
              Publicar
            </button>

            <button
              onClick={() => setTela("interesses")}
              style={{
                fontWeight: tela === "interesses" ? "bold" : "normal"
              }}
            >
              Interesses
            </button>

            <button
              onClick={() => setTela("chat")}
              style={{ fontWeight: tela === "chat" ? "bold" : "normal" }}
            >
              Mensagens
            </button>

            <button
              onClick={() => setTela("historico")}
              style={{
                fontWeight: tela === "historico" ? "bold" : "normal"
              }}
            >
              Histórico
            </button>

            <button
              onClick={() => setTela("perfil")}
              style={{ fontWeight: tela === "perfil" ? "bold" : "normal" }}
            >
              Perfil
            </button>
          </nav>

          <div className="header-user">
            <span>Olá, {usuario.nome}</span>

            <button className="logout-button" onClick={fazerLogout}>
              Sair
            </button>
          </div>
        </div>
      </header>

      <main>
        {tela === "dashboard" && (
          <Dashboard
            materiais={listaMateriais}
            onMaterialClick={abrirMaterial}
            onPublicar={() => setTela("publicar")}
          />
        )}

        {tela === "publicar" && (
          <Publicar onPublicar={adicionarMaterial} />
        )}

        {tela === "detalhes" && (
          <MaterialDetalhes
            material={materialSelecionado}
            onVoltar={() => setTela("dashboard")}
            onInteresse={() => demonstrarInteresse(materialSelecionado)}
          />
        )}

        {tela === "interesses" && (
          <Interesses interesses={listaInteresses} />
        )}

        {tela === "chat" && (
          <Chat material={chatMaterial} usuarioLogado={usuario} />
        )}

        {tela === "historico" && <Historico />}

        {tela === "perfil" && <Perfil usuario={usuario} />}
      </main>
    </div>
  );
}

export default App;