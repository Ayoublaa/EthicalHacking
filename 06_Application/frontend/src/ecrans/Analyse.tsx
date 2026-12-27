import { AlertTriangle, Bot, Check, CircleCheck, Lock, PencilLine, Sparkles, UserRound, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { api, duree, heure, nom, useApi, useOrbis, type Affirmation, type Approche, type Fait, type Lot, type Observation, type Reponse } from '../api'
import { Avis, Bouton, Choix, Chrono, cn, Etiquette, Fenetre, Scelle, Titre } from '../ui'
import { Source } from './Reconnaissance'

const VIDE: Reponse = { groupe: '', documentation: '', exposition: '', impact: '', faux_positif_possible: false, justification: '', faits: [], source_fin_de_vie: '' }
const CHAMPS = ['groupe', 'documentation', 'exposition', 'impact'] as const
const complet = (r?: Reponse) => !!r && CHAMPS.every(c => r[c]) && r.justification.trim().length >= 5

function useChrono(lot: Lot, approche: Approche) {
  const { analyste, actualiser, signaler } = useOrbis()
  const corps = { lot: lot.lot, approche, analyste }
  const agir = (u: string) => api(u, 'POST', corps).then(actualiser).catch(e => signaler(e.message))
  return { demarrer: () => agir('/chrono/demarrer'), pause: () => agir('/chrono/pause'), verrouiller: () => agir('/verrouiller') }
}

function Consignes() {
  const { etat } = useOrbis()
  const [o, setO] = useState(false)
  return <><Bouton genre="trait" onClick={() => setO(true)}>Lire les consignes</Bouton>
    <Fenetre ouvert={o} fermer={() => setO(false)} titre="Consignes communes à l'étudiant et à l'IA"><p className="mb-3 text-pierre">Le modèle reçoit exactement ce texte.</p>
      <div className="space-y-2">{etat.consignes.split('\n').map((l, i) => <p key={i}>{l}</p>)}</div></Fenetre></>
}

function Documents({ machine }: { machine: string }) {
  const { donnees } = useApi<{ faits: Fait[] }>('/entreprise')
  return <ul className="space-y-2.5">{donnees?.faits.filter(f => f.machine === machine || !f.machine).map(f => <li key={f.id} className="flex gap-3"><span className="w-12 shrink-0 font-semibold text-emsi">{f.id}</span><span>{f.texte}</span></li>)}</ul>
}

/* ---------- 1. Analyse humaine ---------- */
function Humaine({ lot }: { lot: Lot }) {
  const { etat, analyste, actualiser, signaler } = useOrbis()
  const { donnees: obs } = useApi<Observation[]>('/observations')
  const { donnees: deja, erreur } = useApi<Record<string, Reponse>>(`/classique/${lot.lot}?analyste=${analyste}`)
  const [saisie, setSaisie] = useState<Record<string, Reponse>>({})
  const [actif, setActif] = useState<string | null>(null)
  const [source, setSource] = useState<string | null>(null)
  const [confirmer, setConfirmer] = useState(false)
  const c = useChrono(lot, 'classique')
  useEffect(() => { if (deja) setSaisie(s => ({ ...deja, ...s })) }, [deja])
  const services = useMemo(() => obs?.filter(o => o.lot === lot.lot) ?? [], [obs, lot.lot])
  const courant = services.find(s => s.service === actif) ?? services[0]
  const role = lot.roles.classique, verrou = lot.classique.verrou
  const ouvert = analyste === role && !verrou && !!lot.classique.en_cours
  if (analyste !== role && !verrou) return <Avis>Ce lot est analysé par <strong>{role}</strong>. {analyste} ne doit pas le regarder : il ou elle validera ensuite l'IA sur ces mêmes services.</Avis>
  if (erreur) return <Avis genre="alerte">{erreur}</Avis>
  if (!courant) return <Avis>Importez d'abord le scan dans l'écran Reconnaissance.</Avis>
  const r = saisie[courant.service] ?? VIDE
  const enregistrer = (n: Reponse) => {
    setSaisie(s => ({ ...s, [courant.service]: n }))
    api('/classique', 'PUT', { analyste, service: courant.service, reponse: n }).then(() => { if (complet(n) !== complet(r)) actualiser() }).catch(e => signaler(e.message))
  }
  const faits = services.filter(s => complet(saisie[s.service])).length
  const suivant = services.find(s => !complet(saisie[s.service]) && s.service !== courant.service)

  return <div>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-4"><p className="text-lg"><strong>{faits}</strong> sur {services.length} services terminés</p>
      {verrou ? <Scelle sha={verrou.sha256} date={heure(verrou.date)} /> : <div className="flex flex-wrap items-center gap-3"><Consignes /><Chrono secondes={lot.classique.secondes} session={lot.classique.en_cours} demarrer={c.demarrer} pause={c.pause} />
        <Bouton genre="trait" disabled={faits < services.length} onClick={() => setConfirmer(true)}><Lock />Verrouiller</Bouton></div>}</div>
    {!ouvert && !verrou && <div className="mb-5"><Avis genre="alerte">Démarrez le chronomètre pour saisir. Mettez-le en pause si vous vous interrompez.</Avis></div>}
    <div className="grid gap-6 lg:grid-cols-[250px_1fr_330px]">
      <ol className="max-h-[66vh] overflow-auto border-y border-trait">{services.map(s => <li key={s.id}><button type="button" onClick={() => setActif(s.service)} aria-current={s === courant || undefined}
        className={cn('flex w-full items-center gap-2 border-b border-trait px-2 py-2 text-left', s === courant ? 'bg-brume' : 'hover:bg-brume/60')}>
        {complet(saisie[s.service]) ? <CircleCheck className="size-4.5 text-emsi" /> : <span className="size-4.5 rounded-full border border-dashed border-pierre" />}<span className="w-12 font-bold">{s.port}</span><span className="truncate text-pierre">{s.nom || 'inconnu'}</span></button></li>)}</ol>
      <div><h3 className="text-2xl font-bold">Port {courant.port}, {courant.nom || 'service inconnu'}</h3>
        <p className="mt-1">{etat.machines[courant.machine].nom} ({courant.machine}). {courant.produit ? <strong>{courant.produit} {courant.version}</strong> : `Logiciel non identifié par Nmap.${courant.version ? ` Détail relevé : ${courant.version}.` : ''}`}</p>
        {Object.entries(courant.scripts).map(([k, v]) => <p key={k} className="mt-1 text-pierre"><span className="font-semibold">{k}</span> : {v}</p>)}
        <Bouton genre="nu" className="mt-1" onClick={() => setSource(courant.id)}>Voir la preuve {courant.id}</Bouton>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">{CHAMPS.map(k => <label key={k} className="block"><span className="mb-1 block font-semibold">{nom(k)}</span><Choix label={nom(k)} valeur={r[k]} options={etat.choix[k]} disabled={!ouvert} onChange={v => enregistrer({ ...r, [k]: v })} /></label>)}</div>
        <label className="mt-4 flex items-center gap-2"><input type="checkbox" className="size-4 accent-emsi" disabled={!ouvert} checked={r.faux_positif_possible} onChange={e => enregistrer({ ...r, faux_positif_possible: e.target.checked })} />Identification incertaine, faux positif possible</label>
        <label className="mt-4 block"><span className="mb-1 block font-semibold">Justification</span><textarea key={courant.service} rows={3} disabled={!ouvert} defaultValue={r.justification} placeholder="Pourquoi ces choix ? Citez les faits utiles, par exemple D-002."
          onBlur={e => e.target.value !== r.justification && enregistrer({ ...r, justification: e.target.value })} className="w-full rounded-md border border-trait px-3 py-2 disabled:bg-brume" /></label>
        {ouvert && suivant && <Bouton className="mt-4" onClick={() => setActif(suivant.service)}>Service suivant : port {suivant.port}</Bouton>}</div>
      <aside className="max-h-[66vh] overflow-auto rounded-lg bg-brume p-4"><h3 className="mb-3 font-bold">Documents sur cette machine</h3><Documents machine={courant.machine} /></aside>
    </div>
    <Source id={source} fermer={() => setSource(null)} />
    <Fenetre ouvert={confirmer} fermer={() => setConfirmer(false)} titre="Verrouiller cette analyse"><p>Elle recevra une empreinte et ne pourra plus être modifiée, même par vous. C'est ce qui prouve qu'elle a été faite avant l'IA.</p>
      <div className="mt-5 flex justify-end gap-3"><Bouton genre="trait" onClick={() => setConfirmer(false)}>Continuer à modifier</Bouton><Bouton onClick={() => { setConfirmer(false); c.verrouiller() }}><Lock />Verrouiller</Bouton></div></Fenetre>
  </div>
}

/* ---------- 2. IA locale ---------- */
type Exec = { id: number; cle: string; date: string; duree_s: number; tokens: number | null; tokens_s: number | null; succes: number; erreur: string | null }
type IA = { moteur: { disponible: boolean; erreur?: string; version?: string; modele: string; empreinte?: string; quantification?: string }; progression: { actif: boolean; fait: number; total: number; en_cours: string; erreur: string | null }; executions: Exec[]; terminee: boolean }
function Locale() {
  const { etat, actualiser, signaler } = useOrbis()
  const { donnees: ia, charger } = useApi<IA>('/ia')
  const [detail, setDetail] = useState<number | null>(null)
  const { donnees: d } = useApi<{ demande: { messages: { role: string; content: string }[]; options: object }; reponse: string | null; erreur: string | null }>(detail ? `/ia/executions/${detail}` : null)
  const actif = ia?.progression.actif
  useEffect(() => { if (!actif) return; const t = setInterval(charger, 2000); return () => { clearInterval(t); actualiser() } }, [actif, charger, actualiser])
  if (!ia) return null
  const p = ia.progression, m = ia.moteur
  return <div className="space-y-6">
    <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center"><div>
      <p className="flex items-center gap-2 text-lg font-bold">{m.disponible ? <><Check className="size-5 text-emsi" />Ollama {m.version} répond sur ce poste</> : <><X className="size-5 text-p1" />Moteur local indisponible</>}</p>
      <p className="mt-1 text-pierre">Modèle {m.modele}{m.quantification && `, ${m.quantification}, empreinte ${m.empreinte?.slice(0, 12)}`}. Température 0, graine 42.</p></div>
      {!ia.terminee && <Bouton disabled={!etat.humains_termines || !m.disponible || actif} onClick={() => api('/ia/lancer', 'POST').then(charger).catch(e => signaler(e.message))}><Sparkles />{ia.executions.length ? "Reprendre l'analyse" : "Lancer l'analyse par l'IA"}</Bouton>}</div>
    {m.erreur && <Avis genre="erreur">{m.erreur}</Avis>}
    {!etat.humains_termines && <Avis genre="alerte"><strong>Étape bloquée.</strong> Les deux analyses humaines doivent d'abord être verrouillées. Le serveur refuse de lancer l'IA avant.</Avis>}
    {actif && <div><div className="flex justify-between"><span>En cours : {p.en_cours}</span><strong>{p.fait} sur {p.total}</strong></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-brume" role="progressbar" aria-valuenow={p.fait} aria-valuemax={p.total}><motion.div className="h-full bg-emsi" animate={{ width: `${p.total ? 100 * p.fait / p.total : 0}%` }} /></div></div>}
    {p.erreur && !actif && <Avis genre="erreur">L'analyse s'est arrêtée : {p.erreur} Les résultats déjà obtenus sont conservés.</Avis>}
    {ia.executions.length > 0 && <table className="w-full text-left"><thead><tr className="border-b-2 border-emsi">{['Appel', 'Contenu', 'Heure', 'Durée', 'Vitesse', 'Résultat', ''].map((t, i) => <th key={i} className="py-2 pr-4">{t}</th>)}</tr></thead><tbody>{ia.executions.map(e => <tr key={e.id} className="border-b border-trait"><td className="py-1.5 pr-4 text-pierre">{e.id}</td><td className="pr-4">{e.cle.replaceAll('|', ', ').replace('lot', 'lot ')}</td><td className="pr-4">{heure(e.date)}</td><td className="pr-4">{duree(e.duree_s)}</td><td className="pr-4">{e.tokens_s ? `${e.tokens_s.toLocaleString('fr-FR')} tokens/s` : ''}</td><td className={cn('pr-4 font-semibold', e.succes ? 'text-emsi' : 'text-p1')}>{e.succes ? 'Réussi' : e.erreur}</td><td className="text-right"><Bouton genre="nu" className="py-1" onClick={() => setDetail(e.id)}>Prompt et réponse</Bouton></td></tr>)}</tbody></table>}
    <Fenetre ouvert={!!detail} fermer={() => setDetail(null)} titre={`Appel ${detail ?? ''} à Ollama`}>{d && <div className="space-y-4">{d.demande.messages.map((x, i) => <div key={i}><h4 className="font-bold">{x.role === 'system' ? 'Message système' : 'Message envoyé'}</h4><pre className="mt-1 whitespace-pre-wrap rounded-md bg-brume p-3 font-sans">{x.content}</pre></div>)}<div><h4 className="font-bold">Réponse brute</h4><pre className="mt-1 whitespace-pre-wrap break-words rounded-md bg-brume p-3 font-mono text-[13px]">{d.reponse ?? d.erreur}</pre></div></div>}</Fenetre>
  </div>
}

/* ---------- 3. Validation ---------- */
function Validation({ lot }: { lot: 0 | 1 | 2 }) {
  const { etat, analyste, actualiser, signaler } = useOrbis()
  const { donnees: toutes, erreur } = useApi<Affirmation[]>('/affirmations')
  const { donnees: obs } = useApi<Observation[]>('/observations')
  const { donnees: ent } = useApi<{ faits: Fait[] }>('/entreprise')
  const infos = etat.lots.find(l => l.lot === lot)
  const c = useChrono(infos ?? etat.lots[0], 'assistee')
  const [actif, setActif] = useState<string | null>(null)
  const [val, setVal] = useState<Reponse>(VIDE)
  const [raison, setRaison] = useState('')
  const [source, setSource] = useState<string | null>(null)
  const liste = toutes?.filter(a => a.lot === lot) ?? []
  const a = liste.find(x => x.id === actif) ?? liste.find(x => !x.decision) ?? liste[0]
  useEffect(() => { if (!a) return; setVal({ ...VIDE, ...(a.decision?.contenu ?? a.contenu ?? {}) }); setRaison(a.decision?.raison ?? '') }, [a?.id, a?.decision?.date])
  if (erreur) return <Avis genre="alerte">{erreur}</Avis>
  if (!etat.ia_terminee) return <Avis genre="alerte">L'analyse par l'IA n'est pas terminée.</Avis>
  if (infos && infos.roles.assistee !== analyste && !infos.assistee.verrou) return <Avis>Ce lot est validé par <strong>{infos.roles.assistee}</strong>, qui ne l'a pas analysé auparavant.</Avis>
  if (!a) return <Avis>Aucune affirmation dans ce groupe.</Avis>
  const verrou = infos?.assistee.verrou, ouvert = lot === 0 ? !etat.comparaison_ouverte : !verrou && !!infos?.assistee.en_cours
  const restent = liste.filter(x => !x.decision).length
  const estService = a.type === 'service' || a.type === 'oubli'
  const change = estService && !!a.contenu && [...CHAMPS, 'faux_positif_possible' as const].some(k => a.contenu![k] !== val[k])
  const o = obs?.find(x => x.service === a.service)
  const texteFait = (id: string) => ent?.faits.find(f => f.id === id)?.texte ?? (x => x && `${x.service}, ${x.nom}, ${x.produit} ${x.version}`)(obs?.find(x => x.id === id))
  const decider = (verdict: string) => api(`/affirmations/${a.id}/decision`, 'POST', { analyste, verdict, raison, contenu: estService ? { ...val, justification: val.justification || raison } : null })
    .then(() => { setActif(liste.find(x => !x.decision && x.id !== a.id)?.id ?? a.id); actualiser() }).catch(e => signaler(e.message))

  return <div>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-4"><p className="text-lg"><strong>{liste.length - restent}</strong> sur {liste.length} affirmations vérifiées</p>
      {verrou ? <Scelle sha={verrou.sha256} date={heure(verrou.date)} /> : infos && <div className="flex items-center gap-3"><Consignes /><Chrono secondes={infos.assistee.secondes} session={infos.assistee.en_cours} demarrer={c.demarrer} pause={c.pause} /><Bouton genre="trait" disabled={!!restent} onClick={c.verrouiller}><Lock />Verrouiller</Bouton></div>}</div>
    {!ouvert && !verrou && lot > 0 && <div className="mb-5"><Avis genre="alerte">Démarrez le chronomètre pour valider.</Avis></div>}
    <div className="grid gap-6 lg:grid-cols-[270px_1fr_330px]">
      <ol className="max-h-[70vh] overflow-auto border-y border-trait">{liste.map(x => <li key={x.id}><button type="button" onClick={() => setActif(x.id)} aria-current={x === a || undefined} className={cn('flex w-full items-center gap-2 border-b border-trait px-2 py-2 text-left', x === a ? 'bg-brume' : 'hover:bg-brume/60')}>
        <span className="w-13 text-pierre">{x.id}</span><span className="flex-1 truncate font-semibold">{x.service ? 'Port ' + x.service.split(':')[1].split('/')[0] : nom(x.type)}</span>{x.alertes.length > 0 && !x.decision && <AlertTriangle className="size-4 text-ecart" aria-label="Alerte" />}{x.decision && <Etiquette v={x.decision.verdict} />}</button></li>)}</ol>
      <div><p className="flex items-center gap-2 font-semibold text-emsi"><Bot className="size-5" />Affirmation {a.id}, produite par le modèle local</p>
        {a.service && <h3 className="mt-2 text-2xl font-bold">Port {o?.port}, {o?.nom || 'service inconnu'}</h3>}
        <blockquote className="mt-2 border-l-4 border-emsi pl-4 text-lg">{a.texte}</blockquote>
        {a.alertes.length > 0 && <div className="mt-4"><Avis genre="alerte"><p className="font-bold">Contrôle automatique</p>{a.alertes.map(x => <p key={x}>{x}</p>)}</Avis></div>}
        {estService && <><div className="mt-5 grid gap-4 sm:grid-cols-2">{CHAMPS.map(k => <label key={k} className="block"><span className="mb-1 flex justify-between"><span className="font-semibold">{nom(k)}</span>{a.contenu && a.contenu[k] !== val[k] && <span className="text-ecart">IA : {nom(a.contenu[k])}</span>}</span><Choix label={nom(k)} valeur={val[k]} options={etat.choix[k]} disabled={!ouvert} onChange={v => setVal({ ...val, [k]: v })} /></label>)}</div>
          <label className="mt-4 flex items-center gap-2"><input type="checkbox" className="size-4 accent-emsi" disabled={!ouvert} checked={val.faux_positif_possible} onChange={e => setVal({ ...val, faux_positif_possible: e.target.checked })} />Identification incertaine, faux positif possible</label>
          <label className="mt-4 block"><span className="mb-1 block font-semibold">Version non maintenue : adresse de la source, si vous l'avez vérifiée</span><input value={val.source_fin_de_vie} disabled={!ouvert} onChange={e => setVal({ ...val, source_fin_de_vie: e.target.value })} className="w-full rounded-md border border-trait px-3 py-2 disabled:bg-brume" /></label></>}
        <label className="mt-4 block"><span className="mb-1 block font-semibold">{change ? 'Pourquoi corriger ?' : 'Raison, obligatoire pour corriger ou rejeter'}</span><textarea rows={2} value={raison} disabled={!ouvert} onChange={e => setRaison(e.target.value)} className="w-full rounded-md border border-trait px-3 py-2 disabled:bg-brume" /></label>
        <div className="mt-4 flex flex-wrap gap-3"><Bouton disabled={!ouvert || change || a.type === 'oubli'} onClick={() => decider('accepte')}><Check />Accepter</Bouton><Bouton genre="trait" disabled={!ouvert} onClick={() => decider('corrige')}><PencilLine />Corriger</Bouton><Bouton genre="danger" disabled={!ouvert} onClick={() => decider('rejete')}><X />Rejeter</Bouton></div>
        {a.decision && <p className="mt-3 text-pierre">Dernière décision : {nom(a.decision.verdict).toLowerCase()} par {a.decision.analyste}, le {heure(a.decision.date)}.</p>}</div>
      <aside className="max-h-[70vh] overflow-auto rounded-lg bg-brume p-4"><h3 className="mb-3 font-bold">Faits cités par l'IA</h3>
        {a.faits.length ? <ul className="space-y-2.5">{a.faits.map((f, i) => <li key={i}><span className="font-semibold text-emsi">{f}</span> {texteFait(f) ?? <strong className="text-p1">n'existe pas</strong>}</li>)}</ul> : <p className="text-pierre">Aucun fait cité.</p>}
        {o && <Bouton genre="nu" className="mt-2 px-0" onClick={() => setSource(o.id)}>Voir la preuve {o.id}</Bouton>}
        <h3 className="mb-3 mt-6 border-t border-trait pt-4 font-bold">{o ? 'Tous les documents sur cette machine' : 'Tous les documents'}</h3>{o ? <Documents machine={o.machine} /> : <ul className="space-y-2">{ent?.faits.map(f => <li key={f.id}><span className="font-semibold text-emsi">{f.id}</span> {f.texte}</li>)}</ul>}</aside>
    </div><Source id={source} fermer={() => setSource(null)} />
  </div>
}

export default function Analyse() {
  const { etat, analyste } = useOrbis()
  const [onglet, setOnglet] = useState<string>(() => etat.ia_terminee ? 'validation' : etat.humains_termines ? 'ia' : 'humaine')
  const [lotH, setLotH] = useState<1 | 2>(analyste === 'Ayoub' ? 1 : 2)
  const [lotV, setLotV] = useState<0 | 1 | 2>(analyste === 'Ayoub' ? 2 : 1)
  useEffect(() => { setLotH(analyste === 'Ayoub' ? 1 : 2); setLotV(analyste === 'Ayoub' ? 2 : 1) }, [analyste])
  const nv = etat.lots.filter(l => l.assistee.verrou).length
  const etapes = [
    { id: 'humaine', n: 1, titre: 'Analyse humaine', icone: UserRound, fini: etat.humains_termines, ferme: false, sous: `Lots verrouillés : ${etat.lots.filter(l => l.classique.verrou).length} sur 2` },
    { id: 'ia', n: 2, titre: 'IA locale', icone: Bot, fini: etat.ia_terminee, ferme: !etat.humains_termines, sous: etat.ia_terminee ? 'Terminée' : etat.humains_termines ? 'Prête à lancer' : "Bloquée jusqu'à la fin de l'étape 1" },
    { id: 'validation', n: 3, titre: 'Validation humaine', icone: PencilLine, fini: etat.comparaison_ouverte, ferme: !etat.ia_terminee, sous: etat.ia_terminee ? `Lots verrouillés : ${nv} sur 2` : "Bloquée jusqu'à la fin de l'étape 2" },
  ]
  const Lots = ({ v, set, approche }: { v: number; set: (l: any) => void; approche: Approche }) => <div className="mb-6 flex flex-wrap gap-2">{etat.lots.map(l => <Bouton key={l.lot} genre={v === l.lot ? 'plein' : 'trait'} onClick={() => set(l.lot)}>Lot {l.lot}, {l.roles[approche]}</Bouton>)}
    {approche === 'assistee' && etat.general.affirmations > 0 && <Bouton genre={v === 0 ? 'plein' : 'trait'} onClick={() => set(0)}>Synthèse et doublons, {etat.general.decidees} sur {etat.general.affirmations}</Bouton>}</div>
  return <div className="mx-auto w-full max-w-[1400px] px-6 py-8">
    <Titre texte="L'ordre est imposé par le serveur : les étudiants concluent d'abord, sans voir l'IA.">Analyser les services</Titre>
    <ol className="mb-8 grid gap-px overflow-hidden rounded-lg border border-trait bg-trait md:grid-cols-3">{etapes.map(e => <li key={e.id}><button type="button" onClick={() => setOnglet(e.id)} aria-current={onglet === e.id ? 'step' : undefined} className={cn('flex h-full w-full items-center gap-3 px-4 py-3 text-left', onglet === e.id ? 'bg-foret text-white' : 'bg-white hover:bg-brume')}>
      {e.fini ? <CircleCheck className="size-6 shrink-0" /> : e.ferme ? <Lock className="size-6 shrink-0" /> : <e.icone className="size-6 shrink-0" />}<span><span className="block font-bold">{e.n}. {e.titre}</span><span className={onglet === e.id ? 'text-white/80' : 'text-pierre'}>{e.sous}</span></span></button></li>)}</ol>
    {onglet === 'humaine' && <><Lots v={lotH} set={setLotH} approche="classique" /><Humaine key={`${lotH}${analyste}`} lot={etat.lots[lotH - 1]} /></>}
    {onglet === 'ia' && <Locale />}
    {onglet === 'validation' && <><Lots v={lotV} set={setLotV} approche="assistee" /><Validation key={`${lotV}${analyste}`} lot={lotV} /></>}
  </div>
}
