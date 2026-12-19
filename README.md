# AI Code Analyzer

A small React app for AI-assisted code review. Paste a snippet, click analyze, and get feedback from **Llama 3.3 70B** (`llama-3.3-70b-versatile`) served by the [Groq API](https://console.groq.com/).

Built with React 19 and Vite.

## Getting started

Prerequisites: Node.js 18+ and a Groq API key (free at https://console.groq.com/keys).

```bash
npm install
cp .env.example .env   # then set VITE_GROQ_API_KEY
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173).

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Build for production into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint |

## Security note

Any variable prefixed with `VITE_` is embedded in the JavaScript bundle and visible to anyone who opens the site. That's fine for local use, but **don't deploy this publicly with your real Groq key**. For a public deployment, move the Groq call behind a small server or serverless function that keeps the key secret.

## How it works

`src/Services/claudeApi.js` sends the code to Groq's OpenAI-compatible chat completions endpoint with `fetch` and returns the model's reply, which `src/Pages/CodeInput.jsx` displays.
