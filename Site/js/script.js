/* =========================================================
   Cibele Bolos & Tortas — interações da landing page
   ========================================================= */

(() => {
  "use strict";

  const WHATSAPP_NUMBER = "5511975215908";
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Header com fundo ao rolar ---------- */
  const header = document.getElementById("header");

  const updateHeader = () => {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 10);
  };

  window.addEventListener("scroll", updateHeader, { passive: true });
  updateHeader();

  /* ---------- Menu mobile ---------- */
  const menuToggle = document.getElementById("menuToggle");
  const nav = document.getElementById("nav");

  const closeMenu = () => {
    if (!menuToggle || !nav) return;
    nav.classList.remove("is-open");
    menuToggle.classList.remove("is-open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Abrir menu");
    document.body.classList.remove("menu-open");
  };

  if (menuToggle && nav) {
    menuToggle.addEventListener("click", () => {
      const isOpen = nav.classList.toggle("is-open");
      menuToggle.classList.toggle("is-open", isOpen);
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.setAttribute("aria-label", isOpen ? "Fechar menu" : "Abrir menu");
      document.body.classList.toggle("menu-open", isOpen);
    });

    nav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeMenu);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeMenu();
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 880) closeMenu();
    });
  }

  /* ---------- Revelar elementos ao rolar ---------- */
  const revealElements = document.querySelectorAll(".reveal");

  if (!prefersReducedMotion && "IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );

    revealElements.forEach((element) => revealObserver.observe(element));
  } else {
    revealElements.forEach((element) => element.classList.add("is-visible"));
  }

  /* ---------- Link ativo no menu ---------- */
  const navLinks = Array.from(document.querySelectorAll(".nav__link"));
  const sections = Array.from(document.querySelectorAll("main section[id]"));

  if (navLinks.length && sections.length && "IntersectionObserver" in window) {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          navLinks.forEach((link) => {
            link.classList.toggle(
              "is-active",
              link.getAttribute("href") === `#${entry.target.id}`
            );
          });
        });
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: 0 }
    );

    sections.forEach((section) => sectionObserver.observe(section));
  }

  /* ---------- Formulário de encomenda ---------- */
  const orderForm = document.getElementById("orderForm");
  const dateInput = document.getElementById("date");
  const addressField = document.getElementById("addressField");
  const addressInput = document.getElementById("address");

  if (dateInput) {
    const today = new Date();
    const offset = today.getTimezoneOffset();
    const localToday = new Date(today.getTime() - offset * 60000);
    dateInput.min = localToday.toISOString().split("T")[0];
  }

  /* Mostra o endereço só quando a pessoa escolhe entrega */
  const updateAddressField = () => {
    if (!orderForm || !addressField) return;
    const selected = orderForm.querySelector('input[name="mode"]:checked');
    const isDelivery = selected?.value === "Entrega";

    addressField.hidden = !isDelivery;
    if (addressInput) addressInput.required = isDelivery;
    if (!isDelivery && addressInput) addressInput.value = "";
  };

  if (orderForm) {
    orderForm.querySelectorAll('input[name="mode"]').forEach((radio) => {
      radio.addEventListener("change", updateAddressField);
    });
    updateAddressField();
  }

  if (orderForm) {
    orderForm.addEventListener("submit", (event) => {
      event.preventDefault();

      if (!orderForm.checkValidity()) {
        orderForm.reportValidity();
        return;
      }

      const data = new FormData(orderForm);
      const name = String(data.get("name") || "").trim();
      const product = String(data.get("product") || "").trim();
      const rawDate = String(data.get("date") || "").trim();
      const time = String(data.get("time") || "").trim();
      const mode = String(data.get("mode") || "").trim();
      const address = String(data.get("address") || "").trim();
      const details = String(data.get("message") || "").trim();

      let message = `Olá, Cibele! Meu nome é ${name}. Gostaria de encomendar: ${product}.`;

      if (rawDate) {
        const [year, month, day] = rawDate.split("-");
        message += ` Para o dia ${day}/${month}/${year}.`;
      }

      if (time) {
        message += ` Horário: ${time}.`;
      }

      if (mode === "Entrega") {
        message += ` Prefiro entrega${address ? ` no endereço: ${address}` : ""}.`;
      } else if (mode === "Retirada") {
        message += " Prefiro retirar no local.";
      }

      if (details) message += ` Detalhes: ${details}`;

      const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
      window.open(whatsappUrl, "_blank", "noopener");
    });
  }

  /* ---------- Esconde o WhatsApp flutuante sobre o formulário ---------- */
  const whatsappFloat = document.querySelector(".whatsapp-float");

  if (orderForm && whatsappFloat && "IntersectionObserver" in window) {
    const formObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          whatsappFloat.classList.toggle("is-hidden", entry.isIntersecting);
        });
      },
      { threshold: 0.15 }
    );

    formObserver.observe(orderForm);
  }

  /* ---------- Ano no rodapé ---------- */
  const yearElement = document.getElementById("year");
  if (yearElement) {
    yearElement.textContent = String(new Date().getFullYear());
  }
})();
