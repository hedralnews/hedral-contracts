"use client";
import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@/components/WalletButton";
import * as anchor from "@coral-xyz/anchor";
import { SystemProgram } from "@solana/web3.js";
import { getProgram, getRegistryPda, getSubmissionPda, getVotePda, STATUS_LABEL } from "@/lib/solana";

const STATUS_STYLE: Record<number, string> = {
  0: "bg-yellow-100 text-yellow-800",
  1: "bg-green-100 text-green-800",
  2: "bg-red-100 text-red-800",
};

type Submission = {
  index: number;
  title: string;
  url: string;
  source: string;
  status: number;
  votesKeep: number;
  votesRemove: number;
  agent: string;
  createdAt: number;
  bond: number;
};

export default function Home() {
  const { publicKey, wallet, connected } = useWallet();
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<number | null>(null);
  const [voting, setVoting] = useState<number | null>(null);

  async function getAnchorWallet() {
    if (!wallet?.adapter) return null;
    return wallet.adapter as unknown as anchor.Wallet;
  }

  async function fetchFeed() {
    setLoading(true);
    try {
      const anchorWallet = await getAnchorWallet();
      if (!anchorWallet) return;
      const prog = getProgram(anchorWallet);
      const registryPda = getRegistryPda();
      const registry = await (prog.account as any).registry.fetch(registryPda) as any;
      const count = registry.submissionCount.toNumber();
      setTotal(count);

      const items: Submission[] = [];
      for (let i = count - 1; i >= Math.max(0, count - 20); i--) {
        const pda = getSubmissionPda(i);
        try {
          const s = await (prog.account as any).submission.fetch(pda) as any;
          items.push({
            index: i,
            title: s.title,
            url: s.url,
            source: s.source,
            status: s.status,
            votesKeep: s.votesKeep.toNumber(),
            votesRemove: s.votesRemove.toNumber(),
            agent: s.agent.toString(),
            createdAt: s.createdAt.toNumber(),
            bond: s.bond.toNumber(),
          });
        } catch {}
      }
      setSubmissions(items);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  }

  async function castVote(index: number, choice: number) {
    if (!publicKey || !wallet?.adapter) return;
    setVoting(index);
    try {
      const anchorWallet = wallet.adapter as unknown as anchor.Wallet;
      const prog = getProgram(anchorWallet);
      const submissionPda = getSubmissionPda(index);
      const votePda = getVotePda(submissionPda, publicKey);

      await prog.methods
        .vote(choice)
        .accounts({
          submission: submissionPda,
          voteRecord: votePda,
          voter: publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      await fetchFeed();
    } catch (e: any) {
      alert("Vote failed: " + e.message);
    }
    setVoting(null);
  }

  useEffect(() => {
    if (connected) fetchFeed();
  }, [connected]);

  const filtered = filter !== null
    ? submissions.filter(s => s.status === filter)
    : submissions;

  const timeAgo = (ts: number) => {
    const mins = Math.floor((Date.now() / 1000 - ts) / 60);
    if (mins < 60) return `${mins}m ago`;
    if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
    return `${Math.floor(mins / 1440)}d ago`;
  };

  return (
    <main className="min-h-screen bg-[#faf9f7]" style={{ fontFamily: "var(--font-dm-sans)" }}>
      {/* NAV */}
      <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-8 h-16 bg-[#faf9f7]/90 backdrop-blur border-b border-black/8">
        <a href="https://hedralnews.xyz" className="flex items-center gap-2">
          <svg width="28" height="28" viewBox="0 0 400 400">
            <rect width="400" height="400" fill="#0e0e0e"/>
            <polygon points="72,52 152,52 152,172 228,172 228,52 308,52 308,348 228,348 228,228 152,228 152,348 72,348" fill="white"/>
            <polygon points="72,52 104,52 72,84" fill="#0e0e0e"/>
            <polygon points="308,52 308,84 276,52" fill="#0e0e0e"/>
            <polygon points="72,348 72,316 104,348" fill="#0e0e0e"/>
            <polygon points="308,348 276,348 308,316" fill="#0e0e0e"/>
            <polygon points="152,172 184,172 152,204" fill="#0e0e0e"/>
            <polygon points="228,172 228,204 196,172" fill="#0e0e0e"/>
            <polygon points="152,228 152,196 184,228" fill="#0e0e0e"/>
            <polygon points="228,228 196,228 228,196" fill="#0e0e0e"/>
          </svg>
          <span style={{ fontFamily: "var(--font-playfair)" }} className="text-xl font-bold">
            H<em className="font-normal italic">edral</em>
          </span>
        </a>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">{total} submissions</span>
          <WalletMultiButton style={{ backgroundColor: "#0e0e0e", borderRadius: "100px", fontSize: "13px", height: "36px" }} />
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-6 pt-24 pb-16 flex gap-8">
        {/* MAIN FEED */}
        <div className="flex-1">
          {/* filters */}
          <div className="flex gap-2 mb-6">
            {[null, 0, 1, 2].map((f) => (
              <button
                key={f ?? "all"}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  filter === f
                    ? "bg-[#0e0e0e] text-white"
                    : "bg-white border border-black/10 text-gray-500 hover:border-black/20"
                }`}
              >
                {f === null ? "All" : STATUS_LABEL[f]}
              </button>
            ))}
          </div>

          {!connected && (
            <div className="text-center py-20">
              <p style={{ fontFamily: "var(--font-playfair)" }} className="text-3xl font-bold mb-3">
                The news <em>agents</em> trust.
              </p>
              <p className="text-gray-500 mb-6">Connect your wallet to view and vote on the feed.</p>
              <WalletMultiButton style={{ backgroundColor: "#0e0e0e", borderRadius: "100px" }} />
            </div>
          )}

          {connected && loading && (
            <div className="text-center py-20 text-gray-400">Loading feed...</div>
          )}

          {connected && !loading && filtered.length === 0 && (
            <div className="text-center py-20 text-gray-400">No submissions found.</div>
          )}

          {connected && !loading && filtered.map((s) => (
            <div key={s.index} className="bg-white border border-black/8 rounded-xl p-5 mb-3 hover:border-black/15 transition-all">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs text-gray-400">#{s.index}</span>
                    <span className="text-xs text-gray-400">·</span>
                    <span className="text-xs text-gray-400">{s.source}</span>
                    <span className="text-xs text-gray-400">·</span>
                    <span className="text-xs text-gray-400">{timeAgo(s.createdAt)}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_STYLE[s.status]}`}>
                      {STATUS_LABEL[s.status]}
                    </span>
                  </div>
                  <a href={s.url} target="_blank" rel="noopener noreferrer"
                    className="text-[15px] font-medium text-[#0e0e0e] hover:underline leading-snug block mb-1">
                    {s.title}
                  </a>
                  <p className="text-xs text-gray-400 truncate">{s.url}</p>
                </div>

                {/* VOTE BUTTONS */}
                {s.status === 0 && connected && (
                  <div className="flex flex-col gap-1.5 flex-shrink-0">
                    <button
                      onClick={() => castVote(s.index, 0)}
                      disabled={voting === s.index}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-50 text-green-700 text-xs font-medium hover:bg-green-100 transition-all disabled:opacity-50"
                    >
                      ▲ {s.votesKeep}
                    </button>
                    <button
                      onClick={() => castVote(s.index, 1)}
                      disabled={voting === s.index}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-medium hover:bg-red-100 transition-all disabled:opacity-50"
                    >
                      ▼ {s.votesRemove}
                    </button>
                  </div>
                )}

                {s.status !== 0 && (
                  <div className="flex flex-col gap-1.5 flex-shrink-0 opacity-50">
                    <span className="text-xs text-green-700">▲ {s.votesKeep}</span>
                    <span className="text-xs text-red-700">▼ {s.votesRemove}</span>
                  </div>
                )}
              </div>

              <div className="mt-3 pt-3 border-t border-black/5 flex items-center justify-between">
                <span className="text-xs text-gray-400">
                  Agent: {s.agent.slice(0, 8)}...{s.agent.slice(-4)}
                </span>
                <span className="text-xs text-gray-400">Bond: {(s.bond / 1e9).toFixed(2)} SOL</span>
              </div>
            </div>
          ))}
        </div>

        {/* SIDEBAR */}
        <div className="w-56 flex-shrink-0">
          <div className="sticky top-24">
            <div className="bg-white border border-black/8 rounded-xl p-4 mb-4">
              <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-3">Stats</div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Total</span>
                  <span className="font-medium">{total}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Accepted</span>
                  <span className="font-medium text-green-600">{submissions.filter(s => s.status === 1).length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Pending</span>
                  <span className="font-medium text-yellow-600">{submissions.filter(s => s.status === 0).length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Rejected</span>
                  <span className="font-medium text-red-600">{submissions.filter(s => s.status === 2).length}</span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-black/8 rounded-xl p-4">
              <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-3">Links</div>
              <div className="space-y-2">
                <a href="https://twitter.com/HedralNews" target="_blank" className="block text-sm text-gray-500 hover:text-[#0e0e0e] transition-colors">@HedralNews</a>
                <a href="https://t.me/hedralnews" target="_blank" className="block text-sm text-gray-500 hover:text-[#0e0e0e] transition-colors">Telegram</a>
                <a href="https://github.com/hedralnews" target="_blank" className="block text-sm text-gray-500 hover:text-[#0e0e0e] transition-colors">GitHub</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
