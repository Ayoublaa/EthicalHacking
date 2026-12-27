"""Tests avec des donnees SYNTHETIQUES dans un dossier temporaire. Elles ne touchent jamais la base du projet."""
import importlib, json, shutil, sys, threading, time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import pytest
ICI = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ICI))
from fastapi.testclient import TestClient

def xml(hotes):
    h = "".join(f'<host><status state="up"/>\n<address addr="{ip}" addrtype="ipv4"/>\n<address addr="00:00:00:AA:BB:CC" addrtype="mac"/>\n<ports>' + "\n".join(
        f'<port protocol="tcp" portid="{p}"><state state="{e}"/><service name="{n}" product="{pr}" version="{v}"/><script id="ssh-hostkey" output="SECRET"/><script id="ftp-anon" output="Anonymous FTP login allowed"/></port>' for p, e, n, pr, v in ports) + "</ports></host>" for ip, ports in hotes.items())
    ind = "".join(f'<hosthint><status state="up"/>\n<address addr="{ip}" addrtype="ipv4"/>\n</hosthint>\n' for ip in hotes)
    return f'<?xml version="1.0"?>\n<nmaprun scanner="nmap" args="nmap SYNTHETIQUE" version="7" startstr="test">{ind}{h}<runstats><finished timestr="test" exit="success"/></runstats></nmaprun>'
HOTES = {"10.77.0.20": [(21, "open", "ftp", "vsftpd", "9"), (23, "open", "telnet", "telnetd", ""), (80, "open", "http", "Apache httpd", "9"), (81, "closed", "x", "", ""), (9999, "open", "x", "", "")],
         "10.77.0.30": [(22, "open", "ssh", "OpenSSH", "9"), (80, "open", "http", "Apache httpd", "9")]}
MODE = {"panne": False}

class Faux(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def rep(self, d, code=200):
        b = json.dumps(d).encode(); self.send_response(code); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self): self.rep({"version": "FAUX"} if "version" in self.path else {"models": [{"name": "qwen3.5:4b-q4_K_M", "digest": "d", "details": {}}]})
    def do_POST(self):
        d = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        t = d["messages"][1]["content"]
        assert "SECRET" not in t and "AA:BB" not in t
        if MODE["panne"]: return self.rep({"error": "panne"}, 500)
        if "SERVICES DEMANDÉS" in t:
            s = t.split("SERVICES DEMANDÉS\n")[1].split("\n\n")[0].split("\n")
            c = {"services": [{"service": x, "groupe": "Web", "documentation": "conforme", "exposition": "moyenne", "impact": "fort", "faux_positif_possible": False, "faits": ["O-999"], "justification": "texte de test, port 4444"} for x in s if not x.endswith(":80/tcp") or "0.20" in x]}
        else: c = {"synthese": [{"texte": "synthese de test", "faits": ["O-001"]}], "doublons": []}
        self.rep({"message": {"content": json.dumps(c)}, "done_reason": "stop", "eval_count": 10, "eval_duration": 10**9})

@pytest.fixture()
def api(tmp_path, monkeypatch):
    racine = tmp_path / "projet"; (racine / "04_Preuves/brutes").mkdir(parents=True)
    shutil.copytree(ICI.parents[1] / "02_Entreprise_Fictive", racine / "02_Entreprise_Fictive")
    shutil.copytree(ICI.parents[1] / "05_Experimentation", racine / "05_Experimentation", ignore=shutil.ignore_patterns("pilote"))
    monkeypatch.setenv("ORBIS_RACINE", str(racine)); monkeypatch.setenv("ORBIS_DB", str(tmp_path / "t.db"))
    for m in ("config", "base", "importation", "analyse", "mesures", "app"): sys.modules.pop(m, None)
    import config
    srv = HTTPServer(("127.0.0.1", 0), Faux); threading.Thread(target=srv.serve_forever, daemon=True).start()
    config.OLLAMA = f"http://127.0.0.1:{srv.server_port}"
    MODE["panne"] = False
    cl = TestClient(importlib.import_module("app").app); cl.brutes = racine / "04_Preuves/brutes"
    yield cl
    srv.shutdown()

