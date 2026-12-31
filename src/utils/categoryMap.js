// Links credit categories (detailed, user-defined) to fixed-expense domains (the plan),
// so planned vs. actual can be compared per category.
// state.creditDomainMap = { creditCategory: expenseDomain }; '' = explicitly "not linked".

export const EXPENSE_DOMAINS = ['דיור', 'בית', 'אוכל', 'בריאות', 'חינוך', 'חוגים', 'תחבורה', 'תקשורת', 'שונות', 'חיסכון'];

export const UNLINKED = 'לא משויך';

// Keyword guesses used until the user picks a domain explicitly
const GUESSES = [
  [['חסכון', 'חיסכון'], 'חיסכון'],
  [['מזון', 'סופר', 'מסעד', 'אוכל', 'קפה'], 'אוכל'],
  [['תחבור', 'דלק', 'רכב', 'חניה'], 'תחבורה'],
  [['בריאות', 'רוקח', 'רפוא'], 'בריאות'],
  [['חינוך', 'ספרים', 'גן ', 'בית ספר'], 'חינוך'],
  [['חוג'], 'חוגים'],
  [['תקשורת', 'אינטרנט', 'סלולר'], 'תקשורת'],
  [['דיור', 'שכירות', 'משכנתא', 'ארנונה'], 'דיור'],
  [['בית', 'ריהוט', 'חשמל', 'מים'], 'בית'],
];

// Only the domains the user actually has in fixed expenses (suggested ones first, in
// their usual order). Falls back to the suggestion list when there are no expenses yet.
export function getExpenseDomains(expenses) {
  const used = [...new Set((expenses || []).map(e => (e.domain || '').trim()).filter(Boolean))];
  if (used.length === 0) return EXPENSE_DOMAINS;
  return [
    ...EXPENSE_DOMAINS.filter(d => used.includes(d)),
    ...used.filter(d => !EXPENSE_DOMAINS.includes(d)),
  ];
}

export function guessDomain(category, domains) {
  if (!category) return '';
  if (domains.includes(category)) return category;
  for (const [words, domain] of GUESSES) {
    if (domains.includes(domain) && words.some(w => category.includes(w))) return domain;
  }
  return '';
}

// The domain a credit category counts toward: the saved choice, else the guess
export function resolveDomain(category, domainMap, domains) {
  if (domainMap && Object.prototype.hasOwnProperty.call(domainMap, category)) {
    const saved = domainMap[category];
    if (!saved) return '';                       // explicitly not linked
    if (domains.includes(saved)) return saved;
  }
  return guessDomain(category, domains);         // not linked yet, or linked to a removed domain
}
