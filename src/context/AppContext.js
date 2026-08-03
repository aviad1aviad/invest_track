import React, { createContext, useContext, useReducer, useEffect, useState } from 'react';
import { db } from '../firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const AppContext = createContext();

const INITIAL_STATE = {
  expenses: [],
  savings: [],
  investments: [],
  incomes: [],
  snapshots: [],
  creditTransactions: [],
  creditCategories: [],      // [] = use defaults in CreditTracker
  creditBranchMap: {},       // { branchValue: categoryName }
  creditDescriptionMap: {},  // { exactDescription: categoryName }
};

const DOC_REF = doc(db, 'userData', 'main');

function sanitize(val) {
  if (Array.isArray(val)) return val.map(sanitize);
  if (val !== null && typeof val === 'object') {
    return Object.fromEntries(
      Object.entries(val)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, sanitize(v)])
    );
  }
  return val;
}

function calcInvValue(inv) {
  if (inv.currency === 'USD') {
    const usd = Number(inv.currentValueUSD) || 0;
    const rate = Number(inv.currentExchangeRate) || 0;
    return usd && rate ? usd * rate : 0;
  }
  if (inv.entryType === 'provident') return Number(inv.currentValue) || 0;
  const units = Number(inv.unitCount) || 0;
  const agorot = Number(inv.unitPriceAgorot) || 0;
  return units && agorot ? (units * agorot) / 100 : 0;
}

function getInvDeposits(inv) {
  if (inv.currency === 'USD' && inv.lots?.length > 0)
    return inv.lots.reduce((s, l) => s + (Number(l.amountILS) || 0), 0);
  return Number(inv.totalDeposits) || 0;
}

function getScheduledSnapshotDate() {
  const today = new Date();
  const day = today.getDate();
  const year = today.getFullYear();
  const month = today.getMonth();
  const d = day >= 20 ? new Date(year, month, 20) : new Date(year, month - 1, 20);
  return d.toISOString().slice(0, 10);
}

function buildSnapshot(data) {
  const savingsDetail = (data.savings || []).map(sv => ({
    id: sv.id,
    name: sv.name,
    amount: Math.round(Number(sv.currentAmount) || 0),
    deposits: Math.round(Number(sv.totalDeposits) || 0),
  }));

  const investmentsDetail = (data.investments || []).map(inv => ({
    id: inv.id,
    name: inv.name,
    valueILS: Math.round(calcInvValue(inv)),
    deposits: Math.round(getInvDeposits(inv)),
  }));

  const totalSavings = savingsDetail.reduce((s, sv) => s + sv.amount, 0);
  const totalInvestments = investmentsDetail.reduce((s, inv) => s + inv.valueILS, 0);

  return {
    date: getScheduledSnapshotDate(),
    totalSavings,
    totalInvestments,
    grandTotal: totalSavings + totalInvestments,
    savingsDetail,
    investmentsDetail,
  };
}

function isSnapshotDue(snapshots) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = today.getDate();
  const year = today.getFullYear();
  const month = today.getMonth();

  const lastScheduled = day >= 20
    ? new Date(year, month, 20)
    : new Date(year, month - 1, 20);
  lastScheduled.setHours(0, 0, 0, 0);

  if (!snapshots || snapshots.length === 0) return true;

  const lastDate = new Date(snapshots[snapshots.length - 1].date);
  lastDate.setHours(0, 0, 0, 0);

  return lastDate < lastScheduled;
}

