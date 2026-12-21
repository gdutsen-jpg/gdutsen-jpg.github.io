(() => {
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const imageSize = 384;

  function searchProducts(brand, model) {
    const search = new URL('https://www.baidu.com/s');
    search.searchParams.set('wd', [brand, model].filter(Boolean).join(' '));
    window.open(search.href, '_blank', 'noopener,noreferrer');
  }

  function sourceHref(value) {
    if (!value) return '';
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch {
      return '';
    }
  }

  function garmentImage(studio, { garment, style, color }) {
    const model = studio.querySelector(
      '[data-model-garment="' + CSS.escape(garment) + '"][data-model-style="' + CSS.escape(style) + '"]'
    );
    if (!model || !/^#[a-f\d]{6}$/i.test(color)) return '';

    const svg = document.createElementNS(svgNamespace, 'svg');
    const shapes = model.cloneNode(true);
    shapes.removeAttribute('hidden');
    const appearance = document.createElementNS(svgNamespace, 'style');
    appearance.textContent = `
      .studio-model-top, .studio-model-pants, .studio-model-shoes,
      .studio-model-outerwear, .studio-model-hat, .studio-model-scarf {
        fill: ${color}; stroke: #28232a; stroke-opacity: .38;
        stroke-width: 1.35; stroke-linejoin: round;
      }
      .studio-model-seams {
        fill: none; stroke: #171b26; stroke-opacity: .32;
        stroke-width: 1.5; stroke-linecap: round;
      }
    `;
    svg.append(appearance, shapes);
    svg.setAttribute('width', imageSize);
    svg.setAttribute('height', imageSize);
    svg.setAttribute('style', 'position:absolute;visibility:hidden;pointer-events:none');
    studio.append(svg);
    const { x, y, width, height } = shapes.getBBox();
    svg.remove();
    svg.removeAttribute('style');

    const side = Math.max(width, height) * 1.24;
    if (!side) return '';
    svg.setAttribute('viewBox', [x + (width - side) / 2, y + (height - side) / 2, side, side].join(' '));
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  }

  async function downloadImage(source, name) {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = imageSize;
    canvas.getContext('2d').drawImage(image, 0, 0, imageSize, imageSize);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG export failed');

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = (name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim() || '单品') + '-Q版.png';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.downloadStyleGarment = async (studio, item, name) => {
    const image = garmentImage(studio, item);
    if (!image) throw new Error('Garment preview unavailable');
    await downloadImage(image, name);
  };

  window.initStyleWardrobe = ({ studio, garmentNames, garmentStyles, getCurrentGarment, applyGarment, wardrobeData, say }) => {
    const form = document.getElementById('studio-wardrobe-form');
    const nameInput = document.getElementById('studio-wardrobe-name');
    const brandInput = document.getElementById('studio-wardrobe-brand');
    const modelInput = document.getElementById('studio-wardrobe-model');
    const withPhoto = document.getElementById('studio-wardrobe-with-photo');
    const filter = document.getElementById('studio-wardrobe-filter');
    const list = document.getElementById('studio-wardrobe-items');
    const tryOnStatus = document.getElementById('studio-wardrobe-status');
    const save = form.querySelector('button[type="submit"]');
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn ghost';
    cancel.textContent = '取消编辑';
    let items = [];
    let editingId = null;
    let busy = false;

    function syncForm() {
      const { style, photo, loading } = getCurrentGarment();
      withPhoto.disabled = loading || !photo;
      if (!photo && !loading) withPhoto.checked = false;
      save.disabled = loading || busy || style === 'none';
    }

    function resetForm() {
      editingId = null;
      form.reset();
      save.textContent = '存入衣橱';
      cancel.remove();
      syncForm();
    }

    async function beginEdit(item) {
      if (busy) return;
      busy = true;
      syncForm();
      try {
        await applyGarment(item);
        editingId = item.id;
        nameInput.value = item.name;
        brandInput.value = item.brand;
        modelInput.value = item.model;
        withPhoto.checked = Boolean(item.photo);
        save.textContent = '保存修改';
        save.after(cancel);
        nameInput.focus();
        say('正在编辑「' + item.name + '」。');
      } catch {
        say('暂时无法编辑这件单品。');
      } finally {
        busy = false;
        syncForm();
      }
    }

    function itemButton(text, item, action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.setAttribute('aria-label', text + ' ' + item.name);
      button.addEventListener('click', action);
      return button;
    }

    function itemCard(item) {
      const card = document.createElement('article');
      const image = garmentImage(studio, item);
      const preview = document.createElement('img');
      preview.className = 'studio-item-preview';
      preview.width = preview.height = 59;
      preview.alt = '';
      if (image) preview.src = image;

      const info = document.createElement('div');
      info.className = 'studio-item-info';
      const title = document.createElement('strong');
      title.textContent = item.name;
      const details = document.createElement('p');
      details.className = 'studio-muted';
      details.textContent = [garmentStyles[item.garment]?.[item.style] || garmentNames[item.garment], item.color.toUpperCase(),
        item.brand, item.model, item.photo && '含参考照片'].filter(Boolean).join(' · ');
      const source = sourceHref(item.sourceUrl);
      if (source) {
        const link = document.createElement('a');
        link.href = source;
        link.textContent = '来源链接';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        details.append(' · ', link);
      }
      info.append(title, details);

      const actions = document.createElement('div');
      actions.className = 'studio-saved-actions';
      actions.append(itemButton('试穿', item, async () => {
        try {
          await applyGarment(item);
          tryOnStatus.textContent = '已试穿「' + item.name + '」。';
        } catch {
          tryOnStatus.textContent = '暂时无法试穿这件单品。';
        }
      }), itemButton('编辑', item, () => beginEdit(item)));
      if (item.brand || item.model) {
        actions.append(itemButton('搜商品', item, () => searchProducts(item.brand, item.model)));
      }
      if (image) {
        actions.append(itemButton('下载 PNG', item, () => {
          downloadImage(image, item.name).catch(() => say('暂时无法下载这件单品的 PNG 图。'));
        }));
      }
      actions.append(itemButton('删除', item, async () => {
        try {
          await wardrobeData('readwrite', store => store.delete(item.id));
          if (editingId === item.id) resetForm();
          await readItems();
          filter.focus({ preventScroll: true });
          say('已删除「' + item.name + '」。');
        } catch {
          say('暂时无法删除这件单品。');
        }
      }));
      card.append(preview, info, actions);
      return card;
    }

    function renderItems() {
      const visible = filter.value === 'all' ? items : items.filter(item => item.garment === filter.value);
      if (visible.length) {
        list.replaceChildren(...visible.map(itemCard));
      } else {
        list.textContent = items.length ? '这一类还没有保存的单品。' : '衣橱里还没有保存的单品。';
      }
    }

    async function readItems() {
      items = (await wardrobeData('readonly', store => store.getAll())).reverse();
      renderItems();
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const { garment, style, color, photo, loading, sourceUrl } = getCurrentGarment();
      if (loading || busy || style === 'none') return;
      const brand = brandInput.value.trim();
      const model = modelInput.value.trim();
      const name = nameInput.value.trim() || [brand, model].filter(Boolean).join(' ') || garmentStyles[garment][style];
      const entry = { name, brand, model, garment, style, color, photo: withPhoto.checked ? photo : null };
      const source = sourceHref(sourceUrl);
      if (source) entry.sourceUrl = source;
      const id = editingId;
      busy = true;
      syncForm();
      try {
        await wardrobeData('readwrite', store => id === null ? store.add(entry) : store.put({ ...entry, id }));
        if (filter.value !== 'all') filter.value = garment;
        await readItems();
        resetForm();
        say(id === null ? '已将「' + name + '」存入衣橱。' : '已更新「' + name + '」。');
      } catch {
        say('暂时无法保存单品，请检查浏览器的本地存储设置。');
      } finally {
        busy = false;
        syncForm();
      }
    });

    document.getElementById('studio-product-search').addEventListener('click', () => {
      const brand = brandInput.value.trim();
      const model = modelInput.value.trim();
      if (brand || model) {
        searchProducts(brand, model);
      } else {
        say('填写品牌或型号，就可以搜索商品。');
        brandInput.focus();
      }
    });
    cancel.addEventListener('click', () => {
      resetForm();
      nameInput.focus();
      say('已取消编辑。');
    });
    filter.addEventListener('change', renderItems);
    studio.addEventListener('style-studio-photo-change', syncForm);
    studio.addEventListener('style-studio-garment-change', syncForm);
    syncForm();
    readItems().catch(() => { list.textContent = '此浏览器暂时无法读取本地衣橱。'; });
  };
})();
