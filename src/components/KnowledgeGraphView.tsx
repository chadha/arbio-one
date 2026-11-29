import { useMemo, useState } from 'react';
import type { GraphNode, OperationalGraphSnapshot } from '../../shared/types';

interface KnowledgeGraphViewProps {
 graph: OperationalGraphSnapshot;
 initialFocusText?: string;
}

const COLUMN_ORDER: GraphNode['type'][] = [
 'supplier',
 'equipment',
 'property',
 'incident',
 'technician',
 'resolution',
];

const COLUMN_TITLES: Record<GraphNode['type'], string> = {
 supplier: 'Suppliers',
 equipment: 'Equipment Models',
 property: 'Berlin Properties',
 incident: 'Incidents',
 technician: 'Technicians',
 resolution: 'Verified Playbooks',
};

const NODE_COLORS: Record<GraphNode['type'], { fill: string; stroke: string; text: string }> = {
 supplier: { fill: '#F7F4EF', stroke: '#B08D57', text: '#1C1B19' },
 equipment: { fill: '#EFEAE2', stroke: '#B08D57', text: '#B08D57' },
 property: { fill: '#FBF9F5', stroke: '#1C1B19', text: '#1C1B19' },
 incident: { fill: '#F7F4EF', stroke: '#B5533C', text: '#B5533C' },
 technician: { fill: '#F7F4EF', stroke: '#C99A4B', text: '#C99A4B' },
 resolution: { fill: '#F7F4EF', stroke: '#7A9A82', text: '#7A9A82' },
};

