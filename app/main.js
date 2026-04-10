import OpenAI from "openai";
import fs from "fs";
import { execSync } from "child_process";

const messages = []

const Read = (args) => {
  if(!args || !args.file_path) return;
  const file_path = args.file_path;
  const data = fs.readFileSync(file_path, "utf-8");
  return data;
}

const Write = (args) => {
  if(!args || !args.file_path || !args.content) return;
  fs.writeFileSync(args.file_path, args.content, "utf-8");
  return `Successfully wrote to ${args.file_path}`;
}

const Bash = (args) => {
  if(!args || !args.command) return;
  try {
    const output = execSync(args.command, { encoding: "utf-8", stderr: "pipe" });
    return output;
  } catch (e) {
    return `Error: ${e.stderr || e.message}`;
  }
}

const toolCall = {
  "Read": Read,
  "Write": Write,
  "Bash": Bash
}

function makeToolCall(name, argString) {
  const func = toolCall[name];
  const args = JSON.parse(argString);
  return func(args);
}

function parseToolCall(tool_call) {
  if(!tool_call || !tool_call.id || !tool_call.function || !tool_call.function.name || !tool_call.function.arguments) return;
  const name = tool_call.function.name;
  const argString = tool_call.function.arguments;
  const toolResponse = makeToolCall(name, argString);
  messages.push({
    "role": "tool",
    "tool_call_id": tool_call.id,
    "content": toolResponse
  })
}

function choiceParser(choice) {
  if(!choice || !choice.message || !choice.message) return;
  messages.push(choice.message);
  if(choice.message.tool_calls && choice.message.tool_calls.length > 0) {
    choice.message.tool_calls.map(parseToolCall);
    return false;
  } else if(choice.message.content) {
    console.log(choice.message.content);
    return true;
  }
}

const toolsDescription = [
  {
    "type": "function",
    "function": {
      "name": "Read",
      "description": "Read and return the contents of a file",
      "parameters": {
        "type": "object",
        "properties": {
          "file_path": {
            "type": "string",
            "description": "The path to the file to read"
          }
        },
        "required": ["file_path"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "Write",
      "description": "Write content to a file",
      "parameters": {
        "type": "object",
        "required": ["file_path", "content"],
        "properties": {
          "file_path": {
            "type": "string",
            "description": "The path of the file to write to"
          },
          "content": {
            "type": "string",
            "description": "The content to write to the file"
          }
        }
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "Bash",
      "description": "Execute a shell command",
      "parameters": {
        "type": "object",
        "required": ["command"],
        "properties": {
          "command": {
            "type": "string",
            "description": "The command to execute"
          }
        }
      }
    }
  }
]

async function makeApiCall(messages) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });
  return await client.chat.completions.create({
    model: "anthropic/claude-haiku-4.5",
    messages: messages,
    tools: toolsDescription
  });
}

async function loop() {
  while(true) {
    const response = await makeApiCall(messages);
    if (!response.choices || response.choices.length === 0) {
      throw new Error("no choices in response");
    }
    if(choiceParser(response.choices[0])) break;
  }
}

async function main() {
  const [, , flag, prompt] = process.argv;
  
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }
  messages.push({ role: "user", content: prompt });
  await loop();
}

main();
