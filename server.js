const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const helmet = require("helmet");
const multer = require("multer");
const { Pool } = require("pg");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, "data"));
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const DATA_FILE = path.join(DATA_DIR, "site-data.json");
const SESSION_COOKIE = "nh_admin_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const SESSION_SECRET = process.env.SESSION_SECRET || "";
const DATABASE_URL = process.env.DATABASE_URL || "";
const orderPool = DATABASE_URL ? new Pool({ connectionString: DATABASE_URL, max: 5 }) : null;

class InputError extends Error {}

if (ADMIN_PASSWORD.length < 12) {
  throw new Error("Set ADMIN_PASSWORD to a unique password at least 12 characters long.");
}
if (SESSION_SECRET.length < 32) {
  throw new Error("Set SESSION_SECRET to a random secret at least 32 characters long.");
}

app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      imgSrc: ["'self'", "data:", "blob:", "https://*.tile.openstreetmap.org"],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'", "https://unpkg.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://unpkg.com"]
    }
  }
}));
app.use(express.json({ limit: "64kb" }));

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
  heroImageUrl: "/assets/crochet-bag.svg",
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
  footerTagline: "Sevgi ilə, Bakıda hazırlanıb."
};

const SETTING_LIMITS = {
  brandName: 60,
  heroEyebrow: 100,
  heroTitle: 80,
  heroAccent: 80,
  heroDescription: 400,
  heroButton: 50,
  heroNote: 120,
  heroCaption: 70,
  heroCaptionSubtitle: 80,
  collectionEyebrow: 100,
  collectionTitle: 80,
  collectionAccent: 60,
  collectionDescription: 250,
  aboutEyebrow: 100,
  aboutTitle: 80,
  aboutTitlePrefix: 60,
  aboutAccent: 60,
  aboutDescription: 700,
  aboutImageCaption: 100,
  aboutLink: 60,
  contactEyebrow: 100,
  contactTitle: 80,
  contactAccent: 80,
  contactDescription: 300,
  contactButton: 50,
  footerTagline: 120
};

const VALID_CATEGORIES = new Set(["Çantalar", "Aksesuarlar"]);
let siteData;
let writeQueue = Promise.resolve();

if (orderPool) {
  orderPool.on("error", error => console.error("PostgreSQL bağlantı xətası:", error.message));
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    if (file.mimetype !== "image/jpeg" && file.mimetype !== "image/pjpeg") {
      callback(new InputError("Only JPG or JPEG images are allowed."));
      return;
    }
    callback(null, true);
  }
});

function createDefaultData() {
  return { settings: { ...DEFAULT_SETTINGS }, products: [], revokedSessions: [] };
}

async function initializeStorage() {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  try {
    const saved = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.products)) {
      throw new Error("The saved site data has an invalid format.");
    }
    siteData = {
      settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
      products: parsed.products,
      revokedSessions: Array.isArray(parsed.revokedSessions)
        ? parsed.revokedSessions.filter(item => item && typeof item.id === "string" && Number.isFinite(item.expiresAt))
        : []
    };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    siteData = createDefaultData();
    await writeDataFile(siteData);
  }
}

