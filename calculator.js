(function (root) {
  'use strict';

  const methods = [
    ['分8成', 0.2],
    ['分7成', 0.3],
    ['分6成', 0.4],
    ['分2/3 VOL', 1 / 3],
    ['分1/2 VOL', 0.5]
  ];

  const presets = {
    ecommerce: { gross: '320', cbm: '4.5', rate: '28', addon: '1.5' },
    general: { gross: '500', cbm: '6', rate: '32', addon: '0' },
    heavy: { gross: '1200', cbm: '4', rate: '25', addon: '0' }
  };

  function calculate(gross, cbm, rate, addon) {
    if (![gross, cbm, rate, addon].every(Number.isFinite) || gross <= 0 || cbm <= 0 || rate <= 0 || addon < 0) {
      throw new Error('请填写大于 0 的实重、体积与单价，附加单价须为 0 或正数。');
    }
    const volume = cbm * 167;
    const bubble = volume > gross;
    const rows = methods.map(([name, ratio]) => {
      const weight = bubble ? gross + (volume - gross) * ratio : gross;
      const converted = bubble ? (rate * weight) / volume : rate;
      return { name, ratio, weight, converted, total: converted + addon };
    });
    if (!Number.isFinite(volume) || rows.some(r => ![r.weight, r.converted, r.total].every(Number.isFinite))) {
      throw new Error('输入数值超出计算范围，请核对后重试。');
    }
    return { gross, cbm, rate, addon, volume, bubble, rows };
  }

  function parseInputs(values) {
    if (values.some(v => String(v).trim() === '')) {
      throw new Error('请填齐四项参数，无附加单价时填 0。');
    }
    return calculate(...values.map(Number));
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { calculate, parseInputs };
    return;
  }

  const $ = id => document.getElementById(id);
  const fmt = n => n.toFixed(2);
  const form = $('calculator');
  if (!form) return;

  let currentResult = null;
  let copyToken = 0;

  function renderEmptyRow(message) {
    const tbody = $('calc-results');
    tbody.replaceChildren();
    const tr = document.createElement('tr');
    tr.className = 'empty-row';
    const td = document.createElement('td');
    td.colSpan = 4;
    td.textContent = message;
    tr.append(td);
    tbody.append(tr);
  }

  function resetResults(statusText, isError) {
    currentResult = null;
    copyToken++;
    renderEmptyRow('填写上方实重、体积与单价后，点击「计算五种方案」生成对比结果。');
    $('calc-output').value = '';
    $('calc-copy').disabled = true;
    const status = $('calc-status');
    status.textContent = statusText;
    status.className = isError ? 'status-line is-error' : 'status-line is-muted';
    const meter = $('weight-meter');
    if (meter) meter.hidden = true;
  }

  function renderCalculation(result) {
    currentResult = result;
    const basis = result.bubble ? '体积重' : '实重';
    const diff = result.volume - result.gross;

    const status = $('calc-status');
    status.className = 'status-line';
    status.textContent = result.bubble
      ? `体积重 ${fmt(result.volume)} kg · 泡货（泡重差 ${fmt(diff)} kg，按五档比例折算）`
      : `体积重 ${fmt(result.volume)} kg · 重货（实重 ≥ 体积重，统一按实重 ${fmt(result.gross)} kg 计费）`;

    const meter = $('weight-meter');
    if (meter) {
      meter.hidden = false;
      const maxWeight = Math.max(result.gross, result.volume);
      const grossPct = Math.min(100, (result.gross / maxWeight) * 100);
      const bubblePct = result.bubble ? Math.max(0, 100 - grossPct) : 0;
      $('meter-gross').style.width = grossPct.toFixed(2) + '%';
      $('meter-bubble').style.width = bubblePct.toFixed(2) + '%';
      $('legend-gross').textContent = `实重 ${fmt(result.gross)} kg`;
      $('legend-volume').textContent = result.bubble
        ? `泡重差 +${fmt(diff)} kg（体积重 ${fmt(result.volume)} kg）`
        : `体积重 ${fmt(result.volume)} kg（无泡重差）`;
    }

    const tbody = $('calc-results');
    tbody.replaceChildren();
    result.rows.forEach(r => {
      const tr = document.createElement('tr');
      const cells = [
        { text: `${r.name}（收泡 ${(r.ratio * 100).toFixed(2)}%）`, cls: '' },
        { text: `${fmt(r.weight)} kg`, cls: 'num' },
        { text: fmt(r.converted), cls: 'num' },
        { text: fmt(r.total), cls: 'num strong-val' }
      ];
      cells.forEach(c => {
        const td = document.createElement('td');
        if (c.cls) td.className = c.cls;
        td.textContent = c.text;
        tr.append(td);
      });
      tbody.append(tr);
    });

    $('calc-output').value = [
      '分泡测算（不替代渠道正式报价）',
      `实重 ${fmt(result.gross)} kg｜体积 ${result.cbm} CBM｜体积重 ${fmt(result.volume)} kg（CBM × 167）`,
      `参与分泡单价 ${fmt(result.rate)}/kg｜附加单价 ${fmt(result.addon)}/kg`,
      ...result.rows.map(
        r => `${r.name}（收泡 ${(r.ratio * 100).toFixed(2)}%）：计费重 ${fmt(r.weight)} kg，等效单价 ${fmt(r.converted)}/kg，含附加单价 ${fmt(r.total)}/kg（按${basis}）`
      ),
      '注：等效单价先折算再叠加附加单价（同一币种），未含最低收费及其他杂费，实际计费口径以承运渠道确认为准。'
    ].join('\n');
    $('calc-copy').disabled = false;
  }

  function runSubmit() {
    try {
      if (!$('confirm').checked) {
        throw new Error('请先勾选确认「输入单价可按分泡后的计费重收费」。');
      }
      const parsed = parseInputs(['gross', 'cbm', 'rate', 'addon'].map(id => $(id).value));
      renderCalculation(parsed);
    } catch (error) {
      resetResults(error.message, true);
    }
  }

  form.addEventListener('input', event => {
    if (event.target && event.target.name === 'preset') return;
    const manualRadio = document.querySelector('input[name="preset"][value="custom"]');
    if (manualRadio && !manualRadio.checked) manualRadio.checked = true;
    resetResults('参数已修改，点击「计算五种方案」更新结果。', false);
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    runSubmit();
  });

  document.querySelectorAll('input[name="preset"]').forEach(radio => {
    radio.addEventListener('change', () => {
      const preset = presets[radio.value];
      if (!preset) {
        resetResults('已切换至手动输入，请填写货物参数。', false);
        $('gross').focus();
        return;
      }
      $('gross').value = preset.gross;
      $('cbm').value = preset.cbm;
      $('rate').value = preset.rate;
      $('addon').value = preset.addon;
      $('confirm').checked = true;
      runSubmit();
    });
  });

  $('calc-copy').addEventListener('click', async () => {
    if (!currentResult) return;
    const token = ++copyToken;
    const text = $('calc-output').value;
    try {
      await navigator.clipboard.writeText(text);
      if (token === copyToken) {
        $('calc-status').textContent = '测算说明已复制到剪贴板，可直接粘贴发送。';
        $('calc-status').className = 'status-line';
      }
    } catch {
      if (token !== copyToken) return;
      $('calc-output').focus();
      $('calc-output').select();
      $('calc-status').textContent = '已全选测算文本，请按 ⌘C（Windows 按 Ctrl+C）复制。';
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
