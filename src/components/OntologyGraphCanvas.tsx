import { useMemo, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import type {
 OwlClassDefinition,
 OwlObjectPropertyDefinition,
} from '../../shared/ontologyTypes';

interface OntologyGraphCanvasProps {
 classes: OwlClassDefinition[];
 objectProperties: OwlObjectPropertyDefinition[];
 selectedClassUri: string | null;
 onSelectClass: (uri: string) => void;
 searchQuery?: string;
}

type EdgeFilter = 'all' | 'properties' | 'hierarchy';

interface PositionedNode {
 cls: OwlClassDefinition;
 x: number;
 y: number;
 isExtension: boolean;
}

const LAYER_ORDER: Record<string, { col: number; row: number }> = {
 'arbio:Agent': { col: 0, row: 0 },
 'arbio:HumanAgent': { col: 0, row: 1 },
 'arbio:AIAgent': { col: 0, row: 2 },
 'arbio:AutomatedPipeline': { col: 0, row: 3 },
 'arbio:Role': { col: 1, row: 0 },
 'arbio:Guest': { col: 1, row: 1 },
 'arbio:Owner': { col: 1, row: 2 },
 'arbio:Property': { col: 2, row: 0 },
 'arbio:Apartment': { col: 2, row: 1 },
 'arbio:Asset': { col: 2, row: 2 },
 'arbio:Reservation': { col: 1, row: 3 },
 'arbio:Payment': { col: 2, row: 3 },
 'arbio:Incident': { col: 3, row: 0 },
 'arbio:Maintenance': { col: 3, row: 1 },
 'arbio:OperationalAction': { col: 3, row: 2 },
 'arbio:Policy': { col: 3, row: 3 },
 'arbio:Resolution': { col: 4, row: 1 },
 'arbio:BusinessOutcome': { col: 4, row: 2 },
};

export function OntologyGraphCanvas({
 classes,
 objectProperties,
 selectedClassUri,
 onSelectClass,
 searchQuery = '',
}: OntologyGraphCanvasProps) {
 const [zoom, setZoom] = useState<number>(1);
 const [edgeFilter, setEdgeFilter] = useState<EdgeFilter>('all');

 const nodes: PositionedNode[] = useMemo(() => {
 const colSpacing = 205;
 const rowSpacing = 108;
 const startX = 110;
 const startY = 72;

 let extraIndex = 0;
 return classes.map((cls) => {
 const preset = LAYER_ORDER[cls.uri];
 const isExtension = cls.introducedInVersion !== '1.0.0';
 if (preset) {
 return {
 cls,
 x: startX + preset.col * colSpacing,
 y: startY + preset.row * rowSpacing,
 isExtension,
 };
 }
 // Place newly added extension classes cleanly in a dedicated bottom row
 const col = extraIndex % 5;
 const row = 4 + Math.floor(extraIndex / 5);
 extraIndex += 1;
 return {
 cls,
 x: startX + col * colSpacing,
 y: startY + row * rowSpacing,
 isExtension: true,
 };
 });
 }, [classes]);

 const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.cls.uri, n])), [nodes]);

 const svgHeight = useMemo(() => {
 const maxY = nodes.reduce((acc, n) => Math.max(acc, n.y), 420);
 return Math.max(460, maxY + 80);
 }, [nodes]);

 const queryLower = searchQuery.trim().toLowerCase();

 const propertyEdges = useMemo(() => {
 if (edgeFilter === 'hierarchy') return [];
 return objectProperties
 .map((prop) => {
 const from = nodeMap.get(prop.domain);
 const to = nodeMap.get(prop.range);
 if (!from || !to) return null;
 return { prop, from, to };
 })
 .filter((e): e is NonNullable<typeof e> => Boolean(e));
 }, [objectProperties, nodeMap, edgeFilter]);

 const hierarchyEdges = useMemo(() => {
 if (edgeFilter === 'properties') return [];
 const list: Array<{ id: string; from: PositionedNode; to: PositionedNode }> = [];
 for (const node of nodes) {
 for (const parentUri of node.cls.subClassOf) {
 const target = nodeMap.get(parentUri);
 if (target) {
 list.push({ id: `sub-${node.cls.uri}-${parentUri}`, from: node, to: target });
 }
 }
 }
 return list;
 }, [nodes, nodeMap, edgeFilter]);

 return (
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-4 py-3 border-b border-ink/8 flex flex-wrap items-center justify-between gap-3">
 <div className="flex items-center gap-3 text-xs text-ink/72">
 <span className="font-medium text-ink">Semantic TBox Graph</span>
 <span aria-hidden="true">·</span>
 <span className="font-mono tabular-nums">{classes.length} classes</span>
 <span aria-hidden="true">·</span>
 <span className="font-mono tabular-nums">{objectProperties.length} object properties</span>
 </div>

 <div className="flex items-center gap-2">
 <div className="inline-flex items-center p-0.5 bg-stone rounded-md text-xs">
 {(
 [
 ['all', 'All Edges'],
 ['properties', 'Object Properties'],
 ['hierarchy', 'SubClassOf'],
 ] as const
 ).map(([val, label]) => (
 <button
 key={val}
 type="button"
 onClick={() => setEdgeFilter(val)}
 className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
 edgeFilter === val
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {label}
 </button>
 ))}
 </div>

 <div className="inline-flex items-center border border-ink/8 rounded-md bg-linen">
 <button
 type="button"
 onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
 aria-label="Zoom out"
 className="p-1.5 text-ink/72 hover:text-ink cursor-pointer"
 >
 <Minus className="w-3.5 h-3.5" />
 </button>
 <span className="px-2 text-xs font-mono tabular-nums text-ink/85">
 {Math.round(zoom * 100)}%
 </span>
 <button
 type="button"
 onClick={() => setZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))}
 aria-label="Zoom in"
 className="p-1.5 text-ink/72 hover:text-ink cursor-pointer"
 >
 <Plus className="w-3.5 h-3.5" />
 </button>
 <button
 type="button"
 onClick={() => setZoom(1)}
 aria-label="Reset zoom"
 className="p-1.5 border-l border-ink/8 text-ink/72 hover:text-ink cursor-pointer"
 >
 <Maximize2 className="w-3.5 h-3.5" />
 </button>
 </div>
 </div>
 </div>

 <div className="overflow-auto bg-ivory" style={{ maxHeight: 520 }}>
 <svg
 width={Math.round(1080 * zoom)}
 height={Math.round(svgHeight * zoom)}
 viewBox={`0 0 1080 ${svgHeight}`}
 className="block"
 >
 <defs>
 <marker
 id="arrow-prop"
 viewBox="0 0 10 10"
 refX="8"
 refY="5"
 markerWidth="6"
 markerHeight="6"
 orient="auto-start-reverse"
 >
 <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#B08D57" />
 </marker>
 <marker
 id="arrow-prop-active"
 viewBox="0 0 10 10"
 refX="8"
 refY="5"
 markerWidth="6"
 markerHeight="6"
 orient="auto-start-reverse"
 >
 <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#7A9A82" />
 </marker>
 <marker
 id="arrow-sub"
 viewBox="0 0 10 10"
 refX="8"
 refY="5"
 markerWidth="6"
 markerHeight="6"
 orient="auto-start-reverse"
 >
 <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#1C1B19" />
 </marker>
 </defs>

 {/* Subtle column guides */}
 {[
 { x: 110, label: 'Agents' },
 { x: 315, label: 'Roles & Bookings' },
 { x: 520, label: 'Real Estate & Assets' },
 { x: 725, label: 'Operations & Policy' },
 { x: 930, label: 'Outcomes' },
 ].map((col) => (
 <text
 key={col.label}
 x={col.x}
 y={24}
 textAnchor="middle"
 className="fill-[#B08D57] text-[10px] font-medium"
 >
 {col.label}
 </text>
 ))}

 {/* SubClassOf dashed edges */}
 {hierarchyEdges.map(({ id, from, to }) => {
 const highlighted =
 selectedClassUri === from.cls.uri || selectedClassUri === to.cls.uri;
 return (
 <line
 key={id}
 x1={from.x}
 y1={from.y}
 x2={to.x}
 y2={to.y}
 stroke={highlighted ? '#1C1B19' : '#EFEAE2'}
 strokeWidth={highlighted ? 1.8 : 1.1}
 strokeDasharray="4 3"
 markerEnd="url(#arrow-sub)"
 />
 );
 })}

 {/* ObjectProperty solid curved edges */}
 {propertyEdges.map(({ prop, from, to }, idx) => {
 const highlighted =
 selectedClassUri === prop.domain || selectedClassUri === prop.range;
 const midX = (from.x + to.x) / 2;
 const midY = (from.y + to.y) / 2 - (idx % 2 === 0 ? 18 : -18);
 const pathD = `M ${from.x} ${from.y} Q ${midX} ${midY} ${to.x} ${to.y}`;
 return (
 <g key={prop.uri}>
 <path
 d={pathD}
 fill="none"
 stroke={highlighted ? '#7A9A82' : '#EFEAE2'}
 strokeWidth={highlighted ? 2 : 1.1}
 markerEnd={highlighted ? 'url(#arrow-prop-active)' : 'url(#arrow-prop)'}
 />
 {highlighted && (
 <text
 x={midX}
 y={midY - 4}
 textAnchor="middle"
 className="fill-[#7A9A82] text-[10px] font-mono font-medium"
 >
 {prop.uri.replace('arbio:', '')}
 </text>
 )}
 </g>
 );
 })}

 {/* Class Nodes */}
 {nodes.map(({ cls, x, y, isExtension }) => {
 const isSelected = selectedClassUri === cls.uri;
 const isSearchMatch =
 queryLower.length > 0 &&
 (cls.label.toLowerCase().includes(queryLower) ||
 cls.uri.toLowerCase().includes(queryLower) ||
 cls.module.toLowerCase().includes(queryLower));
 const dimmed = queryLower.length > 0 && !isSearchMatch && !isSelected;

 const boxW = 152;
 const boxH = 44;

 return (
 <g
 key={cls.uri}
 transform={`translate(${x - boxW / 2}, ${y - boxH / 2})`}
 onClick={() => onSelectClass(cls.uri)}
 className="cursor-pointer"
 opacity={dimmed ? 0.35 : 1}
 >
 <rect
 width={boxW}
 height={boxH}
 rx={6}
 fill={isSelected ? '#1C1B19' : isExtension ? '#F7F4EF' : '#FBF9F5'}
 stroke={
 isSelected
 ? '#1C1B19'
 : isSearchMatch || isExtension
 ? '#7A9A82'
 : '#EFEAE2'
 }
 strokeWidth={isSelected || isSearchMatch ? 2 : 1}
 />
 <text
 x={10}
 y={18}
 className={`text-[11px] font-semibold ${
 isSelected ? 'fill-linen' : 'fill-[#1C1B19]'
 }`}
 >
 {cls.label.length > 18 ? `${cls.label.slice(0, 17)}…` : cls.label}
 </text>
 <text
 x={10}
 y={33}
 className={`text-[9.5px] font-mono ${
 isSelected
 ? 'fill-[#B08D57]'
 : isExtension
 ? 'fill-[#7A9A82]'
 : 'fill-[#1C1B19]'
 }`}
 >
 {cls.uri.length > 22 ? `${cls.uri.slice(0, 21)}…` : cls.uri}
 </text>
 </g>
 );
 })}
 </svg>
 </div>

 <div className="px-4 py-2 border-t border-ink/8 bg-linen flex flex-wrap items-center gap-4 text-[11px] text-ink/60">
 <span>Click any node to inspect properties, axioms, and W3C alignment</span>
 <span aria-hidden="true">·</span>
 <span>Solid line: owl:ObjectProperty</span>
 <span aria-hidden="true">·</span>
 <span>Dashed line: rdfs:subClassOf</span>
 <span aria-hidden="true">·</span>
 <span className="text-sage">Green border: newly published extension class</span>
 </div>
 </div>
 );
}