async function writeDataFile(data) {
  const temporaryFile = `${DATA_FILE}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(temporaryFile, JSON.stringify(data, null, 2), { mode: 0o600 });
  await fs.rename(temporaryFile, DATA_FILE);
}

async function initializeOrdersDatabase() {
  if (!orderPool) {
    console.warn("DATABASE_URL təyin edilməyib; sifariş tarixçəsi aktiv deyil.");
    return;
  }
  await orderPool.query(`
    CREATE TABLE IF NOT EXISTS nh_orders (
      id UUID PRIMARY KEY,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      latitude DOUBLE PRECISION,
      longitude DOUBLE PRECISION,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'whatsapp_pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS nh_orders_created_at_idx ON nh_orders (created_at DESC);
    CREATE TABLE IF NOT EXISTS nh_order_items (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      order_id UUID NOT NULL REFERENCES nh_orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      category TEXT NOT NULL,
      price TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99)
    );
  `);
}

function updateData(change) {
  const operation = writeQueue.then(async () => {
    const next = structuredClone(siteData);
    const result = change(next);
    await writeDataFile(next);
    siteData = next;
    return result;
  });
  writeQueue = operation.catch(() => undefined);
  return operation;
}

function getCookie(req, name) {
  const prefix = `${name}=`;
  const cookie = (req.headers.cookie || "").split(";").map(part => part.trim()).find(part => part.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : "";
}

function createSessionToken() {
  const payload = Buffer.from(JSON.stringify({
    id: crypto.randomUUID(),
    expiresAt: Date.now() + SESSION_TTL_MS
  })).toString("base64url");
  const signature = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function getValidSession(req) {
  try {
    const token = getCookie(req, SESSION_COOKIE);
    const [payload, signature, extra] = token.split(".");
    if (!payload || !signature || extra) return null;
    const expected = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest();
    const actual = Buffer.from(signature, "base64url");
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const isRevoked = siteData.revokedSessions.some(item => item.id === session.id);
    return session.id && Number.isFinite(session.expiresAt) && session.expiresAt > Date.now() && !isRevoked
      ? session
      : null;
  } catch {
    return null;
  }
}

function isAdminSessionValid(req) {
  return getValidSession(req) !== null;
}

function requireAdmin(req, res, next) {
  if (!isAdminSessionValid(req)) {
    res.status(401).json({ error: "Admin girişiniz bitib. Yenidən daxil olun." });
    return;
  }
  next();
}

function verifySameOrigin(req, res, next) {
  const origin = req.get("origin");
  if (!origin) {
    next();
    return;
  }
  try {
    if (new URL(origin).origin !== `${req.protocol}://${req.get("host")}`) {
      res.status(403).json({ error: "Bu sorğu qəbul edilmədi." });
      return;
    }
  } catch {
    res.status(403).json({ error: "Sorğunun mənbəyi yoxlanıla bilmədi." });
    return;
  }
  next();
}

function passwordMatches(candidate) {
  const supplied = crypto.createHash("sha256").update(candidate, "utf8").digest();
  const configured = crypto.createHash("sha256").update(ADMIN_PASSWORD, "utf8").digest();
  return crypto.timingSafeEqual(supplied, configured);
}

function validateSettings(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new InputError("Sayt yazılarının formatı yanlışdır.");
  }
  const settings = { ...siteData.settings };
  for (const [field, maxLength] of Object.entries(SETTING_LIMITS)) {
    const value = input[field];
    if (typeof value !== "string" || value.trim().length === 0 || value.length > maxLength) {
      throw new InputError(`“${field}” sahəsi boş ola bilməz və ${maxLength} simvoldan qısa olmalıdır.`);
    }
    settings[field] = value.trim();
  }
  const phone = typeof input.whatsappNumber === "string" ? input.whatsappNumber.replace(/\D/g, "") : "";
  if (phone.length < 8 || phone.length > 15) {
    throw new InputError("WhatsApp nömrəsini ölkə kodu ilə düzgün daxil edin.");
  }
  settings.whatsappNumber = phone;
  return settings;
}

function validateProduct(fields) {
  const name = typeof fields.name === "string" ? fields.name.trim() : "";
  const description = typeof fields.description === "string" ? fields.description.trim() : "";
  const category = typeof fields.category === "string" ? fields.category : "";
  const price = typeof fields.price === "string" ? fields.price.trim() : "";
  if (!name || name.length > 70) throw new InputError("Məhsulun adını düzgün daxil edin.");
  if (!description || description.length > 320) throw new InputError("Məhsul təsvirini düzgün daxil edin.");
  if (!VALID_CATEGORIES.has(category)) throw new InputError("Məhsul kateqoriyası yanlışdır.");
  if (price.length > 30) throw new InputError("Qiymət 30 simvoldan uzun ola bilməz.");
  return { name, description, category, price: price || "Sifarişlə" };
}

