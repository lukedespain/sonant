import type { ThinkingConfigParam } from '@anthropic-ai/sdk/resources/messages/messages';

/**
 * The Claude model every brief generator calls. Anthropic retires models on a
 * schedule (Sonnet 4.5 went on 2026-11-30), so it lives in one place.
 */
export const BRIEF_MODEL = 'claude-sonnet-5-5';

/**
 * Sonnet 5.5 may think before it answers, and the thinking counts against
 * max_tokens: a 700-token reference call came back with no JSON at all. These
 * calls only fill in JSON, so thinking stays off. The API's name for off on this
 * model is between_tools; the SDK's types do not list it yet.
 */
export const NO_THINKING = { type: 'between_tools' } as unknown as ThinkingConfigParam;