function reducer(state, action) {
  switch (action.type) {
    case 'LOAD':
      return { ...INITIAL_STATE, ...action.payload };

    case 'ADD_SNAPSHOT':
      return { ...state, snapshots: [...(state.snapshots || []), action.payload] };

    case 'TAKE_SNAPSHOT': {
      const snap = buildSnapshot(state);
      const already = (state.snapshots || []).some(s => s.date === snap.date);
      if (already) return state;
      return { ...state, snapshots: [...(state.snapshots || []), snap] };
    }

    case 'ADD_EXPENSE':
      return { ...state, expenses: [...state.expenses, { ...action.payload, id: Date.now() + Math.random() }] };
    case 'UPDATE_EXPENSE':
      return { ...state, expenses: state.expenses.map(e => e.id === action.payload.id ? action.payload : e) };
    case 'DELETE_EXPENSE':
      return { ...state, expenses: state.expenses.filter(e => e.id !== action.payload) };

    case 'ADD_SAVING':
      return { ...state, savings: [...state.savings, { ...action.payload, id: Date.now() + Math.random() }] };
    case 'UPDATE_SAVING':
      return { ...state, savings: state.savings.map(s => s.id === action.payload.id ? action.payload : s) };
    case 'DELETE_SAVING':
      return { ...state, savings: state.savings.filter(s => s.id !== action.payload) };

    case 'ADD_INVESTMENT':
      return { ...state, investments: [...state.investments, { ...action.payload, id: action.payload.id ?? Date.now() + Math.random() }] };
    case 'UPDATE_INVESTMENT':
      return { ...state, investments: state.investments.map(i => i.id === action.payload.id ? action.payload : i) };
    case 'DELETE_INVESTMENT':
      return { ...state, investments: state.investments.filter(i => i.id !== action.payload) };
    case 'ADD_INVESTMENT_LOT': {
      const { investmentId, lot } = action.payload;
      return {
        ...state,
        investments: state.investments.map(inv =>
          inv.id === investmentId
            ? { ...inv, lots: [...(inv.lots || []), { ...lot, id: Date.now() + Math.random() }] }
            : inv
        ),
      };
    }
    case 'DELETE_INVESTMENT_LOT': {
      const { investmentId, lotId } = action.payload;
      return {
        ...state,
        investments: state.investments.map(inv =>
          inv.id === investmentId
            ? { ...inv, lots: (inv.lots || []).filter(l => l.id !== lotId) }
            : inv
        ),
      };
    }

    case 'ADD_INCOME':
      return { ...state, incomes: [...state.incomes, { ...action.payload, id: Date.now() + Math.random() }] };
    case 'UPDATE_INCOME':
      return { ...state, incomes: state.incomes.map(i => i.id === action.payload.id ? action.payload : i) };
    case 'DELETE_INCOME':
      return { ...state, incomes: state.incomes.filter(i => i.id !== action.payload) };

    case 'ADD_CREDIT_TRANSACTIONS':
      return { ...state, creditTransactions: [...(state.creditTransactions || []), ...action.payload.map(t => ({ ...t, id: t.id ?? Date.now() + Math.random() }))] };
    case 'UPDATE_CREDIT_TRANSACTION':
      return { ...state, creditTransactions: (state.creditTransactions || []).map(t => t.id === action.payload.id ? action.payload : t) };
    case 'DELETE_CREDIT_TRANSACTION':
      return { ...state, creditTransactions: (state.creditTransactions || []).filter(t => t.id !== action.payload) };
    case 'CLEAR_CREDIT_TRANSACTIONS':
      return { ...state, creditTransactions: [] };

    case 'SET_CREDIT_CATEGORIES':
      return { ...state, creditCategories: action.payload };
    case 'APPLY_CREDIT_BRANCH_MAP':
      return { ...state, creditBranchMap: action.payload.branchMap, creditTransactions: action.payload.transactions };
    case 'APPLY_CREDIT_SETTINGS':
      return {
        ...state,
        creditCategories: action.payload.categories,
        creditBranchMap: action.payload.branchMap,
        creditDescriptionMap: action.payload.descriptionMap,
        creditTransactions: action.payload.transactions,
      };

    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [initialized, setInitialized] = useState(false);
  // Only sync after a successful load — prevents overwriting Firestore with empty state
  // when the initial read fails (network error + empty localStorage).
  const [safeToSync, setSafeToSync] = useState(false);

  useEffect(() => {
    async function load() {
      let data = null;
      let firestoreError = false;
      try {
        const snap = await getDoc(DOC_REF);
        if (snap.exists()) {
          data = snap.data();
        } else {
          const local = localStorage.getItem('investTrackData');
          if (local) data = JSON.parse(local);
        }
      } catch {
        firestoreError = true;
        const local = localStorage.getItem('investTrackData');
        if (local) data = JSON.parse(local);
      }

      if (data) {
        dispatch({ type: 'LOAD', payload: data });
        if (isSnapshotDue(data.snapshots || [])) {
          dispatch({ type: 'ADD_SNAPSHOT', payload: buildSnapshot(data) });
        }
      }

      setLoading(false);
      setInitialized(true);
      // Allow syncing only if Firestore read succeeded, or if there's genuinely no data anywhere
      if (!firestoreError || data) setSafeToSync(true);
    }
    load();
  }, []);

  useEffect(() => {
    if (!initialized || !safeToSync) return;
    localStorage.setItem('investTrackData', JSON.stringify(state));
    setSyncing(true);
    setDoc(DOC_REF, sanitize(state))
      .catch(() => {})
      .finally(() => setSyncing(false));
  }, [state, initialized, safeToSync]);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', fontFamily: 'inherit', color: '#555', direction: 'rtl' }}>
        טוען נתונים...
      </div>
    );
  }

  return (
    <AppContext.Provider value={{ state, dispatch, syncing }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
