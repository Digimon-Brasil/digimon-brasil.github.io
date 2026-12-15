(function () {
  const cfg = window.DMB_CONFIG || {};
  const $ = (id) => document.getElementById(id);

  const navToggle = $("nav-toggle"), nav = $("nav");
  if (navToggle && nav) navToggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", open ? "true" : "false");
  });

  // Game client (managed by staff via config.js / future admin endpoint)
  const btn = $("client-btn"), label = $("client-btn-label");
  if (cfg.DOWNLOAD_URL) {
    btn.href = cfg.DOWNLOAD_URL; btn.removeAttribute("aria-disabled");
    btn.target = "_blank"; btn.rel = "noopener";
    label.textContent = "Baixar cliente";
  } else {
    btn.addEventListener("click", (e) => e.preventDefault());
  }
  if (cfg.DOWNLOAD_SIZE) $("client-size").textContent = "Cliente para Windows 64-bit · " + cfg.DOWNLOAD_SIZE;
  if (cfg.DOWNLOAD_MIRROR) {
    const m = $("client-mirror");
    m.href = cfg.DOWNLOAD_MIRROR; m.hidden = false;
  }
  // Optional staff-configured driver links
  if (cfg.DRIVER_NVIDIA) $("drv-nvidia").href = cfg.DRIVER_NVIDIA;
  if (cfg.DRIVER_AMD) $("drv-amd").href = cfg.DRIVER_AMD;
})();
