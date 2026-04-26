const tokenKey = "lazutkins.adminToken";
const statusOptions = ["paid", "processing", "waiting_customer", "shipped", "completed", "cancelled"];

let adminToken = localStorage.getItem(tokenKey) || "";
let orders = [];
let products = [];
let selectedOrderId = "";
let selectedProductSlug = "";

const loginPanel = document.querySelector("#loginPanel");
const adminPanel = document.querySelector("#adminPanel");
const loginForm = document.querySelector("#loginForm");
const loginMessage = document.querySelector("#loginMessage");
const ordersList = document.querySelector("#ordersList");
const orderDetail = document.querySelector("#orderDetail");
const refreshOrdersButton = document.querySelector("#refreshOrders");
const refreshProductsButton = document.querySelector("#refreshProducts");
const productsList = document.querySelector("#productsList");
const productEditor = document.querySelector("#productEditor");
const newProductButton = document.querySelector("#newProduct");

function formatPrice(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  }).format(value || 0);
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : "";
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Admin request failed");
  }

  return response.json();
}

function showAdmin() {
  loginPanel.hidden = true;
  adminPanel.hidden = false;
}

function renderOrders() {
  if (orders.length === 0) {
    ordersList.innerHTML = `
      <div class="empty-state">
        <strong>No orders yet</strong>
        <p>Successful checkout orders will appear here.</p>
      </div>
    `;
    return;
  }

  ordersList.innerHTML = orders.map((order) => `
    <button class="order-card ${order.id === selectedOrderId ? "active" : ""}" type="button" data-order-id="${escapeHtml(order.id)}">
      <strong>${escapeHtml(order.id)}</strong>
      <span>${escapeHtml(order.customer?.firstName || "")} ${escapeHtml(order.customer?.lastName || "")}</span>
      <small>${formatDate(order.createdAt)}</small>
      <span class="status-pill">${escapeHtml(order.status)}</span>
    </button>
  `).join("");
}

function renderOrderDetail(order) {
  if (!order) {
    orderDetail.innerHTML = `
      <div class="empty-state">
        <strong>Select an order</strong>
        <p>Order details, status controls, and customer email tools will appear here.</p>
      </div>
    `;
    return;
  }

  const shipping = order.customer?.shipping || {};
  orderDetail.innerHTML = `
    <div class="detail-head">
      <div>
        <p class="kicker">Order detail</p>
        <strong>${escapeHtml(order.id)}</strong>
        <p class="detail-muted">${formatDate(order.createdAt)}</p>
      </div>
      <span class="status-pill">${escapeHtml(order.status)}</span>
    </div>

    <section class="detail-section">
      <h2>Customer</h2>
      <div class="customer-grid">
        <div class="field-box"><span>Name</span><strong>${escapeHtml(order.customer?.firstName || "")} ${escapeHtml(order.customer?.lastName || "")}</strong></div>
        <div class="field-box"><span>Email</span><strong>${escapeHtml(order.customer?.email || "")}</strong></div>
        <div class="field-box"><span>Country</span><strong>${escapeHtml(shipping.country || "")}</strong></div>
        <div class="field-box"><span>Address</span><strong>${escapeHtml([shipping.street, shipping.house, shipping.apartment, shipping.postalAddress].filter(Boolean).join(", "))}</strong></div>
      </div>
    </section>

    <section class="detail-section">
      <h2>Items</h2>
      ${(order.items || []).map((item) => `
        <div class="line-item">
          <div>
            <strong>${escapeHtml(item.name)}</strong>
            <p class="detail-muted">${escapeHtml(item.category)} · ${item.quantity} x ${formatPrice(item.price)}</p>
          </div>
          <strong>${formatPrice(item.lineTotal)}</strong>
        </div>
      `).join("")}
      <div class="line-item">
        <strong>Total</strong>
        <strong>${formatPrice(order.totals?.total)}</strong>
      </div>
    </section>

    <section class="detail-section">
      <h2>Status</h2>
      ${order.status === "cancelled" && order.cancelReason ? `
        <div class="field-box cancel-reason-preview">
          <span>Cancellation reason</span>
          <strong>${escapeHtml(order.cancelReason)}</strong>
        </div>
      ` : ""}
      <div class="status-row">
        <label>
          <span>Order status</span>
          <select id="statusSelect">
            ${statusOptions.map((status) => `<option value="${status}" ${status === order.status ? "selected" : ""}>${status}</option>`).join("")}
          </select>
        </label>
        <label class="cancel-reason-field" ${order.status === "cancelled" ? "" : "hidden"}>
          <span>Cancellation reason</span>
          <textarea id="cancelReason" placeholder="Explain why this order cannot be fulfilled">${escapeHtml(order.cancelReason || "")}</textarea>
        </label>
        <button type="button" id="saveStatus">Save status</button>
      </div>
    </section>

    <section class="detail-section">
      <h2>Clarifying email</h2>
      <div class="email-box">
        <label>
          <span>Subject</span>
          <input id="emailSubject" value="Question about order ${escapeHtml(order.id)}">
        </label>
        <label>
          <span>Message</span>
          <textarea id="emailMessage" placeholder="Write a clarification for the customer"></textarea>
        </label>
        <button type="button" id="sendEmail">Send mock email</button>
      </div>
    </section>

    <section class="detail-section">
      <h2>Email history</h2>
      ${(order.messages || []).length === 0 ? `<p class="detail-muted">No messages yet.</p>` : order.messages.map((message) => `
        <div class="message-item">
          <div>
            <strong>${escapeHtml(message.subject)}</strong>
            <p class="detail-muted">To ${escapeHtml(message.to)} · ${formatDate(message.sentAt)} · ${escapeHtml(message.mode)}</p>
            <p>${escapeHtml(message.body)}</p>
          </div>
        </div>
      `).join("")}
    </section>
  `;
}

