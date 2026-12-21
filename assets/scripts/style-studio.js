(() => {
  const studio = document.getElementById('style-studio');
  const garmentNames = { top: '上衣', pants: '裤子', shoes: '鞋子' };
  const garmentStyles = {
    top: { tee: '短袖', 'long-sleeve': '长袖', sweater: '毛衣' },
    pants: { straight: '直筒裤', shorts: '短裤' },
    shoes: { loafers: '休闲鞋', sneakers: '运动鞋' }
  };
  const defaultStyles = { top: 'tee', pants: 'straight', shoes: 'loafers' };
  const styles = { ...defaultStyles };
  const colors = { top: '#fafafa', pants: '#45474f', shoes: '#222222' };
  const garmentButtons = [...studio.querySelectorAll('button[data-garment]')];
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
  const canvas = photo.getContext('2d', { willReadFrequently: true });
  const saveForm = document.getElementById('studio-save-form');
  const saveButton = saveForm.querySelector('button[type="submit"]');
  const outfitName = document.getElementById('studio-outfit-name');
  const saved = document.getElementById('studio-saved');
  const status = document.getElementById('studio-status');
  let activeGarment = 'top';
  let referenceBlob = null;
  let referenceVersion = 0;
  let loadingPhoto = false;
  let saving = false;

  function say(message) {
    status.textContent = message;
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

  garmentButtons.forEach(button => button.addEventListener('click', () => {
    activeGarment = button.dataset.garment;
    renderStyles();
    renderColors();
  }));
  garmentStyle.addEventListener('change', () => {
    styles[activeGarment] = garmentStyle.value;
    renderVariants();
  });
  colorInput.addEventListener('input', () => setColor(colorInput.value));
  colorInput.addEventListener('change', () => setColor(colorInput.value));
  for (const swatch of studio.querySelectorAll('button[data-studio-color]')) {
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
    saveButton.disabled = loadingPhoto || saving;
  }

  async function showPhoto(blob, resizeUpload = false) {
    const version = ++referenceVersion;
    const image = new Image();
    const source = blob ? URL.createObjectURL(blob) : '../assets/images/style/outfit-reference.webp';
    loadingPhoto = true;
    updateSaveButton();
    studio.dispatchEvent(new Event('style-studio-photo-change'));
    try {
      image.src = source;
      await image.decode();
      const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
      const preview = document.createElement('canvas');
      preview.width = Math.max(1, Math.round(image.naturalWidth * scale));
      preview.height = Math.max(1, Math.round(image.naturalHeight * scale));
      preview.getContext('2d').drawImage(image, 0, 0, preview.width, preview.height);
      const storedPhoto = resizeUpload
        ? await new Promise(resolve => preview.toBlob(resolve, 'image/webp', 0.86))
        : blob;
      if (version !== referenceVersion) return false;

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
      if (blob) URL.revokeObjectURL(source);
      if (version === referenceVersion) {
        loadingPhoto = false;
        updateSaveButton();
        studio.dispatchEvent(new Event('style-studio-photo-change'));
      }
    }
  }

  photoInput.addEventListener('change', async () => {
    const [file] = photoInput.files;
    photoInput.value = '';
    if (!file) return;
    try {
      if (await showPhoto(file, true)) say('参考照片已载入。点一下衣物就能取色。');
    } catch {
      say('无法打开这张照片。请选择 JPG、PNG 或 WebP 图片。');
    }
  });
  photoReset.addEventListener('click', async () => {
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

  const library = new Promise((resolve, reject) => {
    const request = indexedDB.open('wzqls-style-studio', 2);
    request.onupgradeneeded = event => {
      if (event.oldVersion < 1) request.result.createObjectStore('outfits', { keyPath: 'id', autoIncrement: true });
      request.result.createObjectStore('wardrobe', { keyPath: 'id', autoIncrement: true });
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
    swatches.setAttribute('aria-label', Object.entries(garmentNames).map(([key, label]) => label + ' ' + outfit.colors[key].toUpperCase()).join('，'));
    for (const garment of Object.keys(garmentNames)) {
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
        if (!(await showPhoto(outfit.photo))) return;
        Object.assign(colors, outfit.colors);
        Object.assign(styles, defaultStyles, outfit.styles);
        renderColors();
        renderStyles();
        outfitName.value = outfit.name;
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
        say('已删除「' + outfit.name + '」。');
      } catch {
        say('暂时无法删除这套搭配。');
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
    const timeLabel = new Intl.DateTimeFormat('zh-CN', {
      month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(new Date());
    const name = outfitName.value.trim() || '搭配 ' + timeLabel;
    const outfit = { name, colors: { ...colors }, styles: { ...styles }, photo: referenceBlob };
    saving = true;
    updateSaveButton();
    try {
      await libraryData('outfits', 'readwrite', store => store.add(outfit));
      await showSavedOutfits();
      say('已保存「' + name + '」。');
    } catch {
      say('无法保存搭配，请检查浏览器是否允许本地存储，或尝试使用较小的照片。');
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
      loading: loadingPhoto
    }),
    applyGarment: async item => {
      activeGarment = item.garment;
      styles[activeGarment] = item.style;
      setColor(item.color);
      renderStyles();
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
