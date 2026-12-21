# Cycle manuel avec le vrai USDC testnet (Circle)

À exécuter par Eljah et Mohamed pour prouver que le contrat fonctionne avec l'USDC de test de Circle (et pas seulement avec le DUSD de démo). Les hashes obtenus vont dans `docs/DEPLOYMENTS.md` (ou `PROGRESS.md`) avec la date.

> **Testnet uniquement, jeton sans valeur.** Ne jamais committer une clé secrète (`S…`) ni coller une phrase secrète dans le dépôt, une PR ou un chat.

## Valeurs de référence

| Élément | Valeur |
|---|---|
| Réseau | Testnet, passphrase `Test SDF Network ; September 2015`, RPC `https://soroban-testnet.stellar.org` |
| Contrat tontine | `CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT` (`deployments/testnet.json`) |
| Émetteur USDC testnet (Circle) | `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` |
| Contrat SAC de l'USDC testnet | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` (calculé avec `stellar contract id asset --asset USDC:GBBD… --network testnet`) |
| Unités | 7 décimales : 1 USDC = `10000000` |
| Faucet Circle | https://faucet.circle.com, réseau « Stellar Testnet » : 10 USDC par demande, 1 demande par 24 h et par adresse (limites relevées dans la doc Circle, susceptibles de changer) |

Vérifiez l'émetteur et le contrat sur la page officielle https://developers.circle.com/stablecoins/usdc-on-test-networks avant de commencer.

Prérequis : la CLI Stellar 30.x (`stellar --version`) ; une machine par personne n'est pas nécessaire. Dans Windows Terminal ou PowerShell, rechargez le PATH si besoin. **Commencez tôt** : la faucet limite à une demande par jour et par adresse.

## 1. Trois comptes de test (un par membre)

Il faut 3 adresses (3 membres minimum). Elles peuvent être créées par une seule personne, ou une par personne (Eljah, Mohamed, un troisième compte).

```
stellar keys generate usdc-awa --network testnet --fund
stellar keys generate usdc-binta --network testnet --fund
stellar keys generate usdc-cheikh --network testnet --fund
stellar keys address usdc-awa        # à noter : adresse G… publique
```

La clé secrète reste dans la configuration locale de la CLI (hors dépôt). `--fund` demande à friendbot des XLM de test pour les frais.

## 2. Trustline USDC (obligatoire pour un compte `G…`)

Pour chaque compte :

```
stellar tx new change-trust --line USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5 --source-account usdc-awa --network testnet
```

(à répéter avec `usdc-binta` et `usdc-cheikh`). Sans trustline, la faucet ou le contrat ne peuvent pas créditer le compte.

## 3. Obtenir de l'USDC de test

1. Ouvrir https://faucet.circle.com, choisir **Stellar Testnet** comme réseau et **USDC** comme jeton.
2. Coller l'adresse `G…` publique de chaque compte, demander les fonds (10 USDC chacun). Une seule demande par adresse toutes les 24 h.
3. Vérifier le solde :

```
stellar contract invoke --id CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA --source-account usdc-awa --network testnet -- balance --id <adresse G… d'Awa>
```

Le résultat est en unités de base (`100000000` = 10 USDC).

## 4. Cycle de tontine (3 membres, 3 tours)

Variables PowerShell pour raccourcir :

```
$T = "CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT"
$USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"
$A = stellar keys address usdc-awa
$B = stellar keys address usdc-binta
$C = stellar keys address usdc-cheikh
```

Chaque commande est une transaction : **notez le hash** affiché (« Signing transaction: … » puis lien explorateur). Cotisation de l'exemple : 1 USDC (`10000000`), période 60 s, grâce 30 s, caution = 1 cotisation.