export function KnowledgeGraphView({
 graph,
 initialFocusText,
}: KnowledgeGraphViewProps) {
 const [domainFilter, setDomainFilter] = useState<'all' | 'heating' | 'network' | 'access'>(
 'all'
 );

 const defaultSelectedId = useMemo(() => {
 if (initialFocusText) {
 const match = graph.nodes.find((n) =>
 n.label.toLowerCase().includes(initialFocusText.toLowerCase())
 );
 if (match) return match.id;
 }
 const vaillant = graph.nodes.find(
 (n) => n.type === 'equipment' && n.label.toLowerCase().includes('vaillant')
 );
 return vaillant?.id ?? graph.nodes[0]?.id ?? null;
 }, [graph.nodes, initialFocusText]);

 const [selectedNodeId, setSelectedNodeId] = useState<string | null>(defaultSelectedId);

 // Filter graph cleanly by domain cluster when selected
 const { visibleNodes, visibleEdges } = useMemo(() => {
 if (domainFilter === 'all') {
 return { visibleNodes: graph.nodes, visibleEdges: graph.edges };
 }

 const seedEquipmentIds = new Set(
 graph.nodes
 .filter(
 (n) =>
 n.type === 'equipment' &&
 String(n.metrics?.Category ?? n.sublabel)
 .toLowerCase()
 .includes(domainFilter)
 )
 .map((n) => n.id)
 );

 const included = new Set<string>(seedEquipmentIds);
 // 2-hop neighborhood around matching equipment models
 for (let hop = 0; hop < 2; hop += 1) {
 for (const edge of graph.edges) {
 if (included.has(edge.source)) included.add(edge.target);
 if (included.has(edge.target)) included.add(edge.source);
 }
 }

 const vNodes = graph.nodes.filter((n) => included.has(n.id));
 const vEdges = graph.edges.filter((e) => included.has(e.source) && included.has(e.target));
 return { visibleNodes: vNodes, visibleEdges: vEdges };
 }, [graph.nodes, graph.edges, domainFilter]);

 // Compute clean deterministic layered SVG coordinates
 const layout = useMemo(() => {
 const colWidth = 195;
 const startX = 24;
 const nodeWidth = 158;
 const nodeHeight = 46;
 const verticalGap = 14;
 const topPadding = 54;

 const positions = new Map<string, { x: number; y: number; cx: number; cy: number }>();
 let maxRows = 1;

 COLUMN_ORDER.forEach((colType, colIdx) => {
 const colNodes = visibleNodes.filter((n) => n.type === colType);
 maxRows = Math.max(maxRows, colNodes.length);
 colNodes.forEach((node, rowIdx) => {
 const x = startX + colIdx * colWidth;
 const y = topPadding + rowIdx * (nodeHeight + verticalGap);
 positions.set(node.id, {
 x,
 y,
 cx: x + nodeWidth / 2,
 cy: y + nodeHeight / 2,
 });
 });
 });

 const svgWidth = startX * 2 + COLUMN_ORDER.length * colWidth;
 const svgHeight = Math.max(460, topPadding + maxRows * (nodeHeight + verticalGap) + 32);

 return { positions, svgWidth, svgHeight, nodeWidth, nodeHeight, colWidth, startX };
 }, [visibleNodes]);

 const activeNode = visibleNodes.find((n) => n.id === selectedNodeId) ?? visibleNodes[0] ?? null;

 const connectedNodeIds = useMemo(() => {
 if (!activeNode) return new Set<string>();
 const ids = new Set<string>([activeNode.id]);
 visibleEdges.forEach((e) => {
 if (e.source === activeNode.id) ids.add(e.target);
 if (e.target === activeNode.id) ids.add(e.source);
 });
 return ids;
 }, [activeNode, visibleEdges]);

 const activeNodeEdges = useMemo(() => {
 if (!activeNode) return [];
 return visibleEdges.filter((e) => e.source === activeNode.id || e.target === activeNode.id);
 }, [activeNode, visibleEdges]);

 const nodeById = useMemo(
 () => new Map(visibleNodes.map((n) => [n.id, n])),
 [visibleNodes]
 );

 return (
 <div className="space-y-5">
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-4 border-b border-ink/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
 <div>
 <h2 className="font-display text-base font-semibold text-ink">
 Operational Resolution Graph (ORG)
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Click any entity to trace causal links across suppliers, shared equipment, Berlin
 properties, incidents, technicians, and verified playbooks.
 </p>
 </div>

 <div className="flex items-center p-0.5 bg-stone rounded-md self-start sm:self-auto">
 {(
 [
 { id: 'all', label: 'Full Portfolio' },
 { id: 'heating', label: 'Heating Cluster' },
 { id: 'network', label: 'Network Cluster' },
 { id: 'access', label: 'Access Cluster' },
 ] as const
 ).map((tab) => (
 <button
 key={tab.id}
 type="button"
 onClick={() => setDomainFilter(tab.id)}
 className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
 domainFilter === tab.id
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {tab.label}
 </button>
 ))}
 </div>
 </div>

 <div className="grid grid-cols-1 xl:grid-cols-12">
 {/* Interactive Layered SVG Graph Canvas */}
 <div className="xl:col-span-9 overflow-x-auto bg-ivory border-b xl:border-b-0 xl:border-r border-ink/8">
 <svg
 width={layout.svgWidth}
 height={layout.svgHeight}
 viewBox={`0 0 ${layout.svgWidth} ${layout.svgHeight}`}
 className="block"
 role="img"
 aria-label="Operational Resolution Graph connecting suppliers, equipment, properties, incidents, technicians, and resolutions"
 >
 {/* Column Headers */}
 {COLUMN_ORDER.map((colType, idx) => (
 <text
 key={colType}
 x={layout.startX + idx * layout.colWidth}
 y={28}
 fill="#1C1B19"
 fontSize="11"
 fontWeight="600"
 fontFamily="Manrope, sans-serif"
 >
 {COLUMN_TITLES[colType]}
 </text>
 ))}

 {/* Edges */}
 {visibleEdges.map((edge) => {
 const src = layout.positions.get(edge.source);
 const tgt = layout.positions.get(edge.target);
 if (!src || !tgt) return null;

 const isHighlighted =
 activeNode &&
 (edge.source === activeNode.id || edge.target === activeNode.id);

 const midX = (src.cx + tgt.cx) / 2;
 const d = `M ${src.cx} ${src.cy} C ${midX} ${src.cy}, ${midX} ${tgt.cy}, ${tgt.cx} ${tgt.cy}`;

 return (
 <path
 key={edge.id}
 d={d}
 fill="none"
 stroke={isHighlighted ? '#B08D57' : '#EFEAE2'}
 strokeWidth={isHighlighted ? 2 : 1}
 strokeOpacity={activeNode ? (isHighlighted ? 0.95 : 0.25) : 0.55}
 />
 );
 })}

 {/* Nodes */}
 {visibleNodes.map((node) => {
 const pos = layout.positions.get(node.id);
 if (!pos) return null;
 const palette = NODE_COLORS[node.type];
 const isSelected = activeNode?.id === node.id;
 const isNeighbor = connectedNodeIds.has(node.id);
 const dimmed = Boolean(activeNode && !isNeighbor);

 return (
 <g
 key={node.id}
 transform={`translate(${pos.x}, ${pos.y})`}
 onClick={() => setSelectedNodeId(node.id)}
 style={{ cursor: 'pointer', opacity: dimmed ? 0.32 : 1 }}
 >
 <rect
 width={layout.nodeWidth}
 height={layout.nodeHeight}
 rx={6}
 fill={palette.fill}
 stroke={isSelected ? '#B08D57' : palette.stroke}
 strokeWidth={isSelected ? 2 : 1}
 />
 <text
 x={10}
 y={19}
 fill={palette.text}
 fontSize="11"
 fontWeight="600"
 fontFamily="Manrope, sans-serif"
 >
 {node.label.length > 21 ? `${node.label.slice(0, 20)}…` : node.label}
 </text>
 <text
 x={10}
 y={35}
 fill="#1C1B19"
 fontSize="10"
 fontFamily="JetBrains Mono, monospace"
 >
 {node.sublabel.length > 23
 ? `${node.sublabel.slice(0, 22)}…`
 : node.sublabel}
 </text>
 </g>
 );
 })}
 </svg>
 </div>

 {/* Right Provenance & Relationship Inspector */}
 <div className="xl:col-span-3 p-5 flex flex-col justify-between bg-linen">
 {activeNode ? (
 <div className="space-y-4">
 <div>
 <div className="flex items-center justify-between text-xs text-ink/60">
 <span className="capitalize font-medium text-brass">
 {activeNode.type}
 </span>
 <span className="font-mono capitalize">
 {activeNode.epistemicStatus.replace('_', ' ')}
 </span>
 </div>
 <h3 className="mt-1 font-display text-sm font-semibold text-ink">
 {activeNode.label}
 </h3>
 <p className="text-xs text-ink/60 mt-0.5">{activeNode.sublabel}</p>
 </div>

 {activeNode.metrics && (
 <dl className="pt-3 border-t border-ink/8 space-y-2 text-xs">
 {Object.entries(activeNode.metrics).map(([k, v]) => (
 <div key={k}>
 <dt className="text-ink/60">{k}</dt>
 <dd className="text-ink font-medium mt-0.5 leading-snug">
 {String(v)}
 </dd>
 </div>
 ))}
 </dl>
 )}

 <div className="pt-3 border-t border-ink/8">
 <div className="text-xs font-semibold text-ink mb-2">
 Connected Relationships ({activeNodeEdges.length})
 </div>
 <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
 {activeNodeEdges.map((edge) => {
 const otherId =
 edge.source === activeNode.id ? edge.target : edge.source;
 const other = nodeById.get(otherId);
 if (!other) return null;
 return (
 <li key={edge.id}>
 <button
 type="button"
 onClick={() => setSelectedNodeId(other.id)}
 className="w-full text-left py-1.5 border-b border-ink/8 hover:text-brass transition-colors cursor-pointer"
 >
 <div className="font-mono text-[10px] text-ink/60">
 {edge.relation} · {edge.epistemicStatus.replace('_', ' ')}
 </div>
 <div className="text-xs font-medium text-ink truncate mt-0.5">
 {other.label}
 </div>
 </button>
 </li>
 );
 })}
 </ul>
 </div>
 </div>
 ) : (
 <div className="text-xs text-ink/60">Select a node to inspect provenance.</div>
 )}

 <div className="mt-6 pt-3 border-t border-ink/8 text-[11px] text-ink/60 font-mono tabular-nums">
 {visibleNodes.length} entities · {visibleEdges.length} typed edges
 </div>
 </div>
 </div>
 </div>
 </div>
 );
}
