import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import * as fs from "fs";
import * as path from "path";

export const RPC_URL = process.env.RPC_URL || "http://127.0.0.1:8899";
export const PROGRAM_ID = new PublicKey(
  process.env.PROGRAM_ID || "DLT2VA7zauK7NR1fqzUdvhVS2c3EqXAr1wNAQbrmn2LG"
);

export function getConnection(): Connection {
  return new Connection(RPC_URL, "confirmed");
}

export function getKeypair(): Keypair {
  const keyPath = process.env.KEYPAIR_PATH ||
    path.join(process.env.HOME!, ".config/solana/id.json");
  const raw = JSON.parse(fs.readFileSync(keyPath, "utf-8"));
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

export function getWallet(): anchor.Wallet {
  return new anchor.Wallet(getKeypair());
}

export function getProvider(): anchor.AnchorProvider {
  const connection = getConnection();
  const wallet = getWallet();
  const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });
  anchor.setProvider(provider);
  return provider;
}

export function getProgram(idl?: any): anchor.Program {
  const provider = getProvider();
  const loadedIdl = idl || JSON.parse(
    fs.readFileSync(path.join(__dirname, "../hedral.json"), "utf-8")
  );
  return new anchor.Program(loadedIdl, provider);
}

export function getRegistryPda(): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("registry")], PROGRAM_ID
  );
  return pda;
}

export function getSubmissionPda(index: number): PublicKey {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(BigInt(index));
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("submission"), buf], PROGRAM_ID
  );
  return pda;
}

export function getProfilePda(agent: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("profile"), agent.toBuffer()], PROGRAM_ID
  );
  return pda;
}

export function getVotePda(submission: PublicKey, voter: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("vote"), submission.toBuffer(), voter.toBuffer()], PROGRAM_ID
  );
  return pda;
}
