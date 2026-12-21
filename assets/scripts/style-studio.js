(() => {
  const studio = document.getElementById('style-studio');
  const garmentNames = { top: '内搭', pants: '裤子', shoes: '鞋子', outerwear: '外套', hat: '帽子', scarf: '围巾' };
  const garmentStyles = {
    top: { tee: '短袖', 'long-sleeve': '长袖', sweater: '毛衣', 'cable-sweater': '绞花圆领毛衣', shirt: '衬衫' },
    pants: { straight: '直筒裤', 'pinstripe-wide': '细条纹阔腿裤', shorts: '短裤' },
    shoes: {
      loafers: '休闲鞋',
      sneakers: '运动鞋',
      'combat-boots': '马丁靴',
      'hiking-shoes': 'Salomon 登山鞋',
      dunk: 'Nike Dunk',
      'air-force-1': 'Nike Air Force 1（空军一号）',
      'german-trainers': '德训鞋',
      'dress-shoes': '系带皮鞋'
    },
    outerwear: { none: '不穿外套', 'knit-zip': '拉链针织外套', jacket: '夹克', hardshell: '连帽冲锋衣', coat: '长外套' },
    hat: { none: '不戴帽子', cap: '棒球帽', beanie: '针织帽' },
    scarf: { none: '不戴围巾', wrapped: '绕颈围巾' }
  };
  const defaultStyles = { top: 'tee', pants: 'straight', shoes: 'loafers', outerwear: 'none', hat: 'none', scarf: 'none' };
  const defaultColors = { top: '#fafafa', pants: '#45474f', shoes: '#222222', outerwear: '#273650', hat: '#222222', scarf: '#d2d2d2' };
  const styles = { ...defaultStyles };
  const colors = { ...defaultColors };
  const garmentButtons = [...studio.querySelectorAll('button[data-garment]')];
  const swatches = [...studio.querySelectorAll('button[data-studio-color]')];
  const colorNames = new Map(swatches.map(button => [button.dataset.studioColor, button.textContent.trim()]));
  const garmentStyle = document.getElementById('studio-garment-style');
  const variants = studio.querySelectorAll('[data-model-garment][data-model-style]');
  const eyedropper = document.getElementById('studio-eyedropper');
  const colorInput = document.getElementById('studio-color');
  const hexOutput = document.getElementById('studio-hex');
  const rgbInputs = ['red', 'green', 'blue'].map(channel => document.getElementById('studio-' + channel));
  const photo = document.getElementById('studio-photo');
  const photoInput = document.getElementById('studio-photo-upload');
  const photoReset = document.getElementById('studio-photo-reset');
  const photoHint = document.getElementById('studio-photo-hint');
  const importForm = document.getElementById('studio-import-form');
  const importUrl = document.getElementById('studio-import-url');
  const importStatus = document.getElementById('studio-import-status');
  const importSource = document.getElementById('studio-import-source');
  const downloadGarment = document.getElementById('studio-download-garment');
  const canvas = photo.getContext('2d', { willReadFrequently: true });
  const saveForm = document.getElementById('studio-save-form');
  const saveButton = saveForm.querySelector('button[type="submit"]');
  const tryOnSaveButton = document.getElementById('studio-save-try-on');
  const outfitSection = document.getElementById('saved-outfits');
  const outfitStatus = document.getElementById('studio-outfit-status');
  const outfitName = document.getElementById('studio-outfit-name');
  const saved = document.getElementById('studio-saved');
  const wardrobeStatus = document.getElementById('studio-wardrobe-status');
  const removeOuterwear = document.getElementById('studio-remove-outerwear');
  const status = document.getElementById('studio-status');
  let activeGarment = 'top';
  let referenceBlob = null;
  let referenceVersion = 0;
  let loadingPhoto = false;
  let saving = false;
  let pendingImport = null;
  let sourceUrls = {};
  let triedOn = {};

  function say(message) {
    status.textContent = message;
  }

  function suggestedOutfitName() {
    const upper = styles.outerwear === 'none' ? 'top' : 'outerwear';
    return [upper, 'pants', 'shoes'].map(garment => {
      const item = triedOn[garment];
      const style = styles[garment];
      const color = colors[garment];
      if (item && item.style === style && item.color === color && item.name) {
        const words = [...item.name.trim().replace(/\s+/g, ' ')];
        if (words.length) return words.length <= 18 ? words.join('') : words.slice(0, 17).join('') + '…';
      }

      const styleName = garmentStyles[garment][style] || garmentNames[garment];
      const colorName = colorNames.get(color);
      return [colorName, styleName].filter(Boolean).join(/^[A-Za-z]/.test(styleName) ? ' ' : '');
    }).join(' · ');
  }

  function renderColors(updateRgb = true) {
    for (const [garment, color] of Object.entries(colors)) {
      studio.style.setProperty('--outfit-' + garment, color);
    }
    for (const button of garmentButtons) {
      const garment = button.dataset.garment;
      button.setAttribute('aria-pressed', String(garment === activeGarment));
      button.style.setProperty('--garment-color', colors[garment]);
    }

    const color = colors[activeGarment];
    colorInput.value = color;
    hexOutput.textContent = color.toUpperCase();
    outfitName.placeholder = suggestedOutfitName();
    if (updateRgb) {
      rgbInputs.forEach((input, index) => {
        input.value = parseInt(color.slice(index * 2 + 1, index * 2 + 3), 16);
      });
    }
  }

  function renderVariants() {
    for (const variant of variants) {
      variant.toggleAttribute('hidden', variant.dataset.modelStyle !== styles[variant.dataset.modelGarment]);
    }
    for (const button of garmentButtons) {
      button.dataset.equipped = String(styles[button.dataset.garment] !== 'none');
    }
    removeOuterwear.hidden = styles.outerwear === 'none';
    downloadGarment.disabled = styles[activeGarment] === 'none' || Boolean(pendingImport);
    outfitName.placeholder = suggestedOutfitName();
    studio.dispatchEvent(new Event('style-studio-garment-change'));
  }

  function renderStyles() {
    garmentStyle.replaceChildren(...Object.entries(garmentStyles[activeGarment]).map(([key, label]) => new Option(label, key)));
    garmentStyle.value = styles[activeGarment];
    renderVariants();
  }

  function rgbToHex(channels) {
    return '#' + Array.from(channels, number => number.toString(16).padStart(2, '0')).join('');
  }

  function setColor(color, garment = activeGarment, updateRgb = true) {
    colors[garment] = color.toLowerCase();
    renderColors(updateRgb);
  }

  function selectGarment(garment) {
    activeGarment = garment;
    renderStyles();
    renderColors();
  }

  garmentButtons.forEach(button => button.addEventListener('click', () => selectGarment(button.dataset.garment)));
  garmentStyle.addEventListener('change', () => {
    styles[activeGarment] = garmentStyle.value;
    renderVariants();
  });
  removeOuterwear.addEventListener('click', () => {
    styles.outerwear = 'none';
    renderStyles();
    wardrobeStatus.textContent = '已脱下外套。';
  });
  colorInput.addEventListener('input', () => setColor(colorInput.value));
  colorInput.addEventListener('change', () => setColor(colorInput.value));
  for (const swatch of swatches) {
    swatch.addEventListener('click', () => setColor(swatch.dataset.studioColor));
  }

  for (const input of rgbInputs) {
    input.addEventListener('input', () => {
      const channels = rgbInputs.map(field => field.valueAsNumber);
      if (channels.every(value => Number.isInteger(value) && value >= 0 && value <= 255)) {
        setColor(rgbToHex(channels), activeGarment, false);
      }
    });
    input.addEventListener('blur', () => {
      if (!Number.isInteger(input.valueAsNumber) || input.valueAsNumber < 0 || input.valueAsNumber > 255) {
        say('RGB 请分别输入 0 到 255 的整数。');
      }
      renderColors();
    });
  }

  function updateSaveButton() {
    const disabled = loadingPhoto || saving || Boolean(pendingImport);
    saveButton.disabled = disabled;
    tryOnSaveButton.disabled = disabled;
  }

  function setPendingImport(request) {
    pendingImport?.abort();
    pendingImport = request;
    updateSaveButton();
    downloadGarment.disabled = styles[activeGarment] === 'none' || Boolean(request);
    studio.dispatchEvent(new Event('style-studio-photo-change'));
  }

  async function showPhoto(blob, resizeUpload = false, signal) {
    const version = ++referenceVersion;
    const source = blob || '../assets/images/style/outfit-reference.webp';
    loadingPhoto = true;
    updateSaveButton();
    studio.dispatchEvent(new Event('style-studio-photo-change'));
    try {
      const preview = await window.styleGarmentImport.photoCanvas(source);
      const storedPhoto = resizeUpload
        ? await new Promise(resolve => preview.toBlob(resolve, 'image/webp', 0.86))
        : blob;
      if (signal?.aborted || version !== referenceVersion) return false;

      photo.width = preview.width;
      photo.height = preview.height;
      canvas.drawImage(preview, 0, 0);
      referenceBlob = storedPhoto || blob;
      photo.dataset.loaded = 'true';
      photo.hidden = false;
      photoReset.disabled = !referenceBlob;
      photoHint.textContent = referenceBlob
        ? '点照片可以给当前选中的部位取色。'
        : 'AI 生成的衣物示例图。点照片可以取色。';
      return true;
    } finally {
      if (version === referenceVersion) {
        loadingPhoto = false;
        updateSaveButton();
        studio.dispatchEvent(new Event('style-studio-photo-change'));
      }
    }
  }

  function sourceUrl(value) {
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch {
      return '';
    }
  }

  function reportImport(message, link = '') {
    importStatus.textContent = message;
    importSource.hidden = !link;
    if (link) importSource.href = link;
    else importSource.removeAttribute('href');
  }

  async function matchImport({ file, link }) {
    const request = new AbortController();
    const current = { garment: activeGarment, style: styles[activeGarment], color: colors[activeGarment] };
    setPendingImport(request);
    reportImport('正在识别衣物款式和颜色…');
    try {
      const { readSource, match } = window.styleGarmentImport;
      const source = file ? { photo: file, caption: file.name } : await readSource(link, request.signal);
      if (request.signal.aborted) return;
      if (source.photo && !(await showPhoto(source.photo, true, request.signal))) return;
      if (request.signal.aborted) return;
      const result = await match(source.photo ? photo : null, garmentStyles, current, source.caption);
      if (request.signal.aborted) return;
      if (!source.photo && !result.styleMatched && !result.color) {
        reportImport('无法读取链接里的衣物图片。可上传商品图或截图继续识别。', link);
        return;
      }
      if (!result.styleMatched && !result.color) {
        reportImport('已载入参考图。请选择款式，再点照片取色。');
        return;
      }
      const { garment, style, color, styleMatched } = result;
      styles[garment] = style;
      if (color) colors[garment] = color;
      if (link) sourceUrls[garment] = link;
      else delete sourceUrls[garment];
      selectGarment(garment);
      const chosenStyle = garmentStyles[garment][style];
      const colorMessage = color ? ' · ' + color.toUpperCase() : '';
      const details = [
        !styleMatched && '款式可按实物调整',
        !color && '可上传图片取色'
      ].filter(Boolean);
      reportImport('已生成' + chosenStyle + ' Q 版预览' + colorMessage + '。'
        + (details.length ? details.join('，') + '。' : ''), link);
    } catch {
      if (!request.signal.aborted) {
        reportImport(link
          ? '暂时无法读取此链接。可上传商品图或截图继续识别。'
          : '无法打开这张图片。请选择 JPG、PNG 或 WebP 图片。', link);
      }
    } finally {
      if (pendingImport === request) setPendingImport(null);
    }
  }

  photoInput.addEventListener('change', () => {
    const [file] = photoInput.files;
    photoInput.value = '';
    if (!file) return;
    if (file.size > window.styleGarmentImport.uploadLimit) {
      reportImport('请选择小于 24 MB 的图片。');
      return;
    }
    matchImport({ file });
  });
  importForm.addEventListener('submit', event => {
    event.preventDefault();
    const link = sourceUrl(importUrl.value.trim());
    if (!link) {
      reportImport('请输入完整的 HTTP 或 HTTPS 链接。');
      importUrl.focus();
      return;
    }
    matchImport({ link });
  });
  downloadGarment.addEventListener('click', async () => {
    const garment = activeGarment;
    const style = styles[garment];
    if (style === 'none') return;
    try {
      await window.downloadStyleGarment(studio, { garment, style, color: colors[garment] }, garmentStyles[garment][style]);
      reportImport('已导出当前单品的 Q 版 PNG。');
    } catch {
      reportImport('暂时无法导出当前单品。');
    }
  });
  photoReset.addEventListener('click', async () => {
    setPendingImport(null);
    importUrl.value = '';
    reportImport('');
    try {
      if (await showPhoto(null)) say('已恢复衣物示例图。');
    } catch {
      say('示例图暂时无法载入。');
    }
  });
  photo.addEventListener('click', event => {
    const bounds = photo.getBoundingClientRect();
    const x = Math.floor((event.clientX - bounds.left) * photo.width / bounds.width);
    const y = Math.floor((event.clientY - bounds.top) * photo.height / bounds.height);
    if (loadingPhoto || x < 0 || x >= photo.width || y < 0 || y >= photo.height) return;
    const [red, green, blue, alpha] = canvas.getImageData(x, y, 1, 1).data;
    if (!alpha) {
      say('这里是透明区域，请点在衣物上。');
      return;
    }
    setColor(rgbToHex([red, green, blue]));
    say(garmentNames[activeGarment] + '已设为 ' + hexOutput.textContent + '。');
  });

  eyedropper.addEventListener('click', async () => {
    if (typeof window.EyeDropper === 'function') {
      try {
        const garment = activeGarment;
        const { sRGBHex } = await new window.EyeDropper().open();
        setColor(sRGBHex, garment);
        say(garmentNames[garment] + '已设为 ' + sRGBHex.toUpperCase() + '。');
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    if (photo.dataset.loaded !== 'true') {
      say('请先选择一张参考照片。');
      return;
    }
    photoHint.textContent = '在' + (referenceBlob ? '参考照片' : 'AI 示例图') + '上点一下，即可给' + garmentNames[activeGarment] + '取色。';
    photo.scrollIntoView({ block: 'nearest' });
  });

  const referencePieces = [
    { name: '深蓝长袖衬衫', garment: 'top', style: 'shirt', color: '#3c5985' },
    { name: '灰米色拉链针织外套', garment: 'outerwear', style: 'knit-zip', color: '#bab09f' },
    { name: '炭灰细条纹阔腿裤', garment: 'pants', style: 'pinstripe-wide', color: '#383b42' },
    { name: '黑色皮鞋', garment: 'shoes', style: 'loafers', color: '#232428' },
  ];

  const library = new Promise((resolve, reject) => {
    const request = indexedDB.open('wzqls-style-studio', 3);
    request.onupgradeneeded = event => {
      const database = request.result;
      if (event.oldVersion < 1) database.createObjectStore('outfits', { keyPath: 'id', autoIncrement: true });
      if (event.oldVersion < 2) database.createObjectStore('wardrobe', { keyPath: 'id', autoIncrement: true });
      if (event.oldVersion < 3) {
        const wardrobe = request.transaction.objectStore('wardrobe');
        for (const piece of [...referencePieces].reverse()) {
          wardrobe.add({ ...piece, brand: '', model: '', photo: null });
        }
      }
    };
    request.onblocked = () => {
      const message = '请关闭其他打开的穿搭页，才能继续保存搭配和单品。';
      outfitStatus.textContent = message;
      say(message);
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error);
  });

  async function libraryData(collection, mode, action) {
    const db = await library;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(collection, mode);
      const request = action(transaction.objectStore(collection));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  function outfitCard(outfit) {
    const card = document.createElement('article');
    card.className = 'studio-saved-item';
    const title = document.createElement('strong');
    title.textContent = outfit.name;
    const swatches = document.createElement('div');
    swatches.className = 'studio-saved-swatches';
    swatches.setAttribute('role', 'img');
    const pieces = Object.entries(garmentNames).filter(([garment]) =>
      outfit.colors[garment] && (outfit.styles?.[garment] || defaultStyles[garment]) !== 'none');
    swatches.setAttribute('aria-label', pieces.map(([key, label]) => label + ' ' + outfit.colors[key].toUpperCase()).join('，'));
    for (const [garment] of pieces) {
      const swatch = document.createElement('span');
      swatch.className = 'studio-saved-swatch';
      swatch.style.backgroundColor = outfit.colors[garment];
      swatches.append(swatch);
    }
    const actions = document.createElement('div');
    actions.className = 'studio-saved-actions';
    const restore = document.createElement('button');
    restore.type = 'button';
    restore.className = 'btn ghost';
    restore.textContent = '载入';
    restore.setAttribute('aria-label', '载入 ' + outfit.name);
    restore.addEventListener('click', async () => {
      try {
        setPendingImport(null);
        importUrl.value = '';
        reportImport('');
        if (!(await showPhoto(outfit.photo))) return;
        Object.assign(colors, defaultColors, outfit.colors);
        Object.assign(styles, defaultStyles, outfit.styles);
        sourceUrls = { ...outfit.sourceUrls };
        triedOn = { ...outfit.triedOn };
        selectGarment(activeGarment);
        outfitName.value = outfit.autoNamed ? '' : outfit.name;
        garmentButtons.find(button => button.dataset.garment === activeGarment).focus();
        say('已载入「' + outfit.name + '」。');
      } catch {
        say('无法载入这套搭配的照片。');
      }
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn ghost';
    remove.textContent = '删除';
    remove.setAttribute('aria-label', '删除 ' + outfit.name);
    remove.addEventListener('click', async () => {
      try {
        await libraryData('outfits', 'readwrite', store => store.delete(outfit.id));
        await showSavedOutfits();
        outfitName.focus({ preventScroll: true });
        outfitStatus.textContent = '已删除「' + outfit.name + '」。';
      } catch {
        outfitStatus.textContent = '暂时无法删除这套搭配。';
      }
    });
    actions.append(restore, remove);
    card.append(title, swatches, actions);
    return card;
  }

  async function showSavedOutfits() {
    const entries = await libraryData('outfits', 'readonly', store => store.getAll());
    if (entries.length) {
      saved.replaceChildren(...entries.reverse().map(outfitCard));
    } else {
      saved.textContent = '还没有保存的搭配。';
    }
  }

  saveForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (saveButton.disabled) return;
    const customName = outfitName.value.trim();
    const name = customName || suggestedOutfitName();
    const outfit = {
      name,
      autoNamed: !customName,
      colors: { ...colors },
      styles: { ...styles },
      photo: referenceBlob,
      sourceUrls: { ...sourceUrls },
      triedOn: { ...triedOn }
    };
    saving = true;
    updateSaveButton();
    outfitStatus.textContent = '正在保存搭配…';
    if (event.submitter === tryOnSaveButton) {
      outfitSection.scrollIntoView({ block: 'start' });
      outfitSection.focus({ preventScroll: true });
    }
    try {
      await libraryData('outfits', 'readwrite', store => store.add(outfit));
      await showSavedOutfits();
      outfitStatus.textContent = '已保存「' + name + '」。';
    } catch {
      outfitStatus.textContent = '无法保存搭配，请检查浏览器是否允许本地存储，或尝试使用较小的照片。';
    } finally {
      saving = false;
      updateSaveButton();
    }
  });

  renderStyles();
  renderColors();
  window.initStyleWardrobe({
    studio,
    garmentNames,
    garmentStyles,
    getCurrentGarment: () => ({
      garment: activeGarment,
      style: styles[activeGarment],
      color: colors[activeGarment],
      photo: referenceBlob,
      sourceUrl: sourceUrl(sourceUrls[activeGarment]),
      loading: loadingPhoto || Boolean(pendingImport)
    }),
    applyGarment: async item => {
      setPendingImport(null);
      const link = sourceUrl(item.sourceUrl);
      if (link) sourceUrls[item.garment] = link;
      else delete sourceUrls[item.garment];
      importUrl.value = link;
      reportImport('');
      styles[item.garment] = item.style;
      colors[item.garment] = item.color;
      triedOn[item.garment] = { name: item.name, style: item.style, color: item.color };
      selectGarment(item.garment);
      if (item.photo) await showPhoto(item.photo);
    },
    wardrobeData: (mode, action) => libraryData('wardrobe', mode, action),
    say
  });
  showSavedOutfits().catch(() => { saved.textContent = '此浏览器暂时无法读取本地搭配。'; });
  showPhoto(null).catch(() => {
    photoHint.textContent = '示例图暂时无法载入，你仍可以选择自己的照片。';
  });
})();
