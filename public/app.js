let products = [];

let activeFilter = "All";
const cartItems = new Map();
const checkoutStorageKey = "lazutkins.checkout";
const cartStorageKey = "lazutkins.cart";
const completedOrderStorageKey = "lazutkins.completedOrder";
let hasTriedCheckoutSubmit = false;
const isoCountryCodes = [
  "AF", "AX", "AL", "DZ", "AS", "AD", "AO", "AI", "AQ", "AG", "AR", "AM", "AW", "AU", "AT", "AZ",
  "BS", "BH", "BD", "BB", "BY", "BE", "BZ", "BJ", "BM", "BT", "BO", "BQ", "BA", "BW", "BV", "BR",
  "IO", "BN", "BG", "BF", "BI", "CV", "KH", "CM", "CA", "KY", "CF", "TD", "CL", "CN", "CX", "CC",
  "CO", "KM", "CG", "CD", "CK", "CR", "CI", "HR", "CU", "CW", "CY", "CZ", "DK", "DJ", "DM", "DO",
  "EC", "EG", "SV", "GQ", "ER", "EE", "SZ", "ET", "FK", "FO", "FJ", "FI", "FR", "GF", "PF", "TF",
  "GA", "GM", "GE", "DE", "GH", "GI", "GR", "GL", "GD", "GP", "GU", "GT", "GG", "GN", "GW", "GY",
  "HT", "HM", "VA", "HN", "HK", "HU", "IS", "IN", "ID", "IR", "IQ", "IE", "IM", "IL", "IT", "JM",
  "JP", "JE", "JO", "KZ", "KE", "KI", "KP", "KR", "KW", "KG", "LA", "LV", "LB", "LS", "LR", "LY",
  "LI", "LT", "LU", "MO", "MG", "MW", "MY", "MV", "ML", "MT", "MH", "MQ", "MR", "MU", "YT", "MX",
  "FM", "MD", "MC", "MN", "ME", "MS", "MA", "MZ", "MM", "NA", "NR", "NP", "NL", "NC", "NZ", "NI",
  "NE", "NG", "NU", "NF", "MK", "MP", "NO", "OM", "PK", "PW", "PS", "PA", "PG", "PY", "PE", "PH",
  "PN", "PL", "PT", "PR", "QA", "RE", "RO", "RU", "RW", "BL", "SH", "KN", "LC", "MF", "PM", "VC",
  "WS", "SM", "ST", "SA", "SN", "RS", "SC", "SL", "SG", "SX", "SK", "SI", "SB", "SO", "ZA", "GS",
  "SS", "ES", "LK", "SD", "SR", "SJ", "SE", "CH", "SY", "TW", "TJ", "TZ", "TH", "TL", "TG", "TK",
  "TO", "TT", "TN", "TR", "TM", "TC", "TV", "UG", "UA", "AE", "GB", "US", "UM", "UY", "UZ", "VU",
  "VE", "VN", "VG", "VI", "WF", "EH", "YE", "ZM", "ZW"
];
// Future admin setting: set to an array like ["LT", "LV", "EE"] to limit delivery countries.
const deliveryCountryAllowlist = null;

if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}

const main = document.querySelector("main");
const homeMarkup = main.innerHTML;
let grid = document.querySelector("#productGrid");
let filterButtons = document.querySelectorAll(".filter");
const cartCountNode = document.querySelector("#cartCount");
let brandNode = document.querySelector(".brand");
const cartButton = document.querySelector(".cart-button");
const cartPanel = document.querySelector("#cartPanel");
const cartOverlay = document.querySelector("#cartOverlay");
const closeCartButton = document.querySelector("#closeCart");
const cartItemsNode = document.querySelector("#cartItems");
const cartSubtotalNode = document.querySelector("#cartSubtotal");
const checkoutButton = document.querySelector(".checkout-button");
const profileStorageKey = "lazutkins.profileEmail";

function readStoredCheckout() {
  try {
    return JSON.parse(localStorage.getItem(checkoutStorageKey)) || {};
  } catch {
    return {};
  }
}

function saveStoredCheckout(updates) {
  const current = readStoredCheckout();
  localStorage.setItem(checkoutStorageKey, JSON.stringify({ ...current, ...updates }));
}

function clearCheckoutSession() {
  localStorage.removeItem(checkoutStorageKey);
  hasTriedCheckoutSubmit = false;
}

function saveCompletedOrderSummary(orderNumber, email) {
  localStorage.setItem(completedOrderStorageKey, JSON.stringify({ orderNumber, email }));
}

function readCompletedOrderSummary() {
  try {
    return JSON.parse(localStorage.getItem(completedOrderStorageKey)) || {};
  } catch {
    return {};
  }
}

function getOrderNumber() {
  const stored = readStoredCheckout();
  if (stored.orderNumber) return stored.orderNumber;

  const orderNumber = `LAZ-${Date.now().toString().slice(-6)}`;
  saveStoredCheckout({ orderNumber });
  return orderNumber;
}

function saveCart() {
  const payload = Array.from(cartItems.values()).map(({ product, quantity }) => ({
    slug: product.slug,
    quantity
  }));
  localStorage.setItem(cartStorageKey, JSON.stringify(payload));
}

