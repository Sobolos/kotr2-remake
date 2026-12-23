// Парсер .md файла в формате проекта kotr2-remake

const VALID_CLASSES = new Set(["A", "B", "C", "D", "E", "S"]);

const CYRILLIC_TO_LATIN = {
  "А":"A","В":"B","Е":"E","К":"K","М":"M","Н":"H","О":"O","Р":"P",
  "С":"C","Т":"T","У":"Y","Х":"X","а":"a","в":"b","е":"e","к":"k",
  "м":"m","н":"h","о":"o","р":"p","с":"c","т":"t","у":"y","х":"x",
};

function sanitizeId(raw) {
  if (!raw) return raw;
  let s = String(raw).trim();
  let replaced = false;
  s = s.replace(/[А-Яа-я]/g, ch => {
    replaced = true;
    return CYRILLIC_TO_LATIN[ch] || ch;
  });
  if (replaced) console.warn(`[SANITIZE] '${raw}' → '${s}'`);
  return s;
}

function parseLength(raw) {
  if (raw == null || raw === "") return null;
  const v = parseFloat(String(raw).replace(",", "."));
  return isNaN(v) ? null : v;
}

function parseRoads(text) {
  const edges = [];
  let current = null;
  let currentPoi = null;
  let insidePoi = false;
  const lines = text.split(/\r?\n/);

  const flush = () => {
    if (current) edges.push(current);
    current = null;
    currentPoi = null;
    insidePoi = false;
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");

    // Пустые строки и заголовки
    if (!line.trim()) continue;
    if (/^#{1,6}\s/.test(line.trim())) {
      // ## и ### сбрасывают текущее ребро (новый раздел)
      flush();
      continue;
    }

    // --- ID ребра: ВСЕГДА начинает новое ребро ---
    let m = line.match(/^\s*-\s*id:\s*(.+?)\s*$/);
    if (m) {
      flush();
      current = {
        id: sanitizeId(m[1]),
        from: null, to: null, class: null,
        length_km: null, note: null, poi: [],
      };
      insidePoi = false;
      currentPoi = null;
      continue;
    }

    if (!current) continue;

    // --- Поля ребра ---
    m = line.match(/^\s*-\s*(from|to|class|length_km|note):\s*(.*?)\s*$/);
    if (m && !insidePoi) {
      const key = m[1];
      const value = m[2];
      if (key === "from" || key === "to") {
        current[key] = sanitizeId(value);
      } else if (key === "length_km") {
        current[key] = value; // храним как строку, парсим при отрисовке
      } else {
        current[key] = value;
      }
      continue;
    }

    // --- Начало poi ---
    if (/^\s*-\s*poi:\s*$/.test(line)) {
      insidePoi = true;
      currentPoi = null;
      continue;
    }

    if (insidePoi) {
      // Новый POI: "- id_poi" (без двоеточия после id)
      m = line.match(/^\s*-\s*([A-Za-z0-9_]+)\s*$/);
      if (m) {
        currentPoi = {
          id: sanitizeId(m[1]),
          name: null, type: null, location: null, side: null,
        };
        current.poi.push(currentPoi);
        continue;
      }

      // Поля POI
      m = line.match(/^\s*-\s*(name|type|location|side):\s*(.*?)\s*$/);
      if (m && currentPoi) {
        currentPoi[m[1]] = m[2].trim();
        continue;
      }
    }
  }

  flush();
  return edges;
}

function validate(edges) {
  const errors = [];
  const warnings = [];

  // 1. Дубликаты id рёбер
  const idCount = {};
  edges.forEach(e => idCount[e.id] = (idCount[e.id] || 0) + 1);
  Object.entries(idCount).forEach(([id, cnt]) => {
    if (cnt > 1) errors.push(`[DUPLICATE EDGE ID] '${id}' × ${cnt}`);
  });

  // 2. Дубликаты POI
  const poiCount = {};
  edges.forEach(e => e.poi.forEach(p => {
    poiCount[p.id] = (poiCount[p.id] || 0) + 1;
  }));
  Object.entries(poiCount).forEach(([id, cnt]) => {
    if (cnt > 1) warnings.push(`[DUPLICATE POI] '${id}' × ${cnt}`);
  });

  // 3. Класс
  edges.forEach(e => {
    if (e.class && !VALID_CLASSES.has(e.class)) {
      errors.push(`[INVALID CLASS] '${e.id}' → '${e.class}'`);
    }
  });

  // 4. Location POI
  edges.forEach(e => e.poi.forEach(p => {
    if (p.location != null) {
      const v = parseFloat(String(p.location).replace(",", "."));
      if (isNaN(v) || v < 0 || v > 1) {
        errors.push(`[BAD LOCATION] POI '${p.id}' на '${e.id}': ${p.location}`);
      }
    }
  }));

  // 5. Self-loop
  edges.forEach(e => {
    if (e.from && e.to && e.from === e.to) {
      errors.push(`[SELF-LOOP] '${e.id}' (${e.from})`);
    }
  });

  // 6. Обязательные поля
  edges.forEach(e => {
    ["from", "to", "class"].forEach(f => {
      if (!e[f]) errors.push(`[MISSING FIELD] '${e.id}' без '${f}'`);
    });
  });

  // 7. Висячие узлы
  const usage = {};
  edges.forEach(e => {
    if (e.from) usage[e.from] = (usage[e.from] || 0) + 1;
    if (e.to)   usage[e.to]   = (usage[e.to]   || 0) + 1;
  });
  Object.entries(usage).forEach(([n, cnt]) => {
    if (cnt === 1 && !/border|deadend|end_map|gate/i.test(n)) {
      warnings.push(`[DANGLING NODE] '${n}' × 1`);
    }
  });

  return { errors, warnings };
}

window.parseRoads = parseRoads;
window.validateGraph = validate;
window.VALID_CLASSES = VALID_CLASSES;
window.parseLength = parseLength;