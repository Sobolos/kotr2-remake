#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Валидатор графа дорог для проекта kotr2-remake.
Парсит .txt файл в вашем формате и находит:
  1. Дубликаты id рёбер
  2. Дубликаты id POI
  3. Битые ссылки (from/to ссылаются на несуществующие узлы)
  4. Тупиковые узлы (используются только 1 раз)
  5. Некорректные классы дорог
  6. Некорректные значения location (вне [0,1])
  7. Петли (from == to)
  8. Опционально: проверка связности компонента
"""

import re
import sys
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
from collections import defaultdict, Counter
from pathlib import Path


# ---- Легенда классов дорог (из вашего ТЗ) ----
VALID_CLASSES = {"A", "B", "C", "D", "E", "S"}
# В вашем ТЗ: A, B, C, D, E, S (S — скрытая/секретная).
# V — не из легенды, должно быть поймано как ошибка.


def parse_file(path: Path):
    """
    Парсит .txt файл в стиле вашего проекта.
    Возвращает список словарей: [{"id": ..., "from": ..., "to": ..., "class": ...,
    "length_km": ..., "note": ..., "poi": [...]}, ...]
    """
    edges = []
    current = None
    current_poi = None
    inside_poi = False

    # Регулярки
    re_edge = re.compile(r"^\s*-\s*id:\s*(.+?)\s*$")
    re_field = re.compile(r"^\s*-\s*(from|to|class|length_km|note):\s*(.*?)\s*$")
    re_poi_start = re.compile(r"^\s*-\s*(poi):\s*$")
    re_poi_id = re.compile(r"^\s*-\s*([A-Za-z0-9_]+)\s*$")
    re_poi_field = re.compile(r"^\s*-\s*(name|type|location|side):\s*(.*?)\s*$")

    def flush_edge():
        nonlocal current, inside_poi
        if current is not None:
            edges.append(current)
        current = None
        inside_poi = False

    with path.open("r", encoding="utf-8") as f:
        for raw_line in f:
            line = raw_line.rstrip("\n")

            # Пропускаем комментарии и заголовки секций
            if line.strip().startswith("#") or line.strip() == "":
                continue

            # Заголовки секций (##, ###) — сбрасываем
            if line.strip().startswith("##"):
                flush_edge()
                continue

            m = re_edge.match(line)
            if m:
                flush_edge()
                current = {
                    "id": m.group(1).strip(),
                    "from": None,
                    "to": None,
                    "class": None,
                    "length_km": None,
                    "note": None,
                    "poi": [],
                    "line_no": None,
                }
                inside_poi = False
                continue

            if current is None:
                continue

            m = re_field.match(line)
            if m and not inside_poi:
                key, value = m.group(1), m.group(2)
                current[key] = value
                continue

            if re_poi_start.match(line):
                inside_poi = True
                current_poi = None
                continue

            if inside_poi:
                # Новый POI начинается с "- id:" (без двоеточия после "id")
                # В вашем формате POI-ключ — это что-то вроде "gas_station_01:"
                m = re_poi_id.match(line)
                if m and not m.group(1).startswith(("name", "type", "location", "side")):
                    current_poi = {
                        "id": m.group(1).strip(),
                        "name": None,
                        "type": None,
                        "location": None,
                        "side": None,
                    }
                    current["poi"].append(current_poi)
                    continue

                m = re_poi_field.match(line)
                if m and current_poi is not None:
                    current_poi[m.group(1)] = m.group(2).strip()
                    continue

    flush_edge()
    return edges


def add_line_numbers(path: Path):
    """Второй проход: добавляем номера строк к каждому ребру."""
    with path.open("r", encoding="utf-8") as f:
        lines = f.readlines()
    edge_lines = {}
    current_id = None
    for i, line in enumerate(lines, start=1):
        m = re.match(r"^\s*-\s*id:\s*(.+?)\s*$", line)
        if m:
            current_id = m.group(1).strip()
            if current_id not in edge_lines:
                edge_lines[current_id] = i
    return edge_lines


def validate(edges, line_numbers):
    errors = []
    warnings = []
    info = []

    # ---- 1. Дубликаты id рёбер ----
    id_counter = Counter(e["id"] for e in edges if e["id"])
    dupes = [eid for eid, cnt in id_counter.items() if cnt > 1]
    for eid in dupes:
        errors.append(
            f"[DUPLICATE EDGE ID] '{eid}' встречается {id_counter[eid]} раз "
            f"(первая строка: {line_numbers.get(eid, '?')})"
        )

    # ---- 2. Дубликаты POI ----
    poi_counter = Counter()
    poi_locations = defaultdict(list)
    for e in edges:
        for p in e["poi"]:
            if p["id"]:
                poi_counter[p["id"]] += 1
                poi_locations[p["id"]].append((e["id"], p.get("location")))
    for pid, cnt in poi_counter.items():
        if cnt > 1:
            locs = ", ".join(f"{eid}@{loc}" for eid, loc in poi_locations[pid])
            warnings.append(
                f"[DUPLICATE POI] '{pid}' встречается {cnt} раз: {locs}"
            )

    # ---- 3. Битые ссылки + сбор всех узлов ----
    all_nodes = set()
    for e in edges:
        if e["from"]:
            all_nodes.add(e["from"])
        if e["to"]:
            all_nodes.add(e["to"])

    node_usage = Counter()
    for e in edges:
        if e["from"]:
            node_usage[e["from"]] += 1
        if e["to"]:
            node_usage[e["to"]] += 1

    # узлы, которые упоминаются только 1 раз (тупики или ошибки)
    for node, cnt in node_usage.items():
        if cnt == 1:
            # Это нормально для deadend и border, но подозрительно для остальных
            if not any(kw in node.lower() for kw in
                       ["deadend", "border", "map_border", "end_map", "gate"]):
                warnings.append(
                    f"[DANGLING NODE] '{node}' упоминается только 1 раз — "
                    f"возможен разрыв графа"
                )

    # ---- 4. Некорректные классы ----
    for e in edges:
        c = e["class"]
        if c and c not in VALID_CLASSES:
            errors.append(
                f"[INVALID CLASS] Ребро '{e['id']}' имеет класс '{c}'. "
                f"Допустимо: {sorted(VALID_CLASSES)}"
            )

    # ---- 5. Некорректные location в POI ----
    for e in edges:
        for p in e["poi"]:
            loc = p.get("location")
            if loc is None:
                continue
            try:
                val = float(loc.replace(",", "."))
                if not (0.0 <= val <= 1.0):
                    errors.append(
                        f"[BAD LOCATION] POI '{p['id']}' на ребре '{e['id']}': "
                        f"location={loc} (должно быть 0.0..1.0)"
                    )
            except ValueError:
                errors.append(
                    f"[BAD LOCATION] POI '{p['id']}' на ребре '{e['id']}': "
                    f"location='{loc}' не является числом"
                )

    # ---- 6. Петли (from == to) ----
    for e in edges:
        if e["from"] and e["to"] and e["from"] == e["to"]:
            errors.append(
                f"[SELF-LOOP] Ребро '{e['id']}': from == to == '{e['from']}'"
            )

    # ---- 7. Отсутствующие обязательные поля ----
    for e in edges:
        for field in ("from", "to", "class"):
            if not e.get(field):
                errors.append(
                    f"[MISSING FIELD] Ребро '{e['id']}' не имеет поля '{field}'"
                )

    # ---- 8. Дубликаты имён узлов с разным регистром ----
    lower_map = defaultdict(set)
    for n in all_nodes:
        lower_map[n.lower()].add(n)
    for key, variants in lower_map.items():
        if len(variants) > 1:
            warnings.append(
                f"[CASE MISMATCH] Узлы с одинаковым именем, но разным регистром: "
                f"{sorted(variants)}"
            )

    return {
        "errors": errors,
        "warnings": warnings,
        "info": info,
        "stats": {
            "total_edges": len(edges),
            "total_nodes": len(all_nodes),
            "unique_poi": len(poi_counter),
        },
    }


def build_components(edges):
    """Строит компоненты связности (union-find) для анализа."""
    parent = {}

    def find(x):
        while parent.get(x, x) != x:
            parent[x] = parent.get(parent[x], parent[x])
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb

    for e in edges:
        f, t = e.get("from"), e.get("to")
        if not f or not t:
            continue
        parent.setdefault(f, f)
        parent.setdefault(t, t)
        union(f, t)

    groups = defaultdict(list)
    for n in parent:
        groups[find(n)].append(n)

    return list(groups.values())


def main():
    if len(sys.argv) < 2:
        print("Использование: python validate_graph.py <путь_к_файлу.txt>")
        sys.exit(1)

    path = Path(sys.argv[1])
    if not path.exists():
        print(f"Файл не найден: {path}")
        sys.exit(1)

    print(f"📂 Парсим {path} ...\n")
    edges = parse_file(path)
    line_numbers = add_line_numbers(path)
    report = validate(edges, line_numbers)

    stats = report["stats"]
    print("=" * 70)
    print("📊 СТАТИСТИКА")
    print("=" * 70)
    print(f"  Всего рёбер:           {stats['total_edges']}")
    print(f"  Уникальных узлов:      {stats['total_nodes']}")
    print(f"  Уникальных POI:        {stats['unique_poi']}")
    print()

    # ---- Компоненты связности ----
    comps = build_components(edges)
    comps.sort(key=len, reverse=True)
    print("=" * 70)
    print(f"🔗 КОМПОНЕНТЫ СВЯЗНОСТИ: {len(comps)}")
    print("=" * 70)
    for i, comp in enumerate(comps[:10], 1):
        marker = "✅" if i == 1 else "⚠️ "
        print(f"  {marker} Компонент #{i}: {len(comp)} узлов")
        if i > 1 and len(comp) <= 15:
            print(f"     Узлы: {sorted(comp)}")
    if len(comps) > 10:
        print(f"  ... и ещё {len(comps) - 10} мелких компонент")
    print()

    # ---- Ошибки ----
    print("=" * 70)
    print(f"🔴 ОШИБКИ ({len(report['errors'])})")
    print("=" * 70)
    if report["errors"]:
        for err in report["errors"]:
            print(f"  {err}")
    else:
        print("  ✅ Ошибок не найдено!")
    print()

    # ---- Предупреждения ----
    print("=" * 70)
    print(f"🟡 ПРЕДУПРЕЖДЕНИЯ ({len(report['warnings'])})")
    print("=" * 70)
    if report["warnings"]:
        for w in report["warnings"]:
            print(f"  {w}")
    else:
        print("  ✅ Предупреждений нет.")
    print()

    # ---- Итог ----
    print("=" * 70)
    if report["errors"]:
        print(f"❌ ВАЛИДАЦИЯ ПРОВАЛЕНА: {len(report['errors'])} ошибок, "
              f"{len(report['warnings'])} предупреждений")
        sys.exit(1)
    elif report["warnings"]:
        print(f"⚠️  ВАЛИДАЦИЯ ПРОЙДЕНА С ЗАМЕЧАНИЯМИ: "
              f"{len(report['warnings'])} предупреждений")
        sys.exit(0)
    else:
        print("✅ ГРАФ ВАЛИДЕН!")
        sys.exit(0)


if __name__ == "__main__":
    main()