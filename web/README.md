# Interface web — Cercle

Interface mobile-first de la tontine on-chain (Vite + React + TypeScript).

> **État honnête : le contrat n'est pas encore branché.** Tout ce que l'interface affiche aujourd'hui vient d'un
> **contrat simulé en mémoire** (`src/contract/mock.ts`). Aucune transaction n'est envoyée, aucun hash n'est
> vérifiable on-chain, les données disparaissent au rechargement. L'interface l'indique en permanence (bandeau
> « Mode simulé », mention « (simulé) » sur chaque action, outils de démonstration). Seule la connexion
> d'un portefeuille (Stellar Wallets Kit) est réelle.

## Lancer

```bash
cd web
npm ci
npm run dev      # http://localhost:5173
npm run lint
npm run build
```

Node ≥ 22.12 (`.nvmrc` = 22, comme la CI). Développé et vérifié aussi avec Node 26.

## Parcours à essayer (mode simulé)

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
│   ├── mock.ts      implémentation SIMULÉE (mêmes règles que le contrat : défauts, caution, grâce, claim)
│   └── index.tsx    fournisseur : point de branchement du vrai client
├── wallet/          connexion (Stellar Wallets Kit chargé à la demande, ou compte de démo)
├── screens/         Home, Create, Detail
├── components/      Ring (anneau des membres), Shell, dialogues, toasts, états vide/erreur/chargement
└── lib/             formats FR (montants, durées, pluriels), hooks de données, gestion d'erreurs
```

### Brancher le vrai contrat

Implémenter `ContractClient` avec les bindings générés (`stellar contract bindings typescript`) puis le retourner
dans `src/contract/index.tsx` quand `VITE_CONTRACT_MODE=chain`. Les écrans n'ont pas à changer. Points à traiter :
signature via `StellarWalletsKit.signTransaction`, conversion des temps si le Protocole 30 impose des millisecondes
(CADRAGE §4.3), `balanceOf` via le SAC, `now()` via le dernier ledger.

## Choix de design

Direction « carnet de comptes » : papier crème, encre vert-noir, terre cuite pour l'action principale.
Titres en Fraunces, texte en Bricolage Grotesque (polices embarquées, aucun appel externe). Icônes dessinées pour
le projet. Un anneau par cercle : une pastille par membre, remplie quand il a payé, terre cuite pour le bénéficiaire.
Mouvement sobre (`transform`/`opacity`, ≤ 320 ms, désactivé si `prefers-reduced-motion`), cibles tactiles ≥ 48 px,
champs à 16 px, hover réservé aux pointeurs précis.
