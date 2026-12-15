const productList = document.querySelector("#admin-product-list");
const ordersList = document.querySelector("#admin-orders-list");
const inquiriesList = document.querySelector("#admin-inquiries-list");
const editor = document.querySelector("#product-editor");
const productForm = document.querySelector("#product-form");
const editorTitle = document.querySelector("#product-editor-title");
const feedback = document.querySelector("#admin-feedback");
const adminSearch = document.querySelector("#admin-search");

let shoes = [];
let orders = [];
let inquiries = [];

function formatPrice(price) {
  return `${new Intl.NumberFormat("hu-HU").format(Number(price) || 0)} Ft`;
}

function showFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.classList.remove("hidden");
  feedback.classList.toggle("is-error", isError);
}

async function adminRequest(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: options.body ? { "Content-Type": "application/json", ...options.headers } : options.headers
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "A művelet nem sikerült.");
  return payload;
}

async function loadDashboard() {
  const [stats, shoesData, ordersData, inquiriesData] = await Promise.all([
    adminRequest("/api/admin/stats"),
    adminRequest("/api/shoes"),
    adminRequest("/api/orders"),
    adminRequest("/api/inquiries")
  ]);

  shoes = shoesData;
  orders = ordersData.orders || [];
  inquiries = inquiriesData.inquiries || [];

  renderStats(stats);
  renderProducts();
  renderOrders();
  renderInquiries();
}

function renderStats(stats) {
  document.querySelector("#kpi-revenue").textContent = formatPrice(stats.totalRevenue);
  document.querySelector("#kpi-orders-total").textContent = `${stats.orderCount} leadott rendelésből`;
  document.querySelector("#kpi-active-orders").textContent = stats.activeOrders;
  document.querySelector("#kpi-low-stock").textContent = `${stats.lowStockShoes} alacsony`;
  document.querySelector("#kpi-total-shoes").textContent = `${stats.totalShoes} aktív modell`;
  document.querySelector("#kpi-open-inquiries").textContent = stats.openInquiries;
  document.querySelector("#kpi-subscribers").textContent = `${stats.subscriberCount} hírlevél feliratkozó`;
}

function renderProducts() {
  const q = (adminSearch?.value || "").trim().toLowerCase();
  const visible = shoes.filter((s) =>
    `${s.name} ${s.brand} ${s.category} ${s.sku || ""}`.toLowerCase().includes(q)
  );

  productList.replaceChildren();
  for (const shoe of visible) {
    const row = document.createElement("tr");

    const modelCell = document.createElement("td");
    const strongName = document.createElement("strong");
    strongName.textContent = shoe.name;
    const skuSub = document.createElement("div");
    skuSub.className = "table-subtext";
    skuSub.textContent = shoe.sku || `ID: ${shoe.id}`;
    modelCell.append(strongName, skuSub);

    const brandCell = document.createElement("td");
    brandCell.textContent = shoe.brand;

    const catCell = document.createElement("td");
    catCell.textContent = shoe.category;

    const stockCell = document.createElement("td");
    const stockBadge = document.createElement("span");
    const stock = shoe.stock ?? 0;
    stockBadge.className = `stock-pill ${stock <= 0 ? "out" : stock <= 5 ? "low" : "in"}`;
    stockBadge.textContent = `${stock} pár`;
    stockCell.append(stockBadge);

    const priceCell = document.createElement("td");
    priceCell.textContent = formatPrice(shoe.price);

    const actions = document.createElement("td");
    const editButton = document.createElement("button");
    editButton.className = "table-action";
    editButton.type = "button";
    editButton.textContent = "Szerkesztés";
    editButton.addEventListener("click", () => editProduct(shoe));

    const deleteButton = document.createElement("button");
    deleteButton.className = "table-action danger-action";
    deleteButton.type = "button";
    deleteButton.textContent = "Törlés";
    deleteButton.addEventListener("click", () => deleteProduct(shoe));
    actions.append(editButton, deleteButton);

    row.append(modelCell, brandCell, catCell, stockCell, priceCell, actions);
    productList.append(row);
  }
}

