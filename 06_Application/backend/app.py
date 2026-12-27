"""ORBIS AI - API locale. Elle ne lance aucun scan."""
import hashlib, json
from typing import Literal
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
import analyse, config, importation, mesures
from base import base, js, lignes, maintenant, une

app = FastAPI(title="ORBIS AI", version="1.0")
Analyste = Literal["Ayoub", "Kaoutar"]
Approche = Literal["classique", "assistee"]

class Reponse(BaseModel):
    groupe: str = ""
    documentation: str = ""
    exposition: str = ""
    impact: str = ""
    faux_positif_possible: bool = False
    justification: str = Field("", max_length=1500)
    faits: list[str] = []
    source_fin_de_vie: str = Field("", max_length=300)

class Saisie(BaseModel):
    analyste: Analyste
    service: str
    reponse: Reponse

class Chrono(BaseModel):
    analyste: Analyste
    approche: Approche
    lot: Literal[1, 2]

class Decision(BaseModel):
    analyste: Analyste
    verdict: Literal["accepte", "corrige", "rejete"]
    raison: str = Field("", max_length=1500)
    contenu: Reponse | None = None

def refuser(m, code=409): raise HTTPException(code, m)

def verrouille(c, lot, approche): return une(c, "SELECT * FROM verrou WHERE lot=? AND approche=?", lot, approche)
def humains_termines(c): return all(verrouille(c, l, "classique") for l in config.LOTS)
def exiger_humains(c):
    if not humains_termines(c): refuser("Les deux analyses humaines doivent être verrouillées avant de consulter l'IA.")
def exiger_role(lot, approche, analyste):
    if config.LOTS[lot][approche] != analyste: refuser(f"Lot {lot}, approche {approche} : c'est le rôle de {config.LOTS[lot][approche]}.", 403)

def complete(r):
    return (r.get("groupe") in config.GROUPES and r.get("documentation") in config.DOCUMENTATION and r.get("exposition") in config.EXPOSITION
            and r.get("impact") in config.IMPACT and len((r.get("justification") or "").strip()) >= 5)

@app.get("/api/etat")
def etat():
    with base() as c:
        n = lambda t: c.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        lots = []
        for l, roles in config.LOTS.items():
            services = [o["service"] for o in lignes(c, "SELECT service FROM observation WHERE lot=?", l)]
            faits = sum(1 for s in services if (x := une(c, "SELECT reponse FROM classique WHERE service=?", s)) and complete(json.loads(x["reponse"])))
            aff = lignes(c, "SELECT id FROM affirmation WHERE lot=?", l)
            dec = sum(1 for a in aff if une(c, "SELECT 1 x FROM decision WHERE affirmation=?", a["id"]))
            lots.append({"lot": l, "roles": roles, "services": len(services),
                         "classique": {"faits": faits, "verrou": verrouille(c, l, "classique"), "secondes": mesures.temps(c, l, "classique"), "en_cours": une(c, "SELECT * FROM session WHERE lot=? AND approche='classique' AND fin IS NULL", l)},
                         "assistee": {"affirmations": len(aff) if humains_termines(c) else 0, "decidees": dec, "verrou": verrouille(c, l, "assistee"), "secondes": mesures.temps(c, l, "assistee"), "en_cours": une(c, "SELECT * FROM session WHERE lot=? AND approche='assistee' AND fin IS NULL", l)}})
        gen = lignes(c, "SELECT id FROM affirmation WHERE lot=0")
        gd = sum(1 for a in gen if une(c, "SELECT 1 x FROM decision WHERE affirmation=?", a["id"]))
        return {"preuves": n("preuve"), "observations": n("observation"), "declarations": n("declaration"), "internes": n("interne"), "lots": lots, "humains_termines": humains_termines(c),
                "ia_terminee": analyse_finie(c), "general": {"affirmations": len(gen), "decidees": gd}, "comparaison_ouverte": comparaison_ouverte(c), "machines": config.MACHINES,
                "choix": {"groupe": config.GROUPES, "documentation": config.DOCUMENTATION, "exposition": config.EXPOSITION, "impact": config.IMPACT}, "consignes": analyse.REGLES}

