const DATA_URL = "./data/prices.json";
const STORAGE_KEY = "my_stock_portfolio_v1";

const DEFAULT_PORTFOLIO = [
  { symbol: "ACB", cost: 24.8, qty: 1000 },
  { symbol: "TCB", cost: 23.5, qty: 1000 },
  { symbol: "FPT", cost: 145.0, qty: 200 },
  { symbol: "VPB", cost: 19.2, qty: 1500 }
];

let portfolio = loadPortfolio();
let latestMarket = {};

function loadPortfolio() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.warn("Lỗi đọc localStorage:", e);
  }
  return DEFAULT_PORTFOLIO;
}

function savePortfolio() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(portfolio));
}

function formatVND(value) {
  return Math.round(value).toLocaleString("vi-VN");
}

function getColorClass(last, ref) {
  if (!Number.isFinite(last) || !Number.isFinite(ref)) return "";
  if (last > ref) return "up";
  if (last < ref) return "down";
  return "ref";
}

function renderTable() {
  const tbody = document.getElementById("portfolio-body");
  tbody.innerHTML = "";

  let totalCostValue = 0;
  let totalMarketValue = 0;

  portfolio.forEach((item, idx) => {
    const info = latestMarket[item.symbol] || {};
    const ref = Number.isFinite(info.ref) ? info.ref : item.cost;
    const last = Number.isFinite(info.last) ? info.last : item.cost;
    const changePct = ref > 0 ? ((last - ref) / ref) * 100 : 0;

    // Đơn vị giá trên bảng điện Việt Nam thường tính theo nghìn đồng (VD: 25.4 = 25,400đ)
    const costValue = item.cost * 1000 * item.qty;
    const marketValue = last * 1000 * item.qty;
    const pnl = marketValue - costValue;
    const pnlPct = costValue > 0 ? (pnl / costValue) * 100 : 0;

    totalCostValue += costValue;
    totalMarketValue += marketValue;

    const priceClass = getColorClass(last, ref);
    const pnlClass = pnl > 0 ? "up" : pnl < 0 ? "down" : "";

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${item.symbol}</td>
      <td>${ref.toFixed(2)}</td>
      <td class="${priceClass}">${last.toFixed(2)}</td>
      <td class="${priceClass}">${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%</td>
      <td><input type="number" step="0.01" value="${item.cost}" data-idx="${idx}" data-field="cost" /></td>
      <td><input type="number" step="1" value="${item.qty}" data-idx="${idx}" data-field="qty" /></td>
      <td>${formatVND(marketValue)}</td>
      <td class="${pnlClass}">${pnl >= 0 ? "+" : ""}${formatVND(pnl)}</td>
      <td class="${pnlClass}">${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%</td>
    `;
    tbody.appendChild(tr);
  });

  const totalPnl = totalMarketValue - totalCostValue;
  const totalPnlPct = totalCostValue > 0 ? (totalPnl / totalCostValue) * 100 : 0;
  const totalClass = totalPnl > 0 ? "up" : totalPnl < 0 ? "down" : "";

  document.getElementById("total-value").textContent = formatVND(totalMarketValue);
  const totalPnlEl = document.getElementById("total-pnl");
  totalPnlEl.textContent = `${totalPnl >= 0 ? "+" : ""}${formatVND(totalPnl)}`;
  totalPnlEl.className = totalClass;

  const totalPctEl = document.getElementById("total-pnl-pct");
  totalPctEl.textContent = `${totalPnlPct >= 0 ? "+" : ""}${totalPnlPct.toFixed(2)}%`;
  totalPctEl.className = totalClass;

  tbody.querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", (e) => {
      const idx = Number(e.target.dataset.idx);
      const field = e.target.dataset.field;
      const val = Number(e.target.value);
      if (Number.isFinite(val) && val >= 0) {
        portfolio[idx][field] = val;
        savePortfolio();
        renderTable();
      }
    });
  });
}

async function fetchPrices() {
  const badge = document.getElementById("market-badge");
  const updatedEl = document.getElementById("last-updated");

  try {
    const res = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();

    latestMarket = payload.items || {};
    const status = payload.market_status || "unknown";
    badge.textContent = status === "open" ? "Đang giao dịch" : "Ngoài giờ / Tạm dừng";
    badge.className = `badge ${status === "open" ? "open" : "closed"}`;

    if (payload.updated_at) {
      const dt = new Date(payload.updated_at);
      updatedEl.textContent = `Cập nhật: ${dt.toLocaleString("vi-VN")}`;
    }
    renderTable();
  } catch (err) {
    console.error("Lỗi tải bảng giá:", err);
    badge.textContent = "Lỗi kết nối dữ liệu";
    badge.className = "badge closed";
  }
}

document.getElementById("add-symbol-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const symbol = document.getElementById("new-symbol").value.trim().toUpperCase();
  const cost = Number(document.getElementById("new-cost").value);
  const qty = Number(document.getElementById("new-qty").value);

  if (!symbol || !Number.isFinite(cost) || !Number.isFinite(qty)) return;

  const existing = portfolio.find((p) => p.symbol === symbol);
  if (existing) {
    existing.cost = cost;
    existing.qty = qty;
  } else {
    portfolio.push({ symbol, cost, qty });
  }
  savePortfolio();
  renderTable();
  e.target.reset();
});

document.getElementById("refresh-btn").addEventListener("click", fetchPrices);

renderTable();
fetchPrices();
setInterval(fetchPrices, 15000); // Tự làm mới giao diện mỗi 15 giây
