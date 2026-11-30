"use strict";

globalThis.createGomokuNotebookEditor = ({ request, save, setStatus, showCommit, showRequestError }) => {
  const sections = {
    notes: { label: "共同笔记", types: { chat: "聊天摘记", idea: "我们的想法", decision: "待决定" } },
    travel: {
      label: "旅行手账",
      types: { wishlist: "想去", visited: "去过", "travel-guide": "旅行攻略", "food-guide": "美食攻略" }
    },
    home: { label: "装修灵感", types: { living: "客厅", kitchen: "厨房", bedroom: "卧室", other: "其他" } }
  };
  const picker = document.getElementById("notebook-picker");
  const form = document.getElementById("notebook-form");
  const fields = document.getElementById("notebook-fields");
  const formTitle = document.getElementById("notebook-form-title");
  const cancel = document.getElementById("notebook-cancel");
  const loadStatus = document.getElementById("notebook-load-status");
  const saveStatus = document.getElementById("notebook-save-status");
  const reload = document.getElementById("notebook-reload");
  const empty = document.getElementById("notebook-empty");
  const list = document.getElementById("notebook-list");
  const removeDialog = document.getElementById("notebook-remove-dialog");
  const removeText = document.getElementById("notebook-remove-text");
  const typeField = form.elements.namedItem("type");
  const titleField = form.elements.namedItem("title");
  const bodyField = form.elements.namedItem("body");
  const placeField = form.elements.namedItem("place");
  const linkField = form.elements.namedItem("link");
  const drafts = new Map();
  const editingBySection = new Map();
  let entries;
  let section = "notes";
  let editingId = "";
  let removingId = "";
  let loading = false;
  let saving = false;

  function draftKey() {
    return editingId ? `edit:${editingId}` : `new:${section}`;
  }

  function formValues() {
    return {
      type: typeField.value,
      title: titleField.value,
      body: bodyField.value,
      place: placeField.value,
      link: linkField.value
    };
  }

  function renderForm() {
    const entry = entries?.find(item => item.id === editingId);
    const values = drafts.get(draftKey()) || entry || {};
    typeField.replaceChildren(...Object.entries(sections[section].types)
      .map(([value, label]) => new Option(label, value)));
    if (values.type) {
      typeField.value = values.type;
    }
    titleField.value = values.title ?? "";
    bodyField.value = values.body ?? "";
    placeField.value = values.place ?? "";
    linkField.value = values.link ?? "";
    formTitle.textContent = editingId ? "编辑记录" : "新建记录";
    cancel.hidden = !editingId;
  }

  function updateControls() {
    const locked = !entries || loading || saving;
    picker.disabled = locked;
    fields.disabled = locked;
    reload.disabled = loading || saving;
    for (const button of list.querySelectorAll("button")) {
      button.disabled = locked;
    }
  }

  function entryTitle(entry) {
    return entry.title || "无标题记录";
  }

  function actionButton(label, title, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "text-button";
    button.textContent = label;
    button.setAttribute("aria-label", `${label} ${title}`);
    button.addEventListener("click", handler);
    return button;
  }

  function renderList() {
    const visibleEntries = (entries || []).filter(entry => entry.section === section);
    list.replaceChildren();
    list.setAttribute("aria-label", sections[section].label);
    for (const entry of visibleEntries) {
      const title = entryTitle(entry);
      const row = document.createElement("li");
      const text = document.createElement("div");
      const name = document.createElement("strong");
      const detail = document.createElement("small");
      const actions = document.createElement("div");
      name.textContent = title;
      detail.className = "field-help";
      detail.textContent = [sections[section].types[entry.type], entry.place].filter(Boolean).join(" · ");
      actions.className = "notebook-actions";
      actions.append(
        actionButton("编辑", title, () => editEntry(entry.id)),
        actionButton("删除", title, () => confirmRemoval(entry))
      );
      text.append(name, detail);
      row.append(text, actions);
      list.append(row);
    }
    list.hidden = !visibleEntries.length;
    empty.hidden = !entries || !!visibleEntries.length;
    updateControls();
  }

  async function load() {
    if (loading) {
      return;
    }
    loading = true;
    reload.hidden = true;
    updateControls();
    if (!entries) {
      setStatus(loadStatus, "正在读取记录…");
    }
    try {
      const result = await request("/api/notebook");
      if (!Array.isArray(result.entries)) {
        throw new Error("暂时无法读取记录，请重试。");
      }
      entries = result.entries;
      renderList();
      setStatus(loadStatus, "");
    } catch (error) {
      showRequestError(loadStatus, error);
      reload.hidden = false;
    } finally {
      loading = false;
      updateControls();
    }
  }

  function editEntry(id) {
    editingId = id;
    editingBySection.set(section, id);
    renderForm();
    setStatus(saveStatus, "");
    titleField.focus();
  }

  function confirmRemoval(entry) {
    removingId = entry.id;
    removeText.textContent = `删除「${entryTitle(entry)}」后，公开相册也会更新。`;
    removeDialog.returnValue = "";
    removeDialog.showModal();
  }

  function isWebLink(link) {
    try {
      const url = new URL(link);
      return /^https?:\/\//i.test(link) && !url.username && !url.password;
    } catch {
      return false;
    }
  }

  async function removeEntry(id) {
    if (saving || loading || !entries) {
      return;
    }
    saving = true;
    updateControls();
    setStatus(saveStatus, "正在删除记录…");
    try {
      const result = await save("/api/notebook/remove", { entryId: id }, `notebook:remove:${id}`);
      entries = entries.filter(entry => entry.id !== id);
      drafts.delete(`edit:${id}`);
      if (editingId === id) {
        editingId = "";
        editingBySection.delete(section);
        renderForm();
      }
      renderList();
      showCommit(saveStatus, result, "已删除记录。公开相册将在部署后更新。");
      await load();
    } catch (error) {
      showRequestError(saveStatus, error);
    } finally {
      saving = false;
      updateControls();
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || loading || !entries) {
      return;
    }
    const draft = formValues();
    const title = draft.title.trim();
    const body = draft.body;
    const place = draft.place.trim();
    const link = draft.link.trim();
    if (![title, body.trim(), place, link].some(Boolean)) {
      setStatus(saveStatus, "请填写标题、正文、地点或链接中的至少一项。", { error: true });
      titleField.focus();
      return;
    }
    if (link && !isWebLink(link)) {
      setStatus(saveStatus, "请输入以 http:// 或 https:// 开头的链接。", { error: true });
      linkField.focus();
      return;
    }
    const entry = entries.find(item => item.id === editingId);
    if (editingId && !entry) {
      setStatus(saveStatus, "这条记录已无法编辑，请复制草稿后重新新建。", { error: true });
      return;
    }
    const key = draftKey();
    const payload = { section, type: draft.type, title, body };
    if (entry) {
      payload.entryId = entry.id;
    }
    if (place !== (entry?.place ?? "")) {
      payload.place = place;
    }
    if (link !== (entry?.link ?? "")) {
      payload.link = link;
    }
    saving = true;
    updateControls();
    setStatus(saveStatus, "正在保存记录…");
    try {
      const result = await save("/api/notebook/save", payload, `notebook:save:${JSON.stringify(payload)}`, true);
      const saved = { ...entry, id: result.entryId, section, type: draft.type, title, body, place, link };
      entries = [saved, ...entries.filter(item => item.id !== saved.id)];
      drafts.delete(key);
      editingId = "";
      editingBySection.delete(section);
      renderForm();
      renderList();
      showCommit(saveStatus, result, result.changed ? "已保存记录。公开相册将在部署后更新。" : "记录已是最新内容。");
      await load();
    } catch (error) {
      showRequestError(saveStatus, error);
    } finally {
      saving = false;
      updateControls();
    }
  }

  picker.addEventListener("change", event => {
    if (!Object.hasOwn(sections, event.target.value)) {
      return;
    }
    section = event.target.value;
    editingId = editingBySection.get(section) || "";
    renderForm();
    renderList();
    setStatus(saveStatus, "");
  });
  form.addEventListener("input", () => drafts.set(draftKey(), formValues()));
  form.addEventListener("submit", submit);
  cancel.addEventListener("click", () => {
    const id = editingId;
    drafts.delete(draftKey());
    editingId = "";
    editingBySection.delete(section);
    renderForm();
    setStatus(saveStatus, "");
    const index = entries.filter(entry => entry.section === section).findIndex(entry => entry.id === id);
    list.children[index]?.querySelector("button")?.focus();
  });
  reload.addEventListener("click", load);
  removeDialog.addEventListener("close", () => {
    const id = removingId;
    removingId = "";
    if (id && removeDialog.returnValue === "remove") {
      removeEntry(id);
    }
  });
  renderForm();
  return { load };
};
