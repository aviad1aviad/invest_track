import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import Modal from '../components/common/Modal';
import { FormField, Input, FormActions } from '../components/common/FormField';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts';
import InsightsCard from '../components/common/InsightsCard';
import { getSavingsInsights } from '../utils/insights';
import { toMonthlySnapshots } from '../utils/snapshots';
import HistoryChartModal from '../components/common/HistoryChartModal';
import './Page.css';
import './Savings.css';

const SUGGESTED_TYPES = ['מסלול מניות', 'סנפ 500', 'קרן כספית', 'מסלול כללי', 'מסלול אג"ח'];
const COLORS = ['#4361ee', '#f7ae3a', '#b5b5b5', '#3ecf8e', '#e94560', '#a259ff', '#06d6a0', '#8ecae6'];

const EMPTY_FORM = {
  name: '', type: '', fundNumber: '', managingCompany: '',
  currentAmount: '', totalDeposits: '', depositFee: '', accumulationFee: '',
};

function fmt(n) { return Number(n).toLocaleString('he-IL'); }
function fmtDec(n, d = 2) { return Number(n).toLocaleString('he-IL', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function pct(n) { return n !== '' && n !== undefined ? `${Number(n).toFixed(2)}%` : '—'; }
function fmtDate(d) {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

function calcReturn(s) {
  const current = Number(s.currentAmount) || 0;
  const deposits = Number(s.totalDeposits) || 0;
  if (!deposits) return null;
  return ((current - deposits) / deposits) * 100;
}

export default function Savings() {
  const { state, dispatch } = useApp();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [filterType, setFilterType] = useState('');
  const [filterCompany, setFilterCompany] = useState('');
  const [chartSaving, setChartSaving] = useState(null);

  const openAdd = () => { setEditing(null); setForm(EMPTY_FORM); setShowModal(true); };
  const openEdit = s => { setEditing(s); setForm({ ...s }); setShowModal(true); };
  const closeModal = () => setShowModal(false);
  const handleChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = e => {
    e.preventDefault();
    const payload = {
      ...form,
      lastUpdated: new Date().toISOString().slice(0, 10),
      currentAmount: Number(form.currentAmount),
      totalDeposits: Number(form.totalDeposits),
      depositFee: Number(form.depositFee),
      accumulationFee: Number(form.accumulationFee),
    };
    if (editing) {
      dispatch({ type: 'UPDATE_SAVING', payload: { ...payload, id: editing.id } });
    } else {
      dispatch({ type: 'ADD_SAVING', payload });
    }
    closeModal();
  };

  const handleDelete = id => {
    if (window.confirm('למחוק חיסכון זה?')) dispatch({ type: 'DELETE_SAVING', payload: id });
  };

  const total = state.savings.reduce((s, sv) => s + (Number(sv.currentAmount) || 0), 0);

  const allTypes = [...new Set(state.savings.map(s => s.type).filter(Boolean))];
  const pieData = allTypes.map((t, i) => ({
    name: t,
    value: state.savings.filter(s => s.type === t).reduce((sum, s) => sum + (Number(s.currentAmount) || 0), 0),
    color: COLORS[i % COLORS.length],
  })).filter(d => d.value > 0).sort((a, b) => b.value - a.value);

  const sortedSavings = [...state.savings].sort((a, b) => (Number(b.currentAmount) || 0) - (Number(a.currentAmount) || 0));

  const uniqueTypes = [...new Set(state.savings.map(s => s.type).filter(Boolean))].sort();
  const uniqueCompanies = [...new Set(state.savings.map(s => s.managingCompany).filter(Boolean))].sort();

  const filteredSavings = sortedSavings.filter(s =>
    (!filterType || s.type === filterType) &&
    (!filterCompany || s.managingCompany === filterCompany)
  );

  const filteredTotal = filteredSavings.reduce((s, sv) => s + (Number(sv.currentAmount) || 0), 0);

  const snapshots = toMonthlySnapshots(state.snapshots);
  const hasTotalHistory = snapshots.length >= 2;

  const getSavingChartData = (saving) =>
    snapshots
      .map(snap => {
        const d = (snap.savingsDetail || []).find(s => s.id === saving.id);
        if (!d) return null;
        return { date: snap.label, value: d.amount, deposits: d.deposits };
      })
      .filter(Boolean);

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">חסכונות</h1>
        <button className="btn btn-primary" onClick={openAdd}>+ חיסכון חדש</button>
      </div>

      <div className="savings-overview">
        <div className="card savings-total-card">
          <div className="summary-label">סה"כ חסכונות</div>
          <div className="big-number">₪{fmt(total)}</div>
          <div className="savings-type-breakdown">
            {pieData.map((entry) => (
              <div key={entry.name} className="type-row">
                <span className="type-dot" style={{ background: entry.color }} />
                <span className="type-name">{entry.name}</span>
                <span className="type-pct">{total > 0 ? ((entry.value / total) * 100).toFixed(1) : 0}%</span>
                <span className="type-amount">₪{fmt(entry.value)}</span>
              </div>
            ))}
          </div>
        </div>

        {pieData.length > 0 && (
          <div className="card savings-chart-card">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%"
                  innerRadius={50} outerRadius={90}>
                  {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={v => `₪${fmt(v)}`} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Historical total chart */}
      {hasTotalHistory && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="history-chart-title">צמיחת חסכונות לאורך זמן</div>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={snapshots} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={v => `₪${fmt(v)}`} tick={{ fontSize: 11 }} width={88} />
              <Tooltip formatter={v => `₪${fmt(v)}`} />
              <Line type="monotone" dataKey="totalSavings" name="חסכונות" stroke="#4361ee" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {state.savings.length > 0 && (
        <InsightsCard insights={getSavingsInsights(state.savings)} />
      )}

      {(uniqueTypes.length > 1 || uniqueCompanies.length > 1) && (
        <div className="filter-bar">
          {uniqueTypes.length > 1 && (
            <select className="filter-select" value={filterType} onChange={e => setFilterType(e.target.value)}>
              <option value="">כל המסלולים</option>
              {uniqueTypes.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          )}
          {uniqueCompanies.length > 1 && (
            <select className="filter-select" value={filterCompany} onChange={e => setFilterCompany(e.target.value)}>
              <option value="">כל החברות המנהלות</option>
              {uniqueCompanies.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
          {(filterType || filterCompany) && (
            <button className="filter-clear" onClick={() => { setFilterType(''); setFilterCompany(''); }}>✕ נקה</button>
          )}
        </div>
      )}

      {/* Desktop table */}
      <div className="card desktop-only" style={{ marginTop: 0 }}>
        <div className="savings-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>שם קרן</th><th>מסלול</th><th>חברה מנהלת</th><th>מס' קופה</th>
                <th>סכום עדכני</th><th>סה"כ הפקדות</th><th>רווח</th><th>תשואה</th>
                <th>% מהתיק</th><th>נכון לתאריך</th><th>דמי ניהול הפקדה</th><th>דמי ניהול צבירה</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filteredSavings.map(s => {
                const ret = calcReturn(s);
                const profit = (Number(s.currentAmount) || 0) - (Number(s.totalDeposits) || 0);
                return (
                  <tr key={s.id}>
                    <td><strong>{s.name}</strong></td>
                    <td><span className="badge">{s.type}</span></td>
                    <td>{s.managingCompany || '—'}</td>
                    <td>{s.fundNumber || '—'}</td>
                    <td className="num">₪{fmt(s.currentAmount)}</td>
                    <td className="num">{s.totalDeposits ? `₪${fmt(s.totalDeposits)}` : '—'}</td>
                    <td className={profit >= 0 ? 'positive' : 'negative'}>
                      {s.totalDeposits ? `${profit >= 0 ? '+' : ''}₪${fmt(profit)}` : '—'}
                    </td>
                    <td className={ret !== null ? (ret >= 0 ? 'positive' : 'negative') : ''}>
                      {ret !== null ? `${ret >= 0 ? '+' : ''}${fmtDec(ret)}%` : '—'}
                    </td>
                    <td className="num">{total > 0 ? ((s.currentAmount / total) * 100).toFixed(1) : 0}%</td>
                    <td>{fmtDate(s.lastUpdated)}</td>
                    <td className="num">{pct(s.depositFee)}</td>
                    <td className="num">{pct(s.accumulationFee)}</td>
                    <td className="actions-cell">
                      <button className="icon-btn" title="היסטוריה" onClick={() => setChartSaving(s)}>📈</button>
                      <button className="icon-btn" onClick={() => openEdit(s)}>✏️</button>
                      <button className="icon-btn" onClick={() => handleDelete(s.id)}>🗑️</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {filteredSavings.length > 0 && (
              <tfoot>
                <tr className="total-row">
                  <td colSpan={4}><strong>סה"כ{(filterType || filterCompany) ? ' (מסונן)' : ''}</strong></td>
                  <td className="num"><strong>₪{fmt(filteredTotal)}</strong></td>
                  <td colSpan={8} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {state.savings.length === 0 && (
          <div className="empty-state">
            <p>אין חסכונות עדיין</p>
            <button className="btn btn-primary" onClick={openAdd}>הוסף חיסכון ראשון</button>
          </div>
        )}
      </div>

      {/* Mobile cards */}
      <div className="mobile-only">
        {filteredSavings.length === 0 && (
          <div className="empty-state">
            <p>אין חסכונות עדיין</p>
            <button className="btn btn-primary" onClick={openAdd}>הוסף חיסכון ראשון</button>
          </div>
        )}
        {filteredSavings.map(s => {
          const ret = calcReturn(s);
          const profit = (Number(s.currentAmount) || 0) - (Number(s.totalDeposits) || 0);
          return (
            <div key={s.id} className="mcard">
              <div className="mcard-header">
                <span className="mcard-name">{s.name}</span>
                {s.type && <span className="badge">{s.type}</span>}
                <div className="mcard-actions">
                  <button className="icon-btn" title="היסטוריה" onClick={() => setChartSaving(s)}>📈</button>
                  <button className="icon-btn" onClick={() => openEdit(s)}>✏️</button>
                  <button className="icon-btn" onClick={() => handleDelete(s.id)}>🗑️</button>
                </div>
              </div>
              <div className="mcard-row">
                <div className="mcard-stat">
                  <span className="mcard-label">סכום עדכני</span>
                  <span className="mcard-value">₪{fmt(s.currentAmount)}</span>
                </div>
                <div className="mcard-stat">
                  <span className="mcard-label">סה"כ הפקדות</span>
                  <span className="mcard-value">{s.totalDeposits ? `₪${fmt(s.totalDeposits)}` : '—'}</span>
                </div>
              </div>
              <div className="mcard-row">
                <div className="mcard-stat">
                  <span className="mcard-label">רווח</span>
                  <span className={`mcard-value ${s.totalDeposits ? (profit >= 0 ? 'positive' : 'negative') : ''}`}>
                    {s.totalDeposits ? `${profit >= 0 ? '+' : ''}₪${fmt(profit)}` : '—'}
                  </span>
                </div>
                <div className="mcard-stat">
                  <span className="mcard-label">תשואה</span>
                  <span className={`mcard-value ${ret !== null ? (ret >= 0 ? 'positive' : 'negative') : ''}`}>
                    {ret !== null ? `${ret >= 0 ? '+' : ''}${fmtDec(ret)}%` : '—'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
        {filteredSavings.length > 0 && (
          <div className="mcard-total">
            <span>סה"כ{(filterType || filterCompany) ? ' (מסונן)' : ' חסכונות'}</span>
            <span>₪{fmt(filteredTotal)}</span>
          </div>
        )}
      </div>

      {showModal && (
        <Modal title={editing ? 'עריכת חיסכון' : 'חיסכון חדש'} onClose={closeModal}>
          <form onSubmit={handleSubmit}>
            <FormField label="שם קרן">
              <Input name="name" value={form.name} onChange={handleChange} placeholder="קרן פנסיה / השתלמות..." required />
            </FormField>
            <FormField label="מסלול">
              <Input name="type" value={form.type} onChange={handleChange}
                placeholder="מסלול מניות, סנפ 500..." list="savings-types-list" />
              <datalist id="savings-types-list">
                {SUGGESTED_TYPES.map(t => <option key={t} value={t} />)}
              </datalist>
            </FormField>
            <FormField label="חברה מנהלת">
              <Input name="managingCompany" value={form.managingCompany} onChange={handleChange} placeholder="מור, מגדל, אלטשולר..." />
            </FormField>
            <FormField label="מספר קופה">
              <Input name="fundNumber" value={form.fundNumber} onChange={handleChange} placeholder="מספר קופה (אופציונלי)" />
            </FormField>
            <FormField label="סכום עדכני (₪)">
              <Input name="currentAmount" type="number" value={form.currentAmount} onChange={handleChange} placeholder="0" min="0" required />
            </FormField>
            <FormField label={'סה"כ הפקדות (₪)'}>
              <Input name="totalDeposits" type="number" value={form.totalDeposits} onChange={handleChange} placeholder="0" min="0" />
            </FormField>
            <FormField label="דמי ניהול הפקדה (%)">
              <Input name="depositFee" type="number" step="0.01" value={form.depositFee} onChange={handleChange} placeholder="0.00" />
            </FormField>
            <FormField label="דמי ניהול צבירה (%)">
              <Input name="accumulationFee" type="number" step="0.001" value={form.accumulationFee} onChange={handleChange} placeholder="0.000" />
            </FormField>
            <FormActions onCancel={closeModal} submitLabel={editing ? 'עדכן' : 'הוסף'} />
          </form>
        </Modal>
      )}

      {chartSaving && (
        <HistoryChartModal
          name={chartSaving.name}
          data={getSavingChartData(chartSaving)}
          onClose={() => setChartSaving(null)}
        />
      )}
    </div>
  );
}
