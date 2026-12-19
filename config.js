// Configuração do site Digital Brazukas.
// API_URL: endereço da API de cadastro/painel (DigimonBrasil.RegisterApi, porta 5080).
//   - Testando no PC do servidor: http://localhost:5080
//   - Na VPS: use HTTPS, ex.: https://api.seudominio.com (o GitHub Pages é https e bloqueia API http que não seja localhost)
//   Obs.: quando o próprio API serve o site (http), o site fala com a mesma origem e ignora este valor.
// DOWNLOAD_URL: link do cliente do jogo (Google Drive, MEGA, etc.). Vazio = "em breve".
// TRAILER_URL: link do trailer (YouTube, etc.). Vazio = botão em estado inativo.
// DISCORD_URL: convite do Discord da comunidade. Vazio = "em breve".
// ADMIN_PANEL_URL: painel admin Blazor (só a staff, roda em 127.0.0.1 no servidor). Mostrado no painel só para admins.
window.DMB_CONFIG = {
  API_URL: "https://api.digitalbrazukas.com",
  DOWNLOAD_URL: "",       // cliente do jogo (link principal)
  DOWNLOAD_MIRROR: "",    // espelho/alternativo (opcional)
  DOWNLOAD_SIZE: "",      // texto do tamanho, ex.: "~24 GB"
  DRIVER_NVIDIA: "",      // sobrescreve o link do driver NVIDIA (opcional)
  DRIVER_AMD: "",         // sobrescreve o link do driver AMD (opcional)
  TRAILER_URL: "",
  DISCORD_URL: "https://discord.gg/WRRxxFGM3K",
  ADMIN_PANEL_URL: "http://127.0.0.1:41001"
};
