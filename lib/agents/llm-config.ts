/**
 * LLM Configuration Helper
 * Supports both Azure OpenAI and standard OpenAI
 */

import { ChatOpenAI } from '@langchain/openai';
import { AzureChatOpenAI } from '@langchain/openai';

export interface LLMOptions {
  temperature?: number;
  modelName?: string;
}

export interface LLMTraceContext {
  runName?: string;
  requestId?: string;
  userId?: string;
  platform?: string;
  intent?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

function applyTraceConfig<T extends ChatOpenAI | AzureChatOpenAI>(
  model: T,
  traceContext?: LLMTraceContext
): T {
  if (!traceContext) return model;

  const tags = new Set<string>(traceContext.tags || []);
  if (traceContext.platform) tags.add(`platform:${traceContext.platform}`);
  if (traceContext.intent) tags.add(`intent:${traceContext.intent}`);

  const metadata: Record<string, unknown> = {
    ...(traceContext.metadata || {}),
  };

  if (traceContext.requestId) metadata.requestId = traceContext.requestId;
  if (traceContext.userId) metadata.userId = traceContext.userId;
  if (traceContext.platform) metadata.platform = traceContext.platform;
  if (traceContext.intent) metadata.intent = traceContext.intent;

  const config: Record<string, unknown> = {};
  if (traceContext.runName) config.runName = traceContext.runName;
  if (tags.size > 0) config.tags = Array.from(tags);
  if (Object.keys(metadata).length > 0) config.metadata = metadata;

  if (Object.keys(config).length === 0) return model;
  return model.withConfig(config) as T;
}

/**
 * Get configured LLM instance based on environment variables
 * Supports both Azure OpenAI and standard OpenAI
 */
export function getLLM(
  options: LLMOptions = {},
  traceContext?: LLMTraceContext
): ChatOpenAI | AzureChatOpenAI {
  const apiType = process.env.OPENAI_API_TYPE?.toLowerCase();

  if (apiType === 'azure') {
    // Use Azure OpenAI
    const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
    const apiKey = process.env.AZURE_OPENAI_API_KEY;
    const deployment = process.env.AZURE_OPENAI_DEPLOYMENT || 'gpt-4o';
    const apiVersion = process.env.AZURE_OPENAI_API_VERSION || '2024-12-01-preview';

    if (!endpoint || !apiKey) {
      throw new Error('Azure OpenAI configuration missing: AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_API_KEY are required');
    }

    const model = new AzureChatOpenAI({
      azureOpenAIApiKey: apiKey,
      azureOpenAIApiInstanceName: extractInstanceName(endpoint),
      azureOpenAIApiDeploymentName: deployment,
      azureOpenAIApiVersion: apiVersion,
      temperature: options.temperature ?? 0.3,
    });
    return applyTraceConfig(model, traceContext);
  } else {
    // Use standard OpenAI
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey || apiKey === 'your_openai_api_key_here') {
      throw new Error('OpenAI API key not configured. Set OPENAI_API_KEY in .env.local');
    }

    const model = new ChatOpenAI({
      modelName: options.modelName || 'gpt-4o-mini',
      temperature: options.temperature ?? 0.3,
      openAIApiKey: apiKey,
    });
    return applyTraceConfig(model, traceContext);
  }
}

/**
 * Extract instance name from Azure OpenAI endpoint
 * Example: https://my-instance.cognitiveservices.azure.com/ -> my-instance
 */
function extractInstanceName(endpoint: string): string {
  try {
    const url = new URL(endpoint);
    const hostname = url.hostname;
    // Extract the first part before .cognitiveservices.azure.com
    const match = hostname.match(/^([^.]+)/);
    return match ? match[1] : hostname;
  } catch (error) {
    // If parsing fails, return the full endpoint and let Azure SDK handle it
    return endpoint;
  }
}

/**
 * Get model name for logging purposes
 */
export function getModelName(): string {
  const apiType = process.env.OPENAI_API_TYPE?.toLowerCase();
  
  if (apiType === 'azure') {
    return `Azure ${process.env.AZURE_OPENAI_DEPLOYMENT || 'gpt-4o'}`;
  } else {
    return 'gpt-4o-mini';
  }
}