function clearCart() {
  cartItems.clear();
  localStorage.removeItem(cartStorageKey);
  renderCart();
}

function restoreCart() {
  try {
    const payload = JSON.parse(localStorage.getItem(cartStorageKey)) || [];
    payload.forEach(({ slug, quantity }) => {
      const product = products.find((item) => item.slug === slug);
      if (product && quantity > 0) {
        cartItems.set(slug, { product, quantity });
      }
    });
  } catch {
    localStorage.removeItem(cartStorageKey);
  }
}

function formatPrice(price) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  }).format(price);
}

function escapeAttribute(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

async function digestText(value) {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function getCountryOptions(selectedCountry = "") {
  const displayNames = new Intl.DisplayNames(["ru", "en"], { type: "region" });
  const allowedCountries = deliveryCountryAllowlist || isoCountryCodes;

  return allowedCountries
    .map((code) => ({
      code,
      name: displayNames.of(code) || code
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"))
    .map(({ code, name }) => `
      <option value="${code}" ${selectedCountry === code ? "selected" : ""}>${name}</option>
    `)
    .join("");
}

function productArtwork(product) {
  return `
    <div class="product-art" style="--item-color: ${product.color}; --item-accent: ${product.accent};">
      <img src="${product.image}" alt="${product.name}" loading="lazy">
    </div>
  `;
}

async function loadProducts() {
  const response = await fetch("/api/products");
  if (!response.ok) {
    throw new Error("Products could not be loaded");
  }
  const data = await response.json();
  products = data.products || [];
}

function setBrandLink(isLinked) {
  const tagName = isLinked ? "a" : "div";
  if (brandNode.tagName.toLowerCase() === tagName) return;

  const nextBrandNode = document.createElement(tagName);
  nextBrandNode.className = "brand";
  nextBrandNode.setAttribute("aria-label", "Lazutkin's");
  nextBrandNode.innerHTML = `
    <span class="brand-mark">L</span>
    <span>Lazutkin's</span>
  `;

  if (isLinked) {
    nextBrandNode.href = "/";
    nextBrandNode.dataset.route = "/";
  }

  brandNode.replaceWith(nextBrandNode);
  brandNode = nextBrandNode;
}

function getCartCount() {
  return Array.from(cartItems.values()).reduce((total, item) => total + item.quantity, 0);
}

function getCartSubtotal() {
  return Array.from(cartItems.values()).reduce((total, item) => total + item.product.price * item.quantity, 0);
}

function addToCart(productName) {
  const product = products.find((item) => item.name === productName);
  if (!product || product.status === "unavailable") return;

  const current = cartItems.get(product.slug);
  cartItems.set(product.slug, {
    product,
    quantity: current ? current.quantity + 1 : 1
  });

  saveCart();
  renderCart();
}

function removeFromCart(slug) {
  cartItems.delete(slug);
  saveCart();
  renderCart();
}

function renderCart() {
  const items = Array.from(cartItems.values());
  cartCountNode.textContent = String(getCartCount());
  cartSubtotalNode.textContent = formatPrice(getCartSubtotal());
  checkoutButton.disabled = items.length === 0;

  if (items.length === 0) {
    cartItemsNode.innerHTML = `
      <div class="cart-empty">
        <strong>Your cart is empty</strong>
        <p>Add a product and it will appear here.</p>
      </div>
    `;
    return;
  }

  cartItemsNode.innerHTML = items.map(({ product, quantity }) => `
    <article class="cart-line">
      <img class="cart-line-art" src="${product.image}" alt="${product.name}">
      <div>
        <h3>${product.name}</h3>
        <p>${product.category}</p>
        <span>${quantity} x ${formatPrice(product.price)}</span>
      </div>
      <strong>${formatPrice(product.price * quantity)}</strong>
      <button class="remove-cart-item" type="button" data-remove-cart="${product.slug}" aria-label="Remove ${product.name}">
        <span aria-hidden="true"></span>
      </button>
    </article>
  `).join("");
}

function openCart() {
  cartOverlay.hidden = false;
  cartPanel.setAttribute("aria-hidden", "false");
  document.body.classList.add("cart-open");
  closeCartButton.focus();
}

function closeCart() {
  cartPanel.setAttribute("aria-hidden", "true");
  cartOverlay.hidden = true;
  document.body.classList.remove("cart-open");
  cartButton.focus();
}

function renderCheckoutPage() {
  setBrandLink(true);
  closeCart();
  document.title = "Checkout | Lazutkin's";

  const items = Array.from(cartItems.values());
  const subtotal = getCartSubtotal();
  const storedCheckout = readStoredCheckout();
  const checkoutMode = storedCheckout.mode || "guest";
  const paymentMethod = storedCheckout.paymentMethod || "card";
  const hasAcceptedTerms = storedCheckout.termsAccepted === true;
  const orderNumber = getOrderNumber();

  main.innerHTML = `
    <section class="checkout-page">
      <a class="back-link" href="/" data-route="/">Back to shop</a>
      <div class="checkout-layout">
        <section class="checkout-card payment-card" aria-labelledby="paymentTitle">
          <p class="section-kicker">Checkout</p>
          <h1 id="paymentTitle">Payment</h1>
          <div class="checkout-mode" role="radiogroup" aria-label="Checkout mode">
            <label class="mode-option ${checkoutMode === "guest" ? "active" : ""}">
              <input type="radio" name="checkout-mode" value="guest" ${checkoutMode === "guest" ? "checked" : ""}>
              <span>
                <strong>Покупать как гость</strong>
                <small>Без создания аккаунта</small>
              </span>
            </label>
            <label class="mode-option ${checkoutMode === "account" ? "active" : ""}">
              <input type="radio" name="checkout-mode" value="account" ${checkoutMode === "account" ? "checked" : ""}>
              <span>
                <strong>Создать аккаунт</strong>
                <small>Логин: адрес эл. почты</small>
              </span>
            </label>
          </div>
          <div class="customer-form" aria-label="Customer and shipping details">
            <div class="form-row">
              <label>
                <span>Имя</span>
                <input type="text" autocomplete="given-name" placeholder="Имя" data-checkout-field="firstName" value="${escapeAttribute(storedCheckout.firstName)}">
              </label>
              <label>
                <span>Фамилия</span>
                <input type="text" autocomplete="family-name" placeholder="Фамилия" data-checkout-field="lastName" value="${escapeAttribute(storedCheckout.lastName)}">
              </label>
            </div>
            <label class="email-field">
              <span>Эл. почта</span>
              <input class="checkout-email-input" type="email" autocomplete="email" placeholder="you@example.com" data-checkout-field="email" value="${escapeAttribute(storedCheckout.email)}">
            </label>
            <label>
              <span>Страна</span>
              <select autocomplete="shipping country" data-checkout-field="country">
                <option value="">Выберите страну</option>
                ${getCountryOptions(storedCheckout.country)}
              </select>
            </label>
            <label>
              <span>Улица</span>
              <input type="text" autocomplete="shipping address-line1" placeholder="Улица" data-checkout-field="street" value="${escapeAttribute(storedCheckout.street || storedCheckout.shippingAddress)}">
            </label>
            <div class="form-row address-row">
              <label>
                <span>Дом</span>
                <input type="text" autocomplete="shipping address-line2" placeholder="Дом" data-checkout-field="house" value="${escapeAttribute(storedCheckout.house)}">
              </label>
              <label>
                <span>Квартира</span>
                <input type="text" autocomplete="shipping address-line3" placeholder="Квартира" data-checkout-field="apartment" value="${escapeAttribute(storedCheckout.apartment)}">
              </label>
            </div>
            <label>
              <span>Почтовый адрес</span>
              <input type="text" autocomplete="shipping postal-code" placeholder="Почтовый индекс или полный почтовый адрес" data-checkout-field="postalAddress" value="${escapeAttribute(storedCheckout.postalAddress)}">
            </label>
            <div class="account-password" ${checkoutMode === "account" ? "" : "hidden"}>
              <div class="form-row">
                <div class="login-preview">
                  <span>Логин</span>
                  <strong class="login-value">${escapeAttribute(storedCheckout.email || "Укажите эл. почту выше")}</strong>
                </div>
                <label>
                  <span>Пароль</span>
                  <input type="password" autocomplete="new-password" placeholder="Создайте пароль">
                </label>
              </div>
            </div>
            <label class="terms-check">
              <input type="checkbox" id="termsAccepted" ${hasAcceptedTerms ? "checked" : ""}>
              <span>Согласен с <a href="/terms" data-route="/terms">условиями магазина</a></span>
            </label>
          </div>
          <div class="payment-methods" role="radiogroup" aria-label="Payment method">
            <label class="payment-method ${paymentMethod === "card" ? "active" : ""}">
              <input type="radio" name="payment-method" value="card" ${paymentMethod === "card" ? "checked" : ""}>
              <span class="payment-icon card-icon" aria-hidden="true"></span>
              <span>
                <strong>Card</strong>
                <small>Visa, Mastercard, American Express</small>
              </span>
            </label>
            <label class="payment-method ${paymentMethod === "wallet" ? "active" : ""}">
              <input type="radio" name="payment-method" value="wallet" ${paymentMethod === "wallet" ? "checked" : ""}>
              <span class="payment-icon wallet-icon" aria-hidden="true"></span>
              <span>
                <strong>Wallet</strong>
                <small>Apple Pay or Google Pay</small>
              </span>
            </label>
            <label class="payment-method ${paymentMethod === "sepa" ? "active" : ""}">
              <input type="radio" name="payment-method" value="sepa" ${paymentMethod === "sepa" ? "checked" : ""}>
              <span class="payment-icon bank-icon" aria-hidden="true"></span>
              <span>
                <strong>SEPA Debit</strong>
                <small>Euro bank account payment</small>
              </span>
            </label>
          </div>
          <div class="stripe-form-preview payment-fields ${paymentMethod === "card" ? "active" : ""}" data-payment-fields="card" aria-label="Card payment form preview" ${paymentMethod === "card" ? "" : "hidden"}>
            <label>
              <span>Card information</span>
              <input type="text" inputmode="numeric" placeholder="1234 1234 1234 1234">
            </label>
            <div class="form-row">
              <label>
                <span>Expiration</span>
                <input type="text" inputmode="numeric" placeholder="MM / YY">
              </label>
              <label>
                <span>CVC</span>
                <input type="text" inputmode="numeric" placeholder="CVC">
              </label>
            </div>
            <label>
              <span>Cardholder name</span>
              <input type="text" placeholder="Name on card">
            </label>
          </div>
          <div class="stripe-form-preview payment-fields ${paymentMethod === "wallet" ? "active" : ""}" data-payment-fields="wallet" aria-label="Wallet payment preview" ${paymentMethod === "wallet" ? "" : "hidden"}>
            <div class="wallet-preview">
              <strong>Express checkout</strong>
              <p>Wallet payment will use Apple Pay or Google Pay when the customer has a supported wallet on this device.</p>
            </div>
            <button class="wallet-pay-button" type="button">Pay with wallet</button>
          </div>
          <div class="stripe-form-preview payment-fields ${paymentMethod === "sepa" ? "active" : ""}" data-payment-fields="sepa" aria-label="SEPA bank transfer instructions" ${paymentMethod === "sepa" ? "" : "hidden"}>
            <div class="bank-transfer-instructions">
              <h2>Bank transfer details</h2>
              <p>Open your banking app and create a SEPA transfer using these details. Include the order number in the payment reference so we can match the payment to your order.</p>
              <dl>
                <div>
                  <dt>Recipient</dt>
                  <dd>Lazutkin's Store</dd>
                </div>
                <div>
                  <dt>IBAN</dt>
                  <dd>LT12 1000 0111 0100 1000</dd>
                </div>
                <div>
                  <dt>BIC / SWIFT</dt>
                  <dd>CBVILT2X</dd>
                </div>
                <div>
                  <dt>Amount</dt>
                  <dd>${formatPrice(subtotal)}</dd>
                </div>
                <div>
                  <dt>Payment reference</dt>
                  <dd>${orderNumber}</dd>
                </div>
              </dl>
              <p class="sepa-note">Do not forget the order number: ${orderNumber}</p>
            </div>
          </div>
          <button class="pay-button" type="button" aria-disabled="true" data-requires-terms>
            Pay ${formatPrice(subtotal)}
          </button>
          <p class="checkout-validation" id="checkoutValidation" aria-live="polite"></p>
        </section>

        <aside class="checkout-card order-preview" aria-labelledby="orderTitle">
          <p class="section-kicker">Order summary</p>
          <h2 id="orderTitle">Your cart</h2>
          <div class="checkout-items">
            ${items.length === 0 ? `
              <div class="cart-empty">
                <strong>Your cart is empty</strong>
                <p>Add products before checkout.</p>
              </div>
            ` : items.map(({ product, quantity }) => `
              <article class="checkout-line">
                <img src="${product.image}" alt="${product.name}">
                <div>
                  <h3>${product.name}</h3>
                  <p>${quantity} x ${formatPrice(product.price)}</p>
                </div>
                <strong>${formatPrice(product.price * quantity)}</strong>
              </article>
            `).join("")}
          </div>
          <div class="checkout-totals">
            <div>
              <span>Subtotal</span>
              <strong>${formatPrice(subtotal)}</strong>
            </div>
            <div>
              <span>Shipping</span>
              <strong>Free</strong>
            </div>
            <div class="checkout-total">
              <span>Total</span>
              <strong>${formatPrice(subtotal)}</strong>
            </div>
          </div>
        </aside>
      </div>
    </section>
  `;
  updatePayButtonState();
}

function renderTermsPage() {
  setBrandLink(true);
  closeCart();
  document.title = "Terms | Lazutkin's";

  main.innerHTML = `
    <section class="terms-page">
      <a class="back-link" href="/checkout" data-route="/checkout">Back to checkout</a>
      <div class="terms-document">
        <p class="section-kicker">Store terms</p>
        <h1>Условия магазина</h1>
        <section>
          <h2>1. Заказы</h2>
          <p>Заказ считается оформленным после подтверждения состава корзины, контактных данных и адреса доставки.</p>
        </section>
        <section>
          <h2>2. Оплата</h2>
          <p>Страница оплаты в этом прототипе является демонстрационной. Реальное списание средств не выполняется.</p>
        </section>
        <section>
          <h2>3. Доставка</h2>
          <p>Доставка рассчитывается и подтверждается перед финальным оформлением заказа.</p>
        </section>
        <section>
          <h2>4. Возвраты</h2>
          <p>Покупатель может запросить возврат товара, если товар не использовался и сохранен его товарный вид.</p>
        </section>
        <section>
          <h2>5. Данные клиента</h2>
          <p>Контактные данные используются только для обработки заказа, доставки и уведомлений по заказу.</p>
        </section>
      </div>
    </section>
  `;
}

function getStoredEmail() {
  return readCompletedOrderSummary().email || readStoredCheckout().email || "указанную ранее почту";
}

function getSavedProfileEmail() {
  return localStorage.getItem(profileStorageKey) || readStoredCheckout().email || readCompletedOrderSummary().email || "";
}

function getStatusLabel(status) {
  const labels = {
    paid: "Оплачен",
    processing: "В обработке",
    waiting_customer: "Ждем ответа",
    shipped: "Отправлен",
    completed: "Завершен",
    cancelled: "Отменен"
  };
  return labels[status] || status;
}

async function fetchCustomerOrders(email, password) {
  const response = await fetch("/api/customer/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, passwordHash: await digestText(password) })
  });

  if (!response.ok) {
    throw new Error("Не удалось загрузить заказы");
  }

  return response.json();
}

function renderCustomerOrders(orders) {
  const ordersNode = document.querySelector("#profileOrders");
  if (!ordersNode) return;

  if (!orders.length) {
    ordersNode.innerHTML = `
      <div class="profile-empty">
        <strong>Заказов пока нет</strong>
        <p>Здесь появятся заказы, оформленные через аккаунт с этим email.</p>
      </div>
    `;
    return;
  }

  ordersNode.innerHTML = orders.map((order) => `
    <article class="profile-order">
      <div class="profile-order-head">
        <div>
          <strong>${escapeAttribute(order.id)}</strong>
          <span>${new Date(order.createdAt).toLocaleString()}</span>
        </div>
        <span class="profile-status">${escapeAttribute(getStatusLabel(order.status))}</span>
      </div>
      <div class="profile-order-lines">
        ${(order.items || []).map((item) => `
          <div>
            <span>${escapeAttribute(item.name)} x ${item.quantity}</span>
            <strong>${formatPrice(item.lineTotal)}</strong>
          </div>
        `).join("")}
      </div>
      <div class="profile-order-total">
        <span>Total</span>
        <strong>${formatPrice(order.totals?.total || 0)}</strong>
      </div>
    </article>
  `).join("");
}

function renderProfilePage() {
  setBrandLink(true);
  closeCart();
  document.title = "Profile | Lazutkin's";

  main.innerHTML = `
    <section class="profile-page">
      <a class="back-link" href="/" data-route="/">Back to shop</a>
      <div class="profile-layout profile-layout-login">
        <section class="profile-card">
          <p class="section-kicker">Profile</p>
          <h1>Вход в профиль</h1>
          <p class="profile-copy">Подключитесь по email и паролю, которые использовали при создании аккаунта.</p>
          <form class="profile-form" id="profileForm">
            <label>
              <span>Эл. почта</span>
              <input type="email" id="profileEmail" placeholder="you@example.com" autocomplete="email">
            </label>
            <label>
              <span>Пароль</span>
              <input type="password" id="profilePassword" placeholder="Пароль" autocomplete="current-password">
            </label>
            <button type="submit">Подключиться</button>
            <p class="profile-message" id="profileMessage"></p>
          </form>
        </section>
      </div>
    </section>
  `;
}

async function loadProfileOrders(email, password) {
  const messageNode = document.querySelector("#profileMessage");
  if (messageNode) messageNode.textContent = "Загружаю заказы...";

  try {
    const data = await fetchCustomerOrders(email, password);
    localStorage.setItem(profileStorageKey, email);
    const profileLayout = document.querySelector(".profile-layout");
    if (profileLayout && !document.querySelector("#profileOrders")) {
      profileLayout.classList.remove("profile-layout-login");
      profileLayout.insertAdjacentHTML("beforeend", `
        <section class="profile-card profile-orders" id="profileOrders"></section>
      `);
    }
    renderCustomerOrders(data.orders || []);
    if (messageNode) messageNode.textContent = "Профиль подключен.";
  } catch (error) {
    if (messageNode) messageNode.textContent = error.message;
  }
}

async function buildOrderPayload(paymentMethod) {
  const checkout = readStoredCheckout();
  const accountPassword = document.querySelector(".account-password input[type='password']")?.value || "";
  const items = Array.from(cartItems.values()).map(({ product, quantity }) => ({
    slug: product.slug,
    name: product.name,
    category: product.category,
    price: product.price,
    quantity,
    lineTotal: product.price * quantity,
    image: product.image
  }));

  return {
    orderNumber: getOrderNumber(),
    customer: {
      mode: checkout.mode || "guest",
      firstName: checkout.firstName || "",
      lastName: checkout.lastName || "",
      email: checkout.email || "",
      passwordHash: checkout.mode === "account" ? await digestText(accountPassword) : "",
      shipping: {
        country: checkout.country || "",
        street: checkout.street || "",
        house: checkout.house || "",
        apartment: checkout.apartment || "",
        postalAddress: checkout.postalAddress || ""
      }
    },
    payment: {
      method: paymentMethod,
      status: "paid",
      mock: true
    },
    items,
    totals: {
      subtotal: getCartSubtotal(),
      shipping: 0,
      total: getCartSubtotal(),
      currency: "EUR"
    }
  };
}

async function createBackendOrder(paymentMethod) {
  const response = await fetch("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(await buildOrderPayload(paymentMethod))
  });

  if (!response.ok) {
    throw new Error("Order could not be saved");
  }

  return response.json();
}

function renderPaymentSuccessPage() {
  setBrandLink(true);
  closeCart();
  document.title = "Payment successful | Lazutkin's";
  const orderNumber = readCompletedOrderSummary().orderNumber || getOrderNumber();

  main.innerHTML = `
    <section class="payment-result-page">
      <div class="payment-result-card success">
        <span class="result-icon" aria-hidden="true"></span>
        <p class="section-kicker">Payment complete</p>
        <h1>Оплата прошла успешно</h1>
        <p>Заказ ${orderNumber} будет обработан в ближайшее время.</p>
        <p>Детали заказа выслали на почту: ${escapeAttribute(getStoredEmail())}.</p>
        <a class="primary-action" href="/" data-route="/">Вернуться в магазин</a>
      </div>
    </section>
  `;
}

function renderPaymentFailedPage() {
  setBrandLink(true);
  closeCart();
  document.title = "Payment failed | Lazutkin's";

  main.innerHTML = `
    <section class="payment-result-page">
      <div class="payment-result-card failed">
        <span class="result-icon" aria-hidden="true"></span>
        <p class="section-kicker">Payment failed</p>
        <h1>Оплата не прошла</h1>
        <p>Платеж не был завершен. Вы можете вернуться и выбрать другой способ оплаты.</p>
        <a class="primary-action" href="/checkout" data-route="/checkout">Вернуться к оплате</a>
      </div>
    </section>
  `;
}

function getCheckoutValidationIssues() {
  const mode = document.querySelector("input[name='checkout-mode']:checked")?.value || "guest";
  const selectedPayment = document.querySelector("input[name='payment-method']:checked")?.value || "card";
  const termsAccepted = document.querySelector("#termsAccepted")?.checked || false;
  const issues = [];

  [
    ["firstName", "имя"],
    ["lastName", "фамилия"],
    ["email", "эл. почта"],
    ["country", "страна"],
    ["street", "улица"],
    ["house", "дом"],
    ["postalAddress", "почтовый адрес"]
  ].forEach(([fieldName, label]) => {
    const field = document.querySelector(`[data-checkout-field="${fieldName}"]`);
    if (!field || !field.value.trim()) {
      issues.push({ label, target: `[data-checkout-field="${fieldName}"]` });
    }
  });

  if (mode === "account" && !document.querySelector(".account-password input[type='password']")?.value.trim()) {
    issues.push({ label: "пароль", target: ".account-password input[type='password']" });
  }

  if (selectedPayment === "card") {
    document.querySelectorAll('[data-payment-fields="card"] input').forEach((field) => {
      if (!field.value.trim()) {
        issues.push({
          label: field.closest("label")?.querySelector("span")?.textContent || "данные карты",
          target: `[data-payment-fields="card"] input[placeholder="${field.getAttribute("placeholder")}"]`
        });
      }
    });
  }

  if (!termsAccepted) {
    issues.push({ label: "согласие с условиями магазина", target: "#termsAccepted" });
  }

  if (getCartCount() === 0) {
    issues.push({ label: "товар в корзине", target: ".cart-button" });
  }

  return issues;
}

function updatePayButtonState() {
  const payButton = document.querySelector("[data-requires-terms]");
  const walletButton = document.querySelector(".wallet-pay-button");
  const validationNode = document.querySelector("#checkoutValidation");
  if (!payButton || !validationNode) return;

  const issues = getCheckoutValidationIssues();
  payButton.disabled = false;
  payButton.setAttribute("aria-disabled", String(issues.length > 0));
  if (walletButton) {
    walletButton.disabled = false;
    walletButton.setAttribute("aria-disabled", String(issues.length > 0));
  }
  document.querySelectorAll(".field-needs-attention").forEach((field) => {
    field.classList.remove("field-needs-attention");
  });

  if (hasTriedCheckoutSubmit) {
    issues.forEach((issue) => {
      const field = document.querySelector(issue.target);
      if (field && !field.classList.contains("cart-button")) {
        field.classList.add("field-needs-attention");
      }
    });
  }

  if (issues.length === 0) {
    validationNode.textContent = "Все обязательные поля заполнены.";
    validationNode.classList.add("complete");
    return;
  }

  validationNode.classList.remove("complete");
  validationNode.innerHTML = `
    <span>Не все поля заполнены. Заполните:</span>
    ${issues.map((issue) => `
      <button class="validation-link" type="button" data-focus-target="${escapeAttribute(issue.target)}">
        ${issue.label}
      </button>
    `).join("")}
  `;
}

function startMockPayment() {
  const payButton = document.querySelector(".pay-button");
  const walletButton = document.querySelector(".wallet-pay-button");
  const selectedPayment = document.querySelector("input[name='payment-method']:checked")?.value || "card";

  hasTriedCheckoutSubmit = true;
  updatePayButtonState();

  if (!payButton || payButton.getAttribute("aria-disabled") === "true") return;

  payButton.disabled = true;
  payButton.textContent = "Processing...";
  if (walletButton) {
    walletButton.disabled = true;
    walletButton.textContent = "Processing...";
  }

  window.setTimeout(async () => {
    const paymentSucceeded = selectedPayment === "wallet" || Math.random() > 0.35;
    history.pushState({ paymentResult: paymentSucceeded ? "success" : "failed" }, "", paymentSucceeded ? "/payment-success" : "/payment-failed");

    if (paymentSucceeded) {
      const checkout = readStoredCheckout();
      const orderNumber = getOrderNumber();
      try {
        await createBackendOrder(selectedPayment);
      } catch (error) {
        console.error(error);
      }
      saveCompletedOrderSummary(orderNumber, checkout.email || "");
      clearCheckoutSession();
      clearCart();
      renderPaymentSuccessPage();
    } else {
      renderPaymentFailedPage();
    }

    window.scrollTo({ top: 0 });
  }, 900);
}

function renderProducts() {
  if (!grid) return;

  const visibleProducts = activeFilter === "All"
    ? products
    : products.filter((product) => product.category === activeFilter);

  grid.innerHTML = visibleProducts.map((product) => `
    <article class="product-card" data-slug="${product.slug}" tabindex="0" role="link" aria-label="View ${product.name}">
      ${productArtwork(product)}
      <div class="product-meta">
        <span>${product.category}</span>
        <strong>${formatPrice(product.price)}</strong>
      </div>
      <h3>${product.name}</h3>
      <button class="add-button" type="button" data-product="${product.name}" ${product.status === "unavailable" ? "disabled" : ""}>
        ${product.status === "unavailable" ? "Unavailable" : "Add to cart"}
      </button>
    </article>
  `).join("");
}

function bindHomeEvents() {
  grid = document.querySelector("#productGrid");
  filterButtons = document.querySelectorAll(".filter");

  filterButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.filter === activeFilter);
    button.addEventListener("click", () => {
      activeFilter = button.dataset.filter;
      filterButtons.forEach((item) => item.classList.toggle("active", item === button));
      renderProducts();
    });
  });

  if (!grid) return;

  grid.addEventListener("click", (event) => {
    const button = event.target.closest(".add-button");
    if (button) {
      addToCart(button.dataset.product);
      button.textContent = "Added";

      window.setTimeout(() => {
        button.textContent = "Add to cart";
      }, 900);
      return;
    }

    const card = event.target.closest(".product-card");
    if (card) openProduct(card.dataset.slug);
  });

  grid.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;

    const card = event.target.closest(".product-card");
    if (!card) return;

    event.preventDefault();
    openProduct(card.dataset.slug);
  });
}

