import { useState, useEffect, useCallback, useRef } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import api, { getImageUrl } from "../services/api";
import { useNotificacao } from "../context/notificacaoContext";
import { coordenadaValida, mensagemAmigavel } from "../utils/validacao";

const CENTRO_MAPA_INICIAL = [-7.1195, -34.845];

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

function Publicar({ onPublicar, materialParaEditar = null, onCancelarEdicao = null }) {
  const { notificar } = useNotificacao();
  const modoEdicao = Boolean(materialParaEditar?.id);

  const posicaoInicial =
    materialParaEditar &&
    coordenadaValida([
      Number(materialParaEditar.latitude),
      Number(materialParaEditar.longitude),
    ])
      ? [Number(materialParaEditar.latitude), Number(materialParaEditar.longitude)]
      : null;

  const [imagem, setImagem] = useState(null);
  const [imagemPreview, setImagemPreview] = useState(() =>
    materialParaEditar?.imagem ? getImageUrl(materialParaEditar.imagem) : null
  );

  const [identificandoIA, setIdentificandoIA] = useState(false);
  const [iaMensagem, setIaMensagem] = useState(null);
  const [iaResultado, setIaResultado] = useState(null);

  const [material, setMaterial] = useState(
    materialParaEditar?.titulo || materialParaEditar?.material || ""
  );
  const [categoria, setCategoria] = useState(materialParaEditar?.categoria || "");
  const [quantidade, setQuantidade] = useState(materialParaEditar?.quantidade || "");
  const [estado, setEstado] = useState(materialParaEditar?.estado || "");
  const [descricao, setDescricao] = useState(materialParaEditar?.descricao || "");

  // Em edição, preserva a localização salva até o usuário mover o pino ou usar GPS
  const [posicaoSelecionada, setPosicaoSelecionada] = useState(posicaoInicial);
  const [enderecoLegivel, setEnderecoLegivel] = useState(
    materialParaEditar?.localizacao || ""
  );
  const [buscandoEndereco, setBuscandoEndereco] = useState(false);
  const deveBuscarEnderecoRef = useRef(false);

  const [coleta, setColeta] = useState(
    materialParaEditar?.forma_coleta || materialParaEditar?.coleta || ""
  );

  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState({});

  const limparErroCampo = useCallback((campo) => {
    setErros((prev) => {
      if (!prev[campo]) return prev;
      const copia = { ...prev };
      delete copia[campo];
      return copia;
    });
  }, []);

  const selecionarPosicao = useCallback(
    (novaPosicao) => {
      if (!coordenadaValida(novaPosicao)) return;
      deveBuscarEnderecoRef.current = true;
      setPosicaoSelecionada(novaPosicao);
      limparErroCampo("localizacao");
    },
    [limparErroCampo]
  );

  // Sempre que a posição no mapa mudar por ação do usuário, busca o endereço correspondente
  useEffect(() => {
    if (!coordenadaValida(posicaoSelecionada) || !deveBuscarEnderecoRef.current) {
      return;
    }

    let ativo = true;

    async function obterEnderecoFormatado(lat, lng) {
      try {
        setBuscandoEndereco(true);
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14&addressdetails=1`
        );
        const data = await response.json();

        if (!ativo) return;

        if (data && data.address) {
          const addr = data.address;
          const rua =
            addr.road || addr.suburb || addr.neighbourhood || addr.city_district || "";
          const cidade =
            addr.city || addr.town || addr.municipality || addr.state_district || "Paraíba";

          if (rua) {
            setEnderecoLegivel(`${rua}, ${cidade} - PB`);
          } else {
            setEnderecoLegivel(`${cidade} - PB`);
          }
        } else {
          setEnderecoLegivel(`Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`);
        }
      } catch {
        if (ativo) {
          setEnderecoLegivel(`Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`);
        }
      } finally {
        if (ativo) {
          setBuscandoEndereco(false);
        }
      }
    }

    obterEnderecoFormatado(posicaoSelecionada[0], posicaoSelecionada[1]);

    return () => {
      ativo = false;
    };
  }, [posicaoSelecionada]);

  function handleImageChange(e) {
    const file = e.target.files[0];
    if (file) {
      setImagem(file);
      setImagemPreview(URL.createObjectURL(file));
      setIaMensagem(null);
      setIaResultado(null);
      limparErroCampo("imagem");
    }
  }

  // Obter localização exata via GPS do dispositivo
  function usarMinhaLocalizacaoGPS() {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          selecionarPosicao([lat, lng]);
        },
        () => {
          notificar.erro("Não foi possível obter sua localização atual.");
        }
      );
    } else {
      notificar.info("Seu navegador não oferece suporte à localização automática.");
    }
  }

  async function identificarComIA() {
    if (!imagem) {
      notificar.info("Selecione uma fotografia antes de usar a identificação automática.");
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
        if (data.material) {
          setMaterial(data.material);
          limparErroCampo("material");
        }
        if (data.categoria) {
          setCategoria(data.categoria);
          limparErroCampo("categoria");
        }
        if (data.quantidade) {
          setQuantidade(data.quantidade);
          limparErroCampo("quantidade");
        }
        if (data.estado) {
          setEstado(data.estado);
          limparErroCampo("estado");
        }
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

  function validarFormulario() {
    const novosErros = {};

    if (!imagem && (!modoEdicao || !imagemPreview)) {
      novosErros.imagem = "Envie uma fotografia do material.";
    }
    if (!material.trim()) {
      novosErros.material = "Informe o nome do material.";
    }
    if (!categoria.trim()) {
      novosErros.categoria = "Selecione uma categoria.";
    }
    if (!quantidade.trim()) {
      novosErros.quantidade = "Informe a quantidade aproximada.";
    }
    if (!estado.trim()) {
      novosErros.estado = "Selecione o estado de conservação.";
    }
    if (!coleta.trim()) {
      novosErros.coleta = "Selecione a forma de coleta ou entrega.";
    }
    if (!coordenadaValida(posicaoSelecionada)) {
      novosErros.localizacao = "Selecione uma localização válida no mapa.";
    }

    return novosErros;
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const novosErros = validarFormulario();
    if (Object.keys(novosErros).length > 0) {
      setErros(novosErros);
      return;
    }

    setErros({});
    setEnviando(true);

    const enderecoFinal =
      enderecoLegivel.trim() ||
      `Lat: ${posicaoSelecionada[0].toFixed(4)}, Lng: ${posicaoSelecionada[1].toFixed(4)}`;

    const dadosTexto = {
      titulo: material.trim(),
      categoria: categoria.trim(),
      quantidade: quantidade.trim(),
      estado: estado.trim(),
      descricao: descricao.trim(),
      localizacao: enderecoFinal,
      forma_coleta: coleta.trim(),
      latitude: posicaoSelecionada[0].toString(),
      longitude: posicaoSelecionada[1].toString(),
    };

    try {
      let resposta;
      if (modoEdicao && !imagem) {
        // Sem troca de foto: envia JSON para evitar overhead/dependência de multipart
        resposta = await api.put(`/materiais/${materialParaEditar.id}`, dadosTexto);
      } else {
        const formData = new FormData();
        Object.entries(dadosTexto).forEach(([chave, valor]) => {
          formData.append(chave, valor);
        });
        if (imagem) {
          formData.append("imagens", imagem);
        }

        resposta = modoEdicao
          ? await api.put(`/materiais/${materialParaEditar.id}`, formData)
          : await api.upload("/materiais", formData);
      }

      if (onPublicar) {
        onPublicar(resposta.material);
      }
    } catch (err) {
      notificar.erro(
        mensagemAmigavel(
          err,
          modoEdicao
            ? "Não foi possível atualizar o material."
            : "Não foi possível publicar o material."
        )
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="page-container">
      {modoEdicao && onCancelarEdicao && (
        <button type="button" className="back-button" onClick={onCancelarEdicao}>
          ← Voltar para o perfil
        </button>
      )}

      <div className="page-title">
        <span className="badge">
          {modoEdicao ? "✏️ Editar publicação" : "♻️ Nova publicação"}
        </span>

        <h1>{modoEdicao ? "Editar material" : "Publique um material"}</h1>

        <p>
          {modoEdicao
            ? "Atualize as informações, localização ou foto do seu anúncio."
            : "Disponibilize materiais recicláveis com localização precisa no mapa."}
        </p>
      </div>

      <div className="publication-layout">
        <section className="form-card">
          <h2>1. Fotografia e Identificação</h2>

          <div className={`upload-area${erros.imagem ? " field-error" : ""}`}>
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
                  <strong>{imagem ? imagem.name : "Imagem atual do anúncio"}</strong>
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
          {erros.imagem && (
            <span className="field-error-text">{erros.imagem}</span>
          )}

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

          <form onSubmit={handleSubmit} noValidate>
            <label htmlFor="pub-material">Nome do Material *</label>
            <input
              id="pub-material"
              value={material}
              className={erros.material ? "field-error" : ""}
              onChange={(e) => {
                setMaterial(e.target.value);
                limparErroCampo("material");
              }}
              placeholder="Ex.: Caixas de papelão, Garrafas PET, Sucata de cobre"
              aria-invalid={Boolean(erros.material)}
            />
            {erros.material && (
              <span className="field-error-text">{erros.material}</span>
            )}

            <label htmlFor="pub-categoria">Categoria *</label>
            <select
              id="pub-categoria"
              value={categoria}
              className={erros.categoria ? "field-error" : ""}
              onChange={(e) => {
                setCategoria(e.target.value);
                limparErroCampo("categoria");
              }}
              aria-invalid={Boolean(erros.categoria)}
            >
              <option value="">Selecione uma categoria</option>
              <option value="Papel">Papel / Papelão</option>
              <option value="Plástico">Plástico</option>
              <option value="Vidro">Vidro</option>
              <option value="Metal">Metal / Sucata</option>
              <option value="Eletrônicos">Eletrônicos</option>
              <option value="Outros">Outros</option>
            </select>
            {erros.categoria && (
              <span className="field-error-text">{erros.categoria}</span>
            )}

            <label htmlFor="pub-quantidade">Quantidade aproximada *</label>
            <input
              id="pub-quantidade"
              value={quantidade}
              className={erros.quantidade ? "field-error" : ""}
              onChange={(e) => {
                setQuantidade(e.target.value);
                limparErroCampo("quantidade");
              }}
              placeholder="Ex.: 15 kg, 40 unidades, 2 sacos de 50L"
              aria-invalid={Boolean(erros.quantidade)}
            />
            {erros.quantidade && (
              <span className="field-error-text">{erros.quantidade}</span>
            )}

            <label htmlFor="pub-estado">Estado de conservação *</label>
            <select
              id="pub-estado"
              value={estado}
              className={erros.estado ? "field-error" : ""}
              onChange={(e) => {
                setEstado(e.target.value);
                limparErroCampo("estado");
              }}
              aria-invalid={Boolean(erros.estado)}
            >
              <option value="">Selecione o estado de conservação</option>
              <option value="Bom">Bom (limpo e pronto para reuso)</option>
              <option value="Regular">Regular (necessita limpeza ou triagem)</option>
              <option value="Usado">Usado / Sucata</option>
            </select>
            {erros.estado && (
              <span className="field-error-text">{erros.estado}</span>
            )}

            <label htmlFor="pub-descricao">Descrição e Detalhes (opcional)</label>
            <textarea
              id="pub-descricao"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descreva as condições, dimensões e como o material está embalado..."
              rows="3"
            />

            {/* SELETOR DE LOCALIZAÇÃO INTERATIVO LIVRE ESTILO UBER */}
            <div style={{ marginTop: "15px", marginBottom: "15px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                <label style={{ margin: 0, fontWeight: "bold" }}>🗺️ Selecione o local exato no mapa: *</label>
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

              <div className={`map-picker-box${erros.localizacao ? " field-error" : ""}`}>
                <MapContainer
                  center={posicaoSelecionada || CENTRO_MAPA_INICIAL}
                  zoom={13}
                  style={{ width: "100%", height: "100%" }}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <AtualizarCentroMapa posicao={posicaoSelecionada} />
                  <SeletorDePonto posicao={posicaoSelecionada} setPosicao={selecionarPosicao} />
                </MapContainer>
              </div>

              {erros.localizacao ? (
                <span className="field-error-text">{erros.localizacao}</span>
              ) : posicaoSelecionada ? (
                <div style={{ fontSize: "12px", color: "var(--primary-dark, #0c6b37)", marginTop: "6px", fontWeight: "600" }}>
                  📍 Endereço selecionado: {buscandoEndereco ? "A localizar endereço..." : enderecoLegivel}
                </div>
              ) : (
                <div style={{ fontSize: "12px", color: "var(--text-light)", marginTop: "6px" }}>
                  📍 Nenhuma localização selecionada. Clique no mapa ou use o GPS.
                </div>
              )}
            </div>

            <label htmlFor="pub-coleta">Forma de coleta / entrega *</label>
            <select
              id="pub-coleta"
              value={coleta}
              className={erros.coleta ? "field-error" : ""}
              onChange={(e) => {
                setColeta(e.target.value);
                limparErroCampo("coleta");
              }}
              aria-invalid={Boolean(erros.coleta)}
            >
              <option value="">Selecione a forma de coleta / entrega</option>
              <option value="Posso entregar">Posso entregar</option>
              <option value="Posso buscar">Receptor deve buscar no local</option>
              <option value="Podemos combinar">A combinar pelo chat</option>
            </select>
            {erros.coleta && (
              <span className="field-error-text">{erros.coleta}</span>
            )}

            <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
              {modoEdicao && onCancelarEdicao && (
                <button
                  type="button"
                  className="secondary-button"
                  style={{ flex: 1 }}
                  onClick={onCancelarEdicao}
                  disabled={enviando}
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                className="primary-button full-button"
                disabled={enviando}
                style={{ flex: 1, marginTop: 0 }}
              >
                {enviando
                  ? modoEdicao
                    ? "Salvando..."
                    : "Publicando..."
                  : modoEdicao
                  ? "Salvar alterações"
                  : "Publicar material"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

export { Publicar };
export default Publicar;