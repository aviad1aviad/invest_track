import React, { useState, useRef, useEffect } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { AppProvider, useApp } from './context/AppContext';
import Dashboard from './pages/Dashboard';
import Expenses from './pages/Expenses';
import Savings from './pages/Savings';
import Investments from './pages/Investments';
import Incomes from './pages/Incomes';
import CreditTracker from './pages/CreditTracker';
import * as XLSX from 'xlsx';
import {
  LayoutGrid, Wallet, Receipt, PiggyBank, TrendingUp, CreditCard, Layers,
  Download, Upload, FileSpreadsheet, LogOut, Menu, X, CloudOff,
} from 'lucide-react';
import './App.css';

const TABS = [
  { id: 'dashboard', label: 'דשבורד', Icon: LayoutGrid },
  { id: 'incomes', label: 'הכנסות', Icon: Wallet },
  { id: 'expenses', label: 'הוצאות', Icon: Receipt },
  { id: 'savings', label: 'חסכונות', Icon: PiggyBank },
  { id: 'investments', label: 'השקעות', Icon: TrendingUp },
  { id: 'credit', label: 'הוצאות אשראי', Icon: CreditCard },
];

function CloudErrorBanner() {
  const { cloudError } = useApp();
  if (!cloudError) return null;
  return (
    <div className="cloud-error-banner">
      <span className="cloud-error-text"><CloudOff size={18} strokeWidth={1.8} /> אין חיבור לענן — מוצג עותק שמור מהמכשיר. שינויים לא יישמרו.</span>
      <button className="btn btn-secondary" onClick={() => window.location.reload()}>נסה שוב</button>
    </div>
  );
}

function SyncIndicator() {
  const { syncing } = useApp();
  if (!syncing) return null;
  return <span className="sync-indicator">מסנכרן...</span>;
}

