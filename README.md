<p align="center"><img src="docs/images/banniere.svg" alt="ORBIS AI" width="100%"></p>

<p align="center">
<a href="https://github.com/Ayoublaa/EthicalHacking/actions/workflows/tests.yml"><img src="https://github.com/Ayoublaa/EthicalHacking/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
<img src="https://img.shields.io/badge/Python-3.13+-0B7A43?logo=python&logoColor=white" alt="Python 3.13 ou plus">
<img src="https://img.shields.io/badge/FastAPI-0.169-0B7A43?logo=fastapi&logoColor=white" alt="FastAPI">
<img src="https://img.shields.io/badge/React-19-0B7A43?logo=react&logoColor=white" alt="React 19">
<img src="https://img.shields.io/badge/Ollama-IA%20locale-07442C?logo=ollama&logoColor=white" alt="Ollama">
<img src="https://img.shields.io/badge/Nmap-7.99-07442C" alt="Nmap">
</p>

<p align="center"><a href="#résultats">Résultats</a> | <a href="#démarrage">Démarrage</a> | <a href="#fonctionnement">Fonctionnement</a> | <a href="#laboratoire">Laboratoire</a> | <a href="#limites">Limites</a></p>

ORBIS AI transforme un scan Nmap en carte priorisée de la surface d'attaque. Un modèle de langage local propose une analyse, un étudiant la valide, et chaque affirmation renvoie à sa preuve.

L'application a servi à comparer trois approches sur le réseau d'une entreprise **fictive** : un étudiant seul, l'IA seule, puis l'IA validée par un étudiant.

> [!WARNING]
> Projet pédagogique, réalisé dans un laboratoire isolé. Scannez seulement des machines qui vous appartiennent, avec une autorisation écrite.

## Aperçu

<img src="docs/images/carte_ecarts.png" alt="Carte des écarts entre l'inventaire et le scan" width="100%">

*Vue « Écarts ». En orange : les services vus par Nmap mais absents de l'inventaire. En tirets : les services inventoriés mais non observés.*

<table>
<tr><td width="50%"><img src="docs/images/r_validation.png" alt="Validation d'une affirmation de l'IA"></td><td width="50%"><img src="docs/images/r_ia.png" alt="Journal des appels au modèle local"></td></tr>
<tr><td><b>Validation humaine.</b> La valeur proposée par l'IA reste visible à côté de la correction.</td><td><b>IA locale.</b> Heure, durée et vitesse de chaque appel sont enregistrées.</td></tr>
</table>

## Résultats

33 services TCP observés : 6 conformes à la documentation, 2 contredits, 25 non documentés.

| Réponses justes sur 33 | Étudiant seul | IA seule | IA validée |
|---|:---:|:---:|:---:|
| Détecter un écart | 23 | **28** | 33 |
| Donner la bonne catégorie | **23** | 22 | 33 |

| Durée | Sans IA | Avec IA |
|---|:---:|:---:|
| Temps humain | 33 min 34 | 30 min 18 |
| Temps machine | | 11 min 39 |
| Total | **33 min 34** | 41 min 57 |

L'IA repère mieux les écarts, mais elle les classe un peu moins bien, et le temps total augmente. Un contrôle Python simple avait déjà signalé les 11 verdicts erronés du modèle. À lire avec les [limites](#limites).

## Fonctionnement

```mermaid
flowchart LR
    A["Nmap<br/>fichiers XML"] --> B["Import<br/>empreinte SHA-256"]
    D["Documents<br/>de l'entreprise"] --> B
    B --> C["Analyse humaine<br/>verrouillée"]
    C --> E["IA locale<br/>Ollama"]
    E --> F["Contrôles<br/>Python"]
    F --> G["Validation<br/>humaine"]
    G --> H["Carte<br/>priorisée"]
```

