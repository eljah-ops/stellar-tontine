// Utilitaires testnet partagés par les scripts (aucune clé n'est jamais écrite sur disque).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";

const racine = resolve(fileURLToPath(import.meta.url), "..", "..");
export const cfg = JSON.parse(readFileSync(resolve(racine, "deployments", "testnet.json"), "utf8"));
export const server = new rpc.Server(cfg.rpcUrl);
export const lien = (hash) => `${cfg.explorerTxUrl}${hash}`;
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export const UNITE = 10_000_000n; // 7 décimales
export const dusd = (n) => `${(Number(n) / Number(UNITE)).toFixed(2)} DUSD`;

export class ErreurReseau extends Error {}

/** Réessaie une opération réseau sujette aux erreurs transitoires du testnet. */
export async function avecReprises(libelle, fn, essais = 6) {
  let derniere;
  for (let i = 1; i <= essais; i++) {
    try {
      return await fn();
    } catch (e) {
      derniere = e;
      const msg = String(e?.message ?? e);
      // Une erreur de contrat (#n) ou d'autorisation est définitive : inutile de réessayer.
      if (/Error\(Contract|Error\(Auth|HostError/.test(msg)) throw e;
      if (i < essais) await pause(4000 * i);
    }
  }
  throw new ErreurReseau(`${libelle} : ${derniere?.message ?? derniere}`);
}

export async function verifierReseau() {
  try {
    const sante = await server.getHealth();
    if (sante.status !== "healthy") throw new Error(`état RPC : ${sante.status}`);
  } catch (e) {
    throw new ErreurReseau(
      `Impossible de joindre le RPC testnet (${cfg.rpcUrl}) : ${e.message}. Vérifiez votre connexion et réessayez.`,
    );
  }
}

export async function financer(adresse) {
  await avecReprises(`friendbot ${adresse}`, async () => {
    const r = await fetch(`${cfg.friendbotUrl}?addr=${encodeURIComponent(adresse)}`);
    if (!r.ok && !(await server.getAccount(adresse).catch(() => null))) {
      throw new Error(`friendbot HTTP ${r.status}`);
    }
  });
  // Attend que le compte soit visible côté RPC.
  await avecReprises(`compte ${adresse}`, () => server.getAccount(adresse), 8);
}

/** Construit, signe et envoie une transaction ; renvoie le hash une fois confirmée. */
export async function envoyer(cle, operations, { soroban = false } = {}) {
  return avecReprises("envoi de transaction", async () => {
    const compte = await server.getAccount(cle.publicKey());
    const b = new TransactionBuilder(compte, { fee: BASE_FEE, networkPassphrase: cfg.networkPassphrase }).setTimeout(120);
    for (const op of operations) b.addOperation(op);
    let tx = b.build();
    if (soroban) tx = await server.prepareTransaction(tx);
    tx.sign(cle);
    const envoi = await server.sendTransaction(tx);
    if (envoi.status === "ERROR") throw new Error(`transaction refusée : ${JSON.stringify(envoi.errorResult ?? envoi)}`);
    const fin = await server.pollTransaction(envoi.hash, { attempts: 30 });
    if (fin.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`transaction ${envoi.hash} en échec (${fin.status})`);
    return envoi.hash;
  });
}

export const actif = (code, emetteur) => new Asset(code, emetteur);

export const trustline = (cle, a) => envoyer(cle, [Operation.changeTrust({ asset: a })]);

export const deployerSac = (cle, a) =>
  envoyer(cle, [Operation.createStellarAssetContract({ asset: a })], { soroban: true });

export const emettre = (emetteur, destinataire, a, montantEnUnites) =>
  envoyer(emetteur, [Operation.payment({ destination: destinataire, asset: a, amount: String(montantEnUnites) })]);

/** Lecture seule : solde d'une adresse pour un jeton SAC (en unités de base). */
export async function solde(sacId, adresse) {
  const compteFictif = new Account(Keypair.random().publicKey(), "0");
  const tx = new TransactionBuilder(compteFictif, { fee: BASE_FEE, networkPassphrase: cfg.networkPassphrase })
    .addOperation(new Contract(sacId).call("balance", new Address(adresse).toScVal()))
    .setTimeout(30)
    .build();
  const sim = await avecReprises(`solde ${adresse}`, () => server.simulateTransaction(tx));
  if (rpc.Api.isSimulationError(sim)) throw new Error(`lecture du solde impossible : ${sim.error}`);
  return BigInt(scValToNative(sim.result.retval));
}
