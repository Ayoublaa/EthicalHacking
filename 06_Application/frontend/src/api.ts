import { createContext, useCallback, useContext, useEffect, useState } from 'react'

export type Analyste = 'Ayoub' | 'Kaoutar'
export type Reponse = { groupe: string; documentation: string; exposition: string; impact: string; faux_positif_possible: boolean; justification: string; faits: string[]; source_fin_de_vie: string }
export type Verrou = { date: string; sha256: string; analyste: Analyste } | null
export type Session = { debut: string; analyste: Analyste } | null
export type Approche = 'classique' | 'assistee'
export type Lot = {
  lot: 1 | 2; services: number; roles: Record<Approche, Analyste>
  classique: { faits: number; verrou: Verrou; secondes: number; en_cours: Session }
  assistee: { affirmations: number; decidees: number; verrou: Verrou; secondes: number; en_cours: Session }
}
export type Etat = {
  preuves: number; observations: number; declarations: number; internes: number; lots: Lot[]; humains_termines: boolean; ia_terminee: boolean
  general: { affirmations: number; decidees: number }; comparaison_ouverte: boolean; machines: Record<string, { nom: string; vm: string }>
  choix: Record<'groupe' | 'documentation' | 'exposition' | 'impact', string[]>; consignes: string
}
export type Observation = { id: string; service: string; machine: string; port: number; proto: string; nom: string; produit: string; version: string; scripts: Record<string, string>; preuve: string; ligne: number; lot: 1 | 2 }
export type Fait = { id: string; document: string; texte: string; machine: string | null; ports: string }
export type Affirmation = {
  id: string; lot: 0 | 1 | 2; type: 'service' | 'oubli' | 'hors_demande' | 'synthese' | 'doublon'; service: string | null; contenu: Reponse | null
  faits: string[]; texte: string; alertes: string[]; decision: { verdict: string; raison: string; contenu: Reponse; analyste: Analyste; date: string } | null
}

/** Appelle l'API. Une erreur du serveur est toujours transmise telle quelle a l'ecran.
 *  Les ecritures partent une par une, dans l'ordre : la pause du chronometre ne peut plus depasser le dernier enregistrement. */
let file: Promise<unknown> = Promise.resolve()
export function api<T>(chemin: string, methode = 'GET', corps?: unknown): Promise<T> {
  if (methode === 'GET') return envoyer<T>(chemin, methode, corps)
  const envoi = file.then(() => envoyer<T>(chemin, methode, corps))
  file = envoi.catch(() => undefined)
  return envoi
}
async function envoyer<T>(chemin: string, methode: string, corps?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch('/api' + chemin, { method: methode, headers: corps ? { 'Content-Type': 'application/json' } : undefined, body: corps ? JSON.stringify(corps) : undefined })
  } catch { throw new Error("Le serveur ORBIS AI ne répond pas. Relancez demarrer.ps1.") }
  if (!r.ok) {
    const d = await r.json().catch(() => null)
    throw new Error(typeof d?.detail === 'string' ? d.detail : `Erreur ${r.status}`)
  }
  return r.json()
}

type Ctx = { etat: Etat; analyste: Analyste; version: number; actualiser: () => void; signaler: (m: string) => void }
export const Contexte = createContext<Ctx>(null!)
export const useOrbis = () => useContext(Contexte)

export function useApi<T>(chemin: string | null) {
  const { version } = useOrbis()
  const [donnees, setDonnees] = useState<T | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const charger = useCallback(() => {
    if (!chemin) return
    api<T>(chemin).then(d => { setDonnees(d); setErreur(null) }).catch(e => { setErreur(e.message); setDonnees(null) })
  }, [chemin])
  useEffect(charger, [charger, version])
  return { donnees, erreur, charger }
}

export const NOMS: Record<string, string> = {
  'Administration a distance': 'Administration à distance', 'Base de donnees': 'Base de données',
  conforme: 'Conforme', contredit: 'Contredit', non_documente: 'Non documenté',
  forte: 'Forte', moyenne: 'Moyenne', faible: 'Faible', a_verifier: 'À vérifier', fort: 'Fort', moyen: 'Moyen',
  groupe: 'Fonction', documentation: 'Documentation', exposition: 'Exposition', impact: 'Impact', priorite: 'Priorité',
  accepte: 'Acceptée', corrige: 'Corrigée', rejete: 'Rejetée', service: 'Service', oubli: 'Oubli', hors_demande: 'Hors demande', synthese: 'Synthèse', doublon: 'Doublon',
}
export const nom = (k: string) => NOMS[k] ?? k
export const duree = (s: number) => { const t = Math.round(s); return t >= 3600 ? `${Math.floor(t / 3600)} h ${String(Math.floor(t % 3600 / 60)).padStart(2, '0')}` : `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, '0')}` }
export const heure = (d: string) => new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' })
