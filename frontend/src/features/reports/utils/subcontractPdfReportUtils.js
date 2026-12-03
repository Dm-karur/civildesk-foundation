import html2pdf from 'html2pdf.js';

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

/**
 * Generates a crisp SVG Horizontal Bar Chart for Subcontractor-Wise Spend
 */
function buildSubcontractorBarChartSvg(items, totalAmount) {
  const top = items.slice(0, 7);
  if (top.length === 0) {
    return `<div style="padding: 24px; text-align: center; color: #64748b; font-size: 11px;">No subcontractor spend data available for chart.</div>`;
  }
  const maxVal = Math.max(...top.map((d) => d.amount), 1);
  const rowHeight = 28;
  const svgHeight = top.length * rowHeight + 14;
  const labelWidth = 150;
  const barMaxWidth = 340;

  const bars = top
    .map((d, i) => {
      const y = i * rowHeight + 8;
      const barW = Math.max(4, Math.round((d.amount / maxVal) * barMaxWidth));
      const pct = totalAmount > 0 ? ((d.amount / totalAmount) * 100).toFixed(1) : '0.0';
      const color = PALETTE[i % PALETTE.length];
      const name = escHtml(d.name.length > 22 ? d.name.slice(0, 20) + '…' : d.name);

      return `
        <g>
          <text x="0" y="${y + 14}" font-size="10" font-weight="700" fill="#1e293b" font-family="sans-serif">${name}</text>
          <rect x="${labelWidth}" y="${y + 3}" width="${barMaxWidth}" height="15" rx="3" fill="#f1f5f9" />
          <rect x="${labelWidth}" y="${y + 3}" width="${barW}" height="15" rx="3" fill="${color}" />
          <text x="${labelWidth + barMaxWidth + 10}" y="${y + 14}" font-size="10" font-weight="800" fill="#0f172a" font-family="monospace">${formatINR(d.amount)} (${pct}%)</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg width="100%" viewBox="0 0 640 ${svgHeight}" xmlns="http://www.w3.org/2000/svg" style="display: block;">
      ${bars}
    </svg>
  `;
}

/**
 * Generates a crisp SVG Vertical Bar Chart for Date-Wise Spend Trend
 */
function buildDateTrendChartSvg(dateItems) {
  const series = dateItems.slice(-14); // Up to last 14 active dates so labels stay clean
  if (series.length === 0) {
    return `<div style="padding: 24px; text-align: center; color: #64748b; font-size: 11px;">No date-wise trend data available.</div>`;
  }

  const width = 640;
  const height = 165;
  const padLeft = 48;
  const padRight = 14;
  const padTop = 20;
  const padBottom = 28;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const maxVal = Math.max(...series.map((d) => d.amount), 1);

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const y = padTop + chartH - ratio * chartH;
      const val = maxVal * ratio;
      return `
        <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="${ratio === 0 ? '0' : '3,3'}" />
        <text x="${padLeft - 6}" y="${y + 3}" text-anchor="end" font-size="8.5" fill="#64748b" font-family="monospace">${formatCompactINR(val)}</text>
      `;
    })
    .join('');

  const slotW = chartW / series.length;
  const barW = Math.min(28, Math.max(10, slotW * 0.58));

  const bars = series
    .map((d, i) => {
      const barH = Math.max(2, (d.amount / maxVal) * chartH);
      const x = padLeft + i * slotW + (slotW - barW) / 2;
      const y = padTop + chartH - barH;
      const lbl = formatAxisDate(d.date);
      return `
        <g>
          <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="3" fill="#2563eb" />
          <text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" font-size="8" font-weight="700" fill="#1e293b" font-family="monospace">${formatCompactINR(d.amount)}</text>
          <text x="${x + barW / 2}" y="${height - 10}" text-anchor="middle" font-size="8.5" font-weight="600" fill="#475569" font-family="sans-serif">${lbl}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg width="100%" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="display: block;">
      ${gridLines}
      ${bars}
    </svg>
  `;
}

/**
 * Generates a crisp SVG Donut Chart for Trade / Category Breakdown
 */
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
          <td style="padding: 4px 6px; text-align: right; font-family: monospace; font-size: 10px; font-weight: 700; color: #0f172a;">${formatINR(d.amount)}</td>
          <td style="padding: 4px 6px; text-align: right; font-family: monospace; font-size: 10px; font-weight: 700; color: #475569;">${pct}%</td>
        </tr>
      `;
    })
    .join('');

  return `
    <div style="display: flex; align-items: center; gap: 16px;">
      <svg width="150" height="150" viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg" style="flex-shrink: 0;">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="transparent" stroke="#f1f5f9" stroke-width="${strokeW}" />
        ${segments}
        <text x="${cx}" y="${cy - 3}" text-anchor="middle" font-size="9" font-weight="700" fill="#64748b" font-family="sans-serif">TOTAL</text>
        <text x="${cx}" y="${cy + 11}" text-anchor="middle" font-size="11" font-weight="900" fill="#0f172a" font-family="monospace">${formatCompactINR(totalAmount)}</text>
      </svg>
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="border-bottom: 1px solid #cbd5e1;">
            <th style="text-align: left; padding: 3px 6px; font-size: 9px; color: #64748b; text-transform: uppercase;">Trade / Type</th>
            <th style="text-align: right; padding: 3px 6px; font-size: 9px; color: #64748b; text-transform: uppercase;">Amount</th>
            <th style="text-align: right; padding: 3px 6px; font-size: 9px; color: #64748b; text-transform: uppercase;">Share</th>
          </tr>
        </thead>
        <tbody>
          ${legendRows}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * Generates and downloads a complete A4 Portrait Subcontractor Report PDF
 * with detailed date-based ledger + dedicated Analytics & Graphs last page.
 *
 * @param {Object} options
 * @param {Array} options.rows - Normalized subcontractor records
 * @param {string} options.fromDate
 * @param {string} options.toDate
 * @param {string} options.subcontractorLabel
 * @param {string} options.siteLabel
 * @param {string} options.filename
 */
export async function generateSubcontractorAnalyticsPdf({
  rows = [],
  fromDate = '',
  toDate = '',
  subcontractorLabel = 'All Subcontractors',
  siteLabel = 'All Sites / Projects',
  filename = 'Subcontractor_Analytics_Report.pdf',
}) {
  const list = Array.isArray(rows) ? rows : [];

  // Normalize metrics
  let totalAmount = 0;
  let totalMandays = 0;
  const subMap = new Map();
  const dateMap = new Map();
  const tradeMap = new Map();
  const siteSet = new Set();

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

    totalAmount += amt;
    totalMandays += mandays;
    if (siteName) siteSet.add(siteName);

    subMap.set(subName, (subMap.get(subName) || 0) + amt);
    if (dateKey !== 'N/A') {
      dateMap.set(dateKey, (dateMap.get(dateKey) || 0) + amt);
    }
    tradeMap.set(trade, (tradeMap.get(trade) || 0) + amt);
  });

  const subAgg = Array.from(subMap.entries())
    .map(([name, amount]) => ({ name, amount }))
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

  const tableRowsHtml =
    sortedRows.length === 0
      ? `<tr><td colspan="8" style="padding: 24px; text-align: center; color: #64748b; font-size: 11px;">No subcontractor records found for the selected filters.</td></tr>`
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
                <td style="padding: 6px 6px; text-align: center; font-size: 9.5px; color: #475569; font-weight: 600;">${idx + 1}</td>
                <td style="padding: 6px 6px; font-size: 9.5px; font-family: monospace; color: #0f172a; white-space: nowrap;">${dStr}</td>
                <td style="padding: 6px 6px; font-size: 9.5px; font-family: monospace; font-weight: 700; color: #1e293b;">${ref}</td>
                <td style="padding: 6px 6px; font-size: 9.5px; font-weight: 700; color: #0f172a;">${sub}</td>
                <td style="padding: 6px 6px; font-size: 9px; color: #475569;">${trade}</td>
                <td style="padding: 6px 6px; font-size: 9px; color: #334155;">${site}</td>
                <td style="padding: 6px 6px; text-align: center; font-size: 9.5px; font-family: monospace; font-weight: 700; color: #0f172a;">${mandays > 0 ? mandays.toFixed(1) : '—'}</td>
                <td style="padding: 6px 6px; text-align: right; font-size: 10px; font-family: monospace; font-weight: 800; color: #0f172a; white-space: nowrap;">${formatINR(amt)}</td>
                <td style="padding: 6px 6px; text-align: center; font-size: 8.5px; font-weight: 700; color: #059669; text-transform: uppercase;">${status}</td>
              </tr>
            `;
          })
          .join('');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; background: #ffffff; width: 100%; box-sizing: border-box;">
      <!-- PAGE 1 HEADER -->
      <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: #ffffff; padding: 16px 20px; border-radius: 8px; margin-bottom: 14px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
          <div>
            <div style="font-size: 9px; font-weight: 800; letter-spacing: 1.5px; color: #34d399; text-transform: uppercase; margin-bottom: 4px;">KS CONSTRUCTION ERP • FINANCIAL & LABOUR REPORT</div>
            <div style="font-size: 18px; font-weight: 900; letter-spacing: -0.3px;">Subcontractor Date-Based Analytics Report</div>
          </div>
          <div style="text-align: right; font-size: 9px; color: #cbd5e1;">
            <div style="font-weight: 700; color: #ffffff;">Generated On</div>
            <div>${escHtml(generatedAt)}</div>
          </div>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 16px; margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.15); font-size: 10px;">
          <div><span style="color: #94a3b8;">Period:</span> <strong style="color: #fff;">${escHtml(dateRangeText)}</strong></div>
          <div><span style="color: #94a3b8;">Subcontractor:</span> <strong style="color: #fff;">${escHtml(subcontractorLabel)}</strong></div>
          <div><span style="color: #94a3b8;">Site / Project:</span> <strong style="color: #fff;">${escHtml(siteLabel)}</strong></div>
        </div>
      </div>

      <!-- KPI SUMMARY CARDS -->
      <table style="width: 100%; border-collapse: separate; border-spacing: 8px 0; margin: 0 -8px 14px -8px;">
        <tr>
          <td style="width: 25%; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 6px; padding: 10px 12px;">
            <div style="font-size: 8.5px; font-weight: 800; color: #047857; text-transform: uppercase; letter-spacing: 0.5px;">Total Expenditure</div>
            <div style="font-size: 16px; font-weight: 900; color: #064e3b; font-family: monospace; margin-top: 4px;">${formatINR(totalAmount)}</div>
          </td>
          <td style="width: 25%; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; padding: 10px 12px;">
            <div style="font-size: 8.5px; font-weight: 800; color: #1d4ed8; text-transform: uppercase; letter-spacing: 0.5px;">Total Mandays / Qty</div>
            <div style="font-size: 16px; font-weight: 900; color: #1e3a8a; font-family: monospace; margin-top: 4px;">${totalMandays.toFixed(1)}</div>
          </td>
          <td style="width: 25%; background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 6px; padding: 10px 12px;">
            <div style="font-size: 8.5px; font-weight: 800; color: #6d28d9; text-transform: uppercase; letter-spacing: 0.5px;">Total Entries</div>
            <div style="font-size: 16px; font-weight: 900; color: #4c1d95; font-family: monospace; margin-top: 4px;">${sortedRows.length}</div>
          </td>
          <td style="width: 25%; background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 10px 12px;">
            <div style="font-size: 8.5px; font-weight: 800; color: #b45309; text-transform: uppercase; letter-spacing: 0.5px;">Avg. Per Entry</div>
            <div style="font-size: 16px; font-weight: 900; color: #78350f; font-family: monospace; margin-top: 4px;">${formatINR(avgPerEntry)}</div>
          </td>
        </tr>
      </table>

      <!-- DETAILED LEDGER TABLE -->
      <div style="font-size: 11px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px;">
        Detailed Subcontractor Ledger (${sortedRows.length} Records)
      </div>
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden;">
        <thead>
          <tr style="background: #f1f5f9; border-bottom: 1.5px solid #94a3b8;">
            <th style="padding: 7px 6px; text-align: center; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 26px;">#</th>
            <th style="padding: 7px 6px; text-align: left; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 68px;">Date</th>
            <th style="padding: 7px 6px; text-align: left; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 70px;">Ref No</th>
            <th style="padding: 7px 6px; text-align: left; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase;">Subcontractor</th>
            <th style="padding: 7px 6px; text-align: left; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase;">Trade</th>
            <th style="padding: 7px 6px; text-align: left; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase;">Site / Project</th>
            <th style="padding: 7px 6px; text-align: center; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 52px;">Qty</th>
            <th style="padding: 7px 6px; text-align: right; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 76px;">Amount</th>
            <th style="padding: 7px 6px; text-align: center; font-size: 8.5px; font-weight: 800; color: #334155; text-transform: uppercase; width: 64px;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
        <tfoot>
          <tr style="background: #0f172a; color: #ffffff;">
            <td colspan="6" style="padding: 8px 10px; text-align: right; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">Grand Total</td>
            <td style="padding: 8px 6px; text-align: center; font-size: 10px; font-family: monospace; font-weight: 800;">${totalMandays.toFixed(1)}</td>
            <td style="padding: 8px 6px; text-align: right; font-size: 11px; font-family: monospace; font-weight: 900; color: #34d399;">${formatINR(totalAmount)}</td>
            <td style="padding: 8px 6px;"></td>
          </tr>
        </tfoot>
      </table>

      <!-- LAST PAGE: EXECUTIVE ANALYTICS & GRAPHS -->
      <div style="page-break-before: always; break-before: page; padding-top: 4px;">
        <div style="background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%); color: #ffffff; padding: 14px 18px; border-radius: 8px; margin-bottom: 14px;">
          <div style="font-size: 9px; font-weight: 800; letter-spacing: 1.5px; color: #a5b4fc; text-transform: uppercase;">VISUAL ANALYTICS & PERFORMANCE SUMMARY</div>
          <div style="font-size: 16px; font-weight: 900; margin-top: 2px;">Subcontractor Expenditure Graphs & Insights</div>
          <div style="font-size: 9.5px; color: #e0e7ff; margin-top: 4px;">Period: ${escHtml(dateRangeText)} &bull; ${escHtml(subcontractorLabel)} &bull; ${escHtml(siteLabel)}</div>
        </div>

        <!-- INSIGHTS HIGHLIGHTS -->
        <table style="width: 100%; border-collapse: separate; border-spacing: 8px 0; margin: 0 -8px 14px -8px;">
          <tr>
            <td style="width: 25%; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px;">
              <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Top Subcontractor</div>
              <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-top: 3px;">${escHtml(topSub.name)}</div>
              <div style="font-size: 10px; font-family: monospace; font-weight: 800; color: #059669;">${formatINR(topSub.amount)}</div>
            </td>
            <td style="width: 25%; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px;">
              <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Peak Spend Date</div>
              <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-top: 3px;">${peakDay.date ? formatDateShort(peakDay.date) : '—'}</div>
              <div style="font-size: 10px; font-family: monospace; font-weight: 800; color: #2563eb;">${formatINR(peakDay.amount)}</div>
            </td>
            <td style="width: 25%; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px;">
              <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Avg. Daily Spend</div>
              <div style="font-size: 12px; font-family: monospace; font-weight: 900; color: #7c3aed; margin-top: 4px;">${formatINR(avgDaily)}</div>
              <div style="font-size: 8.5px; color: #64748b;">Across ${dateAgg.length} active days</div>
            </td>
            <td style="width: 25%; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px;">
              <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Active Coverage</div>
              <div style="font-size: 12px; font-family: monospace; font-weight: 900; color: #d97706; margin-top: 4px;">${subAgg.length} Maistries</div>
              <div style="font-size: 8.5px; color: #64748b;">${siteSet.size} Sites Covered</div>
            </td>
          </tr>
        </table>

        <!-- CHART 1: SUBCONTRACTOR-WISE BAR CHART -->
        <div style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 14px; margin-bottom: 12px; background: #ffffff;">
          <div style="font-size: 10.5px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px;">
            1. Subcontractor-Wise Spend Distribution
          </div>
          ${buildSubcontractorBarChartSvg(subAgg, totalAmount)}
        </div>

        <!-- CHART 2: DATE-WISE TREND BAR CHART -->
        <div style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 14px; margin-bottom: 12px; background: #ffffff;">
          <div style="font-size: 10.5px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px;">
            2. Date-Wise Expenditure Trend
          </div>
          ${buildDateTrendChartSvg(dateAgg)}
        </div>

        <!-- CHART 3: TRADE / CATEGORY DONUT CHART -->
        <div style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 14px; background: #ffffff;">
          <div style="font-size: 10.5px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px;">
            3. Trade / Category Share Breakdown
          </div>
          ${buildTradeDonutSvg(tradeAgg, totalAmount)}
        </div>

        <div style="margin-top: 12px; text-align: center; font-size: 8.5px; color: #94a3b8;">
          End of Report &bull; Generated by KS Construction ERP
        </div>
      </div>
    </div>
  `;

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.style.width = '760px';
  container.style.backgroundColor = '#ffffff';
  container.innerHTML = html;
  document.body.appendChild(container);

  const pdfFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;

  const opt = {
    margin: [10, 10, 10, 10],
    filename: pdfFilename,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: {
      scale: 2,
      useCORS: true,
      logging: false,
      letterRendering: true,
      scrollX: 0,
      scrollY: 0,
      windowWidth: 780,
    },
    jsPDF: {
      unit: 'mm',
      format: 'a4',
      orientation: 'portrait',
    },
    pagebreak: { mode: ['css', 'legacy'] },
  };

  try {
    await html2pdf().set(opt).from(container).save();
  } finally {
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
  }
}
