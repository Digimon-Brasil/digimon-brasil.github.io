(function () {
  const cfg = window.DMB_CONFIG || {};
  const api = (location.protocol === "http:" ? location.origin : (cfg.API_URL || "")).replace(/\/+$/, "");
  const $ = (id) => document.getElementById(id);

  const navToggle = $("nav-toggle"), nav = $("nav");
  if (navToggle && nav) navToggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", open ? "true" : "false");
  });

  const form = $("recover-form"), msg = $("recover-msg"), btn = $("recover-btn");
  const show = (t, ok) => { msg.textContent = t; msg.className = "msg " + (ok ? "ok" : "err"); };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.email.checkValidity()) return show("Informe um e-mail válido.");
    btn.disabled = true;
    show("Enviando…", true);
    try {
      const r = await fetch(api + "/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.email.value })
      });
      if (r.status === 404 || r.status === 501) {
        show("A recuperação por e-mail ainda não está ativa. Fale com a staff no Discord por enquanto.");
      } else if (r.ok) {
        // Resposta neutra: não revela se o e-mail existe.
        show("Se este e-mail tiver conta, enviamos um link de recuperação. Confira sua caixa de entrada e o spam.", true);
        form.reset();
      } else if (r.status === 429) {
        show("Muitas tentativas. Espere alguns minutos.");
      } else {
        show("Não foi possível enviar agora. Tente mais tarde.");
      }
    } catch {
      show("Não consegui falar com o servidor. Ele está ligado?");
    } finally {
      btn.disabled = false;
    }
  });
})();