function emptyProduct() {
  return {
    slug: "",
    name: "",
    category: "Cookware",
    price: 0,
    status: "available",
    image: "/assets/carbon-steel-everyday-pan.jpg",
    description: "",
    details: []
  };
}

function renderProducts() {
  if (products.length === 0) {
    productsList.innerHTML = `
      <div class="empty-state">
        <strong>No products</strong>
        <p>Add a product card to start building the storefront catalog.</p>
      </div>
    `;
    return;
  }

  productsList.innerHTML = products.map((product) => `
    <button class="product-admin-card ${product.slug === selectedProductSlug ? "active" : ""}" type="button" data-product-slug="${escapeHtml(product.slug)}">
      <img src="${escapeHtml(product.image)}" alt="">
      <span>
        <strong>${escapeHtml(product.name)}</strong>
        <small>${escapeHtml(product.category)} · ${formatPrice(product.price)}</small>
        <small>${escapeHtml(product.status)}</small>
      </span>
    </button>
  `).join("");
}

function renderProductEditor(product = emptyProduct()) {
  const isNew = !product.slug;
  productEditor.innerHTML = `
    <form class="catalog-form" id="productForm">
      <input type="hidden" id="originalSlug" value="${escapeHtml(product.slug)}">
      <label>
        <span>Slug</span>
        <input id="productSlug" value="${escapeHtml(product.slug)}" placeholder="product-slug">
      </label>
      <label>
        <span>Title</span>
        <input id="productName" value="${escapeHtml(product.name)}" placeholder="Product title">
      </label>
      <div class="form-two">
        <label>
          <span>Price</span>
          <input id="productPrice" type="number" min="0" step="1" value="${escapeHtml(product.price)}">
        </label>
        <label>
          <span>Tags / category</span>
          <input id="productCategory" value="${escapeHtml(product.category)}" placeholder="Cookware">
        </label>
      </div>
      <label>
        <span>Status</span>
        <select id="productStatus">
          <option value="available" ${product.status !== "unavailable" ? "selected" : ""}>available</option>
          <option value="unavailable" ${product.status === "unavailable" ? "selected" : ""}>unavailable</option>
        </select>
      </label>
      <label>
        <span>Image path</span>
        <input id="productImage" value="${escapeHtml(product.image)}" placeholder="/assets/example.jpg">
      </label>
      <label>
        <span>Description</span>
        <textarea id="productDescription" placeholder="Product description">${escapeHtml(product.description)}</textarea>
      </label>
      <label>
        <span>Details</span>
        <input id="productDetails" value="${escapeHtml((product.details || []).join(", "))}" placeholder="Tag one, tag two, tag three">
      </label>
      <div class="product-editor-actions">
        <button type="submit">${isNew ? "Add product" : "Save product"}</button>
        ${isNew ? "" : `<button class="danger-button" id="deleteProduct" type="button">Delete product</button>`}
      </div>
      <p class="form-message" id="productMessage"></p>
    </form>
  `;
}

function readProductForm() {
  return {
    slug: document.querySelector("#productSlug").value,
    name: document.querySelector("#productName").value,
    category: document.querySelector("#productCategory").value,
    price: Number(document.querySelector("#productPrice").value || 0),
    status: document.querySelector("#productStatus").value,
    image: document.querySelector("#productImage").value,
    description: document.querySelector("#productDescription").value,
    details: document.querySelector("#productDetails").value.split(",").map((item) => item.trim()).filter(Boolean)
  };
}

