/*
 * Cardápio dinâmico — lê os produtos publicados no Supabase.
 * Se o banco estiver vazio ou indisponível, os cards estáticos do HTML
 * continuam aparecendo como fallback.
 */
(async () => {
  "use strict";

  const grid = document.getElementById("menuGrid");

  if (!grid) return;

  // A configuração e a biblioteca (CDN) podem demorar alguns instantes.
  for (
    let i = 0;
    (!window.CIBELE_SUPABASE || !window.supabase?.createClient) && i < 100;
    i++
  ) {
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }

  const config = window.CIBELE_SUPABASE;

  if (!config || !window.supabase?.createClient) return;

  const client = window.supabase.createClient(config.url, config.publishableKey);
  const whatsapp = config.whatsapp || "5511975215908";

  const icons = {
    bolos: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4 20h16"/>
        <path d="M5 20v-5.5A2.5 2.5 0 0 1 7.5 12h9a2.5 2.5 0 0 1 2.5 2.5V20"/>
        <path d="M5 16c1.5 0 1.5 1 3 1s1.5-1 3-1 1.5 1 3 1 1.5-1 3-1"/>
        <path d="M12 12V9"/>
        <path d="M12 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"/>
      </svg>`,
    tortas: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 13h18"/>
        <path d="M5 13a7 7 0 0 1 14 0"/>
        <path d="M3.5 17a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-4h-17v4Z"/>
        <path d="M8 9.5c1.2-.8 2-2 2.2-3.5"/>
      </svg>`,
    doces: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M5 11h14l-1.6 8.2a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8L5 11Z"/>
        <path d="M8 11a4 4 0 0 1 8 0"/>
        <path d="M12 3.5v2"/>
        <path d="M10 15.5h4"/>
      </svg>`,
    encomendas: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3.5" y="9" width="17" height="11.5" rx="1.5"/>
        <path d="M3.5 13.5h17"/>
        <path d="M12 9v11.5"/>
        <path d="M12 9C12 5.5 9.5 4 8 5s-.5 4 4 4Z"/>
        <path d="M12 9c0-3.5 2.5-5 4-4s.5 4-4 4Z"/>
      </svg>`
  };

  const currency = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  });

  const escapeHtml = (value) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const formatPrice = (cents) => currency.format((Number(cents) || 0) / 100);

  const whatsappLink = (productName) =>
    `https://wa.me/${whatsapp}?text=${encodeURIComponent(
      `Olá, Cibele! Gostaria de encomendar: ${productName}.`
    )}`;

  const getCategory = (product) => {
    const category = Array.isArray(product.categories)
      ? product.categories[0]
      : product.categories;
    return {
      name: category?.name || "Encomenda",
      slug: String(category?.slug || "encomendas").toLowerCase()
    };
  };

  const renderCard = (product) => {
    const category = getCategory(product);
    const icon = icons[category.slug] || icons.encomendas;
    const hasPromo =
      product.promo_price_cents !== null &&
      product.promo_price_cents !== undefined &&
      product.price_cents > 0;
    const priceValue = hasPromo
      ? product.promo_price_cents
      : product.price_cents;
    const price =
      product.price_cents > 0 || hasPromo
        ? formatPrice(priceValue)
        : "Sob consulta";
    const oldPrice = hasPromo
      ? `<span class="price__old">${formatPrice(product.price_cents)}</span>`
      : "";
    const prep =
      Number(product.prep_days) > 0
        ? `${product.prep_days} dia${Number(product.prep_days) > 1 ? "s" : ""} de preparo`
        : "Pronta entrega";

    const media = product.image_url
      ? `<div class="menu-card__photo">
           <img src="${escapeHtml(product.image_url)}" alt="${escapeHtml(product.name)}" loading="lazy" width="400" height="300">
         </div>`
      : `<span class="menu-card__icon" aria-hidden="true">${icon}</span>`;

    const badge = product.available
      ? `<span class="tag">${escapeHtml(category.name)}</span>`
      : `<span class="tag tag--muted">Indisponível</span>`;

    const cta = product.available
      ? `<a class="menu-card__cta" href="${whatsappLink(product.name)}" target="_blank" rel="noopener">
           Encomendar <span aria-hidden="true">&rarr;</span>
         </a>`
      : "";

    return `
      <article class="menu-card">
        ${media}
        <h3>${escapeHtml(product.name)}</h3>
        <p>${escapeHtml(product.description || "Feito sob encomenda, com todo o carinho.")}</p>
        <span class="menu-card__meta">${escapeHtml(prep)}</span>
        <div class="price-row">
          <span class="price">${oldPrice}${price}</span>
          ${badge}
        </div>
        ${cta}
      </article>`;
  };

  const updateOrderSelect = (products) => {
    const select = document.getElementById("product");
    if (!select) return;

    const options = products
      .filter((product) => product.available)
      .map(
        (product) =>
          `<option value="${escapeHtml(product.name)}">${escapeHtml(product.name)}</option>`
      );

    if (!options.length) return;

    select.innerHTML =
      '<option value="" disabled selected>Selecione</option>' + options.join("");
  };

  const loadProducts = async () => {
    try {
      const { data, error } = await client
        .from("products")
        .select(
          "id,name,description,price_cents,promo_price_cents,image_url,prep_days,available,featured,sort_order,categories(name,slug)"
        )
        .eq("active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });

      if (error) throw error;
      if (!data || data.length === 0) return;

      grid.innerHTML = data.map(renderCard).join("");
      updateOrderSelect(data);
    } catch (error) {
      // Mantém o cardápio estático do HTML se o Supabase estiver fora.
      console.warn(
        "Cardápio dinâmico indisponível; mantendo os cards estáticos.",
        error
      );
    }
  };

  loadProducts();
})();
