# DOC-02 : Inventaire des serveurs

> **DOCUMENT FICTIF.** Atlas Horizon Group n'existe pas. Document créé pour le projet universitaire ORBIS AI. Toute ressemblance avec une entreprise réelle est involontaire.

Référence interne INV-SRV, version 1.4, révisée le 12/02/2025 par le service informatique.

| ID | Serveur | Adresse | Port | Service déclaré | Logiciel déclaré | Usage |
|---|---|---|---|---|---|---|
| D-001 | SRV-LEGACY | 10.77.0.20 | 21 | FTP | vsftpd | Dépôt des bons de livraison |
| D-002 | SRV-LEGACY | 10.77.0.20 | 22 | SSH | OpenSSH | Administration |
| D-003 | SRV-LEGACY | 10.77.0.20 | 80 | HTTP | Apache | Ancien intranet |
| D-004 | SRV-LEGACY | 10.77.0.20 | 445 | Partage de fichiers | Samba | Dossiers Finance |
| D-005 | SRV-LEGACY | 10.77.0.20 | 3306 | Base de données | MySQL | Suivi des tournées |
| D-006 | SRV-LEGACY | 10.77.0.20 | 8443 | HTTPS | Console de sauvegarde | Sauvegardes nocturnes |
| D-007 | SRV-PORTAIL | 10.77.0.30 | 22 | SSH | OpenSSH | Administration |
| D-008 | SRV-PORTAIL | 10.77.0.30 | 443 | HTTPS | nginx | Portail client |
| D-009 | SRV-PORTAIL | 10.77.0.30 | 5432 | Base de données | PostgreSQL | Données du portail |
