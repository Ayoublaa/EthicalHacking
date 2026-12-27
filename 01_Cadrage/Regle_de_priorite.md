# Règle de priorité de la surface d'attaque

Écrite le 27/12/2026, **avant la collecte**. Exigence : classer les points d'entrée « selon leur exposition et leur impact potentiel » (PDF, p. 6). Le PDF n'impose aucune méthode : cette règle est un choix de l'équipe. Ce n'est pas un score CVSS.

**Unité classée** : un service observé (adresse, port, protocole).

## 1. Exposition : est-il facile de s'en servir depuis le réseau ?

| Niveau | Critère vérifiable |
|---|---|
| Forte | Du contenu ou un accès est obtenu sans authentification |
| Moyenne | Une authentification est demandée, mais le protocole n'est pas chiffré |
| Faible | Une authentification est demandée et le protocole est chiffré |

Si les preuves ne permettent pas de choisir, l'exposition est notée **Moyenne, à vérifier**.

## 2. Impact potentiel : que donnerait un accès à ce service ?

| Niveau | Critère |
|---|---|
| Fort | Administration de la machine, ou accès direct à des données ou à des fichiers |
| Moyen | Application web ou métier |
| Faible | Service de support ou d'information |

## 3. Priorité

| | Impact fort | Impact moyen | Impact faible |
|---|---|---|---|
| **Exposition forte** | P1 | P2 | P3 |
| **Exposition moyenne** | P2 | P3 | P3 |
| **Exposition faible** | P3 | P4 | P4 |

**Ajustement, une seule fois** : la priorité monte d'un niveau si le service est absent de la documentation, ou si sa version n'est plus maintenue d'après une source citée.

## 4. Justification obligatoire

Chaque priorité cite la preuve de l'exposition, la raison de l'impact et l'ajustement éventuel. L'IA propose, un étudiant décide.

## Limites

L'impact est estimé, car aucune exploitation n'est réalisée. Deux personnes peuvent classer différemment : les désaccords sont notés.
