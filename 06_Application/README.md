# ORBIS AI

Cartographie vérifiable de la surface d'attaque d'une entreprise fictive, assistée par un modèle de langage local.

Projet universitaire, EMSI Marrakech, 5CIR, module Piratage éthique, Projet 2. Auteurs : Ayoub LAAFAR et Kaoutar MENACERA.

> ORBIS AI ne lance aucun scan. Il lit des fichiers produits dans un laboratoire isolé et autorisé.

## Démarrer

Prérequis : Python 3.13 ou plus récent, [Ollama](https://ollama.com) et le modèle `qwen3.5:4b-q4_K_M`.

```powershell
ollama pull qwen3.5:4b-q4_K_M
powershell -ExecutionPolicy Bypass -File .\demarrer.ps1
```

L'application s'ouvre sur http://127.0.0.1:8000. L'interface est déjà compilée : Node.js sert seulement à la modifier.

## Fonctionnement

1. **Reconnaissance** : import des fichiers Nmap (XML) et des relevés internes, avec empreinte SHA-256. Une adresse hors périmètre est refusée.
2. **Analyse** : chaque étudiant analyse son lot, puis le verrouille. Le serveur refuse de lancer l'IA avant les deux verrous. L'autre étudiant valide ensuite chaque affirmation du modèle.
3. **Carte** : vues déclarée, observée, écarts et validée. Priorité selon `01_Cadrage/Regle_de_priorite.md`.
4. **Comparaison** : approche classique et approche assistée. Ouverte seulement quand tout est verrouillé.

Si Ollama est arrêté, l'application affiche l'erreur. Elle ne contient aucune réponse de secours.

## Architecture

| Partie | Technologies |
|---|---|
| `frontend/` | React, TypeScript, Vite, Tailwind CSS, React Flow, Recharts, Lucide, Motion, Radix |
| `backend/` | Python, FastAPI, SQLite |
| IA | Ollama, en local, température 0, sortie JSON imposée |

Les composants de `src/ui.tsx` suivent le modèle de shadcn/ui, sans utiliser son outil en ligne de commande.

La base est créée dans `%LOCALAPPDATA%\ORBIS-AI\orbis.db`. Elle peut être déplacée avec la variable `ORBIS_DB`.

## Modifier et tester

Depuis le dossier `06_Application` :

```powershell
cd frontend; npm ci; npm run build
cd ..\backend; python -m pip install -r requirements.txt pytest; python -m pytest
```

Les tests utilisent des données synthétiques dans un dossier temporaire.

## Limites

- Le choix de l'étudiant au clavier est déclaratif, sans mot de passe.
- Les contrôles automatiques signalent des incohérences. Ils ne prouvent pas qu'une affirmation est vraie.
- Deux analystes et un seul laboratoire : les résultats sont descriptifs.

## Usage de l'IA

Un assistant d’IA générative a produit le code et cette documentation, à partir des choix et des demandes des auteurs. Les analyses et la synthèse affichées dans l'application viennent du modèle local, puis des décisions des auteurs.
