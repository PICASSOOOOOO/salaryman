import OpenAI from "openai";
import { resolveOpenAIClientConfig } from "./config";

export const openai = new OpenAI(resolveOpenAIClientConfig());
