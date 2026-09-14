import { useState } from "react";

function Publicar({ onPublicar }) {
  const [imagem, setImagem] = useState(null);
  const [identificado, setIdentificado] = useState(false);

  function identificar() {
    setIdentificado(true);
  }

  return (
    <div className="page-container">

      <div className="page-title">
        <span className="badge">♻️ Nova publicação</span>

        <h1>Publique um material</h1>

        <p>
          Identifique o material e disponibilize-o para
          pessoas ou empresas interessadas.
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
                <div className="upload-icon">
                  📷
                </div>

                <h3>Envie uma foto do material</h3>

                <p>
                  A inteligência artificial poderá identificar
                  o tipo de material.
                </p>

                <label className="secondary-button upload-button">
                  Escolher imagem

                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) =>
                      setImagem(e.target.files[0])
                    }
                  />
                </label>
              </>
            )}

          </div>

          <button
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

              <div className="ai-check">
                ✓
              </div>

            </div>

          )}

        </section>

        <section className="form-card">

          <h2>2. Informações da publicação</h2>

          <label>Material</label>

          <input
            value={identificado ? "Plástico" : ""}
            placeholder="Ex.: Papelão"
            readOnly={identificado}
          />

          <label>Quantidade</label>

          <input placeholder="Ex.: 10 kg" />

          <label>Estado de conservação</label>

          <select>
            <option>Bom</option>
            <option>Regular</option>
            <option>Usado</option>
          </select>

          <label>Descrição</label>

          <textarea
            placeholder="Descreva o material..."
            rows="4"
          />

          <label>Localização aproximada</label>

          <input
            placeholder="Ex.: João Pessoa - PB"
          />

          <label>Forma de recebimento</label>

          <select>
            <option>Posso buscar</option>
            <option>Posso entregar</option>
            <option>Podemos combinar</option>
          </select>

          <button
            className="primary-button full-button"
            onClick={onPublicar}
          >
            Publicar material
          </button>

        </section>

      </div>

    </div>
  );
}

export default Publicar;