import { Download } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { duree, nom, useApi, useOrbis, type Analyste } from '../api'
import { Avis, Bouton, Etiquette, Titre } from '../ui'

type Part = { n: number; sur: number; valeur: number | null }
type Note = { documentation_juste: Part; precision_ecarts: Part; rappel_ecarts: Part; erreurs: { service: string; donne: string | null; attendu: string }[] }
type Trois = { classique: Note; ia_brute: Note; assistee: Note }
type Comp = { lots: ({ lot: number; roles: Record<string, Analyste>; services: number; temps: { classique_s: number; ia_s: number; validation_s: number } } & Trois)[]; global: Trois
  affirmations: { total: number; avec_alerte: number; verdicts: Record<string, number>; a_revoir: { id: string; type: string; service: string | null; texte: string; verdict: string; raison: string; alertes: string[]; analyste: string }[] }
  champs_modifies: Record<string, Part>; accord: Record<string, Part>; scan: { disponible: boolean; non_confirmes: string[]; manques: string[]; confirmes: Part } }
const S = [{ id: 'classique', nom: 'Classique', c: '#0b7a43' }, { id: 'ia_brute', nom: 'IA brute', c: '#c2570c' }, { id: 'assistee', nom: 'IA validée', c: '#3b6fd4' }] as const
const M = [['documentation_juste', 'Verdict juste'], ['precision_ecarts', 'Écarts bien classés : précision'], ['rappel_ecarts', 'Écarts bien classés : rappel']] as const
const pc = (p: Part) => p.valeur === null ? 'non calculable' : `${(100 * p.valeur).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %`
const frac = (p: Part) => `${pc(p)} (${p.n} sur ${p.sur})`
const axe = { tick: { fill: '#55675d', fontSize: 14 }, tickLine: false, axisLine: false } as const
const Tete = ({ t }: { t: string[] }) => <thead><tr className="border-b-2 border-emsi">{t.map((x, i) => <th key={i} className="py-2 pr-4">{x}</th>)}</tr></thead>

