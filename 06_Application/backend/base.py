import json, sqlite3
from contextlib import contextmanager
from datetime import datetime
import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS preuve(id TEXT PRIMARY KEY, fichier TEXT UNIQUE, sha256 TEXT, type TEXT, importe_a TEXT, details TEXT);
CREATE TABLE IF NOT EXISTS observation(id TEXT PRIMARY KEY, service TEXT UNIQUE, machine TEXT, port INT, proto TEXT, nom TEXT,
  produit TEXT, version TEXT, scripts TEXT, preuve TEXT, ligne INT, lot INT);
CREATE TABLE IF NOT EXISTS declaration(id TEXT PRIMARY KEY, document TEXT, texte TEXT, machine TEXT, ports TEXT, service TEXT, logiciel TEXT);
CREATE TABLE IF NOT EXISTS interne(service TEXT PRIMARY KEY, machine TEXT, port INT, proto TEXT, processus TEXT, preuve TEXT);
CREATE TABLE IF NOT EXISTS classique(service TEXT PRIMARY KEY, reponse TEXT, modifie_a TEXT);
CREATE TABLE IF NOT EXISTS session(id INTEGER PRIMARY KEY, lot INT, approche TEXT, analyste TEXT, debut TEXT, fin TEXT);
CREATE TABLE IF NOT EXISTS verrou(lot INT, approche TEXT, analyste TEXT, date TEXT, sha256 TEXT, PRIMARY KEY(lot, approche));
CREATE TABLE IF NOT EXISTS execution(id INTEGER PRIMARY KEY, cle TEXT, lot INT, date TEXT, modele TEXT, empreinte TEXT, ollama TEXT,
  demande TEXT, reponse TEXT, duree_s REAL, tokens INT, tokens_s REAL, succes INT, erreur TEXT);
CREATE TABLE IF NOT EXISTS affirmation(id TEXT PRIMARY KEY, execution INT, lot INT, type TEXT, service TEXT, contenu TEXT, faits TEXT,
  texte TEXT, alertes TEXT);
CREATE TABLE IF NOT EXISTS decision(id INTEGER PRIMARY KEY, affirmation TEXT, verdict TEXT, contenu TEXT, raison TEXT, analyste TEXT, date TEXT);
"""

def maintenant():
    return datetime.now().astimezone().isoformat(timespec="seconds")

@contextmanager
def base():
    config.BASE.parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(config.BASE, timeout=15)
    c.row_factory = sqlite3.Row
    c.executescript(SCHEMA)
    try:
        with c: yield c
    finally:
        c.close()

def lignes(c, sql, *a): return [dict(r) for r in c.execute(sql, a)]
def une(c, sql, *a):
    r = c.execute(sql, a).fetchone()
    return dict(r) if r else None
def js(x): return json.dumps(x, ensure_ascii=False)
