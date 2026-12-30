(function () {
  'use strict';

  const DATA = window.ROUTES_INDEX;
  if (!DATA) return;

  /* 从独立缓存文件 world-map-geo.js 注入全球矢量底图 */
  (function hydrateBaseWorldMap() {
    const geo = window.WORLD_MAP_GEO;
    if (!geo) return;
    const lw = document.getElementById('land-world');
    const lb = document.getElementById('land-borders');
    const lc = document.getElementById('land-china');
    const jd = document.getElementById('jd');
    const isl = document.getElementById('china-islands');
    if (lw && geo.landWorld) lw.setAttribute('d', geo.landWorld);
    if (lb && geo.landBorders) lb.setAttribute('d', geo.landBorders);
    if (lc && geo.landChina) lc.setAttribute('d', geo.landChina);
    if (jd && geo.jd) jd.setAttribute('d', geo.jd);
    if (isl && geo.islandsHtml) isl.innerHTML = geo.islandsHtml;
  })();

  const LON_MIN = -34, LON_SPAN = 360, LAT_MAX = 80, LAT_MIN = -48, MAP_W = 3600, MAP_H = 1360;
  const ASPECT = MAP_W / MAP_H;
  const MIN_CAM_W = 300; // 最高 12.0x 无级放大

  const millerY = function (lat) {
    const c = Math.max(LAT_MIN, Math.min(LAT_MAX, lat));
    return 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * c * Math.PI / 180));
  };
  const Y_TOP = millerY(LAT_MAX), Y_BOT = millerY(LAT_MIN);

  function projLonLat(lon, lat) {
    const sLon = lon < LON_MIN ? lon + 360 : lon;
    return [
      ((sLon - LON_MIN) / LON_SPAN) * MAP_W,
      ((Y_TOP - millerY(lat)) / (Y_TOP - Y_BOT)) * MAP_H
    ];
  }

  function portXY(code) {
    const ap = DATA.airports[code];
    if (!ap || !ap.coord) return [0, 0];
    return projLonLat(ap.coord[1], ap.coord[0]);
  }

  function greatCircleSubpaths(codeA, codeB, steps) {
    const apA = DATA.airports[codeA], apB = DATA.airports[codeB];
    if (!apA || !apB || !apA.coord || !apB.coord) return '';
    const lat1 = apA.coord[0], lon1 = apA.coord[1];
    const lat2 = apB.coord[0], lon2 = apB.coord[1];
    const r = Math.PI / 180;
    const p1 = lat1 * r, l1 = lon1 * r, p2 = lat2 * r, l2 = lon2 * r;
    const x1 = Math.cos(p1) * Math.cos(l1), y1 = Math.cos(p1) * Math.sin(l1), z1 = Math.sin(p1);
    const x2 = Math.cos(p2) * Math.cos(l2), y2 = Math.cos(p2) * Math.sin(l2), z2 = Math.sin(p2);
    const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
    const om = Math.acos(dot), sinO = Math.sin(om);
    const n = steps || 28;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      let x, y, z;
      if (sinO < 1e-5) {
        x = x1; y = y1; z = z1;
      } else {
        const k1 = Math.sin((1 - t) * om) / sinO;
        const k2 = Math.sin(t * om) / sinO;
        x = k1 * x1 + k2 * x2;
        y = k1 * y1 + k2 * y2;
        z = k1 * z1 + k2 * z2;
      }
      const lat = Math.atan2(z, Math.hypot(x, y)) / r;
      const lon = Math.atan2(y, x) / r;
      pts.push(projLonLat(lon, lat));
    }
    let d = '';
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i];
      if (i === 0) {
        d += 'M' + cur[0].toFixed(1) + ',' + cur[1].toFixed(1);
      } else {
        const prev = pts[i - 1];
        if (Math.abs(cur[0] - prev[0]) > MAP_W * 0.45) {
          if (prev[0] > cur[0]) {
            const dx1 = MAP_W - prev[0], dx2 = cur[0];
            const ym = prev[1] + (cur[1] - prev[1]) * (dx1 / (dx1 + dx2 + 1e-6));
            d += 'L' + MAP_W.toFixed(1) + ',' + ym.toFixed(1) + 'M0.0,' + ym.toFixed(1) + 'L' + cur[0].toFixed(1) + ',' + cur[1].toFixed(1);
          } else {
            const dx1 = prev[0], dx2 = MAP_W - cur[0];
            const ym = prev[1] + (cur[1] - prev[1]) * (dx1 / (dx1 + dx2 + 1e-6));
            d += 'L0.0,' + ym.toFixed(1) + 'M' + MAP_W.toFixed(1) + ',' + ym.toFixed(1) + 'L' + cur[0].toFixed(1) + ',' + cur[1].toFixed(1);
          }
        } else {
          d += 'L' + cur[0].toFixed(1) + ',' + cur[1].toFixed(1);
        }
      }
    }
    return d;
  }

  function chainPath(codes) {
    const parts = [];
    for (let i = 0; i < codes.length - 1; i++) {
      const seg = greatCircleSubpaths(codes[i], codes[i + 1], 24);
      if (seg) parts.push(seg);
    }
    return parts.join('');
  }

  function clampCamera(cam) {
    let w = Math.max(MIN_CAM_W, Math.min(MAP_W, cam[2]));
    let h = w / ASPECT;
    if (h > MAP_H) {
      h = MAP_H;
      w = h * ASPECT;
    }
    const x = Math.max(0, Math.min(MAP_W - w, cam[0]));
    const y = Math.max(0, Math.min(MAP_H - h, cam[1]));
    return [x, y, w, h];
  }

  // 生成保持 3600:1360 等宽高比且完整容纳中国版图与十段线的区域预设视口
  function boxToAspectView(lon1, latTop, lon2, latBot) {
    const p1 = projLonLat(lon1, latTop);
    const p2 = projLonLat(lon2, latBot);
    const rawX = Math.min(p1[0], p2[0]);
    const rawY = Math.min(p1[1], p2[1]);
    const rawW = Math.abs(p2[0] - p1[0]);
    const rawH = Math.abs(p2[1] - p1[1]);
    const cx = rawX + rawW * 0.5;
    const cy = rawY + rawH * 0.5;
    let w = rawW;
    let h = rawH;
    if (w / h < ASPECT) {
      w = h * ASPECT;
    } else {
      h = w / ASPECT;
    }
    return clampCamera([cx - w * 0.5, cy - h * 0.5, w, h]);
  }

  const REGION_VIEWS = {
    GLOBAL: [0, 0, MAP_W, MAP_H],
    EURASIA: boxToAspectView(-16, 68, 142, -4),
    TRANSPAC: boxToAspectView(70, 79, 304, -2),
    APAC_CHN: boxToAspectView(68, 58, 182, -45)
  };

  const ALL_CARRIERS = Object.keys(DATA.carriers);

  const state = {
    query: '',
    includeMetro: true,
    belt: 'ALL_CN',
    originPort: 'ALL',
    cargoFit: 'ALL',        // ALL | MAIN_DECK | HIGH_DECK | NOSE_DOOR | WIDE_ULD
    cargoHeightCm: 0,       // 从 ULD 审单台联动的货物实测最大净高 (cm)
    fitAcSet: new Set(),    // 从 ULD 审单台联动的适配机型白名单 ID 集合
    fitAcNone: false,       // ULD 审单 0 款机型通过时的显式空集标记
    verifiedOnly: false,
    carriers: new Set(ALL_CARRIERS),
    days: new Set(),        // 多选出港星期 1..7（空集 = 全周不限）
    mapView: 'GLOBAL',
    flowSpeed: 30,
    theme: 'light',
    directLimit: 100,
    hubLimit: 100,
    showTbdHubs: false,
    advDrawerOpen: false,
    expandedFeedRows: new Set(),
    selectedPlans: new Map()
  };

  const renderedPlanCatalog = {};

  let camera = REGION_VIEWS.GLOBAL.slice();
  let camAnimId = 0;
  let activePinsCache = {};
  let currentMapRes = null;

  const $ = function (sel) { return document.querySelector(sel); };
  const $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  const esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };

  const portToPeers = {};
  Object.keys(DATA.metros || {}).forEach(function (mKey) {
    const arr = DATA.metros[mKey];
    arr.forEach(function (p) {
      portToPeers[p] = arr.filter(function (x) { return x !== p && DATA.airports[x]; });
    });
  });

  const CN_CITY_ALIAS = {
    // 中国大陆及港澳台 51 出港口岸全量中文城市/机场别名
    '广州': 'CAN', '白云': 'CAN', '广州白云': 'CAN',
    '深圳': 'SZX', '宝安': 'SZX', '深圳宝安': 'SZX',
    '珠海': 'ZUH', '揭阳': 'SWA', '汕头': 'SWA', '潮汕': 'SWA',
    '上海': 'PVG', '浦东': 'PVG', '上海浦东': 'PVG', '虹桥': 'SHA', '上海虹桥': 'SHA',
    '杭州': 'HGH', '萧山': 'HGH', '南京': 'NKG', '禄口': 'NKG', '宁波': 'NGB',
    '无锡': 'WUX', '硕放': 'WUX', '苏南硕放': 'WUX', '南通': 'NTG', '合肥': 'HFE',
    '嘉兴': 'JNH', '扬州': 'YTY', '泰州': 'YTY', '温州': 'WNZ',
    '郑州': 'CGO', '新郑': 'CGO', '武汉': 'WUH', '天河': 'WUH', '长沙': 'CSX', '黄花': 'CSX',
    '鄂州': 'EHU', '花湖': 'EHU', '鄂州花湖': 'EHU', '南昌': 'KHN', '宜昌': 'YIH', '张家界': 'DYG',
    '成都': 'CTU', '双流': 'CTU', '成都双流': 'CTU', '天府': 'TFU', '成都天府': 'TFU',
    '重庆': 'CKG', '江北': 'CKG', '昆明': 'KMG', '长水': 'KMG', '西安': 'XIY', '咸阳': 'XIY',
    '乌鲁木齐': 'URC', '兰州': 'LHW', '贵阳': 'KWE', '固原': 'GYU', '喀什': 'KHG',
    '厦门': 'XMN', '高崎': 'XMN', '福州': 'FOC', '长乐': 'FOC', '泉州': 'JJN', '晋江': 'JJN',
    '海口': 'HAK', '美兰': 'HAK', '三亚': 'SYX', '南宁': 'NNG', '琼海': 'BAR', '博鳌': 'BAR',
    '北京': 'PEK', '首都': 'PEK', '北京首都': 'PEK', '大兴': 'PKX', '北京大兴': 'PKX',
    '天津': 'TSN', '滨海': 'TSN', '青岛': 'TAO', '胶东': 'TAO', '济南': 'TNA', '太原': 'TYN',
    '大连': 'DLC', '沈阳': 'SHE', '哈尔滨': 'HRB', '长春': 'CGQ', '呼和浩特': 'HET',
    '烟台': 'YNT', '石家庄': 'SJW', '海拉尔': 'HLD', '延吉': 'YNJ', '威海': 'WEH',
    '台北': 'TPE', '桃园': 'TPE', '台北桃园': 'TPE', '高雄': 'KHH', '松山': 'TSA', '台北松山': 'TSA', '台中': 'RMQ',
    '香港': 'HKG', '澳门': 'MFM',
    // 欧洲及独联体核心客货运机场
    '法兰克福': 'FRA', '阿姆斯特丹': 'AMS', '史基浦': 'AMS', '列日': 'LGG', '烈日': 'LGG', '马斯特里赫特': 'MST', '卢森堡': 'LUX', '莱比锡': 'LEJ',
    '伦敦': 'LHR', '希思罗': 'LHR', '斯坦斯特德': 'STN', '伦敦斯坦斯特德': 'STN', '盖特威克': 'LGW', '曼彻斯特': 'MAN', '伯明翰': 'BHX', '爱丁堡': 'EDI', '格拉斯哥': 'GLA', '普雷斯蒂克': 'PIK', '东米德兰兹': 'EMA',
    '巴黎': 'CDG', '戴高乐': 'CDG', '奥利': 'ORY', '里昂': 'LYS', '马赛': 'MRS', '慕尼黑': 'MUC', '柏林': 'BER', '汉堡': 'HAM', '杜塞尔多夫': 'DUS', '斯图加特': 'STR', '科隆': 'CGN', '汉诺威': 'HAJ',
    '米兰': 'MXP', '马尔彭萨': 'MXP', '贝加莫': 'BGY', '罗马': 'FCO', '威尼斯': 'VCE', '博洛尼亚': 'BLQ', '马德里': 'MAD', '巴塞罗那': 'BCN', '萨拉戈萨': 'ZAZ',
    '布鲁塞尔': 'BRU', '维也纳': 'VIE', '苏黎世': 'ZRH', '日内瓦': 'GVA', '巴塞尔': 'BSL', '都柏林': 'DUB',
    '布达佩斯': 'BUD', '华沙': 'WAW', '布拉格': 'PRG', '奥斯陆': 'OSL', '哥本哈根': 'CPH', '斯德哥尔摩': 'ARN', '赫尔辛基': 'HEL',
    '里斯本': 'LIS', '波尔图': 'OPO', '雅典': 'ATH', '布加勒斯特': 'OTP', '索非亚': 'SOF', '贝尔格莱德': 'BEG', '莫斯科': 'SVO', '圣彼得堡': 'LED', '符拉迪沃斯托克': 'VVO', '海参崴': 'VVO',
    // 北美与拉美核心客货运机场
    '芝加哥': 'ORD', '罗克福德': 'RFD', '芝加哥罗克福德': 'RFD', '洛杉矶': 'LAX', '安大略': 'ONT', '加州安大略': 'ONT',
    '纽约': 'JFK', '肯尼迪': 'JFK', '纽瓦克': 'EWR', '旧金山': 'SFO', '圣何塞加州': 'SJC', '西雅图': 'SEA', '达拉斯': 'DFW', '休斯敦': 'IAH', '休斯顿': 'IAH',
    '亚特兰大': 'ATL', '迈阿密': 'MIA', '波士顿': 'BOS', '波特兰': 'PDX', '华盛顿': 'IAD', '底特律': 'DTW', '明尼阿波利斯': 'MSP', '丹佛': 'DEN', '菲尼克斯': 'PHX', '凤凰城': 'PHX',
    '辛辛那提': 'CVG', '路易斯维尔': 'SDF', '孟菲斯': 'MEM', '印第安纳波利斯': 'IND', '亨茨维尔': 'HSV', '圣路易斯': 'STL', '奥斯汀': 'AUS', '俄克拉荷马城': 'OKC', '圣迭戈': 'SAN', '罗利': 'RDU', '圣胡安': 'SJU',
    '安克雷奇': 'ANC', '夏威夷': 'HNL', '檀香山': 'HNL', '拉斯维加斯': 'LAS', '奥兰多': 'MCO', '费城': 'PHL', '夏洛特': 'CLT',
    '多伦多': 'YYZ', '温哥华': 'YVR', '蒙特利尔': 'YUL', '卡尔加里': 'YYC', '埃德蒙顿': 'YEG',
    '墨西哥城': 'MEX', '费利佩安赫莱斯': 'NLU', '圣卢西亚': 'NLU', '墨城新机场': 'NLU', '瓜达拉哈拉': 'GDL', '蒙特雷': 'MTY',
    '圣保罗': 'GRU', '坎皮纳斯': 'VCP', '维拉科波斯': 'VCP', '里约热内卢': 'GIG', '里约': 'GIG',
    '布宜诺斯艾利斯': 'EZE', '圣地亚哥': 'SCL', '波哥大': 'BOG', '利马': 'LIM', '基多': 'UIO', '巴拿马城': 'PTY', '圣何塞': 'SJO', '圣地亚哥德智利': 'SCL',
    // 中东与非洲核心客货运机场
    '迪拜': 'DXB', '阿勒马克图姆': 'DWC', '迪拜世界中心': 'DWC', '多哈': 'DOH', '阿布扎比': 'AUH', '伊斯坦布尔': 'IST',
    '利雅得': 'RUH', '吉达': 'JED', '达曼': 'DMM', '麦地那': 'MED', '沙迦': 'SHJ', '科威特': 'KWI', '巴林': 'BAH', '马斯喀特': 'MCT', '安曼': 'AMM', '贝鲁特': 'BEY', '特拉维夫': 'TLV', '开罗': 'CAI',
    '约翰内斯堡': 'JNB', '开普敦': 'CPT', '内罗毕': 'NBO', '亚的斯亚贝巴': 'ADD', '亚的斯': 'ADD', '拉各斯': 'LOS', '阿布贾': 'ABV', '卡诺': 'KAN', '阿克拉': 'ACC', '洛美': 'LFW', '金沙萨': 'FIH', '基加利': 'KGL', '恩德培': 'EBB', '达累斯萨拉姆': 'DAR', '达喀尔': 'DSS', '阿比让': 'ABJ', '卢萨卡': 'LUN', '哈拉雷': 'HRE', '利伯维尔': 'LBV', '杜阿拉': 'DLA', '罗安达': 'LAD', '马普托': 'MPM', '卡萨布兰卡': 'CMN', '阿尔及尔': 'ALG', '突尼斯': 'TUN', '毛里求斯': 'MRU',
    // 亚太、南亚、中亚高加索与大洋洲
    '新加坡': 'SIN', '首尔': 'ICN', '仁川': 'ICN', '金浦': 'GMP', '釜山': 'PUS', '东京': 'NRT', '成田': 'NRT', '羽田': 'HND', '大阪': 'KIX', '关西': 'KIX', '名古屋': 'NGO', '福冈': 'FUK', '札幌': 'CTS', '冲绳': 'OKA', '那霸': 'OKA', '小松': 'KMQ', '仙台': 'SDJ', '乌兰巴托': 'UBN',
    '曼谷': 'BKK', '清迈': 'CNX', '普吉': 'HKT', '吉隆坡': 'KUL', '槟城': 'PEN', '新山': 'JHB', '古晋': 'KCH', '亚庇': 'BKI', '哥打基纳巴卢': 'BKI', '雅加达': 'CGK', '巴厘岛': 'DPS', '泗水': 'SUB', '巴淡岛': 'BTH',
    '马尼拉': 'MNL', '克拉克': 'CRK', '宿务': 'CEB', '胡志明': 'SGN', '胡志明市': 'SGN', '西贡': 'SGN', '河内': 'HAN', '岘港': 'DAD', '金边': 'KTI', '万象': 'VTE', '仰光': 'RGN', '斯里巴加湾': 'BWN',
    '孟买': 'BOM', '新孟买': 'NMI', '新德里': 'DEL', '德里': 'DEL', '金奈': 'MAA', '班加罗尔': 'BLR', '海得拉巴': 'HYD', '加尔各答': 'CCU', '艾哈迈达巴德': 'AMD', '科钦': 'COK',
    '达卡': 'DAC', '科伦坡': 'CMB', '马累': 'MLE', '马尔代夫': 'MLE', '卡拉奇': 'KHI', '拉合尔': 'LHE', '伊斯兰堡': 'ISB', '加德满都': 'KTM',
    '阿拉木图': 'ALA', '塔什干': 'TAS', '阿斯塔纳': 'NQZ', '努尔苏丹': 'NQZ', '卡拉干达': 'KGF', '巴库': 'GYD', '第比利斯': 'TBS', '比什凯克': 'FRU',
    '悉尼': 'SYD', '墨尔本': 'MEL', '布里斯班': 'BNE', '珀斯': 'PER', '阿德莱德': 'ADL', '奥克兰': 'AKL', '基督城': 'CHC'
  };

  // P1-5 合并构建期生成的全量 448 站中文城市/机场别名词典（确保 448/448 零盲区）
  if (DATA.airport_aliases && typeof DATA.airport_aliases === 'object') {
    Object.keys(DATA.airport_aliases).forEach(function (al) {
      if (!CN_CITY_ALIAS[al]) {
        CN_CITY_ALIAS[al] = DATA.airport_aliases[al];
      }
    });
  }

  function normalizeCarrierId(rawTok) {
    const t = String(rawTok || '').trim().toUpperCase().replace(/[\-\/]+/g, '_');
    if (!t) return '';
    if (ALL_CARRIERS.indexOf(t) !== -1) return t;
    const subMap = { 'MU': 'MU_CK', 'CK': 'MU_CK', 'HU': 'HU_Y8', 'Y8': 'HU_Y8', 'NH': 'NH_KZ', 'KZ': 'NH_KZ', 'BA': 'IAG', 'IB': 'IAG', 'EI': 'IAG', 'AF': 'AFKLMP', 'KL': 'AFKLMP', 'MP': 'AFKLMP' };
    return subMap[t] || '';
  }

  // 航司二字码 / 子航司码 / 中英文航司名检索词典（注意保留纯国家名如“土耳其/阿联酋/新加坡/沙特/卢森堡/埃塞”归目的地检索）
  const CARRIER_QUERY_MAP = {
    'CA': { carrier: 'CA' }, 'CCA': { carrier: 'CA' }, 'CAO': { carrier: 'CA' }, '国航': { carrier: 'CA' }, '国货航': { carrier: 'CA' }, '中国国航': { carrier: 'CA' }, 'AIR CHINA': { carrier: 'CA' },
    'MU_CK': { carrier: 'MU_CK' }, 'MU/CK': { carrier: 'MU_CK' }, 'MU': { carrier: 'MU_CK', awb: '781' }, '东航': { carrier: 'MU_CK', awb: '781' }, '东方航空': { carrier: 'MU_CK', awb: '781' }, 'CHINA EASTERN': { carrier: 'MU_CK' },
    'CK': { carrier: 'MU_CK', awb: '112' }, '中货航': { carrier: 'MU_CK', awb: '112' }, '中国货运航空': { carrier: 'MU_CK', awb: '112' }, 'CHINA CARGO': { carrier: 'MU_CK', awb: '112' },
    'CZ': { carrier: 'CZ' }, 'CSN': { carrier: 'CZ' }, '南航': { carrier: 'CZ' }, '南航物流': { carrier: 'CZ' }, '南方航空': { carrier: 'CZ' }, 'CHINA SOUTHERN': { carrier: 'CZ' },
    'HU_Y8': { carrier: 'HU_Y8' }, 'HU/Y8': { carrier: 'HU_Y8' }, 'HU': { carrier: 'HU_Y8', awb: '880' }, '海航': { carrier: 'HU_Y8' }, '海南航空': { carrier: 'HU_Y8', awb: '880' }, '海航货运': { carrier: 'HU_Y8' }, 'HAINAN AIRLINES': { carrier: 'HU_Y8' },
    'Y8': { carrier: 'HU_Y8', awb: '871' }, '金鹏': { carrier: 'HU_Y8', awb: '871' }, '金鹏航空': { carrier: 'HU_Y8', awb: '871' }, 'SUPARNA': { carrier: 'HU_Y8', awb: '871' },
    '3U': { carrier: '3U' }, 'CSC': { carrier: '3U' }, '川航': { carrier: '3U' }, '四川航空': { carrier: '3U' }, '川航物流': { carrier: '3U' }, 'SICHUAN AIRLINES': { carrier: '3U' },
    'O3': { carrier: 'O3' }, 'CSS': { carrier: 'O3' }, '顺丰': { carrier: 'O3' }, '顺丰航空': { carrier: 'O3' }, 'SF AIRLINES': { carrier: 'O3' },
    'JG': { carrier: 'JG' }, 'JDL': { carrier: 'JG' }, '京东': { carrier: 'JG' }, '京东航空': { carrier: 'JG' }, '京东货运': { carrier: 'JG' }, '京东物流': { carrier: 'JG' }, 'JD AIRLINES': { carrier: 'JG' },
    'YG': { carrier: 'YG' }, 'HYT': { carrier: 'YG' }, '860': { carrier: 'YG', awb: '860' }, '圆通': { carrier: 'YG' }, '圆通航空': { carrier: 'YG' }, '圆通货航': { carrier: 'YG' }, '圆通货运': { carrier: 'YG' }, 'YTO': { carrier: 'YG' }, 'YTO CARGO': { carrier: 'YG' }, 'YTO CARGO AIRLINES': { carrier: 'YG' },
    'CF': { carrier: 'CF' }, 'CYZ': { carrier: 'CF' }, '804': { carrier: 'CF', awb: '804' }, '邮航': { carrier: 'CF' }, '邮政航空': { carrier: 'CF' }, '中国邮政': { carrier: 'CF' }, '中国邮政航空': { carrier: 'CF' }, 'CHINA POST': { carrier: 'CF' }, 'CHINA POSTAL': { carrier: 'CF' }, 'CHINA POSTAL AIRLINES': { carrier: 'CF' },
    'MF': { carrier: 'MF' }, 'CXA': { carrier: 'MF' }, '厦航': { carrier: 'MF' }, '厦门航空': { carrier: 'MF' }, '商舟': { carrier: 'MF' }, '商舟物流': { carrier: 'MF' }, '商舟航空物流': { carrier: 'MF' }, 'XIAMEN AIRLINES': { carrier: 'MF' }, 'XIAMEN AIR': { carrier: 'MF' }, 'AIR ROAD CARGO': { carrier: 'MF' },
    'TK': { carrier: 'TK' }, 'THY': { carrier: 'TK' }, '土航': { carrier: 'TK' }, '土耳其航空': { carrier: 'TK' }, '土耳其货运': { carrier: 'TK' }, 'TURKISH CARGO': { carrier: 'TK' }, 'TURKISH AIRLINES': { carrier: 'TK' },
    'EK': { carrier: 'EK' }, 'UAE': { carrier: 'EK' }, '阿航': { carrier: 'EK' }, '阿联酋航空': { carrier: 'EK' }, '阿联酋货运': { carrier: 'EK' }, 'EMIRATES': { carrier: 'EK' }, 'SKYCARGO': { carrier: 'EK' },
    'QR': { carrier: 'QR' }, 'QTR': { carrier: 'QR' }, '卡航': { carrier: 'QR' }, '卡塔尔航空': { carrier: 'QR' }, '卡塔尔货运': { carrier: 'QR' }, 'QATAR AIRWAYS': { carrier: 'QR' }, 'QATAR CARGO': { carrier: 'QR' },
    'EY': { carrier: 'EY' }, 'ETD': { carrier: 'EY' }, '阿提哈德': { carrier: 'EY' }, '阿提哈德航空': { carrier: 'EY' }, 'ETIHAD': { carrier: 'EY' },
    'SQ': { carrier: 'SQ' }, 'SIA': { carrier: 'SQ' }, '新航': { carrier: 'SQ' }, '新加坡航空': { carrier: 'SQ' }, '新加坡货运': { carrier: 'SQ' }, 'SINGAPORE AIRLINES': { carrier: 'SQ' },
    'MH': { carrier: 'MH' }, 'MAS': { carrier: 'MH' }, '马航': { carrier: 'MH' }, '马来西亚航空': { carrier: 'MH' }, '马航货运': { carrier: 'MH' }, 'MASKARGO': { carrier: 'MH' }, 'MALAYSIA AIRLINES': { carrier: 'MH' },
    'KE': { carrier: 'KE' }, 'KAL': { carrier: 'KE' }, '大韩': { carrier: 'KE' }, '大韩航空': { carrier: 'KE' }, 'KOREAN AIR': { carrier: 'KE' },
    'CI': { carrier: 'CI' }, 'CAL': { carrier: 'CI' }, '华航': { carrier: 'CI' }, '中华航空': { carrier: 'CI' }, 'CHINA AIRLINES': { carrier: 'CI' },
    'D0': { carrier: 'D0' }, 'DHL': { carrier: 'D0' }, 'DHK': { carrier: 'D0' }, 'DHL航空': { carrier: 'D0' }, 'DHL英国航空': { carrier: 'D0' },
    'CV': { carrier: 'CV' }, 'CLX': { carrier: 'CV' }, '卢货航': { carrier: 'CV' }, '卢森堡货运': { carrier: 'CV' }, '卢森堡国际货运': { carrier: 'CV' }, 'CARGOLUX': { carrier: 'CV' },
    '7L': { carrier: '7L' }, 'AZG': { carrier: '7L' }, '丝绸之路': { carrier: '7L' }, '丝绸之路航空': { carrier: '7L' }, '丝绸之路西部': { carrier: '7L' }, '丝绸之路西部航空': { carrier: '7L' }, 'SILK WAY': { carrier: '7L' }, 'SILK WAY WEST': { carrier: '7L' },
    'BR': { carrier: 'BR' }, 'EVA': { carrier: 'BR' }, '长荣': { carrier: 'BR' }, '长荣航空': { carrier: 'BR' }, '长荣货运': { carrier: 'BR' }, 'EVA AIR': { carrier: 'BR' },
    'SV': { carrier: 'SV' }, 'SVA': { carrier: 'SV' }, '沙特航': { carrier: 'SV' }, '沙特航空': { carrier: 'SV' }, '沙特货运': { carrier: 'SV' }, 'SAUDIA': { carrier: 'SV' },
    'KU': { carrier: 'KU' }, 'KAC': { carrier: 'KU' }, '229': { carrier: 'KU', awb: '229' }, '科航': { carrier: 'KU' }, '科威特航空': { carrier: 'KU' }, '科威特货运': { carrier: 'KU' }, 'KUWAIT AIRWAYS': { carrier: 'KU' },
    'CX': { carrier: 'CX' }, 'CPA': { carrier: 'CX' }, 'AHK': { carrier: 'CX' }, '国泰': { carrier: 'CX' }, '国泰航空': { carrier: 'CX' }, '国泰货运': { carrier: 'CX' }, '华民': { carrier: 'CX' }, '华民航空': { carrier: 'CX' }, 'CATHAY': { carrier: 'CX' }, 'CATHAY CARGO': { carrier: 'CX' },
    'KJ': { carrier: 'KJ' }, 'AIH': { carrier: 'KJ' }, '仁川航空': { carrier: 'KJ' }, '仁川货运': { carrier: 'KJ' }, 'AIR INCHEON': { carrier: 'KJ' },
    'NH_KZ': { carrier: 'NH_KZ' }, 'NH/KZ': { carrier: 'NH_KZ' }, 'NH': { carrier: 'NH_KZ', awb: '205' }, 'ANA': { carrier: 'NH_KZ' }, '全日空': { carrier: 'NH_KZ' },
    'KZ': { carrier: 'NH_KZ', awb: '933' }, 'NCA': { carrier: 'NH_KZ', awb: '933' }, '日货航': { carrier: 'NH_KZ', awb: '933' }, '日本货物航空': { carrier: 'NH_KZ', awb: '933' },
    'JL': { carrier: 'JL' }, 'JAL': { carrier: 'JL' }, '日航': { carrier: 'JL' }, '日本航空': { carrier: 'JL' }, '日航货运': { carrier: 'JL' }, 'JAL CARGO': { carrier: 'JL' },
    '5Y': { carrier: '5Y' }, 'GTI': { carrier: '5Y' }, '阿特拉斯': { carrier: '5Y' }, '阿特拉斯航空': { carrier: '5Y' }, 'ATLAS': { carrier: '5Y' }, 'ATLAS AIR': { carrier: '5Y' },
    'LH': { carrier: 'LH' }, 'GEC': { carrier: 'LH' }, 'DLH': { carrier: 'LH' }, '汉莎': { carrier: 'LH' }, '汉莎航空': { carrier: 'LH' }, '汉莎货运': { carrier: 'LH' }, 'LUFTHANSA': { carrier: 'LH' },
    'ET': { carrier: 'ET' }, 'ETH': { carrier: 'ET' }, '埃塞航': { carrier: 'ET' }, '埃塞航空': { carrier: 'ET' }, '埃塞货运': { carrier: 'ET' }, '埃塞俄比亚航空': { carrier: 'ET' }, '埃塞俄比亚货运': { carrier: 'ET' }, 'ETHIOPIAN': { carrier: 'ET' },
    'MS': { carrier: 'MS' }, 'MSR': { carrier: 'MS' }, 'MSX': { carrier: 'MS' }, '埃航': { carrier: 'MS' }, '埃及航空': { carrier: 'MS' }, '埃及航空货运': { carrier: 'MS' }, '埃及货运': { carrier: 'MS' }, 'EGYPTAIR': { carrier: 'MS' }, 'EGYPTAIR CARGO': { carrier: 'MS' },
    'IAG': { carrier: 'IAG' }, 'IAG CARGO': { carrier: 'IAG' }, 'IAG货运': { carrier: 'IAG' }, '国际航空集团': { carrier: 'IAG' },
    'BA': { carrier: 'IAG', awb: '125' }, 'BAW': { carrier: 'IAG', awb: '125' }, '英航': { carrier: 'IAG', awb: '125' }, '英国航空': { carrier: 'IAG', awb: '125' }, '英国航空货运': { carrier: 'IAG', awb: '125' }, 'BRITISH AIRWAYS': { carrier: 'IAG', awb: '125' },
    'IB': { carrier: 'IAG', awb: '075' }, 'IBE': { carrier: 'IAG', awb: '075' }, '伊比利亚': { carrier: 'IAG', awb: '075' }, '伊比利亚航空': { carrier: 'IAG', awb: '075' }, '西班牙国家航空': { carrier: 'IAG', awb: '075' }, 'IBERIA': { carrier: 'IAG', awb: '075' },
    'EI': { carrier: 'IAG', awb: '053' }, 'EIN': { carrier: 'IAG', awb: '053' }, '爱尔兰航': { carrier: 'IAG', awb: '053' }, '爱尔兰航空': { carrier: 'IAG', awb: '053' }, 'AER LINGUS': { carrier: 'IAG', awb: '053' },
    'AA': { carrier: 'AA' }, 'AAL': { carrier: 'AA' }, '美航': { carrier: 'AA' }, '美国航空': { carrier: 'AA' }, '美国航空货运': { carrier: 'AA' }, 'AMERICAN': { carrier: 'AA' }, 'AMERICAN AIRLINES': { carrier: 'AA' }, 'AA CARGO': { carrier: 'AA' },
    'K4': { carrier: 'K4' }, 'CKS': { carrier: 'K4' }, '康尼': { carrier: 'K4' }, '康尼航空': { carrier: 'K4' }, '卡利塔': { carrier: 'K4' }, '卡利塔航空': { carrier: 'K4' }, 'KALITTA': { carrier: 'K4' }, 'KALITTA AIR': { carrier: 'K4' },
    'AFKLMP': { carrier: 'AFKLMP' }, 'AF/KL/MP': { carrier: 'AFKLMP' }, 'AFKL': { carrier: 'AFKLMP' }, 'AF-KL': { carrier: 'AFKLMP' }, '法荷航': { carrier: 'AFKLMP' }, '法荷航货运': { carrier: 'AFKLMP' },
    'AF': { carrier: 'AFKLMP', awb: '057' }, 'AFR': { carrier: 'AFKLMP', awb: '057' }, '法航': { carrier: 'AFKLMP', awb: '057' }, '法国航空': { carrier: 'AFKLMP', awb: '057' }, '法国航空货运': { carrier: 'AFKLMP', awb: '057' }, 'AIR FRANCE': { carrier: 'AFKLMP', awb: '057' },
    'KL': { carrier: 'AFKLMP', awb: '074' }, 'KLM': { carrier: 'AFKLMP', awb: '074' }, '荷航': { carrier: 'AFKLMP', awb: '074' }, '荷兰皇家航空': { carrier: 'AFKLMP', awb: '074' }, '荷兰航空': { carrier: 'AFKLMP', awb: '074' },
    'MP': { carrier: 'AFKLMP', awb: '074' }, 'MPH': { carrier: 'AFKLMP', awb: '074' }, '马丁航空': { carrier: 'AFKLMP', awb: '074' }, '马丁货运': { carrier: 'AFKLMP', awb: '074' }, 'MARTINAIR': { carrier: 'AFKLMP', awb: '074' },
    '5X': { carrier: '5X' }, 'UPS': { carrier: '5X' }, '联合包裹': { carrier: '5X' }, '联合包裹航空': { carrier: '5X' }, '美国联合包裹': { carrier: '5X' }, 'UPS航空': { carrier: '5X' }, 'UPS AIRLINES': { carrier: '5X' },
    'A7': { carrier: 'A7' }, 'A7*': { carrier: 'A7' }, 'WIN': { carrier: 'A7' }, '奥胜': { carrier: 'A7' }, '奥胜航空': { carrier: 'A7' }, '墨西哥奥胜': { carrier: 'A7' }, '墨西哥奥胜航空': { carrier: 'A7' }, 'AWESOME': { carrier: 'A7' }, 'AWESOME CARGO': { carrier: 'A7' }, 'TM AEROLINEAS': { carrier: 'A7' },
    '2C': { carrier: '2C' }, 'CMA': { carrier: '2C' }, '达飞': { carrier: '2C' }, '达飞空运': { carrier: '2C' }, '达飞航空': { carrier: '2C' }, '达飞货运': { carrier: '2C' }, '达飞航空货运': { carrier: '2C' }, 'CMA CGM': { carrier: '2C' }, 'CMA CGM AIR CARGO': { carrier: '2C' },
    'CB': { carrier: 'CB' }, 'ABB': { carrier: 'CB' }, '550': { carrier: 'CB', awb: '550' }, '比利时航空': { carrier: 'CB' }, '比利时货运': { carrier: 'CB' }, '比利时航空货运': { carrier: 'CB' }, 'AIR BELGIUM': { carrier: 'CB' },
    'C6': { carrier: 'C6' }, 'MFX': { carrier: 'C6' }, 'MY FREIGHTER': { carrier: 'C6' }, 'MYFREIGHTER': { carrier: 'C6' }, 'CENTRUM': { carrier: 'C6' }, 'CENTRUM AIR': { carrier: 'C6' }, '乌兹别克货运': { carrier: 'C6' },
    'M7': { carrier: 'M7' }, '865': { carrier: 'M7', awb: '865' }, '马斯': { carrier: 'M7' }, '马斯货运': { carrier: 'M7' }, '马斯航空': { carrier: 'M7' }, '墨西哥马斯': { carrier: 'M7' }, '墨西哥马斯货运': { carrier: 'M7' }, '墨西哥马斯货运航空': { carrier: 'M7' }, 'MASAIR': { carrier: 'M7' }, 'MAS AIR': { carrier: 'M7' }, 'MAS CARGA': { carrier: 'M7' }, 'AEROTRANSPORTES MAS DE CARGA': { carrier: 'M7' },
    'UC': { carrier: 'UC' }, 'LCO': { carrier: 'UC' }, '145': { carrier: 'UC' }, 'L7': { carrier: 'UC' }, 'LAE': { carrier: 'UC' }, '985': { carrier: 'UC' }, 'M3': { carrier: 'UC' }, 'LTG': { carrier: 'UC' }, '549': { carrier: 'UC' }, 'XL': { carrier: 'UC' }, 'LNE': { carrier: 'UC' }, '462': { carrier: 'UC' }, 'LA': { carrier: 'UC' }, 'LAN': { carrier: 'UC' }, '045': { carrier: 'UC' }, 'JJ': { carrier: 'UC' }, 'TAM': { carrier: 'UC' }, '957': { carrier: 'UC' }, 'LP': { carrier: 'UC' }, 'LPE': { carrier: 'UC' }, '544': { carrier: 'UC' }, 'LATAM': { carrier: 'UC' }, 'LATAM CARGO': { carrier: 'UC' }, '南美航空': { carrier: 'UC' }, '南美航空货运': { carrier: 'UC' }, '南美货运': { carrier: 'UC' }, '拉塔姆': { carrier: 'UC' }, '拉塔姆航空': { carrier: 'UC' }, '拉塔姆货运': { carrier: 'UC' },
    'QF': { carrier: 'QF' }, 'QFA': { carrier: 'QF' }, 'EFA': { carrier: 'QF' }, '081': { carrier: 'QF', awb: '081' }, '澳航': { carrier: 'QF' }, '澳洲航空': { carrier: 'QF' }, '澳航货运': { carrier: 'QF' }, '澳洲航空货运': { carrier: 'QF' }, 'QANTAS': { carrier: 'QF' }, 'QANTAS AIRWAYS': { carrier: 'QF' }, 'QANTAS FREIGHT': { carrier: 'QF' }, 'EXPRESS FREIGHTERS': { carrier: 'QF' }, 'EXPRESS FREIGHTERS AUSTRALIA': { carrier: 'QF' },
    'UX': { carrier: 'UX' }, 'AEA': { carrier: 'UX' }, 'OVA': { carrier: 'UX' }, '996': { carrier: 'UX', awb: '996' }, '欧罗巴': { carrier: 'UX' }, '欧罗巴航空': { carrier: 'UX' }, '欧罗巴货运': { carrier: 'UX' }, '欧罗巴航空货运': { carrier: 'UX' }, '西班牙欧罗巴': { carrier: 'UX' }, '西班牙欧罗巴航空': { carrier: 'UX' }, 'AIR EUROPA': { carrier: 'UX' }, 'AIR EUROPA CARGO': { carrier: 'UX' }, 'AIREUROPA': { carrier: 'UX' }
  };

  function parseCarrierAndRemainderQuery(rawQ) {
    const trimmed = String(rawQ || '').trim();
    if (!trimmed) return { carrierRule: null, restQuery: '' };
    const up = trimmed.toUpperCase();
    if (CARRIER_QUERY_MAP[up]) {
      return { carrierRule: CARRIER_QUERY_MAP[up], restQuery: '' };
    }
    // 支持“航司 + 空格 + 航点/方向/O-D”（如 "LH FRA"、"汉莎 法兰"、"O3 鄂州"、"CA 美西"）
    const spIdx = trimmed.search(/\s+/);
    if (spIdx > 0) {
      const head = trimmed.slice(0, spIdx).trim().toUpperCase();
      const tail = trimmed.slice(spIdx).trim();
      if (CARRIER_QUERY_MAP[head] && tail) {
        return { carrierRule: CARRIER_QUERY_MAP[head], restQuery: tail };
      }
      const lastSp = trimmed.lastIndexOf(' ');
      if (lastSp > 0) {
        const rightTok = trimmed.slice(lastSp + 1).trim().toUpperCase();
        const leftPart = trimmed.slice(0, lastSp).trim();
        if (CARRIER_QUERY_MAP[rightTok] && leftPart) {
          return { carrierRule: CARRIER_QUERY_MAP[rightTok], restQuery: leftPart };
        }
      }
    }
    return { carrierRule: null, restQuery: trimmed };
  }

  function legMatchesCarrierRule(carrierId, awbStr, rule) {
    if (!rule) return true;
    if (carrierId !== rule.carrier) return false;
    if (rule.awb) {
      const toks = String(awbStr || '').split(/[^0-9]+/).filter(Boolean);
      if (toks.length > 0 && toks.indexOf(rule.awb) === -1) return false;
    }
    return true;
  }

  const PURE_TECH_VIA_MAP = { 'ANC': 1, 'ASB': 1, 'NQZ': 1, 'ESB': 1, 'KGF': 1, 'CEI': 1, 'SID': 1 };
  const EU_BASE_PORTS = new Set(['FRA', 'HHN', 'AMS', 'MST', 'LGG', 'LUX', 'LHR', 'STN', 'MAN', 'CDG', 'MXP', 'BRU', 'MUC', 'LEJ', 'VIE', 'MAD', 'ZAZ', 'BUD', 'ZRH']);
  const US_BASE_PORTS = new Set(['LAX', 'ONT', 'ORD', 'RFD', 'JFK', 'EWR', 'MIA', 'DFW', 'ATL', 'SFO', 'SEA', 'IAH', 'CVG']);

  const CN_METRO_ORIGIN_EXPAND = {
    '上海': ['PVG', 'SHA'],
    '北京': ['PEK', 'PKX'],
    '成都': ['CTU', 'TFU'],
    '台北': ['TPE', 'TSA']
  };

  const US_WEST_PORTS = new Set(['LAX', 'SFO', 'SEA', 'PDX', 'ONT', 'SAN', 'SJC', 'OAK', 'SMF', 'LAS', 'PHX', 'DEN', 'SLC', 'HNL', 'ANC']);
  const US_MID_PORTS = new Set(['ORD', 'RFD', 'DFW', 'IAH', 'HOU', 'MSP', 'DTW', 'CVG', 'SDF', 'MEM', 'IND', 'STL', 'AUS', 'SAT', 'MSY', 'MCI', 'CMH', 'LCK', 'HSV', 'OKC', 'BNA', 'MKE', 'CLE']);
  const US_EAST_PORTS = new Set(['JFK', 'EWR', 'BOS', 'IAD', 'DCA', 'BWI', 'PHL', 'PIT', 'ATL', 'MIA', 'FLL', 'MCO', 'TPA', 'CLT', 'RDU', 'GSP', 'CHS', 'SAV', 'ORF', 'BDL', 'BUF', 'SJU']);
  const SOUTH_ASIA_COUNTRIES = new Set(['INDIA', 'PAKISTAN', 'BANGLADESH', 'SRI LANKA', 'NEPAL', 'MALDIVES', 'BHUTAN', 'AFGHANISTAN']);
  const CENTRAL_ASIA_COUNTRIES = new Set(['KAZAKHSTAN', 'UZBEKISTAN', 'KYRGYZSTAN', 'TURKMENISTAN', 'TAJIKISTAN']);
  const CAUCASUS_COUNTRIES = new Set(['AZERBAIJAN', 'GEORGIA', 'ARMENIA']);

  // #17 欧盟 27 成员国及洲内子区域精准字典（避免“欧盟/西欧/东非/日韩/澳新/海湾”粗放命中整个大洲）
  const EU27_COUNTRIES = new Set([
    'AUSTRIA', 'BELGIUM', 'BULGARIA', 'CROATIA', 'CYPRUS', 'CZECHIA', 'DENMARK',
    'ESTONIA', 'FINLAND', 'FRANCE', 'GERMANY', 'GREECE', 'HUNGARY', 'IRELAND',
    'ITALY', 'LATVIA', 'LITHUANIA', 'LUXEMBOURG', 'MALTA', 'NETHERLANDS', 'POLAND',
    'PORTUGAL', 'ROMANIA', 'SLOVAKIA', 'SLOVENIA', 'SPAIN', 'SWEDEN'
  ]);
  const WEST_EUROPE_COUNTRIES = new Set(['AUSTRIA', 'BELGIUM', 'FRANCE', 'GERMANY', 'IRELAND', 'LUXEMBOURG', 'NETHERLANDS', 'SWITZERLAND', 'UNITED KINGDOM']);
  const NORTH_EUROPE_COUNTRIES = new Set(['DENMARK', 'ESTONIA', 'FINLAND', 'ICELAND', 'LATVIA', 'LITHUANIA', 'NORWAY', 'SWEDEN']);
  const EAST_EUROPE_COUNTRIES = new Set(['BELARUS', 'BOSNIA AND HERZEGOVINA', 'BULGARIA', 'CROATIA', 'CZECHIA', 'HUNGARY', 'POLAND', 'ROMANIA', 'RUSSIA', 'SERBIA', 'SLOVAKIA', 'SLOVENIA']);
  const SOUTH_EUROPE_COUNTRIES = new Set(['CYPRUS', 'GREECE', 'ITALY', 'MALTA', 'PORTUGAL', 'SPAIN', 'TURKIYE']);
  const NORTH_AFRICA_COUNTRIES = new Set(['ALGERIA', 'EGYPT', 'LIBYA', 'MOROCCO', 'SUDAN', 'TUNISIA']);
  const EAST_AFRICA_COUNTRIES = new Set(['BURUNDI', 'COMOROS', 'DJIBOUTI', 'ERITREA', 'ETHIOPIA', 'KENYA', 'MADAGASCAR', 'MAURITIUS', 'RWANDA', 'SEYCHELLES', 'SOMALIA', 'SOUTH SUDAN', 'TANZANIA', 'UGANDA']);
  const WEST_AFRICA_COUNTRIES = new Set(['BENIN', 'BURKINA FASO', "COTE D'IVOIRE", 'GAMBIA', 'GHANA', 'GUINEA', 'LIBERIA', 'MALI', 'MAURITANIA', 'NIGER', 'NIGERIA', 'SENEGAL', 'SIERRA LEONE', 'TOGO']);
  const SOUTHERN_AFRICA_COUNTRIES = new Set(['ANGOLA', 'BOTSWANA', 'MALAWI', 'MOZAMBIQUE', 'NAMIBIA', 'SOUTH AFRICA', 'ZAMBIA', 'ZIMBABWE']);
  const CENTRAL_AFRICA_COUNTRIES = new Set(['CAMEROON', 'CENTRAL AFRICAN REPUBLIC', 'CHAD', 'CONGO', 'DR CONGO', 'EQUATORIAL GUINEA', 'GABON']);
  const GCC_COUNTRIES = new Set(['UNITED ARAB EMIRATES', 'QATAR', 'SAUDI ARABIA', 'KUWAIT', 'BAHRAIN', 'OMAN']);
  const JP_KR_COUNTRIES = new Set(['JAPAN', 'SOUTH KOREA']);
  const AU_NZ_COUNTRIES = new Set(['AUSTRALIA', 'NEW ZEALAND']);

  function getSubregionRule(rawQuery) {
    const q = String(rawQuery || '').trim().toUpperCase();
    if (!q) return null;
    if (q === '欧盟' || q === '欧盟线' || q === 'EU' || q === 'EUROPEAN UNION') {
      return {
        countries: EU27_COUNTRIES,
        shortName: '欧盟 27 国',
        scopeHint: '当前按「欧盟 27 个成员国」精准检索，已自动剔除英国（<code>LHR</code>/<code>STN</code>/<code>MAN</code>）、瑞士（<code>ZRH</code>/<code>BSL</code>）、挪威（<code>OSL</code>）、土耳其（<code>IST</code>）、俄罗斯（<code>SVO</code>）等非欧盟航点；如需地理全欧请搜 <code>欧洲</code>。'
      };
    }
    if (q === '西欧' || q === '西欧线' || q === 'WESTERN EUROPE') {
      return {
        countries: WEST_EUROPE_COUNTRIES,
        shortName: '西欧核心区',
        scopeHint: '当前按「西欧核心经济圈（德/法/荷/比/卢/英/爱/瑞/奥）」精准检索；如需全欧洲请搜 <code>欧洲</code>。'
      };
    }
    if (q === '北欧' || q === '北欧线' || q === 'NORTHERN EUROPE' || q === 'NORDICS') {
      return {
        countries: NORTH_EUROPE_COUNTRIES,
        shortName: '北欧及波罗的海',
        scopeHint: '当前按「北欧五国及波罗的海三国」精准检索；如需全欧洲请搜 <code>欧洲</code>。'
      };
    }
    if (q === '东欧' || q === '中东欧' || q === '东欧线' || q === 'EASTERN EUROPE' || q === 'CEE') {
      return {
        countries: EAST_EUROPE_COUNTRIES,
        shortName: '中东欧地区',
        scopeHint: '当前按「中东欧及独联体欧洲段」精准检索；如需全欧洲请搜 <code>欧洲</code>。'
      };
    }
    if (q === '南欧' || q === '南欧线' || q === 'SOUTHERN EUROPE') {
      return {
        countries: SOUTH_EUROPE_COUNTRIES,
        shortName: '南欧及地中海',
        scopeHint: '当前按「南欧及地中海沿岸（意/西/葡/希/土等）」精准检索；如需全欧洲请搜 <code>欧洲</code>。'
      };
    }
    if (q === '北非' || q === '北非线' || q === 'NORTH AFRICA') {
      return {
        countries: NORTH_AFRICA_COUNTRIES,
        shortName: '北非地区',
        scopeHint: '当前按「北非六国（埃及/摩洛哥/阿尔及利亚/突尼斯等）」精准检索；如需全非洲请搜 <code>非洲</code>。'
      };
    }
    if (q === '东非' || q === '东非线' || q === 'EAST AFRICA') {
      return {
        countries: EAST_AFRICA_COUNTRIES,
        shortName: '东非地区',
        scopeHint: '当前按「东非及印度洋岛国（埃塞/肯尼亚/坦桑尼亚/乌干达等）」精准检索；如需全非洲请搜 <code>非洲</code>。'
      };
    }
    if (q === '西非' || q === '西非线' || q === 'WEST AFRICA') {
      return {
        countries: WEST_AFRICA_COUNTRIES,
        shortName: '西非地区',
        scopeHint: '当前按「西非区域（尼日利亚/加纳/塞内加尔/科特迪瓦等）」精准检索；如需全非洲请搜 <code>非洲</code>。'
      };
    }
    if (q === '南非地区' || q === '南部非洲' || q === 'SOUTHERN AFRICA') {
      return {
        countries: SOUTHERN_AFRICA_COUNTRIES,
        shortName: '南部非洲',
        scopeHint: '当前按「南部非洲区域（南非/安哥拉/赞比亚/津巴布韦等）」精准检索；仅查南非共和国请输入 <code>南非</code>。'
      };
    }
    if (q === '中非地区' || q === '中部非洲' || q === 'CENTRAL AFRICA') {
      return {
        countries: CENTRAL_AFRICA_COUNTRIES,
        shortName: '中部非洲',
        scopeHint: '当前按「中部非洲区域（刚果金/刚果布/喀麦隆/加蓬等）」精准检索；如需全非洲请搜 <code>非洲</code>。'
      };
    }
    if (q === '海湾' || q === '海湾线' || q === '海湾六国' || q === 'GCC') {
      return {
        countries: GCC_COUNTRIES,
        shortName: '海湾 GCC 六国',
        scopeHint: '当前按「海湾阿拉伯国家（阿联酋/卡塔尔/沙特/科威特/巴林/阿曼）」精准检索；如需全中东请搜 <code>中东</code>。'
      };
    }
    if (q === '日韩' || q === '日韩线') {
      return {
        countries: JP_KR_COUNTRIES,
        shortName: '日本与韩国',
        scopeHint: '当前按「日本与韩国」精准检索；如需含蒙古国在内的东北亚全区请搜 <code>东北亚</code>。'
      };
    }
    if (q === '澳新' || q === '澳新线') {
      return {
        countries: AU_NZ_COUNTRIES,
        shortName: '澳大利亚与新西兰',
        scopeHint: '当前按「澳大利亚与新西兰」精准检索；如需含太平洋岛屿在内的大洋洲全区请搜 <code>大洋洲</code>。'
      };
    }
    return null;
  }

  function normalizeAirportToken(rawTok) {
    let t = String(rawTok || '').trim().toUpperCase();
    if (!t) return '';
    if (t.length > 2) {
      t = t.replace(/(?:国际机场|机场|空港)$/, '');
    }
    if (CN_CITY_ALIAS[t] && DATA.airports[CN_CITY_ALIAS[t]]) return CN_CITY_ALIAS[t];
    if (/^[A-Z]{3}$/.test(t) && DATA.airports[t]) return t;
    return '';
  }

  // 补充本地高频口语简称兜底（构建前/离线直跑亦即时生效）
  const LOCAL_COLLOQUIAL_ALIASES = {
    '法兰': 'FRA', 'FRANKFURT': 'FRA',
    '阿姆': 'AMS', 'AMSTERDAM': 'AMS',
    '曼城': 'MAN', 'MANCHESTER': 'MAN',
    '布鲁': 'BRU', 'BRUSSELS': 'BRU',
    '哥哈': 'CPH', 'COPENHAGEN': 'CPH',
    '洛城': 'LAX', 'LOS ANGELES': 'LAX',
    '芝城': 'ORD', 'CHICAGO': 'ORD',
    '三藩': 'SFO', 'SAN FRANCISCO': 'SFO',
    'LONDON': 'LHR', 'MIAMI': 'MIA', 'NEW YORK': 'JFK', 'DALLAS': 'DFW', 'ATLANTA': 'ATL',
    'PARIS': 'CDG', 'MILAN': 'MXP', 'LIEGE': 'LGG', 'LUXEMBOURG': 'LUX', 'MUNICH': 'MUC',
    'MADRID': 'MAD', 'ISTANBUL': 'IST', 'DUBAI': 'DXB', 'DOHA': 'DOH', 'ABU DHABI': 'AUH',
    'RIYADH': 'RUH', 'JEDDAH': 'JED', 'ADDIS ABABA': 'ADD', 'JOHANNESBURG': 'JNB',
    'SINGAPORE': 'SIN', 'SEOUL': 'ICN', 'INCHEON': 'ICN', 'TOKYO': 'NRT', 'BANGKOK': 'BKK',
    'SYDNEY': 'SYD', 'MELBOURNE': 'MEL', 'TORONTO': 'YYZ', 'VANCOUVER': 'YVR',
    'MEXICO CITY': 'MEX', 'SAO PAULO': 'GRU', 'HONG KONG': 'HKG', 'TAIPEI': 'TPE'
  };
  Object.keys(LOCAL_COLLOQUIAL_ALIASES).forEach(function (k) {
    if (!CN_CITY_ALIAS[k]) CN_CITY_ALIAS[k] = LOCAL_COLLOQUIAL_ALIASES[k];
  });

  function isMainlandChinaPort(code) {
    if (!code || code === 'HKG' || code === 'MFM') return false;
    const ap = DATA.airports[code];
    if (!ap || !ap.belt || ap.belt === 'TW') return false;
    return true;
  }

  function parseSingleMainlandOriginQuery(rawQ) {
    const raw = String(rawQ || '').trim();
    if (!raw) return null;
    const cleaned = raw.toUpperCase().replace(/(?:国际机场|机场|空港)$/, '');
    const code = normalizeAirportToken(cleaned);
    if (!isMainlandChinaPort(code)) return null;
    if (state.originPort === 'HKG' || state.originPort === 'MFM' || state.belt === 'TW') return null;
    const origins = (state.includeMetro && CN_METRO_ORIGIN_EXPAND[cleaned])
      ? CN_METRO_ORIGIN_EXPAND[cleaned].filter(function (c) { return !!DATA.airports[c]; })
      : [code];
    return { primaryOrigin: code, origins: origins.length ? origins : [code], rawToken: cleaned };
  }

  function parseOdQuery(rawQ) {
    const raw = String(rawQ || '').trim();
    if (!raw) return null;
    function tryBuildOd(leftPart, rightPart) {
      const leftRaw = String(leftPart || '').trim().toUpperCase().replace(/(?:国际机场|机场|空港)$/, '');
      const rightRaw = String(rightPart || '').trim().toUpperCase().replace(/(?:国际机场|机场|空港)$/, '');
      if (!leftRaw || !rightRaw) return null;
      const orig = normalizeAirportToken(leftRaw);
      const dest = normalizeAirportToken(rightRaw);
      if (!orig || !dest) return null;
      const origins = (state.includeMetro && CN_METRO_ORIGIN_EXPAND[leftRaw])
        ? CN_METRO_ORIGIN_EXPAND[leftRaw].filter(function (c) { return !!DATA.airports[c]; })
        : [orig];
      return { origin: orig, origins: origins.length ? origins : [orig], dest: dest, leftToken: leftRaw };
    }

    const m = raw.match(/^([^\s\-→/>—–]+)\s*(?:[-→/>—–]+|\s+到\s*|\s+至\s*|\s+)\s*([^\s\-→/>—–]+)$/);
    if (m) {
      const hit = tryBuildOd(m[1], m[2]);
      if (hit) return hit;
    }

    // 兼容无空格中文起止连接词（如 "深圳到伦敦"、"SZX到LHR"、"上海至法兰克福"），仅在两侧都能解析为有效机场时生效
    if (/^[^\s\-→/>—–]+$/.test(raw) && /[到至]/.test(raw)) {
      const sepRe = /[到至]/g;
      let sm;
      while ((sm = sepRe.exec(raw)) !== null) {
        const left = raw.slice(0, sm.index);
        const right = raw.slice(sm.index + 1);
        const hit = tryBuildOd(left, right);
        if (hit) return hit;
      }
    }
    return null;
  }

  // #28 当搜索框输入显式 O-D（如 PVG-LAX）或单口岸反查时，自动消解与已锁定出港口岸/货带下拉框的冲突
  function reconcileExplicitOriginWithFilters(rawQuery) {
    const restQ = parseCarrierAndRemainderQuery(rawQuery).restQuery;
    const od = parseOdQuery(restQ);
    const singleOrig = od ? null : parseSingleMainlandOriginQuery(restQ);
    const activeOrigs = od ? od.origins : (singleOrig ? singleOrig.origins : null);
    if (!activeOrigs || !activeOrigs.length) return false;

    let changed = false;
    if (activeOrigs.length === 1) {
      const targetOrig = activeOrigs[0];
      const origBelt = (DATA.airports[targetOrig] && DATA.airports[targetOrig].belt) || '';
      if (origBelt) {
        if (origBelt === 'TW' && state.belt !== 'TW' && state.belt !== 'ALL_GC') {
          state.belt = 'TW';
          changed = true;
        } else if (origBelt !== 'TW' && state.belt !== 'ALL_CN' && state.belt !== 'ALL_GC' && state.belt !== origBelt) {
          state.belt = 'ALL_CN';
          changed = true;
        }
        if (state.originPort !== 'ALL' && state.originPort !== targetOrig) {
          state.originPort = targetOrig;
          changed = true;
        }
      } else if (state.originPort !== 'ALL') {
        state.originPort = 'ALL';
        changed = true;
      }
    } else {
      const anyTw = activeOrigs.some(function (c) { return DATA.airports[c] && DATA.airports[c].belt === 'TW'; });
      if (anyTw && state.belt !== 'TW' && state.belt !== 'ALL_GC') {
        state.belt = 'TW';
        changed = true;
      } else if (!anyTw && state.belt !== 'ALL_CN' && state.belt !== 'ALL_GC') {
        const allInBelt = activeOrigs.every(function (c) { return DATA.airports[c] && DATA.airports[c].belt === state.belt; });
        if (!allInBelt) {
          state.belt = 'ALL_CN';
          changed = true;
        }
      }
      if (state.originPort !== 'ALL' && activeOrigs.indexOf(state.originPort) === -1) {
        state.originPort = 'ALL';
        changed = true;
      }
    }
    return changed;
  }

  // #21 点击结果内目的港芯片、高频航点芯片或地图目的港图钉时，自动保留搜索框中已指定的起运口岸
  function applyDestPickPreservingOrigin(nextDestCode) {
    const code = String(nextDestCode || '').trim().toUpperCase();
    if (!code) return;
    const rawTrim = state.query.trim();
    if (rawTrim.toUpperCase() === code) {
      state.query = '';
      return;
    }
    const cq = parseCarrierAndRemainderQuery(rawTrim);
    const prevOd = parseOdQuery(cq.restQuery);
    const prevSingle = prevOd ? null : parseSingleMainlandOriginQuery(cq.restQuery);

    if (state.originPort === 'ALL') {
      if (prevOd && Array.isArray(prevOd.origins)) {
        if (prevOd.origins.length === 1) {
          const origCode = prevOd.origins[0];
          const b = (DATA.airports[origCode] && DATA.airports[origCode].belt) || '';
          if (b) {
            if (b === 'TW') state.belt = 'TW';
            else if (state.belt !== 'ALL_CN' && state.belt !== 'ALL_GC' && state.belt !== b) state.belt = 'ALL_CN';
            state.originPort = origCode;
          }
          state.query = code;
          return;
        }
        if (prevOd.origins.length > 1 && prevOd.leftToken) {
          state.query = prevOd.leftToken + '-' + code;
          return;
        }
      } else if (prevSingle && Array.isArray(prevSingle.origins)) {
        if (prevSingle.origins.length === 1) {
          const origCode = prevSingle.origins[0];
          const b = (DATA.airports[origCode] && DATA.airports[origCode].belt) || '';
          if (b) {
            if (state.belt !== 'ALL_CN' && state.belt !== 'ALL_GC' && state.belt !== b) state.belt = 'ALL_CN';
            state.originPort = origCode;
          }
          state.query = code;
          return;
        }
        if (prevSingle.origins.length > 1 && prevSingle.rawToken) {
          state.query = prevSingle.rawToken + '-' + code;
          return;
        }
      }
    }
    state.query = code;
  }

  // 当用户主动切换锁定口岸下拉框或出港货带时，清理搜索框内冲突的旧起运港前缀
  function stripConflictingQueryOriginOnManualFilter(nextOriginPort) {
    const rawTrim = state.query.trim();
    if (!rawTrim) return;
    const cq = parseCarrierAndRemainderQuery(rawTrim);
    const od = parseOdQuery(cq.restQuery);
    if (od) {
      if (nextOriginPort && nextOriginPort !== 'ALL' && od.origins.indexOf(nextOriginPort) === -1) {
        const prefix = cq.carrierRule ? (rawTrim.slice(0, rawTrim.length - cq.restQuery.length).trim() + ' ') : '';
        state.query = prefix + od.dest;
      } else if (!nextOriginPort || nextOriginPort === 'ALL') {
        const anyMatch = od.origins.some(function (o) { return originMatchesFilter(o); });
        if (!anyMatch) {
          const prefix = cq.carrierRule ? (rawTrim.slice(0, rawTrim.length - cq.restQuery.length).trim() + ' ') : '';
          state.query = prefix + od.dest;
        }
      }
      return;
    }
    const so = parseSingleMainlandOriginQuery(cq.restQuery);
    if (so) {
      if (nextOriginPort && nextOriginPort !== 'ALL' && so.origins.indexOf(nextOriginPort) === -1) {
        state.query = cq.carrierRule ? rawTrim.slice(0, rawTrim.length - cq.restQuery.length).trim() : '';
      } else if (!nextOriginPort || nextOriginPort === 'ALL') {
        const anyMatch = so.origins.some(function (o) { return originMatchesFilter(o); });
        if (!anyMatch) {
          state.query = cq.carrierRule ? rawTrim.slice(0, rawTrim.length - cq.restQuery.length).trim() : '';
        }
      }
    }
  }

  function resolveQueryAirportCode(rawQ) {
    const od = parseOdQuery(rawQ);
    if (od) return od.dest;
    const singleOrig = parseSingleMainlandOriginQuery(rawQ);
    if (singleOrig) return '';
    return normalizeAirportToken(rawQ);
  }

  function matchDestinationByQuery(destCode, rawQuery, legObj) {
    if (!rawQuery) return { matched: true, isMetroPeer: false, primaryCode: '' };
    const q = rawQuery.trim().toUpperCase();
    if (!q) return { matched: true, isMetroPeer: false, primaryCode: '' };

    const ap = DATA.airports[destCode];
    if (!ap) return { matched: false, isMetroPeer: false, primaryCode: '' };

    // P1-5 支持输入 3 位 IATA 主单号前缀（如 999 / 172 / 020 / 160 / 112 / 781）跨直飞与中转检索
    if (/^\d{3}$/.test(q)) {
      if (!legObj) return { matched: false, isMetroPeer: false, primaryCode: '' };
      const legAwbs = String(legObj.awb || '').split(/[^0-9]+/).filter(Boolean);
      const carAwbs = String((DATA.carriers[legObj.carrier] && DATA.carriers[legObj.carrier].awb) || '').split(/[^0-9]+/).filter(Boolean);
      const hitAwb = legAwbs.indexOf(q) !== -1 || (legAwbs.length === 0 && carAwbs.indexOf(q) !== -1);
      return { matched: hitAwb, isMetroPeer: false, primaryCode: '' };
    }

    const odMatch = parseOdQuery(rawQuery);
    if (odMatch) {
      const qDest = odMatch.dest;
      if (legObj && legObj._origins) {
        const hasAnyOrigin = odMatch.origins.some(function (o) { return legObj._origins.indexOf(o) !== -1; });
        if (!hasAnyOrigin) return { matched: false, isMetroPeer: false, primaryCode: qDest };
      }
      if (destCode === qDest) return { matched: true, isMetroPeer: false, primaryCode: qDest };
      if (state.includeMetro && portToPeers[qDest] && portToPeers[qDest].indexOf(destCode) !== -1) {
        return { matched: true, isMetroPeer: true, primaryCode: qDest };
      }
      return { matched: false, isMetroPeer: false, primaryCode: qDest };
    }

    const singleOrig = parseSingleMainlandOriginQuery(rawQuery);
    if (singleOrig) {
      return { matched: true, isMetroPeer: false, primaryCode: '' };
    }

    const aliasedCode = normalizeAirportToken(q);
    if (aliasedCode && DATA.airports[aliasedCode]) {
      if (destCode === aliasedCode) return { matched: true, isMetroPeer: false, primaryCode: aliasedCode };
      if (state.includeMetro && portToPeers[aliasedCode] && portToPeers[aliasedCode].indexOf(destCode) !== -1) {
        return { matched: true, isMetroPeer: true, primaryCode: aliasedCode };
      }
      return { matched: false, isMetroPeer: false, primaryCode: aliasedCode };
    }

    if (q === '印度' || q === 'INDIA') {
      return { matched: ap.country === 'INDIA', isMetroPeer: false, primaryCode: '' };
    }
    if (q === '印尼' || q === '印度尼西亚' || q === 'INDONESIA') {
      return { matched: ap.country === 'INDONESIA', isMetroPeer: false, primaryCode: '' };
    }
    if (q === '港澳' || q === '中国港澳') {
      return { matched: destCode === 'HKG' || destCode === 'MFM', isMetroPeer: false, primaryCode: '' };
    }
    if (q === '台湾' || q === '中国台湾') {
      return { matched: ap.country === 'CHINESE TAIPEI', isMetroPeer: false, primaryCode: '' };
    }

    if (q === '欧基港' || q === '欧洲基本港') {
      return { matched: EU_BASE_PORTS.has(destCode), isMetroPeer: false, primaryCode: '' };
    }
    if (q === '美基港' || q === '美国基本港') {
      return { matched: US_BASE_PORTS.has(destCode), isMetroPeer: false, primaryCode: '' };
    }

    // P0-9 精准拆分美线/加线/墨线、美西/美中/美东、南亚/中亚/高加索
    if (q === '美线' || q === '美国' || q === 'USA' || q === 'US' || q === 'UNITED STATES') {
      return { matched: ap.country === 'UNITED STATES' && !ap.tech_only, isMetroPeer: false, primaryCode: '' };
    }
    if (q === '加线' || q === '加拿大' || q === 'CANADA') {
      return { matched: ap.country === 'CANADA', isMetroPeer: false, primaryCode: '' };
    }
    if (q === '墨线' || q === '墨西哥' || q === 'MEXICO') {
      return { matched: ap.country === 'MEXICO', isMetroPeer: false, primaryCode: '' };
    }
    if (q === '美西' || q === '美国西岸' || q === '美西线' || q === 'USWC') {
      return { matched: ap.country === 'UNITED STATES' && US_WEST_PORTS.has(destCode) && !ap.tech_only, isMetroPeer: false, primaryCode: '' };
    }
    if (q === '美中' || q === '美国中部' || q === '美中线' || q === 'USMW') {
      return { matched: ap.country === 'UNITED STATES' && US_MID_PORTS.has(destCode), isMetroPeer: false, primaryCode: '' };
    }
    if (q === '美东' || q === '美国东岸' || q === '美东线' || q === 'USEC') {
      return { matched: ap.country === 'UNITED STATES' && US_EAST_PORTS.has(destCode), isMetroPeer: false, primaryCode: '' };
    }
    if (q === '南亚' || q === '南亚线' || q === 'SOUTH ASIA') {
      return { matched: SOUTH_ASIA_COUNTRIES.has(ap.country), isMetroPeer: false, primaryCode: '' };
    }
    if (q === '中亚' || q === '中亚线' || q === 'CENTRAL ASIA') {
      return { matched: CENTRAL_ASIA_COUNTRIES.has(ap.country), isMetroPeer: false, primaryCode: '' };
    }
    if (q === '高加索' || q === '外高加索' || q === 'CAUCASUS') {
      return { matched: CAUCASUS_COUNTRIES.has(ap.country), isMetroPeer: false, primaryCode: '' };
    }

    const subReg = getSubregionRule(q);
    if (subReg) {
      return { matched: subReg.countries.has(ap.country) && !ap.tech_only, isMetroPeer: false, primaryCode: '' };
    }

    const regionAlias = {
      'EUROPE': ['欧洲', '欧线', 'EUROPE'],
      'NORTH_AMERICA': ['北美', '北美线', 'NORTH AMERICA', 'AMERICAS'],
      'LATIN_AMERICA': ['拉美', '南美', '中南美', 'LATAM', 'LATIN AMERICA'],
      'MIDDLE_EAST': ['中东', '中东线', 'MIDDLE EAST'],
      'AFRICA': ['非洲', '非洲线', 'AFRICA'],
      'SE_ASIA': ['东南亚', '东盟', '东南亚线', 'SE ASIA', 'ASEAN'],
      'NE_ASIA': ['东北亚', '东亚', 'NE ASIA'],
      'OCEANIA': ['大洋洲', '澳洲线', 'OCEANIA']
    };
    for (const regKey in regionAlias) {
      if (regionAlias[regKey].indexOf(q) !== -1) {
        return { matched: ap.region === regKey, isMetroPeer: false, primaryCode: '' };
      }
    }

    const countryTokens = ((ap.country || '') + ' ' + (ap.country_cn || '')).toUpperCase().split(/\s+/).filter(Boolean);
    if (countryTokens.indexOf(q) !== -1 || (ap.country || '').toUpperCase() === q) {
      return { matched: true, isMetroPeer: false, primaryCode: '' };
    }

    // 机型与航班号检索（排除纯 3 字母未入库 IATA 机场码如 BDS/ERS 误撞 B747-400BDSF / B777-300ERSF）
    if (legObj && !/^[A-Z]{3}$/.test(q)) {
      const acStr = (legObj._acText || '').toUpperCase();
      const fnStr = (legObj.fns || '').toUpperCase();
      if (q.length >= 3 && (acStr.indexOf(q) !== -1 || fnStr.indexOf(q) !== -1)) {
        return { matched: true, isMetroPeer: false, primaryCode: '' };
      }
    }

    // 严禁 2 字母前缀盲猜 3 字母机场代码（防止 LH->LHR、CA->CAN/CAI 等二字航司码串台）
    if (/^[A-Z]{3}$/.test(q) && destCode === q) {
      return { matched: true, isMetroPeer: false, primaryCode: '' };
    }
    if (q.length >= 2 && q !== '印度' && (ap.country_cn || '').indexOf(q) !== -1) {
      return { matched: true, isMetroPeer: false, primaryCode: '' };
    }

    return { matched: false, isMetroPeer: false, primaryCode: '' };
  }

  function originMatchesFilter(originCode) {
    const belt = (DATA.airports[originCode] && DATA.airports[originCode].belt) || '';
    if (state.originPort !== 'ALL') {
      return originCode === state.originPort;
    }
    if (state.belt === 'ALL_CN') {
      return belt !== '' && belt !== 'TW';
    }
    if (state.belt === 'ALL_GC') {
      return belt !== '';
    }
    return belt === state.belt;
  }

  const ULD_AC_MAX_NET_H_CM = {
    B747F: 298,
    B777F: 298,
    B747BCF: 288,
    A330F: 242,
    'UNLISTED:A300-600F': 240,
    B767F: 240,
    B757F: 208,
    B737F: 206,
    A321P2F: 206,
    'UNLISTED:ATR72F': 170,
    B777_PAX: 158,
    A350_PAX: 158,
    A330_PAX: 158,
    B767_PAX: 158,
    'UNLISTED:A380_PAX': 158,
    'UNLISTED:B747_8_PAX': 158,
    'UNLISTED:A340_PAX': 158,
    'UNLISTED:A300_PAX': 158,
    B787_PAX: 156,
    A320_PAX: 110,
    'UNLISTED:C919_PAX': 100,
    B737_PAX: 82,
    'UNLISTED:C909_PAX': 75,
    'UNLISTED:E190': 75
  };

  function mapSingleAcTokenToUldId(service, nose, gauge, acToken) {
    const t = String(acToken || '').trim().toUpperCase();
    const isFreighter = (service === 'F' || gauge === 'F_WIDE' || gauge === 'F_NARROW' || /(?:^|[^A-Z])(?:\d{3}F|BCF|BDSF|P2F|ERSF|LRMF|SF|ATR72F)(?:$|[^A-Z])/.test(t));
    if (isFreighter && service !== 'WB' && service !== 'NB') {
      if (/747-8F|747-400F|747-400ERF|B747F/.test(t)) return 'B747F';
      if (/747/.test(t)) return nose ? 'B747F' : 'B747BCF';
      if (/777/.test(t)) return 'B777F';
      if (/A330|330F|330P2F/.test(t)) return 'A330F';
      if (/A300/.test(t)) return 'UNLISTED:A300-600F';
      if (/A340/.test(t)) return 'UNLISTED:A340_PAX';
      if (/767/.test(t)) return 'B767F';
      if (/757/.test(t)) return 'B757F';
      if (/321/.test(t)) return 'A321P2F';
      if (/ATR72/.test(t)) return 'UNLISTED:ATR72F';
      if (/737/.test(t)) return 'B737F';
      if (!t) return nose ? 'B747F' : (gauge === 'F_NARROW' ? 'B737F' : 'B777F');
      return gauge === 'F_NARROW' ? 'B737F' : 'B777F';
    }
    if (service === 'WB' || gauge === 'WB') {
      if (/380/.test(t)) return 'UNLISTED:A380_PAX';
      if (/747/.test(t)) return 'UNLISTED:B747_8_PAX';
      if (/A340|340-/.test(t)) return 'UNLISTED:A340_PAX';
      if (/A300|300-600/.test(t)) return 'UNLISTED:A300_PAX';
      if (/350/.test(t)) return 'A350_PAX';
      if (/787/.test(t)) return 'B787_PAX';
      if (/330/.test(t)) return 'A330_PAX';
      if (/767/.test(t)) return 'B767_PAX';
      if (/777|WIDEBODY/.test(t) || !t) return 'B777_PAX';
      if (/319|320|321/.test(t)) return 'A320_PAX';
      if (/737/.test(t)) return 'B737_PAX';
      return 'UNLISTED:' + t.replace(/[^A-Z0-9_-]+/g, '_');
    }
    // Narrowbody / regional belly
    if (/C909|ARJ21/.test(t)) return 'UNLISTED:C909_PAX';
    if (/C919/.test(t)) return 'UNLISTED:C919_PAX';
    if (/DASH|Q400|ATR|CRJ|E190|E195|ERJ/.test(t)) return 'UNLISTED:' + t.replace(/[^A-Z0-9_-]+/g, '_');
    if (/350/.test(t)) return 'A350_PAX';
    if (/787/.test(t)) return 'B787_PAX';
    if (/330/.test(t)) return 'A330_PAX';
    if (/777/.test(t)) return 'B777_PAX';
    if (/737/.test(t)) return 'B737_PAX';
    if (/319|320|321|NARROWBODY/.test(t) || !t) return 'A320_PAX';
    return 'UNLISTED:' + t.replace(/[^A-Z0-9_-]+/g, '_');
  }

  function mapRouteAcListToUldIds(service, nose, gauge, acList) {
    const rawArr = Array.isArray(acList)
      ? acList
      : String(acList || '').split(/[\/+,;]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (!rawArr.length) {
      return [mapSingleAcTokenToUldId(service, nose, gauge, '')];
    }
    const ids = [];
    rawArr.forEach(function (tok) {
      const id = mapSingleAcTokenToUldId(service, nose, gauge, tok);
      if (id && ids.indexOf(id) === -1) ids.push(id);
    });
    return ids.length ? ids : [mapSingleAcTokenToUldId(service, nose, gauge, '')];
  }

  function isOriginRfsLeg(leg) {
    return Boolean(leg && (leg.origin_rfs === true || leg.gauge === 'RFS' || (Array.isArray(leg.ac) && leg.ac.indexOf('RFS') !== -1)));
  }

  function trackPassesUldDimensions(service, nose, gauge, acList) {
    if (state.fitAcNone) return false;
    const hNeed = state.cargoHeightCm > 0 ? state.cargoHeightCm : 0;
    const hasFitSet = state.fitAcSet && state.fitAcSet.size > 0;
    if (!hNeed && !hasFitSet) return true;
    const hasUnconfirmedSpa = gauge === 'SPA_TBD' || (Array.isArray(acList) && acList.some(function (a) { return /SPA/.test(String(a)); }));
    if (hasUnconfirmedSpa) {
      if (hNeed > 244) return false;
      if (hasFitSet && state.fitAcSet.size === 1 && state.fitAcSet.has('B747F')) return false;
      return true;
    }
    const hasSurfaceRfs = gauge === 'RFS' || (Array.isArray(acList) && acList.indexOf('RFS') !== -1);
    if (hasSurfaceRfs) {
      // 保税卡车 RFS 头程（如 CAN*→SZX/HKG）受厢式滚轮卡车净高（~240cm）及车厢宽度长度约束，不可承接仅限 B747F 鼻门或超高件
      if (hNeed > 240) return false;
      if (hasFitSet && state.fitAcSet.size === 1 && state.fitAcSet.has('B747F')) return false;
    }
    const airAc = Array.isArray(acList) ? acList.filter(function (a) { return a !== 'RFS'; }) : acList;
    if (hasSurfaceRfs && (!airAc || !airAc.length)) {
      return !hasFitSet || state.fitAcSet.has('B777F') || state.fitAcSet.has('B767F') || state.fitAcSet.has('A330F') || state.fitAcSet.has('B777-300ER');
    }
    const ids = mapRouteAcListToUldIds(service, nose, gauge, airAc);
    return ids.some(function (id) {
      if (hasFitSet) {
        if (!id.startsWith('UNLISTED:')) {
          if (!state.fitAcSet.has(id)) return false;
        } else if (hNeed > 0 && (ULD_AC_MAX_NET_H_CM[id] || 0) < hNeed) {
          return false;
        }
      }
      if (hNeed > 0) {
        const capH = ULD_AC_MAX_NET_H_CM[id] || (service === 'F' ? 240 : (service === 'WB' ? 158 : 100));
        if (capH < hNeed) return false;
      }
      return true;
    });
  }

  function directPassesCargoFit(leg) {
    if (state.verifiedOnly && !(leg.freq_act > 0)) return false;
    if (!trackPassesUldDimensions(leg.service, leg.nose, leg.gauge, leg.ac)) return false;
    if (isOriginRfsLeg(leg)) {
      // 起运站地面保税卡转产品（非起运机场货机起飞）在纯货机主舱、超高主舱及纯 B747F 鼻门筛选中排除，仅在全部运力或宽体集装联运中保留
      if (state.cargoFit === 'MAIN_DECK' || state.cargoFit === 'HIGH_DECK' || state.cargoFit === 'NOSE_DOOR') {
        return false;
      }
      return true;
    }
    if (state.cargoFit === 'MAIN_DECK') return leg.gauge === 'F_WIDE';
    if (state.cargoFit === 'HIGH_DECK') return leg.high_deck === true;
    if (state.cargoFit === 'NOSE_DOOR') return leg.nose === true;
    if (state.cargoFit === 'WIDE_ULD') return leg.gauge === 'F_WIDE' || leg.gauge === 'WB';
    return true;
  }

  function formatDaysCompact(daysArr) {
    if (!Array.isArray(daysArr) || !daysArr.length) return '班期待核';
    if (daysArr.length === 7) return 'D1–D7';
    return daysArr.map(function (d) { return 'D' + d; }).join('/');
  }

  function isNoseMixedTrack(nose, noseMixed, acList) {
    if (noseMixed === true) return true;
    if (!nose || !Array.isArray(acList) || !acList.length) return false;
    const has747 = acList.some(function (a) { return /747/.test(String(a)); });
    const hasNon747 = acList.some(function (a) { return !/747/.test(String(a)); });
    return has747 && hasNon747;
  }

  function isHighDeckMixedTrack(highDeck, acList) {
    if (!highDeck || !Array.isArray(acList) || !acList.length) return false;
    return acList.some(function (a) { return /767|A300|757|737|321/.test(String(a)); });
  }

  // #07 头二程木桶效应计算函数（支持整组及逐个中国起运口岸独立定级）
  function computeE2ECapability(feedSubset, spoke) {
    const isAllOalSpa = feedSubset.length > 0 && feedSubset.every(function (f) { return !!f.isOalSpa; });
    if (isAllOalSpa) {
      const hasSpaF = feedSubset.some(function (f) { return f.gauge === 'F_WIDE'; });
      if (spoke.gauge === 'F_WIDE' && hasSpaF) {
        return {
          e2eLevel: 'SPA_MAIN_DECK',
          e2eLabel: '外航 SPA 主舱头程 → 二程 B767F 主舱（中国自营 0/W · 双排限 224cm PAG 切角板 ≤244cm）',
          e2eClass: 'badge-caution',
          shortCap: '外航SPA主舱→767F'
        };
      }
      if (spoke.gauge === 'F_WIDE') {
        return {
          e2eLevel: 'SPA_BELLY',
          e2eLabel: '外航 SPA 腹舱头程 → 二程 B767F 主舱（中国自营 0/W · 受头程下舱限高 ≤160cm 约束）',
          e2eClass: 'badge-info',
          shortCap: '外航腹舱≤160cm'
        };
      }
      if (spoke.gauge === 'NB' || spoke.service === 'NB') {
        return {
          e2eLevel: 'NB',
          e2eLabel: '外航头程直飞 ' + spoke.hub + ' → 二程 ' + spoke.carrier + ' 单通道 B737 窄体散舱（中国自营 0/W · 禁装宽体集装板，单件限高 ≤86cm）',
          e2eClass: 'badge-warn',
          shortCap: '二程窄体散舱'
        };
      }
      if (spoke.carrier === 'UX') {
        return {
          e2eLevel: 'SPA_BELLY',
          e2eLabel: '外航头程直飞 MAD → 二程 UX B787 宽体下舱（中国自营 0/W · 下舱 PMC 按 11.5 CBM / 限高 ≤160cm，须核 996 SPA 或 T1 双单）',
          e2eClass: 'badge-info',
          shortCap: '外航头程→787宽体'
        };
      }
      return {
        e2eLevel: 'SPA_BELLY',
        e2eLabel: '外航 SPA 头程 → 二程 LATAM 宽体下舱（中国自营 0/W · 下舱限高 ≤160cm）',
        e2eClass: 'badge-info',
        shortCap: '外航SPA→宽体腹'
      };
    }
    const airFeeds = feedSubset.filter(function (f) { return !isOriginRfsLeg(f); });
    const hasOnlyRfsFeeds = !airFeeds.length && feedSubset.some(isOriginRfsLeg);
    if (hasOnlyRfsFeeds) {
      return {
        e2eLevel: 'RFS_FEED',
        e2eLabel: '起运站保税卡车 RFS 驳邻港装机（非本场货机起飞，受卡车厢高 ~240cm 约束）',
        e2eClass: 'badge-caution',
        shortCap: '卡转驳SZX/HKG'
      };
    }
    const hasFeedFWide = airFeeds.some(function (f) { return f.gauge === 'F_WIDE'; });
    const hasFeedHighDeck = airFeeds.some(function (f) { return f.high_deck === true; });
    const hasFeedFNarrow = airFeeds.some(function (f) { return f.gauge === 'F_NARROW'; });
    const hasFeedNose = airFeeds.some(function (f) { return f.nose; });
    const hasFeedPureWB = airFeeds.some(function (f) { return f.gauge === 'WB'; });
    const hasFeedWB = airFeeds.some(function (f) { return f.gauge === 'F_WIDE' || f.gauge === 'WB'; });

    let e2eLevel = 'NB';
    let e2eLabel = '含窄体散舱（限散货）';
    let e2eClass = 'badge-warn';
    let shortCap = '窄体散舱';

    if (spoke.gauge === 'RFS') {
      return {
        e2eLevel: 'RFS',
        e2eLabel: '二程海关保税 RFS 卡车转关（0 空中航班 · 整板须锁滚轮车并核转关条款）',
        e2eClass: 'badge-caution',
        shortCap: '二程保税卡转'
      };
    }
    if (spoke.op === 'SPA' || spoke.gauge === 'SPA_TBD') {
      return {
        e2eLevel: 'SPA_TBD',
        e2eLabel: '二程外航 SPA 联运（可接宽/窄体货机主舱或客腹 · 收板前必核二程航司与板高）',
        e2eClass: 'badge-caution',
        shortCap: '外航SPA·待核机型'
      };
    }
    if (hasFeedFWide && spoke.gauge === 'F_WIDE') {
      e2eLevel = 'MAIN_DECK';
      if (hasFeedNose && spoke.nose) {
        e2eLabel = '支持全段 main-deck（含 B747F 鼻门）';
        shortCap = '全段 main-deck·鼻门';
      } else if (hasFeedHighDeck && spoke.high_deck) {
        e2eLabel = '支持全段 main-deck（>240–300cm 高板·无鼻门）';
        shortCap = '全段 main-deck';
      } else {
        e2eLabel = '支持全段 main-deck（含 B767F 中型主舱·限高 ~240cm）';
        shortCap = '全段 main-deck(~240cm)';
      }
      e2eClass = 'badge-good';
    } else if (hasFeedFWide && spoke.gauge === 'F_NARROW') {
      e2eLevel = 'F_NARROW';
      e2eLabel = '二程纯窄体货机（主舱限高 ≤213cm，须核板型轮廓）';
      e2eClass = 'badge-caution';
      shortCap = '二程窄体F(≤213cm)';
    } else if (spoke.gauge === 'WB' && hasFeedPureWB) {
      e2eLevel = 'WIDE_ULD';
      e2eLabel = '全段宽体大板（PMC/PAG 下舱）';
      e2eClass = 'badge-info';
      shortCap = '全段腹舱(~160cm)';
    } else if (hasFeedFWide && spoke.gauge === 'WB') {
      e2eLevel = 'F_TO_WB';
      e2eLabel = '二程无货机：头程主舱转腹舱（枢纽限高 ~160cm）';
      e2eClass = 'badge-caution';
      shortCap = '二程腹舱(~160cm)';
    } else if (hasFeedWB && spoke.gauge === 'F_WIDE') {
      e2eLevel = 'WB_TO_F';
      e2eLabel = '头程宽体腹舱 → 二程主舱（受头程限高 ~160cm）';
      e2eClass = 'badge-info';
      shortCap = '头程限高~160cm';
    } else if (hasFeedWB && spoke.gauge === 'WB') {
      e2eLevel = 'WIDE_ULD';
      e2eLabel = '全段宽体大板（PMC/PAG 下舱）';
      e2eClass = 'badge-info';
      shortCap = '全段腹舱(~160cm)';
    } else if (hasFeedFNarrow && (spoke.gauge === 'F_WIDE' || spoke.gauge === 'F_NARROW')) {
      e2eLevel = 'F_NARROW';
      e2eLabel = spoke.gauge === 'F_WIDE'
        ? '头程窄体货机主舱 → 二程宽体主舱（受头程 B737F/A321F 主舱轮廓约束）'
        : '全段窄体货机主舱（受 B737F/A321F 主舱轮廓约束）';
      e2eClass = 'badge-caution';
      shortCap = '头程窄体F';
    }
    return { e2eLevel: e2eLevel, e2eLabel: e2eLabel, e2eClass: e2eClass, shortCap: shortCap };
  }

  // 同城双机场保税卡转白名单（除白名单外，全库现有及未来新增航司一律默认强制 f.dest === spoke.hub 同场锁定）
  const SAME_CITY_CROSS_HUB_WHITELIST = {
    'EK': { 'DXB': ['DWC'], 'DWC': ['DXB'] },
    'NH_KZ': { 'NRT': ['HND'], 'HND': ['NRT'] },
    'JL': { 'NRT': ['HND'], 'HND': ['NRT'] },
    'IAG': { 'LGW': ['LHR'] }
  };
  const GULF_BACKTRACK_COUNTRIES = new Set(['UNITED ARAB EMIRATES', 'QATAR', 'SAUDI ARABIA', 'BAHRAIN', 'KUWAIT', 'OMAN']);
  const SOUTH_ASIA_SUBCONT_COUNTRIES = new Set(['INDIA', 'BANGLADESH', 'SRI LANKA', 'PAKISTAN', 'NEPAL', 'MALDIVES']);

  function isAllowedCrossHubFeed(carrierId, feedDest, spokeHub) {
    if (feedDest === spokeHub) return true;
    const cmap = SAME_CITY_CROSS_HUB_WHITELIST[carrierId];
    return !!(cmap && cmap[spokeHub] && cmap[spokeHub].indexOf(feedDest) !== -1);
  }

  function evaluateHubConnection(feeds, spoke, forcedOrigins) {
    // 航向折返自动熔断（四层防线）
    const apHub = DATA.airports[spoke.hub] || {};
    const apDest = DATA.airports[spoke.dest] || {};
    const hubReg = apHub.region || '';
    const destReg = apDest.region || '';
    const destCountry = apDest.country || '';
    // ① 任何境外/港澳台枢纽绝不折返中国大陆口岸
    if (isMainlandChinaPort(spoke.dest)) return null;
    // ② 欧/非/中东/北美/中西亚/大洋洲枢纽绝不折返东亚/东南亚/大中华区
    if ((hubReg === 'EUROPE' || hubReg === 'AFRICA' || hubReg === 'MIDDLE_EAST' || hubReg === 'NORTH_AMERICA' || hubReg === 'SOUTH_CENTRAL_ASIA' || hubReg === 'OCEANIA') &&
        (destReg === 'NE_ASIA' || destReg === 'SE_ASIA' || destReg === 'GREATER_CHINA')) {
      return null;
    }
    // ③ 北美枢纽仅衔接北美与拉美加勒比，绝不折返欧/亚/中东/非/大洋洲
    if (hubReg === 'NORTH_AMERICA' && destReg !== 'NORTH_AMERICA' && destReg !== 'LATIN_AMERICA') {
      return null;
    }
    // ④ 西欧枢纽（不含欧亚门户 IST）绝不折返南亚印度次大陆或波斯湾海湾六国（保留东地中海 TLV/AMM/BEY 与外高加索 TBS/EVN/GYD）
    if (hubReg === 'EUROPE' && spoke.hub !== 'IST' &&
        (SOUTH_ASIA_SUBCONT_COUNTRIES.has(destCountry) || GULF_BACKTRACK_COUNTRIES.has(destCountry))) {
      return null;
    }
    // ⑤ 大洋洲枢纽（SYD/MEL 等）仅顺向衔接大洋洲、南美与南非，绝不跨赤道反向折返欧洲、北美或南亚中东
    if (hubReg === 'OCEANIA' && destReg !== 'OCEANIA' && destReg !== 'LATIN_AMERICA' && destReg !== 'AFRICA') {
      return null;
    }
    if (state.verifiedOnly && !(spoke.freq_act > 0)) return null;

    const hasForced = Array.isArray(forcedOrigins) && forcedOrigins.length > 0;
    const validFeeds = feeds.filter(function (f) {
      if (f.origin === spoke.hub) return false;
      if (state.verifiedOnly && !(f.freq_act > 0)) return false;
      // 默认强制同场枢纽锁定，仅白名单放行已核实的同城双场保税卡转（EK DWC↔DXB、NH_KZ NRT↔HND）
      if (!isAllowedCrossHubFeed(spoke.carrier, f.dest, spoke.hub)) return false;
      if (spoke.carrier === 'NH_KZ') {
        if (f.dest === 'KIX') return false;
        const sAwb = String(spoke.awb || '');
        const sHas205 = sAwb.indexOf('205') !== -1;
        const sHas933 = sAwb.indexOf('933') !== -1;
        if (sHas933 && !sHas205) {
          if (f.awb !== '933' || f.dest !== 'NRT') return false;
        } else if (sHas205 && !sHas933) {
          if (f.awb !== '205') return false;
        } else {
          if (f.awb === '933' && f.dest !== 'NRT') return false;
        }
      }
      // P0-9 显式 O-D 或单口岸查询（如 TPE-ORD、SZX-FRA）直接按显式口岸匹配，不被 ALL_CN/其他货带反杀
      if (hasForced) {
        return forcedOrigins.indexOf(f.origin) !== -1;
      }
      return originMatchesFilter(f.origin);
    });
    if (!validFeeds.length) return null;

    if (!trackPassesUldDimensions(spoke.service, spoke.nose, spoke.gauge, spoke.ac)) return null;
    let fitFeeds = validFeeds.filter(function (f) {
      if (!trackPassesUldDimensions(f.service, f.nose, f.gauge, f.ac)) return false;
      if (isOriginRfsLeg(f)) {
        if (state.cargoFit === 'MAIN_DECK' || state.cargoFit === 'HIGH_DECK' || state.cargoFit === 'NOSE_DOOR') {
          return false;
        }
        return state.cargoFit !== 'WIDE_ULD' || (spoke.gauge === 'F_WIDE' || spoke.gauge === 'WB');
      }
      if (state.cargoFit === 'MAIN_DECK') return f.gauge === 'F_WIDE' && spoke.gauge === 'F_WIDE';
      if (state.cargoFit === 'HIGH_DECK') return f.high_deck === true && spoke.high_deck === true;
      if (state.cargoFit === 'NOSE_DOOR') return f.nose && spoke.nose;
      if (state.cargoFit === 'WIDE_ULD') {
        return (f.gauge === 'F_WIDE' || f.gauge === 'WB') && (spoke.gauge === 'F_WIDE' || spoke.gauge === 'WB');
      }
      return true;
    });
    if (!fitFeeds.length) return null;

    // P0-8 + P1-4(3) D1-D7 多日并选锚定中国头程出港星期（f.days），计算二程衔接日或标记二程班期待核
    let dayTbd = false;
    let matchedFeedDays = [];
    let matchedSpokeDays = [];
    if (state.days.size > 0) {
      const pickedDays = Array.from(state.days).sort();
      fitFeeds = fitFeeds.filter(function (f) {
        return Array.isArray(f.days) && f.days.some(function (d) { return state.days.has(d); });
      });
      if (!fitFeeds.length) return null;

      const feedDayUnion = new Set();
      fitFeeds.forEach(function (f) {
        (f.days || []).forEach(function (d) {
          if (state.days.has(d)) feedDayUnion.add(d);
        });
      });

      if (Array.isArray(spoke.days) && spoke.days.length > 0) {
        const spokeOutSet = new Set();
        pickedDays.forEach(function (fd) {
          if (!feedDayUnion.has(fd)) return;
          for (let off = 0; off <= 2; off++) {
            const candDay = ((fd - 1 + off) % 7) + 1;
            if (spoke.days.indexOf(candDay) !== -1) {
              if (matchedFeedDays.indexOf(fd) === -1) matchedFeedDays.push(fd);
              spokeOutSet.add(candDay);
              break;
            }
          }
        });
        if (!matchedFeedDays.length) return null;
        // #30 多选星期时反向裁剪 fitFeeds，剔除仅在未衔接日执飞、无法与二程班期衔接的起运口岸
        fitFeeds = fitFeeds.filter(function (f) {
          return Array.isArray(f.days) && f.days.some(function (d) { return matchedFeedDays.indexOf(d) !== -1; });
        });
        if (!fitFeeds.length) return null;
        matchedSpokeDays = Array.from(spokeOutSet).sort();
      } else {
        matchedFeedDays = Array.from(feedDayUnion).sort();
        dayTbd = true;
      }
    }

    // P0-7 双场枢纽（EK DWC/DXB、NH_KZ/JL NRT/HND、IAG LHR/LGW）同口岸同场优先
    if (spoke.carrier === 'EK' || spoke.carrier === 'NH_KZ' || spoke.carrier === 'JL' || spoke.carrier === 'IAG') {
      const sameHubOrigins = new Set();
      fitFeeds.forEach(function (f) {
        if (f.dest === spoke.hub) sameHubOrigins.add(f.origin);
      });
      if (sameHubOrigins.size > 0) {
        fitFeeds = fitFeeds.filter(function (f) {
          return sameHubOrigins.has(f.origin) ? (f.dest === spoke.hub) : true;
        });
      }
    }

    const overallE2E = computeE2ECapability(fitFeeds, spoke);
    const e2eLevel = overallE2E.e2eLevel;
    const e2eLabel = overallE2E.e2eLabel;
    const e2eClass = overallE2E.e2eClass;

    let crossHubTransfer = false;
    if (spoke.carrier === 'EK' || spoke.carrier === 'NH_KZ' || spoke.carrier === 'JL' || spoke.carrier === 'IAG') {
      const sameHubFeed = fitFeeds.some(function (f) { return f.dest === spoke.hub; });
      const diffHubFeed = fitFeeds.some(function (f) { return f.dest !== spoke.hub; });
      if (!sameHubFeed && diffHubFeed) crossHubTransfer = true;
      else if (sameHubFeed && diffHubFeed) crossHubTransfer = 'OPTIONAL';
    }

    const byPort = {};
    const rawFeedsByPort = {};
    fitFeeds.forEach(function (f) {
      if (!byPort[f.origin]) {
        byPort[f.origin] = { port: f.origin, fFreq: 0, pFreq: 0, rfsFreq: 0, isOalSpa: !!f.isOalSpa, hasNose: false, hasEarlyCco: false, earlyEtd: '' };
        rawFeedsByPort[f.origin] = [];
      }
      rawFeedsByPort[f.origin].push(f);
      const freq = f.freq_act > 0 ? f.freq_act : f.freq_plan;
      if (isOriginRfsLeg(f)) byPort[f.origin].rfsFreq += freq;
      else if (f.service === 'F') byPort[f.origin].fFreq += freq;
      else byPort[f.origin].pFreq += freq;
      if (f.nose && !isOriginRfsLeg(f)) byPort[f.origin].hasNose = true;
      if (f.early_cco) {
        byPort[f.origin].hasEarlyCco = true;
        if (!byPort[f.origin].earlyEtd && f.early_etd) byPort[f.origin].earlyEtd = f.early_etd;
      }
    });
    const feedList = Object.keys(byPort).map(function (k) {
      const item = byPort[k];
      const pCap = computeE2ECapability(rawFeedsByPort[k], spoke);
      item.e2eLevel = pCap.e2eLevel;
      item.e2eLabel = pCap.e2eLabel;
      item.e2eClass = pCap.e2eClass;
      item.shortCap = pCap.shortCap;
      return item;
    }).sort(function (a, b) {
      const dRank = (E2E_ORDER[b.e2eLevel] || 0) - (E2E_ORDER[a.e2eLevel] || 0);
      if (dRank !== 0) return dRank;
      return (b.fFreq * 10 + b.pFreq) - (a.fFreq * 10 + a.pFreq);
    });

    return {
      carrier: spoke.carrier,
      spokeOp: spoke.op || '',
      awb: spoke.awb,
      hub: spoke.hub,
      dest: spoke.dest,
      via: spoke.via || [],
      spokeService: spoke.service,
      spokeGauge: spoke.gauge,
      spokeHighDeck: !!spoke.high_deck,
      spokeNose: spoke.nose,
      spokeNoseMixed: isNoseMixedTrack(spoke.nose, spoke.nose_mixed, spoke.ac),
      spokeHighDeckMixed: isHighDeckMixedTrack(spoke.high_deck, spoke.ac),
      spokeAc: spoke.ac,
      freqAct: spoke.freq_act,
      freqPlan: spoke.freq_plan,
      days: spoke.days || [],
      dayTbd: dayTbd,
      matchedFeedDays: matchedFeedDays,
      matchedSpokeDays: matchedSpokeDays,
      note: spoke.note,
      alert: spoke.alert,
      feeds: feedList,
      e2eLevel: e2eLevel,
      e2eLabel: e2eLabel,
      e2eClass: e2eClass,
      crossHub: crossHubTransfer
    };
  }

  const carrierHubFeeds = {};
  DATA.direct_legs.forEach(function (l) {
    if (l.hub_feed) {
      if (!carrierHubFeeds[l.carrier]) carrierHubFeeds[l.carrier] = [];
      carrierHubFeeds[l.carrier].push(l);
    }
  });
  // 为中国区自营 0/W 的全球门户 SPA 联运航司（如 UC LATAM Cargo）按真实在库直飞外航头程构建门户喂给池（显式标记 isOalSpa: true，绝不写入 direct_legs）
  Object.keys(DATA.carriers || {}).forEach(function (cid) {
    const cm = DATA.carriers[cid];
    if (!cm || cm.model !== 'SPA_GATEWAY') return;
    const activeHubs = new Set();
    (DATA.hub_spokes || []).forEach(function (s) {
      if (s.carrier === cid && s.hub) activeHubs.add(s.hub);
    });
    const spaPool = {};
    DATA.direct_legs.forEach(function (l) {
      if (!activeHubs.has(l.dest) || isOriginRfsLeg(l)) return;
      if (l.service !== 'F' && l.service !== 'WB') return;
      const k = l.origin + '|' + l.dest + '|' + l.service;
      const fq = l.freq_act > 0 ? l.freq_act : l.freq_plan;
      if (!spaPool[k]) {
        spaPool[k] = {
          carrier: cid,
          origin: l.origin,
          dest: l.dest,
          service: l.service,
          gauge: l.service === 'F' ? 'F_WIDE' : 'WB',
          high_deck: l.service === 'F',
          nose: false,
          ac: l.service === 'F' ? ['B777F'] : ['B777-300ER'],
          freq_act: l.freq_act > 0 ? fq : 0,
          freq_plan: fq,
          days: Array.isArray(l.days) ? l.days.slice() : [],
          early_cco: false,
          isOalSpa: true
        };
      } else {
        spaPool[k].freq_plan += fq;
        if (l.freq_act > 0) spaPool[k].freq_act += fq;
        (l.days || []).forEach(function (d) {
          if (spaPool[k].days.indexOf(d) === -1) spaPool[k].days.push(d);
        });
        spaPool[k].days.sort();
      }
    });
    carrierHubFeeds[cid] = Object.keys(spaPool).map(function (k) { return spaPool[k]; });
  });

  const SVC_ORDER = { 'F': 3, 'WB': 2, 'NB': 1 };
  const E2E_ORDER = { 'MAIN_DECK': 5, 'WB_TO_F': 4, 'F_NARROW': 3.5, 'F_TO_WB': 3, 'WIDE_ULD': 2, 'RFS_FEED': 1.5, 'SPA_MAIN_DECK': 1.49, 'SPA_BELLY': 1.47, 'SPA_TBD': 1.45, 'RFS': 1.4, 'NB': 1 };

  function computeFilteredResults() {
    const rawTrimmed = state.query.trim();
    const cqParsed = parseCarrierAndRemainderQuery(rawTrimmed);
    const carrierRule = cqParsed.carrierRule;
    const q = cqParsed.restQuery;
    const parsedOd = parseOdQuery(q);
    const singleOrigin = parsedOd ? null : parseSingleMainlandOriginQuery(q);
    const forcedOrigins = parsedOd ? parsedOd.origins : (singleOrigin ? singleOrigin.origins : null);
    const targetViaCode = parsedOd ? parsedOd.dest : (singleOrigin ? '' : normalizeAirportToken(q));
    let metroPrimary = '';
    const metroPeersFound = new Set();
    const viaRefLegs = [];

    // 1. 中国直飞 / 第五航权航段（同时聚合相同 carrier+op+origin+dest 的客货多轨，防止同航司同线客货上下失散）
    const directHits = [];
    const directMap = {};

    DATA.direct_legs.forEach(function (leg) {
      if (!state.carriers.has(leg.carrier)) return;
      if (!legMatchesCarrierRule(leg.carrier, leg.awb, carrierRule)) return;
      if (DATA.airports[leg.dest] && DATA.airports[leg.dest].tech_only) return;
      if (forcedOrigins && forcedOrigins.length) {
        if (forcedOrigins.indexOf(leg.origin) === -1) return;
      } else if (!originMatchesFilter(leg.origin)) {
        return;
      }
      if (!directPassesCargoFit(leg)) return;
      if (state.days.size > 0) {
        if (!Array.isArray(leg.days) || leg.days.length === 0) return;
        const hitAnyDay = leg.days.some(function (d) { return state.days.has(d); });
        if (!hitAnyDay) return;
      }

      leg._origins = [leg.origin];
      leg._acText = (leg.ac || []).join(' ');
      const m = matchDestinationByQuery(leg.dest, q, leg);
      if (!m.matched) {
        const PURE_TECH_VIA = { 'ANC': 1, 'ASB': 1, 'NQZ': 1, 'ESB': 1, 'KGF': 1, 'CEI': 1, 'SID': 1 };
        if (targetViaCode && !PURE_TECH_VIA[targetViaCode] && Array.isArray(leg.via) && leg.via.indexOf(targetViaCode) !== -1) {
          viaRefLegs.push(leg);
        }
        return;
      }

      if (m.primaryCode) metroPrimary = m.primaryCode;
      if (m.isMetroPeer) metroPeersFound.add(leg.dest);

      directHits.push({ leg: leg, isMetroPeer: m.isMetroPeer });

      // 对 EK 头程飞 DWC(货机) 与 DXB(客机) 当用户未单筛单场时，也按各自真实落地场归并
      const gKey = leg.carrier + '|' + (leg.op || leg.carrier) + '|' + leg.origin + '|' + leg.dest;
      if (!directMap[gKey]) {
        directMap[gKey] = {
          carrier: leg.carrier,
          op: leg.op || leg.carrier,
          awb: leg.awb,
          origin: leg.origin,
          belt: leg.belt,
          dest: leg.dest,
          isMetroPeer: m.isMetroPeer,
          tracks: [],
          hasF: false,
          fFreqSum: 0,
          totalFreqSum: 0
        };
      }
      const grp = directMap[gKey];
      grp.tracks.push(leg);
      const fq = leg.freq_act > 0 ? leg.freq_act : leg.freq_plan;
      if (!isOriginRfsLeg(leg)) {
        grp.totalFreqSum += fq;
        if (leg.service === 'F') {
          grp.hasF = true;
          grp.fFreqSum += fq;
        }
      }
    });

    const directGroups = Object.keys(directMap).map(function (k) {
      const grp = directMap[k];
      grp.tracks.sort(function (a, b) {
        const ds = (SVC_ORDER[b.service] || 0) - (SVC_ORDER[a.service] || 0);
        if (ds !== 0) return ds;
        if (a.gauge !== b.gauge) return a.gauge === 'F_WIDE' ? -1 : 1;
        if (!!a.nose !== !!b.nose) return b.nose ? 1 : -1;
        const aMix = isNoseMixedTrack(a.nose, a.nose_mixed, a.ac);
        const bMix = isNoseMixedTrack(b.nose, b.nose_mixed, b.ac);
        if (aMix !== bMix) return aMix ? 1 : -1;
        if (!!a.high_deck !== !!b.high_deck) return b.high_deck ? 1 : -1;
        return 0;
      });
      return grp;
    }).sort(function (a, b) {
      if (a.isMetroPeer !== b.isMetroPeer) return a.isMetroPeer ? 1 : -1;
      if (a.hasF !== b.hasF) return b.hasF ? 1 : -1;
      if (b.fFreqSum !== a.fFreqSum) return b.fFreqSum - a.fFreqSum;
      return b.totalFreqSum - a.totalFreqSum;
    });

    function mergeFeedIntoMap(targetMap, f) {
      if (!targetMap[f.port]) {
        targetMap[f.port] = {
          port: f.port,
          fFreq: f.fFreq,
          pFreq: f.pFreq,
          rfsFreq: f.rfsFreq || 0,
          isOalSpa: !!f.isOalSpa,
          hasEarlyCco: !!f.hasEarlyCco,
          earlyEtd: f.earlyEtd || '',
          e2eLevel: f.e2eLevel,
          e2eLabel: f.e2eLabel,
          e2eClass: f.e2eClass,
          shortCap: f.shortCap
        };
      } else {
        const cur = targetMap[f.port];
        cur.fFreq = Math.max(cur.fFreq, f.fFreq);
        cur.pFreq = Math.max(cur.pFreq, f.pFreq);
        cur.rfsFreq = Math.max(cur.rfsFreq || 0, f.rfsFreq || 0);
        if (f.hasEarlyCco) {
          cur.hasEarlyCco = true;
          if (!cur.earlyEtd && f.earlyEtd) cur.earlyEtd = f.earlyEtd;
        }
        const newRank = (E2E_ORDER[f.e2eLevel] || 0) + ((f.e2eLabel && f.e2eLabel.indexOf('鼻门') !== -1) ? 0.2 : 0);
        const oldRank = (E2E_ORDER[cur.e2eLevel] || 0) + ((cur.e2eLabel && cur.e2eLabel.indexOf('鼻门') !== -1) ? 0.2 : 0);
        if (newRank > oldRank) {
          cur.e2eLevel = f.e2eLevel;
          cur.e2eLabel = f.e2eLabel;
          cur.e2eClass = f.e2eClass;
          cur.shortCap = f.shortCap;
        }
      }
    }

    // 2. 第六航权枢纽中转通道：按 (carrier + hub + dest) 独立分行，严防多枢纽航司跨城/跨国掩盖木桶短板！
    const hubHits = [];
    const hubGroupMap = {};

    DATA.hub_spokes.forEach(function (spoke) {
      if (!state.carriers.has(spoke.carrier)) return;
      if (!legMatchesCarrierRule(spoke.carrier, spoke.awb, carrierRule)) return;
      if (DATA.airports[spoke.dest] && DATA.airports[spoke.dest].tech_only) return;
      const feeds = carrierHubFeeds[spoke.carrier] || [];
      const conn = evaluateHubConnection(feeds, spoke, forcedOrigins);
      if (!conn) return;

      conn._origins = conn.feeds.map(function (f) { return f.port; });
      conn._acText = (conn.spokeAc || []).join(' ');
      const m = matchDestinationByQuery(spoke.dest, q, conn);
      if (!m.matched) return;

      if (m.primaryCode) metroPrimary = m.primaryCode;
      if (m.isMetroPeer) metroPeersFound.add(spoke.dest);

      conn.isMetroPeer = m.isMetroPeer;
      hubHits.push(conn);

      const hKey = conn.carrier + '|' + conn.hub + '|' + conn.dest;
      if (!hubGroupMap[hKey]) {
        hubGroupMap[hKey] = {
          carrier: conn.carrier,
          awb: conn.awb,
          hub: conn.hub,
          dest: conn.dest,
          isMetroPeer: m.isMetroPeer,
          hubs: [conn.hub],
          tracks: [],
          feedsMap: {},
          allFeedsMap: {},
          confirmedFeedsMap: {},
          bestE2E: conn,
          bestConfirmedE2E: conn.dayTbd ? null : conn,
          effBestE2E: conn,
          hasSpokeF: false,
          fSpokeFreq: 0,
          confirmedFSpokeFreq: 0,
          totalSpokeFreq: 0,
          allDayTbd: true
        };
      }
      const hg = hubGroupMap[hKey];
      if (hg.hubs.indexOf(conn.hub) === -1) hg.hubs.push(conn.hub);
      hg.tracks.push(conn);
      if (!conn.dayTbd) hg.allDayTbd = false;
      if (hg.carrier === 'NH_KZ') {
        if (!hg.awbTokens) hg.awbTokens = new Set();
        String(conn.awb || '').split('/').forEach(function (tk) {
          const t = tk.trim();
          if (t) hg.awbTokens.add(t);
        });
        hg.awb = ['205', '933'].filter(function (x) { return hg.awbTokens.has(x); }).join(' / ') || conn.awb;
      }

      const sfq = conn.freqAct > 0 ? conn.freqAct : conn.freqPlan;
      hg.totalSpokeFreq += sfq;
      if (conn.spokeService === 'F') {
        hg.hasSpokeF = true;
        hg.fSpokeFreq += sfq;
        if (!conn.dayTbd) hg.confirmedFSpokeFreq += sfq;
      }
      const connRank = (E2E_ORDER[conn.e2eLevel] || 0) + (conn.spokeNose ? 0.2 : 0);
      const bestRank = (E2E_ORDER[hg.bestE2E.e2eLevel] || 0) + (hg.bestE2E.spokeNose ? 0.2 : 0);
      if (connRank > bestRank) {
        hg.bestE2E = conn;
      }
      if (!conn.dayTbd) {
        const bestConfRank = hg.bestConfirmedE2E
          ? ((E2E_ORDER[hg.bestConfirmedE2E.e2eLevel] || 0) + (hg.bestConfirmedE2E.spokeNose ? 0.2 : 0))
          : -1;
        if (connRank > bestConfRank) {
          hg.bestConfirmedE2E = conn;
        }
      }

      conn.feeds.forEach(function (f) {
        mergeFeedIntoMap(hg.allFeedsMap, f);
        if (!conn.dayTbd) {
          mergeFeedIntoMap(hg.confirmedFeedsMap, f);
        }
      });
    });

    const hasDayFilterActive = state.days.size > 0;
    const hubGroups = Object.keys(hubGroupMap).map(function (k) {
      const hg = hubGroupMap[k];
      const useConfirmedOnly = hasDayFilterActive && !hg.allDayTbd && !!hg.bestConfirmedE2E;
      hg.effBestE2E = useConfirmedOnly ? hg.bestConfirmedE2E : hg.bestE2E;
      hg.feedsMap = useConfirmedOnly ? hg.confirmedFeedsMap : hg.allFeedsMap;
      // 确保当有班期筛选时，已确认班期轨排在待核轨前；同状态下 Freighter（鼻门 > 侧门、宽体 > 窄体）排在第一轨
      hg.tracks.sort(function (a, b) {
        if (hasDayFilterActive && !hg.allDayTbd && a.dayTbd !== b.dayTbd) return a.dayTbd ? 1 : -1;
        const ds = (SVC_ORDER[b.spokeService] || 0) - (SVC_ORDER[a.spokeService] || 0);
        if (ds !== 0) return ds;
        if (a.spokeGauge !== b.spokeGauge) return a.spokeGauge === 'F_WIDE' ? -1 : 1;
        if (a.spokeNose !== b.spokeNose) return b.spokeNose ? 1 : -1;
        if (a.spokeNoseMixed !== b.spokeNoseMixed) return a.spokeNoseMixed ? 1 : -1;
        return 0;
      });
      hg.feeds = Object.keys(hg.feedsMap).map(function (p) { return hg.feedsMap[p]; }).sort(function (a, b) {
        const dRank = (E2E_ORDER[b.e2eLevel] || 0) - (E2E_ORDER[a.e2eLevel] || 0);
        if (dRank !== 0) return dRank;
        return (b.fFreq * 10 + b.pFreq) - (a.fFreq * 10 + a.pFreq);
      });
      return hg;
    }).sort(function (a, b) {
      if (hasDayFilterActive && a.allDayTbd !== b.allDayTbd) return a.allDayTbd ? 1 : -1;
      if (a.isMetroPeer !== b.isMetroPeer) return a.isMetroPeer ? 1 : -1;
      const de = (E2E_ORDER[b.effBestE2E.e2eLevel] || 0) - (E2E_ORDER[a.effBestE2E.e2eLevel] || 0);
      if (de !== 0) return de;
      const bFFreq = hasDayFilterActive ? b.confirmedFSpokeFreq : b.fSpokeFreq;
      const aFFreq = hasDayFilterActive ? a.confirmedFSpokeFreq : a.fSpokeFreq;
      if (bFFreq !== aFFreq) return bFFreq - aFFreq;
      return b.totalSpokeFreq - a.totalSpokeFreq;
    });

    return {
      directHits: directHits,
      directGroups: directGroups,
      viaRefLegs: viaRefLegs,
      viaTargetCode: targetViaCode,
      hubHits: hubHits,
      hubGroups: hubGroups,
      metroPrimary: metroPrimary,
      metroPeers: Array.from(metroPeersFound),
      singleOrigin: singleOrigin,
      parsedOd: parsedOd
    };
  }

  function renderDaysChess(daysArr, prefixLabel) {
    const hasDays = Array.isArray(daysArr) && daysArr.length > 0;
    let html = '<div class="days-track-line">';
    if (prefixLabel) {
      html += '<span class="days-prefix">' + esc(prefixLabel) + '</span>';
    }
    if (!hasDays) {
      html += '<span class="days-tbd-pill">班期见专馆/待核</span></div>';
      return html;
    }
    const set = new Set(daysArr);
    html += '<div class="days-row" aria-label="每周排班 D1 至 D7">';
    for (let d = 1; d <= 7; d++) {
      const on = set.has(d);
      const hi = state.days.has(d) ? ' is-picked' : '';
      html += '<span class="sq' + (on ? ' on' : '') + hi + '">' + (on ? ('D' + d) : '-') + '</span>';
    }
    html += '</div></div>';
    return html;
  }

  // #28 显式 O-D / 单口岸查询优先级高于已锁定口岸下拉框；多口岸展开（如“上海-AMS”）绝不偷塞旧口岸或默认 SZX
  function getExplicitInquiryOrigin(res) {
    if (res && res.parsedOd && Array.isArray(res.parsedOd.origins)) {
      return res.parsedOd.origins.length === 1 ? res.parsedOd.origins[0] : '';
    }
    if (res && res.singleOrigin && Array.isArray(res.singleOrigin.origins)) {
      return res.singleOrigin.origins.length === 1 ? res.singleOrigin.origins[0] : '';
    }
    if (state.originPort && state.originPort !== 'ALL') return state.originPort;
    return '';
  }

  const CARGO_FIT_LABELS = {
    'MAIN_DECK': '全段 Freighter main-deck (>163cm)',
    'HIGH_DECK': '超高主舱 (>240–300cm · B777F/B747F/A330F)',
    'NOSE_DOOR': '仅限 B747F 掀头鼻门（超长件必锁鼻门尾号）',
    'WIDE_ULD': '宽体大板及以上（剔除窄体散舱）'
  };

  function getPlanFilterScopeSig() {
    const daysSig = state.days.size > 0 ? Array.from(state.days).sort().join(',') : 'ALL';
    return state.cargoFit + '|' + daysSig + '|' + (state.verifiedOnly ? 'V1' : 'V0');
  }

  function getPlanFilterBadgeSuffix() {
    const tags = [];
    if (state.cargoFit === 'MAIN_DECK') tags.push('main-deck');
    else if (state.cargoFit === 'HIGH_DECK') tags.push('超高主舱');
    else if (state.cargoFit === 'NOSE_DOOR') tags.push('747F鼻门');
    else if (state.cargoFit === 'WIDE_ULD') tags.push('宽体+');
    if (state.days.size > 0) {
      tags.push(Array.from(state.days).sort().map(function (d) { return 'D' + d; }).join('/'));
    }
    return tags.length ? (' [' + tags.join('·') + ']') : '';
  }

  function countActiveAdvFilters() {
    let cnt = 0;
    if (state.belt && state.belt !== 'ALL_CN') cnt++;
    if (state.cargoFit && state.cargoFit !== 'ALL') cnt++;
    if (state.verifiedOnly) cnt++;
    if (state.carriers.size > 0 && state.carriers.size < ALL_CARRIERS.length) cnt++;
    if (state.days.size > 0) cnt++;
    return cnt;
  }

  function renderKPIs(res) {
    const destSet = new Set();
    const activeCarriers = new Set();
    let directActSum = 0, directPlanOnlySum = 0, directFGroupCount = 0;
    let rfsGroupCnt = 0, rfsFreqSum = 0;
    let pureNoseActSum = 0, pureNosePlanSum = 0, mixedNoseFreqSum = 0, mixedNoseGroupCnt = 0;

    res.directGroups.forEach(function (g) {
      destSet.add(g.dest);
      activeCarriers.add(g.carrier);
      if (g.hasF) directFGroupCount++;
      let grpHasMixedNose = false;
      let grpAllRfs = g.tracks.length > 0 && g.tracks.every(isOriginRfsLeg);
      if (grpAllRfs) rfsGroupCnt++;
      g.tracks.forEach(function (l) {
        const fq = l.freq_act > 0 ? l.freq_act : l.freq_plan;
        if (isOriginRfsLeg(l)) {
          rfsFreqSum += fq;
          return;
        }
        const isMix = isNoseMixedTrack(l.nose, l.nose_mixed, l.ac);
        if (l.freq_act > 0) directActSum += l.freq_act;
        else directPlanOnlySum += l.freq_plan;
        if (state.cargoFit === 'NOSE_DOOR') {
          if (isMix) {
            grpHasMixedNose = true;
            mixedNoseFreqSum += fq;
          } else if (l.freq_act > 0) {
            pureNoseActSum += l.freq_act;
          } else {
            pureNosePlanSum += l.freq_plan;
          }
        }
      });
      if (grpHasMixedNose) mixedNoseGroupCnt++;
    });

    const hasDayFilter = state.days.size > 0;
    const dayTagStr = hasDayFilter ? Array.from(state.days).sort().map(function (d) { return 'D' + d; }).join('/') : '';
    let hubMainDeckGroups = 0;
    let hubConfirmedCount = 0;
    let hubTbdCount = 0;
    res.hubGroups.forEach(function (hg) {
      destSet.add(hg.dest);
      activeCarriers.add(hg.carrier);
      if (hasDayFilter && hg.allDayTbd) hubTbdCount++;
      else hubConfirmedCount++;
      const effBest = hg.effBestE2E || hg.bestE2E;
      if (effBest.e2eLevel === 'MAIN_DECK' && !(hasDayFilter && hg.allDayTbd)) hubMainDeckGroups++;
    });

    $('#kpiDestCount').textContent = destSet.size;
    const effRestQ = parseCarrierAndRemainderQuery(state.query).restQuery;
    const subReg = getSubregionRule(effRestQ);
    $('#kpiDestSub').textContent = subReg
      ? ('按「' + subReg.shortName + '」覆盖 ' + activeCarriers.size + ' 家航司集团')
      : (state.query.trim()
        ? ('当前检索覆盖 ' + activeCarriers.size + ' 家航司集团')
        : '不含 ANC / ASB 等纯技术补油经停点');

    $('#kpiDirectCount').textContent = res.directGroups.length + ' 组';
    if (state.cargoFit === 'NOSE_DOOR' && res.directGroups.length > 0) {
      const noseParts = [];
      if (pureNoseActSum > 0) noseParts.push('纯 B747F 实飞 ' + pureNoseActSum + '/W');
      if (pureNosePlanSum > 0) noseParts.push('纯 B747F 计划 ' + pureNosePlanSum + '/W');
      if (mixedNoseGroupCnt > 0) noseParts.push('另含混飞池 ' + mixedNoseGroupCnt + ' 组（混飞总频 ' + mixedNoseFreqSum + '/W·须单核 747F 班次）');
      $('#kpiDirectSub').textContent = noseParts.join(' ＋ ');
    } else {
      const freqParts = [];
      if (directActSum > 0) freqParts.push('实飞核验 ' + directActSum + '/W');
      if (directPlanOnlySum > 0) freqParts.push('计划 ' + directPlanOnlySum + '/W');
      const airPart = freqParts.length
        ? ('含货机直达 ' + directFGroupCount + ' 组 · ' + freqParts.join(' ＋ '))
        : '';
      const rfsPart = rfsGroupCnt > 0
        ? ('保税卡转接驳 ' + rfsGroupCnt + ' 组（卡班 ' + rfsFreqSum + '/W，非本场起飞）')
        : '';
      $('#kpiDirectSub').textContent = (airPart && rfsPart)
        ? (airPart + ' · 另含' + rfsPart)
        : (airPart || rfsPart || '当前筛选下无直飞通道');
    }

    const dispHubCount = hasDayFilter ? hubConfirmedCount : res.hubGroups.length;
    $('#kpiHubCount').textContent = dispHubCount + ' 组';
    $('#kpiHubSub').textContent = (hasDayFilter && hubTbdCount > 0)
      ? ('头程 ' + dayTagStr + ' 出港班期匹配 ' + hubConfirmedCount + ' 组（全段 main-deck ' + hubMainDeckGroups + ' 组） · 另折叠二程待核 ' + hubTbdCount + ' 组')
      : ('支持全段 main-deck 通达 ' + hubMainDeckGroups + ' 组（共 ' + res.hubHits.length + ' 条客货二程轨）');

    const totalGroups = res.directGroups.length + dispHubCount;
    const totalF = directFGroupCount + hubMainDeckGroups;
    $('#kpiCarrierCount').textContent = activeCarriers.size + ' / ' + ALL_CARRIERS.length + ' 家';
    $('#kpiCarrierSub').textContent = totalGroups > 0
      ? ('含全段 Freighter 组合 ' + totalF + ' 组（占 ' + Math.round(totalF * 100 / totalGroups) + '%）')
      : '请放宽筛选条件重试';

    const jumpBtn = $('#btnJumpToResults');
    if (jumpBtn) {
      jumpBtn.textContent = '查看 ' + res.directGroups.length + ' 直飞 / ' + dispHubCount + ' 中转 ↓';
    }
    const advBtn = $('#btnToggleAdvFilters');
    if (advBtn) {
      const advCnt = countActiveAdvFilters();
      advBtn.classList.toggle('has-active', advCnt > 0);
      advBtn.textContent = state.advDrawerOpen
        ? ('收起高级筛选 ▲' + (advCnt > 0 ? '（' + advCnt + '项）' : ''))
        : ('展开高级筛选' + (advCnt > 0 ? '（已选 ' + advCnt + ' 项）' : ' ▾'));
    }
  }

  // 将航线执飞机型精准映射到 uld.html AIRCRAFT_DB 15 款标准机型 ID（直达 1:1 舱门截面，混飞与未收录机型显式传递）
  function mapRouteAcToUldId(service, nose, gauge, acList) {
    return mapRouteAcListToUldIds(service, nose, gauge, acList)[0];
  }

  const CODE_TO_PRIMARY_CN = {};
  if (DATA.airport_aliases) {
    Object.keys(DATA.airport_aliases).forEach(function (aliasKey) {
      const code = DATA.airport_aliases[aliasKey];
      if (code && !CODE_TO_PRIMARY_CN[code] && /[\u4e00-\u9fa5]/.test(aliasKey)) {
        CODE_TO_PRIMARY_CN[code] = aliasKey;
      }
    });
  }

  function getAirportPrimaryCn(code) {
    return (code && CODE_TO_PRIMARY_CN[code]) || '';
  }

  function formatDestSubMeta(code, apObj) {
    const cn = getAirportPrimaryCn(code);
    const country = (apObj && apObj.country) || '';
    if (cn && country) return cn + ' · ' + country;
    return cn || country;
  }

  function buildRouteUldHref(uldAcIdOrList) {
    if (Array.isArray(uldAcIdOrList)) {
      if (!uldAcIdOrList.length) return 'uld.html';
      const lead = uldAcIdOrList[0];
      if (uldAcIdOrList.length === 1) {
        return 'uld.html#mode=aircraft&ac=' + encodeURIComponent(lead);
      }
      return 'uld.html#mode=aircraft&ac=' + encodeURIComponent(lead) + '&mix=' + encodeURIComponent(uldAcIdOrList.join(','));
    }
    return uldAcIdOrList ? ('uld.html#mode=aircraft&ac=' + encodeURIComponent(uldAcIdOrList)) : 'uld.html';
  }

  function renderMetroBanner(res) {
    const box = $('#metroBanner');
    if (res && res.singleOrigin) {
      const so = res.singleOrigin;
      const portTags = so.origins.map(function (p) { return '<code>' + esc(p) + '</code>'; }).join(' / ');
      box.hidden = false;
      box.innerHTML =
        '<div class="metro-banner-text">' +
        '<strong>中国出港口岸反查已激活：</strong>' +
        '当前正按始发口岸 ' + portTags + ' 展示全部跨境直飞与第六航权一程中转出港航线（继续输入 <code>' + esc(so.primaryOrigin) + '-FRA</code> 可直接筛目的站）。' +
        '</div>' +
        '<button type="button" class="btn-subtle" id="btnLockSingleOrigin">' +
        '固定锁定 ' + esc(so.primaryOrigin) + ' 并继续搜目的站' +
        '</button>';
      const lockBtn = $('#btnLockSingleOrigin');
      if (lockBtn) {
        lockBtn.addEventListener('click', function () {
          const code = so.primaryOrigin;
          const b = (DATA.airports[code] && DATA.airports[code].belt) || 'ALL_CN';
          if (state.belt !== 'ALL_CN' && state.belt !== 'ALL_GC' && state.belt !== b) {
            state.belt = b;
          }
          state.originPort = code;
          state.query = '';
          syncControlsFromState();
          updateAll();
          const inp = $('#searchInput');
          if (inp) inp.focus();
        });
      }
      return;
    }

    const effQuery = parseCarrierAndRemainderQuery(state.query).restQuery;
    const subReg = getSubregionRule(effQuery);
    if (subReg) {
      box.hidden = false;
      box.innerHTML =
        '<div class="metro-banner-text"><strong>区域范围精准界定：</strong>' + subReg.scopeHint + '</div>';
      return;
    }
    const targetCode = resolveQueryAirportCode(effQuery);
    const peers = targetCode && portToPeers[targetCode] ? portToPeers[targetCode] : [];
    const isRegionalOutboundHub = (targetCode === 'HKG' || targetCode === 'MFM' || targetCode === 'TPE' || targetCode === 'KHH') && !parseOdQuery(effQuery) && state.originPort !== targetCode;
    const hasUldLock = state.fitAcNone || (state.cargoHeightCm > 0) || (state.fitAcSet && state.fitAcSet.size > 0);
    const showBroadHighDeckNote = !hasUldLock && state.cargoFit === 'HIGH_DECK';

    if ((!targetCode || (!peers.length && !isRegionalOutboundHub)) && !hasUldLock && !showBroadHighDeckNote) {
      box.hidden = true;
      return;
    }

    box.hidden = false;
    const textParts = [];
    const btnParts = [];

    if (hasUldLock) {
      if (state.fitAcNone) {
        textParts.push('<strong>ULD 舱门审单未匹配到可直收或特批机型：</strong>当前货物尺寸或单件重量超出本站收录 15 款标准机型准入上限，已暂停候选航线推荐。');
      } else {
        textParts.push(
          '<strong>已联动 ULD 实测净高与机型准入：</strong>' +
          (state.cargoHeightCm > 0 ? ('当前按实测货物净高 <code>' + esc(state.cargoHeightCm) + ' cm</code> 精准筛线，') : '') +
          '已自动剔除舱门限高或审单不达标的机型（如纯 <code>A330F</code> 净高上限 242 cm）。'
        );
      }
      btnParts.push(
        '<button type="button" class="btn-subtle" id="btnClearUldFit">清除实测限高约束 ×</button>'
      );
    } else if (showBroadHighDeckNote) {
      textParts.push(
        '<strong>超高主舱分机型净高上限提示：</strong><code>B747F / B777F</code> 净高 ≤298 cm（Q7）、<code>B747BCF</code> ≤288 cm，而 <code>A330F</code> 主舱门仅支持 Q6（货物净高 ≤242 cm）；货高 &gt;242 cm 请勿排纯 A330F 航线，或从 <a href="uld.html#wb=1">ULD 审单台</a> 录入实测净高带参精筛。'
      );
    }

    if (peers.length) {
      const peerTags = peers.map(function (p) { return '<code>' + esc(p) + '</code>'; }).join(' / ');
      textParts.push(
        '<strong>同城 / 共场货运节点联动：</strong>检索 <code>' + esc(targetCode) + '</code> 关联同组机场 ' + peerTags +
        (state.includeMetro ? '（已自动并列展示）' : '（当前仅显示单机场）')
      );
      btnParts.push(
        '<button type="button" class="btn-subtle" id="btnToggleMetro">' +
        (state.includeMetro ? '仅看 ' + esc(targetCode) + ' 单场' : '开启同城共场联动') +
        '</button>'
      );
    }

    if (isRegionalOutboundHub) {
      textParts.push(
        '<strong>母港双向检索：</strong>当前展示飞往 <code>' + esc(targetCode) + '</code> 的跨境航线；如需核查以 <code>' + esc(targetCode) + '</code> 为始发母港飞往全球的直飞与中转运力，可一键切换为始发港。'
      );
      btnParts.push(
        '<button type="button" class="btn-subtle" id="btnSwitchRegionalOrigin">' +
        '切换查看 ' + esc(targetCode) + ' 始发全球航线 →' +
        '</button>'
      );
    }

    box.innerHTML =
      '<div class="metro-banner-text">' + textParts.join('<br>') + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' + btnParts.join('') + '</div>';

    const btn = $('#btnToggleMetro');
    if (btn) {
      btn.addEventListener('click', function () {
        state.includeMetro = !state.includeMetro;
        updateAll();
      });
    }
    const clearUldBtn = $('#btnClearUldFit');
    if (clearUldBtn) {
      clearUldBtn.addEventListener('click', function () {
        state.cargoHeightCm = 0;
        state.fitAcSet.clear();
        state.fitAcNone = false;
        updateAll();
      });
    }
    const regOrigBtn = $('#btnSwitchRegionalOrigin');
    if (regOrigBtn) {
      regOrigBtn.addEventListener('click', function () {
        const b = (DATA.airports[targetCode] && DATA.airports[targetCode].belt) || 'ALL_CN';
        if (b === 'TW') {
          state.belt = 'TW';
        } else if (state.belt !== 'ALL_CN' && state.belt !== 'ALL_GC' && state.belt !== b) {
          state.belt = b;
        }
        state.originPort = targetCode;
        state.query = '';
        syncControlsFromState();
        updateAll();
        const inp = $('#searchInput');
        if (inp) inp.focus();
      });
    }
  }

  function svcBadgeHtml(service, nose, noseMixed, gauge, op) {
    if (gauge === 'RFS') {
      return '<span class="svc-tag is-nb">保税卡转 RFS</span>';
    }
    if (gauge === 'SPA_TBD' || (op === 'SPA' && service !== 'F')) {
      return '<span class="svc-tag is-wb">外航 SPA（待核机型）</span>';
    }
    if (service === 'F') {
      if (nose && noseMixed) {
        return '<span class="svc-tag is-f">Freighter · 含747F鼻门混飞</span>';
      }
      return '<span class="svc-tag is-f">Freighter' + (nose ? ' · 鼻门' : '') + '</span>';
    }
    if (service === 'WB') {
      return '<span class="svc-tag is-wb">widebody belly</span>';
    }
    return '<span class="svc-tag is-nb">narrowbody belly</span>';
  }

  // #08 途经 / 技术经停参考折叠区（仅在所查机场不作为终到目的港、但出现在直达经停链时展示）
  function renderViaRefSection(res) {
    const wrap = $('#viaRefWrap');
    if (!wrap) return;
    const list = (res && res.viaRefLegs) || [];
    const vCode = (res && res.viaTargetCode) || '';
    if (!list.length || !vCode) {
      wrap.hidden = true;
      wrap.innerHTML = '';
      return;
    }
    wrap.hidden = false;
    const itemsHtml = list.map(function (l) {
      const cMeta = DATA.carriers[l.carrier] || {};
      const opCode = l.op || l.carrier.replace(/_/g, '/');
      const fqTxt = l.freq_act > 0 ? ('实飞 ' + l.freq_act + '/W') : ('计划 ' + l.freq_plan + '/W');
      const chainTxt = esc(l.origin) + ' → 经停 <code>' + esc((l.via || []).join(' / ')) + '</code> → 终到 <strong>' + esc(l.dest) + '</strong>';
      return '<div class="via-ref-item">' +
        '<div><strong>' + esc(opCode) + '</strong> <span class="awb-num">(' + esc(l.awb) + ')</span> · ' + chainTxt + ' · ' + esc((l.ac || []).join('/')) + ' · ' + esc(fqTxt) + '（' + esc(formatDaysCompact(l.days)) + '）</div>' +
        '<a href="' + esc(cMeta.page || 'routes.html') + '" style="color:var(--accent);font-weight:700;white-space:nowrap;">核航司专馆 ↗</a>' +
      '</div>';
    }).join('');

    wrap.innerHTML =
      '<details class="via-ref-details">' +
        '<summary>' +
          '<span>途经 / 技术经停参考：另有 ' + list.length + ' 条航线中途经停 <code>' + esc(vCode) + '</code> 续飞其他终到港（非默认商业目的站，第五航权卸货权须单核）</span>' +
          '<span>展开核查 ▾</span>' +
        '</summary>' +
        '<div class="via-ref-list">' + itemsHtml + '</div>' +
      '</details>';
  }

  function getCzMonthlyRouteDigest(origin, dest) {
    const plan = window.CZ_MONTHLY_PLAN;
    if (!plan || !Array.isArray(plan.schedules)) return null;
    for (let i = 0; i < plan.schedules.length; i++) {
      const sch = plan.schedules[i];
      const isDirectGw = sch.gateway === origin;
      let exec = 0, viaExec = 0, extra = 0, cancel = 0, noteCnt = 0;
      const cancelDates = [], extraDates = [];
      Object.keys(sch.days || {}).sort().forEach(function (dt) {
        const list = sch.days[dt] || [];
        list.forEach(function (f) {
          const hit = (isDirectGw && f.dest === dest) || (!isDirectGw && f.via === origin && f.dest === dest);
          if (!hit) return;
          const shortDt = Number(dt.slice(5, 7)) + '/' + Number(dt.slice(8, 10));
          if (f.status === 'CANCELLED') {
            cancel++;
            cancelDates.push(shortDt);
          } else {
            exec++;
            if (isDirectGw && f.via) viaExec++;
            if (f.status === 'NEW' || f.status === 'EXTRA' || f.status === 'EXTRA_NEW') {
              extra++;
              extraDates.push(shortDt + ' ' + f.fn);
            }
            if (f.status === 'MODIFIED' || f.note) noteCnt++;
          }
        });
      });
      if (exec === 0 && cancel === 0) continue;
      const parts = [];
      if (exec > 0) {
        const subNote = viaExec > 0
          ? ('(含经' + (origin === 'CAN' ? '渝' : '停') + viaExec + ')')
          : (extra > 0 && extra < exec ? ('(含' + extra + '新/加)') : (extra === exec ? '(临时加班)' : ''));
        parts.push(exec + '班执行' + subNote);
      }
      if (cancel > 0) parts.push(cancel + '班取消');
      if (noteCnt > 0 && cancel === 0) parts.push(noteCnt + '班提示');
      const hasChange = cancel > 0 || extra > 0 || noteCnt > 0;
      const tipParts = [sch.title + '（' + sch.versionBadge + '）'];
      if (cancelDates.length) tipParts.push('取消日期：' + cancelDates.join('、'));
      if (extraDates.length) tipParts.push('新增/加班：' + extraDates.slice(0, 5).join('、') + (extraDates.length > 5 ? ' 等' : ''));
      const headTok = sch.monthNum + '月货机月历(' + sch.versionBadge.replace('版', '') + ')：';
      return {
        href: 'carriers/cz.html#cal=' + encodeURIComponent(sch.gateway + ':' + sch.month + ':' + dest),
        label: headTok + parts.join(' · ') + ' ↗',
        tokensHtml: '<span class="nw">' + esc(headTok) + '</span>' + parts.map(function (pt, idx) {
          const isLast = idx === parts.length - 1;
          return '<span class="nw">' + (idx > 0 ? '· ' : '') + esc(pt) + (isLast ? ' ↗' : '') + '</span>';
        }).join(''),
        shortMobLabel: sch.monthNum + '月表 ↗',
        hasChange: hasChange,
        tooltip: tipParts.join('｜')
      };
    }
    return null;
  }

  function renderCzMonthlyNotice(res) {
    const box = $('#czMonthlyNotice');
    if (!box) return;
    const plan = window.CZ_MONTHLY_PLAN;
    if (!plan || !Array.isArray(plan.schedules) || !state.carriers.has('CZ')) {
      box.hidden = true;
      return;
    }
    const onlyCz = state.carriers.size === 1 && state.carriers.has('CZ');
    const qUpper = (state.query || '').trim().toUpperCase();
    let adHocHit = null;
    if (!onlyCz && qUpper) {
      for (let i = 0; i < plan.schedules.length; i++) {
        const sch = plan.schedules[i];
        if (state.originPort !== 'ALL' && state.originPort !== sch.gateway) continue;
        if (sch.destOrder && sch.destOrder.indexOf(qUpper) !== -1) {
          const d = getCzMonthlyRouteDigest(sch.gateway, qUpper);
          if (d) { adHocHit = { sch: sch, dest: qUpper, digest: d }; break; }
        }
      }
    }
    if (onlyCz) {
      const tagList = plan.schedules.map(function (s) {
        return s.gateway + ' ' + s.monthLabel + '（' + s.versionBadge + '）';
      }).join(' · ');
      box.innerHTML =
        '<span><strong>CZ 南航物流货机月度动态表已同步：</strong>已收录 ' + esc(tagList) + ' 逐日正班、单日取消、加班机与基重提示（与下方航季基准周频分离展示）。</span>' +
        '<a href="carriers/cz.html#monthly-plan">查看完整 7 列货机月历 →</a>';
      box.hidden = false;
    } else if (adHocHit) {
      box.innerHTML =
        '<span><strong>CZ 南航物流（784）货机月历动态：</strong>' + esc(adHocHit.sch.gateway + '→' + adHocHit.dest) + ' 已录入 ' + esc(adHocHit.digest.label.replace(' ↗', '')) + '。</span>' +
        '<a href="' + esc(adHocHit.digest.href) + '">打开当月逐日排班月历 →</a>';
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function renderDirectTable(res) {
    const tbody = $('#directTableBody');
    const countBadge = $('#directResultCount');
    countBadge.textContent = res.directGroups.length + ' 组 O-D（' + res.directHits.length + ' 条舱位轨）';
    renderCzMonthlyNotice(res);
    renderViaRefSection(res);

    if (!res.directGroups.length) {
      const viaHint = (res.viaRefLegs && res.viaRefLegs.length && res.viaTargetCode)
        ? ('（下方已折叠 ' + res.viaRefLegs.length + ' 条途经 <code>' + esc(res.viaTargetCode) + '</code> 续飞其他终到港的经停参考航线）')
        : '';
      const hasHubHits = res.hubGroups && res.hubGroups.length > 0;
      const qTrim = (state.query || '').trim();
      let emptyMsg;
      if (hasHubHits) {
        emptyMsg = '当前条件下暂无终到该目的站的中国直飞或第五航权直达通道' + viaHint + '，请查看下方第六航权枢纽中转方案（' + res.hubGroups.length + ' 组）或调整筛选条件。';
      } else if (qTrim) {
        emptyMsg = '未识别或暂无匹配「' + esc(qTrim) + '」的直飞与中转航线' + viaHint + '，请输入 IATA 三字码、城市名、O-D 或航司代码（如 FRA、PVG-ORD、LH、020）或放宽筛选条件。';
      } else {
        emptyMsg = '当前筛选条件下直飞与枢纽中转均暂无匹配航线' + viaHint + '，请放宽上方出港地、航司、机型或班期筛选。';
      }
      tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">' + emptyMsg + '</td></tr>';
      $('#directMoreWrap').hidden = true;
      return;
    }

    const filterSig = getPlanFilterScopeSig();
    const filterBadgeSuffix = getPlanFilterBadgeSuffix();
    const slice = res.directGroups.slice(0, state.directLimit);
    const rowsHtml = slice.map(function (grp) {
      const cMeta = DATA.carriers[grp.carrier];
      const beltLabel = DATA.belts[grp.belt] || '跨境口岸';
      const apDest = DATA.airports[grp.dest] || {};
      const multi = grp.tracks.length > 1;
      const fTrackCount = grp.tracks.filter(function (t) { return t.service === 'F'; }).length;
      const planKey = 'D|' + grp.carrier + '|' + grp.op + '|' + grp.origin + '|' + grp.dest + '|' + filterSig;
      const isPicked = state.selectedPlans.has(planKey);

      const metroTag = grp.isMetroPeer ? ' <span class="peer-pill">同城共场</span>' : '';
      const hasRfs = grp.tracks.some(function (t) { return t.rfs; });
      const isHubFeed = grp.tracks.some(function (t) { return t.hub_feed; });
      const rfsTag = hasRfs ? ' <span class="rfs-pill">+目的港 RFS</span>' : '';
      const hubFeedTag = isHubFeed ? ' <span class="feed-pill">枢纽直达头程</span>' : '';

      // 经停走廊汇总
      const vias = [];
      const grpAllOriginRfs = grp.tracks.length > 0 && grp.tracks.every(isOriginRfsLeg);
      grp.tracks.forEach(function (t) {
        (t.via || []).forEach(function (v) { if (vias.indexOf(v) === -1) vias.push(v); });
      });
      const allPureTechVia = vias.length > 0 && vias.every(function (v) { return !!PURE_TECH_VIA_MAP[v]; });
      const viaHtml = grpAllOriginRfs
        ? ('<div class="via-line">保税卡车驳运' + (vias.length ? (' · 经 <code>' + esc(vias.join(' / ')) + '</code>') : ' · 驳 <code>SZX / HKG</code> 装机') + '</div>')
        : (vias.length
            ? ('<div class="via-line">' + (allPureTechVia ? '技术补油 ' : '经停 ') + '<code>' + esc(vias.join(' / ')) + '</code></div>')
            : '<div class="via-line is-nonstop">跨境直飞</div>');

      // 分轨渲染机型、周频与班期（Freighter 永远在第一轨）
      const acBlocks = grp.tracks.map(function (l) {
        if (isOriginRfsLeg(l)) {
          const onwardAc = (l.ac || []).filter(function (a) { return a !== 'RFS'; });
          const rfsAcDesc = onwardAc.length ? ('保税 RFS 卡转 → ' + onwardAc.join(' / ')) : '保税 RFS 卡车集疏';
          return '<div class="subtrack-block">' +
            '<div><span class="svc-tag is-wb">保税卡转 RFS（非本场起飞）</span> <span class="ac-inline">' + esc(rfsAcDesc) + '</span></div>' +
            (l.fns ? '<div class="cell-sub fn-text">' + esc(l.fns) + '</div>' : '') +
          '</div>';
        }
        const isMixNose = isNoseMixedTrack(l.nose, l.nose_mixed, l.ac);
        const isMixHd = isHighDeckMixedTrack(l.high_deck, l.ac);
        const mappedTrackIds = mapRouteAcListToUldIds(l.service, l.nose, l.gauge, l.ac);
        const isPureA330F = l.service === 'F' && mappedTrackIds.length > 0 && mappedTrackIds.every(function (id) { return id === 'A330F'; });
        const midDeckHint = (l.service === 'F' && l.gauge === 'F_WIDE' && !l.high_deck)
          ? ' <span class="verify-pill is-plan" title="中型宽体主舱（如 B767F/A300F），舱门限高约 240cm">限高~240cm</span>'
          : (isPureA330F
            ? ' <span class="verify-pill is-plan" title="A330F 主舱门实操限高 244cm（货物净高≤242cm，限 Q6 板），不可承接 250–300cm Q7 超高件">限高≤242cm(Q6)</span>'
            : ((state.cargoFit === 'HIGH_DECK' && isMixHd) ? ' <span class="verify-pill is-caution" title="含中型主舱机型混飞，超高件须单核当班大货机尾号">含中型主舱混飞</span>' : ''));
        const ccoBadge = l.early_cco
          ? '<div><span class="cco-d1-pill" title="凌晨 00:00–06:00 起飞货机通常须在前一日（D-1）晚间完成截单交货">凌晨起飞·D-1 CCO' + (l.early_etd ? (' (' + esc(l.early_etd) + ')') : '') + '</span></div>'
          : '';
        return '<div class="subtrack-block">' +
          '<div>' + svcBadgeHtml(l.service, l.nose, isMixNose) + ' <span class="ac-inline">' + esc((l.ac || []).join(' / ')) + '</span>' + midDeckHint + '</div>' +
          ccoBadge +
          (l.fns ? '<div class="cell-sub fn-text">' + esc(l.fns) + '</div>' : '') +
        '</div>';
      }).join('');

      const freqBlocks = grp.tracks.map(function (l) {
        if (isOriginRfsLeg(l)) {
          return '<div class="subtrack-block"><strong class="freq-main">' + l.freq_plan + '/W</strong> <span class="verify-pill is-caution" title="该口岸为地面保税卡车收货站，不代表本机场实际起飞航班班次">卡转接驳</span></div>';
        }
        const isMixNose = isNoseMixedTrack(l.nose, l.nose_mixed, l.ac);
        let fh = '';
        if (l.freq_act > 0) {
          fh = '<strong class="freq-main">' + l.freq_act + '/W</strong> <span class="verify-pill is-atd">实飞</span>';
          if (l.freq_plan > 0 && l.freq_plan !== l.freq_act) {
            fh += ' <span class="freq-sub">（计划 ' + l.freq_plan + '/W）</span>';
          }
        } else {
          fh = '<strong class="freq-main">' + l.freq_plan + '/W</strong> <span class="verify-pill is-plan">计划表</span>';
        }
        if (isMixNose) {
          fh += ' <span class="verify-pill is-caution" title="该轨由 B747F 鼻门机与侧门货机混飞，所示班频为混飞合计全周班次，超长件订舱须单核 B747F 执飞班期">混飞总频·747F单核</span>';
        }
        return '<div class="subtrack-block">' + fh + '</div>';
      }).join('');

      const daysBlocks = grp.tracks.map(function (l) {
        let lbl = '';
        if (multi) {
          if (l.service === 'F') {
            lbl = fTrackCount > 1 ? (l.nose ? '747' : (l.high_deck ? 'F' : '中型')) : 'F';
          } else {
            lbl = l.service === 'WB' ? '宽' : '窄';
          }
        }
        return renderDaysChess(l.days, lbl);
      }).join('');

      const notes = [];
      let anyAlert = false;
      grp.tracks.forEach(function (l) {
        if (l.alert) anyAlert = true;
        if (l.note && notes.indexOf(l.note) === -1) notes.push(l.note);
      });

      const leadTrack = grp.tracks[0];
      const leadMixNose = isNoseMixedTrack(leadTrack.nose, leadTrack.nose_mixed, leadTrack.ac);
      const leadSvcTxt = leadTrack.service === 'F'
        ? ('Freighter' + (leadTrack.nose ? (leadMixNose ? '·含鼻门混飞' : '·鼻门') : '') + ' ' + (leadTrack.ac || []).join('/'))
        : ((leadTrack.service === 'WB' ? 'widebody belly ' : 'narrowbody belly ') + (leadTrack.ac || []).join('/'));
      const leadFreqTxt = (leadTrack.freq_act > 0
        ? ('实飞 ' + leadTrack.freq_act + '/W' + (leadTrack.freq_plan > 0 && leadTrack.freq_plan !== leadTrack.freq_act ? ('(计划' + leadTrack.freq_plan + '/W)') : ''))
        : ('计划 ' + leadTrack.freq_plan + '/W')) + (leadMixNose ? '(混飞总频·747F单核)' : '');
      const leadCcoTxt = leadTrack.early_cco ? ' [凌晨起飞·D-1 CCO]' : '';
      const carrierLabel = grp.op + ' (' + grp.awb + ')';
      renderedPlanCatalog[planKey] = {
        key: planKey,
        shortLabel: grp.origin + '→' + grp.dest + ' · ' + grp.op + filterBadgeSuffix,
        origin: grp.origin,
        rowOrigin: grp.origin,
        dest: grp.dest,
        carrierLabel: carrierLabel,
        wechatLine: grp.origin + '→' + grp.dest + '｜' + carrierLabel + '｜' + (vias.length ? ((allPureTechVia ? '技术补油 ' : '直达经停 ') + vias.join('/')) : '直飞') + '｜' + leadSvcTxt + '｜' + leadFreqTxt + '｜全周 ' + formatDaysCompact(leadTrack.days) + (filterBadgeSuffix ? ('｜所选条件' + filterBadgeSuffix) : '') + leadCcoTxt
      };

      const directUldHref = buildRouteUldHref(mapRouteAcListToUldIds(leadTrack.service, leadTrack.nose, leadTrack.gauge, leadTrack.ac));
      const czDigest = grp.carrier === 'CZ' ? getCzMonthlyRouteDigest(grp.origin, grp.dest) : null;
      const czCalHtml = czDigest
        ? ('<div><a class="cz-cal-link' + (czDigest.hasChange ? ' has-change' : '') + '" href="' + esc(czDigest.href) + '" title="' + esc(czDigest.tooltip) + '"><span class="cz-cal-dot"></span><span class="cz-cal-txt">' + czDigest.tokensHtml + '</span></a></div>')
        : '';
      const czMobBtn = czDigest
        ? ('<a class="mob-tool-btn" href="' + esc(czDigest.href) + '">' + esc(czDigest.shortMobLabel) + '</a>')
        : '';

      return '<tr' + (isPicked ? ' class="is-plan-picked"' : '') + '>' +
        '<td>' +
          '<div class="carrier-cell">' +
            '<label class="plan-check-wrap" title="勾选加入排舱对比（最多 5 条）">' +
              '<input type="checkbox" class="plan-check" data-plan-key="' + esc(planKey) + '"' + (isPicked ? ' checked' : '') + ' aria-label="勾选对比 ' + esc(grp.origin + '→' + grp.dest + ' ' + carrierLabel) + '">' +
            '</label>' +
            '<span class="carrier-dot" style="background:' + esc(cMeta.color) + '"></span>' +
            '<div>' +
              '<div class="carrier-code">' + esc(grp.op) + ' <span class="awb-num">' + esc(grp.awb) + '</span></div>' +
              '<div class="carrier-name">' + esc(cMeta.name) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="mob-sticky-cta">' +
            '<span class="mob-od-tag" title="' + esc(grp.origin + '→' + grp.dest) + '">' + esc(grp.origin + '→' + grp.dest) + '</span>' +
            (czMobBtn || ('<a class="mob-tool-btn" href="' + esc(cMeta.page) + '">专馆 ↗</a>')) +
          '</div>' +
        '</td>' +
        '<td>' +
          '<button type="button" class="port-chip" data-lock-origin="' + esc(grp.origin) + '" title="点击锁定该出港口岸">' + esc(grp.origin) + '</button>' +
          '<div class="cell-sub">' + esc(beltLabel) + '</div>' +
        '</td>' +
        '<td>' +
          '<div><button type="button" class="port-chip is-dest" data-pick-dest="' + esc(grp.dest) + '">' + esc(grp.dest) + '</button>' + metroTag + rfsTag + hubFeedTag + '</div>' +
          '<div class="cell-sub">' + esc(formatDestSubMeta(grp.dest, apDest)) + '</div>' +
          viaHtml +
        '</td>' +
        '<td><div class="subtrack-stack">' + acBlocks + '</div></td>' +
        '<td><div class="subtrack-stack">' + freqBlocks + '</div></td>' +
        '<td><div class="subtrack-stack">' + daysBlocks + '</div></td>' +
        '<td>' +
          czCalHtml +
          (notes.length ? '<div class="note-text' + (anyAlert ? ' is-alert' : '') + '">' + esc(notes.slice(0, 2).join('；')) + '</div>' : '') +
          '<div class="action-links">' +
            '<a href="' + esc(cMeta.page) + '">航司专馆 ↗</a>' +
            '<a href="' + esc(directUldHref) + '">核舱门</a>' +
            '<a href="winds.html">风向载损</a>' +
            '<button type="button" class="action-fb-btn" data-feedback-plan="' + esc(planKey) + '" title="该航线停航、换机型或排班有变？点击生成纠错单">纠错</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }).join('');

    tbody.innerHTML = rowsHtml;

    const moreWrap = $('#directMoreWrap');
    const totalDirect = res.directGroups.length;
    if (totalDirect > state.directLimit) {
      moreWrap.hidden = false;
      const rem = totalDirect - state.directLimit;
      const step = Math.min(150, rem);
      $('#btnDirectMore').textContent = '再展开 ' + step + ' 组（已显 ' + state.directLimit + ' / 共 ' + totalDirect + ' 组）';
      const btnAll = $('#btnDirectAll');
      if (btnAll) {
        btnAll.textContent = '一次性展开全部 ' + totalDirect + ' 组';
        btnAll.hidden = false;
      }
    } else {
      moreWrap.hidden = true;
    }
  }

  function renderHubTable(res) {
    const tbody = $('#hubTableBody');
    const countBadge = $('#hubResultCount');
    const hasDayFilter = state.days.size > 0;
    const dayTagStr = hasDayFilter ? Array.from(state.days).sort().map(function (d) { return 'D' + d; }).join('/') : '';
    const explicitOrigin = getExplicitInquiryOrigin(res);
    const filterSig = getPlanFilterScopeSig();
    const filterBadgeSuffix = getPlanFilterBadgeSuffix();
    const originScopeFallback = (res.parsedOd && res.parsedOd.origins.length > 1)
      ? ('OD:' + res.parsedOd.origins.join('+'))
      : ((res.singleOrigin && res.singleOrigin.origins.length > 1) ? ('SO:' + res.singleOrigin.origins.join('+')) : ('BELT:' + state.belt));

    const confirmedList = hasDayFilter
      ? res.hubGroups.filter(function (hg) { return !hg.allDayTbd; })
      : res.hubGroups;
    const tbdList = hasDayFilter
      ? res.hubGroups.filter(function (hg) { return hg.allDayTbd; })
      : [];

    if (hasDayFilter && tbdList.length > 0) {
      countBadge.textContent = confirmedList.length + ' 组班期匹配（另折叠 ' + tbdList.length + ' 组二程班期待核）';
    } else if (hasDayFilter) {
      countBadge.textContent = confirmedList.length + ' 组班期匹配（衔接时刻单核）';
    } else {
      countBadge.textContent = res.hubGroups.length + ' 组枢纽通道（' + res.hubHits.length + ' 条客货二程轨）';
    }

    if (!res.hubGroups.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">当前筛选条件下暂无匹配的第六航权一程中转方案。</td></tr>';
      $('#hubMoreWrap').hidden = true;
      return;
    }

    function renderFeedPillHtml(f, showSubCap) {
      const parts = [];
      const pfx = f.isOalSpa ? '外航' : '';
      if (f.fFreq > 0) parts.push(pfx + 'F ' + f.fFreq + '/W');
      if (f.pFreq > 0) parts.push(pfx + 'belly ' + f.pFreq + '/W');
      if ((f.rfsFreq || 0) > 0 && f.fFreq === 0 && f.pFreq === 0) parts.push('卡转 ' + f.rfsFreq + '/W');
      const ccoTag = f.hasEarlyCco
        ? ' <em class="cco-mini-tag" title="该口岸含凌晨 00:00–06:00 起飞头程货机' + (f.earlyEtd ? (' (' + esc(f.earlyEtd) + ')') : '') + '，通常须前一日 D-1 晚间截单">D-1 CCO</em>'
        : '';
      const isMd = f.e2eLevel === 'MAIN_DECK';
      const capHint = (!isMd && showSubCap && f.shortCap)
        ? ' <em class="feed-cap-tag">(' + esc(f.shortCap) + ')</em>'
        : '';
      const cls = isMd ? ' is-md-port' : (showSubCap ? ' is-sub-port' : '');
      return '<button type="button" class="feed-port-pill' + cls + '" data-lock-origin="' + esc(f.port) + '" title="点击锁定 ' + esc(f.port) + ' 出港（' + esc(f.e2eLabel || '') + '）">' +
        '<b>' + esc(f.port) + '</b> ' + parts.join('+') + capHint + ccoTag +
      '</button>';
    }

    function buildHubRowHtml(hg, isTbdRow) {
      const cMeta = DATA.carriers[hg.carrier];
      const apDest = DATA.airports[hg.dest] || {};
      const metroTag = hg.isMetroPeer ? ' <span class="peer-pill">同城共场</span>' : '';
      const multi = hg.tracks.length > 1;
      const fTrackCount = hg.tracks.filter(function (t) { return t.spokeService === 'F'; }).length;
      const dispCarrier = hg.carrier.replace(/_/g, '/');
      const carrierLabel = dispCarrier + ' (' + hg.awb + ')';
      const hubInquiryOrigin = explicitOrigin || (hg.feeds.length === 1 ? hg.feeds[0].port : '');
      const originSig = hubInquiryOrigin || originScopeFallback;
      const planKey = 'H|' + originSig + '|' + hg.carrier + '|' + hg.hub + '|' + hg.dest + '|' + filterSig + (isTbdRow ? '|TBD' : '');
      const isPicked = state.selectedPlans.has(planKey);

      const mdFeeds = hg.feeds.filter(function (f) { return f.e2eLevel === 'MAIN_DECK'; });
      const subFeeds = hg.feeds.filter(function (f) { return f.e2eLevel !== 'MAIN_DECK'; });
      const hasMixedFeedTiers = mdFeeds.length > 0 && subFeeds.length > 0;
      const rowFeedKey = hg.carrier + '|' + hg.hub + '|' + hg.dest + (isTbdRow ? '|TBD' : '');
      const isFeedExpanded = state.expandedFeedRows.has(rowFeedKey);

      let feedPoolInnerHtml = '';
      if (hasMixedFeedTiers) {
        const mdVis = isFeedExpanded ? mdFeeds : mdFeeds.slice(0, 4);
        const subQuota = Math.max(2, 6 - mdVis.length);
        const subVis = isFeedExpanded ? subFeeds : subFeeds.slice(0, subQuota);
        const hiddenCnt = hg.feeds.length - (mdVis.length + subVis.length);
        feedPoolInnerHtml =
          '<div class="feed-tier-group">' +
            '<div class="feed-tier-label is-md">全段 main-deck 口岸（' + mdFeeds.length + ' 站）：</div>' +
            '<div class="feed-tier-pills">' + mdVis.map(function (f) { return renderFeedPillHtml(f, true); }).join('') + '</div>' +
          '</div>' +
          '<div class="feed-tier-group">' +
            '<div class="feed-tier-label is-sub">头程限高降级口岸（' + subFeeds.length + ' 站）：</div>' +
            '<div class="feed-tier-pills">' +
              subVis.map(function (f) { return renderFeedPillHtml(f, true); }).join('') +
              (hiddenCnt > 0 ? ('<button type="button" class="feed-more-btn" data-toggle-feeds="' + esc(rowFeedKey) + '">展开全部 ' + hg.feeds.length + ' 口岸 ▾</button>') : '') +
              (isFeedExpanded && hg.feeds.length > 6 ? ('<button type="button" class="feed-more-btn" data-toggle-feeds="' + esc(rowFeedKey) + '">收起口岸 ▲</button>') : '') +
            '</div>' +
          '</div>';
      } else {
        const visFeeds = isFeedExpanded ? hg.feeds : hg.feeds.slice(0, 6);
        const hiddenCnt = hg.feeds.length - visFeeds.length;
        feedPoolInnerHtml =
          '<div class="feed-tier-pills">' +
            visFeeds.map(function (f) { return renderFeedPillHtml(f, false); }).join('') +
            (hiddenCnt > 0 ? ('<button type="button" class="feed-more-btn" data-toggle-feeds="' + esc(rowFeedKey) + '">展开全部 ' + hg.feeds.length + ' 口岸 ▾</button>') : '') +
            (isFeedExpanded && hg.feeds.length > 6 ? ('<button type="button" class="feed-more-btn" data-toggle-feeds="' + esc(rowFeedKey) + '">收起口岸 ▲</button>') : '') +
          '</div>';
      }

      const spokeTracksHtml = hg.tracks.map(function (tr) {
        const freqVal = tr.freqAct > 0 ? tr.freqAct : tr.freqPlan;
        const verifyPill = tr.freqAct > 0
          ? '<span class="verify-pill is-atd">实飞</span>'
          : '<span class="verify-pill is-plan">月表</span>';
        const mixNosePill = tr.spokeNoseMixed
          ? ' <span class="verify-pill is-caution" title="该二程轨由 B747F 鼻门机与侧门货机混飞，所示班频为混飞合计全周班次，超长件订舱须单核 B747F 班期">混飞总频·747F单核</span>'
          : '';
        const tbdTrackPill = (hasDayFilter && !isTbdRow && tr.dayTbd)
          ? ' <span class="verify-pill is-caution" title="该二程轨暂缺星期位图，未计入所选星期确认 main-deck">二程班期待核</span>'
          : '';
        const awbTxt = hg.carrier === 'NH_KZ' ? (' · 主单 ' + esc(tr.awb)) : '';
        const viaTxt = tr.via && tr.via.length ? (' · 经停 ' + esc(tr.via.join('/'))) : '';
        return '<div class="spoke-track-box' + (tr.spokeService === 'F' && !(hasDayFilter && !isTbdRow && tr.dayTbd) ? ' is-f-track' : '') + '">' +
          '<div class="spoke-track-top">' +
            '<code>' + esc(tr.hub) + '</code> → <button type="button" class="port-chip is-dest" data-pick-dest="' + esc(tr.dest) + '">' + esc(tr.dest) + '</button>' +
            ' ' + svcBadgeHtml(tr.spokeService, tr.spokeNose, tr.spokeNoseMixed, tr.spokeGauge, tr.spokeOp) +
            ' <strong class="freq-main">' + freqVal + '/W</strong> ' + verifyPill + mixNosePill + tbdTrackPill +
          '</div>' +
          '<div class="spoke-track-ac">' + esc((tr.spokeAc || []).join(' / ')) + awbTxt + viaTxt + '</div>' +
        '</div>';
      }).join('');

      // #31 + P0-7：有班期筛选的确认行仅以已确认星期子轨计算主评级徽章，严禁把二程班期待核的货机轨冒充当日确认 main-deck
      const best = isTbdRow ? hg.bestE2E : (hg.effBestE2E || hg.bestE2E);
      const allFTracks = hg.tracks.filter(function (t) { return t.spokeService === 'F'; });
      const activeFTracks = (hasDayFilter && !isTbdRow)
        ? allFTracks.filter(function (t) { return !t.dayTbd; })
        : allFTracks;
      const tbdOnlyFTracks = (hasDayFilter && !isTbdRow)
        ? allFTracks.filter(function (t) { return t.dayTbd; })
        : [];

      const distinctFBadges = [];
      const seenFLbl = new Set();
      activeFTracks.forEach(function (t) {
        const key = t.e2eLabel;
        if (!seenFLbl.has(key)) {
          seenFLbl.add(key);
          const acShort = (t.spokeAc && t.spokeAc[0]) ? t.spokeAc[0] : 'Freighter';
          distinctFBadges.push({ label: t.e2eLabel, cls: t.e2eClass, ac: acShort });
        }
      });

      let e2eBadgesHtml = '';
      if (distinctFBadges.length > 1) {
        e2eBadgesHtml = '<div class="subtrack-stack">' + distinctFBadges.map(function (b) {
          return '<div><span class="e2e-badge ' + esc(b.cls) + '">' + esc(b.ac + '：' + b.label) + '</span></div>';
        }).join('') + '</div>';
      } else {
        e2eBadgesHtml = '<span class="e2e-badge ' + esc(best.e2eClass) + '">' + esc(best.e2eLabel) + '</span>';
      }
      if (tbdOnlyFTracks.length > 0) {
        e2eBadgesHtml += '<div class="transfer-tag is-truck">另含二程 Freighter 班期待核轨（未计入 ' + esc(dayTagStr) + ' 确认 main-deck，须单核货机二程排班）</div>';
      }
      if (!hubInquiryOrigin && hasMixedFeedTiers) {
        e2eBadgesHtml += '<div class="transfer-tag is-truck">口岸分级：仅限 ' + mdFeeds.length + ' 个货机头程口岸享全段 main-deck；其余 ' + subFeeds.length + ' 站锁单站后受头程舱门限高约束</div>';
      }

      let coFlyNote = '';
      const hasBellyTrack = hg.tracks.some(function (t) { return t.spokeService !== 'F'; });
      if (activeFTracks.length > 0 && hasBellyTrack) {
        const bellySum = hg.tracks.filter(function (t) { return t.spokeService !== 'F'; }).reduce(function (acc, t) {
          return acc + (t.freqAct > 0 ? t.freqAct : t.freqPlan);
        }, 0);
        coFlyNote = '<div class="transfer-tag is-cofly">客货共飞站：除主舱外另配 ' + bellySum + '/W 腹舱（限高 ~160cm）</div>';
      }

      let transferWarn = '';
      if (hg.carrier === 'EK') {
        if (hg.hub === 'DWC') {
          transferWarn = '<div class="transfer-tag">DWC 货机母港空侧同场直转' + (best.crossHub === true ? '（该口岸经 DXB 客腹卡车驳运至 DWC）' : '') + '</div>';
        } else if (best.crossHub === true) {
          transferWarn = '<div class="transfer-tag is-truck">DWC ↔ DXB 双场保税卡车驳运衔接（二程 DXB 客机腹舱限高 ~160cm）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">DXB 宽体母港空侧同场直转（全宽体下舱大板，免跨场陆运）</div>';
        }
      } else if (hg.carrier === 'QR') {
        transferWarn = '<div class="transfer-tag">DOH 单枢纽空侧直转（客货同场无跨场陆运）</div>';
      } else if (hg.carrier === 'EY') {
        const eyHasNb = hg.tracks.some(function (t) { return t.spokeGauge === 'NB' || t.spokeService === 'NB'; });
        transferWarn = eyHasNb
          ? '<div class="transfer-tag">AUH 单枢纽空侧同场直转（客货同场免跨场陆运 · 二程含窄体散舱轨，禁装宽体大板）</div>'
          : '<div class="transfer-tag">AUH 单枢纽空侧同场直转（客货同场免跨场陆运）</div>';
      } else if (hg.carrier === 'SQ') {
        transferWarn = '<div class="transfer-tag">SIN 单枢纽空侧直转（SATS / Coolport 客货同场衔接，不含 TR 酷航）</div>';
      } else if (hg.carrier === 'D0') {
        transferWarn = '<div class="transfer-tag">' + esc(hg.hub) + ' 欧洲枢纽空侧直转（宽/窄体货机及保税 RFS 联运）</div>';
      } else if (hg.carrier === 'CV') {
        transferWarn = '<div class="transfer-tag">' + esc(hg.hub) + ' 纯 B747F 鼻门主舱同场直转（另配欧陆活跃 RFS 407 条）</div>';
      } else if (hg.carrier === '2C') {
        transferWarn = '<div class="transfer-tag">CDG 枢纽纯 B777F 侧货门空侧同场衔接（无鼻门；二程 CDG→VCP 属非固定机动班次，订舱前须单班确认联运排机）</div>';
      } else if (hg.carrier === 'A7') {
        const a7HasRfs = hg.tracks.some(function (t) { return t.spokeGauge === 'RFS'; });
        const a7HasFWide = hg.tracks.some(function (t) { return t.spokeGauge === 'F_WIDE'; });
        if (a7HasRfs) {
          transferWarn = '<div class="transfer-tag is-truck">NLU → ' + esc(hg.dest) + ' 墨西哥海关 T3 保税 RFS 卡车转关（0/W 空中航班；交单前须锁清 T3 转关费归属、整板滚轮车及电池陆运限制）</div>';
        } else if (a7HasFWide) {
          transferWarn = '<div class="transfer-tag">NLU 高原母港空转 3/W（A7 自营 A330-202P2F 西向首段实飞 2–3/W 限装 Q6 <=2.44m；接 PMC/PAG 整板前必书面锁本牌 A7961/967 主舱顺带而非拆转国内客班）</div>';
        } else {
          transferWarn = '<div class="transfer-tag is-truck">NLU 转 480 外航 SPA 二程联运（A7 自有机队 0/W 飞中南美；NLU 同场具备 QT/6R/M7 宽体 A330F、经 MIA 转 QT/M6/UC 宽体主舱、经 PTY 转 WH B737F 单通道主舱及区域客腹，收大板前必核二程 SPA 航司代码与板高边界）</div>';
        }
      } else if (hg.carrier === 'M7') {
        transferWarn = '<div class="transfer-tag">NLU 高原母港（2,242m）全系 EFW A330P2F 纯侧货门空侧同场衔接（限装 Q6 <=2.44m 无鼻门；二程 LIM/PTY/SCL→UIO 及 MYC→VCP 为同机串飞共舱，SCL 等班次须逐票确认衔接日）</div>';
      } else if (hg.carrier === 'UC') {
        const ucHasFWide = hg.tracks.some(function (t) { return t.spokeGauge === 'F_WIDE'; });
        transferWarn = ucHasFWide
          ? '<div class="transfer-tag is-truck">中国区自营 0/W（合作外航 SPA 头程喂给 ' + esc(hg.hub) + ' 换装 LATAM B767-300F/BCF 纯侧货门主舱）：双排仅容 224cm 宽 PAG 切角板（≤244cm / ≤4t），244cm 方正 PMC 高板直转易拆板或加收单排超规费；异航司换单建议留 ≥18–24h</div>'
          : '<div class="transfer-tag is-truck">中国区自营 0/W（合作外航 SPA 头程喂给 ' + esc(hg.hub) + ' 换装 LA 双通道宽体下舱）：下舱限高 ≤160cm（飞 LIM 主力 B767-300ER 为窄机身下舱，交整板前须向 GSA 确认板型与联运签单）</div>';
      } else if (hg.carrier === 'UX') {
        const uxHasWb = hg.tracks.some(function (t) { return t.spokeGauge === 'WB' || t.spokeService === 'WB'; });
        const uxHasNb = hg.tracks.some(function (t) { return t.spokeGauge === 'NB' || t.spokeService === 'NB'; });
        if (uxHasWb && uxHasNb) {
          transferWarn = '<div class="transfer-tag is-truck">中国区自营 0/W（外航头程飞抵 MAD WFS 货站衔接 UX 二程，须向 GSA 核清 996 一单 SPA 或欧盟 T1 双单换单 +12~24h）：该站含 B787 宽体与 B737 窄体散舱混排，装 PMC/PAG 整板必锁 B787 宽体班号</div>';
        } else if (uxHasWb) {
          transferWarn = '<div class="transfer-tag is-truck">中国区自营 0/W（外航头程飞抵 MAD WFS 货站换装 UX B787 宽体下舱，亦支持经 AMS 6/W 或 BCN 14/W 自营 B787 宽体桥双跳喂给）：下舱 PMC 低板按 11.5 CBM（限高 ≤160cm）核算，Wave 3 深夜波次可同日顺接、Wave 2 午后波次须提前一日进港；订舱前必核 996 SPA 或 T1 换单</div>';
        } else {
          transferWarn = '<div class="transfer-tag is-truck">中国区自营 0/W（MAD 二程为单通道 B737 窄体散货舱，无集装板锁扣、单件限高 ≤80–86cm；头程宽体整板抵 MAD 必拆板分箱或改走欧陆保税 RFS 卡班）</div>';
        }
      } else if (hg.carrier === 'QF') {
        const qfHasWb = hg.tracks.some(function (t) { return t.spokeGauge === 'WB' || t.spokeService === 'WB'; });
        const qfHasFNarrow = hg.tracks.some(function (t) { return t.spokeGauge === 'F_NARROW'; });
        const qfHasNb = hg.tracks.some(function (t) { return t.spokeGauge === 'NB' || t.spokeService === 'NB'; });
        if (qfHasWb && (qfHasFNarrow || qfHasNb)) {
          transferWarn = '<div class="transfer-tag">' + esc(hg.hub) + ' 母港同场空侧衔接（二程含宽体下舱 PMC 大板、ZK-TLL B737-400SF 88×125in 窄板货机与 B737 窄体散舱混排：宽体整板免拆板必锁 QF3/QF145/QF149 宽体班号，注意 D2 与 D7 全天零宽体且早班 QF3 09:45 须核 MCT）</div>';
        } else if (qfHasWb) {
          transferWarn = '<div class="transfer-tag">' + esc(hg.hub) + ' 母港同场宽体下舱直转（二程 A380 / B787-9 宽体下舱限高 ≤158–160cm；头程 EFA A330F Q6 高板抵 SYD 转客腹须核高度不超下舱轮廓）</div>';
        } else {
          transferWarn = '<div class="transfer-tag is-truck">' + esc(hg.hub) + ' 母港转 B737-800 单通道越洋窄体散货舱（无 PMC/PAG 集装板锁扣，头程宽体整板抵港必拆板分箱装运）</div>';
        }
      } else if (hg.carrier === 'C6') {
        const c6HasFWide = hg.tracks.some(function (t) { return t.spokeGauge === 'F_WIDE'; });
        const c6HasFNarrow = hg.tracks.some(function (t) { return t.spokeGauge === 'F_NARROW'; });
        const c6HasWB = hg.tracks.some(function (t) { return t.spokeService === 'WB'; });
        if (c6HasFWide && c6HasFNarrow) {
          transferWarn = '<div class="transfer-tag">TAS 母港换号空侧衔接（二程含 B767-300F 宽体主舱与 UK75001 B757-200F 窄体货机≤213cm 混排，宽板必锁 B767F 班次并预留 24–48h 缓冲）</div>';
        } else if (c6HasFWide) {
          transferWarn = '<div class="transfer-tag">TAS 母港换号空侧衔接（纯侧货门 B767-300BCF/BDSF 主舱无鼻门，双排 88in 板中线≤244cm/外侧≤208cm，建议预留 24–48h 中转缓冲）</div>';
        } else if (c6HasFNarrow) {
          transferWarn = '<div class="transfer-tag">TAS 母港换号衔接 UK75001 B757-223PCF 单通道货机（仅装 88×125in 板、拱顶限高≤213cm，头程 PMC 宽板须拆板重打）</div>';
        } else if (c6HasWB) {
          transferWarn = '<div class="transfer-tag">TAS 母港衔接同牌照 Centrum Air A330-300 宽体客腹（四位号朝觐客班为主，货机整板抵 TAS 能否转装签 488 联程单须单票核实）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">TAS 母港衔接同牌照 Centrum Air A320/A321 窄体客班散舱（无集装板位，货机整板抵 TAS 能否拆板转客腹出 488 单须单票核实）</div>';
        }
      } else if (hg.carrier === '7L') {
        const swHasPureSide = hg.tracks.every(function (t) { return !t.spokeNose; });
        const swHasMixed = hg.tracks.some(function (t) { return t.spokeNoseMixed; });
        if (swHasPureSide) {
          transferWarn = '<div class="transfer-tag">GYD 单枢纽空侧直转（二程为纯 B777F main-deck 侧货门无鼻门，超长件受侧门轮廓限制）</div>';
        } else if (swHasMixed) {
          transferWarn = '<div class="transfer-tag">GYD 单枢纽空侧直转（二程 B747F 鼻门与 B777F 侧门混排，超长件订舱必单票锁 B747F 尾号）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">GYD 单枢纽纯 B747F 鼻门 main-deck 空侧同场直转（注意 HKG→GYD 头程含 1 班 B777F 混排）</div>';
        }
      } else if (hg.carrier === 'BR') {
        transferWarn = '<div class="transfer-tag">TPE 主枢纽空侧同场中转（9 架 B777F 主舱 + 宽体腹舱；SHA→TSA 与 PVG/HKG/MFM→KHH 副枢纽已隔离）</div>';
      } else if (hg.carrier === 'SV') {
        transferWarn = '<div class="transfer-tag">' + esc(hg.hub) + ' 枢纽同场空侧衔接（严分沙特 RUH / JED / DMM 三城同场配接，未做跨城混拼）</div>';
      } else if (hg.carrier === 'KU') {
        const kuHasWb = hg.tracks.some(function (t) { return t.spokeGauge === 'WB' || t.spokeService === 'WB'; });
        const kuHasNb = hg.tracks.some(function (t) { return t.spokeGauge === 'NB' || t.spokeService === 'NB'; });
        const kuEuOvernight = ['LHR', 'CDG', 'MXP', 'MAN', 'FCO', 'MAD', 'BCN', 'GVA', 'AMS', 'CMN', 'FRA', 'MUC'].indexOf(hg.dest) !== -1;
        if (!kuHasWb && kuHasNb) {
          transferWarn = '<div class="transfer-tag is-truck">KWI (T4) 母港转单通道窄体散货舱（无宽体 PMC/PAG 板位，头程整板须拆板或仅接小件散箱' + (kuEuOvernight ? '；早班早于 KU420 落地必隔夜' : '') + '）</div>';
        } else if (kuHasWb && kuHasNb) {
          transferWarn = '<div class="transfer-tag">KWI (T4) 单枢纽同场中转（0 货机；二程含宽体与窄体混排，装 PMC 大板必锁宽体班号' + ((hg.dest === 'JED' || hg.dest === 'CAI') ? '；下午宽体班可同日顺接 KU420' : '') + '）</div>';
        } else if (kuEuOvernight) {
          transferWarn = '<div class="transfer-tag">KWI (T4) 单枢纽宽体空侧同场中转（0 货机，下舱限高 ~158–160cm；二程早班 05:00–09:40 早于 KU420 09:45 落地，须在 KWI 隔夜 19–47h）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">KWI (T4) 单枢纽宽体空侧同场中转（0 货机，全段双通道下舱限高 ~158–160cm，免跨场陆运）</div>';
        }
      } else if (hg.carrier === 'CX') {
        transferWarn = '<div class="transfer-tag">HKG 超级母港空侧同场中转（20 架鼻门 B747F 主舱 + 142 架宽体腹舱；CSX/HAK/TAO/WNZ/XIY 头程为 A321neo 窄体，华民 AHK A330F 无鼻门）</div>';
      } else if (hg.carrier === 'KJ') {
        transferWarn = '<div class="transfer-tag">ICN 母港纯货机同场中转（6 原厂鼻门 B747-400F 与侧门 BDSF / B737-800SF 分轨标示；超长件必锁鼻门尾号）</div>';
      } else if (hg.carrier === '5Y') {
        transferWarn = '<div class="transfer-tag">MIA 官方南美定期表母港中转（须单核 MIA 联运换机与 369 主单条款，严禁默认全程同机直达南美）</div>';
      } else if (hg.carrier === 'NH_KZ') {
        if (best.crossHub === true) {
          transferWarn = '<div class="transfer-tag is-truck">HND ↔ NRT 双场保税 RFS 卡转（车程 2h，跨场全流程需预留 8–14h+ 跨夜且禁第 1/2/6/7 类 DG）</div>';
        } else if (hg.hub === 'HND') {
          transferWarn = '<div class="transfer-tag">HND 单枢纽宽体空侧同场直转（0 货机，全段限高 ~160cm，免跨场陆运）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">NRT 货机母港空侧同场直转（欧美干线 205/933 双向互挂，亚洲区内 KZ/5Y 仅签纯 933 主单；留意 HKG KZ202 晚点风险）</div>';
        }
      } else if (hg.carrier === 'JL') {
        const jlHasNb = hg.tracks.some(function (t) { return t.spokeGauge === 'NB' || t.spokeService === 'NB'; });
        const jlHasWideF = hg.tracks.some(function (t) { return t.spokeGauge === 'F_WIDE'; });
        if (best.crossHub === true) {
          transferWarn = '<div class="transfer-tag is-truck">NRT ↔ HND 东京双场保税 RFS 卡转（头程 B767-300F 落 NRT、旗舰 A350-1000 驻 HND，跨场须预留跨夜 MCT 并单核 DG 限制）</div>';
        } else if (hg.hub === 'NGO') {
          transferWarn = jlHasWideF
            ? '<div class="transfer-tag">NGO 中部枢纽空侧同场中转（NRT→TPE→NGO→ICN→NRT 四角环线 B767-300F 侧货门无鼻门，TPE D1–D4 21:20 提前截单）</div>'
            : '<div class="transfer-tag">NGO 中部枢纽空侧同场直转（二程宽体下舱限高 ~160cm；注意 TPE/TSN→NGO 客班为 B737 窄体散舱）</div>';
        } else if (hg.hub === 'KIX') {
          transferWarn = '<div class="transfer-tag">KIX 关西枢纽空侧同场直转（仅配接 PVG→KIX 宽体头程，全段双通道下舱限高 ~160cm，免跨城陆运）</div>';
        } else if (hg.hub === 'HND') {
          transferWarn = jlHasNb
            ? '<div class="transfer-tag">HND 枢纽同场中转（含晚班 JL95 B737 窄体散舱，装 PMC/PAG 宽体大板必锁早午宽体航班号）</div>'
            : '<div class="transfer-tag">HND 旗舰宽体母港空侧同场直转（A350-1000 / B777-300ER / B787 双通道下舱限高 ~160cm；注意 PVG→HND 早班 JL80 为 B737 窄体）</div>';
        } else {
          transferWarn = jlHasWideF
            ? '<div class="transfer-tag">NRT 主舱母港空侧同场中转（自营 3 架 B767-300F 侧货门限高 ≤244cm 无鼻门；ORD 6/W 属 K4 代码共享须单票核 131 分舱）</div>'
            : '<div class="transfer-tag">NRT 母港空侧同场直转（头程 B767-300F 与宽体直连二程宽体下舱，限高受二程 ~160cm 约束，免跨场陆运）</div>';
        }
      } else if (hg.carrier === 'LH') {
        if (hg.hub === 'MUC') {
          transferWarn = '<div class="transfer-tag">MUC 纯宽体客腹副母港同场直转（0 货机，全段限高 ~160cm；仅配接 PEK / PVG 直飞 MUC 头程客班，免跨场陆运）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">FRA 欧洲主母港空侧同场直转（12 架 B777F 主舱 + 宽体腹舱；注意 LH 旗下 B747-8i / B747-400 100% 为纯客机腹舱无鼻门、限高 ~160cm）</div>';
        }
      } else if (hg.carrier === 'ET') {
        if (hg.hub === 'LGG') {
          transferWarn = '<div class="transfer-tag">LGG 欧陆纯货中枢同场中转（0 客班；PVG/CGO→LGG 直达主舱续转二程须向航司单票核实 071 联运分舱）</div>';
        } else {
          const etHasNarrow = hg.tracks.some(function (t) { return t.spokeGauge === 'F_NARROW' || t.spokeGauge === 'NB' || t.spokeService === 'NB'; });
          const etHasWideF = hg.tracks.some(function (t) { return t.spokeService === 'F' && t.spokeGauge === 'F_WIDE'; });
          if (etHasNarrow) {
            transferWarn = '<div class="transfer-tag">ADD 高原主枢纽空侧同场中转（海拔 2,334m 远程重板留意限载；二程含 B737 窄体货机或散货舱，宽体大板需拆板/限散货）</div>';
          } else if (etHasWideF) {
            transferWarn = '<div class="transfer-tag">ADD 高原主枢纽空侧同场中转（海拔 2,334m 远程重板留意限载；全机队 0 架 B747F 无鼻门，超长件按侧货门核尺）</div>';
          } else {
            transferWarn = '<div class="transfer-tag">ADD 高原主枢纽空侧同场中转（海拔 2,334m 远程重板留意限载；二程纯宽体客机下舱限高 ~160cm）</div>';
          }
        }
      } else if (hg.carrier === 'MH') {
        const mhHasNb = hg.tracks.some(function (t) { return t.spokeGauge === 'NB' || t.spokeService === 'NB'; });
        const mhHasWideF = hg.tracks.some(function (t) { return t.spokeGauge === 'F_WIDE'; });
        if (mhHasNb && mhHasWideF) {
          transferWarn = '<div class="transfer-tag">KUL 单枢纽空侧同场中转（二程含 A330F 侧货门与 B737 窄体混排，高板大件必锁货机班号）</div>';
        } else if (mhHasNb) {
          transferWarn = '<div class="transfer-tag">KUL 单枢纽空侧同场中转（二程含 B737 窄体散货舱，宽体大板需拆板/限散货；PER/BOM/DEL 等必核宽体班号）</div>';
        } else if (mhHasWideF) {
          transferWarn = '<div class="transfer-tag">KUL 单枢纽空侧同场中转（3 架 A330F 均无鼻门，超长件按侧货门核尺；AMS 现经停 DOH）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">KUL 单枢纽空侧同场直转（二程双通道宽体下舱限高 ~160cm；留意澳新 A330-900neo 与欧线 A350-900 班期衔接）</div>';
        }
      } else if (hg.carrier === 'MS') {
        const msHasNb = hg.tracks.some(function (t) { return t.spokeGauge === 'NB' || t.spokeService === 'NB' || t.spokeGauge === 'F_NARROW'; });
        const msHasWideF = hg.tracks.some(function (t) { return t.spokeGauge === 'F_WIDE'; });
        if (msHasNb && msHasWideF) {
          transferWarn = '<div class="transfer-tag">CAI 单枢纽空侧同场中转（埃及进转关留意 ACI/ACID 规范；二程含 A330F 宽体与 B737 窄体混排，高板大件必锁宽体班号）</div>';
        } else if (msHasNb) {
          transferWarn = '<div class="transfer-tag">CAI 单枢纽空侧同场中转（二程含 B737-800SF 窄体货机或单通道散货舱，宽体大板需拆板/限散货）</div>';
        } else if (msHasWideF) {
          transferWarn = '<div class="transfer-tag">CAI 单枢纽空侧同场中转（全机队 0 架 B747F 无鼻门，超长件按 A330F 侧货门核尺；冬季赴欧生鲜旺季主舱偏紧）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">CAI 单枢纽空侧同场直转（二程双通道宽体下舱限高 ~160cm；大陆早波 04:05–05:28 抵港留意二程拆板 MCT）</div>';
        }
      } else if (hg.carrier === 'IAG') {
        const iagHasNb = hg.tracks.some(function (t) { return t.spokeGauge === 'NB' || t.spokeService === 'NB'; });
        const iagHasWb = hg.tracks.some(function (t) { return t.spokeGauge === 'WB' || t.spokeService === 'WB'; });
        if (hg.hub === 'LGW') {
          transferWarn = '<div class="transfer-tag is-truck">LHR → LGW 同城双场保税卡车驳运衔接（BA·125 二程 LGW 宽体下舱限高 ~160cm，须预留地面换场 MCT）</div>';
        } else if (hg.hub === 'LHR') {
          transferWarn = iagHasNb
            ? '<div class="transfer-tag">LHR 主母港同场中转（BA·125 二程为单通道窄体散货舱，禁装 PMC/PAG 宽体大板）</div>'
            : '<div class="transfer-tag">LHR 主母港空侧同场直转（BA·125 二程 100% 双通道宽体下舱，限高 ~160cm，免跨场陆运）</div>';
        } else if (hg.hub === 'MAD') {
          if (iagHasWb && iagHasNb) {
            transferWarn = '<div class="transfer-tag is-truck">LHR → MAD 跨枢纽宽体桥二转（IB·075 二程宽窄混飞，打 PMC/PAG 大板必锁宽体航班号并核货站 MCT）</div>';
          } else if (iagHasNb) {
            transferWarn = '<div class="transfer-tag is-truck">LHR → MAD 二段衔接（IB·075 二程全系 A321XLR/32Q 单通道窄体，严禁装 PMC/PAG 宽体大板）</div>';
          } else {
            transferWarn = '<div class="transfer-tag">LHR → MAD 跨枢纽宽体桥衔接（经 IB722 A330/A350 混排桥入 MAD 接 IB·075 宽体下舱；PVG 须次日转，必核货站 MCT）</div>';
          }
        } else {
          transferWarn = iagHasNb
            ? '<div class="transfer-tag is-truck">LHR → ' + esc(hg.hub) + ' 跨海保税 RFS 二转（EI·053 二程为 A321LR/XLR 单通道窄体，仅接 AKH/散货，需留足 24h+ 英爱转关 MCT）</div>'
            : '<div class="transfer-tag is-truck">LHR → DUB 跨海保税 RFS 二转（EI·053 二程 A330 宽体下舱限高 ~160cm，需留足 24h+ 英爱转关 MCT）</div>';
        }
      } else if (hg.carrier === 'AA') {
        const aaHasNb = hg.tracks.some(function (t) { return t.spokeGauge === 'NB' || t.spokeService === 'NB'; });
        if (hg.hub === 'DFW') {
          if (hg.dest === 'MTY') {
            transferWarn = '<div class="transfer-tag is-truck">DFW → MTY 跨境保税 RFS 宽体卡班直驳（0 货运客班纯陆运走廊，常规去5/返3、双节W52/53减为去3/返2，需预留美墨陆路转关 MCT）</div>';
          } else if (aaHasNb) {
            transferWarn = '<div class="transfer-tag is-truck">DFW 母港同场转运（AA·001 二程空运为单通道窄体纯散舱，禁装宽体大板；MEX/GDL 整板须单走 DFW 单向 RFS 保税宽体卡班）</div>';
          } else if (hg.dest === 'GIG') {
            transferWarn = '<div class="transfer-tag is-truck">DFW 同场宽体中转（≥240m MCT：常态次日晚转 24h50m；12/23抵等48h50m；1/23抵遇1/24–29连停6天长达168h50m，该窗必改走 MIA！）</div>';
          } else if (hg.dest === 'EZE') {
            transferWarn = '<div class="transfer-tag">DFW 同场宽体中转（≥240m MCT：常态次日晚转 ~25h；12/23抵等48h40m；1/17与1/24周日抵遇周一/二连停达72h40m）</div>';
          } else if (hg.dest === 'SCL') {
            transferWarn = '<div class="transfer-tag">DFW 同场宽体中转（≥240m MCT：常态次日晚转 ~25h；12/23抵遇平安夜停航等49h10m）</div>';
          } else {
            transferWarn = '<div class="transfer-tag">DFW 超级母港空侧同场中转（AA·001 二程双通道宽体下舱限高 ~160cm；南美晚波常态隔夜 ~25h 转运）</div>';
          }
        } else {
          transferWarn = aaHasNb
            ? '<div class="transfer-tag is-truck">DFW → ' + esc(hg.hub) + ' 美境二段转运（AA·001 终段空运为单通道窄体纯散舱，禁装 PMC/PAG 宽体大板）</div>'
            : '<div class="transfer-tag is-truck">DFW → ' + esc(hg.hub) + ' 美境保税 RFS 宽体卡班 / 国内宽体二转（衔接 AA·001 双通道宽体下舱限高 ~160cm，规避 DFW 南美连停断档）</div>';
        }
      } else if (hg.carrier === 'K4') {
        transferWarn = '<div class="transfer-tag">MIA 枢纽同机改号 / 联运中转（NGB K4961 抵 MIA 改号 K4863→BOG 为原生鼻门 B747-400F；HKG K4243 抵 MIA 改号 K4271→VCP/SCL 为 B777F 无鼻门且属 DHL 枢纽关联层；单票须向 GSA 核实 272 联运条款与控舱方）</div>';
      } else if (hg.carrier === 'AFKLMP') {
        const akHasNb = hg.tracks.some(function (t) { return t.spokeGauge === 'NB' || t.spokeService === 'NB'; });
        const akHasF  = hg.tracks.some(function (t) { return t.spokeService === 'F' && t.spokeGauge === 'F_WIDE'; });
        if (hg.hub === 'CDG') {
          if (akHasF) {
            transferWarn = '<div class="transfer-tag">CDG (057·G1XL) 主舱/宽体中转（AF B777F 侧货门主舱；若由 HKG MP 747ERF 落 AMS 转入须走 398km 保税 RFS 重卡并留足 24–36h）</div>';
          } else if (akHasNb) {
            transferWarn = '<div class="transfer-tag is-truck">CDG (057) 同场转单通道窄体散舱（马格里布 CMN/RBA/ALG/TUN、IST 及加勒比 A320 支线 100% 窄体，严禁收 PMC/PAG 大板）</div>';
          } else {
            transferWarn = '<div class="transfer-tag">CDG (057·G1XL) 主枢纽空侧同场直转（AF 已撤清 ORY 远程线，PTP/FDF/RUN/CAY 全在 CDG 同场宽体下舱限高 ~160cm；TPE 经 AMS RFS 转入留 24–36h）</div>';
          }
        } else {
          if (akHasF) {
            transferWarn = '<div class="transfer-tag">AMS (074·SPL) 主舱枢纽同场中转（MP 在飞 3 架 B747-400ERF 带机头鼻舱门，PH-MPS BCF 自 10/26 停场零冗余，出货前必核当周机位）</div>';
          } else if (akHasNb) {
            transferWarn = '<div class="transfer-tag is-truck">AMS (074) 转单通道窄体散舱（KL 飞 IST 及经 OTP 飞 TLV 全系 B737/A321 窄体，严禁收 PMC/PAG 宽体大板）</div>';
          } else {
            transferWarn = '<div class="transfer-tag">AMS (074·SPL) 超级枢纽同场宽体直转（KL 双通道宽体下舱限高 ~160cm；转 CDG 独有站须走 398km 保税 RFS 重卡预留 24–36h）</div>';
          }
        }
      } else if (hg.carrier === '5X') {
        const upsHasNbF = hg.tracks.some(function (t) { return t.spokeGauge === 'F_NARROW'; });
        const upsHasWideF = hg.tracks.some(function (t) { return t.spokeGauge === 'F_WIDE' && (t.spokeAct || 0) > 0; });
        const upsPureRfs = hg.tracks.every(function (t) { return (t.spokeAct || 0) === 0; });
        if (hg.hub === 'CGN') {
          if (upsPureRfs) {
            transferWarn = '<div class="transfer-tag is-truck">CGN (406) 欧洲主枢纽转官方 * 保税 RFS 卡车（整板须锁滚轮卡车防拆板，英/瑞备齐 T1 单证，圣诞及周日留足 +24–48h 重卡禁行缓冲）</div>';
          } else if (upsHasNbF && !upsHasWideF) {
            transferWarn = '<div class="transfer-tag is-truck">CGN (406) 转 B757-200PF (限高 ≤208cm) 或 P8/FRF ATR72 涡桨支线（严禁收超高宽体 PMC 大板，406 普货散舱需逐票锁位）</div>';
          } else {
            transferWarn = '<div class="transfer-tag">CGN (406) 欧洲超级枢纽宽体主舱中转（含 5X 自营 B763/B748 与 Maersk DJ/MUK B767F 合作夜航；旺季自营快件优先，普货必锁 Priority/Reserved）</div>';
          }
        } else if (hg.hub === 'SDF') {
          if (upsPureRfs) {
            transferWarn = '<div class="transfer-tag is-truck">SDF (406) Worldport 经 YMX/YYC 转加拿大官方 * 保税 RFS 卡车（须核 406 跨境保税联运条款）</div>';
          } else if (upsHasNbF && !upsHasWideF) {
            transferWarn = '<div class="transfer-tag is-truck">SDF (406) Worldport 转纯窄体 B757-200PF 主舱（侧门限高 ≤208cm、仅装 88×125 PAG，禁收超高 PMC 大板）</div>';
          } else {
            transferWarn = '<div class="transfer-tag">SDF (406) Worldport 超级母港同场主舱中转（辐射全美及 MIA 拉美 B763 货机网；宽窄混飞站超高大板必锁 B763/A306 宽体班次）</div>';
          }
        } else if (hg.hub === 'CRK') {
          transferWarn = upsPureRfs
            ? '<div class="transfer-tag is-truck">CRK → SYD 空运主舱转澳洲州府官方 * 保税 RFS 卡车（须核 406 一单到底联运条款）</div>'
            : '<div class="transfer-tag">CRK (406) 亚太分拨枢纽同场宽体主舱中转（无缝衔接 5X151 直飞 SYD 6/W 及东南亚 B767-300F 货机网）</div>';
        } else if (hg.hub === 'ICN') {
          transferWarn = '<div class="transfer-tag">ICN (406) 东北亚枢纽主舱分流（承接 CGO 5X173 抵港衔接 5X99 原生鼻门 B747F 经 ANC 赴 SDF 母港）</div>';
        }
      }

      const daysBlocks = hg.tracks.map(function (tr) {
        let lbl = '';
        if (multi) {
          if (tr.spokeService === 'F') {
            lbl = fTrackCount > 1 ? (tr.spokeNose ? '747' : (tr.spokeGauge === 'F_NARROW' ? '窄F' : 'F')) : 'F';
          } else {
            lbl = tr.spokeService === 'WB' ? '宽' : '窄';
          }
        }
        let hopHtml = '';
        if (hasDayFilter) {
          const fDayTxt = (tr.matchedFeedDays && tr.matchedFeedDays.length)
            ? tr.matchedFeedDays.map(function (d) { return 'D' + d; }).join('/')
            : dayTagStr;
          if (tr.dayTbd) {
            hopHtml = '<div><span class="day-hop-pill is-tbd">头程 ' + fDayTxt + ' 出港 · 二程班期待核</span></div>';
          } else if (tr.matchedSpokeDays && tr.matchedSpokeDays.length) {
            const sDayTxt = tr.matchedSpokeDays.map(function (d) { return 'D' + d; }).join('/');
            hopHtml = '<div><span class="day-hop-pill" title="仅按头程与二程排班星期位图匹配，实际衔接 MCT 时刻须单票核实">头程 ' + fDayTxt + ' · 二程班期 ' + sDayTxt + '</span></div>';
          }
        }
        return '<div>' + renderDaysChess(tr.days, lbl) + hopHtml + '</div>';
      }).join('');

      const notes = [];
      hg.tracks.forEach(function (tr) {
        if (tr.note && notes.indexOf(tr.note) === -1) notes.push(tr.note);
      });

      const leadTr = (hasDayFilter && !isTbdRow)
        ? (hg.tracks.find(function (t) { return !t.dayTbd; }) || hg.tracks[0])
        : hg.tracks[0];
      const lockedFeedEntry = hubInquiryOrigin ? (hg.feedsMap[hubInquiryOrigin] || hg.feeds[0]) : null;
      const effAskLabel = (lockedFeedEntry && lockedFeedEntry.e2eLabel) ? lockedFeedEntry.e2eLabel : best.e2eLabel;

      const origSummary = hubInquiryOrigin
        ? hubInquiryOrigin
        : (hasMixedFeedTiers
          ? ('多口岸[main-deck:' + mdFeeds.slice(0, 3).map(function (f) { return f.port; }).join('/') + '；限高:' + subFeeds.slice(0, 2).map(function (f) { return f.port; }).join('/') + ']')
          : hg.feeds.slice(0, 3).map(function (f) { return f.port; }).join('/'));
      const leadFreqTxt = (leadTr.freqAct > 0 ? ('实飞 ' + leadTr.freqAct + '/W') : ('月表 ' + leadTr.freqPlan + '/W')) + (leadTr.spokeNoseMixed ? '(混飞总频·747F单核)' : '');
      const shortOrigPrefix = hubInquiryOrigin
        ? (hubInquiryOrigin + '→' + hg.dest + '(经' + hg.hub + ')')
        : ('经' + hg.hub + '→' + hg.dest);
      renderedPlanCatalog[planKey] = {
        key: planKey,
        shortLabel: shortOrigPrefix + ' · ' + dispCarrier + filterBadgeSuffix,
        origin: hubInquiryOrigin,
        rowOrigin: hubInquiryOrigin,
        hub: hg.hub,
        dest: hg.dest,
        carrierLabel: carrierLabel,
        wechatLine: origSummary + '→' + hg.dest + '｜' + carrierLabel + '｜经 ' + hg.hub + '｜' + (leadTr.spokeAc || []).join('/') + '（' + effAskLabel + '）｜二程' + leadFreqTxt + '｜二程班期 ' + formatDaysCompact(leadTr.days) + (filterBadgeSuffix ? ('｜所选条件' + filterBadgeSuffix) : '')
      };

      const hubBottleneckUldIds = (best.e2eLevel === 'WB_TO_F')
        ? ['B777_PAX']
        : ((best.e2eLevel === 'SPA_TBD')
          ? ['A330F', 'B767F', 'B737F']
          : ((best.e2eLevel === 'NB') ? ['A320_PAX'] : mapRouteAcListToUldIds(best.spokeService, best.spokeNose, best.spokeGauge, best.spokeAc)));
      const hubUldHref = buildRouteUldHref(hubBottleneckUldIds);

      const trClasses = [];
      if (isTbdRow) trClasses.push('is-tbd-row');
      if (isPicked) trClasses.push('is-plan-picked');

      const mobOdLabel = hubInquiryOrigin ? (hubInquiryOrigin + '→' + hg.dest) : ('经' + hg.hub + '→' + hg.dest);

      return '<tr' + (trClasses.length ? (' class="' + trClasses.join(' ') + '"') : '') + '>' +
        '<td>' +
          '<div class="carrier-cell">' +
            '<label class="plan-check-wrap" title="勾选加入排舱对比（最多 5 条）">' +
              '<input type="checkbox" class="plan-check" data-plan-key="' + esc(planKey) + '"' + (isPicked ? ' checked' : '') + ' aria-label="勾选对比经 ' + esc(hg.hub + ' 至 ' + hg.dest + ' ' + carrierLabel) + '">' +
            '</label>' +
            '<span class="carrier-dot" style="background:' + esc(cMeta.color) + '"></span>' +
            '<div>' +
              '<div class="carrier-code">' + esc(dispCarrier) + ' <span class="awb-num">' + esc(hg.awb) + '</span></div>' +
              '<div class="carrier-name">经 <code>' + esc(hg.hub) + '</code> 中转</div>' +
            '</div>' +
          '</div>' +
          '<div class="mob-sticky-cta">' +
            '<span class="mob-od-tag" title="' + esc(mobOdLabel) + '">' + esc(mobOdLabel) + '</span>' +
            '<a class="mob-tool-btn" href="' + esc(cMeta.page) + '">专馆 ↗</a>' +
          '</div>' +
        '</td>' +
        '<td><div class="feed-pool">' + feedPoolInnerHtml + '</div></td>' +
        '<td>' +
          '<div class="cell-sub" style="margin-bottom:5px">' + esc(formatDestSubMeta(hg.dest, apDest)) + metroTag + '</div>' +
          '<div class="subtrack-stack">' + spokeTracksHtml + '</div>' +
        '</td>' +
        '<td>' +
          e2eBadgesHtml +
          coFlyNote +
          transferWarn +
        '</td>' +
        '<td><div class="subtrack-stack">' + daysBlocks + '</div></td>' +
        '<td>' +
          (notes.length ? '<div class="note-text">' + esc(notes[0]) + '</div>' : '') +
          '<div class="action-links">' +
            '<a href="' + esc(cMeta.page) + '">航司专馆 ↗</a>' +
            '<a href="' + esc(hubUldHref) + '">核舱门</a>' +
            '<a href="winds.html">风向载损</a>' +
            '<button type="button" class="action-fb-btn" data-feedback-plan="' + esc(planKey) + '" title="该中转航线停航、换机型或卡转规则有变？点击生成纠错单">纠错</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }

    const slice = confirmedList.slice(0, state.hubLimit);
    let rowsHtml = '';
    if (!slice.length && tbdList.length > 0) {
      rowsHtml += '<tr><td colspan="6" class="empty-cell">当前筛选下暂无二程明确星期位图的通道，下方已折叠 ' + tbdList.length + ' 组「头程 ' + dayTagStr + ' 确认执飞 · 二程具体班期待核」通道供展开核查。</td></tr>';
    } else {
      rowsHtml += slice.map(function (hg) { return buildHubRowHtml(hg, false); }).join('');
    }

    if (tbdList.length > 0) {
      rowsHtml += '<tr class="tbd-toggle-row"><td colspan="6">' +
        '<button type="button" class="tbd-fold-btn" id="btnToggleTbdHubs" aria-expanded="' + (state.showTbdHubs ? 'true' : 'false') + '">' +
          '<span>' + (state.showTbdHubs ? '▼ 收起' : '▶ 展开查看') + '已折叠的 ' + tbdList.length + ' 组「头程 ' + dayTagStr + ' 确认出港 · 二程具体星期位图待核」中转通道</span>' +
          '<span>' + (state.showTbdHubs ? '点击折叠' : '点击展开') + '</span>' +
        '</button>' +
      '</td></tr>';
      if (state.showTbdHubs) {
        rowsHtml += tbdList.slice(0, state.hubLimit).map(function (hg) { return buildHubRowHtml(hg, true); }).join('');
      }
    }

    tbody.innerHTML = rowsHtml;

    const btnTbd = $('#btnToggleTbdHubs');
    if (btnTbd) {
      btnTbd.addEventListener('click', function () {
        state.showTbdHubs = !state.showTbdHubs;
        renderHubTable(res);
      });
    }

    const moreWrap = $('#hubMoreWrap');
    const maxListLen = Math.max(confirmedList.length, state.showTbdHubs ? tbdList.length : 0);
    const totalDispHub = confirmedList.length || maxListLen;
    if (maxListLen > state.hubLimit) {
      moreWrap.hidden = false;
      const rem = maxListLen - state.hubLimit;
      const step = Math.min(150, rem);
      $('#btnHubMore').textContent = '再展开 ' + step + ' 组（已显 ' + Math.min(state.hubLimit, totalDispHub) + ' / 共 ' + totalDispHub + ' 组）';
      const btnAll = $('#btnHubAll');
      if (btnAll) {
        btnAll.textContent = '一次性展开全部 ' + totalDispHub + ' 组';
        btnAll.hidden = false;
      }
    } else {
      moreWrap.hidden = true;
    }
  }

  function renderGatewaySummary(res) {
    const gwStats = {};
    res.directHits.forEach(function (item) {
      const l = item.leg;
      if (!gwStats[l.origin]) {
        gwStats[l.origin] = { code: l.origin, belt: l.belt, fFreq: 0, bFreq: 0, carriers: new Set(), dests: new Set() };
      }
      const st = gwStats[l.origin];
      const fq = l.freq_act > 0 ? l.freq_act : l.freq_plan;
      if (!isOriginRfsLeg(l)) {
        if (l.service === 'F') st.fFreq += fq;
        else st.bFreq += fq;
      }
      st.carriers.add(l.carrier);
      st.dests.add(l.dest);
    });
    const activeHubGroups = (state.days.size > 0 && !state.showTbdHubs)
      ? res.hubGroups.filter(function (hg) { return !hg.allDayTbd; })
      : res.hubGroups;
    activeHubGroups.forEach(function (hg) {
      hg.feeds.forEach(function (f) {
        if (!gwStats[f.port]) {
          const b = (DATA.airports[f.port] && DATA.airports[f.port].belt) || '';
          gwStats[f.port] = { code: f.port, belt: b, fFreq: 0, bFreq: 0, carriers: new Set(), dests: new Set() };
        }
        gwStats[f.port].carriers.add(hg.carrier);
        gwStats[f.port].dests.add(hg.dest);
      });
    });

    const list = Object.keys(gwStats).map(function (k) { return gwStats[k]; }).sort(function (a, b) {
      return (b.fFreq * 3 + b.bFreq + b.dests.size * 5) - (a.fFreq * 3 + a.bFreq + a.dests.size * 5);
    }).slice(0, 12);

    const grid = $('#gatewayGrid');
    if (!list.length) {
      grid.innerHTML = '<div class="empty-box">当前筛选下无匹配中国出港口岸。</div>';
      return;
    }

    grid.innerHTML = list.map(function (g) {
      const isLocked = state.originPort === g.code;
      const cArr = Array.from(g.carriers).map(function (cid) { return cid.replace(/_/g, '/'); });
      return '<button type="button" class="gw-card' + (isLocked ? ' is-locked' : '') + '" data-lock-origin="' + esc(g.code) + '">' +
        '<div class="gw-card-top">' +
          '<span class="gw-code">' + esc(g.code) + '</span>' +
          '<span class="gw-belt">' + esc(DATA.belts[g.belt] || '口岸') + '</span>' +
        '</div>' +
        '<div class="gw-metrics">' +
          '<span>通达 <b>' + g.dests.size + '</b> 站</span>' +
          '<span>Freighter <b>' + g.fFreq + '/W</b></span>' +
          '<span>belly <b>' + g.bFreq + '/W</b></span>' +
        '</div>' +
        '<div class="gw-carriers">' + esc(cArr.join(' · ')) + '</div>' +
      '</button>';
    }).join('');
  }

  // ==================== 交互缩放与平移全球矢量地图引擎 ====================
  function applyFlowSpeed() {
    const svg = $('#routeMap');
    if (!svg) return;
    if (state.flowSpeed <= 0) {
      svg.classList.add('flow-paused');
    } else {
      svg.classList.remove('flow-paused');
      const dur = (28 - (state.flowSpeed / 100) * 20).toFixed(1) + 's';
      svg.style.setProperty('--arc-flow-dur', dur);
    }
  }

  function updateZoomReadout() {
    const el = $('#zoomReadout');
    if (!el) return;
    const z = MAP_W / camera[2];
    el.textContent = z.toFixed(1) + '×';
  }

  // 当 camera 变化（缩放/平移）时，实时同步 viewBox、圆点反缩放半径与 13.8px 零碰撞标签
  function applyCameraLayout() {
    const svg = $('#routeMap');
    if (!svg) return;
    svg.setAttribute('viewBox', camera.map(function (n) { return n.toFixed(1); }).join(' '));
    updateZoomReadout();

    const svgRect = svg.getBoundingClientRect();
    const pxPerUnit = (svgRect.width > 0 ? svgRect.width : 1000) / camera[2];
    const invScale = 1 / Math.max(0.18, pxPerUnit);

    $$('#china-islands circle').forEach(function (cEl) {
      cEl.setAttribute('r', (2.3 * invScale).toFixed(2));
    });

    $$('#mapPins .map-pin').forEach(function (g) {
      const code = g.getAttribute('data-code');
      const info = activePinsCache[code];
      if (!info) return;
      const c = g.querySelector('circle');
      if (!c) return;
      const baseR = info.isHub ? 5.2 : (info.isGw ? 4.2 : 3.5);
      c.setAttribute('r', (baseR * invScale).toFixed(2));
      c.setAttribute('stroke-width', (1.4 * invScale).toFixed(2));
    });

    layoutMapLabels(activePinsCache, camera);
  }

  function animateCameraTo(targetCam, animate) {
    cancelAnimationFrame(camAnimId);
    const next = clampCamera(targetCam);
    if (!animate) {
      camera = next;
      applyCameraLayout();
      return;
    }
    const from = camera.slice();
    const t0 = performance.now();
    const dur = 200;
    function step(now) {
      const p = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - p, 3);
      camera = [
        from[0] + (next[0] - from[0]) * ease,
        from[1] + (next[1] - from[1]) * ease,
        from[2] + (next[2] - from[2]) * ease,
        from[3] + (next[3] - from[3]) * ease
      ];
      applyCameraLayout();
      if (p < 1) {
        camAnimId = requestAnimationFrame(step);
      }
    }
    camAnimId = requestAnimationFrame(step);
  }

  // 以指定比例 factor 缩放（factor < 1 放大，factor > 1 缩小），锚点 ratioX/ratioY 默认为中心 0.5
  function zoomAt(factor, ratioX, ratioY, animate) {
    const rx = ratioX == null ? 0.5 : ratioX;
    const ry = ratioY == null ? 0.5 : ratioY;
    const curW = camera[2], curH = camera[3];
    const nextW = Math.max(MIN_CAM_W, Math.min(MAP_W, curW * factor));
    const nextH = nextW / ASPECT;
    const anchorX = camera[0] + rx * curW;
    const anchorY = camera[1] + ry * curH;
    const nextCam = clampCamera([
      anchorX - rx * nextW,
      anchorY - ry * nextH,
      nextW,
      nextH
    ]);
    animateCameraTo(nextCam, !!animate);
  }

  function renderMap(res) {
    currentMapRes = res;
    const svg = $('#routeMap');
    const arcsG = $('#mapArcs');
    const pinsG = $('#mapPins');
    if (!svg || !arcsG || !pinsG) return;

    const ns = 'http://www.w3.org/2000/svg';
    arcsG.innerHTML = '';
    pinsG.innerHTML = '';

    const pinInfo = {};
    function markPin(code, role, hasF, weight) {
      if (!DATA.airports[code] || !DATA.airports[code].coord) return;
      if (!pinInfo[code]) {
        pinInfo[code] = { code: code, hasF: false, isHub: false, isGw: false, isDest: false, isTech: false, weight: 0 };
      }
      if (hasF) pinInfo[code].hasF = true;
      if (role === 'hub') pinInfo[code].isHub = true;
      if (role === 'gw') pinInfo[code].isGw = true;
      if (role === 'dest') pinInfo[code].isDest = true;
      if (role === 'tech') pinInfo[code].isTech = true;
      pinInfo[code].weight += (weight || 1);
    }

    const drawnPairs = {};
    res.directHits.forEach(function (item) {
      const l = item.leg;
      const key = l.origin + '->' + (l.via || []).join('-') + '->' + l.dest;
      const isF = l.service === 'F';
      const fq = l.freq_act > 0 ? l.freq_act : l.freq_plan;
      if (!drawnPairs[key] || (isF && !drawnPairs[key].isF)) {
        drawnPairs[key] = {
          chain: [l.origin].concat(l.via || [], [l.dest]),
          isF: isF,
          freq: fq,
          kind: 'direct'
        };
      } else {
        drawnPairs[key].freq += fq;
      }
      markPin(l.origin, 'gw', isF, fq);
      markPin(l.dest, 'dest', isF, fq + 5);
      (l.via || []).forEach(function (v) { markPin(v, 'tech', isF, 1); });
    });

    const hubDrawLimit = state.query.trim() || state.originPort !== 'ALL' || state.carriers.size <= 3 ? 160 : 85;
    const mapHubHits = (state.days.size > 0 && !state.showTbdHubs)
      ? res.hubHits.filter(function (c) { return !c.dayTbd; })
      : res.hubHits;
    mapHubHits.slice(0, hubDrawLimit).forEach(function (c) {
      const isE2EF = c.e2eLevel === 'MAIN_DECK';
      const fq = c.freqAct > 0 ? c.freqAct : c.freqPlan;
      c.feeds.slice(0, state.query.trim() ? 3 : 1).forEach(function (f) {
        const k1 = f.port + '=>HUB=>' + c.hub;
        if (!drawnPairs[k1] || (f.fFreq > 0 && !drawnPairs[k1].isF)) {
          drawnPairs[k1] = {
            chain: [f.port, c.hub],
            isF: f.fFreq > 0,
            freq: f.fFreq + f.pFreq,
            kind: 'hub_in'
          };
        }
        markPin(f.port, 'gw', f.fFreq > 0, f.fFreq + f.pFreq);
      });

      const k2 = c.hub + '=>SPOKE=>' + c.dest;
      if (!drawnPairs[k2] || (isE2EF && !drawnPairs[k2].isF)) {
        drawnPairs[k2] = {
          chain: [c.hub].concat(c.via || [], [c.dest]),
          isF: isE2EF,
          freq: fq,
          kind: 'hub_out',
          isE2EF: isE2EF
        };
      }
      const anyFeedF = c.feeds.some(function (f) { return f.fFreq > 0; });
      markPin(c.hub, 'hub', anyFeedF, fq + 25);
      markPin(c.dest, 'dest', isE2EF, fq + 4);
    });

    const arcKeys = Object.keys(drawnPairs).sort(function (a, b) {
      return (drawnPairs[a].isF ? 1 : 0) - (drawnPairs[b].isF ? 1 : 0);
    });

    arcKeys.forEach(function (k) {
      const item = drawnPairs[k];
      const dStr = chainPath(item.chain);
      if (!dStr) return;
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', dStr);
      let cls = 'map-arc ';
      if (item.isF) cls += 'is-freighter';
      else if (item.kind === 'hub_out' || item.kind === 'hub_in') cls += 'is-hub-belly';
      else cls += 'is-belly';
      if (state.query.trim()) cls += ' is-focused';
      p.setAttribute('class', cls);
      arcsG.appendChild(p);
    });

    activePinsCache = pinInfo;

    Object.keys(pinInfo).forEach(function (code) {
      const info = pinInfo[code];
      const xy = portXY(code);
      const isPureTech = info.isTech && !info.isDest && !info.isHub && !info.isGw;
      const g = document.createElementNS(ns, 'g');
      g.setAttribute('class', 'map-pin' + (info.hasF ? ' is-f' : ' is-b') + (info.isHub ? ' is-hub' : '') + (isPureTech ? ' is-tech' : ''));
      g.setAttribute('transform', 'translate(' + xy[0].toFixed(1) + ' ' + xy[1].toFixed(1) + ')');
      g.setAttribute('data-code', code);

      const c = document.createElementNS(ns, 'circle');
      g.appendChild(c);
      pinsG.appendChild(g);
    });

    applyCameraLayout();
    applyFlowSpeed();
  }

  function segIntersect(a1, a2, b1, b2) {
    function ccw(p1, p2, p3) {
      return (p3[1] - p1[1]) * (p2[0] - p1[0]) > (p2[1] - p1[1]) * (p3[0] - p1[0]);
    }
    return (ccw(a1, b1, b2) !== ccw(a2, b1, b2)) && (ccw(a1, a2, b1) !== ccw(a1, a2, b2));
  }

  function layoutMapLabels(pinInfo, vb) {
    const svg = $('#routeMap');
    const labelsG = $('#mapLabels');
    if (!svg || !labelsG) return;
    labelsG.innerHTML = '';

    const rect = svg.getBoundingClientRect();
    const wPx = rect.width > 50 ? rect.width : 960;
    const hPx = rect.height > 50 ? rect.height : (wPx * vb[3] / vb[2]);
    const scale = wPx / vb[2];
    const zoomFactor = MAP_W / vb[2];
    const isMobile = wPx < 640;

    // 实绘字号恒等于 13.8px
    const svgFontSize = 13.8 / scale;
    const strokeW = 1.2 / scale;

    const coreAnchors = ['HKG', 'PVG', 'CAN', 'SZX', 'PEK', 'TFU', 'CTU', 'CKG', 'KMG', 'CGO', 'EHU', 'WUX', 'HFE', 'NNG', 'NTG', 'JNH', 'WNZ', 'XMN', 'FOC', 'URC', 'LHW', 'SJW', 'TAS', 'LUX', 'MXP', 'IST', 'DWC', 'DXB', 'DOH', 'AUH', 'KWI', 'RUH', 'JED', 'DMM', 'SHJ', 'MCT', 'CAI', 'SPX', 'ADD', 'KUL', 'PEN', 'KCH', 'BKI', 'SIN', 'CRK', 'ICN', 'NRT', 'HND', 'KIX', 'NGO', 'TPE', 'KTI', 'CGN', 'LEJ', 'EMA', 'OST', 'HHN', 'CWL', 'FRA', 'MUC', 'VIE', 'BEG', 'BSL', 'OTP', 'ALA', 'KGF', 'ASB', 'GYD', 'CDG', 'AMS', 'BRU', 'LGG', 'ZAZ', 'LIS', 'LHR', 'LGW', 'STN', 'MAD', 'BCN', 'DUB', 'SNN', 'NBO', 'LOS', 'LFW', 'FIH', 'JNB', 'ORD', 'RFD', 'DFW', 'LAX', 'ONT', 'PDX', 'JFK', 'PHL', 'CLT', 'MIA', 'CVG', 'SDF', 'YYZ', 'NLU', 'GDL', 'MTY', 'CUN', 'NMI', 'VCP', 'GRU', 'BOG', 'BAQ', 'UIO', 'LIM', 'VVI', 'MAO', 'AGT', 'ASU', 'COR', 'MVD', 'PTY', 'SAL', 'SDQ', 'SJO', 'GUA', 'MYC', 'SCL', 'EZE', 'SYD', 'MEL', 'BNE', 'PER', 'AKL', 'WLG', 'ZQN', 'NAN', 'NOU', 'TBU', 'WSI'];
    const candidates = Object.keys(pinInfo).map(function (code) {
      const xy = portXY(code);
      const sx = (xy[0] - vb[0]) * scale;
      const sy = (xy[1] - vb[1]) * scale;
      const coreIdx = coreAnchors.indexOf(code);
      let score = pinInfo[code].weight;
      if (state.query.trim().toUpperCase() === code) score += 10000;
      if (state.originPort === code) score += 9000;
      if (pinInfo[code].isHub) score += 800;
      if (coreIdx !== -1) score += (300 - coreIdx * 8);
      return { code: code, ux: xy[0], uy: xy[1], sx: sx, sy: sy, score: score, hasF: pinInfo[code].hasF };
    }).filter(function (m) {
      const ap = DATA.airports[m.code];
      if (ap && ap.coord && zoomFactor < 2.2) {
        const lat = ap.coord[0], lon = ap.coord[1];
        if (lon > 107 && lon < 121.5 && lat > 3 && lat < 19.2 && state.query.trim().toUpperCase() !== m.code) {
          return false;
        }
      }
      return m.sx >= 14 && m.sx <= wPx - 14 && m.sy >= 14 && m.sy <= hPx - 14;
    }).sort(function (a, b) {
      return b.score - a.score;
    });

    // 随放大倍率提升标签容量，放大局部时自动浮现更多密集航点三字码
    const baseCap = isMobile ? 11 : (state.query.trim() ? 24 : 20);
    const maxLabels = Math.min(60, Math.round(baseCap + (zoomFactor - 1) * (isMobile ? 4 : 8)));
    const offsets = isMobile
      ? [[8, -6], [-36, -6], [8, 13], [-36, 13], [-14, -13], [-14, 17]]
      : [[9, -6], [-39, -6], [9, 14], [-39, 14], [-15, -14], [-15, 19], [16, -15], [-46, -15]];

    const occupied = [];
    const drawnLines = [];
    const allPinScreen = candidates.map(function (m) { return [m.sx, m.sy, m.code]; });
    const ns = 'http://www.w3.org/2000/svg';
    let placed = 0;

    for (let i = 0; i < candidates.length && placed < maxLabels; i++) {
      const m = candidates[i];
      const boxW = 33, boxH = 16;
      let chosen = null;

      for (let j = 0; j < offsets.length; j++) {
        const dx = offsets[j][0], dy = offsets[j][1];
        const bx1 = m.sx + dx - 2;
        const by1 = m.sy + dy - 13;
        const bx2 = bx1 + boxW;
        const by2 = by1 + boxH;

        if (bx1 < 4 || by1 < 4 || bx2 > wPx - 4 || by2 > hPx - 4) continue;

        const hitBox = occupied.some(function (b) {
          return bx1 < b[2] && b[0] < bx2 && by1 < b[3] && b[1] < by2;
        });
        if (hitBox) continue;

        const hitPin = allPinScreen.some(function (p) {
          return p[2] !== m.code && p[0] + 4 > bx1 && p[0] - 4 < bx2 && p[1] + 4 > by1 && p[1] - 4 < by2;
        });
        if (hitPin) continue;

        const anchorX = dx >= 0 ? bx1 + 1 : bx2 - 1;
        const anchorY = (by1 + by2) * 0.5;
        const segA = [m.sx, m.sy], segB = [anchorX, anchorY];
        const crosses = drawnLines.some(function (ln) {
          return segIntersect(segA, segB, ln[0], ln[1]);
        });
        if (crosses) continue;

        chosen = { dx: dx, dy: dy, bx: [bx1, by1, bx2, by2], line: [segA, segB] };
        break;
      }

      if (!chosen) continue;
      occupied.push(chosen.bx);
      drawnLines.push(chosen.line);
      placed++;

      const ln = document.createElementNS(ns, 'line');
      ln.setAttribute('x1', m.ux.toFixed(1));
      ln.setAttribute('y1', m.uy.toFixed(1));
      ln.setAttribute('x2', (vb[0] + chosen.line[1][0] / scale).toFixed(1));
      ln.setAttribute('y2', (vb[1] + chosen.line[1][1] / scale).toFixed(1));
      ln.setAttribute('stroke-width', strokeW.toFixed(2));
      ln.setAttribute('class', 'map-leader');
      labelsG.appendChild(ln);

      const tx = document.createElementNS(ns, 'text');
      tx.setAttribute('x', (m.ux + chosen.dx / scale).toFixed(1));
      tx.setAttribute('y', (m.uy + chosen.dy / scale).toFixed(1));
      tx.setAttribute('font-size', svgFontSize.toFixed(2));
      tx.setAttribute('class', 'map-label' + (m.hasF ? ' is-f' : ''));
      tx.textContent = m.code;
      labelsG.appendChild(tx);
    }
  }

  function bindMapZoomAndPan() {
    const svg = $('#routeMap');
    if (!svg) return;

    // 1. 按钮缩放与复位
    const btnIn = $('#btnZoomIn');
    const btnOut = $('#btnZoomOut');
    const btnHome = $('#btnZoomHome');
    if (btnIn) btnIn.addEventListener('click', function () { zoomAt(1 / 1.45, 0.5, 0.5, true); });
    if (btnOut) btnOut.addEventListener('click', function () { zoomAt(1.45, 0.5, 0.5, true); });
    if (btnHome) btnHome.addEventListener('click', function () {
      const target = (REGION_VIEWS[state.mapView] || REGION_VIEWS.GLOBAL).slice();
      animateCameraTo(target, true);
    });

    // 2. 鼠标滚轮 / 触控板双指以光标为锚点无级缩放
    let wheelRaf = 0;
    svg.addEventListener('wheel', function (e) {
      e.preventDefault();
      cancelAnimationFrame(camAnimId);
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const delta = Math.max(-180, Math.min(180, e.deltaY));
      const factor = Math.exp(delta * 0.0018);

      const curW = camera[2], curH = camera[3];
      const nextW = Math.max(MIN_CAM_W, Math.min(MAP_W, curW * factor));
      const nextH = nextW / ASPECT;
      const anchorX = camera[0] + rx * curW;
      const anchorY = camera[1] + ry * curH;
      camera = clampCamera([anchorX - rx * nextW, anchorY - ry * nextH, nextW, nextH]);

      if (!wheelRaf) {
        wheelRaf = requestAnimationFrame(function () {
          wheelRaf = 0;
          applyCameraLayout();
        });
      }
    }, { passive: false });

    // 3. 双击局部放大
    svg.addEventListener('dblclick', function (e) {
      if (e.target.closest('.map-pin')) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      zoomAt(1 / 1.75, rx, ry, true);
    });

    // 4. 按住拖拽平移 + 移动端 1.0x 单指纵向滚屏释放 + 双指 Pointer 捏合缩放
    let dragState = null;
    const touchPointers = new Map();
    let pinchState = null;

    function syncMapTouchAction() {
      const zRatio = MAP_W / camera[2];
      svg.style.touchAction = (touchPointers.size >= 2 || zRatio > 1.03) ? 'none' : 'pan-y';
    }
    syncMapTouchAction();

    svg.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      cancelAnimationFrame(camAnimId);

      if (e.pointerType === 'touch') {
        touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touchPointers.size === 2) {
          dragState = null;
          svg.classList.remove('is-dragging');
          const pts = Array.from(touchPointers.values());
          pinchState = {
            dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
            midX: (pts[0].x + pts[1].x) * 0.5,
            midY: (pts[0].y + pts[1].y) * 0.5,
            startCam: camera.slice()
          };
          svg.style.touchAction = 'none';
          return;
        }
        const zRatio = MAP_W / camera[2];
        if (zRatio <= 1.03) {
          // 默认 1.0x 态仅记录圆点轻触，不锁指针以释放单指上下滚屏
          dragState = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            startCam: camera.slice(),
            moved: false,
            pinOnly: true,
            pinEl: e.target.closest('.map-pin')
          };
          svg.style.touchAction = 'pan-y';
          return;
        }
      }

      dragState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startCam: camera.slice(),
        moved: false,
        pinOnly: false,
        pinEl: e.target.closest('.map-pin')
      };
      try { svg.setPointerCapture(e.pointerId); } catch (_) {}
      svg.classList.add('is-dragging');
    });

    svg.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch' && touchPointers.has(e.pointerId)) {
        touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touchPointers.size === 2 && pinchState) {
          const pts = Array.from(touchPointers.values());
          const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
          const rect = svg.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const factor = pinchState.dist / curDist;
          const nextW = Math.max(MIN_CAM_W, Math.min(MAP_W, pinchState.startCam[2] * factor));
          const nextH = nextW / ASPECT;
          const rx = Math.max(0, Math.min(1, (pinchState.midX - rect.left) / rect.width));
          const ry = Math.max(0, Math.min(1, (pinchState.midY - rect.top) / rect.height));
          const anchorX = pinchState.startCam[0] + rx * pinchState.startCam[2];
          const anchorY = pinchState.startCam[1] + ry * pinchState.startCam[3];
          camera = clampCamera([anchorX - rx * nextW, anchorY - ry * nextH, nextW, nextH]);
          applyCameraLayout();
          syncMapTouchAction();
          return;
        }
      }

      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const dxPx = e.clientX - dragState.startX;
      const dyPx = e.clientY - dragState.startY;
      if (Math.hypot(dxPx, dyPx) > 5) {
        dragState.moved = true;
      }
      if (!dragState.moved || dragState.pinOnly) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ux = dxPx * (dragState.startCam[2] / rect.width);
      const uy = dyPx * (dragState.startCam[3] / rect.height);
      camera = clampCamera([
        dragState.startCam[0] - ux,
        dragState.startCam[1] - uy,
        dragState.startCam[2],
        dragState.startCam[3]
      ]);
      applyCameraLayout();
    });

    function endDrag(e) {
      if (e.pointerType === 'touch') {
        touchPointers.delete(e.pointerId);
        if (touchPointers.size < 2) pinchState = null;
        syncMapTouchAction();
      }
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const wasClickOnPin = !dragState.moved && dragState.pinEl;
      const pinCode = wasClickOnPin ? dragState.pinEl.getAttribute('data-code') : '';
      svg.classList.remove('is-dragging');
      if (!dragState.pinOnly) {
        try { svg.releasePointerCapture(e.pointerId); } catch (_) {}
      }
      dragState = null;
      syncMapTouchAction();

      if (pinCode) {
        if (DATA.airports[pinCode] && DATA.airports[pinCode].belt && DATA.airports[pinCode].belt !== 'TW') {
          state.originPort = (state.originPort === pinCode ? 'ALL' : pinCode);
          stripConflictingQueryOriginOnManualFilter(state.originPort);
          syncControlsFromState();
          updateAll();
        } else {
          applyDestPickPreservingOrigin(pinCode);
          syncControlsFromState();
          updateAll();
        }
      }
    }

    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);
  }

  function populateOriginDropdown() {
    const sel = $('#originPortSelect');
    if (!sel) return;
    const ports = {};
    DATA.direct_legs.forEach(function (l) {
      const b = (DATA.airports[l.origin] && DATA.airports[l.origin].belt) || '';
      if (!b) return;
      if (state.belt !== 'ALL_CN' && state.belt !== 'ALL_GC' && b !== state.belt) return;
      if (state.belt === 'ALL_CN' && b === 'TW') return;
      ports[l.origin] = (ports[l.origin] || 0) + (l.freq_act > 0 ? l.freq_act : l.freq_plan);
    });
    const sorted = Object.keys(ports).sort(function (a, b) { return ports[b] - ports[a]; });
    let opts = '<option value="ALL">该范围全部口岸（' + sorted.length + ' 站）</option>';
    sorted.forEach(function (code) {
      opts += '<option value="' + esc(code) + '"' + (state.originPort === code ? ' selected' : '') + '>' + esc(code) + '</option>';
    });
    sel.innerHTML = opts;
    if (state.originPort !== 'ALL' && sorted.indexOf(state.originPort) === -1) {
      state.originPort = 'ALL';
      sel.value = 'ALL';
    }
  }

  function showManualCopyModal(txt, titleText) {
    const layer = $('#manualCopyLayer');
    const ta = $('#manualCopyTextarea');
    const ttl = $('#manualCopyTitle');
    if (!layer || !ta) return;
    if (ttl) ttl.textContent = titleText || '当前环境剪贴板写入受限，请长按或 Ctrl/Cmd+C 手动复制';
    ta.value = txt;
    layer.hidden = false;
    setTimeout(function () {
      try {
        ta.focus();
        ta.select();
      } catch (_) {}
    }, 20);
  }

  // #26 严格校验 navigator.clipboard 与 execCommand('copy') 真实返回值，失败时绝不假提示“已复制”
  function copyPlainText(txt, onDone, onFail) {
    window.__LAST_COPIED_COMPARE_TEXT = txt;
    const handleFail = function () {
      if (onFail) onFail();
      showManualCopyModal(txt, '当前环境剪贴板写入受限 · 请全选或长按手动复制');
    };
    const fallbackCopy = function () {
      let ok = false;
      let ta = null;
      try {
        ta = document.createElement('textarea');
        ta.value = txt;
        ta.setAttribute('readonly', 'readonly');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ok = document.execCommand('copy') === true;
      } catch (_) {
        ok = false;
      }
      if (ta && ta.parentNode) {
        ta.parentNode.removeChild(ta);
      }
      if (ok) {
        if (onDone) onDone();
      } else {
        handleFail();
      }
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        navigator.clipboard.writeText(txt).then(function () {
          if (onDone) onDone();
        }).catch(fallbackCopy);
      } catch (_) {
        fallbackCopy();
      }
    } else {
      fallbackCopy();
    }
  }

  function renderCompareDock() {
    const dock = $('#compareDock');
    if (!dock) return;
    const items = Array.from(state.selectedPlans.values());
    if (!items.length) {
      dock.hidden = true;
      return;
    }
    dock.hidden = false;
    $('#compareCountBadge').textContent = '已选 ' + items.length + '/5 条排舱方案';
    $('#comparePills').innerHTML = items.map(function (it) {
      return '<span class="cmp-pill"><span>' + esc(it.shortLabel) + '</span>' +
        '<button type="button" data-remove-plan="' + esc(it.key) + '" aria-label="移除 ' + esc(it.shortLabel) + '">×</button></span>';
    }).join('');
  }

  function syncControlsFromState() {
    $('#searchInput').value = state.query;
    $$('[data-belt]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-belt') === state.belt);
    });
    populateOriginDropdown();
    $('#originPortSelect').value = state.originPort;
    $$('[data-fit]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-fit') === state.cargoFit);
    });
    const chkVer = $('#chkVerifiedOnly');
    const lblVer = $('#lblVerifiedOnly');
    if (chkVer) chkVer.checked = !!state.verifiedOnly;
    if (lblVer) lblVer.classList.toggle('is-active', !!state.verifiedOnly);

    const isAllCarriers = state.carriers.size === ALL_CARRIERS.length;
    const btnAllC = $('#btnAllCarriers');
    if (btnAllC) btnAllC.classList.toggle('is-active', isAllCarriers);
    $$('[data-carrier]').forEach(function (btn) {
      const cid = btn.getAttribute('data-carrier');
      btn.classList.toggle('is-active', !isAllCarriers && state.carriers.has(cid));
    });

    $$('[data-day]').forEach(function (btn) {
      const d = Number(btn.getAttribute('data-day'));
      if (d === 0) {
        btn.classList.toggle('is-active', state.days.size === 0);
      } else {
        btn.classList.toggle('is-active', state.days.has(d));
      }
    });
    $$('[data-view]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-view') === state.mapView);
    });
    $$('[data-quick-dest]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-quick-dest') === state.query.trim().toUpperCase());
    });
    const drawer = $('#advFiltersDrawer');
    const advBtn = $('#btnToggleAdvFilters');
    if (drawer) drawer.classList.toggle('is-open', !!state.advDrawerOpen);
    if (advBtn) advBtn.setAttribute('aria-expanded', state.advDrawerOpen ? 'true' : 'false');
  }

  function resetAll() {
    state.query = '';
    state.includeMetro = true;
    state.belt = 'ALL_CN';
    state.originPort = 'ALL';
    state.cargoFit = 'ALL';
    state.cargoHeightCm = 0;
    state.fitAcSet.clear();
    state.fitAcNone = false;
    state.verifiedOnly = false;
    state.carriers = new Set(ALL_CARRIERS);
    state.days = new Set();
    state.mapView = 'GLOBAL';
    state.directLimit = 100;
    state.hubLimit = 100;
    state.showTbdHubs = false;
    state.expandedFeedRows.clear();
    camera = REGION_VIEWS.GLOBAL.slice();
    const svg = $('#routeMap');
    if (svg) svg.style.touchAction = 'pan-y';
    syncControlsFromState();
    updateAll();
  }

  let pendingAnchorId = '';

  function syncUrlHashFromState() {
    const p = new URLSearchParams();
    if (state.query.trim()) p.set('q', state.query.trim());
    if (state.belt && state.belt !== 'ALL_CN') p.set('belt', state.belt);
    if (state.originPort && state.originPort !== 'ALL') p.set('origin', state.originPort);
    if (state.cargoFit && state.cargoFit !== 'ALL') p.set('cargo', state.cargoFit);
    if (state.cargoHeightCm > 0) p.set('cargo_h', String(state.cargoHeightCm));
    if (state.fitAcNone) p.set('fit_ac', 'NONE');
    else if (state.fitAcSet && state.fitAcSet.size > 0) p.set('fit_ac', Array.from(state.fitAcSet).join(','));
    if (state.verifiedOnly) p.set('verified', '1');
    if (!state.includeMetro) p.set('metro', '0');
    if (state.carriers.size > 0 && state.carriers.size < ALL_CARRIERS.length) {
      p.set('carriers', Array.from(state.carriers).join(','));
    }
    if (state.days.size > 0) {
      p.set('days', Array.from(state.days).sort().join(','));
    }
    if (state.mapView && state.mapView !== 'GLOBAL') p.set('view', state.mapView);
    const qs = p.toString();
    if (!qs && pendingAnchorId) {
      return;
    }
    if (qs) pendingAnchorId = '';
    const nextHash = qs ? ('#' + qs) : '';
    if (window.location.hash !== nextHash) {
      try {
        history.replaceState(null, '', window.location.pathname + window.location.search + nextHash);
      } catch (_) {}
    }
  }

  function updateAll() {
    syncUrlHashFromState();
    const res = computeFilteredResults();
    renderKPIs(res);
    renderMetroBanner(res);
    renderMap(res);
    renderDirectTable(res);
    renderHubTable(res);
    renderGatewaySummary(res);
    renderCompareDock();
  }

  function renderCarrierGallery() {
    const wrap = $('#carrierGallery');
    if (!wrap) return;
    const stats = {};
    ALL_CARRIERS.forEach(function (cid) {
      stats[cid] = { exportDests: new Set(), fLegs: 0, totalLegs: 0 };
    });
    DATA.direct_legs.forEach(function (l) {
      if (!stats[l.carrier]) return;
      if (l.dest === 'ANC') return;
      const m = DATA.carriers[l.carrier] || {};
      if (m.model !== 'DIRECT' && Array.isArray(m.hubs) && m.hubs.indexOf(l.dest) !== -1) {
        // 头程喂往外航母港本身不重复计入外航终到外站数
      } else {
        stats[l.carrier].exportDests.add(l.dest);
      }
      stats[l.carrier].totalLegs++;
      if (l.service === 'F') stats[l.carrier].fLegs++;
    });
    DATA.hub_spokes.forEach(function (s) {
      if (!stats[s.carrier]) return;
      if (s.dest === 'ANC') return;
      const m = DATA.carriers[s.carrier] || {};
      if (Array.isArray(m.hubs) && m.hubs.indexOf(s.dest) !== -1) return;
      stats[s.carrier].exportDests.add(s.dest);
      stats[s.carrier].totalLegs++;
      if (s.service === 'F') stats[s.carrier].fLegs++;
    });

    wrap.innerHTML = ALL_CARRIERS.map(function (cid) {
      const m = DATA.carriers[cid];
      const st = stats[cid];
      const modelLabel = m.model === 'DIRECT'
        ? '中国直飞 / 串飞网络'
        : (m.model === 'HYBRID'
          ? '第五航权直达 + 枢纽第六航权'
          : (m.model === 'SPA_GATEWAY' ? '全球门户 SPA 联运（中国自营 0/W）' : '第六航权超级枢纽中转'));
      const exportCnt = st.exportDests.size;
      const globalCnt = Number(m.global_outstations) || exportCnt;
      let stationText = '';
      if (m.model === 'DIRECT') {
        stationText = '中国出港通达 <b>' + exportCnt + '</b> 站 · ' + esc(m.snapshot);
      } else if (globalCnt === exportCnt) {
        stationText = '全网外站 <b>' + globalCnt + '</b> 站 · ' + esc(m.snapshot);
      } else {
        stationText = '全网外站 <b>' + globalCnt + '</b> 站（中国出港可接 <b>' + exportCnt + '</b> 站） · ' + esc(m.snapshot);
      }
      return '<a class="carrier-card" href="' + esc(m.page) + '">' +
        '<div class="carrier-card-head">' +
          '<div class="carrier-card-title">' +
            '<span class="carrier-dot" style="background:' + esc(m.color) + '"></span>' +
            '<strong>' + esc(cid.replace('_', ' / ')) + ' · ' + esc(m.name) + '</strong>' +
          '</div>' +
          '<span class="carrier-awb-badge">AWB ' + esc(m.awb) + '</span>' +
        '</div>' +
        '<div class="carrier-card-meta">' +
          '<span>' + esc(modelLabel) + '</span>' +
          '<span>主基地：<code>' + esc(m.hubs.join(' / ')) + '</code></span>' +
        '</div>' +
        '<p class="carrier-card-desc">' + esc(m.scope_note) + '</p>' +
        (cid === 'CZ' && window.CZ_MONTHLY_PLAN
          ? '<div class="carrier-cal-strip"><span class="cz-cal-dot"></span><span>已接入货机月历动态表（SZX 1月 · CAN 12月｜' + esc(window.CZ_MONTHLY_PLAN.latestBadge || window.CZ_MONTHLY_PLAN.updatedAt) + '）</span></div>'
          : '') +
        '<div class="carrier-card-foot">' +
          '<span>' + stationText + '</span>' +
          '<span class="carrier-enter">进入深度画报 →</span>' +
        '</div>' +
      '</a>';
    }).join('');
  }

  function bindEvents() {
    const input = $('#searchInput');
    input.addEventListener('input', function () {
      state.query = input.value;
      state.directLimit = 100;
      state.hubLimit = 100;
      if (reconcileExplicitOriginWithFilters(state.query)) {
        $$('[data-belt]').forEach(function (btn) {
          btn.classList.toggle('is-active', btn.getAttribute('data-belt') === state.belt);
        });
        populateOriginDropdown();
        $('#originPortSelect').value = state.originPort;
      }
      $$('[data-quick-dest]').forEach(function (btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-quick-dest') === state.query.trim().toUpperCase());
      });
      updateAll();
    });

    $('#btnClearSearch').addEventListener('click', function () {
      state.query = '';
      syncControlsFromState();
      updateAll();
    });

    $$('[data-quick-dest]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const val = btn.getAttribute('data-quick-dest');
        applyDestPickPreservingOrigin(val);
        state.includeMetro = true;
        syncControlsFromState();
        updateAll();
      });
    });

    $$('[data-belt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.belt = btn.getAttribute('data-belt');
        state.originPort = 'ALL';
        stripConflictingQueryOriginOnManualFilter('ALL');
        syncControlsFromState();
        updateAll();
      });
    });

    $('#originPortSelect').addEventListener('change', function (e) {
      state.originPort = e.target.value;
      stripConflictingQueryOriginOnManualFilter(state.originPort);
      syncControlsFromState();
      updateAll();
    });

    $$('[data-fit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nextFit = btn.getAttribute('data-fit');
        if (nextFit !== state.cargoFit) {
          state.cargoHeightCm = 0;
          state.fitAcSet.clear();
        }
        state.cargoFit = nextFit;
        syncControlsFromState();
        updateAll();
      });
    });

    const chkVer = $('#chkVerifiedOnly');
    if (chkVer) {
      chkVer.addEventListener('change', function () {
        state.verifiedOnly = !!chkVer.checked;
        syncControlsFromState();
        updateAll();
      });
    }

    const btnAdv = $('#btnToggleAdvFilters');
    if (btnAdv) {
      btnAdv.addEventListener('click', function () {
        state.advDrawerOpen = !state.advDrawerOpen;
        syncControlsFromState();
        if (currentMapRes) renderKPIs(currentMapRes);
      });
    }

    const btnJump = $('#btnJumpToResults');
    if (btnJump) {
      btnJump.addEventListener('click', function () {
        const target = $('#directHeading');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    $$('[data-carrier]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const cid = btn.getAttribute('data-carrier');
        if (state.carriers.size === ALL_CARRIERS.length) {
          state.carriers = new Set([cid]);
        } else if (state.carriers.has(cid)) {
          state.carriers.delete(cid);
          if (state.carriers.size === 0) state.carriers = new Set(ALL_CARRIERS);
        } else {
          state.carriers.add(cid);
        }
        syncControlsFromState();
        updateAll();
      });
    });

    $('#btnAllCarriers').addEventListener('click', function () {
      state.carriers = new Set(ALL_CARRIERS);
      syncControlsFromState();
      updateAll();
    });

    $$('[data-day]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const d = Number(btn.getAttribute('data-day'));
        if (d === 0) {
          state.days.clear();
        } else {
          if (state.days.has(d)) state.days.delete(d);
          else state.days.add(d);
          if (state.days.size === 7) state.days.clear();
        }
        state.showTbdHubs = false;
        syncControlsFromState();
        updateAll();
      });
    });

    $$('[data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.mapView = btn.getAttribute('data-view');
        syncControlsFromState();
        syncUrlHashFromState();
        const nextCam = (REGION_VIEWS[state.mapView] || REGION_VIEWS.GLOBAL).slice();
        animateCameraTo(nextCam, true);
      });
    });

    const btnShare = $('#btnCopyShareLink');
    if (btnShare) {
      btnShare.addEventListener('click', function () {
        syncUrlHashFromState();
        const shareUrl = window.location.href;
        copyPlainText(shareUrl, function () {
          btnShare.textContent = '已复制筛选链接';
          setTimeout(function () { btnShare.textContent = '复制筛选链接'; }, 1800);
        }, function () {
          btnShare.textContent = '自动复制受限·请手动复制';
          setTimeout(function () { btnShare.textContent = '复制筛选链接'; }, 2400);
        });
      });
    }

    const btnClearCmp = $('#btnClearCompare');
    if (btnClearCmp) {
      btnClearCmp.addEventListener('click', function () {
        state.selectedPlans.clear();
        if (currentMapRes) {
          renderDirectTable(currentMapRes);
          renderHubTable(currentMapRes);
        }
        renderCompareDock();
      });
    }

    const btnCopyCmp = $('#btnCopyWechatCompare');
    if (btnCopyCmp) {
      btnCopyCmp.addEventListener('click', function () {
        const items = Array.from(state.selectedPlans.values());
        if (!items.length) return;
        const lines = ['【国际空运排舱对比方案】'];
        items.forEach(function (it, idx) {
          lines.push((idx + 1) + '. ' + it.wechatLine);
        });
        lines.push('（时刻与舱位以航司当日动态确认为准）');
        copyPlainText(lines.join('\n'), function () {
          btnCopyCmp.textContent = '已复制 ' + items.length + ' 条微信对比文本';
          setTimeout(function () {
            btnCopyCmp.textContent = '一键复制微信排舱对比文本';
          }, 2200);
        }, function () {
          btnCopyCmp.textContent = '自动复制受限·请手动复制';
          setTimeout(function () {
            btnCopyCmp.textContent = '一键复制微信排舱对比文本';
          }, 2400);
        });
      });
    }

    document.body.addEventListener('change', function (e) {
      const chk = e.target.closest('.plan-check');
      if (!chk) return;
      const pKey = chk.getAttribute('data-plan-key');
      if (!pKey) return;
      if (chk.checked) {
        if (!state.selectedPlans.has(pKey) && state.selectedPlans.size >= 5) {
          chk.checked = false;
          const badge = $('#compareCountBadge');
          if (badge) {
            badge.textContent = '最多同时对比 5 条方案';
            setTimeout(renderCompareDock, 1600);
          }
          return;
        }
        const meta = renderedPlanCatalog[pKey];
        if (meta) state.selectedPlans.set(pKey, meta);
      } else {
        state.selectedPlans.delete(pKey);
      }
      const tr = chk.closest('tr');
      if (tr) tr.classList.toggle('is-plan-picked', chk.checked);
      renderCompareDock();
    });

    $('#flowSpeedRange').addEventListener('input', function (e) {
      state.flowSpeed = Number(e.target.value);
      $('#flowSpeedVal').textContent = state.flowSpeed === 0 ? '暂停' : (state.flowSpeed + '%');
      applyFlowSpeed();
    });

    $$('.js-reset-all').forEach(function (btn) {
      btn.addEventListener('click', resetAll);
    });

    $('#btnDirectMore').addEventListener('click', function () {
      state.directLimit += 150;
      if (currentMapRes) renderDirectTable(currentMapRes);
    });

    const btnDirectAll = $('#btnDirectAll');
    if (btnDirectAll) {
      btnDirectAll.addEventListener('click', function () {
        state.directLimit = 999999;
        if (currentMapRes) renderDirectTable(currentMapRes);
      });
    }

    $('#btnHubMore').addEventListener('click', function () {
      state.hubLimit += 150;
      if (currentMapRes) renderHubTable(currentMapRes);
    });

    const btnHubAll = $('#btnHubAll');
    if (btnHubAll) {
      btnHubAll.addEventListener('click', function () {
        state.hubLimit = 999999;
        if (currentMapRes) renderHubTable(currentMapRes);
      });
    }

    const copyLayer = $('#manualCopyLayer');
    const btnCloseCopy = $('#btnCloseManualCopy');
    if (btnCloseCopy && copyLayer) {
      btnCloseCopy.addEventListener('click', function () { copyLayer.hidden = true; });
      copyLayer.addEventListener('click', function (e) {
        if (e.target === copyLayer) copyLayer.hidden = true;
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (copyLayer && !copyLayer.hidden) copyLayer.hidden = true;
      }
    });

    $('#btnThemeToggle').addEventListener('click', function () {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', state.theme);
      $('#btnThemeToggle').textContent = state.theme === 'light' ? '深海夜航视图' : '浅色商务视图';
    });

    document.body.addEventListener('click', function (e) {
      const rmBtn = e.target.closest('[data-remove-plan]');
      if (rmBtn) {
        const pKey = rmBtn.getAttribute('data-remove-plan');
        state.selectedPlans.delete(pKey);
        if (currentMapRes) {
          renderDirectTable(currentMapRes);
          renderHubTable(currentMapRes);
        }
        renderCompareDock();
        return;
      }
      const fbPlanBtn = e.target.closest('[data-feedback-plan]');
      if (fbPlanBtn) {
        const pKey = fbPlanBtn.getAttribute('data-feedback-plan');
        const item = pKey ? renderedPlanCatalog[pKey] : null;
        if (window.FRZFeedback && typeof window.FRZFeedback.open === 'function') {
          if (item) {
            const odLabel = item.hub
              ? ((item.origin ? (item.origin + '→') : '中国口岸→') + item.dest + '（经 ' + item.hub + '）')
              : ((item.origin || '') + '→' + (item.dest || ''));
            window.FRZFeedback.open({
              tab: 'report',
              carrier: item.carrierLabel,
              od: odLabel,
              summary: item.wechatLine
            });
          } else {
            window.FRZFeedback.open({ tab: 'report' });
          }
        }
        return;
      }
      const toggleFeedsBtn = e.target.closest('[data-toggle-feeds]');
      if (toggleFeedsBtn) {
        const fKey = toggleFeedsBtn.getAttribute('data-toggle-feeds');
        if (fKey) {
          if (state.expandedFeedRows.has(fKey)) state.expandedFeedRows.delete(fKey);
          else state.expandedFeedRows.add(fKey);
          if (currentMapRes) renderHubTable(currentMapRes);
        }
        return;
      }
      const lockBtn = e.target.closest('[data-lock-origin]');
      if (lockBtn) {
        const code = lockBtn.getAttribute('data-lock-origin');
        state.originPort = (state.originPort === code ? 'ALL' : code);
        if (state.originPort !== 'ALL') {
          const b = (DATA.airports[code] && DATA.airports[code].belt) || 'ALL_CN';
          if (b === 'TW') state.belt = 'TW';
          else if (state.belt !== 'ALL_CN' && state.belt !== b) state.belt = 'ALL_CN';
        }
        stripConflictingQueryOriginOnManualFilter(state.originPort);
        syncControlsFromState();
        updateAll();
        return;
      }
      const destBtn = e.target.closest('[data-pick-dest]');
      if (destBtn) {
        const code = destBtn.getAttribute('data-pick-dest');
        applyDestPickPreservingOrigin(code);
        syncControlsFromState();
        updateAll();
      }
    });

    // P1-9(1) 移动端顶导自动将激活项居中滚入视口并联动右侧渐隐遮罩
    const navScroller = $('.site-nav');
    if (navScroller) {
      const updateNavFade = function () {
        const atEnd = navScroller.scrollWidth - navScroller.clientWidth - navScroller.scrollLeft <= 6;
        navScroller.classList.toggle('is-at-end', atEnd);
      };
      const curNav = navScroller.querySelector('[aria-current="page"]');
      if (curNav && navScroller.scrollWidth > navScroller.clientWidth) {
        navScroller.scrollLeft = Math.max(0, curNav.offsetLeft - (navScroller.clientWidth - curNav.offsetWidth) / 2);
      }
      updateNavFade();
      navScroller.addEventListener('scroll', updateNavFade, { passive: true });
      window.addEventListener('resize', updateNavFade);
    }

    let resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        applyCameraLayout();
      }, 120);
    });
  }

  function applyInitialUrlHash() {
    const h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    // Preserve pure DOM anchor hashes (e.g. #galleryHeading) instead of wiping them on initial load
    if (h.indexOf('=') === -1 && typeof document !== 'undefined' && document.getElementById(h)) {
      pendingAnchorId = h;
      return;
    }
    pendingAnchorId = '';
    const params = new URLSearchParams(h);
    if (params.get('q')) state.query = params.get('q');
    const rawFit = (params.get('cargo') || params.get('fit') || '').trim().toUpperCase();
    if (['ALL', 'MAIN_DECK', 'HIGH_DECK', 'NOSE_DOOR', 'WIDE_ULD'].indexOf(rawFit) !== -1) {
      state.cargoFit = rawFit;
    }
    const rawCargoH = Number(params.get('cargo_h') || params.get('h') || 0);
    if (Number.isFinite(rawCargoH) && rawCargoH > 0) {
      state.cargoHeightCm = rawCargoH;
    }
    const rawFitAc = (params.get('fit_ac') || '').trim();
    if (rawFitAc.toUpperCase() === 'NONE') {
      state.fitAcNone = true;
    } else if (rawFitAc) {
      rawFitAc.split(',').map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean).forEach(function (code) {
        state.fitAcSet.add(code);
      });
    }
    if (params.get('verified') === '1' || params.get('verified') === 'true') {
      state.verifiedOnly = true;
    }
    if (params.get('metro') === '0' || params.get('metro') === 'false') {
      state.includeMetro = false;
    }
    if (params.get('belt')) state.belt = params.get('belt').trim().toUpperCase();
    if (params.get('origin')) {
      const orig = params.get('origin').trim().toUpperCase();
      if (DATA.airports[orig]) {
        state.originPort = orig;
        const origBelt = DATA.airports[orig].belt || '';
        if (origBelt === 'TW') {
          state.belt = 'TW';
        } else if (origBelt && state.belt !== 'ALL_CN' && state.belt !== 'ALL_GC' && state.belt !== origBelt) {
          state.belt = origBelt;
        }
      }
    }
    if (params.get('carriers')) {
      const list = [];
      params.get('carriers').split(',').forEach(function (tok) {
        const cid = normalizeCarrierId(tok);
        if (cid && list.indexOf(cid) === -1) list.push(cid);
      });
      if (list.length) state.carriers = new Set(list);
    }
    const rawDays = params.get('days') || params.get('day');
    if (rawDays) {
      rawDays.split(/[,+\s]+/).forEach(function (dt) {
        const d = Number(String(dt).replace(/^D/i, ''));
        if (d >= 1 && d <= 7) state.days.add(d);
      });
      if (state.days.size === 7) state.days.clear();
    }
    if (params.get('view') && REGION_VIEWS[params.get('view')]) {
      state.mapView = params.get('view');
      camera = REGION_VIEWS[state.mapView].slice();
    }
    if (state.query) {
      reconcileExplicitOriginWithFilters(state.query);
    }
  }

  // 导出无头安检沙箱接口供 build_routes_page.py 构建期跑全量 448 站 + 23 航司回归断言（浏览器端零开销）
  if (typeof window !== 'undefined' && window.__ROUTES_HEADLESS_GATE__) {
    window.__ROUTES_GATE_API__ = {
      state: state,
      ALL_CARRIERS: ALL_CARRIERS,
      portToPeers: portToPeers,
      SAME_CITY_CROSS_HUB_WHITELIST: SAME_CITY_CROSS_HUB_WHITELIST,
      isMainlandChinaPort: isMainlandChinaPort,
      computeFilteredResults: computeFilteredResults
    };
    return;
  }

  let hasIncomingSearchIntent = false;
  function hasHashSearchIntent() {
    const raw = (window.location.hash || '').replace(/^#/, '');
    if (!raw || raw.indexOf('=') === -1) return false;
    const params = new URLSearchParams(raw);
    return !!(params.get('q') || params.get('cargo') || params.get('origin') || params.get('carriers'));
  }

  hasIncomingSearchIntent = hasHashSearchIntent();
  applyInitialUrlHash();
  populateOriginDropdown();
  renderCarrierGallery();
  syncControlsFromState();
  bindEvents();
  bindMapZoomAndPan();
  updateAll();

  if (pendingAnchorId) {
    const anchorTarget = document.getElementById(pendingAnchorId);
    if (anchorTarget) {
      const scrollToAnchor = function () {
        const el = document.getElementById(pendingAnchorId);
        if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
      };
      requestAnimationFrame(function () {
        requestAnimationFrame(scrollToAnchor);
      });
      window.addEventListener('load', scrollToAnchor, { once: true });
      setTimeout(scrollToAnchor, 120);
    }
  } else if (hasIncomingSearchIntent) {
    // 从首页搜索框、速查标签或跨工具带参进入时，渲染后自动滚到直飞/中转结果区（扣掉吸顶导航高度）
    const scrollToDirectResults = function () {
      const target = document.getElementById('directHeading');
      if (!target) return;
      const card = target.closest('.table-card, section') || target;
      const nav = document.querySelector('.site-header, header.top-bar, .site-nav');
      const navH = nav ? Math.ceil(nav.getBoundingClientRect().height) : 76;
      const top = Math.max(0, card.getBoundingClientRect().top + window.scrollY - navH - 16);
      window.scrollTo({ top: top, behavior: 'auto' });
    };
    requestAnimationFrame(function () {
      requestAnimationFrame(scrollToDirectResults);
    });
    window.addEventListener('load', scrollToDirectResults, { once: true });
    setTimeout(scrollToDirectResults, 140);
  }

  window.addEventListener('hashchange', function () {
    state.query = '';
    state.includeMetro = true;
    state.belt = 'ALL_CN';
    state.originPort = 'ALL';
    state.cargoFit = 'ALL';
    state.cargoHeightCm = 0;
    state.fitAcSet.clear();
    state.fitAcNone = false;
    state.verifiedOnly = false;
    state.carriers = new Set(ALL_CARRIERS);
    state.days = new Set();
    state.mapView = 'GLOBAL';
    state.showTbdHubs = false;
    camera = REGION_VIEWS.GLOBAL.slice();
    applyInitialUrlHash();
    syncControlsFromState();
    updateAll();
    if (pendingAnchorId) {
      const anchorTarget = document.getElementById(pendingAnchorId);
      if (anchorTarget) {
        requestAnimationFrame(function () {
          anchorTarget.scrollIntoView({ behavior: 'instant', block: 'start' });
        });
      }
    }
  });
})();
