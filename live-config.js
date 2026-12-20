// Lê os ajustes publicados pelo painel (Admin → Configurações) e aplica no site
// AO VIVO: banner de manutenção/MOTD, link do Discord e de download. Fonte:
// GET /api/config/public (a mesma Web.Setting que o admin edita). Se a chamada
// falhar, o site segue com os valores do config.js (bootstrap) e sem banner —
// nunca trava a página. O MOTD é texto livre do admin: renderizado com
// textContent (nunca innerHTML), então não há HTML injetável.
(function () {
  var cfg = window.DMB_CONFIG || (window.DMB_CONFIG = {});
  var api = (location.protocol === "http:" ? location.origin : (cfg.API_URL || "")).replace(/\/+$/, "");
  if (!api) return; // sem API configurada: nada a aplicar

  function applyDiscord(url) {
    if (!url) return;
    ["nav-comunidade", "discord-shortcut", "news-all"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.href = url; el.target = "_blank"; el.rel = "noopener"; }
    });
  }
  function applyDownload(url) {
    if (!url) return;
    var btn = document.getElementById("client-btn"), label = document.getElementById("client-btn-label");
    if (btn) {
      btn.href = url; btn.removeAttribute("aria-disabled");
      btn.target = "_blank"; btn.rel = "noopener";
      if (label) label.textContent = "Baixar cliente";
    }
  }

  var styleInjected = false;
  function injectStyle() {
    if (styleInjected) return; styleInjected = true;
    var s = document.createElement("style");
    s.textContent =
      "#dmb-live-banner{position:relative;z-index:60;font-family:inherit}" +
      ".dmb-banner{padding:10px 16px;text-align:center;font-size:.92rem;line-height:1.35}" +
      ".dmb-banner-maint{background:#b4231f;color:#fff;font-weight:700}" +
      ".dmb-banner-motd{background:#13233b;color:#d7e4ff;font-weight:500;border-bottom:1px solid rgba(255,255,255,.08)}" +
      ".dmb-banner-maint + .dmb-banner-motd{border-top:1px solid rgba(255,255,255,.15)}";
    document.head.appendChild(s);
  }
  function showBanner(motd, maintenance) {
    var old = document.getElementById("dmb-live-banner");
    if (old) old.parentNode.removeChild(old);
    var hasMotd = motd != null && String(motd).trim() !== "";
    if (!maintenance && !hasMotd) return; // nada a mostrar: sem faixa vazia
    injectStyle();
    var wrap = document.createElement("div");
    wrap.id = "dmb-live-banner";
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", "Avisos do site");
    if (maintenance) {
      var m = document.createElement("div");
      m.className = "dmb-banner dmb-banner-maint";
      m.textContent = "⚠ Servidor em manutenção — já já estamos de volta.";
      wrap.appendChild(m);
    }
    if (hasMotd) {
      var i = document.createElement("div");
      i.className = "dmb-banner dmb-banner-motd";
      i.textContent = String(motd).trim(); // texto livre do admin → textContent, sem HTML
      wrap.appendChild(i);
    }
    if (document.body) document.body.insertBefore(wrap, document.body.firstChild);
  }

  function apply(pc) {
    if (!pc || typeof pc !== "object") return;
    if (pc.discordUrl) { cfg.DISCORD_URL = pc.discordUrl; applyDiscord(pc.discordUrl); }
    if (pc.downloadUrl) { cfg.DOWNLOAD_URL = pc.downloadUrl; applyDownload(pc.downloadUrl); }
    cfg.MOTD = pc.motd || "";
    cfg.MAINTENANCE = !!pc.maintenance;
    showBanner(pc.motd, !!pc.maintenance);
  }

  function run() {
    var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var to = ctrl ? setTimeout(function () { ctrl.abort(); }, 5000) : null;
    fetch(api + "/api/config/public", { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (pc) { if (to) clearTimeout(to); apply(pc); })
      .catch(function () { if (to) clearTimeout(to); /* fallback: config.js, sem banner */ });
  }
  if (document.body) run();
  else document.addEventListener("DOMContentLoaded", run);
})();
