const CART_STORAGE_KEY = "nh-handmade-cart-v1";
const DEFAULT_HERO_IMAGE = "/assets/crochet-bag.svg";

const DEFAULT_SETTINGS = {
  brandName: "NARGIZ'S",
  heroEyebrow: "ƏLLƏ, SEVGİ İLƏ HAZIRLANIB",
  heroTitle: "Hər ilmədə",
  heroAccent: "bir hekayə.",
  heroDescription: "İlmə-ilmə, sevgi ilə toxunan çantalar. Hər biri sizin gündəlik üslubunuza uyğun, özünəməxsus əl işi.",
  heroButton: "Kolleksiyaya bax",
  heroNote: "Hər məhsul sevgi ilə, tək-tək hazırlanır",
  heroCaption: "Gündəlik zəriflik",
  heroCaptionSubtitle: "NH kolleksiyası",
  collectionEyebrow: "NARGIZ'S HANDMADE · 01",
  collectionTitle: "Seçilmiş",
  collectionAccent: "işlər",
  collectionDescription: "Gündəlik həyatınıza rəng qatan,\nəl ilə hazırlanmış özəl parçalar.",
  aboutEyebrow: "HƏR İLMƏDƏN BAŞLAYAN",
  aboutTitle: "Bir az səbir.",
  aboutTitlePrefix: "Çoxlu",
  aboutAccent: "sevgi.",
  aboutDescription: "Nargiz's Handmade-də hər çanta tələsmədən, diqqətlə və ilmə-ilmə toxunur. Sevdiyiniz rənglər, zövqlü detallar və uzun müddət yanınızda qalacaq əl işi.",
  aboutImageCaption: "Kiçik detallar, böyük sevgi.",
  aboutLink: "Bizimlə tanış olun",
  contactEyebrow: "SİZİN ÜÇÜN HAZIRLANIB",
  contactTitle: "Bəyəndiyiniz parçanı",
  contactAccent: "özünüzünküləşdirin.",
  contactDescription: "Rəng, sifariş və suallarınız üçün WhatsApp-da bizə yazın.",
  contactButton: "WhatsApp-da yaz",
  whatsappNumber: "994774228246",
  footerTagline: "Sevgi ilə, Bakıda hazırlanıb.",
  heroImageUrl: DEFAULT_HERO_IMAGE
};

const EDITABLE_SETTINGS = Object.keys(DEFAULT_SETTINGS).filter(key => key !== "heroImageUrl");
const grid = document.querySelector("#product-grid");
const count = document.querySelector("#product-count");
const heroImageElement = document.querySelector(".hero-art > img");
const adminDialog = document.querySelector("#admin-dialog");
const adminLoginPanel = document.querySelector("#admin-login-panel");
const adminWorkspace = document.querySelector("#admin-workspace");
const adminLoginForm = document.querySelector("#admin-login-form");
const adminLoginMessage = document.querySelector("#admin-login-message");
const adminLogout = document.querySelector("#admin-logout");
const siteSettingsForm = document.querySelector("#site-settings-form");
const settingsMessage = document.querySelector("#settings-message");
const adminOrderList = document.querySelector("#admin-order-list");
const ordersMessage = document.querySelector("#orders-message");
const cartDialog = document.querySelector("#cart-dialog");
const checkoutDialog = document.querySelector("#checkout-dialog");
const productDialog = document.querySelector("#product-dialog");
const productForm = document.querySelector("#product-form");
const checkoutForm = document.querySelector("#checkout-form");
const imageInput = document.querySelector("#product-image");
const productMessage = document.querySelector("#form-message");
const uploadTitle = document.querySelector("#upload-title");
const uploadPreview = document.querySelector("#upload-preview");
const heroImageInput = document.querySelector("#hero-image-input");
const heroImageSave = document.querySelector("#hero-image-save");
const heroImageMessage = document.querySelector("#hero-image-message");
let activeFilter = "Hamısı";
let editingProductId = null;
let products = [];
let siteSettings = { ...DEFAULT_SETTINGS };
let cart = loadCart();
let catalogLoaded = false;
let mapInstance = null;
let locationMarker = null;
let toastTimeoutId;
let uploadPreviewUrl = null;
let heroPreviewUrl = null;

function loadCart() {
  try {
    const saved = localStorage.getItem(CART_STORAGE_KEY);
    if (saved === null) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error("Səbətin formatı yanlışdır.");
    return parsed.filter(item =>
      item && typeof item.productId === "string" && Number.isInteger(item.quantity) && item.quantity > 0
    );
  } catch (error) {
    console.error("Səbət yüklənmədi:", error);
    return [];
  }
}