function validateOrder(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new InputError("Sifariş məlumatlarının formatı yanlışdır.");
  }
  const firstName = typeof input.firstName === "string" ? input.firstName.trim() : "";
  const lastName = typeof input.lastName === "string" ? input.lastName.trim() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const address = typeof input.address === "string" ? input.address.trim() : "";
  const notes = typeof input.notes === "string" ? input.notes.trim() : "";
  if ((input.notes !== undefined && typeof input.notes !== "string") ||
      (input.location !== undefined && typeof input.location !== "string")) {
    throw new InputError("Qeyd və məkan məlumatlarının formatı yanlışdır.");
  }
  const phoneDigits = phone.replace(/\D/g, "");
  if (!firstName || firstName.length > 60 || !lastName || lastName.length > 60) {
    throw new InputError("Ad və soyadı düzgün daxil edin.");
  }
  if (phone.length > 24 || phoneDigits.length < 7 || phoneDigits.length > 15) {
    throw new InputError("Telefon nömrəsini düzgün daxil edin.");
  }
  if (!address || address.length > 300 || notes.length > 500) {
    throw new InputError("Çatdırılma ünvanı və qeydi düzgün daxil edin.");
  }
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 30) {
    throw new InputError("Sifarişdə məhsul yoxdur və ya məhsul sayı həddən artıqdır.");
  }

  const seenProductIds = new Set();
  const items = input.items.map(item => {
    const productId = typeof item?.productId === "string" ? item.productId : "";
    const quantity = item?.quantity;
    if (!productId || productId.length > 64 || seenProductIds.has(productId) ||
        !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new InputError("Səbətdəki məhsul məlumatları yanlışdır.");
    }
    seenProductIds.add(productId);
    const product = siteData.products.find(entry => entry.id === productId);
    if (!product) {
      throw new InputError("Məhsullardan biri artıq mövcud deyil. Səbəti yeniləyib təkrar yoxlayın.");
    }
    return {
      productId,
      productName: product.name,
      category: product.category,
      price: product.price || "Sifarişlə",
      quantity
    };
  });

  let latitude = null;
  let longitude = null;
  if (typeof input.location === "string" && input.location.trim()) {
    const coordinates = input.location.split(",").map(value => Number(value.trim()));
    if (coordinates.length !== 2 ||
        !Number.isFinite(coordinates[0]) || coordinates[0] < -90 || coordinates[0] > 90 ||
        !Number.isFinite(coordinates[1]) || coordinates[1] < -180 || coordinates[1] > 180) {
      throw new InputError("Xəritədə seçilmiş məkan düzgün deyil.");
    }
    [latitude, longitude] = coordinates;
  }

  return {
    id: crypto.randomUUID(),
    firstName,
    lastName,
    phone,
    address,
    latitude,
    longitude,
    notes,
    items
  };
}

async function saveOrder(order) {
  const client = await orderPool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO nh_orders (id, first_name, last_name, phone, address, latitude, longitude, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING created_at`,
      [order.id, order.firstName, order.lastName, order.phone, order.address, order.latitude, order.longitude, order.notes]
    );
    for (const item of order.items) {
      await client.query(
        `INSERT INTO nh_order_items (order_id, product_id, product_name, category, price, quantity)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [order.id, item.productId, item.productName, item.category, item.price, item.quantity]
      );
    }
    await client.query("COMMIT");
    return { id: order.id, createdAt: result.rows[0].created_at };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Sifariş tranzaksiyasını geri qaytarmaq mümkün olmadı:", rollbackError.message);
    }
    throw error;
  } finally {
    client.release();
  }
}

function validateJpeg(file) {
  if (!file || file.buffer.length < 4 ||
      file.buffer[0] !== 0xff || file.buffer[1] !== 0xd8 || file.buffer[2] !== 0xff) {
    throw new InputError("Yüklənən fayl etibarlı JPG şəkli deyil.");
  }
}

async function saveUploadedImage(file) {
  validateJpeg(file);
  const filename = `${crypto.randomUUID()}.jpg`;
  await fs.writeFile(path.join(UPLOADS_DIR, filename), file.buffer, { flag: "wx", mode: 0o600 });
  return `/uploads/${filename}`;
}

async function removeUploadedImage(imageUrl) {
  if (typeof imageUrl !== "string" || !/^\/uploads\/[0-9a-f-]{36}\.jpg$/i.test(imageUrl)) return;
  await fs.unlink(path.join(UPLOADS_DIR, path.basename(imageUrl)));
}

function publicImagePath(value) {
  return typeof value === "string" && value.startsWith("/uploads/")
    ? value
    : "/assets/crochet-bag.svg";
}

function publicSiteData() {
  return {
    settings: { ...siteData.settings, heroImageUrl: publicImagePath(siteData.settings.heroImageUrl) },
    products: siteData.products.map(product => ({ ...product, image: publicImagePath(product.image) }))
  };
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Çox sayda giriş cəhdi oldu. Bir az sonra yenidən yoxlayın." }
});

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Çox sayda sifariş cəhdi oldu. Bir az sonra yenidən yoxlayın." }
});

app.post("/api/admin/login", verifySameOrigin, loginLimiter, (req, res) => {
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!password || password.length > 1024 || !passwordMatches(password)) {
    res.status(401).json({ error: "Parol yanlışdır." });
    return;
  }
  res.cookie(SESSION_COOKIE, createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_TTL_MS
  });
  res.json({ authenticated: true });
});

app.get("/api/admin/session", (req, res) => {
  res.set("Cache-Control", "no-store").json({ authenticated: isAdminSessionValid(req) });
});

