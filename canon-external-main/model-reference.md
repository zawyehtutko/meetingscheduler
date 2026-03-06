# Model Reference - February 2026

**Last Updated:** March 3, 2026
**Purpose:** Single source of truth for all AI model information across projects.

> This is the canonical model reference. All other documents should reference this file rather than embedding model information. Update this file when new models are released.

---

## Quick Reference

### Recommended Models by Use Case

| Use Case | Provider | Model | Model ID |
|----------|----------|-------|----------|
| **Flagship Reasoning** | Anthropic | Claude Opus 4.6 | `claude-opus-4-6` |
| **Primary Coding / Agentic** | Anthropic | Claude Sonnet 4.5 | `claude-sonnet-4-5` |
| **Agentic Coding (Alt)** | OpenAI | GPT-5.2-Codex | `gpt-5.2-codex` |
| **Cost-Optimised Workhorse** | Google | Gemini 3 Flash | `gemini-3-flash-preview` |
| **High-Volume Extraction** | Google | Gemini 3 Flash | `gemini-3-flash-preview` |
| **Speed-Optimised** | Google | Gemini 3 Flash | `gemini-3-flash-preview` |
| **Highest Accuracy** | OpenAI | GPT-5.2 Pro | `gpt-5.2-pro` |
| **Multimodal/Long Context** | Google | Gemini 3 Pro | `gemini-3-pro-preview` |
| **Embeddings (Text)** | Voyage AI | Voyage 4 Large | `voyage-4-large` |
| **Embeddings (Budget)** | Voyage AI | Voyage 4 Lite | `voyage-4-lite` |
| **Embeddings (Multimodal)** | Voyage AI | voyage-multimodal-3.5 | `voyage-multimodal-3.5` |
| **Reranking** | Jina AI | Reranker v3 | `jina-reranker-v3` |
| **Reranking (Low-latency)** | Jina AI | Reranker v2 | `jina-reranker-v2-base-multilingual` |

---

## Anthropic Claude Models

### Claude Opus 4.6 (Flagship) — NEW Feb 5, 2026

| Property | Value |
|----------|-------|
| Model ID | `claude-opus-4-6` |
| API Endpoint | `https://api.anthropic.com/v1/messages` |
| Auth Header | `x-api-key: YOUR_KEY` |
| Version Header | `anthropic-version: 2023-06-01` |
| Context Window | 200K (1M via beta header) |
| Max Output | 128K tokens |
| Input Cost | $5.00 / million tokens |
| Output Cost | $25.00 / million tokens |
| Knowledge Cutoff | May 2025 (reliable) / Aug 2025 (training) |

**Best For:** Most intelligent Claude model. Purpose-built for agents and coding. Supports adaptive thinking (exclusive to Opus 4.6), extended thinking, 128K max output.

**1M context beta:** Add header `anthropic-beta: context-1m-2025-08-07` for requests exceeding 200K.

### Claude Sonnet 4.5 (Recommended Default)

| Property | Value |
|----------|-------|
| Model ID | `claude-sonnet-4-5` or `claude-sonnet-4-5-20250929` |
| Amazon Bedrock | `anthropic.claude-sonnet-4-5-20250929-v1:0` |
| Google Vertex AI | `claude-sonnet-4-5@20250929` |
| API Endpoint | `https://api.anthropic.com/v1/messages` |
| Context Window | 200K (1M via beta header) |
| Max Output | 64K tokens |
| Input Cost | $3.00 / million tokens |
| Output Cost | $15.00 / million tokens |

**Best For:** Coding, agentic workflows, long-duration autonomous tasks, balance of quality and cost.

### Claude Haiku 4.5 (Speed-Optimized)

| Property | Value |
|----------|-------|
| Model ID | `claude-haiku-4-5` or `claude-haiku-4-5-20251001` |
| Context Window | 200,000 tokens |
| Max Output | 64K tokens |
| Input Cost | $1.00 / million tokens |
| Output Cost | $5.00 / million tokens |
| Speed | 4-5x faster than Sonnet |

**Best For:** High-volume, real-time tasks, ~90% of larger model performance.

