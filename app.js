// Telegram Web Apps API is optional, so the app also opens in a regular browser.
const telegram = window.Telegram?.WebApp;
if (telegram) {
  telegram.ready();
  telegram.expand();
  telegram.setHeaderColor?.("#0b1b22");
  telegram.setBackgroundColor?.("#07151b");
}

const SAVE_KEY = "clickerTycoonSaveV1";
const HOUR = 60 * 60 * 1000;
const STORAGE_CAP = 3 * HOUR;
const EMPLOYEES = [
  { id: "intern", name: "Стажер", emoji: "🧑‍💻", hirePrice: 300, hourly: 18 },
  { id: "barista", name: "Менеджер", emoji: "👩‍💼", hirePrice: 550, hourly: 32 },
  { id: "marketer", name: "Маркетолог", emoji: "🧑‍🎨", hirePrice: 950, hourly: 55 },
  { id: "analyst", name: "Аналітик", emoji: "🧑‍🔬", hirePrice: 1500, hourly: 90 },
  { id: "lead", name: "Тімлід", emoji: "🧑‍🚀", hirePrice: 2400, hourly: 150 },
  { id: "director", name: "Директор", emoji: "🧑‍⚖️", hirePrice: 3800, hourly: 240 },
];
const MOCK_PLAYERS = [
  { name: "GoldFox", avatar: "GF", wealth: 12800 },
  { name: "Mira", avatar: "MI", wealth: 8300 },
  { name: "Denys", avatar: "DE", wealth: 4600 },
  { name: "PixelBoss", avatar: "PB", wealth: 2100 },
  { name: "Luna", avatar: "LU", wealth: 800 },
];

const state = loadState();
const byId = (id) => document.getElementById(id);
let toastTimer;
let renderTimer;
let totalFarmReady = 0;

function freshState() {
  return {
    balance: 85, totalEarned: 0, clickIncome: 3, passivePerMinute: 0, passiveLastAt: Date.now(),
    equipmentLevel: 2, passiveLevel: 0,
    employees: EMPLOYEES.map(() => ({ hired: false, level: 0, lastCollectedAt: Date.now() })),
    lastBonusAt: 0,
  };
}

function loadState() {
  const initial = freshState();
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!saved || !Number.isFinite(saved.balance)) return initial;
    // Migrate the previous simple clicker save without losing balance or click upgrades.
    const oldEmployees = saved.employees;
    const employees = EMPLOYEES.map((_, index) => {
      const employee = oldEmployees?.[index];
      if (employee) return { hired: Boolean(employee.hired), level: Number(employee.level) || 0, lastCollectedAt: Number(employee.lastCollectedAt) || Date.now() };
      if (!oldEmployees && index === 0 && saved.workerCount > 0) return { hired: true, level: 1, lastCollectedAt: Date.now() };
      return { hired: false, level: 0, lastCollectedAt: Date.now() };
    });
    const oldPassive = Number(saved.passivePerMinute ?? saved.passiveIncome ?? 0);
    return {
      ...initial, ...saved,
      balance: Math.max(0, Math.floor(saved.balance)),
      clickIncome: Math.max(1, Number(saved.clickIncome) || initial.clickIncome),
      equipmentLevel: Math.max(0, Number(saved.equipmentLevel ?? saved.equipmentCount) || 0),
      passivePerMinute: saved.passivePerMinute !== undefined ? oldPassive : Math.min(5, Math.floor(oldPassive / 60)),
      passiveLevel: Number(saved.passiveLevel) || 0,
      passiveLastAt: Number(saved.passiveLastAt) || Date.now(),
      employees,
    };
  } catch (error) {
    console.warn("Не вдалося завантажити збереження гри.", error);
    return initial;
  }
}

function saveState() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }
  catch { showToast("Не вдалося зберегти прогрес на цьому пристрої."); }
}

