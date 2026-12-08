function LinkPerfilUsuario({
  usuarioId,
  onAbrirPerfil,
  children,
  style,
  className,
  title = "Ver perfil",
}) {
  if (!usuarioId || !onAbrirPerfil) {
    return (
      <span className={className} style={style}>
        {children}
      </span>
    );
  }

  function handleClick(e) {
    e.stopPropagation();
    onAbrirPerfil(usuarioId);
  }

  return (
    <span
      role="button"
      tabIndex={0}
      title={title}
      className={className}
      style={{ cursor: "pointer", ...style }}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleClick(e);
        }
      }}
    >
      {children}
    </span>
  );
}

export default LinkPerfilUsuario;
