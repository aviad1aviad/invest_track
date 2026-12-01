// Display helpers for snapshots. The DB keeps every snapshot (one per change-day);
// charts show one point per month — the value as of the 1st of that month.

const HEB_MONTHS = ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳'];

export function localDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function monthLabel(ym) {
  const [y, m] = ym.split('-');
  return `${HEB_MONTHS[Number(m) - 1]} ${y.slice(2)}`;
}

// For each month from the first snapshot's month to the current month, pick the
// latest snapshot dated on or before the 1st of that month. If none exists yet
// (the first month of data), use the earliest snapshot of that month.
export function toMonthlySnapshots(snapshots) {
  const sorted = (snapshots || []).filter(s => s && s.date).slice().sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return [];

  const result = [];
  const [fy, fm] = sorted[0].date.split('-').map(Number);
  const now = new Date();
  let y = fy, m = fm;
  while (y < now.getFullYear() || (y === now.getFullYear() && m <= now.getMonth() + 1)) {
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    const first = `${ym}-01`;
    let pick = null;
    for (const s of sorted) {
      if (s.date <= first) pick = s; else break;
    }
    if (!pick) pick = sorted.find(s => s.date.slice(0, 7) === ym) || null;
    if (pick) result.push({ ...pick, month: ym, label: monthLabel(ym) });
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return result;
}
