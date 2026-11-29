(() => {
  'use strict';

  const kinds = ['world', 'china', 'guangdong', 'shenzhen'];
  const shenzhenId = 'CN-GD-440300';
  const guangdongId = 'CN-GD';
  const aliases = {
    CHN: ['China'], JPN: ['Japan', 'Tokyo', 'Osaka', '东京', '大阪'], KOR: ['South Korea', 'Seoul', '首尔'],
    SGP: ['Singapore'], THA: ['Thailand', 'Bangkok', '曼谷'], MYS: ['Malaysia', 'Kuala Lumpur', '吉隆坡'],
    VNM: ['Vietnam'], USA: ['United States', 'New York', '纽约'], GBR: ['United Kingdom', 'London', '伦敦'],
    FRA: ['France', 'Paris', '巴黎'], AUS: ['Australia', 'Sydney', '悉尼'], CAN: ['Canada'],
    HKG: ['Hong Kong'], MAC: ['Macao', 'Macau'],
    'CN-AH': ['安徽', '合肥'], 'CN-BJ': ['北京', 'Beijing'], 'CN-CQ': ['重庆', 'Chongqing'],
    'CN-FJ': ['福建', '福州', '厦门'], 'CN-GD': ['广东', 'Guangdong'], 'CN-GS': ['甘肃', '兰州'],
    'CN-GX': ['广西', '南宁', '桂林'], 'CN-GZ': ['贵州', '贵阳'], 'CN-HA': ['河南', '郑州', '洛阳'],
    'CN-HB': ['湖北', '武汉'], 'CN-HE': ['河北', '石家庄'], 'CN-HI': ['海南', '海口', '三亚'],
    'CN-HK': ['Hong Kong'], 'CN-HL': ['黑龙江', '哈尔滨'], 'CN-HN': ['湖南', '长沙'],
    'CN-JL': ['吉林', '长春'], 'CN-JS': ['江苏', '南京', '苏州', '无锡'], 'CN-JX': ['江西', '南昌', '景德镇'],
    'CN-LN': ['辽宁', '沈阳', '大连'], 'CN-MO': ['Macao', 'Macau'], 'CN-NM': ['内蒙古', '呼和浩特'],
    'CN-NX': ['宁夏', '银川'], 'CN-QH': ['青海', '西宁'], 'CN-SC': ['四川', '成都'],
    'CN-SD': ['山东', '济南', '青岛'], 'CN-SH': ['上海', 'Shanghai'], 'CN-SN': ['陕西', '西安'],
    'CN-SX': ['山西', '太原'], 'CN-TJ': ['天津', 'Tianjin'], 'CN-TW': ['Taiwan', '台北'],
    'CN-XJ': ['新疆', '乌鲁木齐'], 'CN-XZ': ['西藏', '拉萨'], 'CN-YN': ['云南', '昆明', '丽江', '大理市'],
    'CN-ZJ': ['浙江', '杭州', '宁波', '温州'],
    'CN-GD-440100': ['Guangzhou'], 'CN-GD-440300': ['Shenzhen'],
    'CN-GD-440400': ['Zhuhai'], 'CN-GD-440600': ['Foshan'], 'CN-GD-441900': ['Dongguan'],
    'CN-SZ-440303': ['Luohu'], 'CN-SZ-440304': ['Futian'], 'CN-SZ-440305': ['Nanshan'],
    'CN-SZ-440306': ['Baoan', "Bao'an"], 'CN-SZ-440307': ['Longgang', 'Dapeng', '大鹏新区'], 'CN-SZ-440308': ['Yantian'],
    'CN-SZ-440309': ['Longhua'], 'CN-SZ-440310': ['Pingshan'], 'CN-SZ-440311': ['Guangming'],
  };

  const empty = () => Object.fromEntries(kinds.map(kind => [kind, []]));
  const normalize = text => text.normalize('NFKC').toLowerCase();

  function matches(location, value) {
    const term = normalize(value);
    if (/[\u3400-\u9fff]/.test(term)) return location.includes(term);
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(?:^|[^a-z0-9])' + escaped + '(?=$|[^a-z0-9])').test(location);
  }

  function infer(memories) {
    const result = empty();
    const maps = globalThis.GomokuTravelMaps;
    const regions = Object.fromEntries(kinds.map(kind => [kind, maps?.[kind]?.regions ?? []]));
    const sets = Object.fromEntries(kinds.map(kind => [kind, new Set()]));
    for (const memory of Array.isArray(memories) ? memories : []) {
      const location = memory?.location;
      if (typeof location !== 'string' || !location.trim()) continue;
      const address = normalize(location);
      const found = Object.fromEntries(kinds.map(kind => [kind, regions[kind].filter(region => {
        const shortName = kind === 'guangdong' ? region.name.replace(/市$/, '')
          : kind === 'shenzhen' && (address.includes('深圳') || matches(address, 'Shenzhen'))
            ? region.name.replace(/区$/, '')
            : region.name;
        const english = region.nameEn ? [region.nameEn.replace(/ (City|District)$/i, '')] : [];
        return [region.name, shortName, ...english, ...(aliases[region.id] ?? []), ...(region.aliases ?? [])]
          .some(term => matches(address, term));
      }).map(region => region.id)]));
      const mentionsShenzhen = found.guangdong.includes(shenzhenId);
      if (!mentionsShenzhen && (found.china.some(id => id !== guangdongId) || found.guangdong.length)) {
        found.shenzhen = [];
      }
      if (found.shenzhen.length && !mentionsShenzhen) found.guangdong.push(shenzhenId);
      if (found.guangdong.length) found.china.push(guangdongId);
      if (found.china.some(id => !['CN-HK', 'CN-MO', 'CN-TW'].includes(id))) found.world.push('CHN');
      for (const kind of kinds) {
        for (const id of found[kind]) sets[kind].add(id);
      }
    }
    for (const kind of kinds) result[kind] = [...sets[kind]];
    return result;
  }

  function resolve(memories, { visited, unvisited } = {}) {
    const result = infer(memories);
    for (const kind of kinds) {
      const additions = Array.isArray(visited?.[kind]) ? visited[kind] : [];
      const removals = new Set(Array.isArray(unvisited?.[kind]) ? unvisited[kind] : []);
      const valid = new Set((globalThis.GomokuTravelMaps?.[kind]?.regions ?? []).map(region => region.id));
      result[kind] = [...new Set([...result[kind], ...additions])].filter(id => valid.has(id) && !removals.has(id));
    }
    return result;
  }

  globalThis.GomokuVisitedPlaces = Object.freeze({ infer, resolve });
})();
