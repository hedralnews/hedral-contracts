import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const connection = new Connection("http://127.0.0.1:8899", "confirmed");
  const keyPath = path.join(process.env.HOME!, ".config/solana/id.json");
  const raw = JSON.parse(fs.readFileSync(keyPath, "utf-8"));
  const keypair = Keypair.fromSecretKey(Uint8Array.from(raw));
  const wallet = new anchor.Wallet(keypair);
  const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });
  anchor.setProvider(provider);

  const idl = JSON.parse(fs.readFileSync(path.join(__dirname, "hedral.json"), "utf-8"));
  const programId = new PublicKey("DLT2VA7zauK7NR1fqzUdvhVS2c3EqXAr1wNAQbrmn2LG");
  const program = new anchor.Program(idl, provider);

  const [registryPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("registry")],
    programId
  );

  console.log("Initializing registry...");
  const tx = await program.methods
    .initialize()
    .accounts({
      registry: registryPda,
      authority: wallet.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .rpc();

  console.log("✅ Registry initialized:", tx);
}

main().catch(console.error);