function renderProductPage(product) {
  setBrandLink(true);
  document.title = `${product.name} | Hearthline Kitchenware`;
  main.innerHTML = `
    <section class="product-page">
      <a class="back-link" href="/" data-route="/">Back to shop</a>
      <div class="product-detail">
        ${productArtwork(product)}
        <div class="product-detail-copy">
          <p class="section-kicker">${product.category}</p>
          <h1>${product.name}</h1>
          <strong class="detail-price">${formatPrice(product.price)}</strong>
          <p>${product.description}</p>
          <ul class="detail-list">
            ${product.details.map((detail) => `<li>${detail}</li>`).join("")}
          </ul>
          <button class="primary-action detail-cart" type="button" data-product="${product.name}" ${product.status === "unavailable" ? "disabled" : ""}>
            ${product.status === "unavailable" ? "Unavailable" : "Add to cart"}
          </button>
        </div>
      </div>
    </section>
  `;
}

function renderHomePage() {
  setBrandLink(false);
  document.title = "Hearthline Kitchenware";
  main.innerHTML = homeMarkup;
  bindHomeEvents();
  renderProducts();
}

function openProduct(slug) {
  const product = products.find((item) => item.slug === slug);
  if (!product) return;

  history.replaceState({ scrollY: window.scrollY }, "", window.location.href);
  history.pushState({ slug }, "", `/products/${slug}`);
  renderProductPage(product);
  window.scrollTo({ top: 0 });
}

