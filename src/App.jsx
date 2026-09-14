import { useEffect, useRef, useState } from "react";
import "./App.css";

const wasteData = {
  plastico: {
    material: "Plástico",
    icon: "🧴",
    confidence: 94.7,
    category: "Reciclável",
    disposal: "Coleta seletiva",
    description:
      "Este material deve ser encaminhado para a coleta seletiva. Sempre que possível, retire restos de alimentos ou líquidos antes do descarte.",
  },

  papel: {
    material: "Papel",
    icon: "📄",
    confidence: 96.2,
    category: "Reciclável",
    disposal: "Coleta seletiva",
    description:
      "Papéis limpos e secos podem ser encaminhados para a reciclagem. Evite descartar papel molhado ou contaminado.",
  },

  vidro: {
    material: "Vidro",
    icon: "🍾",
    confidence: 91.8,
    category: "Reciclável",
    disposal: "Coleta de vidro",
    description:
      "Vidros devem ser separados dos demais materiais. Objetos quebrados devem ser acondicionados com cuidado para evitar acidentes.",
  },

  metal: {
    material: "Metal",
    icon: "🥫",
    confidence: 93.4,
    category: "Reciclável",
    disposal: "Coleta seletiva",
    description:
      "Latas e outros metais recicláveis devem ser encaminhados para a coleta seletiva. Sempre que possível, lave os recipientes.",
  },

  rejeito: {
    material: "Rejeito",
    icon: "🗑️",
    confidence: 89.3,
    category: "Não reciclável",
    disposal: "Lixo comum",
    description:
      "Este material não possui aproveitamento na reciclagem convencional e deve ser destinado ao lixo comum conforme as regras locais.",
  },
};