function priceFor(base, level, multiplier) { return Math.round(base * multiplier ** level); }
function employeeIncome(definition, employee) { return Math.round(definition.hourly * 1.4 ** Math.max(0, employee.level - 1)); }
function accruedFor(definition, employee, now = Date.now()) {
  if (!employee.hired) return 0;
  const elapsed = Math.min(Math.max(0, now - employee.lastCollectedAt), STORAGE_CAP);
  return Math.floor((elapsed / HOUR) * employeeIncome(definition, employee));
}
function cycleRemaining(employee, now = Date.now()) {
  if (!employee.hired) return HOUR;
  const elapsed = Math.max(0, now - employee.lastCollectedAt);
  if (elapsed >= STORAGE_CAP) return 0;
  return HOUR - (elapsed % HOUR);
}
function fmtTime(ms) {
  if (ms <= 0) return "ліміт накопичення";
  const seconds = Math.ceil(ms / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
}
function fmt(value) { return Math.floor(value).toLocaleString("uk-UA"); }
function totalReady(now = Date.now()) { return EMPLOYEES.reduce((sum, definition, index) => sum + accruedFor(definition, state.employees[index], now), 0); }
function settlePassive(now = Date.now()) {
  const last = Number(state.passiveLastAt) || now;
  const elapsed = Math.min(Math.max(0, now - last), STORAGE_CAP);
  const minutes = Math.floor(elapsed / 60000);
  if (minutes > 0 && state.passivePerMinute > 0) {
    const amount = minutes * state.passivePerMinute;
    state.balance += amount;
    state.totalEarned += amount;
  }
  state.passiveLastAt = elapsed >= STORAGE_CAP ? now : last + minutes * 60000;
  return minutes > 0;
}
function leagueFor(position) {
  if (position === 1) return "Магнат";
  if (position <= 3) return "Підприємець";
  if (position <= 5) return "Власник";
  return "Новачок";
}

function render() {
  const now = Date.now();
  if (settlePassive(now)) saveState();
  totalFarmReady = totalReady(now);
  byId("balance").textContent = fmt(state.balance);
  byId("shop-balance").textContent = fmt(state.balance);
  byId("farm-balance").textContent = fmt(state.balance);
  byId("click-income").textContent = fmt(state.clickIncome);
  byId("click-hint").textContent = fmt(state.clickIncome);
  byId("passive-income").textContent = fmt(state.passivePerMinute);
  byId("equipment-count").textContent = state.equipmentLevel;
  byId("passive-count").textContent = state.passiveLevel;
  byId("equipment-price").textContent = `${fmt(priceFor(80, state.equipmentLevel, 1.55))} ₵`;
  byId("passive-price").textContent = `${fmt(priceFor(450, state.passiveLevel, 1.45))} ₵`;
  byId("farm-total").textContent = fmt(totalFarmReady);
  byId("farm-dot").hidden = totalFarmReady < 1;
  byId("collect-all").disabled = totalFarmReady < 1;
  renderEmployeeShop();
  renderFarm(now);
  renderRanking();
  renderBonus();
}

function renderEmployeeShop() {
  byId("employee-shop").innerHTML = EMPLOYEES.map((definition, index) => {
    const employee = state.employees[index];
    const hirePrice = definition.hirePrice;
    const upgradePrice = priceFor(Math.max(150, Math.round(hirePrice * .7)), Math.max(0, employee.level - 1), 1.4);
    const actionPrice = employee.hired ? upgradePrice : hirePrice;
    const actionText = employee.hired ? "Покращити" : "Найняти";
    const detail = employee.hired ? `Рівень ${employee.level} · ${fmt(employeeIncome(definition, employee))} / год` : `Буде приносити ${fmt(definition.hourly)} / год`;
    return `<article class="shop-employee ${employee.hired ? "hired" : ""}"><span class="worker-avatar">${definition.emoji}</span><div class="worker-copy"><b>${definition.name}</b><small>${detail}</small></div><div class="worker-buy"><small>${fmt(actionPrice)} ₵</small><button data-employee="${index}" type="button">${actionText}</button></div></article>`;
  }).join("");
}

function renderFarm(now) {
  byId("farm-grid").innerHTML = EMPLOYEES.map((definition, index) => {
    const employee = state.employees[index];
    if (!employee.hired) return `<article class="farm-card locked"><div class="farm-card-head"><span class="worker-avatar">🔒</span><div><b>Вільна посада</b><small>${definition.name}</small></div></div><p class="locked-copy">Найми працівника, щоб він почав заробляти.</p><button class="secondary-button" data-hire-from-farm="${index}" type="button">Найняти за ${fmt(definition.hirePrice)} ₵</button></article>`;
    const balance = accruedFor(definition, employee, now);
    const cycle = cycleRemaining(employee, now);
    const progress = Math.min(100, (Math.min(now - employee.lastCollectedAt, STORAGE_CAP) / STORAGE_CAP) * 100);
    return `<article class="farm-card"><div class="farm-card-head"><span class="worker-avatar">${definition.emoji}</span><div><b>${definition.name}</b><small>Рівень ${employee.level}</small></div><span class="level-chip">LVL ${employee.level}</span></div><div class="farm-earnings"><div><small>ДОХІД / ГОД</small><b>${fmt(employeeIncome(definition, employee))} ₵</b></div><div class="farm-stored"><small>ДО ЗБОРУ</small><b>${fmt(balance)} ₵</b></div></div><div class="timer-line"><span>Наступна монета</span><b>${fmtTime(cycle)}</b></div><div class="progress-track"><i style="width:${progress}%"></i></div><button class="collect-button" data-collect="${index}" type="button" ${balance < 1 ? "disabled" : ""}>${balance > 0 ? `Забрати ${fmt(balance)} ₵` : "Ще накопичується"}</button></article>`;
  }).join("");
}

function renderRanking() {
  const me = { name: telegram?.initDataUnsafe?.user?.username || telegram?.initDataUnsafe?.user?.first_name || "Ти", avatar: "Я", wealth: state.balance, isMe: true };
  const players = [...MOCK_PLAYERS, me].sort((a, b) => b.wealth - a.wealth);
  const position = players.findIndex((player) => player.isMe) + 1;
  byId("player-rank").textContent = `#${position}`;
  byId("player-league").textContent = leagueFor(position);
  byId("ranking-list").innerHTML = players.map((player, index) => `<article class="rank-row ${player.isMe ? "is-me" : ""}"><span class="rank-number">${index + 1}</span><span class="rank-avatar">${player.avatar}</span><span class="rank-name"><b>${escapeHtml(player.name)}</b><small>${leagueFor(index + 1)}</small></span><b class="rank-cash">${fmt(player.wealth)} ₵</b></article>`).join("");
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;", "'":"&#39;" }[c])); }

function renderBonus() {
  const ready = Date.now() - state.lastBonusAt >= 24 * HOUR;
  byId("daily-bonus").disabled = !ready;
  byId("daily-bonus").classList.toggle("claimed", !ready);
  byId("bonus-label").textContent = ready ? "Бонус дня +100" : "Бонус отримано";
}
function showToast(message) {
  const toast = byId("toast"); toast.textContent = message; toast.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}
function switchScreen(name) {
  document.querySelectorAll(".screen").forEach((screen) => { const active = screen.id === `${name}-screen`; screen.hidden = !active; screen.classList.toggle("active", active); });
  document.querySelectorAll(".nav-button").forEach((button) => button.classList.toggle("active", button.dataset.screen === name));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function popNumber(event) {
  const bounds = event.currentTarget.getBoundingClientRect();
  const pop = document.createElement("span"); pop.className = "floating-number"; pop.textContent = `+${fmt(state.clickIncome)} ₵`;
  pop.style.left = `${event.clientX ? event.clientX - bounds.left : bounds.width / 2}px`;
  pop.style.top = `${event.clientY ? event.clientY - bounds.top : bounds.height / 3}px`;
  byId("float-layer").append(pop); setTimeout(() => pop.remove(), 850);
}
function buyEmployee(index) {
  const definition = EMPLOYEES[index]; const employee = state.employees[index];
  if (employee.hired) {
    const price = priceFor(Math.max(150, Math.round(definition.hirePrice * .7)), Math.max(0, employee.level - 1), 1.4);
    // Settle pending coins at the old rate before advancing the worker's level.
    const pending = accruedFor(definition, employee);
    state.balance += pending;
    state.totalEarned += pending;
    if (state.balance < price) { saveState(); render(); return showToast(`Для покращення потрібно ще ${fmt(price - state.balance)} монет.`); }
    state.balance -= price;
    employee.level += 1; employee.lastCollectedAt = Date.now();
    showToast(`${definition.name}: рівень підвищено до ${employee.level}!`);
  } else {
    if (state.balance < definition.hirePrice) return showToast(`Для найму потрібно ще ${fmt(definition.hirePrice - state.balance)} монет.`);
    state.balance -= definition.hirePrice; employee.hired = true; employee.level = 1; employee.lastCollectedAt = Date.now();
    showToast(`${definition.name} приєднався до команди!`);
  }
  saveState(); render();
}
function collectEmployee(index) {
  const definition = EMPLOYEES[index]; const employee = state.employees[index];
  const amount = accruedFor(definition, employee);
  if (amount < 1) return showToast("Працівник ще накопичує монети.");
  state.balance += amount; state.totalEarned += amount; employee.lastCollectedAt = Date.now();
  saveState(); render(); showToast(`Зібрано ${fmt(amount)} монет від працівника.`);
}

byId("earn-button").addEventListener("click", (event) => { state.balance += state.clickIncome; state.totalEarned += state.clickIncome; saveState(); render(); popNumber(event); });
byId("buy-equipment").addEventListener("click", () => {
  const price = priceFor(80, state.equipmentLevel, 1.55);
  if (state.balance < price) return showToast(`Для обладнання потрібно ще ${fmt(price - state.balance)} монет.`);
  state.balance -= price; state.equipmentLevel += 1; state.clickIncome += 1; saveState(); render(); showToast("Обладнання покращено: +1 монета за клік.");
});
byId("buy-passive").addEventListener("click", () => {
  const price = priceFor(450, state.passiveLevel, 1.45);
  if (state.balance < price) return showToast(`Для автоматизації потрібно ще ${fmt(price - state.balance)} монет.`);
  state.balance -= price; state.passiveLevel += 1; state.passivePerMinute += 1; state.passiveLastAt = Date.now(); saveState(); render(); showToast("Автоматизацію покращено: +1 монета за хвилину.");
});
byId("employee-shop").addEventListener("click", (event) => { const button = event.target.closest("[data-employee]"); if (button) buyEmployee(Number(button.dataset.employee)); });
byId("farm-grid").addEventListener("click", (event) => {
  const collect = event.target.closest("[data-collect]"); const hire = event.target.closest("[data-hire-from-farm]");
  if (collect) collectEmployee(Number(collect.dataset.collect));
  if (hire) { const index = Number(hire.dataset.hireFromFarm); if (state.balance < EMPLOYEES[index].hirePrice) switchScreen("shop"); else { buyEmployee(index); switchScreen("farm"); } }
});
byId("collect-all").addEventListener("click", () => {
  let total = 0; const now = Date.now();
  EMPLOYEES.forEach((definition, index) => { const employee = state.employees[index]; const amount = accruedFor(definition, employee, now); if (amount > 0) { total += amount; employee.lastCollectedAt = now; } });
  if (!total) return; state.balance += total; state.totalEarned += total; saveState(); render(); showToast(`Зібрано ${fmt(total)} монет з усієї ферми.`);
});
byId("daily-bonus").addEventListener("click", () => { if (Date.now() - state.lastBonusAt < 24 * HOUR) return; state.lastBonusAt = Date.now(); state.balance += 100; state.totalEarned += 100; saveState(); render(); showToast("Щоденний бонус: +100 монет!"); });
document.querySelectorAll(".nav-button").forEach((button) => button.addEventListener("click", () => switchScreen(button.dataset.screen)));
document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => switchScreen(button.dataset.go)));
byId("reset-button").addEventListener("click", () => {
  const reset = () => { Object.assign(state, freshState()); saveState(); render(); switchScreen("game"); showToast("Прогрес скинуто."); };
  if (telegram?.showConfirm) telegram.showConfirm("Скинути баланс, працівників та рівні?", (ok) => { if (ok) reset(); });
  else if (window.confirm("Скинути баланс, працівників та рівні?")) reset();
});

if (telegram?.initDataUnsafe?.user?.first_name) byId("welcome-text").textContent = `Привіт, ${telegram.initDataUnsafe.user.first_name}`;
telegram?.onEvent?.("themeChanged", () => { telegram.setBackgroundColor?.("#07151b"); });
window.addEventListener("focus", render);
document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
saveState(); render();
renderTimer = setInterval(render, 1000);
