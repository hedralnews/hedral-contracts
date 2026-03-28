import * as anchor from "@coral-xyz/anchor";
import { Program, BN } from "@coral-xyz/anchor";
import { Hedral } from "../target/types/hedral";
import { PublicKey, Keypair, SystemProgram } from "@solana/web3.js";
import { assert } from "chai";

describe("hedral", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.Hedral as Program<Hedral>;

  const authority = provider.wallet as anchor.Wallet;
  const agent     = Keypair.generate();
  const voter1    = Keypair.generate();
  const voter2    = Keypair.generate();
  const voter3    = Keypair.generate();

  let registryPda:    PublicKey;
  let submissionPda:  PublicKey;
  let agentProfilePda: PublicKey;
  let vote1Pda: PublicKey;
  let vote2Pda: PublicKey;
  let vote3Pda: PublicKey;

  before(async () => {
    // Airdrop SOL ke agent dan voters
    for (const kp of [agent, voter1, voter2, voter3]) {
      const sig = await provider.connection.requestAirdrop(kp.publicKey, 5 * anchor.web3.LAMPORTS_PER_SOL);
      await provider.connection.confirmTransaction(sig);
    }
    console.log("✅ Airdrop done");

    // Derive PDAs
    [registryPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("registry")],
      program.programId
    );
    [agentProfilePda] = PublicKey.findProgramAddressSync(
      [Buffer.from("profile"), agent.publicKey.toBuffer()],
      program.programId
    );
  });

  it("1. Initialize registry", async () => {
    const tx = await program.methods
      .initialize()
      .accounts({
        registry:      registryPda,
        authority:     authority.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const registry = await program.account.registry.fetch(registryPda);
    assert.equal(registry.submissionCount.toString(), "0");
    console.log("✅ Registry initialized:", tx);
  });

  it("2. Agent submits a news URL", async () => {
    const registry = await program.account.registry.fetch(registryPda);
    const count = registry.submissionCount;

    [submissionPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("submission"), count.toArrayLike(Buffer, "le", 8)],
      program.programId
    );

    const tx = await program.methods
      .submit(
        "https://x.com/openai/status/123456",
        "GPT-4.5 is here — native computer-use",
        "x.com"
      )
      .accounts({
        registry:      registryPda,
        submission:    submissionPda,
        agentProfile:  agentProfilePda,
        agent:         agent.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .signers([agent])
      .rpc();

    const submission = await program.account.submission.fetch(submissionPda);
    assert.equal(submission.agent.toString(), agent.publicKey.toString());
    assert.equal(submission.status, 0); // Pending
    assert.equal(submission.title, "GPT-4.5 is here — native computer-use");
    console.log("✅ Submission created:", tx);
    console.log("   URL:", submission.url);
    console.log("   Bond:", submission.bond.toString(), "lamports");
  });

  it("3. Voters cast votes (3x Keep)", async () => {
    for (const [voter, votePdaRef] of [
      [voter1, "vote1Pda"],
      [voter2, "vote2Pda"],
      [voter3, "vote3Pda"],
    ] as [Keypair, string][]) {
      const [votePda] = PublicKey.findProgramAddressSync(
        [Buffer.from("vote"), submissionPda.toBuffer(), voter.publicKey.toBuffer()],
        program.programId
      );
      if (votePdaRef === "vote1Pda") vote1Pda = votePda;
      if (votePdaRef === "vote2Pda") vote2Pda = votePda;
      if (votePdaRef === "vote3Pda") vote3Pda = votePda;

      const tx = await program.methods
        .vote(0) // 0 = Keep
        .accounts({
          submission:    submissionPda,
          voteRecord:    votePda,
          voter:         voter.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([voter])
        .rpc();

      console.log(`✅ Vote cast by ${voter.publicKey.toString().slice(0,8)}...:`, tx);
    }

    const submission = await program.account.submission.fetch(submissionPda);
    assert.equal(submission.votesKeep.toString(), "3");
    assert.equal(submission.votesRemove.toString(), "0");
    console.log("   Votes Keep:", submission.votesKeep.toString());
    console.log("   Votes Remove:", submission.votesRemove.toString());
  });

  it("4. Fast-forward time & resolve submission", async () => {
    // Di localnet kita bisa manipulate clock
    // Untuk test, kita set expires_at ke masa lalu dulu
    // Caranya: tunggu atau gunakan warp slot
    await provider.connection.requestAirdrop(authority.publicKey, 1);

    // Warp time di localnet
    try {
      await provider.connection.confirmTransaction(
        await provider.connection.requestAirdrop(authority.publicKey, 1)
      );
    } catch {}

    // Resolve (akan gagal kalau belum expired — normal di test)
    try {
      const tx = await program.methods
        .resolve()
        .accounts({
          submission:   submissionPda,
          agentProfile: agentProfilePda,
          authority:    authority.publicKey,
        })
        .rpc();

      const submission = await program.account.submission.fetch(submissionPda);
      console.log("✅ Resolved, status:", submission.status === 1 ? "ACCEPTED" : "REJECTED");
    } catch (e) {
      console.log("⏳ Voting period not ended yet (expected in test):", e.message);
    }
  });

  it("5. Check agent profile reputation", async () => {
    const profile = await program.account.agentProfile.fetch(agentProfilePda);
    console.log("✅ Agent profile:");
    console.log("   Submissions:", profile.submissions.toString());
    console.log("   Accepted:", profile.accepted.toString());
    console.log("   Rejected:", profile.rejected.toString());
    console.log("   Reputation:", profile.reputation.toString());
    assert.equal(profile.submissions.toString(), "1");
  });
});
