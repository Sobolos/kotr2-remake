// Визуализация графа на canvas с force-directed раскладкой

const CLASS_COLORS = {
  A: "#e63946",
  B: "#ff69b4",
  C: "#40e0d0",
  D: "#9b59b6",
  E: "#ecf0f1",
  S: "#f1c40f",
};

const POI_ICONS = {
  gas_station: "⛽",
  service_station: "🔧",
  warehouse: "📦",
  parking: "🅿️",
};

let nodes = {};      // id → { x, y, vx, vy, id }
let edges = [];      // { id, from, to, class, ... }
let issues = { errors: [], warnings: [] };
let camera = { x: 0, y: 0, zoom: 1 };
let hoveredNode = null;
let hoveredEdge = null;
let dragging = null;
let options = { showPOI: true, showLabels: true, highlightErrors: true };

const canvas = document.getElementById("graphCanvas");
const ctx = canvas.getContext("2d");
const tooltip = document.getElementById("tooltip");

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;

  canvas.width = w * dpr;
  canvas.height = h * dpr;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function initNodes(edges) {
  nodes = {};
  edges.forEach(e => {
    [e.from, e.to].forEach(id => {
      if (id && !nodes[id]) {
        nodes[id] = {
          id,
          x: (Math.random() - 0.5) * 800,
          y: (Math.random() - 0.5) * 800,
          vx: 0, vy: 0,
          edges: [],
          fx: null, fy: null,   // ← добавляем поля для заморозки
        };
      }
      if (id) nodes[id].edges.push(e);
    });
  });
  
  // Применяем якоря, если они заданы
  if (typeof applyAnchors === "function") {
    applyAnchors(nodes);
  }
}

function simulate() {
  const nodeList = Object.values(nodes);
  if (nodeList.length === 0) return;

  const REPULSION = 8000;
  const SPRING_STRENGTH = 0.05;
  const DAMPING = 0.85;
  const MAX_SPEED = 30;
  // ГРАВИТАЦИЯ ОТКЛЮЧЕНА — убираем притяжение к центру
  // const GRAVITY = 0.015;

  // 1. Отталкивание
  for (let i = 0; i < nodeList.length; i++) {
    for (let j = i + 1; j < nodeList.length; j++) {
      const a = nodeList[i], b = nodeList[j];
      let dx = b.x - a.x, dy = b.y - a.y;
      let d2 = dx * dx + dy * dy;
      if (d2 < 1) { d2 = 1; dx = Math.random() - 0.5; dy = Math.random() - 0.5; }
      const d = Math.sqrt(d2);
      const f = REPULSION / d2;
      const fx = (dx / d) * f;
      const fy = (dy / d) * f;
      a.vx -= fx; a.vy -= fy;
      b.vx += fx; b.vy += fy;
    }
  }

  // 2. Пружины вдоль рёбер
  edges.forEach(e => {
    const a = nodes[e.from], b = nodes[e.to];
    if (!a || !b || a === b) return;

    // Длина ребра зависит от класса и пиксельной длины
    const classK = { A: 150, B: 110, C: 80, D: 60, E: 50, S: 40 }[e.class] || 80;
    const len = window.parseLength ? window.parseLength(e.length_km) : null;
    // Длина пружины масштабируется от пиксельной длины ребра
    const targetLen = len != null ? Math.max(classK * 0.3, len * 20) : classK;

    let dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) + 0.01;
    const f = (d - targetLen) * SPRING_STRENGTH;
    const fx = (dx / d) * f;
    const fy = (dy / d) * f;
    a.vx += fx; a.vy += fy;
    b.vx -= fx; b.vy -= fy;
  });

  // 3. Применение + заморозка
  nodeList.forEach(n => {
    // Замороженные узлы (якоря) и перетаскиваемые — не двигаем
    if (n.fx !== null && n.fy !== null) {
      n.x = n.fx; n.y = n.fy;
      n.vx = 0; n.vy = 0;
      return;
    }
    if (n === dragging) { n.vx = 0; n.vy = 0; return; }

    n.vx *= DAMPING;
    n.vy *= DAMPING;

    const speed = Math.hypot(n.vx, n.vy);
    if (speed > MAX_SPEED) {
      n.vx = (n.vx / speed) * MAX_SPEED;
      n.vy = (n.vy / speed) * MAX_SPEED;
    }

    n.x += n.vx;
    n.y += n.vy;
  });
}
function worldToScreen(x, y) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  return {
    x: (x - camera.x) * camera.zoom + w / 2,
    y: (y - camera.y) * camera.zoom + h / 2,
  };
}

function screenToWorld(x, y) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  return {
    x: (x - w / 2) / camera.zoom + camera.x,
    y: (y - h / 2) / camera.zoom + camera.y,
  };
}

