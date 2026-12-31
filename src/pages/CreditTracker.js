import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import Modal from '../components/common/Modal';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import * as XLSX from 'xlsx';
import { getExpenseDomains, guessDomain, resolveDomain, UNLINKED } from '../utils/categoryMap';
import './Page.css';
import './CreditTracker.css';

// ── Categories ─────────────────────────────────────────────────────────────────
const CATEGORIES = [
  'מזון וסופרמרקט',
  'מסעדות ואוכל בחוץ',
  'תחבורה ודלק',
  'בריאות ורוקחות',
  'ביגוד והנעלה',
  'בית וריהוט',
  'בידור ופנאי',
  'חינוך וספרים',
  'נסיעות ותיירות',
  'תקשורת ואינטרנט',
  'ביטוחים',
  'מנויים ושירותים',
  'קניות אונליין',
  'שונות',
];

const CATEGORY_COLORS = [
  '#4361ee', '#f7932a', '#3ecf8e', '#f7ae3a', '#e94560', '#a259ff',
  '#b5b5b5', '#06d6a0', '#8ecae6', '#4895ef', '#fb8500', '#2d6a4f',
  '#d62828', '#999',
];

// ── Classification rules (keyword → category) ─────────────────────────────────
const RULES = [
  // Food & supermarkets
  { keywords: ['שופרסל', 'רמי לוי', 'מגה', 'ויקטורי', 'יינות ביתן', 'מחסני השוק', 'אושר עד', 'סופרמרקט', 'קו-אופ', 'AM:PM', 'freshmarket', 'fresh market'], category: 'מזון וסופרמרקט' },
  // Restaurants & food out
  { keywords: ['מקדונלד', 'קפה', 'פיצה', 'בורגר', 'שווארמה', 'פלאפל', 'מסעדה', 'מסעדות', 'הסושי', 'wolt', 'ten bis', 'tenbis', 'mishloha', 'משלוחה', 'ארומה', 'עוגיות', 'בית קפה', 'גוטה', 'cafe', 'resto'], category: 'מסעדות ואוכל בחוץ' },
  // Transport & fuel
  { keywords: ['סונול', 'פז', 'דלק', 'אלון', 'ten', 'גז', 'טסט', 'רישוי', 'רכבת', 'אגד', 'דן', 'מטרו', 'מוניות', 'גט', 'uber', 'bolt', 'parking', 'חניה', 'כביש 6', 'נתיבי איילון'], category: 'תחבורה ודלק' },
  // Health
  { keywords: ['בית מרקחת', 'סופר-פארם', 'superpharm', 'נאוטיליוס', 'קופת חולים', 'מכבי', 'לאומית', 'クリニック', 'קליניקה', 'רופא', 'דנטל', 'שיניים', 'ביטוח בריאות', 'תרופות'], category: 'בריאות ורוקחות' },
  // Clothing
  { keywords: ['זארה', 'H&M', 'MANGO', 'PULL', 'FOX', 'קסטרו', 'סטינה', 'בגדים', 'הנעלה', 'נעליים', 'adidas', 'nike', 'new balance', 'GANT', 'tommy'], category: 'ביגוד והנעלה' },
  // Home & furniture
  { keywords: ['IKEA', 'איקאה', 'home center', 'כהן עם', 'ACE', 'אייס', 'שופ אנד שופ', 'רהיטים', 'ריהוט', 'חשמל', 'מגה or', 'שקם', 'כהן'], category: 'בית וריהוט' },
  // Entertainment
  { keywords: ['סינמה', 'קולנוע', 'yes', 'netflix', 'spotify', 'disney', 'apple tv', 'steam', 'playstation', 'xbox', 'בידור', 'מופע', 'תאטרון', 'כרטיס'], category: 'בידור ופנאי' },
  // Education
  { keywords: ['ספר', 'אוניברסיטה', 'מכללה', 'קורס', 'חוג', 'לימוד', 'בית ספר', 'פדגוגי', 'amazon kindle'], category: 'חינוך וספרים' },
  // Travel
  { keywords: ['אל על', 'ראיין', 'wizz', 'booking', 'airbnb', 'מלון', 'טיסה', 'נסיעה', 'תיירות', 'agoda', 'expedia', 'אטרקציה'], category: 'נסיעות ותיירות' },
  // Communication
  { keywords: ['סלקום', 'פרטנר', 'הוט', 'bezeq', 'בזק', '012', '013', 'גולן', 'רמי לוי תקשורת', 'internet', 'אינטרנט', 'טלפון', 'נייד'], category: 'תקשורת ואינטרנט' },
  // Insurance
  { keywords: ['ביטוח', 'איילון', 'מגדל', 'הפניקס', 'הראל', 'כלל ביטוח', 'מנורה', 'ביטוחים', 'insurance'], category: 'ביטוחים' },
  // Subscriptions
  { keywords: ['מנוי', 'subscription', 'חידוש', 'google', 'microsoft', 'apple', 'icloud', 'dropbox', 'zoom', 'slack', 'adobe', 'canva', 'wix', 'godaddy'], category: 'מנויים ושירותים' },
  // Online shopping
  { keywords: ['amazon', 'aliexpress', 'ebay', 'shein', 'ASOS', 'paypal', 'אמזון', 'עלי אקספרס', 'אי ביי', 'online'], category: 'קניות אונליין' },
];

// Keyword-only fallback (used for re-classification without branch context)
function autoClassifyKeyword(description) {
  const lower = description.toLowerCase();
  for (const rule of RULES) {
    if (rule.keywords.some(kw => lower.includes(kw.toLowerCase()))) {
      return rule.category;
    }
  }
  return null;
}

// Full classify: descriptionMap → branchMap → keywords
function autoClassify(description, branch, branchMap, descriptionMap) {
  if (description && descriptionMap && descriptionMap[description]) return descriptionMap[description];
  if (branch && branchMap && branchMap[branch]) return branchMap[branch];
  return autoClassifyKeyword(description);
}

