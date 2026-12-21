// Affiche le TTL réel (en jours) du contrat, de son Wasm, du SAC DUSD et des cercles.
// Usage : npm run ttl [-- 0 1 3]   (identifiants de cercles ; défaut : tous)
import { Address, xdr } from "@stellar/stellar-sdk";
import { cfg, server, verifierReseau } from "./chain.mjs";

const SECONDES_PAR_LEDGER = 5; // approximation (≈ 5 s par ledger)
const jours = (ledgers) => (ledgers * SECONDES_PAR_LEDGER) / 86400;

const cleInstance = (id) =>
  xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(id).toScAddress(),
    key: xdr.ScVal.scvLedgerKeyContractInstance(),
    durability: xdr.ContractDataDurability.persistent,
  }));
const cleCode = (hashHex) => xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: Buffer.from(hashHex, "hex") }));
const cleStockage = (id, ...elements) =>
  xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(id).toScAddress(),
    key: xdr.ScVal.scvVec(elements),
    durability: xdr.ContractDataDurability.persistent,
  }));
const sym = (s) => xdr.ScVal.scvSymbol(s);
const u32 = (n) => xdr.ScVal.scvU32(n);

await verifierReseau();
const { sequence } = await server.getLatestLedger();
const demandes = [
  ["Contrat tontine (instance)", cleInstance(cfg.tontine.contractId)],
  ["Contrat tontine (code Wasm)", cleCode(cfg.tontine.wasmHash)],
  ["SAC DUSD permanent (instance)", cleInstance(cfg.dusd.sacContractId)],
];
let ids = process.argv.slice(2).map(Number).filter((n) => !Number.isNaN(n));
if (!ids.length) {
  ids = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
}
for (const id of ids) {
  demandes.push([`Cercle ${id} (Circle)`, cleStockage(cfg.tontine.contractId, sym("Circle"), u32(id))]);
  demandes.push([`Cercle ${id} (Members)`, cleStockage(cfg.tontine.contractId, sym("Members"), u32(id))]);
}
const rep = await server.getLedgerEntries(...demandes.map((d) => d[1]));
console.log(`Ledger courant : ${sequence} ; plafond réseau du TTL : 3 110 400 ledgers (≈ ${jours(3110400).toFixed(0)} j)`);
const trouves = new Map(rep.entries.map((e) => [e.key.toXDR("base64"), e]));
for (const [nom, cle] of demandes) {
  const e = trouves.get(cle.toXDR("base64"));
  if (!e) { console.log(`${nom.padEnd(34)} absent (inexistant ou archivé)`); continue; }
  const reste = e.liveUntilLedgerSeq - sequence;
  console.log(`${nom.padEnd(34)} vit jusqu'au ledger ${e.liveUntilLedgerSeq} : ${reste} ledgers ≈ ${jours(reste).toFixed(1)} jours`);
}