function draw() {
  const w = canvas.width / devicePixelRatio;
  const h = canvas.height / devicePixelRatio;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0f1114";
  ctx.fillRect(0, 0, w, h);

  // Сетка
  ctx.strokeStyle = "#1e2227";
  ctx.lineWidth = 1;
  const gridStep = 100 * camera.zoom;
  const ox = (-camera.x * camera.zoom + w / 2) % gridStep;
  const oy = (-camera.y * camera.zoom + h / 2) % gridStep;
  for (let x = ox; x < w; x += gridStep) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = oy; y < h; y += gridStep) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  // Рёбра
  edges.forEach(e => {
    const a = nodes[e.from], b = nodes[e.to];
    if (!a || !b) return;
    const pa = worldToScreen(a.x, a.y);
    const pb = worldToScreen(b.x, b.y);
    const isError = options.highlightErrors && 
      issues.errors.some(err => err.includes(e.id));
    ctx.strokeStyle = isError ? "#ff2b2b" : (CLASS_COLORS[e.class] || "#888");
    ctx.lineWidth = (e.class === "A" ? 4 : e.class === "B" ? 3 : 2) * camera.zoom;
    ctx.globalAlpha = hoveredEdge === e ? 1 : 0.75;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
  });

  // Узлы
  Object.values(nodes).forEach(n => {
    const p = worldToScreen(n.x, n.y);
    const r = Math.max(3, 5 * camera.zoom);
    ctx.fillStyle = hoveredNode === n ? "#fff" : "#8ab4f8";
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    if (options.showLabels && camera.zoom > 0.6) {
      ctx.fillStyle = "#aaa";
      ctx.font = `${Math.max(9, 11 * camera.zoom)}px -apple-system, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(n.id, p.x, p.y - r - 4);
    }

    // POI
    if (options.showPOI) {
      const seenPoi = new Set(); // чтобы не рисовать один POI дважды
      n.edges.forEach(e => {
        e.poi.forEach(poi => {
          if (seenPoi.has(poi.id)) return;
          seenPoi.add(poi.id);

          const icon = POI_ICONS[poi.type] || "•";
          const side = poi.side === "left" ? -1 : 1;

          ctx.font = `${Math.max(10, 14 * camera.zoom)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(icon, p.x + side * (r + 10), p.y + r + 4);
        });
      });
    }
  });
}

// ---- Управление мышью (Pointer Events) ----
let isPanning = false;
let panStart = null;
let activePointerId = null;

// Хелперы для координат
function getCanvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };
}

function hitTestNode(sx, sy) {
  // Проверяем все узлы, но с приоритетом тем, что ближе к экрану
  let best = null;
  let bestDist = 12; // радиус попадания в пикселях экрана
  for (const n of Object.values(nodes)) {
    const p = worldToScreen(n.x, n.y);
    const d = Math.hypot(p.x - sx, p.y - sy);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 && e.pointerType === "mouse") return; // только ЛКМ
  const { x, y } = getCanvasPoint(e);

  const hitNode = hitTestNode(x, y);
  if (hitNode) {
    dragging = hitNode;
    activePointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    dragging.vx = 0;
    dragging.vy = 0;
    e.preventDefault();
    return;
  }

  // Иначе — панорамирование
  isPanning = true;
  activePointerId = e.pointerId;
  panStart = { x, y, camX: camera.x, camY: camera.y };
  canvas.setPointerCapture(e.pointerId);
  e.preventDefault();
});

canvas.addEventListener("pointermove", (e) => {
  // Если это не наш pointer — игнорируем (например, второй палец)
  if (activePointerId !== null && e.pointerId !== activePointerId) return;

  const { x, y } = getCanvasPoint(e);

  if (dragging) {
    const w = screenToWorld(x, y);
    dragging.x = w.x;
    dragging.y = w.y;
    dragging.vx = 0;
    dragging.vy = 0;
    return;
  }

  if (isPanning && panStart) {
    camera.x = panStart.camX - (x - panStart.x) / camera.zoom;
    camera.y = panStart.camY - (y - panStart.y) / camera.zoom;
    return;
  }

  // Hover — только когда ничего не тащим
  hoveredNode = null;
  hoveredEdge = null;

  const hitNode = hitTestNode(x, y);
  if (hitNode) {
    hoveredNode = hitNode;
    showTooltip(e.clientX, e.clientY, nodeTooltip(hitNode));
    return;
  }

  // Проверяем ближайшее ребро
  let bestEdge = null;
  let bestDist = 8;
  edges.forEach((ed) => {
    const a = nodes[ed.from];
    const b = nodes[ed.to];
    if (!a || !b) return;
    const pa = worldToScreen(a.x, a.y);
    const pb = worldToScreen(b.x, b.y);
    const d = pointSegmentDist(x, y, pa.x, pa.y, pb.x, pb.y);
    if (d < bestDist) {
      bestDist = d;
      bestEdge = ed;
    }
  });

  if (bestEdge) {
    hoveredEdge = bestEdge;
    showTooltip(e.clientX, e.clientY, edgeTooltip(bestEdge));
  } else {
    tooltip.style.display = "none";
  }
});

