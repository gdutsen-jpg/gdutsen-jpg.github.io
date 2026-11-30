(() => {
  'use strict';

  const sections = {
    notes: {
      title: ['Our Notes', '共同笔记'],
      types: [
        ['chat', 'Chat Notes', '聊天摘记'],
        ['idea', 'Ideas', '想法'],
        ['decision', 'Decisions', '待决定'],
      ],
      empty: ['No notes here yet.', '这一类还没有笔记。'],
    },
    travel: {
      title: ['Travel Notebook', '旅行手账'],
      types: [
        ['wishlist', 'Wishlist', '想去'],
        ['visited', 'Visited', '去过'],
        ['travel-guide', 'Travel Guides', '旅行攻略'],
        ['food-guide', 'Food Guides', '美食攻略'],
      ],
      empty: ['No travel entries here yet.', '这一类还没有旅行记录。'],
    },
    home: {
      title: ['Home Ideas', '装修灵感'],
      types: [
        ['living', 'Living Room', '客厅'],
        ['kitchen', 'Kitchen', '厨房'],
        ['bedroom', 'Bedroom', '卧室'],
        ['other', 'Other Spaces', '其他'],
      ],
      empty: ['No ideas here yet.', '这个空间还没有灵感记录。'],
    },
  };
  const entries = Array.isArray(globalThis.GomokuNotebook?.entries) ? globalThis.GomokuNotebook.entries : [];
  let language = 0;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function createEntry(entry, typeLabel) {
    const card = element('article', 'notebook-card');
    const header = element('div', 'notebook-card-heading');
    header.append(element('h3', '', entry.title));
    if (typeLabel) header.append(element('span', 'notebook-kind', typeLabel));
    card.append(header);
    if (entry.place) card.append(element('p', 'notebook-place', entry.place));
    if (entry.body) card.append(element('p', 'notebook-body', entry.body));
    if (entry.link) {
      try {
        const url = new URL(entry.link);
        if (url.protocol === 'https:' || url.protocol === 'http:') {
          const link = element('a', 'notebook-link', language ? '查看链接' : 'Open link');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          card.append(link);
        }
      } catch { /* An unavailable reference does not prevent the entry from displaying. */ }
    }
    return card;
  }

  function makePanel(root) {
    const kind = root.dataset.notebook;
    const section = sections[kind];
    if (!section) return null;
    const heading = root.querySelector('[data-notebook-title]');
    const filters = root.querySelector('[data-notebook-types]');
    const results = root.querySelector('[data-notebook-entries]');
    if (!heading || !filters || !results) return null;

    const available = entries.filter(entry => entry?.section === kind)
      .sort((left, right) => (right.updatedAt || 0) - (left.updatedAt || 0));
    const types = [['all', 'All', '全部'], ...section.types];
    let active = 'all';
    let query = '';
    const buttons = types.map(([type]) => {
      const button = element('button', 'chip');
      button.type = 'button';
      button.addEventListener('click', () => {
        active = type;
        render();
      });
      filters.append(button);
      return button;
    });

    function render() {
      heading.textContent = section.title[language];
      buttons.forEach((button, index) => {
        const [type, english, chinese] = types[index];
        button.textContent = language ? chinese : english;
        button.classList.toggle('active', active === type);
        button.setAttribute('aria-pressed', String(active === type));
      });
      const matches = available.filter(entry => (
        (active === 'all' || active === entry.type)
        && (!query || [entry.title, entry.place, entry.body].some(field => typeof field === 'string' && field.toLocaleLowerCase().includes(query)))
      ));
      const empty = query ? (language ? '没有找到匹配的记录。' : 'No matching entries.') : section.empty[language];
      results.replaceChildren(...(matches.length
        ? matches.map(entry => createEntry(entry, types.find(([type]) => type === entry.type)?.[language + 1]))
        : [element('p', 'notebook-empty', empty)]));
    }

    render();
    return {
      name: kind,
      render,
      show(visible, search) {
        root.hidden = !visible;
        const nextQuery = typeof search === 'string' ? search.trim().toLocaleLowerCase() : '';
        if (query !== nextQuery) {
          query = nextQuery;
          render();
        }
      },
    };
  }

  const panels = [...document.querySelectorAll('[data-notebook]')].map(makePanel).filter(Boolean);
  const notes = panels.find(panel => panel.name === 'notes');
  globalThis.GomokuNotebookView = Object.freeze({
    showNotes(visible, query) {
      notes?.show(visible, query);
    },
    setLanguage(value) {
      const next = value === 'zh' ? 1 : 0;
      if (next === language) return;
      language = next;
      panels.forEach(panel => panel.render());
    },
  });
})();
