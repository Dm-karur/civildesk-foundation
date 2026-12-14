import html2pdf from 'html2pdf.js';
import * as XLSX from 'xlsx';

const PALETTE = [
  '#059669', // emerald-600
  '#2563eb', // blue-600
  '#7c3aed', // violet-600
  '#d97706', // amber-600
  '#e11d48', // rose-600
  '#0891b2', // cyan-600
  '#4f46e5', // indigo-600
  '#65a30d', // lime-600
];

const escHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatINR = (val) => {
  const num = Math.round(Number(val) || 0);
  return '₹' + num.toLocaleString('en-IN');
};

const formatDateShort = (dateStr) => {
  if (!dateStr) return '—';
  const clean = String(dateStr).split('T')[0].split(' ')[0];
  const parts = clean.split('-');
  if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
  return clean;
};

const formatAxisDate = (dateStr) => {
  if (!dateStr) return '';
  const clean = String(dateStr).split('T')[0].split(' ')[0];
  const parts = clean.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}`;
  return clean;
};

const formatCompactINR = (val) => {
  const n = Number(val) || 0;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${Math.round(n)}`;
};

function buildSubcontractorBarChartSvg(items, totalAmount) {
  const top = items.slice(0, 7);
  if (top.length === 0) {
    return `<div style="padding: 20px; text-align: center; color: #64748b; font-size: 11px;">No subcontractor spend data available for chart.</div>`;
  }
  const maxVal = Math.max(...top.map((d) => d.amount), 1);
  const rowHeight = 28;
  const svgHeight = top.length * rowHeight + 12;
  const labelWidth = 155;
  const barMaxWidth = 325;

  const bars = top
    .map((d, i) => {
      const y = i * rowHeight + 6;
      const barW = Math.max(4, Math.round((d.amount / maxVal) * barMaxWidth));
      const pct = totalAmount > 0 ? ((d.amount / totalAmount) * 100).toFixed(1) : '0.0';
      const color = PALETTE[i % PALETTE.length];
      const name = escHtml(d.name.length > 22 ? d.name.slice(0, 20) + '…' : d.name);

      return `
        <g>
          <text x="0" y="${y + 14}" font-size="10" font-weight="700" fill="#1e293b" font-family="Arial, sans-serif">${name}</text>
          <rect x="${labelWidth}" y="${y + 3}" width="${barMaxWidth}" height="15" rx="3" fill="#f1f5f9" />
          <rect x="${labelWidth}" y="${y + 3}" width="${barW}" height="15" rx="3" fill="${color}" />
          <text x="${labelWidth + barMaxWidth + 10}" y="${y + 14}" font-size="10" font-weight="800" fill="#0f172a" font-family="Courier New, monospace">${formatINR(d.amount)} (${pct}%)</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg width="640" height="${svgHeight}" viewBox="0 0 640 ${svgHeight}" xmlns="http://www.w3.org/2000/svg" style="display: block; width: 100%; height: auto;">
      ${bars}
    </svg>
  `;
}

function buildDateTrendChartSvg(dateItems) {
  const series = dateItems.slice(-14);
  if (series.length === 0) {
    return `<div style="padding: 20px; text-align: center; color: #64748b; font-size: 11px;">No date-wise trend data available.</div>`;
  }

  const width = 640;
  const height = 160;
  const padLeft = 50;
  const padRight = 14;
  const padTop = 20;
  const padBottom = 26;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const maxVal = Math.max(...series.map((d) => d.amount), 1);

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const y = padTop + chartH - ratio * chartH;
      const val = maxVal * ratio;
      return `
        <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
        <text x="${padLeft - 6}" y="${y + 3}" text-anchor="end" font-size="8.5" fill="#64748b" font-family="Courier New, monospace">${formatCompactINR(val)}</text>
      `;
    })
    .join('');

  const slotW = chartW / series.length;
  const barW = Math.min(28, Math.max(10, slotW * 0.56));

  const bars = series
    .map((d, i) => {
      const barH = Math.max(2, (d.amount / maxVal) * chartH);
      const x = padLeft + i * slotW + (slotW - barW) / 2;
      const y = padTop + chartH - barH;
      const lbl = formatAxisDate(d.date);
      return `
        <g>
          <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="3" fill="#2563eb" />
          <text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" font-size="8" font-weight="700" fill="#1e293b" font-family="Courier New, monospace">${formatCompactINR(d.amount)}</text>
          <text x="${x + barW / 2}" y="${height - 8}" text-anchor="middle" font-size="8.5" font-weight="600" fill="#475569" font-family="Arial, sans-serif">${lbl}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg width="640" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="display: block; width: 100%; height: auto;">
      ${gridLines}
      ${bars}
    </svg>
  `;
}

function buildTradeDonutSvg(tradeItems, totalAmount) {
  const top = tradeItems.slice(0, 6);
  if (top.length === 0 || totalAmount <= 0) {
    return `<div style="padding: 20px; text-align: center; color: #64748b; font-size: 11px;">No trade distribution data available.</div>`;
  }

  const cx = 75;
  const cy = 75;
  const r = 52;
  const strokeW = 22;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  const segments = top
    .map((d, i) => {
      const fraction = d.amount / totalAmount;
      const dashLen = fraction * circumference;
      const color = PALETTE[i % PALETTE.length];
      const seg = `
        <circle
          cx="${cx}"
          cy="${cy}"
          r="${r}"
          fill="transparent"
          stroke="${color}"
          stroke-width="${strokeW}"
          stroke-dasharray="${dashLen} ${circumference - dashLen}"
          stroke-dashoffset="${-offset}"
          transform="rotate(-90 ${cx} ${cy})"
        />
      `;
      offset += dashLen;
      return seg;
    })
    .join('');

  const legendRows = top
    .map((d, i) => {
      const pct = ((d.amount / totalAmount) * 100).toFixed(1);
      const color = PALETTE[i % PALETTE.length];
      return `
        <tr>
          <td style="padding: 4px 6px; vertical-align: middle;">
            <span style="display: inline-block; width: 9px; height: 9px; border-radius: 2px; background: ${color}; margin-right: 6px;"></span>
            <span style="font-weight: 700; color: #1e293b; font-size: 10px;">${escHtml(d.name)}</span>
          </td>
          <td style="padding: 4px 6px; text-align: right; font-family: Courier New, monospace; font-size: 10px; font-weight: 700; color: #0f172a;">${formatINR(d.amount)}</td>
          <td style="padding: 4px 6px; text-align: right; font-family: Courier New, monospace; font-size: 10px; font-weight: 700; color: #475569;">${pct}%</td>
        </tr>
      `;
    })
    .join('');

  return `
    <table style="width: 100%; border-collapse: collapse;">
      <tr>
        <td style="width: 165px; vertical-align: middle; text-align: center;">
          <svg width="150" height="150" viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg" style="display: block; margin: 0 auto;">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="transparent" stroke="#f1f5f9" stroke-width="${strokeW}" />
            ${segments}
            <text x="${cx}" y="${cy - 3}" text-anchor="middle" font-size="9" font-weight="700" fill="#64748b" font-family="Arial, sans-serif">TOTAL</text>
            <text x="${cx}" y="${cy + 11}" text-anchor="middle" font-size="11" font-weight="900" fill="#0f172a" font-family="Courier New, monospace">${formatCompactINR(totalAmount)}</text>
          </svg>
        </td>
        <td style="vertical-align: middle; padding-left: 12px;">
          <table style="width: 100%; border-collapse: collapse;">
            <thead>
              <tr style="border-bottom: 1.5px solid #cbd5e1;">
                <th style="text-align: left; padding: 4px 6px; font-size: 9px; color: #64748b; text-transform: uppercase;">Trade / Type</th>
                <th style="text-align: right; padding: 4px 6px; font-size: 9px; color: #64748b; text-transform: uppercase;">Amount</th>
                <th style="text-align: right; padding: 4px 6px; font-size: 9px; color: #64748b; text-transform: uppercase;">Share</th>
              </tr>
            </thead>
            <tbody>
              ${legendRows}
            </tbody>
          </table>
        </td>
      </tr>
    </table>
  `;
}

/**
 * Builds the complete Enterprise A4 HTML Report string.
 */
export function buildSubcontractorEnterpriseHtml({
  rows = [],
  fromDate = '',
  toDate = '',
  subcontractorLabel = 'All Subcontractors',
  siteLabel = 'All Sites / Projects',
}) {
  const list = Array.isArray(rows) ? rows : [];

  let totalAmount = 0;
  let totalMandays = 0;
  const subMap = new Map();
  const dateMap = new Map();
  const tradeMap = new Map();
  const itemMap = new Map();
  const siteSet = new Set();
  const clientSet = new Set();

  const sortedRows = [...list].sort((a, b) => {
    const da = String(a.date || a.wage_date || a.week_start || '');
    const db = String(b.date || b.wage_date || b.week_start || '');
    return db.localeCompare(da);
  });

  sortedRows.forEach((r) => {
    const amt = Number(r.amount ?? r.total_amount ?? r.gross_amount ?? r.net_payable ?? r.total_wo_value ?? 0) || 0;
    const mandays = Number(r.mandays ?? r.total_mandays ?? 0) || 0;
    const subName = String(r.contractor_name || r.subcontractor_name || 'Subcontractor').trim();
    const trade = String(r.trade_category || r.contractor_type_name || 'General').trim();
    const dateKey = String(r.date || r.wage_date || r.week_start || '').split('T')[0].split(' ')[0] || 'N/A';
    const siteName = String(r.site_name || r.project_name || 'Site').trim();
    const clientName = String(r.client_name || '').trim();

    totalAmount += amt;
    totalMandays += mandays;
    if (siteName) siteSet.add(siteName);
    if (clientName) clientSet.add(clientName);

    const prevSub = subMap.get(subName) || { amount: 0, mandays: 0, count: 0, trade };
    prevSub.amount += amt;
    prevSub.mandays += mandays;
    prevSub.count += 1;
    subMap.set(subName, prevSub);

    if (dateKey !== 'N/A') {
      dateMap.set(dateKey, (dateMap.get(dateKey) || 0) + amt);
    }
    tradeMap.set(trade, (tradeMap.get(trade) || 0) + amt);

    if (Array.isArray(r.lines)) {
      r.lines.forEach((ln) => {
        const desc = String(ln.description || ln.item || 'Item').trim();
        const qty = Number(ln.quantity || ln.qty || 0);
        const rate = Number(ln.rate || 0);
        const lineAmt = Number(ln.amount || qty * rate || 0);
        if (qty <= 0 && lineAmt <= 0) return;
        const key = `${desc}__${rate}`;
        const prevItem = itemMap.get(key) || { description: desc, rate, qty: 0, amount: 0, classification: ln.classification || 'Manpower' };
        prevItem.qty += qty;
        prevItem.amount += lineAmt;
        itemMap.set(key, prevItem);
      });
    }
  });

  const itemAgg = Array.from(itemMap.values()).sort((a, b) => b.amount - a.amount);
  const clientLabel = clientSet.size > 0 ? Array.from(clientSet).join(', ') : 'All Clients';

  const subAgg = Array.from(subMap.entries())
    .map(([name, info]) => ({ name, ...info }))
    .sort((a, b) => b.amount - a.amount);

  const dateAgg = Array.from(dateMap.entries())
    .map(([date, amount]) => ({ date, amount }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const tradeAgg = Array.from(tradeMap.entries())
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);

  const avgPerEntry = sortedRows.length > 0 ? totalAmount / sortedRows.length : 0;
  const avgDaily = dateAgg.length > 0 ? totalAmount / dateAgg.length : 0;
  const topSub = subAgg[0] || { name: '—', amount: 0 };
  const peakDay = [...dateAgg].sort((a, b) => b.amount - a.amount)[0] || { date: '', amount: 0 };

  const dateRangeText =
    fromDate && toDate
      ? `${formatDateShort(fromDate)} to ${formatDateShort(toDate)}`
      : fromDate
      ? `From ${formatDateShort(fromDate)}`
      : toDate
      ? `Up to ${formatDateShort(toDate)}`
      : 'All Dates';

  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const docId = `RPT-SUB-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;

  // Subcontractor Rollup Summary Rows
  const rollupRowsHtml = subAgg
    .map((s, idx) => {
      const sharePct = totalAmount > 0 ? ((s.amount / totalAmount) * 100).toFixed(1) : '0.0';
      const bg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
      return `
        <tr style="background: ${bg}; border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 5px 8px; text-align: center; font-size: 9.5px; color: #475569;">${idx + 1}</td>
          <td style="padding: 5px 8px; font-size: 9.5px; font-weight: 700; color: #0f172a;">${escHtml(s.name)}</td>
          <td style="padding: 5px 8px; font-size: 9px; color: #475569;">${escHtml(s.trade)}</td>
          <td style="padding: 5px 8px; text-align: center; font-size: 9.5px; font-family: Courier New, monospace; color: #0f172a;">${s.count}</td>
          <td style="padding: 5px 8px; text-align: center; font-size: 9.5px; font-family: Courier New, monospace; font-weight: 700; color: #0f172a;">${s.mandays.toFixed(1)}</td>
          <td style="padding: 5px 8px; text-align: right; font-size: 9.5px; font-family: Courier New, monospace; font-weight: 800; color: #0f172a;">${formatINR(s.amount)}</td>
          <td style="padding: 5px 8px; text-align: right; font-size: 9.5px; font-family: Courier New, monospace; font-weight: 700; color: #059669;">${sharePct}%</td>
        </tr>
      `;
    })
    .join('');

  const tableRowsHtml =
    sortedRows.length === 0
      ? `<tr><td colspan="9" style="padding: 20px; text-align: center; color: #64748b; font-size: 11px;">No subcontractor records found for the selected filters.</td></tr>`
      : sortedRows
          .map((r, idx) => {
            const amt = Number(r.amount ?? r.total_amount ?? r.gross_amount ?? r.net_payable ?? r.total_wo_value ?? 0) || 0;
            const mandays = Number(r.mandays ?? r.total_mandays ?? 0) || 0;
            const dStr = formatDateShort(r.date || r.wage_date || r.week_start);
            const ref = escHtml(r.voucher_no || r.work_order_no || r.ref_no || `#${r.id || idx + 1}`);
            const sub = escHtml(r.contractor_name || r.subcontractor_name || '—');
            const trade = escHtml(r.trade_category || r.contractor_type_name || '—');
            const site = escHtml(r.site_name || r.project_name || '—');
            const status = escHtml(r.status || r.status_name || 'SUBMITTED');
            const bg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';

            return `
              <tr style="background: ${bg}; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid;">
                <td style="padding: 5px 5px; text-align: center; font-size: 9px; color: #475569; font-weight: 600;">${idx + 1}</td>
                <td style="padding: 5px 5px; font-size: 9px; font-family: Courier New, monospace; color: #0f172a; white-space: nowrap;">${dStr}</td>
                <td style="padding: 5px 5px; font-size: 9px; font-family: Courier New, monospace; font-weight: 700; color: #1e293b;">${ref}</td>
                <td style="padding: 5px 5px; font-size: 9.5px; font-weight: 700; color: #0f172a;">${sub}</td>
                <td style="padding: 5px 5px; font-size: 8.5px; color: #475569;">${trade}</td>
                <td style="padding: 5px 5px; font-size: 8.5px; color: #334155;">${site}</td>
                <td style="padding: 5px 5px; text-align: center; font-size: 9px; font-family: Courier New, monospace; font-weight: 700; color: #0f172a;">${mandays > 0 ? mandays.toFixed(1) : '—'}</td>
                <td style="padding: 5px 5px; text-align: right; font-size: 9.5px; font-family: Courier New, monospace; font-weight: 800; color: #0f172a; white-space: nowrap;">${formatINR(amt)}</td>
                <td style="padding: 5px 5px; text-align: center; font-size: 8px; font-weight: 700; color: #059669; text-transform: uppercase;">${status}</td>
              </tr>
            `;
          })
          .join('');

  return `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #0f172a; background-color: #ffffff; width: 720px; margin: 0 auto; padding: 8px; box-sizing: border-box;">
      <!-- ENTERPRISE MASTHEAD -->
      <table style="width: 100%; border-collapse: collapse; background-color: #0f172a; color: #ffffff; margin-bottom: 12px;">
        <tr>
          <td style="padding: 16px 18px; vertical-align: top;">
            <div style="font-size: 9px; font-weight: 700; letter-spacing: 1.5px; color: #34d399; text-transform: uppercase; margin-bottom: 4px;">KS CONSTRUCTION &bull; ENTERPRISE ERP REPORT</div>
            <div style="font-size: 18px; font-weight: 800; color: #ffffff; margin-bottom: 3px;">Subcontractor Expenditure &amp; Wage Statement</div>
            <div style="font-size: 9.5px; color: #cbd5e1;">Internal Management Audit &bull; Doc ID: ${docId}</div>
          </td>
          <td style="padding: 16px 18px; text-align: right; vertical-align: top; font-size: 9.5px; color: #cbd5e1;">
            <div style="font-weight: 700; color: #ffffff; margin-bottom: 2px;">Generated On</div>
            <div style="margin-bottom: 6px;">${escHtml(generatedAt)}</div>
            <div style="display: inline-block; background-color: #059669; color: #ffffff; font-size: 8px; font-weight: 800; padding: 3px 7px; text-transform: uppercase; letter-spacing: 0.5px;">A4 ENTERPRISE EDITION</div>
          </td>
        </tr>
        <tr>
          <td colspan="2" style="padding: 8px 18px; background-color: #1e293b; border-top: 1px solid #334155; font-size: 9.5px; color: #e2e8f0;">
            <strong style="color: #94a3b8;">PERIOD:</strong> ${escHtml(dateRangeText)} &nbsp;&nbsp;|&nbsp;&nbsp;
            <strong style="color: #94a3b8;">CLIENT:</strong> ${escHtml(clientLabel)} &nbsp;&nbsp;|&nbsp;&nbsp;
            <strong style="color: #94a3b8;">SUBCONTRACTOR:</strong> ${escHtml(subcontractorLabel)} &nbsp;&nbsp;|&nbsp;&nbsp;
            <strong style="color: #94a3b8;">SITE:</strong> ${escHtml(siteLabel)}
          </td>
        </tr>
      </table>

      <!-- KPI SUMMARY CARDS -->
      <table style="width: 100%; border-collapse: separate; border-spacing: 6px 0; margin: 0 -6px 12px -6px;">
        <tr>
          <td style="width: 25%; background-color: #ecfdf5; border: 1px solid #6ee7b7; padding: 9px 10px;">
            <div style="font-size: 8px; font-weight: 800; color: #047857; text-transform: uppercase;">Total Payout</div>
            <div style="font-size: 15px; font-weight: 900; color: #064e3b; font-family: Courier New, monospace; margin-top: 3px;">${formatINR(totalAmount)}</div>
          </td>
          <td style="width: 25%; background-color: #eff6ff; border: 1px solid #93c5fd; padding: 9px 10px;">
            <div style="font-size: 8px; font-weight: 800; color: #1d4ed8; text-transform: uppercase;">Total Mandays / Qty</div>
            <div style="font-size: 15px; font-weight: 900; color: #1e3a8a; font-family: Courier New, monospace; margin-top: 3px;">${totalMandays.toFixed(1)}</div>
          </td>
          <td style="width: 25%; background-color: #f5f3ff; border: 1px solid #c4b5fd; padding: 9px 10px;">
            <div style="font-size: 8px; font-weight: 800; color: #6d28d9; text-transform: uppercase;">Total Entries</div>
            <div style="font-size: 15px; font-weight: 900; color: #4c1d95; font-family: Courier New, monospace; margin-top: 3px;">${sortedRows.length}</div>
          </td>
          <td style="width: 25%; background-color: #fffbeb; border: 1px solid #fcd34d; padding: 9px 10px;">
            <div style="font-size: 8px; font-weight: 800; color: #b45309; text-transform: uppercase;">Avg. Per Entry</div>
            <div style="font-size: 15px; font-weight: 900; color: #78350f; font-family: Courier New, monospace; margin-top: 3px;">${formatINR(avgPerEntry)}</div>
          </td>
        </tr>
      </table>

      <!-- SUBCONTRACTOR ROLLUP SUMMARY -->
      ${
        subAgg.length > 0
          ? `
        <div style="font-size: 10.5px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 5px; border-left: 3px solid #059669; padding-left: 7px;">
          Subcontractor Summary Rollup (${subAgg.length} Subcontractors)
        </div>
        <table style="width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; margin-bottom: 14px;">
          <thead>
            <tr style="background-color: #f1f5f9; border-bottom: 1.5px solid #94a3b8;">
              <th style="padding: 6px 8px; text-align: center; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 28px;">#</th>
              <th style="padding: 6px 8px; text-align: left; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase;">Subcontractor</th>
              <th style="padding: 6px 8px; text-align: left; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase;">Trade</th>
              <th style="padding: 6px 8px; text-align: center; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 55px;">Entries</th>
              <th style="padding: 6px 8px; text-align: center; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 65px;">Mandays</th>
              <th style="padding: 6px 8px; text-align: right; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 90px;">Total Payout</th>
              <th style="padding: 6px 8px; text-align: right; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 55px;">Share</th>
            </tr>
          </thead>
          <tbody>
            ${rollupRowsHtml}
          </tbody>
        </table>
      `
          : ''
      }

      <!-- ITEMIZED PARTICULARS BREAKDOWN (MATCHES MAISTRY SLIP) -->
      ${
        itemAgg.length > 0
          ? `
        <div style="font-size: 10.5px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 5px; border-left: 3px solid #7c3aed; padding-left: 7px;">
          Itemized Particulars &amp; Rate Breakdown (${itemAgg.length} Items)
        </div>
        <table style="width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; margin-bottom: 14px;">
          <thead>
            <tr style="background-color: #f1f5f9; border-bottom: 1.5px solid #94a3b8;">
              <th style="padding: 6px 8px; text-align: center; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 28px;">#</th>
              <th style="padding: 6px 8px; text-align: left; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase;">Particulars / Description</th>
              <th style="padding: 6px 8px; text-align: right; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 80px;">Rate (₹)</th>
              <th style="padding: 6px 8px; text-align: center; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 70px;">Total Qty</th>
              <th style="padding: 6px 8px; text-align: right; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 95px;">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${itemAgg
              .map((it, idx) => {
                const bg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
                return `
                  <tr style="background: ${bg}; border-bottom: 1px solid #e2e8f0;">
                    <td style="padding: 5px 8px; text-align: center; font-size: 9.5px; color: #475569;">${idx + 1}</td>
                    <td style="padding: 5px 8px; font-size: 9.5px; font-weight: 700; color: #0f172a;">${escHtml(it.description)}</td>
                    <td style="padding: 5px 8px; text-align: right; font-size: 9.5px; font-family: Courier New, monospace; color: #334155;">${formatINR(it.rate)}</td>
                    <td style="padding: 5px 8px; text-align: center; font-size: 9.5px; font-family: Courier New, monospace; font-weight: 700; color: #0f172a;">${it.qty % 1 === 0 ? it.qty : it.qty.toFixed(1)}</td>
                    <td style="padding: 5px 8px; text-align: right; font-size: 9.5px; font-family: Courier New, monospace; font-weight: 800; color: #0f172a;">${formatINR(it.amount)}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      `
          : ''
      }

      <!-- DETAILED DATE-BASED LEDGER -->
      <div style="font-size: 10.5px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 5px; border-left: 3px solid #2563eb; padding-left: 7px;">
        Detailed Date-Based Transaction Ledger (${sortedRows.length} Records)
      </div>
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1;">
        <thead>
          <tr style="background-color: #f1f5f9; border-bottom: 1.5px solid #94a3b8;">
            <th style="padding: 6px 5px; text-align: center; font-size: 8px; font-weight: 800; color: #334155; text-transform: uppercase; width: 24px;">#</th>
            <th style="padding: 6px 5px; text-align: left; font-size: 8px; font-weight: 800; color: #334155; text-transform: uppercase; width: 65px;">Date</th>
            <th style="padding: 6px 5px; text-align: left; font-size: 8px; font-weight: 800; color: #334155; text-transform: uppercase; width: 68px;">Ref No</th>
            <th style="padding: 6px 5px; text-align: left; font-size: 8px; font-weight: 800; color: #334155; text-transform: uppercase;">Subcontractor</th>
            <th style="padding: 6px 5px; text-align: left; font-size: 8px; font-weight: 800; color: #334155; text-transform: uppercase;">Trade</th>
            <th style="padding: 6px 5px; text-align: left; font-size: 8px; font-weight: 800; color: #334155; text-transform: uppercase;">Site / Project</th>
            <th style="padding: 6px 5px; text-align: center; font-size: 8px; font-weight: 800; color: #334155; text-transform: uppercase; width: 46px;">Qty</th>
            <th style="padding: 6px 5px; text-align: right; font-size: 8px; font-weight: 800; color: #334155; text-transform: uppercase; width: 72px;">Amount</th>
            <th style="padding: 6px 5px; text-align: center; font-size: 8px; font-weight: 800; color: #334155; text-transform: uppercase; width: 60px;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
        <tfoot>
          <tr style="background-color: #0f172a; color: #ffffff;">
            <td colspan="6" style="padding: 7px 10px; text-align: right; font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">Grand Total</td>
            <td style="padding: 7px 5px; text-align: center; font-size: 9.5px; font-family: Courier New, monospace; font-weight: 800;">${totalMandays.toFixed(1)}</td>
            <td style="padding: 7px 5px; text-align: right; font-size: 10.5px; font-family: Courier New, monospace; font-weight: 900; color: #34d399;">${formatINR(totalAmount)}</td>
            <td style="padding: 7px 5px;"></td>
          </tr>
        </tfoot>
      </table>

      <!-- LAST PAGE: EXECUTIVE ANALYTICS & GRAPHS -->
      <div style="page-break-before: always; break-before: page; padding-top: 4px;">
        <table style="width: 100%; border-collapse: collapse; background-color: #1e1b4b; color: #ffffff; margin-bottom: 12px;">
          <tr>
            <td style="padding: 13px 16px;">
              <div style="font-size: 8.5px; font-weight: 800; letter-spacing: 1.5px; color: #a5b4fc; text-transform: uppercase;">EXECUTIVE VISUAL ANALYTICS &amp; INSIGHTS</div>
              <div style="font-size: 16px; font-weight: 900; color: #ffffff; margin-top: 2px;">Subcontractor Expenditure Graphs &amp; Breakdown</div>
              <div style="font-size: 9px; color: #e0e7ff; margin-top: 3px;">Period: ${escHtml(dateRangeText)} &bull; ${escHtml(subcontractorLabel)} &bull; ${escHtml(siteLabel)}</div>
            </td>
          </tr>
        </table>

        <!-- INSIGHTS HIGHLIGHTS -->
        <table style="width: 100%; border-collapse: separate; border-spacing: 6px 0; margin: 0 -6px 12px -6px;">
          <tr>
            <td style="width: 25%; background-color: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 10px;">
              <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Top Subcontractor</div>
              <div style="font-size: 10.5px; font-weight: 800; color: #0f172a; margin-top: 3px;">${escHtml(topSub.name)}</div>
              <div style="font-size: 10px; font-family: Courier New, monospace; font-weight: 800; color: #059669;">${formatINR(topSub.amount)}</div>
            </td>
            <td style="width: 25%; background-color: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 10px;">
              <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Peak Spend Date</div>
              <div style="font-size: 10.5px; font-weight: 800; color: #0f172a; margin-top: 3px;">${peakDay.date ? formatDateShort(peakDay.date) : '—'}</div>
              <div style="font-size: 10px; font-family: Courier New, monospace; font-weight: 800; color: #2563eb;">${formatINR(peakDay.amount)}</div>
            </td>
            <td style="width: 25%; background-color: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 10px;">
              <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Avg. Daily Spend</div>
              <div style="font-size: 11px; font-family: Courier New, monospace; font-weight: 900; color: #7c3aed; margin-top: 4px;">${formatINR(avgDaily)}</div>
              <div style="font-size: 8px; color: #64748b;">Across ${dateAgg.length} active days</div>
            </td>
            <td style="width: 25%; background-color: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 10px;">
              <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Active Coverage</div>
              <div style="font-size: 11px; font-family: Courier New, monospace; font-weight: 900; color: #d97706; margin-top: 4px;">${subAgg.length} Maistries</div>
              <div style="font-size: 8px; color: #64748b;">${siteSet.size} Sites Covered</div>
            </td>
          </tr>
        </table>

        <!-- CHART 1: SUBCONTRACTOR-WISE BAR CHART -->
        <div style="border: 1px solid #cbd5e1; padding: 10px 12px; margin-bottom: 10px; background-color: #ffffff;">
          <div style="font-size: 10px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;">
            1. Subcontractor-Wise Spend Distribution
          </div>
          ${buildSubcontractorBarChartSvg(subAgg, totalAmount)}
        </div>

        <!-- CHART 2: DATE-WISE TREND BAR CHART -->
        <div style="border: 1px solid #cbd5e1; padding: 10px 12px; margin-bottom: 10px; background-color: #ffffff;">
          <div style="font-size: 10px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;">
            2. Date-Wise Expenditure Trend
          </div>
          ${buildDateTrendChartSvg(dateAgg)}
        </div>

        <!-- CHART 3: TRADE / CATEGORY DONUT CHART -->
        <div style="border: 1px solid #cbd5e1; padding: 10px 12px; margin-bottom: 14px; background-color: #ffffff;">
          <div style="font-size: 10px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;">
            3. Trade / Category Share Breakdown
          </div>
          ${buildTradeDonutSvg(tradeAgg, totalAmount)}
        </div>

        <!-- ENTERPRISE SIGN-OFF FOOTER -->
        <table style="width: 100%; border-collapse: collapse; margin-top: 18px; font-size: 9.5px; font-weight: 800; color: #334155; text-transform: uppercase;">
          <tr>
            <td style="width: 30%; text-align: center; padding-top: 22px;">
              <div style="border-top: 1.5px solid #0f172a; margin: 0 14px; padding-top: 5px;">Prepared By (Site Engineer)</div>
            </td>
            <td style="width: 5%;"></td>
            <td style="width: 30%; text-align: center; padding-top: 22px;">
              <div style="border-top: 1.5px solid #0f172a; margin: 0 14px; padding-top: 5px;">Verified By (QS / Accounts)</div>
            </td>
            <td style="width: 5%;"></td>
            <td style="width: 30%; text-align: center; padding-top: 22px;">
              <div style="border-top: 1.5px solid #0f172a; margin: 0 14px; padding-top: 5px;">Approved By (Director)</div>
            </td>
          </tr>
        </table>
      </div>
    </div>
  `;
}

/**
 * Generates and downloads the A4 Enterprise PDF directly via html2pdf.
 */
export async function generateSubcontractorAnalyticsPdf(options) {
  const html = buildSubcontractorEnterpriseHtml(options);

  // Place inside viewport (opacity 0.01, z-index -9999) so html2canvas never clips it off-screen
  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '0';
  wrapper.style.top = '0';
  wrapper.style.width = '740px';
  wrapper.style.backgroundColor = '#ffffff';
  wrapper.style.zIndex = '-9999';
  wrapper.style.opacity = '0.01';
  wrapper.style.pointerEvents = 'none';
  wrapper.innerHTML = html;
  document.body.appendChild(wrapper);

  // Allow browser one frame to lay out SVG dimensions
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 60)));

  const filename = options.filename || 'Subcontractor_Enterprise_Report.pdf';
  const pdfFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  const target = wrapper.firstElementChild || wrapper;

  const opt = {
    margin: [8, 8, 8, 8],
    filename: pdfFilename,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      scrollX: 0,
      scrollY: 0,
      windowWidth: 760,
    },
    jsPDF: {
      unit: 'mm',
      format: 'a4',
      orientation: 'portrait',
    },
    pagebreak: { mode: ['css', 'legacy'] },
  };

  try {
    await html2pdf().set(opt).from(target).save();
  } finally {
    if (wrapper && wrapper.parentNode) {
      wrapper.parentNode.removeChild(wrapper);
    }
  }
}

/**
 * Opens a crisp vector print/save-PDF window for the Enterprise A4 Report.
 */
export function printSubcontractorAnalyticsPdf(options) {
  const html = buildSubcontractorEnterpriseHtml(options);
  const printWindow = window.open('', '_blank', 'width=920,height=800');
  if (!printWindow) {
    throw new Error('Popup blocked');
  }

  printWindow.document.open();
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escHtml(options.filename || 'Subcontractor Enterprise Report')}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            margin: 0;
            padding: 0;
            background: #ffffff;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        </style>
      </head>
      <body>
        ${html}
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.focus();
              window.print();
            }, 300);
          };
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
}

/**
 * Generates and downloads a multi-sheet Enterprise Excel (.xlsx) Subcontractor Report.
 */
export function exportSubcontractorExcelReport({
  rows = [],
  fromDate = '',
  toDate = '',
  subcontractorLabel = 'All Subcontractors',
  siteLabel = 'All Sites / Projects',
  filename = 'Subcontractor_Enterprise_Report.xlsx',
}) {
  const list = Array.isArray(rows) ? rows : [];
  let totalAmount = 0;
  let totalMandays = 0;
  const subMap = new Map();
  const dateMap = new Map();

  const sortedRows = [...list].sort((a, b) => {
    const da = String(a.date || a.wage_date || a.week_start || '');
    const db = String(b.date || b.wage_date || b.week_start || '');
    return db.localeCompare(da);
  });

  sortedRows.forEach((r) => {
    const amt = Number(r.amount ?? r.total_amount ?? r.gross_amount ?? r.net_payable ?? r.total_wo_value ?? 0) || 0;
    const mandays = Number(r.mandays ?? r.total_mandays ?? 0) || 0;
    const subName = String(r.contractor_name || r.subcontractor_name || 'Subcontractor').trim();
    const trade = String(r.trade_category || r.contractor_type_name || 'General').trim();
    const dateKey = String(r.date || r.wage_date || r.week_start || '').split('T')[0].split(' ')[0] || 'N/A';

    totalAmount += amt;
    totalMandays += mandays;

    const prevSub = subMap.get(subName) || { amount: 0, mandays: 0, count: 0, trade };
    prevSub.amount += amt;
    prevSub.mandays += mandays;
    prevSub.count += 1;
    subMap.set(subName, prevSub);

    if (dateKey !== 'N/A') {
      dateMap.set(dateKey, (dateMap.get(dateKey) || 0) + amt);
    }
  });

  const subAgg = Array.from(subMap.entries())
    .map(([name, info]) => ({ name, ...info }))
    .sort((a, b) => b.amount - a.amount);

  const dateAgg = Array.from(dateMap.entries())
    .map(([date, amount]) => ({ date, amount }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const wb = XLSX.utils.book_new();

  // Sheet 1: Executive Summary & Rollup
  const summaryData = [
    ['KS CONSTRUCTION - SUBCONTRACTOR ENTERPRISE REPORT'],
    ['Period', `${fromDate || 'Start'} to ${toDate || 'Present'}`],
    ['Subcontractor', subcontractorLabel],
    ['Site / Project', siteLabel],
    ['Generated On', new Date().toLocaleString('en-IN')],
    [],
    ['EXECUTIVE KPIs'],
    ['Total Expenditure (INR)', Math.round(totalAmount)],
    ['Total Mandays / Qty', Number(totalMandays.toFixed(2))],
    ['Total Entries', sortedRows.length],
    ['Average Cost Per Entry (INR)', sortedRows.length > 0 ? Math.round(totalAmount / sortedRows.length) : 0],
    [],
    ['SUBCONTRACTOR SUMMARY ROLLUP'],
    ['#', 'Subcontractor', 'Trade', 'Entries', 'Mandays / Qty', 'Total Payout (INR)', 'Share (%)'],
    ...subAgg.map((s, idx) => [
      idx + 1,
      s.name,
      s.trade,
      s.count,
      Number(s.mandays.toFixed(2)),
      Math.round(s.amount),
      totalAmount > 0 ? Number(((s.amount / totalAmount) * 100).toFixed(1)) : 0,
    ]),
    ['', 'GRAND TOTAL', '', sortedRows.length, Number(totalMandays.toFixed(2)), Math.round(totalAmount), 100],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary['!cols'] = [{ wch: 6 }, { wch: 28 }, { wch: 20 }, { wch: 12 }, { wch: 16 }, { wch: 20 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

  // Sheet 2: Detailed Ledger
  const ledgerData = [
    ['#', 'Date', 'Ref No', 'Subcontractor', 'Trade', 'Site / Project', 'Mandays / Qty', 'Amount (INR)', 'Status'],
    ...sortedRows.map((r, idx) => {
      const amt = Number(r.amount ?? r.total_amount ?? r.gross_amount ?? r.net_payable ?? r.total_wo_value ?? 0) || 0;
      const mandays = Number(r.mandays ?? r.total_mandays ?? 0) || 0;
      return [
        idx + 1,
        formatDateShort(r.date || r.wage_date || r.week_start),
        r.voucher_no || r.work_order_no || r.ref_no || `#${r.id || idx + 1}`,
        r.contractor_name || r.subcontractor_name || '—',
        r.trade_category || r.contractor_type_name || '—',
        r.site_name || r.project_name || '—',
        Number(mandays.toFixed(2)),
        Math.round(amt),
        r.status || r.status_name || 'SUBMITTED',
      ];
    }),
    ['', '', '', '', '', 'GRAND TOTAL', Number(totalMandays.toFixed(2)), Math.round(totalAmount), ''],
  ];
  const wsLedger = XLSX.utils.aoa_to_sheet(ledgerData);
  wsLedger['!cols'] = [{ wch: 6 }, { wch: 14 }, { wch: 14 }, { wch: 24 }, { wch: 18 }, { wch: 24 }, { wch: 14 }, { wch: 16 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, wsLedger, 'Detailed Ledger');

  // Sheet 3: Date-Wise Trend
  const trendData = [
    ['Date', 'Total Spend (INR)'],
    ...dateAgg.map((d) => [formatDateShort(d.date), Math.round(d.amount)]),
  ];
  const wsTrend = XLSX.utils.aoa_to_sheet(trendData);
  wsTrend['!cols'] = [{ wch: 16 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsTrend, 'Date-Wise Trend');

  const xlsxFilename = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(wb, xlsxFilename);
}
