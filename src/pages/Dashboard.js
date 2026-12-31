import React from 'react';
import { useApp } from '../context/AppContext';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import InsightsCard from '../components/common/InsightsCard';
import { getDashboardInsights } from '../utils/insights';
import { toMonthlySnapshots } from '../utils/snapshots';
import './Page.css';
import './Dashboard.css';

function fmt(n) { return Math.round(Number(n)).toLocaleString('he-IL'); }
function fmtDec(n, d = 2) { return Number(n).toLocaleString('he-IL', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function sum(list, fn) { return list.reduce((s, x) => s + (Number(fn(x)) || 0), 0); }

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

// Signed amount, green when ≥ 0
function Signed({ value }) {
  return (
    <span className={value >= 0 ? 'profit' : 'loss'}>
      {value > 0 ? '+' : value < 0 ? '−' : ''}₪{fmt(Math.abs(value))}
    </span>
  );
}

function Row({ label, hint, children }) {
  return (
    <div className="hero-row">
      <span>
        {label}
        {hint && <span className="row-hint">{hint}</span>}
      </span>
      <strong>{children}</strong>
    </div>
  );
}

export default function Dashboard() {
  const { state } = useApp();
  const monthlySnapshots = toMonthlySnapshots(state.snapshots);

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

  const isEmpty = grandTotal === 0 && totalIncomes === 0 && totalExpenses === 0 && !hasCredit;

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">דשבורד</h1>
      </div>

      {/* Assets + growth over time */}
      <div className="card dash-hero">
        <div className="hero-summary">
          <div className="hero-label">סה״כ נכסים</div>
          <div className="hero-value">₪{fmt(grandTotal)}</div>
          <div className="hero-rows">
            <Row label="חסכונות">₪{fmt(totalSavings)}</Row>
            <Row label="תיק השקעות">₪{fmt(totalInv)}</Row>
            <Row label="רווח תיק">
              <Signed value={invProfit} />
              <span className={`row-sub ${invReturn >= 0 ? 'profit' : 'loss'}`}>
                {invReturn >= 0 ? '+' : ''}{fmtDec(invReturn)}%
              </span>
            </Row>
          </div>
        </div>

        <div className="hero-chart">
          <div className="hero-chart-title">צמיחת נכסים לאורך זמן</div>
          {monthlySnapshots.length >= 2 ? (
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={monthlySnapshots} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={v => `₪${fmt(v)}`} tick={{ fontSize: 11 }} width={80} />
                <Tooltip formatter={(v, name) => [`₪${fmt(v)}`, name]} />
                <Legend />
                <Line type="monotone" dataKey="grandTotal" name='סה"כ נכסים' stroke="#4361ee" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="totalSavings" name="חסכונות" stroke="#3ecf8e" strokeWidth={1.5} dot={{ r: 2 }} />
                <Line type="monotone" dataKey="totalInvestments" name="השקעות" stroke="#f7932a" strokeWidth={1.5} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="dash-muted">הגרף יופיע אחרי חודשיים של נתונים.</p>
          )}
        </div>
      </div>

      <div className="dash-two-col">
        {/* Incomes / expenses */}
        <div className="card">
          <h2 className="dash-card-title">הכנסות והוצאות</h2>
          <Row label="הכנסות חודשיות"><span className="profit">₪{fmt(totalIncomes)}</span></Row>
          <Row label="הוצאות חודשיות" hint="קבועות">₪{fmt(totalExpenses)}</Row>
          <Row label="ממוצע הוצאות אשראי" hint={hasCredit ? `${creditMonths} חודשים` : null}>
            {hasCredit ? `₪${fmt(avgCredit)}` : '—'}
          </Row>
        </div>

        {/* Balance */}
        <div className="card">
          <h2 className="dash-card-title">מאזן</h2>
          <Row label="הכנסות − הוצאות קבועות"><Signed value={fixedBalance} /></Row>
          <Row label="הכנסות − הוצאות בפועל">
            {hasCredit ? <Signed value={realBalance} /> : '—'}
          </Row>
          <Row label="הוצאות קבועות − הוצאות בפועל" hint="בלי חיסכון">
            {hasCredit ? <Signed value={planVsActual} /> : '—'}
          </Row>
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
