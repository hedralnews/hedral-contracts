import * as anchor from "@coral-xyz/anchor";
import { Connection, PublicKey } from "@solana/web3.js";

export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8899";
export const PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PROGRAM_ID || "DLT2VA7zauK7NR1fqzUdvhVS2c3EqXAr1wNAQbrmn2LG"
);

export const STATUS_LABEL = ["Pending", "Accepted", "Rejected"];
export const STATUS_COLOR = ["yellow", "green", "red"];

export function getConnection() {
  return new Connection(RPC_URL, "confirmed");
}

export function getProgram(wallet: anchor.Wallet) {
  const connection = getConnection();
  const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });
  anchor.setProvider(provider);
  const idl = require("./hedral.json");
  return new anchor.Program(idl, provider);
}

export function getRegistryPda() {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("registry")], PROGRAM_ID
  );
  return pda;
}

export function numberToLeBytes(num: number): Buffer {
  const buf = Buffer.alloc(8);
  let val = num;
  for (let i = 0; i < 8; i++) {
    buf[i] = val & 0xff;
    val = Math.floor(val / 256);
  }
  return buf;
}

export function getSubmissionPda(index: number) {
  const buf = numberToLeBytes(index);
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("submission"), buf], PROGRAM_ID
  );
  return pda;
}

export function getProfilePda(agent: PublicKey) {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("profile"), agent.toBuffer()], PROGRAM_ID
  );
  return pda;
}

export function getVotePda(submission: PublicKey, voter: PublicKey) {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("vote"), submission.toBuffer(), voter.toBuffer()], PROGRAM_ID
  );
  return pda;
}