// ── Excel parsing ──────────────────────────────────────────────────────────────
function parseIsraeliDate(val, swapDayMonth = false) {
  if (!val) return null;
  if (typeof val === 'number') {
    const d = new Date(Math.round((val - 25569) * 86400 * 1000));
    return d.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  const match = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (match) {
    const [, a, b, y] = match;
    let [d, m] = swapDayMonth ? [b, a] : [a, b];
    // Auto-fix: if parsed month is impossible (>12), the file uses MM/DD — swap automatically
    if (parseInt(m, 10) > 12) { [d, m] = [m, d]; }
    const year = y.length === 2 ? '20' + y : y;
    return `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return str;
}

// Fix already-stored dates where day/month were swapped (e.g. "2026-20-05" → "2026-05-20")
function normalizeDate(dateStr) {
  if (!dateStr || dateStr.length < 10) return dateStr || '';
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m && parseInt(m[2], 10) > 12 && parseInt(m[3], 10) <= 12) {
    return `${m[1]}-${m[3]}-${m[2]}`;
  }
  return dateStr;
}

// Returns a signed amount. Negative = refund/credit ("-120", "120-", "(120)").
// Refunds are imported with the minus sign and marked in the UI so the user can
// review and delete them manually (not dropped automatically, to avoid losing real charges).
function parseAmount(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return val;
  const str = String(val).trim();
  const negative = str.includes('-') || /^\(.*\)$/.test(str);
  const num = parseFloat(str.replace(/[₪,\s()-]/g, ''));
  if (isNaN(num)) return null;
  return negative ? -Math.abs(num) : Math.abs(num);
}

// Display amount with a leading minus for refunds
function fmtAmount(n) {
  return n < 0 ? `−₪${fmt(Math.abs(n))}` : `₪${fmt(n)}`;
}

function detectColumns(header) {
  // Normalize \r\n within cells (common in Israeli bank exports like Diners/Mastercard)
  const h = header.map(c => String(c || '').replace(/[\r\n]+/g, ' ').trim());
  const find = (...terms) => h.findIndex(c => terms.some(t => c.includes(t)));
  // Credit card: שם בית עסק / Bank: סוג תנועה
  const descCol = find('שם בית עסק', 'שם עסק', 'סוג תנועה', 'פרטי עסקה', 'פירוט', 'תיאור', 'עסק');
  const billingDateCol = find('תאריך חיוב', 'תאריך קרדיט', 'תאריך חיוב בפועל', 'חיוב בתאריך');
  const dateCol = find('תאריך עסקה', 'תאריך');
  // Credit: סכום חיוב / Bank debit: חובה / Bank credit: זכות
  const amountCol = find('סכום חיוב', 'סכום עסקה', 'חובה', 'סכום', 'amount');
  return {
    dateCol,
    billingDateCol,
    descCol,
    amountCol,
    branchCol: find('ענף', 'תחום', 'קטגוריה', 'סוג עסקה'),
  };
}

// Load raw rows + auto-detect columns — does NOT fully parse yet
function loadRawFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        // Try all sheets; pick the one where we can detect a valid header (date+amount)
        let allRows = [];
        let chosenSheet = null;
        for (const name of wb.SheetNames) {
          const sheet = wb.Sheets[name];
          const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
          const hasHeader = rows.slice(0, 25).some(r => {
            const c = detectColumns(r);
            return c.dateCol >= 0 && c.amountCol >= 0;
          });
          if (hasHeader || rows.length > allRows.length) { allRows = rows; chosenSheet = sheet; }
          if (hasHeader) break;
        }

        let headerIdx = -1;
        let detectedCols = null;
        for (let i = 0; i < Math.min(25, allRows.length); i++) {
          const c = detectColumns(allRows[i]);
          if (c.dateCol >= 0 && c.amountCol >= 0) {
            headerIdx = i;
            detectedCols = c;
            break;
          }
        }
        // Fallback: use first non-empty row as header even if we can't detect desc
        if (headerIdx < 0) {
          for (let i = 0; i < Math.min(25, allRows.length); i++) {
            if (allRows[i].some(c => c !== '')) { headerIdx = i; break; }
          }
          detectedCols = { dateCol: -1, billingDateCol: -1, descCol: -1, amountCol: -1, branchCol: -1 };
        }

        // Normalize \r\n in header labels for display
        const headers = (allRows[headerIdx] || []).map((c, i) => ({
          label: String(c || `עמודה ${i + 1}`).replace(/[\r\n]+/g, ' ').trim(),
          idx: i,
        }));

        // Extract global billing date from pre-header rows (e.g. "עסקאות לחיוב ב-10/06/2026")
        let globalBillingDate = '';
        const scanLimit = headerIdx >= 0 ? headerIdx : Math.min(10, allRows.length);
        for (let i = 0; i < scanLimit; i++) {
          const text = allRows[i].map(c => String(c || '')).join(' ');
          const m = text.match(/לחיוב ב-(\d{1,2}\/\d{1,2}\/\d{4})/);
          if (m) { globalBillingDate = parseIsraeliDate(m[1]) || ''; break; }
        }

        // Fix Israeli bank numeric date cells: format code "m/d/yy" in Hebrew locale means D/M/YY.
        // The bank displays "10/6/26" = June 10, but XLSX interprets the serial as October 6.
        // Solution: use SSF to get the formatted string, then parseIsraeliDate treats it as DD/MM/YY.
        if (chosenSheet && detectedCols) {
          const dateCols = [detectedCols.dateCol, detectedCols.billingDateCol].filter(c => c >= 0);
          for (let i = headerIdx + 1; i < allRows.length; i++) {
            for (const col of dateCols) {
              const cell = chosenSheet[XLSX.utils.encode_cell({ r: i, c: col })];
              if (cell && cell.t === 'n' && cell.z === 'm/d/yy') {
                allRows[i][col] = XLSX.SSF.format(cell.z, cell.v);
              }
            }
          }
        }

        const previewRows = allRows.slice(headerIdx + 1, headerIdx + 6);

        resolve({ headers, previewRows, allRows, headerIdx, detectedCols, globalBillingDate });
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsArrayBuffer(file);
  });
}

function parseWithCols(allRows, headerIdx, cols, globalBillingDate = '', branchMap = {}, descriptionMap = {}) {
  const rows = allRows.slice(headerIdx + 1);
  return rows
    .filter(r => r[cols.descCol] !== '' && r[cols.descCol] !== undefined && r[cols.amountCol] !== '')
    .map((r, i) => {
      const amount = parseAmount(r[cols.amountCol]);
      if (!amount) return null; // empty or zero; negatives (refunds) are kept
      const description = String(r[cols.descCol]).trim();
      if (!description) return null;
      const branch = cols.branchCol >= 0 ? String(r[cols.branchCol] || '').trim() : '';
      const txDate = parseIsraeliDate(r[cols.dateCol]) || '';
      // Use per-row billing date column if mapped, otherwise fall back to global billing date from file header
      const billingDate = cols.billingDateCol >= 0
        ? (parseIsraeliDate(r[cols.billingDateCol]) || globalBillingDate)
        : globalBillingDate;
      return {
        id: Date.now() + i + Math.random(),
        date: txDate,
        billingDate,
        description,
        amount,
        branch,
        category: autoClassify(description, branch, branchMap, descriptionMap),
        manual: false,
      };
    })
    .filter(Boolean);
}

// ── Helper fns ─────────────────────────────────────────────────────────────────
function fmt(n) { return Math.round(Number(n)).toLocaleString('he-IL'); }

function getCategoryColor(cat, activeCategories) {
  const list = activeCategories && activeCategories.length > 0 ? activeCategories : CATEGORIES;
  const idx = list.indexOf(cat);
  return idx >= 0 ? CATEGORY_COLORS[idx % CATEGORY_COLORS.length] : '#b5b5b5';
}

function getMonth(dateStr) {
  const fixed = normalizeDate(dateStr);
  if (!fixed || fixed.length < 7) return null;
  return fixed.slice(0, 7); // YYYY-MM
}

function fmtMonth(ym) {
  if (!ym) return '';
  const [y, m] = ym.split('-');
  const names = ['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
  return `${names[parseInt(m, 10) - 1]} ${y}`;
}

// ── CategorySelect ─────────────────────────────────────────────────────────────
function CategorySelect({ value, onChange, categories }) {
  const cats = categories && categories.length > 0 ? categories : CATEGORIES;
  return (
    <select
      className="cat-select"
      value={value || ''}
      onChange={e => onChange(e.target.value || null)}
    >
      <option value="">— לא מסווג —</option>
      {cats.map(c => <option key={c} value={c}>{c}</option>)}
    </select>
  );
}

// ── Multi-category filter dropdown ────────────────────────────────────────────
function MultiCategoryFilter({ categories, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef();

  useEffect(() => {
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const toggle = cat => onChange(
    selected.includes(cat) ? selected.filter(c => c !== cat) : [...selected, cat]
  );

  const label = selected.length === 0 ? 'כל הקטגוריות' : `${selected.length} קטגוריות ▾`;

  return (
    <div className="multi-cat-filter" ref={ref}>
      <button
        className={`filter-select multi-cat-trigger ${selected.length > 0 ? 'active' : ''}`}
        onClick={() => setOpen(p => !p)}
      >
        {label}
      </button>
      {open && (
        <div className="multi-cat-dropdown">
          {categories.map(cat => (
            <label key={cat} className="multi-cat-option">
              <input type="checkbox" checked={selected.includes(cat)} onChange={() => toggle(cat)} />
              <span>{cat}</span>
            </label>
          ))}
          {selected.length > 0 && (
            <button className="filter-clear multi-cat-clear" onClick={() => { onChange([]); setOpen(false); }}>
              ✕ נקה בחירה
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Category Settings modal ────────────────────────────────────────────────────
function CategorySettingsModal({ onClose, onSave, initialCategories, initialBranchMap, initialDescriptionMap, initialDomainMap, expenseDomains, knownBranches, branchSuggestions, descriptionSuggestions }) {
  const [categories, setCategories] = useState(initialCategories);
  // Pre-fill guesses for categories the user hasn't linked yet, so they're visible and saved
  const [domainMap, setDomainMap] = useState(() => {
    const m = { ...initialDomainMap };
    initialCategories.forEach(c => {
      // guess when not linked yet, or linked to a domain that no longer exists in fixed expenses
      if (!(c in m) || (m[c] && !expenseDomains.includes(m[c]))) m[c] = guessDomain(c, expenseDomains);
    });
    return m;
  });
  const [branchMap, setBranchMap] = useState({ ...initialBranchMap });
  const [descriptionMap, setDescriptionMap] = useState({ ...initialDescriptionMap });
  const [newCatName, setNewCatName] = useState('');
  const [editingCat, setEditingCat] = useState(null); // { original, value }
  const [renames, setRenames] = useState({});          // { oldName: newName }

  const addCategory = () => {
    const name = newCatName.trim();
    if (!name || categories.includes(name)) return;
    setCategories(prev => [...prev, name]);
    setDomainMap(prev => ({ ...prev, [name]: guessDomain(name, expenseDomains) }));
    setNewCatName('');
  };

  const removeCategory = cat => {
    setCategories(prev => prev.filter(c => c !== cat));
    setDomainMap(prev => { const next = { ...prev }; delete next[cat]; return next; });
    setBranchMap(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => { if (next[k] === cat) delete next[k]; });
      return next;
    });
    setDescriptionMap(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => { if (next[k] === cat) delete next[k]; });
      return next;
    });
  };

  const setDescMapping = (desc, cat) => {
    setDescriptionMap(prev => {
      const next = { ...prev };
      if (!cat) delete next[desc]; else next[desc] = cat;
      return next;
    });
  };

  const startEdit = cat => setEditingCat({ original: cat, value: cat });

  const confirmEdit = () => {
    if (!editingCat) return;
    const newName = editingCat.value.trim();
    if (!newName || (newName !== editingCat.original && categories.includes(newName))) {
      setEditingCat(null); return;
    }
    if (newName === editingCat.original) { setEditingCat(null); return; }
    const old = editingCat.original;
    setCategories(prev => prev.map(c => c === old ? newName : c));
    setDomainMap(prev => {
      const next = { ...prev, [newName]: prev[old] || '' };
      delete next[old];
      return next;
    });
    setBranchMap(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => { if (next[k] === old) next[k] = newName; });
      return next;
    });
    setDescriptionMap(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => { if (next[k] === old) next[k] = newName; });
      return next;
    });
    setRenames(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => { if (next[k] === old) next[k] = newName; });
      next[old] = newName;
      return next;
    });
    setEditingCat(null);
  };

  const setMapping = (branch, cat) => {
    setBranchMap(prev => {
      const next = { ...prev };
      if (!cat) delete next[branch]; else next[branch] = cat;
      return next;
    });
  };

  return (
    <Modal title="ניהול קטגוריות" onClose={onClose} width={700}>
      <div className="credit-import">

        {/* Categories list */}
        <div>
          <div className="col-map-title" style={{ marginBottom: 10 }}>הקטגוריות שלי</div>
          <div className="cat-chips">
            {categories.map(cat => (
              editingCat && editingCat.original === cat ? (
                <span key={cat} className="cat-chip cat-chip-editing">
                  <input
                    className="cat-edit-input"
                    value={editingCat.value}
                    autoFocus
                    onChange={e => setEditingCat(p => ({ ...p, value: e.target.value }))}
                    onKeyDown={e => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') setEditingCat(null); }}
                  />
                  <button className="cat-chip-confirm" onClick={confirmEdit} title="אשר">✓</button>
                  <button className="cat-chip-remove" onClick={() => setEditingCat(null)} title="בטל">✕</button>
                </span>
              ) : (
                <span key={cat} className="cat-chip">
                  {cat}
                  <button className="cat-chip-edit" onClick={() => startEdit(cat)} title="שנה שם">✏️</button>
                  <button className="cat-chip-remove" onClick={() => removeCategory(cat)} title="מחק">×</button>
                </span>
              )
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <input
              className="credit-card-name-input"
              style={{ flex: 1 }}
              placeholder="שם קטגוריה חדשה..."
              value={newCatName}
              onChange={e => setNewCatName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addCategory()}
            />
            <button className="btn btn-secondary" onClick={addCategory}>+ הוסף</button>
          </div>
        </div>

        {/* Credit category → fixed-expense domain (for planned vs. actual) */}
        <div>
          <div className="col-map-title" style={{ marginBottom: 4 }}>שיוך להוצאות הקבועות</div>
          <div className="domain-map-hint">לאיזו קטגוריה של ההוצאות הקבועות כל קטגוריה שייכת — לצורך השוואת מתוכנן מול בפועל</div>
          <div className="domain-map-grid">
            {categories.map(cat => (
              <label key={cat} className="domain-map-row">
                <span className="domain-map-cat">
                  <span className="legend-dot" style={{ background: getCategoryColor(cat, categories) }} />
                  {cat}
                </span>
                <span className="domain-map-arrow">←</span>
                <select
                  className="filter-select"
                  value={domainMap[cat] || ''}
                  onChange={e => setDomainMap(prev => ({ ...prev, [cat]: e.target.value }))}
                >
                  <option value="">— לא משויך —</option>
                  {expenseDomains.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
            ))}
          </div>
        </div>

        {/* Suggestions */}
        {(branchSuggestions.length > 0 || descriptionSuggestions.length > 0) && (
          <div>
            <div className="col-map-title" style={{ marginBottom: 10 }}>
              💡 הצעות לסיווג
              <span style={{ fontSize: '0.78rem', fontWeight: 400, color: '#888', marginRight: 8 }}>
                פעולות שחוזרות ועדיין לא ממופות
              </span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ fontSize: '0.9rem' }}>
                <thead>
                  <tr><th>פעולה</th><th>סוג</th><th>כמות</th><th>קטגוריה</th></tr>
                </thead>
                <tbody>
                  {branchSuggestions.map(({ branch, count }) => (
                    <tr key={'b_' + branch} style={{ background: '#fffbe6' }}>
                      <td>{branch}</td>
                      <td style={{ color: '#888', fontSize: '0.8rem' }}>ענף</td>
                      <td style={{ textAlign: 'center' }}>{count}</td>
                      <td>
                        <select className="filter-select" value={branchMap[branch] || ''} onChange={e => setMapping(branch, e.target.value)}>
                          <option value="">— בחר קטגוריה —</option>
                          {categories.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                  {descriptionSuggestions.map(({ description, count }) => (
                    <tr key={'d_' + description} style={{ background: '#f0f7ff' }}>
                      <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{description}</td>
                      <td style={{ color: '#888', fontSize: '0.8rem' }}>שם עסק</td>
                      <td style={{ textAlign: 'center' }}>{count}</td>
                      <td>
                        <select className="filter-select" value={descriptionMap[description] || ''} onChange={e => setDescMapping(description, e.target.value)}>
                          <option value="">— בחר קטגוריה —</option>
                          {categories.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Branch → category mapping */}
        {knownBranches.length > 0 && (
          <div>
            <div className="col-map-title" style={{ marginBottom: 10 }}>מיפוי ענף ← קטגוריה</div>
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ fontSize: '0.9rem' }}>
                <thead>
                  <tr><th>ענף (מהקובץ)</th><th>קטגוריה</th></tr>
                </thead>
                <tbody>
                  {knownBranches.map(branch => (
                    <tr key={branch}>
                      <td>{branch}</td>
                      <td>
                        <select className="filter-select" value={branchMap[branch] || ''} onChange={e => setMapping(branch, e.target.value)}>
                          <option value="">— לא מסווג —</option>
                          {categories.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Description → category mapping */}
        {Object.keys(descriptionMap).length > 0 && (
          <div>
            <div className="col-map-title" style={{ marginBottom: 10 }}>מיפוי שם עסק ← קטגוריה</div>
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ fontSize: '0.9rem' }}>
                <thead>
                  <tr><th>שם עסק</th><th>קטגוריה</th></tr>
                </thead>
                <tbody>
                  {Object.entries(descriptionMap).map(([desc, cat]) => (
                    <tr key={desc}>
                      <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{desc}</td>
                      <td>
                        <select className="filter-select" value={cat} onChange={e => setDescMapping(desc, e.target.value)}>
                          <option value="">— הסר מיפוי —</option>
                          {categories.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="credit-import-footer">
          <span className="credit-import-summary">
            {Object.keys(branchMap).length} ענפים · {Object.keys(descriptionMap).length} עסקים ממופים
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary" onClick={onClose}>ביטול</button>
            <button className="btn btn-primary" onClick={() => onSave({ newCategories: categories, newBranchMap: branchMap, newDescriptionMap: descriptionMap, newDomainMap: domainMap, renames })}>
              שמור ויישם
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ── Import modal ───────────────────────────────────────────────────────────────
function ImportModal({ onImport, onClose, branchMap, descriptionMap, categories }) {
  const [sourceType, setSourceType] = useState('credit'); // 'credit' | 'bank'
  const [cardName, setCardName] = useState('');
  const [file, setFile] = useState(null);
  const [rawData, setRawData] = useState(null);   // { headers, previewRows, allRows, headerIdx, detectedCols }
  const [cols, setCols] = useState(null);          // { dateCol, descCol, amountCol }
  const [parsed, setParsed] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('classified');
  const [step, setStep] = useState('file');        // 'file' | 'map' | 'review'
  const fileRef = useRef();

  const handleFile = async e => {
    const f = e.target.files[0];
    if (!f) return;
    setFile(f);
    setLoading(true); setError(''); setRawData(null); setParsed(null); setCols(null);
    try {
      const raw = await loadRawFile(f);
      setRawData(raw);
      setCols(raw.detectedCols);
      setStep('map');
    } catch (err) {
      setError(err.message || 'שגיאה בקריאת הקובץ');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyCols = () => {
    if (cols.dateCol < 0 || cols.descCol < 0 || cols.amountCol < 0) {
      setError('יש לבחור עמודה לכל שדה (תאריך, תיאור, סכום)');
      return;
    }
    setError('');
    try {
      const txns = parseWithCols(rawData.allRows, rawData.headerIdx, cols, rawData.globalBillingDate || '', branchMap || {}, descriptionMap || {});
      if (txns.length === 0) { setError('לא נמצאו שורות עם נתונים תקינים'); return; }
      setParsed(txns);
      setStep('review');
    } catch (err) {
      setError(err.message || 'שגיאה בניתוח הנתונים');
    }
  };

  const updateCategory = (id, cat) => {
    setParsed(prev => prev.map(t => t.id === id ? { ...t, category: cat, manual: true } : t));
  };

  const classified = parsed ? parsed.filter(t => t.category) : [];
  const unclassified = parsed ? parsed.filter(t => !t.category) : [];

  const handleConfirm = () => {
    if (!parsed) return;
    const defaultName = sourceType === 'bank' ? 'חשבון בנק' : 'כרטיס אשראי';
    const tagged = parsed.map(t => ({ ...t, cardName: cardName || defaultName, sourceType }));
    onImport(tagged);
  };

  const ColSelect = ({ label, field }) => (
    <div className="col-map-row">
      <span className="col-map-label">{label}</span>
      <select
        className="filter-select"
        value={cols[field] >= 0 ? cols[field] : ''}
        onChange={e => setCols(c => ({ ...c, [field]: e.target.value === '' ? -1 : Number(e.target.value) }))}
      >
        <option value="">— לא נבחר —</option>
        {(rawData?.headers || []).map(h => (
          <option key={h.idx} value={h.idx}>{h.label || `עמודה ${h.idx + 1}`}</option>
        ))}
      </select>
    </div>
  );

  return (
    <Modal title="ייבוא פעולות" onClose={onClose}>
      <div className="credit-import">

        {/* Source type toggle */}
        <div className="source-type-toggle">
          <button
            className={`source-type-btn ${sourceType === 'credit' ? 'active' : ''}`}
            onClick={() => setSourceType('credit')}
          >💳 כרטיס אשראי</button>
          <button
            className={`source-type-btn ${sourceType === 'bank' ? 'active' : ''}`}
            onClick={() => setSourceType('bank')}
          >🏦 חשבון בנק</button>
        </div>

        {/* Always-visible: source name + file picker */}
        <div className="credit-import-top">
          <div className="credit-import-field">
            <label>{sourceType === 'bank' ? 'שם החשבון' : 'שם הכרטיס'}</label>
            <input
              className="credit-card-name-input"
              value={cardName}
              onChange={e => setCardName(e.target.value)}
              placeholder={sourceType === 'bank' ? 'מזרחי עו"ש, הפועלים...' : 'ויזה הפועלים, כאל, מסטרקארד...'}
            />
          </div>
          <div className="credit-import-field">
            <label>קובץ אקסל</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button className="btn btn-secondary" onClick={() => fileRef.current.click()}>
                📂 בחר קובץ
              </button>
              {file && <span className="file-name">{file.name}</span>}
            </div>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} style={{ display: 'none' }} />
          </div>
        </div>

        {loading && <div className="credit-loading">קורא קובץ...</div>}
        {error && <div className="credit-error">{error}</div>}

        {/* Step: column mapping */}
        {step === 'map' && rawData && cols && (
          <>
            <div className="col-map-section">
              <div className="col-map-title">
                בחר איזו עמודה מכילה כל שדה
                {cols.dateCol >= 0 && cols.descCol >= 0 && cols.amountCol >= 0
                  ? <span className="col-map-ok"> ✓ זוהו אוטומטית</span>
                  : <span className="col-map-warn"> ← יש לבחור ידנית</span>}
              </div>
              <ColSelect label="תאריך עסקה" field="dateCol" />
              {rawData.globalBillingDate
                ? <div style={{ fontSize: '0.85rem', color: '#1a7a4a', fontWeight: 600, padding: '4px 0' }}>
                    📅 תאריך חיוב זוהה: {rawData.globalBillingDate} (יוחל על כל העסקאות)
                  </div>
                : <ColSelect label="תאריך חיוב (אופציונלי)" field="billingDateCol" />
              }
              <ColSelect label="שם / תיאור העסק" field="descCol" />
              <ColSelect label={sourceType === 'bank' ? 'עמודת חובה (הוצאות)' : 'סכום החיוב'} field="amountCol" />
              <ColSelect label="ענף / תחום (אופציונלי)" field="branchCol" />
            </div>

            {/* Preview of first rows with currently-selected columns highlighted */}
            <div className="col-map-preview-wrap">
              <div className="col-map-preview-title">תצוגה מקדימה (5 שורות ראשונות)</div>
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table col-map-preview-table">
                  <thead>
                    <tr>
                      {rawData.headers.map(h => (
                        <th key={h.idx} className={
                          h.idx === cols.dateCol ? 'col-hl-date' :
                          h.idx === cols.descCol ? 'col-hl-desc' :
                          h.idx === cols.amountCol ? 'col-hl-amount' : ''
                        }>
                          {h.idx === cols.dateCol ? '📅 ' : h.idx === cols.descCol ? '🏪 ' : h.idx === cols.amountCol ? '₪ ' : ''}
                          {h.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rawData.previewRows.map((row, ri) => (
                      <tr key={ri}>
                        {rawData.headers.map(h => (
                          <td key={h.idx} className={
                            h.idx === cols.dateCol ? 'col-hl-date' :
                            h.idx === cols.descCol ? 'col-hl-desc' :
                            h.idx === cols.amountCol ? 'col-hl-amount' : 'col-dim'
                          }>
                            {(h.idx === cols.dateCol || h.idx === cols.billingDateCol)
                              ? (parseIsraeliDate(row[h.idx]) || String(row[h.idx] ?? ''))
                              : String(row[h.idx] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="credit-import-footer">
              <span className="credit-import-summary">
                {rawData.allRows.length - rawData.headerIdx - 1} שורות בקובץ
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary" onClick={onClose}>ביטול</button>
                <button className="btn btn-primary" onClick={handleApplyCols}>
                  המשך →
                </button>
              </div>
            </div>
          </>
        )}

        {/* Step: classify & review */}
        {step === 'review' && parsed && (
          <>
            <div className="credit-tabs">
              <button
                className={`credit-tab ${activeTab === 'classified' ? 'active' : ''}`}
                onClick={() => setActiveTab('classified')}
              >
                מסווגים ({classified.length})
              </button>
              <button
                className={`credit-tab ${activeTab === 'unclassified' ? 'active' : ''}`}
                onClick={() => setActiveTab('unclassified')}
              >
                לא מסווגים ({unclassified.length})
                {unclassified.length > 0 && <span className="tab-badge">{unclassified.length}</span>}
              </button>
            </div>

            <div className="credit-preview-table-wrap">
              <table className="data-table credit-preview-table">
                <thead>
                  <tr><th>תאריך</th><th>תיאור</th><th>סכום</th><th>קטגוריה</th></tr>
                </thead>
                <tbody>
                  {(activeTab === 'classified' ? classified : unclassified).map(t => (
                    <tr key={t.id}>
                      <td className="credit-date">{t.date}</td>
                      <td className="credit-desc">{t.description}</td>
                      <td className={`num ${t.amount < 0 ? 'refund-amount' : ''}`}>{fmtAmount(t.amount)}{t.amount < 0 && <div className="refund-tag">זיכוי</div>}</td>
                      <td>
                        <CategorySelect value={t.category} onChange={cat => updateCategory(t.id, cat)} categories={categories} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="credit-import-footer">
              <span className="credit-import-summary">
                {parsed.length} פעולות · ₪{fmt(parsed.reduce((s, t) => s + t.amount, 0))} סה"כ
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary" onClick={() => setStep('map')}>← חזור</button>
                <button className="btn btn-primary" onClick={handleConfirm}>
                  ייבא {parsed.length} פעולות
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

// ── Transaction add/edit modal ─────────────────────────────────────────────────
function TransactionFormModal({ transaction, onSave, onClose, categories }) {
  const isNew = !transaction;
  const today = new Date().toISOString().slice(0, 10);

  const [form, setForm] = useState({
    date: transaction?.date || today,
    billingDate: transaction?.billingDate || '',
    description: transaction?.description || '',
    amount: transaction?.amount != null ? String(transaction.amount) : '',
    branch: transaction?.branch || '',
    category: transaction?.category || '',
    cardName: transaction?.cardName || '',
    sourceType: transaction?.sourceType || 'credit',
  });

  const set = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    const amount = parseFloat(form.amount);
    if (!form.description.trim() || !form.date || isNaN(amount) || amount === 0) return;
    onSave({
      ...(transaction || {}),
      date: form.date,
      billingDate: form.billingDate || null,
      description: form.description.trim(),
      amount, // negative = refund
      branch: form.branch.trim() || null,
      category: form.category || null,
      cardName: form.cardName.trim() || null,
      sourceType: form.sourceType,
      manual: true,
    });
  };

  return (
    <Modal title={isNew ? 'הוסף הוצאה ידנית' : 'עריכת הוצאה'} onClose={onClose}>
      <form className="transaction-form" onSubmit={handleSubmit}>
        <div className="txn-form-row">
          <label className="txn-form-label">תיאור / שם עסק *</label>
          <input className="txn-form-input" type="text" value={form.description}
            onChange={e => set('description', e.target.value)} required />
        </div>
        <div className="txn-form-row">
          <label className="txn-form-label">סכום (₪) *</label>
          <input className="txn-form-input" type="number" step="0.01"
            value={form.amount} onChange={e => set('amount', e.target.value)} required />
        </div>
        <div className="txn-form-row">
          <label className="txn-form-label">תאריך עסקה *</label>
          <input className="txn-form-input" type="date" value={form.date}
            onChange={e => set('date', e.target.value)} required />
        </div>
        <div className="txn-form-row">
          <label className="txn-form-label">תאריך חיוב</label>
          <input className="txn-form-input" type="date" value={form.billingDate}
            onChange={e => set('billingDate', e.target.value)} />
        </div>
        <div className="txn-form-row">
          <label className="txn-form-label">ענף</label>
          <input className="txn-form-input" type="text" value={form.branch}
            onChange={e => set('branch', e.target.value)} />
        </div>
        <div className="txn-form-row">
          <label className="txn-form-label">קטגוריה</label>
          <select className="txn-form-input cat-select" style={{ maxWidth: '100%' }}
            value={form.category} onChange={e => set('category', e.target.value)}>
            <option value="">— בחר קטגוריה —</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="txn-form-row">
          <label className="txn-form-label">כרטיס / חשבון</label>
          <input className="txn-form-input" type="text" value={form.cardName}
            onChange={e => set('cardName', e.target.value)} />
        </div>
        <div className="txn-form-row">
          <label className="txn-form-label">סוג מקור</label>
          <div className="source-type-toggle">
            <button type="button" className={`source-type-btn ${form.sourceType === 'credit' ? 'active' : ''}`}
              onClick={() => set('sourceType', 'credit')}>💳 אשראי</button>
            <button type="button" className={`source-type-btn ${form.sourceType === 'bank' ? 'active' : ''}`}
              onClick={() => set('sourceType', 'bank')}>🏦 בנק</button>
          </div>
        </div>
        <div className="txn-form-actions">
          <button type="submit" className="btn btn-primary">{isNew ? 'הוסף' : 'שמור'}</button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>ביטול</button>
        </div>
      </form>
    </Modal>
  );
}

// ── Main CreditTracker ─────────────────────────────────────────────────────────
export default function CreditTracker() {
  const { state, dispatch } = useApp();
  const transactions = useMemo(() => state.creditTransactions || [], [state.creditTransactions]);

  // Custom categories and branch mapping from state
  const categories = useMemo(
    () => (state.creditCategories && state.creditCategories.length > 0 ? state.creditCategories : CATEGORIES),
    [state.creditCategories]
  );
  const branchMap = useMemo(() => state.creditBranchMap || {}, [state.creditBranchMap]);
  const descriptionMap = useMemo(() => state.creditDescriptionMap || {}, [state.creditDescriptionMap]);
  const domainMap = useMemo(() => state.creditDomainMap || {}, [state.creditDomainMap]);
  const expenseDomains = useMemo(() => getExpenseDomains(state.expenses), [state.expenses]);

  const [showImport, setShowImport] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [filterCategories, setFilterCategories] = useState([]); // string[]
  const [filterMonth, setFilterMonth] = useState('');
  const [filterCard, setFilterCard] = useState('');
  const [filterSource, setFilterSource] = useState('');
  const [filterUnclassified, setFilterUnclassified] = useState(false);
  const [filterRefunds, setFilterRefunds] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const filterInitialized = useRef(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const handleImport = txns => {
    dispatch({ type: 'ADD_CREDIT_TRANSACTIONS', payload: txns });
    setShowImport(false);
    const refunds = txns.filter(t => t.amount < 0).length;
    if (refunds > 0) {
      alert(`יובאו ${txns.length} עסקאות, מתוכן ${refunds} זיכויים (סכום במינוס). אפשר לראות אותם עם הכפתור "↩️ זיכויים בלבד".`);
    }
  };

  const handleDelete = id => {
    if (window.confirm('למחוק פעולה זו?')) {
      dispatch({ type: 'DELETE_CREDIT_TRANSACTION', payload: id });
      setSelectedIds(prev => { const s = new Set(prev); s.delete(id); return s; });
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return;
    if (window.confirm(`למחוק ${selectedIds.size} פעולות מסומנות?`)) {
      selectedIds.forEach(id => dispatch({ type: 'DELETE_CREDIT_TRANSACTION', payload: id }));
      setSelectedIds(new Set());
    }
  };

  const handleCategoryChange = (id, category) => {
    const txn = transactions.find(t => t.id === id);
    if (txn) dispatch({ type: 'UPDATE_CREDIT_TRANSACTION', payload: { ...txn, category, manual: true } });
  };

  const handleSaveSettings = ({ newCategories, newBranchMap, newDescriptionMap, newDomainMap, renames = {} }) => {
    const reclassified = transactions.map(t => {
      const desc = t.description || '';
      if (newDescriptionMap[desc]) return { ...t, category: newDescriptionMap[desc] };
      if (t.branch && newBranchMap[t.branch]) return { ...t, category: newBranchMap[t.branch] };
      if (t.category && renames[t.category]) return { ...t, category: renames[t.category] };
      if (!t.category) {
        const kw = autoClassifyKeyword(t.description);
        if (kw) return { ...t, category: kw };
      }
      return t;
    });
    dispatch({ type: 'APPLY_CREDIT_SETTINGS', payload: {
      categories: newCategories,
      branchMap: newBranchMap,
      descriptionMap: newDescriptionMap,
      domainMap: newDomainMap,
      transactions: reclassified,
    }});
    setShowSettings(false);
  };

  const handleEditSave = (updatedTxn) => {
    dispatch({ type: 'UPDATE_CREDIT_TRANSACTION', payload: updatedTxn });
    setEditingTransaction(null);
  };

  const handleAddSave = (newTxn) => {
    dispatch({ type: 'ADD_CREDIT_TRANSACTIONS', payload: [newTxn] });
    setShowAddForm(false);
  };

  // Derived data — use billing date for month grouping
  const allMonths = useMemo(() => {
    const months = [...new Set(transactions.map(t => getMonth(t.billingDate || t.date)).filter(Boolean))].sort().reverse();
    return months;
  }, [transactions]);

  // Default to most recent month on first load
  useEffect(() => {
    if (!filterInitialized.current && allMonths.length > 0) {
      filterInitialized.current = true;
      setFilterMonth(allMonths[0]);
    }
  }, [allMonths]);

  const allCards = useMemo(() => {
    return [...new Set(transactions.map(t => t.cardName).filter(Boolean))].sort();
  }, [transactions]);

  const filtered = useMemo(() => {
    return transactions.filter(t =>
      (!filterCategories.length || filterCategories.includes(t.category)) &&
      (!filterMonth             || getMonth(t.billingDate || t.date) === filterMonth) &&
      (!filterCard              || t.cardName === filterCard) &&
      (!filterSource            || (t.sourceType || 'credit') === filterSource) &&
      (!filterUnclassified      || !t.category) &&
      (!filterRefunds           || t.amount < 0)
    );
  }, [transactions, filterCategories, filterMonth, filterCard, filterSource, filterUnclassified, filterRefunds]);

  const sortedFiltered = useMemo(
    () => [...filtered].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [filtered]
  );

  const totalAmount = filtered.reduce((s, t) => s + t.amount, 0);
  const unclassifiedCount = transactions.filter(t => !t.category).length;

  const toggleSelect = id => setSelectedIds(prev => {
    const s = new Set(prev);
    s.has(id) ? s.delete(id) : s.add(id);
    return s;
  });

  const isAllSelected = sortedFiltered.length > 0 && sortedFiltered.every(t => selectedIds.has(t.id));
  const isIndeterminate = !isAllSelected && sortedFiltered.some(t => selectedIds.has(t.id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(prev => { const s = new Set(prev); sortedFiltered.forEach(t => s.delete(t.id)); return s; });
    } else {
      setSelectedIds(prev => { const s = new Set(prev); sortedFiltered.forEach(t => s.add(t.id)); return s; });
    }
  };

  const selectedAmount = sortedFiltered.filter(t => selectedIds.has(t.id)).reduce((s, t) => s + t.amount, 0);

  // Monthly bar chart data (by billing date)
  const monthlyData = useMemo(() => {
    const map = {};
    transactions.forEach(t => {
      const m = getMonth(t.billingDate || t.date);
      if (!m) return;
      if (!map[m]) map[m] = { month: m, label: fmtMonth(m), total: 0, totalNoSavings: 0 };
      map[m].total += t.amount;
      if (t.category !== 'חסכון') map[m].totalNoSavings += t.amount;
    });
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
  }, [transactions]);

  // Current / latest month total (ignores category filter, reflects card/source filter)
  const currentMonthTotal = useMemo(() => {
    const m = filterMonth || (allMonths.length > 0 ? allMonths[0] : '');
    if (!m) return 0;
    return transactions
      .filter(t => getMonth(t.billingDate || t.date) === m)
      .reduce((s, t) => s + t.amount, 0);
  }, [transactions, filterMonth, allMonths]);

  const SAVINGS_CAT = 'חסכון';

  const currentMonthTotalNoSavings = useMemo(() => {
    const m = filterMonth || (allMonths.length > 0 ? allMonths[0] : '');
    if (!m) return 0;
    return transactions
      .filter(t => getMonth(t.billingDate || t.date) === m && t.category !== SAVINGS_CAT)
      .reduce((s, t) => s + t.amount, 0);
  }, [transactions, filterMonth, allMonths]);

  const avgMonthlyNoSavings = useMemo(() => {
    if (allMonths.length === 0) return 0;
    const total = transactions
      .filter(t => t.category !== SAVINGS_CAT)
      .reduce((s, t) => s + t.amount, 0);
    return total / allMonths.length;
  }, [transactions, allMonths]);

  // Categories whose spend in the current/selected month is well above their average in other months
  const anomalyMonth = filterMonth || (allMonths.length > 0 ? allMonths[0] : '');
  const anomalies = useMemo(() => {
    if (!anomalyMonth || allMonths.length < 2) return [];
    const otherMonths = allMonths.filter(m => m !== anomalyMonth);
    const cur = {};
    const other = {};
    transactions.forEach(t => {
      if (!t.category) return;
      const m = getMonth(t.billingDate || t.date);
      if (m === anomalyMonth) cur[t.category] = (cur[t.category] || 0) + t.amount;
      else if (otherMonths.includes(m)) other[t.category] = (other[t.category] || 0) + t.amount;
    });
    return Object.entries(cur)
      .map(([category, amount]) => {
        const avg = (other[category] || 0) / otherMonths.length;
        return { category, amount, avg, diff: amount - avg, pct: avg > 0 ? ((amount - avg) / avg) * 100 : null };
      })
      // at least ₪200 above average and 25% above it (or a category with no history)
      .filter(a => a.diff >= 200 && (a.pct === null || a.pct >= 25))
      .sort((a, b) => b.diff - a.diff);
  }, [transactions, anomalyMonth, allMonths]);

  // Planned (fixed expenses) vs. actual (credit, via category → domain link), per domain.
  // Actual = selected month's total, or the monthly average over all months.
  const planVsActual = useMemo(() => {
    if (allMonths.length === 0) return null;
    const rows = {};
    const row = d => (rows[d] = rows[d] || { domain: d, planned: 0, actual: 0, cats: {} });
    (state.expenses || []).forEach(e => {
      if (e.domain) row(e.domain).planned += Number(e.amount) || 0;
    });
    const divisor = filterMonth ? 1 : allMonths.length;
    transactions.forEach(t => {
      const m = getMonth(t.billingDate || t.date);
      if (filterMonth ? m !== filterMonth : !m) return;
      const cat = t.category || 'לא מסווג';
      const d = (t.category && resolveDomain(t.category, domainMap, expenseDomains)) || UNLINKED;
      const r = row(d);
      r.actual += t.amount / divisor;
      r.cats[cat] = (r.cats[cat] || 0) + t.amount / divisor;
    });
    const list = Object.values(rows)
      .filter(r => Math.round(r.planned) !== 0 || Math.round(r.actual) !== 0)
      .map(r => ({ ...r, diff: r.actual - r.planned }))
      .sort((a, b) => (a.domain === UNLINKED) - (b.domain === UNLINKED) || Math.max(b.planned, b.actual) - Math.max(a.planned, a.actual));
    const planned = list.reduce((s, r) => s + r.planned, 0);
    const actual = list.reduce((s, r) => s + r.actual, 0);
    return { list, planned, actual, diff: actual - planned };
  }, [transactions, state.expenses, filterMonth, allMonths, domainMap, expenseDomains]);

  // All unique non-empty branch values (for settings modal)
  const knownBranches = useMemo(() => {
    return [...new Set(transactions.map(t => t.branch).filter(Boolean))].sort();
  }, [transactions]);

  // Branches appearing 5+ times not yet in branchMap — suggestions
  const branchSuggestions = useMemo(() => {
    const counts = {};
    transactions.forEach(t => { if (t.branch) counts[t.branch] = (counts[t.branch] || 0) + 1; });
    return Object.entries(counts)
      .filter(([b, n]) => n >= 5 && !branchMap[b])
      .sort((a, b) => b[1] - a[1])
      .map(([branch, count]) => ({ branch, count }));
  }, [transactions, branchMap]);

  // Descriptions appearing 2+ times not yet in descriptionMap — suggestions
  const descriptionSuggestions = useMemo(() => {
    const counts = {};
    transactions.forEach(t => { if (t.description) counts[t.description] = (counts[t.description] || 0) + 1; });
    return Object.entries(counts)
      .filter(([d, n]) => n >= 2 && !descriptionMap[d])
      .sort((a, b) => b[1] - a[1])
      .map(([description, count]) => ({ description, count }));
  }, [transactions, descriptionMap]);

  // Category pie data — not filtered by category (shows all categories for month/card)
  const relevantForPie = useMemo(() => {
    return transactions.filter(t =>
      (!filterMonth  || getMonth(t.billingDate || t.date) === filterMonth) &&
      (!filterCard   || t.cardName === filterCard) &&
      (!filterSource || (t.sourceType || 'credit') === filterSource) &&
      t.category
    );
  }, [transactions, filterMonth, filterCard, filterSource]);

  const categoryPieData = useMemo(() => {
    const map = {};
    relevantForPie.forEach(t => {
      map[t.category] = (map[t.category] || 0) + t.amount;
    });
    const divisor = (!filterMonth && allMonths.length > 1) ? allMonths.length : 1;
    return Object.entries(map)
      .map(([name, value]) => ({ name, value: Math.round(value / divisor), color: getCategoryColor(name, categories) }))
      .filter(d => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [relevantForPie, categories, filterMonth, allMonths]);

  const pieTotal = categoryPieData.reduce((s, d) => s + d.value, 0);
  // Sum of the selected categories, on the same basis as the pie (monthly average when no month is chosen)
  const selectedPieTotal = categoryPieData
    .filter(d => filterCategories.includes(d.name))
    .reduce((s, d) => s + d.value, 0);

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">הוצאות אשראי</h1>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {unclassifiedCount > 0 && (
            <span className="unclassified-badge">{unclassifiedCount} לא מסווגים</span>
          )}
          <button className="btn btn-secondary" onClick={() => setShowSettings(true)} title="ניהול קטגוריות">
            ⚙️ קטגוריות
          </button>
          <button className="btn btn-secondary" onClick={() => setShowAddForm(true)}>
            ➕ הוסף הוצאה
          </button>
          <button className="btn btn-primary" onClick={() => setShowImport(true)}>
            📥 ייבוא אקסל
          </button>
        </div>
      </div>

      {transactions.length === 0 && (
        <div className="empty-state">
          <p>אין פעולות אשראי עדיין</p>
          <p style={{ fontSize: '0.88rem', color: '#aaa' }}>ייבא קובץ אקסל מהבנק או חברת האשראי</p>
          <button className="btn btn-primary" onClick={() => setShowImport(true)}>ייבוא ראשון</button>
        </div>
      )}

      {transactions.length > 0 && (
        <>
          {/* KPI row */}
          <div className="credit-kpi-row">
            <div className="credit-kpi-card">
              <div className="credit-kpi-label">הוצאה חודשית</div>
              <div className="credit-kpi-value">₪{fmt(currentMonthTotal)}</div>
              <div className="credit-kpi-sub">{fmtMonth(filterMonth || allMonths[0]) || '—'}</div>
            </div>
            {allMonths.length > 0 && (
              <div className="credit-kpi-card">
                <div className="credit-kpi-label">ממוצע חודשי</div>
                <div className="credit-kpi-value">
                  ₪{fmt(transactions.reduce((s, t) => s + t.amount, 0) / allMonths.length)}
                </div>
                <div className="credit-kpi-sub">{allMonths.length} חודשים</div>
              </div>
            )}
            <div className="credit-kpi-card">
              <div className="credit-kpi-label">הוצאה חודשית ללא חסכון</div>
              <div className="credit-kpi-value">₪{fmt(currentMonthTotalNoSavings)}</div>
              <div className="credit-kpi-sub">{fmtMonth(filterMonth || allMonths[0]) || '—'}</div>
            </div>
            {allMonths.length > 0 && (
              <div className="credit-kpi-card">
                <div className="credit-kpi-label">ממוצע חודשי ללא חסכון</div>
                <div className="credit-kpi-value">₪{fmt(avgMonthlyNoSavings)}</div>
                <div className="credit-kpi-sub">{allMonths.length} חודשים</div>
              </div>
            )}
            {unclassifiedCount > 0 && (
              <div className="credit-kpi-card warn">
                <div className="credit-kpi-label">לסיווג</div>
                <div className="credit-kpi-value">{unclassifiedCount}</div>
                <div className="credit-kpi-sub">פעולות ללא קטגוריה</div>
              </div>
            )}
          </div>

          {/* Categories above their usual monthly level */}
          {anomalies.length > 0 && (
            <div className="card credit-anomalies">
              <div className="credit-chart-title">⚠️ חריגות ב{fmtMonth(anomalyMonth)} ביחס לממוצע</div>
              {anomalies.map(a => (
                <div
                  key={a.category}
                  className="anomaly-row"
                  onClick={() => setFilterCategories([a.category])}
                  title="הצג את העסקאות בקטגוריה"
                >
                  <span className="legend-dot" style={{ background: getCategoryColor(a.category, categories) }} />
                  <span className="anomaly-name">{a.category}</span>
                  <span className="anomaly-amount">₪{fmt(a.amount)}</span>
                  <span className="anomaly-avg">ממוצע ₪{fmt(a.avg)}</span>
                  <span className="anomaly-diff">
                    +₪{fmt(a.diff)}{a.pct !== null ? ` (${Math.round(a.pct)}%+)` : ' (חדש)'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Planned vs. actual per fixed-expense category */}
          {planVsActual && planVsActual.list.length > 0 && (
            <div className="card plan-actual-card">
              <div className="plan-actual-header">
                <div className="credit-chart-title">
                  מתוכנן מול בפועל לפי קטגוריה
                  <span className="plan-actual-period">
                    {filterMonth ? fmtMonth(filterMonth) : `ממוצע ${allMonths.length} חודשים`}
                  </span>
                </div>
                <button className="btn btn-secondary" onClick={() => setShowSettings(true)}>⚙️ שיוך קטגוריות</button>
              </div>
              <div className="table-wrapper">
                <table className="data-table plan-actual-table">
                  <thead>
                    <tr><th>קטגוריה</th><th>מתוכנן</th><th>בפועל</th><th>פער</th></tr>
                  </thead>
                  <tbody>
                    {planVsActual.list.map(r => (
                      <tr key={r.domain} className={r.domain === UNLINKED ? 'plan-actual-unlinked' : ''}>
                        <td>
                          <div className="plan-actual-domain">{r.domain}</div>
                          {Object.keys(r.cats).length > 0 && (
                            <div className="plan-actual-cats">
                              {Object.entries(r.cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => `${c} ₪${fmt(v)}`).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="num">{r.planned ? `₪${fmt(r.planned)}` : '—'}</td>
                        <td className="num">{r.actual ? `₪${fmt(r.actual)}` : '—'}</td>
                        <td className={`num ${r.domain === UNLINKED || !r.planned ? '' : r.diff > 0 ? 'plan-over' : 'plan-under'}`}>
                          {r.domain === UNLINKED || !r.planned ? '' : `${r.diff > 0 ? '+' : r.diff < 0 ? '−' : ''}₪${fmt(Math.abs(r.diff))}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="total-row">
                      <td>סה"כ</td>
                      <td className="num">₪{fmt(planVsActual.planned)}</td>
                      <td className="num">₪{fmt(planVsActual.actual)}</td>
                      <td className={`num ${planVsActual.diff > 0 ? 'plan-over' : 'plan-under'}`}>
                        {planVsActual.diff > 0 ? '+' : planVsActual.diff < 0 ? '−' : ''}₪{fmt(Math.abs(planVsActual.diff))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="plan-actual-note">
                פער אדום = יצא יותר מהמתוכנן. הוצאה קבועה שלא עוברת בכרטיס או בבנק המיובא תופיע כ"בפועל —".
              </div>
            </div>
          )}

          {/* Monthly bar chart — excluding savings */}
          {monthlyData.length > 1 && (
            <div className="card credit-chart-card">
              <div className="credit-chart-title">הוצאות לפי חודש — ללא חסכון</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={monthlyData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={v => `₪${fmt(v)}`} tick={{ fontSize: 11 }} width={80} />
                  <Tooltip
                    formatter={v => [`₪${fmt(v)}`, 'הוצאות ללא חסכון']}
                    cursor={{ fill: '#f0f4ff' }}
                  />
                  <Bar
                    dataKey="totalNoSavings"
                    name="הוצאות ללא חסכון"
                    fill="#1a7a4a"
                    radius={[4, 4, 0, 0]}
                    onClick={d => setFilterMonth(prev => prev === d.month ? '' : d.month)}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Monthly bar chart — all */}
          {monthlyData.length > 1 && (
            <div className="card credit-chart-card">
              <div className="credit-chart-title">הוצאות לפי חודש — הכל</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={monthlyData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={v => `₪${fmt(v)}`} tick={{ fontSize: 11 }} width={80} />
                  <Tooltip
                    formatter={v => [`₪${fmt(v)}`, 'הוצאות']}
                    cursor={{ fill: '#f0f4ff' }}
                  />
                  <Bar
                    dataKey="total"
                    name="הוצאות"
                    fill="#4361ee"
                    radius={[4, 4, 0, 0]}
                    onClick={d => setFilterMonth(prev => prev === d.month ? '' : d.month)}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Month tabs */}
          {allMonths.length > 0 && (
            <div className="credit-month-tabs">
              <button
                className={`credit-month-tab ${filterMonth === '' ? 'active' : ''}`}
                onClick={() => setFilterMonth('')}
              >
                כל החודשים
              </button>
              {allMonths.map(m => (
                <button
                  key={m}
                  className={`credit-month-tab ${filterMonth === m ? 'active' : ''}`}
                  onClick={() => setFilterMonth(m)}
                >
                  {fmtMonth(m)}
                </button>
              ))}
            </div>
          )}

          {/* Category pie + legend */}
          {categoryPieData.length > 0 && (
            <div className="card credit-chart-card">
              <div className="credit-chart-title">
                {!filterMonth && allMonths.length > 1 ? 'ממוצע חודשי לפי קטגוריה' : 'פיזור לפי קטגוריה'}
                {filterCategories.length > 0 && (
                  <span style={{ marginRight: 8, fontSize: '0.82rem', color: '#4361ee' }}>
                    · {filterCategories.length === 1 ? filterCategories[0] : `${filterCategories.length} קטגוריות`} · ₪{fmt(selectedPieTotal)}
                  </span>
                )}
              </div>
              <div className="dash-chart-layout-sm">
                <ResponsiveContainer width={220} height={220}>
                  <PieChart>
                    <Pie
                      data={categoryPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%" cy="50%"
                      innerRadius={50} outerRadius={95}
                      onClick={d => setFilterCategories(prev => prev.includes(d.name) ? prev.filter(c => c !== d.name) : [...prev, d.name])}
                      style={{ cursor: 'pointer' }}
                    >
                      {categoryPieData.map((entry, i) => (
                        <Cell
                          key={i}
                          fill={entry.color}
                          opacity={filterCategories.length > 0 && !filterCategories.includes(entry.name) ? 0.35 : 1}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={v => `₪${fmt(v)}`} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="dash-legend">
                  {categoryPieData.map((entry, i) => (
                    <div
                      key={i}
                      className={`legend-row credit-legend-row ${filterCategories.includes(entry.name) ? 'active' : ''}`}
                      onClick={() => setFilterCategories(prev => prev.includes(entry.name) ? prev.filter(c => c !== entry.name) : [...prev, entry.name])}
                    >
                      <span className="legend-dot" style={{ background: entry.color }} />
                      <span className="legend-name">{entry.name}</span>
                      <span className="legend-pct">{pieTotal > 0 ? ((entry.value / pieTotal) * 100).toFixed(1) : 0}%</span>
                      <span className="legend-amount">₪{fmt(entry.value)}</span>
                    </div>
                  ))}
                  <div className="legend-total"><span>{!filterMonth && allMonths.length > 1 ? 'ממוצע חודשי' : 'סה"כ'}</span><span>₪{fmt(pieTotal)}</span></div>
                </div>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="filter-bar">
            {allCards.length > 1 && (
              <select className="filter-select" value={filterCard} onChange={e => setFilterCard(e.target.value)}>
                <option value="">כל הכרטיסים/חשבונות</option>
                {allCards.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            <select className="filter-select" value={filterSource} onChange={e => setFilterSource(e.target.value)}>
              <option value="">כל המקורות</option>
              <option value="credit">💳 כרטיס אשראי</option>
              <option value="bank">🏦 חשבון בנק</option>
            </select>
            <MultiCategoryFilter
              categories={categories}
              selected={filterCategories}
              onChange={setFilterCategories}
            />
            <button
              className={`filter-unclassified-btn ${filterUnclassified ? 'active' : ''}`}
              onClick={() => setFilterUnclassified(p => !p)}
            >
              ⚠️ לא מסווגים בלבד
            </button>
            {transactions.some(t => t.amount < 0) && (
              <button
                className={`filter-unclassified-btn ${filterRefunds ? 'active' : ''}`}
                onClick={() => setFilterRefunds(p => !p)}
              >
                ↩️ זיכויים בלבד
              </button>
            )}
            {(filterMonth || filterCard || filterSource || filterCategories.length > 0 || filterUnclassified || filterRefunds) && (
              <button className="filter-clear" onClick={() => { setFilterMonth(''); setFilterCard(''); setFilterSource(''); setFilterCategories([]); setFilterUnclassified(false); setFilterRefunds(false); }}>
                ✕ נקה הכל
              </button>
            )}
          </div>

          {/* Bulk action bar */}
          {selectedIds.size > 0 && (
            <div className="bulk-bar">
              <span className="bulk-info">
                {selectedIds.size} פעולות מסומנות · ₪{fmt(selectedAmount)}
              </span>
              <button className="btn bulk-delete-btn" onClick={handleBulkDelete}>
                🗑️ מחק {selectedIds.size} מסומנים
              </button>
              <button className="btn btn-secondary bulk-clear-btn" onClick={() => setSelectedIds(new Set())}>
                בטל סימון
              </button>
            </div>
          )}

          {/* Transactions table */}
          <div className="card credit-table-card desktop-only">
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="cb-col">
                      <input
                        type="checkbox"
                        className="row-cb"
                        checked={isAllSelected}
                        ref={el => { if (el) el.indeterminate = isIndeterminate; }}
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th>תאריך</th>
                    <th>תיאור</th>
                    <th>ענף</th>
                    <th>סכום</th>
                    <th>קטגוריה</th>
                    <th>כרטיס</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {sortedFiltered.length === 0 ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', color: '#aaa', padding: 24 }}>אין פעולות להצגה</td></tr>
                  ) : sortedFiltered.map(t => (
                    <tr key={t.id}
                      className={`${!t.category ? 'unclassified-row' : ''} ${selectedIds.has(t.id) ? 'selected-row' : ''}`}
                      onClick={() => toggleSelect(t.id)}
                    >
                      <td className="cb-col" onClick={e => e.stopPropagation()}>
                        <input type="checkbox" className="row-cb" checked={selectedIds.has(t.id)} onChange={() => toggleSelect(t.id)} />
                      </td>
                      <td className="credit-date">
                        {normalizeDate(t.billingDate || t.date)}
                        {t.billingDate && t.date && t.billingDate !== t.date && (
                          <div className="credit-date-sub">עסקה: {normalizeDate(t.date)}</div>
                        )}
                      </td>
                      <td>{t.description}</td>
                      <td className="credit-branch">{t.branch || '—'}</td>
                      <td className={`num ${t.amount < 0 ? 'refund-amount' : ''}`}>{fmtAmount(t.amount)}{t.amount < 0 && <div className="refund-tag">זיכוי</div>}</td>
                      <td onClick={e => e.stopPropagation()}>
                        <CategorySelect value={t.category} onChange={cat => handleCategoryChange(t.id, cat)} categories={categories} />
                      </td>
                      <td>{t.sourceType === 'bank' ? '🏦' : '💳'} {t.cardName || '—'}</td>
                      <td className="actions-cell" onClick={e => e.stopPropagation()}>
                        <button className="icon-btn" onClick={() => setEditingTransaction(t)}>✏️</button>
                        <button className="icon-btn" onClick={() => handleDelete(t.id)}>🗑️</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {sortedFiltered.length > 0 && (
                  <tfoot>
                    <tr className="total-row">
                      <td /><td colSpan={3}><strong>סה"כ{(filterMonth || filterCard || filterCategories.length || filterSource || filterUnclassified || filterRefunds) ? ' (מסונן)' : ''}</strong></td>
                      <td className="num"><strong>₪{fmt(totalAmount)}</strong></td>
                      <td colSpan={3} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="mobile-only">
            {sortedFiltered.map(t => (
              <div key={t.id}
                className={`mcard ${!t.category ? 'unclassified-mcard' : ''} ${selectedIds.has(t.id) ? 'selected-mcard' : ''}`}
              >
                <div className="mcard-header">
                  <input type="checkbox" className="row-cb" checked={selectedIds.has(t.id)} onChange={() => toggleSelect(t.id)} />
                  <span className="mcard-name">{t.description}</span>
                  <span className={`mcard-value ${t.amount < 0 ? 'refund-amount' : ''}`}>{fmtAmount(t.amount)}</span>
                  <button className="icon-btn" onClick={() => setEditingTransaction(t)}>✏️</button>
                  <button className="icon-btn" onClick={() => handleDelete(t.id)}>🗑️</button>
                </div>
                <div className="mcard-row">
                  <div className="mcard-stat">
                    <span className="mcard-label">{t.billingDate ? 'תאריך חיוב' : 'תאריך'}</span>
                    <span className="mcard-value" style={{ fontSize: '0.85rem' }}>{normalizeDate(t.billingDate || t.date)}</span>
                  </div>
                  <div className="mcard-stat">
                    <CategorySelect value={t.category} onChange={cat => handleCategoryChange(t.id, cat)} categories={categories} />
                  </div>
                </div>
              </div>
            ))}
            {sortedFiltered.length > 0 && (
              <div className="mcard-total">
                <span>סה"כ</span>
                <span>₪{fmt(totalAmount)}</span>
              </div>
            )}
          </div>
        </>
      )}

      {showImport && (
        <ImportModal
          onImport={handleImport}
          onClose={() => setShowImport(false)}
          branchMap={branchMap}
          descriptionMap={descriptionMap}
          categories={categories}
        />
      )}

      {showSettings && (
        <CategorySettingsModal
          onClose={() => setShowSettings(false)}
          onSave={handleSaveSettings}
          initialCategories={categories}
          initialBranchMap={branchMap}
          initialDescriptionMap={descriptionMap}
          initialDomainMap={domainMap}
          expenseDomains={expenseDomains}
          knownBranches={knownBranches}
          branchSuggestions={branchSuggestions}
          descriptionSuggestions={descriptionSuggestions}
        />
      )}

      {showAddForm && (
        <TransactionFormModal
          onSave={handleAddSave}
          onClose={() => setShowAddForm(false)}
          categories={categories}
        />
      )}

      {editingTransaction && (
        <TransactionFormModal
          transaction={editingTransaction}
          onSave={handleEditSave}
          onClose={() => setEditingTransaction(null)}
          categories={categories}
        />
      )}
    </div>
  );
}
