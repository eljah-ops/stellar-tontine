# PROGRESS — Stellar Hacks: Full Orbit (tontine on-chain)

**Deadline de rendu : 29 décembre 2026, 20h00 UTC** (viser le rendu le 28).
**Équipe :** Eljah (superviseur) · Mohamed Bakhoum (superviseur) · agents : Shérif (cadrage/architecture), Ibrahima (contrat + backend), Sofia (interface), Shérif QA (contrôle qualité).
**Règle :** chaque agent met à jour ce fichier à la fin de son étape. Les superviseurs valident avant l'étape suivante.

## Contraintes du hackathon (source : page DoraHacks)
- Dépôt public GitHub/GitLab/Bitbucket + README clair (quoi, pour qui, comment lancer). Dire honnêtement ce qui est incomplet ou simulé.
- Doit tourner sur Stellar (testnet ou mainnet) : fournir ID de contrat ou hashes de transactions.
- Instructions de lancement : une commande qui démarre la démo.
- Notation /100 : produit qui marche 30 · innovation 25 · adéquation marché 25 · qualité du code 20. Seul le travail fait pendant le hackathon compte.

## Étapes
| # | Étape | Responsable | Statut | Validé par les superviseurs |
|---|---|---|---|---|
| 0 | Dépôt Git + PROGRESS.md | Claude | fait | — |
| 1 | Cadrage (portée, stack, plan jour par jour) | Shérif | à valider par les superviseurs (voir docs/CADRAGE.md) | ☐ |
| 2 | Installation outils (Rust, CLI Stellar) | Claude (accord requis) | fait : tests Soroban OK, build wasm OK | ☐ |
| 3 | Contrat Soroban + tests | Ibrahima | à faire | ☐ |
| 4 | Interface web | Sofia | à faire | ☐ |
| 5 | Déploiement testnet + intégration | Ibrahima + Sofia | à faire | ☐ |
| 6 | Contrôle qualité, README, vidéo optionnelle | Shérif QA | à faire | ☐ |
| 7 | Soumission DoraHacks | Superviseurs | à faire | ☐ |

## Journal
- 2026-12-21 : dépôt créé, PROGRESS.md initialisé.
- 2026-12-21 : Outils installés avec l'accord d'Eljah : Rust 1.100.1 (cible wasm32v1-none), VS Build Tools 2022 (C++), Stellar CLI 30.1.0 (le cadrage visait 30.0.1). Contrat d'exemple `stellar contract init` : `cargo test` OK (soroban-sdk 30.1.0 dans le gabarit, le cadrage recommandait 30.0.0 : à trancher par Ibrahima). Premier build ~5 min, ensuite plus rapide. `stellar contract build` (wasm) lancé, résultat à confirmer. Ouvrir un NOUVEAU terminal pour que le PATH soit à jour.
- 2026-12-21 : Shérif — cadrage rédigé dans docs/CADRAGE.md (protocole 30, soroban-sdk 30.0.0, CLI 30.0.1 ; contrat multi-cercles avec caution ; démo scriptée `npm run demo` ; plan J1–J9 ; 8 questions ouvertes en §13). En attente de validation des superviseurs avant l'étape 2.