def analyse_finie(c):
    if not humains_termines(c): return False
    faits = {r["cle"] for r in lignes(c, "SELECT cle FROM execution WHERE succes=1")}
    attendus = {p["cle"] for p in analyse.paquets(c)}
    return bool(attendus) and attendus <= faits

def comparaison_ouverte(c):
    return analyse_finie(c) and all(verrouille(c, l, "assistee") for l in config.LOTS) and not une(c, "SELECT 1 x FROM affirmation WHERE lot=0 AND id NOT IN (SELECT affirmation FROM decision)")

@app.get("/api/entreprise")
def entreprise():
    docs = [{"id": f.stem.split("_")[0], "fichier": f.name, "texte": f.read_text(encoding="utf-8")} for f in sorted(config.DOCUMENTS.glob("DOC-*.md"))]
    with base() as c: return {"documents": docs, "faits": lignes(c, "SELECT * FROM declaration ORDER BY id")}

@app.post("/api/import")
def importer():
    with base() as c: return importation.importer(c)

@app.get("/api/preuves")
def preuves():
    with base() as c: return [p | {"details": json.loads(p["details"])} for p in importation.integrite(c)]

@app.get("/api/observations")
def observations():
    with base() as c: return [o | {"scripts": json.loads(o["scripts"])} for o in lignes(c, "SELECT * FROM observation ORDER BY id")]

@app.get("/api/observations/{oid}/source")
def source(oid: str):
    with base() as c:
        o = une(c, "SELECT o.*, p.fichier, p.sha256 FROM observation o JOIN preuve p ON p.id=o.preuve WHERE o.id=?", oid)
    if not o: refuser("Observation inconnue.", 404)
    f = config.PREUVES / o["fichier"]
    if not f.exists() or importation.sha256(f) != o["sha256"]: refuser("Le fichier source est absent ou a été modifié : la preuve ne peut pas être affichée.")
    t = f.read_text(encoding="utf-8", errors="replace").splitlines()
    return {"fichier": o["fichier"], "ligne": o["ligne"], "sha256": o["sha256"], "texte": t[o["ligne"] - 1][:4000] if o["ligne"] else ""}

@app.post("/api/chrono/demarrer")
def demarrer(x: Chrono):
    exiger_role(x.lot, x.approche, x.analyste)
    with base() as c:
        if x.approche == "assistee":
            exiger_humains(c)
            if not analyse_finie(c): refuser("L'analyse par l'IA n'est pas terminée.")
        elif not une(c, "SELECT 1 x FROM observation WHERE lot=?", x.lot): refuser("Importez d'abord le scan.")
        if verrouille(c, x.lot, x.approche): refuser("Cette analyse est déjà verrouillée.")
        if s := une(c, "SELECT * FROM session WHERE fin IS NULL"):
            refuser(f"Un chronomètre tourne déjà : {s['analyste']}, lot {s['lot']}. Mettez-le en pause.")
        c.execute("INSERT INTO session(lot,approche,analyste,debut) VALUES(?,?,?,?)", (x.lot, x.approche, x.analyste, maintenant()))
    return {"ok": True}

@app.post("/api/chrono/pause")
def pause():
    with base() as c: c.execute("UPDATE session SET fin=? WHERE fin IS NULL", (maintenant(),))
    return {"ok": True}

@app.get("/api/classique/{lot}")
def classique(lot: int, analyste: Analyste):
    if lot not in config.LOTS: refuser("Lot inconnu.", 404)
    with base() as c:
        # L'autre etudiant ne voit cette analyse qu'apres avoir fini sa propre validation
        if config.LOTS[lot]["classique"] != analyste and not verrouille(c, lot, "assistee"): refuser("Analyse masquée pour ne pas influencer votre validation.", 403)
        return {x["service"]: json.loads(x["reponse"]) for x in lignes(c, "SELECT k.* FROM classique k JOIN observation o ON o.service=k.service WHERE o.lot=?", lot)}

