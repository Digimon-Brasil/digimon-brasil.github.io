(function () {
  const cfg = window.DMB_CONFIG || {};
  const api = (location.protocol === "http:" ? location.origin : (cfg.API_URL || "")).replace(/\/+$/, "");
  const $ = (id) => document.getElementById(id);
  const GUEST_KEY = "dmb_panel_guest";

  const loginView = $("login-view"), appView = $("app-view");
  const show = (el) => { el.hidden = false; };
  const hide = (el) => { el.hidden = true; };

  // Sessão: cookie HttpOnly emitido pela API (o JavaScript nunca vê o token).
  // credentials:"include" manda o cookie também quando a API está em outro
  // endereço do mesmo domínio (api.digitalbrazukas.com). Escritas levam o
  // cabeçalho X-DMB, que a API exige contra CSRF.
  function apiFetch(path, opts) {
    const o = Object.assign({ credentials: "include", cache: "no-store" }, opts || {});
    const method = (o.method || "GET").toUpperCase();
    o.headers = Object.assign({}, o.headers || {});
    if (method !== "GET") o.headers["X-DMB"] = "1";
    if (o.body != null) o.headers["Content-Type"] = "application/json";
    return fetch(api + path, o);
  }
  // Limpa o token que versões antigas do painel guardavam no navegador.
  try { sessionStorage.removeItem("dmb_panel_token"); } catch { /* modo privado */ }
  // Lembra que o visitante já "entrou" no modo visitante, pra um F5 não voltar
  // pra tela de login enquanto o endpoint de login não existe no servidor.
  function setGuest(on) { try { on ? sessionStorage.setItem(GUEST_KEY, "1") : sessionStorage.removeItem(GUEST_KEY); } catch { /* modo privado */ } }
  function isGuestRemembered() { try { return sessionStorage.getItem(GUEST_KEY) === "1"; } catch { return false; } }

  // ---- Tab navigation ----
  const navItems = document.querySelectorAll(".pnav-item[data-tab]");
  const tabs = document.querySelectorAll(".tab[data-tab]");
  navItems.forEach((btn) => btn.addEventListener("click", () => selectTab(btn.dataset.tab)));
  function selectTab(name) {
    navItems.forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle("active", on);
      if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    tabs.forEach((t) => (t.hidden = t.dataset.tab !== name));
    if (name === "personagens") loadMyCharacters();
    if (name === "store") loadStore();
    if (name === "contas" && !accountsLoaded) loadAdminAccounts("");
    if (name === "chars-admin" && !charsAdminLoaded) loadAdminCharacters("");
    if (name === "loja" && !storeAdminLoaded) loadAdminStore();
    if (name === "pedidos" && !ordersLoaded) loadAdminOrders();
    if (name === "caixa" && !financeLoaded) loadFinanceSummary();
    if (name === "smtp" && !smtpLoaded) loadSmtpConfig();
    if ((name === "config" || name === "downloads") && !websiteSettingsLoaded) loadWebsiteSettings();
    if (name === "config" && !paymentLoaded) loadPaymentConfig();
  }

  // ---- Meus personagens (GET /api/me/characters) ----
  // Shape: [{ name, level, server|null, tamerClass|null, digimonName|null }], ja ordenado.
  function charGridMessage(text) {
    const grid = $("chars-grid");
    if (!grid) return;
    grid.textContent = "";
    const card = document.createElement("div");
    card.className = "char-card is-empty";
    const ic = document.createElement("span"); ic.className = "empty-ic"; ic.innerHTML = '<svg class="icon" aria-hidden="true" style="width:34px;height:34px"><use href="#ic-puzzle"/></svg>';
    const p = document.createElement("p"); p.textContent = text;
    card.append(ic, p);
    grid.append(card);
  }
  function renderMyCharacters(list) {
    const grid = $("chars-grid");
    if (!grid) return;
    closeCharDetail();
    if (!Array.isArray(list) || list.length === 0) {
      charGridMessage("Você ainda não tem personagens nesta conta."); return;
    }
    grid.textContent = "";
    list.forEach((c) => {
      const card = document.createElement("div");
      card.className = "char-card clickable";
      card.tabIndex = 0; card.setAttribute("role", "button");
      const h = document.createElement("h3");
      h.textContent = c && c.name ? c.name : "—";
      const meta = document.createElement("div");
      meta.className = "char-meta";
      meta.textContent = "Nível " + (c && c.level != null ? c.level : "—") + (c && c.server ? " · " + c.server : "");
      card.append(h, meta);
      const sub = [];
      if (c && c.tamerClass) sub.push(c.tamerClass);
      if (c && c.digimonName) sub.push(c.digimonName);
      if (sub.length) {
        const s = document.createElement("div");
        s.className = "char-meta";
        s.textContent = sub.join(" · ");
        card.append(s);
      }
      const more = document.createElement("span"); more.className = "card-more"; more.textContent = "Ver detalhes →";
      card.append(more);
      const open = () => openCharDetail(c);
      card.addEventListener("click", open);
      card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
      grid.append(card);
    });
  }

  // Detalhe do personagem: mostra tudo que o servidor já expõe; inventário e
  // detalhes do Digimon entram quando houver endpoint de detalhe (proposto).
  function closeCharDetail() {
    const d = $("char-detail"), g = $("chars-grid");
    if (d) { d.hidden = true; d.textContent = ""; }
    if (g) g.hidden = false;
  }
  function detailRow(label, value) {
    const div = document.createElement("div");
    const s = document.createElement("span"); s.textContent = label;
    const b = document.createElement("strong"); b.textContent = (value == null || value === "") ? "—" : value;
    div.append(s, b); return div;
  }
  function openCharDetail(c) {
    const d = $("char-detail"), g = $("chars-grid");
    if (!d) return;
    if (g) g.hidden = true;
    d.hidden = false; d.textContent = "";

    const back = document.createElement("button");
    back.type = "button"; back.className = "btn ghost-btn"; back.textContent = "← Voltar aos personagens";
    back.addEventListener("click", closeCharDetail);

    const head = document.createElement("div"); head.className = "detail-head";
    const av = document.createElement("span"); av.className = "detail-avatar";
    av.style.backgroundImage = "url('" + srcForKey(currentKey(currentAccountName)) + "')";
    const htext = document.createElement("div");
    const h = document.createElement("h3"); h.textContent = c && c.name ? c.name : "—";
    const sub = document.createElement("p"); sub.className = "muted"; sub.style.margin = "2px 0 0";
    sub.textContent = "Nível " + (c && c.level != null ? c.level : "—") + (c && c.server ? " · " + c.server : "") + (c && c.tamerClass ? " · " + c.tamerClass : "");
    htext.append(h, sub); head.append(av, htext);

    const info = document.createElement("div"); info.className = "info-grid";
    info.append(
      detailRow("Nível", c && c.level != null ? c.level : null),
      detailRow("Servidor", c && c.server),
      detailRow("Classe de Tamer", c && c.tamerClass),
      detailRow("Digimon parceiro", c && c.digimonName)
    );

    const inv = document.createElement("div"); inv.className = "panel-card";
    const ih = document.createElement("h3"); ih.textContent = "Inventário e Digimon";
    const ip = document.createElement("p"); ip.className = "muted"; ip.style.margin = "8px 0 0";
    ip.textContent = "O inventário e os detalhes do Digimon parceiro (estágio, atributo, nível) aparecem aqui assim que o servidor expuser esses dados do personagem.";
    inv.append(ih, ip);

    d.append(back, head, info, inv);
    d.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  // Resumo dos personagens no card da Visão geral (contagem + primeiro da lista).
  function updateCharDash(list) {
    const n = Array.isArray(list) ? list.length : 0;
    const c = $("dash-charcount"); if (c) c.textContent = String(n);
    const l = $("dash-charcount-label"); if (l) l.textContent = n === 1 ? "Meu personagem" : "Meus personagens";
    renderCharSummary(list);
  }
  function renderCharSummary(list) {
    const box = $("dash-char-summary"); if (!box) return;
    box.textContent = "";
    if (!Array.isArray(list) || list.length === 0) {
      const p = document.createElement("p"); p.className = "muted"; p.textContent = "Você ainda não tem personagens nesta conta.";
      const a = document.createElement("a"); a.className = "link-cta"; a.style.marginTop = "8px"; a.style.display = "inline-block";
      a.href = cfg.DOWNLOAD_URL || "/download"; a.textContent = "Baixar o jogo →";
      box.append(p, a); return;
    }
    const c = list[0];
    const row = document.createElement("div"); row.className = "char-row";
    const thumb = document.createElement("span"); thumb.className = "char-thumb";
    thumb.style.backgroundImage = "url('" + srcForKey(currentKey(currentAccountName)) + "')";
    const id = document.createElement("div"); id.className = "char-id";
    const nm = document.createElement("strong"); nm.textContent = c && c.name ? c.name : "—";
    const sub = document.createElement("span"); sub.textContent = "Personagem da conta";
    id.append(nm, sub);
    const lvl = document.createElement("div"); lvl.className = "char-stat";
    const ls = document.createElement("span"); ls.textContent = "Nível";
    const lb = document.createElement("strong"); lb.textContent = (c && c.level != null) ? c.level : "—";
    lvl.append(ls, lb);
    const prt = document.createElement("div"); prt.className = "char-stat";
    const ps = document.createElement("span"); ps.textContent = "Parceiro";
    const pb = document.createElement("strong"); pb.textContent = (c && c.digimonName) ? c.digimonName : "—";
    prt.append(ps, pb);
    const go = document.createElement("button"); go.type = "button"; go.className = "btn ghost-btn char-go"; go.textContent = "Ver personagem";
    go.addEventListener("click", () => { pendingCharDetail = c; selectTab("personagens"); });
    row.append(thumb, id, lvl, prt, go);
    box.append(row);
  }

  let charsLoading = false;
  let pendingCharDetail = null;
  async function loadMyCharacters() {
    if (charsLoading) return;
    charsLoading = true;
    charGridMessage("Carregando…");
    try {
      const r = await apiFetch("/api/me/characters");
      if (r.status === 401) { charGridMessage("Entre na sua conta para ver seus personagens."); return; }
      if (!r.ok) { charGridMessage("Não foi possível carregar os personagens agora."); return; }
      const list = await r.json();
      renderMyCharacters(list);
      updateCharDash(list);
      if (pendingCharDetail) {
        const pc = pendingCharDetail; pendingCharDetail = null;
        const match = Array.isArray(list) && pc && pc.name ? list.find((x) => x && x.name === pc.name) : null;
        openCharDetail(match || pc);
      }
    } catch {
      charGridMessage("Sem conexão com o servidor.");
    } finally {
      charsLoading = false;
    }
  }

  // ---- Admin: Contas e Personagens (GET /api/admin/accounts|characters) ----
  // Leitura ligada. É GET (sem X-DMB). O servidor exige sessão de admin (401
  // sem sessão / 403 logado não-admin) e mascara o e-mail + audita a leitura.
  // Ações de escrita (banir/resetar/nível) só entram depois que a auditoria
  // liberar os endpoints de escrita — por isso a coluna Ações segue vazia.
  let accountsLoaded = false, charsAdminLoaded = false, accountsLoading = false, charsAdminLoading = false;
  let ordersLoaded = false, ordersLoading = false, financeLoaded = false, financeLoading = false;
  let smtpLoaded = false;
  let paymentLoaded = false;
  function debounce(fn, ms) { let t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function fmtDate(d) { if (!d) return "—"; const x = new Date(d); return isNaN(x.getTime()) ? "—" : x.toLocaleDateString("pt-BR"); }
  function fmtNum(n) { return Number(n || 0).toLocaleString("pt-BR"); }
  function tableState(tbodyId, stateId, cols, text) {
    const tb = $(tbodyId); if (!tb) return;
    tb.textContent = "";
    const tr = document.createElement("tr"); tr.className = "table-state";
    const td = document.createElement("td"); td.colSpan = cols; td.id = stateId; td.textContent = text;
    tr.append(td); tb.append(tr);
  }
  function cell(tr, text, cls) {
    const td = document.createElement("td");
    if (cls) td.className = cls;
    td.textContent = (text == null || text === "") ? "—" : text;
    tr.append(td); return td;
  }

  // ---- Cloudflare Access gate (rotas /api/admin*) ----------------------
  // O Access protege /api/admin* no edge. Sem sessão do Access, uma chamada
  // cross-origin a /api/admin cai num 302 pro cloudflareaccess.com (sem CORS):
  // o fetch REJEITA com TypeError (não dá pra ler status). Nossos 401/403 vêm
  // como JSON (CORS ok) e são tratados normalmente — só o erro de REDE/opaco
  // numa rota de admin aciona este gate. Enquanto o Access não estiver ligado,
  // /api/admin responde 200/401/403 (nunca TypeError), então isto fica inerte.
  // Contrato (sessão principal): GET /api/admin/ping, atrás só do Access (sem
  // sessão de app), responde 200 + texto com os mesmos headers CORS do admin.
  // Poll: TypeError = ainda barrado; 200 = liberado → re-tenta sozinho.
  const ADMIN_PING = "/api/admin/ping";
  let accessPollTimer = null, accessPolling = false, accessPollRetry = null;
  function pingAccess() { return apiFetch(ADMIN_PING).then((r) => r.ok, () => false); }
  function stopAccessPoll() { accessPolling = false; if (accessPollTimer) { clearTimeout(accessPollTimer); accessPollTimer = null; } }
  function startAccessPoll(retryFn) {
    accessPollRetry = retryFn || accessPollRetry;
    if (accessPolling) return;
    accessPolling = true;
    let tries = 0;
    const tick = async () => {
      tries++;
      const ok = await pingAccess();
      if (ok) { stopAccessPoll(); const fn = accessPollRetry; accessPollRetry = null; if (fn) fn(); return; }
      if (tries >= 40) { stopAccessPoll(); return; } // ~2 min a 3s
      accessPollTimer = setTimeout(tick, 3000);
    };
    accessPollTimer = setTimeout(tick, 3000);
  }
  // Renderiza o convite de login do Access dentro da tabela da aba admin ativa.
  function accessGateState(tbodyId, stateId, cols, retryFn) {
    const tb = $(tbodyId); if (!tb) return;
    tb.textContent = "";
    const tr = document.createElement("tr"); tr.className = "table-state";
    const td = document.createElement("td"); td.colSpan = cols; td.id = stateId;
    const box = document.createElement("div"); box.className = "access-gate";
    const ic = document.createElement("div"); ic.className = "access-gate-ic"; ic.textContent = "🔒";
    const msg = document.createElement("p"); msg.className = "access-gate-msg";
    msg.textContent = "Esta área exige o acesso seguro de administrador. Entre para liberar — pode ser necessário 1x por dia. (Se você já entrou e continua aqui, a API pode estar fora do ar.)";
    const actions = document.createElement("div"); actions.className = "access-gate-actions";
    const enter = document.createElement("button"); enter.type = "button"; enter.className = "btn form-btn"; enter.textContent = "🔒 Entrar no acesso seguro";
    const retry = document.createElement("button"); retry.type = "button"; retry.className = "btn ghost-btn"; retry.textContent = "Já entrei, tentar de novo";
    enter.addEventListener("click", () => {
      try { window.open(api + ADMIN_PING, "_blank", "noopener"); } catch { /* popup bloqueado */ }
      enter.textContent = "Aguardando o login…"; enter.disabled = true;
      startAccessPoll(retryFn);
    });
    retry.addEventListener("click", () => { stopAccessPoll(); retryFn(); });
    actions.append(enter, retry);
    box.append(ic, msg, actions);
    td.append(box); tr.append(td); tb.append(tr);
  }

  async function loadAdminAccounts(q) {
    if (accountsLoading) return;
    accountsLoading = true; accountsLoaded = true;
    tableState("contas-tbody", "contas-state", 9, "Carregando…");
    try {
      const r = await apiFetch("/api/admin/accounts?q=" + encodeURIComponent((q || "").trim()));
      if (r.status === 401) { tableState("contas-tbody", "contas-state", 9, "Sua sessão expirou. Entre de novo."); return; }
      if (r.status === 403) { tableState("contas-tbody", "contas-state", 9, "Acesso restrito a administradores."); return; }
      if (!r.ok) { tableState("contas-tbody", "contas-state", 9, "Não foi possível carregar as contas agora."); return; }
      const list = await r.json().catch(() => []);
      if (!Array.isArray(list) || list.length === 0) { tableState("contas-tbody", "contas-state", 9, q ? "Nenhuma conta encontrada para a busca." : "Nenhuma conta."); return; }
      const tb = $("contas-tbody"); tb.textContent = "";
      list.forEach((a) => {
        const tr = document.createElement("tr");
        cell(tr, a.username);
        cell(tr, a.email, "muted-cell");
        cell(tr, ROLE_LABEL[a.role] || a.role || "Jogador");
        cell(tr, fmtNum(a.premium));
        cell(tr, fmtNum(a.silk));
        cell(tr, fmtDate(a.createdAt));
        cell(tr, fmtDate(a.lastConnection));
        const blocked = a.blockedUntil && new Date(a.blockedUntil) > new Date();
        const st = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = "badge " + (blocked ? "off" : "on");
        badge.textContent = blocked ? "Bloqueada" : "Ativa";
        st.append(badge); tr.append(st);
        accountActionsCell(tr, a, blocked);
        tb.append(tr);
      });
    } catch { accessGateState("contas-tbody", "contas-state", 9, () => loadAdminAccounts(q)); }
    finally { accountsLoading = false; }
  }

  async function loadAdminCharacters(q) {
    if (charsAdminLoading) return;
    charsAdminLoading = true; charsAdminLoaded = true;
    tableState("chars-tbody", "chars-state", 6, "Carregando…");
    try {
      const r = await apiFetch("/api/admin/characters?q=" + encodeURIComponent((q || "").trim()));
      if (r.status === 401) { tableState("chars-tbody", "chars-state", 6, "Sua sessão expirou. Entre de novo."); return; }
      if (r.status === 403) { tableState("chars-tbody", "chars-state", 6, "Acesso restrito a administradores."); return; }
      if (!r.ok) { tableState("chars-tbody", "chars-state", 6, "Não foi possível carregar os personagens agora."); return; }
      const list = await r.json().catch(() => []);
      if (!Array.isArray(list) || list.length === 0) { tableState("chars-tbody", "chars-state", 6, q ? "Nenhum personagem encontrado para a busca." : "Nenhum personagem."); return; }
      const tb = $("chars-tbody"); tb.textContent = "";
      list.forEach((c) => {
        const tr = document.createElement("tr");
        cell(tr, c.name);
        cell(tr, c.accountUsername);
        cell(tr, c.level);
        cell(tr, c.server);
        cell(tr, c.tamerClass);
        cell(tr, "—", "muted-cell col-actions");
        tb.append(tr);
      });
    } catch { accessGateState("chars-tbody", "chars-state", 6, () => loadAdminCharacters(q)); }
    finally { charsAdminLoading = false; }
  }

  // ---- Financeiro: Pedidos (admin, somente leitura) ---------------------
  // Contrato REAL (sessão principal, endpoint no ar): GET /api/admin/orders?q=
  // &status= (gate Access + admin 25) → [{ id (GUID), createdAt (ISO),
  // playerUsername|null, productName, priceCents (valor congelado no pedido),
  // method ("pix"|"card"|"wise"), provider (gateway real, null até pagar),
  // status (cru: created|paid|refunded|failed|expired|…), deliveredAt|null }].
  // q casa username OU produto; status filtra pelo status cru; TOP 100 recentes.
  // Busca e filtro são SERVER-SIDE (refaz a chamada). Só leitura por ora; ações
  // (reemitir, estornar) e liga/desliga de gateway ficam pra depois, com revisão.
  const ORDER_STATUS = {
    created: { t: "Criado", c: "warn" },
    paid: { t: "Pago", c: "on" },
    refunded: { t: "Estornado", c: "muted" },
    failed: { t: "Falhou", c: "off" },
    expired: { t: "Expirado", c: "muted" },
  };
  function statusBadge(status) {
    const s = ORDER_STATUS[status] || { t: status || "—", c: "muted" };
    const b = document.createElement("span");
    b.className = "badge " + s.c; b.textContent = s.t;
    return b;
  }
  async function loadAdminOrders(q, status) {
    if (ordersLoading) return;
    ordersLoading = true; ordersLoaded = true;
    const hasFilter = (q && q.trim()) || (status && status.trim());
    tableState("pedidos-tbody", "pedidos-state", 8, "Carregando…");
    try {
      const qs = "?q=" + encodeURIComponent((q || "").trim()) + "&status=" + encodeURIComponent((status || "").trim());
      const r = await apiFetch("/api/admin/orders" + qs);
      if (r.status === 401) { tableState("pedidos-tbody", "pedidos-state", 8, "Sua sessão expirou. Entre de novo."); return; }
      if (r.status === 403) { tableState("pedidos-tbody", "pedidos-state", 8, "Acesso restrito a administradores."); return; }
      if (r.status === 404) { tableState("pedidos-tbody", "pedidos-state", 8, "O módulo de pedidos ainda não foi ativado no servidor."); return; }
      if (!r.ok) { tableState("pedidos-tbody", "pedidos-state", 8, "Não foi possível carregar os pedidos agora."); return; }
      const list = await r.json().catch(() => []);
      const rows = Array.isArray(list) ? list : [];
      if (rows.length === 0) { tableState("pedidos-tbody", "pedidos-state", 8, hasFilter ? "Nenhum pedido para este filtro." : "Nenhum pedido ainda."); return; }
      renderOrders(rows);
    } catch { accessGateState("pedidos-tbody", "pedidos-state", 8, () => loadAdminOrders(q, status)); }
    finally { ordersLoading = false; }
  }
  function renderOrders(rows) {
    const tb = $("pedidos-tbody"); if (!tb) return;
    tb.textContent = "";
    rows.forEach((o) => {
      const tr = document.createElement("tr");
      cell(tr, (o.id != null && o.id !== "") ? "#" + String(o.id).slice(0, 8) : "—");
      cell(tr, o.playerUsername);
      cell(tr, o.productName);
      cell(tr, brlFromCents(o.priceCents));
      cell(tr, o.provider || o.method, "muted-cell");
      const stTd = document.createElement("td"); stTd.append(statusBadge(o.status)); tr.append(stTd);
      cell(tr, fmtDate(o.createdAt));
      const actTd = document.createElement("td"); actTd.className = "col-actions";
      if (o.status === "paid" && o.delivered === false) {
        const wrap = document.createElement("div"); wrap.className = "row-actions";
        const b = document.createElement("button");
        b.type = "button"; b.className = "mini-btn"; b.textContent = "Reentregar";
        b.title = "Creditar a recompensa do pacote neste pedido pago (seguro repetir — nunca credita 2x).";
        b.addEventListener("click", () => redeliverOrder(o, b));
        wrap.append(b); actTd.append(wrap);
      } else { actTd.classList.add("muted-cell"); actTd.textContent = "—"; }
      tr.append(actTd);
      tb.append(tr);
    });
  }
  function pedidosMsg(text, ok) { const m = $("pedidos-msg"); if (!m) return; m.textContent = text || ""; m.className = "msg " + (ok ? "ok" : "err"); }
  // Reentrega manual de pedido pago sem entregar (falha, ou recompensa adicionada
  // depois). Contrato (principal): POST /api/admin/orders/{id}/deliver (admin,
  // Access, X-DMB) → 200 {delivered:true}|{already:true}; 400 no_reward; 409
  // not_paid; 404 not_found. Idempotente — a fila nunca credita 2x.
  async function redeliverOrder(o, btn) {
    const sid = (o.id != null ? "#" + String(o.id).slice(0, 8) : "este pedido");
    if (!window.confirm("Reentregar " + sid + "? Credita a recompensa do pacote ao jogador (vale no próximo login). É seguro repetir — nunca credita duas vezes.")) return;
    pedidosMsg("");
    btn.disabled = true; const old = btn.textContent; btn.textContent = "Reentregando…";
    try {
      const r = await apiFetch("/api/admin/orders/" + encodeURIComponent(o.id) + "/deliver", { method: "POST" });
      if (r.status === 401) { pedidosMsg("Sua sessão expirou. Entre de novo.", false); return; }
      if (r.status === 403) { pedidosMsg("Acesso restrito a administradores.", false); return; }
      if (r.status === 404) { pedidosMsg("Pedido não encontrado (recarregue a lista).", false); return; }
      if (r.status === 409) { pedidosMsg("Esse pedido não está pago — só dá pra entregar pedido pago.", false); return; }
      if (r.status === 400) {
        const b = await r.json().catch(() => ({}));
        pedidosMsg(b.code === "no_reward" ? "Pacote sem recompensa configurada — credite manual pela ferramenta Saldo." : (b.error || "Não foi possível reentregar."), false);
        return;
      }
      if (!r.ok) { pedidosMsg("Não foi possível reentregar agora.", false); return; }
      const b = await r.json().catch(() => ({}));
      pedidosMsg(b.already ? "Esse pedido já estava entregue." : "Recompensa entregue. Vale no próximo login do jogador.", true);
      loadAdminOrders($("pedidos-search") ? $("pedidos-search").value : "", $("pedidos-status") ? $("pedidos-status").value : "");
    } catch {
      pedidosMsg("O acesso seguro caiu ou o servidor está offline. Entre de novo e tente.", false);
    } finally { btn.disabled = false; btn.textContent = old; }
  }

  // ---- Financeiro: Fluxo de caixa (admin, somente leitura) --------------
  // Contrato PROPOSTO: GET /api/admin/finance/summary?period=month →
  // { revenueCents, paidOrders, avgTicketCents, rows:[{ period, revenueCents,
  // paidOrders, avgTicketCents }] }. Só leitura; preenche os cartões + tabela.
  function fmtPeriod(p) { const m = /^(\d{4})-(\d{2})$/.exec(String(p || "")); return m ? m[2] + "/" + m[1] : (p || "—"); }
  function setKpi(id, text) { const el = $(id); if (el) { el.textContent = text; el.classList.remove("soon"); } }
  function setKpiSoon() { ["fin-revenue", "fin-orders", "fin-ticket"].forEach((id) => { const el = $(id); if (el) { el.textContent = "em breve"; el.classList.add("soon"); } }); }
  async function loadFinanceSummary() {
    if (financeLoading) return;
    financeLoading = true; financeLoaded = true;
    tableState("caixa-tbody", "caixa-state", 4, "Carregando…");
    try {
      const r = await apiFetch("/api/admin/finance/summary?period=month");
      if (r.status === 401) { tableState("caixa-tbody", "caixa-state", 4, "Sua sessão expirou. Entre de novo."); return; }
      if (r.status === 403) { tableState("caixa-tbody", "caixa-state", 4, "Acesso restrito a administradores."); return; }
      if (r.status === 404) { tableState("caixa-tbody", "caixa-state", 4, "O módulo financeiro ainda não foi ativado no servidor."); return; }
      if (!r.ok) { tableState("caixa-tbody", "caixa-state", 4, "Não foi possível carregar o fluxo de caixa agora."); return; }
      const s = await r.json().catch(() => ({}));
      setKpi("fin-revenue", brlFromCents(s.revenueCents));
      setKpi("fin-orders", s.paidOrders != null ? String(s.paidOrders) : "0");
      setKpi("fin-ticket", brlFromCents(s.avgTicketCents));
      const rows = Array.isArray(s.rows) ? s.rows : [];
      if (rows.length === 0) { tableState("caixa-tbody", "caixa-state", 4, "Sem movimentação ainda."); return; }
      const tb = $("caixa-tbody"); tb.textContent = "";
      rows.forEach((row) => {
        const tr = document.createElement("tr");
        cell(tr, fmtPeriod(row.period));
        cell(tr, brlFromCents(row.revenueCents));
        cell(tr, row.paidOrders != null ? String(row.paidOrders) : "0");
        cell(tr, brlFromCents(row.avgTicketCents));
        tb.append(tr);
      });
    } catch { setKpiSoon(); accessGateState("caixa-tbody", "caixa-state", 4, loadFinanceSummary); }
    finally { financeLoading = false; }
  }

  // ---- Website: Servidor SMTP (admin) -----------------------------------
  // Contrato PROPOSTO à principal: GET /api/admin/smtp (admin, Access) →
  // { host, port, security:"ssl"|"starttls"|"none", user, from, passwordSet }
  // — NUNCA retorna a senha. PUT /api/admin/smtp { host, port, security, user,
  // from, password? } — senha vazia/omitida = mantém a atual (write-only).
  // POST /api/admin/smtp/test envia um e-mail de teste. A senha é segredo:
  // só vai pro servidor (arquivo restrito) e nunca volta pro painel.
  function smtpStatus(text, ok) {
    const el = $("smtp-status"); if (!el) return;
    if (!text) { el.hidden = true; return; }
    el.hidden = false; el.textContent = text;
    el.className = "eval-banner" + (ok ? " ok" : "");
  }
  function smtpPayload() {
    const f = $("smtp-form");
    const p = {
      host: (f.elements.host.value || "").trim(),
      port: Number(f.elements.port.value) || null,
      security: f.elements.security.value || "ssl",
      user: (f.elements.user.value || "").trim(),
      from: (f.elements.from.value || "").trim(),
    };
    const pw = f.elements.password.value;
    if (pw) p.password = pw; // vazio = mantém a senha atual (write-only)
    return p;
  }
  async function loadSmtpConfig() {
    smtpLoaded = true;
    const f = $("smtp-form"); if (!f) return;
    try {
      const r = await apiFetch("/api/admin/smtp");
      if (!r.ok) { smtpStatus("", false); return; } // 401/403/404 → form em branco; salvar gateado
      const s = await r.json().catch(() => ({}));
      if (f.elements.host) f.elements.host.value = s.host || "";
      if (f.elements.port) f.elements.port.value = s.port != null ? s.port : "";
      if (f.elements.security) f.elements.security.value = s.security || "ssl";
      if (f.elements.user) f.elements.user.value = s.user || "";
      if (f.elements.from) f.elements.from.value = s.from || "";
      // a senha nunca vem do servidor: deixa em branco (write-only)
      const configured = s.host && s.port;
      smtpStatus(
        configured ? ("Configuração salva · " + (s.passwordSet ? "senha configurada" : "sem senha ainda")) : "Ainda não configurado — preencha e salve.",
        !!(configured && s.passwordSet)
      );
    } catch { smtpStatus("", false); } // gate do Access → sem status; o salvar mostra o convite
  }
  async function submitSmtp(e) {
    e.preventDefault();
    const f = $("smtp-form"), m = $("smtp-msg");
    m.textContent = "Salvando…"; m.className = "msg ok";
    try {
      const r = await apiFetch("/api/admin/smtp", { method: "PUT", body: JSON.stringify(smtpPayload()) });
      if (r.status === 401) { m.textContent = "Sua sessão expirou. Entre de novo para salvar."; m.className = "msg err"; return; }
      if (r.status === 403) { m.textContent = "Acesso restrito: entre no acesso seguro (admin) para salvar."; m.className = "msg err"; return; }
      if (r.status === 404 || r.status === 501) { m.textContent = "Salvar ainda indisponível (falta o endpoint /api/admin/smtp)."; m.className = "msg err"; return; }
      if (!r.ok) { const b = await r.json().catch(() => ({})); m.textContent = b.code === "invalid" ? "Dados inválidos — confira host, porta e e-mail." : (b.error || "Não foi possível salvar."); m.className = "msg err"; return; }
      f.elements.password.value = ""; // limpa a senha digitada do campo
      m.textContent = "Configuração salva."; m.className = "msg ok";
      loadSmtpConfig();
    } catch { m.textContent = "O acesso seguro caiu ou o servidor está offline. Entre de novo e tente."; m.className = "msg err"; }
  }

  // ---- Pagamento (Mercado Pago) — sandbox, write-only -------------------
  // Contrato (sessão principal): GET /api/admin/payment (admin, Access) →
  // {provider,publicKey,liveMode(false),accessTokenSet,webhookSecretSet,enabled}.
  // Token/secret NUNCA voltam (use *Set pros banners). PUT {accessToken?,
  // publicKey?,webhookSecret?} — token/secret vazios = mantém (write-only).
  // Sucesso 204. Travas: só sandbox; token fora de TEST- → 400 not_test_key;
  // liveMode:true → 400 live_blocked (o painel nunca manda). Produção é passo
  // manual separado, nunca por aqui.
  function paymentStatus(text, ok) {
    const el = $("payment-status"); if (!el) return;
    if (!text) { el.hidden = true; return; }
    el.hidden = false; el.textContent = text;
    el.className = "eval-banner" + (ok ? " ok" : "");
  }
  function paymentPayload() {
    const f = $("payment-form");
    const p = { publicKey: (f.elements.publicKey.value || "").trim() };
    const at = f.elements.accessToken.value;
    if (at) p.accessToken = at; // vazio = mantém (write-only)
    const ws = f.elements.webhookSecret.value;
    if (ws) p.webhookSecret = ws; // vazio = mantém (write-only)
    return p;
  }
  async function loadPaymentConfig() {
    paymentLoaded = true;
    const f = $("payment-form"); if (!f) return;
    try {
      const r = await apiFetch("/api/admin/payment");
      if (!r.ok) { paymentStatus("", false); return; } // 401/403/404 → form em branco; salvar gateado
      const s = await r.json().catch(() => ({}));
      if (f.elements.publicKey) f.elements.publicKey.value = s.publicKey || "";
      // token/secret nunca vêm do servidor: ficam em branco (write-only)
      paymentStatus(
        s.accessTokenSet
          ? ("Modo teste (sandbox) · token configurado" + (s.enabled ? " · loja ligada" : " · loja ainda não ligada"))
          : "Ainda não configurado — cole o Access Token de teste e salve.",
        !!(s.accessTokenSet && s.enabled)
      );
    } catch { paymentStatus("", false); } // gate do Access → sem status; o salvar mostra o convite
  }
  async function submitPayment(e) {
    e.preventDefault();
    const f = $("payment-form"), m = $("payment-msg");
    const at = (f.elements.accessToken.value || "").trim();
    if (at && !/^TEST-/.test(at)) { m.textContent = "Use a chave de TESTE do Mercado Pago (começa com TEST-)."; m.className = "msg err"; return; }
    m.textContent = "Salvando…"; m.className = "msg ok";
    try {
      const r = await apiFetch("/api/admin/payment", { method: "PUT", body: JSON.stringify(paymentPayload()) });
      if (r.status === 401) { m.textContent = "Sua sessão expirou. Entre de novo para salvar."; m.className = "msg err"; return; }
      if (r.status === 403) { m.textContent = "Acesso restrito: entre no acesso seguro (admin) para salvar."; m.className = "msg err"; return; }
      if (r.status === 404 || r.status === 501) { m.textContent = "Salvar indisponível (falta o endpoint /api/admin/payment)."; m.className = "msg err"; return; }
      if (!r.ok) {
        const b = await r.json().catch(() => ({}));
        const msg = b.code === "not_test_key" ? "Use a chave de TESTE do Mercado Pago (começa com TEST-)."
          : b.code === "live_blocked" ? "O painel só configura o modo teste (sandbox). Produção é um passo à parte."
          : b.code === "invalid" ? "Dados inválidos — confira as chaves."
          : (b.error || "Não foi possível salvar.");
        m.textContent = msg; m.className = "msg err"; return;
      }
      f.elements.accessToken.value = ""; f.elements.webhookSecret.value = ""; // limpa segredos digitados
      m.textContent = "Pagamento salvo."; m.className = "msg ok";
      loadPaymentConfig();
    } catch { m.textContent = "O acesso seguro caiu ou o servidor está offline. Entre de novo e tente."; m.className = "msg err"; }
  }

  // ---- Moderação de contas (admin) --------------------------------------
  // Contrato (sessão principal): POST /api/admin/accounts/{id}/{ação}, gate
  // Access + sessão + admin 25, X-DMB:1, credentials include. Sucesso = 204 sem
  // corpo; erros {error,code,requestId}. ban {reason,days(0=perm,1-3650)},
  // unban (vazio), reset-password {newPassword}, level {0|21|22|23|24}. Agir
  // sobre conta de nível >= o seu → 403 forbidden_target; por isso o botão só
  // aparece quando o alvo tem nível menor que o do admin logado (o servidor é
  // quem garante de verdade). Banir/resetar/nível revogam as sessões web.
  const PW_RE = /^[\x21-\x7E]{6,16}$/; // 6-16, sem espaço nem acento
  let modalAction = null, modalAccount = null;
  function amEl(id) { return document.getElementById(id); }

  function accountActionsCell(tr, a, blocked) {
    const td = document.createElement("td");
    const id = acctId(a), my = levelNum(currentAccount), target = levelNum(a);
    if (id == null || target >= my) {
      td.className = "muted-cell col-actions";
      td.textContent = "—";
      if (id != null) td.title = "Nível igual ou superior ao seu — protegido";
      tr.append(td); return;
    }
    td.className = "col-actions";
    const wrap = document.createElement("div"); wrap.className = "row-actions";
    const mk = (label, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "mini-btn" + (cls ? " " + cls : ""); b.textContent = label; b.addEventListener("click", fn); return b; };
    if (blocked) wrap.append(mk("Desbanir", "", () => openAdminModal("unban", a)));
    else wrap.append(mk("Banir", "danger", () => openAdminModal("ban", a)));
    wrap.append(mk("Senha", "", () => openAdminModal("password", a)));
    wrap.append(mk("Nível", "", () => openAdminModal("level", a)));
    wrap.append(mk("Saldo", "", () => openAdminModal("saldo", a)));
    td.append(wrap); tr.append(td);
  }

  function closeAdminModal() { const m = amEl("admin-modal"); if (m) m.hidden = true; modalAction = null; modalAccount = null; }
  function adminModalMsg(t, ok) { const m = amEl("admin-modal-msg"); if (!m) return; m.textContent = t || ""; m.className = "msg" + (t ? (ok ? " ok" : " err") : ""); }

  function openAdminModal(type, a) {
    modalAction = type; modalAccount = a;
    const body = amEl("admin-modal-body"); if (!body) return;
    body.textContent = ""; adminModalMsg("");
    const u = a.username || "conta";
    const confirm = amEl("admin-modal-confirm");
    confirm.disabled = false; confirm.className = "btn form-btn";
    const lab = (text) => { const l = document.createElement("label"); l.textContent = text; return l; };
    if (type === "ban") {
      amEl("admin-modal-title").textContent = "Banir " + u;
      const l1 = lab("Motivo (fica no registro) "); const i1 = document.createElement("input"); i1.name = "reason"; i1.type = "text"; i1.maxLength = 200; i1.required = true; i1.placeholder = "Ex.: uso de bug / conduta"; l1.append(i1);
      const l2 = lab("Duração em dias (0 = permanente) "); const i2 = document.createElement("input"); i2.name = "days"; i2.type = "number"; i2.min = 0; i2.max = 3650; i2.value = "0"; l2.append(i2);
      body.append(l1, l2);
      confirm.textContent = "Banir"; confirm.className = "btn form-btn danger";
    } else if (type === "unban") {
      amEl("admin-modal-title").textContent = "Desbanir " + u;
      const p = document.createElement("p"); p.className = "muted"; p.textContent = "Remover o bloqueio de " + u + "? A conta volta a poder entrar no jogo.";
      body.append(p); confirm.textContent = "Desbanir";
    } else if (type === "password") {
      amEl("admin-modal-title").textContent = "Resetar senha de " + u;
      const l1 = lab("Nova senha (6-16, sem espaço nem acento) "); const i1 = document.createElement("input"); i1.name = "newPassword"; i1.type = "text"; i1.autocomplete = "off"; i1.maxLength = 16; i1.required = true; i1.placeholder = "defina a nova senha"; l1.append(i1);
      const p = document.createElement("p"); p.className = "note small"; p.textContent = "Anote agora: o servidor não devolve a senha depois. As sessões web da conta são encerradas.";
      body.append(l1, p); confirm.textContent = "Redefinir";
    } else if (type === "level") {
      amEl("admin-modal-title").textContent = "Mudar nível de " + u;
      const l1 = lab("Novo nível "); const sel = document.createElement("select"); sel.name = "level";
      [["0", "Jogador"], ["21", "Moderador"], ["22", "GM 1"], ["23", "GM 2"], ["24", "GM 3"]].forEach(([v, t]) => { const o = document.createElement("option"); o.value = v; o.textContent = t + " (" + v + ")"; sel.append(o); });
      const cur = String(levelNum(a)); if (["0", "21", "22", "23", "24"].includes(cur)) sel.value = cur;
      l1.append(sel);
      const p = document.createElement("p"); p.className = "note small"; p.textContent = "Admin (25) é bloqueado por segurança. Para impedir de jogar, use Banir. Mudar o nível encerra as sessões web da conta.";
      body.append(l1, p); confirm.textContent = "Salvar nível";
    } else if (type === "saldo") {
      amEl("admin-modal-title").textContent = "Ajustar saldo de " + u;
      const cur = document.createElement("p"); cur.className = "muted";
      cur.textContent = "Saldo atual — Premium: " + fmtNum(a.premium) + " · Silk: " + fmtNum(a.silk);
      const l1 = lab("Moeda "); const selC = document.createElement("select"); selC.name = "currency";
      [["premium", "Premium (P)"], ["silk", "Silk (S)"]].forEach(([v, t]) => { const o = document.createElement("option"); o.value = v; o.textContent = t; selC.append(o); });
      l1.append(selC);
      const l2 = lab("Operação "); const selOp = document.createElement("select"); selOp.name = "op";
      [["add", "Adicionar"], ["remove", "Remover"]].forEach(([v, t]) => { const o = document.createElement("option"); o.value = v; o.textContent = t; selOp.append(o); });
      l2.append(selOp);
      const l3 = lab("Quantidade "); const i3 = document.createElement("input"); i3.name = "amount"; i3.type = "number"; i3.min = 1; i3.step = 1; i3.required = true; i3.placeholder = "ex.: 100"; l3.append(i3);
      const l4 = lab("Motivo (fica no registro) "); const i4 = document.createElement("input"); i4.name = "reason"; i4.type = "text"; i4.maxLength = 200; i4.required = true; i4.placeholder = "ex.: compensação / evento"; l4.append(i4);
      const p = document.createElement("p"); p.className = "note small"; p.textContent = "⚠️ Vale no próximo login do jogador. Se ele estiver online, o novo saldo só aparece quando relogar.";
      body.append(cur, l1, l2, l3, l4, p); confirm.textContent = "Aplicar";
    }
    amEl("admin-modal").hidden = false;
    const first = body.querySelector("input,select"); if (first) first.focus();
  }

  function banErrMsg(code) {
    return ({ invalid_reason: "Motivo inválido (1 a 200 caracteres).", invalid_days: "Dias inválido (0 a 3650).", weak_password: "Senha fraca: 6 a 16, sem espaço nem acento.", invalid_level: "Nível inválido.", invalid_currency: "Moeda inválida.", bad_request: "Dados inválidos (quantidade, motivo ou limite).", insufficient_balance: "Saldo insuficiente — não dá pra remover mais do que a conta tem." })[code] || "Dados inválidos.";
  }
  function reloadAccounts() { const s = amEl("contas-search"); loadAdminAccounts(s ? s.value : ""); }

  async function submitAdminModal() {
    const a = modalAccount; if (!a) return;
    const id = acctId(a), body = amEl("admin-modal-body");
    let path, payload;
    if (modalAction === "ban") {
      const reason = (body.querySelector("[name=reason]").value || "").trim();
      const days = parseInt(body.querySelector("[name=days]").value || "0", 10);
      if (reason.length < 1 || reason.length > 200) { adminModalMsg("Informe um motivo (1 a 200 caracteres).", false); return; }
      if (!Number.isInteger(days) || days < 0 || days > 3650) { adminModalMsg("Dias deve ser de 0 a 3650 (0 = permanente).", false); return; }
      path = "/api/admin/accounts/" + id + "/ban"; payload = { reason, days };
    } else if (modalAction === "unban") {
      path = "/api/admin/accounts/" + id + "/unban"; payload = null;
    } else if (modalAction === "password") {
      const pw = body.querySelector("[name=newPassword]").value || "";
      if (!PW_RE.test(pw)) { adminModalMsg("Senha inválida: 6 a 16 caracteres, sem espaço nem acento.", false); return; }
      path = "/api/admin/accounts/" + id + "/reset-password"; payload = { newPassword: pw };
    } else if (modalAction === "level") {
      const level = parseInt(body.querySelector("[name=level]").value, 10);
      path = "/api/admin/accounts/" + id + "/level"; payload = { level };
    } else if (modalAction === "saldo") {
      const currency = body.querySelector("[name=currency]").value;
      const op = body.querySelector("[name=op]").value;
      const amount = parseInt(body.querySelector("[name=amount]").value || "0", 10);
      const reason = (body.querySelector("[name=reason]").value || "").trim();
      if (!Number.isInteger(amount) || amount < 1) { adminModalMsg("Informe uma quantidade inteira maior que zero.", false); return; }
      if (reason.length < 1 || reason.length > 200) { adminModalMsg("Informe um motivo (1 a 200 caracteres).", false); return; }
      const delta = op === "remove" ? -amount : amount;
      path = "/api/admin/accounts/" + id + "/currency"; payload = { currency, delta, reason };
    } else return;
    const confirm = amEl("admin-modal-confirm"); confirm.disabled = true;
    adminModalMsg("Aplicando…", true);
    try {
      const r = await apiFetch(path, { method: "POST", body: payload ? JSON.stringify(payload) : undefined });
      if (r.status === 204 || r.ok) {
        if (modalAction === "password") {
          const pw = body.querySelector("[name=newPassword]").value || "";
          adminModalMsg("Senha redefinida. Anote: " + pw, true);
          confirm.textContent = "Fechar"; confirm.disabled = false; confirm.className = "btn form-btn";
          modalAction = "done"; reloadAccounts(); return;
        }
        closeAdminModal(); reloadAccounts(); return;
      }
      if (r.status === 403) adminModalMsg("Você não pode agir sobre essa conta (nível igual ou superior ao seu).", false);
      else if (r.status === 404) adminModalMsg("Conta não encontrada. Atualize a lista.", false);
      else if (r.status === 400) { const b = await r.json().catch(() => ({})); adminModalMsg(banErrMsg(b.code), false); }
      else if (r.status === 401) adminModalMsg("Sua sessão expirou. Entre de novo.", false);
      else adminModalMsg("Não foi possível concluir a ação.", false);
      confirm.disabled = false;
    } catch {
      adminModalMsg("O acesso seguro caiu ou o servidor está offline. Entre de novo e tente.", false);
      confirm.disabled = false;
    }
  }

  function wireAdminModal() {
    const form = amEl("admin-modal-form"); if (!form || form.dataset.wired) return;
    form.dataset.wired = "1";
    form.addEventListener("submit", (e) => { e.preventDefault(); if (modalAction === "done") { closeAdminModal(); return; } submitAdminModal(); });
    const close = amEl("admin-modal-close"), cancel = amEl("admin-modal-cancel"), overlay = amEl("admin-modal");
    if (close) close.addEventListener("click", closeAdminModal);
    if (cancel) cancel.addEventListener("click", closeAdminModal);
    if (overlay) overlay.addEventListener("click", (e) => { if (e.target === overlay) closeAdminModal(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && overlay && !overlay.hidden) closeAdminModal(); });
  }

  // ---- Loja (admin): CRUD dos pacotes da vitrine -------------------------
  // Contrato (sessão principal): /api/admin/store/items — GET lista TODOS
  // (inclusive ocultos, por sortOrder,id), POST cria (201), PUT edita,
  // PATCH {active?,sortOrder?} parcial, DELETE (409 {code:"has_orders"} se já
  // tiver pedido → o front cai em ocultar). Mesma entidade da vitrine pública
  // /api/store/packages (lá só active). Escrita exige nível admin 25 + header
  // CSRF X-DMB:1 (apiFetch já põe em métodos != GET). Sem sessão do Access →
  // TypeError → mesmo gate das outras abas. Nenhum segredo mora aqui.
  // Shape: {id,name,description,bonus,tag,priceCents,maxPerOrder,active,sortOrder}
  const STORE_ADMIN_URL = "/api/admin/store/items";
  let storeAdminLoaded = false, storeAdminItems = [];

  function brlFromCents(c) { return "R$ " + (Number(c || 0) / 100).toFixed(2).replace(".", ","); }
  function centsFromBRL(v) {
    const n = Math.round(parseFloat(String(v == null ? "" : v).replace(",", ".")) * 100);
    return Number.isFinite(n) ? n : NaN;
  }
  function lojaActionMsg(text, ok) {
    const m = $("loja-action-msg"); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ""; return; }
    m.hidden = false; m.textContent = text; m.className = "msg " + (ok ? "ok" : "err");
  }

  async function loadAdminStore() {
    storeAdminLoaded = true;
    lojaActionMsg("");
    tableState("loja-tbody", "loja-state", 8, "Carregando…");
    try {
      const r = await apiFetch(STORE_ADMIN_URL);
      if (r.status === 401) { tableState("loja-tbody", "loja-state", 8, "Sua sessão expirou. Entre de novo."); return; }
      if (r.status === 403) { tableState("loja-tbody", "loja-state", 8, "Acesso restrito a administradores."); return; }
      if (r.status === 404) { tableState("loja-tbody", "loja-state", 8, "Os endpoints de loja ainda não foram liberados no servidor."); return; }
      if (!r.ok) { tableState("loja-tbody", "loja-state", 8, "Não foi possível carregar os pacotes agora."); return; }
      const list = await r.json().catch(() => []);
      storeAdminItems = Array.isArray(list) ? list : [];
      renderAdminStore();
    } catch { accessGateState("loja-tbody", "loja-state", 8, loadAdminStore); }
  }

  function renderAdminStore() {
    const tb = $("loja-tbody"); if (!tb) return;
    const q = (($("loja-search") || {}).value || "").trim().toLowerCase();
    const filter = (($("loja-filter") || {}).value) || "all";
    let list = storeAdminItems.slice().sort((a, b) => ((a.sortOrder || 0) - (b.sortOrder || 0)) || ((a.id || 0) - (b.id || 0)));
    if (q) list = list.filter((p) => (p.name || "").toLowerCase().includes(q));
    if (filter === "active") list = list.filter((p) => p.active !== false);
    if (filter === "hidden") list = list.filter((p) => p.active === false);
    if (!list.length) {
      tableState("loja-tbody", "loja-state", 8, storeAdminItems.length ? "Nenhum pacote para esse filtro/busca." : "Nenhum pacote cadastrado. Clique em “+ Adicionar pacote”.");
      return;
    }
    tb.textContent = "";
    list.forEach((p) => {
      const tr = document.createElement("tr");
      const tdN = document.createElement("td");
      const strong = document.createElement("strong"); strong.textContent = p.name || "—"; tdN.append(strong);
      if (p.description) { const d = document.createElement("div"); d.className = "muted-cell"; d.style.whiteSpace = "normal"; d.style.fontSize = ".82rem"; d.textContent = p.description; tdN.append(d); }
      tr.append(tdN);
      cell(tr, p.bonus || "—");
      cell(tr, p.tag || "—");
      cell(tr, brlFromCents(p.priceCents));
      cell(tr, p.maxPerOrder != null ? p.maxPerOrder : "—");
      cell(tr, p.sortOrder != null ? p.sortOrder : "—");
      const tdV = document.createElement("td");
      const badge = document.createElement("span");
      const visible = p.active !== false;
      badge.className = "badge " + (visible ? "on" : "off"); badge.textContent = visible ? "Visível" : "Oculto";
      tdV.append(badge); tr.append(tdV);
      const tdA = document.createElement("td"); tdA.className = "col-actions";
      const wrap = document.createElement("div"); wrap.className = "row-actions";
      const edit = document.createElement("button"); edit.type = "button"; edit.className = "mini-btn"; edit.textContent = "Editar"; edit.addEventListener("click", () => openLojaForm(p));
      const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "mini-btn"; toggle.textContent = visible ? "Ocultar" : "Mostrar"; toggle.addEventListener("click", () => toggleStoreActive(p));
      const del = document.createElement("button"); del.type = "button"; del.className = "mini-btn danger"; del.textContent = "Excluir"; del.addEventListener("click", () => deleteStoreItem(p));
      wrap.append(edit, toggle, del); tdA.append(wrap); tr.append(tdA);
      tb.append(tr);
    });
  }

  function openLojaForm(item) {
    const lojaForm = $("loja-form"); if (!lojaForm) return;
    lojaForm.reset();
    const f = lojaForm.elements;
    f.id.value = item && item.id != null ? item.id : "";
    if (item) {
      f.name.value = item.name || "";
      f.priceBRL.value = item.priceCents != null ? (item.priceCents / 100).toFixed(2) : "";
      f.bonus.value = item.bonus || "";
      f.tag.value = item.tag || "";
      f.maxPerOrder.value = item.maxPerOrder != null ? item.maxPerOrder : 10;
      f.sortOrder.value = item.sortOrder != null ? item.sortOrder : 0;
      f.active.checked = item.active !== false;
      f.description.value = item.description || "";
      if (f.rewardCurrency) f.rewardCurrency.value = item.rewardCurrency || "";
      if (f.rewardAmount) f.rewardAmount.value = item.rewardAmount != null ? item.rewardAmount : "";
      if (f.vipDays) f.vipDays.value = item.vipDays != null ? item.vipDays : 0;
    }
    setLojaMsg("", true);
    lojaForm.hidden = false;
    f.name.focus();
    lojaForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function setLojaMsg(t, ok) { const m = $("loja-msg"); if (!m) return; m.textContent = t || ""; m.className = "msg " + (ok ? "ok" : "err"); }

  async function submitLojaForm(e) {
    e.preventDefault();
    const lojaForm = $("loja-form"); const f = lojaForm.elements;
    const name = (f.name.value || "").trim();
    if (!name) return setLojaMsg("Dê um nome ao pacote.");
    const priceCents = centsFromBRL(f.priceBRL.value);
    if (!Number.isFinite(priceCents) || priceCents <= 0) return setLojaMsg("Preço inválido. Use algo como 25,00.");
    const maxPerOrder = parseInt(f.maxPerOrder.value, 10);
    const sortOrder = parseInt(f.sortOrder.value, 10);
    // Recompensa (entrega automática). Moeda vazia = sem recompensa (entrega manual).
    const rewardCurrency = (f.rewardCurrency && f.rewardCurrency.value) || "";
    const rewardAmountRaw = f.rewardAmount ? (f.rewardAmount.value || "").trim() : "";
    const rewardAmount = rewardAmountRaw === "" ? null : parseInt(rewardAmountRaw, 10);
    const vipDaysRaw = f.vipDays ? (f.vipDays.value || "").trim() : "";
    const vipDays = vipDaysRaw === "" ? 0 : parseInt(vipDaysRaw, 10);
    if (rewardCurrency && (!Number.isFinite(rewardAmount) || rewardAmount <= 0))
      return setLojaMsg("Defina uma quantidade maior que zero para a recompensa, ou escolha moeda “Nenhuma”.");
    if (!Number.isFinite(vipDays) || vipDays < 0 || vipDays > 3650)
      return setLojaMsg("Dias de VIP: use um número de 0 a 3650.");
    const payload = {
      name,
      description: (f.description.value || "").trim() || null,
      bonus: (f.bonus.value || "").trim() || null,
      tag: (f.tag.value || "").trim() || null,
      priceCents,
      maxPerOrder: Number.isFinite(maxPerOrder) ? maxPerOrder : 10,
      active: !!f.active.checked,
      sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
      rewardCurrency: rewardCurrency || null,
      rewardAmount: rewardCurrency ? rewardAmount : null,
      vipDays: vipDays
    };
    const id = f.id.value;
    const submitBtn = lojaForm.querySelector("[type=submit]");
    submitBtn.disabled = true; setLojaMsg("Salvando…", true);
    try {
      const r = await apiFetch(STORE_ADMIN_URL + (id ? "/" + encodeURIComponent(id) : ""), {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(payload)
      });
      if (r.status === 401) { setLojaMsg("Sua sessão expirou. Entre de novo."); return; }
      if (r.status === 403) { setLojaMsg("Só administradores podem salvar."); return; }
      if (!r.ok) { const b = await r.json().catch(() => ({})); setLojaMsg(b.code === "invalid_item" ? "Dados inválidos — confira preço e a recompensa (moeda, quantidade, dias de VIP)." : (b.error || "Não foi possível salvar o pacote.")); return; }
      lojaForm.hidden = true; setLojaMsg("", true);
      lojaActionMsg(id ? "Pacote atualizado." : "Pacote criado.", true);
      await loadAdminStore();
    } catch {
      accessGateState("loja-tbody", "loja-state", 8, loadAdminStore);
      setLojaMsg("O acesso seguro caiu. Entre de novo pelo botão na tabela.");
    } finally { submitBtn.disabled = false; }
  }

  async function toggleStoreActive(p) {
    lojaActionMsg("");
    try {
      const r = await apiFetch(STORE_ADMIN_URL + "/" + encodeURIComponent(p.id), { method: "PATCH", body: JSON.stringify({ active: !(p.active !== false) }) });
      if (r.status === 403) { lojaActionMsg("Só administradores podem alterar.", false); return; }
      if (!r.ok) { lojaActionMsg("Não foi possível alterar a visibilidade.", false); return; }
      await loadAdminStore();
    } catch { accessGateState("loja-tbody", "loja-state", 8, loadAdminStore); }
  }

  async function deleteStoreItem(p) {
    if (!window.confirm("Excluir o pacote “" + (p.name || "") + "”? Ele sai da loja. Se já tiver pedidos, dá pra ocultar em vez de excluir.")) return;
    lojaActionMsg("");
    try {
      const r = await apiFetch(STORE_ADMIN_URL + "/" + encodeURIComponent(p.id), { method: "DELETE" });
      if (r.status === 409) {
        const b = await r.json().catch(() => ({}));
        if (b.code === "has_orders") {
          if (window.confirm("“" + (p.name || "") + "” já tem pedidos e não pode ser excluído (preserva o histórico). Ocultar da loja em vez disso?")) {
            const rp = await apiFetch(STORE_ADMIN_URL + "/" + encodeURIComponent(p.id), { method: "PATCH", body: JSON.stringify({ active: false }) });
            if (rp.ok) { lojaActionMsg("Pacote ocultado (tem pedidos, histórico preservado).", true); await loadAdminStore(); }
            else { lojaActionMsg("Não foi possível ocultar.", false); }
          }
          return;
        }
      }
      if (r.status === 403) { lojaActionMsg("Só administradores podem excluir.", false); return; }
      if (!r.ok) { lojaActionMsg("Não foi possível excluir.", false); return; }
      lojaActionMsg("Pacote excluído.", true);
      await loadAdminStore();
    } catch { accessGateState("loja-tbody", "loja-state", 8, loadAdminStore); }
  }

  function wireLojaAdmin() {
    const lojaForm = $("loja-form"), lojaAdd = $("loja-add"), lojaCancel = $("loja-cancel");
    if (lojaAdd) lojaAdd.addEventListener("click", () => openLojaForm(null));
    if (lojaCancel) lojaCancel.addEventListener("click", () => { if (lojaForm) lojaForm.hidden = true; });
    if (lojaForm) lojaForm.addEventListener("submit", submitLojaForm);
    const s = $("loja-search"); if (s) s.addEventListener("input", debounce(renderAdminStore, 200));
    const flt = $("loja-filter"); if (flt) flt.addEventListener("change", renderAdminStore);
    const rl = $("loja-reload"); if (rl) rl.addEventListener("click", loadAdminStore);
  }

  // ---- Loja do jogador --------------------------------------------------
  // Esqueleto pronto pra ligar. Tenta o catálogo real (GET /api/store/packages);
  // se o endpoint ainda não existe, mostra EXEMPLOS rotulados como
  // pré-visualização, só pra demonstrar o fluxo de checkout. Todo pagamento
  // real depende dos endpoints do backend + sandbox do Mercado Pago + auditoria.
  // Nenhuma chave/segredo mora aqui; cartão é tokenizado pelo SDK do MP no
  // navegador e nunca passa pelo nosso servidor.
  const STORE_PREVIEW = [
    { id: "ex-1", name: "1.000 Cash", bonus: 0, priceBRL: 10 },
    { id: "ex-2", name: "2.500 Cash", bonus: 125, priceBRL: 25, tag: "Popular" },
    { id: "ex-3", name: "5.500 Cash", bonus: 550, priceBRL: 50 },
    { id: "ex-4", name: "12.000 Cash", bonus: 2400, priceBRL: 100, tag: "Melhor valor" }
  ];
  let storeReady = false, storeLoading = false, storePreview = false, selectedPkg = null, cardInited = false;
  const BRL = (n) => "R$ " + Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pkgPrice = (p) => {
    if (!p) return 0;
    if (p.priceCents != null) return Number(p.priceCents) / 100; // contrato real do backend
    if (p.priceBRL != null) return Number(p.priceBRL);            // preview
    if (p.price != null) return Number(p.price);
    return 0;
  };
  const pkgName = (p) => (p && p.name) ? p.name : (p && p.cash ? p.cash + " Cash" : "Pacote");
  // bonus do contrato real vem como STRING ("+10%") ou null; o preview usa número.
  function pkgBonusText(p) {
    if (!p || p.bonus == null || p.bonus === "") return "";
    if (typeof p.bonus === "number") return p.bonus > 0 ? "+" + p.bonus + " de bônus" : "";
    const s = String(p.bonus).trim();
    return s ? (/^[+-]?\d/.test(s) ? "Bônus " + s : s) : "";
  }

  function storeBanner(text) {
    const b = $("store-banner"); if (!b) return;
    if (!text) { b.hidden = true; return; }
    b.textContent = text; b.hidden = false;
  }
  function storeGridMessage(text) {
    const grid = $("store-grid"); if (!grid) return;
    grid.textContent = "";
    const d = document.createElement("div"); d.className = "store-loading"; d.textContent = text;
    grid.append(d);
  }
  function renderStore(list) {
    const grid = $("store-grid"); if (!grid) return;
    // Contrato real: filtra inativos e ordena por sortOrder (preview não tem esses campos → passa direto).
    let items = Array.isArray(list) ? list.slice() : [];
    items = items.filter((p) => p && p.active !== false);
    items.sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0));
    if (items.length === 0) { storeGridMessage("A loja ainda não tem itens disponíveis."); return; }
    grid.textContent = "";
    items.forEach((p) => {
      const card = document.createElement("div"); card.className = "store-pkg";
      if (p.tag) {
        card.classList.add("featured");
        const t = document.createElement("span"); t.className = "pkg-tag"; t.textContent = p.tag; card.append(t);
      }
      const ic = document.createElement("div"); ic.className = "pkg-ic"; ic.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#ic-coin"/></svg>'; card.append(ic);
      const h = document.createElement("h3"); h.textContent = pkgName(p); card.append(h);
      if (p.description) { const d = document.createElement("div"); d.className = "pkg-desc"; d.textContent = p.description; card.append(d); }
      const bt = pkgBonusText(p); if (bt) { const b = document.createElement("div"); b.className = "pkg-bonus"; b.textContent = bt; card.append(b); }
      const price = document.createElement("div"); price.className = "pkg-price"; price.textContent = BRL(pkgPrice(p)); card.append(price);
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "btn form-btn"; btn.textContent = "Comprar";
      btn.addEventListener("click", () => openCheckout(p));
      card.append(btn);
      grid.append(card);
    });
  }
  async function loadStore() {
    if (storeLoading) return;
    if (storeReady && !storePreview) return; // catálogo real já carregado
    storeLoading = true;
    try {
      const r = await apiFetch("/api/store/packages");
      if (r.ok) {
        const data = await r.json();
        const list = Array.isArray(data) ? data : (data && data.packages) || [];
        storeReady = true; storePreview = false; storeBanner("");
        renderStore(list);
        return;
      }
    } catch { /* cai na pré-visualização */ }
    finally { storeLoading = false; }
    // Sem endpoint ainda: pré-visualização com exemplos (rotulada).
    storeReady = true; storePreview = true;
    storeBanner("Pré-visualização: a loja entra em operação quando o pagamento for ativado (em sandbox primeiro). Os pacotes e preços abaixo são apenas exemplos.");
    renderStore(STORE_PREVIEW);
  }

  function openCheckout(pkg) {
    selectedPkg = pkg;
    const co = $("store-checkout"); if (!co) return;
    const sum = $("checkout-summary");
    if (sum) {
      sum.textContent = "";
      const name = document.createElement("strong"); name.textContent = pkgName(pkg);
      const price = document.createElement("span"); price.className = "co-price"; price.textContent = BRL(pkgPrice(pkg));
      sum.append(name, price);
    }
    ["pix-result", "wise-result"].forEach((id) => { const e = $(id); if (e) e.hidden = true; });
    ["pix-msg", "wise-msg", "card-msg"].forEach((id) => { const e = $(id); if (e) { e.textContent = ""; e.className = "msg"; } });
    co.hidden = false;
    selectMethod("pix");
    co.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function selectMethod(method) {
    document.querySelectorAll(".pay-method").forEach((b) => b.classList.toggle("active", b.dataset.method === method));
    document.querySelectorAll(".pay-panel").forEach((p) => (p.hidden = p.dataset.method !== method));
    if (method === "card") initCardForm();
  }

  function idemKey() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch { /* fallback abaixo */ }
    return "idem-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }
  function sampleTag() {
    let s = "DMB-"; const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  }
  async function copyField(inputId, msgId) {
    const el = $(inputId), m = $(msgId);
    if (!el || !el.value) return;
    try { await navigator.clipboard.writeText(el.value); if (m) { m.textContent = "Copiado!"; m.className = "msg ok"; } }
    catch {
      el.focus(); el.select();
      try { document.execCommand("copy"); if (m) { m.textContent = "Copiado!"; m.className = "msg ok"; } }
      catch { if (m) { m.textContent = "Selecione o código e copie manualmente."; m.className = "msg err"; } }
    }
  }
  function cardPlaceholder(text) {
    const mount = $("card-mount"); if (!mount) return;
    mount.textContent = "";
    const d = document.createElement("div"); d.className = "card-placeholder";
    const ic = document.createElement("span"); ic.className = "empty-ic"; ic.textContent = "💳";
    const p = document.createElement("p"); p.textContent = text;
    d.append(ic, p); mount.append(d);
  }

  async function generatePix() {
    const m = $("pix-msg"), res = $("pix-result");
    if (!selectedPkg) return;
    m.textContent = "Gerando código Pix…"; m.className = "msg ok";
    try {
      const r = await apiFetch("/api/store/orders", {
        headers: { "X-Idempotency-Key": idemKey() },
        method: "POST",
        body: JSON.stringify({ packageId: selectedPkg.id, method: "pix" })
      });
      if (r.status === 404 || r.status === 405 || r.status === 501) { m.textContent = "Pagamento por Pix ainda não está ativo — entra no sandbox do Mercado Pago em breve."; m.className = "msg err"; return; }
      if (r.status === 401) { m.textContent = "Entre na sua conta para comprar."; m.className = "msg err"; return; }
      if (!r.ok) { m.textContent = "Não foi possível gerar o Pix agora. Tente de novo."; m.className = "msg err"; return; }
      const o = await r.json().catch(() => ({}));
      const qr = o.qrCodeBase64 || o.qr_code_base64;
      const code = o.qrCode || o.qr_code || o.copiaECola || o.pixCopiaECola;
      const qrBox = $("pix-qr"); qrBox.textContent = "";
      if (qr) { const img = document.createElement("img"); img.alt = "QR Code Pix"; img.src = "data:image/png;base64," + qr; qrBox.append(img); }
      if (code) $("pix-code").value = code;
      res.hidden = false; m.textContent = "";
    } catch { m.textContent = "Sem conexão com o servidor."; m.className = "msg err"; }
  }

  function renderWiseInfo(info) {
    const box = $("wise-info"); if (!box) return;
    box.textContent = "";
    const rows = info ? [["Favorecido", info.recipient || info.name], ["Conta / e-mail", info.account || info.email], ["Valor a transferir", info.amount]] : [];
    const has = rows.some(([, v]) => v);
    if (has) {
      rows.forEach(([k, v]) => { if (!v) return; const d = document.createElement("div"); const s = document.createElement("span"); s.textContent = k; const st = document.createElement("strong"); st.textContent = v; d.append(s, st); box.append(d); });
    } else {
      const p = document.createElement("p"); p.className = "note small";
      p.textContent = "Os dados de recebimento da Wise (para quem transferir) aparecem aqui quando a loja for ativada — eles ficam no servidor, não no site.";
      box.append(p);
    }
  }
  async function generateWise() {
    const m = $("wise-msg"), res = $("wise-result");
    if (!selectedPkg) return;
    m.textContent = "Gerando pedido…"; m.className = "msg ok";
    try {
      const r = await apiFetch("/api/store/orders", {
        headers: { "X-Idempotency-Key": idemKey() },
        method: "POST",
        body: JSON.stringify({ packageId: selectedPkg.id, method: "wise" })
      });
      if (r.status === 404 || r.status === 405 || r.status === 501) {
        if (storePreview) {
          $("wise-tag").value = sampleTag();
          renderWiseInfo(null);
          res.hidden = false;
          m.textContent = "Exemplo (pré-visualização): o código real é gerado pelo servidor quando a loja for ativada."; m.className = "msg";
          return;
        }
        m.textContent = "Pagamento por Wise ainda não está ativo."; m.className = "msg err"; return;
      }
      if (r.status === 401) { m.textContent = "Entre na sua conta para comprar."; m.className = "msg err"; return; }
      if (!r.ok) { m.textContent = "Não foi possível gerar o pedido agora."; m.className = "msg err"; return; }
      const o = await r.json().catch(() => ({}));
      $("wise-tag").value = o.reference || o.tag || o.wiseTag || "—";
      renderWiseInfo(o.wise || o.wiseInfo || null);
      res.hidden = false; m.textContent = "";
    } catch { m.textContent = "Sem conexão com o servidor."; m.className = "msg err"; }
  }

  // Cartão: só monta o formulário seguro do Mercado Pago quando o servidor
  // informar a public key (não é segredo). Enquanto não houver, placeholder
  // honesto. O PAN/CVV nunca chega ao nosso backend — vira card_token no browser.
  async function initCardForm() {
    if (cardInited) return;
    cardInited = true;
    cardPlaceholder("Carregando…");
    try {
      const r = await apiFetch("/api/store/config");
      if (!r.ok) throw new Error();
      const sc = await r.json().catch(() => ({}));
      const pk = sc.mpPublicKey || sc.publicKey;
      if (!pk) throw new Error();
      // TODO(contrato): carregar o SDK MercadoPago.js v2 e montar o CardForm
      // com esta public key, gerando card_token no navegador. Liga quando o
      // gateway de cartão (sandbox) estiver configurado no servidor.
      cardPlaceholder("Gateway de cartão configurado — o formulário seguro do Mercado Pago será montado aqui.");
    } catch {
      cardInited = false; // permite tentar de novo quando o endpoint existir
      cardPlaceholder("O formulário de cartão seguro do Mercado Pago aparece aqui quando o gateway de cartão for configurado (as chaves ficam no servidor). O número do cartão é tokenizado no seu navegador — nunca passa pelos nossos servidores.");
    }
  }

  function initStore() {
    document.querySelectorAll(".pay-method").forEach((b) => b.addEventListener("click", () => selectMethod(b.dataset.method)));
    const close = $("checkout-close");
    if (close) close.addEventListener("click", () => { const co = $("store-checkout"); if (co) co.hidden = true; const g = $("store-grid"); if (g) g.scrollIntoView({ behavior: "smooth", block: "start" }); });
    const pixBtn = $("pix-generate"); if (pixBtn) pixBtn.addEventListener("click", generatePix);
    const pixCopy = $("pix-copy"); if (pixCopy) pixCopy.addEventListener("click", () => copyField("pix-code", "pix-msg"));
    const wiseBtn = $("wise-generate"); if (wiseBtn) wiseBtn.addEventListener("click", generateWise);
    const wiseCopy = $("wise-copy"); if (wiseCopy) wiseCopy.addEventListener("click", () => copyField("wise-tag", "wise-msg"));
  }

  // ---- Status do servidor no card de resumo (public /api/status) ----
  function setServerStatus(state) {
    const v = $("dash-status"), d = $("dash-status-dot");
    if (!v) return;
    const map = { online: ["Online", "ok"], offline: ["Offline", "bad"], down: ["Inacessível", "bad"], checking: ["Verificando…", ""] };
    const [txt, cls] = map[state] || map.checking;
    v.textContent = txt;
    v.className = cls === "ok" ? "ok-text" : cls === "bad" ? "bad-text" : "";
    if (d) d.className = "sum-dot " + (cls === "ok" ? "on" : cls === "bad" ? "off" : "");
  }
  async function refreshDashboard() {
    try {
      const r = await fetch(api + "/api/status", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const s = await r.json();
      setServerStatus(s.online ? "online" : "offline");
    } catch {
      setServerStatus("down");
    }
  }

  // ---- Account / admin detection ----
  // A API devolve role (player/moderator/gm/admin) e isStaff. Só servem para
  // mostrar ou esconder abas: quem decide o acesso é sempre o servidor.
  const ROLE_LABEL = { player: "Jogador", moderator: "Moderador", gm: "Game Master", admin: "Administrador" };
  function isStaff(acc) { return !!acc && acc.isStaff === true; }
  function roleLabelOf(acc) { return (acc && ROLE_LABEL[acc.role]) || "Jogador"; }
  // Nível numérico da conta, para a regra de segurança "não agir sobre nível >=
  // o seu". Usa accessLevel numérico quando o servidor manda; senão mapeia pelo
  // role (grosseiro, mas o servidor é quem decide de verdade com 403).
  const ROLE_LEVEL = { player: 0, moderator: 21, gm: 24, admin: 25 };
  function levelNum(a) {
    if (!a) return 0;
    // accessLevelNum (numérico) entra no GET num deploy futuro — usa quando vier.
    if (typeof a.accessLevelNum === "number" && Number.isFinite(a.accessLevelNum)) return a.accessLevelNum;
    // Hoje accessLevel vem como texto (enum "Administrator" etc.) → cai no role-map.
    const raw = a.accessLevel;
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    if (typeof raw === "string" && raw.trim() !== "" && Number.isFinite(Number(raw))) return Number(raw);
    return ROLE_LEVEL[a.role] != null ? ROLE_LEVEL[a.role] : 0;
  }
  function acctId(a) { return a && a.id; }

  function greetingFor(name) {
    const h = new Date().getHours();
    const part = h < 5 ? "Boa madrugada" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
    return part + (name ? ", " + name : "") + "!";
  }

  // Avatar temático: o jogador escolhe um Digimon; a escolha fica salva no
  // navegador (localStorage) por usuário. Sem escolha, usa um padrão
  // determinístico pelo nome (visitante = Garurumon).
  const DIGIMON = [
    { key: "agumon", name: "Agumon", src: "/assets/digimon-agumon.png" },
    { key: "gabumon", name: "Gabumon", src: "/assets/digimon-gabumon.png" },
    { key: "patamon", name: "Patamon", src: "/assets/digimon-patamon.png" },
    { key: "biyomon", name: "Biyomon", src: "/assets/digimon-biyomon.png" },
    { key: "garurumon", name: "Garurumon", src: "/assets/digimon-garurumon.png" },
    { key: "wargreymon", name: "WarGreymon", src: "/assets/digimon-wargreymon.png" }
  ];
  function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch { /* modo privado */ } }
  function avatarStoreKey(name) { return "dmb_avatar:" + (name || "Visitante"); }
  function defaultKey(name) {
    if (!name || name === "Visitante") return "garurumon";
    let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return DIGIMON[h % DIGIMON.length].key;
  }
  function chosenKey(name) {
    const k = lsGet(avatarStoreKey(name));
    return DIGIMON.some((d) => d.key === k) ? k : null;
  }
  function currentKey(name) { return chosenKey(name) || defaultKey(name); }
  function srcForKey(k) { return (DIGIMON.find((d) => d.key === k) || DIGIMON[0]).src; }
  function applyAvatar(el, name) {
    if (!el) return;
    el.style.backgroundImage = "url('" + srcForKey(currentKey(name)) + "')";
    el.classList.add("has-img");
  }
  function renderAvatarPicker(name) {
    const box = $("avatar-options");
    if (!box) return;
    box.innerHTML = "";
    const cur = currentKey(name);
    DIGIMON.forEach((d) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "avatar-opt" + (d.key === cur ? " selected" : "");
      const img = document.createElement("img");
      img.src = d.src; img.alt = d.name; img.loading = "lazy";
      const label = document.createElement("span");
      label.textContent = d.name;
      btn.append(img, label);
      btn.addEventListener("click", () => {
        lsSet(avatarStoreKey(name), d.key);
        applyAvatar($("user-avatar"), name);
        applyAvatar($("header-user-avatar"), name);
        const th = document.querySelector("#dash-char-summary .char-thumb");
        if (th) th.style.backgroundImage = "url('" + srcForKey(currentKey(name)) + "')";
        box.querySelectorAll(".avatar-opt").forEach((o) => o.classList.remove("selected"));
        btn.classList.add("selected");
      });
      box.appendChild(btn);
    });
  }

  let currentAccountName = "";
  let currentAccount = null;
  function applyAccount(acc) {
    show(appView); hide(loginView);
    $("logout-link").hidden = false;
    const uname = acc.username || "Jogador";
    const initial = (acc.username || "?").charAt(0).toUpperCase();
    currentAccountName = acc.username || "";
    currentAccount = acc;
    $("user-name").textContent = uname;
    $("user-avatar").textContent = initial;
    const hName = $("header-user-name"); if (hName) hName.textContent = uname;
    const hAv = $("header-user-avatar"); if (hAv) hAv.textContent = initial;
    const wn = $("dash-welcome-name"); if (wn) wn.textContent = (acc.username && acc.username !== "Visitante" ? acc.username : "Tamer") + ".";
    applyAvatar($("user-avatar"), acc.username);
    applyAvatar($("header-user-avatar"), acc.username);
    renderAvatarPicker(acc.username);
    $("conta-user").textContent = acc.username || "—";
    $("conta-email").textContent = acc.email || "—";
    const roleLabel = roleLabelOf(acc);
    $("user-role").textContent = roleLabel;
    $("conta-role").textContent = roleLabel;
    const ast = $("dash-accountstate"); if (ast) ast.textContent = roleLabel;
    $("conta-created").textContent = acc.createdAt ? new Date(acc.createdAt).toLocaleDateString("pt-BR") : "—";

    if (isStaff(acc)) {
      document.querySelectorAll(".admin-only").forEach((el) => (el.hidden = false));
      const link = $("admin-panel-link");
      const adminUrl = acc.adminUrl || cfg.ADMIN_PANEL_URL;
      if (adminUrl) link.href = adminUrl;
      initAdminTools();
    }
    refreshDashboard();
    setInterval(refreshDashboard, 30000);
    // Carrega os personagens da conta logada (pula o modo visitante, que não tem sessão).
    if (acc.username && acc.username !== "Visitante") loadMyCharacters();
  }

  function guestMode() {
    // No account endpoint yet: show the panel in read-only guest mode with the live dashboard.
    setGuest(true);
    applyAccount({ username: "Visitante", email: "—", role: "player", isStaff: false, createdAt: null });
    $("logout-link").hidden = true;
    $("user-role").textContent = "visitante";
    const ast = $("dash-accountstate"); if (ast) ast.textContent = "Visitante";
    const cc = $("dash-charcount"); if (cc) cc.textContent = "—";
    const cs = $("dash-char-summary");
    if (cs) { cs.textContent = ""; const p = document.createElement("p"); p.className = "muted"; p.textContent = "Entre na sua conta para ver seus personagens."; cs.append(p); }
    const gb = $("guest-banner"); if (gb) gb.hidden = false;
  }

  // ---- Admin tools (Website > Configurações, API) ----
  // Prefill dos forms de ajustes a partir do servidor. Enquanto o endpoint
  // /api/admin/settings não existir (404) ou sem sessão do Access (401/403/
  // TypeError), mantém os valores do config.js; o Salvar é que revela o gate.
  let websiteSettingsLoaded = false;
  let websiteSettings = {}; // último objeto do servidor; base do PUT (replace) para não apagar campos do outro form
  function applySettingsToForm(form, s) {
    if (!form || !s) return;
    Array.from(form.elements).forEach((el) => {
      if (!el.name || !(el.name in s)) return;
      if (el.type === "checkbox") el.checked = !!s[el.name];
      else if (s[el.name] != null) el.value = s[el.name];
    });
  }
  async function loadWebsiteSettings() {
    try {
      const r = await apiFetch("/api/admin/settings");
      if (!r.ok) return; // mantém config.js; o Salvar mostra o estado real
      const s = await r.json().catch(() => null);
      if (!s || typeof s !== "object") return;
      websiteSettingsLoaded = true;
      websiteSettings = s;
      applySettingsToForm($("config-form"), s);
      applySettingsToForm($("downloads-form"), s);
    } catch { /* gate/offline: mantém os valores do config.js */ }
  }

  let adminToolsReady = false;
  function initAdminTools() {
    if (adminToolsReady) return;
    adminToolsReady = true;
    wireAdminModal();

    // Prefill the settings form with the current config.js values.
    const cfgForm = $("config-form");
    if (cfgForm) {
      // Prefill imediato com o config.js (bootstrap); loadWebsiteSettings
      // sobrescreve com os valores do servidor quando o endpoint existir.
      if (cfgForm.elements.discordUrl && cfg.DISCORD_URL) cfgForm.elements.discordUrl.value = cfg.DISCORD_URL;
      if (cfgForm.elements.downloadUrl && cfg.DOWNLOAD_URL) cfgForm.elements.downloadUrl.value = cfg.DOWNLOAD_URL;
      const apiEl = $("cfg-api-url"); if (apiEl) apiEl.textContent = api || cfg.API_URL || "(mesma origem)";
      const admEl = $("cfg-admin-url"); if (admEl) admEl.textContent = cfg.ADMIN_PANEL_URL || "(não definido)";
      bindSettingsForm("config-form", "config-msg", "/api/admin/settings", "Configurações salvas.", true);
    }

    // API tab
    const apiBase = $("api-base");
    if (apiBase) apiBase.textContent = api || "(mesma origem)";
    const apiTest = $("api-test");
    if (apiTest) {
      apiTest.addEventListener("click", async () => {
        const h = $("api-health");
        h.textContent = "Testando…"; h.className = "";
        try {
          const r = await fetch(api + "/api/status", { cache: "no-store" });
          if (r.ok) { h.textContent = "OK (" + r.status + ")"; h.className = "ok-text"; }
          else { h.textContent = "Erro " + r.status; h.className = "bad-text"; }
        } catch { h.textContent = "Inacessível"; h.className = "bad-text"; }
      });
    }

    // Form genérico de ajustes: PUT para um endpoint, degrada se ainda não
    // existir. Trata o gate do Access igual às abas de admin (401/403/TypeError).
    // Com mergeSettings, o PUT é replace do objeto COMPLETO (/api/admin/settings):
    // mescla os campos deste form sobre o último objeto do servidor, para um
    // form (Configurações) não apagar os campos do outro (Downloads).
    function bindSettingsForm(formId, msgId, endpoint, okMsg, mergeSettings) {
      const f = $(formId); if (!f) return;
      const m = $(msgId);
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fields = {};
        new FormData(f).forEach((v, k) => (fields[k] = v));
        f.querySelectorAll('input[type="checkbox"]').forEach((c) => (fields[c.name] = c.checked));
        const payload = mergeSettings ? Object.assign({}, websiteSettings, fields) : fields;
        m.textContent = "Salvando…"; m.className = "msg ok";
        try {
          const r = await apiFetch(endpoint, {
            method: "PUT",
            body: JSON.stringify(payload)
          });
          if (r.status === 401) { m.textContent = "Sua sessão expirou. Entre de novo para salvar."; m.className = "msg err"; return; }
          if (r.status === 403) { m.textContent = "Acesso restrito: entre no acesso seguro (admin) para salvar."; m.className = "msg err"; return; }
          if (r.status === 404 || r.status === 501) { m.textContent = "Salvar ainda indisponível (falta o endpoint " + endpoint + ")."; m.className = "msg err"; return; }
          if (!r.ok) { const b = await r.json().catch(() => ({})); m.textContent = b.error || "Não foi possível salvar."; m.className = "msg err"; return; }
          if (mergeSettings) {
            const saved = await r.json().catch(() => payload);
            websiteSettings = saved && typeof saved === "object" ? saved : payload;
            applySettingsToForm($("config-form"), websiteSettings);
            applySettingsToForm($("downloads-form"), websiteSettings);
          }
          m.textContent = okMsg || "Salvo."; m.className = "msg ok";
        } catch { m.textContent = "O acesso seguro caiu ou o servidor está offline. Entre de novo e tente salvar."; m.className = "msg err"; }
      });
    }

    // Downloads: prefill client URL from config.js; save via settings endpoint.
    const dlForm = $("downloads-form");
    if (dlForm && cfg.DOWNLOAD_URL && dlForm.elements.downloadUrl) dlForm.elements.downloadUrl.value = cfg.DOWNLOAD_URL;
    bindSettingsForm("downloads-form", "downloads-msg", "/api/admin/settings", "Downloads salvos.", true);

    // SMTP: senha nunca é pré-preenchida (write-only). Salvar e testar vão só pro servidor.
    const smtpForm = $("smtp-form");
    if (smtpForm) smtpForm.addEventListener("submit", submitSmtp);
    const paymentForm = $("payment-form");
    if (paymentForm) paymentForm.addEventListener("submit", submitPayment);
    const smtpTest = $("smtp-test");
    if (smtpTest) {
      smtpTest.addEventListener("click", async () => {
        const m = $("smtp-msg"); m.textContent = "Enviando teste…"; m.className = "msg ok";
        try {
          const r = await apiFetch("/api/admin/smtp/test", {
            method: "POST",
            body: JSON.stringify(smtpPayload())
          });
          if (r.status === 401) { m.textContent = "Sua sessão expirou. Entre de novo."; m.className = "msg err"; }
          else if (r.status === 403) { m.textContent = "Acesso restrito: entre no acesso seguro (admin)."; m.className = "msg err"; }
          else if (r.status === 404 || r.status === 501) { m.textContent = "Teste indisponível (falta o endpoint /api/admin/smtp/test)."; m.className = "msg err"; }
          else if (r.ok) { m.textContent = "E-mail de teste enviado. Confira a caixa de entrada."; m.className = "msg ok"; }
          else { const b = await r.json().catch(() => ({})); m.textContent = b.code === "smtp_error" ? ("Falha no envio: " + (b.error || "confira host, porta, usuário e senha (no Gmail, use senha de app).")) : (b.code === "invalid" ? "Dados inválidos — confira os campos." : (b.error || "Falha ao enviar o teste. Confira os dados.")); m.className = "msg err"; }
        } catch { m.textContent = "O acesso seguro caiu ou o servidor está offline. Entre de novo e tente."; m.className = "msg err"; }
      });
    }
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
      const r = await apiFetch("/api/login", {
        method: "POST",
        body: JSON.stringify({ username: data.username, password: data.password })
      });
      // Servidor ainda sem o login novo: 404/405 (rota inexistente) ou 501.
      if (r.status === 404 || r.status === 405 || r.status === 501) {
        setMsg("O login do painel ainda não está disponível no servidor. Abrindo o dashboard…", true);
        setTimeout(guestMode, 900);
        return;
      }
      const body = await r.json().catch(() => ({}));
      if (r.ok && body.username) {
        setGuest(false);
        form.reset();
        applyAccount(body);
      } else if (r.status === 401) {
        setMsg("Usuário ou senha incorretos.");
      } else if (r.status === 403 && body.code === "account_blocked") {
        setMsg("Esta conta está bloqueada.");
      } else if (r.status === 429) {
        const wait = parseInt(r.headers.get("Retry-After") || "", 10);
        setMsg(wait > 0 ? "Muitas tentativas. Tente de novo em " + Math.ceil(wait / 60) + " min." : "Muitas tentativas. Espere alguns minutos.");
      } else {
        setMsg(body.error || "Não foi possível entrar.");
      }
    } catch {
      setMsg("Não consegui falar com o servidor. Ele está ligado?");
    } finally {
      btn.disabled = false;
    }
  });

  $("logout-link").addEventListener("click", async (e) => {
    e.preventDefault();
    setGuest(false);
    try { await apiFetch("/api/logout", { method: "POST" }); } catch { /* sai mesmo assim */ }
    location.reload();
  });

  // ---- Telas de gestão (Contas / Loja) ------------------------------------
  // SÓ FRONT por enquanto. O contrato dos endpoints de admin ainda está sendo
  // desenhado pela auditoria (login forte / 2FA / separação leitura-escrita).
  // Toda a parte de "ligar no servidor" fica concentrada nas funções abaixo,
  // marcadas com TODO(contrato), pra ligar sem mexer no resto quando sair.
  function initAdminScreens() {
    const degrade = (id, msg) => { const el = $(id); if (el) el.textContent = msg; };

    // O link do Painel Admin (Blazor) NÃO é exposto na tela de login nem no banner
    // de visitante — qualquer um os vê. Ele só aparece no menu lateral de admin,
    // depois do login, pra contas com nível de staff (ver applyAccount).

    // Loja (admin): CRUD dos pacotes — liga os controles da aba.
    wireLojaAdmin();

    // Admin Contas/Personagens: leitura ligada (busca com debounce + recarregar).
    const contasReload = $("contas-reload");
    if (contasReload) contasReload.addEventListener("click", () => { const s = $("contas-search"); loadAdminAccounts(s ? s.value : ""); });
    const contasSearch = $("contas-search");
    if (contasSearch) contasSearch.addEventListener("input", debounce(() => loadAdminAccounts(contasSearch.value), 350));
    const charsReload = $("chars-reload");
    if (charsReload) charsReload.addEventListener("click", () => { const s = $("chars-search"); loadAdminCharacters(s ? s.value : ""); });
    const charsSearch = $("chars-search");
    if (charsSearch) charsSearch.addEventListener("input", debounce(() => loadAdminCharacters(charsSearch.value), 350));
    // Loja admin (CRUD) ainda sem endpoint — busca segue desativada.
    const lojaSearch = $("loja-search");
    if (lojaSearch) lojaSearch.addEventListener("input", () =>
      degrade("loja-state", "A busca fica ativa quando os itens forem carregados do servidor."));

    // Financeiro: Pedidos — busca e filtro de status (server-side: q + status)
    const pedidosSearch = $("pedidos-search");
    const pedidosStatus = $("pedidos-status");
    const reloadOrders = () => loadAdminOrders(pedidosSearch ? pedidosSearch.value : "", pedidosStatus ? pedidosStatus.value : "");
    if (pedidosSearch) pedidosSearch.addEventListener("input", debounce(reloadOrders, 350));
    if (pedidosStatus) pedidosStatus.addEventListener("change", reloadOrders);

    // Financeiro: botões de ativar gateway (em avaliação — nada liga ainda)
    document.querySelectorAll("[data-gw]").forEach((btn) => btn.addEventListener("click", () => {
      const m = $("gateways-msg");
      if (m) { m.textContent = "Em avaliação — ativar gateways depende da decisão sobre monetização e passa por revisão de segurança antes."; m.className = "msg err"; }
    }));

    // Minha conta: trocar senha (mesma regra do cadastro: 6-16 ASCII visíveis)
    const pwForm = $("password-form");
    if (pwForm) pwForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const m = $("password-msg");
      const cur = pwForm.elements.current.value;
      const next = pwForm.elements.next.value;
      const confirm = pwForm.elements.confirm.value;
      const rule = /^[\x21-\x7E]{6,16}$/;
      if (!rule.test(next)) { m.textContent = "A nova senha deve ter 6 a 16 caracteres, sem espaço nem acento."; m.className = "msg err"; return; }
      if (next !== confirm) { m.textContent = "A confirmação não bate com a nova senha."; m.className = "msg err"; return; }
      if (next === cur) { m.textContent = "A nova senha deve ser diferente da atual."; m.className = "msg err"; return; }
      m.textContent = "Salvando…"; m.className = "msg ok";
      try {
        // Contrato (POST /api/me/password): 204 ok; 400 weak_password|same_password|bad_request;
        // 403 wrong_password|account_blocked; 401 not_authenticated; 409 conflict; 503 busy.
        const r = await apiFetch("/api/me/password", {
          method: "POST",
          body: JSON.stringify({ currentPassword: cur, newPassword: next })
        });
        const body = await r.json().catch(() => ({}));
        const code = body && body.code;
        if (r.ok || r.status === 204) { m.textContent = "Senha alterada com sucesso."; m.className = "msg ok"; pwForm.reset(); }
        else if (r.status === 404 || r.status === 405 || r.status === 501) { m.textContent = "Troca de senha ainda indisponível no servidor."; m.className = "msg err"; }
        else if (r.status === 401) { m.textContent = "Sua sessão expirou. Entre de novo."; m.className = "msg err"; }
        else if (r.status === 403) { m.textContent = code === "account_blocked" ? "Esta conta está bloqueada." : "Senha atual incorreta."; m.className = "msg err"; }
        else if (r.status === 400) {
          m.textContent = code === "same_password" ? "A nova senha deve ser diferente da atual."
            : code === "bad_request" ? "Preencha a senha atual."
            : "A nova senha não foi aceita (6 a 16 caracteres, sem espaço nem acento).";
          m.className = "msg err";
        }
        else if (r.status === 409) { m.textContent = "A senha mudou durante o processo. Tente de novo."; m.className = "msg err"; }
        else if (r.status === 503) { m.textContent = "Servidor ocupado no momento. Tente de novo em instantes."; m.className = "msg err"; }
        else { m.textContent = "Não foi possível alterar a senha."; m.className = "msg err"; }
      } catch { m.textContent = "Sem conexão com o servidor."; m.className = "msg err"; }
    });
  }
  // ---- Visão geral: navegação por atalhos, links estáticos e menu mobile ----
  function initDashboard() {
    const dl = cfg.DOWNLOAD_URL || "/download";
    ["dash-baixar", "dash-qa-downloads"].forEach((id) => { const e = $(id); if (e) e.href = dl; });
    const sup = cfg.DISCORD_URL || "#";
    ["side-suporte", "help-suporte"].forEach((id) => { const e = $(id); if (e) e.href = sup; });
    document.querySelectorAll("[data-goto]").forEach((el) => el.addEventListener("click", () => {
      selectTab(el.dataset.goto);
      if (el.dataset.focus === "password") {
        const f = $("password-form");
        if (f) { f.scrollIntoView({ behavior: "smooth", block: "center" }); const inp = f.querySelector("input[name=current]"); if (inp) setTimeout(() => inp.focus(), 350); }
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }));
    const tog = $("nav-toggle"), nav = $("nav");
    if (tog && nav) tog.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      tog.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  initAdminScreens();
  initStore();
  initDashboard();

  // ---- Boot: try existing session, else show login ----
  async function boot() {
    // A sessão está no cookie: pergunta à API quem é o usuário.
    try {
      const r = await apiFetch("/api/me");
      if (r.ok) { applyAccount(await r.json()); return; }
    } catch { /* sem servidor: segue para o login */ }
    // Já estava no modo visitante nesta sessão? Não volta pro login num F5.
    if (isGuestRemembered()) { guestMode(); return; }
    show(loginView);
  }
  boot();
})();
