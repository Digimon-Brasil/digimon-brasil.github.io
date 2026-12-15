(function () {
  const cfg = window.DMB_CONFIG || {};
  // Served by the API itself (http://host:5080): talk to the same origin. Otherwise use the configured URL.
  const api = (location.protocol === "http:" ? location.origin : (cfg.API_URL || "")).replace(/\/+$/, "");
  const $ = (id) => document.getElementById(id);

  // Mobile nav toggle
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

  // Server status
  async function refreshStatus() {
    const dot = $("status-dot"), text = $("status-text");
    try {
      const r = await fetch(api + "/api/status", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const s = await r.json();
      dot.className = "dot " + (s.online ? "on" : "off");
      text.textContent = s.online ? "Servidor online" : "Servidor offline";
      $("stat-accounts").textContent = s.accounts;
      $("stat-tamers").textContent = s.tamers;
    } catch {
      dot.className = "dot off";
      text.textContent = "Servidor offline ou inacessível";
    }
  }
  refreshStatus();
  setInterval(refreshStatus, 30000);

  // Download link
  if (cfg.DOWNLOAD_URL) {
    const b = $("download-btn");
    b.href = cfg.DOWNLOAD_URL;
    b.textContent = "Baixar cliente";
    b.removeAttribute("aria-disabled");
    b.target = "_blank";
    b.rel = "noopener";
  } else {
    $("download-btn").addEventListener("click", (e) => e.preventDefault());
  }

  // Discord links (nav, how-to note, CTA section)
  if (cfg.DISCORD_URL) {
    const navDiscord = $("nav-discord");
    if (navDiscord) { navDiscord.href = cfg.DISCORD_URL; navDiscord.hidden = false; }
    const link = $("discord-link");
    if (link) { link.href = cfg.DISCORD_URL; const note = $("discord-note"); if (note) note.hidden = false; }
    const ctaBtn = $("discord-cta-btn");
    if (ctaBtn) { ctaBtn.href = cfg.DISCORD_URL; ctaBtn.hidden = false; }
    const ctaSoon = $("discord-cta-soon");
    if (ctaSoon) ctaSoon.hidden = true;
  }

  // Registration
  const form = $("register-form"), msg = $("register-msg"), btn = $("register-btn");
  if (!form) return;
  const show = (text, ok) => { msg.textContent = text; msg.className = "msg " + (ok ? "ok" : "err"); };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (!/^[A-Za-z0-9]{4,16}$/.test(data.username)) return show("Usuário deve ter 4 a 16 letras ou números.");
    if (!/^[\x21-\x7E]{6,16}$/.test(data.password)) return show("Senha deve ter 6 a 16 caracteres, sem espaço nem acento.");
    if (data.password !== data.confirm) return show("As senhas não conferem.");
    if (!form.email.checkValidity()) return show("E-mail inválido.");

    btn.disabled = true;
    show("Criando conta…", true);
    try {
      const r = await fetch(api + "/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: data.username, email: data.email, password: data.password })
      });
      const body = await r.json().catch(() => ({}));
      if (r.status === 201) {
        show("Conta criada! Entre no jogo com o usuário " + data.username + ".", true);
        form.reset();
        refreshStatus();
      } else if (r.status === 429) {
        show("Muitas tentativas. Espere alguns minutos.");
      } else {
        show(body.error || body.detail || "Não foi possível criar a conta.");
      }
    } catch {
      show("Não consegui falar com o servidor. Ele está ligado?");
    } finally {
      btn.disabled = false;
    }
  });
})();
