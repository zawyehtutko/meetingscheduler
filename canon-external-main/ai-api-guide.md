# AI API Developer Guide

**Last Updated:** December 21, 2025  
**Purpose:** Comprehensive reference for integrating OpenAI, Anthropic, and Google AI APIs.

> **⚠️ NOTE (March 2026):** For all **new projects**, use **OpenRouter** as the unified AI model gateway instead of integrating with each provider directly. OpenRouter provides one API key, one format, and one billing relationship for all models (Claude, GPT, Gemini, etc.). See [infrastructure-service-layers.md](./infrastructure-service-layers.md). This document remains useful for provider-specific features and as reference for existing codebases.

> 📌 **For current model IDs and pricing, see [model-reference.md](./model-reference.md)** - the single source of truth for all model information.

---

## Table of Contents

1. [Overview](#overview)
2. [OpenAI GPT-5](#openai-gpt-5)
3. [Anthropic Claude](#anthropic-claude)
4. [Google Gemini](#google-gemini)
5. [Building a Model Router](#building-a-model-router)
6. [Quick Reference](#quick-reference)

---

## Overview

This guide consolidates the latest API specifications, authentication patterns, and best practices for working with the three major AI providers used in this project. **Always consult this document before implementing or modifying AI API integrations.**

### When to Use This Guide

- Before implementing any new AI model integration
- When debugging API errors or unexpected behavior
- When updating model versions or switching providers
- When implementing multi-model routing or fallback logic

---

## OpenAI GPT-5.2

> 📌 **See [model-reference.md](./model-reference.md) for current model IDs and pricing.**

### Models and Capabilities

**Current Best Models (December 2025):**
- **GPT-5.2** (`gpt-5.2`) - Flagship thinking model with deep reasoning
- **GPT-5.2 Instant** (`gpt-5.2-chat-latest`) - Speed-optimized for everyday tasks
- **GPT-5.2 Pro** (`gpt-5.2-pro`) - Highest accuracy for critical tasks
- **GPT-5** (`gpt-5`) - Previous flagship, still available
- **GPT-5 Mini** (`gpt-5-mini`) - Cost-effective fallback

**Key Features:**
- Context window: 400K tokens total (272K input + 128K output)
- Multimodal: Text, images (vision), and complex instructions
- Highly steerable with new controls for response length and reasoning detail
- Advanced tool/function calling with parallel execution

**DALL·E 3** (`dall-e-3`) - Latest image generation model
- Supports 1024×1024, 1024×1792, or 1792×1024 resolutions
- High-quality images with legible text rendering
- Auto-enhances prompts (returns `revised_prompt`)

**GPT-Realtime** - Voice conversation model
- Real-time speech-to-speech via WebSocket/WebRTC
- New voices: "Cedar" and "Marin"

### API Endpoints

**Base URL:** `https://api.openai.com/v1/`

#### Chat Completions (Standard)
```
POST /v1/chat/completions
```

**Request Example:**
```json
{
  "model": "gpt-5",
  "messages": [
    {"role": "system", "content": "You are a helpful assistant."},
    {"role": "user", "content": "Explain quantum computing briefly."}
  ],
  "max_tokens": 500,
  "temperature": 0.7,
  "verbosity": "medium",
  "reasoning_effort": "low"
}
```

#### Responses API (New, Recommended)
```
POST /v1/responses
```

**Why Use Responses API:**
- Unlocks full GPT-5 capabilities (reasoning traces, advanced tool use)
- Better state management with `store=True` flag
- Supports minimal reasoning mode and verbosity control
- Enables parallel tool usage

**Request Structure:**
```json
{
  "model": "gpt-5",
  "input": [
    {"role": "developer", "content": "System instructions here"},
    {"role": "user", "content": "User query here"}
  ],
  "text": {
    "format": "markdown",
    "verbosity": "medium"
  },
  "reasoning": {
    "budget": "minimal"
  },
  "tools": [...],
  "store": true
}
```

#### Image Generation
```
POST /v1/images/generations
```

**Request Example:**
```json
{
  "model": "dall-e-3",
  "prompt": "A serene watercolor painting of London at sunrise",
  "quality": "hd",
  "style": "vivid",
  "size": "1024x1024",
  "response_format": "url"
}
```

**Important:** DALL·E 3 only generates 1 image per request (`n=1`).

#### Audio Transcription
```
POST /v1/audio/transcriptions
```

Uses Whisper model (`whisper-1`) for speech-to-text.

### Authentication

**Header:**
```
Authorization: Bearer YOUR_API_KEY
```

### Key Parameters

#### New GPT-5 Parameters
- **verbosity** (`"low"`, `"medium"`, `"high"`) - Controls response length/detail
- **reasoning_effort** (`"minimal"`, `"low"`, `"medium"`, `"high"`) - Chain-of-thought depth
- **max_tokens** - Limit output length (shared with 400K context window)

#### Standard Parameters
- **temperature** (0-1) - Randomness in generation
- **top_p** - Nucleus sampling threshold
- **n** - Number of completions to generate
- **stop** - Stop sequences (array of strings)

### Python SDK Example

```python
import openai

openai.api_key = "YOUR_API_KEY"

response = openai.ChatCompletion.create(
    model="gpt-5",
    messages=[
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "Explain relativity in simple terms."}
    ],
    verbosity="medium",
    reasoning_effort="low",
    max_tokens=500
)

print(response.choices[0].message.content)
```

### Common Errors

**400 Bad Request**
- Malformed JSON or exceeding token limits
- Check that input + expected output ≤ 400K tokens

**401 Unauthorized**
- Missing or incorrect API key

**429 Too Many Requests**
- Rate limit exceeded
- Implement exponential backoff
- New accounts have lower limits; request increases as needed

**Empty Response / `finish_reason: "length"`**
- **GPT-5 and GPT-5-mini**: Token limit too low for reasoning models
- Both models consume tokens for internal reasoning that count against `max_completion_tokens`
- **Solution:** Increase token limits significantly:
  - Simple tasks: 3,000-5,000 tokens
  - Complex analysis: 5,000-10,000 tokens
- Monitor `usage.completion_tokens_details.reasoning_tokens` to optimize

**JSON Parsing Issues with GPT-5**
- **GPT-5 does NOT support `response_format={"type": "json_object"}`** in chat completions
- **Solution:** Use prompt-based JSON generation or responses API
- **GPT-5-mini:** Has edge case bugs with `response_format` - avoid if possible
- **Recommended:** Use responses API for GPT-5, chat completions for GPT-5-mini without `response_format`

**Responses API Best Practices**
- ✅ **Production-ready** - No regional restrictions (tested US/Europe)
- Use `max_output_tokens` (not `max_completion_tokens`)
- Check `response.status` for "completed", "incomplete", or "failed"
- Handle `incomplete_details.reason` when status is "incomplete"
- Extract text from `response.output` array (different structure than chat completions)

### Resources

- [OpenAI GPT-5 Developer Announcement](https://openai.com/index/introducing-gpt-5-for-developers/)
- [DALL·E 3 API Documentation](https://help.openai.com/en/articles/8555480-dalle-3-api)
- [GPT-Realtime Voice Model](https://openai.com/index/introducing-gpt-realtime/)
- [Model Release Notes](https://help.openai.com/en/articles/9624314-model-release-notes)

---

## Anthropic Claude

> 📌 **See [model-reference.md](./model-reference.md) for current model IDs and pricing.**

### Models and Versions

**Current Best Models (December 2025):**

#### Claude Opus 4.5 (Flagship)
- **Model ID:** `claude-opus-4-5-20251101`
- **Best for:** Complex reasoning, maximum quality, critical decisions
- **Context:** 1M tokens
- **Most powerful reasoning capabilities
- **Higher cost, use when quality is critical**

#### Claude Sonnet 4.5 (Recommended Default)
- **Model ID:** `claude-sonnet-4-5` (alias) or `claude-sonnet-4-5-20250929` (specific)
- **Best for:** Coding, balanced intelligence/speed/cost
- **Context:** 1M tokens
- **Recommended starting point for most tasks**

#### Claude Haiku 4.5
- **Model ID:** `claude-haiku-4-5`
- **Best for:** High-volume, real-time tasks
- **Speed:** 4-5× faster than Sonnet
- **Context:** 200K tokens
- **~90% of larger model performance at fraction of latency**

**All models support:**
- Multimodal input (text, images, PDFs)
- Vision capabilities (graphs, charts, mixed media)
- Extended thinking modes (internal chain-of-thought)
- Constitutional AI alignment

### API Endpoints

**Base URL:** `https://api.anthropic.com/v1`

#### Messages (Primary Endpoint)
```
POST /v1/messages
```

**Request Example:**
```json
{
  "model": "claude-sonnet-4-5",
  "messages": [
    {"role": "user", "content": "Summarize this document: ..."}
  ],
  "max_tokens": 1000,
  "temperature": 1.0
}
```

#### Other Endpoints
- `POST /v1/completions` - Legacy raw completion (mostly superseded)
- `POST /v1/embeddings` - Text embeddings
- `GET /v1/models` - List available models

### Authentication

**Required Headers:**
```
x-api-key: YOUR_ANTHROPIC_API_KEY
anthropic-version: 2023-06-01
Content-Type: application/json
```

**Important:** Unlike OpenAI, Anthropic uses `x-api-key` header (not `Authorization: Bearer`).

### Request Structure

**Top-Level Fields:**
- `model` (required) - Model ID string
- `messages` (required) - Array of message objects
- `max_tokens` (optional) - Output limit
- `temperature` (optional, 0-1, default ~1.0)
- `top_p`, `top_k` (optional) - Sampling parameters
- `stream` (optional boolean) - Enable streaming responses
- `stop_sequences` (optional array) - Stop generation at these strings

**Message Roles:**
- `user` - User input
- `assistant` - Assistant response
- `system` - System instructions (can be first message or separate field)

**Response Structure:**
```json
{
  "id": "msg-xyz123...",
  "model": "claude-sonnet-4-5",
  "role": "assistant",
  "content": [
    {
      "type": "text",
      "text": "Response content here..."
    }
  ],
  "stop_reason": "end_turn",
  "usage": {
    "input_tokens": 1500,
    "output_tokens": 300
  }
}
```

**Stop Reasons:**
- `end_turn` - Natural end of response
- `stop_sequence` - Hit a stop token
- `max_tokens` - Reached token limit

### Advanced Features

#### Tools and Function Calling
Claude supports tool definitions similar to OpenAI's function calling:
```json
{
  "tools": [
    {
      "name": "web_search",
      "description": "Search the web for information",
      "input_schema": {
        "type": "object",
        "properties": {
          "query": {"type": "string"}
        }
      }
    }
  ]
}
```

#### Streaming
Enable with `"stream": true` - API sends server-sent events with partial updates.

#### Prompt Caching
Reuse frequent prompts more cheaply with prompt_metadata or contextualHints (platform-specific).

### Python SDK Example

```python
import anthropic

client = anthropic.Anthropic(api_key="YOUR_ANTHROPIC_API_KEY")

response = client.messages.create(
    model="claude-haiku-4-5",
    max_tokens=500,
    messages=[
        {"role": "user", "content": "Give a one-paragraph intro to Claude AI."}
    ]
)

print(response.content)
```

### TypeScript SDK Example

```typescript
import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic({ 
  apiKey: process.env.ANTHROPIC_API_KEY 
});

const completion = await anthropic.messages.create({
  model: "claude-sonnet-4-5",
  max_tokens: 300,
  messages: [
    { role: "user", content: "What's the capital of Australia?" }
  ]
});

console.log(completion.content);
```

### Rate Limits

Rate limits measured in three dimensions:
1. **Requests per minute (RPM)**
2. **Input tokens per minute (TPM)**
3. **Output tokens per minute (TPM)**

**Error Response:** HTTP 429 with details on which limit was exceeded.

**Tiers:**
- Tier 1 (initial): ~5 requests/min, 20K tokens/min
- Automatically upgraded with usage (Tier 2, 3, 4)
- Check `Retry-After` header on 429 responses

**Best Practice:** Implement exponential backoff on 429 errors.

### Common Errors

**400 Bad Request**
- Prompt exceeds 200K tokens (without extended context enabled)

**401 Unauthorized**
- Missing or incorrect `x-api-key` header

**429 Too Many Requests**
- Rate limit exceeded - implement retry with backoff

**Safety Refusals**
- Returns 200 OK but content is a refusal message
- Check `stop_reason` for safety-related indicators

### Resources

- [Claude Models Overview](https://docs.claude.com/en/docs/about-claude/models/overview)
- [API Quickstart](https://docs.claude.com/en/docs/get-started)
- [Client SDKs](https://docs.claude.com/en/api/client-sdks)
- [Rate Limits Guide](https://docs.claude.com/en/api/rate-limits)
- [Claude Cookbook (Jupyter examples)](https://docs.claude.com/en/docs/get-started)

---

## Google Gemini

> 📌 **See [model-reference.md](./model-reference.md) for current model IDs and pricing.**

### Models and Capabilities

**Current Best Models (December 2025):**

#### Gemini 3 Pro Preview (Latest)
- **Model ID:** `gemini-3-pro-preview`
- **Best for:** Advanced reasoning, complex multimodal tasks
- **Context:** 1,000,000 tokens input, 64K output
- **Multimodal:** Text, images, audio, video, PDFs in one prompt
- **Highest accuracy in Gemini family**

#### Gemini 3 Deep Think
- **Availability:** Google AI Ultra subscribers only
- **Best for:** Complex reasoning in math, science, logic

#### Gemini 3 Flash (Recommended Cost-Effective) ⭐ NEW

- **Model ID:** `gemini-3-flash-preview` (or `gemini-3-flash` when GA)
- **Best for:** Cost-optimised bulk operations, real-time applications, fast agentic iteration
- **Context:** 1,048,576 tokens input, 65,536 output
- **Pricing:** $0.50/M input, $3.00/M output
- **Benchmarks:** 90.4% GPQA Diamond, 78% SWE-bench Verified
- **Speed:** 3× faster than Gemini 2.5 Pro

**Thinking Levels:** Configure reasoning depth via `thinking_level` parameter:
| Level | Use Case |
|-------|----------|
| `MINIMAL` | Fast responses, simple tasks |
| `LOW` | Light reasoning |
| `MEDIUM` | Balanced (default) |
| `HIGH` | Deep reasoning, complex tasks |

> ⚠️ **Temperature Warning:** Keep temperature at `1.0` (default) for Gemini 3 models. Values below 1.0 may cause looping or degraded reasoning performance.

**Key differentiator:** Matches or exceeds Gemini 3 Pro on most tasks while being dramatically cheaper and faster. This is now the recommended default for high-volume or cost-sensitive API calls.

#### Gemini 2.5 Flash (Legacy)
- **Model ID:** `gemini-2.5-flash`
- **Status:** Superseded by Gemini 3 Flash
- **When to use:** Only if Gemini 3 Flash not yet available in your region

#### Gemini Nano
- **Lightweight, on-device model**
- Available for Android/Pixel devices
- Offline AI without network access
- Accessed via Android ML SDKs (not cloud API)

#### Gemini 2.5 Flash Image
- **Model ID:** `gemini-2.5-flash-image` or `gemini-2.5-flash-image-preview`
- **Image generation and editing**
- Advanced capabilities: blending images, character consistency, natural language edits
- Uses world knowledge from Gemini
- ~$0.039 per 1024×1024 image
- Includes invisible SynthID watermark (automatic)

#### Veo 3.1
- **Model ID:** `veo-3.1` or `veo-3.1-fast`
- **Text-to-video generation**
- Produces ~8-second 720p or 1080p video clips with audio
- State-of-the-art quality
- Limited preview access

#### Gemini 2.5 Pro TTS
- **Model ID:** `gemini-2.5-pro-preview-tts`
- **Text-to-speech generation**
- Natural speech audio from text

### API Access

**Two main access methods:**

#### 1. Via Vertex AI (Google Cloud)
**Endpoint:** `https://us-central1-aiplatform.googleapis.com/v1/projects/PROJECT/locations/LOCATION/publishers/google/models/MODEL:predict`

**Authentication:** Google Cloud credentials (OAuth 2.0 or service account)

**Python Example (Vertex AI SDK):**
```python
from vertexai.preview.language_models import TextGenerationModel

model = TextGenerationModel.from_pretrained("google/gemini-3-flash-preview")
response = model.predict(
    "Explain quantum computing in simple terms.",
    temperature=1.0,  # Keep at 1.0 for Gemini 3
    max_output_tokens=500
)
print(response.text)
```

#### 2. Via Google GenAI SDK
**Simpler interface for developers**

**Python Example (Gemini 3 Flash):**
```python
from google import genai
from google.genai.models import GenerativeModel

client = genai.Client()  # Uses default credentials
model = GenerativeModel(name="gemini-3-flash-preview")

prompt = "List 5 key features of Python 3.11"
response = model.generate_text(
    prompt, 
    client=client, 
    temperature=1.0,  # Keep at 1.0 for Gemini 3
    candidate_count=1
)
print(response.result)
```

**Image Generation Example:**
```python
image_prompt = genai.ImagePrompt("<image URL or base64>")
edit_instruction = "Apply a pencil sketch filter to this image."

image_response = model.generate_image(
    [image_prompt, edit_instruction], 
    client=client
)

with open("edited.png", "wb") as f:
    f.write(image_response.images[0])
```

### Request Structure

**JSON Format (REST API):**
```json
{
  "contents": [
    {
      "role": "user",
      "parts": [
        {"text": "What is quantum computing?"}
      ]
    }
  ],
  "generationConfig": {
    "temperature": 1.0,
    "topP": 0.9,
    "topK": 40,
    "maxOutputTokens": 1000,
    "thinking_level": "MEDIUM",
    "stopSequences": ["END"],
    "candidateCount": 1
  },
  "safetySettings": [
    {
      "category": "HARM_CATEGORY_DANGEROUS_CONTENT",
      "threshold": "BLOCK_MEDIUM_AND_ABOVE"
    }
  ],
  "systemInstruction": "You are a helpful assistant.",
  "tools": []
}
```

> ⚠️ **Gemini 3 Temperature:** Keep at `1.0`. Lower values may cause looping or degraded performance.

**Key Fields:**
- `contents` - Array of message objects with roles and parts
- `generationConfig` - Temperature, tokens, stop sequences, etc.
- `safetySettings` - Content filter thresholds
- `systemInstruction` - Global system prompt
- `tools` - Function definitions (OpenAPI-style)

**Multimodal Parts:**
```json
{
  "parts": [
    {
      "text": "Describe this image:"
    },
    {
      "inlineData": {
        "mimeType": "image/png",
        "data": "...base64..."
      }
    }
  ]
}
```

### Advanced Features

#### Thinking Level (Gemini 3)
**Parameter:** `thinking_level` in `generationConfig`

Controls the depth of reasoning for Gemini 3 models:

```json
{
  "generationConfig": {
    "thinking_level": "MEDIUM"
  }
}
```

| Level | Behaviour |
|-------|-----------|
| `MINIMAL` | Fastest, lowest cost, minimal reasoning |
| `LOW` | Light reasoning |
| `MEDIUM` | Balanced (recommended default) |
| `HIGH` | Deep reasoning, highest quality, higher latency |

> **Note:** Higher thinking levels increase latency and cost but improve accuracy on complex tasks.

#### Thought Signatures (Multi-Turn Reasoning)

Gemini 3 returns Thought Signatures to maintain reasoning context across multi-turn conversations. These **must be included** in subsequent requests to preserve reasoning quality.

**Response includes:**
```json
{
  "candidates": [...],
  "thoughtSignature": "encrypted_signature_string"
}
```

**Include in next request:**
```json
{
  "contents": [...],
  "thoughtSignature": "encrypted_signature_string"
}
```

> ⚠️ Omitting thought signatures in multi-turn conversations will degrade reasoning quality.

#### Function Calling
Define tools with OpenAPI-style function specs:
```json
{
  "tools": [
    {
      "functionDeclarations": [
        {
          "name": "get_weather",
          "description": "Get current weather",
          "parameters": {
            "type": "object",
            "properties": {
              "location": {"type": "string"}
            }
          }
        }
      ]
    }
  ]
}
```

#### Structured Output
**Parameter:** `responseSchema`

Provide a JSON schema the response must conform to:
```json
{
  "generationConfig": {
    "responseSchema": {
      "type": "object",
      "properties": {
        "name": {"type": "string"},
        "age": {"type": "integer"}
      }
    }
  }
}
```

### Common Errors

**403 Forbidden**
- Model not enabled for your project
- Request quota increase via Google Cloud Console
- Start with `gemini-2.5-flash` (more widely available)

**429 Too Many Requests**
- Exceeded project quota
- Request increase via Console or reduce request rate

**Safety Filters**
- Response may be blocked or filtered if content violates policy
- Returns safe-completion indicator
- Adjust `safetySettings` if you have higher trust levels (enterprise)

**Large Binary Data**
- Image/video generation can take several seconds
- Results may be several MB
- Ensure HTTP client can handle binary data and large payloads

### Resources

- [Gemini Models Overview](https://ai.google.dev/gemini-api/docs/models)
- [Gemini 2.5 Flash Image Announcement](https://developers.googleblog.com/en/introducing-gemini-2-5-flash-image/)
- [Veo 3.1 Video Model](https://ai.google.dev/gemini-api/docs/video)
- [Vertex AI Generative AI Reference](https://cloud.google.com/vertex-ai/generative-ai/docs/model-reference/inference)
- [Gemini Cookbook (GitHub)](https://github.com/google-gemini/cookbook)
- [Developer Forum](https://discuss.ai.google.dev)

---

## Building a Model Router

### Purpose

A model router abstracts provider differences, enabling:
- Dynamic model switching without code changes
- A/B testing and cost optimization
- Automatic fallback on failures
- Unified interface for multiple providers

### Design Approach

**Strategy Pattern:** Separate client classes for each provider with common interface.

```python
class ModelRouter:
    def generate_text(self, provider, model, prompt, **kwargs):
        # Route to appropriate provider
        pass
```

### Example Implementation

```python
class OpenAIClient:
    def __init__(self, api_key):
        import openai
        openai.api_key = api_key
    
    def generate(self, prompt, **params):
        resp = openai.ChatCompletion.create(
            model=params.get("model", "gpt-5"),
            messages=[{"role": "user", "content": prompt}],
            temperature=params.get("temperature", 1),
            max_tokens=params.get("max_tokens", 512)
        )
        return {
            "text": resp.choices[0].message.content,
            "usage": resp.usage
        }

class AnthropicClient:
    def __init__(self, api_key):
        import anthropic
        self.client = anthropic.Anthropic(api_key=api_key)
    
    def generate(self, prompt, **params):
        resp = self.client.messages.create(
            model=params.get("model", "claude-sonnet-4-5"),
            messages=[{"role": "user", "content": prompt}],
            max_tokens=params.get("max_tokens", 512),
            temperature=params.get("temperature", 1)
        )
        return {
            "text": resp.content,
            "stop_reason": resp.stop_reason
        }

class GoogleClient:
    def __init__(self, project_id):
        from google import genai
        self.client = genai.Client()
    
    def generate(self, prompt, **params):
        model_name = params.get("model", "gemini-2.5-flash")
        gen_model = genai.GenerativeModel(name=model_name)
        result = gen_model.generate_text(
            prompt, 
            client=self.client,
            temperature=params.get("temperature", 1),
            max_output_tokens=params.get("max_tokens", 512)
        )
        return {"text": result.results[0].output}

class ModelRouter:
    def __init__(self, config):
        self.openai = OpenAIClient(config["openai_api_key"])
        self.anthropic = AnthropicClient(config["anthropic_api_key"])
        self.google = GoogleClient(config["google_project"])
    
    def generate_text(self, provider, model, prompt, **kwargs):
        if provider == "openai":
            return self.openai.generate(prompt, model=model, **kwargs)
        elif provider == "anthropic":
            return self.anthropic.generate(prompt, model=model, **kwargs)
        elif provider == "google":
            return self.google.generate(prompt, model=model, **kwargs)
        else:
            raise ValueError(f"Unknown provider: {provider}")
```

### Usage Example

```python
router = ModelRouter(config)

# Route long queries to Claude (better at long context)
if len(user_query) > 5000:
    provider, model = "anthropic", "claude-opus-4-1"
else:
    provider, model = "openai", "gpt-5"

answer = router.generate_text(provider, model, user_query)["text"]
print(answer)
```

### Integration Patterns

#### LangChain Integration
Wrap router in custom LLM class implementing `._call(prompt, stop=None)`.

#### Configuration-Based Routing
Use environment variables or config files:
```python
DEFAULT_MODEL = os.getenv("DEFAULT_MODEL", "OPENAI_GPT5")
```

#### Automatic Routing
Use logic or even an LLM to decide which model fits the query:
```python
# Routing by task type and cost optimisation (December 2025)

if requires_maximum_quality(task):
    provider, model = "anthropic", "claude-opus-4-5-20251101"
    
elif is_coding_task(user_prompt):
    # Claude Sonnet 4.5 leads SWE-bench
    provider, model = "anthropic", "claude-sonnet-4-5"
    
elif is_bulk_extraction(task) or cost_sensitive:
    # Gemini 3 Flash: frontier quality at $3.50/M
    provider, model = "google", "gemini-3-flash-preview"
    
elif len(user_prompt) > 50000:
    # Long context - Gemini has 1M window
    provider, model = "google", "gemini-3-flash-preview"
    
elif needs_speed:
    # Gemini 3 Flash is 3× faster than Pro models
    provider, model = "google", "gemini-3-flash-preview"
    
else:
    # Default balanced choice
    provider, model = "anthropic", "claude-sonnet-4-5"
```

### Response Normalization

Ensure consistent output format across providers:
```python
def normalize_response(provider_response):
    return {
        "text": extract_text(provider_response),
        "tokens_used": extract_usage(provider_response),
        "provider": provider_name
    }
```

### Error Handling & Fallback

```python
def generate_with_fallback(self, prompt, **kwargs):
    providers = [
        ("openai", "gpt-5"),
        ("anthropic", "claude-sonnet-4-5"),
        ("google", "gemini-2.5-flash")
    ]
    
    for provider, model in providers:
        try:
            return self.generate_text(provider, model, prompt, **kwargs)
        except Exception as e:
            log.warning(f"{provider} failed: {e}")
            continue
    
    raise Exception("All providers failed")
```

---

## Quick Reference

### Model IDs at a Glance

> 📌 **For the complete, up-to-date list, see [model-reference.md](./model-reference.md)**

| Provider | Model | ID | Best For |
|----------|-------|-----|----------|
| OpenAI | GPT-5.2 | `gpt-5.2` | Reasoning, coding |
| OpenAI | GPT-5.2 Instant | `gpt-5.2-chat-latest` | Speed-optimized |
| OpenAI | GPT-5.2 Pro | `gpt-5.2-pro` | Highest accuracy |
| OpenAI | DALL·E 3 | `dall-e-3` | Image generation |
| Anthropic | Claude Sonnet 4.5 | `claude-sonnet-4-5` | Balanced (recommended) |
| Anthropic | Claude Opus 4.5 | `claude-opus-4-5-20251101` | Maximum quality |
| Anthropic | Claude Haiku 4.5 | `claude-haiku-4-5` | Speed, high-volume |
| Google | Gemini 3 Pro | `gemini-3-pro-preview` | Complex reasoning |
| Google | Gemini 3 Flash | `gemini-3-flash-preview` | Cost-effective workhorse |
| Google | Gemini 2.5 Flash | `gemini-2.5-flash` | Legacy (use 3 Flash) |
| Google | Gemini 3 Image | `gemini-3-pro-image-preview` | Image generation |
| Google | Veo 3.1 | `veo-3.1` | Video generation |

### Authentication Headers

```bash
# OpenAI
Authorization: Bearer YOUR_API_KEY

# Anthropic
x-api-key: YOUR_ANTHROPIC_API_KEY
anthropic-version: 2023-06-01

# Google (via Vertex AI)
# Uses Google Cloud credentials (OAuth 2.0 or service account)
```

### Base URLs

```
OpenAI:    https://api.openai.com/v1/
Anthropic: https://api.anthropic.com/v1
Google:    https://us-central1-aiplatform.googleapis.com/v1/
           (or via GenAI SDK)
```

### Context Windows

| Model | Input | Output | Total |
|-------|-------|--------|-------|
| GPT-5 | 272K | 128K | 400K |
| Claude Sonnet/Opus/Haiku | 200K | - | 200K (1M beta) |
| Gemini 2.5 Pro/Flash | ~1M | 65K | ~1M |

### Pricing Considerations

**Most Cost-Effective (High Quality):**
- Gemini 3 Flash ($0.50/$3.00 per M tokens) ⭐ NEW BEST VALUE

**Most Cost-Effective (Speed Priority):**
- Claude Haiku 4.5
- GPT-5 Mini
- Gemini 3 Flash (also fast)

**Balanced:**
- Claude Sonnet 4.5 (recommended for coding)
- GPT-5.2

**Highest Quality (Most Expensive):**
- Claude Opus 4.5
- GPT-5.2 Pro

---

## Integration Checklist

Before implementing AI API integration:

- [ ] Verify model IDs are current (check this guide's date)
- [ ] Confirm API endpoints and authentication methods
- [ ] Check context window limits for your use case
- [ ] Implement proper error handling (400, 401, 429)
- [ ] Add exponential backoff for rate limits
- [ ] Store API keys in environment variables (never hardcode)
- [ ] Log token usage for cost monitoring
- [ ] Consider fallback providers for reliability
- [ ] Test with small requests first
- [ ] Review provider-specific features (tools, streaming, etc.)

---

## Changelog

**January 16, 2026** - Voyage Multimodal update
- Added voyage-multimodal-3.5 documentation (released Jan 15, 2026)
- Multimodal embeddings for text + images in unified vector space
- Within 0.29% of voyage-3-large on text benchmarks
- Recommended for RAG systems with visual content (charts, diagrams, PDFs)
- See model-reference.md for full API details and pricing

**December 21, 2025** - Gemini 3 Flash update
- Added Gemini 3 Flash (released Dec 17) as recommended cost-effective model
- Updated routing examples to prioritise Flash for bulk/cost-sensitive work
- Marked Gemini 2.5 Flash as legacy
- Updated pricing considerations with new cost tiers
- Added `thinking_level` parameter documentation (MINIMAL/LOW/MEDIUM/HIGH)
- Added Thought Signatures documentation for multi-turn reasoning
- Added temperature 1.0 warning for Gemini 3 models
- Updated Python SDK examples to use Gemini 3 Flash

**December 13, 2025** - Major update
- Updated to GPT-5.2 series, Claude Opus 4.5, Gemini 3 Pro
- Added references to model-reference.md as single source of truth
- Deprecated embedded model tables in favor of centralized reference

**October 22, 2025** - Initial version
- Compiled from official OpenAI, Anthropic, and Google documentation
- Includes GPT-5, Claude 4.5, and Gemini 2.5 specifications
- Added model router patterns and integration examples

---

## Additional Resources

### Official Documentation
- [OpenAI API Reference](https://platform.openai.com/docs)
- [Anthropic Claude Docs](https://docs.claude.com)
- [Google Gemini API](https://ai.google.dev/gemini-api/docs)

### Community & Support
- [OpenAI Developer Forum](https://community.openai.com)
- [Anthropic Developer Discord](https://discord.gg/anthropic)
- [Google AI Developer Forum](https://discuss.ai.google.dev)

### Related Canon Documentation
- [Model Reference](./model-reference.md) - Single source of truth for all model IDs and pricing
- [Prompting Guide](./prompting-guide.md) - Best practices for AI prompts
- [Development Process](./development/development-process.md) - AI-assisted coding workflow

