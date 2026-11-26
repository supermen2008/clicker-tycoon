// Telegram Web Apps API. In a regular browser these calls are safely skipped.
const telegram = window.Telegram?.WebApp;
if (telegram) {
  telegram.ready();
  telegram.expand();
  telegram.setHeaderColor?.("secondary_bg_color");
  telegram.setBackgroundColor?.(telegram.themeParams?.bg_color || "#f3f7f8");
}

const SAVE_KEY = "clickerTycoonSaveV1";
const startingState = { balance: 85, clickIncome: 3, passiveIncome: 1, equipmentCount: 2, workerCount: 1 };
const state = loadState();
const byId = (id) => document.getElementById(id);
let toastTimer;

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (saved && Number.isFinite(saved.balance)) return { ...startingState, ...saved };
  } catch (error) {
    console.warn("Не вдалося прочитати збереження гри.", error);
  }
  return { ...startingState };
}

function saveState() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (error) {
    showToast("Не вдалося зберегти прогрес на цьому пристрої.");
  }
}

function nextPrice(basePrice, boughtCount) {
  return basePrice * (2 ** boughtCount);
}

function render() {
  const equipmentPrice = nextPrice(10, state.equipmentCount);
  const workerPrice = nextPrice(50, state.workerCount);
  byId("balance").textContent = state.balance;
  byId("shop-balance").textContent = state.balance;
  byId("click-income").textContent = state.clickIncome;
  byId("click-hint").textContent = state.clickIncome;
  byId("passive-income").textContent = state.passiveIncome;
  byId("equipment-count").textContent = state.equipmentCount;
  byId("worker-count").textContent = state.workerCount;
  byId("equipment-price").textContent = equipmentPrice;
  byId("worker-price").textContent = workerPrice;
  updateBuyButton("equipment", equipmentPrice);
  updateBuyButton("worker", workerPrice);
}

function updateBuyButton(type, price) {
  const button = byId(`buy-${type}`);
  const shortage = byId(`${type}-shortage`);
  const canBuy = state.balance >= price;
  button.classList.toggle("cannot-afford", !canBuy);
  button.setAttribute("aria-disabled", String(!canBuy));
  shortage.hidden = canBuy;
  shortage.textContent = canBuy ? "" : `Не вистачає ${price - state.balance} монет`;
}

function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function switchScreen(name) {
  document.querySelectorAll(".screen").forEach((screen) => {
    const active = screen.id === `${name}-screen`;
    screen.hidden = !active;
    screen.classList.toggle("active", active);
  });
  document.querySelectorAll(".nav-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.screen === name);
  });
}

function buyUpgrade(type) {
  const equipment = type === "equipment";
  const countKey = equipment ? "equipmentCount" : "workerCount";
  const incomeKey = equipment ? "clickIncome" : "passiveIncome";
  const basePrice = equipment ? 10 : 50;
  const price = nextPrice(basePrice, state[countKey]);
  if (state.balance < price) {
    showToast(`Потрібно ще ${price - state.balance} монет. Зароби та спробуй знову.`);
    return;
  }
  state.balance -= price;
  state[countKey] += 1;
  state[incomeKey] += 1;
  saveState();
  render();
  showToast(equipment ? "Обладнання придбано! Дохід за клік збільшився." : "Працівника найнято! Пасивний дохід збільшився.");
}

byId("earn-button").addEventListener("click", () => {
  state.balance += state.clickIncome;
  saveState();
  render();
});
byId("buy-equipment").addEventListener("click", () => buyUpgrade("equipment"));
byId("buy-worker").addEventListener("click", () => buyUpgrade("worker"));
document.querySelectorAll(".nav-button").forEach((button) => button.addEventListener("click", () => switchScreen(button.dataset.screen)));
byId("reset-button").addEventListener("click", () => {
  const reset = () => {
    Object.assign(state, startingState);
    saveState();
    render();
    switchScreen("game");
    showToast("Гру почато спочатку.");
  };
  if (telegram?.showConfirm) telegram.showConfirm("Скинути баланс і всі покращення?", (confirmed) => { if (confirmed) reset(); });
  else if (window.confirm("Скинути баланс і всі покращення?")) reset();
});

// Passive coins accrue once per second while the Mini App is open.
setInterval(() => {
  if (state.passiveIncome > 0) {
    state.balance += state.passiveIncome;
    saveState();
    render();
  }
}, 1000);

if (telegram?.initDataUnsafe?.user?.first_name) {
  byId("welcome-text").textContent = `Привіт, ${telegram.initDataUnsafe.user.first_name}!`;
}
telegram?.onEvent?.("themeChanged", () => {
  telegram.setBackgroundColor?.(telegram.themeParams?.bg_color || "#f3f7f8");
});

render();
