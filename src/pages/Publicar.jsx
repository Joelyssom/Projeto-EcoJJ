import { useState } from "react";
import api from "../services/api";

const PONTOS_JOAO_PESSOA = [
  { nome: "Tambaú, João Pessoa - PB", lat: -7.115, lng: -34.823 },
  { nome: "Manaíra, João Pessoa - PB", lat: -7.098, lng: -34.832 },
  { nome: "Cabo Branco, João Pessoa - PB", lat: -7.145, lng: -34.819 },
  { nome: "Centro, João Pessoa - PB", lat: -7.119, lng: -34.845 },
  { nome: "Mangabeira, João Pessoa - PB", lat: -7.165, lng: -34.839 },
  { nome: "Bessa, João Pessoa - PB", lat: -7.065, lng: -34.835 },
  { nome: "Bancários, João Pessoa - PB", lat: -7.155, lng: -34.848 },
  { nome: "Outro bairro (João Pessoa - PB)", lat: -7.115, lng: -34.863 }
];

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
  const [localizacao, setLocalizacao] = useState(PONTOS_JOAO_PESSOA[0].nome);
  const [coleta, setColeta] = useState("Posso entregar");

  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  function handleImageChange(e) {
    const file = e.target.files[0];
    if (file) {
      setImagem(file);
      setImagemPreview(URL.createObjectURL(file));
      setIaMensagem(null);
      setIaResultado(null);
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

      if (data.configurado === false) {
        setIaMensagem({
          tipo: "aviso",
          texto: data.mensagem,
          instrucoes: data.instrucoes
        });
      } else if (data.configurado === true && data.resultado) {
        const res = data.resultado;
        setIaResultado(res);

        if (res.material) setMaterial(res.material);
        if (res.categoria) setCategoria(res.categoria);
        if (res.descricao) setDescricao(res.descricao);

        setIaMensagem({
          tipo: "sucesso",
          texto: `Material identificado: ${res.material} (${res.categoria}). Revise os campos antes de publicar.`
        });
      }
    } catch (err) {
      setIaMensagem({
        tipo: "erro",
        texto: err.message || "Falha na comunicação com o serviço de IA."
      });
    } finally {
      setIdentificandoIA(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErro("");
    setEnviando(true);

    const ponto =
      PONTOS_JOAO_PESSOA.find((p) => p.nome === localizacao) ||
      PONTOS_JOAO_PESSOA[0];

    const formData = new FormData();
    formData.append("titulo", material || "Material para Reuso");
    formData.append("categoria", categoria || "Outros");
    formData.append("quantidade", quantidade || "1 unidade");
    formData.append("estado", estado || "Bom");
    formData.append("descricao", descricao || "");
    formData.append("localizacao", localizacao || "João Pessoa - PB");
    formData.append("forma_coleta", coleta || "A combinar");
    formData.append("latitude", ponto.lat.toString());
    formData.append("longitude", ponto.lng.toString());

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
          Disponibilize materiais recicláveis para pessoas ou empresas interessadas.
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
            fontWeight: "bold"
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
                    marginBottom: "10px"
                  }}
                />
                <div>
                  <strong>{imagem.name}</strong>
                  <br />
                  <label
                    className="secondary-button"
                    style={{ display: "inline-block", marginTop: "8px", cursor: "pointer" }}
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

          {iaMensagem && (
            <div
              style={{
                marginTop: "15px",
                padding: "12px",
                borderRadius: "8px",
                fontSize: "13px",
                lineHeight: "1.4",
                background:
                  iaMensagem.tipo === "sucesso"
                    ? "#e8f5e9"
                    : iaMensagem.tipo === "aviso"
                    ? "#fff8e1"
                    : "#ffebee",
                color:
                  iaMensagem.tipo === "sucesso"
                    ? "#2e7d32"
                    : iaMensagem.tipo === "aviso"
                    ? "#8d6e00"
                    : "#c62828"
              }}
            >
              <strong>
                {iaMensagem.tipo === "sucesso"
                  ? "✓ IA:"
                  : iaMensagem.tipo === "aviso"
                  ? "ℹ️ Configuração da IA:"
                  : "⚠️ Erro na IA:"}
              </strong>{" "}
              {iaMensagem.texto}
              {iaMensagem.instrucoes && (
                <div style={{ marginTop: "6px", fontSize: "11px", opacity: 0.85 }}>
                  {iaMensagem.instrucoes}
                </div>
              )}
            </div>
          )}

          {iaResultado && (
            <div className="ai-result" style={{ marginTop: "15px" }}>
              <div>
                <span>Material sugerido</span>
                <strong>{iaResultado.material}</strong>
              </div>

              <div>
                <span>Confiança</span>
                <strong>{iaResultado.percentual || 90}%</strong>
              </div>

              <div className="ai-check">✓</div>
            </div>
          )}
        </section>

        <section className="form-card">
          <h2>2. Informações do Anúncio</h2>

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
              rows="4"
            />

            <label>Bairro / Localização aproximada (João Pessoa)</label>
            <select
              value={localizacao}
              onChange={(e) => setLocalizacao(e.target.value)}
            >
              {PONTOS_JOAO_PESSOA.map((p) => (
                <option key={p.nome} value={p.nome}>
                  {p.nome}
                </option>
              ))}
            </select>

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

export default Publicar;
