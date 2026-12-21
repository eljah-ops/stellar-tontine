# Interface web — Cercle

Interface mobile-first de la tontine on-chain (Vite + React + TypeScript).

> **Deux modes.** Par défaut (`VITE_CONTRACT_MODE=chain`) l'interface parle au **vrai contrat déployé sur le testnet
> Stellar** (`deployments/testnet.json`) : chaque action est une transaction réelle, avec son hash et un lien vers
> l'explorateur. Avec `VITE_CONTRACT_MODE=mock`, elle utilise un contrat **simulé en mémoire** (`src/contract/mock.ts`),
> clairement annoncé dans l'interface (bandeau « Mode simulé »). Testnet uniquement : jetons sans valeur, contrat non audité.

## Lancer

```bash
cd web
npm ci
npm run dev      # http://localhost:5173 (contrat réel, testnet)
VITE_CONTRACT_MODE=mock npm run dev   # contrat simulé, hors ligne
npm run lint
npm run build
```

Node ≥ 22.12 (`.nvmrc` = 22, comme la CI). Développé et vérifié aussi avec Node 26.

## Essayer sur le testnet

1. **Connexion** : « Choisir un portefeuille Stellar » (Stellar Wallets Kit, réseau Testnet) **ou**, sans extension,
   « Utiliser un compte de test local » : une clé jetable est générée dans le navigateur (sessionStorage, effacée à la
   fermeture de l'onglet). **Ne jamais y mettre de vrais fonds** ; elle ne fonctionne que sur le testnet.
2. **Préparer le compte** (carte en haut de page) : *Obtenir des XLM* (friendbot) → *Accepter DUSD* (ligne de confiance).
3. **Recevoir du DUSD** : il n'y a pas de faucet. Un membre de l'équipe détenant la clé de l'émetteur (jamais dans le
   dépôt) envoie du DUSD à votre adresse : `DUSD_ISSUER_SECRET=… npm run mint-dusd -- <votre adresse G…> 100`
   (depuis la racine du dépôt). L'interface affiche la commande avec votre adresse.
4. **Créer un cercle** (période minimale 60 s, délai de grâce minimal 30 s pour une démo rapide), **rejoindre** avec un
   autre compte (autre onglet = autre compte local), **démarrer** quand il est plein, **cotiser**, **clôturer le tour**,
   **retirer**. Toutes les échéances affichées viennent du contrat (`get_round_status`).

Option de développement : `VITE_EXTRA_TOKEN="SYMBOLE:C…"` ajoute un jeton SAC de test à la liste (utile pour une recette
sans DUSD).

## Mode simulé : parcours à essayer

1. **Connexion** : choisir un compte de démonstration (Awa, Moussa…) ou ouvrir un vrai portefeuille.
2. **Accueil** : cercles en cours, ouvert, terminé, et un cas extrême (12 places, montant à 8 chiffres).
3. **Cercle n°1** (en cours) : tour, bénéficiaire, qui a payé, compteur de défauts public ; cotiser.
4. **Outils de démonstration** (bas de page) : avancer l'horloge simulée de 1 h / 1 jour / 1 semaine pour passer
   l'échéance et le délai de grâce, puis « Clôturer le tour » : défauts constatés, caution prélevée, cagnotte créditée.
5. **Retirer** (`claim`) : la cagnotte et les cautions ne sont versées que sur demande du membre.
6. **Créer un cercle** : montant, jeton, 3 à 12 membres, caution, durée du tour, délai de grâce (ordre d'arrivée uniquement).

## Architecture

```
src/
├── contract/
│   ├── types.ts     types du contrat (CADRAGE §4), montants en stroops (bigint)
│   ├── client.ts    interface ContractClient — la seule chose que connaissent les écrans
│   ├── chain.ts     implémentation RÉELLE (bindings packages/tontine-client, signature par le portefeuille)
│   ├── mock.ts      implémentation SIMULÉE (mêmes règles et mêmes erreurs que le contrat)
│   └── index.tsx    fournisseur : choisit chain ou mock
├── wallet/          connexion (Stellar Wallets Kit chargé à la demande, ou compte de démo)
├── screens/         Home, Create, Detail
├── components/      Ring (anneau des membres), Shell, dialogues, toasts, états vide/erreur/chargement
└── lib/             formats FR (montants, durées, pluriels), hooks de données, gestion d'erreurs
```

### Bindings

`vite.config.ts` et `tsconfig.app.json` pointent `tontine-client` vers `../packages/tontine-client/src/index.ts`, avec le
SDK installé dans `web/` : la CI (`npm ci` dans `web/`) n'a rien d'autre à construire. Après un changement du contrat,
relancer `npm run bindings` à la racine et committer le nouveau `src/index.ts`.

### Limites

Les lectures passent par la simulation RPC (compte source public, jamais signé) ; l'horloge des compte à rebours est
celle du navigateur, mais les échéances et fins de grâce affichées viennent toujours du contrat. Les 19 erreurs typées du
contrat sont traduites dans `src/contract/types.ts`. Seul le jeton DUSD est proposé par défaut.

## Choix de design

Direction « carnet de comptes » : papier crème, encre vert-noir, terre cuite pour l'action principale.
Titres en Fraunces, texte en Bricolage Grotesque (polices embarquées, aucun appel externe). Icônes dessinées pour
le projet. Un anneau par cercle : une pastille par membre, remplie quand il a payé, terre cuite pour le bénéficiaire.
Mouvement sobre (`transform`/`opacity`, ≤ 320 ms, désactivé si `prefers-reduced-motion`), cibles tactiles ≥ 48 px,
champs à 16 px, hover réservé aux pointeurs précis.
