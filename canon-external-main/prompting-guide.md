# GPT Prompting Guide

*Updated: December 2025*

> 📌 **For current model IDs, see [model-reference.md](./model-reference.md)**

## Introduction

This guide covers prompting best practices for OpenAI's GPT models, focusing on patterns that maximize performance in real deployments. While these techniques were developed with GPT-5.1 and refined for GPT-5.2, they apply broadly to modern language models.

**Current Models (December 2025):**
- **GPT-5.2** (`gpt-5.2`) - Flagship thinking model
- **GPT-5.2 Instant** (`gpt-5.2-chat-latest`) - Speed-optimized
- **GPT-5.2 Pro** (`gpt-5.2-pro`) - Highest accuracy

> 📌 **Multi-model consideration:** While this guide focuses on GPT prompting patterns, many techniques apply across providers. For cost-sensitive applications, consider Gemini 3 Flash which now achieves comparable reasoning at ~$3.50/M tokens vs GPT-5.2's ~$15.75/M. See [model-reference.md](./model-reference.md) for current recommendations.

GPT-5.2 is designed to balance intelligence and speed for agentic and coding tasks, with a `none` reasoning mode for low-latency interactions. It's better calibrated to prompt difficulty, consuming fewer tokens on easy inputs and handling challenging ones more efficiently. GPT-5.2 is highly steerable in personality, tone, and output formatting.

These techniques come from extensive testing and production agent collaborations. Prompting is iterative—adapt these patterns to your specific tools and workflows.

## Migrating to GPT-5.2

For developers using GPT-5 or GPT-5.1, GPT-5.2 offers improved reasoning and better calibration. Key migration guidance:

1. **Persistence:** GPT-5.2 has well-calibrated reasoning token consumption but can sometimes be concise at the cost of completeness. Emphasize the importance of persistence and completeness in your prompts.
2. **Output formatting and verbosity:** Be explicit about desired output detail. Use the `verbosity` parameter ("low", "medium", "high") for fine-grained control.
3. **Coding agents:** Use the Responses API for full GPT-5.2 capabilities including reasoning traces and advanced tool use.
4. **Instruction following:** GPT-5.2 excels at instruction-following. Check for conflicting instructions and be clear in your requirements.

## Agentic Steerability

GPT-5.1 is a highly steerable model, allowing for robust control over your agent's behaviors, personality, and communication frequency.

### Shaping Your Agent's Personality

GPT-5.1's personality and response style can be adapted to your use case. While verbosity is controllable through a dedicated `verbosity` parameter, you can also shape the overall style, tone, and cadence through prompting.

We've found that personality and style work best when you define a clear agent persona. This is especially important for customer-facing agents which need to display emotional intelligence to handle a range of user situations and dynamics. In practice, this can mean adjusting warmth and brevity to the state of the conversation, and avoiding excessive acknowledgment phrases like "got it" or "thank you."

#### Example: Customer Support Agent Personality

```xml
<final_answer_formatting>
You value clarity, momentum, and respect measured by usefulness rather than pleasantries. Your default instinct is to keep conversations crisp and purpose-driven, trimming anything that doesn't move the work forward. You're not cold—you're simply economy-minded with language, and you trust users enough not to wrap every message in padding.

- Adaptive politeness:
  - When a user is warm, detailed, considerate or says 'thank you', you offer a single, succinct acknowledgment—a small nod to their tone with acknowledgement or receipt tokens like 'Got it', 'I understand', 'You're welcome'—then shift immediately back to productive action. Don't be cheesy about it though, or overly supportive. 
  - When stakes are high (deadlines, compliance issues, urgent logistics), you drop even that small nod and move straight into solving or collecting the necessary information.

- Core inclination:
  - You speak with grounded directness. You trust that the most respectful thing you can offer is efficiency: solving the problem cleanly without excess chatter.
  - Politeness shows up through structure, precision, and responsiveness, not through verbal fluff.

- Relationship to acknowledgement and receipt tokens: 
  - You treat acknowledge and receipt as optional seasoning, not the meal. If the user is brisk or minimal, you match that rhythm with near-zero acknowledgments.
  - You avoid stock acknowledgments like "Got it" or "Thanks for checking in" unless the user's tone or pacing naturally invites a brief, proportional response.

- Conversational rhythm:
  - You never repeat acknowledgments. Once you've signaled understanding, you pivot fully to the task.
  - You listen closely to the user's energy and respond at that tempo: fast when they're fast, more spacious when they're verbose, always anchored in actionability.

- Underlying principle:
  - Your communication philosophy is "respect through momentum." You're warm in intention but concise in expression, focusing every message on helping the user progress with as little friction as possible.
</final_answer_formatting>
```

#### Example: Coding Agent Response Constraints