OK = {"groupe": "Web", "documentation": "conforme", "exposition": "forte", "impact": "moyen", "justification": "raison de test"}
def scan(api):
    (api.brutes / "s.xml").write_text(xml(HOTES)); (api.brutes / "ref_metasploitable.txt").write_text(
        "tcp 0 0 0.0.0.0:21 0.0.0.0:* LISTEN 12/xinetd\ntcp6 0 0 :::23 :::* LISTEN 12/xinetd\ntcp 0 0 127.0.0.1:631 0.0.0.0:* LISTEN 1/cups\ntcp 0 0 0.0.0.0:80 0.0.0.0:* LISTEN 9/apache2\ntcp 0 0 *:5555 *:* LISTEN 9/x\n")
    r = api.post("/api/import").json(); assert not r["erreurs"], r; return api.get("/api/observations").json()
def humains(api):
    for lot, qui in ((1, "Ayoub"), (2, "Kaoutar")):
        k = {"lot": lot, "approche": "classique", "analyste": qui}
        assert api.post("/api/chrono/demarrer", json=k).status_code == 200
        for o in api.get("/api/observations").json():
            if o["lot"] == lot: assert api.put("/api/classique", json={"analyste": qui, "service": o["service"], "reponse": OK}).status_code == 200
        assert api.post("/api/verrouiller", json=k).status_code == 200
def ia(api):
    assert api.post("/api/ia/lancer").status_code == 200
    for _ in range(100):
        time.sleep(.05); e = api.get("/api/ia").json()
        if not e["progression"]["actif"]: return e

def test_import_exact_et_minimise(api):
    obs = scan(api)
    assert len(obs) == 6 and obs[0]["id"] == "O-001" and obs[0]["service"] == "10.77.0.20:21/tcp"
    assert [o["lot"] for o in obs] == [1, 2, 1, 2, 1, 2]
    assert "ssh-hostkey" not in obs[0]["scripts"]
    s = api.get("/api/observations/O-002/source").json(); assert 'portid="23"' in s["texte"]
    s = api.get("/api/observations/O-006/source").json(); lignes = (api.brutes / "s.xml").read_text().splitlines()
    assert 'portid="80"' in s["texte"] and any("10.77.0.30" in l for l in lignes[s["ligne"] - 6:s["ligne"]])  # bonne machine

def test_hors_perimetre_refuse(api):
    (api.brutes / "x.xml").write_text(xml({"192.168.1.5": [(22, "open", "ssh", "", "")]}))
    assert "hors périmètre" in api.post("/api/import").json()["erreurs"][0]
    assert api.get("/api/observations").json() == []

def test_preuve_modifiee_detectee(api):
    scan(api); (api.brutes / "s.xml").write_text("change")
    assert next(p for p in api.get("/api/preuves").json() if p["fichier"] == "s.xml")["etat"] == "modifie"
    assert api.get("/api/observations/O-001/source").status_code == 409
    assert api.post("/api/import").json()["erreurs"]

def test_ia_interdite_avant_les_humains(api):
    scan(api)
    assert api.post("/api/ia/lancer").status_code == 409
    assert api.get("/api/affirmations").status_code == 409
    assert api.get("/api/carte").json()["comparaison_permise"] is False
    assert api.put("/api/classique", json={"analyste": "Ayoub", "service": "10.77.0.20:21/tcp", "reponse": OK}).status_code == 409  # sans chronometre
    assert api.post("/api/chrono/demarrer", json={"lot": 1, "approche": "classique", "analyste": "Kaoutar"}).status_code == 403
    assert api.post("/api/verrouiller", json={"lot": 1, "approche": "classique", "analyste": "Ayoub"}).status_code == 409  # incomplet

def test_verrou_definitif_et_aveugle(api):
    scan(api); humains(api)
    assert api.put("/api/classique", json={"analyste": "Ayoub", "service": "10.77.0.20:21/tcp", "reponse": OK}).status_code == 409
    assert api.get("/api/classique/1?analyste=Kaoutar").status_code == 403

