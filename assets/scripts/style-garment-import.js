(() => {
  const photoLimit = 12 * 1024 * 1024;
  const uploadLimit = 24 * 1024 * 1024;
  const pageLimit = 2 * 1024 * 1024;
  const photoType = /^image\/(?:jpeg|png|webp|avif|gif|bmp)$/i;
  const photoExtension = /\.(?:jpe?g|png|webp|avif|gif|bmp)$/i;

  const styleHints = [
    ['outerwear', 'hardshell', /冲锋衣|硬壳|\b(?:hard\s*shell|rain\s*shell|shell\s+jacket|gore\s*tex)\b/i],
    ['top', 'cable-sweater', /绞花|麻花(?:针织|毛衣)|\bcable\s*(?:knit|knitted)\b/i],
    ['outerwear', 'knit-zip', /拉链针织|针织[^，。]{0,10}拉链|(?:zip(?:pered)?|zip up)\s+(?:knit|cardigan)|(?:knit|cardigan)\b.{0,18}\bzip/i],
    ['pants', 'pinstripe-wide', /细条纹阔腿裤|条纹(?:西裤|长裤)|\bpinstripe(?:d|s)?\b/i],
    ['outerwear', 'coat', /大衣|风衣|羽绒服|\b(?:trench\s*coat|overcoat|long\s+coat|puffer\s+coat|coats?)\b/i],
    ['outerwear', 'jacket', /夹克|外套|冲锋衣|\b(?:jackets?|blazers?|windbreakers?|parkas?|overshirts?)\b/i],
    ['hat', 'beanie', /针织帽|毛线帽|冷帽|\b(?:beanies?|knit\s+hats?|watch\s+caps?)\b/i],
    ['hat', 'cap', /鸭舌帽|棒球帽|\b(?:(?:baseball|snapback) caps?|caps?|snapbacks?)\b/i],
    ['scarf', 'wrapped', /围巾|\b(?:scarfs?|scarves|mufflers?)\b/i],
    ['shoes', 'combat-boots', /马丁(?:靴|鞋)|\b(?:dr\.?\s*martens|doc\s*martens|combat\s+boots?)\b/i],
    ['shoes', 'hiking-shoes', /登山鞋|徒步鞋|越野鞋|萨[洛罗]蒙|\b(?:salomon|hiking\s+(?:shoes?|boots?)|trail\s+(?:shoes?|runners?))\b/i],
    ['shoes', 'dunk', /\bdunks?(?:\s*(?:low|high|sb))?\b/i],
    ['shoes', 'air-force-1', /空军(?:一|1)号|\b(?:air\s*force\s*(?:1|one)|af\s*1)\b/i],
    ['shoes', 'german-trainers', /德训鞋|\b(?:german\s+(?:army\s+)?trainers?|gat)\b/i],
    ['shoes', 'loafers', /乐福|休闲鞋|\b(?:loafers?|moccasins?)\b/i],
    ['shoes', 'dress-shoes', /皮鞋|牛津鞋|德比鞋|\b(?:(?:dress|leather|oxford)\s+shoes?|oxfords|derb(?:y|ies)\s+shoes?)\b/i],
    ['shoes', 'sneakers', /运动鞋|球鞋|跑鞋|帆布鞋|\b(?:sneakers?|trainers?|running\s+shoes?)\b/i],
    ['pants', 'shorts', /短裤|\b(?:shorts|bermudas?)\b/i],
    ['pants', 'straight', /长裤|直筒裤|牛仔裤|休闲裤|\b(?:pants|trousers|jeans|slacks|chinos)\b/i],
    ['top', 'sweater', /毛衣|针织衫|\b(?:sweaters?|pullovers?|jumpers?|knitwear)\b/i],
    ['top', 'shirt', /衬衫|衬衣|\b(?:button\s*(?:down|up)|dress\s+shirts?|oxford\s+shirts?)\b/i],
    ['top', 'long-sleeve', /长袖|\blong\s+sleeved?\b/i],
    ['top', 'tee', /短袖|t\s*恤|\b(?:t\s*shirts?|tees?)\b/i],
    ['top', 'shirt', /\bshirts?\b/i]
  ];

  const colorHints = [
    [/米白色?|奶油白色?|奶白色?|象牙白色?|米色|\b(?:ivory|beige|cream|off\s*white)\b/gi, '#f0e7d6'],
    [/炭灰色?|深灰色?|\b(?:charcoal|dark\s+gr[ae]y)\b/gi, '#45474f'],
    [/浅灰色?|\blight\s+gr[ae]y\b/gi, '#d2d2d2'],
    [/海军蓝色?|藏青色?|深蓝色?|\b(?:navy(?:\s+blue)?|dark\s+blue)\b/gi, '#273650'],
    [/浅蓝色?|天蓝色?|\b(?:light|sky)\s+blue\b/gi, '#83b5da'],
    [/酒红色?|勃艮第红色?|\b(?:burgundy|maroon|wine\s+red)\b/gi, '#792d45'],
    [/粉色|粉红色?|\bpink\b/gi, '#d48b9e'],
    [/橄榄绿色?|军绿色?|\bolive(?:\s+green)?\b/gi, '#666e48'],
    [/纯白色?|白色|\bwhite\b/gi, '#fafafa'],
    [/黑色|炭黑色?|\bblack\b/gi, '#222222'],
    [/灰色|\bgr[ae]y\b/gi, '#808080'],
    [/蓝色|\bblue\b/gi, '#346ca8'],
    [/红色|\bred\b/gi, '#ab3039'],
    [/绿色|\bgreen\b/gi, '#3f754e'],
    [/棕色|咖啡色|\bbrown\b/gi, '#76503b'],
    [/黄色|\byellow\b/gi, '#cfaf53'],
    [/紫色|\bpurple\b/gi, '#795ba0'],
    [/橙色|\borange\b/gi, '#c86d3a']
  ];

  function urlCaption(url) {
    const params = ['name', 'title', 'category', 'style', 'color']
      .map(key => url.searchParams.get(key)).filter(Boolean);
    let path = url.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {
      // Some product URLs contain malformed percent escapes.
    }
    return [path, ...params].join(' ');
  }

  function bingImageSource(value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    if (url.hostname !== 'bing.com' && !url.hostname.endsWith('.bing.com')) return null;
    if (!/^\/images(?:\/(?:search|detail))?\/?$/i.test(url.pathname)) return null;

    const params = new Map([...url.searchParams].map(([key, value]) => [key.toLowerCase(), value]));
    const caption = [params.get('title'), params.get('q')].filter(Boolean).join(' ');
    for (const key of ['mediaurl', 'imgurl', 'murl']) {
      const address = params.get(key);
      if (!address) continue;
      let image;
      try {
        image = new URL(address);
      } catch {
        continue;
      }
      if (!['https:', 'http:'].includes(image.protocol) || image.username || image.password) continue;
      return { imageUrl: image.href, caption: [caption, urlCaption(image)].filter(Boolean).join(' ') };
    }
    return { imageUrl: '', caption };
  }

  async function readBody(response, limit, type) {
    if (Number(response.headers.get('content-length')) > limit || !response.body) {
      throw new Error('Import response is unavailable or too large');
    }
    const reader = response.body.getReader();
    let size = 0;
    const chunks = [];
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) {
          await reader.cancel();
          throw new Error('Import response is too large');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    return new Blob(chunks, { type });
  }

  function productData(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const markup = template.content;
    const meta = name => markup.querySelector('meta[property="' + name + '" i], meta[name="' + name + '" i]')?.content;
    const entries = [];
    for (const script of markup.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        entries.push(JSON.parse(script.textContent));
      } catch {
        // Open Graph and the document title remain available.
      }
    }
    const queue = [...entries];
    let product;
    for (let index = 0; index < queue.length && index < 200; index++) {
      const node = queue[index];
      if (Array.isArray(node)) {
        queue.push(...node.slice(0, 200));
      } else if (node && typeof node === 'object') {
        const types = [node['@type']].flat();
        if (types.some(type => typeof type === 'string' && /(?:^|\/)Product$/i.test(type))) {
          product = node;
          break;
        }
        queue.push(node['@graph'], node.mainEntity);
      }
    }
    const title = [product?.name, meta('og:title'), markup.querySelector('title')?.textContent]
      .find(text => typeof text === 'string' && text.trim());
    const caption = [title, product?.color, product?.category]
      .flat().filter(text => typeof text === 'string').join(' ').slice(0, 1200);
    const images = [product?.image, meta('og:image:secure_url'), meta('og:image'), meta('twitter:image')]
      .flat().map(image => typeof image === 'object' && image !== null ? image.contentUrl || image.url : image)
      .filter(image => typeof image === 'string' && image.trim());
    return { caption, images };
  }

  async function readSource(value, signal) {
    const url = new URL(value);
    let caption = urlCaption(url);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
      return { photo: null, caption: '' };
    }
    if (signal?.aborted) throw signal.reason;
    const bing = bingImageSource(url);
    if (bing && !bing.imageUrl) return { photo: null, caption: '' };
    const target = bing ? new URL(bing.imageUrl) : url;
    if (bing) caption = bing.caption;
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, 12000);
    signal?.addEventListener('abort', abort, { once: true });
    const request = target => fetch(target, {
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer'
    });

    function imageType(response, target) {
      const type = response.headers.get('content-type')?.split(';')[0].trim();
      if (photoType.test(type || '')) return type;
      if ((!type || type === 'application/octet-stream') && photoExtension.test(target.pathname)) return '';
      return null;
    }

    try {
      const response = await request(target);
      if (!response.ok) return { photo: null, caption };
      const type = imageType(response, target);
      if (type !== null) return { photo: await readBody(response, photoLimit, type), caption };
      if (bing) return { photo: null, caption };

      if (!/^text\/html\b|^application\/xhtml\+xml\b/i.test(response.headers.get('content-type') || '')) {
        return { photo: null, caption };
      }
      const html = await (await readBody(response, pageLimit, 'text/html')).text();
      const data = productData(html);
      caption = data.caption || caption;
      for (const source of [...new Set(data.images)].slice(0, 3)) {
        try {
          const target = new URL(source, response.url || url);
          if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password) continue;
          const image = await request(target);
          const type = imageType(image, target);
          if (image.ok && type !== null) return { photo: await readBody(image, photoLimit, type), caption };
        } catch (error) {
          if (controller.signal.aborted) throw error;
        }
      }
    } catch (error) {
      if (signal?.aborted) throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
    return { photo: null, caption };
  }

  function rgbAt(data, index) {
    return [data[index * 4], data[index * 4 + 1], data[index * 4 + 2]];
  }

  function dominantColor(data, indices, weightOf = () => 1) {
    const bins = new Map();
    let total = 0;
    for (const index of indices) {
      if (data[index * 4 + 3] < 128) continue;
      const rgb = rgbAt(data, index);
      const key = rgb.map(value => Math.round(value / 16)).join('/');
      const weight = weightOf(index);
      const bin = bins.get(key) || { weight: 0, channels: [0, 0, 0] };
      total += weight;
      bin.weight += weight;
      rgb.forEach((value, channel) => { bin.channels[channel] += value * weight; });
      bins.set(key, bin);
    }
    const largest = [...bins.values()].reduce((best, bin) => !best || bin.weight > best.weight ? bin : best, null);
    return largest && {
      rgb: largest.channels.map(value => Math.round(value / largest.weight)),
      share: largest.weight / total
    };
  }

  function imageSample(canvas) {
    const scale = 128 / Math.max(canvas.width, canvas.height);
    const sample = document.createElement('canvas');
    sample.width = Math.max(1, Math.round(canvas.width * scale));
    sample.height = Math.max(1, Math.round(canvas.height * scale));
    const context = sample.getContext('2d', { willReadFrequently: true });
    context.drawImage(canvas, 0, 0, sample.width, sample.height);
    return context.getImageData(0, 0, sample.width, sample.height);
  }

  function foreground({ data, width, height }) {
    const edges = [];
    for (let x = 0; x < width; x++) edges.push(x, x + (height - 1) * width);
    for (let y = 1; y < height - 1; y++) edges.push(y * width, (y + 1) * width - 1);
    const transparent = edges.filter(index => data[index * 4 + 3] < 128).length / edges.length > 0.4;
    const background = dominantColor(data, edges);
    if (!transparent && (!background || background.share < 0.54)) return null;

    const area = width * height;
    const mask = new Uint8Array(area);
    const threshold = background?.share > 0.87 ? 11 : 25;
    for (let index = 0; index < area; index++) {
      if (data[index * 4 + 3] < 128) continue;
      const delta = transparent ? Infinity : rgbAt(data, index)
        .reduce((total, value, channel) => total + Math.abs(value - background.rgb[channel]), 0);
      mask[index] = Number(delta > threshold);
    }
    const queue = new Int32Array(area);
    let best;
    for (let index = 0; index < area; index++) {
      if (!mask[index]) continue;
      let end = 0;
      let left = width;
      let right = 0;
      let top = height;
      let bottom = 0;
      function enqueue(pixel) {
        if (!mask[pixel]) return;
        mask[pixel] = 0;
        queue[end++] = pixel;
      }
      enqueue(index);
      for (let head = 0; head < end; head++) {
        const pixel = queue[head];
        const x = pixel % width;
        const y = Math.floor(pixel / width);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        if (x > 0) enqueue(pixel - 1);
        if (x < width - 1) enqueue(pixel + 1);
        if (y > 0) enqueue(pixel - width);
        if (y < height - 1) enqueue(pixel + width);
      }

      if (end < area * 0.018) continue;
      const centerDistance = Math.hypot((left + right + 1) / (2 * width) - 0.5, (top + bottom + 1) / (2 * height) - 0.5);
      const score = end * (1 - 0.6 * centerDistance);
      if (!best || score > best.score) {
        best = { left, right, top, bottom, score, pixels: queue.slice(0, end) };
      }
    }
    return best || null;
  }

  function shapeStyle({ width, height }, shape, current) {
    if (!shape) return null;
    const { left, right, top, bottom, pixels } = shape;
    const span = right - left + 1;
    const rise = bottom - top + 1;
    if (span < 16 || rise < 16 || pixels.length > width * height * 0.86) return null;
    if (left === 0 || right === width - 1 || top === 0 || bottom === height - 1) return null;

    const ratio = span / rise;
    const rows = Array.from({ length: rise }, () => []);
    for (const pixel of pixels) {
      const x = (pixel % width - left) / span;
      const y = Math.floor(pixel / width) - top;
      rows[y].push(x);
    }
    const rowAt = fraction => rows[Math.round((rise - 1) * fraction)];
    const rowSpan = fraction => {
      const row = rowAt(fraction);
      return row.length ? Math.max(...row) - Math.min(...row) : 0;
    };
    const isSplit = row => row.some(x => x < 0.35) && row.some(x => x > 0.65)
      && !row.some(x => x > 0.465 && x < 0.535);
    const splitRows = [0.59, 0.68, 0.77, 0.86, 0.93].filter(level => isSplit(rowAt(level))).length;
    const solidWaist = rowAt(0.18).some(x => x > 0.44 && x < 0.56);
    if (splitRows >= 4 && solidWaist) {
      if (ratio < 0.69) return ['pants', 'straight'];
      if (ratio <= 1.5 && ratio >= 0.76) return ['pants', 'shorts'];
    }

    const broadShoulders = rowSpan(0.28) > 0.8;
    const solidTorso = [0.34, 0.48, 0.62].every(level => rowAt(level).some(x => x > 0.44 && x < 0.56));
    if (!broadShoulders || !solidTorso || splitRows) return null;
    if (current.garment === 'outerwear') {
      if (ratio < 0.68 && rowSpan(0.8) < 0.73) return ['outerwear', 'coat'];
      if (ratio > 0.85 && rowSpan(0.65) > 0.74) return ['outerwear', 'jacket'];
      return null;
    }
    if (ratio > 0.91 && rowSpan(0.58) < 0.68 && rowSpan(0.81) > 0.33 && rowSpan(0.81) < 0.68) {
      return ['top', 'tee'];
    }
    if (current.garment === 'top' && rowSpan(0.71) > 0.76 && rowSpan(0.9) < 0.69
        && current.style !== 'shirt' && current.style !== 'sweater') {
      return ['top', 'long-sleeve'];
    }
    return null;
  }

  function namedColor(caption) {
    const matches = new Set();
    // Remove compound names before trying broader terms such as white or blue.
    let rest = caption;
    for (const [pattern, color] of colorHints) {
      rest = rest.replace(pattern, () => {
        matches.add(color);
        return ' ';
      });
    }
    return matches.size === 1 ? [...matches][0] : null;
  }

  function match(canvas, garmentStyles, current, caption = '') {
    const source = caption.slice(0, 1600).replace(/[_–—-]+/g, ' ');
    const hint = styleHints.find(([garment, style, pattern]) => garmentStyles[garment]?.[style] && pattern.test(source));
    let styleMatch = hint;
    let color;
    if (canvas?.width && canvas.height) {
      const sample = imageSample(canvas);
      const shape = foreground(sample);
      styleMatch ||= shapeStyle(sample, shape, current);
      const area = sample.width * sample.height;
      const center = index => {
        const x = (index % sample.width + 0.5) / sample.width;
        const y = (Math.floor(index / sample.width) + 0.5) / sample.height;
        return 1 - Math.hypot(x - 0.5, y - 0.5);
      };
      // With a busy background there is no reliable silhouette. Use a clear
      // color cluster in the center only if it substantially dominates.
      const indices = shape?.pixels || Array.from({ length: area }, (_, index) => index)
        .filter(index => center(index) > 0.76);
      const winner = dominantColor(sample.data, indices, center);
      if (winner && winner.share >= (shape ? 0.15 : 0.5)) {
        color = '#' + winner.rgb.map(value => value.toString(16).padStart(2, '0')).join('');
      }
    }
    const garment = styleMatch?.[0] || current.garment;
    const options = garmentStyles[garment];
    const style = styleMatch?.[1] || (current.style !== 'none' && options[current.style]
      ? current.style : Object.keys(options).find(value => value !== 'none'));
    return { garment, style, color: color || namedColor(source), styleMatched: Boolean(styleMatch) };
  }

  async function photoCanvas(input) {
    const objectUrl = input instanceof Blob ? URL.createObjectURL(input) : null;
    const image = new Image();
    try {
      image.src = objectUrl || input;
      await image.decode();
      const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas;
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }

  const searchAliases = [
    [/始祖鸟|arc\s*[’']\s*teryx|arcteryx/gi, " Arc'teryx "],
    [/拉(?:尔)?夫[·．.\s-]*劳伦/gi, ' Ralph Lauren '],
    [/优衣库/gi, ' Uniqlo '],
    [/北面|乐斯菲斯/gi, ' The North Face '],
    [/巴塔哥尼亚/gi, ' Patagonia '],
    [/耐克/gi, ' Nike '],
    [/阿迪达斯/gi, ' Adidas '],
    [/新百伦/gi, ' New Balance '],
    [/冲锋衣/gi, ' jacket '],
    [/绞花毛衣|麻花毛衣/gi, ' cable knit sweater '],
    [/毛衣|针织衫/gi, ' sweater '],
    [/针织开衫|开衫/gi, ' cardigan '],
    [/衬衫|衬衣/gi, ' shirt '],
    [/外套|夹克/gi, ' jacket '],
    [/长裤|西裤/gi, ' trousers '],
    [/牛仔裤/gi, ' jeans '],
    [/运动鞋/gi, ' sneakers '],
    [/皮鞋/gi, ' leather shoes '],
    [/黑色/gi, ' black '],
    [/蓝色/gi, ' blue '],
    [/白色/gi, ' white '],
    [/灰色/gi, ' gray '],
    [/米色/gi, ' beige ']
  ];
  const imageSearchCache = new Map();

  const referenceSamples = new Map([
    ["arc'teryx jacket", {
      title: "Arc'teryx Alpha SV 橙色冲锋衣",
      image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8d/Arcteryx_AlphaSV_orange_jacket_men.jpg/500px-Arcteryx_AlphaSV_orange_jacket_men.jpg',
      source: 'https://commons.wikimedia.org/wiki/File:Arcteryx_AlphaSV_orange_jacket_men.jpg',
      provider: 'Wikimedia Commons',
      creator: 'Jjanhone',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      sample: true,
    }],
    ['ralph lauren sweater', {
      title: 'Polo Ralph Lauren 拼肩毛衣',
      image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/Polo_Ralph_Lauren_Gun_Patch_Sweater_%2813973497074%29.jpg/250px-Polo_Ralph_Lauren_Gun_Patch_Sweater_%2813973497074%29.jpg',
      source: 'https://commons.wikimedia.org/wiki/File:Polo_Ralph_Lauren_Gun_Patch_Sweater_(13973497074).jpg',
      provider: 'Wikimedia Commons',
      creator: 'Robert Sheie',
      license: 'CC BY 2.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
      sample: true,
    }],
  ]);

  function httpsLink(value) {
    if (typeof value !== 'string') return '';
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch {
      return '';
    }
  }

  async function getSearchJson(url, signal) {
    if (signal.aborted) throw signal.reason;
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, 8000);
    signal.addEventListener('abort', abort, { once: true });
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw new Error('Image search failed');
      return await response.json();
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
  }

  async function searchOpenverse(query, signal) {
    const url = new URL('https://api.openverse.org/v1/images/');
    url.search = new URLSearchParams({ q: query, page_size: '6' });
    const data = await getSearchJson(url, signal);
    const candidates = [];
    for (const item of Array.isArray(data.results) ? data.results : []) {
      if (!item) continue;
      const image = httpsLink(item.thumbnail);
      const source = httpsLink(item.foreign_landing_url);
      if (!image || !source) continue;
      const title = typeof item.title === 'string' ? item.title.trim().slice(0, 110) : '';
      const creator = typeof item.creator === 'string' ? item.creator.trim().slice(0, 55) : '';
      const license = typeof item.license === 'string' ? item.license.toUpperCase().slice(0, 16) : '';
      const version = typeof item.license_version === 'string' ? item.license_version.slice(0, 8) : '';
      candidates.push({ image, source, title: title || '衣物参考图', creator, provider: 'Openverse',
        license: license && (['CC0', 'PDM'].includes(license) ? license : ['CC', license, version].filter(Boolean).join(' ')) });
      if (candidates.length === 6) break;
    }
    return candidates;
  }

  async function searchCommons(query, signal) {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.search = new URLSearchParams({
      origin: '*', format: 'json', formatversion: '2', action: 'query',
      generator: 'search', gsrnamespace: '6', gsrlimit: '6', gsrsearch: query + ' filetype:bitmap',
      prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiurlwidth: '320',
      iiextmetadatafilter: 'Artist|LicenseShortName',
    });
    const data = await getSearchJson(url, signal);
    if (data.error) throw new Error('Wikimedia image search failed');
    const metadataText = entry => String(entry?.value || '').replace(/<[^>]*>/g, '').trim().slice(0, 55);
    const pages = Array.isArray(data.query?.pages) ? data.query.pages : [];
    return pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).flatMap(page => {
      const details = page.imageinfo?.[0];
      if (!/^image\/(?:jpeg|png|webp)$/i.test(details?.mime || '')) return [];
      const image = httpsLink(details.thumburl || details.url);
      const source = httpsLink(details.descriptionurl);
      if (!image || !source) return [];
      return [{
        image, source, provider: 'Wikimedia Commons',
        title: (page.title || '').replace(/^File:/i, '').replace(/\.[a-z]+$/i, '').slice(0, 110) || '衣物参考图',
        creator: metadataText(details.extmetadata?.Artist),
        license: metadataText(details.extmetadata?.LicenseShortName),
      }];
    });
  }

  async function searchImages(keywords, signal) {
    const query = searchAliases.reduce((term, [pattern, alias]) => term.replace(pattern, alias), keywords)
      .replace(/\s+/g, ' ').trim();
    const cacheKey = query.toLowerCase();
    const sample = referenceSamples.get(cacheKey);
    if (imageSearchCache.has(cacheKey)) return imageSearchCache.get(cacheKey);

    let candidates = [];
    let openverseFailed = false;
    try {
      candidates = await searchOpenverse(query, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      openverseFailed = true;
    }
    if (!candidates.length) {
      try {
        candidates = await searchCommons(query, signal);
      } catch (error) {
        if (signal.aborted || (openverseFailed && !sample)) throw error;
      }
    }
    if (candidates.length) {
      if (imageSearchCache.size >= 8) imageSearchCache.delete(imageSearchCache.keys().next().value);
      imageSearchCache.set(cacheKey, candidates);
    }
    return candidates.length || !sample ? candidates : [sample];
  }

  window.styleGarmentImport = { readSource, bingImageSource, match, photoCanvas, searchImages, uploadLimit };
})();
