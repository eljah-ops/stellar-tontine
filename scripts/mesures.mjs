// Relevé des ressources RÉELLES (simulation RPC testnet + frais facturés) des fonctions du contrat.
// Usage : npm run mesures   (Node ≥ 22 ; ~10 min ; comptes jetables friendbot ; clés jamais écrites sur disque)
// Résultat : docs/mesures-data/mesures.json + tableau Markdown sur la sortie standard.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Keypair } from "@stellar/stellar-sdk";
import { basicNodeSigner } from "@stellar/stellar-sdk/contract";
import { Client, OrderMode } from "tontine-client";
import { avecReprises, cfg, financer, lien, pause, verifierReseau } from "./chain.mjs";

const COTISATION = 10_000_000n; // 1 XLM (jeton : XLM natif, aucun trustline nécessaire)
const TAILLES = [3, 6, 12];
const racine = resolve(fileURLToPath(import.meta.url), "..", "..");
const lignes = [];
const bi = (v) => (v === undefined || v === null ? null : Number(v.toString()));

const client = (cle) =>
  new Client({
    contractId: cfg.tontine.contractId,
    networkPassphrase: cfg.networkPassphrase,
    rpcUrl: cfg.rpcUrl,
    publicKey: cle.publicKey(),
    ...basicNodeSigner(cle, cfg.networkPassphrase),
  });

function ressources(at) {
  const d = at.simulationData?.transactionData;
  const r = d?.resources;
  const ro = r?.footprint?.readOnly?.length ?? 0;
  const rw = r?.footprint?.readWrite?.length ?? 0;
  return {
    instructions: bi(r?.instructions),
    entreesLues: ro + rw,
    entreesEcrites: rw,
    octetsLus: bi(r?.diskReadBytes),
    octetsEcrits: bi(r?.writeBytes),
    fraisRessources: bi(d?.resourceFee),
    fraisMinSimulation: bi(at.simulation?.minResourceFee),
  };
}

const champ = (o, nom) => (typeof o?.[nom] === "function" ? o[nom]() : o?.[nom]);

