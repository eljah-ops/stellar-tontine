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
| 4 | Interface web | Sofia | à valider par les superviseurs (PR `feat/ui-cercle`, contrat simulé : voir journal) | ☐ |
| 5 | Déploiement testnet + intégration | Ibrahima + Sofia | à faire | ☐ |
| 6 | Contrôle qualité, README, vidéo optionnelle | Shérif QA | à faire | ☐ |
| 7 | Soumission DoraHacks | Superviseurs | à faire | ☐ |

## Journal
- 2026-12-21 : dépôt créé, PROGRESS.md initialisé.
- 2026-12-21 : Outils installés avec l'accord d'Eljah : Rust 1.100.1 (cible wasm32v1-none), VS Build Tools 2022 (C++), Stellar CLI 30.1.0 (le cadrage visait 30.0.1). Contrat d'exemple `stellar contract init` : `cargo test` OK (soroban-sdk 30.1.0 dans le gabarit, le cadrage recommandait 30.0.0 : à trancher par Ibrahima). Premier build ~5 min, ensuite plus rapide. `stellar contract build` (wasm) lancé, résultat à confirmer. Ouvrir un NOUVEAU terminal pour que le PATH soit à jour.
- 2026-12-21 : Shérif — cadrage rédigé dans docs/CADRAGE.md (protocole 30, soroban-sdk 30.0.0, CLI 30.0.1 ; contrat multi-cercles avec caution ; démo scriptée `npm run demo` ; plan J1–J9 ; 8 questions ouvertes en §13). En attente de validation des superviseurs avant l'étape 2.
- 2026-12-21 : Sofia — interface web livrée dans `web/` (branche `feat/ui-cercle`, PR ouverte, non fusionnée). Vite + React + TypeScript, Stellar Wallets Kit (connexion réelle), écrans : accueil/liste, création, détail (tour, bénéficiaire, qui a payé, défauts publics), cotiser, clôturer le tour, retirer (claim), connexion. `npm run lint` et `npm run build` passent ; parcours vérifié dans un navigateur (mobile 375 px et bureau 1280 px).
  - **Décision** : couche d'accès `ContractClient` (interface TypeScript, `web/src/contract/client.ts`) + implémentation **simulée en mémoire** (`mock.ts`) qui reproduit les règles de CADRAGE §4 (caution, grâce, défauts couverts ou non, pull-payment). Elle est annoncée comme simulée dans l'UI (bandeau, « (simulé) » sur chaque action) et dans `web/README.md`. Le vrai client (bindings générés) se branche dans `web/src/contract/index.tsx` sans toucher aux écrans.
  - **Décision** : outils de démonstration (horloge simulée, faucet simulée, comptes de démo) visibles uniquement en mode simulé, pour pouvoir jouer échéances et défauts sans attendre.
  - **Écarts du cadrage** : (1) pas de nom de cercle (le contrat n'en stocke pas) : « Cercle n°N » ; (2) Stellar Wallets Kit en **3.0.0-beta.1** (seule version publiée en `latest`) ; (3) TypeScript épinglé en 6.0.x (un pair de dépendance du Kit refuse TypeScript 7) ; (4) pas d'image photographique : l'identité visuelle repose sur l'anneau SVG des membres (pas de téléchargement d'images sans accord) ; (5) interface en français seulement (pas d'i18n, stretch S2) ; (6) interface du contrat gelée appliquée : `Random` supprimé, `deficit` affiché, `extend_ttl` exposé dans le client ; l'id du cercle vient de l'URL ; échéances toujours lues dans `get_round_status`.
  - **Reste à faire** : client réel (bindings, signature, hash et lien explorateur réels, `now()` ledger, solde SAC) ; confirmer le comportement de `timestamp()` au Protocole 30 ; liste des jetons réels (ID du SAC USDC testnet, DUSD) ; historique des tours passés (nécessite des événements) ; passkey (stretch S1) ; test sur un vrai téléphone et avec un vrai portefeuille ; tests automatisés de la couche simulée.
  - **À finaliser** : `web/src/lib/errors.ts` contient la table codes → messages français ; la compléter avec les 17 codes typés du contrat dès que la liste est publiée dans PROGRESS.md (« Interface gelée »).
  - **Règles ajoutées (QA)** : période ≥ 60 s, caution ≥ 1 × cotisation, cotisation ≤ plafond, validées dans le formulaire et le mock (mêmes erreurs). Le plafond (`MAX_CONTRIBUTION` dans `web/src/contract/mock.ts`) est **provisoire (1 000 000)** : à aligner sur la valeur d'Ibrahima.
