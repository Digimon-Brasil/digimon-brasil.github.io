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

  // Download / Play
  const play = $("play-btn"), dlShortcut = $("dl-shortcut");
  if (cfg.DOWNLOAD_URL) {
    if (play) { play.href = cfg.DOWNLOAD_URL; play.removeAttribute("aria-disabled"); play.target = "_blank"; play.rel = "noopener"; }
    if (dlShortcut) { dlShortcut.href = cfg.DOWNLOAD_URL; dlShortcut.target = "_blank"; dlShortcut.rel = "noopener"; }
  } else if (play) {
    // No download yet: "Jogar grátis" leads to account creation (the real first step), stays active.
    play.href = "cadastro.html";
    play.removeAttribute("aria-disabled");
  }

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
