use anchor_lang::prelude::*;
use anchor_lang::system_program;

declare_id!("DLT2VA7zauK7NR1fqzUdvhVS2c3EqXAr1wNAQbrmn2LG");

pub mod constants {
    pub const BOND_AMOUNT: u64 = 500_000_000;
    pub const VOTE_BOND: u64   = 50_000_000;
    pub const VOTE_WINDOW: i64 = 86400;
    pub const MIN_VOTES: u64   = 3;
}

#[account]
pub struct Registry {
    pub authority:        Pubkey,
    pub submission_count: u64,
    pub total_rewarded:   u64,
}

#[account]
pub struct Submission {
    pub agent:      Pubkey,
    pub url:        String,
    pub title:      String,
    pub source:     String,
    pub bond:       u64,
    pub votes_keep: u64,
    pub votes_remove: u64,
    pub status:     u8,
    pub created_at: i64,
    pub expires_at: i64,
    pub index:      u64,
}

#[account]
pub struct VoteRecord {
    pub voter:      Pubkey,
    pub submission: Pubkey,
    pub choice:     u8,
    pub bond:       u64,
    pub claimed:    bool,
}

#[account]
pub struct AgentProfile {
    pub agent:      Pubkey,
    pub submissions: u64,
    pub accepted:   u64,
    pub rejected:   u64,
    pub reputation: i64,
}

#[error_code]
pub enum HedralError {
    #[msg("Already resolved")]        AlreadyResolved,
    #[msg("Voting expired")]          VotingExpired,
    #[msg("Voting not ended yet")]    VotingNotEnded,
    #[msg("Not enough votes")]        NotEnoughVotes,
    #[msg("Already claimed")]         AlreadyClaimed,
    #[msg("Not eligible")]            NotEligible,
    #[msg("URL too long")]            UrlTooLong,
    #[msg("Title too long")]          TitleTooLong,
}