function saveCart(nextCart) {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(nextCart));
    cart = nextCart;
    return true;
  } catch (error) {
    console.error("Səbət saxlanmadı:", error);
    document.querySelector("#cart-message").textContent = "Səbəti yadda saxlamaq mümkün olmadı. Yenidən cəhd edin.";
    return false;
  }
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, { credentials: "same-origin", ...options });
  const payload = response.headers.get("content-type")?.includes("application/json")
    ? await response.json()
    : {};
  if (!response.ok) {
    const error = new Error(payload.error || "Sorğunu tamamlamaq mümkün olmadı.");
    error.status = response.status;
    throw error;
  }
  return payload;
}

function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function setLabelText(element, text) {
  const label = element.firstChild;
  if (label && label.nodeType === Node.TEXT_NODE) label.nodeValue = `${text} `;
}

function applySiteSettings(settings) {
  siteSettings = { ...DEFAULT_SETTINGS, ...settings };
  document.querySelectorAll("[data-brand-name]").forEach(element => {
    element.textContent = siteSettings.brandName;
  });
  const textBindings = {
    "#hero-eyebrow": "heroEyebrow",
    "#hero-title": "heroTitle",
    "#hero-accent": "heroAccent",
    "#hero-description": "heroDescription",
    "#hero-note": "heroNote",
    "#hero-caption": "heroCaption",
    "#hero-caption-subtitle": "heroCaptionSubtitle",
    "#collection-eyebrow": "collectionEyebrow",
    "#collection-title": "collectionTitle",
    "#collection-accent": "collectionAccent",
    "#collection-description": "collectionDescription",
    "#about-eyebrow": "aboutEyebrow",
    "#about-title": "aboutTitle",
    "#about-title-prefix": "aboutTitlePrefix",
    "#about-accent": "aboutAccent",
    "#about-description": "aboutDescription",
    "#about-image-caption": "aboutImageCaption",
    "#contact-eyebrow": "contactEyebrow",
    "#contact-title": "contactTitle",
    "#contact-accent": "contactAccent",
    "#contact-description": "contactDescription",
    "#footer-tagline": "footerTagline"
  };
  for (const [selector, key] of Object.entries(textBindings)) {
    document.querySelector(selector).textContent = siteSettings[key];
  }
  document.querySelector(".hero-art > img").src = siteSettings.heroImageUrl || DEFAULT_HERO_IMAGE;
  document.querySelector("#hero-button").href = "#collection";
  setLabelText(document.querySelector("#hero-button"), siteSettings.heroButton);
  setLabelText(document.querySelector("#about-link"), siteSettings.aboutLink);
  const whatsappUrl = `https://wa.me/${siteSettings.whatsappNumber}`;
  const contactButton = document.querySelector("#contact-button");
  contactButton.href = whatsappUrl;
  setLabelText(contactButton, siteSettings.contactButton);
  document.querySelector("#footer-contact-link").href = whatsappUrl;
  document.querySelector("#footer-contact-link").textContent = `${siteSettings.contactButton} ↗`;
  document.title = `NH — ${siteSettings.brandName} Handmade`;
}

function populateSettingsForm() {
  for (const key of EDITABLE_SETTINGS) {
    siteSettingsForm.elements.namedItem(key).value = siteSettings[key];
  }
}

async function loadSiteData() {
  try {
    const data = await apiRequest("/api/site");
    if (!Array.isArray(data.products) || !data.settings) {
      throw new Error("Serverdən gələn sayt məlumatları natamamdır.");
    }
    products = data.products;
    applySiteSettings(data.settings);
    catalogLoaded = true;
    renderAll();
  } catch (error) {
    console.error("Sayt məlumatları yüklənmədi:", error);
    grid.replaceChildren(createTextElement("p", "empty-products", "Sayt məlumatlarını yükləmək mümkün olmadı. Server bağlantısını yoxlayın."));
    document.querySelector("#product-count").textContent = "";
    renderCart();
  }
}

