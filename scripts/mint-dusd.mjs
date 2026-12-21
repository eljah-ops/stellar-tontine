// Émet du DUSD (jeton de démo permanent) vers une adresse : `npm run mint-dusd -- <G…> [montant]`.
// La clé de l'émetteur n'est PAS dans le dépôt : DUSD_ISSUER_SECRET=S… npm run mint-dusd -- G… 100
import { Keypair } from "@stellar/stellar-sdk";
import { actif, avecReprises, cfg, dusd, emettre, lien, UNITE, verifierReseau } from "./chain.mjs";

const [destination, montant = "100"] = process.argv.slice(2);
const secret = process.env.DUSD_ISSUER_SECRET;
if (!destination || !secret) {
  console.error("Usage : DUSD_ISSUER_SECRET=S… npm run mint-dusd -- <adresse G…> [montant en DUSD, défaut 100]");
  process.exit(1);
}
try {
  const emetteur = Keypair.fromSecret(secret);
  if (emetteur.publicKey() !== cfg.dusd.issuer) throw new Error("cette clé n'est pas celle de l'émetteur DUSD déclaré dans deployments/testnet.json");
  await verifierReseau();
  const a = actif(cfg.dusd.code, cfg.dusd.issuer);
  const hash = await avecReprises("émission", () => emettre(emetteur, destination, a, montant));
  console.log(`✅ ${dusd(BigInt(Math.round(Number(montant) * Number(UNITE))))} envoyés à ${destination}\n   ${lien(hash)}`);
  console.log("   (le destinataire doit avoir une trustline DUSD ; sinon la transaction échoue.)");
} catch (e) {
  console.error(`❌ ${e.message}`);
  process.exit(1);
}