### Key Capabilities (Claude 4.5/4.6 Series)

- Extended thinking mode for complex reasoning
- Adaptive thinking (Opus 4.6 only)
- Structured outputs (schema conformance)
- Computer use and tool calling
- Prompt caching (up to 90% cost reduction)
- Batch processing support
- Multimodal input (text, images, PDFs)

---

## OpenAI GPT Models

### GPT-5.2 Series (Primary API Workhorse)

#### GPT-5.2 Thinking (Recommended for Complex Tasks)

| Property | Value |
|----------|-------|
| Model ID | `gpt-5.2` |
| API Endpoint | `https://api.openai.com/v1/chat/completions` |
| Auth Header | `Authorization: Bearer YOUR_KEY` |
| Input Cost | $1.75 / million tokens |
| Output Cost | $14.00 / million tokens |
| Knowledge Cutoff | August 2025 |

**Best For:** Coding, mathematical problem-solving, multi-step projects, structured work.

#### GPT-5.2 Instant

| Property | Value |
|----------|-------|
| Model ID | `gpt-5.2-chat-latest` |
| Input Cost | $1.75 / million tokens |
| Output Cost | $14.00 / million tokens |

**Best For:** Speed-optimized everyday tasks, writing, translation, information retrieval.

#### GPT-5.2 Codex

| Property | Value |
|----------|-------|
| Model ID | `gpt-5.2-codex` |
| Input Cost | $1.75 / million tokens |
| Output Cost | $14.00 / million tokens |
| Context Window | 400,000 tokens |

**Best For:** Coding-optimised variant of GPT-5.2. Agentic development workflows.

#### GPT-5.2 Pro

| Property | Value |
|----------|-------|
| Model ID | `gpt-5.2-pro` |
| Input Cost | $21.00 / million tokens |
| Output Cost | $168.00 / million tokens |

**Best For:** Critical tasks requiring highest accuracy, software development, technical problem-solving.

### GPT-5.3-Codex (Announced Feb 5, 2026 — NOT YET in API)

| Property | Value |
|----------|-------|
| Model ID | `gpt-5.3-codex` (when available) |
| Context Window | 400,000 tokens |
| Max Output | 128,000 tokens |
| API Access | **Not yet available** — ChatGPT subscriptions only for now |

**Best For:** Most capable agentic coding model from OpenAI. 25% faster than GPT-5.2-Codex.

**Status:** Available in ChatGPT Plus/Pro/Business/Enterprise. API access expected in coming weeks. Use `gpt-5.2-codex` until API access is live.

### Legacy OpenAI Models (Available as Fallback)

| Model | Model ID | Notes |
|-------|----------|-------|
| GPT-5 | `gpt-5` | Superseded by GPT-5.2 |
| GPT-5 Mini | `gpt-5-mini` | Superseded by GPT-5.2 Instant |
| GPT-5 Codex | `gpt-5-codex` | Superseded by GPT-5.2-Codex |
| o3 | `o3` | Legacy reasoning model ($2.00/$8.00 per M) |
| o3 Pro | `o3-pro` | Legacy reasoning ($20.00/$80.00 per M) |
| o4 Mini | `o4-mini` | Legacy reasoning ($1.10/$4.40 per M) |

> The o-series reasoning models are superseded by GPT-5.2's built-in reasoning capabilities (via `reasoning_effort` parameter). Still available in the API but not recommended for new projects.

### Key Capabilities (GPT-5.2+ Series)

- Long-context understanding
- Agentic tool-calling
- Vision capabilities
- Function calling
- Structured outputs
- Streaming support
- Verbosity and reasoning_effort controls

---

## Google Gemini Models

### Gemini 3 Pro Preview

| Property | Value |
|----------|-------|
| Model ID | `gemini-3-pro-preview` |
| API Endpoint | `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-preview:generateContent` |
| Auth | `?key=YOUR_API_KEY` |
| Context Window | 1,000,000 tokens (input) |
| Max Output | 64,000 tokens |
| Input Cost | $2.00 / M (<200K), $4.00 / M (>200K) |
| Output Cost | $12.00 / M (<200K), $18.00 / M (>200K) |
| Status | Preview |