function renderProducts() {
  const shown = products.filter(product => activeFilter === "Hamısı" || product.category === activeFilter);
  grid.replaceChildren();
  count.textContent = catalogLoaded ? `${shown.length} məhsul` : "";

  if (!catalogLoaded) {
    grid.append(createTextElement("p", "empty-products", "Məhsullar yüklənir..."));
    return;
  }
  if (shown.length === 0) {
    const message = products.length === 0
      ? "Toxunma çantalarınızı və əl işlərinizi tezliklə burada görəcəksiniz."
      : "Bu kateqoriyada hələ məhsul yoxdur.";
    grid.append(createTextElement("p", "empty-products", message));
    return;
  }

  shown.forEach((product, index) => {
    const card = document.createElement("article");
    card.className = "product-card";
    card.style.animationDelay = `${Math.min(index, 6) * 55}ms`;

    const imageButton = document.createElement("button");
    imageButton.className = "product-image-wrap";
    imageButton.type = "button";
    imageButton.setAttribute("aria-label", `${product.name} — təfərrüata bax`);
    const image = document.createElement("img");
    image.src = product.image;
    image.alt = product.name;
    image.loading = "lazy";
    imageButton.append(
      image,
      createTextElement("span", "product-tag", product.tag || product.category.toUpperCase()),
      createTextElement("span", "product-open", "↗")
    );
    imageButton.addEventListener("click", () => openProduct(product));

    const info = document.createElement("div");
    info.className = "product-info";
    const titleWrap = document.createElement("div");
    titleWrap.append(
      createTextElement("h3", "", product.name),
      createTextElement("p", "", product.category)
    );
    info.append(titleWrap, createTextElement("span", "product-price", product.price || "Sifarişlə"));

    const addButton = createTextElement("button", "product-card-add", "Səbətə əlavə et  +");
    addButton.type = "button";
    addButton.addEventListener("click", () => addToCart(product));
    card.append(imageButton, info, addButton);
    grid.append(card);
  });
}

function renderAdminProducts() {
  const list = document.querySelector("#admin-product-list");
  document.querySelector("#admin-product-count").textContent = `(${products.length})`;
  list.replaceChildren();
  if (products.length === 0) {
    list.append(createTextElement("p", "admin-empty", "Hələ məhsul əlavə edilməyib."));
    return;
  }

  products.forEach(product => {
    const row = document.createElement("div");
    row.className = "admin-product-row";
    const image = document.createElement("img");
    image.src = product.image;
    image.alt = "";
    const details = createTextElement("span", "admin-product-details", product.name);
    details.append(createTextElement("small", "", `${product.category} · ${product.price || "Sifarişlə"}`));
    const actions = document.createElement("div");
    actions.className = "admin-product-actions";
    const edit = createTextElement("button", "edit-product", "Dəyiş");
    edit.type = "button";
    edit.setAttribute("aria-label", `${product.name} məhsulunu dəyiş`);
    edit.addEventListener("click", () => beginProductEdit(product));
    const remove = createTextElement("button", "delete-product", "Sil");
    remove.type = "button";
    remove.setAttribute("aria-label", `${product.name} məhsulunu sil`);
    remove.addEventListener("click", async () => {
      if (!window.confirm(`${product.name} məhsulunu silmək istəyirsiniz?`)) return;
      try {
        await apiRequest(`/api/admin/products/${encodeURIComponent(product.id)}`, { method: "DELETE" });
        products = products.filter(item => item.id !== product.id);
        if (editingProductId === product.id) resetProductForm();
        productMessage.textContent = "";
        renderAll();
      } catch (error) {
        showAdminError(error, productMessage);
      }
    });
    actions.append(edit, remove);
    row.append(image, details, actions);
    list.append(row);
  });
}

function renderAdminOrders(orders) {
  adminOrderList.replaceChildren();
  if (orders.length === 0) {
    adminOrderList.append(createTextElement("p", "admin-empty", "Hələ sifariş sorğusu yoxdur."));
    return;
  }

  orders.forEach(order => {
    const card = document.createElement("article");
    card.className = "admin-order-card";
    const heading = document.createElement("div");
    heading.className = "admin-order-header";
    const orderNumber = typeof order.id === "string" ? order.id.slice(0, 8).toUpperCase() : "";
    heading.append(createTextElement("h4", "", `Sifariş #${orderNumber}`));
    const createdAt = new Date(order.createdAt);
    const date = createTextElement(
      "time",
      "admin-order-date",
      Number.isNaN(createdAt.valueOf()) ? "" : createdAt.toLocaleString("az-AZ", { dateStyle: "medium", timeStyle: "short" })
    );
    if (!Number.isNaN(createdAt.valueOf())) date.dateTime = createdAt.toISOString();
    heading.append(date);
    card.append(
      heading,
      createTextElement(
        "p",
        "admin-order-status",
        order.status === "whatsapp_pending"
          ? "Sorğu qeydə alınıb · WhatsApp mesajının göndərilməsi təsdiqlənməyib."
          : `Status: ${order.status}`
      ),
      createTextElement("p", "admin-order-customer", `${order.firstName} ${order.lastName}`)
    );

    const contact = document.createElement("p");
    contact.className = "admin-order-customer";
    const phone = document.createElement("a");
    phone.className = "admin-order-phone";
    phone.href = `tel:${order.phone.replace(/\D/g, "")}`;
    phone.textContent = order.phone;
    contact.append(phone);
    card.append(contact, createTextElement("p", "admin-order-address", `Ünvan: ${order.address}`));

    if (Number.isFinite(order.latitude) && Number.isFinite(order.longitude)) {
      const mapLink = document.createElement("a");
      mapLink.className = "admin-order-map";
      mapLink.href = `https://www.google.com/maps/search/?api=1&query=${order.latitude},${order.longitude}`;
      mapLink.target = "_blank";
      mapLink.rel = "noopener noreferrer";
      mapLink.textContent = "Google Maps-də məkanı aç ↗";
      card.append(mapLink);
    }

    const items = document.createElement("ul");
    items.className = "admin-order-items";
    order.items.forEach(item => {
      items.append(createTextElement("li", "", `${item.name} × ${item.quantity} — ${item.price}`));
    });
    card.append(items);
    if (order.notes) card.append(createTextElement("p", "admin-order-notes", `Qeyd: ${order.notes}`));
    adminOrderList.append(card);
  });
}

