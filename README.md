# EchoAudit — Break Your Feed

Type any topic and see what X, TikTok and YouTube are really saying about it —
outside your own algorithm. EchoAudit pulls live posts from all three platforms
through the [Mindcase API](https://mindcase.co), scores how one-sided the
conversation is (Echo Score), and shows the top posts per platform.

Built for Mindcase "Break the Feed". AI coding agents were used, as encouraged
by the program rules.

## Run
```
MINDCASE_API_KEY=mk_live_... npm start   # PORT env optional, default 8080
```
Without a key the app serves clearly-labelled demo data.

## Mindcase endpoints used (core of the tool)
- `twitter/tweets` — search tweets by keyword
- `tiktok/posts` — search TikTok posts by keyword
- `youtube/videos` — search YouTube videos by keyword

The API key stays server-side (env var only), responses are cached 10 minutes,
and requests are rate-limited per IP.