**Best For:** Advanced reasoning, multimodal understanding (text, images, video, audio, PDFs).

### Gemini 3 Flash (Cost-Optimised Workhorse)

| Property | Value |
|----------|-------|
| Model ID | `gemini-3-flash-preview` |
| API Endpoint | `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent` |
| Auth | `?key=YOUR_API_KEY` |
| Context Window | 1,048,576 tokens (input) |
| Max Output | 65,536 tokens |
| Knowledge Cutoff | January 2025 |
| Input Cost | $0.50 / million tokens |
| Output Cost | $3.00 / million tokens |
| Status | Preview (default in Gemini app and Google Workspace) |

**Performance Benchmarks:**
- GPQA Diamond: 90.4% (frontier-level reasoning)
- Humanity's Last Exam: 33.7% (comparable to GPT-5.2 at 34.5%)
- MMMU-Pro: 81.2% (state-of-the-art, exceeds Gemini 3 Pro)
- SWE-bench Verified: 78% (exceeds Gemini 3 Pro)

**Best For:**
- Bulk extraction and analysis (documents, data, logs)
- High-volume API calls where cost matters
- Real-time/low-latency applications
- Agentic coding with fast iteration cycles
- Video analysis, visual Q&A, multimodal tasks
- Agentic Vision (active image understanding — Feb 2026)

**Key Advantage:** Delivers Gemini 3 Pro-level intelligence at 3x faster speed and <25% the cost. Uses ~30% fewer tokens than Gemini 2.5 Pro.

**Thinking Levels:** Configure via `thinking_level` parameter:
| Level | Description |
|-------|-------------|
| `MINIMAL` | Fastest, minimal reasoning |
| `LOW` | Light reasoning |
| `MEDIUM` | Balanced (recommended) |
| `HIGH` | Deep reasoning, highest quality |

> Temperature: Keep at `1.0` for Gemini 3 models. Lower values may cause looping.

**Thought Signatures:** For multi-turn conversations, return thought signatures exactly as received to maintain reasoning context.

**Batch API:** Available for Gemini 3 Flash with 50% cost savings.

### Gemini 3 Pro Image Preview

| Property | Value |
|----------|-------|
| Model ID | `gemini-3-pro-image-preview` |
| Input Cost | $2.00 / M (text) |
| Output Cost | $0.134 / image |

**Best For:** Image generation tasks.

### Gemini 3 Deep Think

| Property | Value |
|----------|-------|
| Availability | Google AI Ultra subscribers only |

**Best For:** Complex reasoning in math, science, and logic.

### Gemini 2.5 Series (Available as Fallback)

| Model | Model ID | Notes |
|-------|----------|-------|
| Gemini 2.5 Pro | `gemini-2.5-pro` | Previous flagship |
| Gemini 2.5 Flash | `gemini-2.5-flash` | Cost-effective |
| Gemini 2.5 Flash Image | `gemini-2.5-flash-image` | Image generation |

---

## Embeddings & Specialized Models

### Voyage AI (Embeddings)

#### Voyage 4 Family — NEW Jan 15, 2026

The Voyage 4 family introduces **shared embedding space** (all models produce compatible embeddings) and **MoE architecture**.

| Model | Model ID | Price/1M tokens | Key Feature |
|-------|----------|-----------------|-------------|
| **Voyage 4 Large** | `voyage-4-large` | $0.12 | Flagship; MoE architecture; 40% lower serving cost |
| **Voyage 4** | `voyage-4` | $0.06 | Mid-sized; approaches voyage-3-large quality |
| **Voyage 4 Lite** | `voyage-4-lite` | $0.02 | Lightweight; approaches voyage-3.5 quality |
| **Voyage 4 Nano** | `voyage-4-nano` | Free (Apache 2.0) | Open-weight, available on Hugging Face |

**Shared Embedding Space:** All four Voyage 4 models produce compatible embeddings. You can embed queries with `voyage-4-lite` and retrieve documents embedded with `voyage-4-large` — enabling asymmetric retrieval that optimizes cost without sacrificing quality.