async function loadAdminOrders() {
  ordersMessage.textContent = "";
  adminOrderList.replaceChildren(createTextElement("p", "admin-empty", "Sifarişlər yüklənir..."));
  try {
    const result = await apiRequest("/api/admin/orders");
    if (!Array.isArray(result.orders)) throw new Error("Sifariş tarixçəsi serverdən düzgün alınmadı.");
    renderAdminOrders(result.orders);
  } catch (error) {
    adminOrderList.replaceChildren();
    showAdminError(error, ordersMessage);
  }
}

function renderCart() {
  const itemsContainer = document.querySelector("#cart-items");
  const cartMessage = document.querySelector("#cart-message");
  itemsContainer.replaceChildren();
  if (catalogLoaded) {
    const availableIds = new Set(products.map(product => product.id));
    const validCart = cart.filter(item => availableIds.has(item.productId));
    if (validCart.length !== cart.length) saveCart(validCart);
  }

  const totalQuantity = cart.reduce((total, item) => total + item.quantity, 0);
  document.querySelector("#cart-count").textContent = String(totalQuantity);
  document.querySelector("#checkout-open").disabled = !catalogLoaded || cart.length === 0;
  const visibleItems = catalogLoaded
    ? cart.map(item => ({ item, product: products.find(product => product.id === item.productId) })).filter(entry => entry.product)
    : [];
  if (visibleItems.length === 0) {
    const message = catalogLoaded
      ? "Səbətiniz hələ boşdur. Kolleksiyadan məhsul seçin."
      : "Məhsullar yükləndikdən sonra səbətə baxa bilərsiniz.";
    itemsContainer.append(createTextElement("p", "cart-empty", message));
    return;
  }

  visibleItems.forEach(({ item, product }) => {
    const row = document.createElement("div");
    row.className = "cart-row";
    const image = document.createElement("img");
    image.src = product.image;
    image.alt = "";
    const details = createTextElement("div", "cart-product-details", product.name);
    details.append(createTextElement("small", "", product.price || "Sifarişlə"));
    const controls = document.createElement("div");
    controls.className = "cart-quantity";
    const decrease = createTextElement("button", "", "−");
    decrease.type = "button";
    decrease.dataset.cartAction = "decrease";
    decrease.dataset.productId = product.id;
    decrease.setAttribute("aria-label", `${product.name} sayını azalt`);
    const quantity = createTextElement("span", "", String(item.quantity));
    const increase = createTextElement("button", "", "+");
    increase.type = "button";
    increase.dataset.cartAction = "increase";
    increase.dataset.productId = product.id;
    increase.setAttribute("aria-label", `${product.name} sayını artır`);
    controls.append(decrease, quantity, increase);
    const remove = createTextElement("button", "cart-remove", "Sil");
    remove.type = "button";
    remove.dataset.cartAction = "remove";
    remove.dataset.productId = product.id;
    remove.setAttribute("aria-label", `${product.name} məhsulunu səbətdən sil`);
    row.append(image, details, controls, remove);
    itemsContainer.append(row);
  });
}

function renderAll() {
  renderProducts();
  renderAdminProducts();
  renderCart();
}

function openProduct(product) {
  const image = document.querySelector("#detail-image");
  image.classList.remove("is-unavailable");
  image.onerror = () => {
    image.onerror = null;
    image.removeAttribute("src");
    image.classList.add("is-unavailable");
  };
  image.src = product.image;
  image.alt = product.name;
  document.querySelector("#detail-category").textContent = product.category.toUpperCase();
  document.querySelector("#detail-name").textContent = product.name;
  document.querySelector("#detail-description").textContent = product.description;
  document.querySelector("#detail-price").textContent = product.price || "Sifarişlə";
  document.querySelector("#detail-add").dataset.productId = product.id;
  productDialog.showModal();
}

