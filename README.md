# Prompt & Variance Studio

A dual-prompt AI image generation and modification workbench for testing **System Prompt + Product Prompt** combinations across **8 independent renders**, comparing results against customer uploads, and scoring prompt combinations across **Gemini API** and **Google Cloud Vertex AI**.

---

## Features

- **Dual-Prompt Workbench**: Configure and iterate on **System Prompt** and **Product Prompt** templates side by side, with saved preset selectors and inline editing.
- **Dual Image Inputs & Auto Aspect-Ratio Matching**:
  - Upload a **Reference Image** and a **Customer Uploaded Image** (automatically resized/compressed client-side to keep payloads fast).
  - Automatically matches the customer image's dimensions to the closest supported output aspect ratio (`1:1`, `2:3`, `3:2`, `3:4`, `4:3`, `4:5`, `5:4`, `9:16`, `16:9`, `21:9`, plus extended ratios `1:4`, `1:8`, `4:1`, `8:1` on supported models).
- **8-Render Variance Grid**:
  - Runs 8 independent generation calls concurrently (4 at a time) to inspect visual consistency, prompt adherence, and failure rates.
  - Supports individual slot retry, download per render, bulk download, and strict single-model testing or optional fallback chain.
- **Before / After Comparison Slider**: Inspect any successful render side-by-side against the original customer upload or reference image with an interactive split slider.
- **Render Voting & Scoreboard**:
  - Rate successful renders as **Good (`+1`)**, **Medium (`0`)**, or **Bad (`-1`)** directly on cards or inside the comparison modal.
  - **Scoreboard** aggregates net score, average score per vote, and vote counts grouped by **API Backend + System Prompt + Product Prompt** (matching preset names with custom-text fallback), with backend filtering, sorting, **Test Again** loading, and **Reset All Scores**.
- **Run History & Preset Manager**:
  - Test runs (inputs, thumbnails, outputs, costs, durations, votes) are persisted locally in browser **IndexedDB**.
  - Prompt presets and active workbench drafts are persisted in **localStorage** (with default preset seeding and reset).
- **Gemini API & Vertex AI Backends**:
  - Switch between **Gemini API** (`GEMINI_API_KEY`) and **Google Cloud Vertex AI** (`Vertex_AI_API_KEY`) directly in **Production Pipeline Options**.
  - Supports `combined` prompt delivery (`[systemPrompt, productPrompt]`) or `system_instruction`, plus `NL` (`Referentieafbeelding:` / `Foto van de klant:`) or `English` image part labels.

---

## Supported Models

| Model ID | Display Name | Resolution Control | Notes |
| --- | --- | --- | --- |
| `gemini-3.1-flash-lite-image` | Gemini 3.1 Flash Lite Image | — | Primary fast editor (`Gemini API` & `Vertex AI`) |
| `gemini-nano-banana-3` | Gemini Nano Banana 3 | `1K`, `2K`, `4K` | Extended aspect ratios (`Gemini API`; availability varies by Vertex AI region) |
| `gemini-3-pro-image` | Gemini 3 Pro Image | `1K`, `2K`, `4K` | High-detail synthesis (`Gemini API` & `Vertex AI`) |

---

## Environment Configuration

Configure environment variables (or AI Studio **Settings > Secrets**) as documented in `.env.example`:

- `GEMINI_API_KEY`: Required for the **Gemini API** backend.
- `Vertex_AI_API_KEY` (or `VERTEX_AI_API_KEY`): Optional API key for the **Vertex AI** backend (`aiplatform.googleapis.com`).
  - The API key should allow **Vertex AI / Agent Platform API** (`aiplatform.googleapis.com`), and its bound service account must have **`roles/aiplatform.user`** (**Vertex AI User** / **Agent Platform user**, granting `aiplatform.endpoints.predict`) on the target Google Cloud project.
- `PORT`: Server port (defaults to `3000`).

Never commit real API keys to the repository.

---

## Local Development & Scripts

Install dependencies and start the Express + Vite server on port `3000`:

```bash
npm install
npm run dev
```

Available scripts from `package.json`:

| Command | Description |
| --- | --- |
| `npm run dev` | Starts `server.ts` via `tsx` with Vite middleware in development mode on port `3000` |
| `npm run build` | Builds the production frontend bundle into `dist/` via `vite build` |
| `npm run start` | Runs the production server (`node server.ts`) |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run preview` | Previews the built Vite bundle |
| `npm run clean` | Removes `dist` and `server.js` |

---

## API Endpoints

- `GET /api/health` — Returns server status, active fallback cooldown timers, and `vertexConfigured` (`boolean`).
- `POST /api/render` — Server-side proxy to `@google/genai` (`generateContent` with `responseModalities: ['IMAGE']`, 45s per-attempt timeout, and 1 jittered retry on transient errors). Returns structured JSON including `imageDataUrl`, `durationMs`, `estimatedCost`, `model`, and `apiProvider`.

---

## Project Structure

```text
├── server.ts                          # Express server, API routes (/api/health, /api/render), Vite/static serving
├── index.html                         # HTML entry point
├── metadata.json                      # Applet metadata & capabilities
├── .env.example                       # Example environment variable configuration
├── public/                            # Static assets (default CSV presets, favicon)
└── src/
    ├── App.tsx                        # Main application state, batch runner, persistence wiring
    ├── types.ts                       # Shared TypeScript interfaces & model definitions
    ├── index.css                      # Tailwind CSS v4 entry styles
    ├── components/
    │   ├── TopBar.tsx                 # Navigation tabs (Workbench, Scoreboard, Run History, Presets) & batch actions
    │   ├── WorkbenchSidebar.tsx       # Model, API Backend, image uploads, prompts, and pipeline options
    │   ├── ImageSlotCard.tsx          # Reference & Customer image uploaders
    │   ├── PromptSection.tsx          # System/Product prompt editors & preset controls
    │   ├── VarianceGrid.tsx           # 8-slot render grid with voting, retry, and download actions
    │   ├── VoteControl.tsx            # Good (+1) / Medium (0) / Bad (-1) rating control
    │   ├── ComparisonSliderModal.tsx  # Interactive before/after split comparison modal
    │   ├── ScoreboardView.tsx         # Aggregated scoreboard per API Backend + prompt combination
    │   ├── RunHistoryView.tsx         # Saved test run archive with reload & inspect actions
    │   ├── PresetsView.tsx            # System & Product preset management
    │   └── ErrorBoundary.tsx          # React error boundary fallback
    └── utils/
        ├── aspectRatio.ts             # Customer image aspect-ratio matching
        ├── csvPresets.ts              # Default CSV preset loader
        ├── imageFiles.ts              # Client-side image resizing & thumbnail generation
        ├── scoring.ts                 # Vote aggregation & scoreboard combination grouping
        └── storage.ts                 # IndexedDB run archive & localStorage draft/preset storage
```