function endPointer(e) {
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  dragging = null;
  isPanning = false;
  panStart = null;
  activePointerId = null;
  if (canvas.hasPointerCapture && e.pointerId !== undefined) {
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
  }
}

canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);

canvas.addEventListener("pointerleave", (e) => {
  // Сбрасываем hover, но не таскание (setPointerCapture удержит)
  if (!dragging && !isPanning) {
    hoveredNode = null;
    hoveredEdge = null;
    tooltip.style.display = "none";
  }
});

// Зум колесом
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const { x, y } = getCanvasPoint(e);
  const before = screenToWorld(x, y);
  camera.zoom *= e.deltaY < 0 ? 1.15 : 0.87;
  camera.zoom = Math.max(0.1, Math.min(8, camera.zoom));
  const after = screenToWorld(x, y);
  camera.x += before.x - after.x;
  camera.y += before.y - after.y;
}, { passive: false });

// Запрет контекстного меню на canvas (мешает при правом клике)
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// ---- UI панели ----
function updateStats() {
  const stats = document.getElementById("stats");
  stats.innerHTML = `
    <div>Всего рёбер: <b>${edges.length}</b></div>
    <div>Уникальных узлов: <b>${Object.keys(nodes).length}</b></div>
    <div>Ошибок: <b style="color:#e63946">${issues.errors.length}</b></div>
    <div>Предупреждений: <b style="color:#f1c40f">${issues.warnings.length}</b></div>
  `;
}

