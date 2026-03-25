import Anthropic from "@anthropic-ai/sdk";
import * as dotenv from "dotenv";
dotenv.config();

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

/**
 * Basic Agent Template
 * Single-turn: send a message, get a response.
 * Best for: classification, transformation, simple Q&A.
 */
async function basicAgent(userMessage: string): Promise<string> {
  const response = await client.messages.create({
    model: "claude-opus-4-5",
    max_tokens: 1024,
    system: `You are a helpful assistant. Be concise and accurate.`,
    messages: [{ role: "user", content: userMessage }],
  });

  const content = response.content[0];
  if (content.type !== "text") throw new Error("Unexpected response type");
  return content.text;
}

// Example usage
async function main() {
  const result = await basicAgent("What are the top 3 benefits of TypeScript?");
  console.log(result);
}

main().catch(console.error);