export default function Comparaison() {
  const { etat } = useOrbis()
  const { donnees: d, erreur } = useApi<Comp>(etat.comparaison_ouverte ? '/comparaison' : null)
  if (!etat.comparaison_ouverte) return <div className="mx-auto w-full max-w-[820px] px-6 py-10"><Titre>Comparer les deux approches</Titre><Avis genre="alerte">Cet écran s'ouvre quand les deux analyses humaines et les deux validations sont verrouillées. Aucun résultat provisoire n'est affiché, pour ne pas influencer les décisions restantes.</Avis></div>
  if (erreur) return <div className="p-8"><Avis genre="erreur">{erreur}</Avis></div>
  if (!d) return null
  const qualite = M.map(([k, n]) => ({ n, ...Object.fromEntries(S.map(s => [s.id, d.global[s.id][k].valeur === null ? null : Math.round(100 * d.global[s.id][k].valeur!)])) }))
  const temps = d.lots.flatMap(l => [{ n: `Lot ${l.lot}, classique (${l.roles.classique})`, humain: l.temps.classique_s / 60, ia: 0 }, { n: `Lot ${l.lot}, assistée (${l.roles.assistee})`, humain: l.temps.validation_s / 60, ia: l.temps.ia_s / 60 }])
  const court = (s: string) => `${etat.machines[s.split(':')[0]].nom}, port ${s.split(':')[1].split('/')[0]}`
  return <div className="mx-auto w-full max-w-[1200px] space-y-14 px-6 py-8">
    <section><Titre texte={`${etat.observations} services, deux lots, un étudiant par approche et par lot. Ces résultats décrivent cette expérience, ils ne se généralisent pas.`} action={<a href="/api/export" className="inline-flex items-center gap-2 rounded-md border border-trait px-3.5 py-2 font-semibold hover:border-emsi hover:text-emsi"><Download className="size-4" />Exporter les données</a>}>Comparer les deux approches</Titre>
      <h3 className="mb-2 font-bold">Repérer les écarts entre documentation et observation (en %)</h3>
      <div className="h-[330px]"><ResponsiveContainer><BarChart data={qualite} margin={{ top: 22, right: 8, left: -18 }} barGap={3} barCategoryGap="26%"><CartesianGrid vertical={false} stroke="#e3ece7" /><XAxis dataKey="n" {...axe} /><YAxis domain={[0, 100]} {...axe} /><Tooltip cursor={{ fill: '#eff6f2' }} formatter={v => `${v} %`} /><Legend iconType="square" formatter={v => <span style={{ color: '#14261d' }}>{v}</span>} />
        {S.map(s => <Bar isAnimationActive={false} key={s.id} dataKey={s.id} name={s.nom} fill={s.c} radius={[4, 4, 0, 0]} maxBarSize={46}><LabelList dataKey={s.id} position="top" fill="#14261d" fontSize={13} /></Bar>)}</BarChart></ResponsiveContainer></div>
      <table className="mt-5 w-full text-left"><Tete t={['', ...S.map(s => s.nom)]} /><tbody>{M.map(([k, n]) => <tr key={k} className="border-b border-trait"><td className="py-2 font-semibold">{n}</td>{S.map(s => <td key={s.id}>{frac(d.global[s.id][k])}</td>)}</tr>)}</tbody></table></section>
    <section><Titre texte="Le temps de l'IA est celui des appels à Ollama. Le temps humain vient du chronomètre.">Temps passé (en minutes)</Titre>
      <div className="h-[270px]"><ResponsiveContainer><BarChart data={temps} layout="vertical" margin={{ left: 6, right: 40 }} barCategoryGap="30%"><CartesianGrid horizontal={false} stroke="#e3ece7" /><XAxis type="number" {...axe} /><YAxis type="category" dataKey="n" width={220} {...axe} /><Tooltip cursor={{ fill: '#eff6f2' }} formatter={v => duree(Number(v) * 60)} /><Legend iconType="square" formatter={v => <span style={{ color: '#14261d' }}>{v}</span>} />
        <Bar isAnimationActive={false} dataKey="humain" name="Étudiant" stackId="t" fill="#0b7a43" stroke="#fff" strokeWidth={2} maxBarSize={30} /><Bar isAnimationActive={false} dataKey="ia" name="IA locale" stackId="t" fill="#c2570c" stroke="#fff" strokeWidth={2} maxBarSize={30} /></BarChart></ResponsiveContainer></div>
      <table className="mt-4 w-full text-left"><Tete t={['Lot', 'Services', 'Classique', 'IA seule', 'Validation', 'Total assistée']} /><tbody>{d.lots.map(l => <tr key={l.lot} className="border-b border-trait"><td className="py-2">{l.lot}</td><td>{l.services}</td><td>{duree(l.temps.classique_s)}</td><td>{duree(l.temps.ia_s)}</td><td>{duree(l.temps.validation_s)}</td><td className="font-bold">{duree(l.temps.ia_s + l.temps.validation_s)}</td></tr>)}</tbody></table></section>
    <section className="grid gap-10 md:grid-cols-2"><div><Titre texte="Part des valeurs de l'IA modifiées par l'étudiant.">Corrections humaines</Titre><table className="w-full text-left"><tbody>{Object.entries(d.champs_modifies).map(([k, p]) => <tr key={k} className="border-b border-trait"><td className="py-2 font-semibold">{nom(k)}</td><td className="text-right">{frac(p)}</td></tr>)}</tbody></table>
      <p className="mt-3 text-pierre">{d.affirmations.verdicts.accepte} acceptées, {d.affirmations.verdicts.corrige} corrigées et {d.affirmations.verdicts.rejete} rejetées, sur {d.affirmations.total} affirmations. Le contrôle automatique en avait signalé {d.affirmations.avec_alerte}.</p></div>
      <div><Titre texte="Même valeur donnée par l'étudiant seul et après validation de l'IA. Un accord n'est pas une preuve d'exactitude.">Accord entre les approches</Titre><table className="w-full text-left"><tbody>{Object.entries(d.accord).map(([k, p]) => <tr key={k} className="border-b border-trait"><td className="py-2 font-semibold">{nom(k)}</td><td className="text-right">{frac(p)}</td></tr>)}</tbody></table></div></section>
    <section><Titre texte="Affirmations corrigées ou rejetées, avec la raison donnée.">Erreurs et imprécisions de l'IA</Titre>{d.affirmations.a_revoir.length ? <table className="w-full text-left"><Tete t={['N°', 'Sujet', "Texte de l'IA", 'Décision', 'Raison']} /><tbody>{d.affirmations.a_revoir.map(a => <tr key={a.id} className="border-b border-trait align-top"><td className="py-2 pr-4 text-pierre">{a.id}</td><td className="pr-4 pt-2">{a.service ? court(a.service) : nom(a.type)}</td><td className="max-w-[380px] pr-4 pt-2">{a.texte}</td><td className="pr-4 pt-2"><Etiquette v={a.verdict} /></td><td className="max-w-[320px] pt-2">{a.raison}</td></tr>)}</tbody></table> : <p>Aucune affirmation corrigée ni rejetée. À discuter : validation trop confiante ou tâche trop simple ?</p>}</section>
    <section><Titre texte="Relevé fait depuis l'intérieur des machines, indépendant de Nmap et de l'IA.">Fiabilité du scan</Titre>{d.scan.disponible ? <ul className="space-y-1.5"><li>Services confirmés : <strong>{frac(d.scan.confirmes)}</strong></li><li>Vus par Nmap, absents du relevé interne : {d.scan.non_confirmes.map(court).join(' ; ') || 'aucun'}</li><li>Ouverts dans la machine, manqués par Nmap : {d.scan.manques.map(court).join(' ; ') || 'aucun'}</li></ul> : <Avis genre="alerte">Le relevé interne n'est pas importé : la fiabilité du scan ne peut pas être évaluée.</Avis>}</section>
    {S.map(s => d.global[s.id].erreurs.length > 0 && <section key={s.id}><Titre>Verdicts erronés, {s.nom === 'Classique' ? 'analyse classique' : s.nom}</Titre><ul className="columns-1 gap-10 md:columns-2">{d.global[s.id].erreurs.map(e => <li key={e.service} className="mb-1.5">{court(e.service)} : {e.donne ? nom(e.donne) : 'sans réponse'} au lieu de <strong>{nom(e.attendu)}</strong></li>)}</ul></section>)}
    <Bouton genre="trait" onClick={() => window.print()}>Imprimer cette page</Bouton>
  </div>
}
