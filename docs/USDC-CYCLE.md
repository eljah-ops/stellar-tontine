# Cycle complet avec le vrai USDC testnet (Circle)

`npm run usdc-cycle` joue un cercle de 3 membres avec l'**USDC de test de Circle** (pas le DUSD de démo) sur le contrat déployé, et affiche chaque hash avec son lien explorateur. C'est la preuve que le contrat fonctionne avec un actif réel du testnet, à fournir dans `docs/DEPLOYMENTS.md` / au dossier de soumission.

> **Testnet uniquement.** La clé du compte A ne doit jamais être écrite dans le dépôt, un fichier, un chat ou une PR : le script la lit seulement dans la variable d'environnement `USDC_A_SECRET`, et ne l'écrit ni ne l'affiche jamais.

## Valeurs

| Élément | Valeur |
|---|---|
| Contrat tontine | `CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT` (`deployments/testnet.json`) |
| Émetteur USDC testnet (Circle) | `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` |
| SAC de l'USDC testnet | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Unités | 7 décimales (1 USDC = 10 000 000) |
| Faucet Circle | https://faucet.circle.com, réseau « Stellar Testnet » : 10 USDC par demande et par 24 h |

## Prérequis (à faire une fois, par un humain)

1. **Compte A** : un compte testnet financé en XLM (friendbot) et sa clé secrète. Avec la CLI Stellar :
   ```
   stellar keys generate usdc-a --network testnet --fund
   stellar keys address usdc-a
   ```
2. **Ligne de confiance USDC** sur A :
   ```
   stellar tx new change-trust --line USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5 --source-account usdc-a --network testnet
   ```
3. **USDC de la faucet** : sur https://faucet.circle.com, choisir « Stellar Testnet », USDC, coller l'adresse `G…` de A (10 USDC, une demande par 24 h et par adresse).
4. `npm install` à la racine du dépôt (Node ≥ 22).

## Lancer

PowerShell (la clé reste dans la session, jamais dans un fichier) :

```
$env:USDC_A_SECRET = (stellar keys show usdc-a)
npm run usdc-cycle -- --verifier   # contrôle des prérequis, n'envoie rien
npm run usdc-cycle                 # cycle complet (~4 min)
Remove-Item Env:USDC_A_SECRET
```

Bash : `USDC_A_SECRET="$(stellar keys show usdc-a)" npm run usdc-cycle`.

Le script **refuse de démarrer, avec un message clair et sans rien envoyer**, si : la variable est absente ou invalide, le compte A n'existe pas, il n'a pas de ligne de confiance USDC, ou son solde USDC est inférieur au besoin (6 USDC ; la faucet en donne 10).

## Ce que fait le script

1. Contrôle le solde USDC de A.
2. Crée B et C (comptes jetables, friendbot), pose leur ligne de confiance USDC, et A leur envoie 2 USDC chacun (budget calculé : A et B ont besoin au plus de 2,0 USDC chacun — caution 0,5 + 3 cotisations de 0,5 —, C de 1,5 ; A garde donc au moins 6 USDC sur les 10).
3. Crée le cercle n°N (3 membres, cotisation **0,5 USDC**, caution 1 cotisation, période 60 s, grâce 30 s), B et C rejoignent, A démarre.
4. **Tour 1** : A et B cotisent, **C fait volontairement défaut** ; après la fin de la grâce, B clôt le tour (sans permission) : la caution de C couvre sa part (compteur public de défauts de C = 1, caution restante 0). **Tours 2 et 3** : tous cotisent, clôture.
5. Chacun fait `claim` (cagnotte + caution restante).
6. Affiche les soldes **avant / après** et **vérifie la conservation des fonds** (total identique avant et après, solde du contrat à 0 : le script échoue sinon).
7. B et C renvoient leur USDC à A (comptes jetables) ; le solde final de A est comparé à son solde initial.

Comme dans `npm run demo`, les erreurs réseau transitoires du testnet sont réessayées (6 essais), puis le script s'arrête avec un message explicite. Il n'écrit rien sur disque.

## Contrôles effectués sans USDC réel

- Sans `USDC_A_SECRET`, avec une clé invalide, avec un argument inconnu, avec un compte inexistant, un compte sans ligne de confiance, un compte à solde nul : messages clairs, code de sortie 1 (testé sur le testnet).
- Répétition complète du script avec un **faux jeton « USDC » jetable** (variables `USDC_EMETTEUR` et `USDC_SAC`, réservées à ces essais : le script affiche alors un avertissement). Cette répétition vérifie la logique du script, **pas** la compatibilité avec l'USDC de Circle.

## Résultat avec le vrai USDC

> À compléter après l'exécution (hashes, date, solde avant/après). **Pas encore exécuté** : il faut d'abord l'USDC de la faucet Circle, qui demande un humain.

## Limites honnêtes

- L'USDC de Circle est un actif régulé : son émetteur peut geler un compte ou récupérer des fonds (`clawback`). Ce cycle ne l'exerce pas.
- Le compte A est un compte de test dont la clé a transité par une variable d'environnement de la session : ne pas le réutiliser pour autre chose.
- Un cercle laissé en cours après une interruption reste sur le contrat (les cautions y sont déposées) : relancer le script crée un nouveau cercle ; les fonds d'un cercle interrompu peuvent être repris par ses membres avec `claim` quand c'est possible.
