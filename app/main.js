import OpenAI from "openai";
import fs from "fs";

const Read = (args) => {
  if(!args || !args.file_path) return;
  const file_path = args.file_path;
  const data = fs.readFileSync(file_path, "utf-8");
  console.log(data);
}

const toolCall = {
  "Read": Read
}

function makeToolCall(name, argString) {
  const func = toolCall[name];
  const args = JSON.parse(argString);
  return func(args);
}

function parseToolCall(tool_call) {
  if(!tool_call || !tool_call.function || !tool_call.function.name || !tool_call.function.arguments) return;
  const name = tool_call.function.name;
  const argString = tool_call.function.arguments;
  return makeToolCall(name, argString);
}

function choiceParser(choice) {
  if(!choice || !choice.message || !choice.message) return;
  if(choice.message.tool_calls && choice.message.tool_calls.length > 0)
    choice.message.tool_calls.map(parseToolCall);
  else if(choice.message.content)
    console.log(choice.message.content);
}

async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

  const response = await client.chat.completions.create({
    model: "anthropic/claude-haiku-4.5",
    messages: [{ role: "user", content: prompt }],
    tools: [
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
      }
    ]
  });

  if (!response.choices || response.choices.length === 0) {
    throw new Error("no choices in response");
  }
  response.choices.map(choiceParser);
}

main();
