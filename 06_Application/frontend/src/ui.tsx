/* Composants de base, ecrits selon le modele de shadcn/ui (Radix, CVA, Tailwind). */
import * as Dialog from '@radix-ui/react-dialog'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx, type ClassValue } from 'clsx'
import { AlertTriangle, Check, CircleHelp, Lock, Pause, Play, X } from 'lucide-react'
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import { duree, nom, type Session } from './api'

export const cn = (...c: ClassValue[]) => twMerge(clsx(c))

const bouton = cva('inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0', {
  variants: { genre: { plein: 'bg-emsi text-white hover:bg-foret', trait: 'border border-trait bg-white hover:border-emsi hover:text-emsi', danger: 'border border-p1/40 bg-white text-p1 hover:bg-p1 hover:text-white', nu: 'px-2 text-emsi hover:bg-brume' } },
  defaultVariants: { genre: 'plein' },
})
export function Bouton({ genre, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof bouton>) {
  return <button type="button" className={cn(bouton({ genre }), className)} {...p} />
}

export function Titre({ children, texte, action }: { children: ReactNode; texte?: ReactNode; action?: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
    <div><h2 className="text-xl font-bold tracking-tight">{children}</h2>{texte && <p className="mt-1 max-w-[72ch] text-pierre">{texte}</p>}</div>{action}
  </div>
}

export function Avis({ genre = 'info', children }: { genre?: 'info' | 'alerte' | 'erreur'; children: ReactNode }) {
  const Icone = genre === 'info' ? CircleHelp : AlertTriangle
  return <div role={genre === 'erreur' ? 'alert' : undefined} className={cn('flex gap-3 rounded-md px-4 py-3', genre === 'info' ? 'bg-brume' : genre === 'alerte' ? 'bg-[#fff6e9] text-[#7a3105]' : 'bg-[#fdeeec] text-p1')}>
    <Icone className="mt-0.5 size-4.5 shrink-0" /><div>{children}</div></div>
}

export function Priorite({ p, className }: { p: number | null; className?: string }) {
  if (!p) return <span className="text-pierre">sans</span>
  return <span className={cn('inline-grid h-6 w-8 place-items-center rounded text-sm font-bold text-white', ['bg-p1', 'bg-p2', 'bg-p3', 'bg-p4'][p - 1], className)}>P{p}</span>
}

export function Etiquette({ v }: { v: string }) {
  const Icone = { conforme: Check, contredit: X, non_documente: CircleHelp, accepte: Check, corrige: AlertTriangle, rejete: X }[v]
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap font-semibold', v === 'conforme' || v === 'accepte' ? 'text-emsi' : v === 'rejete' ? 'text-p1' : 'text-ecart')}>{Icone && <Icone className="size-4" />}{nom(v)}</span>
}

export function Choix({ valeur, options, onChange, disabled, label }: { valeur: string; options: string[]; onChange: (v: string) => void; disabled?: boolean; label: string }) {
  return <select aria-label={label} value={valeur} disabled={disabled} onChange={e => onChange(e.target.value)}
    className={cn('w-full rounded-md border bg-white px-2 py-1.5 disabled:bg-brume disabled:opacity-100', valeur ? 'border-trait' : 'border-dashed border-pierre text-pierre')}>
    <option value="" disabled>Choisir</option>{options.map(o => <option key={o} value={o}>{nom(o)}</option>)}</select>
}

export function Fenetre({ ouvert, fermer, titre, children }: { ouvert: boolean; fermer: () => void; titre: string; children: ReactNode }) {
  return <Dialog.Root open={ouvert} onOpenChange={o => !o && fermer()}><Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-40 bg-foret/45" />
    <Dialog.Content aria-describedby={undefined} className="fixed left-1/2 top-1/2 z-50 flex max-h-[86vh] w-[min(860px,94vw)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg bg-white">
      <div className="flex items-center justify-between border-b border-trait px-5 py-3"><Dialog.Title className="text-lg font-bold">{titre}</Dialog.Title>
        <Dialog.Close aria-label="Fermer" className="rounded p-1 hover:bg-brume"><X className="size-5" /></Dialog.Close></div>
      <div className="overflow-auto p-5">{children}</div>
    </Dialog.Content></Dialog.Portal></Dialog.Root>
}

export function Chrono({ secondes, session, demarrer, pause, disabled }: { secondes: number; session: Session; demarrer: () => void; pause: () => void; disabled?: boolean }) {
  const [, battre] = useState(0)
  useEffect(() => { if (!session) return; const t = setInterval(() => battre(x => x + 1), 1000); return () => clearInterval(t) }, [session])
  const total = secondes + (session ? (Date.now() - new Date(session.debut).getTime()) / 1000 : 0)
  return <div className="flex items-center gap-3"><span className={cn('min-w-24 text-right text-lg font-bold tabular-nums', session ? 'text-emsi' : 'text-pierre')}>{duree(Math.max(0, total))}</span>
    {session ? <Bouton genre="trait" onClick={pause}><Pause />Pause</Bouton> : <Bouton onClick={demarrer} disabled={disabled}><Play />{total > 0 ? 'Reprendre' : 'Démarrer'}</Bouton>}</div>
}

export function Scelle({ sha, date }: { sha: string; date: string }) {
  return <span className="inline-flex items-center gap-2 text-emsi" title={`SHA-256 ${sha}`}><Lock className="size-4" /><span className="font-semibold">Verrouillée le {date}</span></span>
}

/** Texte des documents : titres, tableaux et listes simples. */
export function Texte({ source }: { source: string }) {
  const blocs = source.split(/\n{2,}/)
  const gras = (t: string) => t.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((x, i) => x.startsWith('**') ? <strong key={i}>{x.slice(2, -2)}</strong> : x.startsWith('`') ? <span key={i} className="font-semibold">{x.slice(1, -1)}</span> : x)
  return <div className="space-y-4">{blocs.map((b, i) => {
    const l = b.trim().split('\n')
    if (l[0].startsWith('#')) return <h3 key={i} className={l[0].startsWith('# ') ? 'text-xl font-bold' : 'pt-2 text-lg font-bold'}>{l[0].replace(/^#+ /, '')}</h3>
    if (l[0].startsWith('>')) return <Avis key={i} genre="alerte">{gras(l.map(x => x.replace(/^> ?/, '')).join(' '))}</Avis>
    if (l[0].startsWith('|')) {
      const r = l.filter(x => !/^\|[-| ]+\|$/.test(x)).map(x => x.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()))
      const tete = r[0].some(Boolean) ? r[0] : null
      return <div key={i} className="overflow-x-auto"><table className="w-full text-left">{tete && <thead><tr>{tete.map((c, j) => <th key={j} className="border-b-2 border-emsi py-1.5 pr-4 font-bold">{c}</th>)}</tr></thead>}
        <tbody>{r.slice(1).map((x, k) => <tr key={k} className="border-b border-trait align-top">{x.map((c, j) => <td key={j} className="py-1.5 pr-4">{gras(c)}</td>)}</tr>)}</tbody></table></div>
    }
    if (/^(- |\d+\. )/.test(l[0])) return <ul key={i} className="list-disc space-y-1 pl-5">{l.map((x, j) => <li key={j}>{gras(x.replace(/^(- |\d+\. )/, ''))}</li>)}</ul>
    return <p key={i} className="max-w-[75ch]">{gras(l.join(' '))}</p>
  })}</div>
}
