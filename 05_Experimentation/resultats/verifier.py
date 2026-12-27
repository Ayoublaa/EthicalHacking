"""Recalcule les mesures et controle les preuves depuis les fichiers d'origine. Lecture seule, sans le code de l'application."""
import hashlib, json, xml.etree.ElementTree as ET
from pathlib import Path
R = Path(__file__).resolve().parents[2]
D = json.loads((Path(__file__).parent / "orbis_export.json").read_text(encoding="utf-8"))
C = ["conforme", "contredit", "non_documente"]
sha = lambda b: hashlib.sha256(b).hexdigest()

# Reference : ports cites par les documents, et deux ports annonces fermes
fermes = set(json.loads((R / "05_Experimentation/referentiel_documentation.json").read_text(encoding="utf-8"))["ports_annonces_fermes"])
cites = {f"{d['machine']}:{p}/tcp" for d in D["declaration"] for p in json.loads(d["ports"])}
S = [o["service"] for o in D["observation"]]
vrai = {s: "contredit" if s in fermes else "conforme" if s in cites else "non_documente" for s in S}

derniere = {x["affirmation"]: json.loads(x["contenu"]) for x in D["decision"]}      # la derniere decision gagne
aff = [a for a in D["affirmation"] if a["type"] == "service"]
rep = {"Classique": {x["service"]: json.loads(x["reponse"])["documentation"] for x in D["classique"]},
       "IA brute": {a["service"]: json.loads(a["contenu"])["documentation"] for a in aff},
       "IA validee": {a["service"]: derniere[a["id"]]["documentation"] for a in aff}}
print("Reference :", {c: list(vrai.values()).count(c) for c in C})
for n, r in rep.items():
    M = {v: {p: sum(vrai[s] == v and r[s] == p for s in S) for p in C} for v in C}
    justes = sum(M[c][c] for c in C); exacts = M["contredit"]["contredit"] + M["non_documente"]["non_documente"]
    reels = [s for s in S if vrai[s] != "conforme"]; annonces = [s for s in S if r[s] != "conforme"]
    vp = len(set(reels) & set(annonces))
    print(f"\n{n}\n  {'reel / donne':16}" + "".join(f"{p:>15}" for p in C))
    for v in C: print(f"  {v:16}" + "".join(f"{M[v][p]:15}" for p in C))
    print(f"  verdicts exacts      {justes}/{len(S)} = conformes exacts {M['conforme']['conforme']} + ecarts exacts {exacts}")
    print(f"  classification exacte precision {exacts}/{len(annonces)}  rappel {exacts}/{len(reels)}")
    print(f"  detection binaire     precision {vp}/{len(annonces)}  rappel {vp}/{len(reels)}  exactitude {vp + M['conforme']['conforme']}/{len(S)}  mauvaise categorie {vp - exacts}")

print("\nPreuves")
B = R / "04_Preuves/brutes"
for p in D["preuve"]:
    f = B / p["fichier"]
    print(f"  {p['fichier']:24}", "absent ici" if not f.exists() else "identique" if sha(f.read_bytes()) == p["sha256"] else "DIFFERENT")
x = {f"{h.find('address').get('addr')}:{p.get('portid')}/tcp" for h in ET.parse(B / "02_services.xml").getroot().findall("host") for p in h.findall("ports/port") if p.find("state").get("state") == "open"}
i = {s["service"] for s in D["interne"] if s["proto"] == "tcp"}
print("  services XML = export :", x == set(S), "| = releve interne :", x == i, "|", len(S))
print("\nVerrous recalcules")
js = lambda v: json.dumps(v, ensure_ascii=False)
lot = {o["service"]: o["lot"] for o in D["observation"]}; la = {a["id"]: a["lot"] for a in D["affirmation"]}
for v in D["verrou"]:
    if v["approche"] == "classique": t = js(dict(sorted((x["service"], json.loads(x["reponse"])) for x in D["classique"] if lot[x["service"]] == v["lot"])))
    else: t = js([x for x in D["decision"] if la[x["affirmation"]] == v["lot"]])
    print(f"  lot {v['lot']} {v['approche']:10} {v['date'][11:19]}", "identique" if sha(t.encode()) == v["sha256"] else "DIFFERENT")
print("  verrous humains avant le premier appel IA :", max(v["date"] for v in D["verrou"] if v["approche"] == "classique") < min(e["date"] for e in D["execution"]))
