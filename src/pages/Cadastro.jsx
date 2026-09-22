async function cadastrar() {

  const dados = {
    nome,
    email,
    senha,
    tipo
  };

  if (tipo === "empresa") {
    dados.razaoSocial = razaoSocial;
    dados.cnpj = cnpj;
    dados.categoria = categoria;
  }

  try {

    const resposta = await fetch(
      "http://localhost:3001/api/auth/register",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify(dados)
      }
    );

    const resultado = await resposta.json();

    if (!resposta.ok) {
      alert(resultado.erro);
      return;
    }

    alert("Conta criada com sucesso!");

    onCadastro();

  } catch (error) {

    alert(
      "Não foi possível conectar ao servidor."
    );

  }
}