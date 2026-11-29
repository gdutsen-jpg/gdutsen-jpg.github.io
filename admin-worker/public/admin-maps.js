"use strict";

globalThis.createGomokuMapEditor = (() => {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const collator = new Intl.Collator("zh-CN");

  function makePanel(panel, onEdit) {
    const kind = panel.dataset.visitMap;
    const dataset = globalThis.GomokuTravelMaps?.[kind];
    if (!Array.isArray(dataset?.viewBox) || !dataset?.regions?.length) {
      return null;
    }

    const svg = panel.querySelector(".visited-map");
    const select = panel.querySelector(".visited-select");
    const toggle = panel.querySelector(".visited-toggle");
    const restore = panel.querySelector(".visited-restore");
    const source = panel.querySelector(".visited-source");
    const count = panel.querySelector(".visited-count");
    const paths = new Map();
    const updates = new Map();
    const published = new Map();
    let automatic = new Set();
    let locked = true;

    svg.setAttribute("viewBox", dataset.viewBox.join(" "));
    const geometry = document.createDocumentFragment();
    for (const { id, name, path: coordinates } of dataset.regions) {
      const path = document.createElementNS(svgNamespace, "path");
      const title = document.createElementNS(svgNamespace, "title");
      path.dataset.region = String(id);
      path.setAttribute("d", coordinates);
      path.append(title);
      geometry.append(path);
      paths.set(String(id), { path, title, name });
    }
    svg.append(geometry);

    const options = document.createDocumentFragment();
    const regions = [...paths].sort(([, first], [, second]) => collator.compare(first.name, second.name));
    for (const [id, { name }] of regions) {
      options.append(new Option(name, id));
    }
    select.append(options);

    function manualOverride(id) {
      return updates.has(id) ? updates.get(id) : (published.get(id) ?? null);
    }

    function isVisited(id) {
      return manualOverride(id) ?? automatic.has(id);
    }

    function updateControls() {
      const id = select.value;
      const hasSelection = paths.has(id);
      const override = manualOverride(id);
      const visited = isVisited(id);
      toggle.textContent = visited ? "取消标记" : "标记为去过";
      toggle.disabled = locked || !hasSelection;
      if (restore) {
        restore.hidden = !hasSelection || override === null;
        restore.disabled = locked || restore.hidden;
      }
      if (source) {
        source.hidden = !hasSelection;
        if (override === true) {
          source.textContent = "手动标记为去过";
        } else if (override === false) {
          source.textContent = "手动取消标记";
        } else {
          source.textContent = visited ? "回忆地点已自动标记" : "回忆地点暂未匹配";
        }
      }
    }

    function updateSelection() {
      for (const [id, { path }] of paths) {
        path.classList.toggle("is-selected", select.value === id);
      }
      updateControls();
    }

    function render() {
      let total = 0;
      for (const [id, { path, title, name }] of paths) {
        const visited = isVisited(id);
        path.classList.toggle("is-visited", visited);
        title.textContent = visited ? `${name} · 去过` : name;
        total += Number(visited);
      }
      count.textContent = `已标记 ${total} 处`;
      updateSelection();
    }

    function changeOverride(id, visited) {
      if (locked || !paths.has(id)) {
        return;
      }
      if (visited === (published.get(id) ?? null)) {
        updates.delete(id);
      } else {
        updates.set(id, visited);
      }
      select.value = id;
      render();
      onEdit();
    }

    svg.addEventListener("click", (event) => {
      const region = event.target.closest("path[data-region]");
      if (region) {
        const id = region.dataset.region;
        changeOverride(id, !isVisited(id));
      }
    });
    select.addEventListener("change", updateSelection);
    toggle.addEventListener("click", () => changeOverride(select.value, !isVisited(select.value)));
    restore?.addEventListener("click", () => {
      changeOverride(select.value, null);
      toggle.focus();
    });
    render();

    return {
      kind,
      changes() {
        return [...updates].sort(([first], [second]) => first.localeCompare(second))
          .map(([id, visited]) => ({ map: kind, id, visited }));
      },
      setPublished(automaticIds, visitedIds, unvisitedIds) {
        automatic = new Set(automaticIds);
        published.clear();
        for (const id of visitedIds) {
          if (paths.has(id)) {
            published.set(id, true);
          }
        }
        for (const id of unvisitedIds) {
          if (paths.has(id)) {
            published.set(id, false);
          }
        }
        for (const [id, desired] of updates) {
          if (desired === (published.get(id) ?? null)) {
            updates.delete(id);
          }
        }
        render();
      },
      markSaved(changes) {
        for (const { map, id, visited } of changes) {
          if (map === kind) {
            if (visited === null) {
              published.delete(id);
            } else {
              published.set(id, visited);
            }
            if (updates.get(id) === visited) {
              updates.delete(id);
            }
          }
        }
        render();
      },
      setLocked(value) {
        locked = value;
        svg.classList.toggle("is-editable", !locked);
        select.disabled = locked;
        updateControls();
      }
    };
  }

  return (section, onEdit) => {
    const error = section.querySelector("#visited-map-error");
    const maps = section.querySelector(".visited-maps");
    const mapPanels = Array.from(section.querySelectorAll("[data-visit-map]"));
    const panels = mapPanels.map((panel) => {
      const controller = makePanel(panel, onEdit);
      panel.hidden = !controller;
      return controller;
    }).filter(Boolean);
    const places = globalThis.GomokuVisitedPlaces;
    const available = panels.length > 0 && typeof places?.infer === "function";
    let ready = false;

    function showError(message) {
      error.textContent = message;
      error.hidden = !message;
    }

    if (!available) {
      maps.hidden = true;
      showError("地图加载失败。请刷新管理页。");
    }

    return {
      changes() {
        return panels.flatMap((panel) => panel.changes());
      },
      receive(content) {
        if (!available) {
          return;
        }
        const { memories, visited, unvisited } = content ?? {};
        ready = Array.isArray(memories) &&
          panels.every(({ kind }) => Array.isArray(visited?.[kind]) && Array.isArray(unvisited?.[kind]));
        if (!ready) {
          showError("暂时无法读取已保存的足迹。");
          return;
        }
        showError(panels.length < mapPanels.length ? "部分地图未加载。请刷新管理页。" : "");
        const inferred = places.infer(memories);
        panels.forEach(({ kind, setPublished }) => {
          setPublished(inferred[kind] ?? [], visited[kind], unvisited[kind]);
        });
      },
      markSaved(changes) {
        panels.forEach((panel) => panel.markSaved(changes));
      },
      setLocked(locked) {
        panels.forEach((panel) => panel.setLocked(locked || !ready));
        return locked || !ready;
      }
    };
  };
})();
