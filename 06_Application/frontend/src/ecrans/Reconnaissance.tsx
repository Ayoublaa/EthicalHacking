import { FileCheck2, FileText, FileWarning, Import } from 'lucide-react'
import { useState } from 'react'
import { api, heure, useApi, useOrbis, type Observation } from '../api'
import { Avis, Bouton, cn, Fenetre, Texte, Titre } from '../ui'

type Preuve = { id: string; fichier: string; sha256: string; type: string; importe_a: string; etat: 'intact' | 'absent' | 'modifie'; details: { commande?: string; debut?: string; fin?: string; services?: number } }
type Doc = { id: string; fichier: string; texte: string }

export function Source({ id, fermer }: { id: string | null; fermer: () => void }) {
  const { donnees: d, erreur } = useApi<{ fichier: string; ligne: number; sha256: string; texte: string }>(id ? `/observations/${id}/source` : null)
  return <Fenetre ouvert={!!id} fermer={fermer} titre={`Preuve de ${id ?? ''}`}>
    {erreur && <Avis genre="erreur">{erreur}</Avis>}
    {d && <><p>Fichier <strong>{d.fichier}</strong>, ligne <strong>{d.ligne}</strong>. L'empreinte du fichier vient d'être recalculée et correspond à celle de l'import.</p>
      <p className="mt-1 break-all text-pierre">SHA-256 {d.sha256}</p><pre className="mt-4 overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-brume p-4 font-mono text-[13px]">{d.texte.replace(/(<(?:service|script|state))/g, '\n  $1')}</pre></>}
  </Fenetre>
}

