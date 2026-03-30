// ============================================================
// TaskManager DApp - JavaScript Logic
// ============================================================
// This file handles both real Web3 interaction (when MetaMask
// is available and the contract is deployed) and a local
// simulation mode for demo / development purposes.
// ============================================================

const CONTRACT_ABI = [
  {
    inputs: [{ internalType: "string", name: "_content", type: "string" }],
    name: "createTask",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "_taskId", type: "uint256" }],
    name: "toggleTask",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "getTasks",
    outputs: [
      {
        components: [
          { internalType: "uint256", name: "id", type: "uint256" },
          { internalType: "string", name: "content", type: "string" },
          { internalType: "bool", name: "completed", type: "bool" },
          { internalType: "uint256", name: "createdAt", type: "uint256" },
        ],
        internalType: "struct TaskManager.Task[]",
        name: "",
        type: "tuple[]",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "", type: "address" }],
    name: "taskCount",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
];

// Replace with your deployed contract address
const CONTRACT_ADDRESS = "0x0c7a83e57e94d5d2a2897cd6107428d87d245f96";

// ── State ──────────────────────────────────────────────────
let account = null;
let contract = null;
let isLocalMode = true;
let localTasks = [];
let nextLocalId = 0;

// ── DOM References ─────────────────────────────────────────
const connectBtn = document.getElementById("connectBtn");
const walletInfo = document.getElementById("walletInfo");
const walletAddr = document.getElementById("walletAddress");
const taskInput = document.getElementById("taskInput");
const addBtn = document.getElementById("addBtn");
const taskList = document.getElementById("taskList");
const emptyState = document.getElementById("emptyState");
const modeIndicator = document.getElementById("modeIndicator");
const totalCount = document.getElementById("totalCount");
const doneCount = document.getElementById("doneCount");

// ── Initialization ─────────────────────────────────────────
window.addEventListener("DOMContentLoaded", () => {
  addBtn.addEventListener("click", addTask);
  taskInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addTask();
  });
  connectBtn.addEventListener("click", connectWallet);

  // Start in local simulation mode
  setMode("local");
  renderTasks();
});

function setMode(mode) {
  isLocalMode = mode === "local";
  modeIndicator.textContent = isLocalMode ? "Local Demo" : "On-Chain";
  modeIndicator.className = `mode-badge ${isLocalMode ? "local" : "chain"}`;
}

// ── Wallet Connection ──────────────────────────────────────
async function connectWallet() {
  if (typeof window.ethereum === "undefined") {
    showToast("MetaMask not detected. Running in local demo mode.", "info");
    return;
  }

  try {
    const accounts = await window.ethereum.request({
      method: "eth_requestAccounts",
    });
    account = accounts[0];

    // Use ethers.js if available, otherwise stay local
    if (typeof ethers !== "undefined") {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

      walletAddr.textContent =
        account.slice(0, 6) + "..." + account.slice(-4);
      connectBtn.style.display = "none";
      walletInfo.style.display = "flex";
      setMode("chain");
      await loadTasks();
    }
  } catch (err) {
    showToast("Connection failed: " + err.message, "error");
  }
}

// ── Task CRUD ──────────────────────────────────────────────
async function addTask() {
  const content = taskInput.value.trim();
  if (!content) {
    showToast("Please enter a task description.", "warn");
    taskInput.focus();
    return;
  }

  if (isLocalMode) {
    localTasks.push({
      id: nextLocalId++,
      content,
      completed: false,
      createdAt: Math.floor(Date.now() / 1000),
    });
    taskInput.value = "";
    renderTasks();
    showToast("Task added (local)");
  } else {
    try {
      addBtn.disabled = true;
      addBtn.textContent = "Sending tx…";
      const tx = await contract.createTask(content);
      await tx.wait();
      taskInput.value = "";
      await loadTasks();
      showToast("Task added on-chain!");
    } catch (err) {
      showToast("Transaction failed: " + err.message, "error");
    } finally {
      addBtn.disabled = false;
      addBtn.textContent = "+";
    }
  }
}

async function toggleTask(id) {
  if (isLocalMode) {
    const task = localTasks.find((t) => t.id === id);
    if (task) task.completed = !task.completed;
    renderTasks();
  } else {
    try {
      const tx = await contract.toggleTask(id);
      await tx.wait();
      await loadTasks();
    } catch (err) {
      showToast("Toggle failed: " + err.message, "error");
    }
  }
}

async function loadTasks() {
  if (isLocalMode) return;
  try {
    const tasks = await contract.getTasks();
    localTasks = tasks.map((t) => ({
      id: Number(t.id),
      content: t.content,
      completed: t.completed,
      createdAt: Number(t.createdAt),
    }));
    renderTasks();
  } catch (err) {
    showToast("Failed to load tasks: " + err.message, "error");
  }
}

// ── Rendering ──────────────────────────────────────────────
function renderTasks() {
  taskList.innerHTML = "";

  const total = localTasks.length;
  const done = localTasks.filter((t) => t.completed).length;
  totalCount.textContent = total;
  doneCount.textContent = done;

  if (total === 0) {
    emptyState.style.display = "block";
    return;
  }
  emptyState.style.display = "none";

  // Show newest first
  [...localTasks].reverse().forEach((task) => {
    const el = document.createElement("div");
    el.className = `task-item ${task.completed ? "completed" : ""}`;
    el.innerHTML = `
      <button class="check-btn" onclick="toggleTask(${task.id})" aria-label="Toggle task">
        ${
          task.completed
            ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
            : ""
        }
      </button>
      <span class="task-content">${escapeHtml(task.content)}</span>
      <span class="task-time">${timeAgo(task.createdAt)}</span>
    `;
    taskList.appendChild(el);
  });
}

// ── Helpers ─────────────────────────────────────────────────
function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function timeAgo(timestamp) {
  const seconds = Math.floor(Date.now() / 1000) - timestamp;
  if (seconds < 60) return "just now";
  if (seconds < 3600) return Math.floor(seconds / 60) + "m ago";
  if (seconds < 86400) return Math.floor(seconds / 3600) + "h ago";
  return Math.floor(seconds / 86400) + "d ago";
}

function showToast(message, type = "success") {
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("visible"));
  setTimeout(() => {
    toast.classList.remove("visible");
    setTimeout(() => toast.remove(), 300);
  }, 2600);
}