function routeFromLocation() {
  if (window.location.pathname === "/checkout") {
    renderCheckoutPage();
    return;
  }

  if (window.location.pathname === "/terms") {
    renderTermsPage();
    return;
  }

  if (window.location.pathname === "/profile") {
    renderProfilePage();
    return;
  }

  if (window.location.pathname === "/payment-success") {
    renderPaymentSuccessPage();
    return;
  }

  if (window.location.pathname === "/payment-failed") {
    renderPaymentFailedPage();
    return;
  }

  const match = window.location.pathname.match(/^\/products\/([^/]+)$/);
  if (!match) return;

  const product = products.find((item) => item.slug === match[1]);
  if (product) {
    renderProductPage(product);
  }
}

document.addEventListener("click", (event) => {
  const removeCartButton = event.target.closest("[data-remove-cart]");
  if (removeCartButton) {
    removeFromCart(removeCartButton.dataset.removeCart);
    return;
  }

  const routeLink = event.target.closest("[data-route='/']");
  if (routeLink) {
    event.preventDefault();
    history.pushState({}, "", "/");
    renderHomePage();
    return;
  }

  const checkoutRouteLink = event.target.closest("[data-route='/checkout']");
  if (checkoutRouteLink) {
    event.preventDefault();
    history.pushState({ checkout: true }, "", "/checkout");
    renderCheckoutPage();
    window.scrollTo({ top: 0 });
    return;
  }

  const termsRouteLink = event.target.closest("[data-route='/terms']");
  if (termsRouteLink) {
    event.preventDefault();
    history.pushState({ terms: true }, "", "/terms");
    renderTermsPage();
    window.scrollTo({ top: 0 });
    return;
  }

  const profileRouteLink = event.target.closest("[data-route='/profile']");
  if (profileRouteLink) {
    event.preventDefault();
    history.pushState({ profile: true }, "", "/profile");
    renderProfilePage();
    window.scrollTo({ top: 0 });
    return;
  }

  const payButton = event.target.closest(".pay-button");
  if (payButton) {
    startMockPayment();
    return;
  }

  const walletPayButton = event.target.closest(".wallet-pay-button");
  if (walletPayButton) {
    startMockPayment();
    return;
  }

  const validationLink = event.target.closest(".validation-link");
  if (validationLink) {
    const target = document.querySelector(validationLink.dataset.focusTarget);
    if (!target) return;

    if (target.classList.contains("cart-button")) {
      openCart();
      return;
    }

    target.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => {
      target.focus();
    }, 180);
    return;
  }

  const detailCart = event.target.closest(".detail-cart");
  if (!detailCart) return;

  addToCart(detailCart.dataset.product);
  detailCart.textContent = "Added";

  window.setTimeout(() => {
    detailCart.textContent = "Add to cart";
  }, 900);
});

