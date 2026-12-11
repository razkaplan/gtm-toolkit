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

// The Gemini model `analyze --keywords` asks. The alias follows Google's
// newest flash model, so the default does not go stale the way a pinned name
// does ("gemini-pro" was hard-coded here long after it stopped being listed).
// Set ai.model in gtm.config.js to pin one.
export const DEFAULT_AI_MODEL = 'gemini-flash-latest';

export function aiModel(config: { ai?: { model?: string } } | null | undefined): string {
  return config?.ai?.model?.trim() || DEFAULT_AI_MODEL;
}
