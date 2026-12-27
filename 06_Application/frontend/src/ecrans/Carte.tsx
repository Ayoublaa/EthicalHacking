import { Background, Controls, Handle, Position, ReactFlow, useReactFlow, ReactFlowProvider, type Node, type NodeProps } from '@xyflow/react'
import { Lock, Network, Server, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { nom, useApi, useOrbis, type Reponse } from '../api'
import { Avis, Bouton, cn, Etiquette, Priorite } from '../ui'
import { Source } from './Reconnaissance'

type Service = { service: string; machine: string; port: number; declare: { service: string; logiciel: string } | null; faits: { id: string; texte: string }[]
  observe: { id: string; nom: string; produit: string; version: string } | null; final: (Reponse & { priorite: number | null; verdict: string; raison: string; analyste: string; affirmation: string }) | null }
type Donnees = { machines: Record<string, { nom: string }>; services: Service[]; comparaison_permise: boolean }
type Vue = 'declaree' | 'observee' | 'ecarts' | 'validee'
const VUES: { id: Vue; nom: string; texte: string }[] = [
  { id: 'declaree', nom: 'Déclarée', texte: "Ce que dit l'inventaire. Tracé en tirets : non vérifié." },
  { id: 'observee', nom: 'Observée', texte: 'Ce que Nmap a vu. Tracé plein : une preuve existe.' },
  { id: 'ecarts', nom: 'Écarts', texte: 'Différences de présence entre inventaire et scan, calculées sans IA.' },
  { id: 'validee', nom: 'Validée', texte: "Services vérifiés par un étudiant. Plus un service est à gauche, plus il est prioritaire." },
]
const L = 178, H = 62, EC = 12

function NoeudService({ data }: NodeProps<Node<{ s: Service; vue: Vue; choisi: boolean }>>) {
  const { s, vue, choisi } = data
  const inv = !!s.declare, genre = vue === 'ecarts' ? (inv && s.observe ? 'commun' : inv ? 'absent' : 'nouveau') : vue === 'declaree' ? 'absent' : 'commun'
  const p = vue === 'validee' ? s.final?.priorite ?? null : null
  return <div className={cn('flex h-[62px] w-[178px] items-center gap-2 overflow-hidden rounded-md border-2 bg-white px-2.5 text-left transition-colors', genre === 'absent' ? 'border-dashed border-pierre' : genre === 'nouveau' ? 'border-ecart bg-[#fff6e9]' : 'border-emsi',
    p && ['border-p1', 'border-p2', 'border-p3', 'border-p4'][p - 1], choisi && 'ring-4 ring-emsi/25')}>
    <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold leading-tight">{s.port}</span><span className="block truncate text-[13px] text-pierre">{vue === 'declaree' ? s.declare?.service : s.observe ? s.observe.produit || s.observe.nom || 'non identifié' : s.declare?.service}</span></span>
    {p && <Priorite p={p} />}{vue === 'ecarts' && genre !== 'commun' && <span className="text-[12px] font-semibold leading-tight text-pierre">{genre === 'absent' ? 'non observé' : 'non inventorié'}</span>}</div>
}
function NoeudMachine({ data }: NodeProps<Node<{ nom: string; ip: string; n: number; w: number; h: number; colonnes: boolean }>>) {
  return <div className="rounded-lg border border-trait bg-brume/70" style={{ width: data.w, height: data.h }}><Handle type="target" position={Position.Left} className="!bg-emsi" />
    <div className="flex items-center gap-2 px-4 py-3 text-lg font-bold"><Server className="size-5 text-emsi" />{data.nom}<span className="font-normal text-pierre">{data.ip}, {data.n} services</span></div>
    {data.colonnes && <div className="absolute left-4 top-12 flex" style={{ gap: 28 }}>{[1, 2, 3, 4].map(p => <span key={p} style={{ width: L }}><Priorite p={p} /></span>)}</div>}</div>
}
function NoeudReseau() { return <div className="flex w-[150px] flex-col items-center rounded-lg bg-foret px-3 py-4 text-center text-white"><Network className="size-6" /><strong className="mt-1">Réseau interne</strong><span className="text-sm text-white/80">10.77.0.0/24</span><Handle type="source" position={Position.Right} className="!bg-white" /></div> }
const TYPES = { service: NoeudService, machine: NoeudMachine, reseau: NoeudReseau }

function construire(d: Donnees, vue: Vue, choisi: string | null) {
  const nodes: Node[] = []; let y = 0
  for (const [ip, m] of Object.entries(d.machines)) {
    const s = d.services.filter(x => x.machine === ip && (vue === 'declaree' ? x.declare : vue === 'observee' ? x.observe : vue === 'ecarts' ? x.declare || x.observe : x.final))
    const col = vue === 'validee', nc = col ? 4 : 6, x0 = 230, haut = col ? 84 : 54, pas = col ? L + 28 : L + EC
    const rang = [0, 0, 0, 0]
    const pos = s.map((x, i) => { if (!col) return [i % nc, Math.floor(i / nc)]; const c = (x.final!.priorite ?? 4) - 1; return [c, rang[c]++] })
    const w = 32 + nc * pas - (pas - L), h = haut + Math.max(1, ...pos.map(p => p[1] + 1)) * (H + EC) + 8
    nodes.push({ id: ip, type: 'machine', position: { x: x0, y }, data: { nom: m.nom, ip, n: s.length, w, h, colonnes: col }, selectable: false, draggable: false, zIndex: 0 })
    s.forEach((x, i) => nodes.push({ id: x.service, type: 'service', position: { x: x0 + 16 + pos[i][0] * pas, y: y + haut + pos[i][1] * (H + EC) }, data: { s: x, vue, choisi: x.service === choisi }, draggable: false, zIndex: 1 }))
    y += h + 28
  }
  nodes.unshift({ id: 'reseau', type: 'reseau', position: { x: 0, y: Math.max(0, y / 2 - 70) }, data: {}, selectable: false, draggable: false })
  return { nodes, edges: Object.keys(d.machines).map(ip => ({ id: 'e' + ip, source: 'reseau', target: ip, style: { stroke: '#0b7a43', strokeWidth: 2, strokeDasharray: vue === 'declaree' ? '6 5' : undefined } })) }
}

function Plan() {
  const { etat } = useOrbis()
  const { donnees: d, erreur } = useApi<Donnees>('/carte')
  const [vue, setVue] = useState<Vue>(etat.comparaison_ouverte ? 'validee' : 'observee')
  const [choisi, setChoisi] = useState<string | null>(null)
  const [source, setSource] = useState<string | null>(null)
  const flow = useReactFlow()
  const g = useMemo(() => d ? construire(d, vue, choisi) : null, [d, vue, choisi])
  useEffect(() => { const t = setTimeout(() => flow.fitView({ padding: .06, duration: 450 }), 80); return () => clearTimeout(t) }, [vue, d, flow])
  if (erreur) return <div className="p-8"><Avis genre="erreur">{erreur}</Avis></div>
  if (!d || !g) return null
  const s = d.services.find(x => x.service === choisi)
  const vide = g.nodes.length <= 1 + Object.keys(d.machines).length
  return <div className="flex flex-1 flex-col">
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-trait px-6 py-3"><div className="flex overflow-hidden rounded-md border border-trait bg-white" role="group" aria-label="Vue de la carte">{VUES.map(v => { const f = !d.comparaison_permise && (v.id === 'ecarts' || v.id === 'validee'); return <button key={v.id} type="button" disabled={f} title={f ? 'Disponible après les deux analyses humaines' : undefined} aria-pressed={vue === v.id} onClick={() => setVue(v.id)} className={cn('relative flex items-center gap-1.5 px-4 py-2 font-semibold disabled:text-pierre/60', vue === v.id ? 'text-white' : 'hover:bg-brume')}>{vue === v.id && <motion.span layoutId="vue" className="absolute inset-0 bg-emsi" />}<span className="relative flex items-center gap-1.5">{f && <Lock className="size-3.5" />}{v.nom}</span></button> })}</div>
        <p className="text-pierre">{VUES.find(v => v.id === vue)!.texte}</p></div>
    <div className="relative min-h-[600px] flex-1 overflow-hidden"><div className="absolute inset-0"><ReactFlow nodes={g.nodes} edges={g.edges} nodeTypes={TYPES} fitView minZoom={.25} maxZoom={1.6} nodesConnectable={false} onNodeClick={(_, n) => n.type === 'service' && setChoisi(n.id)} onPaneClick={() => setChoisi(null)} proOptions={{ hideAttribution: false }}>
      <Background color="#cfddd5" gap={26} /><Controls showInteractive={false} />
    </ReactFlow></div>
    {vide && <div className="pointer-events-none absolute inset-x-0 bottom-10 mx-auto w-fit"><Avis>{vue === 'validee' ? 'Aucun service validé pour le moment.' : 'Aucun service. Importez les preuves dans Reconnaissance.'}</Avis></div>}
    <AnimatePresence>{s && <motion.aside key="p" initial={{ x: 400 }} animate={{ x: 0 }} exit={{ x: 400 }} transition={{ type: 'tween', duration: .25 }} className="absolute inset-y-0 right-0 z-10 w-[380px] overflow-auto border-l border-trait bg-white p-5">
      <div className="flex items-start justify-between"><div><h2 className="text-2xl font-bold">Port {s.port}</h2><p className="text-pierre">{d.machines[s.machine].nom}, {s.machine}</p></div><button type="button" aria-label="Fermer" onClick={() => setChoisi(null)} className="rounded p-1 hover:bg-brume"><X className="size-5" /></button></div>
      <h3 className="mt-5 font-bold">Déclaré</h3>{s.faits.length ? <ul className="mt-1 space-y-2">{s.faits.map(f => <li key={f.id}><span className="font-semibold text-emsi">{f.id}</span> {f.texte}</li>)}</ul> : <p className="mt-1 text-pierre">Aucun document ne cite ce port.</p>}
      <h3 className="mt-5 font-bold">Observé</h3>{s.observe ? <><p className="mt-1">{s.observe.nom || 'Service inconnu'}, {s.observe.produit || 'logiciel non identifié,'} {s.observe.version}</p><Bouton genre="nu" className="px-0" onClick={() => setSource(s.observe!.id)}>Voir la preuve {s.observe.id}</Bouton></> : <p className="mt-1 text-pierre">Non vu pendant le scan.</p>}
      {s.final && <><h3 className="mt-5 font-bold">Validé par {s.final.analyste}</h3><dl className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5"><dt>Priorité</dt><dd><Priorite p={s.final.priorite} /></dd><dt>Exposition</dt><dd className="font-semibold">{nom(s.final.exposition)}</dd><dt>Impact</dt><dd className="font-semibold">{nom(s.final.impact)}</dd><dt>Documentation</dt><dd><Etiquette v={s.final.documentation} /></dd><dt>Fonction</dt><dd>{nom(s.final.groupe)}</dd><dt>IA {s.final.affirmation}</dt><dd><Etiquette v={s.final.verdict} /></dd></dl>
        <p className="mt-3">{s.final.justification}</p>{s.final.raison && <p className="mt-2 rounded-md bg-brume p-3">{s.final.raison}</p>}</>}
    </motion.aside>}</AnimatePresence></div>
    <Source id={source} fermer={() => setSource(null)} />
  </div>
}
export default function Carte() { return <ReactFlowProvider><Plan /></ReactFlowProvider> }
