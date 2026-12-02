import { createContext, useContext } from "react";

export const NotificacaoContext = createContext(null);

export function useNotificacao() {
  const ctx = useContext(NotificacaoContext);
  if (!ctx) {
    throw new Error("useNotificacao deve ser usado dentro de NotificacaoProvider.");
  }
  return ctx;
}
