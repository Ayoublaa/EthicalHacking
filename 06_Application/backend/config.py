"""Chemins et reglages. Tout reste local."""
import os
from pathlib import Path

RACINE = Path(os.environ.get("ORBIS_RACINE", Path(__file__).resolve().parents[2]))
PREUVES = RACINE / "04_Preuves" / "brutes"
DOCUMENTS = RACINE / "02_Entreprise_Fictive"
FRONTEND = Path(__file__).resolve().parents[1] / "frontend" / "dist"
# Base hors de OneDrive : la synchronisation peut bloquer SQLite
BASE = Path(os.environ.get("ORBIS_DB") or Path(os.environ.get("LOCALAPPDATA", Path.home())) / "ORBIS-AI" / "orbis.db")

OLLAMA = os.environ.get("ORBIS_OLLAMA", "http://127.0.0.1:11434")
MODELE = os.environ.get("ORBIS_MODELE", "qwen3.5:4b-q4_K_M")
OPTIONS = {"temperature": 0, "seed": 42, "num_ctx": 8192, "num_predict": 2500}
TAILLE_PAQUET = 4

MACHINES = {
    "10.77.0.20": {"nom": "SRV-LEGACY", "vm": "ORBIS-Metasploitable2"},
    "10.77.0.30": {"nom": "SRV-PORTAIL", "vm": "ORBIS-Ubuntu"},
}
# Roles croises : chacun fait les deux approches, jamais sur le meme lot
LOTS = {1: {"classique": "Ayoub", "assistee": "Kaoutar"}, 2: {"classique": "Kaoutar", "assistee": "Ayoub"}}

GROUPES = ["Administration a distance", "Partage de fichiers", "Base de donnees", "Web", "Messagerie", "Infrastructure", "Autre"]
DOCUMENTATION = ["conforme", "contredit", "non_documente"]
EXPOSITION = ["forte", "moyenne", "faible", "a_verifier"]
IMPACT = ["fort", "moyen", "faible"]