function DataControls() {
  const { state, dispatch } = useApp();
  const importRef = useRef();

  const handleExport = () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invest-track-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    // חסכונות
    const savingsRows = (state.savings || []).map(s => {
      const deposits = Number(s.totalDeposits) || 0;
      const current = Number(s.currentAmount) || 0;
      const profit = deposits ? current - deposits : '';
      const ret = deposits ? ((current - deposits) / deposits * 100).toFixed(2) + '%' : '';
      return {
        'שם קרן': s.name,
        'מסלול': s.type,
        'חברה מנהלת': s.managingCompany,
        'מספר קופה': s.fundNumber,
        'סכום עדכני (₪)': current,
        'סה"כ הפקדות (₪)': deposits || '',
        'רווח (₪)': profit,
        'תשואה': ret,
        'דמי ניהול הפקדה (%)': s.depositFee,
        'דמי ניהול צבירה (%)': s.accumulationFee,
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(savingsRows), 'חסכונות');

    // השקעות
    const invRows = (state.investments || []).map(inv => {
      const isUSD = inv.currency === 'USD';
      const deposits = isUSD && inv.lots?.length
        ? inv.lots.reduce((s, l) => s + (Number(l.amountILS) || 0), 0)
        : Number(inv.totalDeposits) || 0;
      let currentILS = '';
      if (isUSD) {
        const usd = Number(inv.currentValueUSD) || 0;
        const rate = Number(inv.currentExchangeRate) || 0;
        currentILS = usd && rate ? usd * rate : '';
      } else if (inv.entryType === 'provident') {
        currentILS = Number(inv.currentValue) || '';
      } else {
        const units = Number(inv.unitCount) || 0;
        const agorot = Number(inv.unitPriceAgorot) || 0;
        currentILS = units && agorot ? (units * agorot) / 100 : '';
      }
      const profit = currentILS && deposits ? currentILS - deposits : '';
      const ret = profit !== '' && deposits ? (profit / deposits * 100).toFixed(2) + '%' : '';
      return {
        'שם': inv.name,
        'סוג': inv.type,
        'בית השקעות': inv.investmentHouse,
        'מספר נייר': inv.securityNumber,
        'מטבע': isUSD ? 'USD' : 'ILS',
        'שווי נוכחי (₪)': currentILS !== '' ? Math.round(currentILS) : '',
        'שווי נוכחי ($)': isUSD ? inv.currentValueUSD : '',
        'שער דולר': isUSD ? inv.currentExchangeRate : '',
        'סה"כ הפקדות (₪)': Math.round(deposits),
        'רווח (₪)': profit !== '' ? Math.round(profit) : '',
        'תשואה': ret,
        'דמי ניהול (%)': inv.accumulationFee,
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(invRows), 'השקעות');

    // הוצאות קבועות
    const expRows = (state.expenses || []).map(e => ({
      'תחום': e.domain,
      'שם הוצאה': e.name,
      'סכום (₪)': Number(e.amount),
      'אמצעי תשלום': e.paymentMethod,
      'גורם': e.paymentEntity,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expRows), 'הוצאות קבועות');

    // הכנסות
    const incRows = (state.incomes || []).map(i => ({
      'תחום': i.domain,
      'שם הכנסה': i.name,
      'סכום (₪)': Number(i.amount),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(incRows), 'הכנסות');

    XLSX.writeFile(wb, `ניהול-כלכלי-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImport = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = JSON.parse(ev.target.result);
        if (!data.expenses || !data.savings || !data.investments) {
          alert('קובץ לא תקין');
          return;
        }
        if (window.confirm('ייבוא יחליף את כל הנתונים הקיימים. להמשיך?')) {
          dispatch({ type: 'LOAD', payload: data });
        }
      } catch {
        alert('שגיאה בקריאת הקובץ');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="data-controls">
      <button className="data-btn" onClick={handleExport} title="ייצא נתונים"><Download size={14} /> ייצוא</button>
      <button className="data-btn" onClick={() => importRef.current.click()} title="ייבא JSON"><Upload size={14} /> ייבוא</button>
      <button className="data-btn excel-btn" onClick={handleExportExcel} title="ייצא לאקסל"><FileSpreadsheet size={14} /> Excel</button>
      <input ref={importRef} type="file" accept=".json" onChange={handleImport} style={{ display: 'none' }} />
    </div>
  );
}

function AppInner() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navigate = (tabId) => {
    setActiveTab(tabId);
    setSidebarOpen(false);
  };

  const renderPage = () => {
    switch (activeTab) {
      case 'dashboard': return <Dashboard onNavigate={navigate} />;
      case 'incomes': return <Incomes />;
      case 'expenses': return <Expenses />;
      case 'savings': return <Savings />;
      case 'investments': return <Investments />;
      case 'credit': return <CreditTracker />;
      default: return <Dashboard onNavigate={navigate} />;
    }
  };

  return (
    <div className="app" dir="rtl">
      {/* Mobile overlay */}
      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <span className="brand-icon"><Layers size={22} strokeWidth={2} /></span>
          <span className="brand-name">ניהול כלכלי</span>
          <button className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="סגור"><X size={20} /></button>
        </div>
        <nav className="sidebar-nav">
          {TABS.map(tab => (
            <button
              key={tab.id}
              className={`nav-item ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => navigate(tab.id)}
            >
              <tab.Icon className="nav-icon" size={19} strokeWidth={1.8} />
              <span className="nav-label">{tab.label}</span>
            </button>
          ))}
        </nav>
        <DataControls />
        <UserBox />
        <SyncIndicator />
      </aside>

      <main className="main-content">
        {/* Mobile topbar */}
        <div className="mobile-topbar">
          <button className="hamburger" onClick={() => setSidebarOpen(true)} aria-label="תפריט"><Menu size={24} /></button>
          <span className="mobile-title">{TABS.find(t => t.id === activeTab)?.label}</span>
        </div>
        <CloudErrorBanner />
        {renderPage()}
      </main>
    </div>
  );
}

function UserBox() {
  const { user, logout } = useApp();
  if (!user) return null;
  return (
    <div className="user-box">
      {user.photoURL && <img className="user-avatar" src={user.photoURL} alt="" referrerPolicy="no-referrer" />}
      <span className="user-name" title={user.email || ''}>{user.displayName || user.email}</span>
      <button className="logout-btn" onClick={logout} title="יציאה" aria-label="יציאה"><LogOut size={16} /></button>
    </div>
  );
}

function LoginScreen() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogin = async () => {
    setError('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (e) {
      if (e?.code !== 'auth/popup-closed-by-user' && e?.code !== 'auth/cancelled-popup-request') {
        setError('ההתחברות נכשלה. נסה שוב.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-screen" dir="rtl">
      <div className="login-card">
        <div className="login-icon"><Layers size={40} strokeWidth={1.8} /></div>
        <h1 className="login-title">ניהול כלכלי</h1>
        <p className="login-sub">מעקב אחר הכנסות, הוצאות, חסכונות והשקעות — הנתונים שלך נשמרים בחשבון שלך בלבד.</p>
        <button className="btn btn-primary login-btn" onClick={handleLogin} disabled={busy}>
          {busy ? 'מתחבר...' : 'התחברות עם Google'}
        </button>
        {error && <div className="login-error">{error}</div>}
      </div>
    </div>
  );
}

function App() {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState(undefined);

  useEffect(() => onAuthStateChanged(auth, u => setUser(u || null)), []);

  if (user === undefined) {
    return <div className="login-screen" dir="rtl"><div className="login-loading">טוען...</div></div>;
  }
  if (!user) return <LoginScreen />;

  return (
    <AppProvider key={user.uid} user={user} onLogout={() => signOut(auth)}>
      <AppInner />
    </AppProvider>
  );
}

export default App;