**Matryoshka Dimensions:** All models support 2048, 1024, 512, and 256 dimensions.

**Quantization:** 32-bit float, 8-bit signed/unsigned integer, and binary precision.

**Free Tier:** First 200 million tokens free.

#### voyage-multimodal-3.5 (Text + Images + Video)

| Property | Value |
|----------|-------|
| Model | `voyage-multimodal-3.5` |
| API Method | `vo.multimodal_embed(inputs, model="voyage-multimodal-3.5")` |
| Auth | `VOYAGE_API_KEY` environment variable |
| Dimensions | 1024 (default), also 256, 512, 2048 (Matryoshka) |
| Context | 32,000 tokens |
| Input Format | List of lists: `[[text, PIL.Image, ...], ...]` |
| Text Cost | $0.12 / million tokens |
| Image Cost | $0.60 / billion pixels |

**Best For:** Multimodal RAG systems where documents contain visual content (charts, diagrams). Now also supports video frames (Jan 2026).

**Similarity Threshold Guidance:**

| Model | Recommended Threshold | Typical Score Range |
|-------|----------------------|---------------------|
| Voyage 4 Large (text-only) | 0.7 | 0.65 - 0.85 |
| `voyage-multimodal-3.5` | **0.5** | 0.45 - 0.65 |

#### Legacy Voyage Models (Still Available)

| Model | Model ID | Notes |
|-------|----------|-------|
| voyage-3-large | `voyage-3-large` | Previous text flagship — still works, use Voyage 4 Large for new projects |
| voyage-code-3 | `voyage-code-3` | Code-specialized |
| voyage-context-3 | `voyage-context-3` | Long-context specialized |

**Python Example (Voyage 4):**
```python
import voyageai

vo = voyageai.Client()

# Text embeddings
result = vo.embed(
    texts=["Your text here"],
    model="voyage-4-large",
    input_type="document",
)
embeddings = result.embeddings

# Multimodal embeddings
from PIL import Image
result = vo.multimodal_embed(
    inputs=[["Text here", Image.open("chart.png")]],
    model="voyage-multimodal-3.5",
    input_type="document",
)
```

### Jina AI (Reranking)

#### Jina Reranker v3 (Recommended)

| Property | Value |
|----------|-------|
| Model | `jina-reranker-v3` |
| Parameters | 0.6B (based on Qwen3-0.6B) |
| API Endpoint | `https://api.jina.ai/v1/rerank` |
| Auth Header | `Authorization: Bearer YOUR_KEY` |
| Max Input | 131K tokens |
| Batch Size | Up to 64 documents simultaneously |
| BEIR Score | 61.94 nDCG-10 |

**Best For:** Listwise reranking with highest accuracy. Now also available on Elastic Inference Service (Feb 2026).

**Note:** CC-BY-NC-4.0 license for self-hosted. Use API for commercial.

#### Jina Reranker v2 (Low-latency)

| Property | Value |
|----------|-------|
| Model | `jina-reranker-v2-base-multilingual` |
| API Endpoint | `https://api.jina.ai/v1/rerank` |
| Auth Header | `Authorization: Bearer YOUR_KEY` |

**Best For:** Low-latency reranking, agentic workflows (SQL table/function selection).

#### Jina Reranker m0 (Multimodal)

| Property | Value |
|----------|-------|
| Model | `jina-reranker-m0` |

**Best For:** Multimodal multilingual reranking; ranks visual documents across 29 languages.

### Image Generation

| Provider | Model | Model ID |
|----------|-------|----------|
| OpenAI | DALL-E 3 | `dall-e-3` |
| Google | Gemini 3 Image | `gemini-3-pro-image-preview` |
| Google | Veo 3.1 (Video) | `veo-3.1` |

---

## Cost Comparison (per 1M tokens)