export default function Reconnaissance() {
  const { etat, actualiser, signaler } = useOrbis()
  const { donnees: preuves } = useApi<Preuve[]>('/preuves')
  const { donnees: obs } = useApi<Observation[]>('/observations')
  const { donnees: ent } = useApi<{ documents: Doc[] }>('/entreprise')
  const [doc, setDoc] = useState<Doc | null>(null)
  const [source, setSource] = useState<string | null>(null)
  const [erreurs, setErreurs] = useState<string[]>([])
  const importer = () => api<{ erreurs: string[] }>('/import', 'POST').then(r => { setErreurs(r.erreurs); actualiser() }).catch(e => signaler(e.message))
  const titreDoc = (d: Doc) => d.texte.split('\n')[0].replace(/^# DOC-\d+ : /, '')

  return <div className="mx-auto w-full max-w-[1320px] space-y-12 px-6 py-8">
    <section className="grid gap-10 lg:grid-cols-[1.15fr_1fr]">
      <div><h1 className="max-w-[18ch] text-4xl font-extrabold leading-[1.08] tracking-tight">De l'information déclarée à la réalité vérifiée.</h1>
        <p className="mt-4 max-w-[62ch] text-lg text-pierre">Atlas Horizon Group, entreprise de logistique fictive, ne sait plus si sa documentation correspond à son réseau. ORBIS AI rapproche ce qu'elle déclare de ce qui a été observé.</p>
        <h2 className="mt-8 text-lg font-bold">Documents de l'entreprise</h2>
        <ul className="mt-2 divide-y divide-trait border-y border-trait">{ent?.documents.map(d => <li key={d.id}><button type="button" onClick={() => setDoc(d)} className="flex w-full items-center gap-3 py-2.5 text-left hover:text-emsi">
          <FileText className="size-4.5 text-emsi" /><span className="w-16 text-pierre">{d.id}</span><span className="font-semibold">{titreDoc(d)}</span></button></li>)}</ul></div>
      <div className="rounded-lg bg-brume p-6"><h2 className="text-lg font-bold">Périmètre autorisé</h2><p className="mt-1 text-pierre">Réseau isolé 10.77.0.0/24. Toute adresse absente de cette liste est refusée à l'import.</p>
        <table className="mt-4 w-full text-left"><tbody>{Object.entries(etat.machines).map(([ip, m]) => <tr key={ip} className="border-t border-trait"><td className="py-2.5 font-bold">{m.nom}</td><td>{ip}</td><td className="text-right text-emsi">Cible</td></tr>)}
          <tr className="border-t border-trait"><td className="py-2.5 font-bold">Kali Linux</td><td>10.77.0.10</td><td className="text-right text-pierre">Poste de travail</td></tr>
          <tr className="border-t border-trait"><td className="py-2.5 font-bold">Windows</td><td>hors réseau</td><td className="text-right text-p1">Exclu</td></tr></tbody></table>
        <p className="mt-4 text-pierre">ORBIS AI ne lance aucun scan. Il lit les fichiers produits par les étudiants.</p></div>
    </section>

    <section><Titre texte="Chaque fichier reçoit une empreinte à l'import. Elle est recalculée à chaque affichage." action={<Bouton onClick={importer}><Import />Importer les fichiers</Bouton>}>Preuves</Titre>
      {erreurs.length > 0 && <div className="mb-4"><Avis genre="erreur">{erreurs.map(e => <p key={e}>{e}</p>)}</Avis></div>}
      {!preuves?.length ? <Avis>Aucun fichier importé. Déposez les résultats de Kali dans <strong>04_Preuves\brutes</strong>, puis cliquez sur Importer les fichiers.</Avis>
        : <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b-2 border-emsi">{['N°', 'Fichier', 'Type', 'Collecte', 'Empreinte', 'État'].map(t => <th key={t} className="py-2 pr-4">{t}</th>)}</tr></thead>
          <tbody>{preuves.map(p => <tr key={p.id} className="border-b border-trait align-top"><td className="py-2 pr-4 text-pierre">{p.id}</td><td className="py-2 pr-4 font-semibold">{p.fichier}</td><td className="py-2 pr-4">{p.type}{p.details.services ? `, ${p.details.services} services` : ''}</td>
            <td className="max-w-[340px] py-2 pr-4 text-pierre">{p.details.commande ? <>{p.details.debut}<br /><span className="break-all text-sm">{p.details.commande}</span></> : `importé le ${heure(p.importe_a)}`}</td>
            <td className="py-2 pr-4 text-pierre" title={p.sha256}>{p.sha256.slice(0, 12)}</td>
            <td className={cn('py-2 font-semibold', p.etat === 'intact' ? 'text-emsi' : 'text-p1')}><span className="inline-flex items-center gap-1.5">{p.etat === 'intact' ? <FileCheck2 className="size-4" /> : <FileWarning className="size-4" />}{{ intact: 'Intact', absent: 'Absent', modifie: 'Modifié' }[p.etat]}</span></td></tr>)}</tbody></table></div>}
    </section>

    {!!obs?.length && <section><Titre texte="Un service est une adresse, un port et un protocole. Le lot indique qui l'analyse sans IA, puis qui valide l'IA.">{obs.length} services observés</Titre>
      <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b-2 border-emsi">{['N°', 'Machine', 'Port', 'Service', 'Logiciel identifié', 'Lot', ''].map((t, i) => <th key={i} className="py-2 pr-4">{t}</th>)}</tr></thead>
        <tbody>{obs.map(o => <tr key={o.id} className="border-b border-trait hover:bg-brume"><td className="py-1.5 pr-4 text-pierre">{o.id}</td><td className="pr-4">{etat.machines[o.machine].nom}</td><td className="pr-4 font-bold">{o.port}</td><td className="pr-4">{o.nom || 'inconnu'}</td>
          <td className="pr-4">{o.produit ? `${o.produit} ${o.version}` : <span className="text-pierre">logiciel non identifié{(o.version || o.scripts['titre-dans-empreinte']) && `, détail : ${o.version || o.scripts['titre-dans-empreinte']}`}</span>}</td><td className="pr-4">{o.lot}</td><td className="text-right"><Bouton genre="nu" className="py-1" onClick={() => setSource(o.id)}>Voir la preuve</Bouton></td></tr>)}</tbody></table></div></section>}
    <Source id={source} fermer={() => setSource(null)} />
    <Fenetre ouvert={!!doc} fermer={() => setDoc(null)} titre={doc?.id ?? ''}>{doc && <Texte source={doc.texte} />}</Fenetre>
  </div>
}
