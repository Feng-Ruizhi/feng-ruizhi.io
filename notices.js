(function () {
  "use strict";

  var statusLine = document.getElementById("notices-status-line");
  var pinnedBox = document.getElementById("notices-pinned");
  var tbody = document.getElementById("notices-table-body");
  var searchInput = document.getElementById("notice-search");
  var regionRadios = document.querySelectorAll('input[name="notice-region"]');

  var currentRegion = "";
  var currentQuery = "";

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildInquiryHref(item) {
    var params = new URLSearchParams();
    if (item.origin) params.set("origin", item.origin);
    if (item.dest) params.set("dest", item.dest);
    if (item.routeLabel) params.set("ref", item.routeLabel);
    return "inquiry.html?" + params.toString();
  }

  function render() {
    var data = window.NOTICES_DATA || { items: [] };

    if (statusLine && data.statusNote) {
      statusLine.textContent = "最近更新：" + (data.updatedAt || "待更新") + " · " + data.statusNote;
    }

    if (pinnedBox) {
      if (data.pinned && !currentQuery) {
        pinnedBox.hidden = false;
        pinnedBox.innerHTML =
          '<div class="pinned-notice-head">' +
            "<h3>" + esc(data.pinned.title) + "</h3>" +
            '<span class="pinned-notice-date">' + esc(data.pinned.scope) + " · " + esc(data.pinned.date) + "</span>" +
          "</div>" +
          "<p>" + esc(data.pinned.summary) + "</p>";
      } else {
        pinnedBox.hidden = true;
      }
    }

    if (!tbody) return;
    var q = currentQuery.trim().toLowerCase();
    var rows = (data.items || []).filter(function (item) {
      if (currentRegion && item.region !== currentRegion) return false;
      if (!q) return true;
      var hay = [item.region, item.origin, item.dest, item.routeLabel, item.spec, item.detail, item.state]
        .join(" ")
        .toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    if (!rows.length) {
      tbody.innerHTML =
        '<tr><td colspan="4" class="dispatch-empty">未匹配到对应公告条目，可直接点击下方「提交实单询价」按具体航点核实舱位。</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(function (item) {
      var statusCls = item.isTemplate ? "dispatch-status-cell is-template" : "dispatch-status-cell is-open";
      var routeQuery = item.dest ? "routes.html#q=" + encodeURIComponent(item.dest) : "routes.html";
      return (
        "<tr>" +
          '<td class="dispatch-scope">' + esc(item.region) + "<br>" + esc(item.date) + "</td>" +
          "<td>" +
            '<div class="dispatch-route">' + esc(item.routeLabel) + "</div>" +
            '<div class="dispatch-spec">' + esc(item.spec) + "</div>" +
          "</td>" +
          '<td class="dispatch-note">' + esc(item.detail) + "</td>" +
          '<td class="dispatch-action-cell">' +
            '<div class="' + statusCls + '">' + esc(item.state) + "</div>" +
            '<div><a class="inline-link" href="' + esc(buildInquiryHref(item)) + '">带此航线询价 →</a></div>' +
            '<div style="margin-top:4px;"><a class="inline-link" href="' + esc(routeQuery) + '">查航线库时刻 ↗</a></div>' +
          "</td>" +
        "</tr>"
      );
    }).join("");
  }

  regionRadios.forEach(function (radio) {
    radio.addEventListener("change", function () {
      if (radio.checked) {
        currentRegion = radio.value;
        render();
      }
    });
  });

  if (searchInput) {
    searchInput.addEventListener("input", function () {
      currentQuery = searchInput.value || "";
      render();
    });
  }

  render();
})();