@app.put("/api/classique")
def saisir(x: Saisie):
    with base() as c:
        o = une(c, "SELECT * FROM observation WHERE service=?", x.service) or refuser("Service inconnu.", 404)
        exiger_role(o["lot"], "classique", x.analyste)
        if verrouille(c, o["lot"], "classique"): refuser("Analyse verrouillée : elle ne peut plus changer.")
        if not une(c, "SELECT 1 x FROM session WHERE lot=? AND approche='classique' AND fin IS NULL", o["lot"]): refuser("Démarrez le chronomètre avant de saisir.")
        c.execute("INSERT OR REPLACE INTO classique VALUES(?,?,?)", (x.service, js(x.reponse.model_dump()), maintenant()))
    return {"ok": True}

@app.post("/api/verrouiller")
def verrouiller(x: Chrono):
    exiger_role(x.lot, x.approche, x.analyste)
    with base() as c:
        if verrouille(c, x.lot, x.approche): refuser("Déjà verrouillé.")
        if x.approche == "classique":
            services = [o["service"] for o in lignes(c, "SELECT service FROM observation WHERE lot=?", x.lot)]
            r = {s: json.loads(v["reponse"]) for s in services if (v := une(c, "SELECT reponse FROM classique WHERE service=?", s))}
            manque = [s for s in services if not complete(r.get(s, {}))]
            if not services or manque: refuser(f"Analyse incomplete : {len(manque)} service(s) à terminer.")
            contenu = js(dict(sorted(r.items())))
        else:
            aff = lignes(c, "SELECT id FROM affirmation WHERE lot=?", x.lot)
            manque = [a["id"] for a in aff if not une(c, "SELECT 1 x FROM decision WHERE affirmation=?", a["id"])]
            if not aff or manque: refuser(f"Validation incomplete : {len(manque)} affirmation(s) sans décision.")
            contenu = js(lignes(c, "SELECT d.* FROM decision d JOIN affirmation a ON a.id=d.affirmation WHERE a.lot=? ORDER BY d.id", x.lot))
        c.execute("UPDATE session SET fin=? WHERE fin IS NULL AND lot=? AND approche=?", (maintenant(), x.lot, x.approche))
        h = hashlib.sha256(contenu.encode()).hexdigest()
        c.execute("INSERT INTO verrou VALUES(?,?,?,?,?)", (x.lot, x.approche, x.analyste, maintenant(), h))
    return {"sha256": h}

@app.get("/api/ia")
def ia():
    progression = dict(analyse.ETAT)   # lu en premier : "inactif" garantit alors que la base est a jour
    with base() as c:
        ex = lignes(c, "SELECT id, cle, date, modele, empreinte, ollama, duree_s, tokens, tokens_s, succes, erreur FROM execution ORDER BY id") if humains_termines(c) else []
        fini = analyse_finie(c)
    return {"moteur": analyse.disponibilite(), "progression": progression, "executions": ex, "terminee": fini}

@app.post("/api/ia/lancer")
def lancer():
    with base() as c: exiger_humains(c)
    m = analyse.disponibilite()
    if not m["disponible"]: refuser(m["erreur"], 503)
    analyse.lancer()
    return {"ok": True}

@app.get("/api/ia/executions/{eid}")
def execution(eid: int):
    with base() as c:
        exiger_humains(c)
        e = une(c, "SELECT * FROM execution WHERE id=?", eid) or refuser("Exécution inconnue.", 404)
    return e | {"demande": json.loads(e["demande"])}

@app.get("/api/affirmations")
def affirmations():
    with base() as c:
        exiger_humains(c)
        return [a | {"contenu": json.loads(a["contenu"]), "faits": json.loads(a["faits"]), "alertes": json.loads(a["alertes"]),
                     "decision": (d | {"contenu": json.loads(d["contenu"])}) if (d := une(c, "SELECT * FROM decision WHERE affirmation=? ORDER BY id DESC LIMIT 1", a["id"])) else None}
                for a in lignes(c, "SELECT * FROM affirmation ORDER BY id")]

