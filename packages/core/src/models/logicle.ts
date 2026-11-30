import { LlmModel } from '.'
import { openaiModels } from './openai'
import { anthropicModels } from './anthropic'
import { vertexModels } from './vertex'
import { geminiStudioCatalog } from './gemini'
import { perplexityModels } from './perplexity'

export const logicleModels: LlmModel[] = [
  ...openaiModels,
  ...anthropicModels,
  ...geminiStudioCatalog,
  ...vertexModels,
  ...perplexityModels,
].map((model) => ({ ...model, provider: 'logiclecloud' }))
