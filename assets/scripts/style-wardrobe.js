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

  function initWardrobeImport({ studio, garmentNames, garmentStyles, getCurrentGarment, saveItem }) {
    const importer = document.getElementById('wardrobe-import');
    const urlForm = document.getElementById('studio-wardrobe-import-url-form');
    const url = document.getElementById('studio-wardrobe-import-url');
    const photo = document.getElementById('studio-wardrobe-import-photo');
    const paste = document.getElementById('studio-wardrobe-import-paste');
    const status = document.getElementById('studio-wardrobe-import-status');
    const result = document.getElementById('studio-wardrobe-import-result');
    const preview = document.getElementById('studio-wardrobe-import-preview');
    const garment = document.getElementById('studio-wardrobe-import-garment');
    const style = document.getElementById('studio-wardrobe-import-style');
    const color = document.getElementById('studio-wardrobe-import-color');
    const name = document.getElementById('studio-wardrobe-import-name');
    const cancel = document.getElementById('studio-wardrobe-import-cancel');
    const save = document.getElementById('studio-wardrobe-import-save');
    const urlSubmit = urlForm.querySelector('button[type="submit"]');
    const keywordForm = document.getElementById('studio-wardrobe-keyword-form');
    const keyword = document.getElementById('studio-wardrobe-keyword');
    const keywordStatus = document.getElementById('studio-wardrobe-keyword-status');
    const keywordResults = document.getElementById('studio-wardrobe-keyword-results');
    const keywordSamples = document.getElementById('studio-wardrobe-keyword-samples').content;
    const bing = document.getElementById('studio-wardrobe-keyword-bing');
    const brand = document.getElementById('studio-wardrobe-keyword-brand');
    const { readSource, match, photoCanvas, bingImageSource, uploadLimit } = window.styleGarmentImport;
    const imageType = /^image\/(?:jpeg|png|webp)$/i;
    const copyFromBing = '在 Bing 右键复制这张图片，再回来点「粘贴图片」。';
    let bingKeywords = '';
    let searchRequest;
    let activeRequest;
    let draft;
    let saving = false;

    for (const [key, label] of Object.entries(garmentNames)) garment.add(new Option(label, key));

    function pickedGarment() {
      return { garment: garment.value, style: style.value, color: color.value };
    }

    function clearDraft() {
      activeRequest?.abort();
      activeRequest = null;
      draft = null;
      result.hidden = true;
      preview.removeAttribute('src');
      name.value = '';
    }

    function showPreview() {
      name.placeholder = garmentStyles[garment.value][style.value] || '';
      const image = garmentImage(studio, pickedGarment());
      if (image) preview.src = image;
      else preview.removeAttribute('src');
      save.disabled = saving || !image;
    }

    function updateStyles(selected) {
      style.replaceChildren(...Object.entries(garmentStyles[garment.value])
        .filter(([key]) => key !== 'none').map(([key, label]) => new Option(label, key)));
      if (selected) style.value = selected;
      showPreview();
    }

    async function importPiece({ file, link, keywords, sourcePage }) {
      if (saving) return;
      clearDraft();
      if (file && file.size > uploadLimit) {
        status.textContent = '请选择小于 24 MB 的图片。';
        return;
      }
      if (file?.type && !imageType.test(file.type)) {
        status.textContent = '请选择 JPG、PNG 或 WebP 图片。';
        return;
      }
      const bingSource = link && bingImageSource(link);
      if (bingSource && !bingSource.imageUrl) {
        status.textContent = '请先在 Bing 选中一张图片。' + copyFromBing;
        return;
      }

      const request = new AbortController();
      activeRequest = request;
      status.textContent = '正在生成 Q 版预览…';
      const current = getCurrentGarment();
      try {
        const source = file ? { photo: file, caption: file.name } : await readSource(link, request.signal);
        if (request.signal.aborted) return;
        const canvas = source.photo && await photoCanvas(source.photo).catch(error => {
          if (file) throw error;
          return null;
        });
        if (request.signal.aborted) return;
        const caption = [keywords, source.caption].filter(Boolean).join(' ');
        const detected = match(canvas, garmentStyles, current, caption);
        if (!canvas && !detected.styleMatched && !detected.color) {
          status.textContent = bingSource
            ? '原图无法读取。' + copyFromBing
            : '这个链接读不到衣物图片。可以复制图片再粘贴，或上传截图。';
          return;
        }
        draft = { sourceUrl: sourcePage || link };
        garment.value = detected.garment;
        color.value = detected.color || current.color;
        result.hidden = false;
        updateStyles(detected.style);
        status.textContent = canvas
          ? '检查部位、款式和颜色，再存入衣橱。'
          : '图片无法读取。当前预览参考链接文字，可手动改色。' + (bingSource ? copyFromBing : '也可以直接粘贴图片取色。');
      } catch {
        if (request.signal.aborted) return;
        status.textContent = link
          ? '暂时无法使用这个链接。可以复制图片再粘贴，或上传截图。'
          : '无法打开这张图。请选择 JPG、PNG 或 WebP 图片。';
      } finally {
        if (activeRequest === request) activeRequest = null;
      }
    }


    const referencePatterns = {
      'uniqlo-tee': /^(?:优衣库|優衣庫|uniqlo|ユニクロ)\s*(?:t\s*-?\s*(?:恤|shirts?)|短袖)$/i,
      'uniqlo-shirt': /^(?:优衣库|優衣庫|uniqlo|ユニクロ)\s*(?:衬衫|襯衫|shirts?)$/i,
      'montbell-shell': /^(?:mont[\s-]*bell|モンベル|蒙贝尔|梦倍路)\s*(?:冲锋衣|衝鋒衣|防[雨水]外套|(?:storm cruiser|rain|shell)(?: jacket)?)$/i,
    };

    function updateBing() {
      const terms = keyword.value.trim();
      const target = new URL('https://www.bing.com/images');
      if (terms) {
        target.pathname += '/search';
        target.searchParams.set('q', terms);
      }
      bing.href = target.href;
    }

    function showSearchCards(candidates, keywords) {
      keywordResults.replaceChildren(...candidates.map(candidate => {
        const card = document.createElement('li');
        card.className = 'studio-keyword-card';

        const pick = document.createElement('button');
        pick.className = 'studio-keyword-pick';
        pick.type = 'button';
        pick.setAttribute('aria-label', '用这张图：' + candidate.title);
        const image = document.createElement('img');
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        image.referrerPolicy = 'no-referrer';
        image.src = candidate.image;
        const title = document.createElement('span');
        title.textContent = candidate.title;
        pick.append(image, title);
        pick.addEventListener('click', async () => {
          await importPiece({
            link: image.src,
            keywords: keywords + ' ' + candidate.title,
            sourcePage: candidate.source,
          });
          if (!result.hidden) result.scrollIntoView({ block: 'nearest' });
        });

        const attribution = document.createElement('div');
        attribution.className = 'studio-keyword-attribution';
        const source = document.createElement('a');
        source.className = 'city-source';
        source.href = candidate.source;
        source.target = '_blank';
        source.rel = 'noopener noreferrer';
        source.textContent = [candidate.provider, candidate.creator].filter(Boolean).join(' · ');
        attribution.append(source);
        if (candidate.license) {
          const license = document.createElement(candidate.licenseUrl ? 'a' : 'span');
          if (candidate.licenseUrl) {
            license.href = candidate.licenseUrl;
            license.target = '_blank';
            license.rel = 'noopener noreferrer';
          }
          license.textContent = candidate.license;
          attribution.append(license);
        }
        card.append(pick, attribution);
        return card;
      }));
      keywordResults.hidden = candidates.length === 0;
    }

    keyword.addEventListener('input', updateBing);
    bing.addEventListener('click', () => {
      updateBing();
      bingKeywords = keyword.value.trim();
      status.textContent = copyFromBing;
    });

    keywordForm.addEventListener('submit', async event => {
      event.preventDefault();
      const keywords = keyword.value.trim();
      if (!keywords || saving) return;

      bingKeywords = keywords;
      updateBing();
      brand.hidden = !referencePatterns['montbell-shell'].test(keywords);
      searchRequest?.abort();
      const request = new AbortController();
      searchRequest = request;
      const sample = Array.from(keywordSamples.querySelectorAll('[data-reference]'))
        .find(link => referencePatterns[link.dataset.reference].test(keywords));
      const samples = sample ? [{
        image: new URL(sample.dataset.image, location.href).href,
        title: sample.textContent,
        source: sample.href,
        provider: 'Wikimedia Commons',
        creator: 'Posywulausilsma LUOA',
        license: 'CC BY-SA 4.0 · WebP 转存',
        licenseUrl: sample.dataset.license,
      }] : [];
      showSearchCards(samples, keywords);
      keywordStatus.textContent = '正在搜索参考图…';
      try {
        const matches = await window.styleGarmentSearch.search(keywords, request.signal);
        if (request.signal.aborted) return;
        const cards = [...samples, ...matches.filter(match => match.source !== sample?.href)].slice(0, 8);
        if (matches.length) showSearchCards(cards, keywords);
        keywordStatus.textContent = cards.length
          ? '点一张图生成 Q 版预览。'
          : '没找到匹配的参考图。可以换个关键词，或去 Bing 查找后粘贴图片。';
      } catch {
        if (request.signal.aborted) return;
        keywordStatus.textContent = samples.length
          ? '可先点这张参考图。'
          : '图片搜索暂时不可用。可以去 Bing 查找后粘贴图片。';
      } finally {
        if (searchRequest === request) searchRequest = null;
      }
    });

    urlForm.addEventListener('submit', event => {
      event.preventDefault();
      const link = sourceHref(url.value.trim());
      if (link) importPiece({ link, keywords: bingKeywords || keyword.value.trim() });
      else {
        clearDraft();
        status.textContent = '请输入完整的 HTTP 或 HTTPS 链接。';
        url.focus();
      }
    });
    photo.addEventListener('change', () => {
      const [file] = photo.files;
      photo.value = '';
      if (file) importPiece({ file });
    });
    importer.addEventListener('paste', event => {
      const image = [...(event.clipboardData?.files || [])].find(file => imageType.test(file.type));
      if (!image || saving) return;
      event.preventDefault();
      importPiece({ file: image, keywords: bingKeywords || keyword.value.trim() });
    });
    paste.addEventListener('click', async () => {
      if (saving) return;
      if (!navigator.clipboard?.read) {
        status.textContent = '点一下链接框，再用 Ctrl+V 或浏览器的粘贴操作。';
        url.focus();
        return;
      }
      paste.disabled = true;
      try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const type = item.types.find(type => imageType.test(type));
          if (!type) continue;
          const image = await item.getType(type);
          await importPiece({ file: image, keywords: bingKeywords || keyword.value.trim() });
          return;
        }
        status.textContent = '剪贴板里没有图片。' + copyFromBing;
      } catch {
        status.textContent = '无法读取剪贴板。点一下链接框，再用 Ctrl+V 或浏览器的粘贴操作。';
        url.focus();
      } finally {
        paste.disabled = saving;
      }
    });
    garment.addEventListener('change', () => updateStyles());
    style.addEventListener('change', showPreview);
    color.addEventListener('input', showPreview);
    color.addEventListener('change', showPreview);
    cancel.addEventListener('click', () => {
      clearDraft();
      status.textContent = '';
      url.focus();
    });
    result.addEventListener('submit', async event => {
      event.preventDefault();
      if (!draft || saving || save.disabled) return;
      const item = pickedGarment();
      const entry = {
        ...item,
        name: name.value.trim() || garmentStyles[item.garment][item.style],
        brand: '', model: '', photo: null,
      };
      if (draft.sourceUrl) entry.sourceUrl = draft.sourceUrl;
      saving = true;
      save.disabled = cancel.disabled = url.disabled = urlSubmit.disabled = photo.disabled = paste.disabled = true;
      try {
        await saveItem(entry);
        clearDraft();
        url.value = '';
        status.textContent = '已将「' + entry.name + '」存入衣橱，可在下方试穿。';
      } catch {
        status.textContent = '无法存入衣橱，请检查浏览器的本地存储设置后重试。';
      } finally {
        saving = false;
        save.disabled = cancel.disabled = url.disabled = urlSubmit.disabled = photo.disabled = paste.disabled = false;
        if (!draft) url.focus();
      }
    });
  }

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

    async function saveItem(entry, id = null) {
      const savedId = await wardrobeData('readwrite', store => id === null ? store.add(entry) : store.put({ ...entry, id }));
      if (filter.value !== 'all') filter.value = entry.garment;
      try {
        await readItems();
      } catch {
        items = [{ ...entry, id: savedId }, ...items.filter(item => item.id !== savedId)];
        renderItems();
      }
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
        await saveItem(entry, id);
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
    initWardrobeImport({ studio, garmentNames, garmentStyles, getCurrentGarment, saveItem });
    readItems().catch(() => { list.textContent = '此浏览器暂时无法读取本地衣橱。'; });
  };
})();
