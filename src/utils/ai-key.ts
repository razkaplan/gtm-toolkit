// The Gemini API key for `analyze --keywords`. It belongs in the environment:
// gtm.config.js is committed with the project, and a key written there is
// published with it. `ai.apiKey` in the config is still read, for projects
// that already keep it there.
export function aiApiKey(
  config: { ai?: { apiKey?: string } } | null | undefined,
  env: Record<string, string | undefined> = process.env
): string | undefined {
  return config?.ai?.apiKey || env.GEMINI_API_KEY || undefined;
}
