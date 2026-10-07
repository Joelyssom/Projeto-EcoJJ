import { useState } from "react";

function Chat({ material, usuarioLogado }) {
  const [mensagem, setMensagem] = useState("");
  const [mensagens, setMensagens] = useState([
    {
      autor: "outro",
      texto: material
        ? `Olá! Vi seu interesse no material: ${material.material}.`
        : "Olá! Tenho interesse no material."
    },
    {
      autor: "outro",
      texto: "Posso buscar amanhã à tarde."
    },
    {
      autor: "eu",
      texto: "Olá! Pode sim. Qual horário?"
    }
  ]);

  function enviarMensagem(e) {
    if (e) e.preventDefault();
    if (!mensagem.trim()) return;

    setMensagens([
      ...mensagens,
      {
        autor: "eu",
        texto: mensagem
      }
    ]);
    setMensagem("");
  }

  return (
    <div className="chat-page">
      <div className="chat-list">
        <h2>Mensagens</h2>

        <div className="chat-preview active">
          <div className="chat-avatar">👤</div>

          <div>
            <strong>{material?.usuario || "Maria"}</strong>
            <span>{material?.material || "Papelão — 20 kg"}</span>
          </div>
        </div>

        <div className="chat-preview">
          <div className="chat-avatar">🏢</div>

          <div>
            <strong>ReciclaPB</strong>
            <span>Sucata metálica</span>
          </div>
        </div>
      </div>

      <div className="chat-window">
        <div className="chat-header">
          <div className="chat-avatar">👤</div>

          <div>
            <strong>{material?.usuario || "Maria"}</strong>
            <span>
              Interesse em {material?.material || "Papelão — 20 kg"}
            </span>
          </div>
        </div>

        <div className="messages">
          {mensagens.map((msg, index) => (
            <div
              key={index}
              className={msg.autor === "eu" ? "message mine" : "message"}
            >
              {msg.texto}
            </div>
          ))}
        </div>

        <form className="chat-input" onSubmit={enviarMensagem}>
          <input
            value={mensagem}
            onChange={(e) => setMensagem(e.target.value)}
            placeholder="Digite uma mensagem..."
          />

          <button type="submit">➤</button>
        </form>
      </div>
    </div>
  );
}

export default Chat;