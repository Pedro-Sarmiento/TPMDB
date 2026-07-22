import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiClient } from '../src/server/ai.js'

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body } as Response
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('configured', () => {
  it('is false without a provider', () => {
    expect(new AiClient({}).configured).toBe(false)
  })

  it('is false with a provider but no model', () => {
    expect(new AiClient({ provider: 'openai', apiKey: 'key' }).configured).toBe(false)
  })

  it('is false with a provider and model but no key, unless it is ollama', () => {
    expect(new AiClient({ provider: 'openai', model: 'gpt' }).configured).toBe(false)
    expect(new AiClient({ provider: 'ollama', model: 'llama3' }).configured).toBe(true)
  })

  it('is false for an unknown provider name', () => {
    expect(new AiClient({ provider: 'not-a-provider', apiKey: 'key', model: 'x' }).configured).toBe(false)
  })

  it('falls back to the provider default base url when baseUrl is an empty string', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }))
    vi.stubGlobal('fetch', fetchMock)

    await new AiClient({ provider: 'gemini', apiKey: 'key', model: 'gemini-x', baseUrl: '' }).complete('hi')

    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('https://generativelanguage.googleapis.com/v1beta/models/gemini-x'), expect.any(Object))
  })

  it('rejects complete() when not configured', async () => {
    await expect(new AiClient({}).complete('hi')).rejects.toThrow('La IA no está configurada')
  })
})

describe('OpenAI-compatible providers (openai, openrouter, ollama)', () => {
  it('sends an Authorization header and parses the completion', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: 'hola' } }] }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await new AiClient({ provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o-mini' }).complete('di hola')

    expect(result).toBe('hola')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.openai.com/v1/chat/completions')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test')
    expect(JSON.parse(init.body as string)).toMatchObject({ model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'di hola' }] })
  })

  it('omits the Authorization header for ollama', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: 'ok' } }] }))
    vi.stubGlobal('fetch', fetchMock)

    await new AiClient({ provider: 'ollama', model: 'llama3' }).complete('hi')

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://localhost:11434/v1/chat/completions')
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it('uses the openrouter base url', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: 'ok' } }] }))
    vi.stubGlobal('fetch', fetchMock)

    await new AiClient({ provider: 'openrouter', apiKey: 'key', model: 'x' }).complete('hi')

    expect(fetchMock).toHaveBeenCalledWith('https://openrouter.ai/api/v1/chat/completions', expect.any(Object))
  })

  it('throws on a non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false, 500)))
    await expect(new AiClient({ provider: 'openai', apiKey: 'key', model: 'x' }).complete('hi')).rejects.toThrow('500')
  })

  it('throws when the response has no content', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ choices: [] })))
    await expect(new AiClient({ provider: 'openai', apiKey: 'key', model: 'x' }).complete('hi')).rejects.toThrow('no devolvió contenido')
  })

  it('passes an abort signal so a slow provider does not hang forever', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: 'ok' } }] }))
    vi.stubGlobal('fetch', fetchMock)

    await new AiClient({ provider: 'openai', apiKey: 'key', model: 'x' }).complete('hi')

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('turns a timeout into a clear error message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(Object.assign(new Error('The operation was aborted'), { name: 'TimeoutError' })))
    await expect(new AiClient({ provider: 'openai', apiKey: 'key', model: 'x' }).complete('hi')).rejects.toThrow('tardó demasiado')
  })
})

describe('Anthropic', () => {
  it('sends the anthropic headers and parses the text block', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ content: [{ type: 'text', text: 'hola' }] }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await new AiClient({ provider: 'anthropic', apiKey: 'sk-ant', model: 'claude-x' }).complete('di hola')

    expect(result).toBe('hola')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    const headers = init.headers as Record<string, string>
    expect(headers['x-api-key']).toBe('sk-ant')
    expect(headers['anthropic-version']).toBe('2023-06-01')
  })
})

describe('Gemini', () => {
  it('builds the generateContent url and parses the candidate text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ candidates: [{ content: { parts: [{ text: 'hola' }] } }] }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await new AiClient({ provider: 'gemini', apiKey: 'key', model: 'gemini-2.0-flash' }).complete('di hola')

    expect(result).toBe('hola')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=key',
      expect.any(Object),
    )
  })
})
