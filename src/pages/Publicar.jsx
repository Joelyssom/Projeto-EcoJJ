import { useState, useEffect } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import api from "../services/api";

const customPin = L.divIcon({
  className: "custom-eco-pin",
  html: `<div style="background: #2e7d32; color: white; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; box-shadow: 0 3px 8px rgba(0,0,0,0.35); border: 2px solid white; cursor: grab;">♻️</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
  popupAnchor: [0, -34],
});

function AtualizarCentroMapa({ posicao }) {
  const map = useMap();

  useEffect(() => {
    if (posicao && Array.isArray(posicao) && posicao.length === 2) {
      map.setView(posicao, map.getZoom(), { animate: true });
    }
  }, [posicao, map]);

  return null;
}

// Componente auxiliar para capturar o clique livre e pino arrastável no mapa
function SeletorDePonto({ posicao, setPosicao }) {
  useMapEvents({
    click(e) {
      setPosicao([e.latlng.lat, e.latlng.lng]);
    },
  });

  return posicao === null ? null : (
    <Marker
      position={posicao}
      icon={customPin}
      draggable={true}
      eventHandlers={{
        dragend(e) {
          const marker = e.target;
          const coord = marker.getLatLng();
          setPosicao([coord.lat, coord.lng]);
        },
      }}
    />
  );
}

// Dicas educativas baseadas na categoria identificada pela IA
const DICAS_RECICLAGEM = {
  "Plástico": "Dica EcoJJ: Lave levemente o recipiente para remover resíduos de alimentos ou líquidos e retire tampas soltas antes de disponibilizar.",
  "Papel": "Dica EcoJJ: Mantenha o papel seco e livre de gordura. Caixas de papelão devem ser desmontadas para otimizar o transporte.",
  "Vidro": "Dica EcoJJ: Enxágue o vidro para retirar resíduos. Se houver peças quebradas, embale-as com segurança para proteger o coletor.",
  "Metal": "Dica EcoJJ: Amasse latas de alumínio para reduzir o volume e garantir mais eficiência na triagem e armazenamento.",
  "Eletrônicos": "Dica EcoJJ: Remova pilhas ou baterias removíveis se possível e proteja os conectores contra umidade.",
  "Outros": "Dica EcoJJ: Certifique-se de que o material está limpo e acondicionado de forma segura para facilitar a recolha."
};

function Publicar({ onPublicar }) {
  const [imagem, setImagem] = useState(null);
  const [imagemPreview, setImagemPreview] = useState(null);

  const [identificandoIA, setIdentificandoIA] = useState(false);
  const [iaMensagem, setIaMensagem] = useState(null);
  const [iaResultado, setIaResultado] = useState(null);

  const [material, setMaterial] = useState("");
  const [categoria, setCategoria] = useState("Plástico");
  const [quantidade, setQuantidade] = useState("");
  const [estado, setEstado] = useState("Bom");
  const [descricao, setDescricao] = useState("");
  
  // Posição inicial no mapa (Centro padrão: João Pessoa - PB)
  const [posicaoSelecionada, setPosicaoSelecionada] = useState([-7.1195, -34.8450]);
  const [enderecoLegivel, setEnderecoLegivel] = useState("João Pessoa - PB");
  const [buscandoEndereco, setBuscandoEndereco] = useState(false);
  
  const [coleta, setColeta] = useState("Posso entregar");

  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  // Sempre que a posição no mapa mudar, busca o nome do endereço correspondente
  useEffect(() => {
    async function obterEnderecoFormatado(lat, lng) {
      try {
        setBuscandoEndereco(true);
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14&addressdetails=1`);
        const data = await response.json();
        
        if (data && data.address) {
          const addr = data.address;
          const rua = addr.road || addr.suburb || addr.neighbourhood || addr.city_district || "";
          const cidade = addr.city || addr.town || addr.municipality || addr.state_district || "Paraíba";
          
          if (rua) {
            setEnderecoLegivel(`${rua}, ${cidade} - PB`);
          } else {
            setEnderecoLegivel(`${cidade} - PB`);
          }
        } else {
          setEnderecoLegivel(`Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`);
        }
      } catch (err) {
        setEnderecoLegivel(`Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`);
      } finally {
        setBuscandoEndereco(false);
      }
    }

    if (posicaoSelecionada) {
      obterEnderecoFormatado(posicaoSelecionada[0], posicaoSelecionada[1]);
    }
  }, [posicaoSelecionada]);

  function handleImageChange(e) {
    const file = e.target.files[0];
    if (file) {
      setImagem(file);
      setImagemPreview(URL.createObjectURL(file));
      setIaMensagem(null);
      setIaResultado(null);
    }
  }

  // Obter localização exata via GPS do dispositivo
  function usarMinhaLocalizacaoGPS() {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          setPosicaoSelecionada([lat, lng]);
        },
        (error) => {
          alert("Não foi possível obter sua localização: " + error.message);
        }
      );
    } else {
      alert("Geolocalização não é suportada pelo seu navegador.");
    }
  }

  async function identificarComIA() {
    if (!imagem) {
      alert("Por favor, selecione uma imagem antes de solicitar a identificação com IA.");
      return;
    }

    setIdentificandoIA(true);
    setIaMensagem(null);
    setIaResultado(null);

    const formData = new FormData();
    formData.append("imagem", imagem);

    try {
      const data = await api.upload("/ia/identificar-material", formData);

      if (!data || data.sucesso === false) {
        setIaMensagem({
          tipo: "erro",
          texto:
            data?.erro ||
            data?.mensagem ||
            "Não foi possível concluir a identificação com IA.",
        });
        setIaResultado(null);
        return;
      }

      setIaResultado(data);

      if (data.status === "MATERIAL_IDENTIFICADO") {
        if (data.material) setMaterial(data.material);
        if (data.categoria) setCategoria(data.categoria);
        if (data.quantidade) setQuantidade(data.quantidade);
        if (data.estado) setEstado(data.estado);
        if (data.descricao) setDescricao(data.descricao);

        setIaMensagem({
          tipo: "sucesso",
          texto:
            data.mensagem ||
            `Material identificado: ${data.material} (${data.categoria}). Revise os campos antes de publicar.`,
        });
      } else if (data.status === "MATERIAL_NAO_RECONHECIDO") {
        setIaMensagem({
          tipo: "aviso",
          texto:
            data.mensagem ||
            "Nenhum material reciclável foi identificado na fotografia.",
        });
      } else if (data.status === "IMAGEM_INCONCLUSIVA") {
        setIaMensagem({
          tipo: "inconclusivo",
          texto:
            data.mensagem ||
            "A imagem está pouco nítida ou inconclusiva para identificação automática.",
        });
      } else if (data.status === "IMAGEM_BLOQUEADA") {
        setIaMensagem({
          tipo: "bloqueado",
          texto:
            data.mensagem ||
            "A imagem não pôde ser processada para catalogação de reciclagem.",
        });
      }
    } catch (err) {
      setIaResultado(null);
      setIaMensagem({
        tipo: "erro",
        texto:
          err.message ||
          "Falha na comunicação com o serviço de IA. Verifique sua conexão.",
      });
    } finally {
      setIdentificandoIA(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErro("");
    setEnviando(true);

    const formData = new FormData();
    formData.append("titulo", material || "Material para Reuso");
    formData.append("categoria", categoria || "Outros");
    formData.append("quantidade", quantidade || "1 unidade");
    formData.append("estado", estado || "Bom");
    formData.append("descricao", descricao || "");
    // Envia o endereço legível para aparecer bonito nos cards do sistema
    formData.append("localizacao", enderecoLegivel);
    formData.append("forma_coleta", coleta || "A combinar");
    formData.append("latitude", posicaoSelecionada[0].toString());
    formData.append("longitude", posicaoSelecionada[1].toString());

    if (imagem) {
      formData.append("imagens", imagem);
    }

    try {
      const resposta = await api.upload("/materiais", formData);
      if (onPublicar) {
        onPublicar(resposta.material);
      }
    } catch (err) {
      setErro(err.message || "Erro ao publicar anúncio de material.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="page-container">
      <div className="page-title">
        <span className="badge">♻️ Nova publicação</span>

        <h1>Publique um material</h1>

        <p>
          Disponibilize materiais recicláveis com localização precisa no mapa.
        </p>
      </div>

      {erro && (
        <div
          className="auth-error-message"
          style={{
            color: "var(--danger)",
            marginBottom: "20px",
            padding: "12px",
            background: "#ffebee",
            borderRadius: "8px",
            fontWeight: "bold",
          }}
        >
          ⚠️ {erro}
        </div>
      )}

      <div className="publication-layout">
        <section className="form-card">
          <h2>1. Fotografia e Identificação</h2>

          <div className="upload-area">
            {imagemPreview ? (
              <div style={{ textAlign: "center" }}>
                <img
                  src={imagemPreview}
                  alt="Pré-visualização do material"
                  style={{
                    maxHeight: "180px",
                    maxWidth: "100%",
                    borderRadius: "8px",
                    objectFit: "cover",
                    marginBottom: "10px",
                  }}
                />
                <div>
                  <strong>{imagem.name}</strong>
                  <br />
                  <label
                    className="secondary-button"
                    style={{
                      display: "inline-block",
                      marginTop: "8px",
                      cursor: "pointer",
                    }}
                  >
                    Trocar foto
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      onChange={handleImageChange}
                    />
                  </label>
                </div>
              </div>
            ) : (
              <>
                <div className="upload-icon">📷</div>

                <h3>Envie uma foto real do material</h3>

                <p>
                  Fotografias reais aumentam o interesse e a velocidade da coleta.
                </p>

                <label className="secondary-button upload-button">
                  Escolher imagem
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    hidden
                    onChange={handleImageChange}
                  />
                </label>
              </>
            )}
          </div>

          <button
            type="button"
            className="primary-button full-button"
            onClick={identificarComIA}
            disabled={!imagem || identificandoIA}
            style={{ marginTop: "15px" }}
          >
            {identificandoIA ? "🤖 Analisando imagem..." : "🤖 Identificar com IA"}
          </button>

          {iaResultado && (
            <div
              className="ia-status-card"
              style={{
                marginTop: "16px",
                padding: "16px",
                borderRadius: "12px",
                background:
                  iaResultado.status === "MATERIAL_IDENTIFICADO"
                    ? "var(--primary-light, #e9f8ef)"
                    : iaResultado.status === "IMAGEM_BLOQUEADA"
                    ? "#fff5f5"
                    : "#fffbf0",
                border:
                  iaResultado.status === "MATERIAL_IDENTIFICADO"
                    ? "1px solid #bce4ca"
                    : iaResultado.status === "IMAGEM_BLOQUEADA"
                    ? "1px solid #fed7d7"
                    : "1px solid #feebc8",
                boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
              }}
            >
              {iaResultado.status === "MATERIAL_IDENTIFICADO" ? (
                <>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "8px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: "700",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        color: "var(--primary-dark, #0c6b37)",
                        background: "#ffffff",
                        padding: "3px 8px",
                        borderRadius: "6px",
                        border: "1px solid #bce4ca",
                      }}
                    >
                      ✓ Identificado com Sucesso
                    </span>

                    <span
                      style={{
                        fontSize: "14px",
                        fontWeight: "800",
                        color: "var(--primary-dark, #0c6b37)",
                      }}
                    >
                      {iaResultado.confianca}% de confiança
                    </span>
                  </div>

                  <div
                    style={{
                      width: "100%",
                      height: "8px",
                      background: "#d6ede0",
                      borderRadius: "999px",
                      overflow: "hidden",
                      margin: "8px 0 12px 0",
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(10, Math.min(100, iaResultado.confianca || 80))}%`,
                        height: "100%",
                        background: "linear-gradient(90deg, #168c4b, #27ae60)",
                        borderRadius: "999px",
                        transition: "width 0.6s ease-in-out",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "8px",
                      fontSize: "13px",
                      marginBottom: "10px",
                    }}
                  >
                    <div
                      style={{
                        background: "#ffffff",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        border: "1px solid #bce4ca",
                      }}
                    >
                      <span
                        style={{
                          display: "block",
                          fontSize: "11px",
                          color: "var(--text-light, #68746d)",
                        }}
                      >
                        Material sugerido
                      </span>
                      <strong style={{ color: "var(--text, #18231d)" }}>
                        {iaResultado.material}
                      </strong>
                    </div>

                    <div
                      style={{
                        background: "#ffffff",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        border: "1px solid #bce4ca",
                      }}
                    >
                      <span
                        style={{
                          display: "block",
                          fontSize: "11px",
                          color: "var(--text-light, #68746d)",
                        }}
                      >
                        Categoria EcoJJ
                      </span>
                      <strong style={{ color: "var(--text, #18231d)" }}>
                        {iaResultado.categoria}
                      </strong>
                    </div>

                    {iaResultado.estado && (
                      <div
                        style={{
                          background: "#ffffff",
                          padding: "6px 10px",
                          borderRadius: "8px",
                          border: "1px solid #bce4ca",
                        }}
                      >
                        <span
                          style={{
                            display: "block",
                            fontSize: "11px",
                            color: "var(--text-light, #68746d)",
                          }}
                        >
                          Estado visual
                        </span>
                        <strong style={{ color: "var(--text, #18231d)" }}>
                          {iaResultado.estado}
                        </strong>
                      </div>
                    )}

                    {iaResultado.quantidade && (
                      <div
                        style={{
                          background: "#ffffff",
                          padding: "6px 10px",
                          borderRadius: "8px",
                          border: "1px solid #bce4ca",
                        }}
                      >
                        <span
                          style={{
                            display: "block",
                            fontSize: "11px",
                            color: "var(--text-light, #68746d)",
                          }}
                        >
                          Quantidade estimada
                        </span>
                        <strong style={{ color: "var(--text, #18231d)" }}>
                          {iaResultado.quantidade}
                        </strong>
                      </div>
                    )}
                  </div>

                  <p
                    style={{
                      margin: "0 0 10px 0",
                      fontSize: "12px",
                      lineHeight: "1.4",
                      color: "var(--primary-dark, #0c6b37)",
                    }}
                  >
                    💡 {iaResultado.mensagem}
                  </p>

                  <div
                    style={{
                      background: "#ffffff",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: "1px dashed #27ae60",
                      fontSize: "12px",
                      color: "#2d3748",
                      lineHeight: "1.4"
                    }}
                  >
                    {DICAS_RECICLAGEM[iaResultado.categoria] || DICAS_RECICLAGEM["Outros"]}
                  </div>
                </>
              ) : iaResultado.status === "MATERIAL_NAO_RECONHECIDO" ? (
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontWeight: "700",
                      color: "#b7791f",
                      marginBottom: "6px",
                    }}
                  >
                    <span>🔍</span> Nenhum material reciclável detectado
                  </div>
                  <p
                    style={{
                      margin: "0 0 6px 0",
                      fontSize: "13px",
                      color: "#744210",
                      lineHeight: "1.4",
                    }}
                  >
                    {iaResultado.mensagem}
                  </p>
                  <span
                    style={{
                      fontSize: "11px",
                      color: "#975a16",
                      display: "block",
                    }}
                  >
                    ✍️ Seus dados digitados foram mantidos. Você pode preencher os campos manualmente.
                  </span>
                </div>
              ) : iaResultado.status === "IMAGEM_INCONCLUSIVA" ? (
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontWeight: "700",
                      color: "#b7791f",
                      marginBottom: "6px",
                    }}
                  >
                    <span>📸</span> Imagem pouco nítida ou inconclusiva
                  </div>
                  <p
                    style={{
                      margin: "0 0 6px 0",
                      fontSize: "13px",
                      color: "#744210",
                      lineHeight: "1.4",
                    }}
                  >
                    {iaResultado.mensagem}
                  </p>
                  <span
                    style={{
                      fontSize: "11px",
                      color: "#975a16",
                      display: "block",
                    }}
                  >
                    💡 Dica: Envie uma foto mais aproximada e com boa iluminação, ou preencha manualmente.
                  </span>
                </div>
              ) : (
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontWeight: "700",
                      color: "#c53030",
                      marginBottom: "6px",
                    }}
                  >
                    <span>🛡️</span> Conteúdo não processável
                  </div>
                  <p
                    style={{
                      margin: "0",
                      fontSize: "13px",
                      color: "#9b2c2c",
                      lineHeight: "1.4",
                    }}
                  >
                    {iaResultado.mensagem}
                  </p>
                </div>
              )}
            </div>
          )}

          {iaMensagem && iaMensagem.tipo === "erro" && (
            <div
              style={{
                marginTop: "16px",
                padding: "12px 14px",
                borderRadius: "10px",
                fontSize: "13px",
                lineHeight: "1.4",
                background: "#ffebee",
                color: "#c62828",
                border: "1px solid #ffcdd2",
              }}
            >
              <strong>⚠️ Falha na IA:</strong> {iaMensagem.texto}
            </div>
          )}
        </section>

        <section className="form-card">
          <h2>2. Informações e Localização Precisa</h2>

          <form onSubmit={handleSubmit}>
            <label>Nome do Material</label>
            <input
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              placeholder="Ex.: Caixas de papelão, Garrafas PET, Sucata de cobre"
              required
            />

            <label>Categoria</label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
            >
              <option value="Papel">Papel / Papelão</option>
              <option value="Plástico">Plástico</option>
              <option value="Vidro">Vidro</option>
              <option value="Metal">Metal / Sucata</option>
              <option value="Eletrônicos">Eletrônicos</option>
              <option value="Outros">Outros</option>
            </select>

            <label>Quantidade aproximada</label>
            <input
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value)}
              placeholder="Ex.: 15 kg, 40 unidades, 2 sacos de 50L"
              required
            />

            <label>Estado de conservação</label>
            <select
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
            >
              <option value="Bom">Bom (limpo e pronto para reuso)</option>
              <option value="Regular">Regular (necessita limpeza ou triagem)</option>
              <option value="Usado">Usado / Sucata</option>
            </select>

            <label>Descrição e Detalhes</label>
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descreva as condições, dimensões e como o material está embalado..."
              rows="3"
            />

            {/* SELETOR DE LOCALIZAÇÃO INTERATIVO LIVRE ESTILO UBER */}
            <div style={{ marginTop: "15px", marginBottom: "15px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                <label style={{ margin: 0, fontWeight: "bold" }}>🗺️ Selecione o local exato no mapa:</label>
                <button 
                  type="button" 
                  className="secondary-button" 
                  style={{ fontSize: "11px", padding: "5px 10px" }}
                  onClick={usarMinhaLocalizacaoGPS}
                >
                  📍 Usar GPS atual
                </button>
              </div>
              <p style={{ fontSize: "12px", color: "var(--text-light)", marginBottom: "8px" }}>
                Clique no mapa ou arraste o pino para a localização exata da coleta.
              </p>

              <div style={{ width: "100%", height: "220px", borderRadius: "10px", overflow: "hidden", border: "2px solid var(--border)" }}>
                <MapContainer 
                  center={posicaoSelecionada} 
                  zoom={13} 
                  style={{ width: "100%", height: "100%" }}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <AtualizarCentroMapa posicao={posicaoSelecionada} />
                  <SeletorDePonto posicao={posicaoSelecionada} setPosicao={setPosicaoSelecionada} />
                </MapContainer>
              </div>
              
              <div style={{ fontSize: "12px", color: "var(--primary-dark, #0c6b37)", marginTop: "6px", fontWeight: "600" }}>
                📍 Endereço detetado: {buscandoEndereco ? "A localizar endereço..." : enderecoLegivel}
              </div>
            </div>

            <label>Forma de coleta / entrega</label>
            <select
              value={coleta}
              onChange={(e) => setColeta(e.target.value)}
            >
              <option value="Posso entregar">Posso entregar</option>
              <option value="Posso buscar">Receptor deve buscar no local</option>
              <option value="Podemos combinar">A combinar pelo chat</option>
            </select>

            <button
              type="submit"
              className="primary-button full-button"
              disabled={enviando}
              style={{ marginTop: "20px" }}
            >
              {enviando ? "Publicando no banco de dados..." : "Publicar material"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

export { Publicar };
export default Publicar;