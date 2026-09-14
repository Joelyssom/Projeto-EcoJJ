function Perfil({ usuario }) {

  return (
    <div className="page-container">

      <div className="page-title">

        <span className="badge">
          👤 Minha conta
        </span>

        <h1>Meu perfil</h1>

      </div>

      <div className="profile-card">

        <div className="profile-avatar">
          {usuario?.nome?.charAt(0) || "U"}
        </div>

        <div className="profile-info">

          <h2>{usuario?.nome || "Usuário"}</h2>

          <p>
            {usuario?.email || "email@email.com"}
          </p>

          <span className="profile-type">
            Usuário pessoa
          </span>

        </div>

        <button className="secondary-button">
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