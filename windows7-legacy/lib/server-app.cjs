var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/server/createApp.ts
var createApp_exports = {};
__export(createApp_exports, {
  createStoreApp: () => createStoreApp
});
module.exports = __toCommonJS(createApp_exports);
var import_express = __toESM(require("express"), 1);

// src/server/db/storeDatabase.ts
var import_node_crypto10 = __toESM(require("crypto"), 1);
var import_node_fs2 = __toESM(require("fs"), 1);
var import_node_module = require("module");
var import_node_os2 = __toESM(require("os"), 1);
var import_node_path2 = __toESM(require("path"), 1);
var import_better_sqlite3 = __toESM(require("./sqlite-wasm-adapter.cjs"), 1);

// src/shared/promotionEngine.ts
function evaluatePromotionDiscount(promo, items, nowIso = (/* @__PURE__ */ new Date()).toISOString()) {
  if (!promo.active) return 0;
  if (promo.startsAt && nowIso < promo.startsAt) return 0;
  if (promo.endsAt && nowIso > promo.endsAt) return 0;
  const matching = items.filter((it) => {
    if (promo.productId) return it.productId === promo.productId;
    if (promo.category && promo.category !== "all") return it.category === promo.category;
    return true;
  });
  if (matching.length === 0) return 0;
  const matchingSubtotal = matching.reduce((s, it) => s + Math.max(0, it.lineTotal), 0);
  const matchingQty = matching.reduce((s, it) => s + Math.max(0, it.quantity), 0);
  const totalCartSubtotal = items.reduce((s, it) => s + Math.max(0, it.lineTotal), 0);
  if (promo.minSubtotal > 0 && totalCartSubtotal < promo.minSubtotal) return 0;
  if (promo.minQty > 0 && matchingQty < promo.minQty) return 0;
  let discount = 0;
  if (promo.ruleType === "percent") {
    const pct = Math.max(0, Math.min(100, Number(promo.value || 0)));
    discount = matchingSubtotal * pct / 100;
  } else if (promo.ruleType === "fixed") {
    discount = Math.min(matchingSubtotal, Math.max(0, Number(promo.value || 0)));
  } else if (promo.ruleType === "bogo_qty") {
    const triggerQty = Math.max(2, Math.floor(promo.minQty || 2));
    const freeUnitsPerGroup = Math.max(1, Number(promo.value || 1));
    for (const it of matching) {
      const groups = Math.floor(it.quantity / triggerQty);
      if (groups > 0) {
        discount += Math.min(it.lineTotal, groups * freeUnitsPerGroup * it.unitPrice);
      }
    }
  }
  return Number(Math.max(0, Math.min(totalCartSubtotal, discount)).toFixed(2));
}
function findBestPromotion(promotions, items, nowIso = (/* @__PURE__ */ new Date()).toISOString()) {
  let bestPromo = null;
  let bestDiscount = 0;
  for (const promo of promotions) {
    const disc = evaluatePromotionDiscount(promo, items, nowIso);
    if (disc > bestDiscount) {
      bestDiscount = disc;
      bestPromo = promo;
    }
  }
  if (!bestPromo || bestDiscount <= 0) {
    return { promotion: null, discountAmount: 0, reason: "" };
  }
  return {
    promotion: bestPromo,
    discountAmount: bestDiscount,
    reason: `\u0639\u0631\u0636 \u062A\u0644\u0642\u0627\u0626\u064A: ${bestPromo.name} (-${bestDiscount.toFixed(2)} \u062C.\u0645)`
  };
}

// src/server/security/requestValidation.ts
function securityHeadersMiddleware(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  if (req.path.startsWith("/api")) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  }
  next();
}
function safeJsonErrorMiddleware(err, req, res, next) {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (req.path.startsWith("/api")) {
    const status = typeof (err == null ? void 0 : err.status) === "number" ? Number(err.status) : 500;
    const message = status < 500 && err instanceof Error ? err.message : "\u062D\u062F\u062B \u062E\u0637\u0623 \u063A\u064A\u0631 \u0645\u062A\u0648\u0642\u0639 \u0623\u062B\u0646\u0627\u0621 \u0645\u0639\u0627\u0644\u062C\u0629 \u0627\u0644\u0637\u0644\u0628.";
    res.status(status).json({ error: message });
    return;
  }
  next(err);
}
function sanitizeText(value, maxLen = 240) {
  if (value === null || value === void 0) return "";
  return String(value).replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, maxLen);
}
function assertPositiveFinite(value, fieldLabelAr) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error(`${fieldLabelAr} \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u0645\u0648\u062C\u0628\u0627\u064B \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631.`);
  }
  return Number(num.toFixed(2));
}
function assertFiniteNonNegative(value, fieldLabelAr) {
  const num = Number(value != null ? value : 0);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`${fieldLabelAr} \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u063A\u064A\u0631 \u0633\u0627\u0644\u0628.`);
  }
  return Number(num.toFixed(2));
}
function assertValidPercent(value, fieldLabelAr) {
  const num = Number(value != null ? value : 0);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    throw new Error(`${fieldLabelAr} \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0646\u0633\u0628\u0629 \u0645\u0626\u0648\u064A\u0629 \u0628\u064A\u0646 0 \u0648 100.`);
  }
  return Number(num.toFixed(2));
}
function isValidYmdDate(value) {
  if (!value || typeof value !== "string") return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}
function roundMoney(val) {
  return Number((Number.isFinite(val) ? val : 0).toFixed(2));
}

// src/server/security/licenseEngine.ts
var import_node_crypto = __toESM(require("crypto"), 1);
var import_node_fs = __toESM(require("fs"), 1);
var import_node_os = __toESM(require("os"), 1);
var import_node_path = __toESM(require("path"), 1);
var IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
var KEYS_DIR = process.env.TAJIRPRO_KEYS_DIR ? import_node_path.default.resolve(process.env.TAJIRPRO_KEYS_DIR) : IS_SERVERLESS ? import_node_path.default.join(import_node_os.default.tmpdir(), ".tajirpro-keys") : import_node_path.default.resolve(process.cwd(), ".tajirpro-keys");
var PRIVATE_KEY_FILE = import_node_path.default.join(KEYS_DIR, "issuer_ed25519.pem");
var PUBLIC_KEY_FILE = import_node_path.default.join(KEYS_DIR, "verify_ed25519.pem");
var INSTALL_SALT_FILE = import_node_path.default.join(KEYS_DIR, "install.salt");
function ensureKeys() {
  if (!import_node_fs.default.existsSync(KEYS_DIR)) {
    import_node_fs.default.mkdirSync(KEYS_DIR, { recursive: true, mode: 448 });
  }
  let installSalt = process.env.LICENSE_INSTALL_SECRET || "";
  if (!installSalt) {
    if (import_node_fs.default.existsSync(INSTALL_SALT_FILE)) {
      installSalt = import_node_fs.default.readFileSync(INSTALL_SALT_FILE, "utf8").trim();
    } else {
      installSalt = import_node_crypto.default.randomBytes(32).toString("hex");
      import_node_fs.default.writeFileSync(INSTALL_SALT_FILE, installSalt, { mode: 384 });
    }
  }
  if (import_node_fs.default.existsSync(PRIVATE_KEY_FILE) && import_node_fs.default.existsSync(PUBLIC_KEY_FILE)) {
    return {
      privateKeyPem: import_node_fs.default.readFileSync(PRIVATE_KEY_FILE, "utf8"),
      publicKeyPem: import_node_fs.default.readFileSync(PUBLIC_KEY_FILE, "utf8"),
      installSalt
    };
  }
  const { privateKey, publicKey } = import_node_crypto.default.generateKeyPairSync("ed25519", {
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" }
  });
  import_node_fs.default.writeFileSync(PRIVATE_KEY_FILE, privateKey, { mode: 384 });
  import_node_fs.default.writeFileSync(PUBLIC_KEY_FILE, publicKey, { mode: 420 });
  return {
    privateKeyPem: privateKey,
    publicKeyPem: publicKey,
    installSalt
  };
}
function getMachineFingerprint() {
  var _a;
  const { installSalt } = ensureKeys();
  const netIfs = import_node_os.default.networkInterfaces();
  const macs = [];
  for (const list of Object.values(netIfs)) {
    if (!list) continue;
    for (const iface of list) {
      if (!iface.internal && iface.mac && iface.mac !== "00:00:00:00:00:00") {
        macs.push(iface.mac);
      }
    }
  }
  macs.sort();
  const rawIdentity = [
    import_node_os.default.hostname(),
    import_node_os.default.platform(),
    import_node_os.default.arch(),
    ((_a = import_node_os.default.cpus()[0]) == null ? void 0 : _a.model) || "cpu",
    macs[0] || "local-node",
    installSalt
  ].join("|");
  const digest = import_node_crypto.default.createHash("sha256").update(rawIdentity).digest("hex");
  return `TP-HW-${digest.slice(0, 6).toUpperCase()}-${digest.slice(6, 12).toUpperCase()}-${digest.slice(12, 18).toUpperCase()}`;
}
function issueSignedLicenseKey(params) {
  const { privateKeyPem } = ensureKeys();
  const now = /* @__PURE__ */ new Date();
  const expires = new Date(now.getTime() + params.durationDays * 24 * 60 * 60 * 1e3);
  const payload = {
    licenseId: `LIC-${import_node_crypto.default.randomBytes(4).toString("hex").toUpperCase()}`,
    storeName: params.storeName,
    tier: params.tier,
    machineFingerprint: params.machineFingerprint || getMachineFingerprint(),
    maxTerminals: params.maxTerminals,
    issuedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    features: params.tier === "enterprise" ? ["pos", "realtime_sync", "epayments", "mysql_external", "multi_branch", "audit_chain"] : ["pos", "realtime_sync", "epayments", "audit_chain"]
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = import_node_crypto.default.sign(null, Buffer.from(`TP1.${payloadB64}`, "utf8"), privateKeyPem);
  const sigB64 = signature.toString("base64url");
  return `TP1.${payloadB64}.${sigB64}`;
}
function verifyLicenseKey(rawKey, tamperCheckPassed = true) {
  const machineFingerprint = getMachineFingerprint();
  if (!rawKey || typeof rawKey !== "string") {
    return {
      valid: false,
      reason: "\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0645\u0641\u062A\u0627\u062D \u062A\u0631\u062E\u064A\u0635 \u0645\u0641\u0639\u0644 \u0644\u0647\u0630\u0627 \u0627\u0644\u062C\u0647\u0627\u0632.",
      machineFingerprint,
      payload: null,
      signatureVerified: false,
      machineBound: false,
      expired: false,
      tamperCheckPassed,
      daysRemaining: 0,
      rawKeyPreview: ""
    };
  }
  const parts = rawKey.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "TP1") {
    return {
      valid: false,
      reason: "\u0635\u064A\u063A\u0629 \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u062A\u0631\u062E\u064A\u0635 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0623\u0648 \u062A\u0627\u0644\u0641\u0629.",
      machineFingerprint,
      payload: null,
      signatureVerified: false,
      machineBound: false,
      expired: false,
      tamperCheckPassed,
      daysRemaining: 0,
      rawKeyPreview: rawKey.slice(0, 28) + "..."
    };
  }
  const [, payloadB64, sigB64] = parts;
  const { publicKeyPem } = ensureKeys();
  let signatureVerified = false;
  try {
    signatureVerified = import_node_crypto.default.verify(
      null,
      Buffer.from(`TP1.${payloadB64}`, "utf8"),
      publicKeyPem,
      Buffer.from(sigB64, "base64url")
    );
  } catch {
    signatureVerified = false;
  }
  if (!signatureVerified) {
    return {
      valid: false,
      reason: "\u0641\u0634\u0644 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u062A\u0648\u0642\u064A\u0639 \u0627\u0644\u0631\u0642\u0645\u064A Ed25519 \u2014 \u062A\u0645 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0623\u0648 \u062A\u0632\u0648\u064A\u0631\u0647.",
      machineFingerprint,
      payload: null,
      signatureVerified: false,
      machineBound: false,
      expired: false,
      tamperCheckPassed,
      daysRemaining: 0,
      rawKeyPreview: `${rawKey.slice(0, 18)}...${rawKey.slice(-10)}`
    };
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return {
      valid: false,
      reason: "\u062A\u0639\u0630\u0631 \u0642\u0631\u0627\u0621\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u0631\u062E\u064A\u0635 \u0627\u0644\u0645\u0634\u0641\u0631\u0629.",
      machineFingerprint,
      payload: null,
      signatureVerified: false,
      machineBound: false,
      expired: false,
      tamperCheckPassed,
      daysRemaining: 0,
      rawKeyPreview: `${rawKey.slice(0, 18)}...${rawKey.slice(-10)}`
    };
  }
  const machineBound = payload.machineFingerprint === machineFingerprint;
  const nowMs = Date.now();
  const expiresMs = new Date(payload.expiresAt).getTime();
  const expired = Number.isNaN(expiresMs) || nowMs > expiresMs;
  const daysRemaining = Math.max(0, Math.ceil((expiresMs - nowMs) / (1e3 * 60 * 60 * 24)));
  let reason = "\u0627\u0644\u062A\u0631\u062E\u064A\u0635 \u0633\u0627\u0631\u064A \u0648\u0645\u0648\u062B\u0642 \u0631\u0642\u0645\u064A\u0627\u064B \u0648\u0645\u0631\u0628\u0648\u0637 \u0628\u0628\u0635\u0645\u0629 \u0627\u0644\u062C\u0647\u0627\u0632.";
  if (!machineBound) {
    reason = "\u0647\u0630\u0627 \u0627\u0644\u062A\u0631\u062E\u064A\u0635 \u0645\u0631\u0628\u0648\u0637 \u0628\u062C\u0647\u0627\u0632 \u0622\u062E\u0631 \u0648\u0644\u0627 \u064A\u0637\u0627\u0628\u0642 \u0628\u0635\u0645\u0629 \u0627\u0644\u062C\u0647\u0627\u0632 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.";
  } else if (expired) {
    reason = "\u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u0629 \u0647\u0630\u0627 \u0627\u0644\u062A\u0631\u062E\u064A\u0635. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u062C\u062F\u064A\u062F \u0623\u0648 \u0625\u062F\u062E\u0627\u0644 \u0645\u0641\u062A\u0627\u062D \u0633\u0627\u0631\u064A.";
  } else if (!tamperCheckPassed) {
    reason = "\u062A\u0645 \u0631\u0635\u062F \u0627\u062E\u062A\u0644\u0627\u0641 \u0641\u064A \u0633\u0644\u0633\u0644\u0629 \u0627\u0644\u062A\u0643\u0627\u0645\u0644 (Hash Chain) \u0644\u0644\u0633\u062C\u0644\u0627\u062A \u0627\u0644\u0645\u0627\u0644\u064A\u0629.";
  }
  return {
    valid: signatureVerified && machineBound && !expired && tamperCheckPassed,
    reason,
    machineFingerprint,
    payload,
    signatureVerified,
    machineBound,
    expired,
    tamperCheckPassed,
    daysRemaining,
    rawKeyPreview: `${rawKey.slice(0, 22)}...${rawKey.slice(-12)}`
  };
}
function computeInvoiceChainHash(input) {
  const { installSalt } = ensureKeys();
  const canonical = [
    input.id,
    input.invoiceNumber,
    input.createdAt,
    input.grandTotal.toFixed(2),
    input.totalCostAtSale.toFixed(2),
    input.totalProfit.toFixed(2),
    input.status,
    input.prevHash
  ].join("|");
  return import_node_crypto.default.createHmac("sha256", installSalt).update(canonical).digest("hex");
}
function hashPin(pin) {
  const salt = import_node_crypto.default.randomBytes(16).toString("hex");
  const derived = import_node_crypto.default.scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPin(pin, storedHash) {
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const derived = import_node_crypto.default.scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return import_node_crypto.default.timingSafeEqual(derived, expected);
}

// src/server/db/activities.ts
var STORE_ACTIVITIES = [
  {
    id: "grocery",
    nameAr: "\u0633\u0648\u0628\u0631 \u0645\u0627\u0631\u0643\u062A \u0648\u0628\u0642\u0627\u0644\u0629",
    subtitleAr: "\u0645\u0648\u0627\u062F \u063A\u0630\u0627\u0626\u064A\u0629\u060C \u0623\u0644\u0628\u0627\u0646\u060C \u0645\u0634\u0631\u0648\u0628\u0627\u062A\u060C \u0648\u0645\u0646\u0638\u0641\u0627\u062A \u0633\u0631\u064A\u0639\u0629 \u0627\u0644\u062F\u0648\u0631\u0627\u0646",
    defaultUnits: ["\u0642\u0637\u0639\u0629", "\u0639\u0644\u0628\u0629", "\u0643\u064A\u0644\u0648", "\u0643\u0631\u062A\u0648\u0646\u0629", "\u0644\u062A\u0631"],
    categories: ["\u0623\u0644\u0628\u0627\u0646 \u0648\u0623\u062C\u0628\u0627\u0646", "\u0645\u0648\u0627\u062F \u063A\u0630\u0627\u0626\u064A\u0629", "\u0645\u0634\u0631\u0648\u0628\u0627\u062A \u0648\u0639\u0635\u0627\u0626\u0631", "\u0645\u0646\u0638\u0641\u0627\u062A", "\u0633\u0646\u0627\u0643\u0633 \u0648\u062D\u0644\u0648\u064A\u0627\u062A"],
    supportsAttributes: true,
    attributeLabelAr: "\u0627\u0644\u0648\u0632\u0646 / \u0627\u0644\u062D\u062C\u0645"
  },
  {
    id: "apparel",
    nameAr: "\u0645\u0644\u0627\u0628\u0633 \u0648\u0623\u062D\u0630\u064A\u0629",
    subtitleAr: "\u0645\u0644\u0627\u0628\u0633 \u0631\u062C\u0627\u0644\u064A \u0648\u062D\u0631\u064A\u0645\u064A \u0648\u0623\u0637\u0641\u0627\u0644\u064A \u0648\u0623\u062D\u0630\u064A\u0629 \u0628\u0645\u0642\u0627\u0633\u0627\u062A \u0648\u0623\u0644\u0648\u0627\u0646",
    defaultUnits: ["\u0642\u0637\u0639\u0629", "\u0637\u0642\u0645", "\u0632\u0648\u062C", "\u062F\u0633\u062A\u0629"],
    categories: ["\u062A\u064A\u0634\u064A\u0631\u062A\u0627\u062A \u0648\u0642\u0645\u0635\u0627\u0646", "\u0628\u0646\u0637\u0644\u0648\u0646\u0627\u062A \u0648\u062C\u064A\u0646\u0632", "\u0623\u062D\u0630\u064A\u0629 \u0648\u0633\u0646\u064A\u0643\u0631\u0632", "\u0639\u0628\u0627\u064A\u0627\u062A \u0648\u0645\u0644\u0627\u0628\u0633 \u062D\u0631\u064A\u0645\u064A", "\u0625\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062A"],
    supportsAttributes: true,
    attributeLabelAr: "\u0627\u0644\u0645\u0642\u0627\u0633 / \u0627\u0644\u0644\u0648\u0646"
  },
  {
    id: "electronics",
    nameAr: "\u0645\u0648\u0628\u0627\u064A\u0644\u0627\u062A \u0648\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
    subtitleAr: "\u0647\u0648\u0627\u062A\u0641\u060C \u0625\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062A \u0623\u0635\u0644\u064A\u0629\u060C \u0634\u0648\u0627\u062D\u0646\u060C \u0648\u0635\u064A\u0627\u0646\u0629 \u0633\u0631\u064A\u0639\u0629",
    defaultUnits: ["\u0642\u0637\u0639\u0629", "\u0639\u0644\u0628\u0629", "\u0637\u0642\u0645"],
    categories: ["\u0647\u0648\u0627\u062A\u0641 \u0630\u0643\u064A\u0629", "\u0634\u0648\u0627\u062D\u0646 \u0648\u0643\u0627\u0628\u0644\u0627\u062A", "\u0633\u0645\u0627\u0639\u0627\u062A", "\u062C\u0631\u0627\u0628\u0627\u062A \u0648\u0627\u0633\u0643\u0631\u064A\u0646\u0627\u062A", "\u0623\u062C\u0647\u0632\u0629 \u0630\u0643\u064A\u0629"],
    supportsAttributes: true,
    attributeLabelAr: "\u0627\u0644\u0633\u0639\u0629 / \u0627\u0644\u0636\u0645\u0627\u0646"
  },
  {
    id: "cosmetics",
    nameAr: "\u0645\u0633\u062A\u062D\u0636\u0631\u0627\u062A \u062A\u062C\u0645\u064A\u0644 \u0648\u0639\u0646\u0627\u064A\u0629",
    subtitleAr: "\u0639\u0637\u0648\u0631\u060C \u0639\u0646\u0627\u064A\u0629 \u0628\u0627\u0644\u0628\u0634\u0631\u0629 \u0648\u0627\u0644\u0634\u0639\u0631\u060C \u0648\u0645\u0633\u062A\u0644\u0632\u0645\u0627\u062A \u0627\u0644\u0635\u064A\u062F\u0644\u064A\u0629 \u063A\u064A\u0631 \u0627\u0644\u062F\u0648\u0627\u0626\u064A\u0629",
    defaultUnits: ["\u0639\u0628\u0648\u0629", "\u0642\u0637\u0639\u0629", "\u0639\u0644\u0628\u0629", "\u0645\u062C\u0645\u0648\u0639\u0629"],
    categories: ["\u0639\u0646\u0627\u064A\u0629 \u0628\u0627\u0644\u0628\u0634\u0631\u0629", "\u0639\u0637\u0648\u0631 \u0648\u0628\u0631\u0641\u0627\u0646\u0627\u062A", "\u0639\u0646\u0627\u064A\u0629 \u0628\u0627\u0644\u0634\u0639\u0631", "\u0645\u064A\u0643 \u0623\u0628", "\u0639\u0646\u0627\u064A\u0629 \u0634\u062E\u0635\u064A\u0629"],
    supportsAttributes: true,
    attributeLabelAr: "\u0627\u0644\u062D\u062C\u0645 / \u0627\u0644\u062F\u0631\u062C\u0629"
  },
  {
    id: "hardware",
    nameAr: "\u0623\u062F\u0648\u0627\u062A \u0645\u0646\u0632\u0644\u064A\u0629 \u0648\u0642\u0637\u0639 \u063A\u064A\u0627\u0631",
    subtitleAr: "\u0639\u062F\u062F \u064A\u062F\u0648\u064A\u0629\u060C \u0645\u0633\u062A\u0644\u0632\u0645\u0627\u062A \u0643\u0647\u0631\u0628\u0627\u0621 \u0648\u0633\u0628\u0627\u0643\u0629\u060C \u0648\u0623\u062F\u0648\u0627\u062A \u0645\u0637\u0628\u062E",
    defaultUnits: ["\u0642\u0637\u0639\u0629", "\u0645\u062A\u0631", "\u0637\u0642\u0645", "\u0643\u064A\u0644\u0648", "\u0639\u0644\u0628\u0629"],
    categories: ["\u0645\u0633\u062A\u0644\u0632\u0645\u0627\u062A \u0643\u0647\u0631\u0628\u0627\u0621", "\u0633\u0628\u0627\u0643\u0629 \u0648\u0644\u0648\u0627\u0632\u0645\u0647\u0627", "\u0639\u062F\u062F \u064A\u062F\u0648\u064A\u0629", "\u0623\u062F\u0648\u0627\u062A \u0645\u0637\u0628\u062E", "\u0642\u0637\u0639 \u063A\u064A\u0627\u0631"],
    supportsAttributes: true,
    attributeLabelAr: "\u0627\u0644\u0645\u0648\u0627\u0635\u0641\u0629 / \u0627\u0644\u0645\u0642\u0627\u0633"
  }
];
var ACTIVITY_SEED_PRODUCTS = {
  grocery: [
    {
      sku: "GRC-101",
      barcode: "6221001001011",
      name: "\u0644\u0628\u0646 \u062C\u0647\u064A\u0646\u0629 \u0643\u0627\u0645\u0644 \u0627\u0644\u062F\u0633\u0645",
      category: "\u0623\u0644\u0628\u0627\u0646 \u0648\u0623\u062C\u0628\u0627\u0646",
      unit: "\u0644\u062A\u0631",
      attributeValue: "1 \u0644\u062A\u0631",
      costPrice: 39,
      salePrice: 46,
      stockQty: 48,
      minStockAlert: 12
    },
    {
      sku: "GRC-102",
      barcode: "6221001001028",
      name: "\u0623\u0631\u0632 \u0645\u0635\u0631\u064A \u0627\u0644\u0636\u062D\u0649 \u0641\u0627\u062E\u0631",
      category: "\u0645\u0648\u0627\u062F \u063A\u0630\u0627\u0626\u064A\u0629",
      unit: "\u0643\u064A\u0644\u0648",
      attributeValue: "1 \u0643\u062C\u0645",
      costPrice: 34,
      salePrice: 42,
      stockQty: 65,
      minStockAlert: 15
    },
    {
      sku: "GRC-103",
      barcode: "6221001001035",
      name: "\u0632\u064A\u062A \u0639\u0628\u0627\u062F \u0634\u0645\u0633 \u0643\u0631\u064A\u0633\u062A\u0627\u0644",
      category: "\u0645\u0648\u0627\u062F \u063A\u0630\u0627\u0626\u064A\u0629",
      unit: "\u0644\u062A\u0631",
      attributeValue: "800 \u0645\u0644",
      costPrice: 78,
      salePrice: 92,
      stockQty: 24,
      minStockAlert: 8
    },
    {
      sku: "GRC-104",
      barcode: "6221001001042",
      name: "\u062C\u0628\u0646\u0629 \u0639\u0628\u0648\u0631 \u0644\u0627\u0646\u062F \u0641\u064A\u062A\u0627",
      category: "\u0623\u0644\u0628\u0627\u0646 \u0648\u0623\u062C\u0628\u0627\u0646",
      unit: "\u0639\u0644\u0628\u0629",
      attributeValue: "500 \u062C\u0645",
      costPrice: 41,
      salePrice: 50,
      stockQty: 9,
      minStockAlert: 10
    },
    {
      sku: "GRC-105",
      barcode: "6221001001059",
      name: "\u0634\u0627\u064A \u0627\u0644\u0639\u0631\u0648\u0633\u0629 \u0646\u0627\u0639\u0645",
      category: "\u0645\u0634\u0631\u0648\u0628\u0627\u062A \u0648\u0639\u0635\u0627\u0626\u0631",
      unit: "\u0639\u0644\u0628\u0629",
      attributeValue: "250 \u062C\u0645",
      costPrice: 52,
      salePrice: 64,
      stockQty: 32,
      minStockAlert: 10
    },
    {
      sku: "GRC-106",
      barcode: "6221001001066",
      name: "\u0645\u0633\u062D\u0648\u0642 \u063A\u0633\u064A\u0644 \u0623\u0631\u064A\u0627\u0644 \u0623\u0648\u062A\u0648\u0645\u0627\u062A\u064A\u0643",
      category: "\u0645\u0646\u0638\u0641\u0627\u062A",
      unit: "\u0639\u0644\u0628\u0629",
      attributeValue: "2.5 \u0643\u062C\u0645",
      costPrice: 165,
      salePrice: 198,
      stockQty: 14,
      minStockAlert: 5
    },
    {
      sku: "GRC-107",
      barcode: "6221001001073",
      name: "\u0645\u0643\u0631\u0648\u0646\u0629 \u0627\u0644\u0645\u0644\u0643\u0629 \u062E\u0648\u0627\u062A\u0645",
      category: "\u0645\u0648\u0627\u062F \u063A\u0630\u0627\u0626\u064A\u0629",
      unit: "\u0642\u0637\u0639\u0629",
      attributeValue: "400 \u062C\u0645",
      costPrice: 13.5,
      salePrice: 18,
      stockQty: 80,
      minStockAlert: 20
    },
    {
      sku: "GRC-108",
      barcode: "6221001001080",
      name: "\u0639\u0635\u064A\u0631 \u0628\u064A\u062A\u064A \u062A\u0631\u0648\u0628\u064A\u0643\u0627\u0646\u0627 \u0645\u0627\u0646\u062C\u0648",
      category: "\u0645\u0634\u0631\u0648\u0628\u0627\u062A \u0648\u0639\u0635\u0627\u0626\u0631",
      unit: "\u0644\u062A\u0631",
      attributeValue: "1 \u0644\u062A\u0631",
      costPrice: 28,
      salePrice: 35,
      stockQty: 4,
      minStockAlert: 10
    }
  ],
  apparel: [
    {
      sku: "APR-201",
      barcode: "6222002002011",
      name: "\u062A\u064A\u0634\u064A\u0631\u062A \u0642\u0637\u0646 \u0645\u0635\u0631\u064A \u0628\u0648\u0644\u0648",
      category: "\u062A\u064A\u0634\u064A\u0631\u062A\u0627\u062A \u0648\u0642\u0645\u0635\u0627\u0646",
      unit: "\u0642\u0637\u0639\u0629",
      attributeValue: "L / \u0643\u062D\u0644\u064A",
      costPrice: 220,
      salePrice: 340,
      stockQty: 26,
      minStockAlert: 6
    },
    {
      sku: "APR-202",
      barcode: "6222002002028",
      name: "\u0628\u0646\u0637\u0644\u0648\u0646 \u062C\u064A\u0646\u0632 \u0633\u0644\u064A\u0645 \u0641\u064A\u062A",
      category: "\u0628\u0646\u0637\u0644\u0648\u0646\u0627\u062A \u0648\u062C\u064A\u0646\u0632",
      unit: "\u0642\u0637\u0639\u0629",
      attributeValue: "32 / \u0623\u0632\u0631\u0642 \u063A\u0627\u0645\u0642",
      costPrice: 380,
      salePrice: 560,
      stockQty: 18,
      minStockAlert: 5
    },
    {
      sku: "APR-203",
      barcode: "6222002002035",
      name: "\u0633\u0646\u064A\u0643\u0631\u0632 \u0631\u064A\u0627\u0636\u064A \u062E\u0641\u064A\u0641",
      category: "\u0623\u062D\u0630\u064A\u0629 \u0648\u0633\u0646\u064A\u0643\u0631\u0632",
      unit: "\u0632\u0648\u062C",
      attributeValue: "42 / \u0623\u0628\u064A\u0636",
      costPrice: 490,
      salePrice: 750,
      stockQty: 7,
      minStockAlert: 4
    },
    {
      sku: "APR-204",
      barcode: "6222002002042",
      name: "\u0642\u0645\u064A\u0635 \u0643\u0627\u062C\u0648\u0627\u0644 \u0643\u062A\u0627\u0646 \u0635\u064A\u0641\u064A",
      category: "\u062A\u064A\u0634\u064A\u0631\u062A\u0627\u062A \u0648\u0642\u0645\u0635\u0627\u0646",
      unit: "\u0642\u0637\u0639\u0629",
      attributeValue: "XL / \u0628\u064A\u062C",
      costPrice: 260,
      salePrice: 410,
      stockQty: 15,
      minStockAlert: 5
    },
    {
      sku: "APR-205",
      barcode: "6222002002059",
      name: "\u0637\u0631\u062D\u0629 \u0634\u064A\u0641\u0648\u0646 \u0644\u064A\u0632\u0631 \u0633\u0627\u062F\u0629",
      category: "\u0625\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062A",
      unit: "\u0642\u0637\u0639\u0629",
      attributeValue: "\u0637\u0648\u064A\u0644 / \u0623\u0633\u0648\u062F",
      costPrice: 55,
      salePrice: 95,
      stockQty: 40,
      minStockAlert: 10
    }
  ],
  electronics: [
    {
      sku: "ELC-301",
      barcode: "6223003003011",
      name: "\u0634\u0627\u062D\u0646 \u0623\u0646\u0643\u0631 \u0627\u0644\u0633\u0631\u064A\u0639 20 \u0648\u0627\u062A PD",
      category: "\u0634\u0648\u0627\u062D\u0646 \u0648\u0643\u0627\u0628\u0644\u0627\u062A",
      unit: "\u0642\u0637\u0639\u0629",
      attributeValue: "\u0636\u0645\u0627\u0646 12 \u0634\u0647\u0631",
      costPrice: 360,
      salePrice: 490,
      stockQty: 22,
      minStockAlert: 6
    },
    {
      sku: "ELC-302",
      barcode: "6223003003028",
      name: "\u0633\u0645\u0627\u0639\u0629 \u0628\u0644\u0648\u062A\u0648\u062B Oraimo FreePods",
      category: "\u0633\u0645\u0627\u0639\u0627\u062A",
      unit: "\u0639\u0644\u0628\u0629",
      attributeValue: "\u0623\u0633\u0648\u062F / \u0636\u0645\u0627\u0646 \u0633\u0646\u0629",
      costPrice: 680,
      salePrice: 890,
      stockQty: 11,
      minStockAlert: 4
    },
    {
      sku: "ELC-303",
      barcode: "6223003003035",
      name: "\u0627\u0633\u0643\u0631\u064A\u0646\u0629 \u0632\u062C\u0627\u062C \u0633\u064A\u0631\u0627\u0645\u064A\u0643 \u0643\u0627\u0645\u0644\u0629",
      category: "\u062C\u0631\u0627\u0628\u0627\u062A \u0648\u0627\u0633\u0643\u0631\u064A\u0646\u0627\u062A",
      unit: "\u0642\u0637\u0639\u0629",
      attributeValue: "iPhone / Samsung",
      costPrice: 25,
      salePrice: 75,
      stockQty: 55,
      minStockAlert: 15
    },
    {
      sku: "ELC-304",
      barcode: "6223003003042",
      name: "\u0628\u0627\u0648\u0631 \u0628\u0627\u0646\u0643 Xiaomi 10000mAh",
      category: "\u0634\u0648\u0627\u062D\u0646 \u0648\u0643\u0627\u0628\u0644\u0627\u062A",
      unit: "\u0639\u0644\u0628\u0629",
      attributeValue: "\u0634\u062D\u0646 \u0633\u0631\u064A\u0639 22.5W",
      costPrice: 790,
      salePrice: 1050,
      stockQty: 6,
      minStockAlert: 5
    },
    {
      sku: "ELC-305",
      barcode: "6223003003059",
      name: "\u0645\u0648\u0628\u0627\u064A\u0644 Redmi 14C \u0630\u0627\u0643\u0631\u0629 128",
      category: "\u0647\u0648\u0627\u062A\u0641 \u0630\u0643\u064A\u0629",
      unit: "\u0639\u0644\u0628\u0629",
      attributeValue: "128GB / \u0636\u0645\u0627\u0646 \u0645\u062D\u0644\u064A",
      costPrice: 5450,
      salePrice: 6150,
      stockQty: 5,
      minStockAlert: 2
    }
  ],
  cosmetics: [
    {
      sku: "COS-401",
      barcode: "6224004004011",
      name: "\u063A\u0633\u0648\u0644 \u0644\u0627\u0631\u0648\u0634 \u0628\u0648\u0632\u064A\u0647 \u0644\u0644\u0628\u0634\u0631\u0629 \u0627\u0644\u062F\u0647\u0646\u064A\u0629",
      category: "\u0639\u0646\u0627\u064A\u0629 \u0628\u0627\u0644\u0628\u0634\u0631\u0629",
      unit: "\u0639\u0628\u0648\u0629",
      attributeValue: "200 \u0645\u0644",
      costPrice: 440,
      salePrice: 545,
      stockQty: 14,
      minStockAlert: 5
    },
    {
      sku: "COS-402",
      barcode: "6224004004028",
      name: "\u0633\u064A\u0631\u0648\u0645 \u0641\u064A\u062A\u0627\u0645\u064A\u0646 \u0633\u064A \u0644\u0644\u0648\u062C\u0647",
      category: "\u0639\u0646\u0627\u064A\u0629 \u0628\u0627\u0644\u0628\u0634\u0631\u0629",
      unit: "\u0639\u0628\u0648\u0629",
      attributeValue: "30 \u0645\u0644",
      costPrice: 210,
      salePrice: 295,
      stockQty: 19,
      minStockAlert: 6
    },
    {
      sku: "COS-403",
      barcode: "6224004004035",
      name: "\u0634\u0627\u0645\u0628\u0648 \u0644\u0648\u0631\u064A\u0627\u0644 \u0625\u0644\u0641\u064A\u0641 \u0647\u064A\u0627\u0644\u0648\u0631\u0648\u0646",
      category: "\u0639\u0646\u0627\u064A\u0629 \u0628\u0627\u0644\u0634\u0639\u0631",
      unit: "\u0639\u0628\u0648\u0629",
      attributeValue: "400 \u0645\u0644",
      costPrice: 135,
      salePrice: 175,
      stockQty: 25,
      minStockAlert: 8
    },
    {
      sku: "COS-404",
      barcode: "6224004004042",
      name: "\u0645\u0639\u0637\u0631 \u062C\u0633\u0645 \u0628\u0627\u062B \u0622\u0646\u062F \u0628\u0648\u062F\u064A",
      category: "\u0639\u0637\u0648\u0631 \u0648\u0628\u0631\u0641\u0627\u0646\u0627\u062A",
      unit: "\u0639\u0628\u0648\u0629",
      attributeValue: "236 \u0645\u0644",
      costPrice: 390,
      salePrice: 520,
      stockQty: 8,
      minStockAlert: 4
    }
  ],
  hardware: [
    {
      sku: "HRD-501",
      barcode: "6225005005011",
      name: "\u0644\u0645\u0628\u0629 \u0641\u064A\u0646\u0648\u0633 \u0644\u064A\u062F \u0645\u0648\u0641\u0631\u0629 18 \u0648\u0627\u062A",
      category: "\u0645\u0633\u062A\u0644\u0632\u0645\u0627\u062A \u0643\u0647\u0631\u0628\u0627\u0621",
      unit: "\u0642\u0637\u0639\u0629",
      attributeValue: "\u0636\u0645\u0627\u0646 \u0633\u0646\u062A\u064A\u0646 / \u0623\u0628\u064A\u0636",
      costPrice: 58,
      salePrice: 80,
      stockQty: 45,
      minStockAlert: 12
    },
    {
      sku: "HRD-502",
      barcode: "6225005005028",
      name: "\u0637\u0642\u0645 \u0645\u0641\u0643\u0627\u062A \u0635\u0644\u064A\u0628\u0629 \u0648\u0639\u0627\u062F\u0629 \u0645\u063A\u0646\u0627\u0637\u064A\u0633",
      category: "\u0639\u062F\u062F \u064A\u062F\u0648\u064A\u0629",
      unit: "\u0637\u0642\u0645",
      attributeValue: "6 \u0642\u0637\u0639",
      costPrice: 145,
      salePrice: 210,
      stockQty: 12,
      minStockAlert: 4
    },
    {
      sku: "HRD-503",
      barcode: "6225005005035",
      name: "\u0633\u0644\u0643 \u0643\u0647\u0631\u0628\u0627\u0621 \u0627\u0644\u0633\u0648\u064A\u062F\u064A 3 \u0645\u0645 \u0645\u0639\u062A\u0645\u062F",
      category: "\u0645\u0633\u062A\u0644\u0632\u0645\u0627\u062A \u0643\u0647\u0631\u0628\u0627\u0621",
      unit: "\u0645\u062A\u0631",
      attributeValue: "\u0646\u062D\u0627\u0633 \u0635\u0627\u0641\u064A",
      costPrice: 36,
      salePrice: 48,
      stockQty: 120,
      minStockAlert: 30
    },
    {
      sku: "HRD-504",
      barcode: "6225005005042",
      name: "\u062E\u0644\u0627\u0637 \u0645\u064A\u0627\u0647 \u0645\u0637\u0628\u062E \u0625\u064A\u0637\u0627\u0644\u064A \u0639\u0627\u0644\u064A",
      category: "\u0633\u0628\u0627\u0643\u0629 \u0648\u0644\u0648\u0627\u0632\u0645\u0647\u0627",
      unit: "\u0642\u0637\u0639\u0629",
      attributeValue: "\u0643\u0631\u0648\u0645 \u062B\u0642\u064A\u0644",
      costPrice: 690,
      salePrice: 920,
      stockQty: 4,
      minStockAlert: 3
    }
  ]
};

// src/server/db/alertsAndReorderService.ts
var AlertsAndReorderService = class {
  constructor(sources) {
    this.sources = sources;
  }
  getOwnerAlerts() {
    const alerts = [];
    const todayKey = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const last7dIso = new Date(Date.now() - 7 * 24 * 3600 * 1e3).toISOString();
    const invoices = this.sources.getInvoices();
    const activeInvoices = invoices.filter((i) => i.status === "completed" || i.status === "partial_returned");
    const customers = this.sources.getCustomers();
    const products = this.sources.getProducts();
    const overdueCreditInvoices = activeInvoices.filter((inv) => {
      var _a;
      if (!inv.dueDate) return false;
      const hasCredit = inv.paymentMethod === "credit" || Boolean((_a = inv.allocations) == null ? void 0 : _a.some((a) => a.method === "credit" && a.amount > 0));
      if (!hasCredit) return false;
      const cust = inv.customerId ? customers.find((c) => c.id === inv.customerId) : void 0;
      return inv.dueDate < todayKey && (cust ? cust.balanceDue > 0 : true);
    });
    if (overdueCreditInvoices.length > 0) {
      alerts.push({
        id: "alert-overdue-credit",
        severity: "danger",
        category: "credit",
        title: "\u0641\u0648\u0627\u062A\u064A\u0631 \u0622\u062C\u0644\u0629 \u0645\u062A\u062C\u0627\u0648\u0632\u0629 \u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0627\u0633\u062A\u062D\u0642\u0627\u0642",
        message: `\u064A\u0648\u062C\u062F ${overdueCreditInvoices.length} \u0641\u0627\u062A\u0648\u0631\u0629 \u0622\u062C\u0644\u0629 \u062A\u062C\u0627\u0648\u0632\u062A \u0645\u0648\u0639\u062F \u0627\u0644\u0633\u062F\u0627\u062F \u0627\u0644\u0645\u062D\u062F\u062F \u0648\u062A\u062D\u062A\u0627\u062C \u0645\u062A\u0627\u0628\u0639\u0629 \u062A\u062D\u0635\u064A\u0644.`,
        actionTab: "partners_payments",
        actionLabel: "\u062A\u062D\u0635\u064A\u0644 \u0627\u0644\u0630\u0645\u0645",
        metricValue: `${overdueCreditInvoices.length} \u0641\u0627\u062A\u0648\u0631\u0629`
      });
    }
    const expiringBatches = this.sources.getExpiringBatches(30);
    if (expiringBatches.length > 0) {
      const alreadyExpired = expiringBatches.filter((b) => b.expiryDate && b.expiryDate < todayKey).length;
      alerts.push({
        id: "alert-expiring-batches",
        severity: alreadyExpired > 0 ? "danger" : "warning",
        category: "expiry",
        title: alreadyExpired > 0 ? "\u062A\u0634\u063A\u064A\u0644\u0627\u062A \u0645\u0646\u062A\u0647\u064A\u0629 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629 \u0628\u0627\u0644\u0645\u062E\u0632\u0646" : "\u062A\u0634\u063A\u064A\u0644\u0627\u062A \u062A\u0642\u062A\u0631\u0628 \u0645\u0646 \u0627\u0646\u062A\u0647\u0627\u0621 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629",
        message: alreadyExpired > 0 ? `${alreadyExpired} \u062A\u0634\u063A\u064A\u0644\u0629 \u0645\u0646\u062A\u0647\u064A\u0629 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629 \u0648${expiringBatches.length - alreadyExpired} \u062A\u0646\u062A\u0647\u064A \u062E\u0644\u0627\u0644 30 \u064A\u0648\u0645\u0627\u064B.` : `${expiringBatches.length} \u062A\u0634\u063A\u064A\u0644\u0629 \u062A\u0646\u062A\u0647\u064A \u0635\u0644\u0627\u062D\u064A\u062A\u0647\u0627 \u062E\u0644\u0627\u0644 30 \u064A\u0648\u0645\u0627\u064B \u2014 \u064A\u0641\u0636\u0644 \u0639\u0645\u0644 \u0639\u0631\u0648\u0636 \u062A\u0635\u0631\u064A\u0641 \u0633\u0631\u064A\u0639\u0629.`,
        actionTab: "inventory",
        actionLabel: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0627\u062A",
        metricValue: `${expiringBatches.length} \u062A\u0634\u063A\u064A\u0644\u0629`
      });
    }
    const lowMarginInvoices = activeInvoices.filter(
      (i) => i.createdAt >= last7dIso && i.grandTotal > 0 && i.totalProfit / i.grandTotal < 0.05
    );
    if (lowMarginInvoices.length > 0) {
      const negativeCount = lowMarginInvoices.filter((i) => i.totalProfit < 0).length;
      alerts.push({
        id: "alert-low-margin",
        severity: negativeCount > 0 ? "danger" : "warning",
        category: "margin",
        title: negativeCount > 0 ? "\u0641\u0648\u0627\u062A\u064A\u0631 \u0645\u0628\u0627\u0639\u0629 \u0628\u062E\u0633\u0627\u0631\u0629" : "\u0641\u0648\u0627\u062A\u064A\u0631 \u0628\u0647\u0627\u0645\u0634 \u0631\u0628\u062D \u0645\u0646\u062E\u0641\u0636 (< 5%)",
        message: `\u062A\u0645 \u0631\u0635\u062F ${lowMarginInvoices.length} \u0641\u0627\u062A\u0648\u0631\u0629 \u062E\u0644\u0627\u0644 7 \u0623\u064A\u0627\u0645 \u0628\u0647\u0627\u0645\u0634 \u0631\u0628\u062D \u0623\u0642\u0644 \u0645\u0646 5% (${negativeCount} \u0628\u0627\u0644\u062E\u0633\u0627\u0631\u0629).`,
        actionTab: "invoices",
        actionLabel: "\u0641\u062D\u0635 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631",
        metricValue: `${lowMarginInvoices.length} \u0641\u0627\u062A\u0648\u0631\u0629`
      });
    }
    const highDiscountInvoices = activeInvoices.filter(
      (i) => i.createdAt >= last7dIso && i.subtotal > 0 && i.discountTotal / i.subtotal > 0.15
    );
    if (highDiscountInvoices.length > 0) {
      alerts.push({
        id: "alert-high-discount",
        severity: "warning",
        category: "discount",
        title: "\u062E\u0635\u0648\u0645\u0627\u062A \u0645\u0631\u062A\u0641\u0639\u0629 \u062A\u062A\u062C\u0627\u0648\u0632 15%",
        message: `\u062A\u0645 \u0645\u0646\u062D \u062E\u0635\u0645 \u0623\u0639\u0644\u0649 \u0645\u0646 15% \u0641\u064A ${highDiscountInvoices.length} \u0641\u0627\u062A\u0648\u0631\u0629 \u062E\u0644\u0627\u0644 \u0622\u062E\u0631 7 \u0623\u064A\u0627\u0645.`,
        actionTab: "invoices",
        actionLabel: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u062E\u0635\u0648\u0645\u0627\u062A",
        metricValue: `${highDiscountInvoices.length} \u0641\u0627\u062A\u0648\u0631\u0629`
      });
    }
    const lastClosure = this.sources.getLastShiftClosure();
    if (lastClosure && Math.abs(lastClosure.variance) > 50) {
      alerts.push({
        id: "alert-shift-variance",
        severity: lastClosure.variance < 0 ? "danger" : "warning",
        category: "shift",
        title: lastClosure.variance < 0 ? "\u0639\u062C\u0632 \u0646\u0642\u062F\u064A\u0629 \u0641\u064A \u0622\u062E\u0631 \u062A\u0642\u0641\u064A\u0644 \u0648\u0631\u062F\u064A\u0629" : "\u0632\u064A\u0627\u062F\u0629 \u063A\u064A\u0631 \u0645\u0641\u0633\u0631\u0629 \u0641\u064A \u062F\u0631\u062C \u0627\u0644\u0646\u0642\u062F\u064A\u0629",
        message: `\u0633\u062C\u0644\u062A \u0648\u0631\u062F\u064A\u0629 (${lastClosure.cashierName}) \u0641\u0631\u0642 \u062C\u0631\u062F \u0642\u062F\u0631\u0647 ${lastClosure.variance > 0 ? "+" : ""}${lastClosure.variance.toFixed(2)} \u062C.\u0645.`,
        actionTab: "reports",
        actionLabel: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u062A\u0642\u0627\u0631\u064A\u0631",
        metricValue: `${lastClosure.variance > 0 ? "+" : ""}${lastClosure.variance.toFixed(0)} \u062C.\u0645`
      });
    }
    const nearLimitCustomers = customers.filter(
      (c) => Number(c.creditLimit || 0) > 0 && c.balanceDue >= Number(c.creditLimit || 0) * 0.9
    );
    if (nearLimitCustomers.length > 0) {
      alerts.push({
        id: "alert-credit-limit",
        severity: "warning",
        category: "credit",
        title: "\u0639\u0645\u0644\u0627\u0621 \u0627\u0642\u062A\u0631\u0628\u0648\u0627 \u0645\u0646 \u0627\u0644\u062D\u062F \u0627\u0644\u0627\u0626\u062A\u0645\u0627\u0646\u064A",
        message: `${nearLimitCustomers.length} \u0639\u0645\u064A\u0644 \u062A\u062C\u0627\u0648\u0632 90% \u0645\u0646 \u0627\u0644\u062D\u062F \u0627\u0644\u0627\u0626\u062A\u0645\u0627\u0646\u064A \u0627\u0644\u0645\u0633\u0645\u0648\u062D.`,
        actionTab: "partners_payments",
        actionLabel: "\u0639\u0631\u0636 \u0627\u0644\u0639\u0645\u0644\u0627\u0621",
        metricValue: `${nearLimitCustomers.length} \u0639\u0645\u064A\u0644`
      });
    }
    const outCount = products.filter((p) => p.stockQty <= 0).length;
    const lowCount = products.filter((p) => p.stockQty > 0 && p.stockQty <= p.minStockAlert).length;
    if (outCount > 0 || lowCount > 0) {
      alerts.push({
        id: "alert-stock-reorder",
        severity: outCount > 0 ? "danger" : "info",
        category: "stock",
        title: outCount > 0 ? "\u0623\u0635\u0646\u0627\u0641 \u0646\u0641\u062F \u0631\u0635\u064A\u062F\u0647\u0627 \u0645\u0646 \u0627\u0644\u0645\u062E\u0632\u0646" : "\u0623\u0635\u0646\u0627\u0641 \u0648\u0635\u0644\u062A \u0644\u062D\u062F \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0637\u0644\u0628",
        message: `${outCount} \u0635\u0646\u0641 \u0646\u0627\u0641\u062F \u0648${lowCount} \u0635\u0646\u0641 \u0645\u0646\u062E\u0641\u0636 \u0627\u0644\u0631\u0635\u064A\u062F \u2014 \u0631\u0627\u062C\u0639 \u0645\u0642\u062A\u0631\u062D\u0627\u062A \u0627\u0644\u062A\u0648\u0631\u064A\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A\u0629.`,
        actionTab: "purchases",
        actionLabel: "\u0623\u0645\u0631 \u0634\u0631\u0627\u0621 \u0645\u0642\u062A\u0631\u062D",
        metricValue: `${outCount + lowCount} \u0635\u0646\u0641`
      });
    }
    return alerts;
  }
  getAutoReorderSuggestions() {
    const products = this.sources.getProducts();
    const suppliers = this.sources.getSuppliers();
    const supplierById = new Map(suppliers.map((s) => [s.id, s]));
    const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 3600 * 1e3).toISOString();
    const sold30dMap = /* @__PURE__ */ new Map();
    for (const inv of this.sources.getInvoices()) {
      if (inv.status === "returned" || inv.createdAt < thirtyDaysAgoIso) continue;
      for (const item of inv.items) {
        const netQty = Math.max(0, item.quantity - (item.returnedQuantity || 0));
        if (netQty <= 0) continue;
        sold30dMap.set(item.productId, Number(((sold30dMap.get(item.productId) || 0) + netQty).toFixed(3)));
      }
    }
    const groups = /* @__PURE__ */ new Map();
    for (const p of products) {
      const sold30d = sold30dMap.get(p.id) || 0;
      const velocityPerDay = Number((sold30d / 30).toFixed(2));
      const daysRemaining = velocityPerDay > 0 && p.stockQty > 0 ? Math.floor(p.stockQty / velocityPerDay) : p.stockQty <= 0 ? 0 : null;
      const needsReorder = p.stockQty <= p.minStockAlert || daysRemaining !== null && daysRemaining <= 7;
      if (!needsReorder) continue;
      const targetLevel = Math.max(p.minStockAlert * 2, p.maxStockLimit, Math.ceil(velocityPerDay * 14));
      const suggestedQty = Math.max(1, Math.ceil(targetLevel - Math.max(0, p.stockQty)));
      const unitCost = Number(p.currentCostPrice || 0);
      const estimatedCost = roundMoney(suggestedQty * unitCost);
      const sup = (p.supplierId ? supplierById.get(p.supplierId) : void 0) || suppliers[0];
      const supId = (sup == null ? void 0 : sup.id) || "unassigned";
      const group = groups.get(supId) || {
        supplierId: supId,
        supplierName: (sup == null ? void 0 : sup.name) || "\u0645\u0648\u0631\u062F \u063A\u064A\u0631 \u0645\u062D\u062F\u062F",
        supplierPhone: (sup == null ? void 0 : sup.phone) || "",
        totalEstimatedCost: 0,
        items: []
      };
      const itemRow = {
        productId: p.id,
        productName: p.name,
        unit: p.unit,
        currentStock: p.stockQty,
        minStockAlert: p.minStockAlert,
        maxStockLimit: p.maxStockLimit,
        velocityPerDay,
        daysRemaining,
        suggestedQty,
        unitCost,
        estimatedCost
      };
      group.items.push(itemRow);
      group.totalEstimatedCost = roundMoney(group.totalEstimatedCost + estimatedCost);
      groups.set(supId, group);
    }
    return Array.from(groups.values()).map((g) => ({
      ...g,
      items: g.items.sort((a, b) => a.currentStock - b.currentStock)
    })).sort((a, b) => b.items.length - a.items.length);
  }
};

// src/server/db/batchAndPromotionRepo.ts
var import_node_crypto2 = __toESM(require("crypto"), 1);
var BatchAndPromotionRepository = class {
  constructor(db) {
    this.db = db;
  }
  ensureDefaultBatchesAndPromotions() {
    const batchCount = this.db.prepare("SELECT COUNT(*) AS c FROM product_batches").get().c;
    if (Number(batchCount || 0) === 0) {
      const now = /* @__PURE__ */ new Date();
      const isoDaysFromNow = (days) => new Date(now.getTime() + days * 24 * 3600 * 1e3).toISOString().slice(0, 10);
      const created = now.toISOString();
      const seedBatches = [
        ["prd-grocery-1", "\u0644\u0628\u0646 \u062C\u0647\u064A\u0646\u0629 \u0643\u0627\u0645\u0644 \u0627\u0644\u062F\u0633\u0645", "LOT-JH-104", isoDaysFromNow(12), 20, 39, "sup-1"],
        ["prd-grocery-1", "\u0644\u0628\u0646 \u062C\u0647\u064A\u0646\u0629 \u0643\u0627\u0645\u0644 \u0627\u0644\u062F\u0633\u0645", "LOT-JH-119", isoDaysFromNow(75), 28, 39, "sup-1"],
        ["prd-grocery-4", "\u062C\u0628\u0646\u0629 \u0639\u0628\u0648\u0631 \u0644\u0627\u0646\u062F \u0641\u064A\u062A\u0627", "LOT-OB-220", isoDaysFromNow(18), 16, 41, "sup-1"],
        ["prd-grocery-8", "\u0639\u0635\u064A\u0631 \u0628\u064A\u062A\u064A \u062A\u0631\u0648\u0628\u064A\u0643\u0627\u0646\u0627 \u0645\u0627\u0646\u062C\u0648", "LOT-BT-088", isoDaysFromNow(9), 4, 24, "sup-1"],
        ["prd-cosmetics-1", "\u063A\u0633\u0648\u0644 \u0644\u0627\u0631\u0648\u0634 \u0628\u0648\u0632\u064A\u0647 \u0644\u0644\u0628\u0634\u0631\u0629 \u0627\u0644\u062F\u0647\u0646\u064A\u0629", "LOT-LR-501", isoDaysFromNow(240), 12, 440, "sup-2"]
      ];
      const checkProd = this.db.prepare("SELECT id FROM products WHERE id = ?");
      const ins = this.db.prepare(
        `INSERT OR IGNORE INTO product_batches (id, product_id, product_name, batch_code, expiry_date, qty, cost_price, supplier_id, purchase_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      );
      seedBatches.forEach(([pid, pname, code, exp, qty, cost, sup], idx) => {
        if (checkProd.get(pid)) {
          ins.run(`bat-seed-${idx + 1}`, pid, pname, code, exp, qty, cost, sup, created);
        }
      });
    }
    const promoCount = this.db.prepare("SELECT COUNT(*) AS c FROM store_promotions").get().c;
    if (Number(promoCount || 0) === 0) {
      const created = (/* @__PURE__ */ new Date()).toISOString();
      const insPromo = this.db.prepare(
        `INSERT OR IGNORE INTO store_promotions (id, name, active, rule_type, value, min_subtotal, min_qty, category, product_id, starts_at, ends_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)`
      );
      insPromo.run("prm-vip-500", "\u062E\u0635\u0645 5% \u0639\u0644\u0649 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0641\u0648\u0642 500 \u062C.\u0645", 1, "percent", 5, 500, 0, "all", created);
      insPromo.run("prm-pasta-3", "\u0627\u0634\u062A\u0631\u064A 3 \u0645\u0643\u0631\u0648\u0646\u0629 \u0648\u0627\u062D\u0635\u0644 \u0639\u0644\u0649 \u062E\u0635\u0645 10 \u062C.\u0645", 1, "fixed", 10, 0, 3, "\u0645\u0643\u0631\u0648\u0646\u0629 \u0648\u0628\u0642\u0648\u0644\u064A\u0627\u062A", created);
    }
  }
  mapBatchRow(r) {
    return {
      id: String(r.id),
      productId: String(r.product_id),
      productName: String(r.product_name),
      batchCode: String(r.batch_code),
      expiryDate: r.expiry_date ? String(r.expiry_date) : null,
      qty: Number(r.qty || 0),
      costPrice: Number(r.cost_price || 0),
      supplierId: r.supplier_id ? String(r.supplier_id) : null,
      purchaseId: r.purchase_id ? String(r.purchase_id) : null,
      createdAt: String(r.created_at)
    };
  }
  listBatches(productId) {
    const rows = productId ? this.db.prepare(
      `SELECT * FROM product_batches
             WHERE product_id = ?
             ORDER BY CASE WHEN expiry_date IS NULL OR expiry_date = '' THEN 1 ELSE 0 END ASC, expiry_date ASC, created_at ASC`
    ).all(productId) : this.db.prepare(
      `SELECT * FROM product_batches
             ORDER BY CASE WHEN expiry_date IS NULL OR expiry_date = '' THEN 1 ELSE 0 END ASC, expiry_date ASC, created_at DESC`
    ).all();
    return rows.map((r) => this.mapBatchRow(r));
  }
  createBatch(input) {
    const prod = this.db.prepare("SELECT id, name, current_cost_price, stock_qty, supplier_id FROM products WHERE id = ?").get(input.productId);
    if (!prod) throw new Error("\u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const qty = Number(input.qty);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error("\u0643\u0645\u064A\u0629 \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0629 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631.");
    const code = sanitizeText(input.batchCode, 64) || `LOT-${Date.now().toString().slice(-6)}`;
    const expiryDate = input.expiryDate && String(input.expiryDate).trim() ? String(input.expiryDate).trim().slice(0, 10) : null;
    const costPrice = input.costPrice !== void 0 && Number.isFinite(Number(input.costPrice)) ? roundMoney(Number(input.costPrice)) : Number(prod.current_cost_price || 0);
    const id = `bat-${import_node_crypto2.default.randomBytes(4).toString("hex")}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const tx = this.db.transaction(() => {
      var _a, _b, _c;
      this.db.prepare(
        `INSERT INTO product_batches (id, product_id, product_name, batch_code, expiry_date, qty, cost_price, supplier_id, purchase_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        prod.id,
        prod.name,
        code,
        expiryDate,
        Number(qty.toFixed(3)),
        costPrice,
        (_b = (_a = input.supplierId) != null ? _a : prod.supplier_id) != null ? _b : null,
        (_c = input.purchaseId) != null ? _c : null,
        now
      );
      if (input.syncProductStock) {
        const nextStock = Number((Number(prod.stock_qty) + qty).toFixed(3));
        this.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(nextStock, now, prod.id);
      }
    });
    tx();
    const row = this.db.prepare("SELECT * FROM product_batches WHERE id = ?").get(id);
    return this.mapBatchRow(row);
  }
  deleteBatch(id) {
    this.db.prepare("DELETE FROM product_batches WHERE id = ?").run(id);
  }
  /**
   * FEFO consumption: deducts sold qty starting from earliest non-null expiry date.
   */
  consumeFefoBatches(productId, qtyToConsume) {
    let remaining = Number(qtyToConsume);
    if (!Number.isFinite(remaining) || remaining <= 0) return;
    const batches = this.db.prepare(
      `SELECT id, qty FROM product_batches
         WHERE product_id = ? AND qty > 0
         ORDER BY CASE WHEN expiry_date IS NULL OR expiry_date = '' THEN 1 ELSE 0 END ASC, expiry_date ASC, created_at ASC`
    ).all(productId);
    const upd = this.db.prepare("UPDATE product_batches SET qty = ? WHERE id = ?");
    for (const batch of batches) {
      if (remaining <= 1e-4) break;
      const take = Math.min(remaining, Number(batch.qty));
      const next = Number(Math.max(0, Number(batch.qty) - take).toFixed(3));
      upd.run(next, batch.id);
      remaining = Number((remaining - take).toFixed(3));
    }
  }
  /**
   * Restores returned quantity onto the most recent active or historical batch for that product.
   */
  restoreBatchQty(productId, qtyToRestore) {
    const qty = Number(qtyToRestore);
    if (!Number.isFinite(qty) || qty <= 0) return;
    const latestBatch = this.db.prepare(
      `SELECT id, qty FROM product_batches
         WHERE product_id = ?
         ORDER BY CASE WHEN expiry_date IS NULL OR expiry_date = '' THEN 1 ELSE 0 END ASC, expiry_date DESC, created_at DESC
         LIMIT 1`
    ).get(productId);
    if (latestBatch) {
      const next = Number((Number(latestBatch.qty) + qty).toFixed(3));
      this.db.prepare("UPDATE product_batches SET qty = ? WHERE id = ?").run(next, latestBatch.id);
    }
  }
  getExpiringSoonBatches(withinDays = 30) {
    const cutoff = new Date(Date.now() + withinDays * 24 * 3600 * 1e3).toISOString().slice(0, 10);
    const rows = this.db.prepare(
      `SELECT * FROM product_batches
         WHERE qty > 0 AND expiry_date IS NOT NULL AND expiry_date != '' AND expiry_date <= ?
         ORDER BY expiry_date ASC`
    ).all(cutoff);
    return rows.map((r) => this.mapBatchRow(r));
  }
  mapPromoRow(r) {
    return {
      id: String(r.id),
      name: String(r.name),
      active: Boolean(r.active),
      ruleType: String(r.rule_type),
      value: Number(r.value || 0),
      minSubtotal: Number(r.min_subtotal || 0),
      minQty: Number(r.min_qty || 0),
      category: String(r.category || "all"),
      productId: r.product_id ? String(r.product_id) : null,
      startsAt: r.starts_at ? String(r.starts_at) : null,
      endsAt: r.ends_at ? String(r.ends_at) : null,
      createdAt: String(r.created_at)
    };
  }
  listPromotions() {
    const rows = this.db.prepare("SELECT * FROM store_promotions ORDER BY active DESC, created_at DESC").all();
    return rows.map((r) => this.mapPromoRow(r));
  }
  createPromotion(input) {
    const name = sanitizeText(input.name, 140);
    if (!name) throw new Error("\u0627\u0633\u0645 \u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u062A\u0631\u0648\u064A\u062C\u064A \u0645\u0637\u0644\u0648\u0628.");
    const value = Number(input.value || 0);
    if (!Number.isFinite(value) || value <= 0) throw new Error("\u0642\u064A\u0645\u0629 \u0627\u0644\u0639\u0631\u0636 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631.");
    if (input.ruleType === "percent" && value > 90) {
      throw new Error("\u0646\u0633\u0628\u0629 \u0627\u0644\u062E\u0635\u0645 \u0644\u0627 \u064A\u0645\u0643\u0646 \u0623\u0646 \u062A\u062A\u062C\u0627\u0648\u0632 90%.");
    }
    const id = `prm-${import_node_crypto2.default.randomBytes(4).toString("hex")}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `INSERT INTO store_promotions (id, name, active, rule_type, value, min_subtotal, min_qty, category, product_id, starts_at, ends_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name,
      input.active === false ? 0 : 1,
      input.ruleType || "percent",
      roundMoney(value),
      roundMoney(Math.max(0, Number(input.minSubtotal || 0))),
      Math.max(0, Number(input.minQty || 0)),
      sanitizeText(input.category || "all", 80) || "all",
      input.productId || null,
      input.startsAt ? String(input.startsAt).trim() : null,
      input.endsAt ? String(input.endsAt).trim() : null,
      now
    );
    const row = this.db.prepare("SELECT * FROM store_promotions WHERE id = ?").get(id);
    return this.mapPromoRow(row);
  }
  updatePromotion(id, patch) {
    const existingRow = this.db.prepare("SELECT * FROM store_promotions WHERE id = ?").get(id);
    if (!existingRow) throw new Error("\u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u062A\u0631\u0648\u064A\u062C\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const existing = this.mapPromoRow(existingRow);
    const nextActive = patch.active !== void 0 ? patch.active ? 1 : 0 : existing.active ? 1 : 0;
    const nextName = patch.name !== void 0 ? sanitizeText(patch.name, 140) || existing.name : existing.name;
    const nextValue = patch.value !== void 0 ? roundMoney(Math.max(0.01, Number(patch.value))) : existing.value;
    const nextMinSubtotal = patch.minSubtotal !== void 0 ? roundMoney(Math.max(0, Number(patch.minSubtotal))) : existing.minSubtotal;
    const nextMinQty = patch.minQty !== void 0 ? Math.max(0, Number(patch.minQty)) : existing.minQty;
    const nextRule = patch.ruleType || existing.ruleType;
    const nextCat = patch.category !== void 0 ? sanitizeText(patch.category, 80) || "all" : existing.category;
    const nextProd = patch.productId !== void 0 ? patch.productId : existing.productId;
    this.db.prepare(
      `UPDATE store_promotions
         SET name = ?, active = ?, rule_type = ?, value = ?, min_subtotal = ?, min_qty = ?, category = ?, product_id = ?, starts_at = ?, ends_at = ?
         WHERE id = ?`
    ).run(
      nextName,
      nextActive,
      nextRule,
      nextValue,
      nextMinSubtotal,
      nextMinQty,
      nextCat,
      nextProd,
      patch.startsAt !== void 0 ? patch.startsAt : existing.startsAt,
      patch.endsAt !== void 0 ? patch.endsAt : existing.endsAt,
      id
    );
    const updated = this.db.prepare("SELECT * FROM store_promotions WHERE id = ?").get(id);
    return this.mapPromoRow(updated);
  }
  deletePromotion(id) {
    this.db.prepare("DELETE FROM store_promotions WHERE id = ?").run(id);
  }
};

// src/server/db/dataExchangeRepo.ts
function pickVal(r, keys) {
  for (const k of keys) {
    if (r[k] !== void 0 && r[k] !== null && String(r[k]).trim() !== "") return r[k];
  }
  return void 0;
}
function parseTierLabel(val) {
  if (!val) return void 0;
  const s = String(val).trim().toLowerCase();
  if (s === "wholesale" || s === "\u062C\u0645\u0644\u0629") return "wholesale";
  if (s === "half_wholesale" || s === "\u0646\u0635\u0641 \u062C\u0645\u0644\u0629") return "half_wholesale";
  if (s === "retail" || s === "\u0642\u0637\u0627\u0639\u064A") return "retail";
  return void 0;
}
var DataExchangeRepository = class {
  constructor(db, deps) {
    this.db = db;
    this.deps = deps;
  }
  exportBackupJson() {
    return {
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      settings: this.deps.getSettings(),
      products: this.db.prepare("SELECT * FROM products").all(),
      batches: this.deps.getBatches(),
      promotions: this.deps.getPromotions(),
      priceHistory: this.deps.getPriceHistory(),
      invoices: this.deps.getInvoices(),
      purchases: this.deps.getPurchaseOrders(),
      expenses: this.deps.getExpenses(),
      customers: this.deps.getCustomers(),
      suppliers: this.deps.getSuppliers(),
      transactions: this.deps.getTransactions(),
      movements: this.deps.getMovements(200),
      equityPartners: this.deps.getEquityPartners(),
      equityDrawings: this.deps.getEquityDrawings(),
      customReportPresets: this.deps.getCustomReportPresets(),
      auditLogs: this.deps.getAuditLogs(100)
    };
  }
  importProductsBatch(rows, actorName = "\u0627\u0633\u062A\u064A\u0631\u0627\u062F Excel", options) {
    const settings = this.deps.getSettings();
    const duplicateMode = (options == null ? void 0 : options.duplicateMode) === "skip" ? "skip" : "update";
    const stockUpdateMode = (options == null ? void 0 : options.stockUpdateMode) === "add" || (options == null ? void 0 : options.stockUpdateMode) === "ignore" ? options.stockUpdateMode : "replace";
    const summary = {
      entity: "products",
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: []
    };
    const existingAll = this.deps.getAllProducts();
    const byBarcode = new Map(existingAll.map((p) => [p.barcode.trim(), p]));
    const bySku = new Map(existingAll.map((p) => [p.sku.trim().toLowerCase(), p]));
    const byId = new Map(existingAll.map((p) => [p.id, p]));
    const suppliersList = this.deps.getSuppliers();
    const supplierById = new Map(suppliersList.map((s) => [s.id, s]));
    const supplierByName = new Map(suppliersList.map((s) => [s.name.trim().toLowerCase(), s]));
    const parseOptionalNum = (val) => {
      if (val === void 0 || val === null) return void 0;
      const cleaned = String(val).replace(/,/g, "").trim();
      if (!cleaned) return void 0;
      const n = Number(cleaned);
      return Number.isFinite(n) ? n : NaN;
    };
    const tx = this.db.transaction(() => {
      rows.forEach((row, idx) => {
        try {
          const idVal = String(pickVal(row, ["id"]) || "").trim();
          const barcode = String(pickVal(row, ["barcode", "\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F", "Barcode"]) || "").trim();
          const sku = String(pickVal(row, ["sku", "\u0627\u0644\u0643\u0648\u062F", "\u0631\u0645\u0632 \u0627\u0644\u0635\u0646\u0641", "SKU"]) || "").trim();
          const name = String(pickVal(row, ["name", "\u0627\u0644\u0627\u0633\u0645", "\u0627\u0633\u0645 \u0627\u0644\u0635\u0646\u0641", "\u0627\u0644\u0635\u0646\u0641"]) || "").trim();
          const matched = (idVal ? byId.get(idVal) : void 0) || (barcode ? byBarcode.get(barcode) : void 0) || (sku ? bySku.get(sku.toLowerCase()) : void 0);
          if (!matched && !name) {
            summary.skipped += 1;
            return;
          }
          const category = String(
            pickVal(row, ["category", "\u0627\u0644\u0642\u0633\u0645", "\u0627\u0644\u0641\u0626\u0629", "\u0627\u0644\u062A\u0635\u0646\u064A\u0641"]) || (matched ? matched.category : "\u0639\u0627\u0645")
          ).trim();
          const unit = String(
            pickVal(row, ["unit", "\u0627\u0644\u0648\u062D\u062F\u0629"]) || (matched ? matched.unit : "\u0642\u0637\u0639\u0629")
          ).trim();
          const attributeValue = String(
            pickVal(row, ["attributeValue", "\u0627\u0644\u0645\u0642\u0627\u0633 / \u0627\u0644\u0635\u0641\u0629", "\u0627\u0644\u0645\u0648\u0627\u0635\u0641\u0627\u062A", "\u0627\u0644\u0635\u0641\u0629"]) || (matched ? matched.attributeValue : "")
          ).trim();
          const costParsed = parseOptionalNum(
            pickVal(row, [
              "currentCostPrice",
              "costPrice",
              "\u0633\u0639\u0631 \u0627\u0644\u0634\u0631\u0627\u0621",
              "\u0633\u0639\u0631 \u0627\u0644\u0634\u0631\u0627\u0621 (\u0627\u0644\u062A\u0643\u0644\u0641\u0629)",
              "\u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629",
              "\u0627\u0644\u062A\u0643\u0644\u0641\u0629",
              "\u0634\u0631\u0627\u0621"
            ])
          );
          const saleParsed = parseOptionalNum(
            pickVal(row, [
              "currentSalePrice",
              "salePrice",
              "\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639",
              "\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639 (\u0642\u0637\u0627\u0639\u064A)",
              "\u0633\u0639\u0631 \u0627\u0644\u0642\u0637\u0627\u0639\u064A",
              "\u0642\u0637\u0627\u0639\u064A",
              "\u0627\u0644\u0633\u0639\u0631"
            ])
          );
          const halfParsed = parseOptionalNum(
            pickVal(row, ["halfWholesalePrice", "\u0633\u0639\u0631 \u0646\u0635\u0641 \u0627\u0644\u062C\u0645\u0644\u0629", "\u0633\u0639\u0631 \u0646\u0635\u0641 \u062C\u0645\u0644\u0629", "\u0646\u0635\u0641 \u062C\u0645\u0644\u0629", "\u0646\u0635 \u062C\u0645\u0644\u0629"])
          );
          const wholeParsed = parseOptionalNum(
            pickVal(row, ["wholesalePrice", "\u0633\u0639\u0631 \u0627\u0644\u062C\u0645\u0644\u0629", "\u0633\u0639\u0631 \u062C\u0645\u0644\u0629", "\u062C\u0645\u0644\u0629"])
          );
          const stockParsed = parseOptionalNum(
            pickVal(row, ["stockQty", "\u0627\u0644\u0643\u0645\u064A\u0629", "\u0627\u0644\u0631\u0635\u064A\u062F", "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A", "\u0627\u0644\u0645\u062E\u0632\u0648\u0646"])
          );
          const minParsed = parseOptionalNum(
            pickVal(row, ["minStockAlert", "\u062D\u062F \u0627\u0644\u0637\u0644\u0628", "\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649"])
          );
          const maxParsed = parseOptionalNum(
            pickVal(row, ["maxStockLimit", "\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649"])
          );
          const costPrice = costParsed != null ? costParsed : 0;
          const salePrice = saleParsed != null ? saleParsed : 0;
          const stockQty = stockParsed != null ? stockParsed : 0;
          const minAlert = minParsed != null ? minParsed : 5;
          const maxLimit = maxParsed != null ? maxParsed : 60;
          const activityId = String(
            pickVal(row, ["activityId", "\u0627\u0644\u0646\u0634\u0627\u0637"]) || settings.activityId
          );
          const supplierRaw = String(
            pickVal(row, ["supplierId", "supplierName", "\u0627\u0644\u0645\u0648\u0631\u062F", "\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u0631\u062F"]) || ""
          ).trim();
          const resolvedSupplier = supplierRaw ? supplierById.get(supplierRaw) || supplierByName.get(supplierRaw.toLowerCase()) : void 0;
          if (!Number.isFinite(salePrice) || salePrice < 0 || !Number.isFinite(costPrice) || costPrice < 0 || halfParsed !== void 0 && (!Number.isFinite(halfParsed) || halfParsed < 0) || wholeParsed !== void 0 && (!Number.isFinite(wholeParsed) || wholeParsed < 0) || !Number.isFinite(stockQty)) {
            summary.errors.push(`\u0635\u0641 ${idx + 2}: \u0642\u064A\u0645\u0629 \u0633\u0639\u0631 \u0623\u0648 \u0643\u0645\u064A\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0635\u0646\u0641 "${name || (matched == null ? void 0 : matched.name) || barcode || sku}"`);
            summary.skipped += 1;
            return;
          }
          if (matched) {
            if (duplicateMode === "skip") {
              summary.skipped += 1;
              return;
            }
            this.deps.updateProductPriceOrInfo(matched.id, {
              name: name || matched.name,
              category,
              unit,
              attributeValue,
              barcode: barcode || matched.barcode,
              currentCostPrice: costParsed !== void 0 && costPrice >= 0 ? costPrice : matched.currentCostPrice,
              currentSalePrice: saleParsed !== void 0 && salePrice > 0 ? salePrice : matched.currentSalePrice,
              halfWholesalePrice: halfParsed !== void 0 && halfParsed > 0 ? halfParsed : matched.halfWholesalePrice,
              wholesalePrice: wholeParsed !== void 0 && wholeParsed > 0 ? wholeParsed : matched.wholesalePrice,
              minStockAlert: minParsed !== void 0 ? Math.max(0, minAlert) : matched.minStockAlert,
              maxStockLimit: maxParsed !== void 0 ? Math.max(0, maxLimit) : matched.maxStockLimit,
              reason: "\u062A\u062D\u062F\u064A\u062B \u062C\u0645\u0627\u0639\u064A \u0639\u0628\u0631 \u0645\u0644\u0641 Excel / CSV",
              actorName
            });
            if (sku && sku.toLowerCase() !== matched.sku.toLowerCase() && !bySku.has(sku.toLowerCase())) {
              this.db.prepare("UPDATE products SET sku = ?, updated_at = ? WHERE id = ?").run(sku, (/* @__PURE__ */ new Date()).toISOString(), matched.id);
            }
            if (resolvedSupplier) {
              this.db.prepare("UPDATE products SET supplier_id = ?, updated_at = ? WHERE id = ?").run(resolvedSupplier.id, (/* @__PURE__ */ new Date()).toISOString(), matched.id);
            }
            if (stockUpdateMode !== "ignore" && stockParsed !== void 0) {
              const targetQty = stockUpdateMode === "add" ? Number((matched.stockQty + Math.max(0, stockQty)).toFixed(3)) : Math.max(0, stockQty);
              const delta = Number((targetQty - matched.stockQty).toFixed(3));
              if (Math.abs(delta) >= 1e-3) {
                this.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(targetQty, (/* @__PURE__ */ new Date()).toISOString(), matched.id);
              }
            }
            summary.updated += 1;
          } else {
            const created = this.deps.createProduct({
              name,
              sku: sku || void 0,
              barcode: barcode || void 0,
              category,
              unit,
              attributeValue,
              currentCostPrice: costPrice,
              currentSalePrice: salePrice,
              halfWholesalePrice: halfParsed !== void 0 && halfParsed > 0 ? halfParsed : void 0,
              wholesalePrice: wholeParsed !== void 0 && wholeParsed > 0 ? wholeParsed : void 0,
              stockQty: Math.max(0, stockQty),
              minStockAlert: Math.max(0, minAlert),
              maxStockLimit: Math.max(0, maxLimit),
              supplierId: (resolvedSupplier == null ? void 0 : resolvedSupplier.id) || null,
              actorName,
              terminalName: "\u0627\u0633\u062A\u064A\u0631\u0627\u062F Excel / CSV"
            });
            if (activityId !== settings.activityId) {
              this.db.prepare("UPDATE products SET activity_id = ? WHERE id = ?").run(activityId, created.product.id);
            }
            byBarcode.set(created.product.barcode, created.product);
            bySku.set(created.product.sku.toLowerCase(), created.product);
            summary.inserted += 1;
          }
        } catch (err) {
          summary.errors.push(
            `\u0635\u0641 ${idx + 2}: ${err instanceof Error ? err.message : "\u062E\u0637\u0623 \u063A\u064A\u0631 \u0645\u062A\u0648\u0642\u0639"}`
          );
          summary.skipped += 1;
        }
      });
    });
    tx();
    return summary;
  }
  importCustomersBatch(rows) {
    const summary = {
      entity: "customers",
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: []
    };
    const existing = this.deps.getCustomers();
    const byPhone = new Map(existing.filter((c) => c.phone).map((c) => [c.phone.trim(), c]));
    const byName = new Map(existing.map((c) => [c.name.trim(), c]));
    const parseOptionalNum = (val) => {
      if (val === void 0 || val === null) return void 0;
      const cleaned = String(val).replace(/,/g, "").trim();
      if (!cleaned) return void 0;
      const n = Number(cleaned);
      return Number.isFinite(n) ? n : NaN;
    };
    const tx = this.db.transaction(() => {
      rows.forEach((row, idx) => {
        var _a;
        try {
          const name = String(pickVal(row, ["name", "\u0627\u0644\u0627\u0633\u0645", "\u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644"]) || "").trim();
          if (!name) {
            summary.skipped += 1;
            return;
          }
          const phone = String(
            pickVal(row, ["phone", "\u0627\u0644\u0647\u0627\u062A\u0641", "\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641", "\u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644"]) || ""
          ).trim();
          const openingParsed = parseOptionalNum(
            pickVal(row, [
              "openingBalance",
              "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A",
              "\u0631\u0635\u064A\u062F \u0623\u0648\u0644 \u0627\u0644\u0645\u062F\u0629",
              "\u0631\u0635\u064A\u062F \u0627\u0648\u0644 \u0627\u0644\u0645\u062F\u0629",
              "\u0631\u0635\u064A\u062F \u0633\u0627\u0628\u0642",
              "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0645\u0633\u062A\u062D\u0642",
              "balanceDue"
            ])
          );
          if (openingParsed !== void 0 && !Number.isFinite(openingParsed)) {
            throw new Error(`\u0642\u064A\u0645\u0629 \u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0639\u0645\u064A\u0644 "${name}"`);
          }
          const creditLimit = Number((_a = pickVal(row, ["creditLimit", "\u0627\u0644\u062D\u062F \u0627\u0644\u0627\u0626\u062A\u0645\u0627\u0646\u064A"])) != null ? _a : 0);
          const defaultPriceTier = parseTierLabel(
            pickVal(row, ["defaultPriceTier", "\u0634\u0631\u064A\u062D\u0629 \u0627\u0644\u062A\u0633\u0639\u064A\u0631", "\u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A"])
          );
          const defaultDiscountRaw = pickVal(row, ["defaultDiscountPercent", "\u0646\u0633\u0628\u0629 \u0627\u0644\u062E\u0635\u0645 \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A\u0629", "\u0627\u0644\u062E\u0635\u0645 %"]);
          const defaultDiscountPercent = defaultDiscountRaw !== void 0 ? Number(defaultDiscountRaw) : void 0;
          const notes = String(pickVal(row, ["notes", "\u0645\u0644\u0627\u062D\u0638\u0627\u062A"]) || "").trim();
          const matched = (phone ? byPhone.get(phone) : void 0) || byName.get(name);
          if (matched) {
            const patch = {
              name,
              phone: phone || matched.phone,
              creditLimit,
              defaultPriceTier,
              defaultDiscountPercent,
              notes
            };
            if (openingParsed !== void 0) {
              patch.openingBalance = openingParsed;
            }
            this.deps.updateCustomer(matched.id, patch);
            summary.updated += 1;
          } else {
            const created = this.deps.addCustomer({
              name,
              phone,
              openingBalance: openingParsed != null ? openingParsed : 0,
              creditLimit,
              defaultPriceTier,
              defaultDiscountPercent,
              notes
            });
            if (phone) byPhone.set(phone, created);
            byName.set(name, created);
            summary.inserted += 1;
          }
        } catch (err) {
          summary.errors.push(`\u0635\u0641 ${idx + 2}: ${err instanceof Error ? err.message : "\u062E\u0637\u0623"}`);
          summary.skipped += 1;
        }
      });
    });
    tx();
    return summary;
  }
  importSuppliersBatch(rows) {
    const summary = {
      entity: "suppliers",
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: []
    };
    const existing = this.deps.getSuppliers();
    const byPhone = new Map(existing.filter((s) => s.phone).map((s) => [s.phone.trim(), s]));
    const byName = new Map(existing.map((s) => [s.name.trim(), s]));
    const parseOptionalNum = (val) => {
      if (val === void 0 || val === null) return void 0;
      const cleaned = String(val).replace(/,/g, "").trim();
      if (!cleaned) return void 0;
      const n = Number(cleaned);
      return Number.isFinite(n) ? n : NaN;
    };
    const tx = this.db.transaction(() => {
      rows.forEach((row, idx) => {
        try {
          const name = String(pickVal(row, ["name", "\u0627\u0644\u0627\u0633\u0645", "\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u0631\u062F"]) || "").trim();
          if (!name) {
            summary.skipped += 1;
            return;
          }
          const phone = String(pickVal(row, ["phone", "\u0627\u0644\u0647\u0627\u062A\u0641", "\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641"]) || "").trim();
          const category = String(
            pickVal(row, ["category", "\u0627\u0644\u0646\u0634\u0627\u0637 / \u0627\u0644\u062A\u062E\u0635\u0635", "\u0627\u0644\u0642\u0633\u0645"]) || "\u062A\u0648\u0631\u064A\u062F \u0639\u0627\u0645"
          ).trim();
          const openingParsed = parseOptionalNum(
            pickVal(row, [
              "openingBalance",
              "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A",
              "\u0631\u0635\u064A\u062F \u0623\u0648\u0644 \u0627\u0644\u0645\u062F\u0629",
              "\u0631\u0635\u064A\u062F \u0627\u0648\u0644 \u0627\u0644\u0645\u062F\u0629",
              "\u0631\u0635\u064A\u062F \u0633\u0627\u0628\u0642",
              "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0645\u0633\u062A\u062D\u0642",
              "balanceDue"
            ])
          );
          if (openingParsed !== void 0 && !Number.isFinite(openingParsed)) {
            throw new Error(`\u0642\u064A\u0645\u0629 \u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0645\u0648\u0631\u062F "${name}"`);
          }
          const notes = String(pickVal(row, ["notes", "\u0645\u0644\u0627\u062D\u0638\u0627\u062A"]) || "").trim();
          const matched = (phone ? byPhone.get(phone) : void 0) || byName.get(name);
          if (matched) {
            const patch = {
              name,
              phone: phone || matched.phone,
              category,
              notes
            };
            if (openingParsed !== void 0) {
              patch.openingBalance = openingParsed;
            }
            this.deps.updateSupplier(matched.id, patch);
            summary.updated += 1;
          } else {
            const created = this.deps.addSupplier({
              name,
              phone,
              category,
              openingBalance: openingParsed != null ? openingParsed : 0,
              notes
            });
            if (phone) byPhone.set(phone, created);
            byName.set(name, created);
            summary.inserted += 1;
          }
        } catch (err) {
          summary.errors.push(`\u0635\u0641 ${idx + 2}: ${err instanceof Error ? err.message : "\u062E\u0637\u0623"}`);
          summary.skipped += 1;
        }
      });
    });
    tx();
    return summary;
  }
  importExpensesBatch(rows, actorName = "\u0627\u0633\u062A\u064A\u0631\u0627\u062F Excel") {
    const summary = {
      entity: "expenses",
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: []
    };
    const tx = this.db.transaction(() => {
      rows.forEach((row, idx) => {
        var _a;
        try {
          const title = String(pickVal(row, ["title", "\u0627\u0644\u0628\u064A\u0627\u0646", "\u0628\u0646\u062F \u0627\u0644\u0645\u0635\u0631\u0648\u0641"]) || "").trim();
          const amount = Number((_a = pickVal(row, ["amount", "\u0627\u0644\u0645\u0628\u0644\u063A"])) != null ? _a : 0);
          if (!title || !Number.isFinite(amount) || amount <= 0) {
            summary.skipped += 1;
            return;
          }
          const category = String(
            pickVal(row, ["category", "\u0627\u0644\u0641\u0626\u0629", "\u0627\u0644\u062A\u0635\u0646\u064A\u0641"]) || "misc"
          );
          const paymentSource = String(
            pickVal(row, ["paymentSource", "\u062C\u0647\u0629 \u0627\u0644\u0635\u0631\u0641"]) || "cash_drawer"
          );
          const receiptRef = String(
            pickVal(row, ["receiptRef", "\u0631\u0642\u0645 \u0627\u0644\u0625\u064A\u0635\u0627\u0644", "\u0627\u0644\u0645\u0631\u062C\u0639"]) || ""
          ).trim();
          const createdAtRaw = pickVal(row, ["createdAt", "\u0627\u0644\u062A\u0627\u0631\u064A\u062E", "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0645\u0635\u0631\u0648\u0641"]);
          const createdAt = createdAtRaw ? String(createdAtRaw) : void 0;
          const treasuryNameRaw = String(pickVal(row, ["treasuryName", "\u0627\u0644\u062E\u0632\u064A\u0646\u0629"]) || "").trim();
          const matchedTreasury = treasuryNameRaw ? this.deps.getTreasuries().find((t) => t.name === treasuryNameRaw) : void 0;
          const notes = String(pickVal(row, ["notes", "\u0645\u0644\u0627\u062D\u0638\u0627\u062A"]) || "").trim();
          this.deps.createExpense({
            title,
            category,
            amount,
            paymentSource,
            treasuryId: (matchedTreasury == null ? void 0 : matchedTreasury.id) || null,
            receiptRef,
            createdAt,
            actorName,
            notes
          });
          summary.inserted += 1;
        } catch (err) {
          summary.errors.push(`\u0635\u0641 ${idx + 2}: ${err instanceof Error ? err.message : "\u062E\u0637\u0623"}`);
          summary.skipped += 1;
        }
      });
    });
    tx();
    return summary;
  }
  restoreBackupJson(backup, actorName = "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644") {
    if (!backup || typeof backup !== "object") {
      throw new Error("\u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.");
    }
    const counts = { products: 0, customers: 0, suppliers: 0, expenses: 0 };
    if (backup.settings && typeof backup.settings === "object") {
      const s = backup.settings;
      this.deps.updateStoreSettings({
        storeName: typeof s.storeName === "string" ? s.storeName : void 0,
        phone: typeof s.phone === "string" ? s.phone : void 0,
        address: typeof s.address === "string" ? s.address : void 0,
        taxNumber: typeof s.taxNumber === "string" ? s.taxNumber : void 0,
        receiptFooter: typeof s.receiptFooter === "string" ? s.receiptFooter : void 0,
        vatPercent: s.vatPercent !== void 0 ? Number(s.vatPercent) : void 0,
        allowNegativeStock: s.allowNegativeStock !== void 0 ? Boolean(s.allowNegativeStock) : void 0,
        autoPrintAfterSale: s.autoPrintAfterSale !== void 0 ? Boolean(s.autoPrintAfterSale) : void 0
      });
    }
    if (Array.isArray(backup.suppliers)) {
      const res = this.importSuppliersBatch(backup.suppliers);
      counts.suppliers = res.inserted + res.updated;
    }
    if (Array.isArray(backup.customers)) {
      const res = this.importCustomersBatch(backup.customers);
      counts.customers = res.inserted + res.updated;
    }
    if (Array.isArray(backup.products)) {
      const mapped = backup.products.map((p) => {
        var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
        return {
          id: p.id,
          sku: p.sku,
          barcode: p.barcode,
          name: p.name,
          category: p.category,
          unit: p.unit,
          attributeValue: (_a = p.attribute_value) != null ? _a : p.attributeValue,
          activityId: (_b = p.activity_id) != null ? _b : p.activityId,
          currentCostPrice: (_c = p.current_cost_price) != null ? _c : p.currentCostPrice,
          currentSalePrice: (_d = p.current_sale_price) != null ? _d : p.currentSalePrice,
          halfWholesalePrice: (_e = p.half_wholesale_price) != null ? _e : p.halfWholesalePrice,
          wholesalePrice: (_f = p.wholesale_price) != null ? _f : p.wholesalePrice,
          stockQty: (_g = p.stock_qty) != null ? _g : p.stockQty,
          minStockAlert: (_h = p.min_stock_alert) != null ? _h : p.minStockAlert,
          maxStockLimit: (_i = p.max_stock_limit) != null ? _i : p.maxStockLimit,
          supplierId: (_j = p.supplier_id) != null ? _j : p.supplierId
        };
      });
      const res = this.importProductsBatch(mapped, actorName);
      counts.products = res.inserted + res.updated;
    }
    this.deps.logAudit({
      actorUserId: "usr-owner",
      actorName,
      action: "\u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0646 \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 JSON",
      category: "data",
      target: "database",
      details: JSON.stringify(counts)
    });
    return counts;
  }
};

// src/server/db/equityRepository.ts
var import_node_crypto3 = __toESM(require("crypto"), 1);
var EquityRepository = class {
  constructor(db) {
    this.db = db;
  }
  ensureDefaultPartners() {
    const countRow = this.db.prepare("SELECT COUNT(*) AS c FROM equity_partners").get();
    if (Number((countRow == null ? void 0 : countRow.c) || 0) > 0) return;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const stmt = this.db.prepare(
      `INSERT INTO equity_partners (id, name, phone, role_title, capital_contribution, profit_share_percent, active, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    );
    stmt.run(
      "eqp-owner-1",
      "\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0624\u0633\u0633 \u0648\u0627\u0644\u0645\u062F\u064A\u0631)",
      "01001234567",
      "\u0634\u0631\u064A\u0643 \u0645\u0624\u0633\u0633 \u0648\u0645\u062F\u064A\u0631 \u062A\u0646\u0641\u064A\u0630\u064A",
      25e4,
      70,
      "\u062D\u0635\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0648\u0627\u0644\u062A\u0623\u0633\u064A\u0633 \u0641\u064A \u0631\u0623\u0633 \u0627\u0644\u0645\u0627\u0644 \u0648\u0627\u0644\u0623\u0631\u0628\u0627\u062D",
      now,
      now
    );
    stmt.run(
      "eqp-partner-2",
      "\u0643\u0631\u064A\u0645 \u0645\u062D\u0645\u0648\u062F (\u0634\u0631\u064A\u0643 \u0645\u0645\u0648\u0644)",
      "01112223334",
      "\u0634\u0631\u064A\u0643 \u0628\u0627\u0644\u0631\u0623\u0633 \u0627\u0644\u0645\u0627\u0644",
      11e4,
      30,
      "\u0634\u0631\u064A\u0643 \u0645\u0645\u0648\u0644 \u2014 \u062A\u0648\u0632\u064A\u0639 \u0623\u0631\u0628\u0627\u062D \u0634\u0647\u0631\u064A",
      now,
      now
    );
  }
  mapPartnerRow(r) {
    var _a;
    return {
      id: String(r.id),
      name: String(r.name),
      phone: String(r.phone || ""),
      roleTitle: String(r.role_title || "\u0634\u0631\u064A\u0643"),
      capitalContribution: Number(r.capital_contribution || 0),
      profitSharePercent: Number(r.profit_share_percent || 0),
      active: Number((_a = r.active) != null ? _a : 1) === 1,
      notes: String(r.notes || ""),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at)
    };
  }
  mapDrawingRow(r) {
    const rawType = String(r.type || "draw");
    const type = rawType === "settlement" || rawType === "capital_add" ? rawType : "draw";
    return {
      id: String(r.id),
      partnerId: String(r.partner_id),
      partnerName: String(r.partner_name),
      amount: Number(r.amount || 0),
      treasuryId: r.treasury_id ? String(r.treasury_id) : null,
      treasuryName: String(r.treasury_name || ""),
      type,
      notes: String(r.notes || ""),
      actorName: String(r.actor_name || ""),
      createdAt: String(r.created_at)
    };
  }
  listPartners() {
    const rows = this.db.prepare("SELECT * FROM equity_partners ORDER BY active DESC, profit_share_percent DESC, name ASC").all();
    return rows.map((r) => this.mapPartnerRow(r));
  }
  getPartnerById(id) {
    const row = this.db.prepare("SELECT * FROM equity_partners WHERE id = ?").get(id);
    return row ? this.mapPartnerRow(row) : null;
  }
  assertTotalShareWithin100(candidatePercent, excludePartnerId) {
    const partners = this.listPartners().filter((p) => p.active && p.id !== excludePartnerId);
    const currentTotal = partners.reduce((sum, p) => sum + p.profitSharePercent, 0);
    if (roundMoney(currentTotal + candidatePercent) > 100.001) {
      const remaining = Math.max(0, roundMoney(100 - currentTotal));
      throw new Error(
        `\u0645\u062C\u0645\u0648\u0639 \u0646\u0633\u0628 \u0627\u0644\u0623\u0631\u0628\u0627\u062D \u0644\u0644\u0634\u0631\u0643\u0627\u0621 \u0627\u0644\u0646\u0634\u0637\u064A\u0646 \u0644\u0627 \u064A\u0645\u0643\u0646 \u0623\u0646 \u064A\u062A\u062C\u0627\u0648\u0632 100%. \u0627\u0644\u0646\u0633\u0628\u0629 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u062D\u0627\u0644\u064A\u0627\u064B: ${remaining}%.`
      );
    }
  }
  createPartner(input) {
    var _a;
    const name = sanitizeText(input.name, 120);
    if (!name) throw new Error("\u0627\u0633\u0645 \u0627\u0644\u0634\u0631\u064A\u0643 \u0645\u0637\u0644\u0648\u0628.");
    const sharePercent = assertValidPercent(input.profitSharePercent, "\u0646\u0633\u0628\u0629 \u062D\u0635\u0629 \u0627\u0644\u0623\u0631\u0628\u0627\u062D");
    const capital = assertFiniteNonNegative((_a = input.capitalContribution) != null ? _a : 0, "\u0631\u0623\u0633 \u0627\u0644\u0645\u0627\u0644 \u0627\u0644\u0645\u0633\u0627\u0647\u0645");
    this.assertTotalShareWithin100(sharePercent);
    const id = `eqp-${import_node_crypto3.default.randomBytes(4).toString("hex")}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `INSERT INTO equity_partners (id, name, phone, role_title, capital_contribution, profit_share_percent, active, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    ).run(
      id,
      name,
      sanitizeText(input.phone, 40),
      sanitizeText(input.roleTitle || "\u0634\u0631\u064A\u0643", 80) || "\u0634\u0631\u064A\u0643",
      capital,
      sharePercent,
      sanitizeText(input.notes, 300),
      now,
      now
    );
    return this.getPartnerById(id);
  }
  updatePartner(id, patch) {
    const existing = this.getPartnerById(id);
    if (!existing) throw new Error("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0631\u064A\u0643 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.");
    const nextName = patch.name !== void 0 ? sanitizeText(patch.name, 120) : existing.name;
    if (!nextName) throw new Error("\u0627\u0633\u0645 \u0627\u0644\u0634\u0631\u064A\u0643 \u0644\u0627 \u064A\u0645\u0643\u0646 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0641\u0627\u0631\u063A\u0627\u064B.");
    const nextShare = patch.profitSharePercent !== void 0 ? assertValidPercent(patch.profitSharePercent, "\u0646\u0633\u0628\u0629 \u062D\u0635\u0629 \u0627\u0644\u0623\u0631\u0628\u0627\u062D") : existing.profitSharePercent;
    const nextCapital = patch.capitalContribution !== void 0 ? assertFiniteNonNegative(patch.capitalContribution, "\u0631\u0623\u0633 \u0627\u0644\u0645\u0627\u0644 \u0627\u0644\u0645\u0633\u0627\u0647\u0645") : existing.capitalContribution;
    const nextActive = patch.active !== void 0 ? Boolean(patch.active) : existing.active;
    if (nextActive) {
      this.assertTotalShareWithin100(nextShare, id);
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `UPDATE equity_partners
         SET name = ?, phone = ?, role_title = ?, capital_contribution = ?, profit_share_percent = ?, active = ?, notes = ?, updated_at = ?
         WHERE id = ?`
    ).run(
      nextName,
      patch.phone !== void 0 ? sanitizeText(patch.phone, 40) : existing.phone,
      patch.roleTitle !== void 0 ? sanitizeText(patch.roleTitle, 80) || "\u0634\u0631\u064A\u0643" : existing.roleTitle,
      nextCapital,
      nextShare,
      nextActive ? 1 : 0,
      patch.notes !== void 0 ? sanitizeText(patch.notes, 300) : existing.notes,
      now,
      id
    );
    return this.getPartnerById(id);
  }
  deletePartner(id) {
    const existing = this.getPartnerById(id);
    if (!existing) throw new Error("\u0627\u0644\u0634\u0631\u064A\u0643 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const activeCount = this.db.prepare("SELECT COUNT(*) AS c FROM equity_partners WHERE active = 1").get().c;
    if (existing.active && activeCount <= 1) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0627\u0644\u0634\u0631\u064A\u0643 \u0627\u0644\u0648\u062D\u064A\u062F \u0627\u0644\u0646\u0634\u0637 \u0641\u064A \u0627\u0644\u0645\u062A\u062C\u0631.");
    }
    const drawingsCount = this.db.prepare("SELECT COUNT(*) AS c FROM equity_drawings WHERE partner_id = ?").get(id).c;
    if (drawingsCount > 0) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0634\u0631\u064A\u0643 \u0644\u062F\u064A\u0647 \u0645\u0633\u062D\u0648\u0628\u0627\u062A \u0623\u0648 \u062A\u0648\u0632\u064A\u0639\u0627\u062A \u0645\u0633\u062C\u0644\u0629\u061B \u064A\u0645\u0643\u0646\u0643 \u062A\u0639\u0637\u064A\u0644 \u062D\u0633\u0627\u0628\u0647 \u0628\u062F\u0644\u0627\u064B \u0645\u0646 \u0627\u0644\u062D\u0630\u0641.");
    }
    this.db.prepare("DELETE FROM equity_partners WHERE id = ?").run(id);
  }
  listDrawings(partnerId, limit = 200) {
    const limitClause = limit && limit > 0 ? ` LIMIT ${Math.floor(limit)}` : "";
    const rows = partnerId ? this.db.prepare("SELECT * FROM equity_drawings WHERE partner_id = ? ORDER BY created_at DESC").all(partnerId) : this.db.prepare(`SELECT * FROM equity_drawings ORDER BY created_at DESC${limitClause}`).all();
    return rows.map((r) => this.mapDrawingRow(r));
  }
  recordDrawing(input) {
    const partner = this.getPartnerById(input.partnerId);
    if (!partner) throw new Error("\u0627\u0644\u0634\u0631\u064A\u0643 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const amount = assertPositiveFinite(input.amount, "\u0627\u0644\u0645\u0628\u0644\u063A");
    const type = input.type === "settlement" || input.type === "capital_add" ? input.type : "draw";
    const notes = sanitizeText(input.notes, 300);
    const actorName = sanitizeText(input.actorName || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644", 100) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644";
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const drawId = `eqd-${import_node_crypto3.default.randomBytes(4).toString("hex")}`;
    const tx = this.db.transaction(() => {
      let resolvedTreasuryId = null;
      let resolvedTreasuryName = "\u062A\u0633\u0648\u064A\u0629 \u062E\u0627\u0631\u062C \u0627\u0644\u062E\u0632\u064A\u0646\u0629";
      if (input.treasuryId) {
        const tr = this.db.prepare("SELECT id, name, current_balance FROM treasuries WHERE id = ?").get(input.treasuryId);
        if (!tr) throw new Error("\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.");
        resolvedTreasuryId = tr.id;
        resolvedTreasuryName = tr.name;
        if (type === "capital_add") {
          this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance + ?, 2), updated_at = ? WHERE id = ?").run(amount, now, tr.id);
          this.db.prepare(
            "UPDATE equity_partners SET capital_contribution = ROUND(capital_contribution + ?, 2), updated_at = ? WHERE id = ?"
          ).run(amount, now, partner.id);
        } else {
          if (Number(tr.current_balance) + 1e-3 < amount) {
            throw new Error(`\u0631\u0635\u064A\u062F \u0627\u0644\u062E\u0632\u064A\u0646\u0629 (${tr.name}) \u0627\u0644\u062D\u0627\u0644\u064A ${roundMoney(Number(tr.current_balance))} \u062C.\u0645 \u0644\u0627 \u064A\u0643\u0641\u064A \u0644\u0635\u0631\u0641 \u0647\u0630\u0627 \u0627\u0644\u0645\u0628\u0644\u063A.`);
          }
          this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance - ?, 2), updated_at = ? WHERE id = ?").run(amount, now, tr.id);
        }
      } else if (type === "capital_add") {
        this.db.prepare(
          "UPDATE equity_partners SET capital_contribution = ROUND(capital_contribution + ?, 2), updated_at = ? WHERE id = ?"
        ).run(amount, now, partner.id);
      }
      this.db.prepare(
        `INSERT INTO equity_drawings (id, partner_id, partner_name, amount, treasury_id, treasury_name, type, notes, actor_name, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(drawId, partner.id, partner.name, amount, resolvedTreasuryId, resolvedTreasuryName, type, notes, actorName, now);
    });
    tx();
    const row = this.db.prepare("SELECT * FROM equity_drawings WHERE id = ?").get(drawId);
    return this.mapDrawingRow(row);
  }
  listCustomPresets() {
    const rows = this.db.prepare("SELECT * FROM custom_report_presets ORDER BY updated_at DESC").all();
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      config: JSON.parse(String(r.config_json)),
      createdBy: String(r.created_by || ""),
      updatedAt: String(r.updated_at)
    }));
  }
  saveCustomPreset(config, actorName) {
    var _a;
    const name = sanitizeText(config.name, 120);
    if (!name) throw new Error("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0648\u0627\u0636\u062D \u0644\u0644\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u062E\u0635\u0635 \u0642\u0628\u0644 \u0627\u0644\u062D\u0641\u0638.");
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const id = ((_a = config.id) == null ? void 0 : _a.trim()) || `crp-${import_node_crypto3.default.randomBytes(4).toString("hex")}`;
    const cleanConfig = {
      ...config,
      id,
      name
    };
    const existing = this.db.prepare("SELECT id FROM custom_report_presets WHERE id = ?").get(id);
    if (existing) {
      this.db.prepare("UPDATE custom_report_presets SET name = ?, config_json = ?, created_by = ?, updated_at = ? WHERE id = ?").run(name, JSON.stringify(cleanConfig), sanitizeText(actorName, 80), now, id);
    } else {
      this.db.prepare(
        "INSERT INTO custom_report_presets (id, name, config_json, created_by, updated_at) VALUES (?, ?, ?, ?, ?)"
      ).run(id, name, JSON.stringify(cleanConfig), sanitizeText(actorName, 80), now);
    }
    return {
      id,
      name,
      config: cleanConfig,
      createdBy: sanitizeText(actorName, 80),
      updatedAt: now
    };
  }
  deleteCustomPreset(id) {
    this.db.prepare("DELETE FROM custom_report_presets WHERE id = ?").run(id);
  }
};

// src/server/db/partnersRepo.ts
var import_node_crypto4 = __toESM(require("crypto"), 1);
function normalizeDefaultTier(tier) {
  if (tier === "half_wholesale" || tier === "wholesale") return tier;
  return "retail";
}
function clampDiscountPct(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Number(Math.max(0, Math.min(80, n)).toFixed(2));
}
var PartnersRepository = class {
  constructor(db, deps) {
    this.db = db;
    this.deps = deps;
  }
  getCustomers() {
    const rows = this.db.prepare("SELECT * FROM customers ORDER BY balance_due DESC, name ASC").all();
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      phone: String(r.phone),
      openingBalance: Number(r.opening_balance || 0),
      balanceDue: Number(r.balance_due),
      creditLimit: Number(r.credit_limit || 0),
      defaultPriceTier: normalizeDefaultTier(
        r.default_price_tier ? String(r.default_price_tier) : "retail"
      ),
      defaultDiscountPercent: Number(r.default_discount_percent || 0),
      totalPurchases: Number(r.total_purchases),
      loyaltyPoints: Number(r.loyalty_points || 0),
      storeCreditBalance: Number(r.store_credit_balance || 0),
      lastPurchaseAt: r.last_purchase_at ? String(r.last_purchase_at) : null,
      notes: String(r.notes || "")
    }));
  }
  addCustomer(input) {
    var _a, _b, _c;
    if (!((_a = input.name) == null ? void 0 : _a.trim())) throw new Error("\u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644 \u0645\u0637\u0644\u0648\u0628.");
    const rawOpening = Number((_b = input.openingBalance) != null ? _b : 0);
    if (!Number.isFinite(rawOpening)) {
      throw new Error("\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0644\u0644\u0639\u0645\u064A\u0644 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.");
    }
    const opening = roundMoney(rawOpening);
    const id = `cust-${import_node_crypto4.default.randomBytes(3).toString("hex")}`;
    this.db.prepare(
      `INSERT INTO customers (
          id, name, phone, opening_balance, balance_due, credit_limit, default_price_tier, default_discount_percent,
          total_purchases, loyalty_points, store_credit_balance, last_purchase_at, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, NULL, ?)`
    ).run(
      id,
      input.name.trim(),
      (input.phone || "").trim(),
      opening,
      opening,
      Number(input.creditLimit || 0),
      normalizeDefaultTier(input.defaultPriceTier),
      clampDiscountPct((_c = input.defaultDiscountPercent) != null ? _c : 0),
      (input.notes || "").trim()
    );
    return this.getCustomers().find((c) => c.id === id);
  }
  updateCustomer(id, patch) {
    const existing = this.getCustomers().find((c) => c.id === id);
    if (!existing) throw new Error("\u0627\u0644\u0639\u0645\u064A\u0644 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    if (patch.openingBalance !== void 0 && !Number.isFinite(Number(patch.openingBalance))) {
      throw new Error("\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0644\u0644\u0639\u0645\u064A\u0644 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.");
    }
    const tx = this.db.transaction(() => {
      var _a, _b;
      const currentRow = this.db.prepare("SELECT opening_balance, balance_due FROM customers WHERE id = ?").get(id);
      if (!currentRow) throw new Error("\u0627\u0644\u0639\u0645\u064A\u0644 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
      const oldOpening = roundMoney(Number(currentRow.opening_balance || 0));
      const nextOpening = patch.openingBalance !== void 0 ? roundMoney(Number(patch.openingBalance)) : oldOpening;
      const openingDelta = roundMoney(nextOpening - oldOpening);
      const nextBalanceDue = roundMoney(Number(currentRow.balance_due || 0) + openingDelta);
      this.db.prepare(
        `UPDATE customers
           SET name = ?, phone = ?, opening_balance = ?, balance_due = ?, credit_limit = ?, default_price_tier = ?, default_discount_percent = ?,
               loyalty_points = ?, store_credit_balance = ?, notes = ?
           WHERE id = ?`
      ).run(
        ((_a = patch.name) == null ? void 0 : _a.trim()) || existing.name,
        patch.phone !== void 0 ? patch.phone.trim() : existing.phone,
        nextOpening,
        nextBalanceDue,
        patch.creditLimit !== void 0 ? Math.max(0, Number(patch.creditLimit)) : Number(existing.creditLimit || 0),
        patch.defaultPriceTier !== void 0 ? normalizeDefaultTier(patch.defaultPriceTier) : normalizeDefaultTier(existing.defaultPriceTier),
        patch.defaultDiscountPercent !== void 0 ? clampDiscountPct(patch.defaultDiscountPercent) : clampDiscountPct((_b = existing.defaultDiscountPercent) != null ? _b : 0),
        patch.loyaltyPoints !== void 0 ? Math.max(0, Number(patch.loyaltyPoints)) : Number(existing.loyaltyPoints || 0),
        patch.storeCreditBalance !== void 0 ? Math.max(0, Number(patch.storeCreditBalance)) : Number(existing.storeCreditBalance || 0),
        patch.notes !== void 0 ? patch.notes.trim() : existing.notes || "",
        id
      );
    });
    tx();
    return this.getCustomers().find((c) => c.id === id);
  }
  deleteCustomer(id) {
    const existing = this.getCustomers().find((c) => c.id === id);
    if (!existing) throw new Error("\u0627\u0644\u0639\u0645\u064A\u0644 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    if (existing.balanceDue > 0) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0639\u0645\u064A\u0644 \u0639\u0644\u064A\u0647 \u0645\u062F\u064A\u0648\u0646\u064A\u0629 \u0645\u0633\u062A\u062D\u0642\u0629. \u064A\u0631\u062C\u0649 \u062A\u0633\u0648\u064A\u0629 \u0627\u0644\u062D\u0633\u0627\u0628 \u0623\u0648\u0644\u0627\u064B.");
    }
    this.db.prepare("DELETE FROM customers WHERE id = ?").run(id);
  }
  getCustomerStatement(customerId) {
    var _a, _b, _c;
    const customer = this.getCustomers().find((c) => c.id === customerId);
    if (!customer) throw new Error("\u0627\u0644\u0639\u0645\u064A\u0644 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const invoices = this.deps.getInvoices().filter((inv) => inv.customerId === customerId);
    const collectionRows = this.db.prepare(
      `SELECT * FROM payment_transactions
         WHERE (partner_id = ? OR invoice_number = ?) AND status = 'settled' AND invoice_id IS NULL
         ORDER BY created_at ASC`
    ).all(customerId, `\u062A\u062D\u0635\u064A\u0644 \u0622\u062C\u0644 - ${customer.name}`);
    const entries = [];
    const itemAgg = /* @__PURE__ */ new Map();
    for (const inv of invoices) {
      const mappedItems = inv.items.map((it) => {
        const retQty = Number(it.returnedQuantity || 0);
        const activeQty = Number(Math.max(0, it.quantity - retQty).toFixed(3));
        const ratio = it.quantity > 0 ? activeQty / it.quantity : 0;
        const netLineTotal = inv.status === "returned" ? 0 : roundMoney(it.lineTotal * ratio);
        return {
          productId: it.productId,
          productName: it.productName,
          unit: it.unit,
          quantity: it.quantity,
          returnedQuantity: inv.status === "returned" ? it.quantity : retQty,
          unitPrice: it.unitSalePrice,
          discountAmount: it.discountAmount,
          lineTotal: it.lineTotal,
          netLineTotal
        };
      });
      const treasuryBreakdown = inv.allocations && inv.allocations.length > 0 ? inv.allocations.map((a) => `${a.treasuryName}: ${a.amount} \u062C.\u0645`).join(" | ") : void 0;
      const origTotal = inv.status === "partial_returned" || inv.status === "returned" && Number(inv.returnedTotal || 0) > 0 ? roundMoney(inv.grandTotal + Number(inv.returnedTotal || 0)) : inv.grandTotal;
      const origCreditPortion = inv.allocations && inv.allocations.length > 0 ? inv.allocations.filter((a) => a.method === "credit").reduce((s, a) => s + a.amount, 0) : inv.paymentMethod === "credit" ? origTotal : 0;
      const origInstantSettled = roundMoney(Math.max(0, origTotal - origCreditPortion));
      entries.push({
        id: inv.id,
        date: inv.createdAt,
        type: "invoice",
        reference: inv.invoiceNumber,
        description: `\u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0628\u064A\u0639\u0627\u062A (${inv.items.length} \u0623\u0635\u0646\u0627\u0641)${inv.dueDate ? ` \xB7 \u0627\u0633\u062A\u062D\u0642\u0627\u0642 ${inv.dueDate}` : ""}`,
        debit: origTotal,
        credit: origInstantSettled,
        method: inv.paymentMethod,
        dueDate: inv.dueDate || null,
        invoiceStatus: inv.status,
        treasuryBreakdown,
        items: mappedItems
      });
      if (inv.returns && inv.returns.length > 0) {
        for (const ret of inv.returns) {
          entries.push({
            id: ret.id,
            date: ret.createdAt,
            type: "return",
            reference: `${inv.invoiceNumber}-RET`,
            description: ret.creditDebtReduced > 0 ? `\u0645\u0631\u062A\u062C\u0639 ${inv.invoiceNumber} (\u062E\u0635\u0645 \u0645\u0646 \u0627\u0644\u0645\u062F\u064A\u0648\u0646\u064A\u0629 ${ret.creditDebtReduced} \u062C.\u0645${ret.storeCreditAdded > 0 ? ` + \u0631\u0635\u064A\u062F \u062F\u0627\u0626\u0646 ${ret.storeCreditAdded} \u062C.\u0645` : ""})` : ret.storeCreditAdded > 0 ? `\u0645\u0631\u062A\u062C\u0639 ${inv.invoiceNumber} (\u0625\u0636\u0627\u0641\u0629 \u0631\u0635\u064A\u062F \u062F\u0627\u0626\u0646 \u0644\u0644\u0639\u0645\u064A\u0644 ${ret.storeCreditAdded} \u062C.\u0645)` : `\u0645\u0631\u062A\u062C\u0639 ${inv.invoiceNumber} (\u0631\u062F \u0646\u0642\u062F\u064A/\u0628\u0646\u0643\u064A ${ret.returnTotal} \u062C.\u0645)`,
            debit: 0,
            credit: roundMoney(ret.creditDebtReduced),
            method: ret.creditDebtReduced > 0 ? "credit" : "cash"
          });
        }
      } else if (inv.status === "returned") {
        entries.push({
          id: `${inv.id}-ret`,
          date: inv.createdAt,
          type: "return",
          reference: `${inv.invoiceNumber}-RET`,
          description: `\u0645\u0631\u062A\u062C\u0639 \u0641\u0627\u062A\u0648\u0631\u0629 \u0643\u0627\u0645\u0644 (${inv.items.length} \u0623\u0635\u0646\u0627\u0641)`,
          debit: 0,
          credit: roundMoney(origCreditPortion),
          method: inv.paymentMethod,
          treasuryBreakdown,
          items: mappedItems
        });
      }
      if (inv.status === "completed" || inv.status === "partial_returned") {
        for (const it of inv.items) {
          const activeQty = Number(Math.max(0, it.quantity - Number(it.returnedQuantity || 0)).toFixed(3));
          if (activeQty <= 1e-4) continue;
          const netRatio = it.quantity > 0 ? activeQty / it.quantity : 0;
          const activeAmt = roundMoney(it.lineTotal * netRatio);
          const cur = itemAgg.get(it.productId) || {
            productId: it.productId,
            productName: it.productName,
            unit: it.unit,
            totalQty: 0,
            totalAmount: 0,
            invoiceIds: /* @__PURE__ */ new Set()
          };
          cur.totalQty = Number((cur.totalQty + activeQty).toFixed(3));
          cur.totalAmount = roundMoney(cur.totalAmount + activeAmt);
          cur.invoiceIds.add(inv.id);
          itemAgg.set(it.productId, cur);
        }
      }
    }
    for (const tx of collectionRows) {
      const tName = String(tx.treasury_name || tx.provider || "");
      entries.push({
        id: String(tx.id),
        date: String(tx.created_at),
        type: "payment",
        reference: String(tx.reference_code || "") || "\u0633\u0646\u062F \u0642\u0628\u0636",
        description: `\u062A\u062D\u0635\u064A\u0644 \u062F\u0641\u0639\u0629 (${tName})`,
        debit: 0,
        credit: Number(tx.amount),
        method: String(tx.method)
      });
    }
    entries.sort((a, b) => a.date.localeCompare(b.date));
    const entriesNet = entries.reduce((s, e) => s + e.debit - e.credit, 0);
    const openingDiff = roundMoney(customer.balanceDue - entriesNet);
    if (Math.abs(openingDiff) > 0.05) {
      const baseTs = ((_a = entries[0]) == null ? void 0 : _a.date) ? new Date(entries[0].date).getTime() - 1e3 : Date.now() - 86400 * 1e3;
      const openingDate = new Date(baseTs).toISOString();
      entries.unshift({
        id: `opening-${customerId}`,
        date: openingDate,
        type: openingDiff > 0 ? "invoice" : "payment",
        reference: "\u0631\u0635\u064A\u062F \u0627\u0641\u062A\u062A\u0627\u062D\u064A",
        description: openingDiff > 0 ? "\u0631\u0635\u064A\u062F \u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0645\u0633\u062A\u062D\u0642 \u0639\u0646\u062F \u0628\u062F\u0621 \u0627\u0644\u062A\u0639\u0627\u0645\u0644" : "\u0631\u0635\u064A\u062F \u0627\u0641\u062A\u062A\u0627\u062D\u064A \u062F\u0627\u0626\u0646 / \u062F\u0641\u0639\u0629 \u0645\u0642\u062F\u0645\u0629 \u0633\u0627\u0628\u0642\u0629 \u0644\u0644\u0639\u0645\u064A\u0644",
        debit: openingDiff > 0 ? openingDiff : 0,
        credit: openingDiff < 0 ? Math.abs(openingDiff) : 0,
        method: openingDiff > 0 ? "credit" : "cash"
      });
    }
    const itemizedSummary = Array.from(itemAgg.values()).map((row) => ({
      productId: row.productId,
      productName: row.productName,
      unit: row.unit,
      totalQty: row.totalQty,
      avgUnitPrice: row.totalQty > 0 ? roundMoney(row.totalAmount / row.totalQty) : 0,
      totalAmount: row.totalAmount,
      invoiceCount: row.invoiceIds.size
    })).sort((a, b) => b.totalAmount - a.totalAmount);
    return {
      partnerType: "customer",
      customer,
      openingBalance: roundMoney(Number((_c = (_b = customer.openingBalance) != null ? _b : openingDiff) != null ? _c : 0)),
      entries,
      itemizedSummary,
      totalInvoiced: roundMoney(
        invoices.filter((i) => i.status === "completed" || i.status === "partial_returned").reduce((s, i) => s + i.grandTotal, 0)
      ),
      totalPaid: roundMoney(entries.reduce((s, e) => s + e.credit, 0)),
      closingBalance: customer.balanceDue
    };
  }
  collectCustomerPayment(input) {
    const customer = this.getCustomers().find((c) => c.id === input.customerId);
    if (!customer) throw new Error("\u0627\u0644\u0639\u0645\u064A\u0644 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > customer.balanceDue) {
      throw new Error("\u0627\u0644\u0645\u0628\u0644\u063A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0645\u0633\u062A\u062D\u0642.");
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const treasuries = this.deps.getTreasuries();
    const treasury = input.treasuryId ? treasuries.find((t) => t.id === input.treasuryId) : treasuries.find(
      (t) => t.active && t.type === (input.method === "instapay" ? "instapay" : input.method === "vodafone_cash" ? "wallet" : "cash_drawer")
    );
    const tx = this.db.transaction(() => {
      this.db.prepare("UPDATE customers SET balance_due = ROUND(balance_due - ?, 2) WHERE id = ?").run(amount, input.customerId);
      this.db.prepare(
        `INSERT INTO payment_transactions (id, invoice_id, invoice_number, partner_id, treasury_id, treasury_name, method, provider, amount, fee_amount, net_amount, reference_code, status, created_at)
           VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'settled', ?)`
      ).run(
        `tx-${import_node_crypto4.default.randomBytes(4).toString("hex")}`,
        `\u062A\u062D\u0635\u064A\u0644 \u0622\u062C\u0644 - ${customer.name}`,
        customer.id,
        (treasury == null ? void 0 : treasury.id) || null,
        (treasury == null ? void 0 : treasury.name) || "",
        input.method,
        (treasury == null ? void 0 : treasury.name) || (input.method === "instapay" ? "\u0634\u0628\u0643\u0629 \u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A" : input.method === "vodafone_cash" ? "\u0641\u0648\u062F\u0627\u0641\u0648\u0646 \u0643\u0627\u0634" : "\u062A\u062D\u0635\u064A\u0644 \u0646\u0642\u062F\u064A \u0628\u0627\u0644\u0645\u062D\u0644"),
        amount,
        amount,
        (input.referenceCode || "").trim(),
        now
      );
      if (treasury) {
        this.db.prepare(
          "UPDATE treasuries SET current_balance = ROUND(current_balance + ?, 2), updated_at = ? WHERE id = ?"
        ).run(amount, now, treasury.id);
      }
    });
    tx();
    return this.getCustomers().find((c) => c.id === input.customerId);
  }
  getSuppliers() {
    const rows = this.db.prepare("SELECT * FROM suppliers ORDER BY name ASC").all();
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      phone: String(r.phone),
      category: String(r.category),
      openingBalance: Number(r.opening_balance || 0),
      balanceDue: Number(r.balance_due),
      lastSupplyAt: r.last_supply_at ? String(r.last_supply_at) : null,
      notes: String(r.notes || "")
    }));
  }
  addSupplier(input) {
    var _a, _b;
    if (!((_a = input.name) == null ? void 0 : _a.trim())) throw new Error("\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u0631\u062F \u0645\u0637\u0644\u0648\u0628.");
    const rawOpening = Number((_b = input.openingBalance) != null ? _b : 0);
    if (!Number.isFinite(rawOpening)) {
      throw new Error("\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0644\u0644\u0645\u0648\u0631\u062F \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.");
    }
    const opening = roundMoney(rawOpening);
    const id = `sup-${import_node_crypto4.default.randomBytes(3).toString("hex")}`;
    this.db.prepare(
      "INSERT INTO suppliers (id, name, phone, category, opening_balance, balance_due, last_supply_at, notes) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)"
    ).run(
      id,
      input.name.trim(),
      (input.phone || "").trim(),
      (input.category || "\u0639\u0627\u0645").trim(),
      opening,
      opening,
      (input.notes || "").trim()
    );
    return this.getSuppliers().find((s) => s.id === id);
  }
  updateSupplier(id, patch) {
    const existing = this.getSuppliers().find((s) => s.id === id);
    if (!existing) throw new Error("\u0627\u0644\u0645\u0648\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    if (patch.openingBalance !== void 0 && !Number.isFinite(Number(patch.openingBalance))) {
      throw new Error("\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0644\u0644\u0645\u0648\u0631\u062F \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.");
    }
    const tx = this.db.transaction(() => {
      var _a, _b;
      const currentRow = this.db.prepare("SELECT opening_balance, balance_due FROM suppliers WHERE id = ?").get(id);
      if (!currentRow) throw new Error("\u0627\u0644\u0645\u0648\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
      const oldOpening = roundMoney(Number(currentRow.opening_balance || 0));
      const nextOpening = patch.openingBalance !== void 0 ? roundMoney(Number(patch.openingBalance)) : oldOpening;
      const openingDelta = roundMoney(nextOpening - oldOpening);
      const nextBalanceDue = roundMoney(Number(currentRow.balance_due || 0) + openingDelta);
      this.db.prepare(
        "UPDATE suppliers SET name = ?, phone = ?, category = ?, opening_balance = ?, balance_due = ?, notes = ? WHERE id = ?"
      ).run(
        ((_a = patch.name) == null ? void 0 : _a.trim()) || existing.name,
        patch.phone !== void 0 ? patch.phone.trim() : existing.phone,
        ((_b = patch.category) == null ? void 0 : _b.trim()) || existing.category,
        nextOpening,
        nextBalanceDue,
        patch.notes !== void 0 ? patch.notes.trim() : existing.notes || "",
        id
      );
    });
    tx();
    return this.getSuppliers().find((s) => s.id === id);
  }
  deleteSupplier(id) {
    const existing = this.getSuppliers().find((s) => s.id === id);
    if (!existing) throw new Error("\u0627\u0644\u0645\u0648\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    if (existing.balanceDue > 0) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0645\u0648\u0631\u062F \u0644\u0647 \u0631\u0635\u064A\u062F \u0645\u0633\u062A\u062D\u0642. \u064A\u0631\u062C\u0649 \u0633\u062F\u0627\u062F \u0627\u0644\u0645\u062F\u064A\u0648\u0646\u064A\u0629 \u0623\u0648\u0644\u0627\u064B.");
    }
    const usedInPurchases = this.db.prepare("SELECT COUNT(*) as c FROM purchase_orders WHERE supplier_id = ?").get(id);
    if (usedInPurchases.c > 0) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0645\u0648\u0631\u062F \u0645\u0631\u062A\u0628\u0637 \u0628\u0641\u0648\u0627\u062A\u064A\u0631 \u062A\u0648\u0631\u064A\u062F \u0633\u0627\u0628\u0642\u0629.");
    }
    this.db.prepare("DELETE FROM suppliers WHERE id = ?").run(id);
  }
  paySupplierDebt(supplierId, amount, method = "cash", referenceCode = "", treasuryId) {
    const supplier = this.getSuppliers().find((s) => s.id === supplierId);
    if (!supplier) throw new Error("\u0627\u0644\u0645\u0648\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > supplier.balanceDue) {
      throw new Error("\u0627\u0644\u0645\u0628\u0644\u063A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0645\u0633\u062A\u062D\u0642.");
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const treasuries = this.deps.getTreasuries();
    const targetType = method === "instapay" ? "instapay" : method === "vodafone_cash" ? "wallet" : "cash_drawer";
    const treasury = (treasuryId ? treasuries.find((t) => t.id === treasuryId) : void 0) || treasuries.find((t) => t.active && t.type === targetType && t.isDefault) || treasuries.find((t) => t.active && t.type === targetType);
    const tx = this.db.transaction(() => {
      this.db.prepare("UPDATE suppliers SET balance_due = ROUND(balance_due - ?, 2) WHERE id = ?").run(amt, supplierId);
      this.db.prepare(
        `INSERT INTO payment_transactions (id, invoice_id, invoice_number, partner_id, treasury_id, treasury_name, method, provider, amount, fee_amount, net_amount, reference_code, status, created_at)
           VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'settled', ?)`
      ).run(
        `tx-${import_node_crypto4.default.randomBytes(4).toString("hex")}`,
        `\u0633\u062F\u0627\u062F \u0645\u0648\u0631\u062F - ${supplier.name}`,
        supplier.id,
        (treasury == null ? void 0 : treasury.id) || null,
        (treasury == null ? void 0 : treasury.name) || "",
        method,
        (treasury == null ? void 0 : treasury.name) || (method === "instapay" ? "\u062A\u062D\u0648\u064A\u0644 \u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A \u0644\u0644\u0645\u0648\u0631\u062F" : method === "vodafone_cash" ? "\u0645\u062D\u0641\u0638\u0629 \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0629 \u0644\u0644\u0645\u0648\u0631\u062F" : "\u0635\u0631\u0641 \u0646\u0642\u062F\u064A \u0645\u0646 \u0627\u0644\u062E\u0632\u064A\u0646\u0629"),
        amt,
        amt,
        referenceCode.trim(),
        now
      );
      if (treasury) {
        this.db.prepare(
          "UPDATE treasuries SET current_balance = ROUND(current_balance - ?, 2), updated_at = ? WHERE id = ?"
        ).run(amt, now, treasury.id);
      }
    });
    tx();
    return this.getSuppliers().find((s) => s.id === supplierId);
  }
  getSupplierStatement(supplierId) {
    var _a, _b, _c, _d;
    const supplier = this.getSuppliers().find((s) => s.id === supplierId);
    if (!supplier) throw new Error("\u0627\u0644\u0645\u0648\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const purchases = this.deps.getPurchaseOrders().filter((p) => p.supplierId === supplierId);
    const paymentRows = this.db.prepare(
      `SELECT * FROM payment_transactions
         WHERE partner_id = ? OR invoice_number = ?
         ORDER BY created_at ASC`
    ).all(supplierId, `\u0633\u062F\u0627\u062F \u0645\u0648\u0631\u062F - ${supplier.name}`);
    const entries = [];
    const itemAgg = /* @__PURE__ */ new Map();
    for (const po of purchases) {
      const mappedItems = po.items.map((it) => {
        const retQty = Number(it.returnedQuantity || 0);
        const activeQty = Number(Math.max(0, it.quantity - retQty).toFixed(3));
        const netLineTotal = roundMoney(activeQty * it.unitCost);
        return {
          productId: it.productId,
          productName: it.productName,
          unit: it.unit,
          quantity: it.quantity,
          returnedQuantity: retQty,
          unitPrice: it.unitCost,
          discountAmount: 0,
          lineTotal: it.lineTotal,
          netLineTotal
        };
      });
      const returnedOnPoCash = roundMoney(
        (po.returns || []).reduce((s, r) => s + Number(r.cashRefunded || 0), 0)
      );
      const origPaid = roundMoney(po.paidAmount + returnedOnPoCash);
      entries.push({
        id: po.id,
        date: po.createdAt,
        type: "purchase",
        reference: po.purchaseNumber,
        description: `\u0641\u0627\u062A\u0648\u0631\u0629 \u062A\u0648\u0631\u064A\u062F (${po.items.length} \u0623\u0635\u0646\u0627\u0641) \u2014 ${po.supplierInvoiceRef || "\u0628\u062F\u0648\u0646 \u0645\u0631\u062C\u0639"}`,
        credit: po.grandTotal,
        debit: origPaid,
        method: po.paymentSource,
        treasuryBreakdown: origPaid > 0 && po.treasuryName ? `${po.treasuryName}: ${origPaid} \u062C.\u0645` : void 0,
        items: mappedItems
      });
      for (const ret of po.returns || []) {
        entries.push({
          id: ret.id,
          date: ret.createdAt,
          type: "return",
          reference: `${po.purchaseNumber}-RET`,
          description: ret.debtReduced > 0 ? `\u0645\u0631\u062A\u062C\u0639 \u062A\u0648\u0631\u064A\u062F ${po.purchaseNumber} (\u062A\u062E\u0641\u064A\u0636 \u0645\u062F\u064A\u0648\u0646\u064A\u0629 ${ret.debtReduced} \u062C.\u0645${ret.cashRefunded > 0 ? ` + \u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0646\u0642\u062F\u064A ${ret.cashRefunded} \u062C.\u0645` : ""})` : `\u0645\u0631\u062A\u062C\u0639 \u062A\u0648\u0631\u064A\u062F ${po.purchaseNumber} (\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0646\u0642\u062F\u064A/\u0628\u0646\u0643\u064A ${ret.cashRefunded} \u062C.\u0645)`,
          credit: 0,
          debit: roundMoney(ret.debtReduced),
          method: ret.debtReduced > 0 ? "credit" : "cash"
        });
      }
      for (const it of mappedItems) {
        const activeQty = Number(Math.max(0, it.quantity - Number(it.returnedQuantity || 0)).toFixed(3));
        if (activeQty <= 1e-4) continue;
        const activeAmt = (_a = it.netLineTotal) != null ? _a : roundMoney(activeQty * it.unitPrice);
        const cur = itemAgg.get(it.productId) || {
          productId: it.productId,
          productName: it.productName,
          unit: it.unit,
          totalQty: 0,
          totalAmount: 0,
          poIds: /* @__PURE__ */ new Set()
        };
        cur.totalQty = Number((cur.totalQty + activeQty).toFixed(3));
        cur.totalAmount = roundMoney(cur.totalAmount + activeAmt);
        cur.poIds.add(po.id);
        itemAgg.set(it.productId, cur);
      }
    }
    for (const tx of paymentRows) {
      const invNum = String(tx.invoice_number || "");
      if (invNum.startsWith("PUR-")) continue;
      const tName = String(tx.treasury_name || tx.provider || "");
      entries.push({
        id: String(tx.id),
        date: String(tx.created_at),
        type: "payment",
        reference: String(tx.reference_code || "") || "\u0633\u0646\u062F \u0635\u0631\u0641",
        description: `\u0633\u062F\u0627\u062F \u062F\u0641\u0639\u0629 \u0644\u0644\u0645\u0648\u0631\u062F (${tName})`,
        credit: 0,
        debit: Number(tx.amount),
        method: String(tx.method)
      });
    }
    entries.sort((a, b) => a.date.localeCompare(b.date));
    const entriesNet = entries.reduce((s, e) => s + e.credit - e.debit, 0);
    const openingDiff = roundMoney(supplier.balanceDue - entriesNet);
    if (Math.abs(openingDiff) > 0.05) {
      const baseTs = ((_b = entries[0]) == null ? void 0 : _b.date) ? new Date(entries[0].date).getTime() - 1e3 : Date.now() - 86400 * 1e3;
      const openingDate = new Date(baseTs).toISOString();
      entries.unshift({
        id: `opening-${supplierId}`,
        date: openingDate,
        type: openingDiff > 0 ? "purchase" : "payment",
        reference: "\u0631\u0635\u064A\u062F \u0627\u0641\u062A\u062A\u0627\u062D\u064A",
        description: openingDiff > 0 ? "\u0631\u0635\u064A\u062F \u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0645\u0633\u062A\u062D\u0642 \u0644\u0644\u0645\u0648\u0631\u062F \u0639\u0646\u062F \u0628\u062F\u0621 \u0627\u0644\u062A\u0639\u0627\u0645\u0644" : "\u062F\u0641\u0639\u0629 \u0645\u0642\u062F\u0645\u0629 / \u0631\u0635\u064A\u062F \u062F\u0627\u0626\u0646 \u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0644\u062F\u0649 \u0627\u0644\u0645\u0648\u0631\u062F",
        credit: openingDiff > 0 ? openingDiff : 0,
        debit: openingDiff < 0 ? Math.abs(openingDiff) : 0,
        method: openingDiff > 0 ? "credit" : "cash"
      });
    }
    const itemizedSummary = Array.from(itemAgg.values()).map((row) => ({
      productId: row.productId,
      productName: row.productName,
      unit: row.unit,
      totalQty: row.totalQty,
      avgUnitPrice: row.totalQty > 0 ? roundMoney(row.totalAmount / row.totalQty) : 0,
      totalAmount: row.totalAmount,
      invoiceCount: row.poIds.size
    })).sort((a, b) => b.totalAmount - a.totalAmount);
    return {
      partnerType: "supplier",
      supplier,
      openingBalance: roundMoney(Number((_d = (_c = supplier.openingBalance) != null ? _c : openingDiff) != null ? _d : 0)),
      entries,
      itemizedSummary,
      totalSupplied: roundMoney(
        purchases.reduce((s, p) => s + Math.max(0, p.grandTotal - Number(p.returnedTotal || 0)), 0)
      ),
      totalPaid: roundMoney(entries.reduce((s, e) => s + e.debit, 0)),
      closingBalance: supplier.balanceDue
    };
  }
};

// src/server/db/purchasesAndStocktakeRepo.ts
var import_node_crypto5 = __toESM(require("crypto"), 1);
var PurchasesAndStocktakeRepository = class {
  constructor(db, deps) {
    this.db = db;
    this.deps = deps;
  }
  mapPurchaseItemRow(it) {
    return {
      id: String(it.id),
      purchaseId: String(it.purchase_id),
      productId: String(it.product_id),
      productName: String(it.product_name),
      unit: String(it.unit),
      quantity: Number(it.quantity),
      returnedQuantity: Number(it.returned_quantity || 0),
      unitCost: Number(it.unit_cost),
      newSalePrice: it.new_sale_price !== null && it.new_sale_price !== void 0 ? Number(it.new_sale_price) : void 0,
      batchCode: it.batch_code ? String(it.batch_code) : void 0,
      expiryDate: it.expiry_date ? String(it.expiry_date) : null,
      lineTotal: Number(it.line_total)
    };
  }
  mapPurchaseReturnsByOrder() {
    const retRows = this.db.prepare("SELECT * FROM purchase_returns ORDER BY created_at DESC").all();
    const itemRows = this.db.prepare("SELECT * FROM purchase_return_items").all();
    const itemsByReturn = /* @__PURE__ */ new Map();
    for (const r of itemRows) {
      const rid = String(r.return_id);
      const arr = itemsByReturn.get(rid) || [];
      arr.push({
        id: String(r.id),
        returnId: rid,
        purchaseItemId: String(r.purchase_item_id),
        productId: String(r.product_id),
        productName: String(r.product_name),
        quantity: Number(r.quantity),
        refundAmount: Number(r.refund_amount)
      });
      itemsByReturn.set(rid, arr);
    }
    const byPurchase = /* @__PURE__ */ new Map();
    for (const r of retRows) {
      const pid = String(r.purchase_id);
      const rid = String(r.id);
      const arr = byPurchase.get(pid) || [];
      arr.push({
        id: rid,
        purchaseId: pid,
        createdAt: String(r.created_at),
        actorName: String(r.actor_name),
        reason: String(r.reason || ""),
        returnTotal: Number(r.return_total || 0),
        debtReduced: Number(r.debt_reduced || 0),
        cashRefunded: Number(r.cash_refunded || 0),
        treasuryId: r.treasury_id ? String(r.treasury_id) : null,
        treasuryName: String(r.treasury_name || ""),
        items: itemsByReturn.get(rid) || []
      });
      byPurchase.set(pid, arr);
    }
    return byPurchase;
  }
  mapPurchaseOrderRow(r, items, returns = []) {
    return {
      id: String(r.id),
      purchaseNumber: String(r.purchase_number),
      supplierId: String(r.supplier_id),
      supplierName: String(r.supplier_name),
      activityId: String(r.activity_id),
      createdAt: String(r.created_at),
      actorName: String(r.actor_name),
      supplierInvoiceRef: String(r.supplier_invoice_ref || ""),
      grandTotal: Number(r.grand_total),
      returnedTotal: Number(r.returned_total || 0),
      paidAmount: Number(r.paid_amount),
      remainingDebt: Number(r.remaining_debt),
      paymentSource: String(r.payment_source),
      treasuryId: r.treasury_id ? String(r.treasury_id) : null,
      treasuryName: String(r.treasury_name || ""),
      notes: String(r.notes || ""),
      items,
      returns
    };
  }
  getPurchaseOrders() {
    const rows = this.db.prepare("SELECT * FROM purchase_orders ORDER BY created_at DESC").all();
    const allItemRows = this.db.prepare("SELECT * FROM purchase_items").all();
    const returnsByPurchase = this.mapPurchaseReturnsByOrder();
    const itemsByPurchase = /* @__PURE__ */ new Map();
    for (const it of allItemRows) {
      const pid = String(it.purchase_id);
      const list = itemsByPurchase.get(pid) || [];
      list.push(this.mapPurchaseItemRow(it));
      itemsByPurchase.set(pid, list);
    }
    return rows.map((r) => {
      const id = String(r.id);
      return this.mapPurchaseOrderRow(
        r,
        itemsByPurchase.get(id) || [],
        returnsByPurchase.get(id) || []
      );
    });
  }
  getPurchaseOrderById(id) {
    const r = this.db.prepare("SELECT * FROM purchase_orders WHERE id = ?").get(id);
    if (!r) return null;
    const itemRows = this.db.prepare("SELECT * FROM purchase_items WHERE purchase_id = ?").all(id);
    const returnsByPurchase = this.mapPurchaseReturnsByOrder();
    return this.mapPurchaseOrderRow(
      r,
      itemRows.map((it) => this.mapPurchaseItemRow(it)),
      returnsByPurchase.get(id) || []
    );
  }
  createPurchaseOrder(input) {
    var _a;
    if (!input.items || input.items.length === 0) {
      throw new Error("\u064A\u062C\u0628 \u0625\u0636\u0627\u0641\u0629 \u0635\u0646\u0641 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0641\u064A \u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A.");
    }
    const supplier = this.deps.getSuppliers().find((s) => s.id === input.supplierId);
    if (!supplier) throw new Error("\u0627\u0644\u0645\u0648\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const settings = this.deps.getSettings();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const purchaseId = `pur-${import_node_crypto5.default.randomBytes(4).toString("hex")}`;
    const purchaseNumber = this.deps.nextYearlySequenceNumber(
      "purchase_orders",
      "purchase_number",
      "PUR"
    );
    const resolvedItems = [];
    let grandTotal = 0;
    for (const raw of input.items) {
      const prod = this.deps.getProductById(raw.productId);
      if (!prod) throw new Error("\u0623\u062D\u062F \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
      const qty = Number(raw.quantity);
      const cost = Number(raw.unitCost);
      if (!Number.isFinite(qty) || !Number.isFinite(cost) || qty <= 0 || cost < 0) {
        throw new Error(`\u0627\u0644\u0643\u0645\u064A\u0629 \u0623\u0648 \u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0635\u0646\u0641: ${prod.name}`);
      }
      const lineTotal = roundMoney(qty * cost);
      grandTotal = roundMoney(grandTotal + lineTotal);
      resolvedItems.push({
        id: `pi-${import_node_crypto5.default.randomBytes(4).toString("hex")}`,
        product: prod,
        quantity: qty,
        unitCost: cost,
        newSalePrice: raw.newSalePrice !== void 0 && Number.isFinite(Number(raw.newSalePrice)) && Number(raw.newSalePrice) > 0 ? Number(raw.newSalePrice) : void 0,
        batchCode: (raw.batchCode || "").trim(),
        expiryDate: raw.expiryDate && String(raw.expiryDate).trim() ? String(raw.expiryDate).trim().slice(0, 10) : null,
        lineTotal
      });
    }
    const actorName = (input.actorName || "").trim() || "\u0627\u0644\u0646\u0638\u0627\u0645";
    const terminalName = (input.terminalName || "").trim() || "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A";
    const paymentSource = input.paymentSource || "cash";
    const rawPaid = Number((_a = input.paidAmount) != null ? _a : 0);
    if (!Number.isFinite(rawPaid) || rawPaid < 0) {
      throw new Error("\u0642\u064A\u0645\u0629 \u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u062F\u0641\u0648\u0639 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629.");
    }
    const paidAmount = paymentSource === "credit" ? 0 : roundMoney(Math.max(0, Math.min(grandTotal, rawPaid)));
    const remainingDebt = roundMoney(Math.max(0, grandTotal - paidAmount));
    const treasuries = this.deps.getTreasuries();
    let treasury = null;
    if (paymentSource !== "credit" && paidAmount > 0) {
      if (input.treasuryId) {
        treasury = treasuries.find((t) => t.id === input.treasuryId) || null;
      }
      if (!treasury) {
        const preferredTypes = paymentSource === "bank_transfer" ? ["instapay", "bank_pos", "wallet"] : ["cash_drawer"];
        treasury = treasuries.find((t) => t.active && preferredTypes.includes(t.type) && t.isDefault) || treasuries.find((t) => t.active && preferredTypes.includes(t.type)) || null;
      }
    }
    const updatedProductIds = [];
    const createdMovementIds = [];
    const tx = this.db.transaction(() => {
      var _a2, _b;
      this.db.prepare(
        `INSERT INTO purchase_orders (
            id, purchase_number, supplier_id, supplier_name, activity_id, created_at, actor_name,
            supplier_invoice_ref, grand_total, returned_total, paid_amount, remaining_debt, payment_source, treasury_id, treasury_name, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`
      ).run(
        purchaseId,
        purchaseNumber,
        supplier.id,
        supplier.name,
        settings.activityId,
        now,
        actorName,
        (input.supplierInvoiceRef || "").trim(),
        grandTotal,
        paidAmount,
        remainingDebt,
        paymentSource,
        (treasury == null ? void 0 : treasury.id) || null,
        (treasury == null ? void 0 : treasury.name) || "",
        (input.notes || "").trim()
      );
      for (const item of resolvedItems) {
        this.db.prepare(
          `INSERT INTO purchase_items (id, purchase_id, product_id, product_name, unit, quantity, returned_quantity, unit_cost, new_sale_price, batch_code, expiry_date, line_total)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
        ).run(
          item.id,
          purchaseId,
          item.product.id,
          item.product.name,
          item.product.unit,
          item.quantity,
          item.unitCost,
          (_a2 = item.newSalePrice) != null ? _a2 : null,
          item.batchCode,
          item.expiryDate,
          item.lineTotal
        );
        if (item.batchCode || item.expiryDate) {
          this.deps.batchRepo.createBatch({
            productId: item.product.id,
            batchCode: item.batchCode || `LOT-${purchaseNumber.slice(-4)}`,
            expiryDate: item.expiryDate,
            qty: item.quantity,
            costPrice: item.unitCost,
            supplierId: supplier.id,
            purchaseId,
            syncProductStock: false
          });
        }
        const nextQty = Number((item.product.stockQty + item.quantity).toFixed(3));
        const nextSale = (_b = item.newSalePrice) != null ? _b : item.product.currentSalePrice;
        const priceChanged = item.unitCost !== item.product.currentCostPrice || nextSale !== item.product.currentSalePrice;
        this.db.prepare(
          `UPDATE products
             SET stock_qty = ?, current_cost_price = ?, current_sale_price = ?, supplier_id = ?, updated_at = ?
             WHERE id = ?`
        ).run(nextQty, item.unitCost, nextSale, supplier.id, now, item.product.id);
        if (priceChanged) {
          this.db.prepare(
            `INSERT INTO product_price_history (id, product_id, product_name, old_cost_price, new_cost_price, old_sale_price, new_sale_price, changed_by, reason, changed_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            `ph-${import_node_crypto5.default.randomBytes(4).toString("hex")}`,
            item.product.id,
            item.product.name,
            item.product.currentCostPrice,
            item.unitCost,
            item.product.currentSalePrice,
            nextSale,
            actorName,
            `\u062A\u062D\u062F\u064A\u062B \u0633\u0639\u0631 \u0639\u0646\u062F \u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u062A\u0648\u0631\u064A\u062F ${purchaseNumber}`,
            now
          );
        }
        const moveId = `mv-${import_node_crypto5.default.randomBytes(4).toString("hex")}`;
        this.db.prepare(
          `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          moveId,
          item.product.id,
          item.product.name,
          item.quantity,
          nextQty,
          `\u0641\u0627\u062A\u0648\u0631\u0629 \u062A\u0648\u0631\u064A\u062F ${purchaseNumber} \u2014 ${supplier.name}`,
          terminalName,
          actorName,
          now
        );
        updatedProductIds.push(item.product.id);
        createdMovementIds.push(moveId);
      }
      this.db.prepare(
        "UPDATE suppliers SET balance_due = ROUND(balance_due + ?, 2), last_supply_at = ? WHERE id = ?"
      ).run(remainingDebt, now, supplier.id);
      if (paidAmount > 0 && treasury) {
        const txMethod = treasury.type === "instapay" ? "instapay" : treasury.type === "wallet" ? "vodafone_cash" : treasury.type === "bank_pos" ? "card" : "cash";
        this.db.prepare(
          "UPDATE treasuries SET current_balance = ROUND(current_balance - ?, 2), updated_at = ? WHERE id = ?"
        ).run(paidAmount, now, treasury.id);
        this.db.prepare(
          `INSERT INTO payment_transactions (id, invoice_id, invoice_number, partner_id, treasury_id, treasury_name, method, provider, amount, fee_amount, net_amount, reference_code, status, created_at)
             VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'settled', ?)`
        ).run(
          `tx-${import_node_crypto5.default.randomBytes(4).toString("hex")}`,
          purchaseNumber,
          supplier.id,
          treasury.id,
          treasury.name,
          txMethod,
          `\u0635\u0631\u0641 \u062A\u0648\u0631\u064A\u062F - ${supplier.name}`,
          paidAmount,
          paidAmount,
          (input.supplierInvoiceRef || "").trim() || purchaseNumber,
          now
        );
      }
    });
    tx();
    const purchase = this.getPurchaseOrderById(purchaseId);
    const updatedProducts = updatedProductIds.map((pid) => this.deps.getProductById(pid));
    const movements = createdMovementIds.map((mid) => this.deps.getMovementById(mid));
    return { purchase, updatedProducts, movements };
  }
  updatePurchaseOrder(purchaseId, input) {
    var _a;
    const existing = this.getPurchaseOrderById(purchaseId);
    if (!existing) throw new Error("\u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.");
    if (Number(existing.returnedTotal || 0) > 1e-3 || existing.returns && existing.returns.length > 0 || existing.items.some((it) => Number(it.returnedQuantity || 0) > 1e-4)) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0634\u062A\u0631\u064A\u0627\u062A \u062A\u0645 \u062A\u0633\u062C\u064A\u0644 \u0645\u0631\u062A\u062C\u0639 \u0639\u0644\u064A\u0647\u0627 \u0644\u0644\u0645\u0648\u0631\u062F.");
    }
    if (!input.items || input.items.length === 0) {
      throw new Error("\u064A\u062C\u0628 \u0625\u0636\u0627\u0641\u0629 \u0635\u0646\u0641 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0641\u064A \u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A.");
    }
    const supplier = this.deps.getSuppliers().find((s) => s.id === input.supplierId);
    if (!supplier) throw new Error("\u0627\u0644\u0645\u0648\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const settings = this.deps.getSettings();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const resolvedItems = [];
    let grandTotal = 0;
    const newQtyByProd = /* @__PURE__ */ new Map();
    for (const raw of input.items) {
      const prod = this.deps.getProductById(raw.productId);
      if (!prod) throw new Error("\u0623\u062D\u062F \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
      const qty = Number(raw.quantity);
      const cost = Number(raw.unitCost);
      if (!Number.isFinite(qty) || !Number.isFinite(cost) || qty <= 0 || cost < 0) {
        throw new Error(`\u0627\u0644\u0643\u0645\u064A\u0629 \u0623\u0648 \u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0635\u0646\u0641: ${prod.name}`);
      }
      const lineTotal = roundMoney(qty * cost);
      grandTotal = roundMoney(grandTotal + lineTotal);
      newQtyByProd.set(prod.id, Number(((newQtyByProd.get(prod.id) || 0) + qty).toFixed(3)));
      resolvedItems.push({
        id: `pi-${import_node_crypto5.default.randomBytes(4).toString("hex")}`,
        product: prod,
        quantity: qty,
        unitCost: cost,
        newSalePrice: raw.newSalePrice !== void 0 && Number.isFinite(Number(raw.newSalePrice)) && Number(raw.newSalePrice) > 0 ? Number(raw.newSalePrice) : void 0,
        batchCode: (raw.batchCode || "").trim(),
        expiryDate: raw.expiryDate && String(raw.expiryDate).trim() ? String(raw.expiryDate).trim().slice(0, 10) : null,
        lineTotal
      });
    }
    const oldQtyByProd = /* @__PURE__ */ new Map();
    for (const oldItem of existing.items) {
      oldQtyByProd.set(
        oldItem.productId,
        Number(((oldQtyByProd.get(oldItem.productId) || 0) + oldItem.quantity).toFixed(3))
      );
    }
    const affectedProductIds = /* @__PURE__ */ new Set([...oldQtyByProd.keys(), ...newQtyByProd.keys()]);
    if (!settings.allowNegativeStock) {
      for (const pid of affectedProductIds) {
        const prod = this.deps.getProductById(pid);
        if (!prod) continue;
        const oldQ = oldQtyByProd.get(pid) || 0;
        const newQ = newQtyByProd.get(pid) || 0;
        const netDelta = Number((newQ - oldQ).toFixed(3));
        if (netDelta < 0 && prod.stockQty + netDelta < -1e-4) {
          throw new Error(
            `\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u062D\u0627\u0644\u064A \u0644\u0644\u0635\u0646\u0641 "${prod.name}" (${prod.stockQty} ${prod.unit}) \u0644\u0627 \u064A\u0643\u0641\u064A \u0644\u062A\u0642\u0644\u064A\u0644 \u0643\u0645\u064A\u0629 \u0627\u0644\u062A\u0648\u0631\u064A\u062F \u0644\u0623\u0646 \u062C\u0632\u0621\u0627\u064B \u0645\u0646\u0647\u0627 \u062A\u0645 \u0628\u064A\u0639\u0647 \u0628\u0627\u0644\u0641\u0639\u0644.`
          );
        }
      }
    }
    const actorName = (input.actorName || existing.actorName || "").trim() || "\u0627\u0644\u0646\u0638\u0627\u0645";
    const terminalName = (input.terminalName || "").trim() || "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A";
    const paymentSource = input.paymentSource || "cash";
    const rawPaid = Number((_a = input.paidAmount) != null ? _a : 0);
    if (!Number.isFinite(rawPaid) || rawPaid < 0) {
      throw new Error("\u0642\u064A\u0645\u0629 \u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u062F\u0641\u0648\u0639 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629.");
    }
    const paidAmount = paymentSource === "credit" ? 0 : roundMoney(Math.max(0, Math.min(grandTotal, rawPaid)));
    const remainingDebt = roundMoney(Math.max(0, grandTotal - paidAmount));
    const treasuries = this.deps.getTreasuries();
    let treasury = null;
    if (paymentSource !== "credit" && paidAmount > 0) {
      if (input.treasuryId) {
        treasury = treasuries.find((t) => t.id === input.treasuryId) || null;
      }
      if (!treasury) {
        const preferredTypes = paymentSource === "bank_transfer" ? ["instapay", "bank_pos", "wallet"] : ["cash_drawer"];
        treasury = treasuries.find((t) => t.active && preferredTypes.includes(t.type) && t.isDefault) || treasuries.find((t) => t.active && preferredTypes.includes(t.type)) || null;
      }
    }
    const updatedProductIds = [];
    const createdMovementIds = [];
    const tx = this.db.transaction(() => {
      var _a2, _b;
      this.db.prepare("UPDATE suppliers SET balance_due = ROUND(MAX(0, balance_due - ?), 2) WHERE id = ?").run(existing.remainingDebt, existing.supplierId);
      if (existing.paidAmount > 0 && existing.treasuryId) {
        this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance + ?, 2), updated_at = ? WHERE id = ?").run(existing.paidAmount, now, existing.treasuryId);
      }
      this.db.prepare("DELETE FROM product_batches WHERE purchase_id = ?").run(purchaseId);
      this.db.prepare("DELETE FROM purchase_items WHERE purchase_id = ?").run(purchaseId);
      this.db.prepare("DELETE FROM payment_transactions WHERE invoice_id IS NULL AND invoice_number = ?").run(existing.purchaseNumber);
      this.db.prepare(
        `UPDATE purchase_orders
           SET supplier_id = ?, supplier_name = ?, supplier_invoice_ref = ?,
               grand_total = ?, paid_amount = ?, remaining_debt = ?, payment_source = ?,
               treasury_id = ?, treasury_name = ?, notes = ?
           WHERE id = ?`
      ).run(
        supplier.id,
        supplier.name,
        (input.supplierInvoiceRef || "").trim(),
        grandTotal,
        paidAmount,
        remainingDebt,
        paymentSource,
        (treasury == null ? void 0 : treasury.id) || null,
        (treasury == null ? void 0 : treasury.name) || "",
        (input.notes || "").trim(),
        purchaseId
      );
      for (const item of resolvedItems) {
        this.db.prepare(
          `INSERT INTO purchase_items (id, purchase_id, product_id, product_name, unit, quantity, returned_quantity, unit_cost, new_sale_price, batch_code, expiry_date, line_total)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
        ).run(
          item.id,
          purchaseId,
          item.product.id,
          item.product.name,
          item.product.unit,
          item.quantity,
          item.unitCost,
          (_a2 = item.newSalePrice) != null ? _a2 : null,
          item.batchCode,
          item.expiryDate,
          item.lineTotal
        );
        if (item.batchCode || item.expiryDate) {
          this.deps.batchRepo.createBatch({
            productId: item.product.id,
            batchCode: item.batchCode || `LOT-${existing.purchaseNumber.slice(-4)}`,
            expiryDate: item.expiryDate,
            qty: item.quantity,
            costPrice: item.unitCost,
            supplierId: supplier.id,
            purchaseId,
            syncProductStock: false
          });
        }
        const nextSale = (_b = item.newSalePrice) != null ? _b : item.product.currentSalePrice;
        const priceChanged = item.unitCost !== item.product.currentCostPrice || nextSale !== item.product.currentSalePrice;
        this.db.prepare(
          `UPDATE products
             SET current_cost_price = ?, current_sale_price = ?, supplier_id = ?, updated_at = ?
             WHERE id = ?`
        ).run(item.unitCost, nextSale, supplier.id, now, item.product.id);
        if (priceChanged) {
          this.db.prepare(
            `INSERT INTO product_price_history (id, product_id, product_name, old_cost_price, new_cost_price, old_sale_price, new_sale_price, changed_by, reason, changed_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            `ph-${import_node_crypto5.default.randomBytes(4).toString("hex")}`,
            item.product.id,
            item.product.name,
            item.product.currentCostPrice,
            item.unitCost,
            item.product.currentSalePrice,
            nextSale,
            actorName,
            `\u062A\u0639\u062F\u064A\u0644 \u0633\u0639\u0631 \u0639\u0646\u062F \u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u062A\u0648\u0631\u064A\u062F ${existing.purchaseNumber}`,
            now
          );
        }
      }
      for (const pid of affectedProductIds) {
        const prod = this.deps.getProductById(pid);
        if (!prod) continue;
        const oldQ = oldQtyByProd.get(pid) || 0;
        const newQ = newQtyByProd.get(pid) || 0;
        const netDelta = Number((newQ - oldQ).toFixed(3));
        if (Math.abs(netDelta) > 1e-4) {
          const nextQty = Number(Math.max(0, prod.stockQty + netDelta).toFixed(3));
          this.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(nextQty, now, prod.id);
          const moveId = `mv-${import_node_crypto5.default.randomBytes(4).toString("hex")}`;
          this.db.prepare(
            `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            moveId,
            prod.id,
            prod.name,
            netDelta,
            nextQty,
            `\u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 \u062A\u0648\u0631\u064A\u062F ${existing.purchaseNumber} \u2014 ${supplier.name}`,
            terminalName,
            actorName,
            now
          );
          updatedProductIds.push(prod.id);
          createdMovementIds.push(moveId);
        } else {
          updatedProductIds.push(prod.id);
        }
      }
      this.db.prepare("UPDATE suppliers SET balance_due = ROUND(balance_due + ?, 2), last_supply_at = ? WHERE id = ?").run(remainingDebt, now, supplier.id);
      if (paidAmount > 0 && treasury) {
        const txMethod = treasury.type === "instapay" ? "instapay" : treasury.type === "wallet" ? "vodafone_cash" : treasury.type === "bank_pos" ? "card" : "cash";
        this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance - ?, 2), updated_at = ? WHERE id = ?").run(paidAmount, now, treasury.id);
        this.db.prepare(
          `INSERT INTO payment_transactions (id, invoice_id, invoice_number, partner_id, treasury_id, treasury_name, method, provider, amount, fee_amount, net_amount, reference_code, status, created_at)
             VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'settled', ?)`
        ).run(
          `tx-${import_node_crypto5.default.randomBytes(4).toString("hex")}`,
          existing.purchaseNumber,
          supplier.id,
          treasury.id,
          treasury.name,
          txMethod,
          `\u0635\u0631\u0641 \u062A\u0648\u0631\u064A\u062F (\u0645\u0639\u062F\u0644) - ${supplier.name}`,
          paidAmount,
          paidAmount,
          (input.supplierInvoiceRef || "").trim() || existing.purchaseNumber,
          existing.createdAt
        );
      }
    });
    tx();
    const purchase = this.getPurchaseOrderById(purchaseId);
    const updatedProducts = updatedProductIds.map((pid) => this.deps.getProductById(pid));
    const movements = createdMovementIds.map((mid) => this.deps.getMovementById(mid));
    return { purchase, updatedProducts, movements };
  }
  /**
   * Atomic Purchase Return to Supplier:
   * 1) Validates return quantities <= purchased - already returned, and checks stock sufficiency
   * 2) Deducts stock & linked PO batches + logs stock movements
   * 3) Reduces PO remainingDebt and supplier.balanceDue up to remaining debt
   * 4) Refunds any paid excess into selected treasury and records ledger transaction
   */
  createPurchaseReturn(input) {
    var _a, _b;
    const po = this.getPurchaseOrderById(input.purchaseId);
    if (!po) throw new Error("\u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.");
    const requested = (input.items || []).filter((i) => Number(i.quantity) > 0);
    if (requested.length === 0) {
      throw new Error("\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0643\u0645\u064A\u0629 \u0635\u0646\u0641 \u0648\u0627\u062D\u062F\u0629 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0644\u0625\u0631\u062C\u0627\u0639\u0647\u0627 \u0644\u0644\u0645\u0648\u0631\u062F.");
    }
    const settings = this.deps.getSettings();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const actorName = sanitizeText(input.actorName, 80) || "\u0627\u0644\u0645\u0633\u0624\u0648\u0644";
    const terminalName = sanitizeText(input.terminalName, 80) || "\u0645\u0631\u062A\u062C\u0639 \u0645\u0634\u062A\u0631\u064A\u0627\u062A";
    const reason = sanitizeText(input.reason, 200) || `\u0645\u0631\u062A\u062C\u0639 \u0628\u0636\u0627\u0639\u0629 \u0644\u0644\u0645\u0648\u0631\u062F \u2014 ${po.purchaseNumber}`;
    const resolvedLines = [];
    let returnTotal = 0;
    for (const req of requested) {
      const poItem = po.items.find((it) => it.id === req.purchaseItemId);
      if (!poItem) throw new Error("\u0623\u062D\u062F \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u0645\u062D\u062F\u062F\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0628\u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0634\u0631\u0627\u0621.");
      const alreadyReturned = Number(poItem.returnedQuantity || 0);
      const maxReturnable = Number((poItem.quantity - alreadyReturned).toFixed(3));
      const qty = Number(req.quantity);
      if (!Number.isFinite(qty) || qty <= 0 || qty > maxReturnable + 1e-4) {
        throw new Error(
          `\u0627\u0644\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u0631\u062A\u062C\u0639\u0629 \u0644\u0644\u0635\u0646\u0641 (${poItem.productName}) \u062A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0644\u0644\u0625\u0631\u062C\u0627\u0639 (${maxReturnable}).`
        );
      }
      const product = this.deps.getProductById(poItem.productId);
      if (!product) throw new Error(`\u0627\u0644\u0635\u0646\u0641 (${poItem.productName}) \u0644\u0645 \u064A\u0639\u062F \u0645\u0648\u062C\u0648\u062F\u0627\u064B \u0641\u064A \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u0636\u0627\u0639\u0629.`);
      if (!settings.allowNegativeStock && product.stockQty < qty - 1e-4) {
        throw new Error(
          `\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u062D\u0627\u0644\u064A \u0644\u0644\u0635\u0646\u0641 (${product.name}) \u0647\u0648 ${product.stockQty} \u0648\u0644\u0627 \u064A\u0643\u0641\u064A \u0644\u0625\u0631\u062C\u0627\u0639 ${qty} \u0644\u0644\u0645\u0648\u0631\u062F.`
        );
      }
      const refundAmount = roundMoney(qty * poItem.unitCost);
      returnTotal = roundMoney(returnTotal + refundAmount);
      resolvedLines.push({ poItem, product, qty, refundAmount });
    }
    const supplier = this.deps.getSuppliers().find((s) => s.id === po.supplierId);
    const maxDebtOnPoAndSupplier = Math.max(
      0,
      Math.min(po.remainingDebt, (_a = supplier == null ? void 0 : supplier.balanceDue) != null ? _a : po.remainingDebt)
    );
    const debtReduced = roundMoney(Math.min(returnTotal, maxDebtOnPoAndSupplier));
    const cashRefunded = roundMoney(Math.max(0, returnTotal - debtReduced));
    const treasuries = this.deps.getTreasuries();
    let treasury = null;
    if (cashRefunded > 0) {
      treasury = (input.treasuryId ? treasuries.find((t) => t.id === input.treasuryId) : void 0) || (po.treasuryId ? treasuries.find((t) => t.id === po.treasuryId) : void 0) || treasuries.find((t) => t.active && t.type === "cash_drawer" && t.isDefault) || treasuries.find((t) => t.active) || null;
      if (!treasury) {
        throw new Error("\u0644\u0627 \u062A\u0648\u062C\u062F \u062E\u0632\u064A\u0646\u0629 \u0646\u0634\u0637\u0629 \u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0642\u064A\u0645\u0629 \u0627\u0644\u0645\u0631\u062A\u062C\u0639 \u0627\u0644\u0646\u0642\u062F\u064A \u0645\u0646 \u0627\u0644\u0645\u0648\u0631\u062F.");
      }
    }
    const returnId = `pret-${import_node_crypto5.default.randomBytes(4).toString("hex")}`;
    const updatedProductIds = [];
    const createdMovementIds = [];
    const tx = this.db.transaction(() => {
      this.db.prepare(
        `INSERT INTO purchase_returns (id, purchase_id, created_at, actor_name, reason, return_total, debt_reduced, cash_refunded, treasury_id, treasury_name)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        returnId,
        po.id,
        now,
        actorName,
        reason,
        returnTotal,
        debtReduced,
        cashRefunded,
        (treasury == null ? void 0 : treasury.id) || null,
        (treasury == null ? void 0 : treasury.name) || ""
      );
      for (const line of resolvedLines) {
        this.db.prepare(
          `INSERT INTO purchase_return_items (id, return_id, purchase_item_id, product_id, product_name, quantity, refund_amount)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `pri-${import_node_crypto5.default.randomBytes(4).toString("hex")}`,
          returnId,
          line.poItem.id,
          line.product.id,
          line.product.name,
          line.qty,
          line.refundAmount
        );
        const nextItemReturned = Number(
          ((line.poItem.returnedQuantity || 0) + line.qty).toFixed(3)
        );
        this.db.prepare("UPDATE purchase_items SET returned_quantity = ? WHERE id = ?").run(nextItemReturned, line.poItem.id);
        const nextStock = Number((line.product.stockQty - line.qty).toFixed(3));
        this.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(nextStock, now, line.product.id);
        let batchRem = line.qty;
        const linkedBatches = this.db.prepare(
          "SELECT id, qty FROM product_batches WHERE product_id = ? AND purchase_id = ? AND qty > 0 ORDER BY created_at DESC"
        ).all(line.product.id, po.id);
        for (const b of linkedBatches) {
          if (batchRem <= 1e-4) break;
          const take = Math.min(b.qty, batchRem);
          this.db.prepare("UPDATE product_batches SET qty = ROUND(qty - ?, 3) WHERE id = ?").run(take, b.id);
          batchRem = Number((batchRem - take).toFixed(3));
        }
        const moveId = `mv-${import_node_crypto5.default.randomBytes(4).toString("hex")}`;
        this.db.prepare(
          `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          moveId,
          line.product.id,
          line.product.name,
          -line.qty,
          nextStock,
          `\u0645\u0631\u062A\u062C\u0639 \u0645\u0634\u062A\u0631\u064A\u0627\u062A ${po.purchaseNumber} \u0644\u0644\u0645\u0648\u0631\u062F (${po.supplierName})`,
          terminalName,
          actorName,
          now
        );
        updatedProductIds.push(line.product.id);
        createdMovementIds.push(moveId);
      }
      const nextReturnedTotal = roundMoney((po.returnedTotal || 0) + returnTotal);
      const nextRemainingDebt = roundMoney(Math.max(0, po.remainingDebt - debtReduced));
      const nextPaidAmount = roundMoney(Math.max(0, po.paidAmount - cashRefunded));
      this.db.prepare(
        `UPDATE purchase_orders
           SET returned_total = ?, remaining_debt = ?, paid_amount = ?
           WHERE id = ?`
      ).run(nextReturnedTotal, nextRemainingDebt, nextPaidAmount, po.id);
      if (debtReduced > 0) {
        this.db.prepare("UPDATE suppliers SET balance_due = ROUND(MAX(0, balance_due - ?), 2) WHERE id = ?").run(debtReduced, po.supplierId);
      }
      if (cashRefunded > 0 && treasury) {
        const txMethod = treasury.type === "instapay" ? "instapay" : treasury.type === "wallet" ? "vodafone_cash" : treasury.type === "bank_pos" ? "card" : "cash";
        this.db.prepare(
          "UPDATE treasuries SET current_balance = ROUND(current_balance + ?, 2), updated_at = ? WHERE id = ?"
        ).run(cashRefunded, now, treasury.id);
        this.db.prepare(
          `INSERT INTO payment_transactions (id, invoice_id, invoice_number, partner_id, treasury_id, treasury_name, method, provider, amount, fee_amount, net_amount, reference_code, status, created_at)
             VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'settled', ?)`
        ).run(
          `tx-${import_node_crypto5.default.randomBytes(4).toString("hex")}`,
          `${po.purchaseNumber}-RET`,
          po.supplierId,
          treasury.id,
          treasury.name,
          txMethod,
          `\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0645\u0631\u062A\u062C\u0639 \u0645\u0634\u062A\u0631\u064A\u0627\u062A - ${po.supplierName}`,
          cashRefunded,
          cashRefunded,
          `${po.purchaseNumber}-RET`,
          now
        );
      }
    });
    tx();
    const updatedPurchase = this.getPurchaseOrderById(po.id);
    const returnRecord = (_b = updatedPurchase.returns) == null ? void 0 : _b.find((r) => r.id === returnId);
    return {
      purchase: updatedPurchase,
      returnRecord,
      updatedProducts: updatedProductIds.map((pid) => this.deps.getProductById(pid)),
      movements: createdMovementIds.map((mid) => this.deps.getMovementById(mid))
    };
  }
  applyStocktake(input) {
    if (!input.items || input.items.length === 0) {
      throw new Error("\u0644\u0627 \u062A\u0648\u062C\u062F \u0623\u0635\u0646\u0627\u0641 \u0644\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u062C\u0631\u062F.");
    }
    const actorName = (input.actorName || "").trim() || "\u0627\u0644\u0646\u0638\u0627\u0645";
    const terminalName = (input.terminalName || "").trim() || "\u062C\u0631\u062F \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0627\u0644\u0641\u0639\u0644\u064A";
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const updatedProductIds = [];
    const createdMovementIds = [];
    const tx = this.db.transaction(() => {
      var _a;
      for (const row of input.items) {
        const prod = this.deps.getProductById(row.productId);
        if (!prod) continue;
        const actual = Math.max(0, Number(row.actualQty));
        if (!Number.isFinite(actual)) continue;
        const delta = Number((actual - prod.stockQty).toFixed(3));
        if (Math.abs(delta) < 1e-4) continue;
        this.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(actual, now, prod.id);
        const moveId = `mv-${import_node_crypto5.default.randomBytes(4).toString("hex")}`;
        this.db.prepare(
          `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          moveId,
          prod.id,
          prod.name,
          delta,
          actual,
          ((_a = input.reason) == null ? void 0 : _a.trim()) || `\u0645\u0637\u0627\u0628\u0642\u0629 \u062C\u0631\u062F \u0641\u0639\u0644\u064A (${delta > 0 ? "\u0641\u0627\u0626\u0636" : "\u0639\u062C\u0632"})`,
          terminalName,
          actorName,
          now
        );
        updatedProductIds.push(prod.id);
        createdMovementIds.push(moveId);
      }
    });
    tx();
    return {
      adjustedCount: updatedProductIds.length,
      updatedProducts: updatedProductIds.map((pid) => this.deps.getProductById(pid)),
      movements: createdMovementIds.map((mid) => this.deps.getMovementById(mid))
    };
  }
};

// src/server/db/quotationsRepo.ts
var import_node_crypto6 = __toESM(require("crypto"), 1);

// src/shared/pricingUtils.ts
function resolveTierUnitPrice(prod, tier, customPrice) {
  if (tier === "wholesale") {
    return prod.wholesalePrice > 0 ? prod.wholesalePrice : prod.currentSalePrice;
  }
  if (tier === "half_wholesale") {
    return prod.halfWholesalePrice > 0 ? prod.halfWholesalePrice : prod.currentSalePrice;
  }
  if (tier === "custom" && customPrice !== void 0 && Number.isFinite(customPrice) && customPrice >= 0) {
    return Number(customPrice.toFixed(2));
  }
  return prod.currentSalePrice;
}

// src/server/db/quotationsRepo.ts
function safeParseItems(raw) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function defaultValidUntil(days = 7) {
  const target = new Date(Date.now() + Math.max(1, Math.min(90, days)) * 864e5);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, "0");
  const d = String(target.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function todayLocalYmd() {
  const now = /* @__PURE__ */ new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
var QuotationsRepository = class {
  constructor(db, deps) {
    this.db = db;
    this.deps = deps;
  }
  nextQuotationNumber() {
    const year = (/* @__PURE__ */ new Date()).getFullYear();
    const prefix = `QT-${year}-`;
    const rows = this.db.prepare("SELECT quotation_number FROM sales_quotations WHERE quotation_number LIKE ?").all(`${prefix}%`);
    let maxSeq = 1e3;
    for (const r of rows) {
      const parsed = Number.parseInt(String(r.quotation_number || "").slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
    }
    return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
  }
  mapRow(row) {
    const today = todayLocalYmd();
    let status = row.status === "converted" || row.status === "cancelled" || row.status === "expired" ? row.status : "active";
    if (status === "active" && row.valid_until && row.valid_until < today) {
      status = "expired";
    }
    return {
      id: row.id,
      quotationNumber: row.quotation_number,
      activityId: row.activity_id || "grocery",
      customerId: row.customer_id || null,
      customerName: row.customer_name,
      customerPhone: row.customer_phone || "",
      status,
      items: safeParseItems(row.items_json),
      subtotal: roundMoney(Number(row.subtotal || 0)),
      discountTotal: roundMoney(Number(row.discount_total || 0)),
      grandTotal: roundMoney(Number(row.grand_total || 0)),
      validUntil: row.valid_until,
      notes: row.notes || "",
      createdBy: row.created_by || "",
      convertedInvoiceId: row.converted_invoice_id || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
  listQuotations(limit = 100) {
    const safeLimit = Math.max(1, Math.min(300, Math.round(limit)));
    const rows = this.db.prepare("SELECT * FROM sales_quotations ORDER BY created_at DESC LIMIT ?").all(safeLimit);
    return rows.map((r) => this.mapRow(r));
  }
  getQuotationById(id) {
    const row = this.db.prepare("SELECT * FROM sales_quotations WHERE id = ?").get(id);
    return row ? this.mapRow(row) : null;
  }
  createQuotation(input) {
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new Error("\u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631 \u064A\u062C\u0628 \u0623\u0646 \u064A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0635\u0646\u0641 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644.");
    }
    const resolvedItems = [];
    let subtotal = 0;
    for (const rawItem of input.items) {
      const product = this.deps.getProductById(String(rawItem.productId || ""));
      if (!product) {
        throw new Error("\u0623\u062D\u062F \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A.");
      }
      const qty = Number(rawItem.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error(`\u0643\u0645\u064A\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0635\u0646\u0641 (${product.name}).`);
      }
      const tier = rawItem.priceTier === "half_wholesale" || rawItem.priceTier === "wholesale" || rawItem.priceTier === "custom" ? rawItem.priceTier : "retail";
      const defaultUnitPrice = resolveTierUnitPrice(
        product,
        tier === "custom" ? "retail" : tier
      );
      const unitSalePrice = rawItem.unitSalePrice !== void 0 && Number.isFinite(Number(rawItem.unitSalePrice)) && Number(rawItem.unitSalePrice) >= 0 ? roundMoney(Number(rawItem.unitSalePrice)) : defaultUnitPrice;
      const grossLine = roundMoney(unitSalePrice * qty);
      const rawDiscount = Number(rawItem.discountAmount || 0);
      const discountAmount = roundMoney(
        Math.min(grossLine, Math.max(0, Number.isFinite(rawDiscount) ? rawDiscount : 0))
      );
      const lineTotal = roundMoney(Math.max(0, grossLine - discountAmount));
      subtotal = roundMoney(subtotal + lineTotal);
      resolvedItems.push({
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        unit: product.unit,
        priceTier: tier,
        quantity: Number(qty.toFixed(3)),
        unitSalePrice,
        discountAmount,
        lineTotal
      });
    }
    const reqInvoiceDiscount = Number(input.invoiceDiscount || 0);
    const discountTotal = roundMoney(
      Math.min(subtotal, Math.max(0, Number.isFinite(reqInvoiceDiscount) ? reqInvoiceDiscount : 0))
    );
    const grandTotal = roundMoney(Math.max(0, subtotal - discountTotal));
    const cust = input.customerId ? this.deps.getCustomerById(input.customerId) : null;
    const customerName = sanitizeText((cust == null ? void 0 : cust.name) || input.customerName || "\u0639\u0645\u064A\u0644 \u0639\u0631\u0636 \u0633\u0639\u0631", 140);
    const customerPhone = sanitizeText((cust == null ? void 0 : cust.phone) || input.customerPhone || "", 40);
    const validUntil = input.validUntil && isValidYmdDate(input.validUntil) ? input.validUntil.trim() : defaultValidUntil(Number(input.validDays || 7));
    const id = `qt-${import_node_crypto6.default.randomBytes(4).toString("hex")}`;
    const quotationNumber = this.nextQuotationNumber();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `INSERT INTO sales_quotations (
          id, quotation_number, activity_id, customer_id, customer_name, customer_phone,
          status, items_json, subtotal, discount_total, grand_total, valid_until, notes,
          created_by, converted_invoice_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    ).run(
      id,
      quotationNumber,
      this.deps.getActivityId(),
      (cust == null ? void 0 : cust.id) || null,
      customerName,
      customerPhone,
      JSON.stringify(resolvedItems),
      subtotal,
      discountTotal,
      grandTotal,
      validUntil,
      sanitizeText(input.notes, 400),
      sanitizeText(input.createdBy || "\u0627\u0644\u0643\u0627\u0634\u064A\u0631", 100),
      now,
      now
    );
    return this.getQuotationById(id);
  }
  updateStatus(id, status) {
    const existing = this.getQuotationById(id);
    if (!existing) throw new Error("\u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    if (existing.status === "converted") {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0639\u062F\u064A\u0644 \u0639\u0631\u0636 \u0633\u0639\u0631 \u062A\u0645 \u062A\u062D\u0648\u064A\u0644\u0647 \u0628\u0627\u0644\u0641\u0639\u0644 \u0625\u0644\u0649 \u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639.");
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare("UPDATE sales_quotations SET status = ?, updated_at = ? WHERE id = ?").run(status, now, id);
    return this.getQuotationById(id);
  }
  markConverted(id, invoiceId) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `UPDATE sales_quotations
         SET status = 'converted', converted_invoice_id = ?, updated_at = ?
         WHERE id = ?`
    ).run(invoiceId, now, id);
  }
  deleteQuotation(id) {
    const info = this.db.prepare("DELETE FROM sales_quotations WHERE id = ?").run(id);
    if (info.changes === 0) {
      throw new Error("\u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    }
  }
};

// src/server/db/reportService.ts
var MONTH_NAMES_AR = [
  "\u064A\u0646\u0627\u064A\u0631",
  "\u0641\u0628\u0631\u0627\u064A\u0631",
  "\u0645\u0627\u0631\u0633",
  "\u0623\u0628\u0631\u064A\u0644",
  "\u0645\u0627\u064A\u0648",
  "\u064A\u0648\u0646\u064A\u0648",
  "\u064A\u0648\u0644\u064A\u0648",
  "\u0623\u063A\u0633\u0637\u0633",
  "\u0633\u0628\u062A\u0645\u0628\u0631",
  "\u0623\u0643\u062A\u0648\u0628\u0631",
  "\u0646\u0648\u0641\u0645\u0628\u0631",
  "\u062F\u064A\u0633\u0645\u0628\u0631"
];
var PAYMENT_AR = {
  cash: "\u0646\u0642\u062F\u064A (\u0643\u0627\u0634)",
  instapay: "\u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A",
  vodafone_cash: "\u0645\u062D\u0641\u0638\u0629 \u0643\u0627\u0634",
  card: "\u0628\u0637\u0627\u0642\u0629 / \u0641\u064A\u0632\u0627",
  credit: "\u0622\u062C\u0644 (\u0630\u0645\u0645)",
  split: "\u062F\u0641\u0639 \u0645\u0642\u0633\u0645"
};
var EXPENSE_CAT_AR = {
  rent: "\u0625\u064A\u062C\u0627\u0631",
  utilities: "\u0643\u0647\u0631\u0628\u0627\u0621 \u0648\u0645\u064A\u0627\u0647 \u0648\u0625\u0646\u062A\u0631\u0646\u062A",
  salaries: "\u0631\u0648\u0627\u062A\u0628 \u0648\u0645\u0643\u0627\u0641\u0622\u062A",
  shipping: "\u0646\u0642\u0644 \u0648\u0634\u062D\u0646",
  maintenance: "\u0635\u064A\u0627\u0646\u0629",
  taxes: "\u0636\u0631\u0627\u0626\u0628 \u0648\u062A\u0631\u0627\u062E\u064A\u0635",
  owner_draw: "\u0645\u0633\u062D\u0648\u0628\u0627\u062A \u0645\u0627\u0644\u0643",
  misc: "\u0646\u062B\u0631\u064A\u0629"
};
var ReportService = class {
  constructor(sources) {
    this.sources = sources;
  }
  buildReportsPayload(params) {
    const allInvoices = this.sources.getInvoices();
    const from = params.fromDate ? `${params.fromDate}T00:00:00.000Z` : "1970-01-01T00:00:00.000Z";
    const to = params.toDate ? `${params.toDate}T23:59:59.999Z` : "2999-12-31T23:59:59.999Z";
    const inRange = allInvoices.filter((inv) => {
      const matchActivity = params.activityFilter === "all" || inv.activityId === params.activityFilter;
      const matchDate = inv.createdAt >= from && inv.createdAt <= to;
      return matchActivity && matchDate;
    });
    const completed = inRange.filter((inv) => inv.status === "completed" || inv.status === "partial_returned");
    const returnedInvoices = inRange.filter((inv) => inv.status === "returned");
    const returnedCount = inRange.filter((inv) => inv.status === "returned" || inv.status === "partial_returned").length;
    const revenue = roundMoney(completed.reduce((s, i) => s + Number(i.grandTotal || 0), 0));
    const cost = roundMoney(completed.reduce((s, i) => s + Number(i.totalCostAtSale || 0), 0));
    const profit = roundMoney(completed.reduce((s, i) => s + Number(i.totalProfit || 0), 0));
    const marginPercent = revenue > 0 ? Number((profit / revenue * 100).toFixed(1)) : 0;
    const bucketMap = /* @__PURE__ */ new Map();
    for (const inv of completed) {
      const dt = new Date(inv.createdAt);
      let bucket = "";
      let label = "";
      if (params.period === "daily") {
        bucket = inv.createdAt.slice(0, 10);
        label = dt.toLocaleDateString("ar-EG", { weekday: "short", day: "numeric", month: "short" });
      } else if (params.period === "monthly") {
        bucket = inv.createdAt.slice(0, 7);
        label = `${MONTH_NAMES_AR[dt.getMonth()]} ${dt.getFullYear()}`;
      } else {
        bucket = String(dt.getFullYear());
        label = `\u0633\u0646\u0629 ${dt.getFullYear()}`;
      }
      const cur = bucketMap.get(bucket) || { bucket, label, revenue: 0, cost: 0, profit: 0, invoiceCount: 0 };
      cur.revenue = roundMoney(cur.revenue + inv.grandTotal);
      cur.cost = roundMoney(cur.cost + inv.totalCostAtSale);
      cur.profit = roundMoney(cur.profit + inv.totalProfit);
      cur.invoiceCount += 1;
      bucketMap.set(bucket, cur);
    }
    const periodSeries = Array.from(bucketMap.values()).sort((a, b) => a.bucket.localeCompare(b.bucket));
    const allProducts = this.sources.getAllProducts();
    const productById = new Map(allProducts.map((p) => [p.id, p]));
    const prodAgg = /* @__PURE__ */ new Map();
    for (const inv of completed) {
      const activeItems = inv.items.map((item) => {
        const activeQty = Number(Math.max(0, item.quantity - Number(item.returnedQuantity || 0)).toFixed(3));
        const activeGrossLine = item.quantity > 0 ? roundMoney(item.lineTotal * (activeQty / item.quantity)) : 0;
        return { item, activeQty, activeGrossLine };
      }).filter((x) => x.activeQty > 1e-4);
      const grossActiveSum = activeItems.reduce((s, x) => s + x.activeGrossLine, 0);
      let allocatedRevSum = 0;
      let allocatedCostSum = 0;
      activeItems.forEach((entry, idx) => {
        const { item, activeQty, activeGrossLine } = entry;
        const isLast = idx === activeItems.length - 1;
        const itemRev = isLast ? roundMoney(inv.grandTotal - allocatedRevSum) : grossActiveSum > 0 ? roundMoney(inv.grandTotal * (activeGrossLine / grossActiveSum)) : 0;
        const itemCost = isLast ? roundMoney(inv.totalCostAtSale - allocatedCostSum) : roundMoney(item.unitCostAtSale * activeQty);
        allocatedRevSum = roundMoney(allocatedRevSum + itemRev);
        allocatedCostSum = roundMoney(allocatedCostSum + itemCost);
        const itemProfit = roundMoney(itemRev - itemCost);
        const cur = prodAgg.get(item.productId) || {
          productId: item.productId,
          productName: item.productName,
          activityId: item.activityId,
          qtySold: 0,
          revenue: 0,
          historicalCost: 0,
          historicalProfit: 0,
          priceSignatures: /* @__PURE__ */ new Set()
        };
        cur.qtySold = Number((cur.qtySold + activeQty).toFixed(3));
        cur.revenue = roundMoney(cur.revenue + itemRev);
        cur.historicalCost = roundMoney(cur.historicalCost + itemCost);
        cur.historicalProfit = roundMoney(cur.historicalProfit + itemProfit);
        cur.priceSignatures.add(`${item.unitCostAtSale}-${item.unitSalePrice}`);
        prodAgg.set(item.productId, cur);
      });
    }
    const productProfitRows = Array.from(prodAgg.values()).map((row) => {
      var _a, _b;
      const liveProd = productById.get(row.productId);
      return {
        productId: row.productId,
        productName: row.productName,
        activityId: row.activityId,
        qtySold: row.qtySold,
        revenue: row.revenue,
        historicalCost: row.historicalCost,
        historicalProfit: row.historicalProfit,
        marginPercent: row.revenue > 0 ? Number((row.historicalProfit / row.revenue * 100).toFixed(1)) : 0,
        priceBatchCount: row.priceSignatures.size,
        latestSalePrice: (_a = liveProd == null ? void 0 : liveProd.currentSalePrice) != null ? _a : 0,
        latestCostPrice: (_b = liveProd == null ? void 0 : liveProd.currentCostPrice) != null ? _b : 0
      };
    }).sort((a, b) => b.historicalProfit - a.historicalProfit);
    const filteredProds = params.activityFilter === "all" ? allProducts : allProducts.filter((p) => p.activityId === params.activityFilter);
    const counts = { available: 0, low: 0, overstock: 0, out: 0 };
    const invRows = filteredProds.map((p) => {
      let status = "available";
      if (p.stockQty <= 0) {
        status = "out";
        counts.out += 1;
      } else if (p.stockQty <= p.minStockAlert) {
        status = "low";
        counts.low += 1;
      } else if (p.stockQty > p.maxStockLimit) {
        status = "overstock";
        counts.overstock += 1;
      } else {
        status = "available";
        counts.available += 1;
      }
      return {
        product: p,
        status,
        stockValueAtCost: roundMoney(p.stockQty * p.currentCostPrice),
        stockValueAtSale: roundMoney(p.stockQty * p.currentSalePrice)
      };
    });
    const returnsTotal = roundMoney(
      inRange.reduce((s, i) => {
        if (i.status === "returned") {
          const retAmt = Number(i.returnedTotal || 0) > 0 ? Number(i.returnedTotal) : Number(i.grandTotal || 0);
          return s + retAmt;
        }
        if (i.status === "partial_returned") {
          return s + Number(i.returnedTotal || 0);
        }
        return s;
      }, 0)
    );
    const grossSalesBeforeReturns = roundMoney(revenue + returnsTotal);
    const totalDiscountGiven = roundMoney(completed.reduce((s, i) => s + Number(i.discountTotal || 0), 0));
    const avgInvoiceValue = completed.length > 0 ? roundMoney(revenue / completed.length) : 0;
    const allExpenses = this.sources.getExpenses();
    const periodExpenses = allExpenses.filter((ex) => {
      const day = ex.createdAt.slice(0, 10);
      if (params.fromDate && day < params.fromDate) return false;
      if (params.toDate && day > params.toDate) return false;
      return true;
    });
    const ownerDrawingsInExpenses = roundMoney(
      periodExpenses.filter((e) => e.category === "owner_draw").reduce((s, e) => s + Number(e.amount || 0), 0)
    );
    const operatingOnlyExpenses = roundMoney(
      periodExpenses.filter((e) => e.category !== "owner_draw").reduce((s, e) => s + Number(e.amount || 0), 0)
    );
    const totalAllExpenses = roundMoney(operatingOnlyExpenses + ownerDrawingsInExpenses);
    const completedIds = new Set(completed.map((i) => i.id));
    const periodTransactions = this.sources.getTransactions().filter((tx) => {
      if (tx.status === "refunded") return false;
      const day = tx.createdAt.slice(0, 10);
      if (params.fromDate && day < params.fromDate) return false;
      if (params.toDate && day > params.toDate) return false;
      if (params.activityFilter !== "all" && tx.invoiceId && !completedIds.has(tx.invoiceId)) return false;
      return true;
    });
    const cardFeesTotal = roundMoney(periodTransactions.reduce((s, tx) => s + Number(tx.feeAmount || 0), 0));
    const netOperatingProfit = roundMoney(profit - operatingOnlyExpenses - cardFeesTotal);
    const netOperatingMarginPercent = revenue > 0 ? Number((netOperatingProfit / revenue * 100).toFixed(1)) : 0;
    const netIncomeAfterExpenses = roundMoney(profit - totalAllExpenses - cardFeesTotal);
    const netMarginPercent = revenue > 0 ? Number((netIncomeAfterExpenses / revenue * 100).toFixed(1)) : 0;
    const expCatMap = /* @__PURE__ */ new Map();
    for (const ex of periodExpenses) {
      const cur = expCatMap.get(ex.category) || { total: 0, count: 0 };
      cur.total = roundMoney(cur.total + Number(ex.amount || 0));
      cur.count += 1;
      expCatMap.set(ex.category, cur);
    }
    const expensesByCategory = Array.from(expCatMap.entries()).map(([category, v]) => ({
      category,
      total: v.total,
      count: v.count,
      percent: totalAllExpenses > 0 ? Number((v.total / totalAllExpenses * 100).toFixed(1)) : 0
    })).sort((a, b) => b.total - a.total);
    const periodPurchases = this.sources.getPurchases().filter((po) => {
      if (params.activityFilter !== "all" && po.activityId !== params.activityFilter) return false;
      const day = po.createdAt.slice(0, 10);
      if (params.fromDate && day < params.fromDate) return false;
      if (params.toDate && day > params.toDate) return false;
      return true;
    });
    const purchasesTotalInPeriod = roundMoney(periodPurchases.reduce((s, p) => s + Number(p.grandTotal || 0), 0));
    const cashCollectedInPeriod = roundMoney(
      completed.reduce((s, inv) => {
        const origTotal = Number(inv.grandTotal || 0) + Number(inv.returnedTotal || 0);
        const scale = origTotal > 0 ? Number(inv.grandTotal || 0) / origTotal : 1;
        if (inv.allocations && inv.allocations.length > 0) {
          return s + inv.allocations.filter((a) => a.method !== "credit").reduce((alSum, a) => alSum + Number(a.amount || 0) * scale, 0);
        }
        return inv.paymentMethod === "credit" ? s : s + Number(inv.grandTotal || 0);
      }, 0)
    );
    const profitLoss = {
      grossSalesBeforeReturns,
      returnsTotal,
      discountsTotal: totalDiscountGiven,
      netSalesRevenue: revenue,
      historicalCogs: cost,
      grossProfit: profit,
      grossMarginPercent: marginPercent,
      cardFeesTotal,
      operatingExpensesTotal: operatingOnlyExpenses,
      ownerDrawingsInExpenses,
      netOperatingProfit,
      netOperatingMarginPercent,
      expensesByCategory,
      purchasesTotalInPeriod,
      cashCollectedInPeriod
    };
    const payMap = /* @__PURE__ */ new Map();
    for (const inv of completed) {
      const origTotal = Number(inv.grandTotal || 0) + Number(inv.returnedTotal || 0);
      const scale = origTotal > 0 ? Number(inv.grandTotal || 0) / origTotal : 1;
      if (inv.allocations && inv.allocations.length > 0) {
        const seenMethods = /* @__PURE__ */ new Set();
        for (const al of inv.allocations) {
          const cur = payMap.get(al.method) || { total: 0, count: 0 };
          cur.total = roundMoney(cur.total + Number(al.amount || 0) * scale);
          if (!seenMethods.has(al.method)) {
            cur.count += 1;
            seenMethods.add(al.method);
          }
          payMap.set(al.method, cur);
        }
      } else {
        const cur = payMap.get(inv.paymentMethod) || { total: 0, count: 0 };
        cur.total = roundMoney(cur.total + inv.grandTotal);
        cur.count += 1;
        payMap.set(inv.paymentMethod, cur);
      }
    }
    const paySum = Array.from(payMap.values()).reduce((s, v) => s + v.total, 0);
    const byPaymentMethod = Array.from(payMap.entries()).map(([method, v]) => ({
      method,
      total: v.total,
      count: v.count,
      percent: paySum > 0 ? Number((v.total / paySum * 100).toFixed(1)) : 0
    })).sort((a, b) => b.total - a.total);
    const actMap = /* @__PURE__ */ new Map();
    for (const inv of completed) {
      const cur = actMap.get(inv.activityId) || { revenue: 0, cost: 0, profit: 0, invoiceCount: 0 };
      cur.revenue = roundMoney(cur.revenue + inv.grandTotal);
      cur.cost = roundMoney(cur.cost + inv.totalCostAtSale);
      cur.profit = roundMoney(cur.profit + inv.totalProfit);
      cur.invoiceCount += 1;
      actMap.set(inv.activityId, cur);
    }
    const byActivity = Array.from(actMap.entries()).map(([activityId, v]) => ({
      activityId,
      ...v,
      percent: revenue > 0 ? Number((v.revenue / revenue * 100).toFixed(1)) : 0
    })).sort((a, b) => b.revenue - a.revenue);
    const cashierMap = /* @__PURE__ */ new Map();
    for (const inv of completed) {
      const cname = inv.cashierName || "\u063A\u064A\u0631 \u0645\u062D\u062F\u062F";
      const cur = cashierMap.get(cname) || { revenue: 0, profit: 0, invoiceCount: 0 };
      cur.revenue = roundMoney(cur.revenue + inv.grandTotal);
      cur.profit = roundMoney(cur.profit + inv.totalProfit);
      cur.invoiceCount += 1;
      cashierMap.set(cname, cur);
    }
    const byCashier = Array.from(cashierMap.entries()).map(([cashierName, v]) => ({
      cashierName,
      revenue: v.revenue,
      profit: v.profit,
      invoiceCount: v.invoiceCount,
      avgBasket: v.invoiceCount > 0 ? roundMoney(v.revenue / v.invoiceCount) : 0
    })).sort((a, b) => b.revenue - a.revenue);
    const custSpendMap = /* @__PURE__ */ new Map();
    for (const inv of completed) {
      if (!inv.customerId) continue;
      const cur = custSpendMap.get(inv.customerId) || {
        customerName: inv.customerName,
        totalSpent: 0,
        invoiceCount: 0
      };
      cur.totalSpent = roundMoney(cur.totalSpent + inv.grandTotal);
      cur.invoiceCount += 1;
      custSpendMap.set(inv.customerId, cur);
    }
    const topCustomers = Array.from(custSpendMap.entries()).map(([customerId, v]) => ({ customerId, ...v })).sort((a, b) => b.totalSpent - a.totalSpent).slice(0, 6);
    const allCustomers = this.sources.getCustomers();
    const allSuppliers = this.sources.getSuppliers();
    const allTreasuries = this.sources.getTreasuries();
    const inventoryCostValue = roundMoney(invRows.reduce((s, r) => s + Math.max(0, r.stockValueAtCost), 0));
    const inventoryRetailValue = roundMoney(invRows.reduce((s, r) => s + Math.max(0, r.stockValueAtSale), 0));
    const slowMovingReport = this.buildSlowMovingReport(allInvoices, filteredProds);
    const equityDistribution = this.buildEquityDistribution(
      allInvoices,
      allExpenses,
      netOperatingProfit,
      params.fromDate,
      params.toDate
    );
    const periodComparison = this.buildPeriodComparison(
      allInvoices,
      allExpenses,
      params.activityFilter,
      params.fromDate,
      params.toDate
    );
    return {
      period: params.period,
      activityFilter: params.activityFilter,
      fromDate: params.fromDate || "",
      toDate: params.toDate || "",
      totals: {
        revenue,
        cost,
        profit,
        marginPercent,
        invoiceCount: completed.length,
        returnedCount
      },
      periodSeries,
      productProfitRows,
      inventoryReport: {
        counts,
        rows: invRows
      },
      profitLoss,
      periodComparison,
      slowMovingReport,
      equityDistribution,
      executiveSummary: {
        grossSalesBeforeReturns,
        returnsTotal,
        avgInvoiceValue,
        totalDiscountGiven,
        operatingExpensesTotal: totalAllExpenses,
        netIncomeAfterExpenses,
        netMarginPercent,
        expensesByCategory,
        byPaymentMethod,
        byActivity,
        byCashier,
        topCustomers,
        businessHealth: {
          customerReceivables: roundMoney(allCustomers.reduce((s, c) => s + Number(c.balanceDue || 0), 0)),
          supplierPayables: roundMoney(allSuppliers.reduce((s, sp) => s + Number(sp.balanceDue || 0), 0)),
          treasuriesTotal: roundMoney(allTreasuries.reduce((s, t) => s + Number(t.currentBalance || 0), 0)),
          inventoryCostValue,
          inventoryRetailValue,
          lowStockCount: counts.low,
          outOfStockCount: counts.out,
          overLimitCustomersCount: allCustomers.filter(
            (c) => Number(c.creditLimit || 0) > 0 && Number(c.balanceDue || 0) >= Number(c.creditLimit || 0) * 0.85
          ).length,
          suppliersWithDebtCount: allSuppliers.filter((sp) => Number(sp.balanceDue || 0) > 0).length
        }
      },
      peakTimeAnalytics: this.buildPeakTimeAnalytics(completed)
    };
  }
  buildPeakTimeAnalytics(completed) {
    const DAY_NAMES_AR = [
      "\u0627\u0644\u0623\u062D\u062F",
      "\u0627\u0644\u0625\u062B\u0646\u064A\u0646",
      "\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621",
      "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621",
      "\u0627\u0644\u062E\u0645\u064A\u0633",
      "\u0627\u0644\u062C\u0645\u0639\u0629",
      "\u0627\u0644\u0633\u0628\u062A"
    ];
    const hourBuckets = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      label: `${h.toString().padStart(2, "0")}:00`,
      invoiceCount: 0,
      revenue: 0
    }));
    const dayBuckets = DAY_NAMES_AR.map((dayNameAr, dayIndex) => ({
      dayIndex,
      dayNameAr,
      invoiceCount: 0,
      revenue: 0
    }));
    for (const inv of completed) {
      const dt = new Date(inv.createdAt);
      if (Number.isNaN(dt.getTime())) continue;
      const hr = dt.getHours();
      const day = dt.getDay();
      if (hourBuckets[hr]) {
        hourBuckets[hr].invoiceCount += 1;
        hourBuckets[hr].revenue = roundMoney(hourBuckets[hr].revenue + Number(inv.grandTotal || 0));
      }
      if (dayBuckets[day]) {
        dayBuckets[day].invoiceCount += 1;
        dayBuckets[day].revenue = roundMoney(dayBuckets[day].revenue + Number(inv.grandTotal || 0));
      }
    }
    const bestHour = [...hourBuckets].sort((a, b) => b.revenue - a.revenue || b.invoiceCount - a.invoiceCount)[0];
    const bestDay = [...dayBuckets].sort((a, b) => b.revenue - a.revenue || b.invoiceCount - a.invoiceCount)[0];
    return {
      byHour: hourBuckets,
      byDayOfWeek: dayBuckets,
      peakHourLabel: bestHour && bestHour.invoiceCount > 0 ? `${bestHour.label} (${bestHour.invoiceCount} \u0641\u0627\u062A\u0648\u0631\u0629)` : "\u2014",
      peakDayLabel: bestDay && bestDay.invoiceCount > 0 ? `${bestDay.dayNameAr} (${bestDay.invoiceCount} \u0641\u0627\u062A\u0648\u0631\u0629)` : "\u2014"
    };
  }
  buildSlowMovingReport(allInvoices, filteredProds) {
    const nowMs = Date.now();
    const ninetyDaysAgoIso = new Date(nowMs - 90 * 24 * 3600 * 1e3).toISOString();
    const lastSoldMap = /* @__PURE__ */ new Map();
    const sold90dQtyMap = /* @__PURE__ */ new Map();
    const sold90dRevMap = /* @__PURE__ */ new Map();
    for (const inv of allInvoices) {
      if (inv.status !== "completed" && inv.status !== "partial_returned") continue;
      for (const item of inv.items) {
        const netQty = Number(Math.max(0, item.quantity - Number(item.returnedQuantity || 0)).toFixed(3));
        if (netQty <= 1e-4) continue;
        const netRatio = item.quantity > 0 ? netQty / item.quantity : 0;
        const prevLast = lastSoldMap.get(item.productId);
        if (!prevLast || inv.createdAt > prevLast) {
          lastSoldMap.set(item.productId, inv.createdAt);
        }
        if (inv.createdAt >= ninetyDaysAgoIso) {
          sold90dQtyMap.set(item.productId, Number(((sold90dQtyMap.get(item.productId) || 0) + netQty).toFixed(3)));
          sold90dRevMap.set(item.productId, roundMoney((sold90dRevMap.get(item.productId) || 0) + item.lineTotal * netRatio));
        }
      }
    }
    const total90dRevenue = Array.from(sold90dRevMap.values()).reduce((s, v) => s + v, 0);
    const sortedForAbc = [...filteredProds].sort(
      (a, b) => (sold90dRevMap.get(b.id) || 0) - (sold90dRevMap.get(a.id) || 0)
    );
    const abcMap = /* @__PURE__ */ new Map();
    let cumShare = 0;
    for (const p of sortedForAbc) {
      const rev = sold90dRevMap.get(p.id) || 0;
      if (rev <= 0 || total90dRevenue <= 0) {
        abcMap.set(p.id, "C");
        continue;
      }
      cumShare += rev / total90dRevenue;
      if (cumShare <= 0.8) abcMap.set(p.id, "A");
      else if (cumShare <= 0.95) abcMap.set(p.id, "B");
      else abcMap.set(p.id, "C");
    }
    let deadStockCount = 0;
    let slowStockCount = 0;
    let tiedUpCapital = 0;
    const rows = filteredProds.map((p) => {
      const lastSoldAt = lastSoldMap.get(p.id) || null;
      const daysSinceLastSale = lastSoldAt ? Math.max(0, Math.floor((nowMs - new Date(lastSoldAt).getTime()) / (24 * 3600 * 1e3))) : null;
      const qtySoldLast90d = sold90dQtyMap.get(p.id) || 0;
      const revenueLast90d = sold90dRevMap.get(p.id) || 0;
      const stockCostValue = roundMoney(Math.max(0, p.stockQty) * p.currentCostPrice);
      const stockRetailValue = roundMoney(Math.max(0, p.stockQty) * p.currentSalePrice);
      const turnoverRate = p.stockQty > 0 ? Number((qtySoldLast90d / Math.max(1, p.stockQty)).toFixed(2)) : qtySoldLast90d > 0 ? 99 : 0;
      let healthTag = "normal";
      if (p.stockQty > 0 && (daysSinceLastSale === null || daysSinceLastSale >= 45 || qtySoldLast90d === 0)) {
        healthTag = "dead";
        deadStockCount += 1;
        tiedUpCapital = roundMoney(tiedUpCapital + stockCostValue);
      } else if (p.stockQty > 0 && (daysSinceLastSale !== null && daysSinceLastSale >= 21 || turnoverRate < 0.3)) {
        healthTag = "slow";
        slowStockCount += 1;
        tiedUpCapital = roundMoney(tiedUpCapital + stockCostValue);
      } else if (turnoverRate >= 1.2 || abcMap.get(p.id) === "A") {
        healthTag = "fast";
      }
      return {
        productId: p.id,
        productName: p.name,
        category: p.category,
        activityId: p.activityId,
        unit: p.unit,
        stockQty: p.stockQty,
        stockCostValue,
        stockRetailValue,
        qtySoldLast90d,
        revenueLast90d,
        lastSoldAt,
        daysSinceLastSale,
        turnoverRate,
        abcClass: abcMap.get(p.id) || "C",
        healthTag
      };
    }).sort((a, b) => {
      const rank = { dead: 0, slow: 1, normal: 2, fast: 3 };
      if (rank[a.healthTag] !== rank[b.healthTag]) return rank[a.healthTag] - rank[b.healthTag];
      return b.stockCostValue - a.stockCostValue;
    });
    return {
      deadStockCount,
      slowStockCount,
      tiedUpCapital,
      rows
    };
  }
  buildEquityDistribution(allInvoices, allExpenses, netOperatingProfitInPeriod, fromDate, toDate) {
    const partners = this.sources.getEquityPartners();
    const drawings = this.sources.getEquityDrawings();
    const periodDrawingsList = drawings.filter((d) => {
      const day = d.createdAt.slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });
    const allTimeGrossProfit = allInvoices.filter((i) => i.status === "completed" || i.status === "partial_returned").reduce((s, i) => s + Number(i.totalProfit || 0), 0);
    const allTimeOpEx = allExpenses.filter((e) => e.category !== "owner_draw").reduce((s, e) => s + Number(e.amount || 0), 0);
    const allTimeFees = this.sources.getTransactions().filter((t) => t.status !== "refunded").reduce((s, t) => s + Number(t.feeAmount || 0), 0);
    const allTimeNetProfit = roundMoney(allTimeGrossProfit - allTimeOpEx - allTimeFees);
    const activePartners = partners.filter((p) => p.active);
    const totalSharePercentConfigured = roundMoney(
      activePartners.reduce((s, p) => s + p.profitSharePercent, 0)
    );
    const periodTargetPool = roundMoney(netOperatingProfitInPeriod * totalSharePercentConfigured / 100);
    const allTimeTargetPool = roundMoney(allTimeNetProfit * totalSharePercentConfigured / 100);
    let allocatedPeriod = 0;
    let allocatedAllTime = 0;
    const lastActiveIdx = partners.reduce(
      (last, p, idx) => p.active && p.profitSharePercent > 0 ? idx : last,
      -1
    );
    const rows = partners.map((partner, idx) => {
      let periodProfitShare = 0;
      let allTimeProfitShareEstimate = 0;
      if (partner.active && partner.profitSharePercent > 0) {
        if (idx === lastActiveIdx) {
          periodProfitShare = roundMoney(periodTargetPool - allocatedPeriod);
          allTimeProfitShareEstimate = roundMoney(allTimeTargetPool - allocatedAllTime);
        } else {
          periodProfitShare = roundMoney(netOperatingProfitInPeriod * partner.profitSharePercent / 100);
          allTimeProfitShareEstimate = roundMoney(allTimeNetProfit * partner.profitSharePercent / 100);
          allocatedPeriod = roundMoney(allocatedPeriod + periodProfitShare);
          allocatedAllTime = roundMoney(allocatedAllTime + allTimeProfitShareEstimate);
        }
      }
      const periodDrawings = roundMoney(
        periodDrawingsList.filter((d) => d.partnerId === partner.id && d.type !== "capital_add").reduce((s, d) => s + Number(d.amount || 0), 0)
      );
      const allTimeDrawings = roundMoney(
        drawings.filter((d) => d.partnerId === partner.id && d.type !== "capital_add").reduce((s, d) => s + Number(d.amount || 0), 0)
      );
      const netPayableBalance = roundMoney(allTimeProfitShareEstimate - allTimeDrawings);
      return {
        partner,
        periodProfitShare,
        periodDrawings,
        allTimeProfitShareEstimate,
        allTimeDrawings,
        netPayableBalance
      };
    });
    return {
      totalSharePercentConfigured,
      netDistributableProfit: netOperatingProfitInPeriod,
      rows,
      drawingsInPeriod: periodDrawingsList
    };
  }
  runCustomReportQuery(config) {
    var _a;
    const from = config.dateFrom ? `${config.dateFrom}T00:00:00.000Z` : "";
    const to = config.dateTo ? `${config.dateTo}T23:59:59.999Z` : "";
    const actFilter = config.activityFilter && config.activityFilter !== "all" ? config.activityFilter : null;
    const catalog = {
      sales_invoices: {
        title: "\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631 \u0648\u0627\u0644\u0645\u0628\u064A\u0639\u0627\u062A \u0627\u0644\u0645\u062E\u0635\u0635",
        cols: [
          { key: "invoiceNumber", label: "\u0631\u0642\u0645 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629", get: (r) => String(r.invoiceNumber) },
          { key: "createdAt", label: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E", get: (r) => String(r.createdAt).slice(0, 16).replace("T", " ") },
          { key: "customerName", label: "\u0627\u0644\u0639\u0645\u064A\u0644", get: (r) => String(r.customerName) },
          { key: "cashierName", label: "\u0627\u0644\u0643\u0627\u0634\u064A\u0631", get: (r) => String(r.cashierName) },
          { key: "paymentMethod", label: "\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639", get: (r) => PAYMENT_AR[r.paymentMethod] || String(r.paymentMethod) },
          { key: "subtotal", label: "\u0642\u0628\u0644 \u0627\u0644\u062E\u0635\u0645", numeric: true, get: (r) => Number(r.subtotal || 0) },
          { key: "discountTotal", label: "\u0627\u0644\u062E\u0635\u0645", numeric: true, get: (r) => Number(r.discountTotal || 0) },
          { key: "grandTotal", label: "\u0627\u0644\u0635\u0627\u0641\u064A", numeric: true, get: (r) => Number(r.grandTotal || 0) },
          { key: "totalCostAtSale", label: "\u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u064A\u0629", numeric: true, get: (r) => Number(r.totalCostAtSale || 0) },
          { key: "totalProfit", label: "\u0627\u0644\u0631\u0628\u062D", numeric: true, get: (r) => Number(r.totalProfit || 0) },
          {
            key: "status",
            label: "\u0627\u0644\u062D\u0627\u0644\u0629",
            get: (r) => r.status === "returned" ? "\u0645\u0631\u062A\u062C\u0639" : r.status === "partial_returned" ? "\u0645\u0631\u062A\u062C\u0639 \u062C\u0632\u0626\u064A" : "\u0645\u0643\u062A\u0645\u0644\u0629"
          }
        ],
        fetch: () => this.sources.getInvoices().filter((i) => (!actFilter || i.activityId === actFilter) && (!from || i.createdAt >= from) && (!to || i.createdAt <= to)).map((i) => ({ ...i }))
      },
      product_profits: {
        title: "\u062A\u0642\u0631\u064A\u0631 \u0623\u0631\u0628\u0627\u062D \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u0645\u062E\u0635\u0635",
        cols: [
          { key: "productName", label: "\u0627\u0644\u0635\u0646\u0641", get: (r) => String(r.productName) },
          { key: "activityId", label: "\u0627\u0644\u0646\u0634\u0627\u0637", get: (r) => String(r.activityId) },
          { key: "qtySold", label: "\u0627\u0644\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u0628\u0627\u0639\u0629", numeric: true, get: (r) => Number(r.qtySold || 0) },
          { key: "revenue", label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0645\u0628\u064A\u0639\u0627\u062A", numeric: true, get: (r) => Number(r.revenue || 0) },
          { key: "historicalCost", label: "\u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u064A\u0629", numeric: true, get: (r) => Number(r.historicalCost || 0) },
          { key: "historicalProfit", label: "\u0635\u0627\u0641\u064A \u0627\u0644\u0631\u0628\u062D", numeric: true, get: (r) => Number(r.historicalProfit || 0) },
          { key: "marginPercent", label: "\u0627\u0644\u0647\u0627\u0645\u0634 %", numeric: true, get: (r) => Number(r.marginPercent || 0) }
        ],
        fetch: () => this.buildReportsPayload({
          period: "daily",
          activityFilter: actFilter || "all",
          fromDate: config.dateFrom,
          toDate: config.dateTo
        }).productProfitRows.map((p) => ({ ...p }))
      },
      inventory_stock: {
        title: "\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0648\u0627\u0644\u062A\u0633\u0639\u064A\u0631 \u0627\u0644\u0645\u062E\u0635\u0635",
        cols: [
          { key: "name", label: "\u0627\u0633\u0645 \u0627\u0644\u0635\u0646\u0641", get: (r) => String(r.name) },
          { key: "barcode", label: "\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F", get: (r) => String(r.barcode) },
          { key: "category", label: "\u0627\u0644\u062A\u0635\u0646\u064A\u0641", get: (r) => String(r.category) },
          { key: "unit", label: "\u0627\u0644\u0648\u062D\u062F\u0629", get: (r) => String(r.unit) },
          { key: "stockQty", label: "\u0627\u0644\u0643\u0645\u064A\u0629", numeric: true, get: (r) => Number(r.stockQty || 0) },
          { key: "currentCostPrice", label: "\u0627\u0644\u062A\u0643\u0644\u0641\u0629", numeric: true, get: (r) => Number(r.currentCostPrice || 0) },
          { key: "currentSalePrice", label: "\u0633\u0639\u0631 \u0627\u0644\u0642\u0637\u0627\u0639\u064A", numeric: true, get: (r) => Number(r.currentSalePrice || 0) },
          { key: "halfWholesalePrice", label: "\u0633\u0639\u0631 \u0646\u0635\u0641 \u062C\u0645\u0644\u0629", numeric: true, get: (r) => Number(r.halfWholesalePrice || 0) },
          { key: "wholesalePrice", label: "\u0633\u0639\u0631 \u0627\u0644\u062C\u0645\u0644\u0629", numeric: true, get: (r) => Number(r.wholesalePrice || 0) },
          { key: "stockValueCost", label: "\u0642\u064A\u0645\u0629 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0628\u0627\u0644\u062A\u0643\u0644\u0641\u0629", numeric: true, get: (r) => Number(r.stockValueCost || 0) }
        ],
        fetch: () => this.sources.getAllProducts().filter((p) => !actFilter || p.activityId === actFilter).map((p) => ({ ...p, stockValueCost: roundMoney(Math.max(0, p.stockQty) * p.currentCostPrice) }))
      },
      expenses: {
        title: "\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A\u0629 \u0627\u0644\u0645\u062E\u0635\u0635",
        cols: [
          { key: "createdAt", label: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E", get: (r) => String(r.createdAt).slice(0, 16).replace("T", " ") },
          { key: "title", label: "\u0627\u0644\u0628\u0646\u062F / \u0627\u0644\u0628\u064A\u0627\u0646", get: (r) => String(r.title) },
          { key: "category", label: "\u0627\u0644\u062A\u0635\u0646\u064A\u0641", get: (r) => EXPENSE_CAT_AR[r.category] || String(r.category) },
          { key: "treasuryName", label: "\u0627\u0644\u062E\u0632\u064A\u0646\u0629", get: (r) => String(r.treasuryName || "\u2014") },
          { key: "actorName", label: "\u0627\u0644\u0645\u0633\u0624\u0648\u0644", get: (r) => String(r.actorName) },
          { key: "amount", label: "\u0627\u0644\u0645\u0628\u0644\u063A (\u062C.\u0645)", numeric: true, get: (r) => Number(r.amount || 0) }
        ],
        fetch: () => this.sources.getExpenses().filter((e) => (!from || e.createdAt >= from) && (!to || e.createdAt <= to)).map((e) => ({ ...e }))
      },
      customers_ar: {
        title: "\u062A\u0642\u0631\u064A\u0631 \u062D\u0633\u0627\u0628\u0627\u062A \u0627\u0644\u0639\u0645\u0644\u0627\u0621 \u0648\u0627\u0644\u0630\u0645\u0645",
        cols: [
          { key: "name", label: "\u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644", get: (r) => String(r.name) },
          { key: "phone", label: "\u0627\u0644\u0647\u0627\u062A\u0641", get: (r) => String(r.phone) },
          { key: "balanceDue", label: "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0645\u0633\u062A\u062D\u0642", numeric: true, get: (r) => Number(r.balanceDue || 0) },
          { key: "totalPurchases", label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0645\u0633\u062D\u0648\u0628\u0627\u062A", numeric: true, get: (r) => Number(r.totalPurchases || 0) },
          { key: "creditLimit", label: "\u0627\u0644\u062D\u062F \u0627\u0644\u0627\u0626\u062A\u0645\u0627\u0646\u064A", numeric: true, get: (r) => Number(r.creditLimit || 0) }
        ],
        fetch: () => this.sources.getCustomers().map((c) => ({ ...c }))
      },
      suppliers_ap: {
        title: "\u062A\u0642\u0631\u064A\u0631 \u062D\u0633\u0627\u0628\u0627\u062A \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646 \u0648\u0627\u0644\u0645\u0633\u062A\u062D\u0642\u0627\u062A",
        cols: [
          { key: "name", label: "\u0627\u0644\u0645\u0648\u0631\u062F", get: (r) => String(r.name) },
          { key: "phone", label: "\u0627\u0644\u0647\u0627\u062A\u0641", get: (r) => String(r.phone) },
          { key: "category", label: "\u0627\u0644\u062A\u062E\u0635\u0635", get: (r) => String(r.category) },
          { key: "balanceDue", label: "\u0627\u0644\u0645\u0633\u062A\u062D\u0642 \u0644\u0644\u0645\u0648\u0631\u062F", numeric: true, get: (r) => Number(r.balanceDue || 0) }
        ],
        fetch: () => this.sources.getSuppliers().map((s) => ({ ...s }))
      },
      purchases: {
        title: "\u062A\u0642\u0631\u064A\u0631 \u0641\u0648\u0627\u062A\u064A\u0631 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A \u0648\u0627\u0644\u062A\u0648\u0631\u064A\u062F",
        cols: [
          { key: "purchaseNumber", label: "\u0631\u0642\u0645 \u0627\u0644\u062A\u0648\u0631\u064A\u062F", get: (r) => String(r.purchaseNumber) },
          { key: "createdAt", label: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E", get: (r) => String(r.createdAt).slice(0, 16).replace("T", " ") },
          { key: "supplierName", label: "\u0627\u0644\u0645\u0648\u0631\u062F", get: (r) => String(r.supplierName) },
          { key: "grandTotal", label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629", numeric: true, get: (r) => Number(r.grandTotal || 0) },
          { key: "paidAmount", label: "\u0627\u0644\u0645\u062F\u0641\u0648\u0639", numeric: true, get: (r) => Number(r.paidAmount || 0) },
          { key: "remainingDebt", label: "\u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0622\u062C\u0644", numeric: true, get: (r) => Number(r.remainingDebt || 0) }
        ],
        fetch: () => this.sources.getPurchases().filter((p) => (!actFilter || p.activityId === actFilter) && (!from || p.createdAt >= from) && (!to || p.createdAt <= to)).map((p) => ({ ...p }))
      },
      equity_partners: {
        title: "\u062A\u0642\u0631\u064A\u0631 \u062D\u0635\u0635 \u0627\u0644\u0634\u0631\u0643\u0627\u0621 \u0648\u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u0623\u0631\u0628\u0627\u062D",
        cols: [
          { key: "name", label: "\u0627\u0633\u0645 \u0627\u0644\u0634\u0631\u064A\u0643", get: (r) => String(r.name) },
          { key: "roleTitle", label: "\u0627\u0644\u0635\u0641\u0629", get: (r) => String(r.roleTitle) },
          { key: "capitalContribution", label: "\u0631\u0623\u0633 \u0627\u0644\u0645\u0627\u0644 \u0627\u0644\u0645\u0633\u0627\u0647\u0645", numeric: true, get: (r) => Number(r.capitalContribution || 0) },
          { key: "profitSharePercent", label: "\u0646\u0633\u0628\u0629 \u0627\u0644\u0631\u0628\u062D %", numeric: true, get: (r) => Number(r.profitSharePercent || 0) },
          { key: "periodProfitShare", label: "\u062D\u0635\u0629 \u0623\u0631\u0628\u0627\u062D \u0627\u0644\u0641\u062A\u0631\u0629", numeric: true, get: (r) => Number(r.periodProfitShare || 0) },
          { key: "allTimeDrawings", label: "\u0627\u0644\u0645\u0633\u062D\u0648\u0628\u0627\u062A", numeric: true, get: (r) => Number(r.allTimeDrawings || 0) },
          { key: "netPayableBalance", label: "\u0635\u0627\u0641\u064A \u0627\u0644\u0645\u0633\u062A\u062D\u0642 \u0644\u0644\u0634\u0631\u064A\u0643", numeric: true, get: (r) => Number(r.netPayableBalance || 0) }
        ],
        fetch: () => {
          var _a2;
          const payload = this.buildReportsPayload({
            period: "daily",
            activityFilter: actFilter || "all",
            fromDate: config.dateFrom,
            toDate: config.dateTo
          });
          return (((_a2 = payload.equityDistribution) == null ? void 0 : _a2.rows) || []).map((row) => ({
            ...row.partner,
            periodProfitShare: row.periodProfitShare,
            allTimeDrawings: row.allTimeDrawings,
            netPayableBalance: row.netPayableBalance
          }));
        }
      }
    };
    const spec = catalog[config.source] || catalog.sales_invoices;
    const selectedCols = config.columns.length > 0 ? spec.cols.filter((c) => config.columns.includes(c.key)) : spec.cols.slice(0, 6);
    const finalCols = selectedCols.length > 0 ? selectedCols : spec.cols.slice(0, 5);
    let records = spec.fetch();
    if (config.filters && config.filters.length > 0) {
      records = records.filter(
        (rec) => config.filters.every((rule) => {
          if (!rule.value.trim()) return true;
          const raw = rec[rule.field];
          const strVal = String(raw != null ? raw : "").toLowerCase();
          const target = rule.value.trim().toLowerCase();
          const numVal = Number(raw);
          const numTarget = Number(rule.value);
          switch (rule.operator) {
            case "contains":
              return strVal.includes(target);
            case "eq":
              return strVal === target || Number.isFinite(numVal) && Number.isFinite(numTarget) && numVal === numTarget;
            case "gt":
              return Number.isFinite(numVal) && Number.isFinite(numTarget) && numVal > numTarget;
            case "gte":
              return Number.isFinite(numVal) && Number.isFinite(numTarget) && numVal >= numTarget;
            case "lt":
              return Number.isFinite(numVal) && Number.isFinite(numTarget) && numVal < numTarget;
            case "lte":
              return Number.isFinite(numVal) && Number.isFinite(numTarget) && numVal <= numTarget;
            default:
              return true;
          }
        })
      );
    }
    const sortKey = config.sortBy || ((_a = finalCols[0]) == null ? void 0 : _a.key);
    if (sortKey) {
      const dir = config.sortDir === "asc" ? 1 : -1;
      records.sort((a, b) => {
        const av = a[sortKey];
        const bv = b[sortKey];
        if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
        return String(av != null ? av : "").localeCompare(String(bv != null ? bv : ""), "ar") * dir;
      });
    }
    const headers = finalCols.map((c) => c.label);
    const rows = records.map((rec) => finalCols.map((c) => c.get(rec)));
    const totalsRow = finalCols.map((c, idx) => {
      if (idx === 0) return `\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A (${records.length})`;
      if (!c.numeric || c.key === "marginPercent" || c.key === "profitSharePercent") return "";
      return roundMoney(records.reduce((s, rec) => s + Number(rec[c.key] || 0), 0));
    });
    return {
      title: config.name.trim() || spec.title,
      subtitle: `${records.length} \u0633\u062C\u0644 \xB7 ${config.dateFrom || "\u0643\u0644 \u0627\u0644\u0641\u062A\u0631\u0627\u062A"} \u2190 ${config.dateTo || "\u0627\u0644\u0622\u0646"}`,
      headers,
      rows,
      totalsRow
    };
  }
  buildPeriodComparison(allInvoices, allExpenses, activityFilter, fromDate, toDate) {
    const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const curEnd = toDate || todayStr;
    const curStart = fromDate || new Date((/* @__PURE__ */ new Date(`${curEnd}T00:00:00.000Z`)).getTime() - 29 * 86400 * 1e3).toISOString().slice(0, 10);
    const startMs = (/* @__PURE__ */ new Date(`${curStart}T00:00:00.000Z`)).getTime();
    const endMs = (/* @__PURE__ */ new Date(`${curEnd}T00:00:00.000Z`)).getTime();
    const spanDays = Math.max(1, Math.round((endMs - startMs) / 864e5) + 1);
    const prevEndMs = startMs - 864e5;
    const prevStartMs = prevEndMs - (spanDays - 1) * 864e5;
    const prevFrom = new Date(prevStartMs).toISOString().slice(0, 10);
    const prevTo = new Date(prevEndMs).toISOString().slice(0, 10);
    const filterInvs = (f, t) => allInvoices.filter((inv) => {
      if (inv.status !== "completed" && inv.status !== "partial_returned") return false;
      if (activityFilter !== "all" && inv.activityId !== activityFilter) return false;
      const day = inv.createdAt.slice(0, 10);
      return day >= f && day <= t;
    });
    const filterExps = (f, t) => allExpenses.filter((e) => {
      if (e.category === "owner_draw") return false;
      const day = e.createdAt.slice(0, 10);
      return day >= f && day <= t;
    });
    const curInvs = filterInvs(curStart, curEnd);
    const prevInvs = filterInvs(prevFrom, prevTo);
    const curExps = filterExps(curStart, curEnd);
    const prevExps = filterExps(prevFrom, prevTo);
    const curRev = roundMoney(curInvs.reduce((s, i) => s + Number(i.grandTotal || 0), 0));
    const curProf = roundMoney(curInvs.reduce((s, i) => s + Number(i.totalProfit || 0), 0));
    const curExp = roundMoney(curExps.reduce((s, e) => s + Number(e.amount || 0), 0));
    const curCnt = curInvs.length;
    const prevRev = roundMoney(prevInvs.reduce((s, i) => s + Number(i.grandTotal || 0), 0));
    const prevProf = roundMoney(prevInvs.reduce((s, i) => s + Number(i.totalProfit || 0), 0));
    const prevExp = roundMoney(prevExps.reduce((s, e) => s + Number(e.amount || 0), 0));
    const prevCnt = prevInvs.length;
    const pct = (cur, prev) => {
      if (Math.abs(prev) < 0.01) {
        return Math.abs(cur) < 0.01 ? null : 100;
      }
      return Number(((cur - prev) / Math.abs(prev) * 100).toFixed(1));
    };
    return {
      previousRevenue: prevRev,
      revenueDeltaPercent: pct(curRev, prevRev),
      previousProfit: prevProf,
      profitDeltaPercent: pct(curProf, prevProf),
      previousExpenses: prevExp,
      expensesDeltaPercent: pct(curExp, prevExp),
      previousInvoiceCount: prevCnt,
      invoiceCountDeltaPercent: pct(curCnt, prevCnt)
    };
  }
};

// src/server/db/returnsService.ts
var import_node_crypto7 = __toESM(require("crypto"), 1);
function executePartialReturnOrExchange(deps, input) {
  if (!input.items || input.items.length === 0) {
    throw new Error("\u064A\u062C\u0628 \u062A\u062D\u062F\u064A\u062F \u0635\u0646\u0641 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0644\u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0645\u0631\u062A\u062C\u0639 \u0627\u0644\u062C\u0632\u0626\u064A.");
  }
  const existing = deps.getInvoiceById(input.invoiceId);
  if (!existing) throw new Error("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.");
  if (existing.status === "returned") throw new Error("\u0647\u0630\u0647 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0631\u062A\u062C\u0639\u0629 \u0628\u0627\u0644\u0643\u0627\u0645\u0644 \u0628\u0627\u0644\u0641\u0639\u0644.");
  const safeActor = (input.actorName || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644").trim();
  const safeTerminal = (input.terminalName || "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631").trim();
  const safeReason = (input.reason || "\u0645\u0631\u062A\u062C\u0639 \u062C\u0632\u0626\u064A / \u0627\u0633\u062A\u0628\u062F\u0627\u0644").trim();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const originalInvoiceTotal = roundMoney(existing.grandTotal + Number(existing.returnedTotal || 0));
  const fullItemsLineSum = roundMoney(existing.items.reduce((s, it) => s + Number(it.lineTotal || 0), 0));
  const netRatio = fullItemsLineSum > 0 ? originalInvoiceTotal / fullItemsLineSum : 1;
  const reqQtyByItemId = /* @__PURE__ */ new Map();
  for (const r of input.items) {
    const q = Number(r.quantity);
    if (!Number.isFinite(q) || q <= 0) throw new Error("\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u0631\u062A\u062C\u0639 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631.");
    reqQtyByItemId.set(r.invoiceItemId, Number(((reqQtyByItemId.get(r.invoiceItemId) || 0) + q).toFixed(3)));
  }
  let isReturningAllRemaining = true;
  const linePlans = [];
  for (const item of existing.items) {
    const alreadyReturned = Number(item.returnedQuantity || 0);
    const remainingQty = Number(Math.max(0, item.quantity - alreadyReturned).toFixed(3));
    const reqQty = reqQtyByItemId.get(item.id) || 0;
    if (reqQty > remainingQty + 1e-4) {
      throw new Error(`\u0627\u0644\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u0625\u0631\u062C\u0627\u0639\u0647\u0627 \u0645\u0646 "${item.productName}" (${reqQty}) \u062A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0628\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 (${remainingQty}).`);
    }
    if (remainingQty - reqQty > 1e-4) {
      isReturningAllRemaining = false;
    }
    if (reqQty > 0) {
      const unitNetPrice = item.quantity > 0 ? item.lineTotal / item.quantity * netRatio : 0;
      const refundAmount = roundMoney(unitNetPrice * reqQty);
      const costRecovered = roundMoney(item.unitCostAtSale * reqQty);
      linePlans.push({ item, returnQty: reqQty, refundAmount, costRecovered });
    }
  }
  for (const reqId of reqQtyByItemId.keys()) {
    if (!existing.items.some((it) => it.id === reqId)) {
      throw new Error("\u0623\u062D\u062F \u0628\u0646\u0648\u062F \u0627\u0644\u0645\u0631\u062A\u062C\u0639 \u0644\u0627 \u064A\u0646\u062A\u0645\u064A \u0644\u0647\u0630\u0647 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629.");
    }
  }
  if (linePlans.length === 0) {
    throw new Error("\u0644\u0645 \u064A\u062A\u0645 \u062A\u062D\u062F\u064A\u062F \u0643\u0645\u064A\u0627\u062A \u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0625\u0631\u062C\u0627\u0639.");
  }
  let returnTotal = roundMoney(linePlans.reduce((s, p) => s + p.refundAmount, 0));
  let costRecoveredTotal = roundMoney(linePlans.reduce((s, p) => s + p.costRecovered, 0));
  if (isReturningAllRemaining) {
    returnTotal = roundMoney(existing.grandTotal);
    costRecoveredTotal = roundMoney(existing.totalCostAtSale);
    if (linePlans.length > 0) {
      const sumExceptLast = roundMoney(linePlans.slice(0, -1).reduce((s, p) => s + p.refundAmount, 0));
      linePlans[linePlans.length - 1].refundAmount = roundMoney(Math.max(0, returnTotal - sumExceptLast));
    }
  } else {
    returnTotal = Math.min(roundMoney(existing.grandTotal), returnTotal);
    costRecoveredTotal = Math.min(roundMoney(existing.totalCostAtSale), costRecoveredTotal);
  }
  const allTreasuries = deps.getTreasuries();
  const resolveRefundTreasury = (strategy) => {
    if (strategy === "reduce_credit" || strategy === "store_credit") return null;
    if (input.treasuryId) {
      const explicit = allTreasuries.find((t) => t.id === input.treasuryId);
      if (explicit) return explicit;
    }
    const typeMap = {
      cash: "cash_drawer",
      instapay: "instapay",
      wallet: "wallet"
    };
    const tType = typeMap[strategy];
    return allTreasuries.find((t) => t.active && t.type === tType && t.isDefault) || allTreasuries.find((t) => t.active && t.type === tType) || null;
  };
  let cashRefunded = 0;
  let creditDebtReduced = 0;
  let storeCreditAdded = 0;
  let refundTreasury = null;
  if (input.refundStrategy === "reduce_credit") {
    if (!existing.customerId) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062E\u0635\u0645 \u0627\u0644\u0645\u062F\u064A\u0648\u0646\u064A\u0629 \u0644\u0623\u0646 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644.");
    }
    const cRow = deps.db.prepare("SELECT balance_due FROM customers WHERE id = ?").get(existing.customerId);
    const curDebt = Number((cRow == null ? void 0 : cRow.balance_due) || 0);
    creditDebtReduced = roundMoney(Math.min(curDebt, returnTotal));
    storeCreditAdded = roundMoney(Math.max(0, returnTotal - creditDebtReduced));
  } else if (input.refundStrategy === "store_credit") {
    if (!existing.customerId) {
      throw new Error("\u064A\u062C\u0628 \u0631\u0628\u0637 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644 \u0644\u0625\u0636\u0627\u0641\u0629 \u0631\u0635\u064A\u062F \u062F\u0627\u0626\u0646 (Store Credit).");
    }
    storeCreditAdded = returnTotal;
  } else {
    refundTreasury = resolveRefundTreasury(input.refundStrategy);
    if ((refundTreasury == null ? void 0 : refundTreasury.type) === "cash_drawer" || input.refundStrategy === "cash") {
      cashRefunded = returnTotal;
    }
  }
  const updatedProducts = [];
  const movements = [];
  const returnId = `ret-${import_node_crypto7.default.randomBytes(4).toString("hex")}`;
  const createdReturnItems = [];
  const tx = deps.db.transaction(() => {
    for (const plan of linePlans) {
      const prod = deps.getProductById(plan.item.productId);
      if (prod) {
        const nextStock = Number((prod.stockQty + plan.returnQty).toFixed(3));
        deps.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(nextStock, now, prod.id);
        deps.batchRepo.restoreBatchQty(prod.id, plan.returnQty);
        const moveId = `mv-${import_node_crypto7.default.randomBytes(4).toString("hex")}`;
        deps.db.prepare(
          `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          moveId,
          prod.id,
          prod.name,
          plan.returnQty,
          nextStock,
          `\u0645\u0631\u062A\u062C\u0639 \u062C\u0632\u0626\u064A ${existing.invoiceNumber} (${safeReason})`,
          safeTerminal,
          safeActor,
          now
        );
        updatedProducts.push({ ...prod, stockQty: nextStock, updatedAt: now });
        const mv = deps.getMovementById(moveId);
        if (mv) movements.push(mv);
      }
      const nextItemReturned = Number(((plan.item.returnedQuantity || 0) + plan.returnQty).toFixed(3));
      deps.db.prepare("UPDATE invoice_items SET returned_quantity = ? WHERE id = ?").run(nextItemReturned, plan.item.id);
    }
    const nextReturnedTotal = roundMoney(Number(existing.returnedTotal || 0) + returnTotal);
    const nextGrandTotal = isReturningAllRemaining ? 0 : roundMoney(Math.max(0, existing.grandTotal - returnTotal));
    const nextTotalCost = isReturningAllRemaining ? 0 : roundMoney(Math.max(0, existing.totalCostAtSale - costRecoveredTotal));
    const nextTotalProfit = roundMoney(nextGrandTotal - nextTotalCost);
    const nextStatus = isReturningAllRemaining ? "returned" : "partial_returned";
    deps.db.prepare(
      `UPDATE invoices
         SET status = ?, returned_total = ?, grand_total = ?, total_cost_at_sale = ?, total_profit = ?
         WHERE id = ?`
    ).run(nextStatus, nextReturnedTotal, nextGrandTotal, nextTotalCost, nextTotalProfit, existing.id);
    if (isReturningAllRemaining) {
      deps.db.prepare("UPDATE payment_transactions SET status = 'refunded' WHERE invoice_id = ?").run(existing.id);
    }
    if (existing.customerId) {
      const custRow = deps.db.prepare("SELECT total_purchases, balance_due, store_credit_balance, loyalty_points FROM customers WHERE id = ?").get(existing.customerId);
      if (custRow) {
        const nextTotalPurchases = roundMoney(Math.max(0, Number(custRow.total_purchases) - returnTotal));
        const nextBalanceDue = roundMoney(Math.max(0, Number(custRow.balance_due) - creditDebtReduced));
        const nextStoreCredit = roundMoney(Number(custRow.store_credit_balance || 0) + storeCreditAdded);
        const origPoints = Number(existing.loyaltyPointsEarned || 0);
        const ratio = originalInvoiceTotal > 0 ? returnTotal / originalInvoiceTotal : 0;
        const pointsDeduct = roundMoney(origPoints * ratio);
        const nextPoints = roundMoney(Math.max(0, Number(custRow.loyalty_points || 0) - pointsDeduct));
        deps.db.prepare(
          `UPDATE customers
             SET total_purchases = ?, balance_due = ?, store_credit_balance = ?, loyalty_points = ?
             WHERE id = ?`
        ).run(nextTotalPurchases, nextBalanceDue, nextStoreCredit, nextPoints, existing.customerId);
      }
    }
    const treasuryRefundAmt = roundMoney(returnTotal - creditDebtReduced - storeCreditAdded);
    if (treasuryRefundAmt > 0 && refundTreasury) {
      deps.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance - ?, 2), updated_at = ? WHERE id = ?").run(treasuryRefundAmt, now, refundTreasury.id);
      const method = input.refundStrategy === "instapay" ? "instapay" : input.refundStrategy === "wallet" ? "vodafone_cash" : "cash";
      deps.db.prepare(
        `INSERT INTO payment_transactions (id, invoice_id, invoice_number, partner_id, treasury_id, treasury_name, method, provider, amount, fee_amount, net_amount, reference_code, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'refunded', ?)`
      ).run(
        `tx-ret-${import_node_crypto7.default.randomBytes(4).toString("hex")}`,
        existing.id,
        existing.invoiceNumber,
        existing.customerId || null,
        refundTreasury.id,
        refundTreasury.name,
        method,
        `\u0631\u062F \u0646\u0642\u062F\u064A \u0645\u0631\u062A\u062C\u0639 - ${refundTreasury.name}`,
        treasuryRefundAmt,
        treasuryRefundAmt,
        safeReason,
        now
      );
    }
    deps.db.prepare(
      `INSERT INTO invoice_returns (
          id, invoice_id, created_at, actor_name, reason, return_total, cash_refunded,
          credit_debt_reduced, store_credit_added, treasury_id, treasury_name,
          exchange_invoice_id, exchange_invoice_number
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`
    ).run(
      returnId,
      existing.id,
      now,
      safeActor,
      safeReason,
      returnTotal,
      cashRefunded,
      creditDebtReduced,
      storeCreditAdded,
      (refundTreasury == null ? void 0 : refundTreasury.id) || null,
      (refundTreasury == null ? void 0 : refundTreasury.name) || (storeCreditAdded > 0 ? "\u0631\u0635\u064A\u062F \u062F\u0627\u0626\u0646 \u0644\u0644\u0639\u0645\u064A\u0644" : creditDebtReduced > 0 ? "\u062E\u0635\u0645 \u0645\u0646 \u0627\u0644\u0622\u062C\u0644" : "")
    );
    const insRetItem = deps.db.prepare(
      `INSERT INTO invoice_return_items (id, return_id, invoice_item_id, product_id, product_name, quantity, refund_amount, cost_recovered)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const plan of linePlans) {
      const retItemId = `rti-${import_node_crypto7.default.randomBytes(4).toString("hex")}`;
      insRetItem.run(
        retItemId,
        returnId,
        plan.item.id,
        plan.item.productId,
        plan.item.productName,
        plan.returnQty,
        plan.refundAmount,
        plan.costRecovered
      );
      createdReturnItems.push({
        id: retItemId,
        returnId,
        invoiceItemId: plan.item.id,
        productId: plan.item.productId,
        productName: plan.item.productName,
        quantity: plan.returnQty,
        refundAmount: plan.refundAmount,
        costRecovered: plan.costRecovered
      });
    }
    deps.recomputeChain();
  });
  tx();
  let exchangeInvoice = null;
  let netExchangeDifference = roundMoney(-returnTotal);
  if (input.exchangeItems && input.exchangeItems.length > 0) {
    const exMethod = input.exchangeDifferenceMethod || "cash";
    const exResult = deps.createSaleInvoice({
      items: input.exchangeItems,
      customerId: existing.customerId,
      paymentMethod: exMethod,
      treasuryId: input.exchangeDifferenceTreasuryId || input.treasuryId || null,
      cashierName: safeActor,
      terminalName: safeTerminal,
      notes: `\u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0633\u062A\u0628\u062F\u0627\u0644 \u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0645\u0631\u062A\u062C\u0639 ${existing.invoiceNumber}`,
      exchangeForInvoiceId: existing.id
    });
    exchangeInvoice = exResult.invoice;
    netExchangeDifference = roundMoney(exchangeInvoice.grandTotal - returnTotal);
    updatedProducts.push(...exResult.updatedProducts);
    movements.push(...exResult.movements);
    deps.db.prepare("UPDATE invoice_returns SET exchange_invoice_id = ?, exchange_invoice_number = ? WHERE id = ?").run(exchangeInvoice.id, exchangeInvoice.invoiceNumber, returnId);
  }
  const returnRecord = {
    id: returnId,
    invoiceId: existing.id,
    createdAt: now,
    actorName: safeActor,
    reason: safeReason,
    returnTotal,
    cashRefunded,
    creditDebtReduced,
    storeCreditAdded,
    treasuryId: (refundTreasury == null ? void 0 : refundTreasury.id) || null,
    treasuryName: (refundTreasury == null ? void 0 : refundTreasury.name) || (storeCreditAdded > 0 ? "\u0631\u0635\u064A\u062F \u062F\u0627\u0626\u0646 \u0644\u0644\u0639\u0645\u064A\u0644" : creditDebtReduced > 0 ? "\u062E\u0635\u0645 \u0645\u0646 \u0627\u0644\u0622\u062C\u0644" : ""),
    exchangeInvoiceId: (exchangeInvoice == null ? void 0 : exchangeInvoice.id) || null,
    exchangeInvoiceNumber: (exchangeInvoice == null ? void 0 : exchangeInvoice.invoiceNumber) || null,
    items: createdReturnItems
  };
  return {
    invoice: deps.getInvoiceById(existing.id),
    returnRecord,
    exchangeInvoice,
    netExchangeDifference,
    updatedProducts,
    movements
  };
}

// src/server/db/scheduledReportsRepo.ts
var import_node_crypto8 = __toESM(require("crypto"), 1);
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
var TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
function safeParseJson(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function normalizeEmails(emails) {
  const list = Array.isArray(emails) ? emails : typeof emails === "string" ? emails.split(/[,;\s]+/) : [];
  const unique = /* @__PURE__ */ new Set();
  for (const item of list) {
    const clean = String(item || "").trim().toLowerCase();
    if (!clean) continue;
    if (!EMAIL_RE.test(clean)) {
      throw new Error(`\u0635\u064A\u063A\u0629 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629: ${clean}`);
    }
    unique.add(clean);
  }
  return Array.from(unique);
}
function normalizeSendTime(raw) {
  const clean = String(raw || "21:00").trim();
  if (!TIME_RE.test(clean)) {
    throw new Error("\u0635\u064A\u063A\u0629 \u0648\u0642\u062A \u0627\u0644\u0625\u0631\u0633\u0627\u0644 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0628\u0635\u064A\u063A\u0629 24 \u0633\u0627\u0639\u0629 \u0645\u062B\u0644 21:00");
  }
  return clean;
}
var ScheduledReportsRepository = class {
  constructor(db) {
    this.db = db;
  }
  ensureDefaultScheduleIfEmpty() {
    const countRow = this.db.prepare("SELECT COUNT(*) AS cnt FROM scheduled_report_configs").get();
    if (countRow.cnt > 0) return;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `INSERT INTO scheduled_report_configs (
          id, name, active, frequency, day_of_week, send_time, channel,
          recipient_emails_json, activity_filter, include_profits, include_alerts,
          last_run_at, last_run_period_key, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`
    ).run(
      "sched-daily-managers",
      "\u0645\u0644\u062E\u0635 \u0627\u0644\u0645\u0628\u064A\u0639\u0627\u062A \u0648\u0627\u0644\u0623\u0631\u0628\u0627\u062D \u0627\u0644\u064A\u0648\u0645\u064A \u0644\u0644\u0645\u062F\u064A\u0631\u064A\u0646",
      1,
      "daily",
      6,
      "21:00",
      "in_app",
      "[]",
      "all",
      1,
      1,
      now,
      now
    );
  }
  mapScheduleRow(r) {
    return {
      id: r.id,
      name: r.name,
      active: Boolean(r.active),
      frequency: r.frequency === "weekly" ? "weekly" : "daily",
      dayOfWeek: Number.isInteger(r.day_of_week) ? Math.min(6, Math.max(0, r.day_of_week)) : 6,
      sendTime: r.send_time || "21:00",
      channel: r.channel === "email" || r.channel === "both" ? r.channel : "in_app",
      recipientEmails: safeParseJson(r.recipient_emails_json, []),
      activityFilter: r.activity_filter || "all",
      includeProfits: Boolean(r.include_profits),
      includeAlerts: Boolean(r.include_alerts),
      lastRunAt: r.last_run_at || null,
      lastRunPeriodKey: r.last_run_period_key || null,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }
  mapDigestRow(r) {
    return {
      id: r.id,
      scheduleId: r.schedule_id,
      scheduleName: r.schedule_name,
      frequency: r.frequency === "weekly" ? "weekly" : "daily",
      periodKey: r.period_key,
      fromDate: r.from_date,
      toDate: r.to_date,
      title: r.title,
      summary: safeParseJson(r.summary_json, {
        profitsIncluded: true,
        revenue: 0,
        grossProfit: 0,
        grossMarginPercent: 0,
        operatingExpenses: 0,
        cardFees: 0,
        netOperatingProfit: 0,
        netMarginPercent: 0,
        invoiceCount: 0,
        returnedCount: 0,
        avgInvoiceValue: 0,
        revenueDeltaPercent: null,
        treasuriesTotal: 0,
        customerReceivables: 0,
        supplierPayables: 0,
        lowStockCount: 0,
        outOfStockCount: 0,
        alerts: []
      }),
      channel: r.channel === "email" || r.channel === "both" ? r.channel : "in_app",
      inAppDelivered: Boolean(r.in_app_delivered),
      emailStatus: r.email_status || "not_requested",
      emailError: r.email_error || "",
      recipientEmails: safeParseJson(r.recipient_emails_json, []),
      readByUserIds: safeParseJson(r.read_by_user_ids_json, []),
      isManualRun: Boolean(r.is_manual_run),
      createdAt: r.created_at
    };
  }
  listSchedules() {
    const rows = this.db.prepare("SELECT * FROM scheduled_report_configs ORDER BY created_at DESC").all();
    return rows.map((r) => this.mapScheduleRow(r));
  }
  getScheduleById(id) {
    const row = this.db.prepare("SELECT * FROM scheduled_report_configs WHERE id = ?").get(id);
    return row ? this.mapScheduleRow(row) : null;
  }
  createSchedule(input) {
    var _a;
    const name = String(input.name || "").trim();
    if (!name) throw new Error("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0648\u0627\u0636\u062D \u0644\u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631");
    const frequency = input.frequency === "weekly" ? "weekly" : "daily";
    const dayOfWeek = Math.min(6, Math.max(0, Math.round(Number((_a = input.dayOfWeek) != null ? _a : 6))));
    const sendTime = normalizeSendTime(input.sendTime);
    const channel = input.channel === "email" || input.channel === "both" ? input.channel : "in_app";
    const recipientEmails = normalizeEmails(input.recipientEmails);
    if ((channel === "email" || channel === "both") && recipientEmails.length === 0) {
      throw new Error("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0628\u0631\u064A\u062F \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0644\u0627\u0633\u062A\u0644\u0627\u0645 \u0627\u0644\u062A\u0642\u0627\u0631\u064A\u0631 \u0639\u0628\u0631 \u0627\u0644\u0628\u0631\u064A\u062F");
    }
    const id = `sched-${import_node_crypto8.default.randomUUID().slice(0, 8)}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `INSERT INTO scheduled_report_configs (
          id, name, active, frequency, day_of_week, send_time, channel,
          recipient_emails_json, activity_filter, include_profits, include_alerts,
          last_run_at, last_run_period_key, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`
    ).run(
      id,
      name,
      input.active !== false ? 1 : 0,
      frequency,
      dayOfWeek,
      sendTime,
      channel,
      JSON.stringify(recipientEmails),
      String(input.activityFilter || "all"),
      input.includeProfits !== false ? 1 : 0,
      input.includeAlerts !== false ? 1 : 0,
      now,
      now
    );
    return this.getScheduleById(id);
  }
  updateSchedule(id, patch) {
    const existing = this.getScheduleById(id);
    if (!existing) throw new Error("\u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
    const name = patch.name !== void 0 ? String(patch.name).trim() : existing.name;
    if (!name) throw new Error("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0648\u0627\u0636\u062D \u0644\u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631");
    const frequency = patch.frequency !== void 0 ? patch.frequency === "weekly" ? "weekly" : "daily" : existing.frequency;
    const dayOfWeek = patch.dayOfWeek !== void 0 ? Math.min(6, Math.max(0, Math.round(Number(patch.dayOfWeek)))) : existing.dayOfWeek;
    const sendTime = patch.sendTime !== void 0 ? normalizeSendTime(patch.sendTime) : existing.sendTime;
    const channel = patch.channel !== void 0 ? patch.channel === "email" || patch.channel === "both" ? patch.channel : "in_app" : existing.channel;
    const recipientEmails = patch.recipientEmails !== void 0 ? normalizeEmails(patch.recipientEmails) : existing.recipientEmails;
    if ((channel === "email" || channel === "both") && recipientEmails.length === 0) {
      throw new Error("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0628\u0631\u064A\u062F \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0644\u0627\u0633\u062A\u0644\u0627\u0645 \u0627\u0644\u062A\u0642\u0627\u0631\u064A\u0631 \u0639\u0628\u0631 \u0627\u0644\u0628\u0631\u064A\u062F");
    }
    const active = patch.active !== void 0 ? Boolean(patch.active) : existing.active;
    const activityFilter = patch.activityFilter !== void 0 ? String(patch.activityFilter || "all") : existing.activityFilter;
    const includeProfits = patch.includeProfits !== void 0 ? Boolean(patch.includeProfits) : existing.includeProfits;
    const includeAlerts = patch.includeAlerts !== void 0 ? Boolean(patch.includeAlerts) : existing.includeAlerts;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `UPDATE scheduled_report_configs
         SET name = ?, active = ?, frequency = ?, day_of_week = ?, send_time = ?,
             channel = ?, recipient_emails_json = ?, activity_filter = ?,
             include_profits = ?, include_alerts = ?, updated_at = ?
         WHERE id = ?`
    ).run(
      name,
      active ? 1 : 0,
      frequency,
      dayOfWeek,
      sendTime,
      channel,
      JSON.stringify(recipientEmails),
      activityFilter,
      includeProfits ? 1 : 0,
      includeAlerts ? 1 : 0,
      now,
      id
    );
    return this.getScheduleById(id);
  }
  deleteSchedule(id) {
    const info = this.db.prepare("DELETE FROM scheduled_report_configs WHERE id = ?").run(id);
    if (info.changes === 0) {
      throw new Error("\u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
    }
  }
  markScheduleExecuted(id, lastRunAt, periodKey) {
    if (periodKey) {
      this.db.prepare(
        "UPDATE scheduled_report_configs SET last_run_at = ?, last_run_period_key = ?, updated_at = ? WHERE id = ?"
      ).run(lastRunAt, periodKey, lastRunAt, id);
    } else {
      this.db.prepare(
        "UPDATE scheduled_report_configs SET last_run_at = ?, updated_at = ? WHERE id = ?"
      ).run(lastRunAt, lastRunAt, id);
    }
    return this.getScheduleById(id);
  }
  listDigests(limit = 50) {
    const rows = this.db.prepare("SELECT * FROM scheduled_report_digests ORDER BY created_at DESC LIMIT ?").all(limit);
    return rows.map((r) => this.mapDigestRow(r));
  }
  getDigestById(id) {
    const row = this.db.prepare("SELECT * FROM scheduled_report_digests WHERE id = ?").get(id);
    return row ? this.mapDigestRow(row) : null;
  }
  createDigest(input) {
    const id = `dig-${import_node_crypto8.default.randomUUID().slice(0, 10)}`;
    const createdAt = input.createdAt || (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `INSERT INTO scheduled_report_digests (
          id, schedule_id, schedule_name, frequency, period_key, from_date, to_date,
          title, summary_json, channel, in_app_delivered, email_status, email_error,
          recipient_emails_json, read_by_user_ids_json, is_manual_run, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`
    ).run(
      id,
      input.scheduleId,
      input.scheduleName,
      input.frequency,
      input.periodKey,
      input.fromDate,
      input.toDate,
      input.title,
      JSON.stringify(input.summary),
      input.channel,
      input.inAppDelivered ? 1 : 0,
      input.emailStatus,
      input.emailError || "",
      JSON.stringify(input.recipientEmails),
      input.isManualRun ? 1 : 0,
      createdAt
    );
    return this.getDigestById(id);
  }
  markDigestRead(digestId, userId) {
    const digest = this.getDigestById(digestId);
    if (!digest) return null;
    if (!digest.readByUserIds.includes(userId)) {
      const next = [...digest.readByUserIds, userId];
      this.db.prepare("UPDATE scheduled_report_digests SET read_by_user_ids_json = ? WHERE id = ?").run(JSON.stringify(next), digestId);
    }
    return this.getDigestById(digestId);
  }
  markAllDigestsRead(userId) {
    const rows = this.db.prepare("SELECT id, read_by_user_ids_json FROM scheduled_report_digests").all();
    const stmt = this.db.prepare(
      "UPDATE scheduled_report_digests SET read_by_user_ids_json = ? WHERE id = ?"
    );
    const tx = this.db.transaction(() => {
      for (const row of rows) {
        const current = safeParseJson(row.read_by_user_ids_json, []);
        if (!current.includes(userId)) {
          stmt.run(JSON.stringify([...current, userId]), row.id);
        }
      }
    });
    tx();
  }
};

// src/server/db/schemaManager.ts
var SchemaManager = class {
  constructor(db) {
    this.db = db;
  }
  initialize() {
    this.createCoreTables();
    this.runMigrations();
    this.backfillLegacyPriceTiers();
    this.upgradeAuditLogsIfLegacy();
    this.createIndexes();
  }
  createCoreTables() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS store_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        store_name TEXT NOT NULL,
        activity_id TEXT NOT NULL,
        phone TEXT NOT NULL,
        address TEXT NOT NULL,
        tax_number TEXT NOT NULL DEFAULT '',
        receipt_footer TEXT NOT NULL,
        license_key TEXT NOT NULL,
        payment_config_json TEXT NOT NULL,
        mysql_config_json TEXT NOT NULL,
        role_permissions_json TEXT NOT NULL DEFAULT '{}'
      );

      CREATE TABLE IF NOT EXISTS staff_users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        pin_hash TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        last_login_at TEXT
      );

      CREATE TABLE IF NOT EXISTS suppliers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        category TEXT NOT NULL,
        balance_due REAL NOT NULL DEFAULT 0,
        last_supply_at TEXT
      );

      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        balance_due REAL NOT NULL DEFAULT 0,
        total_purchases REAL NOT NULL DEFAULT 0,
        last_purchase_at TEXT
      );

      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        sku TEXT NOT NULL,
        barcode TEXT NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        unit TEXT NOT NULL,
        attribute_value TEXT NOT NULL DEFAULT '',
        activity_id TEXT NOT NULL,
        current_cost_price REAL NOT NULL,
        current_sale_price REAL NOT NULL,
        half_wholesale_price REAL NOT NULL DEFAULT 0,
        wholesale_price REAL NOT NULL DEFAULT 0,
        stock_qty REAL NOT NULL DEFAULT 0,
        min_stock_alert REAL NOT NULL DEFAULT 5,
        max_stock_limit REAL NOT NULL DEFAULT 60,
        supplier_id TEXT,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS product_price_history (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        old_cost_price REAL NOT NULL,
        new_cost_price REAL NOT NULL,
        old_sale_price REAL NOT NULL,
        new_sale_price REAL NOT NULL,
        changed_by TEXT NOT NULL,
        reason TEXT NOT NULL,
        changed_at TEXT NOT NULL,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS invoices (
        id TEXT PRIMARY KEY,
        invoice_number TEXT NOT NULL UNIQUE,
        activity_id TEXT NOT NULL DEFAULT 'grocery',
        created_at TEXT NOT NULL,
        cashier_name TEXT NOT NULL,
        terminal_name TEXT NOT NULL,
        customer_id TEXT,
        customer_name TEXT NOT NULL,
        payment_method TEXT NOT NULL,
        payment_ref TEXT NOT NULL DEFAULT '',
        subtotal REAL NOT NULL,
        discount_total REAL NOT NULL DEFAULT 0,
        grand_total REAL NOT NULL,
        total_cost_at_sale REAL NOT NULL,
        total_profit REAL NOT NULL,
        paid_amount REAL NOT NULL,
        change_amount REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'completed',
        notes TEXT NOT NULL DEFAULT '',
        prev_hash TEXT NOT NULL,
        row_hash TEXT NOT NULL,
        FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS invoice_items (
        id TEXT PRIMARY KEY,
        invoice_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        activity_id TEXT NOT NULL DEFAULT 'grocery',
        unit TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit_cost_at_sale REAL NOT NULL,
        unit_sale_price REAL NOT NULL,
        price_tier TEXT NOT NULL DEFAULT 'retail',
        discount_amount REAL NOT NULL DEFAULT 0,
        line_total REAL NOT NULL,
        line_profit REAL NOT NULL,
        FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS payment_transactions (
        id TEXT PRIMARY KEY,
        invoice_id TEXT,
        invoice_number TEXT NOT NULL,
        method TEXT NOT NULL,
        provider TEXT NOT NULL,
        amount REAL NOT NULL,
        fee_amount REAL NOT NULL DEFAULT 0,
        net_amount REAL NOT NULL,
        reference_code TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'settled',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS stock_movements (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        delta_qty REAL NOT NULL,
        after_qty REAL NOT NULL,
        reason TEXT NOT NULL,
        terminal_name TEXT NOT NULL,
        actor_name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS shift_closures (
        id TEXT PRIMARY KEY,
        closed_at TEXT NOT NULL,
        period_start_at TEXT NOT NULL,
        cashier_id TEXT NOT NULL,
        cashier_name TEXT NOT NULL,
        opening_float REAL NOT NULL DEFAULT 0,
        cash_sales REAL NOT NULL DEFAULT 0,
        expected_cash REAL NOT NULL DEFAULT 0,
        actual_cash REAL NOT NULL DEFAULT 0,
        variance REAL NOT NULL DEFAULT 0,
        instapay_total REAL NOT NULL DEFAULT 0,
        wallet_total REAL NOT NULL DEFAULT 0,
        card_total REAL NOT NULL DEFAULT 0,
        credit_total REAL NOT NULL DEFAULT 0,
        invoice_count INTEGER NOT NULL DEFAULT 0,
        returned_count INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS purchase_orders (
        id TEXT PRIMARY KEY,
        purchase_number TEXT NOT NULL UNIQUE,
        supplier_id TEXT NOT NULL,
        supplier_name TEXT NOT NULL,
        activity_id TEXT NOT NULL DEFAULT 'grocery',
        created_at TEXT NOT NULL,
        actor_name TEXT NOT NULL,
        supplier_invoice_ref TEXT NOT NULL DEFAULT '',
        grand_total REAL NOT NULL,
        paid_amount REAL NOT NULL DEFAULT 0,
        remaining_debt REAL NOT NULL DEFAULT 0,
        payment_source TEXT NOT NULL DEFAULT 'cash',
        notes TEXT NOT NULL DEFAULT '',
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS purchase_items (
        id TEXT PRIMARY KEY,
        purchase_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        unit TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit_cost REAL NOT NULL,
        new_sale_price REAL,
        line_total REAL NOT NULL,
        FOREIGN KEY (purchase_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS store_expenses (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        payment_source TEXT NOT NULL DEFAULT 'cash_drawer',
        actor_name TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS treasuries (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        account_number TEXT NOT NULL DEFAULT '',
        current_balance REAL NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1,
        is_default INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS invoice_payment_allocations (
        id TEXT PRIMARY KEY,
        invoice_id TEXT NOT NULL,
        treasury_id TEXT,
        treasury_name TEXT NOT NULL,
        method TEXT NOT NULL,
        amount REAL NOT NULL,
        fee_amount REAL NOT NULL DEFAULT 0,
        reference_code TEXT NOT NULL DEFAULT '',
        FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS document_templates (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        name_ar TEXT NOT NULL,
        paper_size TEXT NOT NULL DEFAULT 'a4',
        style TEXT NOT NULL DEFAULT 'modern_emerald',
        accent_color TEXT NOT NULL DEFAULT '#059669',
        header_title TEXT NOT NULL DEFAULT '',
        header_subtitle TEXT NOT NULL DEFAULT '',
        footer_note TEXT NOT NULL DEFAULT '',
        show_logo INTEGER NOT NULL DEFAULT 1,
        show_tax_number INTEGER NOT NULL DEFAULT 1,
        show_barcode INTEGER NOT NULL DEFAULT 1,
        show_split_payments INTEGER NOT NULL DEFAULT 1,
        show_signature_line INTEGER NOT NULL DEFAULT 1,
        columns_json TEXT NOT NULL DEFAULT '[]',
        sample_rows_json TEXT NOT NULL DEFAULT '[]',
        preview_png_data_url TEXT NOT NULL DEFAULT '',
        xlsx_file_name TEXT NOT NULL,
        png_file_name TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS security_audit_logs (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        actor_user_id TEXT NOT NULL,
        actor_name TEXT NOT NULL,
        action TEXT NOT NULL,
        category TEXT NOT NULL,
        target TEXT NOT NULL DEFAULT '',
        details TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS equity_partners (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        role_title TEXT NOT NULL DEFAULT '\u0634\u0631\u064A\u0643',
        capital_contribution REAL NOT NULL DEFAULT 0,
        profit_share_percent REAL NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS equity_drawings (
        id TEXT PRIMARY KEY,
        partner_id TEXT NOT NULL,
        partner_name TEXT NOT NULL,
        amount REAL NOT NULL,
        treasury_id TEXT,
        treasury_name TEXT NOT NULL DEFAULT '',
        type TEXT NOT NULL DEFAULT 'draw',
        notes TEXT NOT NULL DEFAULT '',
        actor_name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (partner_id) REFERENCES equity_partners(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS custom_report_presets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        config_json TEXT NOT NULL,
        created_by TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS product_batches (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        batch_code TEXT NOT NULL,
        expiry_date TEXT,
        qty REAL NOT NULL DEFAULT 0,
        cost_price REAL NOT NULL DEFAULT 0,
        supplier_id TEXT,
        purchase_id TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS store_promotions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        rule_type TEXT NOT NULL DEFAULT 'percent',
        value REAL NOT NULL DEFAULT 0,
        min_subtotal REAL NOT NULL DEFAULT 0,
        min_qty REAL NOT NULL DEFAULT 0,
        category TEXT NOT NULL DEFAULT 'all',
        product_id TEXT,
        starts_at TEXT,
        ends_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS invoice_returns (
        id TEXT PRIMARY KEY,
        invoice_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        actor_name TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        return_total REAL NOT NULL DEFAULT 0,
        cash_refunded REAL NOT NULL DEFAULT 0,
        credit_debt_reduced REAL NOT NULL DEFAULT 0,
        store_credit_added REAL NOT NULL DEFAULT 0,
        treasury_id TEXT,
        treasury_name TEXT NOT NULL DEFAULT '',
        exchange_invoice_id TEXT,
        exchange_invoice_number TEXT,
        FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS invoice_return_items (
        id TEXT PRIMARY KEY,
        return_id TEXT NOT NULL,
        invoice_item_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        quantity REAL NOT NULL,
        refund_amount REAL NOT NULL,
        cost_recovered REAL NOT NULL,
        FOREIGN KEY (return_id) REFERENCES invoice_returns(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS purchase_returns (
        id TEXT PRIMARY KEY,
        purchase_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        actor_name TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        return_total REAL NOT NULL DEFAULT 0,
        debt_reduced REAL NOT NULL DEFAULT 0,
        cash_refunded REAL NOT NULL DEFAULT 0,
        treasury_id TEXT,
        treasury_name TEXT NOT NULL DEFAULT '',
        FOREIGN KEY (purchase_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS purchase_return_items (
        id TEXT PRIMARY KEY,
        return_id TEXT NOT NULL,
        purchase_item_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        quantity REAL NOT NULL,
        refund_amount REAL NOT NULL,
        FOREIGN KEY (return_id) REFERENCES purchase_returns(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS recurring_expenses (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        payment_source TEXT NOT NULL DEFAULT 'cash_drawer',
        treasury_id TEXT,
        treasury_name TEXT NOT NULL DEFAULT '',
        frequency TEXT NOT NULL DEFAULT 'monthly',
        next_due_date TEXT NOT NULL,
        last_paid_at TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS scheduled_report_configs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        frequency TEXT NOT NULL DEFAULT 'daily',
        day_of_week INTEGER NOT NULL DEFAULT 6,
        send_time TEXT NOT NULL DEFAULT '21:00',
        channel TEXT NOT NULL DEFAULT 'in_app',
        recipient_emails_json TEXT NOT NULL DEFAULT '[]',
        activity_filter TEXT NOT NULL DEFAULT 'all',
        include_profits INTEGER NOT NULL DEFAULT 1,
        include_alerts INTEGER NOT NULL DEFAULT 1,
        last_run_at TEXT,
        last_run_period_key TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS scheduled_report_digests (
        id TEXT PRIMARY KEY,
        schedule_id TEXT NOT NULL,
        schedule_name TEXT NOT NULL,
        frequency TEXT NOT NULL,
        period_key TEXT NOT NULL,
        from_date TEXT NOT NULL,
        to_date TEXT NOT NULL,
        title TEXT NOT NULL,
        summary_json TEXT NOT NULL,
        channel TEXT NOT NULL,
        in_app_delivered INTEGER NOT NULL DEFAULT 1,
        email_status TEXT NOT NULL DEFAULT 'not_requested',
        email_error TEXT NOT NULL DEFAULT '',
        recipient_emails_json TEXT NOT NULL DEFAULT '[]',
        read_by_user_ids_json TEXT NOT NULL DEFAULT '[]',
        is_manual_run INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sales_quotations (
        id TEXT PRIMARY KEY,
        quotation_number TEXT UNIQUE NOT NULL,
        activity_id TEXT NOT NULL,
        customer_id TEXT,
        customer_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        items_json TEXT NOT NULL,
        subtotal REAL NOT NULL DEFAULT 0,
        discount_total REAL NOT NULL DEFAULT 0,
        grand_total REAL NOT NULL DEFAULT 0,
        valid_until TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_by TEXT NOT NULL DEFAULT '',
        converted_invoice_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }
  safeAlter(sql) {
    try {
      this.db.exec(sql);
    } catch {
    }
  }
  runMigrations() {
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN role_permissions_json TEXT NOT NULL DEFAULT '{}'`);
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN vat_percent REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN allow_negative_stock INTEGER NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN auto_print_after_sale INTEGER NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN require_login_on_start INTEGER NOT NULL DEFAULT 1`);
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN print_template_json TEXT NOT NULL DEFAULT '{}'`);
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN auth_secret TEXT NOT NULL DEFAULT ''`);
    this.safeAlter(`ALTER TABLE customers ADD COLUMN credit_limit REAL NOT NULL DEFAULT 5000`);
    this.safeAlter(`ALTER TABLE customers ADD COLUMN notes TEXT NOT NULL DEFAULT ''`);
    this.safeAlter(`ALTER TABLE suppliers ADD COLUMN notes TEXT NOT NULL DEFAULT ''`);
    this.safeAlter(`ALTER TABLE products ADD COLUMN max_stock_limit REAL NOT NULL DEFAULT 60`);
    this.safeAlter(`ALTER TABLE invoices ADD COLUMN activity_id TEXT NOT NULL DEFAULT 'grocery'`);
    this.safeAlter(`ALTER TABLE invoice_items ADD COLUMN activity_id TEXT NOT NULL DEFAULT 'grocery'`);
    this.safeAlter(`ALTER TABLE payment_transactions ADD COLUMN treasury_id TEXT`);
    this.safeAlter(`ALTER TABLE payment_transactions ADD COLUMN treasury_name TEXT NOT NULL DEFAULT ''`);
    this.safeAlter(`ALTER TABLE store_expenses ADD COLUMN treasury_id TEXT`);
    this.safeAlter(`ALTER TABLE store_expenses ADD COLUMN treasury_name TEXT NOT NULL DEFAULT ''`);
    this.safeAlter(`ALTER TABLE staff_users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1`);
    this.safeAlter(`ALTER TABLE staff_users ADD COLUMN custom_permissions_json TEXT NOT NULL DEFAULT '{}'`);
    this.safeAlter(`ALTER TABLE purchase_orders ADD COLUMN treasury_id TEXT`);
    this.safeAlter(`ALTER TABLE purchase_orders ADD COLUMN treasury_name TEXT NOT NULL DEFAULT ''`);
    this.safeAlter(`ALTER TABLE payment_transactions ADD COLUMN partner_id TEXT`);
    this.safeAlter(`ALTER TABLE store_expenses ADD COLUMN receipt_ref TEXT NOT NULL DEFAULT ''`);
    this.safeAlter(`ALTER TABLE shift_closures ADD COLUMN cash_expenses REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE products ADD COLUMN half_wholesale_price REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE products ADD COLUMN wholesale_price REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE invoice_items ADD COLUMN price_tier TEXT NOT NULL DEFAULT 'retail'`);
    this.safeAlter(`ALTER TABLE invoice_items ADD COLUMN returned_quantity REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE invoices ADD COLUMN returned_total REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE invoices ADD COLUMN due_date TEXT`);
    this.safeAlter(`ALTER TABLE invoices ADD COLUMN loyalty_points_earned REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE invoices ADD COLUMN loyalty_points_redeemed REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE invoices ADD COLUMN store_credit_used REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE invoices ADD COLUMN promotion_discount REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE invoices ADD COLUMN exchange_for_invoice_id TEXT`);
    this.safeAlter(`ALTER TABLE customers ADD COLUMN loyalty_points REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE customers ADD COLUMN store_credit_balance REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN loyalty_config_json TEXT NOT NULL DEFAULT '{}'`);
    this.safeAlter(`ALTER TABLE purchase_items ADD COLUMN batch_code TEXT NOT NULL DEFAULT ''`);
    this.safeAlter(`ALTER TABLE purchase_items ADD COLUMN expiry_date TEXT`);
    this.safeAlter(`ALTER TABLE shift_closures ADD COLUMN cash_collections REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE shift_closures ADD COLUMN cash_returns REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE shift_closures ADD COLUMN cash_supplier_payouts REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE shift_closures ADD COLUMN cash_equity_drawings REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE customers ADD COLUMN default_price_tier TEXT NOT NULL DEFAULT 'retail'`);
    this.safeAlter(`ALTER TABLE customers ADD COLUMN default_discount_percent REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE purchase_orders ADD COLUMN returned_total REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE purchase_items ADD COLUMN returned_quantity REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN skip_demo_seed INTEGER NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN setup_completed INTEGER NOT NULL DEFAULT 1`);
    this.safeAlter(`ALTER TABLE store_settings ADD COLUMN custom_activities_json TEXT NOT NULL DEFAULT '[]'`);
    this.safeAlter(`ALTER TABLE customers ADD COLUMN opening_balance REAL NOT NULL DEFAULT 0`);
    this.safeAlter(`ALTER TABLE suppliers ADD COLUMN opening_balance REAL NOT NULL DEFAULT 0`);
  }
  backfillLegacyPriceTiers() {
    this.db.exec(`
      UPDATE products
      SET
        half_wholesale_price = ROUND(CASE WHEN current_cost_price > 0 THEN MAX(current_cost_price, current_sale_price * 0.94) ELSE current_sale_price * 0.94 END, 2),
        wholesale_price = ROUND(CASE WHEN current_cost_price > 0 THEN MAX(current_cost_price, current_sale_price * 0.88) ELSE current_sale_price * 0.88 END, 2)
      WHERE wholesale_price <= 0 AND half_wholesale_price <= 0 AND current_sale_price > 0;
    `);
  }
  upgradeAuditLogsIfLegacy() {
    const audCols = this.db.prepare(`PRAGMA table_info(security_audit_logs)`).all();
    if (!audCols.some((c) => c.name === "timestamp")) {
      this.db.exec(`
        DROP TABLE IF EXISTS security_audit_logs;
        CREATE TABLE security_audit_logs (
          id TEXT PRIMARY KEY,
          timestamp TEXT NOT NULL,
          actor_user_id TEXT NOT NULL,
          actor_name TEXT NOT NULL,
          action TEXT NOT NULL,
          category TEXT NOT NULL,
          target TEXT NOT NULL DEFAULT '',
          details TEXT NOT NULL DEFAULT ''
        );
      `);
    }
  }
  createIndexes() {
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_products_activity ON products(activity_id);
      CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
      CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
      CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
      CREATE INDEX IF NOT EXISTS idx_invoice_items_product ON invoice_items(product_id);
      CREATE INDEX IF NOT EXISTS idx_invoice_allocs_invoice ON invoice_payment_allocations(invoice_id);
      CREATE INDEX IF NOT EXISTS idx_payment_tx_created_at ON payment_transactions(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_payment_tx_invoice ON payment_transactions(invoice_id);
      CREATE INDEX IF NOT EXISTS idx_payment_tx_partner ON payment_transactions(partner_id);
      CREATE INDEX IF NOT EXISTS idx_expenses_created_at ON store_expenses(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_expenses_treasury ON store_expenses(treasury_id);
      CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchase_orders(supplier_id);
      CREATE INDEX IF NOT EXISTS idx_purchase_items_po ON purchase_items(purchase_id);
      CREATE INDEX IF NOT EXISTS idx_stock_movements_created ON stock_movements(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_ts ON security_audit_logs(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_equity_drawings_partner ON equity_drawings(partner_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_product_batches_product ON product_batches(product_id, expiry_date ASC);
      CREATE INDEX IF NOT EXISTS idx_invoice_returns_invoice ON invoice_returns(invoice_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_purchase_returns_po ON purchase_returns(purchase_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_recurring_expenses_due ON recurring_expenses(next_due_date ASC);
      CREATE INDEX IF NOT EXISTS idx_scheduled_digests_created ON scheduled_report_digests(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_quotations_created ON sales_quotations(created_at DESC);
    `);
  }
};

// src/server/db/treasuryAndExpensesRepo.ts
var import_node_crypto9 = __toESM(require("crypto"), 1);
function advanceDueDateIso(currentYmd, frequency) {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(currentYmd) ? /* @__PURE__ */ new Date(`${currentYmd}T12:00:00.000Z`) : /* @__PURE__ */ new Date();
  if (Number.isNaN(base.getTime())) {
    return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  }
  if (frequency === "daily") {
    base.setUTCDate(base.getUTCDate() + 1);
  } else if (frequency === "weekly") {
    base.setUTCDate(base.getUTCDate() + 7);
  } else {
    base.setUTCMonth(base.getUTCMonth() + 1);
  }
  return base.toISOString().slice(0, 10);
}
var TreasuryAndExpensesRepository = class {
  constructor(db) {
    this.db = db;
  }
  getTreasuries() {
    const rows = this.db.prepare("SELECT * FROM treasuries ORDER BY is_default DESC, type ASC, name ASC").all();
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      type: String(r.type),
      accountNumber: String(r.account_number || ""),
      currentBalance: Number(r.current_balance || 0),
      active: Boolean(r.active),
      isDefault: Boolean(r.is_default),
      notes: String(r.notes || ""),
      updatedAt: String(r.updated_at)
    }));
  }
  createTreasury(input) {
    var _a;
    if (!((_a = input.name) == null ? void 0 : _a.trim())) throw new Error("\u0627\u0633\u0645 \u0627\u0644\u062E\u0632\u064A\u0646\u0629 / \u0627\u0644\u062D\u0633\u0627\u0628 \u0645\u0637\u0644\u0648\u0628.");
    const id = `trs-${import_node_crypto9.default.randomBytes(3).toString("hex")}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const tx = this.db.transaction(() => {
      if (input.isDefault) {
        this.db.prepare("UPDATE treasuries SET is_default = 0 WHERE type = ?").run(input.type);
      }
      this.db.prepare(
        `INSERT INTO treasuries (id, name, type, account_number, current_balance, active, is_default, notes, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`
      ).run(
        id,
        input.name.trim(),
        input.type,
        (input.accountNumber || "").trim(),
        Number(input.currentBalance || 0),
        input.isDefault ? 1 : 0,
        (input.notes || "").trim(),
        now
      );
    });
    tx();
    return this.getTreasuries().find((t) => t.id === id);
  }
  updateTreasury(id, patch) {
    const existing = this.getTreasuries().find((t) => t.id === id);
    if (!existing) throw new Error("\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.");
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const nextType = patch.type || existing.type;
    const tx = this.db.transaction(() => {
      var _a;
      if (patch.isDefault) {
        this.db.prepare("UPDATE treasuries SET is_default = 0 WHERE type = ?").run(nextType);
      }
      this.db.prepare(
        `UPDATE treasuries
           SET name = ?, type = ?, account_number = ?, current_balance = ?, active = ?, is_default = ?, notes = ?, updated_at = ?
           WHERE id = ?`
      ).run(
        ((_a = patch.name) == null ? void 0 : _a.trim()) || existing.name,
        nextType,
        patch.accountNumber !== void 0 ? patch.accountNumber.trim() : existing.accountNumber,
        patch.currentBalance !== void 0 ? Number(patch.currentBalance) : existing.currentBalance,
        patch.active !== void 0 ? patch.active ? 1 : 0 : existing.active ? 1 : 0,
        patch.isDefault !== void 0 ? patch.isDefault ? 1 : 0 : existing.isDefault ? 1 : 0,
        patch.notes !== void 0 ? patch.notes.trim() : existing.notes || "",
        now,
        id
      );
    });
    tx();
    return this.getTreasuries().find((t) => t.id === id);
  }
  deleteTreasury(id) {
    const existing = this.getTreasuries().find((t) => t.id === id);
    if (!existing) throw new Error("\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.");
    const used = this.db.prepare("SELECT COUNT(*) as c FROM invoice_payment_allocations WHERE treasury_id = ?").get(id);
    if (used.c > 0) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u062E\u0632\u064A\u0646\u0629 \u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0639\u0645\u0644\u064A\u0627\u062A \u0645\u0628\u064A\u0639\u0627\u062A \u0633\u0627\u0628\u0642\u0629. \u064A\u0645\u0643\u0646\u0643 \u062A\u0639\u0637\u064A\u0644\u0647\u0627 \u0628\u062F\u0644\u0627\u064B \u0645\u0646 \u0627\u0644\u062D\u0630\u0641.");
    }
    this.db.prepare("DELETE FROM treasuries WHERE id = ?").run(id);
  }
  transferBetweenTreasuries(input) {
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("\u0645\u0628\u0644\u063A \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u0628\u064A\u0646 \u0627\u0644\u062E\u0632\u0627\u0626\u0646 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631.");
    }
    if (!input.fromTreasuryId || !input.toTreasuryId || input.fromTreasuryId === input.toTreasuryId) {
      throw new Error("\u064A\u062C\u0628 \u0627\u062E\u062A\u064A\u0627\u0631 \u062E\u0632\u064A\u0646\u0629 \u0645\u0635\u062F\u0631 \u0648\u062E\u0632\u064A\u0646\u0629 \u0648\u062C\u0647\u0629 \u0645\u062E\u062A\u0644\u0641\u062A\u064A\u0646.");
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const tx = this.db.transaction(() => {
      const fromRow = this.db.prepare("SELECT id, name, type, current_balance, active FROM treasuries WHERE id = ?").get(input.fromTreasuryId);
      const toRow = this.db.prepare("SELECT id, name, type, current_balance, active FROM treasuries WHERE id = ?").get(input.toTreasuryId);
      if (!fromRow || !toRow) {
        throw new Error("\u0625\u062D\u062F\u0649 \u0627\u0644\u062E\u0632\u064A\u0646\u062A\u064A\u0646 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u062A\u064A\u0646 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.");
      }
      if (!fromRow.active || !toRow.active) {
        throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u0645\u0646 \u0623\u0648 \u0625\u0644\u0649 \u062E\u0632\u064A\u0646\u0629 \u0645\u0639\u0637\u0644\u0629.");
      }
      this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance - ?, 2), updated_at = ? WHERE id = ?").run(amount, now, fromRow.id);
      this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance + ?, 2), updated_at = ? WHERE id = ?").run(amount, now, toRow.id);
      const method = toRow.type === "instapay" ? "instapay" : toRow.type === "wallet" ? "vodafone_cash" : toRow.type === "bank_pos" ? "card" : "cash";
      this.db.prepare(
        `INSERT INTO payment_transactions (
            id, invoice_id, invoice_number, method, provider, amount, fee_amount, net_amount,
            reference_code, status, created_at, treasury_id, treasury_name, partner_id
          ) VALUES (?, NULL, ?, ?, ?, ?, 0, ?, ?, 'settled', ?, ?, ?, NULL)`
      ).run(
        `tx-tr-${import_node_crypto9.default.randomBytes(4).toString("hex")}`,
        "\u062A\u062D\u0648\u064A\u0644 \u062E\u0632\u064A\u0646\u0629",
        method,
        (input.notes || `\u062A\u062D\u0648\u064A\u0644 \u062F\u0627\u062E\u0644\u064A \u0628\u0648\u0627\u0633\u0637\u0629 ${input.actorName}`).trim(),
        amount,
        amount,
        (input.referenceCode || `TRF-${Date.now().toString().slice(-6)}`).trim(),
        now,
        fromRow.id,
        `${fromRow.name} \u2190 ${toRow.name}`
      );
    });
    tx();
    const list = this.getTreasuries();
    return {
      fromTreasury: list.find((t) => t.id === input.fromTreasuryId),
      toTreasury: list.find((t) => t.id === input.toTreasuryId)
    };
  }
  mapExpenseRow(r) {
    return {
      id: String(r.id),
      title: String(r.title),
      category: String(r.category),
      amount: Number(r.amount),
      paymentSource: String(r.payment_source),
      treasuryId: r.treasury_id ? String(r.treasury_id) : null,
      treasuryName: String(r.treasury_name || ""),
      receiptRef: String(r.receipt_ref || ""),
      actorName: String(r.actor_name),
      notes: String(r.notes || ""),
      createdAt: String(r.created_at)
    };
  }
  resolveExpenseTreasuryAndSource(paymentSource, treasuryId) {
    const treasuries = this.getTreasuries();
    const explicit = treasuryId ? treasuries.find((t) => t.id === treasuryId) || null : null;
    if (explicit) {
      const derivedSource = explicit.type === "instapay" || explicit.type === "bank_pos" ? "bank_instapay" : explicit.type === "wallet" ? "wallet" : "cash_drawer";
      return { paymentSource: derivedSource, treasury: explicit };
    }
    const source = paymentSource || "cash_drawer";
    const mappedType = source === "bank_instapay" ? "instapay" : source === "wallet" ? "wallet" : "cash_drawer";
    const fallback = treasuries.find((t) => t.active && t.type === mappedType && t.isDefault) || treasuries.find((t) => t.active && t.type === mappedType) || null;
    return { paymentSource: source, treasury: fallback };
  }
  normalizeExpenseDate(dateStr) {
    const raw = (dateStr || "").trim();
    if (!raw) return (/* @__PURE__ */ new Date()).toISOString();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const nowTime = (/* @__PURE__ */ new Date()).toISOString().slice(10);
      return `${raw}${nowTime}`;
    }
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : parsed.toISOString();
  }
  getExpenses() {
    const rows = this.db.prepare("SELECT * FROM store_expenses ORDER BY created_at DESC").all();
    return rows.map((r) => this.mapExpenseRow(r));
  }
  getExpenseById(id) {
    const r = this.db.prepare("SELECT * FROM store_expenses WHERE id = ?").get(id);
    return r ? this.mapExpenseRow(r) : null;
  }
  createExpense(input) {
    const title = String(input.title || "").trim();
    const amount = Number(input.amount);
    if (!title) throw new Error("\u0628\u064A\u0627\u0646 \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0645\u0637\u0644\u0648\u0628.");
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.");
    const actorName = (input.actorName || "").trim() || "\u0627\u0644\u0646\u0638\u0627\u0645";
    const { paymentSource, treasury } = this.resolveExpenseTreasuryAndSource(
      input.paymentSource,
      input.treasuryId
    );
    const id = `exp-${import_node_crypto9.default.randomBytes(4).toString("hex")}`;
    const createdAt = this.normalizeExpenseDate(input.createdAt);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const roundedAmount = roundMoney(amount);
    const tx = this.db.transaction(() => {
      this.db.prepare(
        `INSERT INTO store_expenses (id, title, category, amount, payment_source, treasury_id, treasury_name, receipt_ref, actor_name, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        title,
        input.category || "misc",
        roundedAmount,
        paymentSource,
        (treasury == null ? void 0 : treasury.id) || null,
        (treasury == null ? void 0 : treasury.name) || "",
        (input.receiptRef || "").trim(),
        actorName,
        (input.notes || "").trim(),
        createdAt
      );
      if (treasury) {
        this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance - ?, 2), updated_at = ? WHERE id = ?").run(roundedAmount, now, treasury.id);
      }
    });
    tx();
    return this.getExpenseById(id);
  }
  updateExpense(id, patch) {
    const existing = this.getExpenseById(id);
    if (!existing) throw new Error("\u0628\u0646\u062F \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const nextTitle = patch.title !== void 0 ? patch.title.trim() : existing.title;
    if (!nextTitle) throw new Error("\u0628\u064A\u0627\u0646 \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0644\u0627 \u064A\u0645\u0643\u0646 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0641\u0627\u0631\u063A\u0627\u064B.");
    const nextAmount = patch.amount !== void 0 ? roundMoney(Number(patch.amount)) : existing.amount;
    if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
      throw new Error("\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.");
    }
    const nextCategory = patch.category || existing.category;
    const nextNotes = patch.notes !== void 0 ? patch.notes.trim() : existing.notes;
    const nextReceiptRef = patch.receiptRef !== void 0 ? patch.receiptRef.trim() : existing.receiptRef || "";
    const nextCreatedAt = patch.createdAt !== void 0 && patch.createdAt.trim() !== "" ? this.normalizeExpenseDate(patch.createdAt) : existing.createdAt;
    const targetTreasuryId = patch.treasuryId !== void 0 ? patch.treasuryId : existing.treasuryId;
    const targetSource = patch.paymentSource || existing.paymentSource;
    const { paymentSource: resolvedSource, treasury: nextTreasury } = this.resolveExpenseTreasuryAndSource(targetSource, targetTreasuryId);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const tx = this.db.transaction(() => {
      if (existing.treasuryId) {
        this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance + ?, 2), updated_at = ? WHERE id = ?").run(existing.amount, now, existing.treasuryId);
      }
      this.db.prepare(
        `UPDATE store_expenses
           SET title = ?, category = ?, amount = ?, payment_source = ?, treasury_id = ?, treasury_name = ?, receipt_ref = ?, notes = ?, created_at = ?
           WHERE id = ?`
      ).run(
        nextTitle,
        nextCategory,
        nextAmount,
        resolvedSource,
        (nextTreasury == null ? void 0 : nextTreasury.id) || null,
        (nextTreasury == null ? void 0 : nextTreasury.name) || "",
        nextReceiptRef,
        nextNotes,
        nextCreatedAt,
        id
      );
      if (nextTreasury) {
        this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance - ?, 2), updated_at = ? WHERE id = ?").run(nextAmount, now, nextTreasury.id);
      }
    });
    tx();
    return this.getExpenseById(id);
  }
  deleteExpense(id) {
    const existing = this.getExpenseById(id);
    if (!existing) throw new Error("\u0628\u0646\u062F \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const tx = this.db.transaction(() => {
      if (existing.treasuryId) {
        this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance + ?, 2), updated_at = ? WHERE id = ?").run(existing.amount, now, existing.treasuryId);
      }
      this.db.prepare("DELETE FROM store_expenses WHERE id = ?").run(id);
    });
    tx();
  }
  mapRecurringRow(r) {
    return {
      id: String(r.id),
      title: String(r.title),
      category: String(r.category),
      amount: Number(r.amount || 0),
      paymentSource: String(r.payment_source),
      treasuryId: r.treasury_id ? String(r.treasury_id) : null,
      treasuryName: String(r.treasury_name || ""),
      frequency: String(r.frequency || "monthly"),
      nextDueDate: String(r.next_due_date),
      lastPaidAt: r.last_paid_at ? String(r.last_paid_at) : null,
      active: Boolean(r.active),
      notes: String(r.notes || ""),
      createdAt: String(r.created_at)
    };
  }
  getRecurringExpenses() {
    const rows = this.db.prepare("SELECT * FROM recurring_expenses ORDER BY active DESC, next_due_date ASC").all();
    return rows.map((r) => this.mapRecurringRow(r));
  }
  createRecurringExpense(input) {
    const title = sanitizeText(input.title, 120);
    const amount = roundMoney(Number(input.amount));
    if (!title) throw new Error("\u0627\u0633\u0645 \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A \u0645\u0637\u0644\u0648\u0628.");
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("\u0627\u0644\u0645\u0628\u0644\u063A \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631.");
    const { paymentSource, treasury } = this.resolveExpenseTreasuryAndSource(
      input.paymentSource,
      input.treasuryId
    );
    const frequency = input.frequency === "daily" || input.frequency === "weekly" ? input.frequency : "monthly";
    const nextDueDate = input.nextDueDate && /^\d{4}-\d{2}-\d{2}$/.test(input.nextDueDate.trim()) ? input.nextDueDate.trim() : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const id = `rec-${import_node_crypto9.default.randomBytes(4).toString("hex")}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `INSERT INTO recurring_expenses (id, title, category, amount, payment_source, treasury_id, treasury_name, frequency, next_due_date, last_paid_at, active, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?)`
    ).run(
      id,
      title,
      input.category || "misc",
      amount,
      paymentSource,
      (treasury == null ? void 0 : treasury.id) || null,
      (treasury == null ? void 0 : treasury.name) || "",
      frequency,
      nextDueDate,
      sanitizeText(input.notes, 200),
      now
    );
    return this.getRecurringExpenses().find((r) => r.id === id);
  }
  updateRecurringExpense(id, patch) {
    const existing = this.getRecurringExpenses().find((r) => r.id === id);
    if (!existing) throw new Error("\u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const nextAmount = patch.amount !== void 0 ? roundMoney(Number(patch.amount)) : existing.amount;
    if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
      throw new Error("\u0627\u0644\u0645\u0628\u0644\u063A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.");
    }
    const { paymentSource, treasury } = patch.treasuryId !== void 0 ? this.resolveExpenseTreasuryAndSource(existing.paymentSource, patch.treasuryId) : {
      paymentSource: existing.paymentSource,
      treasury: existing.treasuryId ? this.getTreasuries().find((t) => t.id === existing.treasuryId) || null : null
    };
    this.db.prepare(
      `UPDATE recurring_expenses
         SET title = ?, category = ?, amount = ?, payment_source = ?, treasury_id = ?, treasury_name = ?,
             frequency = ?, next_due_date = ?, active = ?, notes = ?
         WHERE id = ?`
    ).run(
      patch.title !== void 0 ? sanitizeText(patch.title, 120) || existing.title : existing.title,
      patch.category || existing.category,
      nextAmount,
      paymentSource,
      (treasury == null ? void 0 : treasury.id) || null,
      (treasury == null ? void 0 : treasury.name) || existing.treasuryName,
      patch.frequency || existing.frequency,
      patch.nextDueDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.nextDueDate.trim()) ? patch.nextDueDate.trim() : existing.nextDueDate,
      patch.active !== void 0 ? patch.active ? 1 : 0 : existing.active ? 1 : 0,
      patch.notes !== void 0 ? sanitizeText(patch.notes, 200) : existing.notes,
      id
    );
    return this.getRecurringExpenses().find((r) => r.id === id);
  }
  deleteRecurringExpense(id) {
    this.db.prepare("DELETE FROM recurring_expenses WHERE id = ?").run(id);
  }
  executeRecurringExpense(id, actorName, overrideAmount, overrideTreasuryId) {
    const rec = this.getRecurringExpenses().find((r) => r.id === id);
    if (!rec) throw new Error("\u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const finalAmount = overrideAmount !== void 0 && Number.isFinite(Number(overrideAmount)) && Number(overrideAmount) > 0 ? roundMoney(Number(overrideAmount)) : rec.amount;
    const finalTreasuryId = overrideTreasuryId !== void 0 ? overrideTreasuryId : rec.treasuryId;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const nextDue = advanceDueDateIso(rec.nextDueDate, rec.frequency);
    const tx = this.db.transaction(() => {
      const expense2 = this.createExpense({
        title: rec.title,
        category: rec.category,
        amount: finalAmount,
        paymentSource: rec.paymentSource,
        treasuryId: finalTreasuryId,
        receiptRef: `REC-${rec.nextDueDate}`,
        createdAt: now,
        actorName,
        notes: rec.notes || `\u0635\u0631\u0641 \u0645\u0635\u0631\u0648\u0641 \u062F\u0648\u0631\u064A \u0645\u062C\u062F\u0648\u0644 (${rec.frequency})`
      });
      this.db.prepare("UPDATE recurring_expenses SET last_paid_at = ?, next_due_date = ? WHERE id = ?").run(now, nextDue, rec.id);
      return expense2;
    });
    const expense = tx();
    const updatedRec = this.getRecurringExpenses().find((r) => r.id === id);
    return { expense, recurring: updatedRec };
  }
};

// src/server/db/storeDatabase.ts
var IS_SERVERLESS2 = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
var DATA_DIR = IS_SERVERLESS2 ? import_node_path2.default.join(import_node_os2.default.tmpdir(), "tajirpro-data") : import_node_path2.default.resolve(process.cwd(), "data");
var DB_PATH = process.env.SQLITE_PATH ? import_node_path2.default.resolve(process.cwd(), process.env.SQLITE_PATH) : import_node_path2.default.join(DATA_DIR, "tajirpro.db");
var GENESIS_HASH = "0000000000000000000000000000000000000000000000000000000000000000";
function openSqliteDatabase(dbPath) {
  try {
    return new import_better_sqlite3.default(dbPath);
  } catch (primaryErr) {
    const nodeReq = (0, import_node_module.createRequire)("file:///server.cjs");
    const platformArch = `${process.platform}-${process.arch}`;
    const roots = [process.cwd(), "/var/task"];
    try {
      const pkgJsonPath = nodeReq.resolve("better-sqlite3/package.json");
      roots.unshift(import_node_path2.default.resolve(import_node_path2.default.dirname(pkgJsonPath), "..", ".."));
    } catch {
    }
    const candidates = [];
    for (const root of roots) {
      const base = import_node_path2.default.join(root, "node_modules", "better-sqlite3");
      candidates.push(
        import_node_path2.default.join(base, "build", "Release", "better_sqlite3.node"),
        import_node_path2.default.join(base, "prebuilds", `${platformArch}.node`),
        import_node_path2.default.join(base, "prebuilds", `linuxmusl-${process.arch}.node`),
        import_node_path2.default.join(base, "prebuilds", "linux-x64.node")
      );
    }
    for (const candidate of candidates) {
      if (!import_node_fs2.default.existsSync(candidate)) continue;
      try {
        const addon = nodeReq(candidate);
        return new import_better_sqlite3.default(dbPath, { nativeBinding: addon });
      } catch {
        try {
          return new import_better_sqlite3.default(dbPath, { nativeBinding: candidate });
        } catch {
        }
      }
    }
    throw primaryErr;
  }
}
var DEFAULT_PRINT_TEMPLATE = {
  style: "modern_emerald",
  defaultPaperSize: "a4",
  accentColor: "#059669",
  customHeaderNote: "",
  showTaxNumber: true,
  showBarcode: true,
  showSha256Hash: true,
  showCashierName: true,
  showCustomerBalance: true,
  showSignatureLine: true,
  showVatSummary: false
};
var DEFAULT_LOYALTY_CONFIG = {
  enabled: true,
  earnRateEgpPerPoint: 50,
  pointValueEgp: 1,
  minRedeemPoints: 10
};
var DEFAULT_ROLE_PERMISSIONS = {
  owner: {
    pos_sell: true,
    invoice_return: true,
    view_profits_costs: true,
    edit_prices_stock: true,
    view_reports: true,
    manage_partners: true,
    manage_payments: true,
    manage_purchases: true,
    manage_expenses: true,
    manage_settings: true,
    manage_data_xlsx: true,
    manage_security_rbac: true
  },
  manager: {
    pos_sell: true,
    invoice_return: true,
    view_profits_costs: true,
    edit_prices_stock: true,
    view_reports: true,
    manage_partners: true,
    manage_payments: false,
    manage_purchases: true,
    manage_expenses: true,
    manage_settings: true,
    manage_data_xlsx: false,
    manage_security_rbac: false
  },
  cashier: {
    pos_sell: true,
    invoice_return: false,
    view_profits_costs: false,
    edit_prices_stock: false,
    view_reports: false,
    manage_partners: false,
    manage_payments: false,
    manage_purchases: false,
    manage_expenses: false,
    manage_settings: false,
    manage_data_xlsx: false,
    manage_security_rbac: false
  }
};
var StoreDatabase = class {
  constructor() {
    this.failedPinAttempts = /* @__PURE__ */ new Map();
    const dir = import_node_path2.default.dirname(DB_PATH);
    if (!import_node_fs2.default.existsSync(dir)) {
      import_node_fs2.default.mkdirSync(dir, { recursive: true });
    }
    this.db = openSqliteDatabase(DB_PATH);
    try {
      this.db.pragma("journal_mode = WAL");
    } catch {
    }
    this.db.pragma("foreign_keys = ON");
    new SchemaManager(this.db).initialize();
    this.scheduledReportsRepo = new ScheduledReportsRepository(this.db);
    this.quotationsRepo = new QuotationsRepository(this.db, {
      getProductById: (id) => this.getProductById(id),
      getCustomerById: (id) => {
        const c = this.db.prepare("SELECT id, name, phone FROM customers WHERE id = ?").get(id);
        return c || null;
      },
      getActivityId: () => this.getSettings().activityId
    });
    this.equityRepo = new EquityRepository(this.db);
    this.batchRepo = new BatchAndPromotionRepository(this.db);
    this.treasuryExpensesRepo = new TreasuryAndExpensesRepository(this.db);
    this.partnersRepo = new PartnersRepository(this.db, {
      getInvoices: () => this.getInvoices(),
      getPurchaseOrders: () => this.getPurchaseOrders(),
      getTreasuries: () => this.treasuryExpensesRepo.getTreasuries()
    });
    this.purchasesRepo = new PurchasesAndStocktakeRepository(this.db, {
      getSettings: () => this.getSettings(),
      getProductById: (id) => this.getProductById(id),
      getSuppliers: () => this.partnersRepo.getSuppliers(),
      getTreasuries: () => this.treasuryExpensesRepo.getTreasuries(),
      getMovementById: (id) => this.getMovementById(id),
      nextYearlySequenceNumber: (table, col, prefix) => this.nextYearlySequenceNumber(
        table,
        col,
        prefix
      ),
      batchRepo: this.batchRepo
    });
    this.dataExchangeRepo = new DataExchangeRepository(this.db, {
      getSettings: () => this.getSettings(),
      updateStoreSettings: (patch) => this.updateStoreSettings(patch),
      getAllProducts: () => this.getAllProducts(),
      createProduct: (input) => this.createProduct(input),
      updateProductPriceOrInfo: (productId, patch) => this.updateProductPriceOrInfo(
        productId,
        patch
      ),
      getCustomers: () => this.partnersRepo.getCustomers(),
      addCustomer: (input) => this.partnersRepo.addCustomer(input),
      updateCustomer: (id, patch) => this.partnersRepo.updateCustomer(
        id,
        patch
      ),
      getSuppliers: () => this.partnersRepo.getSuppliers(),
      addSupplier: (input) => this.partnersRepo.addSupplier(input),
      updateSupplier: (id, patch) => this.partnersRepo.updateSupplier(
        id,
        patch
      ),
      getTreasuries: () => this.treasuryExpensesRepo.getTreasuries(),
      createExpense: (input) => this.treasuryExpensesRepo.createExpense(input),
      getBatches: () => this.getBatches(),
      getPromotions: () => this.getPromotions(),
      getPriceHistory: () => this.getPriceHistory(),
      getInvoices: () => this.getInvoices(),
      getPurchaseOrders: () => this.purchasesRepo.getPurchaseOrders(),
      getExpenses: () => this.treasuryExpensesRepo.getExpenses(),
      getTransactions: () => this.getTransactions(),
      getMovements: (limit) => this.getMovements(limit),
      getEquityPartners: () => this.getEquityPartners(),
      getEquityDrawings: () => this.getEquityDrawings(),
      getCustomReportPresets: () => this.getCustomReportPresets(),
      getAuditLogs: (limit) => this.getAuditLogs(limit),
      logAudit: (input) => this.logAudit(input)
    });
    this.reportService = new ReportService({
      getInvoices: () => this.getInvoices(),
      getAllProducts: () => this.getAllProducts(),
      getExpenses: () => this.getExpenses(),
      getPurchases: () => this.getPurchaseOrders(),
      getTransactions: () => this.getTransactions(null),
      getCustomers: () => this.getCustomers(),
      getSuppliers: () => this.getSuppliers(),
      getTreasuries: () => this.getTreasuries(),
      getEquityPartners: () => this.equityRepo.listPartners(),
      getEquityDrawings: () => this.equityRepo.listDrawings(void 0, null)
    });
    this.insightsService = new AlertsAndReorderService({
      getInvoices: () => this.getInvoices(),
      getProducts: () => this.getProducts(),
      getAllProducts: () => this.getAllProducts(),
      getCustomers: () => this.getCustomers(),
      getSuppliers: () => this.getSuppliers(),
      getExpiringBatches: (d) => this.batchRepo.getExpiringSoonBatches(d),
      getLastShiftClosure: () => this.getShiftSummary().lastClosure
    });
    this.seedIfEmpty();
    const metaRow = this.db.prepare("SELECT skip_demo_seed FROM store_settings WHERE id = 1").get();
    const skipDemoSeed = Boolean(metaRow == null ? void 0 : metaRow.skip_demo_seed);
    this.ensureDefaultTemplates();
    if (!skipDemoSeed) {
      this.ensureDefaultTreasuries();
      this.ensureMultiActivityDemoInvoices();
      this.ensureDemoPurchasesAndExpenses();
      this.equityRepo.ensureDefaultPartners();
      this.batchRepo.ensureDefaultBatchesAndPromotions();
      this.scheduledReportsRepo.ensureDefaultScheduleIfEmpty();
    }
  }
  nextYearlySequenceNumber(table, column, prefix) {
    const year = (/* @__PURE__ */ new Date()).getFullYear();
    const likePattern = `${prefix}-${year}-%`;
    const rows = this.db.prepare(`SELECT ${column} AS num FROM ${table} WHERE ${column} LIKE ?`).all(likePattern);
    let maxSeq = 1e3;
    const prefixLen = `${prefix}-${year}-`.length;
    for (const r of rows) {
      const parsed = Number.parseInt(String(r.num || "").slice(prefixLen), 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
    return `${prefix}-${year}-${String(maxSeq + 1).padStart(4, "0")}`;
  }
  resolveNormalizedAllocations(inv) {
    if (inv.allocations && inv.allocations.length > 0) {
      return inv.allocations.map((a) => ({
        method: a.method,
        amount: Number(a.amount || 0),
        feeAmount: Number(a.feeAmount || 0)
      }));
    }
    if (inv.paymentMethod !== "split") {
      return [{ method: inv.paymentMethod, amount: inv.grandTotal, feeAmount: 0 }];
    }
    return [];
  }
  ensureDefaultTreasuries() {
    const cnt = this.db.prepare("SELECT COUNT(*) as c FROM treasuries").get();
    if (Number((cnt == null ? void 0 : cnt.c) || 0) > 0) return;
    const payCfg = this.getPaymentConfig();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const ins = this.db.prepare(
      `INSERT INTO treasuries (id, name, type, account_number, current_balance, active, is_default, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`
    );
    ins.run("trs-cash-main", "\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u062F\u0631\u062C \u0627\u0644\u0646\u0642\u062F\u064A \u0627\u0644\u0631\u0626\u064A\u0633\u064A", "cash_drawer", "DRAWER-01", 12500, 1, "\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A\u0629 \u0644\u0644\u0646\u0642\u062F\u064A\u0629 \u0628\u0627\u0644\u0645\u062D\u0644", now);
    ins.run("trs-cash-safe", "\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629", "cash_drawer", "SAFE-02", 35e3, 0, "\u062A\u0648\u0631\u064A\u062F \u0627\u0644\u0641\u0627\u0626\u0636 \u0627\u0644\u064A\u0648\u0645\u064A \u0648\u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A \u0627\u0644\u0643\u0628\u0631\u0649", now);
    ins.run("trs-instapay-1", "\u062D\u0633\u0627\u0628 \u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A \u0627\u0644\u0631\u0626\u064A\u0633\u064A (CIB / QNB)", "instapay", payCfg.instapayIpa || "albaraka.store@instapay", 18400, 1, "\u062A\u062D\u0648\u064A\u0644\u0627\u062A IPA \u0627\u0644\u0628\u0646\u0643\u064A\u0629 \u0627\u0644\u0641\u0648\u0631\u064A\u0629", now);
    ins.run("trs-wallet-1", "\u0645\u062D\u0641\u0638\u0629 \u0641\u0648\u062F\u0627\u0641\u0648\u0646 \u0643\u0627\u0634 \u0627\u0644\u0645\u062D\u0644", "wallet", payCfg.vodafoneCashNumber || "01009876543", 6250, 1, "\u062A\u062D\u0635\u064A\u0644 \u0627\u0644\u0645\u062D\u0627\u0641\u0638 \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0629", now);
    ins.run("trs-bankpos-1", "\u0645\u0627\u0643\u064A\u0646\u0629 \u0627\u0644\u0641\u064A\u0632\u0627 \u0648\u0627\u0644\u0628\u0637\u0627\u0642\u0627\u062A (Paymob)", "bank_pos", payCfg.paymobIntegrationId || "4491208", 9800, 1, "\u0645\u0628\u064A\u0639\u0627\u062A \u0628\u0637\u0627\u0642\u0627\u062A \u0627\u0644\u0627\u0626\u062A\u0645\u0627\u0646 \u0648\u0645\u064A\u0632\u0629", now);
  }
  buildDefaultTemplatesSeed() {
    return [
      {
        id: "tpl-invoice-a4",
        kind: "invoice_a4",
        nameAr: "\u0646\u0645\u0648\u0630\u062C \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0628\u064A\u0639\u0627\u062A \u0636\u0631\u064A\u0628\u064A\u0629 (A4)",
        paperSize: "a4",
        style: "modern_emerald",
        accentColor: "#059669",
        headerTitle: "\u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0628\u064A\u0639\u0627\u062A \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0629 \u0645\u0639\u062A\u0645\u062F\u0629",
        headerSubtitle: "\u0646\u0633\u062E\u0629 \u0627\u0644\u0639\u0645\u064A\u0644 \u2014 \u062A\u0648\u062B\u064A\u0642 \u0633\u0644\u0633\u0644\u0629 \u0627\u0644\u062A\u062C\u0632\u0626\u0629 SHA-256",
        footerNote: "\u0634\u0643\u0631\u0627\u064B \u0644\u062A\u0639\u0627\u0645\u0644\u0643\u0645 \u0645\u0639\u0646\u0627 \u2014 \u0627\u0644\u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u0628\u0627\u0639\u0629 \u062A\u0631\u062F \u0648\u062A\u0633\u062A\u0628\u062F\u0644 \u062E\u0644\u0627\u0644 14 \u064A\u0648\u0645\u0627\u064B",
        showLogo: true,
        showTaxNumber: true,
        showBarcode: true,
        showSplitPayments: true,
        showSignatureLine: true,
        columns: [
          { key: "index", label: "#", visible: true, order: 1, widthPercent: 6 },
          { key: "productName", label: "\u0627\u0644\u0635\u0646\u0641 / \u0627\u0644\u0628\u064A\u0627\u0646", visible: true, order: 2, widthPercent: 38 },
          { key: "unit", label: "\u0627\u0644\u0648\u062D\u062F\u0629", visible: true, order: 3, widthPercent: 12 },
          { key: "quantity", label: "\u0627\u0644\u0643\u0645\u064A\u0629", visible: true, order: 4, widthPercent: 12 },
          { key: "unitPrice", label: "\u0633\u0639\u0631 \u0627\u0644\u0648\u062D\u062F\u0629", visible: true, order: 5, widthPercent: 16 },
          { key: "lineTotal", label: "\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A", visible: true, order: 6, widthPercent: 16 }
        ],
        sampleRows: [
          { index: 1, productName: "\u0623\u0631\u0632 \u0645\u0635\u0631\u064A \u0627\u0644\u0636\u062D\u0649 \u0641\u0627\u062E\u0631 1 \u0643\u062C\u0645", unit: "\u0643\u064A\u0633", quantity: 5, unitPrice: 42, lineTotal: 210 },
          { index: 2, productName: "\u0632\u064A\u062A \u0639\u0628\u0627\u062F \u0634\u0645\u0633 \u0643\u0631\u064A\u0633\u062A\u0627\u0644 1 \u0644\u062A\u0631", unit: "\u0632\u062C\u0627\u062C\u0629", quantity: 2, unitPrice: 92, lineTotal: 184 }
        ],
        xlsxFileName: "template_invoice_a4.xlsx",
        pngFileName: "template_invoice_a4_preview.png"
      },
      {
        id: "tpl-invoice-thermal",
        kind: "invoice_thermal",
        nameAr: "\u0646\u0645\u0648\u0630\u062C \u0625\u064A\u0635\u0627\u0644 \u0643\u0627\u0634\u064A\u0631 \u062D\u0631\u0627\u0631\u064A (80mm)",
        paperSize: "thermal_80mm",
        style: "compact_thermal",
        accentColor: "#0f172a",
        headerTitle: "\u0625\u064A\u0635\u0627\u0644 \u0645\u0628\u064A\u0639\u0627\u062A \u0641\u0648\u0631\u064A",
        headerSubtitle: "\u0646\u0642\u0637\u0629 \u0627\u0644\u0628\u064A\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629",
        footerNote: "\u064A\u0633\u0639\u062F\u0646\u0627 \u062E\u062F\u0645\u062A\u0643\u0645 \u062F\u0627\u0626\u0645\u0627\u064B \u2014 \u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u062D\u062A\u0641\u0627\u0638 \u0628\u0627\u0644\u0625\u064A\u0635\u0627\u0644",
        showLogo: true,
        showTaxNumber: true,
        showBarcode: true,
        showSplitPayments: true,
        showSignatureLine: false,
        columns: [
          { key: "productName", label: "\u0627\u0644\u0635\u0646\u0641", visible: true, order: 1, widthPercent: 52 },
          { key: "quantity", label: "\u0627\u0644\u0643\u0645\u064A\u0629", visible: true, order: 2, widthPercent: 18 },
          { key: "lineTotal", label: "\u0627\u0644\u0642\u064A\u0645\u0629", visible: true, order: 3, widthPercent: 30 }
        ],
        sampleRows: [
          { productName: "\u0644\u0628\u0646 \u062C\u0647\u064A\u0646\u0629 \u0643\u0627\u0645\u0644 \u0627\u0644\u062F\u0633\u0645", quantity: "3 \xD7 42", lineTotal: 126 },
          { productName: "\u062C\u0628\u0646\u0629 \u0639\u0628\u0648\u0631 \u0644\u0627\u0646\u062F 500\u062C\u0645", quantity: "2 \xD7 48", lineTotal: 96 }
        ],
        xlsxFileName: "template_receipt_80mm.xlsx",
        pngFileName: "template_receipt_80mm_preview.png"
      },
      {
        id: "tpl-sales-report",
        kind: "sales_report",
        nameAr: "\u0646\u0645\u0648\u0630\u062C \u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u0628\u064A\u0639\u0627\u062A \u0648\u0635\u0627\u0641\u064A \u0627\u0644\u0623\u0631\u0628\u0627\u062D",
        paperSize: "a4",
        style: "executive_slate",
        accentColor: "#0284c7",
        headerTitle: "\u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u062A\u062D\u0644\u064A\u0644\u064A \u0644\u0644\u0645\u0628\u064A\u0639\u0627\u062A \u0648\u0627\u0644\u0623\u0631\u0628\u0627\u062D \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u064A\u0629",
        headerSubtitle: "\u062D\u0633\u0627\u0628 \u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u0648\u0642\u062A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u062F\u0642\u0629 \u0645\u0627\u0644\u064A\u0629 \u0643\u0627\u0645\u0644\u0629",
        footerNote: "\u062A\u0642\u0631\u064A\u0631 \u0625\u062F\u0627\u0631\u064A \u0645\u0639\u062A\u0645\u062F \u2014 \u062A\u0627\u062C\u0631 \u0628\u0631\u0648 ERP",
        showLogo: true,
        showTaxNumber: true,
        showBarcode: false,
        showSplitPayments: true,
        showSignatureLine: true,
        columns: [
          { key: "productName", label: "\u0627\u0633\u0645 \u0627\u0644\u0635\u0646\u0641", visible: true, order: 1, widthPercent: 32 },
          { key: "qtySold", label: "\u0627\u0644\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u0628\u0627\u0639\u0629", visible: true, order: 2, widthPercent: 16 },
          { key: "revenue", label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0645\u0628\u064A\u0639\u0627\u062A", visible: true, order: 3, widthPercent: 18 },
          { key: "cost", label: "\u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u064A\u0629", visible: true, order: 4, widthPercent: 18 },
          { key: "profit", label: "\u0635\u0627\u0641\u064A \u0627\u0644\u0631\u0628\u062D", visible: true, order: 5, widthPercent: 16 }
        ],
        sampleRows: [
          { productName: "\u0644\u0628\u0646 \u062C\u0647\u064A\u0646\u0629 1 \u0644\u062A\u0631", qtySold: 42, revenue: 1764, cost: 1470, profit: 294 },
          { productName: "\u0623\u0631\u0632 \u0627\u0644\u0636\u062D\u0649 1 \u0643\u062C\u0645", qtySold: 65, revenue: 2730, cost: 2210, profit: 520 }
        ],
        xlsxFileName: "template_sales_profit_report.xlsx",
        pngFileName: "template_sales_profit_preview.png"
      },
      {
        id: "tpl-inventory-report",
        kind: "inventory_report",
        nameAr: "\u0646\u0645\u0648\u0630\u062C \u062A\u0642\u0631\u064A\u0631 \u062C\u0631\u062F \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0648\u0627\u0644\u0646\u0648\u0627\u0642\u0635",
        paperSize: "a4",
        style: "classic_bordered",
        accentColor: "#d97706",
        headerTitle: "\u062A\u0642\u0631\u064A\u0631 \u062A\u0642\u064A\u064A\u0645 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0648\u062D\u0627\u0644\u0629 \u0627\u0644\u0646\u0648\u0627\u0642\u0635",
        headerSubtitle: "\u062C\u0631\u062F \u0641\u0639\u0644\u064A \u0628\u0627\u0644\u0643\u0645\u064A\u0627\u062A \u0648\u062A\u0642\u064A\u064A\u0645 \u0628\u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u0648\u0627\u0644\u0628\u064A\u0639",
        footerNote: "\u064A\u0631\u062C\u0649 \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u062A\u064A \u0628\u0644\u063A\u062A \u062D\u062F \u0627\u0644\u0637\u0644\u0628 \u0642\u0628\u0644 \u0646\u0641\u0627\u062F \u0627\u0644\u0631\u0635\u064A\u062F",
        showLogo: true,
        showTaxNumber: false,
        showBarcode: true,
        showSplitPayments: false,
        showSignatureLine: true,
        columns: [
          { key: "sku", label: "\u0627\u0644\u0643\u0648\u062F / SKU", visible: true, order: 1, widthPercent: 16 },
          { key: "name", label: "\u0627\u0633\u0645 \u0627\u0644\u0635\u0646\u0641", visible: true, order: 2, widthPercent: 34 },
          { key: "stockQty", label: "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u062D\u0627\u0644\u064A", visible: true, order: 3, widthPercent: 16 },
          { key: "costValue", label: "\u0642\u064A\u0645\u0629 \u0627\u0644\u062A\u0643\u0644\u0641\u0629", visible: true, order: 4, widthPercent: 17 },
          { key: "status", label: "\u062D\u0627\u0644\u0629 \u0627\u0644\u0645\u062E\u0632\u0648\u0646", visible: true, order: 5, widthPercent: 17 }
        ],
        sampleRows: [
          { sku: "GRC-001", name: "\u0644\u0628\u0646 \u062C\u0647\u064A\u0646\u0629 1 \u0644\u062A\u0631", stockQty: 48, costValue: 1680, status: "\u0645\u062A\u0648\u0641\u0631" },
          { sku: "GRC-008", name: "\u0639\u0635\u064A\u0631 \u0628\u064A\u062A\u064A \u0645\u0627\u0646\u062C\u0648", stockQty: 4, costValue: 96, status: "\u0646\u0627\u0642\u0635 (\u062D\u062F \u0627\u0644\u0637\u0644\u0628)" }
        ],
        xlsxFileName: "template_inventory_report.xlsx",
        pngFileName: "template_inventory_preview.png"
      },
      {
        id: "tpl-expenses-report",
        kind: "expenses_report",
        nameAr: "\u0646\u0645\u0648\u0630\u062C \u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A\u0629",
        paperSize: "a4",
        style: "modern_emerald",
        accentColor: "#e11d48",
        headerTitle: "\u0628\u064A\u0627\u0646 \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A\u0629 \u0648\u0633\u062D\u0648\u0628\u0627\u062A \u0627\u0644\u062E\u0632\u0627\u0626\u0646",
        headerSubtitle: "\u0645\u062A\u0627\u0628\u0639\u0629 \u0643\u0627\u0641\u0629 \u0628\u0646\u0648\u062F \u0627\u0644\u0635\u0631\u0641 \u0627\u0644\u0625\u062F\u0627\u0631\u064A\u0629 \u0648\u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A\u0629",
        footerNote: "\u0645\u0639\u062A\u0645\u062F \u0644\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u062F\u0648\u0631\u064A\u0629 \u2014 \u0642\u0633\u0645 \u0627\u0644\u062D\u0633\u0627\u0628\u0627\u062A",
        showLogo: true,
        showTaxNumber: false,
        showBarcode: false,
        showSplitPayments: true,
        showSignatureLine: true,
        columns: [
          { key: "title", label: "\u0628\u064A\u0627\u0646 \u0627\u0644\u0645\u0635\u0631\u0648\u0641", visible: true, order: 1, widthPercent: 36 },
          { key: "category", label: "\u0627\u0644\u062A\u0635\u0646\u064A\u0641", visible: true, order: 2, widthPercent: 20 },
          { key: "source", label: "\u0627\u0644\u062E\u0632\u064A\u0646\u0629 / \u062C\u0647\u0629 \u0627\u0644\u0635\u0631\u0641", visible: true, order: 3, widthPercent: 24 },
          { key: "amount", label: "\u0627\u0644\u0645\u0628\u0644\u063A", visible: true, order: 4, widthPercent: 20 }
        ],
        sampleRows: [
          { title: "\u0641\u0627\u062A\u0648\u0631\u0629 \u0643\u0647\u0631\u0628\u0627\u0621 \u0627\u0644\u0645\u062D\u0644", category: "\u0645\u0631\u0627\u0641\u0642 \u0648\u0643\u0647\u0631\u0628\u0627\u0621", source: "\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u062F\u0631\u062C \u0627\u0644\u0631\u0626\u064A\u0633\u064A", amount: 420 },
          { title: "\u0645\u0642\u062F\u0645 \u0625\u064A\u062C\u0627\u0631 \u0627\u0644\u0634\u0647\u0631", category: "\u0625\u064A\u062C\u0627\u0631", source: "\u062D\u0633\u0627\u0628 \u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A", amount: 4500 }
        ],
        xlsxFileName: "template_expenses_report.xlsx",
        pngFileName: "template_expenses_preview.png"
      },
      {
        id: "tpl-partner-statement",
        kind: "partner_statement",
        nameAr: "\u0646\u0645\u0648\u0630\u062C \u0643\u0634\u0641 \u062D\u0633\u0627\u0628 \u0639\u0645\u064A\u0644 / \u0645\u0648\u0631\u062F (A4)",
        paperSize: "a4",
        style: "executive_slate",
        accentColor: "#4f46e5",
        headerTitle: "\u0643\u0634\u0641 \u062D\u0633\u0627\u0628 \u062A\u0641\u0635\u064A\u0644\u064A \u0628\u0627\u0644\u0645\u0639\u0627\u0645\u0644\u0627\u062A \u0648\u0627\u0644\u0623\u0631\u0635\u062F\u0629",
        headerSubtitle: "\u0628\u064A\u0627\u0646 \u0632\u0645\u0646\u064A \u0628\u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631 \u0648\u0627\u0644\u062F\u0641\u0639\u0627\u062A \u0648\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u062E\u062A\u0627\u0645\u064A",
        footerNote: "\u064A\u0631\u062C\u0649 \u0645\u0637\u0627\u0628\u0642\u0629 \u0627\u0644\u0631\u0635\u064A\u062F \u0648\u0625\u062E\u0637\u0627\u0631 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0628\u0623\u064A \u0645\u0644\u0627\u062D\u0638\u0627\u062A \u062E\u0644\u0627\u0644 7 \u0623\u064A\u0627\u0645",
        showLogo: true,
        showTaxNumber: true,
        showBarcode: false,
        showSplitPayments: true,
        showSignatureLine: true,
        columns: [
          { key: "date", label: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E", visible: true, order: 1, widthPercent: 18 },
          { key: "reference", label: "\u0627\u0644\u0645\u0631\u062C\u0639", visible: true, order: 2, widthPercent: 18 },
          { key: "description", label: "\u0627\u0644\u0628\u064A\u0627\u0646 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A", visible: true, order: 3, widthPercent: 34 },
          { key: "debit", label: "\u0645\u062F\u064A\u0646 (+)", visible: true, order: 4, widthPercent: 15 },
          { key: "credit", label: "\u062F\u0627\u0626\u0646 (-)", visible: true, order: 5, widthPercent: 15 }
        ],
        sampleRows: [
          { date: "2026-11-15", reference: "INV-2026-1005", description: "\u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0628\u064A\u0639\u0627\u062A \u0622\u062C\u0644", debit: 872, credit: 0 },
          { date: "2026-11-16", reference: "IPA-44012", description: "\u0633\u062F\u0627\u062F \u062F\u0641\u0639\u0629 \u0639\u0628\u0631 \u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A", debit: 0, credit: 400 }
        ],
        xlsxFileName: "template_partner_statement.xlsx",
        pngFileName: "template_partner_statement_preview.png"
      },
      {
        id: "tpl-partner-itemized-statement",
        kind: "partner_statement_itemized",
        nameAr: "\u0646\u0645\u0648\u0630\u062C \u0643\u0634\u0641 \u062D\u0633\u0627\u0628 \u0639\u0645\u064A\u0644 / \u0645\u0648\u0631\u062F \u0628\u0627\u0644\u0623\u0635\u0646\u0627\u0641 (A4)",
        paperSize: "a4",
        style: "modern_emerald",
        accentColor: "#0f766e",
        headerTitle: "\u0643\u0634\u0641 \u062D\u0633\u0627\u0628 \u062A\u0641\u0635\u064A\u0644\u064A \u0628\u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0648\u0627\u0644\u0643\u0645\u064A\u0627\u062A \u0648\u0627\u0644\u0623\u0633\u0639\u0627\u0631",
        headerSubtitle: "\u0628\u064A\u0627\u0646 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631 \u0648\u0627\u0644\u062A\u0648\u0631\u064A\u062F\u0627\u062A \u0648\u0645\u0634\u062A\u0645\u0644\u0627\u062A \u0643\u0644 \u0645\u0633\u062A\u0646\u062F \u0648\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u062A\u0631\u0627\u0643\u0645\u064A",
        footerNote: "\u0643\u0634\u0641 \u062D\u0633\u0627\u0628 \u062A\u0641\u0635\u064A\u0644\u064A \u0645\u0639\u062A\u0645\u062F \u0628\u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u2014 \u064A\u0631\u062C\u0649 \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0643\u0645\u064A\u0627\u062A \u0648\u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0648\u0625\u062E\u0637\u0627\u0631 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u062E\u0644\u0627\u0644 7 \u0623\u064A\u0627\u0645",
        showLogo: true,
        showTaxNumber: true,
        showBarcode: false,
        showSplitPayments: true,
        showSignatureLine: true,
        columns: [
          { key: "date", label: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E", visible: true, order: 1, widthPercent: 14 },
          { key: "reference", label: "\u0627\u0644\u0645\u0633\u062A\u0646\u062F", visible: true, order: 2, widthPercent: 14 },
          { key: "productName", label: "\u0627\u0644\u0635\u0646\u0641 / \u0627\u0644\u0628\u064A\u0627\u0646", visible: true, order: 3, widthPercent: 28 },
          { key: "unit", label: "\u0627\u0644\u0648\u062D\u062F\u0629", visible: true, order: 4, widthPercent: 10 },
          { key: "qty", label: "\u0627\u0644\u0643\u0645\u064A\u0629", visible: true, order: 5, widthPercent: 10 },
          { key: "unitPrice", label: "\u0627\u0644\u0633\u0639\u0631", visible: true, order: 6, widthPercent: 12 },
          { key: "lineTotal", label: "\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A", visible: true, order: 7, widthPercent: 12 }
        ],
        sampleRows: [
          {
            date: "2026-11-15",
            reference: "INV-2026-1005",
            productName: "\u0623\u0631\u0632 \u0645\u0635\u0631\u064A \u0645\u0645\u062A\u0627\u0632 5 \u0643\u062C\u0645",
            unit: "\u0634\u0643\u0627\u0631\u0629",
            qty: 4,
            unitPrice: 185,
            lineTotal: 740
          },
          {
            date: "2026-11-15",
            reference: "INV-2026-1005",
            productName: "\u0632\u064A\u062A \u0639\u0628\u0627\u062F \u0634\u0645\u0633 2.2 \u0644\u062A\u0631",
            unit: "\u0632\u062C\u0627\u062C\u0629",
            qty: 1,
            unitPrice: 132,
            lineTotal: 132
          },
          {
            date: "2026-11-16",
            reference: "IPA-44012",
            productName: "\u0633\u062F\u0627\u062F \u062F\u0641\u0639\u0629 \u0646\u0642\u062F\u064A / \u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A",
            unit: "\u2014",
            qty: "\u2014",
            unitPrice: "\u2014",
            lineTotal: -400
          }
        ],
        xlsxFileName: "template_partner_itemized_statement.xlsx",
        pngFileName: "template_partner_itemized_statement_preview.png"
      }
    ];
  }
  ensureDefaultTemplates() {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const ins = this.db.prepare(
      `INSERT OR IGNORE INTO document_templates (
        id, kind, name_ar, paper_size, style, accent_color, header_title, header_subtitle, footer_note,
        show_logo, show_tax_number, show_barcode, show_split_payments, show_signature_line,
        columns_json, sample_rows_json, preview_png_data_url, xlsx_file_name, png_file_name, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)`
    );
    for (const tpl of this.buildDefaultTemplatesSeed()) {
      ins.run(
        tpl.id,
        tpl.kind,
        tpl.nameAr,
        tpl.paperSize,
        tpl.style,
        tpl.accentColor,
        tpl.headerTitle,
        tpl.headerSubtitle,
        tpl.footerNote,
        tpl.showLogo ? 1 : 0,
        tpl.showTaxNumber ? 1 : 0,
        tpl.showBarcode ? 1 : 0,
        tpl.showSplitPayments ? 1 : 0,
        tpl.showSignatureLine ? 1 : 0,
        JSON.stringify(tpl.columns),
        JSON.stringify(tpl.sampleRows),
        tpl.xlsxFileName,
        tpl.pngFileName,
        now
      );
    }
  }
  getTemplates() {
    const rows = this.db.prepare("SELECT * FROM document_templates ORDER BY id ASC").all();
    return rows.map((r) => ({
      id: String(r.id),
      kind: String(r.kind),
      nameAr: String(r.name_ar),
      paperSize: String(r.paper_size),
      style: String(r.style),
      accentColor: String(r.accent_color),
      headerTitle: String(r.header_title),
      headerSubtitle: String(r.header_subtitle),
      footerNote: String(r.footer_note),
      showLogo: Boolean(r.show_logo),
      showTaxNumber: Boolean(r.show_tax_number),
      showBarcode: Boolean(r.show_barcode),
      showSplitPayments: Boolean(r.show_split_payments),
      showSignatureLine: Boolean(r.show_signature_line),
      columns: JSON.parse(String(r.columns_json || "[]")),
      sampleRows: JSON.parse(String(r.sample_rows_json || "[]")),
      previewPngDataUrl: String(r.preview_png_data_url || ""),
      xlsxFileName: String(r.xlsx_file_name),
      pngFileName: String(r.png_file_name),
      updatedAt: String(r.updated_at)
    }));
  }
  saveTemplate(id, patch) {
    const existing = this.getTemplates().find((t) => t.id === id);
    if (!existing) throw new Error("\u0646\u0645\u0648\u0630\u062C \u0627\u0644\u0637\u0628\u0627\u0639\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const merged = {
      ...existing,
      ...patch,
      id: existing.id,
      columns: Array.isArray(patch.columns) ? patch.columns : existing.columns,
      sampleRows: Array.isArray(patch.sampleRows) ? patch.sampleRows : existing.sampleRows,
      updatedAt: now
    };
    this.db.prepare(
      `UPDATE document_templates SET
          name_ar = ?, paper_size = ?, style = ?, accent_color = ?, header_title = ?, header_subtitle = ?, footer_note = ?,
          show_logo = ?, show_tax_number = ?, show_barcode = ?, show_split_payments = ?, show_signature_line = ?,
          columns_json = ?, sample_rows_json = ?, preview_png_data_url = ?, xlsx_file_name = ?, png_file_name = ?, updated_at = ?
         WHERE id = ?`
    ).run(
      merged.nameAr,
      merged.paperSize,
      merged.style,
      merged.accentColor,
      merged.headerTitle,
      merged.headerSubtitle,
      merged.footerNote,
      merged.showLogo ? 1 : 0,
      merged.showTaxNumber ? 1 : 0,
      merged.showBarcode ? 1 : 0,
      merged.showSplitPayments ? 1 : 0,
      merged.showSignatureLine ? 1 : 0,
      JSON.stringify(merged.columns),
      JSON.stringify(merged.sampleRows),
      merged.previewPngDataUrl,
      merged.xlsxFileName,
      merged.pngFileName,
      now,
      id
    );
    return this.getTemplates().find((t) => t.id === id);
  }
  seedIfEmpty() {
    const existing = this.db.prepare("SELECT id FROM store_settings WHERE id = 1").get();
    if (existing) return;
    const now = /* @__PURE__ */ new Date();
    const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1e3).toISOString();
    const daysAgo = (d, hourOffset = 14) => {
      const dt = new Date(now.getTime() - d * 24 * 3600 * 1e3);
      dt.setHours(hourOffset, 20, 0, 0);
      return dt.toISOString();
    };
    const defaultStoreName = "\u0623\u0633\u0648\u0627\u0642 \u0627\u0644\u0628\u0631\u0643\u0629 \u0627\u0644\u062D\u062F\u064A\u062B\u0629";
    const trialLicense = issueSignedLicenseKey({
      storeName: defaultStoreName,
      tier: "pro",
      durationDays: 30,
      maxTerminals: 5
    });
    const defaultPaymentConfig = {
      instapayIpa: process.env.INSTAPAY_DEFAULT_IPA || "albaraka.store@instapay",
      instapayEnabled: true,
      vodafoneCashNumber: process.env.VODAFONE_CASH_MERCHANT_NUMBER || "01009876543",
      walletEnabled: true,
      paymobConfigured: true,
      paymobIntegrationId: process.env.PAYMOB_INTEGRATION_ID || "4491208",
      fawryMerchantCode: process.env.FAWRY_MERCHANT_CODE || "77000018291",
      fawryConfigured: true,
      cardFeePercent: 1.5
    };
    const defaultMysqlConfig = {
      host: process.env.MYSQL_HOST || "127.0.0.1",
      port: Number(process.env.MYSQL_PORT || 3306),
      database: process.env.MYSQL_DATABASE || "tajirpro_pos_demo",
      user: process.env.MYSQL_USER || "tajirpro_demo",
      connected: false
    };
    const runSeed = this.db.transaction(() => {
      this.db.prepare(
        `INSERT INTO store_settings (id, store_name, activity_id, phone, address, tax_number, receipt_footer, license_key, payment_config_json, mysql_config_json, role_permissions_json)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        defaultStoreName,
        "grocery",
        "01012345678",
        "\u0634\u0627\u0631\u0639 \u0641\u064A\u0635\u0644 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u060C \u0627\u0644\u062C\u064A\u0632\u0629",
        "310-482-991",
        "\u0634\u0643\u0631\u0627\u064B \u0644\u062A\u0639\u0627\u0645\u0644\u0643\u0645 \u0645\u0639\u0646\u0627 \u2014 \u0627\u0644\u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u0628\u0627\u0639\u0629 \u062A\u0631\u062F \u0648\u062A\u0633\u062A\u0628\u062F\u0644 \u062E\u0644\u0627\u0644 14 \u064A\u0648\u0645\u0627\u064B",
        trialLicense,
        JSON.stringify(defaultPaymentConfig),
        JSON.stringify(defaultMysqlConfig),
        JSON.stringify(DEFAULT_ROLE_PERMISSIONS)
      );
      const insertStaff = this.db.prepare(
        `INSERT INTO staff_users (id, name, role, pin_hash, active, last_login_at) VALUES (?, ?, ?, ?, 1, ?)`
      );
      insertStaff.run("usr-owner", "\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0627\u0644\u0643)", "owner", hashPin("1234"), hoursAgo(1));
      insertStaff.run("usr-manager", "\u0645\u062D\u0645\u0648\u062F \u062D\u0633\u0646 (\u0645\u062F\u064A\u0631 \u0627\u0644\u0641\u0631\u0639)", "manager", hashPin("2222"), hoursAgo(5));
      insertStaff.run("usr-cashier", "\u0633\u0627\u0631\u0629 \u0625\u0628\u0631\u0627\u0647\u064A\u0645 (\u0643\u0627\u0634\u064A\u0631)", "cashier", hashPin("1111"), hoursAgo(2));
      const insertSupplier = this.db.prepare(
        `INSERT INTO suppliers (id, name, phone, category, balance_due, last_supply_at) VALUES (?, ?, ?, ?, ?, ?)`
      );
      insertSupplier.run("sup-1", "\u0634\u0631\u0643\u0629 \u0627\u0644\u0646\u064A\u0644 \u0644\u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u0623\u063A\u0630\u064A\u0629", "01122334455", "\u0623\u0644\u0628\u0627\u0646 \u0648\u0645\u0648\u0627\u062F \u063A\u0630\u0627\u0626\u064A\u0629", 4200, daysAgo(1, 10));
      insertSupplier.run("sup-2", "\u0645\u0624\u0633\u0633\u0629 \u0627\u0644\u062F\u0644\u062A\u0627 \u0644\u0644\u062A\u062C\u0627\u0631\u0629 \u0648\u0627\u0644\u062A\u0648\u0631\u064A\u062F\u0627\u062A", "01288776655", "\u0632\u064A\u0648\u062A \u0648\u0645\u0646\u0638\u0641\u0627\u062A", 1850, daysAgo(3, 11));
      const insertCustomer = this.db.prepare(
        `INSERT INTO customers (id, name, phone, balance_due, total_purchases, last_purchase_at) VALUES (?, ?, ?, ?, ?, ?)`
      );
      insertCustomer.run("cust-1", "\u0627\u0644\u062D\u0627\u062C \u0645\u0635\u0637\u0641\u0649 \u0639\u0628\u062F \u0627\u0644\u0631\u062D\u0645\u0646", "01066554433", 380, 2450, daysAgo(1, 18));
      insertCustomer.run("cust-2", "\u0645\u0637\u0628\u062E \u0627\u0644\u0647\u0646\u0627 \u0644\u0644\u0645\u0623\u0643\u0648\u0644\u0627\u062A", "01144556677", 920, 6840, hoursAgo(3));
      insertCustomer.run("cust-3", "\u0623\u0633\u062A\u0627\u0630\u0629 \u0646\u0647\u0649 \u0639\u0627\u062F\u0644", "01233445566", 0, 1290, daysAgo(2, 16));
      const insertProduct = this.db.prepare(
        `INSERT INTO products (id, sku, barcode, name, category, unit, attribute_value, activity_id, current_cost_price, current_sale_price, half_wholesale_price, wholesale_price, stock_qty, min_stock_alert, max_stock_limit, supplier_id, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const actId of Object.keys(ACTIVITY_SEED_PRODUCTS)) {
        const list = ACTIVITY_SEED_PRODUCTS[actId];
        list.forEach((p, idx) => {
          const id = `prd-${actId}-${idx + 1}`;
          const maxLimit = Math.max(p.minStockAlert * 4, Math.round(p.stockQty * 0.9));
          const halfWholesale = Number(Math.max(p.costPrice, p.salePrice * 0.94).toFixed(2));
          const wholesale = Number(Math.max(p.costPrice, p.salePrice * 0.88).toFixed(2));
          insertProduct.run(
            id,
            p.sku,
            p.barcode,
            p.name,
            p.category,
            p.unit,
            p.attributeValue,
            actId,
            p.costPrice,
            p.salePrice,
            halfWholesale,
            wholesale,
            p.stockQty,
            p.minStockAlert,
            // Intentionally make item #7 overstock (80 > max 50) and item #2 near/above max so overstock report shows real rows
            idx === 6 ? 50 : maxLimit + 15,
            idx % 2 === 0 ? "sup-1" : "sup-2",
            hoursAgo(2)
          );
        });
      }
      this.db.prepare(
        `INSERT INTO product_price_history (id, product_id, product_name, old_cost_price, new_cost_price, old_sale_price, new_sale_price, changed_by, reason, changed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        "ph-seed-1",
        "prd-grocery-3",
        "\u0632\u064A\u062A \u0639\u0628\u0627\u062F \u0634\u0645\u0633 \u0643\u0631\u064A\u0633\u062A\u0627\u0644",
        65,
        78,
        78,
        92,
        "\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0627\u0644\u0643)",
        "\u062A\u062D\u062F\u064A\u062B \u0633\u0639\u0631 \u0627\u0644\u062A\u0648\u0631\u064A\u062F \u0645\u0646 \u0634\u0631\u0643\u0629 \u0627\u0644\u062F\u0644\u062A\u0627",
        daysAgo(1, 9)
      );
      this.db.prepare(
        `INSERT INTO product_price_history (id, product_id, product_name, old_cost_price, new_cost_price, old_sale_price, new_sale_price, changed_by, reason, changed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        "ph-seed-2",
        "prd-grocery-1",
        "\u0644\u0628\u0646 \u062C\u0647\u064A\u0646\u0629 \u0643\u0627\u0645\u0644 \u0627\u0644\u062F\u0633\u0645",
        35,
        39,
        42,
        46,
        "\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0627\u0644\u0643)",
        "\u062A\u0639\u062F\u064A\u0644 \u062A\u0633\u0639\u064A\u0631 \u0645\u0646\u062A\u062C\u0627\u062A \u0627\u0644\u0623\u0644\u0628\u0627\u0646 \u0627\u0644\u062C\u062F\u064A\u062F",
        daysAgo(2, 10)
      );
      let prevHash = GENESIS_HASH;
      const seedInvoice = (spec) => {
        let subtotal = 0;
        let totalCost = 0;
        let discountTotal = 0;
        const computedItems = spec.items.map((it, i) => {
          const disc = it.discount || 0;
          const gross = it.salePrice * it.qty;
          const lineTotal = Number((gross - disc).toFixed(2));
          const lineCost = Number((it.costAtSale * it.qty).toFixed(2));
          const lineProfit = Number((lineTotal - lineCost).toFixed(2));
          subtotal += gross;
          discountTotal += disc;
          totalCost += lineCost;
          return {
            id: `${spec.id}-item-${i + 1}`,
            ...it,
            discount: disc,
            lineTotal,
            lineProfit
          };
        });
        const grandTotal = Number((subtotal - discountTotal).toFixed(2));
        const totalProfit = Number((grandTotal - totalCost).toFixed(2));
        const rowHash = computeInvoiceChainHash({
          id: spec.id,
          invoiceNumber: spec.invoiceNumber,
          createdAt: spec.createdAt,
          grandTotal,
          totalCostAtSale: totalCost,
          totalProfit,
          status: "completed",
          prevHash
        });
        this.db.prepare(
          `INSERT INTO invoices (id, invoice_number, activity_id, created_at, cashier_name, terminal_name, customer_id, customer_name, payment_method, payment_ref, subtotal, discount_total, grand_total, total_cost_at_sale, total_profit, paid_amount, change_amount, status, notes, prev_hash, row_hash)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', '', ?, ?)`
        ).run(
          spec.id,
          spec.invoiceNumber,
          spec.activityId,
          spec.createdAt,
          spec.cashierName,
          "\u0643\u0627\u0634\u064A\u0631 1 - \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
          spec.customerId,
          spec.customerName,
          spec.paymentMethod,
          spec.paymentRef,
          subtotal,
          discountTotal,
          grandTotal,
          totalCost,
          totalProfit,
          spec.paymentMethod === "credit" ? 0 : grandTotal,
          0,
          prevHash,
          rowHash
        );
        const insItem = this.db.prepare(
          `INSERT INTO invoice_items (id, invoice_id, product_id, product_name, activity_id, unit, quantity, unit_cost_at_sale, unit_sale_price, discount_amount, line_total, line_profit)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const it of computedItems) {
          insItem.run(
            it.id,
            spec.id,
            it.productId,
            it.productName,
            spec.activityId,
            it.unit,
            it.qty,
            it.costAtSale,
            it.salePrice,
            it.discount,
            it.lineTotal,
            it.lineProfit
          );
        }
        const fee = spec.paymentMethod === "card" ? Number((grandTotal * 0.015).toFixed(2)) : 0;
        const providerMap = {
          cash: "\u062F\u0631\u062C \u0627\u0644\u0646\u0642\u062F\u064A\u0629",
          instapay: "\u0634\u0628\u0643\u0629 \u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A (InstaPay)",
          vodafone_cash: "\u0641\u0648\u062F\u0627\u0641\u0648\u0646 \u0643\u0627\u0634",
          card: "\u0645\u0627\u0643\u064A\u0646\u0629 \u0627\u0644\u062F\u0641\u0639 (Paymob / Visa)",
          credit: "\u062D\u0633\u0627\u0628 \u0639\u0645\u064A\u0644 \u0622\u062C\u0644",
          split: "\u062F\u0641\u0639 \u0645\u0642\u0633\u0651\u0645 (\u062E\u0632\u0627\u0626\u0646 \u0645\u062A\u0639\u062F\u062F\u0629)"
        };
        this.db.prepare(
          `INSERT INTO payment_transactions (id, invoice_id, invoice_number, method, provider, amount, fee_amount, net_amount, reference_code, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `tx-${spec.id}`,
          spec.id,
          spec.invoiceNumber,
          spec.paymentMethod,
          providerMap[spec.paymentMethod],
          grandTotal,
          fee,
          Number((grandTotal - fee).toFixed(2)),
          spec.paymentRef,
          spec.paymentMethod === "credit" ? "pending" : "settled",
          spec.createdAt
        );
        prevHash = rowHash;
      };
      seedInvoice({
        id: "inv-1000",
        invoiceNumber: "INV-2026-1000",
        activityId: "grocery",
        createdAt: daysAgo(35, 16),
        cashierName: "\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0627\u0644\u0643)",
        customerId: null,
        customerName: "\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639",
        paymentMethod: "cash",
        paymentRef: "",
        items: [
          {
            productId: "prd-grocery-3",
            productName: "\u0632\u064A\u062A \u0639\u0628\u0627\u062F \u0634\u0645\u0633 \u0643\u0631\u064A\u0633\u062A\u0627\u0644",
            unit: "\u0644\u062A\u0631",
            qty: 5,
            costAtSale: 65,
            salePrice: 78
          },
          {
            productId: "prd-grocery-2",
            productName: "\u0623\u0631\u0632 \u0645\u0635\u0631\u064A \u0627\u0644\u0636\u062D\u0649 \u0641\u0627\u062E\u0631",
            unit: "\u0643\u064A\u0644\u0648",
            qty: 15,
            costAtSale: 32,
            salePrice: 40
          }
        ]
      });
      seedInvoice({
        id: "inv-1001",
        invoiceNumber: "INV-2026-1001",
        activityId: "grocery",
        createdAt: daysAgo(3, 15),
        cashierName: "\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0627\u0644\u0643)",
        customerId: "cust-3",
        customerName: "\u0623\u0633\u062A\u0627\u0630\u0629 \u0646\u0647\u0649 \u0639\u0627\u062F\u0644",
        paymentMethod: "cash",
        paymentRef: "",
        items: [
          {
            productId: "prd-grocery-3",
            productName: "\u0632\u064A\u062A \u0639\u0628\u0627\u062F \u0634\u0645\u0633 \u0643\u0631\u064A\u0633\u062A\u0627\u0644",
            unit: "\u0644\u062A\u0631",
            qty: 3,
            costAtSale: 65,
            salePrice: 78
          },
          {
            productId: "prd-grocery-1",
            productName: "\u0644\u0628\u0646 \u062C\u0647\u064A\u0646\u0629 \u0643\u0627\u0645\u0644 \u0627\u0644\u062F\u0633\u0645",
            unit: "\u0644\u062A\u0631",
            qty: 4,
            costAtSale: 35,
            salePrice: 42
          }
        ]
      });
      seedInvoice({
        id: "inv-1002",
        invoiceNumber: "INV-2026-1002",
        activityId: "grocery",
        createdAt: daysAgo(2, 19),
        cashierName: "\u0633\u0627\u0631\u0629 \u0625\u0628\u0631\u0627\u0647\u064A\u0645 (\u0643\u0627\u0634\u064A\u0631)",
        customerId: null,
        customerName: "\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639",
        paymentMethod: "instapay",
        paymentRef: "IPA-9928410",
        items: [
          {
            productId: "prd-grocery-6",
            productName: "\u0645\u0633\u062D\u0648\u0642 \u063A\u0633\u064A\u0644 \u0623\u0631\u064A\u0627\u0644 \u0623\u0648\u062A\u0648\u0645\u0627\u062A\u064A\u0643",
            unit: "\u0639\u0644\u0628\u0629",
            qty: 2,
            costAtSale: 165,
            salePrice: 198
          },
          {
            productId: "prd-grocery-5",
            productName: "\u0634\u0627\u064A \u0627\u0644\u0639\u0631\u0648\u0633\u0629 \u0646\u0627\u0639\u0645",
            unit: "\u0639\u0644\u0628\u0629",
            qty: 3,
            costAtSale: 52,
            salePrice: 64
          }
        ]
      });
      seedInvoice({
        id: "inv-1003",
        invoiceNumber: "INV-2026-1003",
        activityId: "grocery",
        createdAt: daysAgo(1, 17),
        cashierName: "\u0633\u0627\u0631\u0629 \u0625\u0628\u0631\u0627\u0647\u064A\u0645 (\u0643\u0627\u0634\u064A\u0631)",
        customerId: "cust-1",
        customerName: "\u0627\u0644\u062D\u0627\u062C \u0645\u0635\u0637\u0641\u0649 \u0639\u0628\u062F \u0627\u0644\u0631\u062D\u0645\u0646",
        paymentMethod: "vodafone_cash",
        paymentRef: "VFC-7741209",
        items: [
          {
            productId: "prd-grocery-2",
            productName: "\u0623\u0631\u0632 \u0645\u0635\u0631\u064A \u0627\u0644\u0636\u062D\u0649 \u0641\u0627\u062E\u0631",
            unit: "\u0643\u064A\u0644\u0648",
            qty: 10,
            costAtSale: 34,
            salePrice: 42
          },
          {
            productId: "prd-grocery-3",
            productName: "\u0632\u064A\u062A \u0639\u0628\u0627\u062F \u0634\u0645\u0633 \u0643\u0631\u064A\u0633\u062A\u0627\u0644",
            unit: "\u0644\u062A\u0631",
            qty: 2,
            costAtSale: 78,
            salePrice: 92
          }
        ]
      });
      seedInvoice({
        id: "inv-1004",
        invoiceNumber: "INV-2026-1004",
        activityId: "grocery",
        createdAt: hoursAgo(4),
        cashierName: "\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0627\u0644\u0643)",
        customerId: null,
        customerName: "\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639",
        paymentMethod: "card",
        paymentRef: "PMB-440192",
        items: [
          {
            productId: "prd-grocery-1",
            productName: "\u0644\u0628\u0646 \u062C\u0647\u064A\u0646\u0629 \u0643\u0627\u0645\u0644 \u0627\u0644\u062F\u0633\u0645",
            unit: "\u0644\u062A\u0631",
            qty: 6,
            costAtSale: 39,
            salePrice: 46
          },
          {
            productId: "prd-grocery-4",
            productName: "\u062C\u0628\u0646\u0629 \u0639\u0628\u0648\u0631 \u0644\u0627\u0646\u062F \u0641\u064A\u062A\u0627",
            unit: "\u0639\u0644\u0628\u0629",
            qty: 4,
            costAtSale: 41,
            salePrice: 50
          },
          {
            productId: "prd-grocery-7",
            productName: "\u0645\u0643\u0631\u0648\u0646\u0629 \u0627\u0644\u0645\u0644\u0643\u0629 \u062E\u0648\u0627\u062A\u0645",
            unit: "\u0642\u0637\u0639\u0629",
            qty: 5,
            costAtSale: 13.5,
            salePrice: 18
          }
        ]
      });
      seedInvoice({
        id: "inv-1005",
        invoiceNumber: "INV-2026-1005",
        activityId: "grocery",
        createdAt: hoursAgo(2),
        cashierName: "\u0645\u062D\u0645\u0648\u062F \u062D\u0633\u0646 (\u0645\u062F\u064A\u0631 \u0627\u0644\u0641\u0631\u0639)",
        customerId: "cust-2",
        customerName: "\u0645\u0637\u0628\u062E \u0627\u0644\u0647\u0646\u0627 \u0644\u0644\u0645\u0623\u0643\u0648\u0644\u0627\u062A",
        paymentMethod: "credit",
        paymentRef: "\u0622\u062C\u0644 - \u0627\u0633\u062A\u062D\u0642\u0627\u0642 7 \u0623\u064A\u0627\u0645",
        items: [
          {
            productId: "prd-grocery-2",
            productName: "\u0623\u0631\u0632 \u0645\u0635\u0631\u064A \u0627\u0644\u0636\u062D\u0649 \u0641\u0627\u062E\u0631",
            unit: "\u0643\u064A\u0644\u0648",
            qty: 12,
            costAtSale: 34,
            salePrice: 42
          },
          {
            productId: "prd-grocery-3",
            productName: "\u0632\u064A\u062A \u0639\u0628\u0627\u062F \u0634\u0645\u0633 \u0643\u0631\u064A\u0633\u062A\u0627\u0644",
            unit: "\u0644\u062A\u0631",
            qty: 4,
            costAtSale: 78,
            salePrice: 92
          }
        ]
      });
      const insMove = this.db.prepare(
        `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      insMove.run("mv-1", "prd-grocery-1", "\u0644\u0628\u0646 \u062C\u0647\u064A\u0646\u0629 \u0643\u0627\u0645\u0644 \u0627\u0644\u062F\u0633\u0645", -6, 48, "\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639 INV-2026-1004", "\u0643\u0627\u0634\u064A\u0631 1 - \u0627\u0644\u0631\u0626\u064A\u0633\u064A", "\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0627\u0644\u0643)", hoursAgo(4));
      insMove.run("mv-2", "prd-grocery-2", "\u0623\u0631\u0632 \u0645\u0635\u0631\u064A \u0627\u0644\u0636\u062D\u0649 \u0641\u0627\u062E\u0631", -12, 65, "\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639 INV-2026-1005", "\u0643\u0627\u0634\u064A\u0631 1 - \u0627\u0644\u0631\u0626\u064A\u0633\u064A", "\u0645\u062D\u0645\u0648\u062F \u062D\u0633\u0646 (\u0645\u062F\u064A\u0631 \u0627\u0644\u0641\u0631\u0639)", hoursAgo(2));
      insMove.run("mv-3", "prd-grocery-3", "\u0632\u064A\u062A \u0639\u0628\u0627\u062F \u0634\u0645\u0633 \u0643\u0631\u064A\u0633\u062A\u0627\u0644", -4, 24, "\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639 INV-2026-1005", "\u0643\u0627\u0634\u064A\u0631 1 - \u0627\u0644\u0631\u0626\u064A\u0633\u064A", "\u0645\u062D\u0645\u0648\u062F \u062D\u0633\u0646 (\u0645\u062F\u064A\u0631 \u0627\u0644\u0641\u0631\u0639)", hoursAgo(2));
      insMove.run("mv-4", "prd-grocery-8", "\u0639\u0635\u064A\u0631 \u0628\u064A\u062A\u064A \u062A\u0631\u0648\u0628\u064A\u0643\u0627\u0646\u0627 \u0645\u0627\u0646\u062C\u0648", -6, 4, "\u0645\u0628\u064A\u0639\u0627\u062A \u0633\u0631\u064A\u0639\u0629 \u2014 \u062A\u0646\u0628\u064A\u0647 \u0646\u0648\u0627\u0642\u0635", "\u0643\u0627\u0634\u064A\u0631 1 - \u0627\u0644\u0631\u0626\u064A\u0633\u064A", "\u0633\u0627\u0631\u0629 \u0625\u0628\u0631\u0627\u0647\u064A\u0645 (\u0643\u0627\u0634\u064A\u0631)", hoursAgo(1));
    });
    runSeed();
  }
  getActivities() {
    try {
      const row = this.db.prepare("SELECT custom_activities_json FROM store_settings WHERE id = 1").get();
      const parsed = JSON.parse(String((row == null ? void 0 : row.custom_activities_json) || "[]"));
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return STORE_ACTIVITIES;
      }
      const seen = new Set(STORE_ACTIVITIES.map((a) => a.id));
      const extras = [];
      for (const item of parsed) {
        if (item && typeof item === "object" && item.id && item.nameAr && !seen.has(String(item.id))) {
          seen.add(String(item.id));
          extras.push({
            id: String(item.id),
            nameAr: String(item.nameAr),
            subtitleAr: String(item.subtitleAr || "\u0646\u0634\u0627\u0637 \u062A\u062C\u0627\u0631\u064A \u0645\u062E\u0635\u0635"),
            defaultUnits: Array.isArray(item.defaultUnits) && item.defaultUnits.length > 0 ? item.defaultUnits.map(String) : ["\u0642\u0637\u0639\u0629", "\u0639\u0644\u0628\u0629", "\u0643\u0631\u062A\u0648\u0646\u0629"],
            categories: Array.isArray(item.categories) && item.categories.length > 0 ? item.categories.map(String) : ["\u0639\u0627\u0645", "\u0623\u0635\u0646\u0627\u0641 \u0631\u0626\u064A\u0633\u064A\u0629"],
            supportsAttributes: item.supportsAttributes !== false,
            attributeLabelAr: String(item.attributeLabelAr || "\u0627\u0644\u0645\u0648\u0627\u0635\u0641\u0629 / \u0627\u0644\u0646\u0648\u0639")
          });
        }
      }
      return [...STORE_ACTIVITIES, ...extras];
    } catch {
      return STORE_ACTIVITIES;
    }
  }
  getSettings() {
    const row = this.db.prepare("SELECT * FROM store_settings WHERE id = 1").get();
    const mysqlConfig = JSON.parse(String(row.mysql_config_json || "{}"));
    let parsedPrint = {};
    try {
      parsedPrint = JSON.parse(String(row.print_template_json || "{}"));
    } catch {
      parsedPrint = {};
    }
    let parsedLoyalty = {};
    try {
      parsedLoyalty = JSON.parse(String(row.loyalty_config_json || "{}"));
    } catch {
      parsedLoyalty = {};
    }
    const storedDriver = mysqlConfig.dbDriver === "mysql" ? "mysql" : mysqlConfig.dbDriver === "sqlite" ? "sqlite" : null;
    const dbDriver = storedDriver || (process.env.DB_DRIVER === "mysql" ? "mysql" : "sqlite");
    return {
      storeName: String(row.store_name),
      activityId: String(row.activity_id),
      phone: String(row.phone),
      address: String(row.address),
      taxNumber: String(row.tax_number || ""),
      receiptFooter: String(row.receipt_footer),
      currency: "EGP",
      vatPercent: Number(row.vat_percent || 0),
      allowNegativeStock: Boolean(row.allow_negative_stock),
      autoPrintAfterSale: Boolean(row.auto_print_after_sale),
      requireLoginOnStart: row.require_login_on_start === void 0 ? true : Boolean(row.require_login_on_start),
      setupCompleted: row.setup_completed === void 0 ? true : Boolean(row.setup_completed),
      printTemplate: {
        ...DEFAULT_PRINT_TEMPLATE,
        ...parsedPrint
      },
      loyaltyConfig: {
        ...DEFAULT_LOYALTY_CONFIG,
        ...parsedLoyalty
      },
      dbDriver,
      mysqlConfig: {
        host: String(mysqlConfig.host || "127.0.0.1"),
        port: Number(mysqlConfig.port || 3306),
        database: String(mysqlConfig.database || "tajirpro_pos"),
        user: String(mysqlConfig.user || "tajirpro_user"),
        connected: Boolean(mysqlConfig.connected),
        ssl: Boolean(mysqlConfig.ssl),
        connectionLimit: Number(mysqlConfig.connectionLimit || 10)
      }
    };
  }
  getRolePermissions() {
    const row = this.db.prepare("SELECT role_permissions_json FROM store_settings WHERE id = 1").get();
    try {
      const parsed = JSON.parse((row == null ? void 0 : row.role_permissions_json) || "{}");
      return {
        owner: { ...DEFAULT_ROLE_PERMISSIONS.owner, ...parsed.owner || {}, manage_security_rbac: true },
        manager: { ...DEFAULT_ROLE_PERMISSIONS.manager, ...parsed.manager || {} },
        cashier: { ...DEFAULT_ROLE_PERMISSIONS.cashier, ...parsed.cashier || {} }
      };
    } catch {
      return DEFAULT_ROLE_PERMISSIONS;
    }
  }
  updateRolePermissions(role, permissions) {
    const current = this.getRolePermissions();
    const updated = {
      ...current,
      [role]: {
        ...current[role],
        ...permissions
      }
    };
    updated.owner.manage_security_rbac = true;
    this.db.prepare("UPDATE store_settings SET role_permissions_json = ? WHERE id = 1").run(JSON.stringify(updated));
    return updated;
  }
  computeUserEffectivePermissions(userId, role, customPermissionsJson) {
    const roleMap = this.getRolePermissions();
    const base = {
      ...roleMap[role] || roleMap.cashier
    };
    let customPermissions = {};
    if (customPermissionsJson) {
      try {
        const parsed = JSON.parse(customPermissionsJson);
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "boolean" && k in base) {
            customPermissions[k] = v;
            base[k] = v;
          }
        }
      } catch {
        customPermissions = {};
      }
    }
    if (userId === "usr-owner") {
      base.manage_security_rbac = true;
    }
    return { customPermissions, effectivePermissions: base };
  }
  hasPermission(userId, perm) {
    if (!userId) return false;
    const row = this.db.prepare("SELECT id, role, active, custom_permissions_json FROM staff_users WHERE id = ?").get(userId);
    if (!row || !row.active) return false;
    const { effectivePermissions } = this.computeUserEffectivePermissions(
      row.id,
      row.role,
      row.custom_permissions_json
    );
    return Boolean(effectivePermissions[perm]);
  }
  getPaymentConfig() {
    const row = this.db.prepare("SELECT payment_config_json FROM store_settings WHERE id = 1").get();
    return JSON.parse(row.payment_config_json);
  }
  updatePaymentConfig(config) {
    const current = this.getPaymentConfig();
    const merged = { ...current, ...config };
    this.db.prepare("UPDATE store_settings SET payment_config_json = ? WHERE id = 1").run(JSON.stringify(merged));
    return merged;
  }
  updateStoreSettings(patch) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    const current = this.getSettings();
    const nextName = ((_a = patch.storeName) == null ? void 0 : _a.trim()) || current.storeName;
    const nextActivity = current.setupCompleted === false && patch.activityId ? patch.activityId : current.activityId;
    const nextPhone = (_c = (_b = patch.phone) == null ? void 0 : _b.trim()) != null ? _c : current.phone;
    const nextAddress = (_e = (_d = patch.address) == null ? void 0 : _d.trim()) != null ? _e : current.address;
    const nextTax = (_g = (_f = patch.taxNumber) == null ? void 0 : _f.trim()) != null ? _g : current.taxNumber;
    const nextFooter = (_i = (_h = patch.receiptFooter) == null ? void 0 : _h.trim()) != null ? _i : current.receiptFooter;
    const nextVat = patch.vatPercent !== void 0 ? Math.max(0, Math.min(30, Number(patch.vatPercent))) : current.vatPercent;
    const nextAllowNeg = patch.allowNegativeStock !== void 0 ? Boolean(patch.allowNegativeStock) : current.allowNegativeStock;
    const nextAutoPrint = patch.autoPrintAfterSale !== void 0 ? Boolean(patch.autoPrintAfterSale) : current.autoPrintAfterSale;
    const nextReqLogin = patch.requireLoginOnStart !== void 0 ? Boolean(patch.requireLoginOnStart) : current.requireLoginOnStart;
    const nextSetupCompleted = patch.setupCompleted !== void 0 ? Boolean(patch.setupCompleted) : current.setupCompleted !== false;
    const nextPrintTemplate = {
      ...current.printTemplate,
      ...patch.printTemplate || {}
    };
    const nextLoyalty = {
      ...current.loyaltyConfig || DEFAULT_LOYALTY_CONFIG,
      ...patch.loyaltyConfig || {}
    };
    const nextDriver = patch.dbDriver || current.dbDriver;
    const nextMysql = {
      ...current.mysqlConfig,
      ...patch.mysqlConfig || {},
      dbDriver: nextDriver
    };
    this.db.prepare(
      `UPDATE store_settings SET
          store_name = ?, activity_id = ?, phone = ?, address = ?, tax_number = ?, receipt_footer = ?,
          vat_percent = ?, allow_negative_stock = ?, auto_print_after_sale = ?, require_login_on_start = ?,
          setup_completed = ?, print_template_json = ?, loyalty_config_json = ?, mysql_config_json = ?
         WHERE id = 1`
    ).run(
      nextName,
      nextActivity,
      nextPhone,
      nextAddress,
      nextTax,
      nextFooter,
      nextVat,
      nextAllowNeg ? 1 : 0,
      nextAutoPrint ? 1 : 0,
      nextReqLogin ? 1 : 0,
      nextSetupCompleted ? 1 : 0,
      JSON.stringify(nextPrintTemplate),
      JSON.stringify(nextLoyalty),
      JSON.stringify(nextMysql)
    );
    return this.getSettings();
  }
  verifyAnyOwnerPin(pin, rateKey = "global") {
    const key = `admin-pin:${rateKey}`;
    const now = Date.now();
    const lockState = this.failedPinAttempts.get(key);
    if (lockState && lockState.lockedUntil > now) {
      return false;
    }
    const owners = this.db.prepare(`SELECT id, pin_hash FROM staff_users WHERE role = 'owner' AND active = 1`).all();
    const ok = owners.some((o) => verifyPin(pin, o.pin_hash));
    if (!ok) {
      const nextCount = ((lockState == null ? void 0 : lockState.count) || 0) + 1;
      const lockedUntil = nextCount >= 5 ? now + 6e4 : 0;
      this.failedPinAttempts.set(key, { count: nextCount >= 5 ? 0 : nextCount, lockedUntil });
      this.logAudit({
        actorUserId: "admin-pin",
        actorName: "\u0645\u062D\u0627\u0648\u0644\u0629 \u0631\u0645\u0632 \u0627\u0644\u0645\u0627\u0644\u0643",
        action: lockedUntil > 0 ? "\u062D\u0638\u0631 \u0645\u0624\u0642\u062A \u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0631\u0645\u0632 \u0627\u0644\u0645\u0627\u0644\u0643 (x-admin-pin)" : "\u0641\u0634\u0644 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0631\u0645\u0632 \u0627\u0644\u0645\u0627\u0644\u0643",
        category: "security",
        target: rateKey,
        details: `\u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0631\u0642\u0645 ${nextCount}`
      });
      return false;
    }
    this.failedPinAttempts.delete(key);
    return true;
  }
  verifyOverridePin(pin, rateKey = "pos-override") {
    const key = `override-pin:${rateKey}`;
    const now = Date.now();
    const lockState = this.failedPinAttempts.get(key);
    if (lockState && lockState.lockedUntil > now) {
      const waitSec = Math.ceil((lockState.lockedUntil - now) / 1e3);
      return {
        authorized: false,
        reason: `\u062A\u0645 \u062D\u0638\u0631 \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0627\u0644\u0627\u0639\u062A\u0645\u0627\u062F \u0645\u0624\u0642\u062A\u0627\u064B. \u0627\u0646\u062A\u0638\u0631 ${waitSec} \u062B\u0627\u0646\u064A\u0629.`
      };
    }
    const cleanPin = String(pin || "").trim();
    if (!cleanPin) {
      return { authorized: false, reason: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0631\u0645\u0632 PIN \u0644\u0644\u0627\u0639\u062A\u0645\u0627\u062F." };
    }
    const supervisors = this.db.prepare(`SELECT id, name, role, pin_hash FROM staff_users WHERE role IN ('owner', 'manager') AND active = 1`).all();
    const matched = supervisors.find((s) => verifyPin(cleanPin, s.pin_hash));
    if (!matched) {
      const nextCount = ((lockState == null ? void 0 : lockState.count) || 0) + 1;
      const lockedUntil = nextCount >= 5 ? now + 6e4 : 0;
      this.failedPinAttempts.set(key, { count: nextCount >= 5 ? 0 : nextCount, lockedUntil });
      this.logAudit({
        actorUserId: "override-pin",
        actorName: "\u0645\u062D\u0627\u0648\u0644\u0629 \u0627\u0639\u062A\u0645\u0627\u062F \u0645\u0634\u0631\u0641/\u0645\u0627\u0644\u0643",
        action: lockedUntil > 0 ? "\u062D\u0638\u0631 \u0645\u0624\u0642\u062A \u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u062E\u0635\u0645" : "\u0641\u0634\u0644 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0631\u0645\u0632 \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0645\u0634\u0631\u0641",
        category: "security",
        target: rateKey,
        details: `\u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0631\u0642\u0645 ${nextCount}`
      });
      return { authorized: false, reason: "\u0631\u0645\u0632 PIN \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u0623\u0648 \u0644\u0627 \u064A\u0645\u0644\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0645\u0627\u0644\u0643/\u0627\u0644\u0645\u062F\u064A\u0631." };
    }
    this.failedPinAttempts.delete(key);
    this.logAudit({
      actorUserId: matched.id,
      actorName: matched.name,
      action: "\u0627\u0639\u062A\u0645\u0627\u062F \u062A\u062C\u0627\u0648\u0632 \u0635\u0644\u0627\u062D\u064A\u0629 \u062E\u0635\u0645/\u0639\u0645\u0644\u064A\u0629 \u0645\u0646 \u0627\u0644\u0643\u0627\u0634\u064A\u0631",
      category: "security",
      target: rateKey
    });
    return {
      authorized: true,
      authorizerId: matched.id,
      authorizerName: matched.name,
      authorizerRole: matched.role
    };
  }
  getServerRuntimeInfo(connectedTerminals) {
    const settings = this.getSettings();
    let sqliteSizeKb = 0;
    try {
      sqliteSizeKb = Math.round(import_node_fs2.default.statSync(DB_PATH).size / 1024);
    } catch {
      sqliteSizeKb = 0;
    }
    const walRow = this.db.pragma("journal_mode", { simple: true });
    const prodCountRow = this.db.prepare("SELECT COUNT(*) as c FROM products").get();
    const invCountRow = this.db.prepare("SELECT COUNT(*) as c FROM invoices").get();
    return {
      nodeVersion: process.version,
      uptimeSec: Math.floor(process.uptime()),
      port: Number(process.env.PORT || 3e3),
      dbDriver: settings.dbDriver,
      sqlitePath: import_node_path2.default.relative(process.cwd(), DB_PATH) || DB_PATH,
      sqliteSizeKb,
      sqliteWal: String(walRow).toLowerCase() === "wal",
      mysqlConfig: settings.mysqlConfig,
      connectedTerminals,
      productCount: Number((prodCountRow == null ? void 0 : prodCountRow.c) || 0),
      invoiceCount: Number((invCountRow == null ? void 0 : invCountRow.c) || 0)
    };
  }
  getLicenseStatus() {
    const row = this.db.prepare("SELECT license_key FROM store_settings WHERE id = 1").get();
    const integrity = this.verifyLedgerIntegrity();
    return verifyLicenseKey(row.license_key, integrity.chainIntact);
  }
  activateLicenseKey(licenseKey) {
    const integrity = this.verifyLedgerIntegrity();
    const status = verifyLicenseKey(licenseKey, integrity.chainIntact);
    if (!status.signatureVerified || !status.machineBound || status.expired) {
      return { ok: false, status };
    }
    this.db.prepare("UPDATE store_settings SET license_key = ? WHERE id = 1").run(licenseKey.trim());
    return { ok: true, status: this.getLicenseStatus() };
  }
  issueTestSignedLicense(params) {
    const settings = this.getSettings();
    return issueSignedLicenseKey({
      storeName: settings.storeName,
      tier: params.tier,
      durationDays: params.durationDays,
      maxTerminals: params.maxTerminals,
      machineFingerprint: getMachineFingerprint()
    });
  }
  verifyLedgerIntegrity() {
    const rows = this.db.prepare(
      `SELECT id, invoice_number, created_at, grand_total, total_cost_at_sale, total_profit, status, prev_hash, row_hash
         FROM invoices ORDER BY created_at ASC, id ASC`
    ).all();
    let expectedPrev = GENESIS_HASH;
    const brokenInvoiceIds = [];
    for (const r of rows) {
      const expectedHash = computeInvoiceChainHash({
        id: r.id,
        invoiceNumber: r.invoice_number,
        createdAt: r.created_at,
        grandTotal: r.grand_total,
        totalCostAtSale: r.total_cost_at_sale,
        totalProfit: r.total_profit,
        status: r.status,
        prevHash: r.prev_hash
      });
      if (r.prev_hash !== expectedPrev || r.row_hash !== expectedHash) {
        brokenInvoiceIds.push(r.id);
      }
      expectedPrev = r.row_hash;
    }
    const licenseRow = this.db.prepare("SELECT license_key FROM store_settings WHERE id = 1").get();
    const licCheck = verifyLicenseKey(licenseRow.license_key, brokenInvoiceIds.length === 0);
    return {
      checkedAt: (/* @__PURE__ */ new Date()).toISOString(),
      totalInvoicesChecked: rows.length,
      validInvoices: rows.length - brokenInvoiceIds.length,
      brokenInvoiceIds,
      licenseSignatureValid: licCheck.signatureVerified && licCheck.machineBound,
      chainIntact: brokenInvoiceIds.length === 0
    };
  }
  mapProductRow(r) {
    const sale = Number(r.current_sale_price);
    const halfRaw = Number(r.half_wholesale_price || 0);
    const wholeRaw = Number(r.wholesale_price || 0);
    return {
      id: String(r.id),
      sku: String(r.sku),
      barcode: String(r.barcode),
      name: String(r.name),
      category: String(r.category),
      unit: String(r.unit),
      attributeValue: String(r.attribute_value || ""),
      activityId: String(r.activity_id),
      currentCostPrice: Number(r.current_cost_price),
      currentSalePrice: sale,
      halfWholesalePrice: halfRaw > 0 ? halfRaw : sale,
      wholesalePrice: wholeRaw > 0 ? wholeRaw : sale,
      stockQty: Number(r.stock_qty),
      minStockAlert: Number(r.min_stock_alert),
      maxStockLimit: Number(r.max_stock_limit || 60),
      supplierId: r.supplier_id ? String(r.supplier_id) : null,
      updatedAt: String(r.updated_at)
    };
  }
  getProducts(activityId) {
    const activeActivity = activityId || this.getSettings().activityId;
    const rows = this.db.prepare(`SELECT * FROM products WHERE activity_id = ? ORDER BY name ASC`).all(activeActivity);
    return rows.map((r) => this.mapProductRow(r));
  }
  getAllProducts() {
    const rows = this.db.prepare(`SELECT * FROM products ORDER BY activity_id ASC, name ASC`).all();
    return rows.map((r) => this.mapProductRow(r));
  }
  getProductById(id) {
    const r = this.db.prepare("SELECT * FROM products WHERE id = ?").get(id);
    if (!r) return null;
    return this.mapProductRow(r);
  }
  createProduct(input) {
    var _a, _b;
    const settings = this.getSettings();
    const id = `prd-${settings.activityId}-${import_node_crypto10.default.randomBytes(3).toString("hex")}`;
    const sku = ((_a = input.sku) == null ? void 0 : _a.trim()) || `SKU-${Math.floor(1e3 + Math.random() * 9e3)}`;
    const barcode = ((_b = input.barcode) == null ? void 0 : _b.trim()) || `622${Math.floor(1e9 + Math.random() * 8999999999)}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const maxStock = input.maxStockLimit ? Number(input.maxStockLimit) : Math.max(50, Number(input.stockQty) * 2);
    const costPrice = Number(input.currentCostPrice);
    const salePrice = Number(input.currentSalePrice);
    const halfPrice = input.halfWholesalePrice !== void 0 && Number(input.halfWholesalePrice) > 0 ? Number(Number(input.halfWholesalePrice).toFixed(2)) : Number(Math.max(costPrice, salePrice * 0.94).toFixed(2));
    const wholesalePrice = input.wholesalePrice !== void 0 && Number(input.wholesalePrice) > 0 ? Number(Number(input.wholesalePrice).toFixed(2)) : Number(Math.max(costPrice, salePrice * 0.88).toFixed(2));
    const terminalName = (input.terminalName || "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u062E\u0632\u0648\u0646").trim();
    const actorName = (input.actorName || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644").trim();
    const tx = this.db.transaction(() => {
      var _a2;
      this.db.prepare(
        `INSERT INTO products (id, sku, barcode, name, category, unit, attribute_value, activity_id, current_cost_price, current_sale_price, half_wholesale_price, wholesale_price, stock_qty, min_stock_alert, max_stock_limit, supplier_id, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        sku,
        barcode,
        input.name.trim(),
        input.category,
        input.unit,
        ((_a2 = input.attributeValue) == null ? void 0 : _a2.trim()) || "",
        settings.activityId,
        costPrice,
        salePrice,
        halfPrice,
        wholesalePrice,
        Number(input.stockQty),
        Number(input.minStockAlert),
        maxStock,
        input.supplierId || null,
        now
      );
      const moveId2 = `mv-${import_node_crypto10.default.randomBytes(4).toString("hex")}`;
      this.db.prepare(
        `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        moveId2,
        id,
        input.name.trim(),
        Number(input.stockQty),
        Number(input.stockQty),
        "\u0631\u0635\u064A\u062F \u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0644\u0635\u0646\u0641 \u062C\u062F\u064A\u062F",
        terminalName,
        actorName,
        now
      );
      return moveId2;
    });
    const moveId = tx();
    return { product: this.getProductById(id), movement: this.getMovementById(moveId) };
  }
  updateProductPriceOrInfo(productId, patch) {
    const existing = this.getProductById(productId);
    if (!existing) throw new Error("\u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F");
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const newCost = patch.currentCostPrice !== void 0 ? Number(patch.currentCostPrice) : existing.currentCostPrice;
    const newSale = patch.currentSalePrice !== void 0 ? Number(patch.currentSalePrice) : existing.currentSalePrice;
    const newHalf = patch.halfWholesalePrice !== void 0 && Number(patch.halfWholesalePrice) > 0 ? Number(Number(patch.halfWholesalePrice).toFixed(2)) : existing.halfWholesalePrice;
    const newWhole = patch.wholesalePrice !== void 0 && Number(patch.wholesalePrice) > 0 ? Number(Number(patch.wholesalePrice).toFixed(2)) : existing.wholesalePrice;
    const priceChanged = newCost !== existing.currentCostPrice || newSale !== existing.currentSalePrice;
    let historyEntry = null;
    const tx = this.db.transaction(() => {
      var _a, _b, _c, _d, _e;
      this.db.prepare(
        `UPDATE products
           SET name = ?, category = ?, unit = ?, attribute_value = ?, barcode = ?, current_cost_price = ?, current_sale_price = ?, half_wholesale_price = ?, wholesale_price = ?, min_stock_alert = ?, max_stock_limit = ?, updated_at = ?
           WHERE id = ?`
      ).run(
        ((_a = patch.name) == null ? void 0 : _a.trim()) || existing.name,
        patch.category || existing.category,
        patch.unit || existing.unit,
        patch.attributeValue !== void 0 ? patch.attributeValue : existing.attributeValue,
        ((_b = patch.barcode) == null ? void 0 : _b.trim()) || existing.barcode,
        newCost,
        newSale,
        newHalf,
        newWhole,
        patch.minStockAlert !== void 0 ? Number(patch.minStockAlert) : existing.minStockAlert,
        patch.maxStockLimit !== void 0 ? Number(patch.maxStockLimit) : existing.maxStockLimit,
        now,
        productId
      );
      if (priceChanged) {
        const histId = `ph-${import_node_crypto10.default.randomBytes(4).toString("hex")}`;
        const reason = ((_c = patch.reason) == null ? void 0 : _c.trim()) || "\u062A\u062D\u062F\u064A\u062B \u0633\u0639\u0631 \u0627\u0644\u0635\u0646\u0641 (\u064A\u0633\u0631\u064A \u0639\u0644\u0649 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0641\u0642\u0637)";
        this.db.prepare(
          `INSERT INTO product_price_history (id, product_id, product_name, old_cost_price, new_cost_price, old_sale_price, new_sale_price, changed_by, reason, changed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          histId,
          productId,
          ((_d = patch.name) == null ? void 0 : _d.trim()) || existing.name,
          existing.currentCostPrice,
          newCost,
          existing.currentSalePrice,
          newSale,
          patch.actorName,
          reason,
          now
        );
        historyEntry = {
          id: histId,
          productId,
          productName: ((_e = patch.name) == null ? void 0 : _e.trim()) || existing.name,
          oldCostPrice: existing.currentCostPrice,
          newCostPrice: newCost,
          oldSalePrice: existing.currentSalePrice,
          newSalePrice: newSale,
          changedBy: patch.actorName,
          reason,
          changedAt: now
        };
      }
    });
    tx();
    return { product: this.getProductById(productId), historyEntry };
  }
  deleteProduct(productId) {
    const existing = this.getProductById(productId);
    if (!existing) throw new Error("\u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    const usedInInv = this.db.prepare("SELECT COUNT(*) as c FROM invoice_items WHERE product_id = ?").get(productId);
    if (usedInInv.c > 0) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0635\u0646\u0641 \u0645\u0631\u062A\u0628\u0637 \u0628\u0641\u0648\u0627\u062A\u064A\u0631 \u0645\u0628\u064A\u0639\u0627\u062A \u0633\u0627\u0628\u0642\u0629 \u062D\u0641\u0627\u0638\u0627\u064B \u0639\u0644\u0649 \u062F\u0642\u0629 \u062D\u0633\u0627\u0628 \u0627\u0644\u0623\u0631\u0628\u0627\u062D \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u064A\u0629. \u064A\u0645\u0643\u0646\u0643 \u062A\u0635\u0641\u064A\u0631 \u0643\u0645\u064A\u062A\u0647 \u0628\u062F\u0644\u0627\u064B \u0645\u0646 \u0630\u0644\u0643.");
    }
    this.db.prepare("DELETE FROM products WHERE id = ?").run(productId);
  }
  bulkAdjustPrices(input) {
    const value = Number(input.value);
    if (!Number.isFinite(value) || value === 0) {
      throw new Error("\u0642\u064A\u0645\u0629 \u0627\u0644\u062A\u0639\u062F\u064A\u0644 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u063A\u064A\u0631 \u0635\u0641\u0631\u064A.");
    }
    const all = this.getAllProducts();
    const settings = this.getSettings();
    const candidates = all.filter((p) => {
      if (input.productIds && input.productIds.length > 0) {
        return input.productIds.includes(p.id);
      }
      if (p.activityId !== settings.activityId) return false;
      if (input.category && input.category !== "all" && p.category !== input.category) return false;
      return true;
    });
    const calcNext = (cur) => {
      const next = input.mode === "percent" ? cur * (1 + value / 100) : cur + value;
      return Math.max(0.5, Number(next.toFixed(2)));
    };
    const updated = [];
    const tx = this.db.transaction(() => {
      var _a;
      for (const p of candidates) {
        const nextCost = input.target === "cost" || input.target === "both" ? calcNext(p.currentCostPrice) : p.currentCostPrice;
        const nextSale = input.target === "sale" || input.target === "both" ? calcNext(p.currentSalePrice) : p.currentSalePrice;
        const saleUpdated = input.target === "sale" || input.target === "both";
        const nextHalf = saleUpdated ? calcNext(p.halfWholesalePrice || p.currentSalePrice) : p.halfWholesalePrice;
        const nextWhole = saleUpdated ? calcNext(p.wholesalePrice || p.currentSalePrice) : p.wholesalePrice;
        if (nextCost !== p.currentCostPrice || nextSale !== p.currentSalePrice) {
          const res = this.updateProductPriceOrInfo(p.id, {
            currentCostPrice: nextCost,
            currentSalePrice: nextSale,
            halfWholesalePrice: nextHalf,
            wholesalePrice: nextWhole,
            reason: ((_a = input.reason) == null ? void 0 : _a.trim()) || `\u062A\u0639\u062F\u064A\u0644 \u0623\u0633\u0639\u0627\u0631 \u062C\u0645\u0627\u0639\u064A (${input.mode === "percent" ? `${value}%` : `${value} \u062C.\u0645`})`,
            actorName: input.actorName || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644"
          });
          updated.push(res.product);
        }
      }
    });
    tx();
    return { updatedCount: updated.length, products: updated };
  }
  adjustStock(input) {
    const existing = this.getProductById(input.productId);
    if (!existing) throw new Error("\u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F");
    const nextQty = Number((existing.stockQty + Number(input.deltaQty)).toFixed(3));
    if (nextQty < 0) {
      throw new Error(`\u0627\u0644\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 (${existing.stockQty}) \u0644\u0627 \u062A\u0643\u0641\u064A \u0644\u0644\u062E\u0635\u0645 \u0627\u0644\u0645\u0637\u0644\u0648\u0628.`);
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const moveId = `mv-${import_node_crypto10.default.randomBytes(4).toString("hex")}`;
    const terminalName = (input.terminalName || "\u0644\u0648\u062D\u0629 \u0627\u0644\u0645\u062E\u0632\u0648\u0646").trim();
    const actorName = (input.actorName || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644").trim();
    const tx = this.db.transaction(() => {
      this.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(nextQty, now, input.productId);
      this.db.prepare(
        `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        moveId,
        input.productId,
        existing.name,
        Number(input.deltaQty),
        nextQty,
        input.reason,
        terminalName,
        actorName,
        now
      );
    });
    tx();
    if (input.newCostPrice !== void 0 && input.newCostPrice !== existing.currentCostPrice) {
      this.updateProductPriceOrInfo(input.productId, {
        currentCostPrice: input.newCostPrice,
        reason: `\u062A\u062D\u062F\u064A\u062B \u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u0639\u0646\u062F \u0627\u0644\u062A\u0648\u0631\u064A\u062F: ${input.reason}`,
        actorName: input.actorName
      });
    }
    return {
      product: this.getProductById(input.productId),
      movement: this.getMovementById(moveId)
    };
  }
  createSaleInvoice(input) {
    if (!input.items || input.items.length === 0) {
      throw new Error("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0644\u0627 \u062A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0623\u064A \u0623\u0635\u0646\u0627\u0641.");
    }
    if (input.quotationId) {
      const q = this.quotationsRepo.getQuotationById(input.quotationId);
      if (!q) throw new Error("\u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0645\u0631\u062A\u0628\u0637 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
      if (q.status === "converted") {
        throw new Error("\u062A\u0645 \u062A\u062D\u0648\u064A\u0644 \u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631 \u0647\u0630\u0627 \u0625\u0644\u0649 \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0628\u064A\u0639\u0627\u062A \u0628\u0627\u0644\u0641\u0639\u0644.");
      }
      if (q.status === "cancelled") {
        throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u062D\u0648\u064A\u0644 \u0639\u0631\u0636 \u0633\u0639\u0631 \u0645\u0644\u063A\u064A \u0625\u0644\u0649 \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0628\u064A\u0639\u0627\u062A.");
      }
    }
    const license = this.getLicenseStatus();
    if (!license.valid) {
      throw new Error(`\u062A\u0639\u0630\u0631 \u0625\u0635\u062F\u0627\u0631 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629: ${license.reason}`);
    }
    const settings = this.getSettings();
    const loyaltyCfg = settings.loyaltyConfig || DEFAULT_LOYALTY_CONFIG;
    const paymentCfg = this.getPaymentConfig();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const invId = `inv-${import_node_crypto10.default.randomBytes(4).toString("hex")}`;
    const invoiceNumber = this.nextYearlySequenceNumber("invoices", "invoice_number", "INV");
    const terminalName = (input.terminalName || "\u0646\u0642\u0637\u0629 \u0628\u064A\u0639 1").trim();
    const cashierName = (input.cashierName || "\u0627\u0644\u0643\u0627\u0634\u064A\u0631").trim();
    const lastHashRow = this.db.prepare("SELECT row_hash FROM invoices ORDER BY created_at DESC, id DESC LIMIT 1").get();
    const prevHash = (lastHashRow == null ? void 0 : lastHashRow.row_hash) || GENESIS_HASH;
    const updatedProducts = [];
    const movements = [];
    const allTreasuries = this.getTreasuries();
    const defaultTreasuryForMethod = (m) => {
      const typeMap = {
        cash: "cash_drawer",
        instapay: "instapay",
        vodafone_cash: "wallet",
        card: "bank_pos"
      };
      const tType = typeMap[m];
      if (!tType) return null;
      return allTreasuries.find((t) => t.active && t.type === tType && t.isDefault) || allTreasuries.find((t) => t.active && t.type === tType) || null;
    };
    const tx = this.db.transaction(() => {
      var _a, _b, _c;
      let customerName = "\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639";
      let customerRow;
      if (input.customerId) {
        customerRow = this.db.prepare("SELECT id, name, balance_due, credit_limit, loyalty_points, store_credit_balance FROM customers WHERE id = ?").get(input.customerId);
        if (!customerRow) {
          throw new Error("\u0627\u0644\u0639\u0645\u064A\u0644 \u0627\u0644\u0645\u062E\u062A\u0627\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645.");
        }
        customerName = customerRow.name;
      }
      let subtotal = 0;
      let itemDiscounts = 0;
      let totalCostAtSale = 0;
      const resolvedItems = [];
      for (const reqItem of input.items) {
        const qty = Number(reqItem.quantity);
        if (!Number.isFinite(qty) || qty <= 0) throw new Error("\u0627\u0644\u0643\u0645\u064A\u0629 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631.");
        const prod = this.getProductById(reqItem.productId);
        if (!prod) throw new Error("\u0623\u062D\u062F \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
        if (!settings.allowNegativeStock && prod.stockQty < qty) {
          throw new Error(`\u0627\u0644\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0645\u0646 "${prod.name}" \u0647\u064A (${prod.stockQty} ${prod.unit}) \u0641\u0642\u0637.`);
        }
        const requestedTier = reqItem.priceTier === "wholesale" || reqItem.priceTier === "half_wholesale" || reqItem.priceTier === "custom" ? reqItem.priceTier : "retail";
        let resolvedUnitPrice = prod.currentSalePrice;
        let resolvedTier = requestedTier;
        if (reqItem.unitSalePrice !== void 0 && reqItem.unitSalePrice !== null) {
          const overrideNum = Number(reqItem.unitSalePrice);
          if (!Number.isFinite(overrideNum) || overrideNum < 0) {
            throw new Error(`\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639 \u0644\u0644\u0635\u0646\u0641 "${prod.name}" \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.`);
          }
          resolvedUnitPrice = Number(overrideNum.toFixed(2));
          if (resolvedTier === "retail" && Math.abs(resolvedUnitPrice - prod.currentSalePrice) > 0.01) {
            resolvedTier = "custom";
          }
        } else if (requestedTier === "wholesale") {
          resolvedUnitPrice = prod.wholesalePrice > 0 ? prod.wholesalePrice : prod.currentSalePrice;
        } else if (requestedTier === "half_wholesale") {
          resolvedUnitPrice = prod.halfWholesalePrice > 0 ? prod.halfWholesalePrice : prod.currentSalePrice;
        } else {
          resolvedUnitPrice = prod.currentSalePrice;
        }
        const nextStock = Number((prod.stockQty - qty).toFixed(3));
        this.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(nextStock, now, prod.id);
        this.batchRepo.consumeFefoBatches(prod.id, qty);
        const moveId = `mv-${import_node_crypto10.default.randomBytes(4).toString("hex")}`;
        this.db.prepare(
          `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(moveId, prod.id, prod.name, -qty, nextStock, `\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639 ${invoiceNumber}`, terminalName, cashierName, now);
        const disc = Math.max(0, Number(reqItem.discountAmount || 0));
        const gross = Number((resolvedUnitPrice * qty).toFixed(2));
        const cappedDisc = Math.min(gross, disc);
        const lineTotal = Number(Math.max(0, gross - cappedDisc).toFixed(2));
        const lineCost = Number((prod.currentCostPrice * qty).toFixed(2));
        const lineProfit = Number((lineTotal - lineCost).toFixed(2));
        subtotal += gross;
        itemDiscounts += cappedDisc;
        totalCostAtSale += lineCost;
        resolvedItems.push({
          id: `item-${import_node_crypto10.default.randomBytes(4).toString("hex")}`,
          invoiceId: invId,
          productId: prod.id,
          productName: prod.name,
          category: prod.category,
          activityId: prod.activityId,
          unit: prod.unit,
          quantity: qty,
          returnedQuantity: 0,
          unitCostAtSale: prod.currentCostPrice,
          unitSalePrice: resolvedUnitPrice,
          priceTier: resolvedTier,
          discountAmount: cappedDisc,
          lineTotal,
          lineProfit
        });
        updatedProducts.push({ ...prod, stockQty: nextStock, updatedAt: now });
        movements.push({
          id: moveId,
          productId: prod.id,
          productName: prod.name,
          deltaQty: -qty,
          afterQty: nextStock,
          reason: `\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639 ${invoiceNumber}`,
          terminalName,
          actorName: cashierName,
          createdAt: now
        });
      }
      const afterItemDiscTotal = Number(Math.max(0, subtotal - itemDiscounts).toFixed(2));
      let promotionDiscount = 0;
      if (input.applyPromotion) {
        const promoEval = findBestPromotion(
          this.batchRepo.listPromotions(),
          resolvedItems.map((it) => ({
            productId: it.productId,
            category: it.category,
            quantity: it.quantity,
            unitPrice: it.unitSalePrice,
            lineTotal: it.lineTotal
          })),
          now
        );
        promotionDiscount = Math.min(afterItemDiscTotal, promoEval.discountAmount);
      }
      const afterPromo = Number(Math.max(0, afterItemDiscTotal - promotionDiscount).toFixed(2));
      const invDiscount = Number(Math.min(afterPromo, Math.max(0, Number(input.invoiceDiscount || 0))).toFixed(2));
      const afterManualInvDisc = Number(Math.max(0, afterPromo - invDiscount).toFixed(2));
      let loyaltyPointsRedeemed = 0;
      let loyaltyDiscount = 0;
      const reqRedeemPoints = Number(input.redeemLoyaltyPoints || 0);
      if (reqRedeemPoints > 0 && customerRow && loyaltyCfg.enabled) {
        const availPoints = Number(customerRow.loyalty_points || 0);
        if (reqRedeemPoints > availPoints) {
          throw new Error(`\u0646\u0642\u0627\u0637 \u0627\u0644\u0648\u0644\u0627\u0621 \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629 (${reqRedeemPoints}) \u0623\u0643\u0628\u0631 \u0645\u0646 \u0631\u0635\u064A\u062F \u0627\u0644\u0639\u0645\u064A\u0644 (${availPoints}).`);
        }
        if (reqRedeemPoints < loyaltyCfg.minRedeemPoints) {
          throw new Error(`\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649 \u0644\u0627\u0633\u062A\u0628\u062F\u0627\u0644 \u0627\u0644\u0646\u0642\u0627\u0637 \u0647\u0648 ${loyaltyCfg.minRedeemPoints} \u0646\u0642\u0637\u0629.`);
        }
        const pointVal = Math.max(0.01, Number(loyaltyCfg.pointValueEgp || 1));
        const maxRedeemableEgp = afterManualInvDisc;
        const requestedEgp = Number((reqRedeemPoints * pointVal).toFixed(2));
        loyaltyDiscount = Number(Math.min(maxRedeemableEgp, requestedEgp).toFixed(2));
        loyaltyPointsRedeemed = Number(Math.min(availPoints, Math.ceil(loyaltyDiscount / pointVal)).toFixed(2));
      }
      const discountTotal = Number((itemDiscounts + promotionDiscount + invDiscount + loyaltyDiscount).toFixed(2));
      const grandTotal = Number(Math.max(0, subtotal - discountTotal).toFixed(2));
      const totalProfit = Number((grandTotal - totalCostAtSale).toFixed(2));
      let storeCreditUsed = 0;
      if (input.useStoreCredit && customerRow && Number(customerRow.store_credit_balance || 0) > 0 && grandTotal > 0) {
        storeCreditUsed = Number(Math.min(grandTotal, Number(customerRow.store_credit_balance || 0)).toFixed(2));
      }
      const remainingToSettle = Number(Math.max(0, grandTotal - storeCreditUsed).toFixed(2));
      if (!input.customerId && remainingToSettle > 1e-3) {
        if (input.paymentMethod === "credit") {
          throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u0627\u0644\u0628\u064A\u0639 \u0622\u062C\u0644 \u0644\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639 \u2014 \u064A\u0631\u062C\u0649 \u0627\u062E\u062A\u064A\u0627\u0631 \u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644.");
        }
        if (Array.isArray(input.allocations) && input.allocations.some((a) => a.method === "credit" && Number(a.amount) > 0)) {
          throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0631\u062D\u064A\u0644 \u0631\u0635\u064A\u062F \u0622\u062C\u0644 \u0644\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639 \u2014 \u064A\u0631\u062C\u0649 \u0627\u062E\u062A\u064A\u0627\u0631 \u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644.");
        }
        if ((!input.allocations || input.allocations.length === 0) && input.paidAmount !== void 0 && Number.isFinite(Number(input.paidAmount)) && roundMoney(Number(input.paidAmount)) < roundMoney(remainingToSettle - 0.01)) {
          throw new Error(
            "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0631\u0643 \u0628\u0627\u0642\u064A \u063A\u064A\u0631 \u0645\u062F\u0641\u0648\u0639 \u0645\u0646 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0644\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639 \u2014 \u064A\u062C\u0628 \u062A\u062D\u0635\u064A\u0644 \u0643\u0627\u0645\u0644 \u0627\u0644\u0645\u0628\u0644\u063A \u0623\u0648 \u0627\u062E\u062A\u064A\u0627\u0631 \u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644."
          );
        }
      }
      let rawAllocations = [];
      if (remainingToSettle > 1e-3) {
        if (Array.isArray(input.allocations) && input.allocations.length > 0) {
          rawAllocations = input.allocations.filter((a) => Number(a.amount) > 0);
        } else if (input.customerId && input.paymentMethod !== "credit" && input.paymentMethod !== "split" && input.paidAmount !== void 0 && Number.isFinite(Number(input.paidAmount)) && roundMoney(Math.max(0, Number(input.paidAmount))) < roundMoney(remainingToSettle - 0.01)) {
          const settledNow = roundMoney(Math.max(0, Number(input.paidAmount)));
          const creditRemainder = roundMoney(remainingToSettle - settledNow);
          if (settledNow > 1e-3) {
            rawAllocations.push({
              treasuryId: input.treasuryId || null,
              method: input.paymentMethod,
              amount: settledNow,
              referenceCode: input.paymentRef || ""
            });
          }
          rawAllocations.push({
            treasuryId: null,
            method: "credit",
            amount: creditRemainder,
            referenceCode: "\u062A\u0631\u062D\u064A\u0644 \u0628\u0627\u0642\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0622\u062C\u0644"
          });
        } else {
          rawAllocations = [
            {
              treasuryId: input.treasuryId || null,
              method: input.paymentMethod === "split" ? "cash" : input.paymentMethod,
              amount: remainingToSettle,
              referenceCode: input.paymentRef || ""
            }
          ];
        }
      }
      if (remainingToSettle > 1e-3 && rawAllocations.length === 0) {
        throw new Error("\u064A\u062C\u0628 \u062A\u062D\u062F\u064A\u062F \u062E\u0632\u064A\u0646\u0629 \u0648\u0637\u0631\u064A\u0642\u0629 \u0633\u062F\u0627\u062F \u0635\u0627\u0644\u062D\u0629 \u0644\u0642\u064A\u0645\u0629 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629.");
      }
      const allocSum = Number(rawAllocations.reduce((s, a) => s + Number(a.amount || 0), 0).toFixed(2));
      if (Math.abs(allocSum - remainingToSettle) > 0.05) {
        throw new Error(
          `\u0645\u062C\u0645\u0648\u0639 \u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u062E\u0632\u0627\u0626\u0646 (${allocSum.toFixed(2)} \u062C.\u0645) \u0644\u0627 \u064A\u0633\u0627\u0648\u064A \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u062A\u062D\u0635\u064A\u0644\u0647 (${remainingToSettle.toFixed(2)} \u062C.\u0645).`
        );
      }
      const resolvedAllocations = rawAllocations.map((a) => {
        const method = a.method;
        const tr = method === "credit" ? null : (a.treasuryId ? allTreasuries.find((t) => t.id === a.treasuryId) : null) || defaultTreasuryForMethod(method);
        const amt = Number(Number(a.amount).toFixed(2));
        const fee = method === "card" ? Number((amt * paymentCfg.cardFeePercent / 100).toFixed(2)) : 0;
        return {
          id: `alloc-${import_node_crypto10.default.randomBytes(4).toString("hex")}`,
          invoiceId: invId,
          treasuryId: (tr == null ? void 0 : tr.id) || null,
          treasuryName: method === "credit" ? "\u062D\u0633\u0627\u0628 \u0639\u0645\u064A\u0644 \u0622\u062C\u0644" : (tr == null ? void 0 : tr.name) || (method === "cash" ? "\u062F\u0631\u062C \u0627\u0644\u0646\u0642\u062F\u064A\u0629" : method === "instapay" ? "\u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A" : method === "vodafone_cash" ? "\u0645\u062D\u0641\u0638\u0629 \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0629" : "\u0645\u0627\u0643\u064A\u0646\u0629 \u0641\u064A\u0632\u0627"),
          method,
          amount: amt,
          feeAmount: fee,
          referenceCode: (a.referenceCode || "").trim()
        };
      });
      const creditPortion = Number(
        resolvedAllocations.filter((a) => a.method === "credit").reduce((s, a) => s + a.amount, 0).toFixed(2)
      );
      if (creditPortion > 0 && !input.customerId) {
        throw new Error("\u064A\u062C\u0628 \u0627\u062E\u062A\u064A\u0627\u0631 \u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644 \u0644\u062A\u0631\u062D\u064A\u0644 \u0627\u0644\u062C\u0632\u0621 \u0627\u0644\u0622\u062C\u0644 \u0639\u0644\u0649 \u062D\u0633\u0627\u0628\u0647.");
      }
      const effectiveMethod = resolvedAllocations.length > 1 || input.paymentMethod === "split" ? "split" : ((_a = resolvedAllocations[0]) == null ? void 0 : _a.method) || input.paymentMethod;
      const settledSum = Number((remainingToSettle - creditPortion).toFixed(2));
      const paidAmount = creditPortion === 0 && effectiveMethod === "cash" && input.paidAmount !== void 0 && Number.isFinite(Number(input.paidAmount)) ? roundMoney(Math.max(remainingToSettle, Number(input.paidAmount))) : settledSum;
      const changeAmount = creditPortion === 0 && effectiveMethod === "cash" ? roundMoney(Math.max(0, paidAmount - remainingToSettle)) : 0;
      const combinedRef = resolvedAllocations.map((a) => a.referenceCode).filter(Boolean).join(" | ") || ((_b = input.paymentRef) == null ? void 0 : _b.trim()) || "";
      const dueDate = creditPortion > 0 ? input.dueDate && String(input.dueDate).trim() ? String(input.dueDate).trim().slice(0, 10) : new Date(Date.now() + 7 * 24 * 3600 * 1e3).toISOString().slice(0, 10) : null;
      const loyaltyPointsEarned = customerRow && loyaltyCfg.enabled && grandTotal > 0 ? Math.floor(grandTotal / Math.max(1, Number(loyaltyCfg.earnRateEgpPerPoint || 50))) : 0;
      const rowHash = computeInvoiceChainHash({
        id: invId,
        invoiceNumber,
        createdAt: now,
        grandTotal,
        totalCostAtSale,
        totalProfit,
        status: "completed",
        prevHash
      });
      this.db.prepare(
        `INSERT INTO invoices (
            id, invoice_number, activity_id, created_at, cashier_name, terminal_name, customer_id, customer_name,
            payment_method, payment_ref, subtotal, discount_total, grand_total, total_cost_at_sale, total_profit,
            paid_amount, change_amount, status, returned_total, due_date, loyalty_points_earned, loyalty_points_redeemed,
            store_credit_used, promotion_discount, exchange_for_invoice_id, notes, prev_hash, row_hash
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        invId,
        invoiceNumber,
        settings.activityId,
        now,
        cashierName,
        terminalName,
        input.customerId || null,
        customerName,
        effectiveMethod,
        combinedRef,
        Number(subtotal.toFixed(2)),
        discountTotal,
        grandTotal,
        Number(totalCostAtSale.toFixed(2)),
        totalProfit,
        paidAmount,
        changeAmount,
        dueDate,
        loyaltyPointsEarned,
        loyaltyPointsRedeemed,
        storeCreditUsed,
        promotionDiscount,
        input.exchangeForInvoiceId || null,
        ((_c = input.notes) == null ? void 0 : _c.trim()) || "",
        prevHash,
        rowHash
      );
      const insItem = this.db.prepare(
        `INSERT INTO invoice_items (id, invoice_id, product_id, product_name, activity_id, unit, quantity, returned_quantity, unit_cost_at_sale, unit_sale_price, price_tier, discount_amount, line_total, line_profit)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`
      );
      for (const item of resolvedItems) {
        insItem.run(
          item.id,
          invId,
          item.productId,
          item.productName,
          item.activityId,
          item.unit,
          item.quantity,
          item.unitCostAtSale,
          item.unitSalePrice,
          item.priceTier || "retail",
          item.discountAmount,
          item.lineTotal,
          item.lineProfit
        );
      }
      if (input.customerId && customerRow) {
        if (creditPortion > 0 && Number(customerRow.credit_limit) > 0 && Number(customerRow.balance_due) + creditPortion > Number(customerRow.credit_limit)) {
          throw new Error(
            `\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0627\u0626\u062A\u0645\u0627\u0646\u064A \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0644\u0644\u0639\u0645\u064A\u0644 (${Number(customerRow.credit_limit).toFixed(2)} \u062C.\u0645). \u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0628\u0639\u062F \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0633\u064A\u062A\u062E\u0637\u0649 \u0627\u0644\u062D\u062F.`
          );
        }
        const nextPoints = Number(
          Math.max(0, Number(customerRow.loyalty_points || 0) - loyaltyPointsRedeemed + loyaltyPointsEarned).toFixed(2)
        );
        const nextStoreCredit = Number(
          Math.max(0, Number(customerRow.store_credit_balance || 0) - storeCreditUsed).toFixed(2)
        );
        this.db.prepare(
          `UPDATE customers
             SET total_purchases = ROUND(total_purchases + ?, 2),
                 balance_due = ROUND(balance_due + ?, 2),
                 loyalty_points = ?,
                 store_credit_balance = ?,
                 last_purchase_at = ?
             WHERE id = ?`
        ).run(grandTotal, creditPortion, nextPoints, nextStoreCredit, now, input.customerId);
      }
      const insAlloc = this.db.prepare(
        `INSERT INTO invoice_payment_allocations (id, invoice_id, treasury_id, treasury_name, method, amount, fee_amount, reference_code)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insTx = this.db.prepare(
        `INSERT INTO payment_transactions (id, invoice_id, invoice_number, treasury_id, treasury_name, method, provider, amount, fee_amount, net_amount, reference_code, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const updTreasury = this.db.prepare(
        `UPDATE treasuries SET current_balance = ROUND(current_balance + ?, 2), updated_at = ? WHERE id = ?`
      );
      for (const alloc of resolvedAllocations) {
        insAlloc.run(
          alloc.id,
          invId,
          alloc.treasuryId,
          alloc.treasuryName,
          alloc.method,
          alloc.amount,
          alloc.feeAmount,
          alloc.referenceCode
        );
        const netAmt = Number((alloc.amount - alloc.feeAmount).toFixed(2));
        insTx.run(
          `tx-${import_node_crypto10.default.randomBytes(4).toString("hex")}`,
          invId,
          invoiceNumber,
          alloc.treasuryId,
          alloc.treasuryName,
          alloc.method,
          alloc.treasuryName,
          alloc.amount,
          alloc.feeAmount,
          netAmt,
          alloc.referenceCode,
          alloc.method === "credit" ? "pending" : "settled",
          now
        );
        if (alloc.treasuryId && alloc.method !== "credit") {
          updTreasury.run(netAmt, now, alloc.treasuryId);
        }
      }
      if (input.quotationId) {
        this.quotationsRepo.markConverted(input.quotationId, invId);
      }
    });
    tx();
    return {
      invoice: this.getInvoiceById(invId),
      updatedProducts,
      movements
    };
  }
  updateSaleInvoice(invoiceId, input) {
    const existing = this.getInvoiceById(invoiceId);
    if (!existing) throw new Error("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.");
    if (existing.status !== "completed" || Number(existing.returnedTotal || 0) > 1e-3 || existing.returns && existing.returns.length > 0) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 \u062A\u0645 \u062A\u0633\u062C\u064A\u0644 \u0645\u0631\u062A\u062C\u0639 \u0639\u0644\u064A\u0647\u0627.");
    }
    if (!input.items || input.items.length === 0) {
      throw new Error("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0644\u0627 \u062A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0623\u064A \u0623\u0635\u0646\u0627\u0641.");
    }
    const license = this.getLicenseStatus();
    if (!license.valid) {
      throw new Error(`\u062A\u0639\u0630\u0631 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629: ${license.reason}`);
    }
    const settings = this.getSettings();
    const loyaltyCfg = settings.loyaltyConfig || DEFAULT_LOYALTY_CONFIG;
    const paymentCfg = this.getPaymentConfig();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const terminalName = (input.terminalName || existing.terminalName || "\u0645\u062D\u0631\u0631 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631").trim();
    const cashierName = (input.cashierName || existing.cashierName || "\u0627\u0644\u0643\u0627\u0634\u064A\u0631").trim();
    const updatedProducts = [];
    const movements = [];
    const allTreasuries = this.getTreasuries();
    const defaultTreasuryForMethod = (m) => {
      const typeMap = {
        cash: "cash_drawer",
        instapay: "instapay",
        vodafone_cash: "wallet",
        card: "bank_pos"
      };
      const tType = typeMap[m];
      if (!tType) return null;
      return allTreasuries.find((t) => t.active && t.type === tType && t.isDefault) || allTreasuries.find((t) => t.active && t.type === tType) || null;
    };
    const tx = this.db.transaction(() => {
      var _a, _b, _c;
      const oldQtyByProd = /* @__PURE__ */ new Map();
      for (const oldItem of existing.items) {
        oldQtyByProd.set(
          oldItem.productId,
          Number(((oldQtyByProd.get(oldItem.productId) || 0) + oldItem.quantity).toFixed(3))
        );
        const prod = this.getProductById(oldItem.productId);
        if (prod) {
          const restoredStock = Number((prod.stockQty + oldItem.quantity).toFixed(3));
          this.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(restoredStock, now, prod.id);
          this.batchRepo.restoreBatchQty(prod.id, oldItem.quantity);
        }
      }
      const prevAllocs = existing.allocations && existing.allocations.length > 0 ? existing.allocations.map((a) => ({
        treasuryId: a.treasuryId,
        method: a.method,
        netAmt: Number((a.amount - a.feeAmount).toFixed(2)),
        grossAmt: Number(a.amount)
      })) : this.resolveNormalizedAllocations(existing).map((a) => {
        var _a2;
        return {
          treasuryId: ((_a2 = defaultTreasuryForMethod(a.method)) == null ? void 0 : _a2.id) || null,
          method: a.method,
          netAmt: Number((a.amount - a.feeAmount).toFixed(2)),
          grossAmt: Number(a.amount)
        };
      });
      const prevCreditPortion = Number(
        prevAllocs.filter((a) => a.method === "credit").reduce((s, a) => s + a.grossAmt, 0).toFixed(2)
      );
      for (const a of prevAllocs) {
        if (a.method === "credit") continue;
        const trId = a.treasuryId || ((_a = defaultTreasuryForMethod(a.method)) == null ? void 0 : _a.id) || null;
        if (trId) {
          this.db.prepare("UPDATE treasuries SET current_balance = ROUND(current_balance - ?, 2), updated_at = ? WHERE id = ?").run(a.netAmt, now, trId);
        }
      }
      if (existing.customerId) {
        const oldCust = this.db.prepare("SELECT balance_due, total_purchases, loyalty_points, store_credit_balance FROM customers WHERE id = ?").get(existing.customerId);
        if (oldCust) {
          const revPurchases = Number(Math.max(0, Number(oldCust.total_purchases || 0) - existing.grandTotal).toFixed(2));
          const revDue = Number(Math.max(0, Number(oldCust.balance_due || 0) - prevCreditPortion).toFixed(2));
          const revPoints = Number(
            Math.max(
              0,
              Number(oldCust.loyalty_points || 0) - Number(existing.loyaltyPointsEarned || 0) + Number(existing.loyaltyPointsRedeemed || 0)
            ).toFixed(2)
          );
          const revStoreCredit = Number(
            (Number(oldCust.store_credit_balance || 0) + Number(existing.storeCreditUsed || 0)).toFixed(2)
          );
          this.db.prepare(
            `UPDATE customers
               SET total_purchases = ?, balance_due = ?, loyalty_points = ?, store_credit_balance = ?
               WHERE id = ?`
          ).run(revPurchases, revDue, revPoints, revStoreCredit, existing.customerId);
        }
      }
      this.db.prepare("DELETE FROM invoice_items WHERE invoice_id = ?").run(invoiceId);
      this.db.prepare("DELETE FROM invoice_payment_allocations WHERE invoice_id = ?").run(invoiceId);
      this.db.prepare("DELETE FROM payment_transactions WHERE invoice_id = ?").run(invoiceId);
      let customerName = "\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639";
      let customerRow;
      if (input.customerId) {
        customerRow = this.db.prepare("SELECT id, name, balance_due, credit_limit, loyalty_points, store_credit_balance FROM customers WHERE id = ?").get(input.customerId);
        if (!customerRow) {
          throw new Error("\u0627\u0644\u0639\u0645\u064A\u0644 \u0627\u0644\u0645\u062E\u062A\u0627\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645.");
        }
        customerName = customerRow.name;
      }
      let subtotal = 0;
      let itemDiscounts = 0;
      let totalCostAtSale = 0;
      const resolvedItems = [];
      const newQtyByProd = /* @__PURE__ */ new Map();
      for (const reqItem of input.items) {
        const qty = Number(reqItem.quantity);
        if (!Number.isFinite(qty) || qty <= 0) throw new Error("\u0627\u0644\u0643\u0645\u064A\u0629 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631.");
        const prod = this.getProductById(reqItem.productId);
        if (!prod) throw new Error("\u0623\u062D\u062F \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
        if (!settings.allowNegativeStock && prod.stockQty < qty) {
          throw new Error(`\u0627\u0644\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0645\u0646 "${prod.name}" \u0647\u064A (${prod.stockQty} ${prod.unit}) \u0641\u0642\u0637.`);
        }
        const requestedTier = reqItem.priceTier === "wholesale" || reqItem.priceTier === "half_wholesale" || reqItem.priceTier === "custom" ? reqItem.priceTier : "retail";
        let resolvedUnitPrice = prod.currentSalePrice;
        let resolvedTier = requestedTier;
        if (reqItem.unitSalePrice !== void 0 && reqItem.unitSalePrice !== null) {
          const overrideNum = Number(reqItem.unitSalePrice);
          if (!Number.isFinite(overrideNum) || overrideNum < 0) {
            throw new Error(`\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639 \u0644\u0644\u0635\u0646\u0641 "${prod.name}" \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.`);
          }
          resolvedUnitPrice = Number(overrideNum.toFixed(2));
          if (resolvedTier === "retail" && Math.abs(resolvedUnitPrice - prod.currentSalePrice) > 0.01) {
            resolvedTier = "custom";
          }
        } else if (requestedTier === "wholesale") {
          resolvedUnitPrice = prod.wholesalePrice > 0 ? prod.wholesalePrice : prod.currentSalePrice;
        } else if (requestedTier === "half_wholesale") {
          resolvedUnitPrice = prod.halfWholesalePrice > 0 ? prod.halfWholesalePrice : prod.currentSalePrice;
        } else {
          resolvedUnitPrice = prod.currentSalePrice;
        }
        const nextStock = Number((prod.stockQty - qty).toFixed(3));
        this.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(nextStock, now, prod.id);
        this.batchRepo.consumeFefoBatches(prod.id, qty);
        newQtyByProd.set(prod.id, Number(((newQtyByProd.get(prod.id) || 0) + qty).toFixed(3)));
        const oldCostItem = existing.items.find((it) => it.productId === prod.id);
        const unitCostAtSale = oldCostItem ? oldCostItem.unitCostAtSale : prod.currentCostPrice;
        const disc = Math.max(0, Number(reqItem.discountAmount || 0));
        const gross = Number((resolvedUnitPrice * qty).toFixed(2));
        const cappedDisc = Math.min(gross, disc);
        const lineTotal = Number(Math.max(0, gross - cappedDisc).toFixed(2));
        const lineCost = Number((unitCostAtSale * qty).toFixed(2));
        const lineProfit = Number((lineTotal - lineCost).toFixed(2));
        subtotal += gross;
        itemDiscounts += cappedDisc;
        totalCostAtSale += lineCost;
        resolvedItems.push({
          id: `item-${import_node_crypto10.default.randomBytes(4).toString("hex")}`,
          invoiceId,
          productId: prod.id,
          productName: prod.name,
          category: prod.category,
          activityId: prod.activityId,
          unit: prod.unit,
          quantity: qty,
          returnedQuantity: 0,
          unitCostAtSale,
          unitSalePrice: resolvedUnitPrice,
          priceTier: resolvedTier,
          discountAmount: cappedDisc,
          lineTotal,
          lineProfit
        });
      }
      const affectedProductIds = /* @__PURE__ */ new Set([...oldQtyByProd.keys(), ...newQtyByProd.keys()]);
      for (const pid of affectedProductIds) {
        const oldQ = oldQtyByProd.get(pid) || 0;
        const newQ = newQtyByProd.get(pid) || 0;
        const netStockDelta = Number((oldQ - newQ).toFixed(3));
        const prodAfter = this.getProductById(pid);
        if (!prodAfter) continue;
        if (Math.abs(netStockDelta) > 1e-4) {
          const moveId = `mv-${import_node_crypto10.default.randomBytes(4).toString("hex")}`;
          this.db.prepare(
            `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            moveId,
            prodAfter.id,
            prodAfter.name,
            netStockDelta,
            prodAfter.stockQty,
            `\u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639 ${existing.invoiceNumber}`,
            terminalName,
            cashierName,
            now
          );
          updatedProducts.push(prodAfter);
          movements.push(this.getMovementById(moveId));
        }
      }
      const afterItemDiscTotal = Number(Math.max(0, subtotal - itemDiscounts).toFixed(2));
      let promotionDiscount = 0;
      if (input.applyPromotion) {
        const promoEval = findBestPromotion(
          this.batchRepo.listPromotions(),
          resolvedItems.map((it) => ({
            productId: it.productId,
            category: it.category,
            quantity: it.quantity,
            unitPrice: it.unitSalePrice,
            lineTotal: it.lineTotal
          })),
          existing.createdAt
        );
        promotionDiscount = Math.min(afterItemDiscTotal, promoEval.discountAmount);
      }
      const afterPromo = Number(Math.max(0, afterItemDiscTotal - promotionDiscount).toFixed(2));
      const invDiscount = Number(Math.min(afterPromo, Math.max(0, Number(input.invoiceDiscount || 0))).toFixed(2));
      const afterManualInvDisc = Number(Math.max(0, afterPromo - invDiscount).toFixed(2));
      let loyaltyPointsRedeemed = 0;
      let loyaltyDiscount = 0;
      const reqRedeemPoints = Number(input.redeemLoyaltyPoints || 0);
      if (reqRedeemPoints > 0 && customerRow && loyaltyCfg.enabled) {
        const availPoints = Number(customerRow.loyalty_points || 0);
        if (reqRedeemPoints > availPoints) {
          throw new Error(`\u0646\u0642\u0627\u0637 \u0627\u0644\u0648\u0644\u0627\u0621 \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629 (${reqRedeemPoints}) \u0623\u0643\u0628\u0631 \u0645\u0646 \u0631\u0635\u064A\u062F \u0627\u0644\u0639\u0645\u064A\u0644 (${availPoints}).`);
        }
        if (reqRedeemPoints < loyaltyCfg.minRedeemPoints) {
          throw new Error(`\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649 \u0644\u0627\u0633\u062A\u0628\u062F\u0627\u0644 \u0627\u0644\u0646\u0642\u0627\u0637 \u0647\u0648 ${loyaltyCfg.minRedeemPoints} \u0646\u0642\u0637\u0629.`);
        }
        const pointVal = Math.max(0.01, Number(loyaltyCfg.pointValueEgp || 1));
        const maxRedeemableEgp = afterManualInvDisc;
        const requestedEgp = Number((reqRedeemPoints * pointVal).toFixed(2));
        loyaltyDiscount = Number(Math.min(maxRedeemableEgp, requestedEgp).toFixed(2));
        loyaltyPointsRedeemed = Number(Math.min(availPoints, Math.ceil(loyaltyDiscount / pointVal)).toFixed(2));
      }
      const discountTotal = Number((itemDiscounts + promotionDiscount + invDiscount + loyaltyDiscount).toFixed(2));
      const grandTotal = Number(Math.max(0, subtotal - discountTotal).toFixed(2));
      const totalProfit = Number((grandTotal - totalCostAtSale).toFixed(2));
      let storeCreditUsed = 0;
      if (input.useStoreCredit && customerRow && Number(customerRow.store_credit_balance || 0) > 0 && grandTotal > 0) {
        storeCreditUsed = Number(Math.min(grandTotal, Number(customerRow.store_credit_balance || 0)).toFixed(2));
      }
      const remainingToSettle = Number(Math.max(0, grandTotal - storeCreditUsed).toFixed(2));
      if (!input.customerId && remainingToSettle > 1e-3) {
        if (input.paymentMethod === "credit") {
          throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u0627\u0644\u0628\u064A\u0639 \u0622\u062C\u0644 \u0644\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639 \u2014 \u064A\u0631\u062C\u0649 \u0627\u062E\u062A\u064A\u0627\u0631 \u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644.");
        }
        if (Array.isArray(input.allocations) && input.allocations.some((a) => a.method === "credit" && Number(a.amount) > 0)) {
          throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0631\u062D\u064A\u0644 \u0631\u0635\u064A\u062F \u0622\u062C\u0644 \u0644\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639 \u2014 \u064A\u0631\u062C\u0649 \u0627\u062E\u062A\u064A\u0627\u0631 \u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644.");
        }
        if ((!input.allocations || input.allocations.length === 0) && input.paidAmount !== void 0 && Number.isFinite(Number(input.paidAmount)) && roundMoney(Number(input.paidAmount)) < roundMoney(remainingToSettle - 0.01)) {
          throw new Error(
            "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0631\u0643 \u0628\u0627\u0642\u064A \u063A\u064A\u0631 \u0645\u062F\u0641\u0648\u0639 \u0645\u0646 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0644\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A \u0633\u0631\u064A\u0639 \u2014 \u064A\u062C\u0628 \u062A\u062D\u0635\u064A\u0644 \u0643\u0627\u0645\u0644 \u0627\u0644\u0645\u0628\u0644\u063A \u0623\u0648 \u062E\u0635\u0645 \u0627\u0644\u0641\u0643\u0629 \u0623\u0648 \u0627\u062E\u062A\u064A\u0627\u0631 \u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644."
          );
        }
      }
      let rawAllocations = [];
      if (remainingToSettle > 1e-3) {
        if (Array.isArray(input.allocations) && input.allocations.length > 0) {
          rawAllocations = input.allocations.filter((a) => Number(a.amount) > 0);
        } else if (input.customerId && input.paymentMethod !== "credit" && input.paymentMethod !== "split" && input.paidAmount !== void 0 && Number.isFinite(Number(input.paidAmount)) && roundMoney(Math.max(0, Number(input.paidAmount))) < roundMoney(remainingToSettle - 0.01)) {
          const settledNow = roundMoney(Math.max(0, Number(input.paidAmount)));
          const creditRemainder = roundMoney(remainingToSettle - settledNow);
          if (settledNow > 1e-3) {
            rawAllocations.push({
              treasuryId: input.treasuryId || null,
              method: input.paymentMethod,
              amount: settledNow,
              referenceCode: input.paymentRef || ""
            });
          }
          rawAllocations.push({
            treasuryId: null,
            method: "credit",
            amount: creditRemainder,
            referenceCode: "\u062A\u0631\u062D\u064A\u0644 \u0628\u0627\u0642\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0622\u062C\u0644"
          });
        } else {
          rawAllocations = [
            {
              treasuryId: input.treasuryId || null,
              method: input.paymentMethod === "split" ? "cash" : input.paymentMethod,
              amount: remainingToSettle,
              referenceCode: input.paymentRef || ""
            }
          ];
        }
      }
      if (remainingToSettle > 1e-3 && rawAllocations.length === 0) {
        throw new Error("\u064A\u062C\u0628 \u062A\u062D\u062F\u064A\u062F \u062E\u0632\u064A\u0646\u0629 \u0648\u0637\u0631\u064A\u0642\u0629 \u0633\u062F\u0627\u062F \u0635\u0627\u0644\u062D\u0629 \u0644\u0642\u064A\u0645\u0629 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629.");
      }
      const allocSum = Number(rawAllocations.reduce((s, a) => s + Number(a.amount || 0), 0).toFixed(2));
      if (Math.abs(allocSum - remainingToSettle) > 0.05) {
        throw new Error(
          `\u0645\u062C\u0645\u0648\u0639 \u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u062E\u0632\u0627\u0626\u0646 (${allocSum.toFixed(2)} \u062C.\u0645) \u0644\u0627 \u064A\u0633\u0627\u0648\u064A \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u062A\u062D\u0635\u064A\u0644\u0647 (${remainingToSettle.toFixed(2)} \u062C.\u0645).`
        );
      }
      const resolvedAllocations = rawAllocations.map((a) => {
        const method = a.method;
        const tr = method === "credit" ? null : (a.treasuryId ? allTreasuries.find((t) => t.id === a.treasuryId) : null) || defaultTreasuryForMethod(method);
        const amt = Number(Number(a.amount).toFixed(2));
        const fee = method === "card" ? Number((amt * paymentCfg.cardFeePercent / 100).toFixed(2)) : 0;
        return {
          id: `alloc-${import_node_crypto10.default.randomBytes(4).toString("hex")}`,
          invoiceId,
          treasuryId: (tr == null ? void 0 : tr.id) || null,
          treasuryName: method === "credit" ? "\u062D\u0633\u0627\u0628 \u0639\u0645\u064A\u0644 \u0622\u062C\u0644" : (tr == null ? void 0 : tr.name) || (method === "cash" ? "\u062F\u0631\u062C \u0627\u0644\u0646\u0642\u062F\u064A\u0629" : method === "instapay" ? "\u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A" : method === "vodafone_cash" ? "\u0645\u062D\u0641\u0638\u0629 \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0629" : "\u0645\u0627\u0643\u064A\u0646\u0629 \u0641\u064A\u0632\u0627"),
          method,
          amount: amt,
          feeAmount: fee,
          referenceCode: (a.referenceCode || "").trim()
        };
      });
      const creditPortion = Number(
        resolvedAllocations.filter((a) => a.method === "credit").reduce((s, a) => s + a.amount, 0).toFixed(2)
      );
      if (creditPortion > 0 && !input.customerId) {
        throw new Error("\u064A\u062C\u0628 \u0627\u062E\u062A\u064A\u0627\u0631 \u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644 \u0644\u062A\u0631\u062D\u064A\u0644 \u0627\u0644\u062C\u0632\u0621 \u0627\u0644\u0622\u062C\u0644 \u0639\u0644\u0649 \u062D\u0633\u0627\u0628\u0647.");
      }
      const effectiveMethod = resolvedAllocations.length > 1 || input.paymentMethod === "split" ? "split" : ((_b = resolvedAllocations[0]) == null ? void 0 : _b.method) || input.paymentMethod;
      const settledSum = Number((remainingToSettle - creditPortion).toFixed(2));
      const paidAmount = creditPortion === 0 && effectiveMethod === "cash" && input.paidAmount !== void 0 && Number.isFinite(Number(input.paidAmount)) ? roundMoney(Math.max(remainingToSettle, Number(input.paidAmount))) : settledSum;
      const changeAmount = creditPortion === 0 && effectiveMethod === "cash" ? roundMoney(Math.max(0, paidAmount - remainingToSettle)) : 0;
      const combinedRef = resolvedAllocations.map((a) => a.referenceCode).filter(Boolean).join(" | ") || ((_c = input.paymentRef) == null ? void 0 : _c.trim()) || "";
      const dueDate = creditPortion > 0 ? input.dueDate && String(input.dueDate).trim() ? String(input.dueDate).trim().slice(0, 10) : existing.dueDate || new Date(Date.now() + 7 * 24 * 3600 * 1e3).toISOString().slice(0, 10) : null;
      const loyaltyPointsEarned = customerRow && loyaltyCfg.enabled && grandTotal > 0 ? Math.floor(grandTotal / Math.max(1, Number(loyaltyCfg.earnRateEgpPerPoint || 50))) : 0;
      this.db.prepare(
        `UPDATE invoices
           SET customer_id = ?, customer_name = ?, payment_method = ?, payment_ref = ?,
               subtotal = ?, discount_total = ?, grand_total = ?, total_cost_at_sale = ?,
               total_profit = ?, paid_amount = ?, change_amount = ?, due_date = ?,
               loyalty_points_earned = ?, loyalty_points_redeemed = ?, store_credit_used = ?,
               promotion_discount = ?, notes = ?
           WHERE id = ?`
      ).run(
        input.customerId || null,
        customerName,
        effectiveMethod,
        combinedRef,
        Number(subtotal.toFixed(2)),
        discountTotal,
        grandTotal,
        Number(totalCostAtSale.toFixed(2)),
        totalProfit,
        paidAmount,
        changeAmount,
        dueDate,
        loyaltyPointsEarned,
        loyaltyPointsRedeemed,
        storeCreditUsed,
        promotionDiscount,
        input.notes !== void 0 ? String(input.notes).trim() : existing.notes,
        invoiceId
      );
      const insItem = this.db.prepare(
        `INSERT INTO invoice_items (id, invoice_id, product_id, product_name, activity_id, unit, quantity, returned_quantity, unit_cost_at_sale, unit_sale_price, price_tier, discount_amount, line_total, line_profit)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`
      );
      for (const item of resolvedItems) {
        insItem.run(
          item.id,
          invoiceId,
          item.productId,
          item.productName,
          item.activityId,
          item.unit,
          item.quantity,
          item.unitCostAtSale,
          item.unitSalePrice,
          item.priceTier || "retail",
          item.discountAmount,
          item.lineTotal,
          item.lineProfit
        );
      }
      if (input.customerId && customerRow) {
        if (creditPortion > 0 && Number(customerRow.credit_limit) > 0 && Number(customerRow.balance_due) + creditPortion > Number(customerRow.credit_limit)) {
          throw new Error(
            `\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0627\u0626\u062A\u0645\u0627\u0646\u064A \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0644\u0644\u0639\u0645\u064A\u0644 (${Number(customerRow.credit_limit).toFixed(2)} \u062C.\u0645). \u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0628\u0639\u062F \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0633\u064A\u062A\u062E\u0637\u0649 \u0627\u0644\u062D\u062F.`
          );
        }
        const nextPoints = Number(
          Math.max(0, Number(customerRow.loyalty_points || 0) - loyaltyPointsRedeemed + loyaltyPointsEarned).toFixed(2)
        );
        const nextStoreCredit = Number(
          Math.max(0, Number(customerRow.store_credit_balance || 0) - storeCreditUsed).toFixed(2)
        );
        this.db.prepare(
          `UPDATE customers
             SET total_purchases = ROUND(total_purchases + ?, 2),
                 balance_due = ROUND(balance_due + ?, 2),
                 loyalty_points = ?,
                 store_credit_balance = ?,
                 last_purchase_at = ?
             WHERE id = ?`
        ).run(grandTotal, creditPortion, nextPoints, nextStoreCredit, now, input.customerId);
      }
      const insAlloc = this.db.prepare(
        `INSERT INTO invoice_payment_allocations (id, invoice_id, treasury_id, treasury_name, method, amount, fee_amount, reference_code)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insTx = this.db.prepare(
        `INSERT INTO payment_transactions (id, invoice_id, invoice_number, treasury_id, treasury_name, method, provider, amount, fee_amount, net_amount, reference_code, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const updTreasury = this.db.prepare(
        `UPDATE treasuries SET current_balance = ROUND(current_balance + ?, 2), updated_at = ? WHERE id = ?`
      );
      for (const alloc of resolvedAllocations) {
        insAlloc.run(
          alloc.id,
          invoiceId,
          alloc.treasuryId,
          alloc.treasuryName,
          alloc.method,
          alloc.amount,
          alloc.feeAmount,
          alloc.referenceCode
        );
        const netAmt = Number((alloc.amount - alloc.feeAmount).toFixed(2));
        insTx.run(
          `tx-${import_node_crypto10.default.randomBytes(4).toString("hex")}`,
          invoiceId,
          existing.invoiceNumber,
          alloc.treasuryId,
          alloc.treasuryName,
          alloc.method,
          alloc.treasuryName,
          alloc.amount,
          alloc.feeAmount,
          netAmt,
          alloc.referenceCode,
          alloc.method === "credit" ? "pending" : "settled",
          existing.createdAt
        );
        if (alloc.treasuryId && alloc.method !== "credit") {
          updTreasury.run(netAmt, now, alloc.treasuryId);
        }
      }
      this.recomputeChainFromAuthorizedMutation();
    });
    tx();
    return {
      invoice: this.getInvoiceById(invoiceId),
      updatedProducts,
      movements
    };
  }
  returnInvoice(invoiceId, actorName, terminalName) {
    const existing = this.getInvoiceById(invoiceId);
    if (!existing) throw new Error("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.");
    if (existing.status === "returned") throw new Error("\u062A\u0645 \u0639\u0645\u0644 \u0645\u0631\u062A\u062C\u0639 \u0644\u0647\u0630\u0647 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u0627\u0644\u0641\u0639\u0644.");
    const safeActor = (actorName || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644").trim();
    const safeTerminal = (terminalName || "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631").trim();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const updatedProducts = [];
    const movements = [];
    const allTreasuries = this.getTreasuries();
    const defaultTreasuryForMethod = (m) => {
      const typeMap = {
        cash: "cash_drawer",
        instapay: "instapay",
        vodafone_cash: "wallet",
        card: "bank_pos"
      };
      const tType = typeMap[m];
      if (!tType) return null;
      return allTreasuries.find((t) => t.active && t.type === tType && t.isDefault) || allTreasuries.find((t) => t.active && t.type === tType) || null;
    };
    const tx = this.db.transaction(() => {
      for (const item of existing.items) {
        const remainingQty = Number(Math.max(0, item.quantity - Number(item.returnedQuantity || 0)).toFixed(3));
        if (remainingQty <= 1e-4) continue;
        const prod = this.getProductById(item.productId);
        if (prod) {
          const nextStock = Number((prod.stockQty + remainingQty).toFixed(3));
          this.db.prepare("UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?").run(nextStock, now, prod.id);
          this.batchRepo.restoreBatchQty(prod.id, remainingQty);
          const moveId = `mv-${import_node_crypto10.default.randomBytes(4).toString("hex")}`;
          this.db.prepare(
            `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            moveId,
            prod.id,
            prod.name,
            remainingQty,
            nextStock,
            `\u0645\u0631\u062A\u062C\u0639 \u0641\u0627\u062A\u0648\u0631\u0629 ${existing.invoiceNumber}`,
            safeTerminal,
            safeActor,
            now
          );
          updatedProducts.push({ ...prod, stockQty: nextStock, updatedAt: now });
          movements.push(this.getMovementById(moveId));
        }
        this.db.prepare("UPDATE invoice_items SET returned_quantity = ? WHERE id = ?").run(item.quantity, item.id);
      }
      const originalTotal = Number((existing.grandTotal + Number(existing.returnedTotal || 0)).toFixed(2));
      const scale = originalTotal > 0 ? existing.grandTotal / originalTotal : 1;
      const normalizedAllocs = existing.allocations && existing.allocations.length > 0 ? existing.allocations.map((a) => ({
        treasuryId: a.treasuryId,
        method: a.method,
        netRefund: Number(((a.amount - a.feeAmount) * scale).toFixed(2)),
        grossRefund: Number((a.amount * scale).toFixed(2))
      })) : this.resolveNormalizedAllocations(existing).map((a) => ({
        treasuryId: null,
        method: a.method,
        netRefund: Number(((a.amount - a.feeAmount) * scale).toFixed(2)),
        grossRefund: Number((a.amount * scale).toFixed(2))
      }));
      const creditPortion = Number(
        normalizedAllocs.filter((a) => a.method === "credit").reduce((s, a) => s + a.grossRefund, 0).toFixed(2)
      );
      let cashDrawerRefunded = 0;
      const updTr = this.db.prepare(
        "UPDATE treasuries SET current_balance = ROUND(current_balance - ?, 2), updated_at = ? WHERE id = ?"
      );
      for (const alloc of normalizedAllocs) {
        if (alloc.method === "credit") continue;
        const tr = (alloc.treasuryId ? allTreasuries.find((t) => t.id === alloc.treasuryId) : null) || defaultTreasuryForMethod(alloc.method);
        if (tr) {
          updTr.run(alloc.netRefund, now, tr.id);
          if (tr.type === "cash_drawer" || alloc.method === "cash") {
            cashDrawerRefunded = Number((cashDrawerRefunded + alloc.grossRefund).toFixed(2));
          }
        } else if (alloc.method === "cash") {
          cashDrawerRefunded = Number((cashDrawerRefunded + alloc.grossRefund).toFixed(2));
        }
      }
      if (existing.customerId) {
        const custRow = this.db.prepare("SELECT balance_due, total_purchases, store_credit_balance, loyalty_points FROM customers WHERE id = ?").get(existing.customerId);
        if (custRow) {
          const nextDue = Number(Math.max(0, Number(custRow.balance_due) - creditPortion).toFixed(2));
          const nextPurchases = Number(Math.max(0, Number(custRow.total_purchases) - existing.grandTotal).toFixed(2));
          const pointsDeduct = Number((Number(existing.loyaltyPointsEarned || 0) * scale).toFixed(2));
          const nextPoints = Number(Math.max(0, Number(custRow.loyalty_points || 0) - pointsDeduct).toFixed(2));
          const storeCreditRestored = Number(
            (Number(custRow.store_credit_balance || 0) + Number(existing.storeCreditUsed || 0) * scale).toFixed(2)
          );
          this.db.prepare(
            `UPDATE customers
               SET balance_due = ?, total_purchases = ?, loyalty_points = ?, store_credit_balance = ?
               WHERE id = ?`
          ).run(nextDue, nextPurchases, nextPoints, storeCreditRestored, existing.customerId);
        }
      }
      const retId = `ret-${import_node_crypto10.default.randomBytes(4).toString("hex")}`;
      this.db.prepare(
        `INSERT INTO invoice_returns (
            id, invoice_id, created_at, actor_name, reason, return_total, cash_refunded,
            credit_debt_reduced, store_credit_added, treasury_id, treasury_name,
            exchange_invoice_id, exchange_invoice_number
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '\u0645\u0631\u062A\u062C\u0639 \u0641\u0627\u062A\u0648\u0631\u0629 \u0643\u0627\u0645\u0644', NULL, NULL)`
      ).run(
        retId,
        invoiceId,
        now,
        safeActor,
        `\u0645\u0631\u062A\u062C\u0639 \u0643\u0627\u0645\u0644 ${existing.invoiceNumber}`,
        existing.grandTotal,
        cashDrawerRefunded,
        creditPortion,
        Number((Number(existing.storeCreditUsed || 0) * scale).toFixed(2))
      );
      this.db.prepare("UPDATE invoices SET status = 'returned' WHERE id = ?").run(invoiceId);
      this.recomputeChainFromAuthorizedMutation();
      this.db.prepare("UPDATE payment_transactions SET status = 'refunded' WHERE invoice_id = ?").run(invoiceId);
    });
    tx();
    return {
      invoice: this.getInvoiceById(invoiceId),
      updatedProducts,
      movements
    };
  }
  partialReturnOrExchange(input) {
    return executePartialReturnOrExchange(
      {
        db: this.db,
        batchRepo: this.batchRepo,
        getInvoiceById: (id) => this.getInvoiceById(id),
        getProductById: (id) => this.getProductById(id),
        getMovementById: (id) => this.getMovementById(id),
        getTreasuries: () => this.getTreasuries(),
        recomputeChain: () => this.recomputeChainFromAuthorizedMutation(),
        createSaleInvoice: (args) => this.createSaleInvoice(args)
      },
      input
    );
  }
  recomputeChainFromAuthorizedMutation() {
    const rows = this.db.prepare(
      `SELECT id, invoice_number, created_at, grand_total, total_cost_at_sale, total_profit, status
         FROM invoices ORDER BY created_at ASC, id ASC`
    ).all();
    let prev = GENESIS_HASH;
    const upd = this.db.prepare("UPDATE invoices SET prev_hash = ?, row_hash = ? WHERE id = ?");
    for (const r of rows) {
      const nextHash = computeInvoiceChainHash({
        id: r.id,
        invoiceNumber: r.invoice_number,
        createdAt: r.created_at,
        grandTotal: r.grand_total,
        totalCostAtSale: r.total_cost_at_sale,
        totalProfit: r.total_profit,
        status: r.status,
        prevHash: prev
      });
      upd.run(prev, nextHash, r.id);
      prev = nextHash;
    }
  }
  mapReturnRecordsByInvoice() {
    const retRows = this.db.prepare("SELECT * FROM invoice_returns ORDER BY created_at ASC").all();
    const itemRows = this.db.prepare("SELECT * FROM invoice_return_items").all();
    const itemsByRet = /* @__PURE__ */ new Map();
    for (const ir of itemRows) {
      const rid = String(ir.return_id);
      const list = itemsByRet.get(rid) || [];
      list.push({
        id: String(ir.id),
        returnId: rid,
        invoiceItemId: String(ir.invoice_item_id),
        productId: String(ir.product_id),
        productName: String(ir.product_name),
        quantity: Number(ir.quantity),
        refundAmount: Number(ir.refund_amount),
        costRecovered: Number(ir.cost_recovered)
      });
      itemsByRet.set(rid, list);
    }
    const byInv = /* @__PURE__ */ new Map();
    for (const rr of retRows) {
      const invId = String(rr.invoice_id);
      const list = byInv.get(invId) || [];
      list.push({
        id: String(rr.id),
        invoiceId: invId,
        createdAt: String(rr.created_at),
        actorName: String(rr.actor_name),
        reason: String(rr.reason || ""),
        returnTotal: Number(rr.return_total || 0),
        cashRefunded: Number(rr.cash_refunded || 0),
        creditDebtReduced: Number(rr.credit_debt_reduced || 0),
        storeCreditAdded: Number(rr.store_credit_added || 0),
        treasuryId: rr.treasury_id ? String(rr.treasury_id) : null,
        treasuryName: String(rr.treasury_name || ""),
        exchangeInvoiceId: rr.exchange_invoice_id ? String(rr.exchange_invoice_id) : null,
        exchangeInvoiceNumber: rr.exchange_invoice_number ? String(rr.exchange_invoice_number) : null,
        items: itemsByRet.get(String(rr.id)) || []
      });
      byInv.set(invId, list);
    }
    return byInv;
  }
  getInvoices() {
    const rows = this.db.prepare("SELECT * FROM invoices ORDER BY created_at DESC").all();
    const itemRows = this.db.prepare("SELECT * FROM invoice_items").all();
    const itemsByInv = /* @__PURE__ */ new Map();
    for (const r of itemRows) {
      const invId = String(r.invoice_id);
      const list = itemsByInv.get(invId) || [];
      list.push({
        id: String(r.id),
        invoiceId: invId,
        productId: String(r.product_id),
        productName: String(r.product_name),
        activityId: String(r.activity_id || "grocery"),
        unit: String(r.unit),
        quantity: Number(r.quantity),
        returnedQuantity: Number(r.returned_quantity || 0),
        unitCostAtSale: Number(r.unit_cost_at_sale),
        unitSalePrice: Number(r.unit_sale_price),
        priceTier: String(r.price_tier || "retail"),
        discountAmount: Number(r.discount_amount),
        lineTotal: Number(r.line_total),
        lineProfit: Number(r.line_profit)
      });
      itemsByInv.set(invId, list);
    }
    const allocRows = this.db.prepare("SELECT * FROM invoice_payment_allocations").all();
    const allocsByInv = /* @__PURE__ */ new Map();
    for (const r of allocRows) {
      const invId = String(r.invoice_id);
      const list = allocsByInv.get(invId) || [];
      list.push({
        id: String(r.id),
        invoiceId: invId,
        treasuryId: r.treasury_id ? String(r.treasury_id) : null,
        treasuryName: String(r.treasury_name),
        method: String(r.method),
        amount: Number(r.amount),
        feeAmount: Number(r.fee_amount),
        referenceCode: String(r.reference_code || "")
      });
      allocsByInv.set(invId, list);
    }
    const returnsByInv = this.mapReturnRecordsByInvoice();
    return rows.map((r) => ({
      id: String(r.id),
      invoiceNumber: String(r.invoice_number),
      activityId: String(r.activity_id || "grocery"),
      createdAt: String(r.created_at),
      cashierName: String(r.cashier_name),
      terminalName: String(r.terminal_name),
      customerId: r.customer_id ? String(r.customer_id) : null,
      customerName: String(r.customer_name),
      paymentMethod: String(r.payment_method),
      paymentRef: String(r.payment_ref || ""),
      subtotal: Number(r.subtotal),
      discountTotal: Number(r.discount_total),
      grandTotal: Number(r.grand_total),
      totalCostAtSale: Number(r.total_cost_at_sale),
      totalProfit: Number(r.total_profit),
      paidAmount: Number(r.paid_amount),
      changeAmount: Number(r.change_amount),
      status: String(r.status),
      returnedTotal: Number(r.returned_total || 0),
      dueDate: r.due_date ? String(r.due_date) : null,
      loyaltyPointsEarned: Number(r.loyalty_points_earned || 0),
      loyaltyPointsRedeemed: Number(r.loyalty_points_redeemed || 0),
      storeCreditUsed: Number(r.store_credit_used || 0),
      promotionDiscount: Number(r.promotion_discount || 0),
      exchangeForInvoiceId: r.exchange_for_invoice_id ? String(r.exchange_for_invoice_id) : null,
      notes: String(r.notes || ""),
      prevHash: String(r.prev_hash),
      rowHash: String(r.row_hash),
      items: itemsByInv.get(String(r.id)) || [],
      allocations: allocsByInv.get(String(r.id)) || [],
      returns: returnsByInv.get(String(r.id)) || []
    }));
  }
  getInvoiceById(id) {
    const r = this.db.prepare("SELECT * FROM invoices WHERE id = ?").get(id);
    if (!r) return null;
    const itemRows = this.db.prepare("SELECT * FROM invoice_items WHERE invoice_id = ?").all(id);
    const allocRows = this.db.prepare("SELECT * FROM invoice_payment_allocations WHERE invoice_id = ?").all(id);
    const returnsByInv = this.mapReturnRecordsByInvoice();
    return {
      id: String(r.id),
      invoiceNumber: String(r.invoice_number),
      activityId: String(r.activity_id || "grocery"),
      createdAt: String(r.created_at),
      cashierName: String(r.cashier_name),
      terminalName: String(r.terminal_name),
      customerId: r.customer_id ? String(r.customer_id) : null,
      customerName: String(r.customer_name),
      paymentMethod: String(r.payment_method),
      paymentRef: String(r.payment_ref || ""),
      subtotal: Number(r.subtotal),
      discountTotal: Number(r.discount_total),
      grandTotal: Number(r.grand_total),
      totalCostAtSale: Number(r.total_cost_at_sale),
      totalProfit: Number(r.total_profit),
      paidAmount: Number(r.paid_amount),
      changeAmount: Number(r.change_amount),
      status: String(r.status),
      returnedTotal: Number(r.returned_total || 0),
      dueDate: r.due_date ? String(r.due_date) : null,
      loyaltyPointsEarned: Number(r.loyalty_points_earned || 0),
      loyaltyPointsRedeemed: Number(r.loyalty_points_redeemed || 0),
      storeCreditUsed: Number(r.store_credit_used || 0),
      promotionDiscount: Number(r.promotion_discount || 0),
      exchangeForInvoiceId: r.exchange_for_invoice_id ? String(r.exchange_for_invoice_id) : null,
      notes: String(r.notes || ""),
      prevHash: String(r.prev_hash),
      rowHash: String(r.row_hash),
      items: itemRows.map((it) => ({
        id: String(it.id),
        invoiceId: id,
        productId: String(it.product_id),
        productName: String(it.product_name),
        activityId: String(it.activity_id || "grocery"),
        unit: String(it.unit),
        quantity: Number(it.quantity),
        returnedQuantity: Number(it.returned_quantity || 0),
        unitCostAtSale: Number(it.unit_cost_at_sale),
        unitSalePrice: Number(it.unit_sale_price),
        priceTier: String(it.price_tier || "retail"),
        discountAmount: Number(it.discount_amount),
        lineTotal: Number(it.line_total),
        lineProfit: Number(it.line_profit)
      })),
      allocations: allocRows.map((al) => ({
        id: String(al.id),
        invoiceId: id,
        treasuryId: al.treasury_id ? String(al.treasury_id) : null,
        treasuryName: String(al.treasury_name),
        method: String(al.method),
        amount: Number(al.amount),
        feeAmount: Number(al.fee_amount),
        referenceCode: String(al.reference_code || "")
      })),
      returns: returnsByInv.get(id) || []
    };
  }
  getReportsData(params) {
    return this.reportService.buildReportsPayload(params);
  }
  getEquityPartners() {
    return this.equityRepo.listPartners();
  }
  getEquityDrawings(partnerId) {
    return this.equityRepo.listDrawings(partnerId);
  }
  createEquityPartner(input) {
    return this.equityRepo.createPartner(input);
  }
  updateEquityPartner(id, patch) {
    return this.equityRepo.updatePartner(id, patch);
  }
  deleteEquityPartner(id) {
    this.equityRepo.deletePartner(id);
  }
  recordEquityDrawing(input) {
    return this.equityRepo.recordDrawing(input);
  }
  getCustomReportPresets() {
    return this.equityRepo.listCustomPresets();
  }
  saveCustomReportPreset(config, actorName) {
    return this.equityRepo.saveCustomPreset(config, actorName);
  }
  deleteCustomReportPreset(id) {
    this.equityRepo.deleteCustomPreset(id);
  }
  runCustomReportQuery(config) {
    return this.reportService.runCustomReportQuery(config);
  }
  getPriceHistory() {
    const rows = this.db.prepare("SELECT * FROM product_price_history ORDER BY changed_at DESC").all();
    return rows.map((r) => ({
      id: String(r.id),
      productId: String(r.product_id),
      productName: String(r.product_name),
      oldCostPrice: Number(r.old_cost_price),
      newCostPrice: Number(r.new_cost_price),
      oldSalePrice: Number(r.old_sale_price),
      newSalePrice: Number(r.new_sale_price),
      changedBy: String(r.changed_by),
      reason: String(r.reason),
      changedAt: String(r.changed_at)
    }));
  }
  getCustomers() {
    return this.partnersRepo.getCustomers();
  }
  addCustomer(input) {
    return this.partnersRepo.addCustomer(input);
  }
  updateCustomer(id, patch) {
    return this.partnersRepo.updateCustomer(id, patch);
  }
  deleteCustomer(id) {
    this.partnersRepo.deleteCustomer(id);
  }
  getCustomerStatement(customerId) {
    return this.partnersRepo.getCustomerStatement(customerId);
  }
  collectCustomerPayment(input) {
    return this.partnersRepo.collectCustomerPayment(input);
  }
  getTreasuries() {
    return this.treasuryExpensesRepo.getTreasuries();
  }
  createTreasury(input) {
    return this.treasuryExpensesRepo.createTreasury(input);
  }
  updateTreasury(id, patch) {
    return this.treasuryExpensesRepo.updateTreasury(id, patch);
  }
  deleteTreasury(id) {
    this.treasuryExpensesRepo.deleteTreasury(id);
  }
  transferBetweenTreasuries(input) {
    return this.treasuryExpensesRepo.transferBetweenTreasuries(input);
  }
  getSuppliers() {
    return this.partnersRepo.getSuppliers();
  }
  addSupplier(input) {
    return this.partnersRepo.addSupplier(input);
  }
  updateSupplier(id, patch) {
    return this.partnersRepo.updateSupplier(id, patch);
  }
  deleteSupplier(id) {
    this.partnersRepo.deleteSupplier(id);
  }
  paySupplierDebt(supplierId, amount, method = "cash", referenceCode = "", treasuryId) {
    return this.partnersRepo.paySupplierDebt(supplierId, amount, method, referenceCode, treasuryId);
  }
  getSupplierStatement(supplierId) {
    return this.partnersRepo.getSupplierStatement(supplierId);
  }
  getTransactions(limit = 80) {
    const sql = limit && limit > 0 ? `SELECT * FROM payment_transactions ORDER BY created_at DESC LIMIT ${Math.floor(limit)}` : "SELECT * FROM payment_transactions ORDER BY created_at DESC";
    const rows = this.db.prepare(sql).all();
    return rows.map((r) => ({
      id: String(r.id),
      invoiceId: r.invoice_id ? String(r.invoice_id) : null,
      invoiceNumber: String(r.invoice_number),
      treasuryId: r.treasury_id ? String(r.treasury_id) : null,
      treasuryName: String(r.treasury_name || ""),
      method: String(r.method),
      provider: String(r.provider),
      amount: Number(r.amount),
      feeAmount: Number(r.fee_amount),
      netAmount: Number(r.net_amount),
      referenceCode: String(r.reference_code || ""),
      status: String(r.status),
      createdAt: String(r.created_at)
    }));
  }
  getMovements(limit = 50) {
    const rows = this.db.prepare("SELECT * FROM stock_movements ORDER BY created_at DESC LIMIT ?").all(limit);
    return rows.map((r) => ({
      id: String(r.id),
      productId: String(r.product_id),
      productName: String(r.product_name),
      deltaQty: Number(r.delta_qty),
      afterQty: Number(r.after_qty),
      reason: String(r.reason),
      terminalName: String(r.terminal_name),
      actorName: String(r.actor_name),
      createdAt: String(r.created_at)
    }));
  }
  getMovementById(id) {
    const r = this.db.prepare("SELECT * FROM stock_movements WHERE id = ?").get(id);
    if (!r) return null;
    return {
      id: String(r.id),
      productId: String(r.product_id),
      productName: String(r.product_name),
      deltaQty: Number(r.delta_qty),
      afterQty: Number(r.after_qty),
      reason: String(r.reason),
      terminalName: String(r.terminal_name),
      actorName: String(r.actor_name),
      createdAt: String(r.created_at)
    };
  }
  mapStaffRow(r) {
    const id = String(r.id);
    const role = String(r.role);
    const { customPermissions, effectivePermissions } = this.computeUserEffectivePermissions(
      id,
      role,
      r.custom_permissions_json ? String(r.custom_permissions_json) : "{}"
    );
    return {
      id,
      name: String(r.name),
      role,
      active: Boolean(r.active),
      lastLoginAt: r.last_login_at ? String(r.last_login_at) : null,
      tokenVersion: Number(r.token_version || 1),
      customPermissions,
      effectivePermissions
    };
  }
  getStaffUsers() {
    const rows = this.db.prepare("SELECT id, name, role, active, last_login_at, token_version, custom_permissions_json FROM staff_users").all();
    return rows.map((r) => this.mapStaffRow(r));
  }
  countActiveOwners() {
    const row = this.db.prepare(`SELECT COUNT(*) AS c FROM staff_users WHERE role = 'owner' AND active = 1`).get();
    return Number((row == null ? void 0 : row.c) || 0);
  }
  createStaffUser(input) {
    const name = (input.name || "").trim();
    const pin = (input.pin || "").trim();
    if (!name) throw new Error("\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u0638\u0641 \u0645\u0637\u0644\u0648\u0628.");
    if (!["owner", "manager", "cashier"].includes(input.role)) {
      throw new Error("\u0627\u0644\u062F\u0648\u0631 \u0627\u0644\u0648\u0638\u064A\u0641\u064A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.");
    }
    if (input.role === "owner" && input.actorRole && input.actorRole !== "owner") {
      throw new Error("\u0641\u0642\u0637 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u064A\u0645\u0643\u0646\u0647 \u0625\u0646\u0634\u0627\u0621 \u062D\u0633\u0627\u0628 \u0628\u0635\u0644\u0627\u062D\u064A\u0629 \u0645\u0627\u0644\u0643.");
    }
    if (!/^\d{4,8}$/.test(pin)) throw new Error("\u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0633\u0631\u064A \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 4 \u0625\u0644\u0649 8 \u0623\u0631\u0642\u0627\u0645.");
    const duplicate = this.getStaffUsers().find(
      (u) => u.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new Error("\u064A\u0648\u062C\u062F \u0645\u0648\u0638\u0641 \u0645\u0633\u062C\u0644 \u0628\u0646\u0641\u0633 \u0627\u0644\u0627\u0633\u0645 \u0628\u0627\u0644\u0641\u0639\u0644.");
    }
    const id = `usr-${import_node_crypto10.default.randomBytes(3).toString("hex")}`;
    this.db.prepare(
      `INSERT INTO staff_users (id, name, role, pin_hash, active, last_login_at, token_version, custom_permissions_json)
         VALUES (?, ?, ?, ?, 1, NULL, 1, '{}')`
    ).run(id, name, input.role, hashPin(pin));
    return this.getStaffUsers().find((u) => u.id === id);
  }
  toggleStaffActive(userId, active, actorUserId) {
    return this.updateStaffUser(userId, { active }, { actorUserId });
  }
  updateStaffUser(userId, patch, actorContext) {
    const existing = this.getStaffUsers().find((u) => u.id === userId);
    if (!existing) throw new Error("\u0627\u0644\u0645\u0648\u0638\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    if ((actorContext == null ? void 0 : actorContext.actorRole) && actorContext.actorRole !== "owner") {
      if (existing.role === "owner" || patch.role === "owner") {
        throw new Error("\u0644\u0627 \u064A\u0645\u0644\u0643 \u0647\u0630\u0627 \u0627\u0644\u062D\u0633\u0627\u0628 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0639\u062F\u064A\u0644 \u0623\u0648 \u062A\u0631\u0642\u064A\u0629 \u062D\u0633\u0627\u0628\u0627\u062A \u0627\u0644\u0645\u0627\u0644\u0643\u064A\u0646.");
      }
    }
    if ((actorContext == null ? void 0 : actorContext.actorUserId) && actorContext.actorUserId === userId && patch.active === false) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u062A\u0639\u0637\u064A\u0644 \u062D\u0633\u0627\u0628\u0643 \u0627\u0644\u0634\u062E\u0635\u064A \u0623\u062B\u0646\u0627\u0621 \u0627\u0644\u062C\u0644\u0633\u0629 \u0627\u0644\u0646\u0634\u0637\u0629.");
    }
    if (userId === "usr-owner") {
      if (patch.active === false) throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0639\u0637\u064A\u0644 \u062D\u0633\u0627\u0628 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u0627\u0644\u0631\u0626\u064A\u0633\u064A.");
      if (patch.role && patch.role !== "owner") throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u063A\u064A\u064A\u0631 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0645\u0627\u0644\u0643 \u0627\u0644\u0631\u0626\u064A\u0633\u064A.");
    }
    const activeOwners = this.countActiveOwners();
    const isCurrentlyActiveOwner = existing.role === "owner" && existing.active;
    const willBeInactiveOrDemoted = patch.active === false || patch.role !== void 0 && patch.role !== "owner";
    if (isCurrentlyActiveOwner && willBeInactiveOrDemoted && activeOwners <= 1) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0639\u0637\u064A\u0644 \u0623\u0648 \u062A\u062E\u0641\u064A\u0636 \u0631\u062A\u0628\u0629 \u0627\u0644\u0645\u0627\u0644\u0643 \u0627\u0644\u0646\u0634\u0637 \u0627\u0644\u0648\u062D\u064A\u062F \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645.");
    }
    let nextCustomJson;
    let permChanged = false;
    if (patch.customPermissions !== void 0) {
      const merged = { ...existing.customPermissions || {} };
      for (const [k, v] of Object.entries(patch.customPermissions)) {
        if (v === null || v === void 0) {
          delete merged[k];
        } else {
          merged[k] = Boolean(v);
        }
      }
      if (userId === "usr-owner") {
        merged.manage_security_rbac = true;
      }
      nextCustomJson = JSON.stringify(merged);
      permChanged = true;
    }
    const tx = this.db.transaction(() => {
      const nextName = patch.name !== void 0 ? patch.name.trim() : existing.name;
      if (!nextName) throw new Error("\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u0638\u0641 \u0644\u0627 \u064A\u0645\u0643\u0646 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0641\u0627\u0631\u063A\u0627\u064B.");
      const dup = this.getStaffUsers().find(
        (u) => u.id !== userId && u.name.trim().toLowerCase() === nextName.toLowerCase()
      );
      if (dup) throw new Error("\u064A\u0648\u062C\u062F \u0645\u0648\u0638\u0641 \u0622\u062E\u0631 \u0645\u0633\u062C\u0644 \u0628\u0646\u0641\u0633 \u0627\u0644\u0627\u0633\u0645.");
      let pinChanged = false;
      if (patch.newPin !== void 0 && patch.newPin.trim() !== "") {
        this.updateStaffPin(userId, patch.newPin.trim());
        pinChanged = true;
      }
      const nextRole = patch.role || existing.role;
      const nextActive = patch.active !== void 0 ? patch.active ? 1 : 0 : existing.active ? 1 : 0;
      const shouldBumpVersion = pinChanged || permChanged || nextRole !== existing.role || Boolean(nextActive) !== existing.active;
      this.db.prepare(
        `UPDATE staff_users
           SET name = ?, role = ?, active = ?,
               custom_permissions_json = COALESCE(?, custom_permissions_json),
               token_version = token_version + ?
           WHERE id = ?`
      ).run(nextName, nextRole, nextActive, nextCustomJson != null ? nextCustomJson : null, shouldBumpVersion ? 1 : 0, userId);
    });
    tx();
    return this.getStaffUsers().find((u) => u.id === userId);
  }
  revokeUserSessions(userId) {
    const existing = this.getStaffUsers().find((u) => u.id === userId);
    if (!existing) throw new Error("\u0627\u0644\u0645\u0648\u0638\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    this.db.prepare("UPDATE staff_users SET token_version = token_version + 1 WHERE id = ?").run(userId);
    return this.getStaffUsers().find((u) => u.id === userId);
  }
  deleteStaffUser(userId, actorUserId, actorRole) {
    const existing = this.getStaffUsers().find((u) => u.id === userId);
    if (!existing) throw new Error("\u0627\u0644\u0645\u0648\u0638\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.");
    if (userId === "usr-owner") {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u062D\u0633\u0627\u0628 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u0627\u0644\u0631\u0626\u064A\u0633\u064A.");
    }
    if (actorUserId && actorUserId === userId) {
      throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u062D\u0630\u0641 \u062D\u0633\u0627\u0628\u0643 \u0627\u0644\u0634\u062E\u0635\u064A \u0623\u062B\u0646\u0627\u0621 \u0627\u0633\u062A\u062E\u062F\u0627\u0645\u0647.");
    }
    if (existing.role === "owner") {
      if (actorRole && actorRole !== "owner") {
        throw new Error("\u0641\u0642\u0637 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u064A\u0645\u0643\u0646\u0647 \u062D\u0630\u0641 \u062D\u0633\u0627\u0628 \u0645\u0627\u0644\u0643 \u0622\u062E\u0631.");
      }
      if (existing.active && this.countActiveOwners() <= 1) {
        throw new Error("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0627\u0644\u0645\u0627\u0644\u0643 \u0627\u0644\u0646\u0634\u0637 \u0627\u0644\u0648\u062D\u064A\u062F \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645.");
      }
    }
    this.db.prepare("DELETE FROM staff_users WHERE id = ?").run(userId);
  }
  verifyStaffPin(userId, pin) {
    const row = this.db.prepare(
      `SELECT id, name, role, pin_hash, active, last_login_at, token_version, custom_permissions_json
         FROM staff_users WHERE id = ? AND active = 1`
    ).get(userId);
    if (!row) return null;
    if (!verifyPin(pin.trim(), String(row.pin_hash))) return null;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare("UPDATE staff_users SET last_login_at = ? WHERE id = ?").run(now, userId);
    return this.mapStaffRow({ ...row, last_login_at: now });
  }
  updateStaffPin(userId, newPin) {
    const clean = (newPin || "").trim();
    if (!/^\d{4,8}$/.test(clean)) {
      throw new Error("\u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0633\u0631\u064A \u064A\u062C\u0628 \u0623\u0646 \u064A\u062A\u0643\u0648\u0646 \u0645\u0646 4 \u0625\u0644\u0649 8 \u0623\u0631\u0642\u0627\u0645.");
    }
    this.db.prepare("UPDATE staff_users SET pin_hash = ?, token_version = token_version + 1 WHERE id = ?").run(hashPin(clean), userId);
  }
  getAuthSecret() {
    if (process.env.SESSION_AUTH_SECRET && process.env.SESSION_AUTH_SECRET.trim().length >= 16) {
      return import_node_crypto10.default.createHash("sha256").update(process.env.SESSION_AUTH_SECRET.trim()).digest("hex");
    }
    if (IS_SERVERLESS2) {
      const seed = process.env.VERCEL_PROJECT_ID || process.env.VERCEL_URL || process.env.AWS_LAMBDA_FUNCTION_NAME || "tajirpro-serverless-session-key";
      return import_node_crypto10.default.createHash("sha256").update(`tajirpro:${seed}`).digest("hex");
    }
    const row = this.db.prepare("SELECT auth_secret FROM store_settings WHERE id = 1").get();
    if ((row == null ? void 0 : row.auth_secret) && row.auth_secret.length >= 32) {
      return row.auth_secret;
    }
    const secret = import_node_crypto10.default.randomBytes(32).toString("hex");
    this.db.prepare("UPDATE store_settings SET auth_secret = ? WHERE id = 1").run(secret);
    return secret;
  }
  logAudit(input) {
    const entry = {
      id: `aud-${import_node_crypto10.default.randomBytes(4).toString("hex")}`,
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      actorUserId: input.actorUserId || "system",
      actorName: input.actorName || "\u0627\u0644\u0646\u0638\u0627\u0645",
      action: input.action,
      category: input.category,
      target: input.target || "",
      details: input.details || ""
    };
    this.db.prepare(
      `INSERT INTO security_audit_logs (id, timestamp, actor_user_id, actor_name, action, category, target, details)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      entry.id,
      entry.timestamp,
      entry.actorUserId,
      entry.actorName,
      entry.action,
      entry.category,
      entry.target,
      entry.details
    );
    return entry;
  }
  getAuditLogs(limit = 60) {
    const rows = this.db.prepare("SELECT * FROM security_audit_logs ORDER BY timestamp DESC LIMIT ?").all(limit);
    return rows.map((r) => ({
      id: String(r.id),
      timestamp: String(r.timestamp),
      actorUserId: String(r.actor_user_id),
      actorName: String(r.actor_name),
      action: String(r.action),
      category: String(r.category),
      target: String(r.target || ""),
      details: String(r.details || "")
    }));
  }
  authenticateWithPin(userId, pin, rateKey = "local") {
    const cleanUserId = (userId || "").trim();
    const attemptKey = `${rateKey}:${cleanUserId || "unknown"}`;
    const now = Date.now();
    const lockState = this.failedPinAttempts.get(attemptKey);
    if (lockState && lockState.lockedUntil > now) {
      const rem = Math.ceil((lockState.lockedUntil - now) / 1e3);
      return {
        ok: false,
        lockedRemainingSec: rem,
        error: `\u062A\u0645 \u0625\u064A\u0642\u0627\u0641 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0645\u0624\u0642\u062A\u0627\u064B \u0644\u0647\u0630\u0627 \u0627\u0644\u062D\u0633\u0627\u0628 \u0644\u0645\u062F\u0629 ${rem} \u062B\u0627\u0646\u064A\u0629 \u0628\u0633\u0628\u0628 \u062A\u0643\u0631\u0627\u0631 \u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u062E\u0627\u0637\u0626.`
      };
    }
    const user = this.verifyStaffPin(cleanUserId, pin);
    if (!user) {
      const nextCount = ((lockState == null ? void 0 : lockState.count) || 0) + 1;
      const lockedUntil = nextCount >= 5 ? now + 6e4 : 0;
      this.failedPinAttempts.set(attemptKey, { count: nextCount >= 5 ? 0 : nextCount, lockedUntil });
      this.logAudit({
        actorUserId: cleanUserId || "unknown",
        actorName: cleanUserId || "unknown",
        action: lockedUntil > 0 ? "\u062D\u0638\u0631 \u0645\u0624\u0642\u062A \u0628\u0639\u062F 5 \u0645\u062D\u0627\u0648\u0644\u0627\u062A PIN \u062E\u0627\u0637\u0626\u0629" : "\u0645\u062D\u0627\u0648\u0644\u0629 \u062F\u062E\u0648\u0644 \u0628\u0631\u0645\u0632 PIN \u063A\u064A\u0631 \u0635\u062D\u064A\u062D",
        category: "security",
        target: cleanUserId || "unknown",
        details: `\u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0631\u0642\u0645 ${nextCount}`
      });
      return {
        ok: false,
        lockedRemainingSec: lockedUntil > 0 ? 60 : void 0,
        error: lockedUntil > 0 ? "\u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0644\u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A (5 \u0645\u0631\u0627\u062A). \u062A\u0645 \u0642\u0641\u0644 \u0627\u0644\u062D\u0633\u0627\u0628 \u0644\u0645\u062F\u0629 60 \u062B\u0627\u0646\u064A\u0629." : "\u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0633\u0631\u064A (PIN) \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u0623\u0648 \u0627\u0644\u062D\u0633\u0627\u0628 \u0645\u0639\u0637\u0644."
      };
    }
    this.failedPinAttempts.delete(attemptKey);
    const token = this.issueTokenForUser(user);
    this.logAudit({
      actorUserId: user.id,
      actorName: user.name,
      action: "\u062A\u0633\u062C\u064A\u0644 \u062F\u062E\u0648\u0644 \u0645\u0639\u062A\u0645\u062F \u0644\u0644\u0646\u0638\u0627\u0645",
      category: "auth",
      target: user.role,
      details: "\u062A\u0645 \u0625\u0635\u062F\u0627\u0631 \u062C\u0644\u0633\u0629 \u0645\u0648\u0642\u0639\u0629 HMAC-SHA256"
    });
    return { ok: true, user, token };
  }
  issueTokenForUser(user) {
    const now = Date.now();
    const payload = {
      uid: user.id,
      role: user.role,
      tv: user.tokenVersion || 1,
      iat: now,
      exp: now + 7 * 24 * 3600 * 1e3
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sigB64 = import_node_crypto10.default.createHmac("sha256", this.getAuthSecret()).update(payloadB64).digest("base64url");
    return `${payloadB64}.${sigB64}`;
  }
  verifyAuthToken(token) {
    try {
      const parts = token.split(".");
      if (parts.length !== 2) return null;
      const [payloadB64, sigB64] = parts;
      const expectedSig = import_node_crypto10.default.createHmac("sha256", this.getAuthSecret()).update(payloadB64).digest("base64url");
      if (sigB64.length !== expectedSig.length) return null;
      if (!import_node_crypto10.default.timingSafeEqual(Buffer.from(sigB64), Buffer.from(expectedSig))) return null;
      const decoded = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      if (!decoded.uid || Date.now() > Number(decoded.exp || 0)) return null;
      const user = this.getStaffUsers().find((u) => u.id === decoded.uid && u.active);
      if (!user) return null;
      if (Number(decoded.tv || 1) !== Number(user.tokenVersion || 1)) {
        return null;
      }
      return user;
    } catch {
      return null;
    }
  }
  getBatches(productId) {
    return this.batchRepo.listBatches(productId);
  }
  createBatch(input) {
    return this.batchRepo.createBatch(input);
  }
  deleteBatch(id) {
    this.batchRepo.deleteBatch(id);
  }
  getPromotions() {
    return this.batchRepo.listPromotions();
  }
  createPromotion(input) {
    return this.batchRepo.createPromotion(input);
  }
  updatePromotion(id, patch) {
    return this.batchRepo.updatePromotion(id, patch);
  }
  deletePromotion(id) {
    this.batchRepo.deletePromotion(id);
  }
  getOwnerAlerts() {
    return this.insightsService.getOwnerAlerts();
  }
  getAutoReorderSuggestions() {
    return this.insightsService.getAutoReorderSuggestions();
  }
  listScheduledReports() {
    return this.scheduledReportsRepo.listSchedules();
  }
  getScheduledReportById(id) {
    return this.scheduledReportsRepo.getScheduleById(id);
  }
  createScheduledReport(input) {
    return this.scheduledReportsRepo.createSchedule(input);
  }
  updateScheduledReport(id, patch) {
    return this.scheduledReportsRepo.updateSchedule(id, patch);
  }
  deleteScheduledReport(id) {
    this.scheduledReportsRepo.deleteSchedule(id);
  }
  markScheduledReportExecuted(id, lastRunAt, periodKey) {
    return this.scheduledReportsRepo.markScheduleExecuted(id, lastRunAt, periodKey);
  }
  listReportDigests(limit = 50) {
    return this.scheduledReportsRepo.listDigests(limit);
  }
  createReportDigest(input) {
    return this.scheduledReportsRepo.createDigest(input);
  }
  markReportDigestRead(digestId, userId) {
    return this.scheduledReportsRepo.markDigestRead(digestId, userId);
  }
  markAllReportDigestsRead(userId) {
    this.scheduledReportsRepo.markAllDigestsRead(userId);
  }
  listQuotations(limit = 100) {
    return this.quotationsRepo.listQuotations(limit);
  }
  getQuotationById(id) {
    return this.quotationsRepo.getQuotationById(id);
  }
  createQuotation(input) {
    return this.quotationsRepo.createQuotation(input);
  }
  updateQuotationStatus(id, status) {
    return this.quotationsRepo.updateStatus(id, status);
  }
  deleteQuotation(id) {
    this.quotationsRepo.deleteQuotation(id);
  }
  getCashFlowMetricsSince(sinceIso) {
    const colRow = this.db.prepare(
      `SELECT COALESCE(SUM(pt.amount), 0) AS total
         FROM payment_transactions pt
         LEFT JOIN treasuries tr ON tr.id = pt.treasury_id
         WHERE pt.created_at >= ? AND pt.status = 'settled' AND pt.invoice_id IS NULL
           AND pt.invoice_number LIKE '\u062A\u062D\u0635\u064A\u0644 \u0622\u062C\u0644 - %'
           AND (tr.type = 'cash_drawer' OR (pt.treasury_id IS NULL AND pt.method = 'cash'))`
    ).get(sinceIso);
    const retRow = this.db.prepare(
      `SELECT COALESCE(SUM(cash_refunded), 0) AS total
         FROM invoice_returns
         WHERE created_at >= ?`
    ).get(sinceIso);
    const expRow = this.db.prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
         FROM store_expenses
         WHERE payment_source = 'cash_drawer' AND created_at >= ?`
    ).get(sinceIso);
    const supRow = this.db.prepare(
      `SELECT COALESCE(SUM(pt.amount), 0) AS total
         FROM payment_transactions pt
         LEFT JOIN treasuries tr ON tr.id = pt.treasury_id
         WHERE pt.created_at >= ? AND pt.status = 'settled' AND pt.invoice_id IS NULL
           AND (pt.invoice_number LIKE '\u0633\u062F\u0627\u062F \u0645\u0648\u0631\u062F - %' OR pt.invoice_number LIKE 'PUR-%')
           AND (tr.type = 'cash_drawer' OR (pt.treasury_id IS NULL AND pt.method = 'cash'))`
    ).get(sinceIso);
    const eqRow = this.db.prepare(
      `SELECT COALESCE(SUM(ed.amount), 0) AS total
         FROM equity_drawings ed
         LEFT JOIN treasuries tr ON tr.id = ed.treasury_id
         WHERE ed.created_at >= ? AND ed.type IN ('draw', 'settlement') AND tr.type = 'cash_drawer'`
    ).get(sinceIso);
    const retIdRows = this.db.prepare("SELECT DISTINCT invoice_id FROM invoice_returns").all();
    return {
      cashCollections: Number(((colRow == null ? void 0 : colRow.total) || 0).toFixed(2)),
      cashReturns: Number(((retRow == null ? void 0 : retRow.total) || 0).toFixed(2)),
      cashExpenses: Number(((expRow == null ? void 0 : expRow.total) || 0).toFixed(2)),
      cashSupplierPayouts: Number(((supRow == null ? void 0 : supRow.total) || 0).toFixed(2)),
      cashEquityDrawings: Number(((eqRow == null ? void 0 : eqRow.total) || 0).toFixed(2)),
      returnedInvIdsWithRecords: new Set(retIdRows.map((r) => String(r.invoice_id)))
    };
  }
  getDashboardSummary() {
    const settings = this.getSettings();
    const products = this.getProducts(settings.activityId);
    const allInvoices = this.getInvoices();
    const activeInvoices = allInvoices.filter(
      (inv) => inv.status === "completed" || inv.status === "partial_returned"
    );
    const todayKey = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const todayStartIso = `${todayKey}T00:00:00.000Z`;
    const todayActiveInvoices = activeInvoices.filter((inv) => inv.createdAt.slice(0, 10) === todayKey);
    const todayRevenue = Number(todayActiveInvoices.reduce((s, inv) => s + inv.grandTotal, 0).toFixed(2));
    const todayProfit = Number(todayActiveInvoices.reduce((s, inv) => s + inv.totalProfit, 0).toFixed(2));
    const cashMetrics = this.getCashFlowMetricsSince(todayStartIso);
    let cashSalesToday = 0;
    let electronicSalesToday = 0;
    let creditSalesToday = 0;
    for (const inv of allInvoices) {
      if (inv.createdAt.slice(0, 10) !== todayKey) continue;
      const includeCashOrig = inv.status === "completed" || inv.status === "partial_returned" || inv.status === "returned" && cashMetrics.returnedInvIdsWithRecords.has(inv.id);
      if (includeCashOrig) {
        for (const al of this.resolveNormalizedAllocations(inv)) {
          if (al.method === "cash") cashSalesToday += al.amount;
        }
      }
      if (inv.status === "completed" || inv.status === "partial_returned") {
        const origTotal = inv.grandTotal + Number(inv.returnedTotal || 0);
        const scale = origTotal > 0 ? inv.grandTotal / origTotal : 1;
        for (const al of this.resolveNormalizedAllocations(inv)) {
          if (al.method === "credit") creditSalesToday += al.amount * scale;
          else if (al.method !== "cash") electronicSalesToday += al.amount * scale;
        }
      }
    }
    const monthPrefix = todayKey.slice(0, 7);
    const allExpenses = this.getExpenses();
    const operatingExpenses = allExpenses.filter((e) => e.category !== "owner_draw");
    const todayExpenses = Number(
      operatingExpenses.filter((e) => e.createdAt.slice(0, 10) === todayKey).reduce((s, e) => s + e.amount, 0).toFixed(2)
    );
    const monthExpenses = Number(
      operatingExpenses.filter((e) => e.createdAt.slice(0, 7) === monthPrefix).reduce((s, e) => s + e.amount, 0).toFixed(2)
    );
    const todayNetAfterExpenses = Number((todayProfit - todayExpenses).toFixed(2));
    const cashDrawerBalance = Number(
      (cashSalesToday + cashMetrics.cashCollections - cashMetrics.cashReturns - cashMetrics.cashExpenses - cashMetrics.cashSupplierPayouts - cashMetrics.cashEquityDrawings).toFixed(2)
    );
    electronicSalesToday = Number(electronicSalesToday.toFixed(2));
    creditSalesToday = Number(creditSalesToday.toFixed(2));
    const inventoryCapitalCost = Number(
      products.reduce((s, p) => s + p.currentCostPrice * p.stockQty, 0).toFixed(2)
    );
    const inventoryRetailValue = Number(
      products.reduce((s, p) => s + p.currentSalePrice * p.stockQty, 0).toFixed(2)
    );
    const lowStockCount = products.filter((p) => p.stockQty > 0 && p.stockQty <= p.minStockAlert).length;
    const outOfStockCount = products.filter((p) => p.stockQty <= 0).length;
    const expiringBatchesCount = this.batchRepo.getExpiringSoonBatches(30).length;
    const customers = this.getCustomers();
    const overdueCreditCount = activeInvoices.filter((inv) => {
      var _a;
      if (!inv.dueDate || inv.dueDate >= todayKey) return false;
      const hasCredit = inv.paymentMethod === "credit" || Boolean((_a = inv.allocations) == null ? void 0 : _a.some((a) => a.method === "credit" && a.amount > 0));
      if (!hasCredit) return false;
      const cust = inv.customerId ? customers.find((c) => c.id === inv.customerId) : void 0;
      return cust ? cust.balanceDue > 0 : true;
    }).length;
    const yesterdayKey = new Date(Date.now() - 24 * 3600 * 1e3).toISOString().slice(0, 10);
    const yesterdayInvs = activeInvoices.filter((inv) => inv.createdAt.slice(0, 10) === yesterdayKey);
    const prevRev = Number(yesterdayInvs.reduce((s, i) => s + i.grandTotal, 0).toFixed(2));
    const prevProf = Number(yesterdayInvs.reduce((s, i) => s + i.totalProfit, 0).toFixed(2));
    const prevExp = Number(
      operatingExpenses.filter((e) => e.createdAt.slice(0, 10) === yesterdayKey).reduce((s, e) => s + e.amount, 0).toFixed(2)
    );
    const prevCnt = yesterdayInvs.length;
    const pctDelta = (cur, prev) => {
      if (Math.abs(prev) < 0.01) return Math.abs(cur) < 0.01 ? null : 100;
      return Number(((cur - prev) / Math.abs(prev) * 100).toFixed(1));
    };
    const productMap = /* @__PURE__ */ new Map();
    for (const inv of activeInvoices) {
      const origTotal = inv.grandTotal + Number(inv.returnedTotal || 0);
      const scale = origTotal > 0 ? inv.grandTotal / origTotal : 1;
      for (const item of inv.items) {
        const activeQty = Number(Math.max(0, item.quantity - Number(item.returnedQuantity || 0)).toFixed(3));
        if (activeQty <= 1e-4) continue;
        const qtyRatio = item.quantity > 0 ? activeQty / item.quantity : 0;
        const itemRev = Number((item.lineTotal * qtyRatio * scale).toFixed(2));
        const itemCost = Number((item.unitCostAtSale * activeQty).toFixed(2));
        const itemProfit = Number((itemRev - itemCost).toFixed(2));
        const cur = productMap.get(item.productId) || {
          productId: item.productId,
          name: item.productName,
          qtySold: 0,
          revenue: 0,
          profit: 0
        };
        cur.qtySold = Number((cur.qtySold + activeQty).toFixed(3));
        cur.revenue = Number((cur.revenue + itemRev).toFixed(2));
        cur.profit = Number((cur.profit + itemProfit).toFixed(2));
        productMap.set(item.productId, cur);
      }
    }
    const topProducts = Array.from(productMap.values()).sort((a, b) => b.profit - a.profit).slice(0, 5);
    const methods = ["cash", "instapay", "vodafone_cash", "card", "credit"];
    const methodTotals = new Map(
      methods.map((m) => [m, { total: 0, count: 0 }])
    );
    for (const inv of activeInvoices) {
      const seenInInv = /* @__PURE__ */ new Set();
      const origTotal = inv.grandTotal + Number(inv.returnedTotal || 0);
      const scale = origTotal > 0 ? inv.grandTotal / origTotal : 1;
      for (const al of this.resolveNormalizedAllocations(inv)) {
        const bucket = methodTotals.get(al.method);
        if (bucket) {
          bucket.total = Number((bucket.total + al.amount * scale).toFixed(2));
          if (!seenInInv.has(al.method)) {
            bucket.count += 1;
            seenInInv.add(al.method);
          }
        }
      }
    }
    const paymentBreakdown = methods.map((m) => {
      var _a, _b;
      return {
        method: m,
        total: ((_a = methodTotals.get(m)) == null ? void 0 : _a.total) || 0,
        count: ((_b = methodTotals.get(m)) == null ? void 0 : _b.count) || 0
      };
    });
    const dailySeries = [];
    const arDays = ["\u0627\u0644\u0623\u062D\u062F", "\u0627\u0644\u0625\u062B\u0646\u064A\u0646", "\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621", "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621", "\u0627\u0644\u062E\u0645\u064A\u0633", "\u0627\u0644\u062C\u0645\u0639\u0629", "\u0627\u0644\u0633\u0628\u062A"];
    for (let d = 6; d >= 0; d--) {
      const dt = new Date(Date.now() - d * 24 * 3600 * 1e3);
      const key = dt.toISOString().slice(0, 10);
      const dayInvs = activeInvoices.filter((inv) => inv.createdAt.slice(0, 10) === key);
      dailySeries.push({
        date: key,
        label: d === 0 ? "\u0627\u0644\u064A\u0648\u0645" : arDays[dt.getDay()],
        revenue: Number(dayInvs.reduce((s, i) => s + i.grandTotal, 0).toFixed(2)),
        profit: Number(dayInvs.reduce((s, i) => s + i.totalProfit, 0).toFixed(2))
      });
    }
    return {
      todayRevenue,
      todayProfit,
      todayExpenses,
      todayNetAfterExpenses,
      monthExpenses,
      todayInvoiceCount: todayActiveInvoices.length,
      cashDrawerBalance,
      electronicSalesToday,
      creditSalesToday,
      inventoryCapitalCost,
      inventoryRetailValue,
      lowStockCount,
      outOfStockCount,
      expiringBatchesCount,
      overdueCreditCount,
      periodComparison: {
        previousRevenue: prevRev,
        revenueDeltaPercent: pctDelta(todayRevenue, prevRev),
        previousProfit: prevProf,
        profitDeltaPercent: pctDelta(todayProfit, prevProf),
        previousExpenses: prevExp,
        expensesDeltaPercent: pctDelta(todayExpenses, prevExp),
        previousInvoiceCount: prevCnt,
        invoiceCountDeltaPercent: pctDelta(todayActiveInvoices.length, prevCnt)
      },
      ownerAlerts: this.getOwnerAlerts(),
      topProducts,
      paymentBreakdown,
      dailySeries
    };
  }
  getPurchaseOrders() {
    return this.purchasesRepo.getPurchaseOrders();
  }
  getPurchaseOrderById(id) {
    return this.purchasesRepo.getPurchaseOrderById(id);
  }
  createPurchaseOrder(input) {
    return this.purchasesRepo.createPurchaseOrder(input);
  }
  updatePurchaseOrder(purchaseId, input) {
    return this.purchasesRepo.updatePurchaseOrder(purchaseId, input);
  }
  createPurchaseReturn(input) {
    return this.purchasesRepo.createPurchaseReturn(input);
  }
  applyStocktake(input) {
    return this.purchasesRepo.applyStocktake(input);
  }
  getExpenses() {
    return this.treasuryExpensesRepo.getExpenses();
  }
  getExpenseById(id) {
    return this.treasuryExpensesRepo.getExpenseById(id);
  }
  createExpense(input) {
    return this.treasuryExpensesRepo.createExpense(input);
  }
  updateExpense(id, patch) {
    return this.treasuryExpensesRepo.updateExpense(id, patch);
  }
  deleteExpense(id) {
    this.treasuryExpensesRepo.deleteExpense(id);
  }
  getRecurringExpenses() {
    return this.treasuryExpensesRepo.getRecurringExpenses();
  }
  createRecurringExpense(input) {
    return this.treasuryExpensesRepo.createRecurringExpense(input);
  }
  updateRecurringExpense(id, patch) {
    return this.treasuryExpensesRepo.updateRecurringExpense(id, patch);
  }
  deleteRecurringExpense(id) {
    this.treasuryExpensesRepo.deleteRecurringExpense(id);
  }
  executeRecurringExpense(id, actorName, overrideAmount, overrideTreasuryId) {
    return this.treasuryExpensesRepo.executeRecurringExpense(
      id,
      actorName,
      overrideAmount,
      overrideTreasuryId
    );
  }
  getBootstrapSnapshot(connectedTerminals, authenticatedUser) {
    const settings = this.getSettings();
    const staff = this.getStaffUsers();
    const isLocked = Boolean(settings.requireLoginOnStart && !authenticatedUser);
    const activePublicStaff = staff.filter((u) => u.active).map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      active: u.active,
      lastLoginAt: u.lastLoginAt
    }));
    if (isLocked) {
      return {
        settings: {
          ...settings,
          mysqlConfig: {
            ...settings.mysqlConfig
          }
        },
        paymentConfig: {
          instapayIpa: "",
          instapayEnabled: false,
          vodafoneCashNumber: "",
          walletEnabled: false,
          paymobConfigured: false,
          paymobIntegrationId: "",
          fawryMerchantCode: "",
          fawryConfigured: false,
          cardFeePercent: 0
        },
        treasuries: [],
        templates: [],
        activities: this.getActivities(),
        products: [],
        allProducts: [],
        priceHistory: [],
        invoices: [],
        purchases: [],
        expenses: [],
        recurringExpenses: [],
        customers: [],
        suppliers: [],
        transactions: [],
        movements: [],
        staff: activePublicStaff,
        rolePermissions: this.getRolePermissions(),
        currentUser: activePublicStaff[0] || staff[0],
        license: this.getLicenseStatus(),
        dashboard: {
          todayRevenue: 0,
          todayProfit: 0,
          todayExpenses: 0,
          todayNetAfterExpenses: 0,
          monthExpenses: 0,
          todayInvoiceCount: 0,
          cashDrawerBalance: 0,
          electronicSalesToday: 0,
          creditSalesToday: 0,
          inventoryCapitalCost: 0,
          inventoryRetailValue: 0,
          lowStockCount: 0,
          outOfStockCount: 0,
          topProducts: [],
          paymentBreakdown: [],
          dailySeries: []
        },
        auditLogs: [],
        equityPartners: [],
        equityDrawings: [],
        customReportPresets: [],
        batches: [],
        promotions: [],
        ownerAlerts: [],
        reorderSuggestions: [],
        connectedTerminals,
        locked: true,
        authenticated: false
      };
    }
    const resolvedCurrent = (authenticatedUser ? staff.find((s) => s.id === authenticatedUser.id && s.active) : void 0) || staff.find((s) => s.active) || staff[0];
    const perms = this.computeUserEffectivePermissions(
      resolvedCurrent.id,
      resolvedCurrent.role,
      JSON.stringify(resolvedCurrent.customPermissions || {})
    ).effectivePermissions;
    return {
      settings,
      paymentConfig: this.getPaymentConfig(),
      treasuries: this.getTreasuries(),
      templates: this.getTemplates(),
      activities: this.getActivities(),
      products: this.getProducts(settings.activityId),
      allProducts: this.getAllProducts(),
      priceHistory: this.getPriceHistory(),
      invoices: this.getInvoices(),
      purchases: this.getPurchaseOrders(),
      expenses: this.getExpenses(),
      recurringExpenses: perms.manage_expenses || perms.view_reports ? this.getRecurringExpenses() : [],
      customers: this.getCustomers(),
      suppliers: this.getSuppliers(),
      transactions: this.getTransactions(),
      movements: this.getMovements(),
      staff,
      rolePermissions: this.getRolePermissions(),
      currentUser: resolvedCurrent,
      license: this.getLicenseStatus(),
      dashboard: this.getDashboardSummary(),
      auditLogs: perms.manage_security_rbac ? this.getAuditLogs(100) : [],
      equityPartners: perms.view_reports ? this.getEquityPartners() : [],
      equityDrawings: perms.view_reports ? this.getEquityDrawings() : [],
      customReportPresets: perms.view_reports ? this.getCustomReportPresets() : [],
      scheduledReports: perms.view_reports ? this.listScheduledReports() : [],
      reportDigests: perms.view_reports ? this.listReportDigests(40) : [],
      quotations: perms.pos_sell || perms.view_reports ? this.listQuotations(80) : [],
      emailTransportConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_HOST.trim()),
      batches: this.getBatches(),
      promotions: this.getPromotions(),
      ownerAlerts: perms.view_reports || perms.edit_prices_stock || perms.manage_purchases ? this.getOwnerAlerts() : [],
      reorderSuggestions: perms.manage_purchases || perms.edit_prices_stock ? this.getAutoReorderSuggestions() : [],
      connectedTerminals,
      locked: false,
      authenticated: Boolean(authenticatedUser)
    };
  }
  exportBackupJson() {
    return this.dataExchangeRepo.exportBackupJson();
  }
  importProductsBatch(rows, actorName = "\u0627\u0633\u062A\u064A\u0631\u0627\u062F Excel", options) {
    return this.dataExchangeRepo.importProductsBatch(rows, actorName, options);
  }
  importCustomersBatch(rows) {
    return this.dataExchangeRepo.importCustomersBatch(rows);
  }
  importSuppliersBatch(rows) {
    return this.dataExchangeRepo.importSuppliersBatch(rows);
  }
  importExpensesBatch(rows, actorName = "\u0627\u0633\u062A\u064A\u0631\u0627\u062F Excel") {
    return this.dataExchangeRepo.importExpensesBatch(rows, actorName);
  }
  restoreBackupJson(backup, actorName = "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644") {
    return this.dataExchangeRepo.restoreBackupJson(backup, actorName);
  }
  ensureMultiActivityDemoInvoices() {
    const existingApparel = this.db.prepare("SELECT id FROM invoices WHERE activity_id = 'apparel' LIMIT 1").get();
    if (existingApparel) return;
    const now = Date.now();
    const hoursAgo = (h) => new Date(now - h * 3600 * 1e3).toISOString();
    const lastRow = this.db.prepare("SELECT row_hash FROM invoices ORDER BY created_at DESC, id DESC LIMIT 1").get();
    let prevHash = (lastRow == null ? void 0 : lastRow.row_hash) || GENESIS_HASH;
    const demoSpecs = [
      {
        id: "inv-demo-apparel-1",
        invoiceNumber: "INV-2026-2001",
        activityId: "apparel",
        createdAt: hoursAgo(6),
        paymentMethod: "instapay",
        paymentRef: "IPA-5512098",
        productId: "prd-apparel-1",
        productName: "\u062A\u064A\u0634\u064A\u0631\u062A \u0642\u0637\u0646 \u0645\u0635\u0631\u064A \u0628\u0648\u0644\u0648",
        unit: "\u0642\u0637\u0639\u0629",
        qty: 2,
        cost: 220,
        sale: 340
      },
      {
        id: "inv-demo-elec-1",
        invoiceNumber: "INV-2026-3001",
        activityId: "electronics",
        createdAt: hoursAgo(5),
        paymentMethod: "card",
        paymentRef: "PMB-883412",
        productId: "prd-electronics-1",
        productName: "\u0634\u0627\u062D\u0646 \u0623\u0646\u0643\u0631 \u0627\u0644\u0633\u0631\u064A\u0639 20 \u0648\u0627\u062A PD",
        unit: "\u0642\u0637\u0639\u0629",
        qty: 2,
        cost: 360,
        sale: 490
      },
      {
        id: "inv-demo-cos-1",
        invoiceNumber: "INV-2026-4001",
        activityId: "cosmetics",
        createdAt: hoursAgo(4),
        paymentMethod: "vodafone_cash",
        paymentRef: "VFC-6619044",
        productId: "prd-cosmetics-1",
        productName: "\u063A\u0633\u0648\u0644 \u0644\u0627\u0631\u0648\u0634 \u0628\u0648\u0632\u064A\u0647 \u0644\u0644\u0628\u0634\u0631\u0629 \u0627\u0644\u062F\u0647\u0646\u064A\u0629",
        unit: "\u0639\u0628\u0648\u0629",
        qty: 1,
        cost: 440,
        sale: 545
      },
      {
        id: "inv-demo-hrd-1",
        invoiceNumber: "INV-2026-5001",
        activityId: "hardware",
        createdAt: hoursAgo(3),
        paymentMethod: "cash",
        paymentRef: "",
        productId: "prd-hardware-1",
        productName: "\u0644\u0645\u0628\u0629 \u0641\u064A\u0646\u0648\u0633 \u0644\u064A\u062F \u0645\u0648\u0641\u0631\u0629 18 \u0648\u0627\u062A",
        unit: "\u0642\u0637\u0639\u0629",
        qty: 5,
        cost: 58,
        sale: 80
      }
    ];
    const tx = this.db.transaction(() => {
      for (const spec of demoSpecs) {
        const lineTotal = spec.sale * spec.qty;
        const totalCost = spec.cost * spec.qty;
        const totalProfit = lineTotal - totalCost;
        const rowHash = computeInvoiceChainHash({
          id: spec.id,
          invoiceNumber: spec.invoiceNumber,
          createdAt: spec.createdAt,
          grandTotal: lineTotal,
          totalCostAtSale: totalCost,
          totalProfit,
          status: "completed",
          prevHash
        });
        this.db.prepare(
          `INSERT OR IGNORE INTO invoices (id, invoice_number, activity_id, created_at, cashier_name, terminal_name, customer_id, customer_name, payment_method, payment_ref, subtotal, discount_total, grand_total, total_cost_at_sale, total_profit, paid_amount, change_amount, status, notes, prev_hash, row_hash)
             VALUES (?, ?, ?, ?, '\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0627\u0644\u0643)', '\u0643\u0627\u0634\u064A\u0631 \u0627\u0644\u062A\u062C\u0631\u0628\u0629', NULL, '\u0639\u0645\u064A\u0644 \u062A\u062C\u0631\u064A\u0628\u064A', ?, ?, ?, 0, ?, ?, ?, ?, 0, 'completed', '\u0641\u0627\u062A\u0648\u0631\u0629 \u062A\u062C\u0631\u064A\u0628\u064A\u0629 \u0645\u0624\u0642\u062A\u0629', ?, ?)`
        ).run(
          spec.id,
          spec.invoiceNumber,
          spec.activityId,
          spec.createdAt,
          spec.paymentMethod,
          spec.paymentRef,
          lineTotal,
          lineTotal,
          totalCost,
          totalProfit,
          lineTotal,
          prevHash,
          rowHash
        );
        this.db.prepare(
          `INSERT OR IGNORE INTO invoice_items (id, invoice_id, product_id, product_name, activity_id, unit, quantity, unit_cost_at_sale, unit_sale_price, discount_amount, line_total, line_profit)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
        ).run(
          `${spec.id}-it-1`,
          spec.id,
          spec.productId,
          spec.productName,
          spec.activityId,
          spec.unit,
          spec.qty,
          spec.cost,
          spec.sale,
          lineTotal,
          totalProfit
        );
        prevHash = rowHash;
      }
      this.recomputeChainFromAuthorizedMutation();
    });
    tx();
  }
  mapShiftClosureRow(r) {
    return {
      id: String(r.id),
      closedAt: String(r.closed_at),
      periodStartAt: String(r.period_start_at),
      cashierId: String(r.cashier_id),
      cashierName: String(r.cashier_name),
      openingFloat: Number(r.opening_float),
      cashSales: Number(r.cash_sales),
      cashCollections: Number(r.cash_collections || 0),
      cashReturns: Number(r.cash_returns || 0),
      cashExpenses: Number(r.cash_expenses || 0),
      cashSupplierPayouts: Number(r.cash_supplier_payouts || 0),
      cashEquityDrawings: Number(r.cash_equity_drawings || 0),
      expectedCash: Number(r.expected_cash),
      actualCash: Number(r.actual_cash),
      variance: Number(r.variance),
      instapayTotal: Number(r.instapay_total),
      walletTotal: Number(r.wallet_total),
      cardTotal: Number(r.card_total),
      creditTotal: Number(r.credit_total),
      invoiceCount: Number(r.invoice_count),
      returnedCount: Number(r.returned_count),
      notes: String(r.notes || "")
    };
  }
  getShiftSummary() {
    const recentRows = this.db.prepare("SELECT * FROM shift_closures ORDER BY closed_at DESC LIMIT 10").all();
    const recentClosures = recentRows.map((r) => this.mapShiftClosureRow(r));
    const lastClosure = recentClosures[0] || null;
    const todayStart = /* @__PURE__ */ new Date();
    todayStart.setHours(0, 0, 0, 0);
    const periodStartAt = lastClosure ? lastClosure.closedAt : todayStart.toISOString();
    const invoices = this.getInvoices().filter((inv) => inv.createdAt >= periodStartAt);
    const activeInShift = invoices.filter(
      (inv) => inv.status === "completed" || inv.status === "partial_returned"
    );
    const returnedCount = invoices.filter(
      (inv) => inv.status === "returned" || inv.status === "partial_returned"
    ).length;
    const cashMetrics = this.getCashFlowMetricsSince(periodStartAt);
    let cashSales = 0;
    let instapayTotal = 0;
    let walletTotal = 0;
    let cardTotal = 0;
    let creditTotal = 0;
    for (const inv of invoices) {
      const includeCashOrig = inv.status === "completed" || inv.status === "partial_returned" || inv.status === "returned" && cashMetrics.returnedInvIdsWithRecords.has(inv.id);
      if (includeCashOrig) {
        for (const al of this.resolveNormalizedAllocations(inv)) {
          if (al.method === "cash") cashSales += al.amount;
        }
      }
      if (inv.status === "completed" || inv.status === "partial_returned") {
        const origTotal = inv.grandTotal + Number(inv.returnedTotal || 0);
        const scale = origTotal > 0 ? inv.grandTotal / origTotal : 1;
        for (const al of this.resolveNormalizedAllocations(inv)) {
          if (al.method === "instapay") instapayTotal += al.amount * scale;
          else if (al.method === "vodafone_cash") walletTotal += al.amount * scale;
          else if (al.method === "card") cardTotal += al.amount * scale;
          else if (al.method === "credit") creditTotal += al.amount * scale;
        }
      }
    }
    cashSales = Number(cashSales.toFixed(2));
    instapayTotal = Number(instapayTotal.toFixed(2));
    walletTotal = Number(walletTotal.toFixed(2));
    cardTotal = Number(cardTotal.toFixed(2));
    creditTotal = Number(creditTotal.toFixed(2));
    const totalRevenue = Number(activeInShift.reduce((s, i) => s + i.grandTotal, 0).toFixed(2));
    return {
      periodStartAt,
      cashSales,
      cashCollections: cashMetrics.cashCollections,
      cashReturns: cashMetrics.cashReturns,
      cashExpenses: cashMetrics.cashExpenses,
      cashSupplierPayouts: cashMetrics.cashSupplierPayouts,
      cashEquityDrawings: cashMetrics.cashEquityDrawings,
      instapayTotal,
      walletTotal,
      cardTotal,
      creditTotal,
      totalRevenue,
      invoiceCount: activeInShift.length,
      returnedCount,
      lastClosure,
      recentClosures
    };
  }
  closeShift(input) {
    const summary = this.getShiftSummary();
    const openingFloat = Math.max(0, Number(input.openingFloat || 0));
    const actualCash = Math.max(0, Number(input.actualCash || 0));
    const cashCollections = Number(summary.cashCollections || 0);
    const cashReturns = Number(summary.cashReturns || 0);
    const cashExpenses = Number(summary.cashExpenses || 0);
    const cashSupplierPayouts = Number(summary.cashSupplierPayouts || 0);
    const cashEquityDrawings = Number(summary.cashEquityDrawings || 0);
    const expectedCash = Number(
      (openingFloat + summary.cashSales + cashCollections - cashReturns - cashExpenses - cashSupplierPayouts - cashEquityDrawings).toFixed(2)
    );
    const variance = Number((actualCash - expectedCash).toFixed(2));
    const id = `shf-${import_node_crypto10.default.randomBytes(4).toString("hex")}`;
    const closedAt = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `INSERT INTO shift_closures (
          id, closed_at, period_start_at, cashier_id, cashier_name,
          opening_float, cash_sales, cash_collections, cash_returns, cash_expenses, cash_supplier_payouts, cash_equity_drawings,
          expected_cash, actual_cash, variance,
          instapay_total, wallet_total, card_total, credit_total,
          invoice_count, returned_count, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      closedAt,
      summary.periodStartAt,
      input.cashierId,
      input.cashierName,
      openingFloat,
      summary.cashSales,
      cashCollections,
      cashReturns,
      cashExpenses,
      cashSupplierPayouts,
      cashEquityDrawings,
      expectedCash,
      actualCash,
      variance,
      summary.instapayTotal,
      summary.walletTotal,
      summary.cardTotal,
      summary.creditTotal,
      summary.invoiceCount,
      summary.returnedCount,
      (input.notes || "").trim()
    );
    const row = this.db.prepare("SELECT * FROM shift_closures WHERE id = ?").get(id);
    return this.mapShiftClosureRow(row);
  }
  ensureDemoPurchasesAndExpenses() {
    const existingPur = this.db.prepare("SELECT id FROM purchase_orders LIMIT 1").get();
    const existingExp = this.db.prepare("SELECT id FROM store_expenses LIMIT 1").get();
    const now = Date.now();
    const hoursAgo = (h) => new Date(now - h * 3600 * 1e3).toISOString();
    if (!existingPur) {
      this.db.prepare(
        `INSERT OR IGNORE INTO purchase_orders (
            id, purchase_number, supplier_id, supplier_name, activity_id, created_at, actor_name,
            supplier_invoice_ref, grand_total, paid_amount, remaining_debt, payment_source, treasury_id, treasury_name, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        "pur-demo-1",
        "PUR-2026-1001",
        "sup-1",
        "\u0634\u0631\u0643\u0629 \u0627\u0644\u0646\u064A\u0644 \u0644\u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u0645\u0648\u0627\u062F \u0627\u0644\u063A\u0630\u0627\u0626\u064A\u0629",
        "grocery",
        hoursAgo(28),
        "\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0627\u0644\u0643)",
        "SUP-INV-9081",
        4650,
        3e3,
        1650,
        "cash",
        "trs-cash-main",
        "\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u062F\u0631\u062C \u0627\u0644\u0646\u0642\u062F\u064A \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
        "\u062A\u0648\u0631\u064A\u062F \u0623\u0631\u0632 \u0648\u0632\u064A\u062A \u0648\u0633\u0643\u0631 \u2014 \u0633\u062F\u0627\u062F \u062C\u0632\u0626\u064A \u0648\u0627\u0644\u0628\u0627\u0642\u064A \u0622\u062C\u0644"
      );
      this.db.prepare(
        `INSERT OR IGNORE INTO purchase_items (id, purchase_id, product_id, product_name, unit, quantity, unit_cost, new_sale_price, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run("pi-demo-1", "pur-demo-1", "prd-grocery-1", "\u0623\u0631\u0632 \u0645\u0635\u0631\u064A \u0627\u0644\u0636\u062D\u0649 1 \u0643\u062C\u0645", "\u0643\u064A\u0633", 50, 31, 38, 1550);
      this.db.prepare(
        `INSERT OR IGNORE INTO purchase_items (id, purchase_id, product_id, product_name, unit, quantity, unit_cost, new_sale_price, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run("pi-demo-2", "pur-demo-1", "prd-grocery-2", "\u0632\u064A\u062A \u062E\u0644\u064A\u0637 \u0639\u0627\u0641\u064A\u0629 800 \u0645\u0644", "\u0632\u062C\u0627\u062C\u0629", 50, 62, 75, 3100);
    }
    if (!existingExp) {
      const demoExpenses = [
        [
          "exp-demo-1",
          "\u0641\u0627\u062A\u0648\u0631\u0629 \u0643\u0647\u0631\u0628\u0627\u0621 \u0627\u0644\u0645\u062D\u0644 \u0648\u0627\u0644\u062A\u0628\u0631\u064A\u062F",
          "utilities",
          420,
          "cash_drawer",
          "trs-cash-main",
          "\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u062F\u0631\u062C \u0627\u0644\u0646\u0642\u062F\u064A \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
          "ELC-8841",
          "\u0633\u062F\u0627\u062F \u0646\u0642\u062F\u064A \u0645\u0646 \u0627\u0644\u062F\u0631\u062C",
          hoursAgo(2)
        ],
        [
          "exp-demo-2",
          "\u0646\u0642\u0644 \u0648\u0645\u0634\u0627\u0644 \u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u062A\u0648\u0631\u064A\u062F \u0627\u0644\u0635\u0628\u0627\u062D\u064A",
          "shipping",
          150,
          "cash_drawer",
          "trs-cash-main",
          "\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u062F\u0631\u062C \u0627\u0644\u0646\u0642\u062F\u064A \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
          "SHP-209",
          "\u0633\u064A\u0627\u0631\u0629 \u0646\u0642\u0644 \u062F\u0627\u062E\u0644\u064A\u0629",
          hoursAgo(5)
        ],
        [
          "exp-demo-3",
          "\u0645\u0642\u062F\u0645 \u0625\u064A\u062C\u0627\u0631 \u0634\u0647\u0631 \u0646\u0648\u0641\u0645\u0628\u0631 \u0644\u0644\u0645\u062D\u0644",
          "rent",
          4500,
          "bank_instapay",
          "trs-instapay-1",
          "\u062D\u0633\u0627\u0628 \u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A \u0627\u0644\u0631\u0626\u064A\u0633\u064A (CIB / QNB)",
          "IPA-44109",
          "\u062A\u062D\u0648\u064A\u0644 \u0625\u0646\u0633\u062A\u0627 \u0628\u0627\u064A \u0644\u0644\u0645\u0627\u0644\u0643",
          hoursAgo(72)
        ],
        [
          "exp-demo-4",
          "\u0623\u0643\u064A\u0627\u0633 \u062A\u063A\u0644\u064A\u0641 \u0648\u0628\u0643\u0631 \u0631\u064A\u0633\u064A\u062A \u0643\u0627\u0634\u064A\u0631",
          "misc",
          185,
          "cash_drawer",
          "trs-cash-main",
          "\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u062F\u0631\u062C \u0627\u0644\u0646\u0642\u062F\u064A \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
          "",
          "\u0645\u0633\u062A\u0644\u0632\u0645\u0627\u062A \u0628\u064A\u0639 \u0648\u062A\u063A\u0644\u064A\u0641",
          hoursAgo(26)
        ]
      ];
      const stmt = this.db.prepare(
        `INSERT OR IGNORE INTO store_expenses (id, title, category, amount, payment_source, treasury_id, treasury_name, receipt_ref, actor_name, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '\u0623\u062D\u0645\u062F \u0627\u0644\u0639\u0634\u0631\u064A (\u0627\u0644\u0645\u0627\u0644\u0643)', ?, ?)`
      );
      for (const [id, title, cat, amount, source, trId, trName, ref, notes, createdAt] of demoExpenses) {
        stmt.run(id, title, cat, amount, source, trId, trName, ref, notes, createdAt);
      }
    }
  }
  deleteAllOperationalAndConfigTables() {
    this.db.exec(`
      DELETE FROM invoice_return_items;
      DELETE FROM invoice_returns;
      DELETE FROM purchase_return_items;
      DELETE FROM purchase_returns;
      DELETE FROM scheduled_report_digests;
      DELETE FROM scheduled_report_configs;
      DELETE FROM sales_quotations;
      DELETE FROM store_promotions;
      DELETE FROM product_batches;
      DELETE FROM custom_report_presets;
      DELETE FROM recurring_expenses;
      DELETE FROM equity_drawings;
      DELETE FROM equity_partners;
      DELETE FROM security_audit_logs;
      DELETE FROM document_templates;
      DELETE FROM invoice_payment_allocations;
      DELETE FROM treasuries;
      DELETE FROM store_expenses;
      DELETE FROM purchase_items;
      DELETE FROM purchase_orders;
      DELETE FROM shift_closures;
      DELETE FROM invoice_items;
      DELETE FROM invoices;
      DELETE FROM payment_transactions;
      DELETE FROM stock_movements;
      DELETE FROM product_price_history;
      DELETE FROM products;
      DELETE FROM customers;
      DELETE FROM suppliers;
      DELETE FROM staff_users;
      DELETE FROM store_settings;
    `);
  }
  resetToEmptyDatabase(input, currentActor) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l;
    const mode = input.mode === "new_instance_setup" ? "new_instance_setup" : "empty_only";
    const cleanNewPin = input.ownerPin !== void 0 ? String(input.ownerPin).trim() : "";
    if (cleanNewPin && !/^\d{4,12}$/.test(cleanNewPin)) {
      throw new Error("\u0631\u0645\u0632 PIN \u0627\u0644\u062C\u062F\u064A\u062F \u0644\u0644\u0645\u0627\u0644\u0643 \u064A\u062C\u0628 \u0623\u0646 \u064A\u062A\u0643\u0648\u0646 \u0645\u0646 4 \u0625\u0644\u0649 12 \u0631\u0642\u0645\u0627\u064B.");
    }
    const openingCashBalance = Number((_a = input.openingCashBalance) != null ? _a : 0);
    if (!Number.isFinite(openingCashBalance) || openingCashBalance < 0) {
      throw new Error("\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0644\u0644\u062E\u0632\u064A\u0646\u0629 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0635\u0641\u0631\u0627\u064B \u0623\u0648 \u0642\u064A\u0645\u0629 \u0645\u0648\u062C\u0628\u0629 \u0635\u062D\u064A\u062D\u0629.");
    }
    const rawVat = Number((_b = input.vatPercent) != null ? _b : 0);
    const vatPercent = Number.isFinite(rawVat) ? Math.max(0, Math.min(30, rawVat)) : 0;
    const existingOwnerRow = this.db.prepare(`SELECT id, name, pin_hash FROM staff_users WHERE role = 'owner' AND active = 1 ORDER BY id ASC LIMIT 1`).get();
    const currentSettings = this.getSettings();
    const validActivityIds = new Set(STORE_ACTIVITIES.map((a) => a.id));
    const customActivityName = String(input.customActivityName || "").trim();
    let customActivities = [];
    let activityId = "grocery";
    if (customActivityName) {
      const customId = input.activityId && String(input.activityId).startsWith("custom_") ? String(input.activityId) : `custom_${import_node_crypto10.default.randomBytes(3).toString("hex")}`;
      const customCategories = Array.isArray(input.customCategories) && input.customCategories.length > 0 ? input.customCategories.map((c) => String(c).trim()).filter(Boolean) : ["\u0639\u0627\u0645", "\u0623\u0635\u0646\u0627\u0641 \u0631\u0626\u064A\u0633\u064A\u0629", "\u0645\u0633\u062A\u0644\u0632\u0645\u0627\u062A"];
      const customUnits = Array.isArray(input.customUnits) && input.customUnits.length > 0 ? input.customUnits.map((u) => String(u).trim()).filter(Boolean) : ["\u0642\u0637\u0639\u0629", "\u0639\u0644\u0628\u0629", "\u0643\u0631\u062A\u0648\u0646\u0629"];
      customActivities = [
        {
          id: customId,
          nameAr: customActivityName,
          subtitleAr: String(input.customActivitySubtitle || "").trim() || "\u0646\u0634\u0627\u0637 \u062A\u062C\u0627\u0631\u064A \u0645\u062E\u0635\u0635 \u062A\u0645 \u0625\u0646\u0634\u0627\u0624\u0647 \u0639\u0646\u062F \u062A\u0623\u0633\u064A\u0633 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A",
          defaultUnits: customUnits,
          categories: customCategories,
          supportsAttributes: true,
          attributeLabelAr: String(input.customAttributeLabel || "").trim() || "\u0627\u0644\u0645\u0648\u0627\u0635\u0641\u0629 / \u0627\u0644\u0646\u0648\u0639"
        }
      ];
      activityId = customId;
    } else if (input.activityId && validActivityIds.has(input.activityId)) {
      activityId = input.activityId;
    }
    const storeName = String(input.storeName || "").trim() || (mode === "new_instance_setup" ? "\u0645\u062A\u062C\u0631\u064A \u0627\u0644\u062C\u062F\u064A\u062F" : "\u0645\u062A\u062C\u0631 \u062C\u062F\u064A\u062F (\u0646\u0633\u062E\u0629 \u0641\u0627\u0631\u063A\u0629)");
    const phone = String((_c = input.phone) != null ? _c : "").trim();
    const address = String((_d = input.address) != null ? _d : "").trim();
    const taxNumber = String((_e = input.taxNumber) != null ? _e : "").trim();
    const receiptFooter = String((_f = input.receiptFooter) != null ? _f : "").trim() || "\u0634\u0643\u0631\u0627\u064B \u0644\u062A\u0639\u0627\u0645\u0644\u0643\u0645 \u0645\u0639\u0646\u0627";
    const ownerName = String(input.ownerName || "").trim() || (existingOwnerRow == null ? void 0 : existingOwnerRow.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644 (\u0627\u0644\u0645\u0627\u0644\u0643)";
    const ownerPinHash = cleanNewPin ? hashPin(cleanNewPin) : (existingOwnerRow == null ? void 0 : existingOwnerRow.pin_hash) || hashPin("1234");
    const mainTreasuryName = String(input.mainTreasuryName || "").trim() || "\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u062F\u0631\u062C \u0627\u0644\u0646\u0642\u062F\u064A \u0627\u0644\u0631\u0626\u064A\u0633\u064A";
    let archiveFileName = null;
    if (input.archiveBeforeReset !== false) {
      try {
        const snapshotJson = this.exportBackupJson();
        const archivesDir = import_node_path2.default.resolve(DATA_DIR, "archives");
        import_node_fs2.default.mkdirSync(archivesDir, { recursive: true });
        const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-").slice(0, 19);
        const candidateName = `tajirpro-archive-${stamp}.json`;
        const resolved = import_node_path2.default.resolve(archivesDir, candidateName);
        if (resolved.startsWith(archivesDir + import_node_path2.default.sep)) {
          import_node_fs2.default.writeFileSync(resolved, JSON.stringify(snapshotJson, null, 2), "utf8");
          archiveFileName = candidateName;
        }
      } catch {
        archiveFileName = null;
      }
    }
    const cleanPaymentConfig = {
      instapayIpa: "",
      instapayEnabled: false,
      vodafoneCashNumber: "",
      walletEnabled: false,
      paymobConfigured: false,
      paymobIntegrationId: "",
      fawryMerchantCode: "",
      fawryConfigured: false,
      cardFeePercent: 0
    };
    const cleanMysqlConfig = {
      host: ((_g = currentSettings.mysqlConfig) == null ? void 0 : _g.host) || "127.0.0.1",
      port: Number(((_h = currentSettings.mysqlConfig) == null ? void 0 : _h.port) || 3306),
      database: ((_i = currentSettings.mysqlConfig) == null ? void 0 : _i.database) || "tajirpro_pos",
      user: ((_j = currentSettings.mysqlConfig) == null ? void 0 : _j.user) || "tajirpro_user",
      connected: false,
      ssl: Boolean((_k = currentSettings.mysqlConfig) == null ? void 0 : _k.ssl),
      connectionLimit: Number(((_l = currentSettings.mysqlConfig) == null ? void 0 : _l.connectionLimit) || 10),
      dbDriver: currentSettings.dbDriver || "sqlite"
    };
    const freshLicense = issueSignedLicenseKey({
      storeName,
      tier: "pro",
      durationDays: 30,
      maxTerminals: 5
    });
    const newAuthSecret = import_node_crypto10.default.randomBytes(32).toString("hex");
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const nonOwnerRows = input.cleanStaffOnly === false ? this.db.prepare(`SELECT id, name, role, pin_hash, active FROM staff_users WHERE role != 'owner'`).all() : [];
    const tx = this.db.transaction(() => {
      this.deleteAllOperationalAndConfigTables();
      this.db.prepare(
        `INSERT INTO store_settings (
            id, store_name, activity_id, phone, address, tax_number, receipt_footer,
            license_key, payment_config_json, mysql_config_json, role_permissions_json,
            vat_percent, allow_negative_stock, auto_print_after_sale, require_login_on_start,
            print_template_json, loyalty_config_json, auth_secret, skip_demo_seed, setup_completed,
            custom_activities_json
          ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(
        storeName,
        activityId,
        phone,
        address,
        taxNumber,
        receiptFooter,
        freshLicense,
        JSON.stringify(cleanPaymentConfig),
        JSON.stringify(cleanMysqlConfig),
        JSON.stringify(DEFAULT_ROLE_PERMISSIONS),
        vatPercent,
        input.allowNegativeStock ? 1 : 0,
        input.autoPrintAfterSale ? 1 : 0,
        input.requireLoginOnStart !== void 0 ? input.requireLoginOnStart ? 1 : 0 : 1,
        JSON.stringify(DEFAULT_PRINT_TEMPLATE),
        JSON.stringify(DEFAULT_LOYALTY_CONFIG),
        newAuthSecret,
        mode === "new_instance_setup" ? 1 : 0,
        JSON.stringify(customActivities)
      );
      const insStaff = this.db.prepare(
        `INSERT INTO staff_users (id, name, role, pin_hash, active, last_login_at, token_version, custom_permissions_json)
         VALUES (?, ?, ?, ?, ?, ?, 1, '{}')`
      );
      insStaff.run("usr-owner", ownerName, "owner", ownerPinHash, 1, nowIso);
      for (const s of nonOwnerRows) {
        insStaff.run(s.id, s.name, s.role, s.pin_hash, s.active, null);
      }
      this.db.prepare(
        `INSERT INTO treasuries (id, name, type, account_number, current_balance, active, is_default, notes, updated_at)
           VALUES (?, ?, 'cash_drawer', 'DRAWER-01', ?, 1, 1, ?, ?)`
      ).run(
        "trs-cash-main",
        mainTreasuryName,
        Number(openingCashBalance.toFixed(2)),
        "\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0628\u062F\u0627\u064A\u0629 \u0644\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u062C\u062F\u064A\u062F\u0629",
        nowIso
      );
    });
    tx();
    this.failedPinAttempts.clear();
    this.ensureDefaultTemplates();
    const freshOwner = this.getStaffUsers().find((u) => u.id === "usr-owner");
    const token = this.issueTokenForUser(freshOwner);
    this.logAudit({
      actorUserId: freshOwner.id,
      actorName: (currentActor == null ? void 0 : currentActor.name) || freshOwner.name,
      action: mode === "new_instance_setup" ? `\u0625\u0646\u0634\u0627\u0621 \u0646\u0633\u062E\u0629 \u062C\u062F\u064A\u062F\u0629 \u0641\u0627\u0631\u063A\u0629 \u0648\u0625\u0639\u062F\u0627\u062F \u0645\u0646\u0634\u0623\u0629 "${storeName}"` : "\u0645\u0633\u062D \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0648\u0625\u0639\u0627\u062F\u0629 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0625\u0644\u0649 \u0646\u0633\u062E\u0629 \u0641\u0627\u0631\u063A\u0629",
      category: "data",
      target: archiveFileName || "database",
      details: JSON.stringify({ mode, activityId, openingCashBalance })
    });
    return {
      mode,
      archiveFileName,
      user: freshOwner,
      token
    };
  }
  resetDemoData() {
    const tx = this.db.transaction(() => {
      this.deleteAllOperationalAndConfigTables();
    });
    tx();
    this.failedPinAttempts.clear();
    this.seedIfEmpty();
    this.ensureDefaultTreasuries();
    this.ensureDefaultTemplates();
    this.ensureMultiActivityDemoInvoices();
    this.ensureDemoPurchasesAndExpenses();
    this.equityRepo.ensureDefaultPartners();
    this.batchRepo.ensureDefaultBatchesAndPromotions();
    this.scheduledReportsRepo.ensureDefaultScheduleIfEmpty();
  }
  close() {
    this.db.close();
  }
};

// src/server/realtime/wsHub.ts
var import_ws = require("ws");
var RealtimeHub = class {
  constructor(httpServer) {
    this.wss = null;
    if (!httpServer) {
      this.enabled = false;
      return;
    }
    this.enabled = true;
    const wss = new import_ws.WebSocketServer({ noServer: true });
    this.wss = wss;
    httpServer.on("upgrade", (req, socket, head) => {
      const pathname = (req.url || "").split("?")[0];
      if (pathname !== "/ws") return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    });
    wss.on("connection", (socket) => {
      const count = this.getClientCount();
      this.sendTo(socket, {
        type: "connected",
        connectedTerminals: count,
        serverTime: (/* @__PURE__ */ new Date()).toISOString()
      });
      this.broadcast({
        type: "presence:updated",
        connectedTerminals: count
      });
      socket.on("close", () => {
        this.broadcast({
          type: "presence:updated",
          connectedTerminals: this.getClientCount()
        });
      });
      socket.on("error", () => {
      });
    });
  }
  getClientCount() {
    if (!this.wss) return 1;
    let active = 0;
    for (const client of this.wss.clients) {
      if (client.readyState === import_ws.WebSocket.OPEN) {
        active += 1;
      }
    }
    return Math.max(1, active);
  }
  sendTo(socket, event) {
    if (socket.readyState === import_ws.WebSocket.OPEN) {
      socket.send(JSON.stringify(event));
    }
  }
  broadcast(event) {
    if (!this.wss) return;
    const payload = JSON.stringify(event);
    for (const client of this.wss.clients) {
      if (client.readyState === import_ws.WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }
};

// src/server/routes/commerceRoutes.ts
function registerCommerceRoutes(app, storeDb, wsHub, auth) {
  app.post("/api/settings", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_settings")) return;
      const actor = auth.getActorContext(req);
      const updated = storeDb.updateStoreSettings(req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: "\u062A\u062D\u062F\u064A\u062B \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0645\u062A\u062C\u0631 \u0623\u0648 \u0646\u0645\u0627\u0630\u062C \u0627\u0644\u0637\u0628\u0627\u0639\u0629",
        category: "settings",
        target: updated.activityId
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0645\u062A\u062C\u0631 \u0623\u0648 \u0627\u0644\u0646\u0634\u0627\u0637 \u0627\u0644\u062A\u062C\u0627\u0631\u064A" });
      res.json({
        settings: updated,
        snapshot: storeDb.getBootstrapSnapshot(wsHub.getClientCount(), auth.resolveActor(req))
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062D\u0641\u0638 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A" });
    }
  });
  app.post("/api/products", (req, res) => {
    try {
      if (!auth.checkAnyActorPerm(req, res, ["edit_prices_stock", "manage_purchases"])) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.createProduct({
        ...req.body,
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644"
      });
      wsHub.broadcast({
        type: "stock:updated",
        product: result.product,
        movement: result.movement
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0635\u0646\u0641" });
    }
  });
  app.post("/api/products/bulk-price", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "edit_prices_stock")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.bulkAdjustPrices({
        ...req.body,
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644"
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0623\u0633\u0639\u0627\u0631 ${result.updatedCount} \u0635\u0646\u0641 \u062C\u0645\u0627\u0639\u064A\u0627\u064B` });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0627\u0644\u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u062C\u0645\u0627\u0639\u064A \u0644\u0644\u0623\u0633\u0639\u0627\u0631" });
    }
  });
  app.patch("/api/products/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "edit_prices_stock")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.updateProductPriceOrInfo(req.params.id, {
        ...req.body,
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644"
      });
      if (result.historyEntry) {
        wsHub.broadcast({
          type: "price:changed",
          product: result.product,
          historyEntry: result.historyEntry
        });
      } else {
        wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0635\u0646\u0641" });
      }
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0635\u0646\u0641" });
    }
  });
  app.delete("/api/products/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "edit_prices_stock")) return;
      storeDb.deleteProduct(req.params.id);
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u0635\u0646\u0641 \u0645\u0646 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u0636\u0627\u0639\u0629" });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u0635\u0646\u0641" });
    }
  });
  app.post("/api/products/:id/stock", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "edit_prices_stock")) return;
      const actor = auth.getActorContext(req);
      const deltaQty = Number(req.body.deltaQty);
      if (!Number.isFinite(deltaQty) || deltaQty === 0) {
        res.status(400).json({ error: "\u0642\u064A\u0645\u0629 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0643\u0645\u064A\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
        return;
      }
      const newCostPrice = req.body.newCostPrice !== void 0 && req.body.newCostPrice !== "" ? Number(req.body.newCostPrice) : void 0;
      if (newCostPrice !== void 0 && (!Number.isFinite(newCostPrice) || newCostPrice < 0)) {
        res.status(400).json({ error: "\u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u062C\u062F\u064A\u062F \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
        return;
      }
      const result = storeDb.adjustStock({
        productId: req.params.id,
        deltaQty,
        reason: String(req.body.reason || "\u062A\u0639\u062F\u064A\u0644 \u0645\u062E\u0632\u0648\u0646"),
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        terminalName: String(req.body.terminalName || "\u0644\u0648\u062D\u0629 \u0627\u0644\u0645\u062E\u0632\u0648\u0646"),
        newCostPrice
      });
      wsHub.broadcast({
        type: "stock:updated",
        product: result.product,
        movement: result.movement
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0645\u062E\u0632\u0648\u0646" });
    }
  });
  app.post("/api/invoices", (req, res) => {
    var _a;
    try {
      if (!auth.checkActorPerm(req, res, "pos_sell")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.createSaleInvoice({
        ...req.body,
        cashierName: (actor == null ? void 0 : actor.name) || "\u0627\u0644\u0643\u0627\u0634\u064A\u0631"
      });
      for (let i = 0; i < result.updatedProducts.length; i++) {
        wsHub.broadcast({
          type: "stock:updated",
          product: result.updatedProducts[i],
          movement: result.movements[i]
        });
      }
      const dashboard = storeDb.getDashboardSummary();
      wsHub.broadcast({
        type: "invoice:created",
        invoice: result.invoice,
        dashboard
      });
      if ((_a = req.body) == null ? void 0 : _a.quotationId) {
        wsHub.broadcast({
          type: "state:refresh",
          reason: `\u062A\u0645 \u062A\u062D\u0648\u064A\u0644 \u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631 \u0625\u0644\u0649 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 ${result.invoice.invoiceNumber}`
        });
      }
      res.status(201).json({ ...result, dashboard });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629" });
    }
  });
  app.patch("/api/invoices/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "pos_sell")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.updateSaleInvoice(req.params.id, {
        ...req.body,
        cashierName: (actor == null ? void 0 : actor.name) || "\u0627\u0644\u0643\u0627\u0634\u064A\u0631"
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0628\u064A\u0639\u0627\u062A (${result.invoice.invoiceNumber}) \u2014 \u0627\u0644\u0635\u0627\u0641\u064A \u0627\u0644\u062C\u062F\u064A\u062F ${result.invoice.grandTotal} \u062C.\u0645`,
        category: "data",
        target: result.invoice.id
      });
      for (let i = 0; i < result.updatedProducts.length; i++) {
        wsHub.broadcast({
          type: "stock:updated",
          product: result.updatedProducts[i],
          movement: result.movements[i]
        });
      }
      const dashboard = storeDb.getDashboardSummary();
      wsHub.broadcast({
        type: "state:refresh",
        reason: `\u062A\u0645 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 ${result.invoice.invoiceNumber}`
      });
      res.json({ ...result, dashboard });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629" });
    }
  });
  app.post("/api/invoices/:id/return", (req, res) => {
    var _a;
    try {
      if (!auth.checkActorPerm(req, res, "invoice_return")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.returnInvoice(
        req.params.id,
        (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        String(((_a = req.body) == null ? void 0 : _a.terminalName) || "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631")
      );
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0645\u0631\u062A\u062C\u0639 \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0628\u064A\u0639\u0627\u062A (${result.invoice.invoiceNumber}) \u0628\u0642\u064A\u0645\u0629 ${result.invoice.grandTotal} \u062C.\u0645`,
        category: "data",
        target: result.invoice.id
      });
      for (let i = 0; i < result.updatedProducts.length; i++) {
        wsHub.broadcast({
          type: "stock:updated",
          product: result.updatedProducts[i],
          movement: result.movements[i]
        });
      }
      const dashboard = storeDb.getDashboardSummary();
      wsHub.broadcast({
        type: "invoice:returned",
        invoice: result.invoice,
        dashboard
      });
      res.json({ ...result, dashboard });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0639\u0645\u0644 \u0645\u0631\u062A\u062C\u0639 \u0644\u0644\u0641\u0627\u062A\u0648\u0631\u0629" });
    }
  });
  app.get("/api/shifts/summary", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "pos_sell")) return;
      res.json(storeDb.getShiftSummary());
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u0645\u064A\u0644 \u0645\u0644\u062E\u0635 \u0627\u0644\u0648\u0631\u062F\u064A\u0629" });
    }
  });
  app.post("/api/shifts/close", (req, res) => {
    var _a, _b, _c;
    try {
      if (!auth.checkActorPerm(req, res, "pos_sell")) return;
      const actor = auth.getActorContext(req);
      const openingFloat = Number(((_a = req.body) == null ? void 0 : _a.openingFloat) || 0);
      const actualCash = Number(((_b = req.body) == null ? void 0 : _b.actualCash) || 0);
      if (!Number.isFinite(openingFloat) || !Number.isFinite(actualCash) || openingFloat < 0 || actualCash < 0) {
        res.status(400).json({ error: "\u0642\u064A\u0645 \u0639\u0647\u062F\u0629 \u0627\u0644\u0648\u0631\u062F\u064A\u0629 \u0623\u0648 \u0627\u0644\u062C\u0631\u062F \u0627\u0644\u0641\u0639\u0644\u064A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
        return;
      }
      const closure = storeDb.closeShift({
        cashierId: (actor == null ? void 0 : actor.id) || "usr-owner",
        cashierName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        openingFloat,
        actualCash,
        notes: ((_c = req.body) == null ? void 0 : _c.notes) ? String(req.body.notes) : ""
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u0642\u0641\u064A\u0644 \u0648\u0631\u062F\u064A\u0629 (Z-Report) \u2014 \u0645\u062A\u0648\u0642\u0639: ${closure.expectedCash} / \u0641\u0639\u0644\u064A: ${closure.actualCash} / \u0641\u0631\u0642: ${closure.variance}`,
        category: "data",
        target: closure.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u0627\u0639\u062A\u0645\u0627\u062F \u0648\u062A\u0642\u0641\u064A\u0644 \u0627\u0644\u0648\u0631\u062F\u064A\u0629 \u0648\u062C\u0631\u062F \u0627\u0644\u062F\u0631\u062C" });
      res.status(201).json({ closure, summary: storeDb.getShiftSummary() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0642\u0641\u064A\u0644 \u0627\u0644\u0648\u0631\u062F\u064A\u0629" });
    }
  });
  app.post("/api/purchases", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_purchases")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.createPurchaseOrder({
        ...req.body,
        actorName: (actor == null ? void 0 : actor.name) || "\u0627\u0644\u0645\u0633\u0624\u0648\u0644"
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0627\u0639\u062A\u0645\u0627\u062F \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0634\u062A\u0631\u064A\u0627\u062A (${result.purchase.purchaseNumber}) \u0645\u0646 ${result.purchase.supplierName} \u0628\u0625\u062C\u0645\u0627\u0644\u064A ${result.purchase.grandTotal} \u062C.\u0645`,
        category: "data",
        target: result.purchase.id
      });
      for (let i = 0; i < result.updatedProducts.length; i++) {
        wsHub.broadcast({
          type: "stock:updated",
          product: result.updatedProducts[i],
          movement: result.movements[i]
        });
      }
      wsHub.broadcast({
        type: "state:refresh",
        reason: `\u062A\u0645 \u0627\u0639\u062A\u0645\u0627\u062F \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0634\u062A\u0631\u064A\u0627\u062A ${result.purchase.purchaseNumber} \u0648\u062A\u0648\u0631\u064A\u062F \u0627\u0644\u0645\u062E\u0632\u0648\u0646`
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A" });
    }
  });
  app.patch("/api/purchases/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_purchases")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.updatePurchaseOrder(req.params.id, {
        ...req.body,
        actorName: (actor == null ? void 0 : actor.name) || "\u0627\u0644\u0645\u0633\u0624\u0648\u0644"
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0634\u062A\u0631\u064A\u0627\u062A (${result.purchase.purchaseNumber}) \u2014 \u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u062C\u062F\u064A\u062F ${result.purchase.grandTotal} \u062C.\u0645`,
        category: "data",
        target: result.purchase.id
      });
      for (let i = 0; i < result.updatedProducts.length; i++) {
        if (result.movements[i]) {
          wsHub.broadcast({
            type: "stock:updated",
            product: result.updatedProducts[i],
            movement: result.movements[i]
          });
        }
      }
      wsHub.broadcast({
        type: "state:refresh",
        reason: `\u062A\u0645 \u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A ${result.purchase.purchaseNumber}`
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A" });
    }
  });
  app.post("/api/inventory/stocktake", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "edit_prices_stock")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.applyStocktake({
        ...req.body,
        actorName: (actor == null ? void 0 : actor.name) || "\u0627\u0644\u0645\u0633\u0624\u0648\u0644"
      });
      for (let i = 0; i < result.updatedProducts.length; i++) {
        wsHub.broadcast({
          type: "stock:updated",
          product: result.updatedProducts[i],
          movement: result.movements[i]
        });
      }
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645\u062A \u0645\u0637\u0627\u0628\u0642\u0629 \u0627\u0644\u062C\u0631\u062F \u0627\u0644\u0641\u0639\u0644\u064A \u0644\u0644\u0645\u062E\u0632\u0648\u0646" });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u062C\u0631\u062F \u0627\u0644\u0641\u0639\u0644\u064A" });
    }
  });
  app.get("/api/expenses", (req, res) => {
    try {
      if (req.header("x-admin-pin")) {
        if (!auth.hasValidAdminPin(req)) {
          res.status(401).json({ error: "\u0631\u0645\u0632 \u0627\u0644\u0645\u0627\u0644\u0643 (PIN) \u063A\u064A\u0631 \u0635\u062D\u064A\u062D." });
          return;
        }
      } else {
        const actor = auth.resolveActor(req);
        if (!actor) {
          res.status(401).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0639\u0631\u0636 \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A." });
          return;
        }
        if (!storeDb.hasPermission(actor.id, "manage_expenses") && !storeDb.hasPermission(actor.id, "view_reports")) {
          res.status(403).json({ error: "\u0644\u064A\u0633\u062A \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0627\u0637\u0644\u0627\u0639 \u0639\u0644\u0649 \u0633\u062C\u0644 \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A." });
          return;
        }
      }
      res.json({ expenses: storeDb.getExpenses() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u0645\u064A\u0644 \u0633\u062C\u0644 \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A" });
    }
  });
  app.post("/api/expenses", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_expenses")) return;
      const actor = auth.getActorContext(req);
      const expense = storeDb.createExpense({
        ...req.body,
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644"
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u0633\u062C\u064A\u0644 \u0645\u0635\u0631\u0648\u0641 (${expense.title}) \u0628\u0642\u064A\u0645\u0629 ${expense.amount} \u062C.\u0645${expense.treasuryName ? ` \u0645\u0646 ${expense.treasuryName}` : ""}`,
        category: "data",
        target: expense.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u0633\u062C\u064A\u0644 \u0645\u0635\u0631\u0648\u0641: ${expense.title}` });
      res.status(201).json({ expense });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0645\u0635\u0631\u0648\u0641" });
    }
  });
  app.patch("/api/expenses/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_expenses")) return;
      const actor = auth.getActorContext(req);
      const expense = storeDb.updateExpense(req.params.id, req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u0639\u062F\u064A\u0644 \u0645\u0635\u0631\u0648\u0641 (${expense.title}) \u2014 \u0627\u0644\u0642\u064A\u0645\u0629 \u0627\u0644\u0645\u062D\u062F\u062B\u0629: ${expense.amount} \u062C.\u0645`,
        category: "data",
        target: expense.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u0639\u062F\u064A\u0644 \u0628\u0646\u062F \u0627\u0644\u0645\u0635\u0631\u0648\u0641: ${expense.title}` });
      res.json({ expense });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0645\u0635\u0631\u0648\u0641" });
    }
  });
  app.delete("/api/expenses/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_expenses")) return;
      const actor = auth.getActorContext(req);
      const targetExp = storeDb.getExpenseById(req.params.id);
      storeDb.deleteExpense(req.params.id);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062D\u0630\u0641 \u0628\u0646\u062F \u0645\u0635\u0631\u0648\u0641 (${(targetExp == null ? void 0 : targetExp.title) || req.params.id}) \u0648\u0625\u0639\u0627\u062F\u0629 ${(targetExp == null ? void 0 : targetExp.amount) || 0} \u062C.\u0645 \u0644\u0644\u062E\u0632\u064A\u0646\u0629`,
        category: "data",
        target: req.params.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u0628\u0646\u062F \u0645\u0635\u0631\u0648\u0641 \u0645\u0646 \u0627\u0644\u0633\u062C\u0644" });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u0645\u0635\u0631\u0648\u0641" });
    }
  });
}

// src/server/routes/equityAndReportsRoutes.ts
function registerEquityAndReportsRoutes(app, storeDb, wsHub, auth) {
  app.get("/api/reports", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "view_reports")) return;
      const periodParam = String(req.query.period || "daily");
      const period = periodParam === "monthly" || periodParam === "yearly" ? periodParam : "daily";
      const activityParam = String(req.query.activity || "all");
      const activityFilter = activityParam === "all" ? "all" : activityParam;
      const fromDate = req.query.from ? String(req.query.from) : void 0;
      const toDate = req.query.to ? String(req.query.to) : void 0;
      res.json(
        storeDb.getReportsData({
          period,
          activityFilter,
          fromDate,
          toDate
        })
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u062A\u0642\u0631\u064A\u0631" });
    }
  });
  app.get("/api/reports/custom-presets", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "view_reports")) return;
      res.json({ presets: storeDb.getCustomReportPresets() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u0645\u064A\u0644 \u0642\u0648\u0627\u0644\u0628 \u0627\u0644\u062A\u0642\u0627\u0631\u064A\u0631" });
    }
  });
  app.post("/api/reports/custom-presets", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "view_reports")) return;
      const actor = auth.getActorContext(req);
      const preset = storeDb.saveCustomReportPreset(req.body || {}, (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644");
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062D\u0641\u0638 \u0642\u0627\u0644\u0628 \u062A\u0642\u0631\u064A\u0631 \u0645\u062E\u0635\u0635: ${preset.name}` });
      res.status(201).json({ preset, presets: storeDb.getCustomReportPresets() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u062E\u0635\u0635" });
    }
  });
  app.delete("/api/reports/custom-presets/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "view_reports")) return;
      storeDb.deleteCustomReportPreset(req.params.id);
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u0642\u0627\u0644\u0628 \u062A\u0642\u0631\u064A\u0631 \u0645\u062E\u0635\u0635" });
      res.json({ ok: true, presets: storeDb.getCustomReportPresets() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u062E\u0635\u0635" });
    }
  });
  app.post("/api/reports/custom-query", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "view_reports")) return;
      const result = storeDb.runCustomReportQuery(req.body || {});
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0646\u0641\u064A\u0630 \u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u062E\u0635\u0635" });
    }
  });
  app.get("/api/equity-partners", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "view_reports")) return;
      res.json({
        partners: storeDb.getEquityPartners(),
        drawings: storeDb.getEquityDrawings()
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u0645\u064A\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0631\u0643\u0627\u0621" });
    }
  });
  app.post("/api/equity-partners", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_settings")) return;
      const actor = auth.getActorContext(req);
      const partner = storeDb.createEquityPartner(req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0625\u0636\u0627\u0641\u0629 \u0634\u0631\u064A\u0643 (${partner.name}) \u0628\u0646\u0633\u0628\u0629 \u0631\u0628\u062D ${partner.profitSharePercent}%`,
        category: "settings",
        target: partner.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645\u062A \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0634\u0631\u064A\u0643: ${partner.name}` });
      res.status(201).json({ partner, partners: storeDb.getEquityPartners() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0634\u0631\u064A\u0643" });
    }
  });
  app.patch("/api/equity-partners/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_settings")) return;
      const actor = auth.getActorContext(req);
      const partner = storeDb.updateEquityPartner(req.params.id, req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0648\u062D\u0635\u0629 \u0627\u0644\u0634\u0631\u064A\u0643 (${partner.name}) \u2014 ${partner.profitSharePercent}%`,
        category: "settings",
        target: partner.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0631\u064A\u0643: ${partner.name}` });
      res.json({ partner, partners: storeDb.getEquityPartners() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0631\u064A\u0643" });
    }
  });
  app.delete("/api/equity-partners/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_settings")) return;
      const actor = auth.getActorContext(req);
      storeDb.deleteEquityPartner(req.params.id);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062D\u0630\u0641 \u062D\u0633\u0627\u0628 \u0634\u0631\u064A\u0643 (${req.params.id})`,
        category: "settings",
        target: req.params.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u0627\u0644\u0634\u0631\u064A\u0643" });
      res.json({ ok: true, partners: storeDb.getEquityPartners() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u0634\u0631\u064A\u0643" });
    }
  });
  app.post("/api/equity-partners/:id/drawings", (req, res) => {
    var _a, _b, _c, _d;
    try {
      if (!auth.checkActorPerm(req, res, "manage_expenses")) return;
      const actor = auth.getActorContext(req);
      const drawing = storeDb.recordEquityDrawing({
        partnerId: req.params.id,
        amount: Number((_a = req.body) == null ? void 0 : _a.amount),
        type: (_b = req.body) == null ? void 0 : _b.type,
        treasuryId: ((_c = req.body) == null ? void 0 : _c.treasuryId) || null,
        notes: (_d = req.body) == null ? void 0 : _d.notes,
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644"
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u0633\u062C\u064A\u0644 \u062D\u0631\u0643\u0629 \u0634\u0631\u064A\u0643 (${drawing.partnerName}) \u0628\u0642\u064A\u0645\u0629 ${drawing.amount} \u062C.\u0645`,
        category: "data",
        target: drawing.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u0633\u062C\u064A\u0644 \u0645\u0633\u062D\u0648\u0628\u0627\u062A/\u062A\u0648\u0632\u064A\u0639\u0627\u062A \u0644\u0644\u0634\u0631\u064A\u0643: ${drawing.partnerName}` });
      res.status(201).json({ drawing, drawings: storeDb.getEquityDrawings() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0633\u062C\u064A\u0644 \u062D\u0631\u0643\u0629 \u0627\u0644\u0634\u0631\u064A\u0643" });
    }
  });
}

// src/server/security/rateLimiter.ts
var SlidingWindowRateLimiter = class {
  constructor(windowMs, maxRequests, blockMessageAr = "\u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0644\u0644\u0637\u0644\u0628\u0627\u062A. \u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0648\u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0644\u0627\u062D\u0642\u0627\u064B.") {
    this.buckets = /* @__PURE__ */ new Map();
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.blockMessageAr = blockMessageAr;
    this.cleanupTimer = setInterval(() => this.pruneExpired(), Math.max(windowMs, 6e4));
    this.cleanupTimer.unref();
  }
  check(key, nowMs = Date.now()) {
    var _a;
    const cutoff = nowMs - this.windowMs;
    const entry = this.buckets.get(key) || { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);
    if (entry.timestamps.length >= this.maxRequests) {
      const oldest = (_a = entry.timestamps[0]) != null ? _a : nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1e3));
      this.buckets.set(key, entry);
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    entry.timestamps.push(nowMs);
    this.buckets.set(key, entry);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - entry.timestamps.length),
      retryAfterSec: 0
    };
  }
  middleware() {
    return (req, res, next) => {
      var _a, _b;
      let clientIp = "local";
      try {
        const fwd = (_a = req.headers) == null ? void 0 : _a["x-forwarded-for"];
        const firstFwd = Array.isArray(fwd) ? fwd[0] : typeof fwd === "string" ? fwd.split(",")[0] : "";
        clientIp = firstFwd && firstFwd.trim() || ((_b = req.socket) == null ? void 0 : _b.remoteAddress) || req.ip || "local";
      } catch {
        clientIp = "local";
      }
      const key = `${clientIp}:${req.path}`;
      const result = this.check(key);
      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSec));
        res.status(429).json({
          error: `${this.blockMessageAr} (\u062D\u0627\u0648\u0644 \u0628\u0639\u062F ${result.retryAfterSec} \u062B\u0627\u0646\u064A\u0629)`,
          retryAfterSec: result.retryAfterSec
        });
        return;
      }
      next();
    };
  }
  pruneExpired(nowMs = Date.now()) {
    const cutoff = nowMs - this.windowMs;
    for (const [key, entry] of this.buckets.entries()) {
      const fresh = entry.timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        this.buckets.delete(key);
      } else {
        entry.timestamps = fresh;
      }
    }
  }
};

// src/server/routes/featureRoutes.ts
function registerFeatureRoutes(app, storeDb, wsHub, auth) {
  const overrideRateLimiter = new SlidingWindowRateLimiter(
    6e4,
    15,
    "\u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u0639\u062F\u062F \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0631\u0645\u0632 \u0627\u0644\u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0628\u0647"
  );
  const requireAuthenticated = (req, res) => {
    const actor = auth.resolveActor(req);
    if (actor || auth.hasValidAdminPin(req)) return true;
    res.status(401).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0647\u0630\u0647 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A." });
    return false;
  };
  app.post("/api/invoices/:id/partial-return", (req, res) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    try {
      if (!auth.checkActorPerm(req, res, "invoice_return")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.partialReturnOrExchange({
        invoiceId: req.params.id,
        items: Array.isArray((_a = req.body) == null ? void 0 : _a.items) ? req.body.items : [],
        refundStrategy: ((_b = req.body) == null ? void 0 : _b.refundStrategy) || "cash",
        treasuryId: (_d = (_c = req.body) == null ? void 0 : _c.treasuryId) != null ? _d : null,
        reason: ((_e = req.body) == null ? void 0 : _e.reason) ? String(req.body.reason) : "",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        terminalName: String(((_f = req.body) == null ? void 0 : _f.terminalName) || "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631"),
        exchangeItems: Array.isArray((_g = req.body) == null ? void 0 : _g.exchangeItems) ? req.body.exchangeItems : void 0,
        exchangeDifferenceMethod: (_h = req.body) == null ? void 0 : _h.exchangeDifferenceMethod,
        exchangeDifferenceTreasuryId: (_j = (_i = req.body) == null ? void 0 : _i.exchangeDifferenceTreasuryId) != null ? _j : null
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0645\u0631\u062A\u062C\u0639 \u062C\u0632\u0626\u064A${result.exchangeInvoice ? " \u0648\u0627\u0633\u062A\u0628\u062F\u0627\u0644" : ""} \u0644\u0644\u0641\u0627\u062A\u0648\u0631\u0629 (${result.invoice.invoiceNumber}) \u0628\u0642\u064A\u0645\u0629 ${result.returnRecord.returnTotal} \u062C.\u0645`,
        category: "data",
        target: result.invoice.id
      });
      for (let i = 0; i < result.updatedProducts.length; i++) {
        if (result.movements[i]) {
          wsHub.broadcast({
            type: "stock:updated",
            product: result.updatedProducts[i],
            movement: result.movements[i]
          });
        }
      }
      const dashboard = storeDb.getDashboardSummary();
      wsHub.broadcast({
        type: "invoice:returned",
        invoice: result.invoice,
        dashboard
      });
      if (result.exchangeInvoice) {
        wsHub.broadcast({
          type: "invoice:created",
          invoice: result.exchangeInvoice,
          dashboard
        });
      }
      res.json({ ...result, dashboard });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0646\u0641\u064A\u0630 \u0627\u0644\u0645\u0631\u062A\u062C\u0639 \u0627\u0644\u062C\u0632\u0626\u064A \u0623\u0648 \u0627\u0644\u0627\u0633\u062A\u0628\u062F\u0627\u0644" });
    }
  });
  app.get("/api/batches", (req, res) => {
    try {
      if (!requireAuthenticated(req, res)) return;
      const productId = req.query.productId ? String(req.query.productId) : void 0;
      res.json({ batches: storeDb.getBatches(productId) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u0645\u064A\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0627\u062A" });
    }
  });
  app.post("/api/batches", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "edit_prices_stock")) return;
      const actor = auth.getActorContext(req);
      const batch = storeDb.createBatch(req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0625\u0636\u0627\u0641\u0629 \u062A\u0634\u063A\u064A\u0644\u0629 (${batch.batchCode}) \u0644\u0644\u0635\u0646\u0641 (${batch.productName}) \u0628\u0643\u0645\u064A\u0629 ${batch.qty}`,
        category: "data",
        target: batch.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u0633\u062C\u064A\u0644 \u062A\u0634\u063A\u064A\u0644\u0629 \u062C\u062F\u064A\u062F\u0629: ${batch.batchCode}` });
      res.status(201).json({ batch, batches: storeDb.getBatches() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0629" });
    }
  });
  app.delete("/api/batches/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "edit_prices_stock")) return;
      storeDb.deleteBatch(req.params.id);
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u0633\u062C\u0644 \u062A\u0634\u063A\u064A\u0644\u0629 \u0645\u0646 \u0627\u0644\u0645\u062E\u0632\u0648\u0646" });
      res.json({ ok: true, batches: storeDb.getBatches() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0629" });
    }
  });
  app.get("/api/promotions", (req, res) => {
    try {
      if (!requireAuthenticated(req, res)) return;
      res.json({ promotions: storeDb.getPromotions() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u0639\u0631\u0648\u0636 \u0627\u0644\u062A\u0631\u0648\u064A\u062C\u064A\u0629" });
    }
  });
  app.post("/api/promotions", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "edit_prices_stock")) return;
      const actor = auth.getActorContext(req);
      const promotion = storeDb.createPromotion(req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0625\u0646\u0634\u0627\u0621 \u0639\u0631\u0636 \u062A\u0631\u0648\u064A\u062C\u064A (${promotion.name})`,
        category: "settings",
        target: promotion.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645\u062A \u0625\u0636\u0627\u0641\u0629 \u0639\u0631\u0636 \u062A\u0631\u0648\u064A\u062C\u064A: ${promotion.name}` });
      res.status(201).json({ promotion, promotions: storeDb.getPromotions() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u062A\u0631\u0648\u064A\u062C\u064A" });
    }
  });
  app.patch("/api/promotions/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "edit_prices_stock")) return;
      const promotion = storeDb.updatePromotion(req.params.id, req.body || {});
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u062A\u0631\u0648\u064A\u062C\u064A: ${promotion.name}` });
      res.json({ promotion, promotions: storeDb.getPromotions() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u062A\u0631\u0648\u064A\u062C\u064A" });
    }
  });
  app.delete("/api/promotions/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "edit_prices_stock")) return;
      storeDb.deletePromotion(req.params.id);
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u0639\u0631\u0636 \u062A\u0631\u0648\u064A\u062C\u064A" });
      res.json({ ok: true, promotions: storeDb.getPromotions() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u062A\u0631\u0648\u064A\u062C\u064A" });
    }
  });
  app.get("/api/insights/alerts", (req, res) => {
    try {
      if (!requireAuthenticated(req, res)) return;
      res.json({ alerts: storeDb.getOwnerAlerts() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u0645\u064A\u0644 \u062A\u0646\u0628\u064A\u0647\u0627\u062A \u0627\u0644\u0645\u0627\u0644\u0643" });
    }
  });
  app.get("/api/purchases/reorder-suggestions", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_purchases")) return;
      res.json({ groups: storeDb.getAutoReorderSuggestions() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0633\u0627\u0628 \u0645\u0642\u062A\u0631\u062D\u0627\u062A \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0637\u0644\u0628" });
    }
  });
  app.post("/api/purchases/:id/return", (req, res) => {
    var _a, _b, _c, _d, _e;
    try {
      if (!auth.checkActorPerm(req, res, "manage_purchases")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.createPurchaseReturn({
        purchaseId: req.params.id,
        items: Array.isArray((_a = req.body) == null ? void 0 : _a.items) ? req.body.items : [],
        treasuryId: (_c = (_b = req.body) == null ? void 0 : _b.treasuryId) != null ? _c : null,
        reason: ((_d = req.body) == null ? void 0 : _d.reason) ? String(req.body.reason) : "",
        actorName: (actor == null ? void 0 : actor.name) || "\u0627\u0644\u0645\u0633\u0624\u0648\u0644",
        terminalName: String(((_e = req.body) == null ? void 0 : _e.terminalName) || "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A")
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0645\u0631\u062A\u062C\u0639 \u0645\u0634\u062A\u0631\u064A\u0627\u062A \u0644\u0644\u0645\u0648\u0631\u062F (${result.purchase.purchaseNumber}) \u0628\u0642\u064A\u0645\u0629 ${result.returnRecord.returnTotal} \u062C.\u0645`,
        category: "data",
        target: result.purchase.id
      });
      for (let i = 0; i < result.updatedProducts.length; i++) {
        if (result.movements[i]) {
          wsHub.broadcast({
            type: "stock:updated",
            product: result.updatedProducts[i],
            movement: result.movements[i]
          });
        }
      }
      wsHub.broadcast({
        type: "state:refresh",
        reason: `\u0645\u0631\u062A\u062C\u0639 \u0645\u0634\u062A\u0631\u064A\u0627\u062A \u0644\u0644\u0645\u0648\u0631\u062F: ${result.purchase.purchaseNumber}`
      });
      res.status(201).json({
        ...result,
        suppliers: storeDb.getSuppliers(),
        treasuries: storeDb.getTreasuries(),
        dashboard: storeDb.getDashboardSummary()
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0633\u062C\u064A\u0644 \u0645\u0631\u062A\u062C\u0639 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A" });
    }
  });
  app.get("/api/expenses/recurring", (req, res) => {
    try {
      if (!requireAuthenticated(req, res)) return;
      res.json({ recurringExpenses: storeDb.getRecurringExpenses() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A \u0627\u0644\u062F\u0648\u0631\u064A\u0629" });
    }
  });
  app.post("/api/expenses/recurring", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_expenses")) return;
      const actor = auth.getActorContext(req);
      const recurring = storeDb.createRecurringExpense(req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0625\u0636\u0627\u0641\u0629 \u0645\u0635\u0631\u0648\u0641 \u062F\u0648\u0631\u064A (${recurring.title}) \u0628\u0645\u0628\u0644\u063A ${recurring.amount} \u062C.\u0645`,
        category: "data",
        target: recurring.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062C\u062F\u0648\u0644\u0629 \u0645\u0635\u0631\u0648\u0641 \u062F\u0648\u0631\u064A: ${recurring.title}` });
      res.status(201).json({ recurring, recurringExpenses: storeDb.getRecurringExpenses() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A" });
    }
  });
  app.patch("/api/expenses/recurring/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_expenses")) return;
      const recurring = storeDb.updateRecurringExpense(req.params.id, req.body || {});
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A: ${recurring.title}` });
      res.json({ recurring, recurringExpenses: storeDb.getRecurringExpenses() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A" });
    }
  });
  app.delete("/api/expenses/recurring/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_expenses")) return;
      storeDb.deleteRecurringExpense(req.params.id);
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u0628\u0646\u062F \u0645\u0635\u0631\u0648\u0641 \u062F\u0648\u0631\u064A" });
      res.json({ ok: true, recurringExpenses: storeDb.getRecurringExpenses() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A" });
    }
  });
  app.post("/api/expenses/recurring/:id/execute", (req, res) => {
    var _a, _b;
    try {
      if (!auth.checkActorPerm(req, res, "manage_expenses")) return;
      const actor = auth.getActorContext(req);
      const result = storeDb.executeRecurringExpense(
        req.params.id,
        (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        ((_a = req.body) == null ? void 0 : _a.amount) !== void 0 ? Number(req.body.amount) : void 0,
        ((_b = req.body) == null ? void 0 : _b.treasuryId) !== void 0 ? req.body.treasuryId : void 0
      );
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0635\u0631\u0641 \u0645\u0635\u0631\u0648\u0641 \u062F\u0648\u0631\u064A \u0645\u062C\u062F\u0648\u0644 (${result.expense.title}) \u0628\u0642\u064A\u0645\u0629 ${result.expense.amount} \u062C.\u0645`,
        category: "data",
        target: result.expense.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u0635\u0631\u0641 \u0645\u0635\u0631\u0648\u0641 \u062F\u0648\u0631\u064A: ${result.expense.title}` });
      res.status(201).json({
        ...result,
        recurringExpenses: storeDb.getRecurringExpenses(),
        expenses: storeDb.getExpenses(),
        treasuries: storeDb.getTreasuries(),
        dashboard: storeDb.getDashboardSummary()
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0646\u0641\u064A\u0630 \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A" });
    }
  });
  app.post("/api/auth/verify-override-pin", overrideRateLimiter.middleware(), (req, res) => {
    var _a;
    try {
      if (!requireAuthenticated(req, res)) return;
      const rateKey = req.ip || "pos";
      const result = storeDb.verifyOverridePin(String(((_a = req.body) == null ? void 0 : _a.pin) || ""), rateKey);
      if (!result.authorized) {
        res.status(403).json({ authorized: false, error: result.reason || "\u0631\u0645\u0632 \u0627\u0644\u0627\u0639\u062A\u0645\u0627\u062F \u063A\u064A\u0631 \u0635\u062D\u064A\u062D" });
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(400).json({ authorized: false, error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u0627\u0639\u062A\u0645\u0627\u062F" });
    }
  });
}

// src/server/routes/partnersAndTreasuryRoutes.ts
function registerPartnersAndTreasuryRoutes(app, storeDb, wsHub, auth) {
  app.post("/api/customers", (req, res) => {
    try {
      if (!auth.checkAnyActorPerm(req, res, ["manage_partners", "pos_sell"])) return;
      const customer = storeDb.addCustomer(req.body);
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645\u062A \u0625\u0636\u0627\u0641\u0629 \u0639\u0645\u064A\u0644 \u062C\u062F\u064A\u062F" });
      res.status(201).json({ customer });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0639\u0645\u064A\u0644" });
    }
  });
  app.patch("/api/customers/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_partners")) return;
      const customer = storeDb.updateCustomer(req.params.id, req.body || {});
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0639\u0645\u064A\u0644" });
      res.json({ customer });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0639\u0645\u064A\u0644" });
    }
  });
  app.delete("/api/customers/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_partners")) return;
      storeDb.deleteCustomer(req.params.id);
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u062D\u0633\u0627\u0628 \u0639\u0645\u064A\u0644" });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u0639\u0645\u064A\u0644" });
    }
  });
  app.get("/api/customers/:id/statement", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_partners")) return;
      res.json(storeDb.getCustomerStatement(req.params.id));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0627\u0633\u062A\u062E\u0631\u0627\u062C \u0643\u0634\u0641 \u0627\u0644\u062D\u0633\u0627\u0628" });
    }
  });
  app.post("/api/customers/:id/collect", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_partners")) return;
      const actor = auth.getActorContext(req);
      const customer = storeDb.collectCustomerPayment({
        customerId: req.params.id,
        amount: Number(req.body.amount),
        method: req.body.method,
        referenceCode: req.body.referenceCode,
        treasuryId: req.body.treasuryId
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u062D\u0635\u064A\u0644 \u062F\u0641\u0639\u0629 \u0639\u0645\u064A\u0644 (${customer.name}) \u0628\u0642\u064A\u0645\u0629 ${Number(req.body.amount)} \u062C.\u0645`,
        category: "data",
        target: customer.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u062D\u0635\u064A\u0644 \u062F\u0641\u0639\u0629 \u0645\u0646 \u0627\u0644\u0639\u0645\u064A\u0644" });
      res.json({ customer });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062A\u062D\u0635\u064A\u0644" });
    }
  });
  app.post("/api/suppliers", (req, res) => {
    try {
      if (!auth.checkAnyActorPerm(req, res, ["manage_partners", "manage_purchases"])) return;
      const supplier = storeDb.addSupplier(req.body);
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645\u062A \u0625\u0636\u0627\u0641\u0629 \u0645\u0648\u0631\u062F \u062C\u062F\u064A\u062F" });
      res.status(201).json({ supplier });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0645\u0648\u0631\u062F" });
    }
  });
  app.patch("/api/suppliers/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_partners")) return;
      const supplier = storeDb.updateSupplier(req.params.id, req.body || {});
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0648\u0631\u062F" });
      res.json({ supplier });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0648\u0631\u062F" });
    }
  });
  app.delete("/api/suppliers/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_partners")) return;
      storeDb.deleteSupplier(req.params.id);
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u062D\u0633\u0627\u0628 \u0645\u0648\u0631\u062F" });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u0645\u0648\u0631\u062F" });
    }
  });
  app.get("/api/suppliers/:id/statement", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_partners")) return;
      res.json(storeDb.getSupplierStatement(req.params.id));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0627\u0633\u062A\u062E\u0631\u0627\u062C \u0643\u0634\u0641 \u062D\u0633\u0627\u0628 \u0627\u0644\u0645\u0648\u0631\u062F" });
    }
  });
  app.post("/api/suppliers/:id/pay", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_partners")) return;
      const actor = auth.getActorContext(req);
      const supplier = storeDb.paySupplierDebt(
        req.params.id,
        Number(req.body.amount),
        req.body.method || "cash",
        String(req.body.referenceCode || ""),
        req.body.treasuryId
      );
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0633\u062F\u0627\u062F \u062F\u0641\u0639\u0629 \u0644\u0644\u0645\u0648\u0631\u062F (${supplier.name}) \u0628\u0642\u064A\u0645\u0629 ${Number(req.body.amount)} \u062C.\u0645`,
        category: "data",
        target: supplier.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u0633\u062F\u0627\u062F \u062F\u0641\u0639\u0629 \u0644\u0644\u0645\u0648\u0631\u062F" });
      res.json({ supplier });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0627\u0644\u0633\u062F\u0627\u062F" });
    }
  });
  app.get("/api/treasuries", (req, res) => {
    const actor = auth.resolveActor(req);
    if (!actor && !auth.hasValidAdminPin(req)) {
      res.status(401).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0639\u0631\u0636 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062E\u0632\u0627\u0626\u0646." });
      return;
    }
    res.json({ treasuries: storeDb.getTreasuries() });
  });
  app.post("/api/treasuries", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_payments")) return;
      const actor = auth.getActorContext(req);
      const treasury = storeDb.createTreasury(req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0625\u0636\u0627\u0641\u0629 \u062E\u0632\u064A\u0646\u0629 \u062C\u062F\u064A\u062F\u0629 (${treasury.name}) \u0628\u0631\u0635\u064A\u062F ${treasury.currentBalance} \u062C.\u0645`,
        category: "settings",
        target: treasury.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645\u062A \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u062E\u0632\u064A\u0646\u0629: ${treasury.name}` });
      res.status(201).json({ treasury, treasuries: storeDb.getTreasuries() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u062E\u0632\u064A\u0646\u0629" });
    }
  });
  app.patch("/api/treasuries/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_payments")) return;
      const actor = auth.getActorContext(req);
      const treasury = storeDb.updateTreasury(req.params.id, req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u062D\u062F\u064A\u062B \u062E\u0632\u064A\u0646\u0629 (${treasury.name}) \u2014 \u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u062D\u0627\u0644\u064A: ${treasury.currentBalance} \u062C.\u0645`,
        category: "settings",
        target: treasury.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062E\u0632\u064A\u0646\u0629: ${treasury.name}` });
      res.json({ treasury, treasuries: storeDb.getTreasuries() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u062E\u0632\u064A\u0646\u0629" });
    }
  });
  app.delete("/api/treasuries/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_payments")) return;
      const actor = auth.getActorContext(req);
      storeDb.deleteTreasury(req.params.id);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062D\u0630\u0641 \u062E\u0632\u064A\u0646\u0629 (${req.params.id})`,
        category: "settings",
        target: req.params.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0645\u0646 \u0627\u0644\u0646\u0638\u0627\u0645" });
      res.json({ ok: true, treasuries: storeDb.getTreasuries() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u062E\u0632\u064A\u0646\u0629" });
    }
  });
  app.post("/api/treasuries/transfer", (req, res) => {
    var _a, _b, _c, _d, _e;
    try {
      if (!auth.checkActorPerm(req, res, "manage_payments")) return;
      const actor = auth.getActorContext(req);
      const amount = Number((_a = req.body) == null ? void 0 : _a.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: "\u0645\u0628\u0644\u063A \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
        return;
      }
      const result = storeDb.transferBetweenTreasuries({
        fromTreasuryId: String(((_b = req.body) == null ? void 0 : _b.fromTreasuryId) || ""),
        toTreasuryId: String(((_c = req.body) == null ? void 0 : _c.toTreasuryId) || ""),
        amount,
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        notes: ((_d = req.body) == null ? void 0 : _d.notes) ? String(req.body.notes) : "",
        referenceCode: ((_e = req.body) == null ? void 0 : _e.referenceCode) ? String(req.body.referenceCode) : ""
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u062D\u0648\u064A\u0644 ${amount} \u062C.\u0645 \u0645\u0646 (${result.fromTreasury.name}) \u0625\u0644\u0649 (${result.toTreasury.name})`,
        category: "settings",
        target: `${result.fromTreasury.id}->${result.toTreasury.id}`
      });
      wsHub.broadcast({
        type: "state:refresh",
        reason: `\u062A\u0645 \u062A\u062D\u0648\u064A\u0644 ${amount} \u062C.\u0645 \u0645\u0646 ${result.fromTreasury.name} \u0625\u0644\u0649 ${result.toTreasury.name}`
      });
      res.status(201).json({
        ok: true,
        fromTreasury: result.fromTreasury,
        toTreasury: result.toTreasury,
        treasuries: storeDb.getTreasuries()
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0646\u0641\u064A\u0630 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u0628\u064A\u0646 \u0627\u0644\u062E\u0632\u0627\u0626\u0646" });
    }
  });
  app.get("/api/templates", (req, res) => {
    const actor = auth.resolveActor(req);
    if (!actor && !auth.hasValidAdminPin(req)) {
      res.status(401).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0639\u0631\u0636 \u0642\u0648\u0627\u0644\u0628 \u0627\u0644\u0637\u0628\u0627\u0639\u0629." });
      return;
    }
    res.json({ templates: storeDb.getTemplates() });
  });
  app.put("/api/templates/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_settings")) return;
      const actor = auth.getActorContext(req);
      const template = storeDb.saveTemplate(req.params.id, req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u062D\u062F\u064A\u062B \u0642\u0627\u0644\u0628 \u0627\u0644\u0637\u0628\u0627\u0639\u0629 \u0648\u0627\u0644\u062A\u0635\u062F\u064A\u0631 (${template.nameAr}) \u0648\u062A\u062D\u062F\u064A\u062B \u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u0639\u0627\u064A\u0646\u0629 PNG`,
        category: "settings",
        target: template.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0646\u0645\u0648\u0630\u062C \u0627\u0644\u0637\u0628\u0627\u0639\u0629: ${template.nameAr}` });
      res.json({ template, templates: storeDb.getTemplates() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062D\u0641\u0638 \u0646\u0645\u0648\u0630\u062C \u0627\u0644\u0637\u0628\u0627\u0639\u0629" });
    }
  });
  app.post("/api/payments/config", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_payments")) return;
      const paymentConfig = storeDb.updatePaymentConfig(req.body || {});
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u062F\u0641\u0639 \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A" });
      res.json({ paymentConfig });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062D\u0641\u0638 \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u062F\u0641\u0639" });
    }
  });
  app.post("/api/payments/verify-gateway", (req, res) => {
    var _a, _b, _c;
    if (!auth.checkActorPerm(req, res, "pos_sell")) return;
    const provider = String(((_a = req.body) == null ? void 0 : _a.provider) || "instapay");
    const amount = Number(((_b = req.body) == null ? void 0 : _b.amount) || 0);
    const reference = String(((_c = req.body) == null ? void 0 : _c.reference) || "").trim();
    const prefixMap = {
      instapay: "IPA",
      vodafone_cash: "VFC",
      card: "PMB"
    };
    const generatedRef = reference || `${prefixMap[provider] || "PAY"}-${Math.floor(1e6 + Math.random() * 8999999)}`;
    res.json({
      verified: true,
      provider,
      amount,
      referenceCode: generatedRef,
      verifiedAt: (/* @__PURE__ */ new Date()).toISOString(),
      message: "\u062A\u0645 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0628\u0646\u062C\u0627\u062D \u0648\u062A\u0623\u0643\u064A\u062F \u0627\u0644\u0642\u064A\u062F \u0627\u0644\u0644\u062D\u0638\u064A."
    });
  });
}

// src/server/routes/quotationsRoutes.ts
function registerQuotationsRoutes(app, storeDb, wsHub, auth) {
  app.get("/api/quotations", (req, res) => {
    try {
      const actor = auth.resolveActor(req);
      if (!actor && !auth.hasValidAdminPin(req)) {
        res.status(401).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0639\u0631\u0636 \u0639\u0631\u0648\u0636 \u0627\u0644\u0623\u0633\u0639\u0627\u0631." });
        return;
      }
      if (actor && !storeDb.hasPermission(actor.id, "pos_sell") && !storeDb.hasPermission(actor.id, "view_reports")) {
        res.status(403).json({ error: "\u0644\u064A\u0633\u062A \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0639\u0631\u0636 \u0639\u0631\u0648\u0636 \u0627\u0644\u0623\u0633\u0639\u0627\u0631." });
        return;
      }
      res.json({ quotations: storeDb.listQuotations(120) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u0645\u064A\u0644 \u0639\u0631\u0648\u0636 \u0627\u0644\u0623\u0633\u0639\u0627\u0631" });
    }
  });
  app.post("/api/quotations", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "pos_sell")) return;
      const actor = auth.getActorContext(req);
      const quotation = storeDb.createQuotation({
        ...req.body,
        createdBy: (actor == null ? void 0 : actor.name) || "\u0627\u0644\u0643\u0627\u0634\u064A\u0631"
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0625\u0635\u062F\u0627\u0631 \u0639\u0631\u0636 \u0633\u0639\u0631 (${quotation.quotationNumber}) \u0644\u0644\u0639\u0645\u064A\u0644 ${quotation.customerName} \u0628\u0642\u064A\u0645\u0629 ${quotation.grandTotal} \u062C.\u0645`,
        category: "data",
        target: quotation.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u0625\u0635\u062F\u0627\u0631 \u0639\u0631\u0636 \u0633\u0639\u0631 \u062C\u062F\u064A\u062F ${quotation.quotationNumber}` });
      res.status(201).json({ quotation, quotations: storeDb.listQuotations(120) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631" });
    }
  });
  app.patch("/api/quotations/:id", (req, res) => {
    var _a;
    try {
      if (!auth.checkActorPerm(req, res, "pos_sell")) return;
      const actor = auth.getActorContext(req);
      const nextStatus = ((_a = req.body) == null ? void 0 : _a.status) === "cancelled" ? "cancelled" : "active";
      const quotation = storeDb.updateQuotationStatus(req.params.id, nextStatus);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u062D\u062F\u064A\u062B \u062D\u0627\u0644\u0629 \u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631 (${quotation.quotationNumber}) \u0625\u0644\u0649 ${nextStatus === "cancelled" ? "\u0645\u0644\u063A\u064A" : "\u0633\u0627\u0631\u064A"}`,
        category: "data",
        target: quotation.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u062D\u0627\u0644\u0629 \u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631 ${quotation.quotationNumber}` });
      res.json({ quotation, quotations: storeDb.listQuotations(120) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631" });
    }
  });
  app.delete("/api/quotations/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "pos_sell")) return;
      const actor = auth.getActorContext(req);
      storeDb.deleteQuotation(req.params.id);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062D\u0630\u0641 \u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631 (${req.params.id})`,
        category: "data",
        target: req.params.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u0639\u0631\u0636 \u0633\u0639\u0631" });
      res.json({ ok: true, quotations: storeDb.listQuotations(120) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0639\u0631\u0636 \u0627\u0644\u0633\u0639\u0631" });
    }
  });
}

// src/server/services/scheduledReportsService.ts
var import_nodemailer = __toESM(require("nodemailer"), 1);
function pad2(n) {
  return String(n).padStart(2, "0");
}
function formatLocalDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
function getIsoWeekKey(date) {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((target.getTime() - yearStart.getTime()) / 864e5 + 1) / 7);
  return `${target.getUTCFullYear()}-W${pad2(weekNo)}`;
}
function computeSchedulePeriodWindow(frequency, now) {
  const toDate = formatLocalDateKey(now);
  if (frequency === "daily") {
    return {
      fromDate: toDate,
      toDate,
      periodKey: toDate
    };
  }
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  return {
    fromDate: formatLocalDateKey(start),
    toDate,
    periodKey: getIsoWeekKey(now)
  };
}
function isScheduleDue(schedule, now) {
  if (!schedule.active) return false;
  const nowHHmm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  if (nowHHmm < schedule.sendTime) return false;
  if (schedule.frequency === "weekly" && now.getDay() !== schedule.dayOfWeek) {
    return false;
  }
  const { periodKey } = computeSchedulePeriodWindow(schedule.frequency, now);
  return schedule.lastRunPeriodKey !== periodKey;
}
function isEmailTransportConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_HOST.trim());
}
function escapeHtml(raw) {
  return raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function fmtMoney(n) {
  return `${Number(n || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} \u062C.\u0645`;
}
function formatDigestEmailHtml(storeName, digest) {
  const s = digest.summary;
  const alertsHtml = s.alerts.length > 0 ? s.alerts.map(
    (a) => `<li style="margin-bottom:8px;padding:8px 12px;border:1px solid #e2e8f0;border-radius:8px;background:${a.severity === "danger" ? "#fff1f2" : a.severity === "warning" ? "#fffbeb" : "#f8fafc"}">
                <strong style="color:#0f172a;">${escapeHtml(a.title)}</strong>
                <div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(a.message)}</div>
              </li>`
  ).join("") : '<li style="color:#059669;font-size:13px;">\u0644\u0627 \u062A\u0648\u062C\u062F \u062A\u062D\u0630\u064A\u0631\u0627\u062A \u0645\u0627\u0644\u064A\u0629 \u0623\u0648 \u062A\u0634\u063A\u064A\u0644\u064A\u0629 \u062D\u0631\u062C\u0629 \u062D\u0627\u0644\u064A\u0627\u064B.</li>';
  const profitRows = s.profitsIncluded ? `
      <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;">\u0645\u062C\u0645\u0644 \u0627\u0644\u0631\u0628\u062D (${s.grossMarginPercent}%)</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;font-weight:bold;">${fmtMoney(s.grossProfit)}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;">\u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A\u0629</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#be123c;">${fmtMoney(s.operatingExpenses)}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;">\u0639\u0645\u0648\u0644\u0627\u062A \u0627\u0644\u062A\u062D\u0635\u064A\u0644 \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">${fmtMoney(s.cardFees)}</td></tr>
      <tr style="background:#ecfdf5;"><td style="padding:10px 8px;font-weight:bold;">\u0635\u0627\u0641\u064A \u0627\u0644\u0631\u0628\u062D \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A (${s.netMarginPercent}%)</td><td style="padding:10px 8px;font-weight:bold;color:#047857;">${fmtMoney(s.netOperatingProfit)}</td></tr>
    ` : "";
  return `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:640px;margin:0 auto;color:#0f172a;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;">
      <div style="border-bottom:2px solid #059669;padding-bottom:12px;margin-bottom:16px;">
        <div style="font-size:18px;font-weight:bold;">${escapeHtml(storeName)}</div>
        <div style="font-size:14px;color:#047857;margin-top:4px;">${escapeHtml(digest.title)}</div>
        <div style="font-size:12px;color:#64748b;margin-top:4px;">\u0627\u0644\u0641\u062A\u0631\u0629: ${digest.fromDate} \u0625\u0644\u0649 ${digest.toDate}</div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
        <tbody>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;">\u0635\u0627\u0641\u064A \u0627\u0644\u0645\u0628\u064A\u0639\u0627\u062A</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;font-weight:bold;">${fmtMoney(s.revenue)}</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;">\u0639\u062F\u062F \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631 / \u0627\u0644\u0645\u0631\u062A\u062C\u0639\u0627\u062A</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">${s.invoiceCount} \u0641\u0627\u062A\u0648\u0631\u0629 \xB7 ${s.returnedCount} \u0645\u0631\u062A\u062C\u0639 (\u0645\u062A\u0648\u0633\u0637 ${fmtMoney(s.avgInvoiceValue)})</td></tr>
          ${profitRows}
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;">\u0627\u0644\u0633\u064A\u0648\u0644\u0629 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0628\u0627\u0644\u062E\u0632\u0627\u0626\u0646</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;font-weight:bold;">${fmtMoney(s.treasuriesTotal)}</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;">\u0630\u0645\u0645 \u0627\u0644\u0639\u0645\u0644\u0627\u0621 / \u0645\u0633\u062A\u062D\u0642\u0627\u062A \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">\u0644\u0646\u0627 ${fmtMoney(s.customerReceivables)} \xB7 \u0639\u0644\u064A\u0646\u0627 ${fmtMoney(s.supplierPayables)}</td></tr>
          <tr><td style="padding:8px;">\u062D\u0627\u0644\u0629 \u0646\u0648\u0627\u0642\u0635 \u0627\u0644\u0645\u062E\u0632\u0648\u0646</td><td style="padding:8px;">${s.outOfStockCount} \u0646\u0627\u0641\u062F \xB7 ${s.lowStockCount} \u0645\u0646\u062E\u0641\u0636</td></tr>
        </tbody>
      </table>

      <div>
        <div style="font-size:14px;font-weight:bold;margin-bottom:8px;">\u0627\u0644\u062A\u062D\u0630\u064A\u0631\u0627\u062A \u0627\u0644\u0645\u0627\u0644\u064A\u0629 \u0648\u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A\u0629 (${s.alerts.length})</div>
        <ul style="list-style:none;padding:0;margin:0;">${alertsHtml}</ul>
      </div>
    </div>
  `;
}
function formatDigestEmailText(storeName, digest) {
  const s = digest.summary;
  const lines = [
    `${storeName} - ${digest.title}`,
    `\u0627\u0644\u0641\u062A\u0631\u0629: ${digest.fromDate} \u0625\u0644\u0649 ${digest.toDate}`,
    `\u0635\u0627\u0641\u064A \u0627\u0644\u0645\u0628\u064A\u0639\u0627\u062A: ${fmtMoney(s.revenue)} (${s.invoiceCount} \u0641\u0627\u062A\u0648\u0631\u0629\u060C ${s.returnedCount} \u0645\u0631\u062A\u062C\u0639)`
  ];
  if (s.profitsIncluded) {
    lines.push(
      `\u0645\u062C\u0645\u0644 \u0627\u0644\u0631\u0628\u062D: ${fmtMoney(s.grossProfit)} (${s.grossMarginPercent}%)`,
      `\u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A\u0629: ${fmtMoney(s.operatingExpenses)}`,
      `\u0635\u0627\u0641\u064A \u0627\u0644\u0631\u0628\u062D \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A: ${fmtMoney(s.netOperatingProfit)} (${s.netMarginPercent}%)`
    );
  }
  lines.push(
    `\u0627\u0644\u0633\u064A\u0648\u0644\u0629 \u0628\u0627\u0644\u062E\u0632\u0627\u0626\u0646: ${fmtMoney(s.treasuriesTotal)}`,
    `\u0630\u0645\u0645 \u0627\u0644\u0639\u0645\u0644\u0627\u0621: ${fmtMoney(s.customerReceivables)} | \u0645\u0633\u062A\u062D\u0642\u0627\u062A \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646: ${fmtMoney(s.supplierPayables)}`,
    `\u0646\u0648\u0627\u0642\u0635 \u0627\u0644\u0645\u062E\u0632\u0648\u0646: ${s.outOfStockCount} \u0646\u0627\u0641\u062F / ${s.lowStockCount} \u0645\u0646\u062E\u0641\u0636`,
    `\u0627\u0644\u062A\u062D\u0630\u064A\u0631\u0627\u062A (${s.alerts.length}):`,
    ...s.alerts.length > 0 ? s.alerts.map((a) => `- ${a.title}: ${a.message}`) : ["- \u0644\u0627 \u062A\u0648\u062C\u062F \u062A\u062D\u0630\u064A\u0631\u0627\u062A \u0645\u0627\u0644\u064A\u0629 \u0623\u0648 \u062A\u0634\u063A\u064A\u0644\u064A\u0629 \u062D\u0627\u0644\u064A\u0627\u064B."]
  );
  return lines.join("\n");
}
var ScheduledReportsService = class {
  constructor(storeDb, wsHub) {
    this.runningTick = false;
    this.storeDb = storeDb;
    this.wsHub = wsHub;
  }
  buildDigestSummary(schedule, fromDate, toDate) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    const reports = this.storeDb.getReportsData({
      period: "daily",
      activityFilter: schedule.activityFilter,
      fromDate,
      toDate
    });
    const pl = reports.profitLoss;
    const exec = reports.executiveSummary;
    const customers = this.storeDb.getCustomers();
    const suppliers = this.storeDb.getSuppliers();
    const treasuries = this.storeDb.getTreasuries();
    const alerts = schedule.includeAlerts ? this.storeDb.getOwnerAlerts() : [];
    const treasuriesTotal = Number(
      treasuries.reduce((s, t) => s + Number(t.currentBalance || 0), 0).toFixed(2)
    );
    const customerReceivables = Number(
      customers.reduce((s, c) => s + Number(c.balanceDue || 0), 0).toFixed(2)
    );
    const supplierPayables = Number(
      suppliers.reduce((s, sup) => s + Number(sup.balanceDue || 0), 0).toFixed(2)
    );
    const profitsIncluded = Boolean(schedule.includeProfits);
    return {
      profitsIncluded,
      revenue: reports.totals.revenue,
      grossProfit: profitsIncluded ? (_a = pl == null ? void 0 : pl.grossProfit) != null ? _a : reports.totals.profit : 0,
      grossMarginPercent: profitsIncluded ? (_b = pl == null ? void 0 : pl.grossMarginPercent) != null ? _b : reports.totals.marginPercent : 0,
      operatingExpenses: profitsIncluded ? (_c = pl == null ? void 0 : pl.operatingExpensesTotal) != null ? _c : 0 : 0,
      cardFees: profitsIncluded ? (_d = pl == null ? void 0 : pl.cardFeesTotal) != null ? _d : 0 : 0,
      netOperatingProfit: profitsIncluded ? (_e = pl == null ? void 0 : pl.netOperatingProfit) != null ? _e : 0 : 0,
      netMarginPercent: profitsIncluded ? (_f = pl == null ? void 0 : pl.netOperatingMarginPercent) != null ? _f : 0 : 0,
      invoiceCount: reports.totals.invoiceCount,
      returnedCount: reports.totals.returnedCount,
      avgInvoiceValue: (_g = exec == null ? void 0 : exec.avgInvoiceValue) != null ? _g : 0,
      revenueDeltaPercent: (_i = (_h = reports.periodComparison) == null ? void 0 : _h.revenueDeltaPercent) != null ? _i : null,
      treasuriesTotal,
      customerReceivables,
      supplierPayables,
      lowStockCount: reports.inventoryReport.counts.low,
      outOfStockCount: reports.inventoryReport.counts.out,
      alerts
    };
  }
  async trySendEmail(storeName, digest) {
    const wantsEmail = digest.channel === "email" || digest.channel === "both";
    if (!wantsEmail) {
      return { status: "not_requested", error: "" };
    }
    if (digest.recipientEmails.length === 0) {
      return { status: "failed", error: "\u0644\u0627 \u062A\u0648\u062C\u062F \u0639\u0646\u0627\u0648\u064A\u0646 \u0628\u0631\u064A\u062F \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0645\u0633\u062C\u0644\u0629" };
    }
    if (!isEmailTransportConfigured()) {
      return {
        status: "skipped_not_configured",
        error: "\u062E\u0627\u062F\u0645 \u0627\u0644\u0628\u0631\u064A\u062F SMTP \u063A\u064A\u0631 \u0645\u0636\u0628\u0648\u0637 \u0641\u064A \u0645\u062A\u063A\u064A\u0631\u0627\u062A \u0627\u0644\u0628\u064A\u0626\u0629 (.env)"
      };
    }
    try {
      const port = Number(process.env.SMTP_PORT || 587);
      const secure = String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465;
      const transporter = import_nodemailer.default.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure,
        auth: process.env.SMTP_USER && process.env.SMTP_PASS ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        } : void 0
      });
      const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER || "no-reply@tajirpro.local";
      await transporter.sendMail({
        from: fromAddress,
        to: digest.recipientEmails.join(", "),
        subject: `${storeName} \u2014 ${digest.title} (${digest.fromDate})`,
        text: formatDigestEmailText(storeName, digest),
        html: formatDigestEmailHtml(storeName, digest)
      });
      return { status: "sent", error: "" };
    } catch (err) {
      return {
        status: "failed",
        error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A"
      };
    }
  }
  async dispatchSchedule(scheduleId, options = {}) {
    const schedule = this.storeDb.getScheduledReportById(scheduleId);
    if (!schedule) {
      throw new Error("\u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
    }
    const now = options.now || /* @__PURE__ */ new Date();
    const isManualRun = Boolean(options.manual);
    const { fromDate, toDate, periodKey } = computeSchedulePeriodWindow(schedule.frequency, now);
    const summary = this.buildDigestSummary(schedule, fromDate, toDate);
    const settings = this.storeDb.getSettings();
    const freqLabel = schedule.frequency === "weekly" ? "\u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0623\u0633\u0628\u0648\u0639\u064A" : "\u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u064A\u0648\u0645\u064A";
    const title = `${freqLabel}: ${schedule.name}`;
    const inAppDelivered = schedule.channel === "in_app" || schedule.channel === "both" || !isEmailTransportConfigured();
    let emailStatus = "not_requested";
    let emailError = "";
    const tempDigest = {
      id: "pending",
      scheduleId: schedule.id,
      scheduleName: schedule.name,
      frequency: schedule.frequency,
      periodKey: isManualRun ? `manual-${now.toISOString()}` : periodKey,
      fromDate,
      toDate,
      title,
      summary,
      channel: schedule.channel,
      inAppDelivered,
      emailStatus: "not_requested",
      emailError: "",
      recipientEmails: schedule.recipientEmails,
      readByUserIds: [],
      isManualRun,
      createdAt: now.toISOString()
    };
    const emailRes = await this.trySendEmail(settings.storeName, tempDigest);
    emailStatus = emailRes.status;
    emailError = emailRes.error;
    const saved = this.storeDb.createReportDigest({
      scheduleId: schedule.id,
      scheduleName: schedule.name,
      frequency: schedule.frequency,
      periodKey: tempDigest.periodKey,
      fromDate,
      toDate,
      title,
      summary,
      channel: schedule.channel,
      inAppDelivered,
      emailStatus,
      emailError,
      recipientEmails: schedule.recipientEmails,
      isManualRun,
      createdAt: tempDigest.createdAt
    });
    this.storeDb.markScheduledReportExecuted(
      schedule.id,
      tempDigest.createdAt,
      isManualRun ? void 0 : periodKey
    );
    if (inAppDelivered && this.wsHub) {
      this.wsHub.broadcast({ type: "digest:created", digest: saved });
    }
    return saved;
  }
  async tick(now = /* @__PURE__ */ new Date()) {
    if (this.runningTick) return [];
    this.runningTick = true;
    const dispatched = [];
    try {
      const schedules = this.storeDb.listScheduledReports();
      for (const sched of schedules) {
        if (!isScheduleDue(sched, now)) continue;
        try {
          const digest = await this.dispatchSchedule(sched.id, { manual: false, now });
          dispatched.push(digest);
        } catch (err) {
          console.error("[ScheduledReportsService] Dispatch error for", sched.id, err);
        }
      }
      return dispatched;
    } finally {
      this.runningTick = false;
    }
  }
};

// src/server/routes/scheduledReportsRoutes.ts
function registerScheduledReportsRoutes(app, storeDb, scheduler, wsHub, auth) {
  app.get("/api/scheduled-reports", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "view_reports")) return;
      res.json({
        schedules: storeDb.listScheduledReports(),
        digests: storeDb.listReportDigests(50),
        emailTransportConfigured: isEmailTransportConfigured()
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u062A\u0642\u0627\u0631\u064A\u0631 \u0627\u0644\u0645\u062C\u062F\u0648\u0644\u0629"
      });
    }
  });
  app.post("/api/scheduled-reports", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_settings")) return;
      const actor = auth.getActorContext(req);
      const schedule = storeDb.createScheduledReport(req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0625\u0646\u0634\u0627\u0621 \u062C\u062F\u0648\u0644\u0629 \u062A\u0642\u0631\u064A\u0631 \u062A\u0644\u0642\u0627\u0626\u064A (${schedule.name})`,
        category: "settings",
        target: schedule.id
      });
      wsHub.broadcast({
        type: "state:refresh",
        reason: `\u062A\u0645\u062A \u0625\u0636\u0627\u0641\u0629 \u062C\u062F\u0648\u0644\u0629 \u062A\u0642\u0631\u064A\u0631: ${schedule.name}`
      });
      res.status(201).json({
        schedule,
        schedules: storeDb.listScheduledReports()
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0625\u0646\u0634\u0627\u0621 \u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631"
      });
    }
  });
  app.patch("/api/scheduled-reports/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_settings")) return;
      const actor = auth.getActorContext(req);
      const schedule = storeDb.updateScheduledReport(req.params.id, req.body || {});
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u062D\u062F\u064A\u062B \u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631 (${schedule.name})`,
        category: "settings",
        target: schedule.id
      });
      wsHub.broadcast({
        type: "state:refresh",
        reason: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631: ${schedule.name}`
      });
      res.json({
        schedule,
        schedules: storeDb.listScheduledReports()
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631"
      });
    }
  });
  app.delete("/api/scheduled-reports/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_settings")) return;
      const actor = auth.getActorContext(req);
      storeDb.deleteScheduledReport(req.params.id);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062D\u0630\u0641 \u062C\u062F\u0648\u0644\u0629 \u062A\u0642\u0631\u064A\u0631 (${req.params.id})`,
        category: "settings",
        target: req.params.id
      });
      wsHub.broadcast({
        type: "state:refresh",
        reason: "\u062A\u0645 \u062D\u0630\u0641 \u062C\u062F\u0648\u0644\u0629 \u062A\u0642\u0631\u064A\u0631"
      });
      res.json({
        ok: true,
        schedules: storeDb.listScheduledReports()
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631"
      });
    }
  });
  app.post("/api/scheduled-reports/:id/run-now", async (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "view_reports")) return;
      const actor = auth.getActorContext(req);
      const digest = await scheduler.dispatchSchedule(req.params.id, { manual: true });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u0634\u063A\u064A\u0644 \u0648\u0625\u0631\u0633\u0627\u0644 \u0641\u0648\u0631\u064A \u0644\u0644\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u062C\u062F\u0648\u0644 (${digest.scheduleName})`,
        category: "data",
        target: digest.id
      });
      res.status(201).json({
        digest,
        schedules: storeDb.listScheduledReports(),
        digests: storeDb.listReportDigests(50),
        emailTransportConfigured: isEmailTransportConfigured()
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u062C\u062F\u0648\u0644"
      });
    }
  });
  app.post("/api/scheduled-reports/digests/:id/read", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "view_reports")) return;
      const actor = auth.getActorContext(req);
      const userId = (actor == null ? void 0 : actor.id) || "usr-owner";
      const digest = storeDb.markReportDigestRead(req.params.id, userId);
      res.json({ digest, digests: storeDb.listReportDigests(50) });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u062D\u0627\u0644\u0629 \u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631"
      });
    }
  });
  app.post("/api/scheduled-reports/digests/read-all", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "view_reports")) return;
      const actor = auth.getActorContext(req);
      const userId = (actor == null ? void 0 : actor.id) || "usr-owner";
      storeDb.markAllReportDigestsRead(userId);
      res.json({ ok: true, digests: storeDb.listReportDigests(50) });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u062D\u0627\u0644\u0629 \u0627\u0644\u0642\u0631\u0627\u0621\u0629"
      });
    }
  });
  app.get("/api/cron/scheduled-reports", async (req, res) => {
    var _a;
    try {
      const cronSecret = (_a = process.env.CRON_SECRET) == null ? void 0 : _a.trim();
      if (cronSecret) {
        const authHeader = req.header("authorization") || "";
        if (authHeader !== `Bearer ${cronSecret}`) {
          res.status(401).json({ error: "Unauthorized cron trigger" });
          return;
        }
      }
      const dispatched = await scheduler.tick();
      res.json({
        ok: true,
        dispatchedCount: dispatched.length,
        serverTime: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u062C\u062F\u0648\u0644\u0629"
      });
    }
  });
}

// src/server/routes/securityAndDataRoutes.ts
var import_node_fs4 = __toESM(require("fs"), 1);
var import_node_path4 = __toESM(require("path"), 1);

// src/server/db/mysqlSchema.ts
var import_promise = __toESM(require("mysql2/promise"), 1);
var MYSQL_PRODUCTION_SCHEMA_SQL = `-- TajirPro POS & Store Management \u2014 Production MySQL 8.0+ Schema
-- Supports local or external MySQL deployment with immutable historical invoice profit snapshots

CREATE DATABASE IF NOT EXISTS tajirpro_pos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE tajirpro_pos;

CREATE TABLE IF NOT EXISTS store_settings (
  id TINYINT PRIMARY KEY DEFAULT 1,
  store_name VARCHAR(160) NOT NULL,
  activity_id VARCHAR(40) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  address VARCHAR(255) NOT NULL,
  tax_number VARCHAR(64) NOT NULL DEFAULT '',
  receipt_footer VARCHAR(255) NOT NULL,
  vat_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  allow_negative_stock TINYINT(1) NOT NULL DEFAULT 0,
  auto_print_after_sale TINYINT(1) NOT NULL DEFAULT 0,
  require_login_on_start TINYINT(1) NOT NULL DEFAULT 1,
  print_template_json JSON NOT NULL,
  license_key TEXT NOT NULL,
  payment_config_json JSON NOT NULL,
  role_permissions_json JSON NOT NULL,
  loyalty_config_json JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS staff_users (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  role ENUM('owner', 'manager', 'cashier') NOT NULL,
  pin_hash VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS treasuries (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  type ENUM('cash_drawer','instapay','wallet','bank_pos') NOT NULL,
  account_number VARCHAR(120) NOT NULL DEFAULT '',
  current_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  active TINYINT(1) NOT NULL DEFAULT 1,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS suppliers (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  category VARCHAR(100) NOT NULL,
  balance_due DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  last_supply_at DATETIME NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  balance_due DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  credit_limit DECIMAL(12,2) NOT NULL DEFAULT 5000.00,
  total_purchases DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  loyalty_points DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  store_credit_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  last_purchase_at DATETIME NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(48) PRIMARY KEY,
  sku VARCHAR(64) NOT NULL,
  barcode VARCHAR(64) NOT NULL,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(100) NOT NULL,
  unit VARCHAR(40) NOT NULL,
  attribute_value VARCHAR(100) NOT NULL DEFAULT '',
  activity_id VARCHAR(40) NOT NULL,
  current_cost_price DECIMAL(12,2) NOT NULL,
  current_sale_price DECIMAL(12,2) NOT NULL,
  stock_qty DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  min_stock_alert DECIMAL(12,3) NOT NULL DEFAULT 5.000,
  max_stock_limit DECIMAL(12,3) NOT NULL DEFAULT 60.000,
  supplier_id VARCHAR(48) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_products_activity (activity_id),
  INDEX idx_products_barcode (barcode),
  CONSTRAINT fk_products_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_price_history (
  id VARCHAR(48) PRIMARY KEY,
  product_id VARCHAR(48) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  old_cost_price DECIMAL(12,2) NOT NULL,
  new_cost_price DECIMAL(12,2) NOT NULL,
  old_sale_price DECIMAL(12,2) NOT NULL,
  new_sale_price DECIMAL(12,2) NOT NULL,
  changed_by VARCHAR(120) NOT NULL,
  reason VARCHAR(255) NOT NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_price_hist_product (product_id, changed_at),
  CONSTRAINT fk_price_hist_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoices (
  id VARCHAR(48) PRIMARY KEY,
  invoice_number VARCHAR(64) NOT NULL UNIQUE,
  activity_id VARCHAR(40) NOT NULL DEFAULT 'grocery',
  created_at DATETIME NOT NULL,
  cashier_name VARCHAR(120) NOT NULL,
  terminal_name VARCHAR(120) NOT NULL,
  customer_id VARCHAR(48) NULL,
  customer_name VARCHAR(160) NOT NULL,
  payment_method ENUM('cash','instapay','vodafone_cash','card','credit','split') NOT NULL,
  payment_ref VARCHAR(120) NOT NULL DEFAULT '',
  subtotal DECIMAL(12,2) NOT NULL,
  discount_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  grand_total DECIMAL(12,2) NOT NULL,
  total_cost_at_sale DECIMAL(12,2) NOT NULL,
  total_profit DECIMAL(12,2) NOT NULL,
  paid_amount DECIMAL(12,2) NOT NULL,
  change_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status ENUM('completed','partial_returned','returned') NOT NULL DEFAULT 'completed',
  returned_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  due_date DATE NULL,
  loyalty_points_earned DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  loyalty_points_redeemed DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  store_credit_used DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  promotion_discount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  exchange_for_invoice_id VARCHAR(48) NULL,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  prev_hash CHAR(64) NOT NULL,
  row_hash CHAR(64) NOT NULL,
  INDEX idx_invoices_created (created_at),
  CONSTRAINT fk_invoices_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Critical: Each line item snapshots unit_cost_at_sale and unit_sale_price at invoice timestamp
CREATE TABLE IF NOT EXISTS invoice_items (
  id VARCHAR(48) PRIMARY KEY,
  invoice_id VARCHAR(48) NOT NULL,
  product_id VARCHAR(48) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  activity_id VARCHAR(40) NOT NULL DEFAULT 'grocery',
  unit VARCHAR(40) NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  returned_quantity DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  unit_cost_at_sale DECIMAL(12,2) NOT NULL,
  unit_sale_price DECIMAL(12,2) NOT NULL,
  price_tier VARCHAR(24) NOT NULL DEFAULT 'retail',
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(12,2) NOT NULL,
  line_profit DECIMAL(12,2) NOT NULL,
  INDEX idx_invoice_items_inv (invoice_id),
  CONSTRAINT fk_items_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoice_payment_allocations (
  id VARCHAR(48) PRIMARY KEY,
  invoice_id VARCHAR(48) NOT NULL,
  treasury_id VARCHAR(48) NULL,
  treasury_name VARCHAR(160) NOT NULL,
  method ENUM('cash','instapay','vodafone_cash','card','credit') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  fee_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  reference_code VARCHAR(120) NOT NULL DEFAULT '',
  INDEX idx_alloc_inv (invoice_id),
  CONSTRAINT fk_alloc_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_transactions (
  id VARCHAR(48) PRIMARY KEY,
  invoice_id VARCHAR(48) NULL,
  invoice_number VARCHAR(64) NOT NULL,
  treasury_id VARCHAR(48) NULL,
  treasury_name VARCHAR(160) NOT NULL DEFAULT '',
  method ENUM('cash','instapay','vodafone_cash','card','credit') NOT NULL,
  provider VARCHAR(80) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  fee_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  net_amount DECIMAL(12,2) NOT NULL,
  reference_code VARCHAR(120) NOT NULL DEFAULT '',
  status ENUM('settled','pending','refunded') NOT NULL DEFAULT 'settled',
  created_at DATETIME NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_movements (
  id VARCHAR(48) PRIMARY KEY,
  product_id VARCHAR(48) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  delta_qty DECIMAL(12,3) NOT NULL,
  after_qty DECIMAL(12,3) NOT NULL,
  reason VARCHAR(200) NOT NULL,
  terminal_name VARCHAR(120) NOT NULL,
  actor_name VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_movements_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_orders (
  id VARCHAR(48) PRIMARY KEY,
  purchase_number VARCHAR(64) NOT NULL UNIQUE,
  supplier_id VARCHAR(48) NOT NULL,
  supplier_name VARCHAR(160) NOT NULL,
  activity_id VARCHAR(40) NOT NULL DEFAULT 'grocery',
  created_at DATETIME NOT NULL,
  actor_name VARCHAR(120) NOT NULL,
  supplier_invoice_ref VARCHAR(80) NOT NULL DEFAULT '',
  grand_total DECIMAL(12,2) NOT NULL,
  paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  remaining_debt DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  payment_source ENUM('cash','bank_transfer','credit') NOT NULL DEFAULT 'cash',
  notes VARCHAR(255) NOT NULL DEFAULT '',
  CONSTRAINT fk_purchase_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_items (
  id VARCHAR(48) PRIMARY KEY,
  purchase_id VARCHAR(48) NOT NULL,
  product_id VARCHAR(48) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  unit VARCHAR(40) NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  unit_cost DECIMAL(12,2) NOT NULL,
  new_sale_price DECIMAL(12,2) NULL,
  batch_code VARCHAR(64) NOT NULL DEFAULT '',
  expiry_date DATE NULL,
  line_total DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_purchase_items_order FOREIGN KEY (purchase_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS store_expenses (
  id VARCHAR(48) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  category VARCHAR(40) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  payment_source ENUM('cash_drawer','bank_instapay','wallet') NOT NULL DEFAULT 'cash_drawer',
  actor_name VARCHAR(120) NOT NULL,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL,
  INDEX idx_expenses_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS shift_closures (
  id VARCHAR(48) PRIMARY KEY,
  closed_at DATETIME NOT NULL,
  period_start_at DATETIME NOT NULL,
  cashier_id VARCHAR(48) NOT NULL,
  cashier_name VARCHAR(120) NOT NULL,
  opening_float DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cash_sales DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cash_collections DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cash_returns DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cash_expenses DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cash_supplier_payouts DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cash_equity_drawings DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  expected_cash DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  actual_cash DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  variance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  instapay_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  wallet_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  card_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  credit_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  invoice_count INT NOT NULL DEFAULT 0,
  returned_count INT NOT NULL DEFAULT 0,
  notes VARCHAR(255) NOT NULL DEFAULT ''
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_batches (
  id VARCHAR(48) PRIMARY KEY,
  product_id VARCHAR(48) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  batch_code VARCHAR(64) NOT NULL,
  expiry_date DATE NULL,
  qty DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  cost_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  supplier_id VARCHAR(48) NULL,
  purchase_id VARCHAR(48) NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_batches_product (product_id, expiry_date),
  CONSTRAINT fk_batches_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS store_promotions (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  rule_type ENUM('percent','fixed','bogo_qty') NOT NULL DEFAULT 'percent',
  value DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  min_subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  min_qty DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  category VARCHAR(80) NOT NULL DEFAULT 'all',
  product_id VARCHAR(48) NULL,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  created_at DATETIME NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoice_returns (
  id VARCHAR(48) PRIMARY KEY,
  invoice_id VARCHAR(48) NOT NULL,
  created_at DATETIME NOT NULL,
  actor_name VARCHAR(120) NOT NULL,
  reason VARCHAR(255) NOT NULL DEFAULT '',
  return_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cash_refunded DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  credit_debt_reduced DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  store_credit_added DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  treasury_id VARCHAR(48) NULL,
  treasury_name VARCHAR(160) NOT NULL DEFAULT '',
  exchange_invoice_id VARCHAR(48) NULL,
  exchange_invoice_number VARCHAR(64) NULL,
  CONSTRAINT fk_inv_ret_inv FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoice_return_items (
  id VARCHAR(48) PRIMARY KEY,
  return_id VARCHAR(48) NOT NULL,
  invoice_item_id VARCHAR(48) NOT NULL,
  product_id VARCHAR(48) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  refund_amount DECIMAL(12,2) NOT NULL,
  cost_recovered DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_inv_ret_items_ret FOREIGN KEY (return_id) REFERENCES invoice_returns(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS security_audit_logs (
  id VARCHAR(48) PRIMARY KEY,
  timestamp DATETIME NOT NULL,
  actor_user_id VARCHAR(48) NOT NULL,
  actor_name VARCHAR(120) NOT NULL,
  action VARCHAR(255) NOT NULL,
  category VARCHAR(40) NOT NULL,
  target VARCHAR(120) NOT NULL DEFAULT '',
  details TEXT NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS scheduled_report_configs (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  frequency ENUM('daily','weekly') NOT NULL DEFAULT 'daily',
  day_of_week TINYINT NOT NULL DEFAULT 6,
  send_time VARCHAR(5) NOT NULL DEFAULT '21:00',
  channel ENUM('in_app','email','both') NOT NULL DEFAULT 'in_app',
  recipient_emails_json JSON NOT NULL,
  activity_filter VARCHAR(40) NOT NULL DEFAULT 'all',
  include_profits TINYINT(1) NOT NULL DEFAULT 1,
  include_alerts TINYINT(1) NOT NULL DEFAULT 1,
  last_run_at DATETIME NULL,
  last_run_period_key VARCHAR(32) NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS scheduled_report_digests (
  id VARCHAR(48) PRIMARY KEY,
  schedule_id VARCHAR(48) NOT NULL,
  schedule_name VARCHAR(160) NOT NULL,
  frequency ENUM('daily','weekly') NOT NULL,
  period_key VARCHAR(32) NOT NULL,
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  title VARCHAR(200) NOT NULL,
  summary_json JSON NOT NULL,
  channel ENUM('in_app','email','both') NOT NULL,
  in_app_delivered TINYINT(1) NOT NULL DEFAULT 1,
  email_status ENUM('sent','failed','skipped_not_configured','not_requested') NOT NULL DEFAULT 'not_requested',
  email_error TEXT NOT NULL,
  recipient_emails_json JSON NOT NULL,
  read_by_user_ids_json JSON NOT NULL,
  is_manual_run TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL,
  INDEX idx_scheduled_digests_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales_quotations (
  id VARCHAR(48) PRIMARY KEY,
  quotation_number VARCHAR(32) NOT NULL UNIQUE,
  activity_id VARCHAR(40) NOT NULL,
  customer_id VARCHAR(48) NULL,
  customer_name VARCHAR(160) NOT NULL,
  customer_phone VARCHAR(40) NOT NULL DEFAULT '',
  status ENUM('active','converted','expired','cancelled') NOT NULL DEFAULT 'active',
  items_json JSON NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  grand_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  valid_until DATE NOT NULL,
  notes TEXT NOT NULL,
  created_by VARCHAR(120) NOT NULL DEFAULT '',
  converted_invoice_id VARCHAR(48) NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  INDEX idx_quotations_created (created_at)
) ENGINE=InnoDB;
`;
async function testExternalMysqlConnection(config) {
  let conn = null;
  try {
    conn = await import_promise.default.createConnection({
      host: config.host,
      port: config.port || 3306,
      user: config.user,
      password: config.password,
      database: config.database,
      ssl: config.ssl ? { rejectUnauthorized: false } : void 0,
      connectTimeout: 4e3
    });
    const [rows] = await conn.query("SELECT VERSION() AS version");
    const first = Array.isArray(rows) && rows[0] ? rows[0] : null;
    return {
      ok: true,
      message: "\u062A\u0645 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u062E\u0627\u062F\u0645 MySQL \u0627\u0644\u062E\u0627\u0631\u062C\u064A \u0628\u0646\u062C\u0627\u062D.",
      serverVersion: (first == null ? void 0 : first.version) || "MySQL"
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u062E\u0627\u062F\u0645 MySQL";
    return {
      ok: false,
      message: `\u0641\u0634\u0644 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u062E\u0627\u062F\u0645 MySQL (${errorMessage}). \u062A\u0623\u0643\u062F \u0645\u0646 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062E\u0627\u062F\u0645 \u0648\u0635\u062D\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A.`
    };
  } finally {
    if (conn) {
      await conn.end().catch(() => void 0);
    }
  }
}
async function provisionExternalMysqlSchema(config) {
  let conn = null;
  try {
    conn = await import_promise.default.createConnection({
      host: config.host,
      port: config.port || 3306,
      user: config.user,
      password: config.password,
      ssl: config.ssl ? { rejectUnauthorized: false } : void 0,
      multipleStatements: true,
      connectTimeout: 5e3
    });
    const targetDb = config.database.replace(/[^a-zA-Z0-9_]/g, "") || "tajirpro_pos";
    const sql = MYSQL_PRODUCTION_SCHEMA_SQL.replace(/tajirpro_pos/g, targetDb);
    await conn.query(sql);
    return {
      ok: true,
      message: `\u062A\u0645 \u0628\u0646\u0627\u0621 \u0648\u062A\u0647\u064A\u0626\u0629 \u062C\u0645\u064A\u0639 \u062C\u062F\u0627\u0648\u0644 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A "${targetDb}" \u0639\u0644\u0649 \u062E\u0627\u062F\u0645 MySQL \u0628\u0646\u062C\u0627\u062D.`
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062A\u0647\u064A\u0626\u0629 \u062C\u062F\u0627\u0648\u0644 MySQL";
    return {
      ok: false,
      message: `\u0641\u0634\u0644 \u062A\u0647\u064A\u0626\u0629 \u0627\u0644\u062C\u062F\u0627\u0648\u0644 (${errorMessage}).`
    };
  } finally {
    if (conn) {
      await conn.end().catch(() => void 0);
    }
  }
}

// src/server/utils/zipBuilder.ts
var import_node_fs3 = __toESM(require("fs"), 1);
var import_node_path3 = __toESM(require("path"), 1);
var import_node_zlib = __toESM(require("zlib"), 1);
var CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 3988292384 ^ c >>> 1 : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();
function crc32(buf) {
  let crc = 4294967295;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 255] ^ crc >>> 8;
  }
  return (crc ^ 4294967295) >>> 0;
}
function toDosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  const dosDate = year - 1980 << 9 | date.getMonth() + 1 << 5 | date.getDate();
  const dosTime = date.getHours() << 11 | date.getMinutes() << 5 | Math.floor(date.getSeconds() / 2);
  return { dosTime, dosDate };
}
function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const entry of entries) {
    const cleanPath = entry.relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
    const nameBuf = Buffer.from(cleanPath, "utf8");
    const uncompressed = entry.data;
    const compressed = import_node_zlib.default.deflateRawSync(uncompressed, { level: 6 });
    const useStore = compressed.length >= uncompressed.length;
    const payload = useStore ? uncompressed : compressed;
    const method = useStore ? 0 : 8;
    const crc = crc32(uncompressed);
    const { dosTime, dosDate } = toDosDateTime(entry.mtime || /* @__PURE__ */ new Date());
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(67324752, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(2048, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, nameBuf, payload);
    const isExecutable = cleanPath.endsWith(".command") || cleanPath.endsWith(".sh");
    const unixMode = isExecutable ? 33261 : 33188;
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(33639248, 0);
    centralHeader.writeUInt16LE(3 << 8 | 20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(2048, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(unixMode << 16 >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }
  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(101010256, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}
var DEFAULT_IGNORED_DIRS = /* @__PURE__ */ new Set([
  "node_modules",
  ".git",
  ".nuxt",
  ".output",
  ".vercel",
  "dist",
  "dev-dist",
  "data",
  ".tajirpro-keys",
  ".runtime",
  ".aistudio",
  "workspace"
]);
var DEFAULT_IGNORED_FILES = /* @__PURE__ */ new Set([
  ".DS_Store",
  ".env",
  ".env.local",
  "test",
  "test-shm",
  "test-wal"
]);
function collectDirectoryZipEntries(rootDir, options) {
  const entries = [];
  const ignoredDirs = (options == null ? void 0 : options.extraIgnoredDirs) ? /* @__PURE__ */ new Set([...DEFAULT_IGNORED_DIRS, ...options.extraIgnoredDirs]) : DEFAULT_IGNORED_DIRS;
  const walk = (currentDir, relBase) => {
    const items = import_node_fs3.default.readdirSync(currentDir, { withFileTypes: true });
    items.sort((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      if (item.isDirectory()) {
        if (ignoredDirs.has(item.name)) continue;
        walk(import_node_path3.default.join(currentDir, item.name), relBase ? `${relBase}/${item.name}` : item.name);
      } else if (item.isFile()) {
        if (DEFAULT_IGNORED_FILES.has(item.name)) continue;
        if (item.name.endsWith(".db") || item.name.endsWith(".db-wal") || item.name.endsWith(".db-shm")) {
          continue;
        }
        const fullPath = import_node_path3.default.join(currentDir, item.name);
        const stat = import_node_fs3.default.statSync(fullPath);
        const rel = relBase ? `${relBase}/${item.name}` : item.name;
        const zipPath = (options == null ? void 0 : options.prefixDir) ? `${options.prefixDir}/${rel}` : rel;
        entries.push({
          relativePath: zipPath,
          data: import_node_fs3.default.readFileSync(fullPath),
          mtime: stat.mtime
        });
      }
    }
  };
  if (import_node_fs3.default.existsSync(rootDir)) {
    walk(rootDir, "");
  }
  return entries;
}

// src/server/routes/securityAndDataRoutes.ts
function registerSecurityAndDataRoutes(app, storeDb, wsHub, auth) {
  const authRateLimiter = new SlidingWindowRateLimiter(
    6e4,
    25,
    "\u062A\u0645 \u0625\u064A\u0642\u0627\u0641 \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0624\u0642\u062A\u0627\u064B \u0644\u062D\u0645\u0627\u064A\u0629 \u0627\u0644\u062D\u0633\u0627\u0628 \u0645\u0646 \u0627\u0644\u062A\u0643\u0631\u0627\u0631 \u0627\u0644\u0633\u0631\u064A\u0639"
  );
  const authGuard = authRateLimiter.middleware();
  app.post("/api/auth/login", authGuard, (req, res) => {
    var _a;
    const { userId, pin } = req.body || {};
    const fwd = req.header("x-forwarded-for");
    const clientIp = (fwd ? fwd.split(",")[0].trim() : (_a = req.socket) == null ? void 0 : _a.remoteAddress) || "local";
    const result = storeDb.authenticateWithPin(
      String(userId || ""),
      String(pin || ""),
      clientIp
    );
    if (!result.ok) {
      const code = result.lockedRemainingSec ? 429 : 401;
      res.status(code).json({ error: result.error, lockedRemainingSec: result.lockedRemainingSec });
      return;
    }
    res.json({ user: result.user, token: result.token });
  });
  app.post("/api/auth/logout", (req, res) => {
    const actor = auth.resolveActor(req);
    if (actor) {
      storeDb.logAudit({
        actorUserId: actor.id,
        actorName: actor.name,
        action: "\u062A\u0633\u062C\u064A\u0644 \u062E\u0631\u0648\u062C \u0645\u0646 \u0627\u0644\u062C\u0644\u0633\u0629",
        category: "auth",
        target: actor.id
      });
    }
    res.json({ ok: true });
  });
  app.get("/api/auth/session", (req, res) => {
    const actor = auth.resolveActor(req);
    res.json({ authenticated: Boolean(actor), user: actor });
  });
  app.get("/api", (_req, res) => {
    res.json({
      ok: true,
      service: "tajirpro-api",
      health: "/api/health",
      bootstrap: "/api/bootstrap"
    });
  });
  app.get("/api/download/nuxt-project.zip", (_req, res) => {
    const nuxtDir = import_node_path4.default.resolve(process.cwd(), "nuxt-prisma-mysql");
    if (!import_node_fs4.default.existsSync(nuxtDir)) {
      res.status(404).json({ error: "\u0645\u062C\u0644\u062F \u0645\u0634\u0631\u0648\u0639 Nuxt \u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631 \u0641\u064A \u0647\u0630\u0647 \u0627\u0644\u0628\u064A\u0626\u0629." });
      return;
    }
    const entries = collectDirectoryZipEntries(nuxtDir, { prefixDir: "tajirpro-nuxt-prisma-mysql" });
    const zipBuf = buildZipBuffer(entries);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="tajirpro-nuxt-prisma-mysql.zip"');
    res.setHeader("Content-Length", String(zipBuf.length));
    res.send(zipBuf);
  });
  app.get("/api/download/windows7-project.zip", (_req, res) => {
    const win7Dir = import_node_path4.default.resolve(process.cwd(), "windows7-legacy");
    if (!import_node_fs4.default.existsSync(win7Dir)) {
      res.status(404).json({ error: "\u0645\u062C\u0644\u062F \u0646\u0633\u062E\u0629 Windows 7 \u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631 \u0641\u064A \u0647\u0630\u0647 \u0627\u0644\u0628\u064A\u0626\u0629." });
      return;
    }
    const entries = collectDirectoryZipEntries(win7Dir, { prefixDir: "tajirpro-windows7" });
    const zipBuf = buildZipBuffer(entries);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="tajirpro-windows7.zip"');
    res.setHeader("Content-Length", String(zipBuf.length));
    res.send(zipBuf);
  });
  app.get("/api/download/full-project.zip", (_req, res) => {
    const rootDir = process.cwd();
    const entries = collectDirectoryZipEntries(rootDir, {
      prefixDir: "tajirpro-full-project",
      extraIgnoredDirs: /* @__PURE__ */ new Set(["nuxt-prisma-mysql", "windows7-legacy"])
    });
    const zipBuf = buildZipBuffer(entries);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="tajirpro-full-project.zip"');
    res.setHeader("Content-Length", String(zipBuf.length));
    res.send(zipBuf);
  });
  app.get("/api/health", (_req, res) => {
    const settings = storeDb.getSettings();
    res.json({
      ok: true,
      status: "healthy",
      storeName: settings.storeName,
      dbDriver: settings.dbDriver,
      realtimeWs: wsHub.enabled,
      uptimeSec: Math.floor(process.uptime()),
      serverTime: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.get("/api/server/info", (_req, res) => {
    try {
      res.json(storeDb.getServerRuntimeInfo(wsHub.getClientCount()));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0642\u0631\u0627\u0621\u0629 \u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0627\u0644\u062E\u0627\u062F\u0645" });
    }
  });
  app.get("/api/bootstrap", (req, res) => {
    try {
      const actor = auth.resolveActor(req);
      res.json(storeDb.getBootstrapSnapshot(wsHub.getClientCount(), actor));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062A\u062D\u0645\u064A\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u062A\u062C\u0631" });
    }
  });
  app.post("/api/security/verify-pin", authGuard, (req, res) => {
    var _a;
    const { userId, pin } = req.body || {};
    const fwd = req.header("x-forwarded-for");
    const clientIp = (fwd ? fwd.split(",")[0].trim() : (_a = req.socket) == null ? void 0 : _a.remoteAddress) || "local";
    const result = storeDb.authenticateWithPin(
      String(userId || ""),
      String(pin || ""),
      clientIp
    );
    if (!result.ok) {
      const code = result.lockedRemainingSec ? 429 : 401;
      res.status(code).json({ error: result.error, lockedRemainingSec: result.lockedRemainingSec });
      return;
    }
    res.json({ user: result.user, token: result.token });
  });
  app.post("/api/security/update-pin", (req, res) => {
    var _a, _b;
    try {
      if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
      const actor = auth.getActorContext(req);
      const targetUserId = String(((_a = req.body) == null ? void 0 : _a.userId) || "");
      const target = storeDb.getStaffUsers().find((u) => u.id === targetUserId);
      if (!target) {
        res.status(404).json({ error: "\u0627\u0644\u0645\u0648\u0638\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
        return;
      }
      if (target.role === "owner" && (actor == null ? void 0 : actor.role) !== "owner") {
        res.status(403).json({ error: "\u0641\u0642\u0637 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u064A\u0645\u0643\u0646\u0647 \u0625\u0639\u0627\u062F\u0629 \u062A\u0639\u064A\u064A\u0646 \u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0633\u0631\u064A \u0644\u062D\u0633\u0627\u0628 \u0645\u0627\u0644\u0643." });
        return;
      }
      storeDb.updateStaffPin(targetUserId, String(((_b = req.body) == null ? void 0 : _b.newPin) || ""));
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0625\u0639\u0627\u062F\u0629 \u062A\u0639\u064A\u064A\u0646 \u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0633\u0631\u064A \u0644\u0644\u0645\u0648\u0638\u0641 (${target.name}) \u0648\u0625\u0628\u0637\u0627\u0644 \u0627\u0644\u062C\u0644\u0633\u0627\u062A \u0627\u0644\u0642\u062F\u064A\u0645\u0629`,
        category: "rbac",
        target: target.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0633\u0631\u064A \u0648\u062A\u0623\u0645\u064A\u0646 \u062C\u0644\u0633\u0627\u062A \u0627\u0644\u062D\u0633\u0627\u0628" });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0631\u0645\u0632" });
    }
  });
  app.post("/api/security/rbac/permissions", (req, res) => {
    var _a, _b;
    try {
      if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
      const actor = auth.getActorContext(req);
      const role = String((_a = req.body) == null ? void 0 : _a.role);
      if (!["owner", "manager", "cashier"].includes(role)) {
        res.status(400).json({ error: "\u0627\u0644\u062F\u0648\u0631 \u0627\u0644\u0648\u0638\u064A\u0641\u064A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
        return;
      }
      const permissions = ((_b = req.body) == null ? void 0 : _b.permissions) || {};
      if ((actor == null ? void 0 : actor.role) !== "owner") {
        if (role === "owner" || permissions.manage_security_rbac !== void 0) {
          res.status(403).json({ error: "\u0641\u0642\u0637 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u064A\u0645\u0643\u0646\u0647 \u062A\u0639\u062F\u064A\u0644 \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u0645\u0627\u0644\u0643 \u0623\u0648 \u0645\u0646\u062D \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0623\u0645\u0627\u0646." });
          return;
        }
      }
      const rolePermissions = storeDb.updateRolePermissions(role, permissions);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u0639\u062F\u064A\u0644 \u0645\u0635\u0641\u0648\u0641\u0629 \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u062F\u0648\u0631 (${role})`,
        category: "rbac",
        target: role
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0645\u0635\u0641\u0648\u0641\u0629 \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u0623\u062F\u0648\u0627\u0631" });
      res.json({ rolePermissions });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A" });
    }
  });
  app.post("/api/security/staff", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
      const actor = auth.getActorContext(req);
      const user = storeDb.createStaffUser({
        ...req.body,
        actorUserId: actor == null ? void 0 : actor.id,
        actorRole: actor == null ? void 0 : actor.role
      });
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0625\u0636\u0627\u0641\u0629 \u062D\u0633\u0627\u0628 \u0645\u0648\u0638\u0641 \u062C\u062F\u064A\u062F (${user.name} - ${user.role})`,
        category: "rbac",
        target: user.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645\u062A \u0625\u0636\u0627\u0641\u0629 \u0645\u0648\u0638\u0641 \u062C\u062F\u064A\u062F" });
      res.status(201).json({ user, staff: storeDb.getStaffUsers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0645\u0648\u0638\u0641" });
    }
  });
  app.patch("/api/security/staff/:id", (req, res) => {
    var _a, _b, _c, _d, _e;
    try {
      if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
      const actor = auth.getActorContext(req);
      const customPerms = (_a = req.body) == null ? void 0 : _a.customPermissions;
      if ((actor == null ? void 0 : actor.role) !== "owner" && (customPerms == null ? void 0 : customPerms.manage_security_rbac) !== void 0) {
        res.status(403).json({
          error: "\u0641\u0642\u0637 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u064A\u0645\u0643\u0646\u0647 \u062A\u0639\u062F\u064A\u0644 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0623\u0645\u0627\u0646 \u0644\u0645\u0648\u0638\u0641."
        });
        return;
      }
      const user = storeDb.updateStaffUser(
        req.params.id,
        {
          name: (_b = req.body) == null ? void 0 : _b.name,
          role: (_c = req.body) == null ? void 0 : _c.role,
          active: (_d = req.body) == null ? void 0 : _d.active,
          newPin: (_e = req.body) == null ? void 0 : _e.newPin,
          customPermissions: customPerms
        },
        { actorUserId: actor == null ? void 0 : actor.id, actorRole: actor == null ? void 0 : actor.role }
      );
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0623\u0648 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0645\u0648\u0638\u0641 (${user.name})`,
        category: "rbac",
        target: user.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0648\u0638\u0641" });
      res.json({ user, staff: storeDb.getStaffUsers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0645\u0648\u0638\u0641" });
    }
  });
  app.post("/api/security/staff/:id/permissions", (req, res) => {
    var _a;
    try {
      if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
      const actor = auth.getActorContext(req);
      const customPermissions = ((_a = req.body) == null ? void 0 : _a.customPermissions) || {};
      if ((actor == null ? void 0 : actor.role) !== "owner" && customPermissions.manage_security_rbac !== void 0) {
        res.status(403).json({ error: "\u0641\u0642\u0637 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u064A\u0645\u0643\u0646\u0647 \u062A\u0639\u062F\u064A\u0644 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0623\u0645\u0627\u0646 \u0644\u0645\u0648\u0638\u0641." });
        return;
      }
      const user = storeDb.updateStaffUser(
        req.params.id,
        { customPermissions },
        { actorUserId: actor == null ? void 0 : actor.id, actorRole: actor == null ? void 0 : actor.role }
      );
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062A\u062E\u0635\u064A\u0635 \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0641\u0631\u062F\u064A\u0629 \u0644\u0644\u0645\u0648\u0638\u0641 (${user.name})`,
        category: "rbac",
        target: user.id,
        details: JSON.stringify(customPermissions)
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u062E\u0627\u0635\u0629 \u0644\u0644\u0645\u0648\u0638\u0641: ${user.name}` });
      res.json({ user, staff: storeDb.getStaffUsers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u0641\u0631\u062F\u064A\u0629" });
    }
  });
  app.post("/api/security/staff/:id/revoke-sessions", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
      const actor = auth.getActorContext(req);
      const user = storeDb.revokeUserSessions(req.params.id);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0625\u0644\u063A\u0627\u0621 \u0643\u0627\u0641\u0629 \u0627\u0644\u062C\u0644\u0633\u0627\u062A \u0627\u0644\u0646\u0634\u0637\u0629 \u0644\u0644\u0645\u0648\u0638\u0641 (${user.name})`,
        category: "security",
        target: user.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: `\u062A\u0645 \u0625\u0646\u0647\u0627\u0621 \u062C\u0644\u0633\u0627\u062A \u0627\u0644\u062D\u0633\u0627\u0628: ${user.name}` });
      res.json({ user, staff: storeDb.getStaffUsers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0625\u0644\u063A\u0627\u0621 \u0627\u0644\u062C\u0644\u0633\u0627\u062A" });
    }
  });
  app.delete("/api/security/staff/:id", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
      const actor = auth.getActorContext(req);
      const target = storeDb.getStaffUsers().find((u) => u.id === req.params.id);
      storeDb.deleteStaffUser(req.params.id, actor == null ? void 0 : actor.id, actor == null ? void 0 : actor.role);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u062D\u0630\u0641 \u062D\u0633\u0627\u0628 \u0627\u0644\u0645\u0648\u0638\u0641 (${(target == null ? void 0 : target.name) || req.params.id})`,
        category: "rbac",
        target: req.params.id
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062D\u0630\u0641 \u062D\u0633\u0627\u0628 \u0645\u0648\u0638\u0641" });
      res.json({ ok: true, staff: storeDb.getStaffUsers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u0645\u0648\u0638\u0641" });
    }
  });
  app.get("/api/security/audit-logs", (req, res) => {
    if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
    res.json({ auditLogs: storeDb.getAuditLogs(100) });
  });
  app.get("/api/security/integrity", (req, res) => {
    if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
    res.json(storeDb.verifyLedgerIntegrity());
  });
  app.post("/api/security/license/activate", (req, res) => {
    var _a, _b;
    if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
    const result = storeDb.activateLicenseKey(String(((_a = req.body) == null ? void 0 : _a.licenseKey) || ""));
    if (!result.ok) {
      res.status(400).json({ error: result.status.reason, status: result.status });
      return;
    }
    const actor = auth.getActorContext(req);
    storeDb.logAudit({
      actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
      actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
      action: "\u062A\u0641\u0639\u064A\u0644 \u0645\u0641\u062A\u0627\u062D \u062A\u0631\u062E\u064A\u0635 Ed25519 \u062C\u062F\u064A\u062F",
      category: "security",
      target: ((_b = result.status.payload) == null ? void 0 : _b.tier) || "pro"
    });
    wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u0641\u0639\u064A\u0644 \u062A\u0631\u062E\u064A\u0635 \u0645\u0648\u062B\u0642 \u062C\u062F\u064A\u062F" });
    res.json({ status: result.status });
  });
  app.post("/api/security/license/issue-demo", (req, res) => {
    var _a, _b, _c;
    if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
    const tier = ((_a = req.body) == null ? void 0 : _a.tier) === "enterprise" ? "enterprise" : "pro";
    const durationDays = Number(((_b = req.body) == null ? void 0 : _b.durationDays) || 365);
    const maxTerminals = Number(((_c = req.body) == null ? void 0 : _c.maxTerminals) || 10);
    const key = storeDb.issueTestSignedLicense({ tier, durationDays, maxTerminals });
    res.json({ licenseKey: key });
  });
  app.post("/api/database/test-mysql", async (req, res) => {
    if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
    const { host, port, user, password, database, ssl, connectionLimit } = req.body || {};
    const result = await testExternalMysqlConnection({
      host: String(host || "127.0.0.1"),
      port: Number(port || 3306),
      user: String(user || "root"),
      password: String(password || ""),
      database: String(database || "tajirpro_pos"),
      ssl: Boolean(ssl)
    });
    if (result.ok) {
      storeDb.updateStoreSettings({
        mysqlConfig: {
          host: String(host || "127.0.0.1"),
          port: Number(port || 3306),
          user: String(user || "root"),
          database: String(database || "tajirpro_pos"),
          connected: true,
          ssl: Boolean(ssl),
          connectionLimit: Number(connectionLimit || 10)
        }
      });
    }
    res.json(result);
  });
  app.post("/api/database/provision-mysql", async (req, res) => {
    if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
    const { host, port, user, password, database, ssl } = req.body || {};
    const result = await provisionExternalMysqlSchema({
      host: String(host || "127.0.0.1"),
      port: Number(port || 3306),
      user: String(user || "root"),
      password: String(password || ""),
      database: String(database || "tajirpro_pos"),
      ssl: Boolean(ssl)
    });
    res.json(result);
  });
  app.post("/api/database/config", (req, res) => {
    if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
    const { dbDriver, mysqlConfig } = req.body || {};
    const nextDriver = dbDriver === "mysql" ? "mysql" : "sqlite";
    const settings = storeDb.updateStoreSettings({
      dbDriver: nextDriver,
      mysqlConfig: mysqlConfig ? {
        host: String(mysqlConfig.host || "127.0.0.1"),
        port: Number(mysqlConfig.port || 3306),
        database: String(mysqlConfig.database || "tajirpro_pos"),
        user: String(mysqlConfig.user || "root"),
        connected: Boolean(mysqlConfig.connected),
        ssl: Boolean(mysqlConfig.ssl),
        connectionLimit: Number(mysqlConfig.connectionLimit || 10)
      } : void 0
    });
    wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0648\u0645\u062D\u0631\u0643 \u0627\u0644\u062A\u0634\u063A\u064A\u0644" });
    res.json({
      ok: true,
      settings,
      serverInfo: storeDb.getServerRuntimeInfo(wsHub.getClientCount())
    });
  });
  app.get("/api/database/mysql-schema", (_req, res) => {
    res.type("text/plain; charset=utf-8").send(MYSQL_PRODUCTION_SCHEMA_SQL);
  });
  app.get("/api/database/export-backup", (req, res) => {
    if (!auth.checkActorPerm(req, res, "manage_data_xlsx")) return;
    res.json(storeDb.exportBackupJson());
  });
  app.post("/api/database/restore-json", (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, "manage_data_xlsx")) return;
      const actor = auth.getActorContext(req);
      const restoredCounts = storeDb.restoreBackupJson(req.body || {}, (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644");
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645\u062A \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0646 \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 JSON" });
      res.json({
        ok: true,
        restoredCounts,
        snapshot: storeDb.getBootstrapSnapshot(wsHub.getClientCount(), auth.resolveActor(req))
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629" });
    }
  });
  app.post("/api/data/import/products", (req, res) => {
    var _a, _b;
    try {
      if (!auth.checkActorPerm(req, res, "manage_data_xlsx")) return;
      const actor = auth.getActorContext(req);
      const rows = Array.isArray((_a = req.body) == null ? void 0 : _a.rows) ? req.body.rows : [];
      const options = ((_b = req.body) == null ? void 0 : _b.options) && typeof req.body.options === "object" ? req.body.options : void 0;
      const summary = storeDb.importProductsBatch(rows, (actor == null ? void 0 : actor.name) || "\u0627\u0633\u062A\u064A\u0631\u0627\u062F XLSX", options);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0628\u0636\u0627\u0639\u0629 XLSX (+${summary.inserted} / ~${summary.updated})`,
        category: "data",
        target: "products"
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0648\u062A\u062D\u062F\u064A\u062B \u062C\u062F\u0648\u0644 \u0627\u0644\u0628\u0636\u0627\u0639\u0629 \u0639\u0628\u0631 Excel" });
      res.json(summary);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0627\u0644\u0628\u0636\u0627\u0639\u0629" });
    }
  });
  app.post("/api/data/import/customers", (req, res) => {
    var _a;
    try {
      if (!auth.checkActorPerm(req, res, "manage_data_xlsx")) return;
      const actor = auth.getActorContext(req);
      const rows = Array.isArray((_a = req.body) == null ? void 0 : _a.rows) ? req.body.rows : [];
      const summary = storeDb.importCustomersBatch(rows);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0639\u0645\u0644\u0627\u0621 XLSX (+${summary.inserted} / ~${summary.updated})`,
        category: "data",
        target: "customers"
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0648\u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0639\u0645\u0644\u0627\u0621 \u0639\u0628\u0631 Excel" });
      res.json(summary);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0627\u0644\u0639\u0645\u0644\u0627\u0621" });
    }
  });
  app.post("/api/data/import/suppliers", (req, res) => {
    var _a;
    try {
      if (!auth.checkActorPerm(req, res, "manage_data_xlsx")) return;
      const actor = auth.getActorContext(req);
      const rows = Array.isArray((_a = req.body) == null ? void 0 : _a.rows) ? req.body.rows : [];
      const summary = storeDb.importSuppliersBatch(rows);
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646 XLSX (+${summary.inserted} / ~${summary.updated})`,
        category: "data",
        target: "suppliers"
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0648\u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646 \u0639\u0628\u0631 Excel" });
      res.json(summary);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646" });
    }
  });
  app.post("/api/data/import/expenses", (req, res) => {
    var _a;
    try {
      if (!auth.checkActorPerm(req, res, "manage_data_xlsx")) return;
      const actor = auth.getActorContext(req);
      const rows = Array.isArray((_a = req.body) == null ? void 0 : _a.rows) ? req.body.rows : [];
      const summary = storeDb.importExpensesBatch(rows, (actor == null ? void 0 : actor.name) || "\u0627\u0633\u062A\u064A\u0631\u0627\u062F XLSX");
      storeDb.logAudit({
        actorUserId: (actor == null ? void 0 : actor.id) || "usr-owner",
        actorName: (actor == null ? void 0 : actor.name) || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062D\u0644",
        action: `\u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A XLSX (+${summary.inserted})`,
        category: "data",
        target: "expenses"
      });
      wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645 \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A \u0639\u0628\u0631 Excel" });
      res.json(summary);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "\u0641\u0634\u0644 \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A" });
    }
  });
  app.post("/api/database/reset-empty", (req, res) => {
    var _a;
    try {
      if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
      const actor = auth.getActorContext(req);
      if ((actor == null ? void 0 : actor.role) !== "owner") {
        res.status(403).json({ error: "\u0641\u0642\u0637 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u064A\u0645\u0643\u0646\u0647 \u0645\u0633\u062D \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0623\u0648 \u062A\u0647\u064A\u0626\u0629 \u0646\u0633\u062E\u0629 \u062C\u062F\u064A\u062F\u0629." });
        return;
      }
      const rawConfirm = String(((_a = req.body) == null ? void 0 : _a.confirmPhrase) || "").trim().toUpperCase();
      const validConfirm = ["RESET", "EMPTY", "\u0645\u0633\u062D", "\u062A\u0623\u0643\u064A\u062F"].includes(rawConfirm);
      if (!req.header("x-admin-pin") && !validConfirm) {
        res.status(400).json({
          error: "\u064A\u0631\u062C\u0649 \u0643\u062A\u0627\u0628\u0629 \u0643\u0644\u0645\u0629 \u0627\u0644\u062A\u0623\u0643\u064A\u062F (\u0645\u0633\u062D \u0623\u0648 RESET) \u0644\u0625\u062A\u0645\u0627\u0645 \u0625\u0639\u0627\u062F\u0629 \u062A\u0647\u064A\u0626\u0629 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A."
        });
        return;
      }
      const result = storeDb.resetToEmptyDatabase(req.body || {}, actor);
      wsHub.broadcast({
        type: "state:refresh",
        reason: result.mode === "new_instance_setup" ? "\u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0646\u0633\u062E\u0629 \u0646\u0638\u0627\u0645 \u062C\u062F\u064A\u062F\u0629 \u0641\u0627\u0631\u063A\u0629 \u0648\u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0625\u0639\u062F\u0627\u062F \u0627\u0644\u0623\u0648\u0644\u064A" : "\u062A\u0645 \u0645\u0633\u062D \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0648\u0625\u0639\u0627\u062F\u0629 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0625\u0644\u0649 \u0646\u0633\u062E\u0629 \u0641\u0627\u0631\u063A\u0629"
      });
      res.json({
        ok: true,
        mode: result.mode,
        archiveFileName: result.archiveFileName,
        token: result.token,
        user: result.user,
        snapshot: storeDb.getBootstrapSnapshot(wsHub.getClientCount(), result.user)
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0631 \u0645\u0633\u062D \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0648\u0625\u0639\u0627\u062F\u0629 \u062A\u0647\u064A\u0626\u0629 \u0627\u0644\u0642\u0627\u0639\u062F\u0629"
      });
    }
  });
  app.post("/api/database/reset-demo", (req, res) => {
    if (!auth.checkActorPerm(req, res, "manage_security_rbac")) return;
    const actor = auth.getActorContext(req);
    if ((actor == null ? void 0 : actor.role) !== "owner") {
      res.status(403).json({ error: "\u0641\u0642\u0637 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u064A\u0645\u0643\u0646\u0647 \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A\u0629." });
      return;
    }
    storeDb.resetDemoData();
    wsHub.broadcast({ type: "state:refresh", reason: "\u062A\u0645\u062A \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A\u0629 \u0627\u0644\u0645\u0624\u0642\u062A\u0629 \u0644\u0644\u062A\u062C\u0631\u0628\u0629" });
    res.json({
      ok: true,
      snapshot: storeDb.getBootstrapSnapshot(wsHub.getClientCount(), auth.resolveActor(req))
    });
  });
}

// src/server/security/authContext.ts
function createRouteAuthContext(storeDb) {
  const resolveActor = (req) => {
    const authHeader = req.header("authorization") || "";
    if (authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) {
        return storeDb.verifyAuthToken(token);
      }
    }
    return null;
  };
  const hasValidAdminPin = (req) => {
    var _a;
    const adminPin = req.header("x-admin-pin");
    if (!adminPin) return false;
    const fwd = req.header("x-forwarded-for");
    const clientIp = (fwd ? fwd.split(",")[0].trim() : (_a = req.socket) == null ? void 0 : _a.remoteAddress) || "local";
    return storeDb.verifyAnyOwnerPin(String(adminPin), clientIp);
  };
  const checkAnyActorPerm = (req, res, perms) => {
    if (req.header("x-admin-pin")) {
      if (hasValidAdminPin(req)) {
        return true;
      }
      res.status(401).json({
        error: "\u0631\u0645\u0632 \u0627\u0644\u0645\u0627\u0644\u0643 (PIN) \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u0623\u0648 \u062A\u0645 \u0625\u064A\u0642\u0627\u0641 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0645\u0624\u0642\u062A\u0627\u064B \u0644\u0643\u062B\u0631\u0629 \u0627\u0644\u0623\u062E\u0637\u0627\u0621."
      });
      return false;
    }
    const actor = resolveActor(req);
    if (!actor) {
      res.status(401).json({
        error: "\u0627\u0646\u062A\u0647\u062A \u062C\u0644\u0633\u0629 \u0627\u0644\u0639\u0645\u0644 \u0623\u0648 \u0644\u0645 \u064A\u062A\u0645 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644. \u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0628\u0631\u0645\u0632 PIN."
      });
      return false;
    }
    if (!perms.some((perm) => storeDb.hasPermission(actor.id, perm))) {
      res.status(403).json({
        error: "\u0644\u064A\u0633\u062A \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0646\u0641\u064A\u0630 \u0647\u0630\u0627 \u0627\u0644\u0625\u062C\u0631\u0627\u0621. \u064A\u0631\u062C\u0649 \u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 \u0623\u0648 \u0625\u062F\u062E\u0627\u0644 \u0631\u0645\u0632 PIN \u0627\u0644\u0645\u0627\u0644\u0643."
      });
      return false;
    }
    return true;
  };
  const checkActorPerm = (req, res, perm) => checkAnyActorPerm(req, res, [perm]);
  const getActorContext = (req) => {
    const actor = resolveActor(req);
    if (actor) {
      return { id: actor.id, name: actor.name, role: actor.role };
    }
    if (hasValidAdminPin(req)) {
      const primaryOwner = storeDb.getStaffUsers().find((u) => u.role === "owner" && u.active);
      return {
        id: (primaryOwner == null ? void 0 : primaryOwner.id) || "usr-owner",
        name: (primaryOwner == null ? void 0 : primaryOwner.name) || "\u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062D\u0644 (PIN)",
        role: "owner"
      };
    }
    return null;
  };
  return {
    resolveActor,
    hasValidAdminPin,
    checkActorPerm,
    checkAnyActorPerm,
    getActorContext
  };
}

// src/server/createApp.ts
function createStoreApp(options) {
  var _a;
  const app = (0, import_express.default)();
  app.set("trust proxy", 1);
  app.use(import_express.default.json({ limit: "15mb" }));
  app.use(securityHeadersMiddleware);
  app.use((req, res, next) => {
    const origin = req.header("origin");
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    } else {
      res.setHeader("Access-Control-Allow-Origin", "*");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-actor-user-id, x-admin-pin");
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });
  const storeDb = new StoreDatabase();
  const wsHub = new RealtimeHub((_a = options == null ? void 0 : options.httpServer) != null ? _a : null);
  const scheduledReportsService = new ScheduledReportsService(storeDb, wsHub);
  const auth = createRouteAuthContext(storeDb);
  registerSecurityAndDataRoutes(app, storeDb, wsHub, auth);
  registerCommerceRoutes(app, storeDb, wsHub, auth);
  registerPartnersAndTreasuryRoutes(app, storeDb, wsHub, auth);
  registerQuotationsRoutes(app, storeDb, wsHub, auth);
  registerEquityAndReportsRoutes(app, storeDb, wsHub, auth);
  registerScheduledReportsRoutes(app, storeDb, scheduledReportsService, wsHub, auth);
  registerFeatureRoutes(app, storeDb, wsHub, auth);
  app.use(safeJsonErrorMiddleware);
  return { app, storeDb, wsHub, scheduledReportsService };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createStoreApp
});
