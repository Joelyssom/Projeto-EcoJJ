import { useState } from "react";

function Chat() {

  const [mensagem, setMensagem] = useState("");

  const mensagens = [
    {
      autor: "outro",
      texto: "Olá! Tenho interesse no material."
    },
    {
      autor: "outro",
      texto: "Posso buscar amanhã à tarde."
    },
    {
      autor: "eu",
      texto: "Olá! Pode sim. Qual horário?"
    }
  ];

  return (
    <div className="chat-page">

      <div className="chat-list">

        <h2>Mensagens</h2>

        <div className="chat-preview active">
          <div className="chat-avatar">
            👤
          </div>

          <div>
            <strong>Maria</strong>
            <span>Papelão — 20 kg</span>
          </div>
        </div>

        <div className="chat-preview">
          <div className="chat-avatar">
            🏢
          </div>

          <div>
            <strong>ReciclaPB</strong>
            <span>Sucata metálica</span>
          </div>
        </div>

      </div>

      <div className="chat-window">

        <div className="chat-header">

          <div className="chat-avatar">
            👤
          </div>

          <div>
            <strong>Maria</strong>
            <span>Interesse em Papelão</span>
          </div>

        </div>

        <div className="messages">

          {mensagens.map((msg, index) => (

            <div
              key={index}
              className={
                msg.autor === "eu"
                  ? "message mine"
                  : "message"
              }
            >
              {msg.texto}
            </div>

          ))}

        </div>

        <div className="chat-input">

          <input
            value={mensagem}
            onChange={(e) =>
              setMensagem(e.target.value)
            }
            placeholder="Digite uma mensagem..."
          />

          <button
            onClick={() => setMensagem("")}
          >
            ➤
          </button>

        </div>

      </div>

    </div>
  );
}

export default Chat;