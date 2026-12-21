import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}





export interface Circle {
  contribution: i128;
  creator: string;
  /**
 * Total cumulé des cotisations non couvertes (cagnottes réduites).
 */
deficit: i128;
  /**
 * Délai de grâce après l'échéance (secondes).
 */
grace: u64;
  guarantee_mult: u32;
  max_members: u32;
  order_mode: OrderMode;
  /**
 * Durée d'un tour avant échéance (secondes).
 */
period: u64;
  /**
 * Tour courant (0-indexé), significatif quand `Active`.
 */
round: u32;
  /**
 * Début du tour courant (timestamp ledger, secondes).
 */
round_start: u64;
  status: Status;
  token: string;
}


export interface Member {
  /**
 * Membre actuellement dans le cercle.
 */
active: boolean;
  /**
 * Montant retirable via `claim`.
 */
claimable: i128;
  /**
 * Compteur public de défauts de paiement.
 */
defaults: u32;
  /**
 * Caution restante détenue par le contrat.
 */
guarantee: i128;
  /**
 * Dernier tour payé + 1 (0 = jamais payé).
 */
paid_round: u32;
}

export enum Status {
  Open = 0,
  Active = 1,
  Completed = 2,
  Cancelled = 3,
}

/**
 * Ordre de passage des bénéficiaires.
 * Une seule variante pour l'instant (le tirage au sort a été retiré) ; l'enum est
 * conservé pour que la signature de `create_circle` et les bindings restent stables.
 */
export enum OrderMode {
  Join = 0,
}


export interface RoundStatus {
  beneficiary: string;
  /**
 * Échéance de paiement (début + période).
 */
deadline: u64;
  /**
 * Fin de la grâce : dernier instant où `contribute` est accepté.
 */
grace_end: u64;
  paid: Array<readonly [string, boolean]>;
  round: u32;
}

/**
 * Erreurs typées du contrat (codes stables, utiles à l'interface).
 */
export const Errors = {
  /**
   * Cercle inexistant.
   */
  1: {message:"CircleNotFound"},
  /**
   * Montant de cotisation nul ou négatif, ou dépassement arithmétique.
   */
  2: {message:"InvalidAmount"},
  /**
   * Nombre de membres hors de 3..=12.
   */
  3: {message:"InvalidMembers"},
  /**
   * Période < 60 s ou > 365 j, ou grâce < 30 s ou > 365 j.
   */
  4: {message:"InvalidPeriod"},
  /**
   * Multiplicateur de caution supérieur à `max_members - 1`.
   */
  5: {message:"InvalidGuarantee"},
  /**
   * Le cercle n'est pas à l'état `Open`.
   */
  6: {message:"NotOpen"},
  /**
   * Le cercle n'est pas à l'état `Active`.
   */
  7: {message:"NotActive"},
  /**
   * Le cercle est complet.
   */
  8: {message:"CircleFull"},
  /**
   * Le cercle n'est pas complet (démarrage impossible).
   */
  9: {message:"CircleNotFull"},
  /**
   * Déjà membre de ce cercle.
   */
  10: {message:"AlreadyMember"},
  /**
   * Pas membre de ce cercle.
   */
  11: {message:"NotMember"},
  /**
   * Le créateur ne peut pas quitter son cercle (il doit l'annuler).
   */
  12: {message:"CreatorCannotLeave"},
  /**
   * Seul le créateur peut effectuer cette action.
   */
  13: {message:"NotCreator"},
  /**
   * Cotisation déjà versée pour ce tour.
   */
  14: {message:"AlreadyPaid"},
  /**
   * Fenêtre de paiement du tour terminée.
   */
  15: {message:"PaymentWindowClosed"},
  /**
   * Le tour n'est pas terminé (échéance + grâce non dépassées et tous n'ont pas payé).
   */
  16: {message:"RoundNotOver"},
  /**
   * Rien à retirer.
   */
  17: {message:"NothingToClaim"},
  /**
   * Caution minimale : `guarantee_mult` doit être au moins 1.
   */
  18: {message:"GuaranteeTooLow"},
  /**
   * Cotisation supérieure au plafond `MAX_CONTRIBUTION`.
   */
  19: {message:"ContributionTooLarge"}
}











