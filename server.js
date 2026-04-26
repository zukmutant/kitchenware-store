const http = require("http");
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");

const root = path.join(__dirname, "public");
const dataDir = path.join(__dirname, "data");
const ordersFile = path.join(dataDir, "orders.json");
const productsFile = path.join(dataDir, "products.json");
const port = Number(process.env.PORT || 3000);
const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
const adminTokens = new Set();

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg"
};

async function ensureOrdersFile() {
  await fsp.mkdir(dataDir, { recursive: true });
  try {
    await fsp.access(ordersFile);
  } catch {
    await fsp.writeFile(ordersFile, "[]", "utf8");
  }
}

async function ensureProductsFile() {
  await fsp.mkdir(dataDir, { recursive: true });
  try {
    await fsp.access(productsFile);
  } catch {
    await fsp.writeFile(productsFile, "[]", "utf8");
  }
}

async function readOrders() {
  await ensureOrdersFile();
  const content = await fsp.readFile(ordersFile, "utf8");
  return JSON.parse(content || "[]");
}

async function readProducts() {
  await ensureProductsFile();
  const content = await fsp.readFile(productsFile, "utf8");
  return JSON.parse(content || "[]");
}

async function writeProducts(products) {
  await ensureProductsFile();
  await fsp.writeFile(productsFile, JSON.stringify(products, null, 2), "utf8");
}

function slugify(value) {
  return String(value || "product")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || `product-${Date.now()}`;
}

