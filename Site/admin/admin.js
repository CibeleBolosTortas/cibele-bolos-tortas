/*
 * Painel administrativo — Cibele Bolos & Tortas
 * Login e CRUD de produtos usando Supabase.
 */
(async () => {
  "use strict";

  const showLibraryError = () => {
    const error = document.getElementById("loginError");
    if (error) {
      error.textContent =
        "Não foi possível carregar a biblioteca do Supabase. Verifique sua conexão e recarregue a página.";
      error.hidden = false;
    }
  };

  // A configuração e a biblioteca (CDN) podem demorar alguns instantes.
  for (
    let i = 0;
    (!window.CIBELE_SUPABASE || !window.supabase?.createClient) && i < 100;
    i++
  ) {
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }

  const config = window.CIBELE_SUPABASE;

  if (!config || !window.supabase?.createClient) {
    showLibraryError();
    return;
  }

  const sb = window.supabase.createClient(config.url, config.publishableKey);
  const $ = (id) => document.getElementById(id);

  const els = {
    loginView: $("loginView"),
    appView: $("appView"),
    loginForm: $("loginForm"),
    loginEmail: $("loginEmail"),
    loginPassword: $("loginPassword"),
    loginError: $("loginError"),
    loginBtn: $("loginBtn"),
    logoutBtn: $("logoutBtn"),
    adminEmail: $("adminEmail"),
    newProductBtn: $("newProductBtn"),
    productFormPanel: $("productFormPanel"),
    formTitle: $("formTitle"),
    productForm: $("productForm"),
    productId: $("productId"),
    pName: $("pName"),
    pCategory: $("pCategory"),
    pPrice: $("pPrice"),
    pPromo: $("pPromo"),
    pPrep: $("pPrep"),
    pSort: $("pSort"),
    pDescription: $("pDescription"),
    pImage: $("pImage"),
    imagePreview: $("imagePreview"),
    imagePreviewImg: $("imagePreviewImg"),
    removeImageBtn: $("removeImageBtn"),
    pActive: $("pActive"),
    pAvailable: $("pAvailable"),
    pFeatured: $("pFeatured"),
    saveProductBtn: $("saveProductBtn"),
    cancelFormBtn: $("cancelFormBtn"),
    closeFormBtn: $("closeFormBtn"),
    productRows: $("productRows"),
    productCount: $("productCount"),
    emptyProducts: $("emptyProducts"),
    loadingProducts: $("loadingProducts"),
    adminMessage: $("adminMessage")
  };

  const state = {
    products: [],
    categories: [],
    editingId: null,
    editingSlug: null,
    imageUrl: null,
    file: null,
    removeImage: false,
    entering: false,
    messageTimer: null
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

  const centsToInput = (cents) =>
    cents === null || cents === undefined
      ? ""
      : (Number(cents) / 100).toFixed(2).replace(".", ",");

  const parsePriceToCents = (value) => {
    let cleaned = String(value ?? "")
      .trim()
      .replace(/[R$\s]/gi, "");

    if (!cleaned) return null;

    if (cleaned.includes(",")) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    }

    const number = Number(cleaned);
    if (!Number.isFinite(number) || number < 0) return null;
    return Math.round(number * 100);
  };

  const slugify = (value) =>
    String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "produto";

  const getCategoryName = (product) => {
    const category = Array.isArray(product.categories)
      ? product.categories[0]
      : product.categories;
    return category?.name || "Sem categoria";
  };

  /* ---------- Mensagens ---------- */

  const showMessage = (message, type = "success") => {
    if (!els.adminMessage) return;
    window.clearTimeout(state.messageTimer);
    els.adminMessage.textContent = message;
    els.adminMessage.classList.toggle("is-error", type === "error");
    els.adminMessage.hidden = false;
    state.messageTimer = window.setTimeout(() => {
      els.adminMessage.hidden = true;
    }, type === "error" ? 8000 : 4500);
  };

  const showLoginError = (message) => {
    els.loginError.textContent = message;
    els.loginError.hidden = false;
  };

  const hideLoginError = () => {
    els.loginError.textContent = "";
    els.loginError.hidden = true;
  };

  const setButtonLoading = (button, loading, loadingLabel, normalLabel) => {
    if (!button) return;
    button.disabled = loading;
    button.textContent = loading ? loadingLabel : normalLabel;
  };

  /* ---------- Login ---------- */

  const showLogin = (message = "") => {
    els.appView.hidden = true;
    els.loginView.hidden = false;
    els.logoutBtn.hidden = true;
    els.adminEmail.textContent = "";
    els.loginPassword.value = "";
    hideLoginError();
    if (message) showLoginError(message);
  };

  const friendlyAuthError = (message) => {
    const text = String(message || "").toLowerCase();
    if (text.includes("invalid login credentials")) {
      return "E-mail ou senha incorretos.";
    }
    if (text.includes("email not confirmed")) {
      return "Confirme seu e-mail antes de entrar.";
    }
    if (text.includes("too many requests") || text.includes("rate limit")) {
      return "Muitas tentativas. Aguarde um pouco e tente novamente.";
    }
    return message || "Não foi possível entrar. Tente novamente.";
  };

  const checkIsAdmin = async () => {
    const { data, error } = await sb.rpc("is_admin");
    if (error) throw error;
    return data === true;
  };

  const enterPanel = async (session) => {
    if (state.entering) return;
    state.entering = true;

    try {
      const isAdmin = await checkIsAdmin();

      if (!isAdmin) {
        const who = session?.user?.email
          ? `A conta ${session.user.email}`
          : "Esta conta";
        showLogin(`${who} não tem permissão de administrador.`);
        return;
      }

      els.loginView.hidden = true;
      els.appView.hidden = false;
      els.logoutBtn.hidden = false;
      els.adminEmail.textContent = session?.user?.email || "";

      await loadCategories();
      await loadProducts();
    } catch (error) {
      console.error(error);
      showLogin(
        "Não foi possível validar seu acesso. Confirme se o SQL do banco foi executado."
      );
    } finally {
      state.entering = false;
    }
  };

  els.loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideLoginError();

    const email = els.loginEmail.value.trim();
    const password = els.loginPassword.value;

    if (!email || !password) {
      showLoginError("Preencha o e-mail e a senha.");
      return;
    }

    setButtonLoading(els.loginBtn, true, "Entrando...", "Entrar");

    const { data, error } = await sb.auth.signInWithPassword({ email, password });

    if (error) {
      showLoginError(friendlyAuthError(error.message));
      setButtonLoading(els.loginBtn, false, "Entrando...", "Entrar");
      return;
    }

    await enterPanel(data.session);
    setButtonLoading(els.loginBtn, false, "Entrando...", "Entrar");
  });

  els.logoutBtn.addEventListener("click", async () => {
    await sb.auth.signOut();
    showLogin();
  });

  sb.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") showLogin();
  });

  /* ---------- Categorias ---------- */

  const loadCategories = async () => {
    const { data, error } = await sb
      .from("categories")
      .select("id,name,slug,sort_order")
      .order("sort_order", { ascending: true });

    if (error) {
      showMessage(`Erro ao carregar categorias: ${error.message}`, "error");
      return;
    }

    state.categories = data || [];
    els.pCategory.innerHTML = state.categories
      .map(
        (category) =>
          `<option value="${escapeHtml(category.id)}">${escapeHtml(category.name)}</option>`
      )
      .join("");
  };

  /* ---------- Produtos ---------- */

  const loadProducts = async () => {
    els.loadingProducts.hidden = false;

    const { data, error } = await sb
      .from("products")
      .select("*, categories(name,slug)")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    els.loadingProducts.hidden = true;

    if (error) {
      showMessage(`Erro ao carregar produtos: ${error.message}`, "error");
      return;
    }

    state.products = data || [];
    renderProducts();
  };

  const renderProducts = () => {
    const products = state.products;
    const count = products.length;

    els.productCount.textContent = `${count} produto${count === 1 ? "" : "s"}`;
    els.emptyProducts.hidden = count > 0;
    els.productRows.closest(".table-wrap").hidden = count === 0;

    els.productRows.innerHTML = products
      .map((product) => {
        const image = product.image_url
          ? `<img class="product-thumb" src="${escapeHtml(product.image_url)}" alt="" loading="lazy">`
          : `<span class="product-thumb product-thumb--empty" aria-hidden="true">—</span>`;

        const promo =
          product.promo_price_cents !== null &&
          product.promo_price_cents !== undefined
            ? `<small>${formatPrice(product.price_cents)}</small>`
            : "";

        const price = product.price_cents > 0
          ? formatPrice(
              product.promo_price_cents ?? product.price_cents
            )
          : "Sob consulta";

        const status = `
          <div class="badges">
            <span class="badge ${product.active ? "" : "badge--off"}">${product.active ? "Publicado" : "Rascunho"}</span>
            <span class="badge ${product.available ? "" : "badge--off"}">${product.available ? "Disponível" : "Indisponível"}</span>
          </div>`;

        return `
          <tr>
            <td>${image}</td>
            <td>
              <div class="product-name">
                <strong>${escapeHtml(product.name)}</strong>
                <small>${escapeHtml(product.description || "Sem descrição")}</small>
              </div>
            </td>
            <td>${escapeHtml(getCategoryName(product))}</td>
            <td class="price-cell">${price}${promo}</td>
            <td>${status}</td>
            <td>
              <div class="actions">
                <button type="button" class="action-btn" data-action="edit" data-id="${product.id}">Editar</button>
                <button type="button" class="action-btn" data-action="toggle" data-id="${product.id}">
                  ${product.active ? "Despublicar" : "Publicar"}
                </button>
                <button type="button" class="action-btn action-btn--danger" data-action="delete" data-id="${product.id}">Excluir</button>
              </div>
            </td>
          </tr>`;
      })
      .join("");
  };

  /* ---------- Formulário ---------- */

  const clearImagePreview = () => {
    if (els.imagePreviewImg.src.startsWith("blob:")) {
      URL.revokeObjectURL(els.imagePreviewImg.src);
    }
    els.imagePreviewImg.removeAttribute("src");
    els.imagePreview.hidden = true;
    els.removeImageBtn.hidden = true;
  };

  const showImagePreview = (src) => {
    els.imagePreviewImg.src = src;
    els.imagePreview.hidden = false;
    els.removeImageBtn.hidden = false;
  };

  const resetForm = () => {
    els.productForm.reset();
    els.productId.value = "";
    els.pPrep.value = "1";
    els.pSort.value = "0";
    els.pActive.checked = true;
    els.pAvailable.checked = true;
    els.pFeatured.checked = false;
    els.formTitle.textContent = "Novo produto";
    els.pImage.value = "";
    state.editingId = null;
    state.editingSlug = null;
    state.imageUrl = null;
    state.file = null;
    state.removeImage = false;
    clearImagePreview();
  };

  const openForm = (product = null) => {
    resetForm();

    if (product) {
      state.editingId = product.id;
      state.editingSlug = product.slug;
      state.imageUrl = product.image_url || null;

      els.formTitle.textContent = "Editar produto";
      els.productId.value = product.id;
      els.pName.value = product.name || "";
      els.pCategory.value = product.category_id || "";
      els.pPrice.value = centsToInput(product.price_cents);
      els.pPromo.value = centsToInput(product.promo_price_cents);
      els.pPrep.value = String(product.prep_days ?? 1);
      els.pSort.value = String(product.sort_order ?? 0);
      els.pDescription.value = product.description || "";
      els.pActive.checked = Boolean(product.active);
      els.pAvailable.checked = Boolean(product.available);
      els.pFeatured.checked = Boolean(product.featured);

      if (product.image_url) showImagePreview(product.image_url);
    }

    els.productFormPanel.hidden = false;
    els.productFormPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => els.pName.focus(), 350);
  };

  const closeForm = () => {
    els.productFormPanel.hidden = true;
    resetForm();
  };

  els.newProductBtn.addEventListener("click", () => openForm());
  els.closeFormBtn.addEventListener("click", closeForm);
  els.cancelFormBtn.addEventListener("click", closeForm);

  els.pImage.addEventListener("change", () => {
    const file = els.pImage.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showMessage("Escolha um arquivo de imagem.", "error");
      els.pImage.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showMessage("A imagem deve ter no máximo 5 MB.", "error");
      els.pImage.value = "";
      return;
    }

    state.file = file;
    state.removeImage = false;
    clearImagePreview();
    showImagePreview(URL.createObjectURL(file));
  });

  els.removeImageBtn.addEventListener("click", () => {
    state.file = null;
    state.imageUrl = null;
    state.removeImage = true;
    els.pImage.value = "";
    clearImagePreview();
  });

  /* ---------- Upload ---------- */

  const compressImage = async (file) => {
    if (file.type === "image/gif") return file;

    const bitmap = await createImageBitmap(file);
    const maxSize = 1400;
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.82)
    );

    return blob || file;
  };

  const uploadImage = async (file) => {
    const blob = await compressImage(file);
    const extension =
      blob.type === "image/gif"
        ? "gif"
        : blob.type === "image/png"
          ? "png"
          : blob.type === "image/webp"
            ? "webp"
            : "jpg";

    const path = `produtos/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${extension}`;

    const { error } = await sb.storage.from("produtos").upload(path, blob, {
      contentType: blob.type || file.type,
      cacheControl: "3600",
      upsert: false
    });

    if (error) throw error;

    const { data } = sb.storage.from("produtos").getPublicUrl(path);
    return data.publicUrl;
  };

  /* ---------- Salvar produto ---------- */

  els.productForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = els.pName.value.trim();
    const categoryId = els.pCategory.value;
    const priceCents = parsePriceToCents(els.pPrice.value);
    const promoRaw = els.pPromo.value.trim();
    const promoCents = promoRaw ? parsePriceToCents(promoRaw) : null;

    if (!name) {
      showMessage("Informe o nome do produto.", "error");
      els.pName.focus();
      return;
    }

    if (!categoryId) {
      showMessage("Escolha uma categoria.", "error");
      return;
    }

    if (priceCents === null) {
      showMessage("Informe um preço válido.", "error");
      els.pPrice.focus();
      return;
    }

    if (promoRaw && promoCents === null) {
      showMessage("Informe um preço promocional válido.", "error");
      els.pPromo.focus();
      return;
    }

    if (promoCents !== null && promoCents > priceCents) {
      showMessage("O preço promocional não pode ser maior que o preço normal.", "error");
      els.pPromo.focus();
      return;
    }

    setButtonLoading(els.saveProductBtn, true, "Salvando...", "Salvar produto");

    try {
      let imageUrl = state.imageUrl;

      if (state.file) {
        imageUrl = await uploadImage(state.file);
      } else if (state.removeImage) {
        imageUrl = null;
      }

      const payload = {
        name,
        category_id: categoryId,
        description: els.pDescription.value.trim() || null,
        price_cents: priceCents,
        promo_price_cents: promoCents,
        image_url: imageUrl,
        prep_days: Math.max(0, parseInt(els.pPrep.value, 10) || 0),
        sort_order: parseInt(els.pSort.value, 10) || 0,
        active: els.pActive.checked,
        available: els.pAvailable.checked,
        featured: els.pFeatured.checked
      };

      if (state.editingId) {
        const { error } = await sb
          .from("products")
          .update(payload)
          .eq("id", state.editingId);
        if (error) throw error;
      } else {
        payload.slug = `${slugify(name)}-${Date.now().toString(36)}`;
        const { error } = await sb.from("products").insert(payload);
        if (error) throw error;
      }

      closeForm();
      await loadProducts();
      showMessage("Produto salvo com sucesso.");
    } catch (error) {
      console.error(error);
      showMessage(
        `Não foi possível salvar: ${error.message || "erro inesperado"}`,
        "error"
      );
    } finally {
      setButtonLoading(els.saveProductBtn, false, "Salvando...", "Salvar produto");
    }
  });

  /* ---------- Ações da lista ---------- */

  els.productRows.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const id = button.dataset.id;
    const product = state.products.find((item) => item.id === id);
    if (!product) return;

    if (button.dataset.action === "edit") {
      openForm(product);
      return;
    }

    if (button.dataset.action === "toggle") {
      const { error } = await sb
        .from("products")
        .update({ active: !product.active })
        .eq("id", product.id);

      if (error) {
        showMessage(`Erro ao atualizar: ${error.message}`, "error");
        return;
      }

      await loadProducts();
      showMessage(
        product.active ? "Produto despublicado." : "Produto publicado no site."
      );
      return;
    }

    if (button.dataset.action === "delete") {
      const confirmed = window.confirm(
        `Excluir o produto "${product.name}"? Essa ação não pode ser desfeita.`
      );
      if (!confirmed) return;

      const { error } = await sb.from("products").delete().eq("id", product.id);

      if (error) {
        showMessage(`Erro ao excluir: ${error.message}`, "error");
        return;
      }

      await loadProducts();
      showMessage("Produto excluído.");
    }
  });

  /* ---------- Início ---------- */

  const init = async () => {
    try {
      const {
        data: { session }
      } = await sb.auth.getSession();

      if (session) {
        await enterPanel(session);
      } else {
        showLogin();
      }
    } catch (error) {
      console.error(error);
      showLogin("Não foi possível verificar sua sessão. Recarregue a página.");
    }
  };

  init();
})();
