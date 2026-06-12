export const resolveAuthErrorMessage = (code: string | null, message: string | null) => {
  if (message) {
    return message;
  }

  switch (code) {
    case "oauth":
      return "Não foi possível concluir o login com Google.";
    case "missing_code":
      return "Resposta de autenticação inválida. Tenta novamente.";
    default:
      return null;
  }
};
