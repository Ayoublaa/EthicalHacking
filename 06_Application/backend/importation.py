"""Transforme les fichiers bruts en faits. Aucune interpretation : tout est deterministe."""
import hashlib, re
from pathlib import Path
from defusedxml import ElementTree
import config
from base import js, lignes, maintenant, une

# Minimisation : seuls ces resultats de scripts Nmap sont conserves pour l'analyse.
# Exclus : adresses MAC, cles d'hote SSH, certificats, noms NetBIOS, empreintes.
SCRIPTS_UTILES = {"ftp-anon", "http-title", "smb-security-mode", "smb2-security-mode", "vnc-info", "ftp-syst", "http-server-header",
                  "mysql-info", "ajp-methods", "smtp-commands", "sslv2"}

def sha256(chemin: Path): return hashlib.sha256(chemin.read_bytes()).hexdigest()

def lire_nmap(chemin: Path):
    texte = chemin.read_text(encoding="utf-8", errors="replace")
    racine = ElementTree.fromstring(texte.encode("utf-8"))
    if racine.tag != "nmaprun": raise ValueError("ce n'est pas un fichier XML de Nmap")
    fin = racine.find("runstats/finished")
    infos = {"commande": racine.get("args"), "version": racine.get("version"), "debut": racine.get("startstr"),
             "fin": fin.get("timestr") if fin is not None else None, "statut": fin.get("exit") if fin is not None else "incomplet"}
    trouves, hors = [], []
    par_ligne = texte.splitlines()
    for h in racine.findall("host"):
        ip = next((a.get("addr") for a in h.findall("address") if a.get("addrtype") == "ipv4"), None)
        ports = [p for p in h.findall("ports/port") if p.find("state").get("state") == "open"]
        if not ports: continue
        if ip not in config.MACHINES:
            hors.append(ip); continue
        depart = max((i for i, l in enumerate(par_ligne) if f'addr="{ip}" addrtype="ipv4"' in l), default=0)
        for p in ports:
            s = p.find("service")
            g = lambda k: (s.get(k) or "") if s is not None else ""
            port, proto = int(p.get("portid")), p.get("protocol")
            ligne = next((i + 1 for i in range(depart, len(par_ligne)) if f'protocol="{proto}" portid="{port}"' in par_ligne[i]), None)
            scripts = {x.get("id"): " ".join((x.get("output") or "").split())[:220] for x in p.findall("script") if x.get("id") in SCRIPTS_UTILES}
            # Service non reconnu : le titre de la page reste visible dans l'empreinte brute
            if not g("product") and (t := re.search(r"<title>(.*?)</title>", g("servicefp"))):
                scripts["titre-dans-empreinte"] = t[1].replace(r"\x20", " ")[:120]
            trouves.append({"service": f"{ip}:{port}/{proto}", "machine": ip, "port": port, "proto": proto, "nom": g("name"),
                            "produit": g("product"), "version": " ".join(x for x in (g("version"), g("extrainfo")) if x), "scripts": scripts, "ligne": ligne})
    return infos, trouves, hors

def lire_interne(chemin: Path, machine: str):
    """Sortie de netstat -tulpn ou ss -tulpn relevee DANS la machine. Les ecoutes locales sont ignorees."""
    sortie = {}
    for l in chemin.read_text(encoding="utf-8", errors="replace").splitlines():
        m = re.match(r"\s*(tcp|udp)6?\s+(.*)", l)
        if not m or (m[1] == "tcp" and "LISTEN" not in l): continue
        adresse = next((x for x in m[2].split() if re.search(r":\d+$", x)), None)
        if not adresse: continue
        hote, port = adresse.rsplit(":", 1)
        hote = hote.strip("[]").split("%")[0]
        if hote.startswith("127.") or hote == "::1": continue
        p = re.search(r'users:\(\("([^"]+)"', l) or re.search(r"\s\d+/(\S+)", l)
        sortie[f"{machine}:{port}/{m[1]}"] = {"machine": machine, "port": int(port), "proto": m[1], "processus": p[1] if p else "non indique"}
    return sortie

