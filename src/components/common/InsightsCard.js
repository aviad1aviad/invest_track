import React, { useState } from 'react';
import { Lightbulb, CircleCheck, Info, TriangleAlert, CircleAlert, ChevronDown, ChevronUp } from 'lucide-react';
import './InsightsCard.css';

const LEVEL_CONFIG = {
  good:    { Icon: CircleCheck,   label: 'טוב' },
  info:    { Icon: Lightbulb,     label: 'מידע' },
  warning: { Icon: TriangleAlert, label: 'שים לב' },
  danger:  { Icon: CircleAlert,   label: 'בעיה' },
};

export default function InsightsCard({ insights }) {
  const [open, setOpen] = useState(true);
  if (!insights || insights.length === 0) return null;

  return (
    <div className="insights-card">
      <div className="insights-header" onClick={() => setOpen(o => !o)}>
        <span className="insights-title">
          <Lightbulb size={18} strokeWidth={1.8} className="insights-title-icon" />
          תובנות והמלצות
        </span>
        <span className="insights-toggle">{open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</span>
      </div>
      {open && (
        <ul className="insights-list">
          {insights.map((item, i) => {
            const cfg = LEVEL_CONFIG[item.level] || { Icon: Info };
            const { Icon } = cfg;
            return (
              <li key={i} className={`insight-item insight-${item.level}`}>
                <Icon size={18} strokeWidth={1.8} className="insight-icon" />
                <span className="insight-text">{item.text}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
