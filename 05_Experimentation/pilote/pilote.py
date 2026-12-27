"""ORBIS AI - Choix du modele (etape preparatoire, hors resultats du projet).

  python pilote.py

Pose la meme tache fictive aux deux modeles, 2 fois chacun, et applique une regle
de choix ecrite a l'avance. Reprend apres une interruption.
Bibliotheque standard uniquement. Contacte seulement http://127.0.0.1:11434.
Une erreur d'Ollama est enregistree comme une erreur.
"""
import csv, ctypes, hashlib, json, os, statistics, sys, time
import urllib.error, urllib.request
from datetime import datetime
from pathlib import Path

ICI = Path(__file__).resolve().parent
API = "http://127.0.0.1:11434"
MODELES = ["qwen3.5:4b-q4_K_M", "qwen2.5:7b"]
REPETITIONS = 2
OPTIONS = {"temperature": 0, "seed": 42, "num_ctx": 8192, "num_predict": 3000}
STATUTS = ["confirme", "contradiction", "non_declare", "non_observe"]
FIGES = ["donnees.json", "referentiel.json", "prompt_systeme.txt", "prompt_tache.txt", "pilote.py"]
SCHEMA = {
    "type": "object", "required": ["services"],
    "properties": {"services": {"type": "array", "items": {
        "type": "object", "required": ["machine", "port", "statut", "faits", "explication"],
        "properties": {
            "machine": {"type": "string"}, "port": {"type": "integer"},
            "statut": {"type": "string", "enum": STATUTS},
            "faits": {"type": "array", "items": {"type": "string"}},
            "explication": {"type": "string"}}}}},
}

def lire(nom): return json.loads((ICI / nom).read_text(encoding="utf-8"))
def ecrire(chemin, objet): chemin.write_text(json.dumps(objet, ensure_ascii=False, indent=2), encoding="utf-8")
def maintenant(): return datetime.now().astimezone().isoformat(timespec="seconds")
def empreintes(): return {n: hashlib.sha256((ICI / n).read_bytes()).hexdigest() for n in FIGES}
def arreter(message): sys.exit(f"ARRET : {message}")

def appeler(chemin, corps=None, delai=1800):
    donnees = None if corps is None else json.dumps(corps).encode("utf-8")
    requete = urllib.request.Request(API + chemin, donnees, {"Content-Type": "application/json"})
    # Aucun proxy : la requete reste sur ce poste
    ouvreur = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with ouvreur.open(requete, timeout=delai) as reponse:
            return json.load(reponse)
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code} : {e.read().decode('utf-8', 'replace')}") from e

def sur_secteur():
    """True, False, ou None si Windows ne le dit pas."""
    if os.name != "nt": return None
    class Etat(ctypes.Structure):
        _fields_ = [("secteur", ctypes.c_ubyte), ("drapeau", ctypes.c_ubyte), ("pourcent", ctypes.c_ubyte),
                    ("reserve", ctypes.c_ubyte), ("reste", ctypes.c_ulong), ("total", ctypes.c_ulong)]
    e = Etat()
    if not ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(e)): return None
    return {0: False, 1: True}.get(e.secteur)

def noter(brut, ref):
    """Compare une reponse au referentiel. Renvoie (json_valide, mesures)."""
    attendu = {(s["machine"], s["port"]): s for s in ref["services"]}
    communs = set(ref["faits_communs"])
    try:
        donnes = json.loads(brut)["services"]
        donnes = [(str(s["machine"]).strip(), s["port"], s["statut"], [str(f).strip() for f in s["faits"]]) for s in donnes]
        if any(type(p) is not int or st not in STATUTS for _, p, st, _ in donnes): raise ValueError
    except (ValueError, KeyError, TypeError):
        return False, None
    vus, vp, fp, inventes, justifies = set(), 0, 0, 0, 0
    for machine, port, statut, faits in donnes:
        cle = (machine, port)
        s = attendu.get(cle)
        if s is None: inventes += 1
        elif faits and set(faits) <= set(s["faits"]) | communs and set(faits) & set(s["faits"]): justifies += 1
        if s and cle not in vus and statut == s["statut"]: vp += 1
        else: fp += 1            # statut faux, service invente ou doublon
        vus.add(cle)
    fn = len(attendu) - vp
    p = vp / (vp + fp) if vp + fp else None
    r = vp / (vp + fn)
    f1 = 2 * p * r / (p + r) if p is not None and p + r else (0.0 if p is not None else None)
    return True, {"entrees": len(donnes), "VP": vp, "FP": fp, "FN": fn, "inventes": inventes, "justifies": justifies,
                  "precision": p, "rappel": r, "F1": f1,
                  "taux_non_justifie": (len(donnes) - justifies) / len(donnes) if donnes else None}

