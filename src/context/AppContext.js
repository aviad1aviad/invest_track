import React, { createContext, useContext, useReducer, useEffect, useState, useMemo } from 'react';
import { db } from '../firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { localDateStr } from '../utils/snapshots';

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
  creditDomainMap: {},       // { creditCategory: expenseDomain } ('' = not linked)
};

// Pre-multi-user single document. Read once to migrate the owner's data into
// users/{uid}; Firestore rules restrict it to the owner, so others get permission-denied.
const LEGACY_DOC_REF = doc(db, 'userData', 'main');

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
    date: localDateStr(),
    totalSavings,
    totalInvestments,
    grandTotal: totalSavings + totalInvestments,
    savingsDetail,
    investmentsDetail,
  };
}

// Insert today's snapshot, or replace it if one already exists for today.
// Every change-day is kept in the DB; display code reduces to monthly points.
function upsertSnapshot(state) {
  const snap = buildSnapshot(state);
  const others = (state.snapshots || []).filter(s => s.date !== snap.date);
  return { ...state, snapshots: [...others, snap].sort((a, b) => String(a.date).localeCompare(String(b.date))) };
}

function rootReducer(state, action) {
  const next = reducer(state, action);
  if (action.type === 'LOAD' || action.type === 'TAKE_SNAPSHOT') return next;
  if (next.savings !== state.savings || next.investments !== state.investments) {
    return upsertSnapshot(next);
  }
  return next;
}

function reducer(state, action) {
  switch (action.type) {
    case 'LOAD':
      return { ...INITIAL_STATE, ...action.payload };

    case 'TAKE_SNAPSHOT':
      return upsertSnapshot(state);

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
        creditDomainMap: action.payload.domainMap || state.creditDomainMap || {},
        creditTransactions: action.payload.transactions,
      };

    default:
      return state;
  }
}

function readLocal(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Mounted with key={user.uid}, so switching accounts gets a fresh provider.
export function AppProvider({ user, onLogout, children }) {
  const [state, dispatch] = useReducer(rootReducer, INITIAL_STATE);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [initialized, setInitialized] = useState(false);
  // Only sync after a successful load — prevents overwriting Firestore with empty state
  // when the initial read fails (network error + empty localStorage).
  const [safeToSync, setSafeToSync] = useState(false);
  // True when the cloud read failed: we show local data read-only and never write it back,
  // so a stale device copy can't overwrite newer data saved from another device.
  const [cloudError, setCloudError] = useState(false);

  const uid = user.uid;
  const userDocRef = useMemo(() => doc(db, 'users', uid), [uid]);
  const localKey = `investTrackData_${uid}`;

  useEffect(() => {
    async function load() {
      let data = null;
      let firestoreError = false;
      try {
        const snap = await getDoc(userDocRef);
        if (snap.exists()) {
          data = snap.data();
        } else {
          // First login: offer to migrate the pre-multi-user document (owner only — rules deny others)
          try {
            const legacy = await getDoc(LEGACY_DOC_REF);
            if (legacy.exists() && window.confirm('נמצאו נתונים מהגרסה הקודמת של האתר. לייבא אותם לחשבון שלך?')) {
              data = legacy.data();
            }
          } catch {
            // permission-denied for everyone but the owner — start empty
          }
          if (!data) data = readLocal(localKey);
        }
      } catch {
        firestoreError = true;
        data = readLocal(localKey);
      }

      if (data) {
        dispatch({ type: 'LOAD', payload: data });
        // Record today's state if it's the first visit of the day
        if (!(data.snapshots || []).some(s => s.date === localDateStr())) {
          dispatch({ type: 'TAKE_SNAPSHOT' });
        }
      }

      setLoading(false);
      setInitialized(true);
      // Sync only after a successful cloud read
      if (firestoreError) setCloudError(true);
      else setSafeToSync(true);
    }
    load();
  }, [userDocRef, localKey]);

  useEffect(() => {
    if (!initialized || !safeToSync) return;
    try { localStorage.setItem(localKey, JSON.stringify(state)); } catch { /* quota */ }
    setSyncing(true);
    setDoc(userDocRef, sanitize(state))
      .catch(() => {})
      .finally(() => setSyncing(false));
  }, [state, initialized, safeToSync, userDocRef, localKey]);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', fontFamily: 'inherit', color: '#555', direction: 'rtl' }}>
        טוען נתונים...
      </div>
    );
  }

  return (
    <AppContext.Provider value={{ state, dispatch, syncing, cloudError, user, logout: onLogout }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