app.post("/api/admin/logout", verifySameOrigin, requireAdmin, (_req, res) => {
  const session = getValidSession(_req);
  updateData(data => {
    const now = Date.now();
    data.revokedSessions = data.revokedSessions.filter(item => item.expiresAt > now);
    data.revokedSessions.push({ id: session.id, expiresAt: session.expiresAt });
  }).then(() => {
    res.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/"
    });
    res.json({ authenticated: false });
  }).catch(error => {
    console.error("Admin sessiyasını bağlamaq mümkün olmadı:", error);
    res.status(500).json({ error: "Admin sessiyasını bağlamaq mümkün olmadı." });
  });
});

app.get("/api/site", (_req, res) => {
  res.set("Cache-Control", "no-store").json(publicSiteData());
});

app.post("/api/orders", verifySameOrigin, orderLimiter, async (req, res, next) => {
  if (!orderPool) {
    res.status(503).json({ error: "Sifariş tarixçəsi üçün PostgreSQL bağlantısı qurulmayıb." });
    return;
  }
  try {
    const order = validateOrder(req.body);
    const savedOrder = await saveOrder(order);
    res.status(201).json({
      order: {
        ...savedOrder,
        status: "whatsapp_pending"
      }
    });
  } catch (error) {
    if (error instanceof InputError) {
      res.status(400).json({ error: error.message });
      return;
    }
    next(error);
  }
});

app.get("/api/admin/orders", requireAdmin, async (_req, res, next) => {
  if (!orderPool) {
    res.status(503).json({ error: "Sifariş tarixçəsi üçün PostgreSQL bağlantısı qurulmayıb." });
    return;
  }
  try {
    const result = await orderPool.query(`
      SELECT o.id, o.first_name AS "firstName", o.last_name AS "lastName",
        o.phone, o.address, o.latitude, o.longitude, o.notes, o.status,
        o.created_at AS "createdAt",
        COALESCE(items.products, '[]'::json) AS items
      FROM nh_orders o
      LEFT JOIN LATERAL (
        SELECT json_agg(json_build_object(
          'productId', i.product_id,
          'name', i.product_name,
          'category', i.category,
          'price', i.price,
          'quantity', i.quantity
        ) ORDER BY i.id) AS products
        FROM nh_order_items i
        WHERE i.order_id = o.id
      ) items ON true
      ORDER BY o.created_at DESC
      LIMIT 100
    `);
    res.set("Cache-Control", "no-store").json({ orders: result.rows });
  } catch (error) {
    next(error);
  }
});

app.put("/api/admin/settings", verifySameOrigin, requireAdmin, async (req, res, next) => {
  try {
    const settings = validateSettings(req.body);
    await updateData(data => {
      data.settings = { ...data.settings, ...settings };
    });
    res.json({ settings: { ...siteData.settings } });
  } catch (error) {
    if (error instanceof InputError) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (error instanceof SyntaxError) {
      res.status(400).json({ error: "Göndərilən məlumatın formatı yanlışdır." });
      return;
    }
    next(error);
  }
});

app.post("/api/admin/hero", verifySameOrigin, requireAdmin, upload.single("image"), async (req, res, next) => {
  let uploadedPath = "";
  try {
    if (!req.file) {
      res.status(400).json({ error: "JPG şəkli seçin." });
      return;
    }
    uploadedPath = await saveUploadedImage(req.file);
    const previousPath = siteData.settings.heroImageUrl;
    await updateData(data => {
      data.settings.heroImageUrl = uploadedPath;
    });
    if (previousPath !== uploadedPath) await removeUploadedImage(previousPath).catch(error => {
      if (error.code !== "ENOENT") console.error("Köhnə əsas şəkil silinmədi:", error);
    });
    res.json({ settings: { ...siteData.settings } });
  } catch (error) {
    if (uploadedPath) await removeUploadedImage(uploadedPath).catch(cleanupError => console.error("Yüklənmiş şəkil təmizlənmədi:", cleanupError));
    next(error);
  }
});

app.delete("/api/admin/hero", verifySameOrigin, requireAdmin, async (_req, res, next) => {
  try {
    const previousPath = siteData.settings.heroImageUrl;
    await updateData(data => {
      data.settings.heroImageUrl = DEFAULT_SETTINGS.heroImageUrl;
    });
    if (previousPath !== DEFAULT_SETTINGS.heroImageUrl) await removeUploadedImage(previousPath).catch(error => {
      if (error.code !== "ENOENT") console.error("Əvvəlki əsas şəkil silinmədi:", error);
    });
    res.json({ settings: { ...siteData.settings } });
  } catch (error) {
    next(error);
  }
});

