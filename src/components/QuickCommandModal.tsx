import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Brain,
  Compass,
  Landmark,
  MapPin,
  PieChart,
  Printer,
  Search,
  Shield,
  Sparkles,
  Sprout,
  X,
} from 'lucide-react';
import { COMMODITIES, DISTRICTS, StateName } from '../data/masterData';
import { Lang } from '../data/i18n';

export interface QuickCommandTarget {
  type: 'yard' | 'commodity' | 'feature' | 'print';
  title: string;
  subtitle: string;
  state?: StateName;
  district?: string;
  mandi?: string;
  commodityId?: string;
  tab?: 'overview' | 'market' | 'bistudio' | 'ailab' | 'health' | 'sell' | 'procurement' | 'security';
  subMode?: string;
}

interface QuickCommandModalProps {
  open: boolean;
  lang: Lang;
  onClose: () => void;
  onExecute: (target: QuickCommandTarget) => void;
}

export const QuickCommandModal: React.FC<QuickCommandModalProps> = ({
  open,
  lang,
  onClose,
  onExecute,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const allCommands = useMemo<QuickCommandTarget[]>(() => {
    const features: QuickCommandTarget[] = [
      {
        type: 'feature',
        title: lang === 'te' ? 'ML & డీప్ లెర్నింగ్ ఫోర్‌కాస్ట్ ల్యాబ్' : 'ML & Deep Learning Forecast Engine',
        subtitle: '6 Models (ResMLP, GRU, TCN, GBDT, RF, Ridge) + Stacked Super-Ensemble',
        tab: 'ailab',
        subMode: 'ml',
      },
      {
        type: 'feature',
        title: lang === 'te' ? 'AP/TS ఆర్బిట్రేజ్ & రవాణా మ్యాప్' : 'AP & Telangana Arbitrage & Transport Map',
        subtitle: 'Interactive 22-district geo-map & lorry freight net profit optimizer',
        tab: 'market',
        subMode: 'arbitrage',
      },
      {
        type: 'feature',
        title: lang === 'te' ? 'AI సూపర్ స్టూడియో (వెబ్ రాడార్ & వాయిస్)' : 'AI Super-Suite (Live Web Search, Strategy & Neural Voice)',
        subtitle: 'Google Search grounding, Sell-Hold-Stagger JSON plan, Telugu/EN Voice',
        tab: 'ailab',
        subMode: 'suite',
      },
      {
        type: 'feature',
        title: lang === 'te' ? 'BI స్టూడియో (క్రాస్-ఫిల్టర్ అనలిటిక్స్)' : 'Ultra PowerBI Analytics Studio',
        subtitle: 'Cross-filtering treemap, risk-return bubble matrix & state arbitrage',
        tab: 'bistudio',
      },
      {
        type: 'feature',
        title: lang === 'te' ? 'APMARKFED సేకరణ & RBK విశ్లేషణ' : 'APMARKFED Procurement Intelligence',
        subtitle: '17 AP Districts, 287 Mandals, 1,886 RBKs, Kharif vs Rabi & Admin CSV Import',
        tab: 'procurement',
      },
      {
        type: 'feature',
        title: lang === 'te' ? 'సైబర్ టెస్టింగ్ & ఆటో-లాక్ షీల్డ్' : 'Cyber Testing, Auto-Lock Shield & Crypto Lab',
        subtitle: 'OWASP Red-Team suite, live attack lockdown & AES/RSA/ECDSA/Merkle',
        tab: 'security',
      },
      {
        type: 'feature',
        title: lang === 'te' ? 'ఎకరా ROI & KCC రుణ కాలిక్యులేటర్' : 'Per-Acre Crop ROI & KCC 3% Subvention Calculator',
        subtitle: 'Break-even mandi price, farm ROI & prompt-repayment loan savings',
        tab: 'sell',
      },
      {
        type: 'feature',
        title: lang === 'te' ? 'ఆకు ఫోటో పరీక్ష & భూసార కార్డ్' : 'Gemini Leaf Photo Vision & Soil Health Card',
        subtitle: 'Multimodal crop disease screening & NPK/pH diagnostic checker',
        tab: 'health',
      },
      {
        type: 'print',
        title: lang === 'te' ? 'ఎగ్జిక్యూటివ్ రిపోర్ట్ ప్రింట్ / PDF సేవ్' : 'Print / Save Executive Mandi Report (PDF)',
        subtitle: 'Exports a clean printable report of the active dashboard view',
      },
    ];

    const cropCommands: QuickCommandTarget[] = COMMODITIES.map((c) => ({
      type: 'commodity',
      title: `${c.name} · ${c.teluguName}`,
      subtitle: `${c.category} · ${c.season} · Switch active commodity`,
      commodityId: c.id,
    }));

    const yardCommands: QuickCommandTarget[] = [];
    for (const d of DISTRICTS) {
      for (const m of d.mandis) {
        yardCommands.push({
          type: 'yard',
          title: m,
          subtitle: `${d.name} (${d.teluguName}), ${d.state}`,
          state: d.state,
          district: d.name,
          mandi: m,
        });
      }
    }

    return [...features, ...cropCommands, ...yardCommands];
  }, [lang]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allCommands.slice(0, 14);
    return allCommands
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q)
      )
      .slice(0, 16);
  }, [allCommands, query]);

  if (!open) return null;

  const getIcon = (item: QuickCommandTarget) => {
    if (item.type === 'print') return Printer;
    if (item.type === 'commodity') return Sprout;
    if (item.type === 'yard') return MapPin;
    if (item.subMode === 'ml') return Brain;
    if (item.subMode === 'arbitrage') return Compass;
    if (item.tab === 'bistudio') return PieChart;
    if (item.tab === 'security') return Shield;
    if (item.tab === 'sell' || item.tab === 'procurement') return Landmark;
    return Sparkles;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Command Search"
      onClick={onClose}
      className="fixed inset-0 z-40 bg-stone-950/55 backdrop-blur-xs flex items-start justify-center p-4 pt-16 sm:pt-24"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-stone-200">
          <Search className="w-4 h-4 text-[#0F5132] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'te'
                ? '49 మండీ యార్డులు, 14 పంటలు లేదా AI/ML టూల్స్ వెతకండి...'
                : 'Jump to any of 49 AP/TS yards, 14 crops, ML models, Arbitrage Map...'
            }
            className="flex-1 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto divide-y divide-stone-100">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-stone-500">
              No matching yards, crops, or tools found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = getIcon(item);
              return (
                <button
                  key={`${item.type}-${item.title}-${idx}`}
                  type="button"
                  onClick={() => {
                    onExecute(item);
                    onClose();
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F6F8F6] text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-stone-100 text-[#0F5132] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-stone-900 truncate">{item.title}</div>
                      <div className="text-[11px] text-stone-500 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-stone-50 border-t border-stone-200 flex items-center justify-between text-[10px] text-stone-500 font-mono">
          <span>2 States · 22 Districts · 49 Yards · 14 Crops</span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
};
