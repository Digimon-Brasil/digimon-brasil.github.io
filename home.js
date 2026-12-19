(function () {
  const cfg = window.DMB_CONFIG || {};
  const api = (location.protocol === "http:" ? location.origin : (cfg.API_URL || "")).replace(/\/+$/, "");
  const $ = (id) => document.getElementById(id);

  // Mobile nav
  const navToggle = $("nav-toggle"), nav = $("nav");
  if (navToggle && nav) {
    navToggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", (e) => {
      if (e.target.tagName === "A") { nav.classList.remove("open"); navToggle.setAttribute("aria-expanded", "false"); }
    });
  }

  // Estado de sessão no topo: se já está logado, troca "Entrar / Criar conta"
  // por "Olá, <nome>" + botão PAINEL. Visitante mantém Entrar / Criar conta.
  const headerRight = document.querySelector(".header-right");
  async function refreshSession() {
    if (!headerRight) return;
    try {
      const r = await fetch(api + "/api/me", { credentials: "include", cache: "no-store" });
      if (!r.ok) return; // 401 visitante: não mexe no header
      const acc = await r.json();
      const name = (acc && (acc.username || acc.Username)) || "jogador";
      headerRight.textContent = "";
      const hi = document.createElement("span");
      hi.className = "header-user";
      hi.textContent = "Olá, " + name;
      const go = document.createElement("a");
      go.className = "btn btn-primary header-cta";
      go.href = "/painel";
      go.textContent = "PAINEL";
      headerRight.append(hi, go);
    } catch { /* sem servidor: mantém visitante */ }
  }
  refreshSession();

  // Server status — green dot only when the backend confirms online; neutral otherwise.
  const dot = $("status-dot"), text = $("status-text");
  async function refreshStatus() {
    try {
      const r = await fetch(api + "/api/status", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const s = await r.json();
      if (s.online) { dot.className = "dot on"; text.textContent = "Servidor online"; }
      else { dot.className = "dot off"; text.textContent = "Servidor offline"; }
    } catch {
      dot.className = "dot"; text.textContent = "Status do servidor";
    }
  }
  refreshStatus();
  setInterval(refreshStatus, 30000);

  // "Jogar grátis" / "Baixar o jogo" levam à página de download (requisitos + cliente + ferramentas).
  // Os hrefs já apontam para download.html no HTML; nada a fazer aqui.

  // Trailer — inactive until a real URL is configured (no fake video).
  const trailer = $("trailer-btn");
  if (trailer) {
    if (cfg.TRAILER_URL) {
      trailer.href = cfg.TRAILER_URL; trailer.removeAttribute("aria-disabled");
      trailer.target = "_blank"; trailer.rel = "noopener";
    } else {
      trailer.setAttribute("title", "Trailer em breve");
      trailer.addEventListener("click", (e) => e.preventDefault());
    }
  }

  // Discord
  if (cfg.DISCORD_URL) {
    ["nav-comunidade", "discord-shortcut"].forEach((id) => {
      const el = $(id);
      if (el) { el.href = cfg.DISCORD_URL; el.target = "_blank"; el.rel = "noopener"; }
    });
    const all = $("news-all");
    if (all) { all.href = cfg.DISCORD_URL; all.target = "_blank"; all.rel = "noopener"; }
  }
})();