function renderOrders() {
  ordersList.replaceChildren();
  if (!orders.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.textContent = "Még nem érkezett rendelés.";
    row.append(cell);
    ordersList.append(row);
    return;
  }

  for (const order of orders) {
    const row = document.createElement("tr");

    const numCell = document.createElement("td");
    const numStrong = document.createElement("strong");
    numStrong.textContent = order.orderNumber;
    const dateSub = document.createElement("div");
    dateSub.className = "table-subtext";
    dateSub.textContent = new Date(order.createdAt).toLocaleString("hu-HU");
    numCell.append(numStrong, dateSub);

    const custCell = document.createElement("td");
    const custName = document.createElement("strong");
    custName.textContent = order.customerName;
    const custEmail = document.createElement("div");
    custEmail.className = "table-subtext";
    custEmail.textContent = `${order.customerEmail} • ${order.shippingPostal} ${order.shippingCity} ${order.shippingAddress}`;
    custCell.append(custName, custEmail);

    const itemsCell = document.createElement("td");
    itemsCell.textContent = order.items.map((i) => `${i.shoeName} (EU ${i.size}) × ${i.quantity}`).join(", ");

    const shipCell = document.createElement("td");
    shipCell.textContent = `${order.shippingMethod} / ${order.paymentMethod}`;

    const totalCell = document.createElement("td");
    const totalStrong = document.createElement("strong");
    totalStrong.textContent = formatPrice(order.total);
    totalCell.append(totalStrong);

    const statusCell = document.createElement("td");
    const select = document.createElement("select");
    select.className = "status-select";
    for (const status of ["Új", "Feldolgozás alatt", "Kiszállítás alatt", "Teljesítve", "Törölve"]) {
      const opt = document.createElement("option");
      opt.value = status;
      opt.textContent = status;
      opt.selected = order.status === status;
      select.append(opt);
    }
    select.addEventListener("change", async () => {
      try {
        await adminRequest(`/api/orders/${order.id}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: select.value })
        });
        showFeedback(`A(z) ${order.orderNumber} rendelés állapota frissült: ${select.value}`);
        await loadDashboard();
      } catch (error) {
        showFeedback(error.message, true);
      }
    });
    statusCell.append(select);

    row.append(numCell, custCell, itemsCell, shipCell, totalCell, statusCell);
    ordersList.append(row);
  }
}

function renderInquiries() {
  inquiriesList.replaceChildren();
  if (!inquiries.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 5;
    cell.textContent = "Még nincs beérkezett ajánlatkérés.";
    row.append(cell);
    inquiriesList.append(row);
    return;
  }

  for (const inquiry of inquiries) {
    const row = document.createElement("tr");

    const idCell = document.createElement("td");
    idCell.textContent = `#${inquiry.id}`;

    const senderCell = document.createElement("td");
    const senderName = document.createElement("strong");
    senderName.textContent = inquiry.name;
    const senderEmail = document.createElement("div");
    senderEmail.className = "table-subtext";
    senderEmail.textContent = inquiry.email;
    senderCell.append(senderName, senderEmail);

    const topicCell = document.createElement("td");
    topicCell.textContent = inquiry.company ? `${inquiry.topic} (${inquiry.company})` : inquiry.topic;

    const msgCell = document.createElement("td");
    msgCell.textContent = inquiry.message;

    const statusCell = document.createElement("td");
    const select = document.createElement("select");
    select.className = "status-select";
    for (const status of ["Új", "Folyamatban", "Megválaszolva"]) {
      const opt = document.createElement("option");
      opt.value = status;
      opt.textContent = status;
      opt.selected = inquiry.status === status;
      select.append(opt);
    }
    select.addEventListener("change", async () => {
      try {
        await adminRequest(`/api/inquiries/${inquiry.id}`, {
          method: "PATCH",
          body: JSON.stringify({ status: select.value })
        });
        showFeedback(`A(z) #${inquiry.id} ajánlatkérés állapota frissült.`);
        await loadDashboard();
      } catch (error) {
        showFeedback(error.message, true);
      }
    });
    statusCell.append(select);

    row.append(idCell, senderCell, topicCell, msgCell, statusCell);
    inquiriesList.append(row);
  }
}

function editProduct(shoe) {
  productForm.elements.id.value = shoe.id;
  productForm.elements.name.value = shoe.name;
  productForm.elements.brand.value = shoe.brand;
  productForm.elements.category.value = shoe.category;
  productForm.elements.gender.value = shoe.gender || "";
  productForm.elements.price.value = shoe.price;
  productForm.elements.oldPrice.value = shoe.oldPrice ?? "";
  productForm.elements.sku.value = shoe.sku ?? "";
  productForm.elements.stock.value = shoe.stock ?? 15;
  productForm.elements.weightG.value = shoe.weightG ?? 270;
  productForm.elements.dropMm.value = shoe.dropMm ?? 8;
  productForm.elements.surface.value = shoe.surface ?? "Aszfalt";
  productForm.elements.cushioning.value = shoe.cushioning ?? "Kiegyensúlyozott";
  productForm.elements.badge.value = shoe.badge ?? "";
  productForm.elements.image.value = shoe.image || "";
  productForm.elements.description.value = shoe.description || "";
  editorTitle.textContent = "Termék szerkesztése";
  editor.classList.remove("hidden");
  productForm.elements.name.focus();
}

async function deleteProduct(shoe) {
  if (!window.confirm(`Biztosan törlöd a(z) ${shoe.name} terméket?`)) return;
  try {
    await adminRequest(`/api/shoes/${encodeURIComponent(shoe.id)}`, { method: "DELETE" });
    await loadDashboard();
    showFeedback("A termék sikeresen törölve.");
  } catch (error) {
    showFeedback(error.message, true);
  }
}

function downloadCsv(filename, headers, rows) {
  const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
  const lines = [headers.map(escapeCsv).join(","), ...rows.map((r) => r.map(escapeCsv).join(","))];
  const blob = new Blob([`\uFEFF${lines.join("\n")}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

document.querySelectorAll("[data-admin-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.adminTab;
    document.querySelectorAll("[data-admin-tab]").forEach((b) => {
      const isActive = b === tab;
      b.classList.toggle("active", isActive);
      b.setAttribute("aria-selected", String(isActive));
    });
    document.querySelector("#tab-catalog").classList.toggle("hidden", target !== "catalog");
    document.querySelector("#tab-orders").classList.toggle("hidden", target !== "orders");
    document.querySelector("#tab-inquiries").classList.toggle("hidden", target !== "inquiries");
  });
});

adminSearch?.addEventListener("input", renderProducts);

document.querySelector("#export-csv-button")?.addEventListener("click", () => {
  downloadCsv(
    "stridelab-katalogus.csv",
    ["ID", "SKU", "Modell", "Márka", "Kategória", "Ár (Ft)", "Eredeti ár", "Készlet", "Értékelés"],
    shoes.map((s) => [s.id, s.sku, s.name, s.brand, s.category, s.price, s.oldPrice ?? "", s.stock, s.rating])
  );
});

document.querySelector("#export-orders-csv")?.addEventListener("click", () => {
  downloadCsv(
    "stridelab-rendelesek.csv",
    ["Rendelésszám", "Dátum", "Vásárló", "E-mail", "Város", "Cím", "Végösszeg", "Státusz"],
    orders.map((o) => [o.orderNumber, o.createdAt, o.customerName, o.customerEmail, o.shippingCity, o.shippingAddress, o.total, o.status])
  );
});

document.querySelector("#new-product-button").addEventListener("click", () => {
  productForm.reset();
  productForm.elements.id.value = "";
  productForm.elements.stock.value = 15;
  productForm.elements.weightG.value = 270;
  productForm.elements.dropMm.value = 8;
  productForm.elements.surface.value = "Aszfalt";
  productForm.elements.cushioning.value = "Kiegyensúlyozott";
  editorTitle.textContent = "Új termék";
  editor.classList.remove("hidden");
  productForm.elements.name.focus();
});

document.querySelector("#cancel-edit-button").addEventListener("click", () => {
  editor.classList.add("hidden");
  productForm.reset();
});

productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = new FormData(productForm);
  const oldPrice = values.get("oldPrice");
  const payload = {
    name: values.get("name").trim(),
    brand: values.get("brand").trim(),
    category: values.get("category").trim(),
    gender: values.get("gender").trim(),
    price: Number(values.get("price")),
    oldPrice: oldPrice ? Number(oldPrice) : null,
    sku: values.get("sku").trim(),
    stock: Number(values.get("stock") || 0),
    weightG: Number(values.get("weightG") || 270),
    dropMm: Number(values.get("dropMm") || 8),
    surface: values.get("surface").trim() || "Aszfalt",
    cushioning: values.get("cushioning").trim() || "Kiegyensúlyozott",
    badge: values.get("badge").trim(),
    image: values.get("image").trim(),
    description: values.get("description").trim()
  };
  const id = values.get("id");
  try {
    await adminRequest(id ? `/api/shoes/${encodeURIComponent(id)}` : "/api/shoes", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });
    editor.classList.add("hidden");
    productForm.reset();
    await loadDashboard();
    showFeedback(id ? "A termék adatai frissültek." : "Az új termék létrejött.");
  } catch (error) {
    showFeedback(error.message, true);
  }
});

document.querySelector("#logout-button").addEventListener("click", signOut);

authRequest("/api/auth/me").then(({ user }) => {
  if (!user || user.role !== "admin") {
    window.location.replace(user ? "/account" : "/login?next=%2Fadmin");
    return;
  }
  return loadDashboard();
}).catch((error) => showFeedback(error.message, true));
