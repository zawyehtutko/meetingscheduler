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

/**
 * Get configured LLM instance based on environment variables
 * Supports both Azure OpenAI and standard OpenAI
 */
export function getLLM(options: LLMOptions = {}): ChatOpenAI | AzureChatOpenAI {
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

    return new AzureChatOpenAI({
      azureOpenAIApiKey: apiKey,
      azureOpenAIApiInstanceName: extractInstanceName(endpoint),
      azureOpenAIApiDeploymentName: deployment,
      azureOpenAIApiVersion: apiVersion,
      temperature: options.temperature ?? 0.3,
    });
  } else {
    // Use standard OpenAI
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey || apiKey === 'your_openai_api_key_here') {
      throw new Error('OpenAI API key not configured. Set OPENAI_API_KEY in .env.local');
    }

    return new ChatOpenAI({
      modelName: options.modelName || 'gpt-4o-mini',
      temperature: options.temperature ?? 0.3,
      openAIApiKey: apiKey,
    });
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