async function loadOrders() {
  const data = await api("/api/admin/orders");
  orders = data.orders || [];
  if (!selectedOrderId && orders[0]) {
    selectedOrderId = orders[0].id;
  }
  renderOrders();
  renderOrderDetail(orders.find((order) => order.id === selectedOrderId));
}

async function loadProducts() {
  const data = await api("/api/admin/products");
  products = data.products || [];
  if (!selectedProductSlug && products[0]) {
    selectedProductSlug = products[0].slug;
  }
  renderProducts();
  renderProductEditor(products.find((product) => product.slug === selectedProductSlug) || emptyProduct());
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.textContent = "";

  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: document.querySelector("#adminPassword").value })
    });

    if (!response.ok) throw new Error("Invalid password");

    const data = await response.json();
    adminToken = data.token;
    localStorage.setItem(tokenKey, adminToken);
    showAdmin();
    await Promise.all([loadOrders(), loadProducts()]);
  } catch (error) {
    loginMessage.textContent = error.message;
  }
});

ordersList.addEventListener("click", (event) => {
  const card = event.target.closest("[data-order-id]");
  if (!card) return;

  selectedOrderId = card.dataset.orderId;
  renderOrders();
  renderOrderDetail(orders.find((order) => order.id === selectedOrderId));
});

productsList.addEventListener("click", (event) => {
  const card = event.target.closest("[data-product-slug]");
  if (!card) return;

  selectedProductSlug = card.dataset.productSlug;
  renderProducts();
  renderProductEditor(products.find((product) => product.slug === selectedProductSlug));
});

productEditor.addEventListener("submit", async (event) => {
  const form = event.target.closest("#productForm");
  if (!form) return;

  event.preventDefault();
  const originalSlug = document.querySelector("#originalSlug").value;
  const product = readProductForm();
  const path = originalSlug ? `/api/admin/products/${encodeURIComponent(originalSlug)}` : "/api/admin/products";
  const method = originalSlug ? "PATCH" : "POST";

  try {
    const data = await api(path, {
      method,
      body: JSON.stringify(product)
    });
    selectedProductSlug = data.product.slug;
    await loadProducts();
  } catch (error) {
    document.querySelector("#productMessage").textContent = error.message;
  }
});

productEditor.addEventListener("click", async (event) => {
  if (event.target.id !== "deleteProduct") return;

  const originalSlug = document.querySelector("#originalSlug").value;
  if (!originalSlug) return;

  await api(`/api/admin/products/${encodeURIComponent(originalSlug)}`, { method: "DELETE" });
  selectedProductSlug = "";
  await loadProducts();
});

orderDetail.addEventListener("click", async (event) => {
  if (!selectedOrderId) return;

  if (event.target.id === "saveStatus") {
    const status = document.querySelector("#statusSelect").value;
    const cancelReason = document.querySelector("#cancelReason")?.value || "";
    const data = await api(`/api/admin/orders/${encodeURIComponent(selectedOrderId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, cancelReason })
    });
    orders = orders.map((order) => order.id === data.order.id ? data.order : order);
    renderOrders();
    renderOrderDetail(data.order);
    return;
  }

  if (event.target.id === "sendEmail") {
    const data = await api(`/api/admin/orders/${encodeURIComponent(selectedOrderId)}/email`, {
      method: "POST",
      body: JSON.stringify({
        subject: document.querySelector("#emailSubject").value,
        message: document.querySelector("#emailMessage").value
      })
    });
    orders = orders.map((order) => order.id === data.order.id ? data.order : order);
    renderOrders();
    renderOrderDetail(data.order);
  }
});

orderDetail.addEventListener("change", (event) => {
  if (event.target.id !== "statusSelect") return;

  const cancelReasonField = document.querySelector(".cancel-reason-field");
  if (cancelReasonField) {
    cancelReasonField.hidden = event.target.value !== "cancelled";
  }
});

refreshOrdersButton.addEventListener("click", loadOrders);
refreshProductsButton.addEventListener("click", loadProducts);
newProductButton.addEventListener("click", () => {
  selectedProductSlug = "";
  renderProducts();
  renderProductEditor(emptyProduct());
});

if (adminToken) {
  showAdmin();
  Promise.all([loadOrders(), loadProducts()]).catch(() => {
    localStorage.removeItem(tokenKey);
    adminToken = "";
    loginPanel.hidden = false;
    adminPanel.hidden = true;
  });
}
