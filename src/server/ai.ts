const requestTimeoutMs = 120_000

const providers = ['anthropic', 'openai', 'gemini', 'openrouter', 'ollama'] as const
type AiProvider = (typeof providers)[number]

const defaultBaseUrls: Record<AiProvider, string> = {
  anthropic: 'https://api.anthropic.com',
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  openrouter: 'https://openrouter.ai/api/v1',
  ollama: 'http://localhost:11434/v1',
}

export interface AiClientOptions {
  provider?: string
  apiKey?: string
  model?: string
  baseUrl?: string
}

function isAiProvider(value: string | undefined): value is AiProvider {
  return providers.includes(value as AiProvider)
}

export class AiClient {
  private readonly provider: AiProvider | null
  private readonly apiKey: string | undefined
  private readonly model: string | undefined
  private readonly baseUrl: string

  constructor(options: AiClientOptions) {
    this.provider = isAiProvider(options.provider) ? options.provider : null
    this.apiKey = options.apiKey
    this.model = options.model
    this.baseUrl = options.baseUrl || (this.provider ? defaultBaseUrls[this.provider] : '')
  }

  get configured(): boolean {
    if (!this.provider || !this.model) return false
    return this.provider === 'ollama' || Boolean(this.apiKey)
  }

  async complete(prompt: string): Promise<string> {
    if (!this.configured || !this.provider) throw new Error('La IA no está configurada')
    try {
      if (this.provider === 'anthropic') return await this.completeAnthropic(prompt)
      if (this.provider === 'gemini') return await this.completeGemini(prompt)
      return await this.completeOpenAiCompatible(prompt)
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') throw new Error('La IA tardó demasiado en responder')
      throw error
    }
  }

  private async completeOpenAiCompatible(prompt: string): Promise<string> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: this.model, messages: [{ role: 'user', content: prompt }], temperature: 0.7 }),
      signal: AbortSignal.timeout(requestTimeoutMs),
    })
    if (!response.ok) throw new Error(`La IA respondió con estado ${response.status}`)
    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const content = data.choices?.[0]?.message?.content
    if (!content) throw new Error('La IA no devolvió contenido')
    return content
  }

  private async completeAnthropic(prompt: string): Promise<string> {
    const response = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey ?? '',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model: this.model, max_tokens: 2048, messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(requestTimeoutMs),
    })
    if (!response.ok) throw new Error(`La IA respondió con estado ${response.status}`)
    const data = (await response.json()) as { content?: Array<{ type: string; text?: string }> }
    const content = data.content?.find((block) => block.type === 'text')?.text
    if (!content) throw new Error('La IA no devolvió contenido')
    return content
  }

  private async completeGemini(prompt: string): Promise<string> {
    const response = await fetch(`${this.baseUrl}/models/${this.model}:generateContent?key=${this.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      signal: AbortSignal.timeout(requestTimeoutMs),
    })
    if (!response.ok) throw new Error(`La IA respondió con estado ${response.status}`)
    const data = (await response.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
    const content = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('')
    if (!content) throw new Error('La IA no devolvió contenido')
    return content
  }
}
