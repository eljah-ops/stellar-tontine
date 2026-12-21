# tontine-client

Client TypeScript du contrat de tontine Soroban, **généré** à partir du Wasm du contrat
(`contracts/tontine`). L'interface correspond à la section « Interface gelée » de `PROGRESS.md`.

## Régénérer

Depuis la racine du dépôt (nécessite Rust, la cible `wasm32v1-none` et la CLI Stellar 30.x) :

```
npm run bindings
```

La commande compile le contrat (`stellar contract build`), appelle
`stellar contract bindings typescript --wasm …` dans un dossier temporaire et ne recopie que
`src/index.ts` : `package.json`, `tsconfig.json` et ce README restent ceux du dépôt (versions
épinglées, ex. `@stellar/stellar-sdk` 17.4.0). Ne modifiez jamais `src/index.ts` à la main.
Toute modification du contrat qui change l'interface impose de relancer la commande et de
committer le nouveau `src/index.ts`.

## Construire

```
npm install        # à la racine
npm run build:client
```

## Utiliser

```ts
import { Client } from "tontine-client";
import deployments from "../deployments/testnet.json";

const client = new Client({
  contractId: deployments.tontine.contractId,
  networkPassphrase: deployments.networkPassphrase,
  rpcUrl: deployments.rpcUrl,
  publicKey: monAdresse,
  signTransaction, // fournie par le portefeuille
});
const tx = await client.get_circle({ circle_id: 0 });
console.log(tx.result); // Result<Circle> (lecture : simulation seule)
```

Les écritures retournent une `AssembledTransaction` : appeler `await tx.signAndSend()`.
Montants `i128` en `bigint` (unités de base, 7 décimales), durées en secondes (`bigint` pour `u64`).
`OrderMode.Join` vaut `0`.