def lancer():
    if sur_secteur() is False: arreter("l'ordinateur est sur batterie. Branchez le chargeur.")
    try:
        version = appeler("/api/version", delai=10)["version"]
        installes = {m["name"]: m for m in appeler("/api/tags", delai=10)["models"]}
    except (OSError, RuntimeError) as e: arreter(f"Ollama ne repond pas ({e})")
    absents = [m for m in MODELES if m not in installes]
    if absents: arreter(f"modele non installe : {', '.join(absents)}")

    d, ref = lire("donnees.json"), lire("referentiel.json")
    lignes = lambda t: "\n".join(f"{f['id']} : {f['texte']}" for f in d[t])
    tache = (ICI / "prompt_tache.txt").read_text(encoding="utf-8").replace("{observations}", lignes("observations")).replace("{documents}", lignes("documents"))
    systeme = (ICI / "prompt_systeme.txt").read_text(encoding="utf-8").strip()
    dossier = ICI / "reponses"; dossier.mkdir(exist_ok=True)
    print(f"ORBIS AI - CHOIX DU MODELE | {maintenant()} | Ollama {version} | secteur : {sur_secteur()}\n")

    essais = []
    for n in range(1, REPETITIONS + 1):
        for m in (MODELES if n % 2 else MODELES[::-1]):      # ordre alterne
            fichier = dossier / f"{m.replace(':', '_')}_essai{n}.json"
            if fichier.exists():
                essais.append(json.loads(fichier.read_text(encoding="utf-8")))
                print(f"essai {n} | {m:<18} | deja fait"); continue
            for x in MODELES:                                  # memoire et cache vides
                appeler("/api/generate", {"model": x, "keep_alive": 0}, 60)
            time.sleep(3)
            demande = {"model": m, "stream": False, "keep_alive": "5m", "format": SCHEMA, "options": OPTIONS,
                       "messages": [{"role": "system", "content": systeme}, {"role": "user", "content": tache}]}
            if m.startswith("qwen3.5"): demande["think"] = False
            print(f"essai {n} | {m:<18} | en cours...", end="", flush=True)
            essai = {"modele": m, "essai": n, "date": maintenant(), "ollama": version, "empreinte": installes[m]["digest"], "demande": demande}
            debut = time.perf_counter()
            try:
                r = appeler("/api/chat", demande)
                brut = r["message"]["content"]
                valide, mesures = noter(brut, ref)
                complet = r.get("done_reason") == "stop"
                essai |= {"succes": True, "reponse_brute": brut, "reponse_complete": r, "json_valide": valide and complet,
                          "mesures": mesures if complet else None, "duree_s": round(time.perf_counter() - debut, 2),
                          "chargement_s": round(r.get("load_duration", 0) / 1e9, 2), "tokens_prompt": r.get("prompt_eval_count"),
                          "tokens_produits": r.get("eval_count"),
                          "tokens_par_s": round(r["eval_count"] / (r["eval_duration"] / 1e9), 2) if r.get("eval_duration") else None}
                f1 = f"{mesures['F1']:.2f}" if essai["json_valide"] and mesures["F1"] is not None else "non calculable"
                print(f"\ressai {n} | {m:<18} | JSON valide : {essai['json_valide']} | F1 {f1} | {essai['duree_s']:.0f} s | {essai['tokens_par_s']} tokens/s")
            except (OSError, RuntimeError, KeyError) as e:
                essai |= {"succes": False, "json_valide": False, "mesures": None, "erreur": str(e), "duree_s": round(time.perf_counter() - debut, 2)}
                print(f"\ressai {n} | {m:<18} | ECHEC : {e}")
            ecrire(fichier, essai); essais.append(essai)
    for x in MODELES: appeler("/api/generate", {"model": x, "keep_alive": 0}, 60)
    synthese(essais)