export interface Client {
  /**
   * Construct and simulate a join transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Rejoint un cercle ouvert en déposant la caution.
   */
  join: ({circle_id, member}: {circle_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a claim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Retire le solde dû (cagnotte, caution remboursée). Remise à zéro AVANT le transfert.
   */
  claim: ({circle_id, member}: {circle_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a leave transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Quitte un cercle encore ouvert; la caution devient retirable via `claim`.
   */
  leave: ({circle_id, member}: {circle_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a start transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Démarre un cercle plein : fige l'ordre des bénéficiaires et ouvre le tour 0.
   */
  start: ({circle_id, caller}: {circle_id: u32, caller: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a cancel transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Annule un cercle encore ouvert (créateur seulement); toutes les cautions deviennent retirables.
   */
  cancel: ({circle_id}: {circle_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a contribute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Cotise pour le tour en cours (jusqu'à la fin du délai de grâce).
   */
  contribute: ({circle_id, member}: {circle_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a extend_ttl transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Prolonge le TTL d'un cercle (sans permission) pour éviter son archivage.
   */
  extend_ttl: ({circle_id}: {circle_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_circle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_circle: ({circle_id}: {circle_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Circle>>>

  /**
   * Construct and simulate a get_member transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * État d'un membre, dont le compteur public de défauts.
   */
  get_member: ({circle_id, member}: {circle_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Member>>>

  /**
   * Construct and simulate a get_members transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Membres actifs, dans l'ordre d'arrivée (ordre de passage une fois le cercle démarré).
   */
  get_members: ({circle_id}: {circle_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Array<string>>>>

  /**
   * Construct and simulate a circle_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  circle_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a settle_round transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Clôt le tour courant. Sans permission : n'importe qui peut l'appeler dès que
   * tous ont payé, ou une fois échéance + grâce dépassées.
   */
  settle_round: ({circle_id}: {circle_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a create_circle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Crée un cercle `Open`; le créateur le rejoint (et dépose sa caution).
   */
  create_circle: ({creator, token, contribution, max_members, period, grace, guarantee_mult, order_mode}: {creator: string, token: string, contribution: i128, max_members: u32, period: u64, grace: u64, guarantee_mult: u32, order_mode: OrderMode}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a get_round_status transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_round_status: ({circle_id}: {circle_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<RoundStatus>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAAAAADFSZWpvaW50IHVuIGNlcmNsZSBvdXZlcnQgZW4gZMOpcG9zYW50IGxhIGNhdXRpb24uAAAAAAAABGpvaW4AAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAFhSZXRpcmUgbGUgc29sZGUgZMO7IChjYWdub3R0ZSwgY2F1dGlvbiByZW1ib3Vyc8OpZSkuIFJlbWlzZSDDoCB6w6lybyBBVkFOVCBsZSB0cmFuc2ZlcnQuAAAABWNsYWltAAAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAA+kAAAALAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAElRdWl0dGUgdW4gY2VyY2xlIGVuY29yZSBvdXZlcnQ7IGxhIGNhdXRpb24gZGV2aWVudCByZXRpcmFibGUgdmlhIGBjbGFpbWAuAAAAAAAABWxlYXZlAAAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAE9Ew6ltYXJyZSB1biBjZXJjbGUgcGxlaW4gOiBmaWdlIGwnb3JkcmUgZGVzIGLDqW7DqWZpY2lhaXJlcyBldCBvdXZyZSBsZSB0b3VyIDAuAAAAAAVzdGFydAAAAAAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAAAAAAABmNhbGxlcgAAAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAGBBbm51bGUgdW4gY2VyY2xlIGVuY29yZSBvdXZlcnQgKGNyw6lhdGV1ciBzZXVsZW1lbnQpOyB0b3V0ZXMgbGVzIGNhdXRpb25zIGRldmllbm5lbnQgcmV0aXJhYmxlcy4AAAAGY2FuY2VsAAAAAAABAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAENDb3Rpc2UgcG91ciBsZSB0b3VyIGVuIGNvdXJzIChqdXNxdSfDoCBsYSBmaW4gZHUgZMOpbGFpIGRlIGdyw6JjZSkuAAAAAApjb250cmlidXRlAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAElQcm9sb25nZSBsZSBUVEwgZCd1biBjZXJjbGUgKHNhbnMgcGVybWlzc2lvbikgcG91ciDDqXZpdGVyIHNvbiBhcmNoaXZhZ2UuAAAAAAAACmV4dGVuZF90dGwAAAAAAAEAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAKZ2V0X2NpcmNsZQAAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAPpAAAH0AAAAAZDaXJjbGUAAAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAADfDiXRhdCBkJ3VuIG1lbWJyZSwgZG9udCBsZSBjb21wdGV1ciBwdWJsaWMgZGUgZMOpZmF1dHMuAAAAAApnZXRfbWVtYmVyAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAD6QAAB9AAAAAGTWVtYmVyAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAFhNZW1icmVzIGFjdGlmcywgZGFucyBsJ29yZHJlIGQnYXJyaXbDqWUgKG9yZHJlIGRlIHBhc3NhZ2UgdW5lIGZvaXMgbGUgY2VyY2xlIGTDqW1hcnLDqSkuAAAAC2dldF9tZW1iZXJzAAAAAAEAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAD6QAAA+oAAAATAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAMY2lyY2xlX2NvdW50AAAAAAAAAAEAAAAE",
        "AAAAAAAAAItDbMO0dCBsZSB0b3VyIGNvdXJhbnQuIFNhbnMgcGVybWlzc2lvbiA6IG4naW1wb3J0ZSBxdWkgcGV1dCBsJ2FwcGVsZXIgZMOocyBxdWUKdG91cyBvbnQgcGF5w6ksIG91IHVuZSBmb2lzIMOpY2jDqWFuY2UgKyBncsOiY2UgZMOpcGFzc8OpZXMuAAAAAAxzZXR0bGVfcm91bmQAAAABAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAEhDcsOpZSB1biBjZXJjbGUgYE9wZW5gOyBsZSBjcsOpYXRldXIgbGUgcmVqb2ludCAoZXQgZMOpcG9zZSBzYSBjYXV0aW9uKS4AAAANY3JlYXRlX2NpcmNsZQAAAAAAAAgAAAAAAAAAB2NyZWF0b3IAAAAAEwAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAAAAAAxjb250cmlidXRpb24AAAALAAAAAAAAAAttYXhfbWVtYmVycwAAAAAEAAAAAAAAAAZwZXJpb2QAAAAAAAYAAAAAAAAABWdyYWNlAAAAAAAABgAAAAAAAAAOZ3VhcmFudGVlX211bHQAAAAAAAQAAAAAAAAACm9yZGVyX21vZGUAAAAAB9AAAAAJT3JkZXJNb2RlAAAAAAAAAQAAA+kAAAAEAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAQZ2V0X3JvdW5kX3N0YXR1cwAAAAEAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAD6QAAB9AAAAALUm91bmRTdGF0dXMAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAQAAAAAAAAAAAAAABkNpcmNsZQAAAAAADAAAAAAAAAAMY29udHJpYnV0aW9uAAAACwAAAAAAAAAHY3JlYXRvcgAAAAATAAAAQlRvdGFsIGN1bXVsw6kgZGVzIGNvdGlzYXRpb25zIG5vbiBjb3V2ZXJ0ZXMgKGNhZ25vdHRlcyByw6lkdWl0ZXMpLgAAAAAAB2RlZmljaXQAAAAACwAAADBEw6lsYWkgZGUgZ3LDomNlIGFwcsOocyBsJ8OpY2jDqWFuY2UgKHNlY29uZGVzKS4AAAAFZ3JhY2UAAAAAAAAGAAAAAAAAAA5ndWFyYW50ZWVfbXVsdAAAAAAABAAAAAAAAAALbWF4X21lbWJlcnMAAAAABAAAAAAAAAAKb3JkZXJfbW9kZQAAAAAH0AAAAAlPcmRlck1vZGUAAAAAAAAtRHVyw6llIGQndW4gdG91ciBhdmFudCDDqWNow6lhbmNlIChzZWNvbmRlcykuAAAAAAAABnBlcmlvZAAAAAAABgAAADZUb3VyIGNvdXJhbnQgKDAtaW5kZXjDqSksIHNpZ25pZmljYXRpZiBxdWFuZCBgQWN0aXZlYC4AAAAAAAVyb3VuZAAAAAAAAAQAAAA0RMOpYnV0IGR1IHRvdXIgY291cmFudCAodGltZXN0YW1wIGxlZGdlciwgc2Vjb25kZXMpLgAAAAtyb3VuZF9zdGFydAAAAAAGAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAAGU3RhdHVzAAAAAAAAAAAABXRva2VuAAAAAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAABk1lbWJlcgAAAAAABQAAACNNZW1icmUgYWN0dWVsbGVtZW50IGRhbnMgbGUgY2VyY2xlLgAAAAAGYWN0aXZlAAAAAAABAAAAHk1vbnRhbnQgcmV0aXJhYmxlIHZpYSBgY2xhaW1gLgAAAAAACWNsYWltYWJsZQAAAAAAAAsAAAAoQ29tcHRldXIgcHVibGljIGRlIGTDqWZhdXRzIGRlIHBhaWVtZW50LgAAAAhkZWZhdWx0cwAAAAQAAAApQ2F1dGlvbiByZXN0YW50ZSBkw6l0ZW51ZSBwYXIgbGUgY29udHJhdC4AAAAAAAAJZ3VhcmFudGVlAAAAAAAACwAAACpEZXJuaWVyIHRvdXIgcGF5w6kgKyAxICgwID0gamFtYWlzIHBhecOpKS4AAAAAAApwYWlkX3JvdW5kAAAAAAAE",
        "AAAAAwAAAAAAAAAAAAAABlN0YXR1cwAAAAAABAAAAAAAAAAET3BlbgAAAAAAAAAAAAAABkFjdGl2ZQAAAAAAAQAAAAAAAAAJQ29tcGxldGVkAAAAAAAAAgAAAAAAAAAJQ2FuY2VsbGVkAAAAAAAAAw==",
        "AAAAAwAAAMxPcmRyZSBkZSBwYXNzYWdlIGRlcyBiw6luw6lmaWNpYWlyZXMuClVuZSBzZXVsZSB2YXJpYW50ZSBwb3VyIGwnaW5zdGFudCAobGUgdGlyYWdlIGF1IHNvcnQgYSDDqXTDqSByZXRpcsOpKSA7IGwnZW51bSBlc3QKY29uc2VydsOpIHBvdXIgcXVlIGxhIHNpZ25hdHVyZSBkZSBgY3JlYXRlX2NpcmNsZWAgZXQgbGVzIGJpbmRpbmdzIHJlc3RlbnQgc3RhYmxlcy4AAAAAAAAACU9yZGVyTW9kZQAAAAAAAAEAAAAwT3JkcmUgZCdhcnJpdsOpZSBkYW5zIGxlIGNlcmNsZSAoZMOpdGVybWluaXN0ZSkuAAAABEpvaW4AAAAA",
        "AAAAAQAAAAAAAAAAAAAAC1JvdW5kU3RhdHVzAAAAAAUAAAAAAAAAC2JlbmVmaWNpYXJ5AAAAABMAAAArw4ljaMOpYW5jZSBkZSBwYWllbWVudCAoZMOpYnV0ICsgcMOpcmlvZGUpLgAAAAAIZGVhZGxpbmUAAAAGAAAAQUZpbiBkZSBsYSBncsOiY2UgOiBkZXJuaWVyIGluc3RhbnQgb8O5IGBjb250cmlidXRlYCBlc3QgYWNjZXB0w6kuAAAAAAAACWdyYWNlX2VuZAAAAAAAAAYAAAAAAAAABHBhaWQAAAPqAAAD7QAAAAIAAAATAAAAAQAAAAAAAAAFcm91bmQAAAAAAAAE",
        "AAAABAAAAEJFcnJldXJzIHR5cMOpZXMgZHUgY29udHJhdCAoY29kZXMgc3RhYmxlcywgdXRpbGVzIMOgIGwnaW50ZXJmYWNlKS4AAAAAAAAAAAAFRXJyb3IAAAAAAAATAAAAEkNlcmNsZSBpbmV4aXN0YW50LgAAAAAADkNpcmNsZU5vdEZvdW5kAAAAAAABAAAARU1vbnRhbnQgZGUgY290aXNhdGlvbiBudWwgb3UgbsOpZ2F0aWYsIG91IGTDqXBhc3NlbWVudCBhcml0aG3DqXRpcXVlLgAAAAAAAA1JbnZhbGlkQW1vdW50AAAAAAAAAgAAACFOb21icmUgZGUgbWVtYnJlcyBob3JzIGRlIDMuLj0xMi4AAAAAAAAOSW52YWxpZE1lbWJlcnMAAAAAAAMAAAA4UMOpcmlvZGUgPCA2MCBzIG91ID4gMzY1IGosIG91IGdyw6JjZSA8IDMwIHMgb3UgPiAzNjUgai4AAAANSW52YWxpZFBlcmlvZAAAAAAAAAQAAAA6TXVsdGlwbGljYXRldXIgZGUgY2F1dGlvbiBzdXDDqXJpZXVyIMOgIGBtYXhfbWVtYmVycyAtIDFgLgAAAAAAEEludmFsaWRHdWFyYW50ZWUAAAAFAAAAJkxlIGNlcmNsZSBuJ2VzdCBwYXMgw6AgbCfDqXRhdCBgT3BlbmAuAAAAAAAHTm90T3BlbgAAAAAGAAAAKExlIGNlcmNsZSBuJ2VzdCBwYXMgw6AgbCfDqXRhdCBgQWN0aXZlYC4AAAAJTm90QWN0aXZlAAAAAAAABwAAABZMZSBjZXJjbGUgZXN0IGNvbXBsZXQuAAAAAAAKQ2lyY2xlRnVsbAAAAAAACAAAADRMZSBjZXJjbGUgbidlc3QgcGFzIGNvbXBsZXQgKGTDqW1hcnJhZ2UgaW1wb3NzaWJsZSkuAAAADUNpcmNsZU5vdEZ1bGwAAAAAAAAJAAAAG0TDqWrDoCBtZW1icmUgZGUgY2UgY2VyY2xlLgAAAAANQWxyZWFkeU1lbWJlcgAAAAAAAAoAAAAYUGFzIG1lbWJyZSBkZSBjZSBjZXJjbGUuAAAACU5vdE1lbWJlcgAAAAAAAAsAAABATGUgY3LDqWF0ZXVyIG5lIHBldXQgcGFzIHF1aXR0ZXIgc29uIGNlcmNsZSAoaWwgZG9pdCBsJ2FubnVsZXIpLgAAABJDcmVhdG9yQ2Fubm90TGVhdmUAAAAAAAwAAAAuU2V1bCBsZSBjcsOpYXRldXIgcGV1dCBlZmZlY3R1ZXIgY2V0dGUgYWN0aW9uLgAAAAAACk5vdENyZWF0b3IAAAAAAA0AAAAnQ290aXNhdGlvbiBkw6lqw6AgdmVyc8OpZSBwb3VyIGNlIHRvdXIuAAAAAAtBbHJlYWR5UGFpZAAAAAAOAAAAJ0ZlbsOqdHJlIGRlIHBhaWVtZW50IGR1IHRvdXIgdGVybWluw6llLgAAAAATUGF5bWVudFdpbmRvd0Nsb3NlZAAAAAAPAAAAWUxlIHRvdXIgbidlc3QgcGFzIHRlcm1pbsOpICjDqWNow6lhbmNlICsgZ3LDomNlIG5vbiBkw6lwYXNzw6llcyBldCB0b3VzIG4nb250IHBhcyBwYXnDqSkuAAAAAAAADFJvdW5kTm90T3ZlcgAAABAAAAAQUmllbiDDoCByZXRpcmVyLgAAAA5Ob3RoaW5nVG9DbGFpbQAAAAAAEQAAADpDYXV0aW9uIG1pbmltYWxlIDogYGd1YXJhbnRlZV9tdWx0YCBkb2l0IMOqdHJlIGF1IG1vaW5zIDEuAAAAAAAPR3VhcmFudGVlVG9vTG93AAAAABIAAAA1Q290aXNhdGlvbiBzdXDDqXJpZXVyZSBhdSBwbGFmb25kIGBNQVhfQ09OVFJJQlVUSU9OYC4AAAAAAAAUQ29udHJpYnV0aW9uVG9vTGFyZ2UAAAAT",
        "AAAABQAAAAAAAAAAAAAABExlZnQAAAABAAAABGxlZnQAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAABkpvaW5lZAAAAAAAAQAAAAZqb2luZWQAAAAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAB0NsYWltZWQAAAAAAQAAAAdjbGFpbWVkAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAB1N0YXJ0ZWQAAAAAAQAAAAdzdGFydGVkAAAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAVvcmRlcgAAAAAAA+oAAAATAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAACUNhbmNlbGxlZAAAAAAAAAEAAAAJY2FuY2VsbGVkAAAAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAC",
        "AAAABQAAAAAAAAAAAAAACUNvbXBsZXRlZAAAAAAAAAEAAAAJY29tcGxldGVkAAAAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAC",
        "AAAABQAAAAAAAAAAAAAACURlZmF1bHRlZAAAAAAAAAEAAAAJZGVmYXVsdGVkAAAAAAAABAAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAAAAAAB2NvdmVyZWQAAAAAAQAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAC0NvbnRyaWJ1dGVkAAAAAAEAAAALY29udHJpYnV0ZWQAAAAABAAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAADFJvdW5kU2V0dGxlZAAAAAEAAAANcm91bmRfc2V0dGxlZAAAAAAAAAQAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAVyb3VuZAAAAAAAAAQAAAAAAAAAAAAAAAtiZW5lZmljaWFyeQAAAAATAAAAAAAAAAAAAAADcG90AAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADUNpcmNsZUNyZWF0ZWQAAAAAAAABAAAADmNpcmNsZV9jcmVhdGVkAAAAAAAFAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAHY3JlYXRvcgAAAAATAAAAAAAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAAAAAAAAAAAMY29udHJpYnV0aW9uAAAACwAAAAAAAAAAAAAAC21heF9tZW1iZXJzAAAAAAQAAAAAAAAAAg==" ]),
      options
    )
  }
  public readonly fromJSON = {
    join: this.txFromJSON<Result<void>>,
        claim: this.txFromJSON<Result<i128>>,
        leave: this.txFromJSON<Result<void>>,
        start: this.txFromJSON<Result<void>>,
        cancel: this.txFromJSON<Result<void>>,
        contribute: this.txFromJSON<Result<void>>,
        extend_ttl: this.txFromJSON<Result<void>>,
        get_circle: this.txFromJSON<Result<Circle>>,
        get_member: this.txFromJSON<Result<Member>>,
        get_members: this.txFromJSON<Result<Array<string>>>,
        circle_count: this.txFromJSON<u32>,
        settle_round: this.txFromJSON<Result<void>>,
        create_circle: this.txFromJSON<Result<u32>>,
        get_round_status: this.txFromJSON<Result<RoundStatus>>
  }
}