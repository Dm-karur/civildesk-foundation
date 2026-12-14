import { useState, useEffect, useMemo } from 'react';
import {
  IndianRupee, Users, FileText, Calendar, Printer, Download,
  TrendingUp, Layers, Building2, Eye, FileSpreadsheet
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip,
  CartesianGrid, PieChart, Pie, Cell
} from 'recharts';
import { PageHeader } from '../../../components/layout/PageHeader';
import { PageContainer } from '../../../components/layout/PageContainer';
import { DataTableContainer } from '../../../components/composite/DataTableContainer';
import { Pagination } from '../../../components/composite/Pagination';
import { SearchField } from '../../../components/composite/SearchField';
import { KpiCard } from '../../../components/composite/KpiCard';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Select';
import { Input } from '../../../components/ui/Input';
import { toast } from '../../../components/composite/Toast';
import { dailyWagesApi, subcontractsApi, sitesApi } from '../../../api/apiservice';
import { Modal } from '../../../components/ui/Modal';
import {
  generateSubcontractorAnalyticsPdf,
  buildSubcontractorEnterpriseHtml,
  printSubcontractorAnalyticsPdf,
  exportSubcontractorExcelReport
} from '../utils/subcontractPdfReportUtils';

const CHART_COLORS = ['#059669', '#2563eb', '#7c3aed', '#d97706', '#e11d48', '#0891b2'];