app.post("/api/admin/products", verifySameOrigin, requireAdmin, upload.single("image"), async (req, res, next) => {
  let uploadedPath = "";
  try {
    if (!req.file) {
      res.status(400).json({ error: "Məhsul üçün JPG şəkli seçin." });
      return;
    }
    const fields = validateProduct(req.body);
    uploadedPath = await saveUploadedImage(req.file);
    const product = { id: crypto.randomUUID(), ...fields, image: uploadedPath, tag: "TOXUNMA ƏL İŞİ" };
    await updateData(data => {
      data.products.unshift(product);
    });
    res.status(201).json({ product: { ...product } });
  } catch (error) {
    if (uploadedPath) await removeUploadedImage(uploadedPath).catch(cleanupError => console.error("Yüklənmiş məhsul şəkli təmizlənmədi:", cleanupError));
    next(error);
  }
});

app.put("/api/admin/products/:id", verifySameOrigin, requireAdmin, upload.single("image"), async (req, res, next) => {
  let uploadedPath = "";
  try {
    const currentProduct = siteData.products.find(product => product.id === req.params.id);
    if (!currentProduct) {
      res.status(404).json({ error: "Məhsul tapılmadı." });
      return;
    }
    const fields = validateProduct(req.body);
    if (req.file) uploadedPath = await saveUploadedImage(req.file);
    const product = {
      ...currentProduct,
      ...fields,
      image: uploadedPath || currentProduct.image
    };
    await updateData(data => {
      data.products = data.products.map(item => item.id === product.id ? product : item);
    });
    if (uploadedPath && currentProduct.image !== uploadedPath) await removeUploadedImage(currentProduct.image).catch(error => {
      if (error.code !== "ENOENT") console.error("Əvvəlki məhsul şəkli silinmədi:", error);
    });
    res.json({ product: { ...product } });
  } catch (error) {
    if (uploadedPath) await removeUploadedImage(uploadedPath).catch(cleanupError => console.error("Yeni məhsul şəkli təmizlənmədi:", cleanupError));
    next(error);
  }
});

app.delete("/api/admin/products/:id", verifySameOrigin, requireAdmin, async (req, res, next) => {
  try {
    const currentProduct = siteData.products.find(product => product.id === req.params.id);
    if (!currentProduct) {
      res.status(404).json({ error: "Məhsul tapılmadı." });
      return;
    }
    await updateData(data => {
      data.products = data.products.filter(product => product.id !== req.params.id);
    });
    await removeUploadedImage(currentProduct.image).catch(error => {
      if (error.code !== "ENOENT") console.error("Məhsul şəkli silinmədi:", error);
    });
    res.json({ deleted: true });
  } catch (error) {
    next(error);
  }
});

app.use("/uploads", express.static(UPLOADS_DIR, {
  dotfiles: "deny",
  fallthrough: true,
  index: false,
  immutable: true,
  maxAge: "1y"
}));

const publicFiles = new Map([
  ["/", "index.html"],
  ["/index.html", "index.html"],
  ["/styles.css", "styles.css"],
  ["/app.js", "app.js"],
  ["/assets/crochet-bag.svg", path.join("assets", "crochet-bag.svg")]
]);
for (const [route, filename] of publicFiles) {
  app.get(route, (_req, res) => res.sendFile(path.join(__dirname, filename)));
}

app.use((_req, res) => {
  res.status(404).json({ error: "Səhifə tapılmadı." });
});

app.use((error, _req, res, _next) => {
  if (error instanceof InputError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error.type === "entity.parse.failed") {
    res.status(400).json({ error: "Göndərilən məlumatın formatı yanlışdır." });
    return;
  }
  if (error.type === "entity.too.large") {
    res.status(413).json({ error: "Göndərilən məlumat çox böyükdür." });
    return;
  }
  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    res.status(status).json({ error: status === 413 ? "Şəkil 15 MB-dan kiçik olmalıdır." : "Şəkli yükləmək mümkün olmadı." });
    return;
  }
  console.error("Sorğu emal edilmədi:", error);
  res.status(500).json({ error: "Server xətası baş verdi. Bir az sonra yenidən cəhd edin." });
});

initializeStorage().then(initializeOrdersDatabase).then(() => {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Nargiz's Handmade server listening on port ${PORT}`);
  });
}).catch(async error => {
  console.error("Server yaddaşını və sifariş bazasını hazırlamaq mümkün olmadı:", error);
  if (orderPool) await orderPool.end().catch(closeError => {
    console.error("PostgreSQL bağlantısını bağlamaq mümkün olmadı:", closeError.message);
  });
  process.exitCode = 1;
});
