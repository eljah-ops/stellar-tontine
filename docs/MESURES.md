# Mesures de ressources sur le testnet (protocole 30)

> Mesuré le 2026-12-21 sur le contrat `CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT` (Wasm `4f458e7dc588…`, soroban-sdk 30.1.0). Contrat gelé : aucune modification de code. Données brutes : [`docs/mesures-data/mesures.json`](mesures-data/mesures.json) (69 appels) ; limites réseau : [`docs/mesures-data/network-settings.json`](mesures-data/network-settings.json).

## Verdict

**12 membres est sûr, avec une très grande marge.** Le cas le plus lourd relevé, `settle_round` à 12 membres, consomme au plus **3,3 M d'instructions pour 400 M autorisées par transaction (0,82 %)** (tous ont payé : 3,26 M ; 12 défauts couverts : 3,02 M), 16 entrées lues (limite 200), 13 écrites (limite 200), 4 168 octets écrits (limite 132 096) et au plus 30 397 stroops de frais (0,003 XLM). Même en supposant une variation de plusieurs fois ces valeurs, aucune limite n'est approchée. Les limites ne contraignent pas le plafond de 12 membres du contrat ; c'est un choix de conception, pas une contrainte technique.

## Méthode

- Script reproductible : `npm run mesures` (Node ≥ 22, ~10 min). Il crée 12 comptes jetables via friendbot (clés en mémoire seulement), puis 3 cercles de 3, 6 et 12 membres sur le contrat déployé (jeton : XLM natif, cotisation 1 XLM, caution 1 cotisation, période 60 s, grâce 30 s).
- Pour chaque appel : **simulation RPC** (`simulateTransaction` via le client généré) pour relever les ressources (instructions, entrées de l'empreinte, octets écrits, frais de ressources), puis **envoi réel** et lecture des **frais facturés** (`feeCharged` du résultat). Les lectures ne sont que simulées.
- Les « instructions » sont celles que la simulation du RPC réserve pour la transaction (consommation mesurée plus la marge du RPC), c'est-à-dire ce que la transaction réelle peut dépenser au plus. Le RPC ne renvoie plus le champ `cost` (CPU mesuré, mémoire) : **la mémoire n'est pas relevée sur le réseau** ; le test hôte (natif) donne ~0,43 Mo pour `settle_round` à 12 membres, très loin de la limite de 41,9 Mo (`tx_memory_limit`).
- Limites lues avec `stellar network settings --network testnet --output json-formatted` (protocole 30).

## Limites du réseau (testnet, par transaction)

| Ressource | Limite |
|---|---|
| Instructions CPU | 400 000 000 (`tx_max_instructions`) |
| Mémoire | 41 943 040 octets (`tx_memory_limit`) |
| Entrées lues / écrites | 200 / 200 ; empreinte totale : 400 entrées |
| Octets lus / écrits | 200 000 / 132 096 |
| Taille d'une transaction | 132 096 octets |
| TTL max d'une entrée | 3 110 400 ledgers (≈ 180 j) ; TTL minimal persistant : 120 960 ledgers (≈ 7 j) |

## Résultats

Colonnes : instructions réservées · entrées lues / écrites (empreinte) · octets écrits · frais facturés en stroops (1 XLM = 10 000 000 stroops) · transaction.

### `settle_round` selon le nombre de membres

| Cas | Instructions | Lues / écrites | Octets écrits | Frais (stroops) | Tx |
|---|---|---|---|---|---|
| **n = 3**, tous ont payé | 1 300 936 | 7 / 4 | 1 432 | 9 172 | [`9a866bf8…`](https://stellar.expert/explorer/testnet/tx/9a866bf831a49fc4e475da75117a4b81e22a73b64d1cf0cba569967a03029a19) |
| **n = 3**, 3 défauts couverts par les cautions | 1 283 469 | 7 / 4 | 1 432 | 10 631 | [`193b3071…`](https://stellar.expert/explorer/testnet/tx/193b3071776ffc7340d8eae7918114e0d2ba85950cc15a7f229020c4c385b666) |
| **n = 6**, tous ont payé | 1 916 063 | 10 / 7 | 2 344 | 14 306 | [`ff422183…`](https://stellar.expert/explorer/testnet/tx/ff422183e3c3c272fd606419d48d95f5a02dd9cc6821ceaf74a60072091c3c79) |
| **n = 6**, 6 défauts couverts par les cautions | 1 830 519 | 10 / 7 | 2 344 | 17 210 | [`309e819a…`](https://stellar.expert/explorer/testnet/tx/309e819aa6029971efb97c8afb5d429f2889fea1686c01b20cab40f819c7e668) |
| **n = 12**, tous ont payé | 3 260 403 | 16 / 13 | 4 168 | 24 610 | [`891c7968…`](https://stellar.expert/explorer/testnet/tx/891c7968b6dbb94f383ed20ac43ab8cf1eaa7898d613e03ce961e585394d0220) |
| **n = 12**, 12 défauts couverts par les cautions | 3 020 994 | 16 / 13 | 4 168 | 30 397 | [`803dca85…`](https://stellar.expert/explorer/testnet/tx/803dca855520313455482fc090928aa74893addc3456320013e520152aa4210e) |
| n = 3  **dernier tour** (clôture du cercle, cautions libérées) | 1 315 245 | 7 / 4 | 1 432 | 9 400 | [`a2043212…`](https://stellar.expert/explorer/testnet/tx/a2043212e0e035b86eb8edd5af251024df59842e1a8a8f117d465f4b748f6922) |

Part de la limite pour le cas le plus lourd (n = 12) : instructions 0,82 % · entrées lues 8 % · entrées écrites 6,5 % · octets écrits 3,2 %. Les ressources croissent à peu près linéairement avec n (≈ +0,15 M d'instructions et +1 entrée écrite par membre).

### Autres écritures

| Appel | Instructions | Lues / écrites | Octets écrits | Frais (stroops) | Tx |
|---|---|---|---|---|---|
| `create_circle` (caution incluse) | 1 089 954 | 8 / 6 | 1 484 | 22 544 404 | [`949c79eb…`](https://stellar.expert/explorer/testnet/tx/949c79eb2723e3f0605908366c0d5e79f113eb51d4a2891b5e2481022325f760) |
| `join` (2ᵉ membre, n = 12) | 1 023 543 | 8 / 4 | 864 | 8 076 699 | [`f18b9f18…`](https://stellar.expert/explorer/testnet/tx/f18b9f188031c995675459de10f80ab3f5caf67f1508d48f8806375d6a667b45) |
| `join` (12ᵉ membre, n = 12) | 1 054 072 | 8 / 4 | 1 304 | 8 076 893 | [`5b2d011f…`](https://stellar.expert/explorer/testnet/tx/5b2d011f68f3fab0451fb0a5abfd268684488a66009e276af9ad57423adb2264) |
| `start` (n = 3) | 834 684 | 5 / 1 | 520 | 4 769 | [`13768ba1…`](https://stellar.expert/explorer/testnet/tx/13768ba1c73b3095d48f00f809a1ebbcf1900af67a4f509b5456570fb7f93d85) |
| `start` (n = 12) | 861 926 | 5 / 1 | 520 | 5 744 | [`128d415c…`](https://stellar.expert/explorer/testnet/tx/128d415c886b8c523906c8fcec3434a973b0331d091199c47f557e0b4dde6916) |
| `contribute` (n = 12) | 1 027 566 | 8 / 3 | 672 | 9 387 | [`55cea7b5…`](https://stellar.expert/explorer/testnet/tx/55cea7b5d2cfb1413c941cec48474115090819132f7a9e31bd3057f944afa3e7) |
| `claim` | 1 005 464 | 8 / 3 | 672 | 8 976 | [`bf2db5d6…`](https://stellar.expert/explorer/testnet/tx/bf2db5d6a31b18808e990569526e29631e4c557502bee5b4417730e65a1db254) |

### Lectures (simulation seule)

| Appel | Instructions | Entrées lues | Frais de ressources (stroops) |
|---|---|---|---|
| `get_circle` (n = 3) | 631 961 | 3 | 7 741 |
| `get_circle` (n = 12) | 631 961 | 3 | 7 741 |
| `get_members` (n = 3) | 654 477 | 4 | 7 125 |
| `get_members` (n = 12) | 681 719 | 4 | 8 245 |
| `get_member` (n = 3) | 682 246 | 4 | 7 393 |
| `get_member` (n = 12) | 682 246 | 4 | 7 393 |
| `get_round_status` (n = 3) | 921 631 | 7 | 8 675 |
| `get_round_status` (n = 12) | 1 806 693 | 16 | 12 992 |

`get_round_status` est la lecture la plus chère (1,8 M d'instructions à 12 membres, 16 entrées) : une lecture, pas une transaction facturée.

## Observation à connaître : le coût de la location (rent)

`create_circle` coûte **≈ 2,25 XLM** et chaque `join` **≈ 0,81 XLM** en frais facturés, contre **≈ 0,001 XLM** pour `contribute`, `claim` et `settle_round`. Ces frais sont presque entièrement la **location du stockage** : chaque nouvelle entrée est créée avec un TTL de 180 jours (`TTL_EXTEND_TO` du contrat). Sur le testnet cela ne coûte rien de réel (friendbot donne 10 000 XLM) ; sur un réseau réel, c'est le coût du stockage, payé par celui qui crée ou rejoint. Une application doit donc afficher « ≈ 2,3 XLM de frais de stockage à la création » et vérifier le solde XLM avant d'envoyer. Réduire `TTL_EXTEND_TO` baisserait ce coût mais imposerait des `extend_ttl` ; le contrat étant gelé, ce n'est qu'une piste.

## TTL réel (relevé le 2026-12-21)

Commande : `npm run ttl` (ou `npm run ttl -- 0 1 3`), qui lit `getLedgerEntries` et convertit en jours à 5 s par ledger.

| Entrée | Jours restants |
|---|---|
| Contrat tontine (instance) | ≈ 179,8 |
| Contrat tontine (code Wasm) | ≈ 179,8 |
| SAC DUSD permanent (instance) | ≈ 173,5 |
| Cercles 0 à 10 (`Circle` et `Members`) | ≈ 179,8 à 180 |

Tout vit bien au-delà de la date de rendu (29 décembre 2026) : **aucune prolongation n'est nécessaire** ; je n'ai rien prolongé. Pour le DUSD, s'il faut en prolonger l'instance : `stellar contract extend --id CBSJ2DRJRORVDMKDJHV4A7PXHLSS73OWTTZOYL6U7D4UURVWELVWL55J --ledgers-to-extend 3100000 --source-account <compte> --network testnet`.

**`extend_ttl` d'un cercle** : appelé avec succès sur les cercles 0, 1, 3, 6, 7 et 8 (hashes ci-dessous) ; leur TTL est resté inchangé (≈ 179,8 j), ce qui est le comportement attendu : le contrat ne prolonge que sous un seuil de 30 jours. **Limite honnête** : le cas « TTL sous le seuil, donc prolongation effective » n'a pas pu être exercé sur le réseau (aucune entrée n'a moins de 30 jours à vivre) ; il est couvert par les tests unitaires avec avancement de ledger (`ttl_prolonge_et_extend_ttl_sans_permission`).

| Cercle | Transaction `extend_ttl` |
|---|---|
| 0 | `b866318a7550514b394d64592aa877a1803796e8bcfc200ee033c00738b1c061` |
| 1 | `b084db08d11839d1380388d728e2c586e7adc2c633e93b02d0160d1c5adf973f` |
| 3 | `d77ff92060cc960b93bcfb059569428afcf9f910f79aa84a9e5196d161115c9a` |
| 6 | `849912801bb9903c498688b7f3226ddf7819aa398754039f7a3b0a82f8eb6b0c` |
| 7 | `caa8fa91e1a731aaf1278964c003e7ae833e255c115e581bcc375d29b224f6b6` |
| 8 | `9ffe139e41f47349fdd76c8d124977466c7d230dac8fa17985b7368267d0adb0` |

Commande : `stellar contract invoke --id CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT --source-account <compte> --network testnet --send=yes -- extend_ttl --circle_id <N>`.

## Reproductibilité sous Node 22

`npm run demo` (via `npx -y node@22 scripts/demo.mjs`, Node 22.24.0 téléchargé dans le cache npm, sans toucher au système) : cycle complet réussi, 25 transactions, soldes finaux 100 DUSD chacun et contrat à 0. Le client TypeScript a été compilé avec Node 26 (la compilation ne dépend pas de la version) ; `npm install` et `npm run build:client` sous Node 22 n'ont pas été rejoués séparément (la CI de `web/` utilise déjà Node 22).

## Reproduire

```
npm install
npm run mesures      # ~10 min, écrit docs/mesures-data/mesures.json
npm run ttl          # TTL en jours, lecture seule
stellar network settings --network testnet --output json-formatted
```