@app.post("/api/affirmations/{aid}/decision")
def decider(aid: str, x: Decision):
    with base() as c:
        exiger_humains(c)
        a = une(c, "SELECT * FROM affirmation WHERE id=?", aid) or refuser("Affirmation inconnue.", 404)
        if a["lot"]:
            exiger_role(a["lot"], "assistee", x.analyste)
            if verrouille(c, a["lot"], "assistee"): refuser("Validation verrouillée.")
            if not une(c, "SELECT 1 x FROM session WHERE lot=? AND approche='assistee' AND fin IS NULL", a["lot"]): refuser("Démarrez le chronomètre avant de valider.")
        if x.verdict != "accepte" and len(x.raison.strip()) < 5: refuser("Expliquez la correction ou le rejet.", 422)
        contenu = json.loads(a["contenu"]) or {}
        if a["type"] in ("service", "oubli"):
            if a["type"] == "oubli" and x.verdict == "accepte": refuser("Le modèle n'a rien répondu : complétez ce service.", 422)
            if x.contenu: contenu = contenu | x.contenu.model_dump(exclude={"faits"} if not x.contenu.faits else set())
            if not complete(contenu): refuser("Renseignez toutes les valeurs de ce service.", 422)
            origine = json.loads(a["contenu"]) or {}
            if x.verdict == "accepte" and any(origine.get(k) != contenu.get(k) for k in ("groupe", "documentation", "exposition", "impact", "faux_positif_possible")): refuser("Une valeur a changé : choisissez Corriger.", 422)
        elif x.verdict == "corrige": contenu = contenu | {"texte_corrige": x.raison}
        c.execute("INSERT INTO decision(affirmation,verdict,contenu,raison,analyste,date) VALUES(?,?,?,?,?,?)", (aid, x.verdict, js(contenu), x.raison.strip(), x.analyste, maintenant()))
    return {"ok": True}

@app.get("/api/carte")
def carte():
    with base() as c:
        ouvert = humains_termines(c)
        obs, decl, fin = lignes(c, "SELECT * FROM observation ORDER BY id"), lignes(c, "SELECT * FROM declaration ORDER BY id"), mesures.finales(c) if ouvert else {}
    services = {}
    for d in decl:
        for p in json.loads(d["ports"]) if d["machine"] else []:
            s = services.setdefault(f"{d['machine']}:{p}/tcp", {"machine": d["machine"], "port": p, "declare": None, "faits": [], "observe": None})
            s["faits"].append({"id": d["id"], "texte": d["texte"]})
            if d["logiciel"]: s["declare"] = {"service": d["service"], "logiciel": d["logiciel"]}
    for o in obs:
        s = services.setdefault(o["service"], {"machine": o["machine"], "port": o["port"], "declare": None, "faits": [], "observe": None})
        s["observe"] = {"id": o["id"], "nom": o["nom"], "produit": o["produit"], "version": o["version"]}
    for k, s in services.items():
        s["final"] = (fin[k] | {"priorite": mesures.priorite(fin[k])}) if k in fin else None
    return {"machines": config.MACHINES, "services": [{"service": k, **s} for k, s in sorted(services.items(), key=lambda x: (x[1]["machine"], x[1]["port"]))], "comparaison_permise": ouvert}

@app.get("/api/comparaison")
def comparer():
    with base() as c:
        if not comparaison_ouverte(c): refuser("La comparaison s'ouvre quand les deux validations sont verrouillées et que toutes les affirmations ont une décision.")
        return mesures.comparaison(c)

@app.get("/api/export")
def exporter():
    """Copie complete pour l'archive de preuves et le rapport."""
    with base() as c:
        exiger_humains(c)
        tables = ("preuve", "observation", "declaration", "interne", "classique", "session", "verrou", "execution", "affirmation", "decision")
        d = {t: lignes(c, f"SELECT * FROM {t}") for t in tables} | {"exporte_a": maintenant(), "comparaison": mesures.comparaison(c) if comparaison_ouverte(c) else None}
    return JSONResponse(d, headers={"Content-Disposition": 'attachment; filename="orbis_export.json"'})

if config.FRONTEND.exists():
    app.mount("/assets", StaticFiles(directory=config.FRONTEND / "assets"), name="assets")
    @app.get("/{chemin:path}", include_in_schema=False)
    def page(chemin: str):
        if chemin.startswith("api/"): refuser("Adresse inconnue.", 404)
        return FileResponse(config.FRONTEND / "index.html")