def synthese(essais):
    moyenne = lambda v: statistics.mean(v) if v else None
    fmt = lambda x, k=2: "non calculable" if x is None else f"{x:.{k}f}"
    bilan = {}
    print("\n=== SYNTHESE (donnees fictives, hors resultats du projet) ===")
    for m in MODELES:
        es = [e for e in essais if e["modele"] == m]; ok = [e["mesures"] for e in es if e["json_valide"]]
        b = {"essais": len(es), "json_valides": len(ok)}
        for c in ("precision", "rappel", "F1", "taux_non_justifie", "inventes"): b[c + "_moyen"] = moyenne([x[c] for x in ok if x[c] is not None])
        b["duree_mediane_s"] = statistics.median([e["duree_s"] for e in es if e["succes"]]) if any(e["succes"] for e in es) else None
        b["duree_min_s"], b["duree_max_s"] = (min(t), max(t)) if (t := [e["duree_s"] for e in es if e["succes"]]) else (None, None)
        b["reponses_distinctes"] = len({e["reponse_brute"] for e in es if e["succes"]})
        bilan[m] = b
        print(f"\n{m}\n  JSON valides          : {b['json_valides']}/{b['essais']}\n  Precision / rappel    : {fmt(b['precision_moyen'])} / {fmt(b['rappel_moyen'])}"
              f"\n  F1 moyen              : {fmt(b['F1_moyen'])}\n  Non justifies (taux)  : {fmt(b['taux_non_justifie_moyen'])}\n  Services inventes     : {fmt(b['inventes_moyen'], 1)} par essai"
              f"\n  Duree mediane         : {fmt(b['duree_mediane_s'], 0)} s (min {fmt(b['duree_min_s'], 0)}, max {fmt(b['duree_max_s'], 0)})\n  Reponses distinctes   : {b['reponses_distinctes']}")
    # Regle ecrite avant l'essai
    aptes = [m for m in MODELES if bilan[m]["json_valides"] == REPETITIONS]
    if not aptes: choix, raison = None, "aucun modele ne rend un JSON valide a chaque essai"
    elif len(aptes) == 1: choix, raison = aptes[0], "seul modele avec un JSON valide a chaque essai"
    else:
        a, b = sorted(aptes, key=lambda m: bilan[m]["F1_moyen"] or 0, reverse=True)
        ecart = (bilan[a]["F1_moyen"] or 0) - (bilan[b]["F1_moyen"] or 0)
        if ecart >= 0.05: choix, raison = a, f"meilleur F1 (ecart {ecart:.2f})"
        else: choix, raison = min(aptes, key=lambda m: bilan[m]["duree_mediane_s"]), f"F1 proches (ecart {ecart:.2f}), duree mediane la plus courte"
    print(f"\nMODELE RETENU : {choix or 'AUCUN CHOIX'}, {raison}")
    versions = sorted({e["ollama"] for e in essais})
    if len(versions) > 1: print(f"ATTENTION : Ollama a change de version pendant l'essai : {versions}")
    ecrire(ICI / "synthese_pilote.json", {"date": maintenant(), "ollama": versions, "sha256": empreintes(), "bilan": bilan, "choix": choix, "raison": raison})
    with open(ICI / "synthese_pilote.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";"); w.writerow(["modele", "essai", "json_valide", "VP", "FP", "FN", "F1", "inventes", "justifies", "entrees", "duree_s", "tokens_par_s"])
        for e in essais:
            x = e["mesures"] or {}
            w.writerow([e["modele"], e["essai"], e["json_valide"], *(x.get(c, "") for c in ("VP", "FP", "FN", "F1", "inventes", "justifies", "entrees")), e["duree_s"], e.get("tokens_par_s", "")])
    print("Fichiers : synthese_pilote.json, synthese_pilote.csv, reponses/")

if __name__ == "__main__":
    try: lancer()
    except (KeyboardInterrupt, EOFError): sys.exit("\nInterrompu. Relancez la meme commande.")