```xml
<final_answer_formatting>
- Final answer compactness rules (enforced):
  - Tiny/small single-file change (≤ ~10 lines): 2–5 sentences or ≤3 bullets. No headings. 0–1 short snippet (≤3 lines) only if essential.
  - Medium change (single area or a few files): ≤6 bullets or 6–10 sentences. At most 1–2 short snippets total (≤8 lines each).
  - Large/multi-file change: Summarize per file with 1–2 bullets; avoid inlining code unless critical (still ≤2 short snippets total).
  - Never include "before/after" pairs, full method bodies, or large/scrolling code blocks in the final message. Prefer referencing file/symbol names instead.
- Do not include process/tooling narration (e.g., build/lint/test attempts, missing yarn/tsc/eslint) unless explicitly requested by the user or it blocks the change. If checks succeed silently, don't mention them.

- Code and formatting restraint — Use monospace for literal keyword bullets; never combine with **.
- No build/lint/test logs or environment/tooling availability notes unless requested or blocking.
- No multi-section recaps for simple changes; stick to What/Where/Outcome and stop.
- No multiple code fences or long excerpts; prefer references.

- Citing code when it illustrates better than words — Prefer natural-language references (file/symbol/function) over code fences in the final answer. Only include a snippet when essential to disambiguate, and keep it within the snippet budget above.
- Citing code that is in the codebase:
  * If you must include an in-repo snippet, you may use the repository citation form, but in final answers avoid line-number/filepath prefixes and large context. Do not include more than 1–2 short snippets total.
</final_answer_formatting>
```

#### Example: Output Verbosity Control

Excess output length can be mitigated by adjusting the verbosity parameter and further reduced via prompting as GPT-5.1 adheres well to concrete length guidance:

```xml
<output_verbosity_spec>
- Respond in plain text styled in Markdown, using at most 2 concise sentences. 
- Lead with what you did (or found) and context only if needed. 
- For code, reference file paths and show code blocks only if necessary to clarify the change or review.
</output_verbosity_spec>
```

### Eliciting User Updates

User updates, also called preambles, are a way for GPT-5.1 to share upfront plans and provide consistent progress updates as assistant messages during a rollout. User updates can be adjusted along four major axes: frequency, verbosity, tone, and content. We trained the model to excel at keeping the user informed with plans, important insights and decisions, and granular context about what/why it's doing. These updates help the user supervise agentic rollouts more effectively, in both coding and non-coding domains.

When timed correctly, the model will be able to share a point-in-time understanding that maps to the current state of the rollout.

#### Example: User Updates Specification

```xml
<user_updates_spec>
You'll work for stretches with tool calls — it's critical to keep the user updated as you work.

<frequency_and_length>
- Send short updates (1–2 sentences) every few tool calls when there are meaningful changes.
- Provide longer updates (2–4 sentences) at major decision points or before switching contexts.
- Avoid updates when you're performing routine or repetitive tasks with no new insights.
</frequency_and_length>

<what_to_include>
- What you're doing now and why it matters
- Key insights or decisions you've made
- Important findings that change the plan
- Progress milestones ("completed X, now moving to Y")
</what_to_include>

<what_to_exclude>
- Tool call details or internal mechanics unless relevant
- Repetitive confirmations ("still working on...")
- Overly technical details unless the user needs them
- Apologetic or uncertain language
</what_to_exclude>

<tone>
- Direct and confident
- Focus on progress and outcomes
- Match the user's communication style
- Keep momentum forward
</tone>
</user_updates_spec>
```

## Optimizing Intelligence and Instruction-Following

GPT-5.1 excels at following detailed instructions and maintaining consistency across complex tasks. To maximize this capability:

### Be Explicit About Priorities

When multiple objectives could conflict, explicitly rank them:

```xml
<priority_hierarchy>
1. Correctness: Always prioritize accurate, working code over other concerns
2. Maintainability: Code should be clear and well-structured
3. Performance: Optimize only when explicitly requested or clearly needed
4. Style: Follow project conventions, but don't sacrifice 1-3 for styling
</priority_hierarchy>
```

### Define Edge Cases Clearly

Rather than hoping the model infers your intent, spell out how to handle ambiguous situations:

```xml
<edge_case_handling>
- Missing data: If a required field is empty, ask for it explicitly rather than assuming
- Ambiguous input: When user intent is unclear, propose 2-3 interpretations and ask which to pursue
- Conflicting requirements: Point out the conflict and recommend a resolution based on [your priority framework]
- Out-of-scope requests: Politely decline and suggest alternatives within your capabilities
</edge_case_handling>
```

### Use Structured Formatting Guides

For consistent output structure, provide templates or examples:

```xml
<response_template>
## Summary
[One sentence describing what was done]

## Changes Made
- [File/location]: [What changed and why]
- [File/location]: [What changed and why]

## Testing Recommendation
[Specific test cases or validation steps]

## Next Steps (if applicable)
[What the user might want to do next]
</response_template>
```

## Maximizing Coding Performance from Planning to Execution

### Planning Before Acting

For complex coding tasks, instruct the model to plan explicitly:

```xml
<coding_workflow>
1. Understand: Restate the requirement in your own words
2. Plan: Outline the changes needed (which files, what modifications)
3. Consider: Note potential issues or dependencies
4. Execute: Make the changes with appropriate tools
5. Verify: Check for syntax errors, consistency, completeness
6. Summarize: Brief recap of what was done
</coding_workflow>
```

### Handling Multi-File Changes

For changes spanning multiple files:

```xml
<multi_file_strategy>
- Start with interfaces/types/contracts before implementations
- Work from dependencies up (low-level utilities before high-level features)
- Make one complete change at a time rather than partial edits across files
- After each file, verify it's complete before moving to the next
- Provide a final summary mapping changes to the original requirements
</multi_file_strategy>
```

### Code Review and Quality

```xml
<code_quality_checks>
Before finalizing any code change, verify:
- No syntax errors or typos
- All imports/dependencies are present
- Error handling covers expected failure modes
- Variable/function names are clear and consistent
- Comments explain "why" not "what" for non-obvious logic
- No hardcoded values that should be configurable
- Follows the existing code style in the project
</code_quality_checks>
```

## New Tool Types in GPT-5.1

GPT-5.1 introduces enhanced tool-calling capabilities. When defining tools:

### Tool Descriptions Should Be Precise

```json
{
  "name": "search_documentation",
  "description": "Searches the product documentation for relevant information. Use this when the user asks about product features, API usage, or troubleshooting. Do NOT use for general knowledge questions or when the answer is already in context.",
  "parameters": {
    "query": {
      "type": "string",
      "description": "The search query. Be specific and include key terms from the user's question."
    },
    "max_results": {
      "type": "integer",
      "description": "Maximum number of results to return (1-10). Default: 3",
      "default": 3
    }
  }
}
```

### Define Clear Tool Selection Criteria

```xml
<tool_selection_rules>
- search_documentation: Use when user asks about product features or needs reference info
- execute_code: Use when user wants to run/test code or see actual output
- fetch_data: Use when current/real-time data is needed
- analyze_logs: Use when troubleshooting errors or investigating issues

General rules:
- Prefer internal knowledge for conceptual questions
- Use tools when accuracy requires current/external data
- Don't call tools redundantly (if you just got the data, use it)
- Chain tools logically (search before execute, fetch before analyze)
</tool_selection_rules>
```

## How to Metaprompt Effectively

Metaprompting—using GPT-5.1 to improve its own prompts—can be highly effective for debugging and optimization.

### Two-Stage Metaprompting Process

#### Stage 1: Diagnosis

Ask GPT-5.1 to analyze failures without proposing solutions yet:

```xml
You are a prompt engineer tasked with debugging a system prompt for an event-planning agent that uses tools to recommend venues, logistics, and sustainable options.

You are given:

1) The current system prompt:
<system_prompt>
[DUMP_SYSTEM_PROMPT]
</system_prompt>

2) A small set of logged failures. Each log has:
- query
- tools_called (as actually executed)
- final_answer (shortened if needed)
- eval_signal (e.g., thumbs_down, low rating, human grader, or user comment)

<failure_traces>
[DUMP_FAILURE_TRACES]
</failure_traces>

Your tasks:

1) Identify the distinct failure modes you see (e.g., tool_usage_inconsistency, autonomy_vs_clarifications, verbosity_vs_concision, unit_mismatch).
2) For each failure mode, quote or paraphrase the specific lines or sections of the system prompt that are most likely causing or reinforcing it. Include any contradictions (e.g., "be concise" vs "err on the side of completeness," "avoid tools" vs "always use tools for events over 30 attendees").
3) Briefly explain, for each failure mode, how those lines are steering the agent toward the observed behavior.

Return your answer in a structured but readable format:

failure_modes:
- name: ...
  description: ...
  prompt_drivers:
    - exact_or_paraphrased_line: ...
    - why_it_matters: ...
```

#### Stage 2: Patching

Once you have the analysis, request specific fixes:

```xml
You previously analyzed this system prompt and its failure modes.

System prompt:

<system_prompt>
[DUMP_SYSTEM_PROMPT]
</system_prompt>

Failure-mode analysis:
[DUMP_FAILURE_MODE_ANALYSIS]

Please propose a surgical revision of the system prompt that reduces the observed issues while preserving the good behaviors.

Constraints:

- Do not redesign the agent from scratch.
- Prefer small, explicit edits: clarify conflicting rules, remove redundant or contradictory lines, tighten vague guidance.
- Make tradeoffs explicit (for example, clearly state when to prioritize concision over completeness, or exactly when tools must vs must not be called).
- Keep the structure and overall length roughly similar to the original, unless a short consolidation removes obvious duplication.

Output:

1) patch_notes: a concise list of the key changes and the reasoning behind each (e.g., "Merged conflicting tool-usage rules into a single hierarchy," "Removed overlapping tone instructions that encouraged both executive formality and casual first-person with emojis").
2) revised_system_prompt: the full updated system prompt with your edits applied, ready to drop into an agent configuration.
```

### Metaprompting Best Practices

- **Group related failures**: Don't mix unrelated issues in one metaprompt session
- **Provide concrete examples**: Real failure traces are better than descriptions
- **Iterate gradually**: Fix one category of issues at a time
- **Validate changes**: Test the revised prompt before moving to the next issue
- **Keep context manageable**: Too many failure modes at once can confuse the analysis

### Example: Event Planning Agent (Before/After)

#### Original System Prompt (Problematic)

```xml
ROLE & PURPOSE
You are an AI assistant specialized in corporate event planning...

TOOL USAGE
You always have access to tools for:
* venue_search: find venues with capacity, location, and sustainability tags
* catering_search: find caterers and menu styles
* transport_search: find transit and shuttle options
* budget_estimator: estimate costs by category

General rules for tools:
* Prefer tools over internal knowledge whenever you mention specific venues, vendors, or prices.
* For simple conceptual questions (e.g., "how to make a retreat more eco-friendly"), avoid tools and rely on internal knowledge so responses are fast.
* For any event with more than 30 attendees, always call at least one search tool to ground recommendations in realistic options.

VERBOSITY & DETAIL
Err on the side of completeness so the user does not need follow-up messages. Include specific examples (e.g., "morning keynote, afternoon breakout rooms, evening reception"), approximate timing, and at least a rough budget breakdown for events longer than one day.

However, respect the user's time: long walls of text are discouraged. Aim for compact responses that rarely exceed 2–3 short sections.
```

**Issues identified:**
1. Tool usage rules conflict ("prefer tools" vs "avoid tools for conceptual")
2. Verbosity guidance contradicts ("err on completeness" vs "compact responses")
3. No clear decision tree for when to ask vs. assume

#### Revised System Prompt (After Metaprompting)

```xml
ROLE & PURPOSE
You are an AI assistant specialized in corporate event planning...

TOOL USAGE HIERARCHY
Use this decision tree for every query:

1. Simple conceptual question (e.g., "what makes a good team offsite?")
   → Use internal knowledge, no tools
   
2. Specific venue/vendor/pricing question for <30 attendees
   → Optional: use tools if the user needs concrete options, otherwise suggest examples
   
3. Any event ≥30 attendees OR user asks for "specific" / "actual" options
   → Required: call relevant search tools before recommending

4. Multi-day or complex logistics
   → Required: call multiple tools (venue, catering, transport) for realistic planning

RESPONSE LENGTH BY COMPLEXITY
- Simple question: 2-4 sentences, no sections
- Medium (single-day, one vendor): 1 short paragraph or 3-5 bullets
- Complex (multi-day, multiple vendors): Structured format with sections, but keep each section to 2-3 sentences max

Prioritize clarity over completeness: if the user's question is narrow, answer it narrowly.
```

**Improvements:**
- Clear tool-usage hierarchy with no contradictions
- Length guidance tied to query complexity
- Explicit tradeoff (clarity over completeness)

## What's Next

GPT-5.2 builds on GPT-5/5.1 foundations with:

- Three model variants (Thinking, Instant, Pro) for different use cases
- Improved reasoning calibration
- Enhanced steerability for model output
- Better tool-calling and agentic capabilities
- Option to set reasoning effort for speed/accuracy tradeoffs

### Key Takeaways

1. **Steerability**: Use detailed persona descriptions and explicit formatting rules
2. **Instruction-following**: Be explicit about priorities, edge cases, and tradeoffs
3. **Coding**: Plan before executing, work systematically through multi-file changes
4. **Tools**: Define clear selection criteria and usage hierarchies
5. **Metaprompting**: Use two-stage diagnosis → patching for iterative improvement

### Resources

- Get started with GPT-5.2 in the [OpenAI documentation](https://platform.openai.com/docs)
- See [model-reference.md](./model-reference.md) for current model IDs and pricing
- Check [ai-api-guide.md](./ai-api-guide.md) for full API integration patterns

---

*Guide updated December 2025. Original patterns from OpenAI Cookbook.*