function normalizeProduct(body, existing = {}) {
  const slug = body.slug ? slugify(body.slug) : existing.slug || slugify(body.name);
  return {
    slug,
    name: body.name || existing.name || "Untitled product",
    category: body.category || existing.category || "Cookware",
    price: Number(body.price ?? existing.price ?? 0),
    status: body.status || existing.status || "available",
    color: body.color || existing.color || "#4f6f64",
    accent: body.accent || existing.accent || "#d9a95f",
    image: body.image || existing.image || "/assets/carbon-steel-everyday-pan.jpg",
    description: body.description || existing.description || "",
    details: Array.isArray(body.details)
      ? body.details
      : String(body.details || existing.details?.join(",") || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
  };
}

async function writeOrders(orders) {
  await ensureOrdersFile();
  await fsp.writeFile(ordersFile, JSON.stringify(orders, null, 2), "utf8");
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("Request body is too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function getAdminToken(req) {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

function isAdmin(req) {
  return adminTokens.has(getAdminToken(req));
}

function createAdminToken() {
  return `adm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

async function handleApi(req, res, urlPath) {
  if (req.method === "GET" && urlPath === "/api/products") {
    sendJson(res, 200, { products: await readProducts() });
    return true;
  }

  if (req.method === "POST" && urlPath === "/api/admin/login") {
    const body = await readJsonBody(req);
    if (body.password !== adminPassword) {
      sendJson(res, 401, { error: "Invalid admin password" });
      return true;
    }

    const token = createAdminToken();
    adminTokens.add(token);
    sendJson(res, 200, { token });
    return true;
  }

  if (req.method === "POST" && urlPath === "/api/orders") {
    const body = await readJsonBody(req);
    const orders = await readOrders();
    const now = new Date().toISOString();
    const order = {
      id: body.orderNumber || `LAZ-${Date.now().toString().slice(-6)}`,
      status: "paid",
      createdAt: now,
      updatedAt: now,
      customer: body.customer || {},
      payment: body.payment || {},
      items: Array.isArray(body.items) ? body.items : [],
      totals: body.totals || {},
      notes: [],
      messages: []
    };

    const existingIndex = orders.findIndex((item) => item.id === order.id);
    if (existingIndex >= 0) {
      orders[existingIndex] = { ...orders[existingIndex], ...order, updatedAt: now };
    } else {
      orders.unshift(order);
    }

    await writeOrders(orders);
    sendJson(res, 201, { order });
    return true;
  }

  if (req.method === "POST" && urlPath === "/api/customer/orders") {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const passwordHash = String(body.passwordHash || "");
    if (!email || !passwordHash) {
      sendJson(res, 400, { error: "Email and password are required" });
      return true;
    }

    const orders = await readOrders();
    const customerOrders = orders.filter((order) => {
      const orderEmail = String(order.customer?.email || "").trim().toLowerCase();
      return order.customer?.mode === "account" && orderEmail === email && order.customer?.passwordHash === passwordHash;
    });

    sendJson(res, 200, { orders: customerOrders });
    return true;
  }

  if (urlPath.startsWith("/api/admin/")) {
    if (!isAdmin(req)) {
      sendJson(res, 401, { error: "Admin authorization required" });
      return true;
    }

    if (req.method === "GET" && urlPath === "/api/admin/orders") {
      sendJson(res, 200, { orders: await readOrders() });
      return true;
    }

    if (req.method === "GET" && urlPath === "/api/admin/products") {
      sendJson(res, 200, { products: await readProducts() });
      return true;
    }

    if (req.method === "POST" && urlPath === "/api/admin/products") {
      const body = await readJsonBody(req);
      const products = await readProducts();
      const product = normalizeProduct(body);
      if (products.some((item) => item.slug === product.slug)) {
        sendJson(res, 409, { error: "Product slug already exists" });
        return true;
      }
      products.unshift(product);
      await writeProducts(products);
      sendJson(res, 201, { product });
      return true;
    }

    const productMatch = urlPath.match(/^\/api\/admin\/products\/([^/]+)$/);
    if ((req.method === "PATCH" || req.method === "DELETE") && productMatch) {
      const slug = decodeURIComponent(productMatch[1]);
      const products = await readProducts();
      const index = products.findIndex((item) => item.slug === slug);
      if (index < 0) {
        sendJson(res, 404, { error: "Product not found" });
        return true;
      }

      if (req.method === "DELETE") {
        const [product] = products.splice(index, 1);
        await writeProducts(products);
        sendJson(res, 200, { product });
        return true;
      }

      const body = await readJsonBody(req);
      const product = normalizeProduct(body, products[index]);
      if (product.slug !== slug && products.some((item) => item.slug === product.slug)) {
        sendJson(res, 409, { error: "Product slug already exists" });
        return true;
      }
      products[index] = product;
      await writeProducts(products);
      sendJson(res, 200, { product });
      return true;
    }

    const statusMatch = urlPath.match(/^\/api\/admin\/orders\/([^/]+)\/status$/);
    if (req.method === "PATCH" && statusMatch) {
      const body = await readJsonBody(req);
      const orders = await readOrders();
      const order = orders.find((item) => item.id === decodeURIComponent(statusMatch[1]));
      if (!order) {
        sendJson(res, 404, { error: "Order not found" });
        return true;
      }

      order.status = body.status || order.status;
      if (order.status === "cancelled") {
        order.cancelReason = body.cancelReason || order.cancelReason || "";
      } else {
        order.cancelReason = "";
      }
      order.updatedAt = new Date().toISOString();
      await writeOrders(orders);
      sendJson(res, 200, { order });
      return true;
    }

    const emailMatch = urlPath.match(/^\/api\/admin\/orders\/([^/]+)\/email$/);
    if (req.method === "POST" && emailMatch) {
      const body = await readJsonBody(req);
      const orders = await readOrders();
      const order = orders.find((item) => item.id === decodeURIComponent(emailMatch[1]));
      if (!order) {
        sendJson(res, 404, { error: "Order not found" });
        return true;
      }

      const message = {
        id: `msg_${Date.now()}`,
        to: order.customer.email || "",
        subject: body.subject || `Question about order ${order.id}`,
        body: body.message || "",
        sentAt: new Date().toISOString(),
        mode: "mock"
      };
      order.messages = order.messages || [];
      order.messages.unshift(message);
      order.updatedAt = message.sentAt;
      await writeOrders(orders);
      sendJson(res, 200, { order, message });
      return true;
    }

    sendJson(res, 404, { error: "API route not found" });
    return true;
  }

  return false;
}

const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, `http://${req.headers.host}`).pathname);
  try {
    if (urlPath.startsWith("/api/") && await handleApi(req, res, urlPath)) {
      return;
    }
  } catch (error) {
    sendJson(res, 500, { error: error.message || "Server error" });
    return;
  }

  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
  let filePath = path.join(root, safePath === "/" ? "index.html" : safePath);

  if (!filePath.startsWith(root)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.stat(filePath, (statError, stats) => {
    if (!statError && stats.isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }

    fs.readFile(filePath, (readError, data) => {
      if (readError) {
        fs.readFile(path.join(root, "index.html"), (fallbackError, fallback) => {
          if (fallbackError) {
            res.writeHead(404);
            res.end("Not found");
            return;
          }

          res.writeHead(200, { "Content-Type": types[".html"] });
          res.end(fallback);
        });
        return;
      }

      res.writeHead(200, {
        "Content-Type": types[path.extname(filePath)] || "application/octet-stream"
      });
      res.end(data);
    });
  });
});

server.listen(port, () => {
  console.log(`Hearthline Kitchenware is running at http://localhost:${port}`);
});
