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
  }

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