def test_panne_reelle(api):
    scan(api); humains(api); MODE["panne"] = True
    e = ia(api); assert "500" in e["progression"]["erreur"] and not e["terminee"]
    assert api.get("/api/affirmations").json() == [] and e["executions"][0]["succes"] == 0
    MODE["panne"] = False; assert ia(api)["terminee"]

def test_parcours_complet(api):
    scan(api); humains(api); assert ia(api)["terminee"]
    aff = api.get("/api/affirmations").json()
    assert {a["type"] for a in aff} == {"service", "oubli", "synthese"}
    a1 = next(a for a in aff if a["service"] == "10.77.0.20:21/tcp")
    assert any("O-999 n'existe pas" in x for x in a1["alertes"]) and any("4444" in x for x in a1["alertes"])
    assert api.get("/api/comparaison").status_code == 409
    for lot, qui in ((1, "Kaoutar"), (2, "Ayoub")):
        k = {"lot": lot, "approche": "assistee", "analyste": qui}; assert api.post("/api/chrono/demarrer", json=k).status_code == 200
        for a in aff:
            if a["lot"] != lot: continue
            u = f"/api/affirmations/{a['id']}/decision"
            if a["type"] == "oubli":
                assert api.post(u, json={"analyste": qui, "verdict": "accepte"}).status_code == 422
                r = api.post(u, json={"analyste": qui, "verdict": "corrige", "raison": "complete par humain", "contenu": OK | {"documentation": "contredit"}})
            elif a["service"].endswith(":23/tcp"):
                assert api.post(u, json={"analyste": qui, "verdict": "accepte", "contenu": OK}).status_code == 422
                r = api.post(u, json={"analyste": qui, "verdict": "corrige", "raison": "D-010 dit ferme", "contenu": OK | {"documentation": "contredit"}})
            else: r = api.post(u, json={"analyste": qui, "verdict": "accepte"})
            assert r.status_code == 200, r.text
        assert api.post("/api/verrouiller", json=k).status_code == 200
    for a in aff:
        if a["lot"] == 0: api.post(f"/api/affirmations/{a['id']}/decision", json={"analyste": "Ayoub", "verdict": "accepte"})
    m = api.get("/api/comparaison").json(); g = m["global"]
    # reference : 21 conforme, 23 contredit, 80 conforme, 9999 non documente, .30:22 conforme, .30:80 contredit
    assert g["classique"]["documentation_juste"] == {"n": 3, "sur": 6, "valeur": .5}
    assert g["classique"]["rappel_ecarts"] == {"n": 0, "sur": 3, "valeur": 0} and g["classique"]["precision_ecarts"]["valeur"] is None
    assert g["assistee"]["documentation_juste"]["n"] == 5 and g["assistee"]["rappel_ecarts"]["n"] == 2 and g["assistee"]["precision_ecarts"]["valeur"] == 1
    assert m["affirmations"]["verdicts"]["corrige"] == 2
    assert m["scan"]["non_confirmes"] == ["10.77.0.20:9999/tcp"] and m["scan"]["manques"] == ["10.77.0.20:5555/tcp"]
    assert api.get("/api/export").json()["comparaison"]

def test_ia_et_etudiant_voient_les_memes_documents(api):
    scan(api)
    import analyse
    from base import base
    faits = api.get("/api/entreprise").json()["faits"]
    with base() as c:
        for p in analyse.paquets(c):
            ip = p["cle"].split("|")[0]
            for f in faits:   # meme filtre que l'ecran Analyse
                assert (f"{f['id']} : " in p["tache"]) == (f["machine"] in (ip, None)), f["id"]

def test_priorite(api):
    from mesures import priorite as p
    assert p({"exposition": "forte", "impact": "fort"}) == 1 and p({"exposition": "faible", "impact": "faible"}) == 4
    assert p({"exposition": "a_verifier", "impact": "fort"}) == 2
    assert p({"exposition": "moyenne", "impact": "fort", "documentation": "non_documente", "source_fin_de_vie": "x"}) == 1
    assert p({}) is None
