"use strict";
/**
 * summarizer.ts - AI-powered article summarization
 *
 * Supports multiple backends:
 * 1. OpenAI API (set OPENAI_API_KEY env var)
 * 2. Anthropic API (set ANTHROPIC_API_KEY env var)
 * 3. Local LLM via Ollama (default, no API key needed)
 * 4. Fallback: extractive summary (no AI needed)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.summarize = summarize;
const formatter_1 = require("./formatter");
/**
 * Generate a 3-sentence summary of the article
 */
async function summarize(article) {
    const config = {
        openaiApiKey: process.env.OPENAI_API_KEY,
        openaiModel: process.env.OPENAI_MODEL || "gpt-4o-mini",
        anthropicApiKey: process.env.ANTHROPIC_API_KEY,
        anthropicModel: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514",
        ollamaUrl: process.env.OLLAMA_URL || "http://127.0.0.1:11434",
        ollamaModel: process.env.OLLAMA_MODEL || "llama3.2",
    };
    const prompt = (0, formatter_1.formatSummaryPrompt)(article);
    // Try OpenAI first
    if (config.openaiApiKey) {
        try {
            return await summarizeOpenAI(prompt, config);
        }
        catch (err) {
            process.stderr.write(`\x1b[33mOpenAI failed:\x1b[0m ${err.message}\n`);
        }
    }
    // Try Anthropic
    if (config.anthropicApiKey) {
        try {
            return await summarizeAnthropic(prompt, config);
        }
        catch (err) {
            process.stderr.write(`\x1b[33mAnthropic failed:\x1b[0m ${err.message}\n`);
        }
    }
    // Try Ollama (local)
    try {
        return await summarizeOllama(prompt, config);
    }
    catch (err) {
        process.stderr.write(`\x1b[33mOllama failed:\x1b[0m ${err.message}\n`);
    }
    // Fallback: extractive summary
    process.stderr.write(`\x1b[33mNo AI backend available. Using extractive summary.\x1b[0m\n`);
    process.stderr.write(`\x1b[90mSet OPENAI_API_KEY, ANTHROPIC_API_KEY, or run Ollama for AI summaries.\x1b[0m\n`);
    return extractiveSummary(article);
}
/**
 * OpenAI Chat Completions API
 */
async function summarizeOpenAI(prompt, config) {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.openaiApiKey}`,
        },
        body: JSON.stringify({
            model: config.openaiModel,
            messages: [
                {
                    role: "system",
                    content: "You are a concise article summarizer. Always respond with exactly 3 sentences.",
                },
                { role: "user", content: prompt },
            ],
            temperature: 0.3,
            max_tokens: 300,
        }),
    });
    if (!response.ok) {
        const body = await response.text();
        throw new Error(`OpenAI API ${response.status}: ${body.substring(0, 200)}`);
    }
    const data = (await response.json());
    return data.choices?.[0]?.message?.content?.trim() || "Summary unavailable.";
}
/**
 * Anthropic Messages API
 */
async function summarizeAnthropic(prompt, config) {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-api-key": config.anthropicApiKey,
            "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
            model: config.anthropicModel,
            max_tokens: 300,
            messages: [{ role: "user", content: prompt }],
            system: "You are a concise article summarizer. Always respond with exactly 3 sentences.",
        }),
    });
    if (!response.ok) {
        const body = await response.text();
        throw new Error(`Anthropic API ${response.status}: ${body.substring(0, 200)}`);
    }
    const data = (await response.json());
    return data.content?.[0]?.text?.trim() || "Summary unavailable.";
}
/**
 * Ollama local LLM API
 */
async function summarizeOllama(prompt, config) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    try {
        const response = await fetch(`${config.ollamaUrl}/api/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                model: config.ollamaModel,
                prompt,
                system: "You are a concise article summarizer. Always respond with exactly 3 sentences.",
                stream: false,
                options: {
                    temperature: 0.3,
                    num_predict: 300,
                },
            }),
            signal: controller.signal,
        });
        if (!response.ok) {
            throw new Error(`Ollama ${response.status}`);
        }
        const data = (await response.json());
        return data.response?.trim() || "Summary unavailable.";
    }
    finally {
        clearTimeout(timer);
    }
}
/**
 * Extractive summary fallback (no AI needed)
 * Picks the most representative sentences from the article.
 */
function extractiveSummary(article) {
    const text = article.textContent;
    // Split into sentences
    const sentences = text
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => {
        // Filter out very short or very long sentences
        const words = s.split(/\s+/).length;
        return words >= 5 && words <= 50;
    });
    if (sentences.length === 0) {
        return article.description || "No summary available.";
    }
    if (sentences.length <= 3) {
        return sentences.join(" ");
    }
    // Simple scoring: prefer sentences that appear early and contain key terms
    const titleWords = new Set(article.title.toLowerCase().split(/\s+/).filter((w) => w.length > 3));
    const scored = sentences.map((sentence, index) => {
        let score = 0;
        // Position bonus: first sentences are usually important
        if (index === 0)
            score += 5;
        else if (index === 1)
            score += 3;
        else if (index === 2)
            score += 2;
        // Title word overlap
        const words = sentence.toLowerCase().split(/\s+/);
        for (const w of words) {
            if (titleWords.has(w))
                score += 2;
        }
        // Sentence length: prefer medium-length sentences
        if (words.length >= 10 && words.length <= 30)
            score += 1;
        // Penalize sentences with too many special characters (likely not prose)
        const specialChars = (sentence.match(/[^a-zA-Z0-9\s.,!?'"()-]/g) || []).length;
        if (specialChars > 5)
            score -= 3;
        return { sentence, score, index };
    });
    // Sort by score, take top 3, then re-sort by position
    scored.sort((a, b) => b.score - a.score);
    const top3 = scored.slice(0, 3);
    top3.sort((a, b) => a.index - b.index);
    return top3.map((s) => s.sentence).join(" ");
}
//# sourceMappingURL=summarizer.js.map