function App() {
  const [image, setImage] = useState(null);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const cameraStreamRef = useRef(null);

  useEffect(() => {
    const savedHistory =
      JSON.parse(localStorage.getItem("ecojj_history")) || [];

    setHistory(savedHistory);
  }, []);

  useEffect(() => {
    if (!cameraOpen) {
      stopCamera();
      return;
    }

    openCameraStream();

    return () => {
      stopCamera();
    };
  }, [cameraOpen]);

  function analyzeImage() {
    const categories = Object.keys(wasteData);

    const randomIndex = Math.floor(
      Math.random() * categories.length
    );

    const selectedCategory = categories[randomIndex];

    const data = wasteData[selectedCategory];

    setResult(data);

    const item = {
      material: data.material,
      icon: data.icon,
      confidence: data.confidence,
      date: new Date().toLocaleString("pt-BR"),
    };

    setHistory((currentHistory) => {
      const updatedHistory = [item, ...currentHistory].slice(0, 10);

      localStorage.setItem(
        "ecojj_history",
        JSON.stringify(updatedHistory)
      );

      return updatedHistory;
    });
  }

  function processImage(file) {
    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      alert("Selecione apenas um arquivo de imagem.");
      return;
    }

    const reader = new FileReader();

    reader.onload = (event) => {
      setImage(event.target.result);
      analyzeImage();
    };

    reader.readAsDataURL(file);
  }

  function handleImageChange(event) {
    const file = event.target.files[0];

    processImage(file);
  }

  function handleDragOver(event) {
    event.preventDefault();
    event.currentTarget.classList.add("dragging");
  }

  function handleDragLeave(event) {
    event.currentTarget.classList.remove("dragging");
  }

  function handleDrop(event) {
    event.preventDefault();
    event.currentTarget.classList.remove("dragging");

    const file = event.dataTransfer.files[0];

    processImage(file);
  }

  function removeImage() {
    setImage(null);
    setResult(null);
  }

  async function openCameraStream() {
    try {
      const stream =
        await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "environment",
          },
          audio: false,
        });

      cameraStreamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (error) {
      console.error(error);

      alert(
        "Não foi possível acessar a câmera. Verifique a permissão do navegador."
      );

      setCameraOpen(false);
    }
  }

  function stopCamera() {
    if (cameraStreamRef.current) {
      cameraStreamRef.current
        .getTracks()
        .forEach((track) => track.stop());

      cameraStreamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas) {
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");

    context.drawImage(
      video,
      0,
      0,
      canvas.width,
      canvas.height
    );

    const capturedImage =
      canvas.toDataURL("image/jpeg");

    setImage(capturedImage);

    setCameraOpen(false);

    analyzeImage();
  }

  function scrollToSection(id) {
    const section = document.getElementById(id);

    if (section) {
      section.scrollIntoView({
        behavior: "smooth",
      });
    }

    setMenuOpen(false);
  }

  return (
    <>
      {/* ================= HEADER ================= */}

      <header className="header">

        <div className="logo">
          <span>♻️</span>
          <strong>EcoJJ</strong>
        </div>

        <nav className="nav">

          <button
            onClick={() => scrollToSection("inicio")}
          >
            Início
          </button>

          <button
            onClick={() => scrollToSection("identificar")}
          >
            Identificar
          </button>

          <button
            onClick={() => scrollToSection("pontos")}
          >
            Pontos de coleta
          </button>

          <button
            onClick={() => scrollToSection("historico")}
          >
            Histórico
          </button>

        </nav>

        <button
          className="menu-button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Abrir menu"
        >
          ☰
        </button>

      </header>


      {/* ================= MENU MOBILE ================= */}

      <div
        className={`mobile-menu ${
          menuOpen ? "active" : ""
        }`}
      >

        <button
          onClick={() => scrollToSection("inicio")}
        >
          Início
        </button>

        <button
          onClick={() => scrollToSection("identificar")}
        >
          Identificar
        </button>

        <button
          onClick={() => scrollToSection("pontos")}
        >
          Pontos de coleta
        </button>

        <button
          onClick={() => scrollToSection("historico")}
        >
          Histórico
        </button>

      </div>


      <main>

        {/* ================= HERO ================= */}

        <section id="inicio" className="hero">

          <div className="hero-content">

            <span className="badge">
              🌱 Tecnologia a favor do meio ambiente
            </span>

            <h1>
              Descubra como{" "}
              <span className="highlight">
                descartar
              </span>{" "}
              seus resíduos.
            </h1>

            <p>
              Tire uma foto de um objeto e o EcoJJ
              identifica o tipo de material e mostra
              a maneira correta de descartá-lo.
            </p>

            <div className="hero-buttons">

              <button
                className="primary-button"
                onClick={() =>
                  scrollToSection("identificar")
                }
              >
                📷 Identificar resíduo
              </button>

              <button
                className="secondary-button"
                onClick={() =>
                  scrollToSection("pontos")
                }
              >
                📍 Encontrar ponto de coleta
              </button>

            </div>

          </div>


          <div className="hero-card">

            <div className="scanner">

              <div className="scanner-header">

                <span>
                  🤖 EcoJJ AI
                </span>

                <span className="online">
                  ● Online
                </span>

              </div>

              <div className="scanner-image">

                <div className="scan-circle">
                  ♻️
                </div>

              </div>

              <div className="scanner-result">

                <div>

                  <small>
                    Material identificado
                  </small>

                  <strong>
                    Plástico
                  </strong>

                </div>

                <div className="confidence">
                  94,7%
                </div>

              </div>

              <div className="confidence-bar">

                <div className="confidence-progress"></div>

              </div>

            </div>

          </div>

        </section>


        {/* ================= ESTATÍSTICAS ================= */}

        <section className="stats">

          <div className="stat-card">
            <strong>5</strong>
            <span>Categorias</span>
          </div>

          <div className="stat-card">
            <strong>94%</strong>
            <span>Confiança média</span>
          </div>

          <div className="stat-card">
            <strong>120+</strong>
            <span>Pontos cadastrados</span>
          </div>

          <div className="stat-card">
            <strong>♻️</strong>
            <span>Impacto sustentável</span>
          </div>

        </section>


        {/* ================= IDENTIFICADOR ================= */}

        <section
          id="identificar"
          className="section"
        >

          <div className="section-title">

            <span className="section-tag">
              INTELIGÊNCIA ARTIFICIAL
            </span>

            <h2>
              Identifique seu resíduo
            </h2>

            <p>
              Tire uma foto ou envie uma imagem para
              descobrir qual é o tipo de material.
            </p>

          </div>


          <div className="classifier">

            {/* UPLOAD */}

            <div
              className="upload-area"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >

              {!image && (

                <div id="uploadPlaceholder">

                  <div className="upload-icon">
                    📷
                  </div>

                  <h3>
                    Envie uma imagem
                  </h3>

                  <p>
                    Arraste uma imagem aqui ou selecione
                    um arquivo.
                  </p>

                  <div className="upload-buttons">

                    <label className="primary-button file-button">

                      🖼️ Selecionar imagem

                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={handleImageChange}
                      />

                    </label>

                    <button
                      className="secondary-button"
                      onClick={() =>
                        setCameraOpen(true)
                      }
                    >
                      📷 Abrir câmera
                    </button>

                  </div>

                </div>

              )}


              {image && (

                <div className="image-preview-container">

                  <img
                    src={image}
                    alt="Imagem selecionada"
                  />

                  <button
                    className="remove-image"
                    onClick={removeImage}
                  >
                    ×
                  </button>

                </div>

              )}

            </div>


            {/* RESULTADO */}

            <div className="result-area">

              {!result && (

                <div className="empty-result">

                  <div>
                    🔍
                  </div>

                  <h3>
                    Aguardando imagem
                  </h3>

                  <p>
                    Envie uma imagem para iniciar
                    a identificação.
                  </p>

                </div>

              )}


              {result && (

                <div className="result-content">

                  <div className="result-header">

                    <span className="result-label">
                      RESULTADO DA ANÁLISE
                    </span>

                    <span className="ai-status">
                      🤖 IA
                    </span>

                  </div>


                  <div className="result-main">

                    <div className="result-icon">
                      {result.icon}
                    </div>

                    <div>

                      <small>
                        Material identificado
                      </small>

                      <h3>
                        {result.material}
                      </h3>

                    </div>

                  </div>


                  <div className="confidence-container">

                    <div className="confidence-title">

                      <span>
                        Confiança
                      </span>

                      <strong>
                        {result.confidence
                          .toFixed(1)
                          .replace(".", ",")}
                        %
                      </strong>

                    </div>

                    <div className="confidence-bar large">

                      <div
                        className="confidence-progress"
                        style={{
                          width: `${result.confidence}%`,
                        }}
                      ></div>

                    </div>

                  </div>


                  <div className="result-info">

                    <div>

                      <span>
                        Categoria
                      </span>

                      <strong>
                        {result.category}
                      </strong>

                    </div>

                    <div>

                      <span>
                        Descarte
                      </span>

                      <strong>
                        {result.disposal}
                      </strong>

                    </div>

                  </div>


                  <div className="disposal-box">

                    <h4>
                      ♻️ Como descartar
                    </h4>

                    <p>
                      {result.description}
                    </p>

                  </div>


                  <button
                    className="primary-button full-button"
                    onClick={() =>
                      scrollToSection("pontos")
                    }
                  >
                    📍 Encontrar pontos de coleta
                  </button>

                </div>

              )}

            </div>

          </div>

        </section>


        {/* ================= COMO FUNCIONA ================= */}

        <section className="how-section">

          <div className="section-title">

            <span className="section-tag">
              COMO FUNCIONA
            </span>

            <h2>
              Reciclar ficou mais simples
            </h2>

          </div>


          <div className="steps">

            <div className="step">

              <div className="step-number">
                01
              </div>

              <div className="step-icon">
                📷
              </div>

              <h3>
                Tire uma foto
              </h3>

              <p>
                Fotografe o objeto que você deseja
                identificar.
              </p>

            </div>


            <div className="step">

              <div className="step-number">
                02
              </div>

              <div className="step-icon">
                🤖
              </div>

              <h3>
                A IA analisa
              </h3>

              <p>
                O modelo de Machine Learning analisa
                a imagem.
              </p>

            </div>


            <div className="step">

              <div className="step-number">
                03
              </div>

              <div className="step-icon">
                ♻️
              </div>

              <h3>
                Descubra o descarte
              </h3>

              <p>
                Receba a categoria e as instruções
                de descarte.
              </p>

            </div>


            <div className="step">

              <div className="step-number">
                04
              </div>

              <div className="step-icon">
                📍
              </div>

              <h3>
                Encontre um ponto
              </h3>

              <p>
                Localize um ponto de coleta próximo.
              </p>

            </div>

          </div>

        </section>


        {/* ================= PONTOS DE COLETA ================= */}

        <section
          id="pontos"
          className="section"
        >

          <div className="section-title">

            <span className="section-tag">
              COLETA SELETIVA
            </span>

            <h2>
              Pontos de coleta
            </h2>

            <p>
              Encontre locais onde você pode levar seus
              materiais recicláveis.
            </p>

          </div>


          <div className="collection-layout">

            <div className="map">

              <div className="map-background">

                <div className="map-road road-1"></div>
                <div className="map-road road-2"></div>
                <div className="map-road road-3"></div>

                <div
                  className="map-marker marker-1"
                  title="EcoPonto Central"
                >
                  📍
                </div>

                <div
                  className="map-marker marker-2"
                  title="Cooperativa Verde"
                >
                  📍
                </div>

                <div
                  className="map-marker marker-3"
                  title="ReciclaMais"
                >
                  📍
                </div>

                <div
                  className="user-location"
                  title="Sua localização"
                >
                  ●
                </div>

              </div>

            </div>


            <div className="points-list">

              <div className="point-card">

                <div className="point-icon">
                  ♻️
                </div>

                <div className="point-info">

                  <h3>
                    EcoPonto Central
                  </h3>

                  <p>
                    📍 Centro
                  </p>

                  <div className="materials">

                    <span>Plástico</span>
                    <span>Papel</span>
                    <span>Metal</span>

                  </div>

                </div>

                <strong>
                  1,2 km
                </strong>

              </div>


              <div className="point-card">

                <div className="point-icon">
                  🌱
                </div>

                <div className="point-info">

                  <h3>
                    Cooperativa Verde
                  </h3>

                  <p>
                    📍 Bairro Jardim
                  </p>

                  <div className="materials">

                    <span>Plástico</span>
                    <span>Vidro</span>

                  </div>

                </div>

                <strong>
                  2,4 km
                </strong>

              </div>


              <div className="point-card">

                <div className="point-icon">
                  ♻️
                </div>

                <div className="point-info">

                  <h3>
                    ReciclaMais
                  </h3>

                  <p>
                    📍 Avenida Principal
                  </p>

                  <div className="materials">

                    <span>Metal</span>
                    <span>Papel</span>
                    <span>Vidro</span>

                  </div>

                </div>

                <strong>
                  3,1 km
                </strong>

              </div>

            </div>

          </div>

        </section>


        {/* ================= HISTÓRICO ================= */}

        <section
          id="historico"
          className="section history-section"
        >

          <div className="section-title">

            <span className="section-tag">
              SEU HISTÓRICO
            </span>

            <h2>
              Últimas análises
            </h2>

          </div>


          <div className="history-container">

            {history.length === 0 ? (

              <div className="history-empty">

                <div className="history-empty-icon">
                  📋
                </div>

                <h3>
                  Nenhuma análise ainda
                </h3>

                <p>
                  Suas próximas análises aparecerão aqui.
                </p>

              </div>

            ) : (

              history.map((item, index) => (

                <div
                  className="history-item"
                  key={`${item.date}-${index}`}
                >

                  <div className="history-icon">
                    {item.icon}
                  </div>

                  <div className="history-info">

                    <strong>
                      {item.material}
                    </strong>

                    <span>
                      {item.date}
                    </span>

                  </div>

                  <div className="history-confidence">

                    {item.confidence
                      .toFixed(1)
                      .replace(".", ",")}
                    %

                  </div>

                </div>

              ))

            )}

          </div>

        </section>


        {/* ================= IMPACTO ================= */}

        <section className="impact-section">

          <div className="impact-content">

            <span className="section-tag">
              NOSSO IMPACTO
            </span>

            <h2>
              Pequenas atitudes geram grandes mudanças.
            </h2>

            <p>
              O EcoJJ busca utilizar tecnologia para
              facilitar o descarte correto de resíduos e
              incentivar hábitos mais sustentáveis.
            </p>

            <div className="impact-numbers">

              <div>
                <strong>1</strong>
                <span>resíduo por vez</span>
              </div>

              <div>
                <strong>100%</strong>
                <span>foco sustentável</span>
              </div>

              <div>
                <strong>♻️</strong>
                <span>futuro melhor</span>
              </div>

            </div>

          </div>

        </section>

      </main>


      {/* ================= MODAL CÂMERA ================= */}

      {cameraOpen && (

        <div className="modal">

          <div className="modal-content">

            <button
              className="modal-close"
              onClick={() => setCameraOpen(false)}
            >
              ×
            </button>

            <h2>
              📷 Capturar imagem
            </h2>

            <video
              ref={videoRef}
              autoPlay
              playsInline
            ></video>

            <button
              className="primary-button full-button"
              onClick={capturePhoto}
            >
              📸 Capturar
            </button>

            <canvas
              ref={canvasRef}
              hidden
            ></canvas>

          </div>

        </div>

      )}


      {/* ================= FOOTER ================= */}

      <footer>

        <div className="footer-logo">
          ♻️ EcoJJ
        </div>

        <p>
          Tecnologia, inteligência artificial e sustentabilidade.
        </p>

        <p className="copyright">
          © 2026 EcoJJ — Projeto acadêmico ADS.
        </p>

      </footer>

    </>
  );
}

export default App;