document.addEventListener("change", (event) => {
  const modeInput = event.target.closest("input[name='checkout-mode']");
  if (modeInput) {
    saveStoredCheckout({ mode: modeInput.value });
    document.querySelectorAll(".mode-option").forEach((option) => {
      option.classList.toggle("active", option.contains(modeInput));
    });

    const passwordBlock = document.querySelector(".account-password");
    if (passwordBlock) {
      passwordBlock.hidden = modeInput.value !== "account";
    }
    const isAccountMode = modeInput.value === "account";

    updatePayButtonState();
    return;
  }

  const paymentInput = event.target.closest("input[name='payment-method']");
  if (paymentInput) {
    saveStoredCheckout({ paymentMethod: paymentInput.value });
    document.querySelectorAll(".payment-method").forEach((option) => {
      option.classList.toggle("active", option.contains(paymentInput));
    });

    document.querySelectorAll(".payment-fields").forEach((fields) => {
      const isActive = fields.dataset.paymentFields === paymentInput.value;
      fields.hidden = !isActive;
      fields.classList.toggle("active", isActive);
    });
    updatePayButtonState();
    return;
  }

  if (event.target.id === "termsAccepted") {
    saveStoredCheckout({ termsAccepted: event.target.checked });
    updatePayButtonState();
  }
});

