import { useState } from "react";

function Publicar({ onPublicar }) {
  const [imagem, setImagem] = useState(null);
  const [identificado, setIdentificado] = useState(false);

  const [material, setMaterial] = useState("");
  const [categoria, setCategoria] = useState("Plástico");
  const [quantidade, setQuantidade] = useState("");
  const [estado, setEstado] = useState("Bom");
  const [descricao, setDescricao] = useState("");
  const [localizacao, setLocalizacao] = useState("João Pessoa - PB");
  const [coleta, setColeta] = useState("Posso buscar");

  function identificar() {
    setIdentificado(true);
    setMaterial("Garrafas PET / Plástico");
    setCategoria("Plástico");
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (onPublicar) {
      onPublicar({
        material: material || "Material para Reuso",
        categoria: categoria || "Outros",
        quantidade: quantidade || "10 kg",
        estado,
        descricao,
        localizacao,
        coleta
      });
    }
  }

  return (
    <div className="page-container">
      <div className="page-title">
        <span className="badge">♻️ Nova publicação</span>

        <h1>Publique um material</h1>

        <p>
          Identifique o material e disponibilize-o para pessoas ou empresas
          interessadas.
        </p>
      </div>

      <div className="publication-layout">
        <section className="form-card">
          <h2>1. Identifique o material</h2>

          <div className="upload-area">
            {imagem ? (
              <div className="upload-success">
                📷
                <strong>Imagem selecionada</strong>
                <span>{imagem.name}</span>
              </div>
            ) : (
              <>
                <div className="upload-icon">📷</div>

                <h3>Envie uma foto do material</h3>

                <p>
                  A inteligência artificial poderá identificar o tipo de
                  material.
                </p>

                <label className="secondary-button upload-button">
                  Escolher imagem
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => setImagem(e.target.files[0])}
                  />
                </label>
              </>
            )}
          </div>

          <button
            type="button"
            className="primary-button full-button"
            onClick={identificar}
          >
            🤖 Identificar com IA
          </button>

          {identificado && (
            <div className="ai-result">
              <div>
                <span>Material identificado</span>
                <strong>Plástico</strong>
              </div>

              <div>
                <span>Confiança</span>
                <strong>94,7%</strong>
              </div>

              <div className="ai-check">✓</div>
            </div>
          )}
        </section>

        <section className="form-card">
          <h2>2. Informações da publicação</h2>

          <form onSubmit={handleSubmit}>
            <label>Nome do Material</label>
            <input
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              placeholder="Ex.: Caixas de papelão, Garrafas PET"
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

            <label>Quantidade</label>
            <input
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value)}
              placeholder="Ex.: 10 kg, 50 unidades"
              required
            />

            <label>Estado de conservação</label>
            <select
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
            >
              <option value="Bom">Bom</option>
              <option value="Regular">Regular</option>
              <option value="Usado">Usado</option>
            </select>

            <label>Descrição</label>
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descreva o estado do material, quantidade de caixas, etc..."
              rows="4"
            />

            <label>Localização aproximada</label>
            <input
              value={localizacao}
              onChange={(e) => setLocalizacao(e.target.value)}
              placeholder="Ex.: João Pessoa - PB"
              required
            />

            <label>Forma de recebimento / Coleta</label>
            <select
              value={coleta}
              onChange={(e) => setColeta(e.target.value)}
            >
              <option value="Posso buscar">Posso buscar</option>
              <option value="Posso entregar">Posso entregar</option>
              <option value="Podemos combinar">Podemos combinar</option>
            </select>

            <button
              type="submit"
              className="primary-button full-button"
            >
              Publicar material
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

export default Publicar;