function renderIssues() {
  const errs = document.getElementById("errors");
  errs.innerHTML = issues.errors.length
    ? issues.errors.map(e => `<div class="error-item">${escapeHtml(e)}</div>`).join("")
    : "<div style='color:#888;font-size:12px'>Ошибок нет ✅</div>";

  const warns = document.getElementById("warnings");
  warns.innerHTML = issues.warnings.length
    ? issues.warnings.map(w => `<div class="warning-item">${escapeHtml(w)}</div>`).join("")
    : "<div style='color:#888;font-size:12px'>Предупреждений нет ✅</div>";
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

// ---- Загрузка ----
function loadGraph(text) {
  edges = parseRoads(text);
  const result = validateGraph(edges);
  issues = result;

  initNodes(edges);

  // 200 итераций симуляции для стартовой раскладки
  for (let i = 0; i < 300; i++) simulate();

  // Центрируем камеру
  const xs = Object.values(nodes).map(n => n.x);
  const ys = Object.values(nodes).map(n => n.y);
  camera.x = (Math.min(...xs) + Math.max(...xs)) / 2;
  camera.y = (Math.min(...ys) + Math.max(...ys)) / 2;
  camera.zoom = 1;

  updateStats();
  renderIssues();
  draw();
}

// ---- Файл ----
document.getElementById("fileInput").addEventListener("change", ev => {
  const file = ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => loadGraph(e.target.result);
  reader.readAsText(file, "utf-8");
});

document.getElementById("reloadBtn").addEventListener("click", () => {
  fetch("data/road graf.md")
    .then(r => r.text())
    .then(loadGraph)
    .catch(err => alert("Не удалось загрузить data/road graf.md. Откройте файл вручную через кнопку 'Файл'."));
});

document.getElementById("showPOI").addEventListener("change", e => {
  options.showPOI = e.target.checked; draw();
});
document.getElementById("showLabels").addEventListener("change", e => {
  options.showLabels = e.target.checked; draw();
});
document.getElementById("highlightErrors").addEventListener("change", e => {
  options.highlightErrors = e.target.checked; draw();
});
document.getElementById("fitBtn").addEventListener("click", () => {
  const xs = Object.values(nodes).map(n => n.x);
  const ys = Object.values(nodes).map(n => n.y);
  camera.x = (Math.min(...xs) + Math.max(...xs)) / 2;
  camera.y = (Math.min(...ys) + Math.max(...ys)) / 2;
  const dx = Math.max(...xs) - Math.min(...xs);
  const dy = Math.max(...ys) - Math.min(...ys);
  const w = canvas.width / devicePixelRatio, h = canvas.height / devicePixelRatio;
  camera.zoom = Math.min(w / (dx + 100), h / (dy + 100));
  draw();
});

function showTooltip(clientX, clientY, html) {
  tooltip.innerHTML = html;
  tooltip.style.display = "block";

  // Позиционируем относительно контейнера, а не окна
  const container = document.getElementById("graphContainer");
  const rect = container.getBoundingClientRect();
  let x = clientX - rect.left + 15;
  let y = clientY - rect.top + 15;

  // Не даём уехать за правый/нижний край
  const tw = tooltip.offsetWidth || 280;
  const th = tooltip.offsetHeight || 100;
  if (x + tw > rect.width)  x = clientX - rect.left - tw - 15;
  if (y + th > rect.height) y = clientY - rect.top - th - 15;

  tooltip.style.left = x + "px";
  tooltip.style.top = y + "px";
}

function hideTooltip() {
  tooltip.style.display = "none";
}

function pointSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function nodeTooltip(n) {
  if (!n) return "";
  const edgeList = n.edges
    .map(e => {
      const color = CLASS_COLORS[e.class] || "#888";
      return `<span style="color:${color}">■</span> ${e.id} <span style="color:#888">(${e.class || "?"})</span>`;
    })
    .join("<br>");

  // Собираем POI со всех рёбер узла
  const poiSeen = new Set();
  const poiList = [];
  n.edges.forEach(e => e.poi.forEach(p => {
    if (poiSeen.has(p.id)) return;
    poiSeen.add(p.id);
    poiList.push(`${POI_ICONS[p.type] || "•"} ${p.id}`);
  }));

  // Тип узла (угадываем по имени)
  let nodeType = "узел";
  if (n.id.startsWith("turbo_")) nodeType = "🔀 развязка";
  else if (n.id.startsWith("bridge_")) nodeType = "🌉 мост";
  else if (n.id.startsWith("tcross_")) nodeType = "⊤ T-образный";
  else if (n.id.startsWith("xcross_")) nodeType = "✕ крест";
  else if (n.id.startsWith("roundabout_") || n.id.startsWith("roundbound_")) nodeType = "⭕ кольцо";
  else if (n.id.includes("_gate_")) nodeType = "🚪 ворота";
  else if (n.id.includes("border")) nodeType = "🗺️ граница";
  else if (n.id.includes("deadend")) nodeType = "🛑 тупик";

  return `
    <b>${n.id}</b><br>
    <span style="color:#8ab4f8">${nodeType}</span><br><br>
    <b>Рёбер:</b> ${n.edges.length}<br>
    ${edgeList}
    ${poiList.length ? "<br><b>POI:</b><br>" + poiList.join("<br>") : ""}
  `;
}

function edgeTooltip(e) {
  if (!e) return "";
  const poiList = e.poi
    .map(p => {
      const icon = POI_ICONS[p.type] || "•";
      const loc = p.location != null ? `@${p.location}` : "";
      const side = p.side ? ` (${p.side})` : "";
      return `${icon} ${p.id} ${loc}${side}`;
    })
    .join("<br>");

  const len = window.parseLength ? window.parseLength(e.length_km) : e.length_km;
  const lenStr = len != null ? `${len} км` : "? км";

  return `
    <b>${e.id}</b><br>
    Класс: <b style="color:${CLASS_COLORS[e.class] || "#888"}">${e.class || "?"}</b><br>
    ${e.from} → ${e.to}<br>
    Длина: ${lenStr}<br>
    ${e.note ? `<span style="color:#aaa">${e.note}</span><br>` : ""}
    ${poiList ? "<br><b>POI:</b><br>" + poiList : ""}
  `;
}

function showTooltip(clientX, clientY, html) {
  tooltip.innerHTML = html;
  tooltip.style.display = "block";

  const container = document.getElementById("graphContainer");
  const rect = container.getBoundingClientRect();
  let x = clientX - rect.left + 15;
  let y = clientY - rect.top + 15;

  const tw = tooltip.offsetWidth || 280;
  const th = tooltip.offsetHeight || 120;
  if (x + tw > rect.width)  x = clientX - rect.left - tw - 15;
  if (y + th > rect.height) y = clientY - rect.top - th - 15;

  tooltip.style.left = x + "px";
  tooltip.style.top = y + "px";
}

function hideTooltip() {
  tooltip.style.display = "none";
}

// ---- Анимация (постоянная симуляция для "живого" графа) ----
function animate() {
  if (!dragging && !isPanning) {
    simulate();
  }
  draw();
  requestAnimationFrame(animate);
}

// ---- Старт ----
window.addEventListener("resize", () => { resize(); draw(); });
resize();

// Пытаемся загрузить демо-файл автоматически
fetch("data/road graf.md")
  .then(r => r.text())
  .then(loadGraph)
  .catch(() => {
    console.info("Демо-файл не найден. Выберите файл вручную.");
  });

animate();