| Model | Input | Output | Total (1:1 ratio) | Use Case Tier |
|-------|-------|--------|-------------------|---------------|
| **Gemini 3 Flash** | $0.50 | $3.00 | **$3.50** | Budget + Performance |
| Claude Haiku 4.5 | $1.00 | $5.00 | $6.00 | Budget |
| GPT-5.2 / GPT-5.2-Codex | $1.75 | $14.00 | $15.75 | Balanced |
| Claude Sonnet 4.5 | $3.00 | $15.00 | $18.00 | Premium Coding |
| Claude Opus 4.6 | $5.00 | $25.00 | $30.00 | Maximum Quality |
| GPT-5.2 Pro | $21.00 | $168.00 | $189.00 | Critical Tasks |

**Cost Tiers (Updated February 2026):**
- **Budget + High Quality:** Gemini 3 Flash ($3.50/M) — Best value, frontier reasoning
- **Budget:** Claude Haiku 4.5 ($6/M)
- **Balanced:** GPT-5.2 ($15.75/M) — includes Codex variant at same price
- **Premium Coding:** Claude Sonnet 4.5 ($18/M) — Best for agentic coding
- **Maximum Quality:** Claude Opus 4.6 ($30/M), GPT-5.2 Pro

---

## API Access

### Recommended: OpenRouter (New Projects)

