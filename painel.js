(function () {
  const cfg = window.DMB_CONFIG || {};
  const api = (location.protocol === "http:" ? location.origin : (cfg.API_URL || "")).replace(/\/+$/, "");
  const $ = (id) => document.getElementById(id);
  const TOKEN_KEY = "dmb_panel_token";

  const loginView = $("login-view"), appView = $("app-view");
  const show = (el) => { el.hidden = false; };
  const hide = (el) => { el.hidden = true; };

  function token() { return sessionStorage.getItem(TOKEN_KEY) || ""; }
  function setToken(t) { if (t) sessionStorage.setItem(TOKEN_KEY, t); else sessionStorage.removeItem(TOKEN_KEY); }

  // ---- Tab navigation ----
  const navItems = document.querySelectorAll(".pnav-item[data-tab]");
  const tabs = document.querySelectorAll(".tab[data-tab]");
  navItems.forEach((btn) => btn.addEventListener("click", () => selectTab(btn.dataset.tab)));
  function selectTab(name) {
    navItems.forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    tabs.forEach((t) => (t.hidden = t.dataset.tab !== name));
  }

  // ---- Live dashboard (public /api/status) ----
  async function refreshDashboard() {
    try {
      const r = await fetch(api + "/api/status", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const s = await r.json();
      $("dash-status").textContent = s.online ? "Online" : "Offline";
      $("dash-status").className = s.online ? "ok-text" : "bad-text";
      $("dash-accounts").textContent = s.accounts ?? "—";
      $("dash-tamers").textContent = s.tamers ?? "—";
      // online players: only if the API starts reporting it
      $("dash-online").textContent = (s.online_players ?? s.onlinePlayers) != null
        ? (s.online_players ?? s.onlinePlayers) : "—";
    } catch {
      $("dash-status").textContent = "Inacessível";
      $("dash-status").className = "bad-text";
    }
  }

  // ---- Account / admin detection ----
  function isAdminLevel(lvl) {
    if (lvl == null) return false;
    const s = String(lvl).toLowerCase();
    return s.includes("admin") || s.includes("gamemaster") || s === "1" || s === "2" || s === "3";
  }

  function applyAccount(acc) {
    show(appView); hide(loginView);
    $("logout-link").hidden = false;
    $("user-name").textContent = acc.username || "Jogador";
    $("user-avatar").textContent = (acc.username || "?").charAt(0).toUpperCase();
    $("conta-user").textContent = acc.username || "—";
    $("conta-email").textContent = acc.email || "—";
    const roleLabel = acc.accessLevel != null ? String(acc.accessLevel) : "Jogador";
    $("user-role").textContent = roleLabel;
    $("conta-role").textContent = roleLabel;
    $("conta-created").textContent = acc.createdAt ? new Date(acc.createdAt).toLocaleDateString("pt-BR") : "—";

    if (isAdminLevel(acc.accessLevel)) {
      document.querySelectorAll(".admin-only").forEach((el) => (el.hidden = false));
      const link = $("admin-panel-link");
      if (cfg.ADMIN_PANEL_URL) link.href = cfg.ADMIN_PANEL_URL;
    }
    refreshDashboard();
    setInterval(refreshDashboard, 30000);
  }

  function guestMode() {
    // No account endpoint yet: show the panel in read-only guest mode with the live dashboard.
    applyAccount({ username: "Visitante", email: "—", accessLevel: "Jogador", createdAt: null });
    $("logout-link").hidden = true;
    $("user-role").textContent = "visitante";
  }

  // ---- Login ----
  const form = $("login-form"), msg = $("login-msg"), btn = $("login-btn");
  const setMsg = (t, ok) => { msg.textContent = t; msg.className = "msg " + (ok ? "ok" : "err"); };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (!data.username || !data.password) return setMsg("Preencha usuário e senha.");
    btn.disabled = true;
    setMsg("Entrando…", true);
    try {
      const r = await fetch(api + "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: data.username, password: data.password })
      });
      if (r.status === 404 || r.status === 501) {
        setMsg("O login do painel ainda não está disponível no servidor. Abrindo o dashboard…", true);
        setTimeout(guestMode, 900);
        return;
      }
      const body = await r.json().catch(() => ({}));
      if (r.ok && body.token) {
        setToken(body.token);
        applyAccount(body);
      } else if (r.status === 401) {
        setMsg("Usuário ou senha incorretos.");
      } else if (r.status === 429) {
        setMsg("Muitas tentativas. Espere alguns minutos.");
      } else {
        setMsg(body.error || "Não foi possível entrar.");
      }
    } catch {
      setMsg("Não consegui falar com o servidor. Ele está ligado?");
    } finally {
      btn.disabled = false;
    }
  });

  $("logout-link").addEventListener("click", (e) => {
    e.preventDefault();
    setToken("");
    location.reload();
  });

  // ---- Boot: try existing session, else show login ----
  async function boot() {
    if (token()) {
      try {
        const r = await fetch(api + "/api/me", { headers: { Authorization: "Bearer " + token() } });
        if (r.ok) { applyAccount(await r.json()); return; }
      } catch { /* fall through */ }
      setToken("");
    }
    show(loginView);
  }
  boot();
})();
