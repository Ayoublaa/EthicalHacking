import { BarChart3, FileSearch, Lock, Map, ScanSearch } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useCallback, useEffect, useState } from 'react'
import { api, Contexte, type Analyste, type Etat } from './api'
import Analyse from './ecrans/Analyse'
import Carte from './ecrans/Carte'
import Comparaison from './ecrans/Comparaison'
import Reconnaissance from './ecrans/Reconnaissance'
import { Avis, cn } from './ui'

const ECRANS = [
  { id: 'reconnaissance', nom: 'Reconnaissance', icone: ScanSearch, vue: Reconnaissance },
  { id: 'analyse', nom: 'Analyse', icone: FileSearch, vue: Analyse },
  { id: 'carte', nom: 'Carte', icone: Map, vue: Carte },
  { id: 'comparaison', nom: 'Comparaison', icone: BarChart3, vue: Comparaison },
]
const lireAnalyste = (): Analyste => { try { return localStorage.getItem('analyste') === 'Kaoutar' ? 'Kaoutar' : 'Ayoub' } catch { return 'Ayoub' } }

export default function App() {
  const [ecran, setEcran] = useState(() => ECRANS.find(e => '#' + e.id === location.hash)?.id ?? 'reconnaissance')
  const [analyste, setAnalyste] = useState<Analyste>(lireAnalyste)
  const [etat, setEtat] = useState<Etat | null>(null)
  const [version, setVersion] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const actualiser = useCallback(() => setVersion(v => v + 1), [])
  useEffect(() => { api<Etat>('/etat').then(setEtat).catch(e => setMessage(e.message)) }, [version])
  useEffect(() => { history.replaceState(null, '', '#' + ecran) }, [ecran])
  useEffect(() => { try { localStorage.setItem('analyste', analyste) } catch { /* preference facultative */ } }, [analyste])
  useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(null), 9000); return () => clearTimeout(t) }, [message])
  const Vue = ECRANS.find(e => e.id === ecran)!.vue

  return <MotionConfig reducedMotion="user">
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-8 gap-y-2 border-b border-trait bg-white px-6 py-2.5">
        <div className="flex items-center gap-2.5">
          <svg viewBox="0 0 32 32" className="size-8" aria-hidden><circle cx="16" cy="16" r="13" fill="none" stroke="#0b7a43" strokeWidth="2.6" strokeDasharray="41 6 20 6" /><circle cx="16" cy="16" r="5" fill="#0b7a43" /></svg>
          <span className="text-xl font-extrabold tracking-tight">ORBIS AI</span>
        </div>
        <nav className="flex gap-1" aria-label="Écrans">{ECRANS.map(e => {
          const ferme = e.id === 'comparaison' && etat && !etat.comparaison_ouverte
          return <button key={e.id} type="button" onClick={() => setEcran(e.id)} aria-current={ecran === e.id ? 'page' : undefined}
            className={cn('relative flex items-center gap-2 rounded-md px-3 py-2 font-semibold', ecran === e.id ? 'text-emsi' : 'text-pierre hover:text-encre')}>
            {ferme ? <Lock className="size-4" /> : <e.icone className="size-4" />}{e.nom}
            {ecran === e.id && <motion.span layoutId="onglet" className="absolute inset-x-2 -bottom-2.5 h-[3px] bg-emsi" />}</button>
        })}</nav>
        <div className="ml-auto flex items-center gap-2" role="group" aria-label="Étudiant au clavier"><span className="text-pierre">Au clavier</span>
          {(['Ayoub', 'Kaoutar'] as const).map(a => <button key={a} type="button" aria-pressed={analyste === a} onClick={() => setAnalyste(a)}
            className={cn('rounded-md border px-3 py-1.5 font-semibold', analyste === a ? 'border-emsi bg-emsi text-white' : 'border-trait hover:border-emsi')}>{a}</button>)}</div>
      </header>
      <main className="flex flex-1 flex-col">{etat
        ? <Contexte.Provider value={{ etat, analyste, version, actualiser, signaler: setMessage }}><Vue key={ecran} /></Contexte.Provider>
        : <p className="p-8 text-pierre">{message ?? 'Chargement'}</p>}</main>
      <AnimatePresence>{message && etat && <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="fixed bottom-5 left-1/2 z-50 w-[min(640px,92vw)] -translate-x-1/2 rounded-md shadow-lg"><Avis genre="erreur">{message}</Avis></motion.div>}</AnimatePresence>
    </div>
  </MotionConfig>
}
