import Anthropic from "@anthropic-ai/sdk";
import * as dotenv from "dotenv";
dotenv.config();

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// --- Tool definitions ---
const tools: Anthropic.Tool[] = [
  {
    name: "read_file",
    description: "Read the contents of a file by path",
    input_schema: {
      type: "object" as const,
      properties: {
        path: { type: "string", description: "Absolute path to the file" },
      },
      required: ["path"],
    },
  },
  {
    name: "write_file",
    description: "Write content to a file",
    input_schema: {
      type: "object" as const,
      properties: {
        path: { type: "string", description: "Absolute path to the file" },
        content: { type: "string", description: "Content to write" },
      },
      required: ["path", "content"],
    },
  },
  {
    name: "run_command",
    description: "Run a shell command and return its output",
    input_schema: {
      type: "object" as const,
      properties: {
        command: { type: "string", description: "Shell command to run" },
      },
      required: ["command"],
    },
  },
];

// --- Tool execution ---
import * as fs from "fs";
import { execSync } from "child_process";

function executeTool(name: string, input: Record<string, string>): string {
  switch (name) {
    case "read_file":
      return fs.readFileSync(input.path, "utf-8");
    case "write_file":
      fs.writeFileSync(input.path, input.content);
      return `Written to ${input.path}`;
    case "run_command":
      return execSync(input.command, { encoding: "utf-8" });
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// --- Agentic loop ---
async function agentLoop(task: string, maxIterations = 10): Promise<string> {
  const messages: Anthropic.MessageParam[] = [
    { role: "user", content: task },
  ];

  for (let i = 0; i < maxIterations; i++) {
    const response = await client.messages.create({
      model: "claude-opus-4-5",
      max_tokens: 4096,
      tools,
      messages,
    });

    console.log(`Iteration ${i + 1}: stop_reason=${response.stop_reason}`);

    // Add assistant response to history
    messages.push({ role: "assistant", content: response.content });

    // If done, return the final text
    if (response.stop_reason === "end_turn") {
      const text = response.content.find((b) => b.type === "text");
      return text?.type === "text" ? text.text : "Task completed.";
    }

    // Process tool calls
    if (response.stop_reason === "tool_use") {
      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const block of response.content) {
        if (block.type !== "tool_use") continue;

        console.log(`  Calling tool: ${block.name}`, block.input);
        const result = executeTool(
          block.name,
          block.input as Record<string, string>
        );
        console.log(`  Result: ${result.slice(0, 100)}...`);

        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: result,
        });
      }

      messages.push({ role: "user", content: toolResults });
    }
  }

  throw new Error(`Max iterations (${maxIterations}) reached`);
}

// Example usage
async function main() {
  const result = await agentLoop(
    "Read the file /tmp/test.txt and tell me how many words it contains. Create the file first with 'Hello world from Claude' if it doesn't exist."
  );
  console.log("\nFinal result:", result);
}

main().catch(console.error);