```
# Création par Awa (dépose sa caution) — renvoie l'identifiant du cercle, noté $ID ci-dessous
stellar contract invoke --id $T --source-account usdc-awa --network testnet -- create_circle --creator $A --token $USDC --contribution 10000000 --max_members 3 --period 60 --grace 30 --guarantee_mult 1 --order_mode 0
$ID = <nombre renvoyé>

# Adhésions
stellar contract invoke --id $T --source-account usdc-binta --network testnet -- join --circle_id $ID --member $B
stellar contract invoke --id $T --source-account usdc-cheikh --network testnet -- join --circle_id $ID --member $C

# Démarrage (par un membre)
stellar contract invoke --id $T --source-account usdc-awa --network testnet -- start --circle_id $ID --caller $A

# Tour 1 (bénéficiaire : Awa) : les trois cotisent puis n'importe qui clôt
stellar contract invoke --id $T --source-account usdc-awa --network testnet -- contribute --circle_id $ID --member $A
stellar contract invoke --id $T --source-account usdc-binta --network testnet -- contribute --circle_id $ID --member $B
stellar contract invoke --id $T --source-account usdc-cheikh --network testnet -- contribute --circle_id $ID --member $C
stellar contract invoke --id $T --source-account usdc-binta --network testnet -- settle_round --circle_id $ID
```

Répétez les trois `contribute` puis `settle_round` pour les tours 2 (bénéficiaire Binta) et 3 (bénéficiaire Cheikh). Après le tour 3, le cercle est `Completed` ; chacun retire :

```
stellar contract invoke --id $T --source-account usdc-awa --network testnet -- claim --circle_id $ID --member $A
stellar contract invoke --id $T --source-account usdc-binta --network testnet -- claim --circle_id $ID --member $B
stellar contract invoke --id $T --source-account usdc-cheikh --network testnet -- claim --circle_id $ID --member $C
```

Chaque `claim` renvoie le montant retiré (ici `40000000` = 4 USDC : cagnotte de 3 + caution de 1).

### Variante : montrer un défaut couvert par la caution

Au tour 1, ne faites **pas** cotiser Cheikh. Attendez 90 s après le démarrage (période + grâce), puis `settle_round` : le contrat prélève la caution de Cheikh pour compléter la cagnotte. Vérifiez le compteur public :

```
stellar contract invoke --id $T --source-account usdc-awa --network testnet -- get_member --circle_id $ID --member $C
```

→ `"defaults": 1`, `"guarantee": "0"`.

### Lectures utiles

```
stellar contract invoke --id $T --source-account usdc-awa --network testnet -- get_circle --circle_id $ID
stellar contract invoke --id $T --source-account usdc-awa --network testnet -- get_round_status --circle_id $ID
```

`get_round_status` répond `NotActive` (erreur n°7) une fois le cercle terminé : lisez alors `get_circle`.

## 5. Contrôles et preuves

- Pour chaque hash : ouvrir `https://stellar.expert/explorer/testnet/tx/<hash>` et vérifier « Success ».
- Comparer les soldes USDC avant/après (étape 3) : chaque membre doit retrouver son solde de départ (cagnotte reçue = cotisations versées + caution) ; le contrat doit revenir à 0 USDC.
- Consigner dans `docs/DEPLOYMENTS.md` : date, identifiant du cercle, adresses publiques, liste des hashes, résultat.

## 6. Pièges connus

- **« trustline entry is missing »** : un compte n'a pas sa trustline USDC (étape 2).
- **« insufficient balance »** : il faut au moins caution + cotisations (ici 4 USDC) sur chaque compte.
- **Erreur de contrat `#n`** : voir la table des 19 codes d'erreur dans `PROGRESS.md` (section « Interface gelée »). Exemples : `#16` = tour pas terminé, `#14` = déjà payé, `#10` = déjà membre.
- **Faucet** : si la limite de 24 h est atteinte, utilisez une autre adresse ou attendez ; ne contournez pas la limite.
- **L'USDC de Circle est un actif régulé** : son émetteur peut geler un compte ou récupérer des fonds (`clawback`). C'est une limite connue de la confiance dans le jeton (à écrire dans le README) ; le DUSD de démo est émis sans ces drapeaux.
- La CLI affiche un avertissement `dotenv_parent_resolution` sans conséquence ; pour le masquer, ajoutez `[settings]` / `dotenv_parent_resolution = false` dans `~/.config/stellar/config.toml`.
