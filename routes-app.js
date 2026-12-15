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
    cargoFit: 'ALL',        // ALL | MAIN_DECK | NOSE_DOOR | WIDE_ULD
    carriers: new Set(ALL_CARRIERS),
    day: 0,
    mapView: 'GLOBAL',
    flowSpeed: 30,
    theme: 'light',
    directLimit: 100,
    hubLimit: 100
  };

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
    '法兰克福': 'FRA', '阿姆斯特丹': 'AMS', '列日': 'LGG', '烈日': 'LGG', '马斯特里赫特': 'MST', '卢森堡': 'LUX', '莱比锡': 'LEJ',
    '伦敦': 'LHR', '曼彻斯特': 'MAN', '伯明翰': 'BHX', '爱丁堡': 'EDI', '格拉斯哥': 'GLA', '东米德兰兹': 'EMA',
    '巴黎': 'CDG', '里昂': 'LYS', '马赛': 'MRS', '慕尼黑': 'MUC', '柏林': 'BER', '汉堡': 'HAM', '杜塞尔多夫': 'DUS', '斯图加特': 'STR', '科隆': 'CGN', '汉诺威': 'HAJ',
    '米兰': 'MXP', '罗马': 'FCO', '威尼斯': 'VCE', '博洛尼亚': 'BLQ', '马德里': 'MAD', '巴塞罗那': 'BCN', '萨拉戈萨': 'ZAZ',
    '布鲁塞尔': 'BRU', '维也纳': 'VIE', '苏黎世': 'ZRH', '日内瓦': 'GVA', '巴塞尔': 'BSL', '都柏林': 'DUB',
    '布达佩斯': 'BUD', '华沙': 'WAW', '布拉格': 'PRG', '奥斯陆': 'OSL', '哥本哈根': 'CPH', '斯德哥尔摩': 'ARN', '赫尔辛基': 'HEL',
    '里斯本': 'LIS', '波尔图': 'OPO', '雅典': 'ATH', '布加勒斯特': 'OTP', '索非亚': 'SOF', '贝尔格莱德': 'BEG', '莫斯科': 'SVO',
    '芝加哥': 'ORD', '洛杉矶': 'LAX', '纽约': 'JFK', '纽瓦克': 'EWR', '旧金山': 'SFO', '西雅图': 'SEA', '达拉斯': 'DFW', '休斯敦': 'IAH', '休斯顿': 'IAH',
    '亚特兰大': 'ATL', '迈阿密': 'MIA', '波士顿': 'BOS', '波特兰': 'PDX', '华盛顿': 'IAD', '底特律': 'DTW', '明尼阿波利斯': 'MSP', '丹佛': 'DEN', '菲尼克斯': 'PHX', '凤凰城': 'PHX',
    '辛辛那提': 'CVG', '路易斯维尔': 'SDF', '孟菲斯': 'MEM', '安克雷奇': 'ANC', '夏威夷': 'HNL', '檀香山': 'HNL', '拉斯维加斯': 'LAS', '奥兰多': 'MCO', '费城': 'PHL', '夏洛特': 'CLT',
    '多伦多': 'YYZ', '温哥华': 'YVR', '蒙特利尔': 'YUL', '卡尔加里': 'YYC', '埃德蒙顿': 'YEG',
    '墨西哥城': 'MEX', '瓜达拉哈拉': 'GDL', '蒙特雷': 'MTY', '圣保罗': 'GRU', '坎皮纳斯': 'VCP', '里约热内卢': 'GIG', '里约': 'GIG',
    '布宜诺斯艾利斯': 'EZE', '圣地亚哥': 'SCL', '波哥大': 'BOG', '利马': 'LIM', '基多': 'UIO', '巴拿马城': 'PTY', '圣何塞': 'SJO', '圣地亚哥德智利': 'SCL',
    '迪拜': 'DXB', '阿勒马克图姆': 'DWC', '多哈': 'DOH', '阿布扎比': 'AUH', '伊斯坦布尔': 'IST',
    '利雅得': 'RUH', '吉达': 'JED', '达曼': 'DMM', '沙迦': 'SHJ', '科威特': 'KWI', '巴林': 'BAH', '马斯喀特': 'MCT', '安曼': 'AMM', '特拉维夫': 'TLV', '开罗': 'CAI',
    '约翰内斯堡': 'JNB', '开普敦': 'CPT', '内罗毕': 'NBO', '亚的斯亚贝巴': 'ADD', '拉各斯': 'LOS', '阿克拉': 'ACC', '洛美': 'LFW', '金沙萨': 'FIH', '基加利': 'KGL', '恩德培': 'EBB', '达累斯萨拉姆': 'DAR', '达喀尔': 'DSS', '阿比让': 'ABJ', '卢萨卡': 'LUN', '哈拉雷': 'HRE', '利伯维尔': 'LBV', '杜阿拉': 'DLA', '罗安达': 'LAD', '马普托': 'MPM', '卡萨布兰卡': 'CMN', '阿尔及尔': 'ALG', '突尼斯': 'TUN', '毛里求斯': 'MRU',
    '新加坡': 'SIN', '首尔': 'ICN', '仁川': 'ICN', '釜山': 'PUS', '东京': 'NRT', '成田': 'NRT', '羽田': 'HND', '大阪': 'KIX', '名古屋': 'NGO', '福冈': 'FUK', '札幌': 'CTS',
    '台北': 'TPE', '桃园': 'TPE', '高雄': 'KHH', '松山': 'TSA', '香港': 'HKG', '澳门': 'MFM',
    '曼谷': 'BKK', '清迈': 'CNX', '普吉': 'HKT', '吉隆坡': 'KUL', '槟城': 'PEN', '雅加达': 'CGK', '巴厘岛': 'DPS', '泗水': 'SUB',
    '马尼拉': 'MNL', '克拉克': 'CRK', '宿务': 'CEB', '胡志明': 'SGN', '胡志明市': 'SGN', '西贡': 'SGN', '河内': 'HAN', '岘港': 'DAD', '金边': 'KTI', '万象': 'VTE', '仰光': 'RGN', '斯里巴加湾': 'BWN',
    '孟买': 'BOM', '新孟买': 'NMI', '新德里': 'DEL', '德里': 'DEL', '金奈': 'MAA', '班加罗尔': 'BLR', '海得拉巴': 'HYD', '加尔各答': 'CCU', '艾哈迈达巴德': 'AMD', '科钦': 'COK',
    '达卡': 'DAC', '科伦坡': 'CMB', '卡拉奇': 'KHI', '拉合尔': 'LHE', '伊斯兰堡': 'ISB', '加德满都': 'KTM',
    '阿拉木图': 'ALA', '塔什干': 'TAS', '阿斯塔纳': 'NQZ', '卡拉干达': 'KGF', '巴库': 'GYD', '第比利斯': 'TBS', '比什凯克': 'FRU',
    '悉尼': 'SYD', '墨尔本': 'MEL', '布里斯班': 'BNE', '珀斯': 'PER', '阿德莱德': 'ADL', '奥克兰': 'AKL', '基督城': 'CHC'
  };

  function resolveQueryAirportCode(rawQ) {
    const q = String(rawQ || '').trim().toUpperCase();
    if (!q) return '';
    if (CN_CITY_ALIAS[q]) return CN_CITY_ALIAS[q];
    if (/^[A-Z]{3}$/.test(q) && DATA.airports[q]) return q;
    const od = q.match(/^([A-Z]{3})\s*(?:[-→/>]|\s+)\s*([A-Z]{3})$/);
    if (od) return od[2];
    return '';
  }

  function parseOdQuery(rawQ) {
    const q = String(rawQ || '').trim().toUpperCase();
    const od = q.match(/^([A-Z]{3})\s*(?:[-→/>]|\s+)\s*([A-Z]{3})$/);
    if (!od) return null;
    return { origin: od[1], dest: od[2] };
  }

  function matchDestinationByQuery(destCode, rawQuery, legObj) {
    if (!rawQuery) return { matched: true, isMetroPeer: false, primaryCode: '' };
    const q = rawQuery.trim().toUpperCase();
    if (!q) return { matched: true, isMetroPeer: false, primaryCode: '' };

    const ap = DATA.airports[destCode];
    if (!ap) return { matched: false, isMetroPeer: false, primaryCode: '' };

    const odMatch = q.match(/^([A-Z]{3})\s*(?:[-→/>]|\s+)\s*([A-Z]{3})$/);
    if (odMatch) {
      const qOrig = odMatch[1], qDest = odMatch[2];
      if (legObj && legObj._origins) {
        if (legObj._origins.indexOf(qOrig) === -1) return { matched: false, isMetroPeer: false, primaryCode: qDest };
      }
      if (destCode === qDest) return { matched: true, isMetroPeer: false, primaryCode: qDest };
      if (state.includeMetro && portToPeers[qDest] && portToPeers[qDest].indexOf(destCode) !== -1) {
        return { matched: true, isMetroPeer: true, primaryCode: qDest };
      }
      return { matched: false, isMetroPeer: false, primaryCode: qDest };
    }

    const aliasedCode = CN_CITY_ALIAS[q] || '';
    if (aliasedCode && DATA.airports[aliasedCode]) {
      if (destCode === aliasedCode) return { matched: true, isMetroPeer: false, primaryCode: aliasedCode };
      if (legObj && Array.isArray(legObj.via) && legObj.via.indexOf(aliasedCode) !== -1 && aliasedCode !== 'ANC' && aliasedCode !== 'NQZ') {
        return { matched: true, isMetroPeer: false, primaryCode: aliasedCode };
      }
      if (state.includeMetro && portToPeers[aliasedCode] && portToPeers[aliasedCode].indexOf(destCode) !== -1) {
        return { matched: true, isMetroPeer: true, primaryCode: aliasedCode };
      }
      return { matched: false, isMetroPeer: false, primaryCode: aliasedCode };
    }

    if (/^[A-Z]{3}$/.test(q) && DATA.airports[q]) {
      if (destCode === q) return { matched: true, isMetroPeer: false, primaryCode: q };
      if (legObj && Array.isArray(legObj.via) && legObj.via.indexOf(q) !== -1 && q !== 'ANC' && q !== 'NQZ') {
        return { matched: true, isMetroPeer: false, primaryCode: q };
      }
      if (state.includeMetro && portToPeers[q] && portToPeers[q].indexOf(destCode) !== -1) {
        return { matched: true, isMetroPeer: true, primaryCode: q };
      }
      return { matched: false, isMetroPeer: false, primaryCode: q };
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

    const regionAlias = {
      'EUROPE': ['欧洲', '西欧', '东欧', '北欧', '南欧', '欧盟', '欧线', 'EUROPE'],
      'NORTH_AMERICA': ['北美', '美线', '美东', '美西', '美中', '加线', '墨线', 'NORTH AMERICA', 'AMERICAS'],
      'LATIN_AMERICA': ['拉美', '南美', '中南美', 'LATAM', 'LATIN AMERICA'],
      'MIDDLE_EAST': ['中东', '海湾', 'MIDDLE EAST'],
      'AFRICA': ['非洲', '东非', '西非', '北非', '南非地区', 'AFRICA'],
      'SE_ASIA': ['东南亚', '东盟', 'SE ASIA', 'ASEAN'],
      'NE_ASIA': ['东北亚', '日韩', '东亚', 'NE ASIA'],
      'SOUTH_CENTRAL_ASIA': ['南亚', '中亚', '高加索'],
      'OCEANIA': ['大洋洲', '澳新', '澳洲线', 'OCEANIA']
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

    if (legObj) {
      const acStr = (legObj._acText || '').toUpperCase();
      const fnStr = (legObj.fns || '').toUpperCase();
      if (q.length >= 3 && (acStr.indexOf(q) !== -1 || fnStr.indexOf(q) !== -1)) {
        return { matched: true, isMetroPeer: false, primaryCode: '' };
      }
    }

    if (/^[A-Z]{2,3}$/.test(q) && destCode.indexOf(q) === 0) {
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

  function directPassesCargoFit(leg) {
    if (state.cargoFit === 'MAIN_DECK') return leg.gauge === 'F_WIDE';
    if (state.cargoFit === 'NOSE_DOOR') return leg.nose === true;
    if (state.cargoFit === 'WIDE_ULD') return leg.gauge === 'F_WIDE' || leg.gauge === 'WB';
    return true;
  }

  function evaluateHubConnection(feeds, spoke, forcedOrigin) {
    const validFeeds = feeds.filter(function (f) {
      if (f.origin === spoke.hub) return false;
      if ((spoke.carrier === 'D0' || spoke.carrier === 'CV' || spoke.carrier === 'BR' || spoke.carrier === 'SV' || spoke.carrier === 'CX' || spoke.carrier === 'KJ' || spoke.carrier === '5Y' || spoke.carrier === 'ET') && f.dest !== spoke.hub) return false;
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
      if (forcedOrigin && f.origin !== forcedOrigin) return false;
      return originMatchesFilter(f.origin);
    });
    if (!validFeeds.length) return null;

    const fitFeeds = validFeeds.filter(function (f) {
      if (state.cargoFit === 'MAIN_DECK') return f.gauge === 'F_WIDE' && spoke.gauge === 'F_WIDE';
      if (state.cargoFit === 'NOSE_DOOR') return f.nose && spoke.nose;
      if (state.cargoFit === 'WIDE_ULD') {
        return (f.gauge === 'F_WIDE' || f.gauge === 'WB') && (spoke.gauge === 'F_WIDE' || spoke.gauge === 'WB');
      }
      return true;
    });
    if (!fitFeeds.length) return null;

    if (state.day > 0 && spoke.days && spoke.days.length > 0 && spoke.days.indexOf(state.day) === -1) {
      return null;
    }

    const hasFeedFWide = fitFeeds.some(function (f) { return f.gauge === 'F_WIDE'; });
    const hasFeedFNarrow = fitFeeds.some(function (f) { return f.gauge === 'F_NARROW'; });
    const hasFeedNose = fitFeeds.some(function (f) { return f.nose; });
    const hasFeedWB = fitFeeds.some(function (f) { return f.gauge === 'F_WIDE' || f.gauge === 'WB'; });

    let e2eLevel = 'NB';
    let e2eLabel = '含窄体散舱（限散货）';
    let e2eClass = 'badge-warn';

    if (hasFeedFWide && spoke.gauge === 'F_WIDE') {
      e2eLevel = 'MAIN_DECK';
      e2eLabel = (hasFeedNose && spoke.nose)
        ? '支持全段 main-deck（含 B747F 鼻门）'
        : '支持全段 main-deck（>163cm 高板）';
      e2eClass = 'badge-good';
    } else if (hasFeedFWide && spoke.gauge === 'F_NARROW') {
      e2eLevel = 'F_NARROW';
      e2eLabel = '二程纯窄体货机（主舱限高 ≤213cm，须核板型轮廓）';
      e2eClass = 'badge-caution';
    } else if (hasFeedFWide && spoke.gauge === 'WB') {
      e2eLevel = 'F_TO_WB';
      e2eLabel = '二程无货机：头程主舱转腹舱（枢纽限高 ~160cm）';
      e2eClass = 'badge-caution';
    } else if (hasFeedWB && spoke.gauge === 'F_WIDE') {
      e2eLevel = 'WB_TO_F';
      e2eLabel = '头程宽体腹舱 → 二程主舱（受头程限高 ~160cm）';
      e2eClass = 'badge-info';
    } else if (hasFeedWB && spoke.gauge === 'WB') {
      e2eLevel = 'WIDE_ULD';
      e2eLabel = '全段宽体大板（PMC/PAG 下舱）';
      e2eClass = 'badge-info';
    } else if (hasFeedFNarrow && (spoke.gauge === 'F_WIDE' || spoke.gauge === 'F_NARROW')) {
      e2eLevel = 'F_NARROW';
      e2eLabel = spoke.gauge === 'F_WIDE'
        ? '头程窄体货机主舱 → 二程宽体主舱（受头程 B737F/A321F 主舱轮廓约束）'
        : '全段窄体货机主舱（受 B737F/A321F 主舱轮廓约束）';
      e2eClass = 'badge-caution';
    }

    let crossHubTransfer = false;
    if (spoke.carrier === 'EK' || spoke.carrier === 'NH_KZ' || spoke.carrier === 'LH') {
      const sameHubFeed = fitFeeds.some(function (f) { return f.dest === spoke.hub; });
      const diffHubFeed = fitFeeds.some(function (f) { return f.dest !== spoke.hub; });
      if (!sameHubFeed && diffHubFeed) crossHubTransfer = true;
      else if (sameHubFeed && diffHubFeed) crossHubTransfer = 'OPTIONAL';
    }

    const byPort = {};
    fitFeeds.forEach(function (f) {
      if (!byPort[f.origin]) {
        byPort[f.origin] = { port: f.origin, fFreq: 0, pFreq: 0, hasNose: false };
      }
      const freq = f.freq_act > 0 ? f.freq_act : f.freq_plan;
      if (f.service === 'F') byPort[f.origin].fFreq += freq;
      else byPort[f.origin].pFreq += freq;
      if (f.nose) byPort[f.origin].hasNose = true;
    });
    const feedList = Object.keys(byPort).map(function (k) { return byPort[k]; }).sort(function (a, b) {
      return (b.fFreq * 10 + b.pFreq) - (a.fFreq * 10 + a.pFreq);
    });

    return {
      carrier: spoke.carrier,
      awb: spoke.awb,
      hub: spoke.hub,
      dest: spoke.dest,
      via: spoke.via || [],
      spokeService: spoke.service,
      spokeGauge: spoke.gauge,
      spokeNose: spoke.nose,
      spokeAc: spoke.ac,
      freqAct: spoke.freq_act,
      freqPlan: spoke.freq_plan,
      days: spoke.days || [],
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

  const SVC_ORDER = { 'F': 3, 'WB': 2, 'NB': 1 };
  const E2E_ORDER = { 'MAIN_DECK': 5, 'WB_TO_F': 4, 'F_NARROW': 3.5, 'F_TO_WB': 3, 'WIDE_ULD': 2, 'NB': 1 };

  function computeFilteredResults() {
    const q = state.query.trim();
    const parsedOd = parseOdQuery(q);
    const forcedOrigin = parsedOd ? parsedOd.origin : '';
    let metroPrimary = '';
    const metroPeersFound = new Set();

    // 1. 中国直飞 / 第五航权航段（同时聚合相同 carrier+op+origin+dest 的客货多轨，防止同航司同线客货上下失散）
    const directHits = [];
    const directMap = {};

    DATA.direct_legs.forEach(function (leg) {
      if (!state.carriers.has(leg.carrier)) return;
      if (DATA.airports[leg.dest] && DATA.airports[leg.dest].tech_only) return;
      if (forcedOrigin && leg.origin !== forcedOrigin) return;
      if (!originMatchesFilter(leg.origin)) return;
      if (!directPassesCargoFit(leg)) return;
      if (state.day > 0 && leg.days && leg.days.length > 0 && leg.days.indexOf(state.day) === -1) return;

      leg._origins = [leg.origin];
      leg._acText = (leg.ac || []).join(' ');
      const m = matchDestinationByQuery(leg.dest, q, leg);
      if (!m.matched) return;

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
      grp.totalFreqSum += fq;
      if (leg.service === 'F') {
        grp.hasF = true;
        grp.fFreqSum += fq;
      }
    });

    const directGroups = Object.keys(directMap).map(function (k) {
      const grp = directMap[k];
      grp.tracks.sort(function (a, b) {
        return (SVC_ORDER[b.service] || 0) - (SVC_ORDER[a.service] || 0);
      });
      return grp;
    }).sort(function (a, b) {
      if (a.isMetroPeer !== b.isMetroPeer) return a.isMetroPeer ? 1 : -1;
      if (a.hasF !== b.hasF) return b.hasF ? 1 : -1;
      if (b.fFreqSum !== a.fFreqSum) return b.fFreqSum - a.fFreqSum;
      return b.totalFreqSum - a.totalFreqSum;
    });

    // 2. 第六航权枢纽中转通道：按 (carrier + dest) 合并为单行！同一航司的二程 Freighter 与 widebody belly 同框并列！
    const hubHits = [];
    const hubGroupMap = {};

    DATA.hub_spokes.forEach(function (spoke) {
      if (!state.carriers.has(spoke.carrier)) return;
      if (DATA.airports[spoke.dest] && DATA.airports[spoke.dest].tech_only) return;
      const feeds = carrierHubFeeds[spoke.carrier] || [];
      const conn = evaluateHubConnection(feeds, spoke, forcedOrigin);
      if (!conn) return;

      conn._origins = conn.feeds.map(function (f) { return f.port; });
      conn._acText = (conn.spokeAc || []).join(' ');
      const m = matchDestinationByQuery(spoke.dest, q, conn);
      if (!m.matched) return;

      if (m.primaryCode) metroPrimary = m.primaryCode;
      if (m.isMetroPeer) metroPeersFound.add(spoke.dest);

      conn.isMetroPeer = m.isMetroPeer;
      hubHits.push(conn);

      const hKey = conn.carrier + '|' + conn.dest;
      if (!hubGroupMap[hKey]) {
        hubGroupMap[hKey] = {
          carrier: conn.carrier,
          awb: conn.awb,
          dest: conn.dest,
          isMetroPeer: m.isMetroPeer,
          hubs: [],
          tracks: [],
          feedsMap: {},
          bestE2E: conn,
          hasSpokeF: false,
          fSpokeFreq: 0,
          totalSpokeFreq: 0
        };
      }
      const hg = hubGroupMap[hKey];
      if (hg.hubs.indexOf(conn.hub) === -1) hg.hubs.push(conn.hub);
      hg.tracks.push(conn);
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
      }
      if ((E2E_ORDER[conn.e2eLevel] || 0) > (E2E_ORDER[hg.bestE2E.e2eLevel] || 0)) {
        hg.bestE2E = conn;
      }

      conn.feeds.forEach(function (f) {
        if (!hg.feedsMap[f.port]) {
          hg.feedsMap[f.port] = { port: f.port, fFreq: f.fFreq, pFreq: f.pFreq };
        } else {
          hg.feedsMap[f.port].fFreq = Math.max(hg.feedsMap[f.port].fFreq, f.fFreq);
          hg.feedsMap[f.port].pFreq = Math.max(hg.feedsMap[f.port].pFreq, f.pFreq);
        }
      });
    });

    const hubGroups = Object.keys(hubGroupMap).map(function (k) {
      const hg = hubGroupMap[k];
      // 确保 Freighter 轨道永远排在该航司第一轨！
      hg.tracks.sort(function (a, b) {
        return (SVC_ORDER[b.spokeService] || 0) - (SVC_ORDER[a.spokeService] || 0);
      });
      hg.feeds = Object.keys(hg.feedsMap).map(function (p) { return hg.feedsMap[p]; }).sort(function (a, b) {
        return (b.fFreq * 10 + b.pFreq) - (a.fFreq * 10 + a.pFreq);
      });
      return hg;
    }).sort(function (a, b) {
      if (a.isMetroPeer !== b.isMetroPeer) return a.isMetroPeer ? 1 : -1;
      const de = (E2E_ORDER[b.bestE2E.e2eLevel] || 0) - (E2E_ORDER[a.bestE2E.e2eLevel] || 0);
      if (de !== 0) return de;
      if (b.fSpokeFreq !== a.fSpokeFreq) return b.fSpokeFreq - a.fSpokeFreq;
      return b.totalSpokeFreq - a.totalSpokeFreq;
    });

    return {
      directHits: directHits,
      directGroups: directGroups,
      hubHits: hubHits,
      hubGroups: hubGroups,
      metroPrimary: metroPrimary,
      metroPeers: Array.from(metroPeersFound)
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
      const hi = state.day === d ? ' is-picked' : '';
      html += '<span class="sq' + (on ? ' on' : '') + hi + '">' + (on ? ('D' + d) : '-') + '</span>';
    }
    html += '</div></div>';
    return html;
  }

  function buildRouteInquiryHref(origin, dest, carrierLabel, routeRef) {
    const p = new URLSearchParams();
    if (origin) p.set('origin', origin);
    if (dest) p.set('dest', dest);
    if (carrierLabel) p.set('carrier', carrierLabel);
    if (routeRef) p.set('ref', routeRef);
    p.set('from', 'routes');
    return 'inquiry.html?' + p.toString();
  }

  function renderKPIs(res) {
    const destSet = new Set();
    const activeCarriers = new Set();
    let directActSum = 0, directPlanOnlySum = 0, directFGroupCount = 0;

    res.directGroups.forEach(function (g) {
      destSet.add(g.dest);
      activeCarriers.add(g.carrier);
      if (g.hasF) directFGroupCount++;
      g.tracks.forEach(function (l) {
        if (l.freq_act > 0) directActSum += l.freq_act;
        else directPlanOnlySum += l.freq_plan;
      });
    });

    let hubMainDeckGroups = 0;
    res.hubGroups.forEach(function (hg) {
      destSet.add(hg.dest);
      activeCarriers.add(hg.carrier);
      if (hg.bestE2E.e2eLevel === 'MAIN_DECK') hubMainDeckGroups++;
    });

    $('#kpiDestCount').textContent = destSet.size;
    $('#kpiDestSub').textContent = state.query.trim()
      ? ('当前检索覆盖 ' + activeCarriers.size + ' 家航司集团')
      : '不含 ANC 纯技术补油经停点';

    $('#kpiDirectCount').textContent = res.directGroups.length + ' 组';
    const freqParts = [];
    if (directActSum > 0) freqParts.push('实飞核验 ' + directActSum + '/W');
    if (directPlanOnlySum > 0) freqParts.push('时刻表计划 ' + directPlanOnlySum + '/W');
    $('#kpiDirectSub').textContent = freqParts.length
      ? ('含货机直达 ' + directFGroupCount + ' 组 · ' + freqParts.join(' ＋ '))
      : '当前筛选下无直飞通道';

    $('#kpiHubCount').textContent = res.hubGroups.length + ' 组';
    $('#kpiHubSub').textContent = '支持全段 main-deck 通达 ' + hubMainDeckGroups + ' 组（共 ' + res.hubHits.length + ' 条客货二程轨）';

    const totalGroups = res.directGroups.length + res.hubGroups.length;
    const totalF = directFGroupCount + hubMainDeckGroups;
    $('#kpiCarrierCount').textContent = activeCarriers.size + ' / ' + ALL_CARRIERS.length + ' 家';
    $('#kpiCarrierSub').textContent = totalGroups > 0
      ? ('含全段 Freighter 组合 ' + totalF + ' 组（占 ' + Math.round(totalF * 100 / totalGroups) + '%）')
      : '请放宽筛选条件重试';
  }

  function renderMetroBanner() {
    const box = $('#metroBanner');
    const targetCode = resolveQueryAirportCode(state.query);
    const peers = targetCode && portToPeers[targetCode] ? portToPeers[targetCode] : [];

    if (!targetCode || !peers.length) {
      box.hidden = true;
      return;
    }

    box.hidden = false;
    const peerTags = peers.map(function (p) { return '<code>' + esc(p) + '</code>'; }).join(' / ');
    box.innerHTML =
      '<div class="metro-banner-text">' +
      '<strong>同城 / 共场货运节点联动：</strong>' +
      '检索 <code>' + esc(targetCode) + '</code> 关联同组机场 ' + peerTags +
      (state.includeMetro ? '（已自动并列展示，防止漏查客货异场运力）' : '（当前已关闭同城联动，仅显示单机场）') +
      '</div>' +
      '<button type="button" class="btn-subtle" id="btnToggleMetro">' +
      (state.includeMetro ? '仅看 ' + esc(targetCode) + ' 单场' : '开启同城共场联动') +
      '</button>';

    const btn = $('#btnToggleMetro');
    if (btn) {
      btn.addEventListener('click', function () {
        state.includeMetro = !state.includeMetro;
        updateAll();
      });
    }
  }

  function svcBadgeHtml(service, nose) {
    if (service === 'F') {
      return '<span class="svc-tag is-f">Freighter' + (nose ? ' · 鼻门' : '') + '</span>';
    }
    if (service === 'WB') {
      return '<span class="svc-tag is-wb">widebody belly</span>';
    }
    return '<span class="svc-tag is-nb">narrowbody belly</span>';
  }

  function renderDirectTable(res) {
    const tbody = $('#directTableBody');
    const countBadge = $('#directResultCount');
    countBadge.textContent = res.directGroups.length + ' 组 O-D（' + res.directHits.length + ' 条舱位轨）';

    if (!res.directGroups.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">当前条件下暂无中国直飞或第五航权直达通道，请查看下方第六航权枢纽中转方案或调整筛选条件。</td></tr>';
      $('#directMoreWrap').hidden = true;
      return;
    }

    const slice = res.directGroups.slice(0, state.directLimit);
    const rowsHtml = slice.map(function (grp) {
      const cMeta = DATA.carriers[grp.carrier];
      const beltLabel = DATA.belts[grp.belt] || '跨境口岸';
      const apDest = DATA.airports[grp.dest] || {};
      const multi = grp.tracks.length > 1;

      const metroTag = grp.isMetroPeer ? ' <span class="peer-pill">同城共场</span>' : '';
      const hasRfs = grp.tracks.some(function (t) { return t.rfs; });
      const isHubFeed = grp.tracks.some(function (t) { return t.hub_feed; });
      const rfsTag = hasRfs ? ' <span class="rfs-pill">+目的港 RFS</span>' : '';
      const hubFeedTag = isHubFeed ? ' <span class="feed-pill">枢纽直达头程</span>' : '';

      // 经停走廊汇总
      const vias = [];
      grp.tracks.forEach(function (t) {
        (t.via || []).forEach(function (v) { if (vias.indexOf(v) === -1) vias.push(v); });
      });
      const viaHtml = vias.length
        ? '<div class="via-line">经停 <code>' + esc(vias.join(' / ')) + '</code></div>'
        : '<div class="via-line is-nonstop">跨境直飞</div>';

      // 分轨渲染机型、周频与班期（Freighter 永远在第一轨）
      const acBlocks = grp.tracks.map(function (l) {
        return '<div class="subtrack-block">' +
          '<div>' + svcBadgeHtml(l.service, l.nose) + ' <span class="ac-inline">' + esc((l.ac || []).join(' / ')) + '</span></div>' +
          (l.fns ? '<div class="cell-sub fn-text">' + esc(l.fns) + '</div>' : '') +
        '</div>';
      }).join('');

      const freqBlocks = grp.tracks.map(function (l) {
        let fh = '';
        if (l.freq_act > 0) {
          fh = '<strong class="freq-main">' + l.freq_act + '/W</strong> <span class="verify-pill is-atd">实飞</span>';
          if (l.freq_plan > 0 && l.freq_plan !== l.freq_act) {
            fh += ' <span class="freq-sub">（计划 ' + l.freq_plan + '/W）</span>';
          }
        } else {
          fh = '<strong class="freq-main">' + l.freq_plan + '/W</strong> <span class="verify-pill is-plan">计划表</span>';
        }
        return '<div class="subtrack-block">' + fh + '</div>';
      }).join('');

      const daysBlocks = grp.tracks.map(function (l) {
        const lbl = multi ? (l.service === 'F' ? 'F' : (l.service === 'WB' ? '宽' : '窄')) : '';
        return renderDaysChess(l.days, lbl);
      }).join('');

      const notes = [];
      let anyAlert = false;
      grp.tracks.forEach(function (l) {
        if (l.alert) anyAlert = true;
        if (l.note && notes.indexOf(l.note) === -1) notes.push(l.note);
      });

      return '<tr>' +
        '<td>' +
          '<div class="carrier-cell">' +
            '<span class="carrier-dot" style="background:' + esc(cMeta.color) + '"></span>' +
            '<div>' +
              '<div class="carrier-code">' + esc(grp.op) + ' <span class="awb-num">' + esc(grp.awb) + '</span></div>' +
              '<div class="carrier-name">' + esc(cMeta.name) + '</div>' +
            '</div>' +
          '</div>' +
        '</td>' +
        '<td>' +
          '<button type="button" class="port-chip" data-lock-origin="' + esc(grp.origin) + '" title="点击锁定该出港口岸">' + esc(grp.origin) + '</button>' +
          '<div class="cell-sub">' + esc(beltLabel) + '</div>' +
        '</td>' +
        '<td>' +
          '<div><button type="button" class="port-chip is-dest" data-pick-dest="' + esc(grp.dest) + '">' + esc(grp.dest) + '</button>' + metroTag + rfsTag + hubFeedTag + '</div>' +
          '<div class="cell-sub">' + esc(apDest.country || '') + '</div>' +
          viaHtml +
        '</td>' +
        '<td><div class="subtrack-stack">' + acBlocks + '</div></td>' +
        '<td><div class="subtrack-stack">' + freqBlocks + '</div></td>' +
        '<td><div class="subtrack-stack">' + daysBlocks + '</div></td>' +
        '<td>' +
          (notes.length ? '<div class="note-text' + (anyAlert ? ' is-alert' : '') + '">' + esc(notes.slice(0, 2).join('；')) + '</div>' : '') +
          '<div class="action-links">' +
            '<a class="is-ask-link" href="' + esc(buildRouteInquiryHref(grp.origin, grp.dest, grp.op + ' (' + grp.awb + ')', grp.origin + '→' + grp.dest + ' ' + (grp.hasF ? '直飞货机/主舱' : '直飞客腹'))) + '">询价 →</a>' +
            '<a href="' + esc(cMeta.page) + '">航司专馆 ↗</a>' +
            '<a href="uld.html">核舱门</a>' +
            '<a href="winds.html">风向载损</a>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }).join('');

    tbody.innerHTML = rowsHtml;

    const moreWrap = $('#directMoreWrap');
    if (res.directGroups.length > state.directLimit) {
      moreWrap.hidden = false;
      $('#btnDirectMore').textContent = '展开全部 ' + res.directGroups.length + ' 组直飞通道（当前显示前 ' + state.directLimit + ' 组）';
    } else {
      moreWrap.hidden = true;
    }
  }

  function renderHubTable(res) {
    const tbody = $('#hubTableBody');
    const countBadge = $('#hubResultCount');
    countBadge.textContent = res.hubGroups.length + ' 组航司通道（' + res.hubHits.length + ' 条客货二程轨）';

    if (!res.hubGroups.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">当前筛选条件下暂无匹配的第六航权一程中转方案。</td></tr>';
      $('#hubMoreWrap').hidden = true;
      return;
    }

    const slice = res.hubGroups.slice(0, state.hubLimit);
    const rowsHtml = slice.map(function (hg) {
      const cMeta = DATA.carriers[hg.carrier];
      const apDest = DATA.airports[hg.dest] || {};
      const metroTag = hg.isMetroPeer ? ' <span class="peer-pill">同城共场</span>' : '';
      const multi = hg.tracks.length > 1;

      const feedBadges = hg.feeds.slice(0, 6).map(function (f) {
        const parts = [];
        if (f.fFreq > 0) parts.push('F ' + f.fFreq + '/W');
        if (f.pFreq > 0) parts.push('belly ' + f.pFreq + '/W');
        return '<span class="feed-port-pill"><b>' + esc(f.port) + '</b> ' + parts.join('+') + '</span>';
      }).join(' ');
      const extraFeeds = hg.feeds.length > 6 ? '<span class="cell-sub"> 等 ' + hg.feeds.length + ' 口岸</span>' : '';

      // 关键修复：同一航司去同一目的站的二程 Freighter 与 widebody belly 并列同框展示，货机永远在第一行！
      const spokeTracksHtml = hg.tracks.map(function (tr) {
        const freqVal = tr.freqAct > 0 ? tr.freqAct : tr.freqPlan;
        const verifyPill = tr.freqAct > 0
          ? '<span class="verify-pill is-atd">实飞</span>'
          : '<span class="verify-pill is-plan">月表</span>';
        const awbTxt = hg.carrier === 'NH_KZ' ? (' · 主单 ' + esc(tr.awb)) : '';
        const viaTxt = tr.via && tr.via.length ? (' · 经停 ' + esc(tr.via.join('/'))) : '';
        return '<div class="spoke-track-box' + (tr.spokeService === 'F' ? ' is-f-track' : '') + '">' +
          '<div class="spoke-track-top">' +
            '<code>' + esc(tr.hub) + '</code> → <button type="button" class="port-chip is-dest" data-pick-dest="' + esc(tr.dest) + '">' + esc(tr.dest) + '</button>' +
            ' ' + svcBadgeHtml(tr.spokeService, tr.spokeNose) +
            ' <strong class="freq-main">' + freqVal + '/W</strong> ' + verifyPill +
          '</div>' +
          '<div class="spoke-track-ac">' + esc((tr.spokeAc || []).join(' / ')) + awbTxt + viaTxt + '</div>' +
        '</div>';
      }).join('');

      // 全链路木桶评级：以该航司最优通道定主徽章，若客货共飞则补充说明腹舱轨
      const best = hg.bestE2E;
      let coFlyNote = '';
      const hasBellyTrack = hg.tracks.some(function (t) { return t.spokeService !== 'F'; });
      if (best.e2eLevel === 'MAIN_DECK' && hasBellyTrack) {
        const bellySum = hg.tracks.filter(function (t) { return t.spokeService !== 'F'; }).reduce(function (acc, t) {
          return acc + (t.freqAct > 0 ? t.freqAct : t.freqPlan);
        }, 0);
        coFlyNote = '<div class="transfer-tag is-cofly">客货共飞站：除主舱外另配 ' + bellySum + '/W 腹舱（限高 ~160cm）</div>';
      }

      let transferWarn = '';
      if (hg.carrier === 'EK') {
        if (hg.hubs.length > 1) {
          transferWarn = '<div class="transfer-tag">DWC 主舱同场中转 · DXB 腹舱同场或双场卡车联运</div>';
        } else if (best.crossHub === true) {
          transferWarn = '<div class="transfer-tag is-truck">DXB ↔ DWC 双场卡车驳运衔接</div>';
        }
      } else if (hg.carrier === 'QR') {
        transferWarn = '<div class="transfer-tag">DOH 单枢纽空侧直转（客货同场无跨场陆运）</div>';
      } else if (hg.carrier === 'EY') {
        transferWarn = '<div class="transfer-tag">AUH 单枢纽放射状空侧直转（客货同场免跨场陆运 · 留意二程窄体与 ACMI 湿租限制）</div>';
      } else if (hg.carrier === 'SQ') {
        transferWarn = '<div class="transfer-tag">SIN 单枢纽空侧直转（SATS / Coolport 客货同场衔接，不含 TR 酷航）</div>';
      } else if (hg.carrier === 'D0') {
        transferWarn = '<div class="transfer-tag">LEJ / EMA 欧洲枢纽空侧直转（宽/窄体货机及保税 RFS 联运）</div>';
      } else if (hg.carrier === 'CV') {
        transferWarn = '<div class="transfer-tag">LUX / MXP 纯 B747F 鼻门主舱同场直转（另配欧陆活跃 RFS 407 条，其中 LUX/MXP 始发双认证 117 条）</div>';
      } else if (hg.carrier === 'BR') {
        transferWarn = '<div class="transfer-tag">TPE 主枢纽空侧同场中转（9 架 B777F 主舱 + 宽体腹舱；注意 SHA→TSA 与 PVG/HKG/MFM→KHH 落副枢纽，跨场转 TPE 须另核岛内保税卡转）</div>';
      } else if (hg.carrier === 'SV') {
        transferWarn = '<div class="transfer-tag">严分沙特三城枢纽同场衔接（RUH 主飞 B777F · JED 执飞 ASL A330-300P2F 赴 NBO/AMS · DMM 承接华南/华北 789 腹舱，跨城转运须另核保税陆桥与拆板规则）</div>';
      } else if (hg.carrier === 'CX') {
        transferWarn = '<div class="transfer-tag">HKG 超级母港空侧同场中转（20 架鼻门 B747F 主舱 + 142 架宽体腹舱；注意 CSX/HAK/TAO/WNZ/XIY 头程为纯 A321neo 窄体，华民 AHK A330F 无鼻门）</div>';
      } else if (hg.carrier === 'KJ') {
        transferWarn = '<div class="transfer-tag">ICN 母港纯货机同场中转（6 原厂鼻门 B747-400F 与 3 侧门 BDSF 混排，超长件必锁尾号；YNT/TAO/CTU 头程为 B737-800SF 窄体主舱；另配欧美 92 条 RFS）</div>';
      } else if (hg.carrier === '5Y') {
        transferWarn = '<div class="transfer-tag">MIA 官方南美定期表母港中转（须单核 MIA 联运换机与 369 主单条款，严禁默认自 HKG 等口岸起全程同机直达南美；大中华跨太头程多涉包机/CMI，出货前必核当班控舱方）</div>';
      } else if (hg.carrier === 'NH_KZ') {
        if (best.crossHub === true) {
          transferWarn = '<div class="transfer-tag is-truck">HND ↔ NRT 双场保税 RFS 卡转（车程 2h，跨场全流程需预留 8–14h+ 跨夜且禁第 1/2/6/7 类 DG' + (hg.hubs.length > 1 ? '；HND 宽体轨可同场直转' : '') + '）</div>';
        } else if (hg.hubs.length > 1) {
          transferWarn = '<div class="transfer-tag">NRT 主舱同场直转 · HND 宽体同场直转（若由 HND 客腹转 NRT 主舱须 8–14h+ 跨夜保税 RFS 且禁第 1/2/6/7 类 DG；亚洲区内 KZ/5Y 仅签纯 933 主单）</div>';
        } else if (hg.hubs[0] === 'HND') {
          transferWarn = '<div class="transfer-tag">HND 单枢纽宽体空侧同场直转（0 货机，全段限高 ~160cm，免跨场陆运）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">NRT 货机母港空侧同场直转（欧美干线 205/933 双向互挂，亚洲区内 KZ/5Y 仅签纯 933 主单；留意 HKG KZ202 晚点风险）</div>';
        }
      } else if (hg.carrier === 'LH') {
        if (best.crossHub === true) {
          transferWarn = '<div class="transfer-tag is-truck">FRA ↔ MUC 双母港保税 RFS 陆桥接驳（两场相距约 300km，跨场转运需预留 12–18h+ 中转时窗；MUC 为 0 货机纯客腹母港，限高 ~160cm）</div>';
        } else if (hg.hubs.length > 1) {
          transferWarn = '<div class="transfer-tag">FRA 货机+客腹同场直转 · MUC 纯宽体客腹同场直转（注意 LH 旗下 B747-8i / B747-400 100% 为纯客机腹舱无鼻门、限高 ~160cm；跨 FRA↔MUC 接驳须走保税 RFS）</div>';
        } else if (hg.hubs[0] === 'MUC') {
          transferWarn = '<div class="transfer-tag">MUC 纯宽体客腹副母港同场直转（0 货机，全段限高 ~160cm；PEK/PVG 头程客班同场免陆运，HKG/CTU/SZX 头程须经 FRA 保税 RFS 接驳）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">FRA 欧洲主母港空侧同场直转（12 架 B777F 主舱 + 宽体腹舱；注意 LH 旗下 B747-8i / B747-400 100% 为纯客机腹舱无鼻门、限高 ~160cm）</div>';
        }
      } else if (hg.carrier === 'ET') {
        if (hg.hubs.length > 1) {
          transferWarn = '<div class="transfer-tag">ADD 高原主母港空侧直转（海拔 2,334m 重板受限载约束）· LGG 欧陆纯货中枢直转（全机队 0 架 B747F 无鼻门；二程往非/中东/南亚高频换 B737 窄体，大板必锁宽体号）</div>';
        } else if (hg.hubs[0] === 'LGG') {
          transferWarn = '<div class="transfer-tag">LGG 欧陆纯货中枢同场中转（0 客班；PVG/CGO→LGG 直达主舱多涉协议控舱或电商专线，经 LGG 续转二程须向航司单票核实联运分舱）</div>';
        } else {
          transferWarn = '<div class="transfer-tag">ADD 高原主枢纽空侧同场中转（海拔 2,334m 远程重板受限载约束；全机队 0 架 B747F 无鼻门，二程往非/中东/南亚高频换 B737-800SF 窄体货机或 B737 散货舱，大板必锁宽体号）</div>';
        }
      }

      const daysBlocks = hg.tracks.map(function (tr) {
        const lbl = multi ? (tr.spokeService === 'F' ? 'F' : (tr.spokeService === 'WB' ? '宽' : '窄')) : '';
        return renderDaysChess(tr.days, lbl);
      }).join('');

      const notes = [];
      hg.tracks.forEach(function (tr) {
        if (tr.note && notes.indexOf(tr.note) === -1) notes.push(tr.note);
      });

      const dispCarrier = hg.carrier.replace(/_/g, '/');
      return '<tr>' +
        '<td>' +
          '<div class="carrier-cell">' +
            '<span class="carrier-dot" style="background:' + esc(cMeta.color) + '"></span>' +
            '<div>' +
              '<div class="carrier-code">' + esc(dispCarrier) + ' <span class="awb-num">' + esc(hg.awb) + '</span></div>' +
              '<div class="carrier-name">经 <code>' + esc(hg.hubs.join(' / ')) + '</code> 中转</div>' +
            '</div>' +
          '</div>' +
        '</td>' +
        '<td><div class="feed-pool">' + feedBadges + extraFeeds + '</div></td>' +
        '<td>' +
          '<div class="cell-sub" style="margin-bottom:5px">' + esc(apDest.country || '') + metroTag + '</div>' +
          '<div class="subtrack-stack">' + spokeTracksHtml + '</div>' +
        '</td>' +
        '<td>' +
          '<span class="e2e-badge ' + esc(best.e2eClass) + '">' + esc(best.e2eLabel) + '</span>' +
          coFlyNote +
          transferWarn +
        '</td>' +
        '<td><div class="subtrack-stack">' + daysBlocks + '</div></td>' +
        '<td>' +
          (notes.length ? '<div class="note-text">' + esc(notes[0]) + '</div>' : '') +
          '<div class="action-links">' +
            '<a class="is-ask-link" href="' + esc(buildRouteInquiryHref(state.originPort !== 'ALL' ? state.originPort : (hg.feeds[0] ? hg.feeds[0].port : ''), hg.dest, dispCarrier + ' (' + hg.awb + ')', '经 ' + hg.hubs.join('/') + ' 中转至 ' + hg.dest + '（' + best.e2eLabel + '）')) + '">询价 →</a>' +
            '<a href="' + esc(cMeta.page) + '">航司专馆 ↗</a>' +
            '<a href="uld.html">核舱门</a>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }).join('');

    tbody.innerHTML = rowsHtml;

    const moreWrap = $('#hubMoreWrap');
    if (res.hubGroups.length > state.hubLimit) {
      moreWrap.hidden = false;
      $('#btnHubMore').textContent = '展开全部 ' + res.hubGroups.length + ' 组中转通道（当前显示前 ' + state.hubLimit + ' 组）';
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
      if (l.service === 'F') st.fFreq += fq;
      else st.bFreq += fq;
      st.carriers.add(l.carrier);
      st.dests.add(l.dest);
    });
    res.hubGroups.forEach(function (hg) {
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
        pinInfo[code] = { code: code, hasF: false, isHub: false, isGw: false, isTech: false, weight: 0 };
      }
      if (hasF) pinInfo[code].hasF = true;
      if (role === 'hub') pinInfo[code].isHub = true;
      if (role === 'gw') pinInfo[code].isGw = true;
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
    res.hubHits.slice(0, hubDrawLimit).forEach(function (c) {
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
      const g = document.createElementNS(ns, 'g');
      g.setAttribute('class', 'map-pin' + (info.hasF ? ' is-f' : ' is-b') + (info.isHub ? ' is-hub' : ''));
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

    const coreAnchors = ['HKG', 'PVG', 'CAN', 'SZX', 'PEK', 'TFU', 'CTU', 'CKG', 'KMG', 'CGO', 'EHU', 'WUX', 'NNG', 'NTG', 'LUX', 'MXP', 'IST', 'DWC', 'DXB', 'DOH', 'AUH', 'RUH', 'JED', 'DMM', 'SHJ', 'MCT', 'ADD', 'SIN', 'ICN', 'NRT', 'HND', 'TPE', 'KTI', 'LEJ', 'EMA', 'FRA', 'MUC', 'VIE', 'ALA', 'KGF', 'GYD', 'AMS', 'LGG', 'ZAZ', 'LHR', 'STN', 'NBO', 'LOS', 'LFW', 'FIH', 'JNB', 'ORD', 'DFW', 'LAX', 'PDX', 'JFK', 'MIA', 'NLU', 'GDL', 'NMI', 'VCP', 'GRU', 'BOG', 'UIO', 'SCL', 'EZE', 'SYD', 'WSI'];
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

    // 4. 按住拖拽平移（严格区分 <5px 点击圆点与拖拽平移）
    let dragState = null;
    svg.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      cancelAnimationFrame(camAnimId);
      dragState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startCam: camera.slice(),
        moved: false,
        pinEl: e.target.closest('.map-pin')
      };
      svg.setPointerCapture(e.pointerId);
      svg.classList.add('is-dragging');
    });

    svg.addEventListener('pointermove', function (e) {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const dxPx = e.clientX - dragState.startX;
      const dyPx = e.clientY - dragState.startY;
      if (Math.hypot(dxPx, dyPx) > 4) {
        dragState.moved = true;
      }
      if (!dragState.moved) return;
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
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const wasClickOnPin = !dragState.moved && dragState.pinEl;
      const pinCode = wasClickOnPin ? dragState.pinEl.getAttribute('data-code') : '';
      svg.classList.remove('is-dragging');
      try { svg.releasePointerCapture(e.pointerId); } catch (_) {}
      dragState = null;

      if (pinCode) {
        if (DATA.airports[pinCode] && DATA.airports[pinCode].belt && DATA.airports[pinCode].belt !== 'TW') {
          state.originPort = (state.originPort === pinCode ? 'ALL' : pinCode);
          syncControlsFromState();
          updateAll();
        } else {
          state.query = pinCode;
          $('#searchInput').value = pinCode;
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
    $$('[data-carrier]').forEach(function (btn) {
      const cid = btn.getAttribute('data-carrier');
      btn.classList.toggle('is-active', state.carriers.has(cid));
    });
    $$('[data-day]').forEach(function (btn) {
      btn.classList.toggle('is-active', Number(btn.getAttribute('data-day')) === state.day);
    });
    $$('[data-view]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-view') === state.mapView);
    });
    $$('[data-quick-dest]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-quick-dest') === state.query.trim().toUpperCase());
    });
  }

  function resetAll() {
    state.query = '';
    state.includeMetro = true;
    state.belt = 'ALL_CN';
    state.originPort = 'ALL';
    state.cargoFit = 'ALL';
    state.carriers = new Set(ALL_CARRIERS);
    state.day = 0;
    state.mapView = 'GLOBAL';
    state.directLimit = 100;
    state.hubLimit = 100;
    camera = REGION_VIEWS.GLOBAL.slice();
    syncControlsFromState();
    updateAll();
  }

  function syncUrlHashFromState() {
    const p = new URLSearchParams();
    if (state.query.trim()) p.set('q', state.query.trim());
    if (state.belt && state.belt !== 'ALL_CN') p.set('belt', state.belt);
    if (state.originPort && state.originPort !== 'ALL') p.set('origin', state.originPort);
    if (state.cargoFit && state.cargoFit !== 'ALL') p.set('fit', state.cargoFit);
    if (state.carriers.size > 0 && state.carriers.size < ALL_CARRIERS.length) {
      p.set('carriers', Array.from(state.carriers).join(','));
    }
    if (state.day > 0) p.set('day', String(state.day));
    if (state.mapView && state.mapView !== 'GLOBAL') p.set('view', state.mapView);
    const qs = p.toString();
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
    renderMetroBanner();
    renderMap(res);
    renderDirectTable(res);
    renderHubTable(res);
    renderGatewaySummary(res);
  }

  function renderCarrierGallery() {
    const wrap = $('#carrierGallery');
    if (!wrap) return;
    const stats = {};
    ALL_CARRIERS.forEach(function (cid) {
      stats[cid] = { dests: new Set(), fLegs: 0, totalLegs: 0 };
    });
    DATA.direct_legs.forEach(function (l) {
      if (!stats[l.carrier]) return;
      stats[l.carrier].dests.add(l.dest);
      stats[l.carrier].totalLegs++;
      if (l.service === 'F') stats[l.carrier].fLegs++;
    });
    DATA.hub_spokes.forEach(function (s) {
      if (!stats[s.carrier]) return;
      stats[s.carrier].dests.add(s.dest);
      stats[s.carrier].totalLegs++;
      if (s.service === 'F') stats[s.carrier].fLegs++;
    });

    wrap.innerHTML = ALL_CARRIERS.map(function (cid) {
      const m = DATA.carriers[cid];
      const st = stats[cid];
      const modelLabel = m.model === 'DIRECT'
        ? '中国直飞 / 串飞网络'
        : (m.model === 'HYBRID' ? '第五航权直达 + 枢纽第六航权' : '第六航权超级枢纽中转');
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
        '<div class="carrier-card-foot">' +
          '<span>通达 <b>' + st.dests.size + '</b> 站 · ' + esc(m.snapshot) + '</span>' +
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
        state.query = (state.query.trim().toUpperCase() === val ? '' : val);
        state.includeMetro = true;
        syncControlsFromState();
        updateAll();
      });
    });

    $$('[data-belt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.belt = btn.getAttribute('data-belt');
        state.originPort = 'ALL';
        syncControlsFromState();
        updateAll();
      });
    });

    $('#originPortSelect').addEventListener('change', function (e) {
      state.originPort = e.target.value;
      updateAll();
    });

    $$('[data-fit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.cargoFit = btn.getAttribute('data-fit');
        syncControlsFromState();
        updateAll();
      });
    });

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
        state.day = (state.day === d ? 0 : d);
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
        const done = function () {
          const prev = btnShare.textContent;
          btnShare.textContent = '已复制筛选链接';
          setTimeout(function () { btnShare.textContent = prev; }, 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareUrl).then(done).catch(function () {
            window.prompt('复制下方链接分享当前筛选结果：', shareUrl);
          });
        } else {
          window.prompt('复制下方链接分享当前筛选结果：', shareUrl);
        }
      });
    }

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

    $('#btnHubMore').addEventListener('click', function () {
      state.hubLimit += 150;
      if (currentMapRes) renderHubTable(currentMapRes);
    });

    $('#btnThemeToggle').addEventListener('click', function () {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', state.theme);
      $('#btnThemeToggle').textContent = state.theme === 'light' ? '深海夜航视图' : '浅色商务视图';
    });

    document.body.addEventListener('click', function (e) {
      const lockBtn = e.target.closest('[data-lock-origin]');
      if (lockBtn) {
        const code = lockBtn.getAttribute('data-lock-origin');
        state.originPort = (state.originPort === code ? 'ALL' : code);
        if (state.originPort !== 'ALL') {
          const b = (DATA.airports[code] && DATA.airports[code].belt) || 'ALL_CN';
          if (b === 'TW') state.belt = 'TW';
          else if (state.belt !== 'ALL_CN' && state.belt !== b) state.belt = 'ALL_CN';
        }
        syncControlsFromState();
        updateAll();
        return;
      }
      const destBtn = e.target.closest('[data-pick-dest]');
      if (destBtn) {
        const code = destBtn.getAttribute('data-pick-dest');
        state.query = (state.query.trim().toUpperCase() === code ? '' : code);
        syncControlsFromState();
        updateAll();
      }
    });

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
    const params = new URLSearchParams(h);
    if (params.get('q')) state.query = params.get('q');
    if (params.get('fit') && ['ALL', 'MAIN_DECK', 'NOSE_DOOR', 'WIDE_ULD'].indexOf(params.get('fit')) !== -1) {
      state.cargoFit = params.get('fit');
    }
    if (params.get('belt')) state.belt = params.get('belt');
    if (params.get('origin')) state.originPort = params.get('origin').toUpperCase();
    if (params.get('carriers')) {
      const list = params.get('carriers').split(',').filter(function (c) { return ALL_CARRIERS.indexOf(c) !== -1; });
      if (list.length) state.carriers = new Set(list);
    }
    if (params.get('day')) {
      const d = Number(params.get('day'));
      if (d >= 1 && d <= 7) state.day = d;
    }
    if (params.get('view') && REGION_VIEWS[params.get('view')]) {
      state.mapView = params.get('view');
      camera = REGION_VIEWS[state.mapView].slice();
    }
  }

  applyInitialUrlHash();
  populateOriginDropdown();
  renderCarrierGallery();
  syncControlsFromState();
  bindEvents();
  bindMapZoomAndPan();
  updateAll();

  window.addEventListener('hashchange', function () {
    state.query = '';
    state.belt = 'ALL_CN';
    state.originPort = 'ALL';
    state.cargoFit = 'ALL';
    state.carriers = new Set(ALL_CARRIERS);
    state.day = 0;
    state.mapView = 'GLOBAL';
    camera = REGION_VIEWS.GLOBAL.slice();
    applyInitialUrlHash();
    syncControlsFromState();
    updateAll();
  });
})();
