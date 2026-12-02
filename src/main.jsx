import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import NotificacaoProvider from "./components/NotificacaoProvider.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <NotificacaoProvider>
      <App />
    </NotificacaoProvider>
  </StrictMode>
);