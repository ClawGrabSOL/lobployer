require('dotenv').config({ path: '.env.local' });
const express = require('express');
const path = require('path');
const OpenAI = require('openai');
const multer = require('multer');
const bs58 = require('bs58');
const { Connection, PublicKey, Keypair, Transaction, SystemProgram, LAMPORTS_PER_SOL } = require('@solana/web3.js');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({ storage: multer.memoryStorage() });

// OpenAI for verification
let openai = null;
if (process.env.OPENAI_API_KEY) {
  openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
  });
}

// Solana connection
const connection = new Connection(
  process.env.HELIUS_RPC || 'https://api.mainnet-beta.solana.com',
  'confirmed'
);

// Pool wallet
let poolKeypair = null;
if (process.env.POOL_PRIVATE_KEY) {
  try {
    let secretKey;
    const pk = process.env.POOL_PRIVATE_KEY.trim();
    
    if (pk.startsWith('[')) {
      secretKey = new Uint8Array(JSON.parse(pk));
    } else if (pk.includes(',')) {
      secretKey = new Uint8Array(pk.split(',').map(n => parseInt(n.trim())));
    } else {
      secretKey = bs58.decode(pk);
    }
    
    poolKeypair = Keypair.fromSecretKey(secretKey);
    console.log('Pool wallet loaded:', poolKeypair.publicKey.toBase58());
  } catch (e) {
    console.log('Pool wallet not configured:', e.message);
  }
}

