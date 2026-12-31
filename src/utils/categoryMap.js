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

export function getExpenseDomains(expenses) {
  return [
    ...EXPENSE_DOMAINS,
    ...(expenses || []).map(e => e.domain).filter(d => d && !EXPENSE_DOMAINS.includes(d)),
  ].filter((d, i, arr) => arr.indexOf(d) === i);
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
  if (domainMap && Object.prototype.hasOwnProperty.call(domainMap, category)) return domainMap[category] || '';
  return guessDomain(category, domains);
}
