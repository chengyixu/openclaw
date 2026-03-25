/**
 * summarizer.ts - AI-powered article summarization
 *
 * Supports multiple backends:
 * 1. OpenAI API (set OPENAI_API_KEY env var)
 * 2. Anthropic API (set ANTHROPIC_API_KEY env var)
 * 3. Local LLM via Ollama (default, no API key needed)
 * 4. Fallback: extractive summary (no AI needed)
 */
import { ParsedArticle } from "./parser";
/**
 * Generate a 3-sentence summary of the article
 */
export declare function summarize(article: ParsedArticle): Promise<string>;
//# sourceMappingURL=summarizer.d.ts.map