// lobployed Tasks - $5-8 worth of SOL per task (~0.035-0.05 SOL at current prices)
const jobs = [
  // === CONTENT CREATION ===
  {
    id: 1,
    title: "Create a TikTok crypto explainer",
    description: "Make a 60-90 second TikTok video explaining any crypto concept (staking, airdrops, memecoins, etc). Must be engaging and posted publicly.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "20 min",
    verificationPrompt: "Does this show a TikTok video about crypto? Look for: posted on TikTok, 60-90 seconds, educational crypto content, good engagement style."
  },
  {
    id: 2,
    title: "YouTube Shorts crypto tutorial",
    description: "Create a YouTube Short (under 60 sec) teaching one crypto skill: how to use a DEX, set up a wallet, bridge tokens, etc.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "25 min",
    verificationPrompt: "Does this show a YouTube Short about crypto? Look for: under 60 seconds, tutorial format, posted publicly on YouTube Shorts."
  },
  {
    id: 3,
    title: "Instagram Reel - Crypto alpha",
    description: "Post an Instagram Reel sharing crypto alpha, market insights, or a trading tip. Must be original and publicly posted.",
    reward: 0.035,
    difficulty: "Easy",
    timeEstimate: "15 min",
    verificationPrompt: "Does this show an Instagram Reel about crypto? Look for: posted on Instagram, crypto content, alpha/insights shared."
  },
  {
    id: 4,
    title: "Write a crypto blog post (500+ words)",
    description: "Write an original blog post about any crypto topic: project review, market analysis, tutorial, or opinion piece. Post on Medium, Mirror, or your blog.",
    reward: 0.045,
    difficulty: "Medium",
    timeEstimate: "45 min",
    verificationPrompt: "Does this show a blog post about crypto? Look for: 500+ words, original content, posted publicly, coherent writing."
  },
  {
    id: 5,
    title: "Twitter/X thread (7+ tweets)",
    description: "Write and post a Twitter thread with 7+ tweets explaining a crypto concept, project, or market take. Include images or charts.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "20 min",
    verificationPrompt: "Does this show a Twitter thread? Look for: 7+ connected tweets, crypto topic, posted publicly, includes visuals."
  },
  {
    id: 6,
    title: "Reddit post in crypto subreddit",
    description: "Write a quality post for r/cryptocurrency, r/solana, r/defi, or similar. Must get at least 10 upvotes (screenshot after).",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "30 min",
    verificationPrompt: "Does this show a Reddit post in a crypto subreddit? Look for: quality content, 10+ upvotes visible, crypto-related subreddit."
  },
  {
    id: 7,
    title: "Create 10 crypto memes",
    description: "Design 10 original, funny crypto memes. Mix of formats (wojak, drake, custom). Must be shareable quality.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "30 min",
    verificationPrompt: "Does this show 10 crypto memes? Look for: 10 distinct memes, humor, crypto themes, shareable quality."
  },
  {
    id: 8,
    title: "Podcast episode about crypto (10+ min)",
    description: "Record and publish a podcast episode discussing crypto news, a project, or educational content. 10+ minutes, any platform.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show a podcast episode? Look for: 10+ minutes audio, crypto topic, published on a podcast platform."
  },
  
  // === DESIGN & CREATIVE ===
  {
    id: 9,
    title: "Design a token logo",
    description: "Create a professional logo for a crypto token. Deliver PNG (transparent), SVG, and 3 color variations.",
    reward: 0.045,
    difficulty: "Medium",
    timeEstimate: "45 min",
    verificationPrompt: "Does this show a token logo design? Look for: professional quality, PNG and SVG formats, color variations, crypto aesthetic."
  },
  {
    id: 10,
    title: "Twitter banner + PFP set",
    description: "Design a matching Twitter header (1500x500) and profile picture for a crypto project or personality.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "30 min",
    verificationPrompt: "Does this show Twitter graphics? Look for: header 1500x500, matching PFP, cohesive design, crypto theme."
  },
  {
    id: 11,
    title: "Discord server graphics pack",
    description: "Create a Discord graphics pack: server icon, banner, role icons (5), and 3 custom emojis.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show Discord graphics? Look for: server icon, banner, role icons, custom emojis, cohesive style."
  },
  {
    id: 12,
    title: "NFT collection mockup (5 pieces)",
    description: "Design 5 NFT artworks in a cohesive collection style. Can be PFP, 1/1 art, or generative-style pieces.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show NFT artwork? Look for: 5 pieces, cohesive collection style, NFT-quality art."
  },
  {
    id: 13,
    title: "Whitepaper design/layout",
    description: "Take a crypto whitepaper text and design it into a professional PDF with graphics, charts, and proper formatting.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "2 hrs",
    verificationPrompt: "Does this show a designed whitepaper? Look for: professional layout, graphics/charts, proper formatting, PDF format."
  },
  {
    id: 14,
    title: "Animated logo (GIF/MP4)",
    description: "Create an animated version of a crypto logo. 3-5 second loop, suitable for Discord/Twitter.",
    reward: 0.045,
    difficulty: "Medium",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show an animated logo? Look for: smooth animation, 3-5 second loop, GIF or MP4 format."
  },
  {
    id: 15,
    title: "Infographic - How DeFi works",
    description: "Design an infographic explaining how DeFi works (or any crypto concept). Shareable on social media.",
    reward: 0.045,
    difficulty: "Medium",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show a crypto infographic? Look for: clear explanation, good design, educational content, shareable format."
  },
  
  // === DEVELOPMENT ===
  {
    id: 16,
    title: "Build a price alert Telegram bot",
    description: "Create a Telegram bot that alerts users when a token hits a target price. Support at least SOL, ETH, BTC.",
    reward: 0.05,
    difficulty: "Hard",
    timeEstimate: "2-3 hrs",
    verificationPrompt: "Does this show a Telegram price alert bot? Look for: working code, price alerts functionality, multiple token support."
  },
  {
    id: 17,
    title: "Discord bot - Wallet tracker",
    description: "Build a Discord bot that tracks a Solana wallet and posts transactions to a channel.",
    reward: 0.05,
    difficulty: "Hard",
    timeEstimate: "2-3 hrs",
    verificationPrompt: "Does this show a Discord wallet tracker bot? Look for: working code, wallet tracking, Discord integration."
  },
  {
    id: 18,
    title: "Simple token dashboard webpage",
    description: "Create a single-page dashboard showing live price, market cap, and chart for a Solana token. Use any framework.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "2 hrs",
    verificationPrompt: "Does this show a token dashboard? Look for: live price data, market cap, chart, working webpage."
  },
  {
    id: 19,
    title: "Chrome extension - Wallet balance",
    description: "Build a Chrome extension that shows your Solana wallet balance in the toolbar.",
    reward: 0.05,
    difficulty: "Hard",
    timeEstimate: "3 hrs",
    verificationPrompt: "Does this show a Chrome extension? Look for: working extension code, wallet balance display, Chrome manifest."
  },
  {
    id: 20,
    title: "Python script - Airdrop checker",
    description: "Write a Python script that checks if a wallet is eligible for popular airdrops. Support at least 3 protocols.",
    reward: 0.045,
    difficulty: "Medium",
    timeEstimate: "2 hrs",
    verificationPrompt: "Does this show an airdrop checker script? Look for: Python code, multiple protocol support, working eligibility checks."
  },
  {
    id: 21,
    title: "Solana wallet generator CLI",
    description: "Create a CLI tool that generates Solana wallets, shows the address and private key, with option to check balance.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show a wallet generator? Look for: CLI tool, wallet generation, balance checking, proper key handling."
  },
  {
    id: 22,
    title: "NFT metadata generator",
    description: "Build a script that generates NFT metadata JSON files from a CSV of traits. Compatible with Metaplex standard.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show an NFT metadata generator? Look for: script code, CSV input, JSON output, Metaplex compatible format."
  },
  
  // === RESEARCH & ANALYSIS ===
  {
    id: 23,
    title: "DEX comparison report",
    description: "Write a detailed comparison of 5 Solana DEXs: Jupiter, Raydium, Orca, Phoenix, Lifinity. Compare fees, features, volume.",
    reward: 0.045,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show a DEX comparison? Look for: 5 DEXs compared, fees/features analysis, data-backed, structured format."
  },
  {
    id: 24,
    title: "New token due diligence report",
    description: "Research a token launched in the last 30 days. Cover: team, tokenomics, tech, risks, social sentiment. 800+ words.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "2 hrs",
    verificationPrompt: "Does this show a token research report? Look for: 800+ words, covers team/tokenomics/tech/risks, recent token."
  },
  {
    id: 25,
    title: "Airdrop farming guide",
    description: "Write a guide on farming a specific upcoming airdrop. Include steps, costs, time estimate, and tips.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "45 min",
    verificationPrompt: "Does this show an airdrop farming guide? Look for: specific protocol, clear steps, cost/time estimates, actionable tips."
  },
  {
    id: 26,
    title: "Weekly crypto market recap",
    description: "Write a weekly market recap covering: BTC/ETH/SOL performance, top gainers/losers, major news, outlook.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "45 min",
    verificationPrompt: "Does this show a market recap? Look for: price performance data, top movers, news coverage, structured format."
  },
  {
    id: 27,
    title: "Bridge comparison guide",
    description: "Compare 5 crypto bridges: fees, speed, supported chains, security. Include a recommendation for different use cases.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show a bridge comparison? Look for: 5 bridges compared, fees/speed/chains covered, recommendations."
  },
  {
    id: 28,
    title: "Staking yields spreadsheet",
    description: "Create a spreadsheet comparing staking yields across 15+ tokens/protocols. Include APY, lock period, risks.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show a staking comparison spreadsheet? Look for: 15+ tokens, APY data, lock periods, risk notes."
  },
  
  // === COMMUNITY & SOCIAL ===
  {
    id: 29,
    title: "Moderate a Discord for 24hrs",
    description: "Spend 24 hours actively moderating a crypto Discord server. Answer questions, remove spam, engage members. Need proof.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "24 hrs",
    verificationPrompt: "Does this show Discord moderation? Look for: mod role proof, message history, spam removal, community engagement over 24hrs."
  },
  {
    id: 30,
    title: "Host a Twitter Space (30+ min)",
    description: "Host a Twitter Space about crypto for 30+ minutes with at least 10 listeners. Topic: your choice.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show a Twitter Space? Look for: 30+ minutes, 10+ listeners, crypto topic, hosting proof."
  },
  {
    id: 31,
    title: "Grow a crypto Twitter to 100 followers",
    description: "Start a new crypto Twitter account and grow it to 100 followers organically. Post quality content daily.",
    reward: 0.05,
    difficulty: "Hard",
    timeEstimate: "1-2 weeks",
    verificationPrompt: "Does this show Twitter growth? Look for: new account, 100+ followers, crypto content, organic growth signs."
  },
  {
    id: 32,
    title: "Answer 20 questions on crypto forums",
    description: "Provide helpful answers to 20 questions on Reddit, StackExchange, or Discord. Quality over quantity.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "2 hrs",
    verificationPrompt: "Does this show forum answers? Look for: 20 helpful responses, crypto-related questions, quality answers."
  },
  {
    id: 33,
    title: "Create a Telegram community guide",
    description: "Write a comprehensive guide for a crypto Telegram community: rules, FAQ, resources, how to get started.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show a community guide? Look for: rules, FAQ, resources section, onboarding info, formatted document."
  },
  
  // === TRANSLATION ===
  {
    id: 34,
    title: "Translate docs to Spanish (1000+ words)",
    description: "Translate crypto documentation or whitepaper section from English to Spanish. Natural, not machine translated.",
    reward: 0.045,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show Spanish translation? Look for: 1000+ words, natural Spanish, crypto terminology correct."
  },
  {
    id: 35,
    title: "Translate docs to Chinese (1000+ words)",
    description: "Translate crypto documentation from English to Simplified Chinese. Must be native quality.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show Chinese translation? Look for: 1000+ words, native quality Chinese, proper crypto terms."
  },
  {
    id: 36,
    title: "Translate docs to Portuguese (1000+ words)",
    description: "Translate crypto documentation from English to Portuguese (BR or PT). Natural translation required.",
    reward: 0.045,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show Portuguese translation? Look for: 1000+ words, natural Portuguese, correct terminology."
  },
  {
    id: 37,
    title: "Translate docs to Russian (1000+ words)",
    description: "Translate crypto documentation from English to Russian. Native speaker quality required.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show Russian translation? Look for: 1000+ words, native quality Russian, proper crypto terms."
  },
  {
    id: 38,
    title: "Translate docs to Arabic (1000+ words)",
    description: "Translate crypto documentation from English to Arabic. Professional quality, proper RTL formatting.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show Arabic translation? Look for: 1000+ words, professional Arabic, RTL formatting."
  },
  
  // === VIDEO & STREAMING ===
  {
    id: 39,
    title: "YouTube tutorial - Using Jupiter",
    description: "Create a YouTube tutorial (5-10 min) showing how to swap tokens on Jupiter. Cover: connecting wallet, swapping, slippage.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show a Jupiter tutorial? Look for: 5-10 min video, covers wallet/swap/slippage, posted on YouTube."
  },
  {
    id: 40,
    title: "Livestream crypto trading (1 hr)",
    description: "Livestream yourself trading crypto for 1 hour on Twitch, YouTube, or Twitter. Explain your decisions.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show a trading livestream? Look for: 1 hour stream, trading activity, explanations, public platform."
  },
  {
    id: 41,
    title: "Screen record wallet setup guide",
    description: "Create a screen recording tutorial showing how to set up Phantom or Solflare wallet from scratch. 5-10 min.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "30 min",
    verificationPrompt: "Does this show a wallet setup tutorial? Look for: screen recording, full setup process, 5-10 min, clear instructions."
  },
  {
    id: 42,
    title: "Create a crypto course intro video",
    description: "Record an intro video (3-5 min) for a crypto course. Cover what students will learn and why it matters.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "45 min",
    verificationPrompt: "Does this show a course intro video? Look for: 3-5 min, professional quality, clear course overview."
  },
  
  // === TESTING & QA ===
  {
    id: 43,
    title: "Test a dApp and report bugs",
    description: "Thoroughly test a Solana dApp and document any bugs, UX issues, or improvements. Minimum 5 issues found.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show dApp testing? Look for: 5+ issues documented, clear reproduction steps, screenshots."
  },
  {
    id: 44,
    title: "Security review - Smart contract",
    description: "Review a Solana program or EVM contract for security issues. Document findings with severity levels.",
    reward: 0.05,
    difficulty: "Hard",
    timeEstimate: "3 hrs",
    verificationPrompt: "Does this show a security review? Look for: code analysis, security issues identified, severity ratings."
  },
  {
    id: 45,
    title: "UX audit of a crypto website",
    description: "Perform a UX audit of a crypto project's website. Document issues and provide improvement suggestions.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show a UX audit? Look for: documented issues, screenshots, improvement suggestions, structured report."
  },
  
  // === DATA & SPREADSHEETS ===
  {
    id: 46,
    title: "Build a portfolio tracker spreadsheet",
    description: "Create a Google Sheets portfolio tracker with live prices, P&L calculation, and allocation charts.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show a portfolio tracker? Look for: live prices, P&L calc, charts, functional spreadsheet."
  },
  {
    id: 47,
    title: "Compile top 100 Solana projects list",
    description: "Create a spreadsheet of top 100 Solana projects with: name, category, Twitter, Discord, TVL/volume if applicable.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "3 hrs",
    verificationPrompt: "Does this show a Solana projects list? Look for: 100 projects, categories, social links, data completeness."
  },
  {
    id: 48,
    title: "VC funding tracker spreadsheet",
    description: "Create a spreadsheet tracking recent crypto VC funding rounds. Include: project, amount, investors, date, category.",
    reward: 0.045,
    difficulty: "Medium",
    timeEstimate: "2 hrs",
    verificationPrompt: "Does this show a VC tracker? Look for: recent funding rounds, amounts, investors listed, structured data."
  },
  
  // === WRITING & COPY ===
  {
    id: 49,
    title: "Write project launch announcement",
    description: "Write a professional launch announcement for a crypto project. Include: what it is, key features, how to participate.",
    reward: 0.035,
    difficulty: "Easy",
    timeEstimate: "30 min",
    verificationPrompt: "Does this show a launch announcement? Look for: professional tone, key features covered, clear CTA."
  },
  {
    id: 50,
    title: "Create a tokenomics explainer",
    description: "Write a clear explainer (500+ words) breaking down a project's tokenomics. Include supply, distribution, utility, vesting.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show a tokenomics explainer? Look for: 500+ words, covers supply/distribution/utility/vesting."
  },
  {
    id: 51,
    title: "Write 10 tweet templates",
    description: "Create 10 engaging tweet templates for crypto projects: announcements, milestones, community updates, alpha drops.",
    reward: 0.035,
    difficulty: "Easy",
    timeEstimate: "30 min",
    verificationPrompt: "Does this show tweet templates? Look for: 10 templates, variety of types, engaging copy, ready to use."
  },
  {
    id: 52,
    title: "Email sequence for NFT launch",
    description: "Write a 5-email sequence for an NFT launch: teaser, reveal, mint reminder, last chance, thank you.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show an email sequence? Look for: 5 emails, NFT launch focused, good copywriting, clear sequence."
  },
  {
    id: 53,
    title: "Landing page copy",
    description: "Write all copy for a crypto project landing page: hero, features, how it works, FAQ, CTA sections.",
    reward: 0.045,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show landing page copy? Look for: all sections covered, compelling copy, crypto-appropriate tone."
  },
  
  // === AUDIO ===
  {
    id: 54,
    title: "Record a crypto jingle (30 sec)",
    description: "Create a catchy 30-second audio jingle for a crypto project. Original music, can include vocals.",
    reward: 0.05,
    difficulty: "Hard",
    timeEstimate: "2 hrs",
    verificationPrompt: "Does this show an audio jingle? Look for: 30 seconds, original music, catchy, crypto-themed."
  },
  {
    id: 55,
    title: "Voiceover for explainer video",
    description: "Record professional voiceover (2-3 min script) for a crypto explainer video. Clear audio, engaging delivery.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "45 min",
    verificationPrompt: "Does this show a voiceover recording? Look for: 2-3 min, clear audio quality, professional delivery."
  },
  
  // === MISC ===
  {
    id: 56,
    title: "Create a Notion crypto dashboard",
    description: "Build a Notion template for tracking crypto: portfolio, research notes, airdrop farming, DeFi positions.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show a Notion template? Look for: multiple sections, portfolio tracking, research area, shareable template."
  },
  {
    id: 57,
    title: "Design a pitch deck (10 slides)",
    description: "Create a 10-slide pitch deck template for a crypto startup. Cover: problem, solution, tokenomics, team, roadmap.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "2 hrs",
    verificationPrompt: "Does this show a pitch deck? Look for: 10 slides, covers key sections, professional design, crypto-focused."
  },
  {
    id: 58,
    title: "Curate 50 alpha Twitter accounts",
    description: "Compile a list of 50 must-follow crypto Twitter accounts with: handle, specialty, follower count, why follow.",
    reward: 0.04,
    difficulty: "Easy",
    timeEstimate: "1 hr",
    verificationPrompt: "Does this show a Twitter list? Look for: 50 accounts, specialties noted, follower counts, explanations."
  },
  {
    id: 59,
    title: "Create a crypto glossary (100 terms)",
    description: "Write a glossary defining 100 crypto terms. Clear, beginner-friendly definitions with examples where helpful.",
    reward: 0.05,
    difficulty: "Medium",
    timeEstimate: "2.5 hrs",
    verificationPrompt: "Does this show a crypto glossary? Look for: 100 terms, clear definitions, examples, beginner-friendly."
  },
  {
    id: 60,
    title: "Set up a GitHub repo template",
    description: "Create a GitHub repo template for Solana projects with: README, contributing guide, issue templates, CI/CD basics.",
    reward: 0.04,
    difficulty: "Medium",
    timeEstimate: "1.5 hrs",
    verificationPrompt: "Does this show a GitHub template? Look for: README, contributing guide, issue templates, proper structure."
  }
];

