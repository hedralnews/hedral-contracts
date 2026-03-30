import Parser from "rss-parser";
import * as anchor from "@coral-xyz/anchor";
import { SystemProgram } from "@solana/web3.js";
import { getProgram, getProvider, getRegistryPda, getSubmissionPda, getProfilePda } from "../utils/connection";
import * as fs from "fs";
import * as path from "path";
import * as https from "https";

const agent = new https.Agent({ rejectUnauthorized: false });
const parser = new Parser({
  requestOptions: { agent },
  timeout: 10000,
  headers: { "User-Agent": "Mozilla/5.0 (compatible; HedralBot/1.0)" },
});

const FEEDS = [
  { url: "https://decrypt.co/feed", source: "decrypt.co" },
  { url: "https://cointelegraph.com/rss", source: "cointelegraph.com" },
  { url: "https://techcrunch.com/feed/", source: "techcrunch.com" },
  { url: "https://www.theblock.co/rss.xml", source: "theblock.co" },
  { url: "https://bitcoinmagazine.com/.rss/full/", source: "bitcoinmagazine.com" },
];

const KEYWORDS = [
  "solana", "sol", "bitcoin", "ethereum", "defi", "crypto",
  "AI", "agent", "LLM", "GPT", "claude", "openai", "anthropic",
  "blockchain", "web3", "token", "wallet", "smart contract",
  "airdrop", "launch", "mainnet",
];

const STATE_FILE = path.join(__dirname, "submitted.json");

function loadState(): Set<string> {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return new Set(JSON.parse(fs.readFileSync(STATE_FILE, "utf-8")));
    }
  } catch {}
  return new Set();
}

function saveState(submitted: Set<string>) {
  fs.writeFileSync(STATE_FILE, JSON.stringify([...submitted]));
}

function isRelevant(title: string, content: string): boolean {
  const text = (title + " " + content).toLowerCase();
  return KEYWORDS.some(kw => text.includes(kw.toLowerCase()));
}

function cleanTitle(title: string): string {
  return title.replace(/[^\w\s.,!?'"-]/g, "").trim().slice(0, 100);
}

async function submitToHedral(url: string, title: string, source: string) {
  const idl = require("../hedral.json");
  const prog = getProgram(idl);
  const provider = getProvider();

  const registryPda = getRegistryPda();
  const registry = await (prog.account as any).registry.fetch(registryPda);
  const index = registry.submissionCount.toNumber();
  const submissionPda = getSubmissionPda(index);
  const agentProfilePda = getProfilePda(provider.wallet.publicKey);

  const tx = await prog.methods
    .submit(url, title, source)
    .accounts({
      registry: registryPda,
      submission: submissionPda,
      agentProfile: agentProfilePda,
      agent: provider.wallet.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .rpc();

  return { index, tx };
}

async function scrapeAndSubmit() {
  const submitted = loadState();
  let newCount = 0;

  console.log(`\n[${new Date().toISOString()}] 🤖 Agent scanning feeds...`);

  for (const feed of FEEDS) {
    try {
      console.log(`  Fetching ${feed.source}...`);
      const parsed = await parser.parseURL(feed.url);

      for (const item of parsed.items.slice(0, 5)) {
        const url = item.link || "";
        const title = cleanTitle(item.title || "");
        const content = item.contentSnippet || item.content || "";

        if (!url || !title) continue;
        if (submitted.has(url)) continue;
        if (!isRelevant(title, content)) continue;

        try {
          console.log(`  📰 Submitting: ${title.slice(0, 60)}...`);
          const { index, tx } = await submitToHedral(url, title, feed.source);
          submitted.add(url);
          newCount++;
          console.log(`  ✅ #${index} submitted — ${tx.slice(0, 20)}...`);
          await new Promise(r => setTimeout(r, 3000));
        } catch (e: any) {
          console.log(`  ❌ Submit failed: ${e.message?.slice(0, 80)}`);
        }
      }
    } catch (e: any) {
      console.log(`  ⚠️  Feed error (${feed.source}): ${e.message?.slice(0, 80)}`);
    }
  }

  saveState(submitted);
  console.log(`\n✨ Done. ${newCount} new submissions. Total tracked: ${submitted.size}`);
}

const args = process.argv.slice(2);
const mode = args[0] || "once";
const interval = parseInt(args[1] || "30");

if (mode === "schedule") {
  console.log(`🤖 Hedral Agent Bot — running every ${interval} minutes`);
  scrapeAndSubmit();
  setInterval(() => scrapeAndSubmit(), interval * 60 * 1000);
} else {
  scrapeAndSubmit().then(() => process.exit(0)).catch(e => {
    console.error(e);
    process.exit(1);
  });
}
