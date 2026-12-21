(() => {
  const byId = id => document.getElementById(id);
  const storageKey = 'lifecoach.plant-notes.v1';
  const search = byId('plant-search');
  const clear = byId('clear-search');
  const form = byId('note-form');
  const { plant, reference, body } = form.elements;
  const feedback = byId('note-status');
  const cancel = byId('cancel-edit');
  const list = byId('note-list');
  const download = byId('export-notes');
  const specimens = [...document.querySelectorAll('.specimen')];
  const atlasPart = byId('atlas-part');
  const atlasSource = byId('atlas-source');
  const atlasClear = byId('atlas-clear');
  const rxFilter = document.querySelector('.rx-filter');
  const rxButtons = [...rxFilter.querySelectorAll('button')];
  const rxRows = [...document.querySelectorAll('.rx-list li')].map(row => {
    const name = row.querySelector('.rx-name');
    const names = name.textContent;
    const tags = [...row.querySelectorAll('.rx-codes > span')];
    const count = document.createElement('small');
    count.className = 'rx-count';
    name.append(count);
    return { row, tags, count, names, name: name.querySelector('strong').textContent };
  });
  let selectedRx = '';
  let editing = null;
  let notes = [];

  // Use the index as the single source for prescription numbers and alternate names.
  for (const button of rxButtons.slice(1)) {
    atlasSource.add(new Option(button.textContent, button.textContent));
  }
  const records = new Map();
  for (const { row, tags, names } of rxRows) {
    const reference = row.querySelector('.rx-actions a');
    if (!reference) continue;
    const card = byId(reference.hash.slice(1));
    if (!card) continue;
    const codes = tags.map(tag => tag.firstChild.textContent);
    records.set(card, { codes, aliases: [names, ...tags.map(tag => tag.textContent)].join(' ') });
    const label = document.createElement('div');
    label.className = 'rx-codes atlas-codes';
    label.setAttribute('role', 'group');
    label.setAttribute('aria-label', '收录药方');
    for (const code of codes) {
      const badge = document.createElement('span');
      badge.textContent = code;
      label.append(badge);
    }
    card.querySelector('.plant-actions').before(label);
  }

  function resetAtlas() {
    atlasPart.value = '';
    atlasSource.value = '';
  }

  function filterSpecimens(query) {
    const part = atlasPart.value;
    const source = atlasSource.value;
    let herbs = 0;
    let cards = 0;
    for (const card of specimens) {
      const record = records.get(card);
      const text = [card.textContent, card.dataset.alias, record?.aliases].join(' ');
      const include = !source || (source === 'recorded' ? !!record : record?.codes.includes(source));
      const inAtlas = !!card.dataset.part;
      card.hidden = !text.toLowerCase().includes(query) ||
        (inAtlas && (!include || (part && card.dataset.part !== part)));
      if (card.hidden) continue;
      cards++;
      if (inAtlas) herbs++;
    }
    atlasClear.hidden = !part && !source;
    byId('atlas-count').textContent = herbs ? herbs + ' 个条目' : '当前筛选下没有条目';
    byId('flowers').hidden = cards === herbs;
    byId('herbs').hidden = !herbs && atlasClear.hidden;
    return cards;
  }

  document.querySelector('.atlas-filters').hidden = false;
  atlasPart.onchange = atlasSource.onchange = () => filter();
  atlasClear.onclick = () => {
    resetAtlas();
    filter();
    atlasPart.focus({ preventScroll: true });
  };

  const viewer = byId('plant-photo');
  if (viewer.showModal) {
    for (const link of document.querySelectorAll('.field-photo')) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const { author, source, license } = link.dataset;
        const image = viewer.querySelector('img');
        image.src = link.href;
        image.alt = link.querySelector('img').alt;
        byId('photo-title').textContent = image.alt;
        byId('photo-source').textContent = author;
        byId('photo-source').href = source;
        const publicDomain = license === 'zero/1.0';
        byId('photo-license').textContent = publicDomain ? 'CC0 1.0' :
          'CC ' + license.toUpperCase().replace('/', ' ');
        byId('photo-license').href = 'https://creativecommons.org/' +
          (publicDomain ? 'publicdomain/' : 'licenses/') + license + '/';
        viewer.showModal();
      });
    }
    viewer.addEventListener('click', event => {
      if (event.target !== viewer) return;
      const rect = viewer.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) viewer.close();
    });
  }

  function filterPrescriptions(query) {
    const codes = new Set();
    let herbs = 0;
    let products = 0;
    for (const { row, tags, count, names } of rxRows) {
      const nameMatches = names.includes(query);
      let matches = 0;
      count.hidden = !!selectedRx;
      for (const tag of tags) {
        const code = tag.firstChild.textContent;
        tag.hidden = selectedRx ? selectedRx !== code :
          !nameMatches && !tag.textContent.toLowerCase().includes(query);
        if (tag.hidden) continue;
        matches++;
        codes.add(code);
      }
      count.textContent = matches + ' 次';
      row.hidden = !matches;
      if (!matches) continue;
      if (row.closest('#rx-herbs')) herbs++;
      else products++;
    }
    rxButtons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i ? button.textContent === selectedRx : !selectedRx));
    });
    byId('prescriptions').hidden = !(herbs + products) && !selectedRx;
    byId('rx-herbs').hidden = !herbs;
    byId('rx-products').hidden = !products;
    byId('rx-status').textContent = (selectedRx || codes.size + ' 张药方') +
      ' · ' + herbs + ' 味中药 · ' + products + ' 种中成药';
    return herbs + products;
  }

  rxFilter.hidden = false;
  rxButtons.forEach((button, i) => {
    button.onclick = () => {
      const top = rxFilter.getBoundingClientRect().top;
      search.value = '';
      selectedRx = i ? button.textContent : '';
      filter();
      window.scrollBy({ top: rxFilter.getBoundingClientRect().top - top, behavior: 'instant' });
    };
  });

  function readNotes() {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(saved) || !saved.every(note =>
      note && ['id', 'plant', 'body', 'reference', 'date'].every(key => typeof note[key] === 'string')
    )) throw new Error('Invalid plant notes');
    return saved;
  }

  function saveNotes(next) {
    try {
      const current = readNotes();
      if (JSON.stringify(current) !== JSON.stringify(notes)) {
        syncNotes(current);
        feedback.textContent = '其他窗口已更新笔记，请核对列表后再操作。';
        return false;
      }
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      feedback.textContent = '保存失败。请检查浏览器存储空间和权限，先复制保留笔记。';
      return false;
    }
    notes = next;
    renderNotes();
    return true;
  }

  function syncNotes(current) {
    // Preserve the draft if another tab edited or removed this same entry.
    if (editing && !current.some(note => note.id === editing.id &&
        JSON.stringify(note) === JSON.stringify(editing))) {
      editing = null;
      form.querySelector('[type=submit]').textContent = '另存为新笔记';
      feedback.textContent = '这条笔记已在其他窗口变更。当前草稿可以另存。';
    }
    notes = current;
    renderNotes();
  }

  function filter() {
    const query = search.value.trim().toLowerCase();
    const medicines = filterPrescriptions(query);
    const cards = filterSpecimens(query);
    let found = 0;
    for (const item of list.children) {
      item.hidden = !item.textContent.toLowerCase().includes(query);
      if (!item.hidden) found++;
    }
    clear.hidden = !query;
    byId('search-status').textContent = !query ? '' : cards + medicines + found
      ? '找到 ' + cards + ' 张图鉴卡片、' + medicines + ' 个药名、' + found + ' 条笔记。'
      : '没有找到匹配的记录。可以换个词，或在下方记一笔。';
  }

  function clearSearch() {
    search.value = '';
    selectedRx = '';
    resetAtlas();
    filter();
  }

  function startNote(name, note = null) {
    if ((editing || body.value || reference.value || plant.value) &&
        !confirm('当前表单中的内容将被替换，继续吗？')) return;
    editing = note;
    plant.value = name;
    reference.value = note?.reference ?? '';
    body.value = note?.body ?? '';
    cancel.hidden = false;
    cancel.textContent = note ? '取消编辑' : '取消';
    form.querySelector('[type=submit]').textContent = note ? '保存修改' : '保存笔记';
    feedback.textContent = '';
    byId('notes').scrollIntoView();
    body.focus({ preventScroll: true });
  }

  function resetForm() {
    form.reset();
    editing = null;
    cancel.hidden = true;
    form.querySelector('[type=submit]').textContent = '保存笔记';
    feedback.textContent = '';
  }

  function renderNotes() {
    list.replaceChildren();
    download.hidden = notes.length === 0;
    for (const note of notes) {
      const row = document.createElement('li');
      function add(tag, text) {
        const el = document.createElement(tag);
        el.textContent = text;
        row.append(el);
        return el;
      }
      add('h3', note.plant);
      add('small', [note.date, note.reference].filter(Boolean).join(' · '));
      add('p', note.body);
      const actions = add('div', '');
      actions.className = 'note-controls';
      const edit = document.createElement('button');
      edit.textContent = '编辑';
      edit.onclick = () => startNote(note.plant, note);
      const remove = document.createElement('button');
      remove.textContent = '删除';
      remove.onclick = () => {
        if (!confirm('删除这条关于「' + note.plant + '」的笔记？')) return;
        if (saveNotes(notes.filter(item => item.id !== note.id))) {
          if (editing?.id === note.id) resetForm();
          feedback.textContent = '已删除笔记。';
        }
      };
      actions.append(edit, remove);
      list.append(row);
    }
    filter();
  }

  search.parentElement.hidden = false;
  search.addEventListener('input', () => {
    const query = search.value.trim().toLowerCase();
    resetAtlas();
    selectedRx = rxButtons.slice(1).find(button => button.textContent.toLowerCase() === query)?.textContent || '';
    filter();
  });
  clear.onclick = () => { clearSearch(); search.focus(); };
  document.querySelector('.city-contents').addEventListener('click', event => {
    if (event.target.closest('a')) clearSearch();
  });
  document.querySelectorAll('.herb-record, #rx-herbs .rx-actions a').forEach(link => {
    link.addEventListener('click', () => {
      if (byId(link.hash.slice(1))?.closest('[hidden]')) clearSearch();
    });
  });
  byId('notes').hidden = false;
  byId('notes-link').hidden = false;
  try {
    notes = readNotes();
  } catch {
    byId('storage-hint').textContent = '暂时无法读取笔记。请检查浏览器的本地存储权限或已有数据。';
    form.hidden = true;
    return;
  }

  for (const card of specimens) {
    const button = card.querySelector('.add-note');
    button.hidden = false;
    button.onclick = () => startNote(card.querySelector('h3').textContent);
  }
  for (const { row, name } of rxRows) {
    const button = row.querySelector('.add-note');
    button.hidden = false;
    button.onclick = () => startNote(name);
  }
  window.addEventListener('storage', event => {
    if (event.key && event.key !== storageKey) return;
    try {
      syncNotes(readNotes());
    } catch {
      feedback.textContent = '读取其他窗口的记录失败，请先保留当前草稿。';
    }
  });
  cancel.onclick = resetForm;
  form.onsubmit = event => {
    event.preventDefault();
    if (!plant.value.trim() || !body.value.trim()) {
      feedback.textContent = '请填写名称和笔记内容。';
      (!plant.value.trim() ? plant : body).focus();
      return;
    }
    const next = {
      id: editing?.id ?? crypto.randomUUID?.() ?? String(Date.now()),
      plant: plant.value.trim(),
      reference: reference.value.trim(),
      body: body.value.trim(),
      date: new Date().toLocaleDateString('zh-CN')
    };
    const updated = editing
      ? notes.map(note => note.id === editing.id ? next : note)
      : [next, ...notes];
    if (!saveNotes(updated)) return;
    resetForm();
    clearSearch();
    feedback.textContent = '已保存「' + next.plant + '」的笔记。';
    byId('notes').scrollIntoView();
  };

  download.onclick = () => {
    const text = notes.map(note =>
      [note.plant, note.date, note.reference, note.body].filter(Boolean).join('\n')
    ).join('\n\n─────\n\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', text], {type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = '植物与中药笔记.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  renderNotes();
})();
