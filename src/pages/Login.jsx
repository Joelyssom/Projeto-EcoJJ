async function entrar(e) {
  e.preventDefault();

  try {

    const resposta = await fetch(
      "http://localhost:3001/api/auth/login",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          email,
          senha
        })
      }
    );

    const dados = await resposta.json();

    if (!resposta.ok) {
      alert(dados.erro);
      return;
    }

    localStorage.setItem(
      "ecojj_token",
      dados.token
    );

    onLogin(dados.usuario);

  } catch (error) {

    alert(
      "Não foi possível conectar ao servidor EcoJJ."
    );

  }
}