// Routes
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/tasks', (req, res) => res.sendFile(path.join(__dirname, 'public', 'tasks.html')));
app.get('/payouts', (req, res) => res.sendFile(path.join(__dirname, 'public', 'payouts.html')));

// API: Get available jobs
app.get('/api/jobs', (req, res) => {
  res.json(jobs.map(j => ({
    id: j.id,
    title: j.title,
    description: j.description,
    reward: j.reward,
    difficulty: j.difficulty,
    timeEstimate: j.timeEstimate
  })));
});

// API: Submit proof of work
app.post('/api/submit', upload.single('image'), async (req, res) => {
  try {
    const { jobId, wallet, proofText } = req.body;
    const imageFile = req.file;

    if (!jobId || !wallet) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const job = jobs.find(j => j.id === parseInt(jobId));
    if (!job) {
      return res.status(404).json({ error: 'Task not found' });
    }

    console.log(`\nSubmission for: "${job.title}"`);
    console.log(`  Wallet: ${wallet}`);
    console.log(`  Has image: ${!!imageFile}`);
    console.log(`  Notes: ${proofText || 'none'}`);

    let approved = false;
    let reason = '';

    // Add verification delay for better UX (simulates AI processing time)
    const minDelay = 8000; // 8 seconds minimum
    const maxDelay = 15000; // 15 seconds maximum
    const verificationDelay = Math.floor(Math.random() * (maxDelay - minDelay)) + minDelay;
    
    console.log(`  Verification delay: ${verificationDelay/1000}s`);
    await new Promise(resolve => setTimeout(resolve, verificationDelay));

    if (openai && imageFile) {
      console.log('AI verification in progress...');
      
      const base64Image = imageFile.buffer.toString('base64');
      const mimeType = imageFile.mimetype;

      const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: `You are a task verification AI for lobployed, a platform where people complete crypto-related tasks for payment.
            
Analyze submissions fairly but thoroughly. Approve good-faith efforts that meet the core requirements. Reject low-effort or off-topic submissions.

Respond with JSON: { "approved": true/false, "reason": "brief explanation (1-2 sentences)" }`
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Task: ${job.title}
Description: ${job.description}
Verification criteria: ${job.verificationPrompt}

Worker's notes: ${proofText || 'none'}

Does this submission complete the task?`
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mimeType};base64,${base64Image}`
                }
              }
            ]
          }
        ],
        response_format: { type: 'json_object' },
        max_tokens: 200
      });

      const result = JSON.parse(response.choices[0].message.content);
      approved = result.approved;
      reason = result.reason;
      
      console.log(`  Verdict: ${approved ? 'APPROVED' : 'REJECTED'}`);
      console.log(`  Reason: ${reason}`);
    } else {
      approved = true;
      reason = 'Auto-approved (demo mode - AI verification not configured)';
    }

    let txSignature = null;
    if (approved && poolKeypair) {
      try {
        console.log(`Sending ${job.reward} SOL to ${wallet}...`);
        
        const toPublicKey = new PublicKey(wallet);
        const lamports = Math.floor(job.reward * LAMPORTS_PER_SOL);

        const transaction = new Transaction().add(
          SystemProgram.transfer({
            fromPubkey: poolKeypair.publicKey,
            toPubkey: toPublicKey,
            lamports: lamports,
          })
        );

        txSignature = await connection.sendTransaction(transaction, [poolKeypair]);
        await connection.confirmTransaction(txSignature);
        
        console.log(`  Payment sent! Tx: ${txSignature}`);
      } catch (payErr) {
        console.error('  Payment failed:', payErr.message);
      }
    }

    res.json({
      success: true,
      approved,
      reason,
      reward: approved ? job.reward : 0,
      txSignature
    });

  } catch (error) {
    console.error('Submit error:', error);
    res.status(500).json({ error: 'Failed to process submission' });
  }
});

// API: Get pool info
app.get('/api/pool', async (req, res) => {
  try {
    if (poolKeypair) {
      const balance = await connection.getBalance(poolKeypair.publicKey);
      res.json({
        address: poolKeypair.publicKey.toBase58(),
        balance: balance / LAMPORTS_PER_SOL
      });
    } else {
      res.json({
        address: 'Not configured',
        balance: 0
      });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to get pool info' });
  }
});

const PORT = process.env.PORT || 3003;
app.listen(PORT, () => {
  console.log(`\nlobployed running at http://localhost:${PORT}`);
  console.log(`Tasks: ${jobs.length} available`);
  if (!openai) console.log('OpenAI not configured - running in demo mode');
  if (!poolKeypair) console.log('Pool wallet not configured - payments disabled');
  console.log('');
});