> **All new projects should use [OpenRouter](https://openrouter.ai) as the unified AI gateway.** One API key, one format, all models. See [infrastructure-service-layers.md](./infrastructure-service-layers.md) for full details.

```bash
# OpenRouter — single API for all models
OPENROUTER_API_KEY=sk-or-...
```

```bash
curl https://openrouter.ai/api/v1/chat/completions \
  -H "Authorization: Bearer $OPENROUTER_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model": "anthropic/claude-sonnet-4-5", "messages": [...]}'
```

Model IDs use the format `provider/model-id` (e.g. `anthropic/claude-sonnet-4-5`, `openai/gpt-5.2`, `google/gemini-3-flash-preview`).

### Direct Provider APIs (Legacy / Provider-Specific Features)

The patterns below are for direct provider access. Use only when you need provider-specific features not available through OpenRouter.

### Anthropic

```bash
curl https://api.anthropic.com/v1/messages \
  -H "x-api-key: $ANTHROPIC_API_KEY" \
  -H "anthropic-version: 2023-06-01" \
  -H "content-type: application/json" \
  -d '{"model": "claude-sonnet-4-5", "max_tokens": 1024, "messages": [...]}'
```

### OpenAI

```bash
curl https://api.openai.com/v1/chat/completions \
  -H "Authorization: Bearer $OPENAI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model": "gpt-5.2", "messages": [...]}'
```

### Google Gemini

```bash
# Gemini 3 Flash (cost-effective)
curl "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=$GOOGLE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "contents": [...],
    "generationConfig": {
      "temperature": 1.0,
      "thinking_level": "MEDIUM"
    }
  }'

# Gemini 3 Pro (highest quality)
curl "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-preview:generateContent?key=$GOOGLE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"contents": [...]}'
```

---

## Deprecated Models (Do Not Use)

| Deprecated Model | Replacement |
|------------------|-------------|
| Claude 3.5 Sonnet | Claude Sonnet 4.5 |
| Claude 3.7 Sonnet | Claude Sonnet 4.5 |
| Claude Opus 4.1 | Claude Opus 4.6 |
| Claude Opus 4.5 | Claude Opus 4.6 |
| GPT-4 Turbo | GPT-5.2 |
| GPT-4o / GPT-4o-mini | GPT-5.2 / GPT-5.2 Instant |
| GPT-5 / GPT-5-mini | GPT-5.2 series (preferred) |
| GPT-5-Codex | GPT-5.2-Codex |
| voyage-3-large | Voyage 4 Large (for new projects) |
| Gemini 2.5 Flash | Gemini 3 Flash |
| Gemini 2.5 Pro | Gemini 3 Pro Preview (or Gemini 3 Flash for cost) |
| Gemini 2.0 Pro | Gemini 3 Pro Preview |

---

## Model Selection Decision Tree

```
Is cost the primary concern?
├── YES → Gemini 3 Flash (best price/performance)
│         └── If need Claude-style alignment → Claude Haiku 4.5
│         └── If need OpenAI ecosystem → GPT-5.2 Instant
└── NO → Continue...

Is this high-volume extraction/analysis (docs, logs, data)?
├── YES → Gemini 3 Flash
└── NO → Continue...

Is this primarily coding/agentic work?
├── YES → Claude Sonnet 4.5 (highest SWE-bench)
│         └── Need flagship reasoning? → Claude Opus 4.6
│         └── Fast iteration needed? → Gemini 3 Flash
│         └── OpenAI ecosystem? → GPT-5.2-Codex
└── NO → Continue...

Need maximum speed with quality?
├── YES → Gemini 3 Flash (3x faster than 2.5 Pro)
└── NO → Continue...

Is this a critical/high-stakes task?
├── YES → Claude Opus 4.6 or GPT-5.2 Pro
└── NO → Continue...

Is this multimodal (images/video/audio)?
├── YES → Gemini 3 Flash (cheaper) or Gemini 3 Pro (max quality)
└── NO → Claude Sonnet 4.5 (default)

Need embeddings?
├── Text-only → Voyage 4 Large (or Voyage 4 Lite for budget)
├── Multimodal → voyage-multimodal-3.5
└── Asymmetric retrieval → Query with Voyage 4 Lite, docs with Voyage 4 Large

Need reranking?
├── Highest accuracy → Jina Reranker v3
├── Low latency → Jina Reranker v2
└── Multimodal → Jina Reranker m0
```

---

## Environment Variables

Standard environment variable names across all projects:

```bash
# OpenRouter (recommended for new projects — unified AI gateway)
OPENROUTER_API_KEY=sk-or-...

# Direct provider keys (legacy / provider-specific features only)
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
GOOGLE_API_KEY=...

# Voyage AI (Embeddings)
VOYAGE_API_KEY=...

# Jina AI (Reranking)
JINA_API_KEY=...

# Pinecone (Vector Storage)
PINECONE_API_KEY=...
PINECONE_ENVIRONMENT=...
PINECONE_INDEX_NAME=...

# LangSmith (Observability)
LANGCHAIN_API_KEY=...
LANGSMITH_ENDPOINT=https://eu.api.smith.langchain.com

# WorkOS (Identity & Access — new projects)
WORKOS_API_KEY=...
WORKOS_CLIENT_ID=...

# Composio (Tool & API Execution — agentic products)
COMPOSIO_API_KEY=...
```

---

## Changelog

| Date | Changes |
|------|---------|
| 2026-03-03 | Added OpenRouter as recommended AI gateway for new projects. Added WorkOS and Composio environment variables. Updated API access section with OpenRouter-first approach. See infrastructure-service-layers.md. |
| 2026-02-08 | **Major update:** Added Claude Opus 4.6 (Feb 5 release). Added GPT-5.3-Codex (Feb 5 release). Added Voyage 4 family (Jan 15 release). Updated Jina to recommend v3. Added OpenAI o-series reasoning models. Updated cost tables, decision tree, deprecated list. Moved Claude Opus 4.5 to deprecated. |
| 2026-01-16 | Added voyage-multimodal-3.5 for multimodal RAG (text + images). Updated recommended models table. Added Python usage examples. |
| 2025-12-21 | Added Gemini 3 Flash (released Dec 17). Updated cost tables and decision tree. Flash now recommended for cost-sensitive and high-volume use cases. |
| 2025-12-13 | Created single source of truth. Added GPT-5.2 series, Gemini 3, Claude Opus 4.5. |
| 2025-10-22 | (Previous version embedded in ai-api-guide.md) |

---

## Related Documentation

- **Infrastructure Service Layers:** [infrastructure-service-layers.md](./infrastructure-service-layers.md) — OpenRouter, Composio, WorkOS
- **Full API Integration Guide:** [ai-api-guide.md](./ai-api-guide.md) — Provider-specific patterns (legacy)
- **Prompting Best Practices:** [prompting-guide.md](./prompting-guide.md)
- **Development Process:** [development/development-process.md](./development/development-process.md)