document.addEventListener("input", (event) => {
  const field = event.target.closest("[data-checkout-field]");
  if (!field) return;

  saveStoredCheckout({ [field.dataset.checkoutField]: field.value });

  if (field.dataset.checkoutField === "email") {
    const loginValue = document.querySelector(".login-value");
    if (loginValue) {
      loginValue.textContent = field.value || "Укажите эл. почту выше";
    }
  }

  updatePayButtonState();
});

document.addEventListener("submit", (event) => {
  const profileForm = event.target.closest("#profileForm");
  if (!profileForm) return;

  event.preventDefault();
  const email = document.querySelector("#profileEmail")?.value.trim();
  const password = document.querySelector("#profilePassword")?.value;
  if (!email || !password) {
    const messageNode = document.querySelector("#profileMessage");
    if (messageNode) messageNode.textContent = "Введите email и пароль.";
    return;
  }

  loadProfileOrders(email, password);
});

document.addEventListener("change", (event) => {
  const field = event.target.closest("select[data-checkout-field]");
  if (!field) return;

  saveStoredCheckout({ [field.dataset.checkoutField]: field.value });
  updatePayButtonState();
});

window.addEventListener("popstate", () => {
  if (window.location.pathname === "/") {
    renderHomePage();
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: history.state?.scrollY || 0 });
    });
    return;
  }

  routeFromLocation();
});

cartButton.addEventListener("click", openCart);
closeCartButton.addEventListener("click", closeCart);
cartOverlay.addEventListener("click", closeCart);
checkoutButton.addEventListener("click", () => {
  if (checkoutButton.disabled) return;

  history.pushState({ checkout: true }, "", "/checkout");
  renderCheckoutPage();
  window.scrollTo({ top: 0 });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && cartPanel.getAttribute("aria-hidden") === "false") {
    closeCart();
  }
});

async function initStorefront() {
  try {
    await loadProducts();
  } catch (error) {
    console.error(error);
  }

  restoreCart();
  bindHomeEvents();
  renderProducts();
  setBrandLink(window.location.pathname !== "/");
  renderCart();
  routeFromLocation();
}

initStorefront();
