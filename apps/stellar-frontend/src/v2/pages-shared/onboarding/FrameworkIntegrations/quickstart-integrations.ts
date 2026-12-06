import { buildDocsUrl } from "@/v2/lib/utils";
import pythonLogoUrl from "/images/integrations/python.png";
import langChainLogoUrl from "/images/integrations/langchain.png";
import liteLLMLogoUrl from "/images/integrations/litellm.png";
import openAILogoUrl from "/images/integrations/openai.png";
import openAIWhiteLogoUrl from "/images/integrations/openai-white.png";
import anthropicLogoUrl from "/images/integrations/anthropic.png";
import bedrockLogoUrl from "/images/integrations/bedrock.png";
import bedrockWhiteLogoUrl from "/images/integrations/bedrock-white.png";
import ragasLogoUrl from "/images/integrations/ragas.png";
import langGraphLogoUrl from "/images/integrations/langgraph.png";
import llamaIndexLogoUrl from "/images/integrations/llamaindex.png";
import haystackLogoUrl from "/images/integrations/haystack.png";
import dspyLogoUrl from "/images/integrations/dspy.png";
import geminiLogoUrl from "/images/integrations/gemini.png";
import groqLogoUrl from "/images/integrations/groq.png";

import functionDecoratorsCode from "@/integrations/integration-scripts/FunctionDecorators.py?raw";
import openAiCode from "@/integrations/integration-scripts/OpenAI.py?raw";
import anthropicCode from "@/integrations/integration-scripts/Anthropic.py?raw";
import bedrockCode from "@/integrations/integration-scripts/Bedrock.py?raw";
import geminiCode from "@/integrations/integration-scripts/Gemini.py?raw";
import langChainCode from "@/integrations/integration-scripts/LangChain.py?raw";
import langGraphCode from "@/integrations/integration-scripts/LangGraph.py?raw";
import llamaIndexCode from "@/integrations/integration-scripts/LlamaIndex.py?raw";
import haystackCode from "@/integrations/integration-scripts/Haystack.py?raw";
import liteLLMCode from "@/integrations/integration-scripts/LiteLLM.py?raw";
import ragasCode from "@/integrations/integration-scripts/Ragas.py?raw";
import groqCode from "@/integrations/integration-scripts/Groq.py?raw";
import dspyCode from "@/integrations/integration-scripts/DSPy.py?raw";

import { integrationLogsMap } from "@/integrations/integration-logs";

export type FrameworkIntegration = {
  label: string;
  logo: string;
  logoWhite?: string;
  colab: string;
  documentation: string;
  code: string;
  executionUrl?: string;
  executionLogs: string[];
};

export const QUICKSTART_INTEGRATIONS: FrameworkIntegration[] = [
  {
    label: "Function decorators",
    logo: pythonLogoUrl,
    colab: "",
    documentation: buildDocsUrl(
      "/tracing/advanced/log_traces",
      "#using-function-decorators",
    ),
    code: functionDecoratorsCode,
    executionLogs: integrationLogsMap.FunctionDecorators,
  },
  {
    label: "OpenAI",
    logo: openAILogoUrl,
    logoWhite: openAIWhiteLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/openai"),
    code: openAiCode,
    // executionUrl: "openai/run_stream",
    executionLogs: integrationLogsMap.OpenAI,
  },
  {
    label: "Anthropic",
    logo: anthropicLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/openai"),
    code: anthropicCode,
    // executionUrl: "anthropic/run_stream",
    executionLogs: integrationLogsMap.Anthropic,
  },
  {
    label: "Bedrock",
    logo: bedrockLogoUrl,
    logoWhite: bedrockWhiteLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/openai"),
    code: bedrockCode,
    executionLogs: integrationLogsMap.Bedrock,
  },
  {
    label: "Gemini",
    logo: geminiLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/openai"),
    code: geminiCode,
    executionLogs: integrationLogsMap.Gemini,
  },
  {
    label: "LangChain",
    logo: langChainLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/langchain"),
    code: langChainCode,
    executionLogs: integrationLogsMap.LangChain,
  },
  {
    label: "LangGraph",
    logo: langGraphLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/langchain"),
    code: langGraphCode,
    executionLogs: integrationLogsMap.LangGraph,
  },
  {
    label: "LlamaIndex",
    logo: llamaIndexLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/langchain"),
    code: llamaIndexCode,
    executionLogs: integrationLogsMap.LlamaIndex,
  },
  {
    label: "Haystack",
    logo: haystackLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/langchain"),
    code: haystackCode,
    executionLogs: integrationLogsMap.Haystack,
  },
  {
    label: "LiteLLM",
    logo: liteLLMLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/litellm"),
    code: liteLLMCode,
    executionLogs: integrationLogsMap.LiteLLM,
  },
  {
    label: "Ragas",
    logo: ragasLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/ragas"),
    code: ragasCode,
    executionLogs: integrationLogsMap.Ragas,
  },
  {
    label: "Groq",
    logo: groqLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/ragas"),
    code: groqCode,
    executionLogs: integrationLogsMap.Groq,
  },
  {
    label: "DSPy",
    logo: dspyLogoUrl,
    colab: "",
    documentation: buildDocsUrl("/integrations/ragas"),
    code: dspyCode,
    executionLogs: integrationLogsMap.DSPy,
  },
];
