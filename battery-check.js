(function () {
  "use strict";

  var CHEM_META = {
    li_ion: {
      label: "锂离子电池（可充电 Li-ion）",
      short: "锂离子",
      unAlone: "UN3480",
      unEquip: "UN3481",
      psnAlone: "Lithium ion batteries",
      psnWith: "Lithium ion batteries packed with equipment",
      psnIn: "Lithium ion batteries contained in equipment",
      piAlone: "PI965",
      piWith: "PI966",
      piIn: "PI967",
      impAlone: "RBI",
      impSec1: "RLI",
      impSec2: "ELI",
      ibLimit: 10,
      hasIB: true,
      metricLabel: "额定能量（Wh）",
      smallDesc: "电芯 ≤ 20Wh 且 电池 ≤ 100Wh",
      largeDesc: "电芯 > 20Wh 或 电池 > 100Wh",
      awbWord: "Lithium ion batteries"
    },
    li_metal: {
      label: "锂金属电池（一次不可充 Li-metal）",
      short: "锂金属",
      unAlone: "UN3090",
      unEquip: "UN3091",
      psnAlone: "Lithium metal batteries",
      psnWith: "Lithium metal batteries packed with equipment",
      psnIn: "Lithium metal batteries contained in equipment",
      piAlone: "PI968",
      piWith: "PI969",
      piIn: "PI970",
      impAlone: "RBM",
      impSec1: "RLM",
      impSec2: "ELM",
      ibLimit: 2.5,
      hasIB: true,
      metricLabel: "锂金属含量（g）",
      smallDesc: "电芯 ≤ 1g 且 电池 ≤ 2g",
      largeDesc: "电芯 > 1g 或 电池 > 2g",
      awbWord: "Lithium metal batteries"
    },
    na_ion: {
      label: "钠离子电池（有机电解液 Na-ion）",
      short: "钠离子",
      unAlone: "UN3551",
      unEquip: "UN3552",
      psnAlone: "Sodium ion batteries",
      psnWith: "Sodium ion batteries packed with equipment",
      psnIn: "Sodium ion batteries contained in equipment",
      piAlone: "PI976",
      piWith: "PI977",
      piIn: "PI978",
      impAlone: "RBI",
      impSec1: "RLI",
      impSec2: "ELI",
      ibLimit: null,
      hasIB: false,
      metricLabel: "额定能量（Wh）",
      smallDesc: "电芯 ≤ 20Wh 且 电池 ≤ 100Wh",
      largeDesc: "电芯 > 20Wh 或 电池 > 100Wh",
      awbWord: "Sodium ion batteries"
    }
  };

  var PRESETS = {
    powerbank: {
      name: "跨境充电宝 10000mAh（纯电 PI965 IB）",
      chem: "li_ion",
      pack: "alone",
      rating: "small",
      soc: "le30",
      un383: "ok",
      spareOk: true,
      inEqExempt: false,
      calc: { cellWt: 185, wtUnit: "g", cellsPerUnit: 1, unitsPerBox: 40, totalBoxes: 12, volt: 3.7, mah: 10000 }
    },
    earbuds: {
      name: "蓝牙耳机带充电盒（配套 PI966 II）",
      chem: "li_ion",
      pack: "with_eq",
      rating: "tiny",
      soc: "le30",
      un383: "ok",
      spareOk: true,
      inEqExempt: false,
      calc: { cellWt: 18, wtUnit: "g", cellsPerUnit: 1, unitsPerBox: 100, totalBoxes: 20, volt: 3.7, mah: 500 }
    },
    over5kg_split: {
      name: "小设备超 5kg 触发 CAO（可拆箱降回客机）",
      chem: "li_ion",
      pack: "in_eq",
      rating: "small",
      soc: "le30",
      un383: "ok",
      spareOk: true,
      inEqExempt: false,
      calc: { cellWt: 320, wtUnit: "g", cellsPerUnit: 1, unitsPerBox: 20, totalBoxes: 15, volt: 11.1, mah: 5200 }
    },
    limetal_sensor: {
      name: "工业传感器锂金属纯电（PI968 IB 限 2.5kg）",
      chem: "li_metal",
      pack: "alone",
      rating: "small",
      soc: "le30",
      un383: "ok",
      spareOk: true,
      inEqExempt: false,
      calc: { cellWt: 24, wtUnit: "g", cellsPerUnit: 1, unitsPerBox: 120, totalBoxes: 8, volt: 3.6, mah: 2400 }
    },
    naion_alone: {
      name: "钠离子纯电池电芯（PI976 无 IB 强制 UN 箱）",
      chem: "na_ion",
      pack: "alone",
      rating: "small",
      soc: "le30",
      un383: "ok",
      spareOk: true,
      inEqExempt: false,
      calc: { cellWt: 95, wtUnit: "g", cellsPerUnit: 1, unitsPerBox: 80, totalBoxes: 10, volt: 3.2, mah: 3000 }
    },
    pi966_soc_fail: {
      name: "配套电动工具电池 SoC >30%（2026 新规红线）",
      chem: "li_ion",
      pack: "with_eq",
      rating: "small",
      soc: "gt30",
      un383: "ok",
      spareOk: true,
      inEqExempt: false,
      calc: { cellWt: 420, wtUnit: "g", cellsPerUnit: 2, unitsPerBox: 4, totalBoxes: 25, volt: 18, mah: 4000 }
    }
  };

  function fmtNum(n, digits) {
    if (!Number.isFinite(n)) return "—";
    var d = typeof digits === "number" ? digits : 2;
    return Number(n.toFixed(d)).toString();
  }

  function fmtKgPrecise(n, limitKg) {
    if (!Number.isFinite(n)) return "—";
    var exact = Math.round(n * 1e6) / 1e6;
    if (typeof limitKg === "number" && exact > limitKg && (exact - limitKg) < 0.05) {
      var delta = Math.round((exact - limitKg) * 1e6) / 1e6;
      return exact.toString() + " kg（超 " + limitKg + " kg 限值 +" + delta + " kg）";
    }
    if (typeof limitKg === "number" && Math.abs(exact - limitKg) > 0 && Math.abs(exact - limitKg) < 0.05) {
      return exact.toString() + " kg";
    }
    if (Math.abs(exact - Number(exact.toFixed(2))) > 1e-6) {
      return fmtNum(exact, 4) + " kg";
    }
    return fmtNum(exact, 2) + " kg";
  }

  function evaluateBattery(input) {
    var chem = input.chem;
    var pack = input.pack;
    var rating = input.rating; // 'tiny' | 'small' | 'large'
    var netKg = Number(input.netKg);
    var soc = input.soc; // 'le30' | 'gt30' | 'unk'
    var un383 = input.un383; // 'ok' | 'no'
    var spareOk = input.spareOk !== false;
    var inEqExempt = !!input.inEqExempt;

    if (chem === "exclude") {
      return {
        level: "stop",
        verdict: "不适用 PI965–970 / PI976–978（先重新归类）",
        code: "请改查 UN3556–3558 / UN2795 / 对应特种条款",
        un: "非标准锂/钠电池 PI",
        pi: "另行归类",
        section: "—",
        imp: "RVB / RMD 等",
        pax: "按对应 UN 单独核查",
        cao: "按对应 UN 单独核查",
        socSummary: "电驱动整车 >100Wh：2026 强制 SoC ≤ 30% 或屏显 ≤ 25%",
        docs: [
          "电动滑板车、平衡车、电单车、电动汽车等整车：走 UN3556（锂离子）/ UN3557（锂金属）/ UN3558（钠离子），适用 PI952，不套用 PI966/967",
          "水系碱性电解液钠电池：归类为 UN2795（湿电池，装有碱液），不属于 UN3551/3552",
          "损坏、有热失控风险或厂家召回电池：航空全面禁运（Special Provision A154）"
        ],
        marks: [
          "严禁套贴 PI965–978 电池操作标或错误填写 UN3480/3481 申报单"
        ],
        ops: [
          "先向客户索要完整产品规格书、MSDS 与实物照片，确认化学体系与整车/设备属性",
          "含独立备用电池与整车同箱时，须按 All Packed in One 或 Overpack 分别申报 UN3556 与 UN3480"
        ],
        warn: "高频错归类：充电宝（Power Bank）和无主机的单独充电盒，一律按纯电池 UN3480 / PI965 处理，不能归入设备。"
      };
    }

    if (un383 === "no") {
      return {
        level: "stop",
        verdict: "常规空运禁运（客机 / 全货机均不可接）",
        code: "UN38.3 未通过或电池受损 · 一票否决",
        un: "禁运",
        pi: "—",
        section: "A88 / A154 / A183",
        imp: "FORBIDDEN",
        pax: "禁运（Forbidden）",
        cao: "常规禁运（仅极少数研发样机可申请 A88 政府特批）",
        socSummary: "—",
        docs: [
          "未通过 UN38.3 测试：仅研发样机或低产量批次可向始发国+航司国申请 Special Provision A88 书面特批",
          "损坏、缺陷、安全召回电池：依 Special Provision A154 禁止航空运输",
          "废旧或回收处理电池：依 Special Provision A183 禁止常规空运"
        ],
        marks: ["禁止按常规锂电/钠电贴标交运"],
        ops: [
          "直接向客户书面说明禁运原因，建议改合规海运/陆运或待补齐 UN38.3 报告后再出运",
          "严禁瞒报普货交仓，国内机场安检一经查出将面临高额违禁品操作费、退运及代理资质处罚"
        ],
        warn: "底线原则：UN38.3 测试合规且电池外观完好，是所有 PI965–970 / PI976–978 空运的绝对前提。"
      };
    }

    if (!Number.isFinite(netKg) || netKg <= 0) {
      return {
        level: "stop",
        verdict: "请先填写有效的单件电池净重（> 0 kg）",
        code: "待输入单件净重",
        un: "—",
        pi: "—",
        section: "—",
        imp: "—",
        pax: "待测算",
        cao: "待测算",
        socSummary: "—",
        docs: ["可在上方反算器输入单电池重量与每箱数量，或直接在下方手动填写单件电池净重（不含设备与外箱）。"],
        marks: ["输入有效净重后自动生成包装与标签清单。"],
        ops: ["注意区分“单件货物毛重”与“单件内电池净重”，IATA 限重均指电池本身净重。"],
        warn: ""
      };
    }

    var m = CHEM_META[chem];
    var isMetal = chem === "li_metal";
    var isNa = chem === "na_ion";
    var isLiIon = chem === "li_ion";
    var isLargeRating = rating === "large";
    var isTiny = !isMetal && rating === "tiny";

    // Over 35kg absolute conventional ceiling
    if (netKg > 35) {
      var unOver = pack === "alone" ? m.unAlone : m.unEquip;
      var piOver = pack === "alone" ? m.piAlone : (pack === "with_eq" ? m.piWith : m.piIn);
      return {
        level: "stop",
        verdict: "超过常规单件 35 kg 上限（需 A99 政府特批或拆箱）",
        code: unOver + " · " + piOver + " · 单件超 35 kg",
        un: unOver,
        pi: piOver,
        section: "超限（需 SP A99）",
        imp: pack === "alone" ? m.impAlone : m.impSec1,
        pax: "禁运（Forbidden）",
        cao: "常规禁运（当前 " + fmtKgPrecise(netKg, 35) + " > 35 kg，须始发国+航司国 A99 书面特批）",
        socSummary: isMetal ? "锂金属一次电池无 SoC 限制" : "需同步满足对应 SoC ≤ 30% 要求",
        docs: [
          "IATA DGR 常规 CAO 全货机单件电池净重天花板为 35 kg",
          "超 35 kg 须提前联系愿意承运的全货机航司，由始发国与航司所属国主管当局出具 Special Provision A99 特批（部分目的国亦需批文）"
        ],
        marks: ["须严格按 A99 批文指定的 UN 规格包装与 CAO 标签执行"],
        ops: [
          "优先评估是否可拆箱分装，把每件电池净重压回 ≤ 35 kg（或 ≤ 10kg / ≤ 5kg / ≤ 2.5kg）",
          "若为不可拆分的整块动力电池包或大型储能模块，建议改走专业 DG 货机专案或海运危柜"
        ],
        warn: "常规代理无权直接按普通 DG 订舱超 35 kg 单件电池，务必先拆箱或走 A99 特批。"
      };
    }

    // Check spare sets overflow for packed with equipment
    if (pack === "with_eq" && !spareOk) {
      return {
        level: "stop",
        verdict: "配套备用电池数量超规（禁止全箱按配套申报）",
        code: m.unEquip + " · " + m.piWith + " 备电超限",
        un: m.unEquip + " / " + m.unAlone,
        pi: m.piWith + " + " + m.piAlone,
        section: "需拆分申报",
        imp: m.impAlone,
        pax: "禁运（超额备电须剥离）",
        cao: "须将超额备电拆出按纯电池 " + m.piAlone + " 走 CAO 全货机",
        socSummary: isMetal ? "锂金属无 SoC 限制" : (isLiIon ? "PI965 / PI966 均强制 SoC ≤ 30%" : "PI976 强制 SoC ≤ 30%"),
        docs: [
          "IATA DGR 明确规定：" + m.piWith + " 每箱电池数量不得超过驱动同箱设备所需数量 + 最多 2 套备用电池",
          "仅带充电线/电源适配器而无主机设备时，也不能按 " + m.piWith + " 申报，必须整批按纯电池 " + m.piAlone + " 走 CAO"
        ],
        marks: ["将合规配套部分与超额纯电池分开装箱，分别贴标申报"],
        ops: [
          "让工厂把超出“主机所需 + 2 套备用”的多余电池单独拿出装箱，单独按 " + m.unAlone + " " + m.piAlone + " 走全货机",
          "切勿把多出来的纯电池塞进设备箱里企图蹭客机腹舱，安检 X 光机查出即判定瞒报"
        ],
        warn: "高频踩坑：配件箱里多塞几块备用电池，会让整票合规配套货变成违规纯电池！"
      };
    }

    // ============ CASE 1: STANDALONE BATTERIES (PI965 / PI968 / PI976) ============
    if (pack === "alone") {
      // SoC check for Li-ion PI965 and Na-ion PI976 (both mandatory <= 30%)
      if (!isMetal && soc === "gt30") {
        return {
          level: "stop",
          verdict: "触碰 SoC ≤ 30% 强制红线（当前电量禁运）",
          code: m.unAlone + " · " + m.piAlone + " · SoC 超标",
          un: m.unAlone,
          pi: m.piAlone,
          section: "禁运（需放电或 SP A331）",
          imp: m.impAlone,
          pax: "禁运（纯电池客机禁运）",
          cao: "当前电量禁运（必须放电至 ≤ 30%，或申请始发国+航司国 SP A331 特批）",
          socSummary: "强制 SoC ≤ 30%（当前 > 30%，不合规）",
          docs: [
            "IATA DGR 第 67 版强制要求：" + m.unAlone + "（" + m.piAlone + "）出运荷电状态不得超过额定容量的 30%",
            "商业实操极少申请 A331 双国特批，标准处理为通知工厂放电至 ≤ 30% 后重新交货"
          ],
          marks: ["放电至 ≤ 30% 后再按 " + m.piAlone + " 要求贴 Class 9A + CAO 等标签"],
          ops: [
            "报价与接单前必须书面确认工厂具备控电至 30% 以下的能力，避免货到机场被退仓"
          ],
          warn: "纯电池（" + m.piAlone + "）既不能上客机，也不能超 30% 电量上货机。"
        };
      }

      var socWarnAlone = "";
      if (!isMetal && soc === "unk") {
        socWarnAlone = "必须补问客户：" + m.piAlone + " 强制要求荷电状态 SoC ≤ 30%，客户书面确认前切勿直接拍板收货！";
      }

      // Sodium-ion PI976 has NO Section IA/IB! Always fully regulated UN packaging CAO <= 35kg
      if (isNa) {
        return {
          level: "cao",
          verdict: "必须走 CAO 全货机（客机禁运 · PI976 无 IB 分档）",
          code: "UN3551 · PI976（全套 DG，无 Section IB）· IMP: RBI",
          un: "UN3551",
          pi: "PI976",
          section: "无分档（全套 DG）",
          imp: "RBI",
          pax: "禁运（Forbidden，除非极罕见 A201/A334 政府特批）",
          cao: "允许（单件电池净重 ≤ 35 kg，当前 " + fmtKgPrecise(netKg, 35) + "）",
          socSummary: soc === "le30" ? "强制 SoC ≤ 30%（已符合）" : "强制 SoC ≤ 30%（待客户确认）",
          docs: [
            "必须提交全套危险品申报单（DGD）+ NOTOC，运单注明 Dangerous Goods as per associated DGD - CAO",
            "必须具备 UN38.3 测试概要 + 航司认可空运鉴定报告 + UN 包装性能单（危包证）",
            "2026 强制：SoC ≤ 30%；2025-12-31 后生产的钠离子电池外壳须标注 Wh 额定能量"
          ],
          marks: [
            "强制使用 UN 规格外包装（PG II 标准），无论电芯/电池 Wh 大小均无 Section IB 豁免！",
            "贴 Class 9A 电池危险品标 + CAO 仅限货机标（注意：PI976 禁止贴锂/钠电池操作标！）",
            "外箱标注：UN3551 + Sodium ion batteries + 电池净重 + 收发货人完整名称地址"
          ],
          ops: [
            "⚠️ 关键排雷：与锂电不同，钠离子纯电池 PI976 不设 Section IB，哪怕小电芯 ≤20Wh 也必须用 UN 规格箱做全套 DG！",
            "禁与 1 类（除 1.4S）、2.1、3、4.1、5.1 类危险品装在同一外箱或 Overpack 中",
            "提前核实全货机航司是否已开通 UN3551 钠离子电池收运资质（部分航司系统尚未开放钠电代码）"
          ],
          warn: socWarnAlone || "确认电池为“有机电解液”钠离子电池（UN3551）；若为水系碱性电解液须改按 UN2795 处理。"
        };
      }

      // Lithium-ion (PI965) & Lithium-metal (PI968): IB vs IA
      var isIB = (!isLargeRating && netKg <= m.ibLimit);
      var secName = isIB ? "Section IB" : "Section IA";
      var canSplitToIB = (!isLargeRating && netKg > m.ibLimit);

      var docsAlone = [
        "必须提交全套危险品申报单（DGD）+ NOTOC，运单注明 Dangerous Goods as per associated DGD - CAO",
        "UN38.3 测试概要 + 航司认可空运鉴定报告（国内口岸起运必备）" + (isIB ? "（不强制 UN 规格箱，须能提供 1.2m 跌落与 3m 堆码能力说明）" : " + UN 包装性能单（危包证）"),
        isMetal
          ? "锂金属一次电池无 SoC 电量限制；外箱须符合严密防短路与端子绝缘保护"
          : "2026 强制：SoC ≤ 30%（发货人签署 DGD 即承担合规法律责任）"
      ];

      var marksAlone = isIB
        ? [
            "贴三标：Class 9A 锂电池危险品标 + CAO 仅限货机标 + 锂电池操作标（标 " + m.unAlone + "）",
            "外箱标注：" + m.unAlone + " + " + m.psnAlone + " + 电池净重 + 收发货人完整名称地址",
            "包装要求：坚固外包装，须通过 1.2m 跌落测试及 3m 堆码（24h）能力（不强制 UN 规格箱）"
          ]
        : [
            "贴两标：Class 9A 锂电池危险品标 + CAO 仅限货机标（注意：Section IA 禁止贴锂电池操作标！）",
            "强制使用 UN 规格外包装（PG II 性能标准）",
            "外箱标注：" + m.unAlone + " + " + m.psnAlone + " + 电池净重 + 收发货人完整名称地址"
          ];

      var opsAlone = [
        "纯电池客机绝对禁运，只能配全货机（Freighter）；严禁误订客机腹舱或客机联程二程",
        "禁与 1 类（除 1.4S）、2.1、3、4.1、5.1 类危险品同箱或装在同一 Overpack 中",
        "报价前核实：DG 申报费、锂电抬头费/香港验电费、以及起运港/中转站/目的港是否接收 " + m.impAlone
      ];

      if (canSplitToIB) {
        opsAlone.unshift(
          "💡 包装降级提示：单体规格符合小档（" + m.smallDesc + "），仅因单件电池净重 " + fmtKgPrecise(netKg, m.ibLimit) + " 超过 " + m.ibLimit + " kg 被迫升为 Section IA（须 UN 危包箱）。若拆箱把单件净重控在 ≤ " + m.ibLimit + " kg，可降回 Section IB 免用 UN 规格箱！"
        );
      }
      if (isMetal) {
        opsAlone.push("⚠️ 锂金属特别注意：PI968 Section IB 单件上限仅 2.5 kg（远低于锂离子 10 kg），极易因装满一箱直接超限触发 UN 规格箱！");
      }

      return {
        level: "cao",
        verdict: "必须走 CAO 全货机（客机法定禁运）",
        code: m.unAlone + " · " + m.piAlone + " " + secName + " · IMP: " + m.impAlone,
        un: m.unAlone,
        pi: m.piAlone,
        section: secName,
        imp: m.impAlone,
        pax: "禁运（Forbidden，商业常规无客机通道）",
        cao: "允许（" + secName + " 单件电池净重上限 " + (isIB ? m.ibLimit : 35) + " kg，当前 " + fmtKgPrecise(netKg, isIB ? m.ibLimit : m.ibLimit) + "）",
        socSummary: isMetal
          ? "锂金属一次电池不适用 SoC 30% 限制"
          : (soc === "le30" ? "强制 SoC ≤ 30%（已符合）" : "强制 SoC ≤ 30%（待客户确认）"),
        docs: docsAlone,
        marks: marksAlone,
        ops: opsAlone,
        warn: socWarnAlone || (isMetal && isIB
          ? "锂金属纯电池（PI968）实操比锂离子更严，许多全货机航司对 RBM 有额外单机限重或禁运清单，订舱前务必逐班单询！"
          : "纯电池 / 充电宝无客机选项，报价直接按全货机 DG（" + m.impAlone + "）渠道测算。")
      };
    }

    // ============ CASE 2 & 3: PACKED WITH EQUIPMENT / CONTAINED IN EQUIPMENT ============
    var isWith = pack === "with_eq";
    var piEq = isWith ? m.piWith : m.piIn;
    var psnEq = isWith ? m.psnWith : m.psnIn;
    var overPaxWeight = netKg > 5;
    var isSec1 = isLargeRating || overPaxWeight; // >5kg forces Section I even if small rating
    var secEq = isSec1 ? "Section I" : "Section II";
    var impEq = isSec1 ? m.impSec1 : m.impSec2;

    // 2026 SoC hard check specifically for Li-ion PI966!
    // IATA 2026 DGR 67th Ed:
    // - PI966 Section I: ALL mandatory SoC <= 30%
    // - PI966 Section II: > 2.7 Wh mandatory SoC <= 30% (if >30%, must go Section I + A331 State Approval)
    var socMandatoryEq = isLiIon && isWith && (isSec1 || !isTiny);
    if (socMandatoryEq && soc === "gt30") {
      return {
        level: "stop",
        verdict: "触碰 2026 新规 PI966 SoC ≤ 30% 强制红线",
        code: "UN3481 · PI966 " + secEq + " · SoC 超标禁运",
        un: "UN3481",
        pi: "PI966",
        section: secEq + "（当前电量禁运）",
        imp: impEq,
        pax: "当前电量禁运（需先放电至 ≤ 30%）",
        cao: "当前电量禁运（放电至 ≤ 30%，或按 Section I 申请始发国+航司国 A331 特批）",
        socSummary: "2026-01-01 起强制 SoC ≤ 30%（当前 > 30% 违规）",
        docs: [
          "IATA DGR 第 67 版（2026-01-01 生效）新规：PI966 Section I 全部电池、以及 PI966 Section II 中 > 2.7Wh 的电池，强制 SoC ≤ 30%",
          "超 30% 不能按 Section II 出运，必须升级 Section I 且取得始发国 + 航司国 SP A331 双重特批",
          "商业实操标准动作：通知工厂先将电池放电至 ≤ 30% 再交货"
        ],
        marks: ["待工厂放电合规后，再按 PI966 " + secEq + " 正常贴标申报"],
        ops: [
          "这是 2026 年最容易卡货站安检的条款！许多老客户还以为只有纯电池限 30% 电量，务必提前发书面提醒",
          "若电芯与电池确实 ≤ 2.7Wh 且单件 ≤ 5kg，可改选“≤ 2.7Wh 极小档”适用 PI966 Section II 豁免"
        ],
        warn: "2026 最大变动：配套包装的锂离子电池（PI966）已从建议升级为强制 SoC ≤ 30%！"
      };
    }

    var socSummaryEq = "";
    var socWarnEq = "";
    if (isMetal) {
      socSummaryEq = "锂金属一次电池不适用 SoC 30% 限制";
    } else if (socMandatoryEq) {
      socSummaryEq = soc === "le30" ? "2026 强制 SoC ≤ 30%（已符合）" : "2026 强制 SoC ≤ 30%（待客户确认！）";
      if (soc === "unk") {
        socWarnEq = "必须补问客户：2026-01-01 起 PI966（" + (isSec1 ? "Section I 全部" : "Section II >2.7Wh") + "）强制 SoC ≤ 30%，未确认前不可接单！";
      }
    } else if (isLiIon && isWith && isTiny && !isSec1) {
      socSummaryEq = "≤ 2.7Wh 法定豁免强制 SoC 30%（建议仍控低电量）";
    } else if (isLiIon && !isWith) {
      socSummaryEq = "非强制；IATA 强烈建议 SoC ≤ 30% 或屏显 ≤ 25%";
      if (soc === "gt30" || soc === "unk") {
        socWarnEq = "提示：PI967（内置设备）2026 虽未强制 SoC ≤ 30%，但 IATA 强烈建议 ≤30%（屏显 ≤25%），订舱前仍须确认航司无自加限制。";
      }
    } else if (isNa) {
      socSummaryEq = "2026 法规未强制；IATA 建议 SoC ≤ 30%";
      if (soc === "gt30" || soc === "unk") {
        socWarnEq = "提示：钠离子 " + piEq + " 虽暂未强制 SoC ≤ 30%，但建议按 ≤30% 控电并提前核实航司是否开放 UN3552 收运。";
      }
    }

    // Subcase A: Over 5kg -> Forced CAO + Section I
    if (overPaxWeight) {
      var needUnPkg = isWith; // PI966/969/977 Sec I requires UN spec packaging; PI967/970/978 Sec I does NOT!
      var opsOver5 = [
        "单件电池净重 " + fmtKgPrecise(netKg, 5) + " 超过客机 5 kg 红线，必须走全货机（CAO）并按 Section I 做全套 9 类 DG！",
        "核实全货机直达或全货机中转链路，避免头程货机、二程客机无法承接 CAO 货物"
      ];
      if (!isLargeRating) {
        opsOver5.unshift(
          "💡 省钱拆箱招：该电池单体规格其实满足小档（" + m.smallDesc + "），只是单箱装太重超过了 5 kg 才被迫升级 Section I + CAO！只要把每箱电池净重拆箱压到 ≤ 5 kg，即可降回 Section II（" + m.impSec2 + "）走客机，免 DGD 且省下大笔 DG 费用！"
        );
      }
      if (isNa) {
        opsOver5.push("钠离子 UN3552 为近年新增条目，订舱前务必向航司确认其系统及操作手册已支持 UN3552。");
      }

      return {
        level: "cao",
        verdict: "必须走 CAO 全货机（单件电池净重超 5 kg 客机红线）",
        code: m.unEquip + " · " + piEq + " Section I · IMP: " + impEq + "（CAO）",
        un: m.unEquip,
        pi: piEq,
        section: "Section I（CAO）",
        imp: impEq,
        pax: "禁运（当前 " + fmtKgPrecise(netKg, 5) + " > 客机 5 kg 上限）",
        cao: "允许（单件电池净重 ≤ 35 kg，当前 " + fmtKgPrecise(netKg, 35) + "）",
        socSummary: socSummaryEq,
        docs: [
          "必须提交全套危险品申报单（DGD）+ NOTOC（哪怕单体 Wh/锂含量小，超 5kg 也严禁走 Section II！）",
          "UN38.3 测试概要 + 航司认可空运鉴定报告" + (needUnPkg ? " + UN 包装性能单（危包证）" : "（内置设备 Section I 不强制 UN 规格箱，但须坚固刚性外包装）"),
          socSummaryEq
        ],
        marks: [
          "贴两标：Class 9A 电池危险品标 + CAO 仅限货机标（注意：Section I 禁止贴电池操作标！）",
          needUnPkg
            ? "强制使用 UN 规格外包装（PG II 标准），电池须防短路且不超设备所需 + 2 套备用"
            : "坚固刚性外包装（不强制 UN 箱），必须采取防意外启动措施（保护开关/锁止/隔离）",
          "外箱标注：" + m.unEquip + " + " + psnEq + " + 电池净重 + 收发货人完整名称地址"
        ],
        ops: opsOver5,
        warn: socWarnEq || (!isLargeRating
          ? "重点检查：很多客户一箱装太多台设备导致电池净重 > 5 kg，用上方反算器核出拆箱方案往往能立省大半费用。"
          : "大容量 + 超 5 kg = 正式全货机 9 类 DG，按货机 DG 成本及资质链路报价。")
      };
    }

    // Subcase B: <= 5kg AND Large rating -> Section I (PAX legally permitted, but Full DG!)
    if (isSec1) {
      var needUnPkgPax = isWith;
      return {
        level: "pax_caution",
        verdict: "法定可走客机 PAX，但属全套 9 类 DG（实操多需核航司或转货机）",
        code: m.unEquip + " · " + piEq + " Section I · IMP: " + impEq,
        un: m.unEquip,
        pi: piEq,
        section: "Section I（全套 DG）",
        imp: impEq,
        pax: "法定允许（单件电池净重 ≤ 5 kg，当前 " + fmtKgPrecise(netKg, 5) + "）",
        cao: "允许（单件电池净重 ≤ 35 kg；许多航司仅用全货机承运 " + impEq + "）",
        socSummary: socSummaryEq,
        docs: [
          "必须提交全套危险品申报单（DGD）+ NOTOC（切勿误按免 DGD 普货带电报价！）",
          "UN38.3 测试概要 + 航司认可空运鉴定报告" + (needUnPkgPax ? " + UN 包装性能单（危包证）" : "（内置 Section I 不强制 UN 箱，须坚固刚性外包装）"),
          socSummaryEq
        ],
        marks: [
          "贴 Class 9A 电池危险品标（注意：Section I 禁止贴电池操作标！）",
          "走客机时不贴 CAO 标；若最终配全货机且航司按 CAO 接收，再依航司要求执行",
          needUnPkgPax
            ? "强制使用 UN 规格外包装（PG II 标准），不超设备所需 + 2 套备用"
            : "坚固刚性外包装（不强制 UN 箱）+ 严格防意外启动保护",
          "外箱标注：" + m.unEquip + " + " + psnEq + " + 电池净重 + 收发货人完整名称地址"
        ],
        ops: [
          "⚠️ 实操高频坑：虽然 IATA 允许 ≤ 5 kg 的 " + piEq + " Section I 上客机，但大量客机航司拒收 9 类 DG（" + impEq + "），实操常需转全货机或指定收 DG 的宽体客机！",
          "订舱前必问航司/总代一句：“" + m.unEquip + " " + piEq + " Section I（" + impEq + "）单件 " + fmtKgPrecise(netKg, 5) + "，客机腹舱接不接？”",
          isNa ? "提前核实承运航司是否已开放 UN3552 钠离子电池 DG 接收资质。" : "核实起运港货站 DG 交仓窗口、鉴定机构白名单及中转二程（窄体机常拒收 RLI/RLM）。"
        ],
        warn: socWarnEq || "单体超过 " + (isMetal ? "1g/2g" : "20Wh/100Wh") + " 即为正式 9 类 DG，就算单箱电池只有 2 kg 也必须做 DGD 并收 DG 申报费！"
      };
    }

    // Subcase C: <= 5kg AND Small rating -> Section II (PAX permitted, non-DGD)
    var exemptActive = (!isWith && inEqExempt);
    var awbLine = m.awbWord + " in compliance with Section II of " + piEq;

    var docsSec2 = [
      "免填危险品申报单（免 DGD），但仍受 IATA DGR Section II 监管",
      exemptActive
        ? "触发小件豁免（整票 ≤ 2 件且每件 ≤ 4 电芯或 ≤ 2 电池，或仅含内置纽扣电池）：可免填 AWB 合规声明与电池操作标（注意：4 电芯与 2 电池不可混搭折算，不可恶意拆单规避）"
        : "运单（AWB）品名/操作栏必须加注英文合规声明：" + awbLine,
      "国内口岸起运实操必备：航司认可机构当年有效《空运鉴定报告》+ UN38.3 测试概要" + (isNa ? "（2026 起外壳亦须标 Wh）" : "")
    ];

    var marksSec2 = isWith
      ? [
          "必贴电池操作标（红斜杠边框，标明 " + m.unEquip + "；不可豁免）",
          "不贴 Class 9A 危险品标，也不贴 CAO 标",
          "坚固刚性外包装，整箱须具备 1.2m 跌落测试能力，电池防短路且不超设备所需 + 2 套备用"
        ]
      : [
          exemptActive
            ? "符合小件豁免条件：外箱可免贴电池操作标（如使用 Overpack 且超 2 件总托运，则须补标）"
            : "外箱必贴电池操作标（红斜杠边框，标明 " + m.unEquip + "）",
          "不贴 Class 9A 危险品标，也不贴 CAO 标",
          "坚固刚性外包装（内置 Section II 无 1.2m 跌落强制要求；纯纽扣电池大件须满足 3m 堆码），设备须防意外启动"
        ];

    var opsSec2 = [
      "客机腹舱最容易落地的常规带电档位（" + impEq + "），但法定允许不代表所有客机必接——需复核航司 Operator Variation 及中转支线窄体机政策",
      "国内机场（SZX/CAN/PVG/PEK 等）重点核对：鉴定机构是否在承运航司白名单内、是否需要指定理货（如国深航/南航/海航正本报告份数）；香港（HKG）核实航司验电费与声明",
      isNa ? "钠离子 UN3552 虽按 ELI 走，但部分航司尚未全面更新钠电收运名单，订舱前务必单询确认。" : "严守单件电池净重 ≤ 5 kg 红线，哪怕多装 0.2 kg 也会直接把整票打成 Section I 全货机 DG！"
    ];

    return {
      level: "pax",
      verdict: "法定可走客机 PAX（亦可走全货机 · 免 DGD）",
      code: m.unEquip + " · " + piEq + " Section II · IMP: " + impEq,
      un: m.unEquip,
      pi: piEq,
      section: "Section II（免 DGD）",
      imp: impEq,
      pax: "允许（单件电池净重 ≤ 5 kg，当前 " + fmtKgPrecise(netKg, 5) + "）",
      cao: "允许（单件电池净重 ≤ 5 kg）",
      socSummary: socSummaryEq,
      docs: docsSec2,
      marks: marksSec2,
      ops: opsSec2,
      warn: socWarnEq || (exemptActive
        ? "注意：免贴标豁免按“整票托运（Consignment）”计 ≤ 2 件，严禁把 10 箱货拆成 5 票分单企图逃避贴标！"
        : "合规且成本最优的客机带电档位，报价前核实承运航司对 " + impEq + " 的实时政策即可锁舱。")
    };
  }

  // Expose pure evaluator for Node unit tests
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { evaluateBattery: evaluateBattery, CHEM_META: CHEM_META, PRESETS: PRESETS };
    return;
  }
  if (typeof window !== "undefined") {
    window.__BATTERY_CHECK__ = { evaluateBattery: evaluateBattery, CHEM_META: CHEM_META, PRESETS: PRESETS };
  }

  // ===================== BROWSER UI CONTROLLER =====================
  var state = {
    chem: "li_ion",
    pack: "alone",
    rating: "small",
    netKg: 7.4,
    soc: "le30",
    un383: "ok",
    spareOk: true,
    inEqExempt: false,
    autoSync: true,
    whKind: ""
  };

  function $(id) { return document.getElementById(id); }

  function setActiveBtn(groupId, val) {
    var g = $(groupId);
    if (!g) return;
    g.querySelectorAll("[data-val]").forEach(function (btn) {
      var active = btn.getAttribute("data-val") === String(val);
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function updateDynamicLabels() {
    var isMetal = state.chem === "li_metal";
    var isExclude = state.chem === "exclude";
    var isWith = state.pack === "with_eq";
    var isIn = state.pack === "in_eq";

    // Update rating button text based on chem
    var rTiny = $("btn-rating-tiny");
    var rSmall = $("btn-rating-small");
    var rLarge = $("btn-rating-large");
    var rTitle = $("rating-step-title");

    if (isMetal) {
      if (rTitle) rTitle.textContent = "单体锂金属含量（g）";
      if (rTiny) rTiny.hidden = true;
      if (state.rating === "tiny") state.rating = "small";
      if (rSmall) rSmall.innerHTML = "电芯 ≤ 1g 且 电池 ≤ 2g<small>小锂含量档（IB / Section II 候选）</small>";
      if (rLarge) rLarge.innerHTML = "电芯 &gt; 1g 或 电池 &gt; 2g<small>大锂含量档（IA / Section I 全套 DG）</small>";
    } else {
      if (rTitle) rTitle.textContent = "单体额定能量（Wh）";
      if (rTiny) {
        rTiny.hidden = !(state.chem === "li_ion" && state.pack === "with_eq");
        if (rTiny.hidden && state.rating === "tiny") state.rating = "small";
      }
      if (rSmall) {
        rSmall.innerHTML = (state.chem === "li_ion" && state.pack === "with_eq")
          ? "2.7Wh &lt; 单体 ≤ 20Wh(芯) / 100Wh(池)<small>PI966 II 适用 2026 强制 SoC ≤ 30%</small>"
          : "电芯 ≤ 20Wh 且 电池 ≤ 100Wh<small>中小容量档（IB / Section II 候选）</small>";
      }
      if (rLarge) rLarge.innerHTML = "电芯 &gt; 20Wh 或 电池 &gt; 100Wh<small>大容量档（IA / Section I 全套 DG）</small>";
    }
    setActiveBtn("q-rating", state.rating);

    // Update pack button subtitles dynamically
    var m = CHEM_META[state.chem] || CHEM_META.li_ion;
    var pAlone = $("btn-pack-alone");
    var pWith = $("btn-pack-with");
    var pIn = $("btn-pack-in");
    if (pAlone) {
      pAlone.innerHTML = isMetal
        ? "纯电池 / 电池组（单独包装）<small>UN3090 · PI968（IB 限 2.5kg · 全 CAO）</small>"
        : (state.chem === "na_ion"
          ? "纯电池 / 电池组（单独包装）<small>UN3551 · PI976（无 IB 分档 · 全 CAO）</small>"
          : "纯电池 / 电池组 / 充电宝<small>UN3480 · PI965（IB 限 10kg · 全 CAO）</small>");
    }
    if (pWith) {
      pWith.innerHTML = "配套包装（与设备同箱，未装入）<small>" + m.unEquip + " · " + m.piWith + "（≤5kg 客机 / &gt;5kg CAO）</small>";
    }
    if (pIn) {
      pIn.innerHTML = "内置电池（已安装在设备内）<small>" + m.unEquip + " · " + m.piIn + "（≤5kg 客机 / &gt;5kg CAO）</small>";
    }

    // Mute steps 2 & 3 when special excluded category is active
    var stepPackCard = $("step-pack-card");
    var stepRatingCard = $("step-rating-card");
    if (stepPackCard) stepPackCard.classList.toggle("is-muted-block", isExclude);
    if (stepRatingCard) stepRatingCard.classList.toggle("is-muted-block", isExclude);

    // SoC box state for Li-metal
    var socCard = $("soc-block");
    var socMetalNote = $("soc-metal-note");
    if (socCard && socMetalNote) {
      socCard.classList.toggle("is-muted-block", isMetal || isExclude);
      socMetalNote.hidden = !isMetal;
    }

    // Contextual extra switches
    var spareWrap = $("spare-check-wrap");
    if (spareWrap) spareWrap.hidden = !isWith || isExclude;

    var exemptWrap = $("exempt-check-wrap");
    if (exemptWrap) {
      exemptWrap.hidden = !isIn || isExclude || state.rating === "large" || state.netKg > 5;
    }

    // Weight quick chips highlight
    document.querySelectorAll(".bc-wt-chip").forEach(function (chip) {
      var v = Number(chip.getAttribute("data-kg"));
      chip.classList.toggle("is-active", Math.abs(v - state.netKg) < 0.001);
    });
  }

  function updateCalculator() {
    var cellWt = Number($("calc-cell-wt").value);
    var wtUnit = $("calc-wt-unit").value;
    var rawCells = String($("calc-cells-per-unit").value || "").trim();
    var rawUnits = String($("calc-units-per-box").value || "").trim();
    var rawBoxes = String($("calc-total-boxes").value || "").trim();
    var cellsPerUnit = Number(rawCells);
    var unitsPerBox = Number(rawUnits);
    var totalBoxes = rawBoxes === "" ? NaN : Number(rawBoxes);

    var cellsValid = rawCells !== "" && Number.isInteger(cellsPerUnit) && cellsPerUnit >= 1;
    var unitsValid = rawUnits !== "" && Number.isInteger(unitsPerBox) && unitsPerBox >= 1;
    var totalBoxesEmpty = rawBoxes === "";
    var totalBoxesValid = !totalBoxesEmpty && Number.isInteger(totalBoxes) && totalBoxes >= 1;
    var hasDiscreteDecimalErr =
      (rawCells !== "" && (!Number.isInteger(cellsPerUnit) || cellsPerUnit < 1)) ||
      (rawUnits !== "" && (!Number.isInteger(unitsPerBox) || unitsPerBox < 1)) ||
      (!totalBoxesEmpty && (!Number.isInteger(totalBoxes) || totalBoxes < 1));

    var valid = Number.isFinite(cellWt) && cellWt > 0 && cellsValid && unitsValid;
    var perCellKg = wtUnit === "g" ? cellWt / 1000 : cellWt;
    var perUnitKg = perCellKg * cellsPerUnit;
    var boxNetKg = perUnitKg * unitsPerBox;
    var totalNetKg = (valid && totalBoxesValid) ? boxNetKg * totalBoxes : NaN;

    $("out-box-net").textContent = valid ? (Math.round(boxNetKg * 1e6) / 1e6 + " kg") : "—";
    $("out-total-net").textContent = (valid && Number.isFinite(totalNetKg)) ? (fmtNum(totalNetKg, 2) + " kg") : "—";

    var isExclude = state.chem === "exclude";
    var meta = CHEM_META[state.chem];
    var alone = state.pack === "alone";
    var ibLim = alone && meta && meta.hasIB && state.rating !== "large" ? meta.ibLimit : null;
    var maxPax = valid && !alone ? Math.floor(5 / perUnitKg) : 0;
    var maxIB = valid && ibLim ? Math.floor(ibLim / perUnitKg) : 0;
    var maxCao = valid ? Math.floor(35 / perUnitKg) : 0;

    // First sync netKg if autoSync is enabled so evaluateBattery inspects exact current weight
    if (state.autoSync) {
      if (valid) {
        var exactNetKg = Math.round(boxNetKg * 1e9) / 1e9;
        state.netKg = exactNetKg;
        $("manual-net-kg").value = String(exactNetKg);
      } else {
        state.netKg = NaN;
        $("manual-net-kg").value = "";
      }
    }

    // Smart split box advice & blocking-rule pre-check (#01 & #03: distinguish non-weight regulatory blocks from weight-only exceedance!)
    var adviceEl = $("calc-split-advice");
    var simEval = valid ? evaluateBattery(Object.assign({}, state, { netKg: Math.round(boxNetKg * 1e9) / 1e9 })) : null;
    var manual = !state.autoSync;
    var socHardBlock = Boolean(
      state.soc === "gt30" && (
        (state.chem === "li_ion" && state.pack === "alone") ||
        (state.chem === "na_ion" && state.pack === "alone") ||
        (state.chem === "li_ion" && state.pack === "with_eq" && state.rating !== "tiny")
      )
    );
    var spareBlock = Boolean(state.pack === "with_eq" && !state.spareOk);
    var isNonWeightBlocked = Boolean(state.un383 === "no" || spareBlock || socHardBlock);
    var needsSocConfirm = Boolean(
      state.soc === "unk" && (
        (state.chem === "li_ion" && state.pack === "alone") ||
        (state.chem === "na_ion" && state.pack === "alone") ||
        (state.chem === "li_ion" && state.pack === "with_eq" && (state.rating !== "tiny" || state.netKg > 5))
      )
    );

    // 顶部三档单箱台数卡：纯电池客机一律显式标禁运（不按 5kg 误算台数）；同时保留 IB 10/2.5kg 与全货机 CAO 35kg 各自独立天花板及超重拆箱推算。
    var baseUnavailable = isExclude ? "需另行归类"
      : !valid ? "—"
      : state.un383 === "no" ? "无 UN38.3 禁运"
      : spareBlock ? "备用超限不适用"
      : socHardBlock ? "SoC > 30% 禁运"
      : manual ? "手动净重，未换算数量" : "";

    function capacityText(count, limitKg) {
      if (baseUnavailable) return baseUnavailable;
      return count > 0 ? (count + " 台/盒（" + fmtNum(count * perUnitKg, 2) + " kg）") : ("单台已超 " + limitKg + " kg");
    }

    if (isExclude || !valid || baseUnavailable) {
      $("out-max-pax-label").textContent = alone ? "客机 PAX" : "客机 PAX 单箱上限 (≤5kg)";
      $("out-max-pax").textContent = alone && !isExclude && state.un383 !== "no" ? "纯电池客机禁运" : (baseUnavailable || "—");
    } else if (alone) {
      $("out-max-pax-label").textContent = "客机 PAX";
      $("out-max-pax").textContent = "纯电池客机禁运";
    } else {
      var paxSec1TinySocBlock = Boolean(state.chem === "li_ion" && state.pack === "with_eq" && state.rating === "tiny" && state.soc === "gt30");
      $("out-max-pax-label").textContent = state.rating === "large"
        ? "客机 PAX / Sec I 上限 (≤5kg)"
        : "客机 PAX / Sec II 上限 (≤5kg)";
      $("out-max-pax").textContent = paxSec1TinySocBlock && maxPax <= 0
        ? "单台超 5kg 且 SoC>30%"
        : capacityText(maxPax, 5);
    }

    if (isExclude) {
      $("out-max-ib-label").textContent = "Section IB";
      $("out-max-ib").textContent = "需另行归类";
    } else if (!alone) {
      $("out-max-ib-label").textContent = "Section IB（仅纯电池）";
      $("out-max-ib").textContent = "不适用";
    } else if (state.chem === "na_ion") {
      $("out-max-ib-label").textContent = "PI976 钠电无 IB 分档";
      $("out-max-ib").textContent = "不适用（直走 UN 箱 ≤35kg）";
    } else if (state.rating === "large") {
      $("out-max-ib-label").textContent = meta.piAlone + " Section IB";
      $("out-max-ib").textContent = "超功率档须走 IA (≤35kg)";
    } else {
      $("out-max-ib-label").textContent = meta.piAlone + " IB 单箱上限 (≤" + ibLim + "kg)";
      $("out-max-ib").textContent = capacityText(maxIB, ibLim);
    }

    $("out-max-cao-label").textContent = isExclude
      ? "全货机 CAO"
      : (alone ? "全货机 CAO / UN箱上限 (≤35kg)" : "全货机 CAO / Sec I 上限 (≤35kg)");
    $("out-max-cao").textContent = (state.chem === "li_ion" && state.pack === "with_eq" && state.rating === "tiny" && state.soc === "gt30")
      ? "Sec I 须 SoC ≤ 30%"
      : capacityText(maxCao, 35);

    if (hasDiscreteDecimalErr) {
      adviceEl.classList.add("is-blocked");
      adviceEl.textContent = "输入提醒：每台含电池块数、每箱装机台数与总箱数均为离散数量，必须填写正整数（不可填 1.5 台或 2.5 箱等小数）；请修正后再核定重量与分档。";
      adviceEl.hidden = false;
    } else if (!valid || isExclude || manual) {
      adviceEl.classList.remove("is-blocked");
      adviceEl.hidden = true;
    } else if (isNonWeightBlocked || (state.chem === "li_ion" && state.pack === "with_eq" && state.rating === "tiny" && state.soc === "gt30" && boxNetKg > 5 && maxPax <= 0)) {
      adviceEl.classList.add("is-blocked");
      if (state.un383 === "no") {
        adviceEl.textContent = "禁运阻断提示：当前处于「无合格 UN38.3 报告 / 疑似受损缺陷召回」禁运状态，常规客机与全货机均禁止收运，拆箱减重不可绕过此红线（已停用拆箱建议）。";
      } else if (spareBlock) {
        adviceEl.textContent = "包装规则冲突提示：当前配套电池超过「驱动同箱设备所需 + 2 套备用」限制，不可按配套包装（PI966/969/977）分箱降级，须先把多余备用电池独立按纯电池 CAO 托运。";
      } else {
        adviceEl.textContent = "强制阻断提示：当前触发 2026 SoC > 30% 法定禁运红线，拆箱不能绕过电量上限；必须先将出厂荷电状态降至 SoC ≤ 30%（且持有合格 UN38.3），方可再评估拆箱方案。";
      }
      adviceEl.hidden = false;
    } else {
      adviceEl.classList.remove("is-blocked");
      var preCondSuffix = needsSocConfirm ? "（前提：须先核实出厂 SoC ≤ 30% 且持有合格 UN38.3）" : "";
      var msgs = [];
      if (boxNetKg > 35) {
        if (maxCao > 0) {
          var totalUCao = totalBoxesValid ? unitsPerBox * totalBoxes : unitsPerBox;
          var newBCao = Math.ceil(totalUCao / maxCao);
          msgs.push(
            "超限拆箱预警：当前单箱电池净重 " + fmtKgPrecise(boxNetKg, 35) + " 已超常规全货机 35 kg 上限。建议减装至每箱 ≤ " + maxCao + " 台/盒（" + fmtNum(maxCao * perUnitKg, 2) + " kg" +
            (totalBoxesValid ? "，整票拆为 " + newBCao + " 箱" : "") +
            "），避免办理 A99 当局特批" + preCondSuffix + "。"
          );
        } else {
          adviceEl.classList.add("is-blocked");
          msgs.push("单台超重提示：单台/单件电池净重 " + fmtKgPrecise(perUnitKg, 35) + " 已超过全货机常规 35 kg 上限，无法靠常规分箱降重，须申请始发国与运营人所在地当局 A99 书面特批。");
        }
      } else if ((state.pack === "with_eq" || state.pack === "in_eq") && boxNetKg > 5 && state.rating !== "large" && maxPax > 0) {
        var totalUnits = totalBoxesValid ? unitsPerBox * totalBoxes : unitsPerBox;
        var newBoxes = Math.ceil(totalUnits / maxPax);
        msgs.push(
          "拆箱降级建议：当前每箱电池净重 " + fmtKgPrecise(boxNetKg, 5) + "（超客机 5 kg 线）。若改为每箱最多装 " + maxPax + " 台（单箱电池净重 " + fmtNum(maxPax * perUnitKg, 2) + " kg ≤ 5 kg）" +
          (totalBoxesValid ? "，整票由 " + totalBoxes + " 箱拆为 " + newBoxes + " 箱" : "") +
          "，在满足合规前提下即可从全货机 Section I 降回 Section II 走客机、免 DGD" + preCondSuffix + "。"
        );
      } else if (state.pack === "alone" && ibLim !== null && boxNetKg > ibLim && boxNetKg <= 35 && state.rating !== "large" && maxIB > 0) {
        var totalU2 = totalBoxesValid ? unitsPerBox * totalBoxes : unitsPerBox;
        var newB2 = Math.ceil(totalU2 / maxIB);
        msgs.push(
          "省 UN 规格箱建议：当前单箱纯电池 " + fmtKgPrecise(boxNetKg, ibLim) + "，超 " + (state.chem === "li_metal" ? "PI968" : "PI965") + " IB 上限（" + ibLim + " kg）被迫用 UN 规格箱。若改为每箱最多 " + maxIB + " 台/盒（" + fmtNum(maxIB * perUnitKg, 2) + " kg）" +
          (totalBoxesValid ? "，总箱数调整为 " + newB2 + " 箱" : "") +
          "，可走 Section IB 免 UN 危包箱" + preCondSuffix + "。"
        );
      }
      if (msgs.length) {
        adviceEl.textContent = msgs.join(" ");
        adviceEl.hidden = false;
      } else {
        adviceEl.hidden = true;
      }
    }
  }

  function syncWhKindButtons() {
    var wrap = $("wh-kind-wrap");
    if (!wrap) return;
    wrap.querySelectorAll("[data-wh-kind]").forEach(function (btn) {
      var active = btn.getAttribute("data-wh-kind") === state.whKind;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function updateWhHelper() {
    var v = Number($("wh-volt").value);
    var mah = Number($("wh-mah").value);
    var out = $("wh-result");
    var applyBtn = $("btn-apply-wh");
    var kindWrap = $("wh-kind-wrap");
    var chemBlocked = (state.chem === "li_metal" || state.chem === "exclude");
    if (v > 0 && mah > 0) {
      var wh = Math.round(((v * mah) / 1000) * 1e6) / 1e6;
      var whText = parseFloat(wh.toFixed(4)).toString();
      var tier = "";
      var targetRating = "";
      if (wh <= 2.7) {
        if (kindWrap) kindWrap.hidden = true;
        tier = "≤ 2.7 Wh（电芯/电池均属极小容量，PI966 II 免强制 SoC 30%）";
        targetRating = "tiny";
      } else if (wh <= 20) {
        if (kindWrap) kindWrap.hidden = true;
        tier = "≤ 20 Wh（单电芯与多芯电池组均在中小档）";
        targetRating = "small";
      } else if (wh <= 100) {
        if (kindWrap) {
          kindWrap.hidden = chemBlocked;
          syncWhKindButtons();
        }
        if (state.whKind === "cell") {
          tier = "20 ~ 100 Wh · 已选【单电芯】> 20 Wh → 大容量档（Section I / IA 全套 DG！）";
          targetRating = "large";
        } else if (state.whKind === "battery") {
          tier = "20 ~ 100 Wh · 已选【多芯电池组】≤ 100 Wh → 中小容量档";
          targetRating = "small";
        } else {
          tier = "20 ~ 100 Wh 分歧区间：请先选择右侧「单电芯」或「多芯电池组」后再套用";
          targetRating = "";
        }
      } else {
        if (kindWrap) kindWrap.hidden = true;
        tier = "> 100 Wh（超 100 Wh，电芯/电池均必走 Section IA / Section I 全套 DG！）";
        targetRating = "large";
      }
      out.textContent = whText + " Wh · " + tier;
      applyBtn.dataset.rating = targetRating;
      applyBtn.disabled = chemBlocked || !targetRating;
    } else {
      if (kindWrap) kindWrap.hidden = true;
      out.textContent = "输入电压（V）与容量（mAh）自动换算 Wh";
      applyBtn.dataset.rating = "";
      applyBtn.disabled = true;
    }
  }

  function renderResult() {
    updateDynamicLabels();
    var r = evaluateBattery(state);

    var badgeClass = r.level === "pax"
      ? "st-pax"
      : (r.level === "pax_caution" ? "st-warn" : (r.level === "cao" ? "st-cao" : "st-stop"));
    var badgePrefix = r.level === "pax"
      ? "客机 PAX"
      : (r.level === "pax_caution" ? "客机谨慎 / DG" : (r.level === "cao" ? "CAO 全货机" : "禁运 / 阻断"));

    $("res-badge").className = "bc-verdict-badge " + badgeClass;
    $("res-badge").textContent = badgePrefix + " · " + r.verdict;
    $("res-code").textContent = r.code;

    $("res-kpi-un").textContent = r.un;
    $("res-kpi-pi").textContent = r.pi + (r.section && r.section !== "—" ? " " + r.section : "");
    $("res-kpi-imp").textContent = r.imp;
    $("res-kpi-soc").textContent = r.socSummary || "—";

    $("res-pax-line").textContent = r.pax;
    $("res-cao-line").textContent = r.cao;

    function fillList(id, arr) {
      var ul = $(id);
      ul.textContent = "";
      (arr || []).forEach(function (item) {
        var li = document.createElement("li");
        li.textContent = item;
        ul.appendChild(li);
      });
    }
    fillList("res-docs", r.docs);
    fillList("res-marks", r.marks);
    fillList("res-ops", r.ops);

    var warnBox = $("res-warn");
    if (r.warn) {
      warnBox.textContent = r.warn;
      warnBox.hidden = false;
    } else {
      warnBox.hidden = true;
    }

    // Toggle Freighter route-hub link visibility when CAO is required or caution
    var routeLink = $("btn-goto-cao-routes");
    if (routeLink) {
      routeLink.href = (r.level === "cao" || r.level === "pax_caution")
        ? "routes.html#cargo=MAIN_DECK"
        : "routes.html";
      routeLink.textContent = (r.level === "cao" || r.level === "pax_caution")
        ? "去航线库筛全货机主舱航线 →"
        : "去全球航线库查直飞/中转 →";
    }

    // Prepare copyable text; disable copy when net weight is missing/invalid for standard battery checks
    var isPendingNetWt = (state.chem !== "exclude" && state.un383 !== "no" && !(Number.isFinite(state.netKg) && state.netKg > 0));
    var copyBtn = $("bc-copy-btn");
    if (isPendingNetWt) {
      if (copyBtn) {
        copyBtn.disabled = true;
        copyBtn.dataset.copyText = "";
      }
      if ($("bc-manual-copy")) $("bc-manual-copy").hidden = true;
    } else {
      var netDisplay = Math.round(state.netKg * 1e6) / 1e6;
      var netLine = (state.chem === "exclude" || state.un383 === "no" || !(Number.isFinite(state.netKg) && state.netKg > 0))
        ? ("2026 SoC 口径：" + r.socSummary)
        : ("单件电池净重：" + netDisplay + " kg｜2026 SoC 口径：" + r.socSummary);
      var copyText = [
        "【带电空运 PAX / CAO 自检结论】" + r.verdict,
        "归类与代码：" + r.code,
        netLine,
        "客机 PAX：" + r.pax,
        "全货机 CAO：" + r.cao,
        "文件核查：" + r.docs.join("；"),
        "包装与标签：" + r.marks.join("；"),
        "实操复核：" + r.ops.join("；"),
        "注：依据 IATA DGR 第 67 版（2026），法定允许不代表具体航司必收，订舱前请单核航司实时口径与鉴定机构白名单。"
      ].join("\n");
      if (copyBtn) {
        copyBtn.disabled = false;
        copyBtn.dataset.copyText = copyText;
      }
    }
  }

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    state.chem = p.chem;
    state.pack = p.pack;
    state.rating = p.rating;
    state.soc = p.soc;
    state.un383 = p.un383;
    state.spareOk = p.spareOk;
    state.inEqExempt = p.inEqExempt;
    state.autoSync = true;
    state.whKind = "";
    $("calc-auto-sync").checked = true;

    $("calc-cell-wt").value = p.calc.cellWt;
    $("calc-wt-unit").value = p.calc.wtUnit;
    $("calc-cells-per-unit").value = p.calc.cellsPerUnit;
    $("calc-units-per-box").value = p.calc.unitsPerBox;
    $("calc-total-boxes").value = p.calc.totalBoxes;
    $("wh-volt").value = p.calc.volt;
    $("wh-mah").value = p.calc.mah;

    setActiveBtn("q-chem", state.chem);
    setActiveBtn("q-pack", state.pack);
    setActiveBtn("q-soc", state.soc);
    setActiveBtn("q-un383", state.un383);
    $("chk-spare-ok").checked = state.spareOk;
    $("chk-in-eq-exempt").checked = state.inEqExempt;

    updateCalculator();
    updateWhHelper();
    renderResult();
  }

  function bindGroup(groupId, onPick) {
    var el = $(groupId);
    if (!el) return;
    el.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-val]");
      if (!btn) return;
      var val = btn.getAttribute("data-val");
      setActiveBtn(groupId, val);
      onPick(val);
    });
  }

  function init() {
    if (!$("q-chem")) return;

    bindGroup("q-chem", function (v) {
      state.chem = v;
      updateDynamicLabels();
      updateCalculator();
      updateWhHelper();
      renderResult();
    });
    bindGroup("q-pack", function (v) {
      state.pack = v;
      updateDynamicLabels();
      updateCalculator();
      renderResult();
    });
    bindGroup("q-rating", function (v) {
      state.rating = v;
      updateCalculator();
      renderResult();
    });
    bindGroup("q-soc", function (v) {
      state.soc = v;
      updateCalculator();
      renderResult();
    });
    bindGroup("q-un383", function (v) {
      state.un383 = v;
      updateCalculator();
      renderResult();
    });

    // Presets
    document.querySelectorAll("[data-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyPreset(btn.getAttribute("data-preset"));
      });
    });

    // Calculator inputs
    ["calc-cell-wt", "calc-wt-unit", "calc-cells-per-unit", "calc-units-per-box", "calc-total-boxes"].forEach(function (id) {
      $(id).addEventListener("input", function () {
        updateCalculator();
        renderResult();
      });
      $(id).addEventListener("change", function () {
        updateCalculator();
        renderResult();
      });
    });

    $("calc-auto-sync").addEventListener("change", function (e) {
      state.autoSync = e.target.checked;
      updateCalculator();
      renderResult();
    });

    // Manual net kg input
    $("manual-net-kg").addEventListener("input", function (e) {
      var val = Number(e.target.value);
      state.autoSync = false;
      $("calc-auto-sync").checked = false;
      state.netKg = val;
      updateCalculator();
      renderResult();
    });

    // Quick weight chips
    document.querySelectorAll(".bc-wt-chip").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var kg = Number(btn.getAttribute("data-kg"));
        state.autoSync = false;
        $("calc-auto-sync").checked = false;
        state.netKg = kg;
        $("manual-net-kg").value = kg;
        updateCalculator();
        renderResult();
      });
    });

    // Wh helper
    ["wh-volt", "wh-mah"].forEach(function (id) {
      $(id).addEventListener("input", updateWhHelper);
    });
    if ($("wh-kind-wrap")) {
      $("wh-kind-wrap").addEventListener("click", function (e) {
        var btn = e.target.closest("[data-wh-kind]");
        if (!btn) return;
        state.whKind = btn.getAttribute("data-wh-kind") || "";
        syncWhKindButtons();
        updateWhHelper();
      });
    }
    $("btn-apply-wh").addEventListener("click", function () {
      var r = $("btn-apply-wh").dataset.rating;
      if (!r) return;
      if (r === "tiny" && !(state.chem === "li_ion" && state.pack === "with_eq")) {
        r = "small";
      }
      state.rating = r;
      setActiveBtn("q-rating", r);
      updateCalculator();
      renderResult();
    });

    // Extra switches
    $("chk-spare-ok").addEventListener("change", function (e) {
      state.spareOk = e.target.checked;
      updateCalculator();
      renderResult();
    });
    $("chk-in-eq-exempt").addEventListener("change", function (e) {
      state.inEqExempt = e.target.checked;
      updateCalculator();
      renderResult();
    });

    // Copy button with manual fallback
    $("bc-copy-btn").addEventListener("click", function () {
      var btn = $("bc-copy-btn");
      var text = btn.dataset.copyText || "";
      if (btn.disabled || !text) return;
      var manualWrap = $("bc-manual-copy");
      var manualTa = $("bc-manual-ta");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          var orig = btn.textContent;
          btn.textContent = "已复制询舱口径 ✓";
          setTimeout(function () { btn.textContent = orig; }, 1600);
        }).catch(function () {
          manualTa.value = text;
          manualWrap.hidden = false;
          manualTa.focus();
          manualTa.select();
        });
      } else {
        manualTa.value = text;
        manualWrap.hidden = false;
        manualTa.focus();
        manualTa.select();
      }
    });

    $("bc-close-manual").addEventListener("click", function () {
      $("bc-manual-copy").hidden = true;
    });

    // Reference matrix filter
    document.querySelectorAll("[data-matrix-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var f = btn.getAttribute("data-matrix-filter");
        document.querySelectorAll("[data-matrix-filter]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
        document.querySelectorAll("#pi-matrix-body tr").forEach(function (tr) {
          var c = tr.getAttribute("data-chem");
          tr.hidden = (f !== "all" && c !== f);
        });
      });
    });

    // Default initial load
    applyPreset("powerbank");

    // Mobile site-nav right fade mask sync
    var nav = document.querySelector(".site-nav");
    if (nav && !nav.dataset.navReady) {
      nav.dataset.navReady = "1";
      var syncMask = function () {
        var atEnd = nav.scrollWidth <= nav.clientWidth + 3 || (nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4);
        nav.classList.toggle("is-at-end", atEnd);
      };
      nav.addEventListener("scroll", syncMask, { passive: true });
      window.addEventListener("resize", syncMask);
      var active = nav.querySelector('[aria-current="page"]');
      if (active && nav.scrollWidth > nav.clientWidth + 3) {
        nav.scrollLeft = Math.max(0, active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2);
      }
      syncMask();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