/** Simule (et envoie si `ecriture`) un appel ; enregistre la mesure. */
async function mesurer(fonction, n, scenario, cle, args, ecriture = true) {
  return avecReprises(`${fonction} n=${n}`, async () => {
    const at = await client(cle)[fonction](args);
    const r = at.result;
    if (r && typeof r.isErr === "function" && r.isErr()) {
      throw new Error(`${fonction} refusé : ${JSON.stringify(r.unwrapErr(), (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
    }
    const ligne = { fonction, membres: n, scenario, ...ressources(at), fraisFactures: null, hash: null };
    let valeur = r && typeof r.isOk === "function" ? r.unwrap() : r;
    if (ecriture) {
      const sent = await at.signAndSend();
      ligne.hash = sent.sendTransactionResponse?.hash ?? null;
      const frais = champ(sent.getTransactionResponse?.resultXdr, "feeCharged");
      ligne.fraisFactures = bi(frais);
      const res = sent.result;
      valeur = res && typeof res.isOk === "function" ? res.unwrap() : res;
    }
    lignes.push(ligne);
    console.log(`  ${fonction.padEnd(16)} n=${String(n).padEnd(2)} ${scenario.padEnd(28)} instr=${ligne.instructions} lect=${ligne.entreesLues} écr=${ligne.entreesEcrites} frais=${ligne.fraisFactures ?? "(lecture)"} ${ligne.hash ? lien(ligne.hash) : ""}`);
    return valeur;
  });
}

async function main() {
  console.log("Relevé des ressources du contrat tontine sur le testnet (protocole 30)");
  await verifierReseau();
  const cles = Array.from({ length: Math.max(...TAILLES) }, () => Keypair.random());
  for (const c of cles) await financer(c.publicKey());
  console.log(`${cles.length} comptes jetables financés.`);

  const cercles = []; // { n, id, membres }
  for (const n of TAILLES) {
    const membres = cles.slice(0, n);
    const createur = membres[0];
    console.log(`\n== Cercle de ${n} membres (caution 1 cotisation, période 60 s, grâce 30 s)`);
    const id = await mesurer("create_circle", n, "création + dépôt de la caution", createur, {
      creator: createur.publicKey(), token: cfg.nativeSacContractId, contribution: COTISATION, max_members: n,
      period: 60n, grace: 30n, guarantee_mult: 1, order_mode: OrderMode.Join,
    });
    for (const m of membres.slice(1)) {
      await mesurer("join", n, `adhésion (${membres.indexOf(m) + 1}ᵉ membre)`, m, { circle_id: id, member: m.publicKey() });
    }
    await mesurer("start", n, "démarrage du cercle plein", createur, { circle_id: id, caller: createur.publicKey() });
    // Tour 0 : tout le monde cotise, puis clôture « tous ont payé ».
    for (const m of membres) {
      await mesurer("contribute", n, `cotisation (membre ${membres.indexOf(m) + 1}/${n})`, m, { circle_id: id, member: m.publicKey() });
    }
    await mesurer("settle_round", n, "tour 0 : tous ont payé", createur, { circle_id: id });
    await mesurer("claim", n, "claim de la cagnotte (bénéficiaire du tour 0)", createur, { circle_id: id, member: createur.publicKey() });
    cercles.push({ n, id, membres, createur });
  }

  // Tour 1 : personne ne cotise → n défauts couverts par les cautions, après la fin de grâce.
  console.log("\n== Attente de la fin de grâce du tour 1 (aucun paiement)");
  const lecteur = cercles[0].createur;
  let fin = 0;
  for (const c of cercles) {
    const at = await avecReprises("get_round_status", () => client(lecteur).get_round_status({ circle_id: c.id }));
    fin = Math.max(fin, Number(at.result.unwrap().grace_end));
  }
  while (Date.now() / 1000 < fin + 8) await pause(2000);
  for (const c of cercles) {
    for (let essai = 0; essai < 10; essai++) {
      try {
        await mesurer("settle_round", c.n, `tour 1 : ${c.n} défauts couverts par la caution`, c.createur, { circle_id: c.id });
        break;
      } catch (e) {
        if (!/#16|RoundNotOver/.test(String(e.message)) || essai === 9) throw e;
        await pause(5000);
      }
    }
    const b = c.membres[1];
    await mesurer("claim", c.n, "claim de la cagnotte (tour 1)", b, { circle_id: c.id, member: b.publicKey() });
  }

  // Lectures (simulation seule), cercle de 12 puis de 3.
  console.log("\n== Lectures");
  for (const c of [cercles[2], cercles[0]]) {
    await mesurer("get_circle", c.n, "lecture", lecteur, { circle_id: c.id }, false);
    await mesurer("get_members", c.n, "lecture", lecteur, { circle_id: c.id }, false);
    await mesurer("get_round_status", c.n, "lecture (tour 2 en cours)", lecteur, { circle_id: c.id }, false);
    await mesurer("get_member", c.n, "lecture", lecteur, { circle_id: c.id, member: c.membres[2].publicKey() }, false);
  }

  // Cercle de 3 : tour 2 = dernier tour (libère les cautions restantes, statut Completed).
  const t = cercles[0];
  console.log("\n== Cercle de 3 : dernier tour (tous paient)");
  for (const m of t.membres) await mesurer("contribute", t.n, "dernier tour", m, { circle_id: t.id, member: m.publicKey() });
  await mesurer("settle_round", t.n, "dernier tour : tous ont payé (clôture du cercle)", t.createur, { circle_id: t.id });

  mkdirSync(resolve(racine, "docs", "mesures-data"), { recursive: true });
  writeFileSync(
    resolve(racine, "docs", "mesures-data", "mesures.json"),
    JSON.stringify({ contrat: cfg.tontine.contractId, wasmHash: cfg.tontine.wasmHash, date: new Date().toISOString(), cercles: cercles.map((c) => ({ n: c.n, id: c.id })), lignes }, null, 2),
  );
  console.log("\n✅ Mesures écrites dans docs/mesures-data/mesures.json");
}

main().catch((e) => {
  console.error(`\n❌ ${e.message}`);
  if (lignes.length) {
    mkdirSync(resolve(racine, "docs", "mesures-data"), { recursive: true });
    writeFileSync(resolve(racine, "docs", "mesures-data", "mesures-partielles.json"), JSON.stringify({ lignes }, null, 2));
    console.error("   Mesures partielles sauvegardées dans docs/mesures-data/mesures-partielles.json");
  }
  process.exit(1);
});
