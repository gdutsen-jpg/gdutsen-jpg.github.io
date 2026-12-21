(() => {
  const provider = 'Wikimedia Commons';
  const maxResults = 6;
  const requestTimeout = 4200;
  const cache = new Map();
  const shellQuery = /冲锋衣|衝鋒衣|防[雨水]外套|\b(?:hard[\s-]?shells?(?: jackets?)?|(?:rain|waterproof)[\s-]*jackets?)\b/gi;
  const shellEvidence = /冲锋衣|衝鋒衣|防[雨水]外套|\b(?:hard[\s-]?shells?|rainwear|rain[\s-]*(?:jackets?|coats?)|waterproof|gore[\s-]*tex|alpha\s+(?:sv|ar|lt|fl)|beta\s+(?:sv|ar|lt|sl)|storm cruiser|versalite|torrent flier)\b/i;

  const aliases = [
    [/始祖[鸟鳥]|\barc\s*['-]?\s*teryx\b/gi, "Arc'teryx"],
    [/拉(?:尔|爾)?夫[·．.\s-]*[劳勞][伦倫]|\bpolo\s+ralph\s+lauren\b/gi, 'Ralph Lauren'],
    [/优衣库|優衣庫|ユニクロ/gi, 'Uniqlo'],
    [/\bmont[\s-]*bell\b|モンベル|蒙(?:特)?[贝貝][尔爾]|梦倍路/gi, 'Montbell'],
    [/北面|乐斯菲斯|樂斯菲斯|\btnf\b/gi, 'The North Face'],
    [/巴塔哥尼亚|巴塔哥尼亞/gi, 'Patagonia'],
    [/\balpha[\s-]*sv\b/gi, 'Alpha SV'],
    [/耐克/gi, 'Nike'],
    [/阿迪达斯|阿迪達斯/gi, 'Adidas'],
    [/新百伦|新百倫/gi, 'New Balance'],
    [/哥伦比亚|哥倫比亞/gi, 'Columbia'],
    [/\b(?:tee|t)[\s-]*shirts?\b|t\s*[-–]?\s*恤/gi, 'T-shirt'],
    [shellQuery, 'jacket'],
    [/绞花毛衣|絞花毛衣|麻花毛衣|\bcable[\s-]+knit\b/gi, 'cable knit sweater'],
    [/针织开衫|針織開衫|开衫|開衫/gi, 'cardigan'],
    [/毛衣|针织衫|針織衫|\b(?:jumpers?|pullovers?)\b/gi, 'sweater'],
    [/衬衫|襯衫|衬衣|襯衣/gi, 'shirt'],
    [/外套|夹克|夾克/gi, 'jacket'],
    [/羽绒服|羽絨服/gi, 'down jacket'],
    [/连衣裙|連衣裙/gi, 'dress'],
    [/牛仔裤|牛仔褲/gi, 'jeans'],
    [/长裤|長褲|西裤|西褲|\bpants\b/gi, 'trousers'],
    [/短裤|短褲/gi, 'shorts'],
    [/运动鞋|運動鞋|跑鞋/gi, 'sneakers'],
    [/皮鞋/gi, 'leather shoes'],
    [/黑色/gi, 'black'], [/蓝色|藍色/gi, 'blue'], [/白色/gi, 'white'],
    [/灰色|\bgrey\b/gi, 'gray'], [/米色/gi, 'beige'], [/橙色/gi, 'orange'],
    [/绿色|綠色/gi, 'green'], [/红色|紅色/gi, 'red'],
  ];

  const brandPattern = /\b(?:arc'teryx|ralph lauren|uniqlo|montbell|the north face|patagonia|nike|adidas|new balance|columbia)\b/g;
  const garments = [
    [/\bt-shirt\b/, /\b(?:t-shirt|tee)s?\b/],
    [/\bcardigan\b/, /\bcardigans?\b/],
    [/\bsweater\b/, /\b(?:sweaters?|cardigans?|knitwear)\b/],
    [/\bshirt\b/, /(?:^|[\s(])shirts?\b/],
    [/\b(?:jacket|coat)\b/, /\b(?:jackets?|coats?|parkas?|anoraks?|hardshells?)\b/],
    [/\bjeans\b/, /\bjeans\b/],
    [/\btrousers\b/, /\b(?:trousers|chinos)\b/],
    [/\bshorts\b/, /\bshorts\b/],
    [/\bsneakers\b/, /\b(?:sneakers?|trainers?|running shoes)\b/],
    [/\bshoes\b/, /\b(?:shoes?|boots?|loafers?)\b/],
    [/\bdress\b/, /\bdress(?:es)?\b/],
  ];
  const nonGarmentTitle = /\b(?:logos?|tags?|signage|signboards?|hangtags?|care labels?|fabric swatches?)\b/i;
  const genericTerms = /\b(?:mens?|men's|womens?|women's|male|female|unisex|clothing|apparel|fashion|products?|pictures?|images?|photos?|garments?)\b/g;
  const resultMime = /^image\/(?:jpeg|png|webp)$/i;

  const samples = [
    {
      title: "Arc'teryx Alpha SV 橙色冲锋衣",
      image: new URL('../assets/images/wardrobe-references/arcteryx-alpha-sv.webp', location.href).href,
      source: 'https://commons.wikimedia.org/wiki/File:Arcteryx_AlphaSV_orange_jacket_men.jpg',
      creator: 'Jjanhone',
      license: 'CC BY-SA 4.0 · WebP 转存',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
    {
      title: 'Polo Ralph Lauren 拼肩毛衣',
      image: new URL('../assets/images/wardrobe-references/polo-ralph-lauren-sweater.webp', location.href).href,
      source: 'https://commons.wikimedia.org/wiki/File:Polo_Ralph_Lauren_Gun_Patch_Sweater_(13973497074).jpg',
      creator: 'Robert Sheie',
      license: 'CC BY 2.0 · WebP 转存',
      licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    },
  ];

  function normalize(value) {
    const input = value.normalize('NFKC').replace(/[’‘]/g, "'").replace(/_/g, ' ');
    return aliases.reduce((text, [pattern, word]) => text.replace(pattern, ` ${word} `), input)
      .replace(/\bsweater\s+sweater\b/gi, 'sweater')
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function queryIntent(query, shell) {
    const brand = query.match(brandPattern)?.[0];
    const garment = garments.find(([word]) => word.test(query));
    let extraTerms = query;
    if (brand) extraTerms = extraTerms.replace(brand, ' ');
    if (garment) extraTerms = extraTerms.replace(garment[0], ' ');
    const qualifiers = extraTerms.replace(genericTerms, ' ').match(/[a-z0-9]+|[\u3400-\u9fff]+/g) || [];
    return { brand, garment, qualifiers, shell };
  }

  function matchResult(intent, value) {
    const text = normalize(value);
    if (intent.brand && !(text.match(brandPattern) || []).includes(intent.brand)) return false;
    if (intent.shell && !shellEvidence.test(value) && !shellEvidence.test(text)) return false;
    if (intent.garment && !intent.garment[1].test(text)) return false;
    if (!intent.garment && !garments.some(([, candidate]) => candidate.test(text))) return false;
    const words = new Set(text.match(/[a-z0-9]+/g) || []);
    return intent.qualifiers.every(term => words.has(term) || (/[^\x00-\x7f]/.test(term) && text.includes(term)));
  }

  function metadataText(entry, maxLength = 250) {
    if (typeof entry?.value !== 'string') return '';
    return entry.value.replace(/<[^>]*>/g, ' ')
      .replace(/&(?:nbsp|#160);/gi, ' ').replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ').trim().slice(0, maxLength);
  }

  function httpsUrl(value) {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password && !url.port ? url : null;
    } catch {
      return null;
    }
  }

  function commonsResult(page, intent) {
    const info = page?.imageinfo?.[0];
    if (!resultMime.test(info?.mime || '')) return null;
    const image = httpsUrl(info.thumburl);
    const source = httpsUrl(info.descriptionurl);
    if (!['thumb.wikimedia.org', 'upload.wikimedia.org'].includes(image?.hostname) ||
      !image.pathname.startsWith('/wikipedia/commons/') ||
      source?.hostname !== 'commons.wikimedia.org' || !source.pathname.startsWith('/wiki/File:')) return null;

    const values = info.extmetadata || {};
    const title = String(page.title || '').replace(/^File:/i, '').replace(/\.[a-z\d]+$/i, '').replace(/_/g, ' ').trim();
    if (!title || nonGarmentTitle.test(title)) return null;
    const identity = [title, metadataText(values.ObjectName), metadataText(values.Categories, 600)].join(' ');
    const titleMatches = matchResult(intent, title);
    if (!titleMatches && !matchResult(intent, identity)) return null;

    const creator = metadataText(values.Artist, 80);
    const license = metadataText(values.LicenseShortName, 40);
    const licenseValue = values.LicenseUrl?.value;
    const licenseUrl = httpsUrl(typeof licenseValue === 'string' ? licenseValue.replace(/^http:\/\//i, 'https://') : '');
    const attributionLicense = /^CC BY(?:-SA)? \d(?:\.\d)?$/i.test(license);
    if (!attributionLicense && !/^(?:CC0(?: 1\.0)?|public domain)$/i.test(license)) return null;
    const creativeCommonsLink = licenseUrl?.hostname === 'creativecommons.org' &&
      /^\/(?:licenses\/by(?:-sa)?\/|publicdomain\/(?:zero|mark)\/)/.test(licenseUrl.pathname);
    if (attributionLicense && (!creator || !creativeCommonsLink)) return null;
    return {
      score: titleMatches ? 1 : 0,
      result: {
        title: title.slice(0, 120), image: image.href, source: source.href, provider,
        ...(creator ? { creator } : {}),
        ...(license ? { license } : {}),
        ...(creativeCommonsLink ? { licenseUrl: licenseUrl.href } : {}),
      },
    };
  }

  async function queryCommons(query, intent, signal) {
    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    const timeout = setTimeout(() => controller.abort(new Error('Wikimedia Commons search timed out')), requestTimeout);
    signal?.addEventListener('abort', abort, { once: true });
    const endpoint = new URL('https://commons.wikimedia.org/w/api.php');
    endpoint.search = new URLSearchParams({
      action: 'query', generator: 'search', gsrnamespace: '6', gsrlimit: '18',
      gsrsearch: `${query} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|mime|extmetadata',
      iiurlwidth: '500', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|ObjectName|Categories',
      format: 'json', formatversion: '2', origin: '*',
    });
    try {
      const response = await fetch(endpoint, {
        signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw new Error('Wikimedia Commons search unavailable');
      const data = await response.json();
      if (data.error) throw new Error('Wikimedia Commons search unavailable');
      const candidates = Array.isArray(data.query?.pages) ? data.query.pages : [];
      return candidates.map(page => ({ candidate: commonsResult(page, intent), index: page?.index ?? 0 }))
        .filter(({ candidate }) => candidate)
        .sort((a, b) => b.candidate.score - a.candidate.score || a.index - b.index)
        .map(({ candidate }) => candidate.result);
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
    }
  }

  async function search(keywords, signal) {
    signal?.throwIfAborted();
    if (typeof keywords !== 'string') return [];
    const input = keywords.slice(0, 100).normalize('NFKC');
    const query = normalize(input).replace(/[^\p{L}\p{N}' -]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!query) return [];
    const shell = Boolean(input.match(shellQuery));
    const cacheKey = shell ? `shell:${query}` : query;
    if (cache.has(cacheKey)) return cache.get(cacheKey);
    const intent = queryIntent(query, shell);
    const fallback = intent.brand && intent.garment
      ? samples.filter(sample => matchResult(intent, sample.title)).map(sample => ({ ...sample, provider }))
      : [];

    let results;
    try {
      results = await queryCommons(query, intent, signal);
      signal?.throwIfAborted();
    } catch (error) {
      signal?.throwIfAborted();
      if (fallback.length) return fallback;
      throw error;
    }

    const bySource = new Map();
    for (const result of [...fallback, ...results]) {
      // A file page can spell parentheses or underscores differently depending on its source.
      const key = result.source.replace(/%28/gi, '(').replace(/%29/gi, ')').replace(/%20/g, '_');
      if (!bySource.has(key)) bySource.set(key, result);
    }
    const matches = [...bySource.values()].slice(0, maxResults);
    if (matches.length) {
      if (cache.size >= 10) cache.delete(cache.keys().next().value);
      cache.set(cacheKey, matches);
    }
    return matches;
  }

  window.styleGarmentSearch = { search };
})();