- **L'humain passe en premier.** Le serveur refuse de lancer l'IA tant que les deux analyses humaines ne sont pas verrouillées.
- **L'IA n'agit pas.** Elle reçoit et renvoie du texte. L'application ne lance aucun scan.
- **Tout est traçable.** Chaque service ouvre la ligne exacte du fichier Nmap. Un fichier modifié est refusé.
- **Les données restent sur le poste.** Le modèle tourne localement, sans service distant.

## Démarrage

Il faut Windows, Python 3.13 ou plus récent et [Ollama](https://ollama.com).

```powershell
git clone https://github.com/Ayoublaa/EthicalHacking.git
cd EthicalHacking\06_Application
ollama pull qwen3.5:4b-q4_K_M
powershell -ExecutionPolicy Bypass -File .\demarrer.ps1
```

L'application s'ouvre sur http://127.0.0.1:8000. L'interface est déjà compilée : Node.js sert seulement à la modifier. Le détail est dans la [documentation de l'application](06_Application/README.md).

### Vérifier nos chiffres

Ouvrez un **nouveau terminal à la racine du projet** (`EthicalHacking`, et non `06_Application`), puis lancez :

```powershell
python 05_Experimentation\resultats\verifier.py
```

Ce script recalcule les scores et les empreintes à partir de l'export, sans utiliser le code de l'application.

## Laboratoire

Trois machines virtuelles sur un LAN Segment VMware, sans passerelle ni accès à Internet.

| Machine | Adresse | Rôle |
|---|---|---|
| Kali Linux | `10.77.0.10` | Collecte |
| Metasploitable 2 | `10.77.0.20` | Cible |
| Ubuntu Server, DVWA et Juice Shop | `10.77.0.30` | Cible |

```bash
sudo nmap -sn 10.77.0.0/24 -oA 01_decouverte
sudo nmap -sS -sV -sC -p- -T4 10.77.0.20 10.77.0.30 -oA 02_services
```

Le fichier `compose.yml` contient les mots de passe de démonstration publics de DVWA. Ne l'exposez jamais sur un vrai réseau.

## Organisation

| Dossier | Contenu |
|---|---|
| [`01_Cadrage`](01_Cadrage) | Règles d'engagement (modèle non signé) et règle de priorité |
| [`02_Entreprise_Fictive`](02_Entreprise_Fictive) | Documents d'Atlas Horizon Group |
| [`03_Environnement`](03_Environnement) | Configuration du laboratoire |
| [`04_Preuves`](04_Preuves) | Fichiers Nmap, relevés internes et captures |
| [`05_Experimentation`](05_Experimentation) | Choix du modèle, export et vérification |
| [`06_Application`](06_Application) | Serveur FastAPI et interface React |

## Limites

- Deux machines, 33 services et un étudiant par lot : les résultats décrivent cette expérience, sans se généraliser.
- Metasploitable 2 est publique : le modèle la connaissait peut-être déjà.
- Les validations ont été saisies très vite. Le score de 33 sur 33 est donc à lire avec prudence.
- Les documents fictifs et la règle de référence ont été rédigés avec une IA.
- Aucun port UDP n'a été scanné, et aucune vulnérabilité n'a été exploitée.

## Contributions et usage de l'IA

- **Ayoub et Kaoutar** ont choisi le projet et l'architecture, installé le laboratoire, signé les règles d'engagement, lancé les scans, analysé les services sans IA, puis pris les décisions de validation.
- **Un assistant d’IA générative** a produit le code de l'application, les documents fictifs, la règle de référence et cette documentation, à partir de leurs choix et de leurs demandes.
- **Qwen3.5 4B**, exécuté localement avec Ollama, a analysé les 33 services.

## Auteurs

**Ayoub LAAFAR** et **Kaoutar MENACERA**, 5CIR, Cybersécurité et Infrastructure Réseaux, EMSI Marrakech.

Module Piratage éthique, encadré par le Pr. Yassine SADQI, 2026-2027.