const toYMD = (d) => {
  const dt = d instanceof Date ? d : new Date(d);
  if (isNaN(dt.getTime())) return '';
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

export function SubcontractReportPage() {
  const [sites, setSites] = useState([]);
  const [contractors, setContractors] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Filters: Date-based + Subcontractor + Site
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toYMD(d);
  });
  const [toDate, setToDate] = useState(() => toYMD(new Date()));
  const [selectedSubcontractorId, setSelectedSubcontractorId] = useState('all');
  const [selectedSiteId, setSelectedSiteId] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const perPage = 10;

  // Load Sites & Subcontractors once
  useEffect(() => {
    Promise.all([
      sitesApi.list().catch(() => ({ data: [] })),
      subcontractsApi.contractors.list().catch(() => ({ data: [] })),
    ]).then(([siteRes, conRes]) => {
      const sList = siteRes?.data?.sites ?? siteRes?.sites ?? (Array.isArray(siteRes?.data) ? siteRes.data : []);
      const cList = conRes?.data?.subcontractors ?? conRes?.data?.data ?? (Array.isArray(conRes?.data) ? conRes.data : []);
      setSites(Array.isArray(sList) ? sList : []);
      setContractors(Array.isArray(cList) ? cList : []);
    });
  }, []);

  // Fetch Date-Based Subcontractor Wage Registers whenever date/site/contractor filters change
  useEffect(() => {
    setLoading(true);
    const params = {};
    if (fromDate) params.from_date = fromDate;
    if (toDate) params.to_date = toDate;
    if (selectedSiteId !== 'all') params.site_id = selectedSiteId;
    if (selectedSubcontractorId !== 'all') params.subcontractor_id = selectedSubcontractorId;

    dailyWagesApi
      .list(params)
      .then((res) => {
        const list = res?.data?.registers ?? res?.data?.daily_wages ?? (Array.isArray(res?.data) ? res.data : []);
        const expenseKeywords = ['tea', 'bus', 'tiffin', 'food', 'snacks', 'water', 'transport', 'travel', 'bata', 'coffee', 'petrol', 'diesel', 'auto', 'expense', 'refreshment'];
        const normalized = (Array.isArray(list) ? list : []).map((r, idx) => {
          const lines = Array.isArray(r.lines) ? r.lines : [];
          let computedMandays = 0;
          if (lines.length > 0) {
            lines.forEach((ln) => {
              const cls = String(ln.classification || '').toLowerCase();
              const desc = String(ln.description || '').toLowerCase().trim();
              const isExp = cls === 'expense' || cls === 'equipment' || expenseKeywords.some((kw) => desc === kw || desc.includes(`${kw} `) || desc.includes(` ${kw}`));
              if (!isExp && (cls === 'manpower' || !cls)) {
                computedMandays += Number(ln.quantity || 0);
              }
            });
          } else {
            computedMandays = Number(r.total_mandays || 0);
          }

          return {
            id: r.id || idx + 1,
            date: r.wage_date || r.week_start || '',
            voucher_no: r.voucher_no || r.register_no || `DWR-${String(r.id || idx + 1).padStart(5, '0')}`,
            contractor_id: String(r.subcontractor_id || r.contractor_id || ''),
            contractor_name: r.contractor_name || r.subcontractor_name || 'Subcontractor',
            trade_category: r.trade_category || r.contractor_type_name || 'General',
            site_id: String(r.site_id || ''),
            site_name: r.site_name || r.project_name || 'Site',
            project_name: r.project_name || '',
            client_name: r.client_name || '',
            mandays: computedMandays,
            amount: Number(r.total_amount || r.gross_amount || r.net_payable || 0),
            status: r.status || 'SUBMITTED',
            lines,
          };
        });
        setRows(normalized);
        setPage(1);
      })
      .catch(() => {
        setRows([]);
      })
      .finally(() => setLoading(false));
  }, [fromDate, toDate, selectedSiteId, selectedSubcontractorId]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (search) {
        const s = search.toLowerCase();
        const hay = `${r.voucher_no} ${r.contractor_name} ${r.trade_category} ${r.site_name} ${r.project_name}`.toLowerCase();
        if (!hay.includes(s)) return false;
      }
      return true;
    });
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const paged = filtered.slice((page - 1) * perPage, page * perPage);

  // KPI & Chart aggregations
  const { totalAmount, totalMandays, avgPerEntry, subChartData, tradeChartData } = useMemo(() => {
    let amtSum = 0;
    let mdSum = 0;
    const subMap = new Map();
    const tradeMap = new Map();

    filtered.forEach((r) => {
      amtSum += r.amount;
      mdSum += r.mandays;
      subMap.set(r.contractor_name, (subMap.get(r.contractor_name) || 0) + r.amount);
      tradeMap.set(r.trade_category, (tradeMap.get(r.trade_category) || 0) + r.amount);
    });

    const subArr = Array.from(subMap.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8);

    const tradeArr = Array.from(tradeMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    return {
      totalAmount: amtSum,
      totalMandays: mdSum,
      avgPerEntry: filtered.length > 0 ? amtSum / filtered.length : 0,
      subChartData: subArr,
      tradeChartData: tradeArr,
    };
  }, [filtered]);

  const getReportOptions = () => {
    const subObj = contractors.find((c) => String(c.id) === String(selectedSubcontractorId));
    const siteObj = sites.find((s) => String(s.id) === String(selectedSiteId));
    return {
      rows: filtered,
      fromDate,
      toDate,
      subcontractorLabel: subObj ? subObj.contractor_name : 'All Subcontractors',
      siteLabel: siteObj ? (siteObj.site_name || siteObj.name) : 'All Sites / Projects',
      filename: `Subcontractor_Report_${fromDate || 'all'}_to_${toDate || 'all'}.pdf`,
    };
  };

  const previewHtml = useMemo(() => {
    if (!isPreviewOpen) return '';
    return buildSubcontractorEnterpriseHtml(getReportOptions());
  }, [isPreviewOpen, filtered, fromDate, toDate, selectedSubcontractorId, selectedSiteId, contractors, sites]);

  const handleDownloadPdf = async () => {
    if (filtered.length === 0) {
      toast.info('No records in the selected date range to generate PDF.');
      return;
    }
    setExportingPdf(true);
    toast.info('Generating Enterprise A4 Subcontractor PDF...');
    try {
      await generateSubcontractorAnalyticsPdf(getReportOptions());
      toast.success('Enterprise A4 Subcontractor PDF downloaded!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate PDF report.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintEnterprise = () => {
    if (filtered.length === 0) {
      toast.info('No records in the selected date range to print.');
      return;
    }
    try {
      printSubcontractorAnalyticsPdf(getReportOptions());
    } catch (err) {
      toast.error('Please allow popups to print the Enterprise A4 report.');
    }
  };

  const handleDownloadExcel = () => {
    if (filtered.length === 0) {
      toast.info('No records in the selected date range to export to Excel.');
      return;
    }
    try {
      const opts = getReportOptions();
      exportSubcontractorExcelReport({
        ...opts,
        filename: `Subcontractor_Report_${fromDate || 'all'}_to_${toDate || 'all'}.xlsx`,
      });
      toast.success('Enterprise Excel (.xlsx) report downloaded!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to export Excel report.');
    }
  };

  const breadcrumbs = [
    { label: 'Dashboard', href: '/dashboard' },
    { label: 'Reports & Analytics', href: '/reports/subcontracts' },
    { label: 'Subcontractor Date-Based Report' }
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Subcontractor Date-Based Report & Analytics"
        breadcrumbs={breadcrumbs}
      />

      <div className="flex flex-col gap-3 sm:gap-4 w-full">
        {/* KPI Summary Ribbon */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <KpiCard
            label="Total Subcontractor Payout"
            value={`₹${Math.round(totalAmount).toLocaleString('en-IN')}`}
            status="success"
            icon={<IndianRupee className="w-4 h-4 text-emerald-500" />}
          />
          <KpiCard
            label="Total Mandays / Qty"
            value={totalMandays.toFixed(1)}
            status="primary"
            icon={<Users className="w-4 h-4" />}
          />
          <KpiCard
            label="Total Wage Entries"
            value={filtered.length}
            status="neutral"
            icon={<FileText className="w-4 h-4 text-sky-500" />}
          />
          <KpiCard
            label="Avg. Cost Per Entry"
            value={`₹${Math.round(avgPerEntry).toLocaleString('en-IN')}`}
            status="warning"
            icon={<TrendingUp className="w-4 h-4 text-amber-500" />}
          />
        </div>

        {/* Date-Based Filter & PDF Export Bar */}
        <div className="bg-surface border border-border rounded-lg p-3 shadow-xs flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">From Date</label>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-8 text-xs w-full"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">To Date</label>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-8 text-xs w-full"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">Subcontractor</label>
              <Select
                value={selectedSubcontractorId}
                onChange={(e) => setSelectedSubcontractorId(e.target.value)}
                className="h-8 text-xs w-full"
              >
                <option value="all">All Subcontractors</option>
                {contractors.map((c) => (
                  <option key={c.id} value={c.id}>{c.contractor_name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">Site</label>
              <Select
                value={selectedSiteId}
                onChange={(e) => setSelectedSiteId(e.target.value)}
                className="h-8 text-xs w-full"
              >
                <option value="all">All Sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.site_name || s.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">Search</label>
              <SearchField
                placeholder="Search voucher, trade..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/70">
            <div className="flex items-center gap-1.5 text-[11px] text-text-muted">
              <Calendar className="w-3.5 h-3.5 text-primary" />
              <span>Showing <strong>{filtered.length}</strong> entries</span>
              {fromDate || toDate ? <span>({fromDate || '...'} to {toDate || '...'})</span> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />}
                onClick={handleDownloadExcel}
                className="text-xs h-8 border-emerald-300 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 font-semibold"
              >
                Export Excel (.xlsx)
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Eye className="w-3.5 h-3.5 text-indigo-600" />}
                onClick={() => {
                  if (filtered.length === 0) {
                    toast.info('No records in the selected date range to preview.');
                    return;
                  }
                  setIsPreviewOpen(true);
                }}
                className="text-xs h-8 border-indigo-300 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 font-semibold"
              >
                Preview A4 Report
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Printer className="w-3.5 h-3.5" />}
                onClick={handlePrintEnterprise}
                className="text-xs h-8"
              >
                Print / Save PDF
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Download className="w-3.5 h-3.5" />}
                onClick={handleDownloadPdf}
                disabled={exportingPdf}
                className="text-xs h-8 font-semibold shadow-xs"
              >
                {exportingPdf ? 'Generating A4 PDF...' : 'Download A4 PDF'}
              </Button>
            </div>
          </div>
        </div>

        {/* Ledger Table */}
        <DataTableContainer
          pagination={
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalItems={filtered.length}
              itemsPerPage={perPage}
              onPageChange={setPage}
              onItemsPerPageChange={() => {}}
            />
          }
        >
          <table className="w-full text-left text-[12px] table-auto">
            <thead className="bg-surface-muted text-text-secondary text-[11px] uppercase font-semibold border-b border-border tracking-wider">
              <tr>
                <th className="px-3 py-2 w-10 text-center">#</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Ref No</th>
                <th className="px-3 py-2">Subcontractor</th>
                <th className="px-3 py-2">Trade</th>
                <th className="px-3 py-2">Site</th>
                <th className="px-3 py-2 text-center">Mandays</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan="9" className="text-center py-8 text-text-muted text-[12px]">
                    Loading date-based subcontractor report...
                  </td>
                </tr>
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan="9" className="text-center py-8 text-text-muted text-[12px]">
                    No records found for this date range.
                  </td>
                </tr>
              ) : (
                paged.map((r, idx) => (
                  <tr key={r.id || idx} className="hover:bg-surface-muted/30 transition-colors">
                    <td className="px-3 py-2 text-center text-[11px] text-text-secondary">{(page - 1) * perPage + idx + 1}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-text-primary whitespace-nowrap">{r.date}</td>
                    <td className="px-3 py-2 font-mono font-semibold text-[11px] text-primary">{r.voucher_no}</td>
                    <td className="px-3 py-2 font-semibold text-text-primary">{r.contractor_name}</td>
                    <td className="px-3 py-2 text-text-secondary text-[11px]">{r.trade_category}</td>
                    <td className="px-3 py-2 text-text-secondary text-[11px]">{r.site_name}</td>
                    <td className="px-3 py-2 text-center font-mono font-bold text-[11px]">{r.mandays.toFixed(1)}</td>
                    <td className="px-3 py-2 text-right font-mono font-bold text-text-primary">₹{Math.round(r.amount).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2 text-center">
                      <Badge variant="success" className="text-[10px]">{r.status}</Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </DataTableContainer>

        {/* Live Analytics & Graphs Preview (Mirrors Last Page of PDF) */}
        {filtered.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-surface border border-border rounded-lg p-4 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <Building2 className="w-4 h-4 text-primary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
                  Subcontractor-Wise Spend
                </h3>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subChartData} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(val) => `₹${Math.round(val).toLocaleString('en-IN')}`} />
                    <Bar dataKey="amount" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-surface border border-border rounded-lg p-4 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <Layers className="w-4 h-4 text-indigo-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
                  Trade / Category Distribution
                </h3>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={tradeChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={85}
                      paddingAngle={3}
                      label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                    >
                      {tradeChartData.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => `₹${Math.round(val).toLocaleString('en-IN')}`} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Enterprise A4 Report Preview Modal */}
      {isPreviewOpen && (
        <Modal
          isOpen={isPreviewOpen}
          onClose={() => setIsPreviewOpen(false)}
          title="Enterprise A4 Subcontractor Report Preview"
          size="xl"
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
              <span className="text-xs text-text-secondary">
                A4 Portrait Enterprise Template &bull; Analytics &amp; Graphs on Final Page
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />}
                  onClick={handleDownloadExcel}
                  className="text-xs h-8 border-emerald-300 text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                >
                  Export Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Printer className="w-3.5 h-3.5" />}
                  onClick={handlePrintEnterprise}
                  className="text-xs h-8"
                >
                  Print / Save PDF
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                  onClick={handleDownloadPdf}
                  disabled={exportingPdf}
                  className="text-xs h-8"
                >
                  {exportingPdf ? 'Downloading...' : 'Download PDF'}
                </Button>
              </div>
            </div>
            <div className="max-h-[75vh] overflow-y-auto bg-slate-100 p-4 rounded-lg border border-border">
              <div
                className="bg-white shadow-lg mx-auto p-4 rounded-xs"
                style={{ width: '740px', maxWidth: '100%' }}
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            </div>
          </div>
        </Modal>
      )}
    </PageContainer>
  );
}
