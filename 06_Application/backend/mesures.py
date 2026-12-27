"""Priorite et comparaison. Chaque mesure donne son numerateur et son denominateur."""
import json
from datetime import datetime
import config
from base import lignes, une

TABLE = {("forte", "fort"): 1, ("forte", "moyen"): 2, ("forte", "faible"): 3, ("moyenne", "fort"): 2, ("moyenne", "moyen"): 3,
         ("moyenne", "faible"): 3, ("faible", "fort"): 3, ("faible", "moyen"): 4, ("faible", "faible"): 4}

def priorite(r):
    """Regle ecrite avant la collecte : 01_Cadrage/Regle_de_priorite.md"""
    if not r or not r.get("exposition") or not r.get("impact"): return None
    p = TABLE[("moyenne" if r["exposition"] == "a_verifier" else r["exposition"], r["impact"])]
    ajuste = r.get("documentation") == "non_documente" or bool((r.get("source_fin_de_vie") or "").strip())
    return max(1, p - 1) if ajuste else p

def part(n, d): return {"n": n, "sur": d, "valeur": n / d if d else None}

def temps(c, lot, approche):
    s = 0.0
    for x in lignes(c, "SELECT debut, fin FROM session WHERE lot=? AND approche=? AND fin IS NOT NULL", lot, approche):
        s += (datetime.fromisoformat(x["fin"]) - datetime.fromisoformat(x["debut"])).total_seconds()
    return s

def finales(c):
    """Contenu final de chaque service apres decision humaine."""
    sortie = {}
    for a in lignes(c, "SELECT * FROM affirmation WHERE type IN ('service','oubli')"):
        d = une(c, "SELECT * FROM decision WHERE affirmation=? ORDER BY id DESC LIMIT 1", a["id"])
        if d: sortie[a["service"]] = json.loads(d["contenu"]) | {"affirmation": a["id"], "verdict": d["verdict"], "raison": d["raison"], "analyste": d["analyste"]}
    return sortie

def reference(c):
    corrige = json.loads((config.RACINE / "05_Experimentation" / "referentiel_documentation.json").read_text(encoding="utf-8"))
    decl = lignes(c, "SELECT * FROM declaration")
    sortie = {}
    for o in lignes(c, "SELECT * FROM observation"):
        lies = [d for d in decl if d["machine"] == o["machine"] and o["port"] in json.loads(d["ports"])]
        if o["service"] in corrige["ports_annonces_fermes"]: v = "contredit"
        elif not lies: v = "non_documente"
        else:
            attendu = next((d["logiciel"] for d in lies if d["logiciel"]), None)
            v = "conforme" if not attendu or not o["produit"] or attendu.lower() in o["produit"].lower() else "contredit"
        sortie[o["service"]] = v
    return sortie

def noter(reponses, ref, services):
    juste = sum(1 for s in services if (reponses.get(s) or {}).get("documentation") == ref[s])
    donnes = [s for s in services if (reponses.get(s) or {}).get("documentation") in ("contredit", "non_documente")]
    reels = [s for s in services if ref[s] != "conforme"]
    vrais = [s for s in donnes if reponses[s]["documentation"] == ref[s]]
    return {"documentation_juste": part(juste, len(services)), "precision_ecarts": part(len(vrais), len(donnes)), "rappel_ecarts": part(len(vrais), len(reels)),
            "erreurs": [{"service": s, "donne": (reponses.get(s) or {}).get("documentation"), "attendu": ref[s]} for s in services if (reponses.get(s) or {}).get("documentation") != ref[s]]}

def comparaison(c):
    ref, fin = reference(c), finales(c)
    human = {x["service"]: json.loads(x["reponse"]) for x in lignes(c, "SELECT * FROM classique")}
    brut = {a["service"]: json.loads(a["contenu"]) for a in lignes(c, "SELECT * FROM affirmation WHERE type='service'")}
    lots = []
    for lot, roles in config.LOTS.items():
        services = [o["service"] for o in lignes(c, "SELECT service FROM observation WHERE lot=? ORDER BY id", lot)]
        ia = une(c, "SELECT COALESCE(SUM(duree_s),0) s FROM execution WHERE lot=?", lot)["s"]
        lots.append({"lot": lot, "roles": roles, "services": len(services), "classique": noter(human, ref, services), "ia_brute": noter(brut, ref, services),
                     "assistee": noter(fin, ref, services), "temps": {"classique_s": temps(c, lot, "classique"), "ia_s": ia, "validation_s": temps(c, lot, "assistee")}})
    tous = list(ref)
    affirmations = lignes(c, "SELECT * FROM affirmation")
    verdicts, raisons = {"accepte": 0, "corrige": 0, "rejete": 0}, []
    for a in affirmations:
        d = une(c, "SELECT * FROM decision WHERE affirmation=? ORDER BY id DESC LIMIT 1", a["id"])
        if not d: continue
        verdicts[d["verdict"]] += 1
        if d["verdict"] != "accepte": raisons.append({"id": a["id"], "type": a["type"], "service": a["service"], "texte": a["texte"], "verdict": d["verdict"], "raison": d["raison"], "alertes": json.loads(a["alertes"]), "analyste": d["analyste"]})
    champs = {k: part(sum(1 for s in brut if s in fin and brut[s].get(k) != fin[s].get(k)), sum(1 for s in brut if s in fin)) for k in ("groupe", "documentation", "exposition", "impact")}
    accord = {k: part(sum(1 for s in tous if s in human and s in fin and human[s].get(k) == fin[s].get(k)), sum(1 for s in tous if s in human and s in fin)) for k in ("groupe", "documentation", "exposition", "impact")}
    accord["priorite"] = part(sum(1 for s in tous if s in human and s in fin and priorite(human[s]) == priorite(fin[s])), sum(1 for s in tous if s in human and s in fin))
    interne = {x["service"]: x for x in lignes(c, "SELECT * FROM interne WHERE proto='tcp'")}
    machines = {x["machine"] for x in interne.values()}
    return {"lots": lots, "global": {"classique": noter(human, ref, tous), "ia_brute": noter(brut, ref, tous), "assistee": noter(fin, ref, tous)},
            "affirmations": {"total": len(affirmations), "avec_alerte": sum(1 for a in affirmations if json.loads(a["alertes"])), "verdicts": verdicts, "a_revoir": raisons},
            "champs_modifies": champs, "accord": accord,
            "scan": {"disponible": bool(interne), "non_confirmes": sorted(s for s in ref if s.split(":")[0] in machines and s not in interne), "manques": sorted(s for s in interne if s not in ref),
                     "confirmes": part(sum(1 for s in ref if s in interne), sum(1 for s in ref if s.split(":")[0] in machines))}}