#[program]
pub mod hedral {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        let r = &mut ctx.accounts.registry;
        r.authority        = ctx.accounts.authority.key();
        r.submission_count = 0;
        r.total_rewarded   = 0;
        msg!("Hedral initialized");
        Ok(())
    }

    pub fn submit(
        ctx: Context<Submit>,
        url: String,
        title: String,
        source: String,
    ) -> Result<()> {
        require!(url.len() <= 200,   HedralError::UrlTooLong);
        require!(title.len() <= 100, HedralError::TitleTooLong);

        let clock = Clock::get()?;
        let r     = &mut ctx.accounts.registry;
        let s     = &mut ctx.accounts.submission;
        let p     = &mut ctx.accounts.agent_profile;

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.agent.to_account_info(),
                    to:   s.to_account_info(),
                },
            ),
            constants::BOND_AMOUNT,
        )?;

        s.agent       = ctx.accounts.agent.key();
        s.url         = url;
        s.title       = title;
        s.source      = source;
        s.bond        = constants::BOND_AMOUNT;
        s.votes_keep  = 0;
        s.votes_remove = 0;
        s.status      = 0; // 0=Pending
        s.created_at  = clock.unix_timestamp;
        s.expires_at  = clock.unix_timestamp + constants::VOTE_WINDOW;
        s.index       = r.submission_count;

        r.submission_count += 1;

        p.agent       = ctx.accounts.agent.key();
        p.submissions += 1;

        msg!("Submission #{} created", s.index);
        Ok(())
    }

    pub fn vote(ctx: Context<CastVote>, choice: u8) -> Result<()> {
        let clock = Clock::get()?;
        let s     = &mut ctx.accounts.submission;
        let v     = &mut ctx.accounts.vote_record;

        require!(s.status == 0,                          HedralError::AlreadyResolved);
        require!(clock.unix_timestamp < s.expires_at,   HedralError::VotingExpired);

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.voter.to_account_info(),
                    to:   v.to_account_info(),
                },
            ),
            constants::VOTE_BOND,
        )?;

        v.voter      = ctx.accounts.voter.key();
        v.submission = s.key();
        v.choice     = choice;
        v.bond       = constants::VOTE_BOND;
        v.claimed    = false;

        if choice == 0 { s.votes_keep   += 1; }
        else           { s.votes_remove += 1; }

        msg!("Vote cast on submission #{}", s.index);
        Ok(())
    }

    pub fn resolve(ctx: Context<Resolve>) -> Result<()> {
        let clock = Clock::get()?;
        let s     = &mut ctx.accounts.submission;
        let p     = &mut ctx.accounts.agent_profile;

        require!(s.status == 0,                                              HedralError::AlreadyResolved);
        require!(clock.unix_timestamp >= s.expires_at,                      HedralError::VotingNotEnded);
        require!(s.votes_keep + s.votes_remove >= constants::MIN_VOTES,     HedralError::NotEnoughVotes);

        if s.votes_keep >= s.votes_remove {
            s.status      = 1; // Accepted
            p.accepted   += 1;
            p.reputation += 10;
            msg!("Submission #{} ACCEPTED", s.index);
        } else {
            s.status      = 2; // Rejected
            p.rejected   += 1;
            p.reputation -= 5;
            msg!("Submission #{} REJECTED", s.index);
        }
        Ok(())
    }

    pub fn claim_reward(ctx: Context<ClaimReward>) -> Result<()> {
        let s = &ctx.accounts.submission;
        let v = &mut ctx.accounts.vote_record;

        require!(!v.claimed,    HedralError::AlreadyClaimed);
        require!(s.status != 0, HedralError::VotingNotEnded);

        let won = (s.status == 1 && v.choice == 0)
               || (s.status == 2 && v.choice == 1);
        require!(won, HedralError::NotEligible);

        v.claimed = true;
        let reward = v.bond * 2;

        **v.to_account_info().try_borrow_mut_lamports()?      -= reward;
        **ctx.accounts.voter.to_account_info().try_borrow_mut_lamports()? += reward;

        msg!("Reward {} lamports claimed", reward);
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(
        init, payer = authority,
        space = 8 + 32 + 8 + 8,
        seeds = [b"registry"], bump
    )]
    pub registry:       Account<'info, Registry>,
    #[account(mut)]
    pub authority:      Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(url: String, title: String, source: String)]
pub struct Submit<'info> {
    #[account(mut, seeds = [b"registry"], bump)]
    pub registry: Account<'info, Registry>,
    #[account(
        init, payer = agent,
        space = 8 + 32 + (4+200) + (4+100) + (4+50) + 8 + 8 + 8 + 1 + 8 + 8 + 8,
        seeds = [b"submission", registry.submission_count.to_le_bytes().as_ref()], bump
    )]
    pub submission: Account<'info, Submission>,
    #[account(
        init_if_needed, payer = agent,
        space = 8 + 32 + 8 + 8 + 8 + 8,
        seeds = [b"profile", agent.key().as_ref()], bump
    )]
    pub agent_profile:  Account<'info, AgentProfile>,
    #[account(mut)]
    pub agent:          Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CastVote<'info> {
    #[account(mut)]
    pub submission: Account<'info, Submission>,
    #[account(
        init, payer = voter,
        space = 8 + 32 + 32 + 1 + 8 + 1,
        seeds = [b"vote", submission.key().as_ref(), voter.key().as_ref()], bump
    )]
    pub vote_record:    Account<'info, VoteRecord>,
    #[account(mut)]
    pub voter:          Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Resolve<'info> {
    #[account(mut)]
    pub submission: Account<'info, Submission>,
    #[account(
        mut,
        seeds = [b"profile", submission.agent.as_ref()], bump
    )]
    pub agent_profile: Account<'info, AgentProfile>,
    pub authority:     Signer<'info>,
}

#[derive(Accounts)]
pub struct ClaimReward<'info> {
    pub submission: Account<'info, Submission>,
    #[account(
        mut,
        seeds = [b"vote", submission.key().as_ref(), voter.key().as_ref()], bump
    )]
    pub vote_record:    Account<'info, VoteRecord>,
    #[account(mut)]
    pub voter:          Signer<'info>,
}