def lire_documents():
    faits = []
    for f in sorted(config.DOCUMENTS.glob("DOC-*.md")):
        for l in f.read_text(encoding="utf-8").splitlines():
            if not re.match(r"\| D-\d{3} \|", l): continue
            c = [x.strip() for x in l.strip().strip("|").split("|")]
            if f.name.startswith("DOC-02"):
                texte = f"{c[1]} ({c[2]}), port {c[3]} : {c[4]}, logiciel {c[5]}. Usage : {c[6]}."
                faits.append({"id": c[0], "document": f.stem, "texte": texte, "machine": c[2], "ports": [int(c[3])], "service": c[4], "logiciel": c[5]})
            else:
                texte = f"[{c[1]}] {c[2]}" if len(c) == 3 else c[1]
                machine = next((ip for ip, m in config.MACHINES.items() if ip in texte or m["nom"] in texte), None)
                faits.append({"id": c[0], "document": f.stem, "texte": texte, "machine": machine,
                              "ports": [int(x) for x in re.findall(r"port (\d+)", texte)], "service": "", "logiciel": ""})
    return faits

def importer(c):
    rapport = {"importes": [], "ignores": [], "erreurs": []}
    for d in lire_documents():
        c.execute("INSERT OR REPLACE INTO declaration VALUES(?,?,?,?,?,?,?)", (d["id"], d["document"], d["texte"], d["machine"], js(d["ports"]), d["service"], d["logiciel"]))
    fichiers = sorted(p for p in config.PREUVES.rglob("*") if p.is_file()) if config.PREUVES.exists() else []
    commence = une(c, "SELECT 1 x FROM session LIMIT 1")
    for f in fichiers:
        nom, h = f.relative_to(config.PREUVES).as_posix(), sha256(f)
        deja = une(c, "SELECT * FROM preuve WHERE fichier=?", nom)
        if deja:
            if deja["sha256"] != h: rapport["erreurs"].append(f"{nom} : modifié depuis son import. L'original attendu a l'empreinte {deja['sha256'][:12]}.")
            continue
        genre, details = "autre", {}
        try:
            if f.suffix == ".xml":
                infos, services, hors = lire_nmap(f)
                if hors: raise ValueError(f"adresse hors périmètre D0 : {', '.join(map(str, hors))}")
                genre, details = "scan", infos | {"services": len(services)}
                if services and commence: raise ValueError("une analyse a déjà commencé : ajouter un scan changerait les lots")
            elif re.search(r"ref_?metasploitable|ref_?ubuntu", f.name, re.I):
                machine = "10.77.0.20" if "metasploitable" in f.name.lower() else "10.77.0.30"
                interne = lire_interne(f, machine)
                if not interne: raise ValueError("aucun service lisible dans ce relevé interne")
                genre, details = "relevé interne", {"services": len(interne)}
        except (ValueError, ElementTree.ParseError) as e:
            rapport["erreurs"].append(f"{nom} : {e}"); continue
        idp = f"P-{c.execute('SELECT COUNT(*) FROM preuve').fetchone()[0] + 1:02d}"
        c.execute("INSERT INTO preuve VALUES(?,?,?,?,?,?)", (idp, nom, h, genre, maintenant(), js(details)))
        if genre == "scan":
            for s in services:
                c.execute("INSERT OR IGNORE INTO observation(id,service,machine,port,proto,nom,produit,version,scripts,preuve,ligne) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                          (s["service"], s["service"], s["machine"], s["port"], s["proto"], s["nom"], s["produit"], s["version"], js(s["scripts"]), idp, s["ligne"]))
        elif genre == "relevé interne":
            for k, s in interne.items():
                c.execute("INSERT OR REPLACE INTO interne VALUES(?,?,?,?,?,?)", (k, s["machine"], s["port"], s["proto"], s["processus"], idp))
        rapport["importes"].append({"id": idp, "fichier": nom, "type": genre, **details})
    if not commence:
        # Repartition fixee avant le scan : services tries, un sur deux dans chaque lot
        tri = lignes(c, "SELECT service FROM observation ORDER BY machine, port, proto")
        for i, s in enumerate(tri): c.execute("UPDATE observation SET id=? WHERE service=?", (f"tmp{i}", s["service"]))
        for i, s in enumerate(tri): c.execute("UPDATE observation SET id=?, lot=? WHERE service=?", (f"O-{i + 1:03d}", i % 2 + 1, s["service"]))
    return rapport

def integrite(c):
    sortie = []
    for p in lignes(c, "SELECT * FROM preuve"):
        f = config.PREUVES / p["fichier"]
        sortie.append(p | {"etat": "absent" if not f.exists() else "intact" if sha256(f) == p["sha256"] else "modifie"})
    return sortie
