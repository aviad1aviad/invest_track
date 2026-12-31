import React, { useMemo, useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts';
import { Coins, PiggyBank, TrendingUp, Scale, CalendarDays, Plus, ChevronDown } from 'lucide-react';
import InsightsCard from '../components/common/InsightsCard';
import { getDashboardInsights } from '../utils/insights';
import { toMonthlySnapshots } from '../utils/snapshots';
import './Page.css';
import './Dashboard.css';

const BLUE = '#2f5bea';
const GREEN = '#22a45d';
const ORANGE = '#f2a23a';
const RED = '#dc3b3b';
const AMBER = '#e9a820';
const SLATE = '#8a94a6';

const HEB_MONTHS_FULL = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const RANGES = [
  { id: 6, label: '6 חודשים אחרונים' },
  { id: 12, label: '12 חודשים אחרונים' },
  { id: 0, label: 'כל התקופה' },
];
const QUICK_ADD = [
  { tab: 'incomes', label: 'הכנסה' },
  { tab: 'expenses', label: 'הוצאה קבועה' },
  { tab: 'credit', label: 'הוצאת אשראי' },
  { tab: 'savings', label: 'חיסכון' },
  { tab: 'investments', label: 'השקעה' },
];

function fmt(n) { return Math.round(Number(n)).toLocaleString('he-IL'); }
function fmtPct(n, d = 2) { return Number(n).toLocaleString('he-IL', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function sum(list, fn) { return list.reduce((s, x) => s + (Number(fn(x)) || 0), 0); }
function ymName(ym) { return `${HEB_MONTHS_FULL[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`; }
function sign(n) { return n > 0 ? '+' : n < 0 ? '-' : ''; }

// Money / percent always rendered LTR so ₪ and +/− never flip in RTL
function Num({ children, className = '' }) {
  return <span dir="ltr" className={`num-ltr ${className}`}>{children}</span>;
}
function Money({ value, signed = false, className = '' }) {
  return <Num className={className}>{signed ? sign(value) : value < 0 ? '-' : ''}₪{fmt(Math.abs(value))}</Num>;
}

function calcInvCurrentValue(inv) {
  if (inv.currency === 'USD') {
    const usd = Number(inv.currentValueUSD) || 0;
    const rate = Number(inv.currentExchangeRate) || 0;
    return usd && rate ? usd * rate : 0;
  }
  if (inv.entryType === 'provident') return Number(inv.currentValue) || 0;
  const units = Number(inv.unitCount) || 0;
  const agorot = Number(inv.unitPriceAgorot) || 0;
  if (!units || !agorot) return 0;
  return (units * agorot) / 100;
}

// Savings appear as 'חיסכון' in fixed expenses and 'חסכון' in credit categories
function isSavingsCategory(name) {
  return name === 'חיסכון' || name === 'חסכון';
}

function useClickOutside(ref, onOutside) {
  useEffect(() => {
    const h = e => { if (ref.current && !ref.current.contains(e.target)) onOutside(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, onOutside]);
}

function Dropdown({ trigger, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = React.useCallback(() => setOpen(false), []);
  useClickOutside(ref, close);
  return (
    <div className="dd" ref={ref}>
      {trigger(() => setOpen(o => !o), open)}
      {open && <div className="dd-menu" onClick={close}>{children}</div>}
    </div>
  );
}

// ── Sparklines ──────────────────────────────────────────────────────────────
function SparkLine({ data, dataKey, color }) {
  if (data.length < 2) return null;
  const id = `spark-${dataKey}`;
  return (
    <ResponsiveContainer width="100%" height={44}>
      <AreaChart data={data} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.25} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <YAxis hide domain={['dataMin', 'dataMax']} />
        <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} fill={`url(#${id})`} dot={false} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
function SparkBars({ data, dataKey }) {
  if (data.length < 2) return null;
  return (
    <ResponsiveContainer width="100%" height={44}>
      <BarChart data={data.slice(-6)} margin={{ top: 4, right: 2, left: 2, bottom: 2 }} barCategoryGap="25%">
        <YAxis hide domain={[dataMin => dataMin * 0.9, 'dataMax']} />
        <Bar dataKey={dataKey} fill="#cbd2de" radius={[2, 2, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function KpiCard({ icon: Icon, label, value, sub, spark, valueClass = '' }) {
  return (
    <div className="dcard kpi2">
      <div className="kpi2-head">
        <span className="kpi2-icon"><Icon size={18} strokeWidth={1.8} /></span>
        <span className="kpi2-label">{label}</span>
      </div>
      <div className="kpi2-body">
        <div className="kpi2-text">
          <div className={`kpi2-value ${valueClass}`}>{value}</div>
          {sub && <div className="kpi2-sub">{sub}</div>}
        </div>
        <div className="kpi2-spark">{spark}</div>
      </div>
    </div>
  );
}

function BarRow({ label, hint, value, max, color, signed = false }) {
  const pct = max > 0 ? Math.min(100, (Math.abs(value) / max) * 100) : 0;
  return (
    <div className="bar-row">
      <div className="bar-row-head">
        <span className="bar-row-label">
          {label}
          {hint && <span className="bar-row-hint"> ({hint})</span>}
        </span>
        <span className="bar-row-value" style={{ color: color === SLATE ? '#334155' : color }}>
          <Money value={value} signed={signed} />
        </span>
      </div>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export default function Dashboard({ onNavigate }) {
  const { state } = useApp();
  const [range, setRange] = useState(6);

  // Assets
  const totalSavings = sum(state.savings, s => s.currentAmount);
  const totalInv = sum(state.investments, calcInvCurrentValue);
  const totalInvDeposits = sum(state.investments, inv => inv.totalDeposits);
  const invProfit = totalInv - totalInvDeposits;
  const invReturn = totalInvDeposits > 0 ? (invProfit / totalInvDeposits) * 100 : 0;
  const grandTotal = totalSavings + totalInv;

  // Incomes / expenses
  const totalIncomes = sum(state.incomes || [], i => i.amount);
  const totalExpenses = sum(state.expenses, e => e.amount);
  const totalExpensesNoSavings = sum(state.expenses.filter(e => !isSavingsCategory(e.domain)), e => e.amount);

  const txns = state.creditTransactions || [];
  const creditMonths = new Set(txns.map(t => (t.billingDate || t.date || '').slice(0, 7)).filter(Boolean)).size;
  const hasCredit = creditMonths > 0;
  const avgCredit = hasCredit ? sum(txns, t => t.amount) / creditMonths : 0;
  const avgCreditNoSavings = hasCredit
    ? sum(txns.filter(t => !isSavingsCategory(t.category)), t => t.amount) / creditMonths
    : 0;

  // Balance
  const fixedBalance = totalIncomes - totalExpenses;
  const realBalance = totalIncomes - avgCredit;
  const planVsActual = totalExpensesNoSavings - avgCreditNoSavings;
  const balancePct = totalIncomes > 0 ? (fixedBalance / totalIncomes) * 100 : 0;

  // History (one point per month, as of the 1st)
  const allMonthly = useMemo(() => toMonthlySnapshots(state.snapshots), [state.snapshots]);
  const history = range ? allMonthly.slice(-range) : allMonthly;
  const rangeLabel = history.length
    ? `${ymName(history[0].month)} – ${ymName(history[history.length - 1].month)}`
    : 'אין נתונים עדיין';

  // Change since the 1st of the current month
  const now = new Date();
  const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthStart = allMonthly.find(s => s.month === curYm);
  const monthChangePct = monthStart && monthStart.grandTotal
    ? ((grandTotal - monthStart.grandTotal) / monthStart.grandTotal) * 100
    : null;

  const incExpMax = Math.max(totalIncomes, totalExpenses, avgCredit);
  const balanceMax = Math.max(Math.abs(fixedBalance), hasCredit ? Math.abs(realBalance) : 0, hasCredit ? Math.abs(planVsActual) : 0);

  const isEmpty = grandTotal === 0 && totalIncomes === 0 && totalExpenses === 0 && !hasCredit;

  return (
    <div className="page dash2">
      {/* Header */}
      <div className="dash2-header">
        <h1 className="page-title">דשבורד</h1>
        <div className="dash2-actions">
          <Dropdown trigger={(toggle) => (
            <button className="dash2-range-btn" onClick={toggle}>
              <CalendarDays size={16} strokeWidth={1.8} />
              <span>{rangeLabel}</span>
              <ChevronDown size={14} />
            </button>
          )}>
            {RANGES.map(r => (
              <button key={r.id} className={`dd-item ${range === r.id ? 'active' : ''}`} onClick={() => setRange(r.id)}>
                {r.label}
              </button>
            ))}
          </Dropdown>
          {onNavigate && (
            <Dropdown trigger={(toggle) => (
              <button className="btn btn-primary dash2-add-btn" onClick={toggle}>
                <Plus size={16} strokeWidth={2.2} />
                <span>הוספה מהירה</span>
              </button>
            )}>
              {QUICK_ADD.map(q => (
                <button key={q.tab} className="dd-item" onClick={() => onNavigate(q.tab)}>{q.label}</button>
              ))}
            </Dropdown>
          )}
        </div>
      </div>

      {/* KPI row */}
      <div className="kpi2-grid">
        <KpiCard
          icon={Coins}
          label='סה"כ נכסים'
          value={<Money value={grandTotal} />}
          sub={monthChangePct !== null && (
            <><Num className={monthChangePct >= 0 ? 'c-green' : 'c-red'}>{sign(monthChangePct)}{fmtPct(Math.abs(monthChangePct), 1)}%</Num> החודש</>
          )}
          spark={<SparkLine data={history} dataKey="grandTotal" color={BLUE} />}
        />
        <KpiCard
          icon={PiggyBank}
          label="חסכונות"
          value={<Money value={totalSavings} />}
          spark={<SparkBars data={history} dataKey="totalSavings" />}
        />
        <KpiCard
          icon={TrendingUp}
          label="תיק השקעות"
          value={<Money value={totalInv} />}
          sub={totalInvDeposits > 0 && (
            <span className={`pill ${invProfit >= 0 ? 'pill-green' : 'pill-red'}`}>
              <Num>{sign(invReturn)}{fmtPct(Math.abs(invReturn))}%</Num>{' '}
              (<Money value={invProfit} signed />)
            </span>
          )}
          spark={<SparkLine data={history} dataKey="totalInvestments" color={GREEN} />}
        />
        <KpiCard
          icon={Scale}
          label="מאזן חודשי"
          value={<Money value={fixedBalance} signed />}
          valueClass={fixedBalance >= 0 ? 'c-green' : 'c-red'}
          sub={totalIncomes > 0 && (
            <span className={`pill ${fixedBalance >= 0 ? 'pill-green' : 'pill-red'}`}>
              {fixedBalance >= 0 ? 'חיובי' : 'שלילי'} (<Num>{Math.round(Math.abs(balancePct))}%</Num>)
            </span>
          )}
        />
      </div>

      {/* Main grid: chart 2/3, summary 1/3 */}
      <div className="dash2-main">
        <div className="dcard dash2-chart">
          <div className="dash2-chart-head">
            <h2 className="dcard-title">צמיחת נכסים לאורך זמן</h2>
            <div className="chart-legend">
              <span><i style={{ background: BLUE }} />סה"כ נכסים (<Money value={grandTotal} />)</span>
              <span><i style={{ background: GREEN }} />חסכונות (<Money value={totalSavings} />)</span>
              <span><i style={{ background: ORANGE }} />השקעות (<Money value={totalInv} />)</span>
            </div>
          </div>
          {history.length >= 2 ? (
            <ResponsiveContainer width="100%" height={290}>
              <AreaChart data={history} margin={{ top: 10, right: 6, left: 6, bottom: 0 }}>
                <defs>
                  {[['g-total', BLUE], ['g-sav', GREEN], ['g-inv', ORANGE]].map(([id, c]) => (
                    <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={c} stopOpacity={0.16} />
                      <stop offset="100%" stopColor={c} stopOpacity={0.02} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="4 4" stroke="#e8ecf3" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
                <YAxis hide />
                <Tooltip formatter={(v, name) => [`₪${fmt(v)}`, name]} />
                <Area type="monotone" dataKey="grandTotal" name='סה"כ נכסים' stroke={BLUE} strokeWidth={2.2} fill="url(#g-total)" dot={{ r: 3.5, fill: BLUE, strokeWidth: 0 }} />
                <Area type="monotone" dataKey="totalSavings" name="חסכונות" stroke={GREEN} strokeWidth={2} fill="url(#g-sav)" dot={{ r: 3.5, fill: GREEN, strokeWidth: 0 }} />
                <Area type="monotone" dataKey="totalInvestments" name="השקעות" stroke={ORANGE} strokeWidth={2} fill="url(#g-inv)" dot={{ r: 3.5, fill: ORANGE, strokeWidth: 0 }} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <p className="dash-muted">הגרף יופיע אחרי חודשיים של נתונים.</p>
          )}
        </div>

        <div className="dcard dash2-summary">
          <h2 className="dcard-title">הכנסות והוצאות</h2>
          <BarRow label="הכנסות חודשיות" value={totalIncomes} max={incExpMax} color={GREEN} />
          <BarRow label="הוצאות חודשיות קבועות" value={totalExpenses} max={incExpMax} color={SLATE} />
          {hasCredit && (
            <BarRow label="ממוצע הוצאות אשראי" hint={`${creditMonths} חודשים`} value={avgCredit} max={incExpMax} color="#4f46e5" />
          )}

          <h2 className="dcard-title dash2-sub-title">מאזן</h2>
          <BarRow label="הכנסות − הוצאות קבועות" value={fixedBalance} max={balanceMax} signed color={fixedBalance >= 0 ? GREEN : RED} />
          {hasCredit && (
            <BarRow label="הכנסות − הוצאות בפועל" value={realBalance} max={balanceMax} signed color={realBalance >= 0 ? GREEN : RED} />
          )}
          {hasCredit && (
            <BarRow label="קבועות − הוצאות בפועל" hint="ללא חיסכון" value={planVsActual} max={balanceMax} signed color={planVsActual >= 0 ? GREEN : AMBER} />
          )}
        </div>
      </div>

      <InsightsCard insights={getDashboardInsights(state)} />

      {isEmpty && (
        <div className="empty-state">
          <p>הדשבורד ריק — הוסף הוצאות, חסכונות והשקעות כדי לראות סיכום כאן</p>
        </div>
      )}
    </div>
  );
}
