function Perfil({ usuario }) {
  const isEmpresa = usuario?.tipo === "empresa";

  return (
    <div className="page-container">
      <div className="page-title">
        <span className="badge">
          {isEmpresa ? "🏢 Conta Empresarial" : "👤 Minha conta"}
        </span>

        <h1>Meu perfil</h1>
      </div>

      <div className="profile-card">
        <div className="profile-avatar">
          {usuario?.nome?.charAt(0)?.toUpperCase() || "U"}
        </div>

        <div className="profile-info">
          <h2>{usuario?.nome || "Usuário EcoJJ"}</h2>

          <p>{usuario?.email || "email@email.com"}</p>

          <div style={{ marginTop: "8px" }}>
            <span className="profile-type">
              {isEmpresa ? "🏢 Empresa Verificada" : "👤 Pessoa Física"}
            </span>
          </div>

          {isEmpresa && (
            <div
              className="empresa-details"
              style={{
                marginTop: "12px",
                fontSize: "14px",
                color: "var(--text-light)"
              }}
            >
              {usuario?.razaoSocial && (
                <div>
                  <strong>Razão Social:</strong> {usuario.razaoSocial}
                </div>
              )}
              {usuario?.cnpj && (
                <div>
                  <strong>CNPJ:</strong> {usuario.cnpj}
                </div>
              )}
              {usuario?.categoria && (
                <div>
                  <strong>Categoria:</strong> {usuario.categoria}
                </div>
              )}
            </div>
          )}
        </div>

        <button type="button" className="secondary-button">
          Editar perfil
        </button>
      </div>

      <div className="profile-stats">
        <div>
          <strong>4</strong>
          <span>Publicações</span>
        </div>

        <div>
          <strong>7</strong>
          <span>Materiais coletados</span>
        </div>

        <div>
          <strong>4.9</strong>
          <span>Avaliação</span>
        </div>
      </div>
    </div>
  );
}

export default Perfil;