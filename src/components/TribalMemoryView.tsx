import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { TribalMemoryCard } from '../../shared/types';

interface TribalMemoryViewProps {
 cards: TribalMemoryCard[];
}

export function TribalMemoryView({ cards }: TribalMemoryViewProps) {
 const [query, setQuery] = useState('');
 const [categoryFilter, setCategoryFilter] = useState<string>('all');

 const filtered = useMemo(() => {
 return cards.filter((card) => {
 if (categoryFilter !== 'all' && card.category !== categoryFilter) return false;
 if (!query.trim()) return true;
 const hay =
 `${card.title} ${card.propertyCode} ${card.district} ${card.symptom} ${card.rootCause} ${card.verifiedResolution}`.toLowerCase();
 return hay.includes(query.toLowerCase());
 });
 }, [cards, query, categoryFilter]);

 return (
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-4 border-b border-ink/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
 <div>
 <h2 className="font-display text-base font-semibold text-ink">
 Arbio Tribal Memory Repository (Cognee)
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Institutional property quirks and verified playbooks extracted from acquired Berlin portfolios and live resolutions.
 </p>
 </div>

 <div className="flex flex-wrap items-center gap-2">
 <div className="relative">
 <Search className="w-3.5 h-3.5 text-ink/45 absolute left-2.5 top-1/2 -translate-y-1/2" />
 <input
 type="text"
 value={query}
 onChange={(e) => setQuery(e.target.value)}
 placeholder="Search unit, boiler, lock..."
 className="pl-8 pr-3 py-1.5 text-xs bg-ivory border border-ink/8 rounded-md text-ink focus:outline-none focus:bg-linen focus:border-brass w-52"
 />
 </div>

 <div className="flex items-center p-0.5 bg-stone rounded-md">
 {['all', 'heating', 'network', 'access', 'appliance'].map((cat) => (
 <button
 key={cat}
 type="button"
 onClick={() => setCategoryFilter(cat)}
 className={`px-2.5 py-1 text-xs font-medium rounded capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
 categoryFilter === cat
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {cat}
 </button>
 ))}
 </div>
 </div>
 </div>

 {filtered.length === 0 ? (
 <div className="p-10 text-center text-xs text-ink/60">
 No tribal knowledge cards match your filter.
 </div>
 ) : (
 <div className="divide-y divide-ink/8">
 {filtered.map((card) => (
 <article key={card.id} className="p-5 hover:bg-ivory/60 transition-colors">
 <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink/60">
 <div className="flex items-center gap-2">
 <span className="font-mono font-medium text-ink">
 {card.propertyCode}
 </span>
 <span aria-hidden="true">·</span>
 <span>{card.district}</span>
 <span aria-hidden="true">·</span>
 <span className="capitalize">{card.category}</span>
 <span aria-hidden="true">·</span>
 <span>
 {card.source === 'learned_from_incident'
 ? 'Learned from Live Incident'
 : 'Acquired Portfolio Baseline'}
 </span>
 </div>
 <span
 className={`font-medium ${
 card.syncedToCognee ? 'text-sage' : 'text-ink/72'
 }`}
 >
 {card.syncedToCognee ? 'Synced to Cognee Cloud' : 'Local Repository'}
 </span>
 </div>

 <h3 className="mt-1.5 font-display text-sm font-semibold text-ink">
 {card.title}
 </h3>

 <dl className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
 <div>
 <dt className="font-medium text-ink/60">Symptom & Root Cause</dt>
 <dd className="mt-1 text-ink/85 leading-relaxed">
 {card.symptom} {card.rootCause}
 </dd>
 </div>
 <div>
 <dt className="font-medium text-ink/60">Verified Playbook</dt>
 <dd className="mt-1 text-ink leading-relaxed">
 {card.verifiedResolution}
 </dd>
 </div>
 <div>
 <dt className="font-medium text-ink/60">Safety Guardrail</dt>
 <dd className="mt-1 text-ochre leading-relaxed">{card.safetyNote}</dd>
 </div>
 </dl>
 </article>
 ))}
 </div>
 )}
 </div>
 );
}