function showToast(message) {
  const toast = document.querySelector("#site-toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimeoutId);
  toastTimeoutId = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

function addToCart(product) {
  const existing = cart.find(item => item.productId === product.id);
  const nextCart = existing
    ? cart.map(item => item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item)
    : [...cart, { productId: product.id, quantity: 1 }];
  if (saveCart(nextCart)) {
    renderCart();
    showToast(`${product.name} səbətə əlavə edildi.`);
  }
}

function beginProductEdit(product) {
  releaseUploadPreview();
  editingProductId = product.id;
  imageInput.value = "";
  productForm.elements.name.value = product.name;
  productForm.elements.category.value = product.category;
  productForm.elements.description.value = product.description;
  productForm.elements.price.value = product.price === "Sifarişlə" ? "" : product.price;
  imageInput.required = false;
  uploadTitle.textContent = "Yeni şəkil seçməsəniz mövcud şəkil qalacaq";
  uploadPreview.src = product.image;
  uploadPreview.hidden = false;
  document.querySelector("#product-submit").firstChild.textContent = "Dəyişiklikləri saxla ";
  document.querySelector("#product-cancel-edit").hidden = false;
  productMessage.textContent = "";
  productForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetProductForm() {
  releaseUploadPreview();
  editingProductId = null;
  productForm.reset();
  imageInput.required = true;
  uploadTitle.textContent = "JPG şəkli seçin";
  uploadPreview.removeAttribute("src");
  uploadPreview.hidden = true;
  document.querySelector("#product-submit").firstChild.textContent = "Məhsulu əlavə et ";
  document.querySelector("#product-cancel-edit").hidden = true;
}

function releaseUploadPreview() {
  if (uploadPreviewUrl) {
    URL.revokeObjectURL(uploadPreviewUrl);
    uploadPreviewUrl = null;
  }
}

function releaseHeroPreview() {
  if (heroPreviewUrl) {
    URL.revokeObjectURL(heroPreviewUrl);
    heroPreviewUrl = null;
  }
}

function readCompressedJpeg(file, maxSide = 1400) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Şəkil faylını oxumaq mümkün olmadı."));
    reader.onload = () => {
      const source = new Image();
      source.onerror = () => reject(new Error("Şəkil faylı açıla bilmədi."));
      source.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(source.naturalWidth, source.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(source.naturalWidth * scale);
        canvas.height = Math.round(source.naturalHeight * scale);
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Şəkli emal etmək mümkün olmadı."));
          return;
        }
        context.drawImage(source, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => {
          if (blob) resolve(blob);
          else reject(new Error("Şəkli JPEG formatına çevirmək mümkün olmadı."));
        }, "image/jpeg", 0.82);
      };
      source.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function showAdminError(error, target) {
  target.style.color = "";
  target.textContent = error.message;
  if (error.status === 401) {
    adminWorkspace.hidden = true;
    adminLoginPanel.hidden = false;
    adminLoginMessage.textContent = error.message;
  }
}

function setAdminAuthenticated(authenticated) {
  adminLoginPanel.hidden = authenticated;
  adminWorkspace.hidden = !authenticated;
  if (authenticated) {
    adminLoginMessage.textContent = "";
    populateSettingsForm();
    renderAdminProducts();
    loadAdminOrders();
  }
}

async function openAdminPanel() {
  adminDialog.showModal();
  adminLoginMessage.textContent = "";
  settingsMessage.textContent = "";
  productMessage.textContent = "";
  heroImageMessage.textContent = "";
  try {
    const result = await apiRequest("/api/admin/session");
    setAdminAuthenticated(result.authenticated);
    if (result.authenticated) {
      await loadSiteData();
      populateSettingsForm();
      document.querySelector("#hero-image-preview").src = siteSettings.heroImageUrl;
    } else {
      adminLoginForm.elements.password.focus();
    }
  } catch (error) {
    setAdminAuthenticated(false);
    adminLoginMessage.textContent = error.message;
  }
}

function initializeMap() {
  const mapElement = document.querySelector("#location-map");
  if (!window.L) {
    mapElement.textContent = "Xəritəni yükləmək mümkün olmadı. Ünvanı yazıb sifarişi davam etdirə bilərsiniz.";
    mapElement.classList.add("map-unavailable");
    return;
  }
  mapInstance = window.L.map(mapElement).setView([40.4093, 49.8671], 12);
  window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(mapInstance);
  mapInstance.on("click", event => selectLocation(event.latlng.lat, event.latlng.lng));
  window.setTimeout(() => mapInstance.invalidateSize(), 100);
}

function selectLocation(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
  const coordinates = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  document.querySelector("#order-location").value = coordinates;
  const mapLink = document.querySelector("#map-link");
  mapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`;
  mapLink.textContent = `Google Maps-də seçilən yeri aç (${coordinates}) ↗`;
  mapLink.hidden = false;
  if (window.L && mapInstance) {
    const point = [latitude, longitude];
    if (locationMarker) locationMarker.setLatLng(point);
    else locationMarker = window.L.marker(point).addTo(mapInstance);
  }
}

document.querySelector("#admin-open").addEventListener("click", openAdminPanel);
document.querySelector("#admin-close").addEventListener("click", () => {
  adminDialog.close();
  resetProductForm();
});

adminLoginForm.addEventListener("submit", async event => {
  event.preventDefault();
  adminLoginMessage.style.color = "";
  adminLoginMessage.textContent = "";
  const submitButton = adminLoginForm.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    await apiRequest("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: adminLoginForm.elements.password.value })
    });
    adminLoginForm.reset();
    setAdminAuthenticated(true);
    await loadSiteData();
    populateSettingsForm();
    document.querySelector("#hero-image-preview").src = siteSettings.heroImageUrl;
  } catch (error) {
    adminLoginMessage.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

adminLogout.addEventListener("click", async () => {
  try {
    await apiRequest("/api/admin/logout", { method: "POST" });
    setAdminAuthenticated(false);
    adminLoginMessage.textContent = "Admin hesabından çıxış edildi.";
  } catch (error) {
    showAdminError(error, settingsMessage);
  }
});

siteSettingsForm.addEventListener("submit", async event => {
  event.preventDefault();
  settingsMessage.textContent = "";
  settingsMessage.style.color = "";
  const submitButton = siteSettingsForm.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    const settings = Object.fromEntries(new FormData(siteSettingsForm).entries());
    const result = await apiRequest("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings)
    });
    applySiteSettings(result.settings);
    populateSettingsForm();
    settingsMessage.textContent = "Sayt yazıları saxlanıldı.";
    settingsMessage.style.color = "#53684b";
  } catch (error) {
    showAdminError(error, settingsMessage);
  } finally {
    submitButton.disabled = false;
  }
});

heroImageInput.addEventListener("change", () => {
  releaseHeroPreview();
  heroImageMessage.textContent = "";
  heroImageMessage.style.color = "";
  const file = heroImageInput.files[0];
  if (!file) {
    heroImageSave.disabled = true;
    document.querySelector("#hero-image-preview").src = siteSettings.heroImageUrl;
    return;
  }
  if (!["image/jpeg", "image/pjpeg"].includes(file.type)) {
    heroImageMessage.textContent = "Zəhmət olmasa JPG və ya JPEG formatında şəkil seçin.";
    heroImageInput.value = "";
    heroImageSave.disabled = true;
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    heroImageMessage.textContent = "Şəklin ölçüsü 15 MB-dan çox olmamalıdır.";
    heroImageInput.value = "";
    heroImageSave.disabled = true;
    return;
  }
  heroPreviewUrl = URL.createObjectURL(file);
  document.querySelector("#hero-image-preview").src = heroPreviewUrl;
  heroImageSave.disabled = false;
});

heroImageSave.addEventListener("click", async () => {
  const file = heroImageInput.files[0];
  if (!file) return;
  heroImageSave.disabled = true;
  heroImageMessage.style.color = "";
  heroImageMessage.textContent = "Şəkil hazırlanır...";
  try {
    const image = await readCompressedJpeg(file, 1800);
    const body = new FormData();
    body.set("image", image, "hero.jpg");
    const result = await apiRequest("/api/admin/hero", { method: "POST", body });
    applySiteSettings(result.settings);
    heroImageInput.value = "";
    releaseHeroPreview();
    document.querySelector("#hero-image-preview").src = siteSettings.heroImageUrl;
    heroImageMessage.textContent = "Ana səhifə şəkli yeniləndi.";
    heroImageMessage.style.color = "#53684b";
  } catch (error) {
    showAdminError(error, heroImageMessage);
  } finally {
    heroImageSave.disabled = !heroImageInput.files[0];
  }
});

document.querySelector("#hero-image-reset").addEventListener("click", async () => {
  try {
    const result = await apiRequest("/api/admin/hero", { method: "DELETE" });
    heroImageInput.value = "";
    releaseHeroPreview();
    heroImageSave.disabled = true;
    applySiteSettings(result.settings);
    document.querySelector("#hero-image-preview").src = siteSettings.heroImageUrl;
    heroImageMessage.textContent = "İlkin illüstrasiya bərpa olundu.";
    heroImageMessage.style.color = "#53684b";
  } catch (error) {
    showAdminError(error, heroImageMessage);
  }
});

document.querySelectorAll(".filter-chip").forEach(button => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelector(".filter-chip.is-active")?.classList.remove("is-active");
    button.classList.add("is-active");
    renderProducts();
  });
});

imageInput.addEventListener("change", () => {
  productMessage.textContent = "";
  releaseUploadPreview();
  const file = imageInput.files[0];
  if (!file) {
    uploadTitle.textContent = editingProductId ? "Yeni şəkil seçməsəniz mövcud şəkil qalacaq" : "JPG şəkli seçin";
    return;
  }
  uploadTitle.textContent = file.name;
  uploadPreviewUrl = URL.createObjectURL(file);
  uploadPreview.src = uploadPreviewUrl;
  uploadPreview.hidden = false;
});

productForm.addEventListener("submit", async event => {
  event.preventDefault();
  productMessage.textContent = "";
  productMessage.style.color = "";
  const file = imageInput.files[0];
  if (!editingProductId && !file) {
    productMessage.textContent = "Zəhmət olmasa JPG və ya JPEG formatında şəkil seçin.";
    return;
  }
  if (file && !["image/jpeg", "image/pjpeg"].includes(file.type)) {
    productMessage.textContent = "Zəhmət olmasa JPG və ya JPEG formatında şəkil seçin.";
    return;
  }
  if (file && file.size > 15 * 1024 * 1024) {
    productMessage.textContent = "Şəklin ölçüsü 15 MB-dan çox olmamalıdır.";
    return;
  }

  const submitButton = document.querySelector("#product-submit");
  submitButton.disabled = true;
  submitButton.firstChild.textContent = file ? "Şəkil hazırlanır..." : "Saxlanılır...";
  try {
    const body = new FormData(productForm);
    if (file) body.set("image", await readCompressedJpeg(file), "product.jpg");
    else body.delete("image");
    const wasEditing = Boolean(editingProductId);
    const url = wasEditing ? `/api/admin/products/${encodeURIComponent(editingProductId)}` : "/api/admin/products";
    const result = await apiRequest(url, { method: wasEditing ? "PUT" : "POST", body });
    products = wasEditing
      ? products.map(product => product.id === result.product.id ? result.product : product)
      : [result.product, ...products];
    resetProductForm();
    renderAll();
    productMessage.textContent = wasEditing ? "Məhsul məlumatları yeniləndi." : "Məhsul uğurla əlavə edildi.";
    productMessage.style.color = "#53684b";
  } catch (error) {
    showAdminError(error, productMessage);
  } finally {
    submitButton.disabled = false;
    submitButton.firstChild.textContent = editingProductId ? "Dəyişiklikləri saxla " : "Məhsulu əlavə et ";
  }
});

document.querySelector("#product-cancel-edit").addEventListener("click", resetProductForm);
document.querySelector("#product-close").addEventListener("click", () => productDialog.close());

document.querySelector("#detail-add").addEventListener("click", event => {
  const product = products.find(item => item.id === event.currentTarget.dataset.productId);
  if (product) {
    addToCart(product);
    productDialog.close();
  }
});

document.querySelector("#cart-open").addEventListener("click", () => {
  document.querySelector("#cart-message").textContent = "";
  renderCart();
  cartDialog.showModal();
});
document.querySelector("#cart-close").addEventListener("click", () => cartDialog.close());
document.querySelector("#cart-continue").addEventListener("click", () => cartDialog.close());
document.querySelector("#cart-items").addEventListener("click", event => {
  const button = event.target.closest("[data-cart-action]");
  if (!button) return;
  const { cartAction, productId } = button.dataset;
  const item = cart.find(entry => entry.productId === productId);
  if (!item) return;
  if (cartAction === "increase") {
    saveCart(cart.map(entry => entry.productId === productId ? { ...entry, quantity: entry.quantity + 1 } : entry));
  } else if (cartAction === "decrease" && item.quantity > 1) {
    saveCart(cart.map(entry => entry.productId === productId ? { ...entry, quantity: entry.quantity - 1 } : entry));
  } else {
    saveCart(cart.filter(entry => entry.productId !== productId));
  }
  renderCart();
});

document.querySelector("#checkout-open").addEventListener("click", () => {
  if (cart.length === 0) return;
  cartDialog.close();
  document.querySelector("#checkout-message").textContent = "";
  checkoutDialog.showModal();
  window.setTimeout(() => {
    if (!mapInstance) initializeMap();
    else mapInstance.invalidateSize();
  }, 100);
});
document.querySelector("#checkout-close").addEventListener("click", () => checkoutDialog.close());
document.querySelector("#locate-me").addEventListener("click", () => {
  if (!navigator.geolocation) {
    document.querySelector("#checkout-message").textContent = "Bu brauzerdə məkan təyin etmək mümkün deyil. Xəritədə nöqtə seçə bilərsiniz.";
    return;
  }
  const message = document.querySelector("#checkout-message");
  message.style.color = "";
  message.textContent = "Məkanınız müəyyən edilir...";
  navigator.geolocation.getCurrentPosition(
    position => {
      selectLocation(position.coords.latitude, position.coords.longitude);
      if (mapInstance) mapInstance.setView([position.coords.latitude, position.coords.longitude], 16);
      message.style.color = "#53684b";
      message.textContent = "Məkan seçildi. Dəqiq ünvanı da daxil edin.";
    },
    error => {
      console.warn("Məkan müəyyən edilmədi:", error.message);
      message.style.color = "";
      message.textContent = "Məkanı almaq mümkün olmadı. Xəritədə nöqtəni özünüz seçə bilərsiniz.";
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
});

checkoutForm.addEventListener("submit", async event => {
  event.preventDefault();
  const messageElement = document.querySelector("#checkout-message");
  messageElement.style.color = "";
  if (!checkoutForm.reportValidity()) return;
  if (!catalogLoaded || cart.length === 0) {
    messageElement.textContent = "Səbətinizdə sifariş üçün məhsul yoxdur.";
    return;
  }

  const formData = new FormData(checkoutForm);
  const phone = formData.get("phone").trim();
  const phoneDigits = phone.replace(/\D/g, "");
  if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    messageElement.textContent = "Telefon nömrəsini düzgün daxil edin.";
    checkoutForm.elements.phone.focus();
    return;
  }

  const submitButton = checkoutForm.querySelector('[type="submit"]');
  submitButton.disabled = true;
  const chatWindow = window.open("about:blank", "_blank");
  if (chatWindow) chatWindow.opener = null;
  const location = formData.get("location").trim();
  const notes = formData.get("notes").trim();
  try {
    const result = await apiRequest("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: formData.get("firstName").trim(),
        lastName: formData.get("lastName").trim(),
        phone,
        address: formData.get("address").trim(),
        location,
        notes,
        items: cart.map(item => ({ productId: item.productId, quantity: item.quantity }))
      })
    });
    if (!result.order || typeof result.order.id !== "string") {
      throw new Error("Sifariş qeydə alındı, amma nömrəsini almaq mümkün olmadı. Bizneslə əlaqə saxlayın.");
    }

    const orderLines = cart.map(item => {
      const product = products.find(entry => entry.id === item.productId);
      return product ? `• ${product.name} × ${item.quantity} — ${product.price || "Sifarişlə"}` : null;
    }).filter(Boolean);
    const message = [
      `Salam, ${siteSettings.brandName} Handmade! Sifariş vermək istəyirəm.`,
      `Sifariş nömrəsi: ${result.order.id.slice(0, 8).toUpperCase()}`,
      "",
      "MƏHSULLAR:",
      ...orderLines,
      "",
      `Ad: ${formData.get("firstName").trim()}`,
      `Soyad: ${formData.get("lastName").trim()}`,
      `Telefon: ${phone}`,
      `Çatdırılma ünvanı: ${formData.get("address").trim()}`,
      `Xəritə məkanı: ${location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}` : "Seçilməyib"}`,
      `Xüsusi qeyd: ${notes || "Yoxdur"}`
    ].join("\n");
    const whatsappUrl = `https://wa.me/${siteSettings.whatsappNumber}?text=${encodeURIComponent(message)}`;
    let opened = Boolean(chatWindow && !chatWindow.closed);
    if (opened) {
      try {
        chatWindow.location.href = whatsappUrl;
      } catch (error) {
        console.error("WhatsApp pəncərəsi açıla bilmədi:", error);
        chatWindow.close();
        opened = false;
      }
    }
    messageElement.style.color = "#53684b";
    messageElement.textContent = `Sifariş #${result.order.id.slice(0, 8).toUpperCase()} tarixçəyə yazıldı. ${
      opened ? "WhatsApp-da mesajı göndərin." : "WhatsApp pəncərəsi açılmadı: "
    }`;
    if (!opened) {
      const retryLink = document.createElement("a");
      retryLink.href = whatsappUrl;
      retryLink.target = "_blank";
      retryLink.rel = "noopener noreferrer";
      retryLink.textContent = "WhatsApp-ı aç";
      messageElement.append(retryLink);
    }
  } catch (error) {
    if (chatWindow && !chatWindow.closed) chatWindow.close();
    messageElement.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector("#orders-refresh").addEventListener("click", loadAdminOrders);

adminDialog.addEventListener("click", event => {
  if (event.target === adminDialog) {
    adminDialog.close();
    resetProductForm();
  }
});
cartDialog.addEventListener("click", event => {
  if (event.target === cartDialog) cartDialog.close();
});
checkoutDialog.addEventListener("click", event => {
  if (event.target === checkoutDialog) checkoutDialog.close();
});
productDialog.addEventListener("click", event => {
  if (event.target === productDialog) productDialog.close();
});

renderCart();
loadSiteData();
