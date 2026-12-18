import type { ApiType } from "./types";

export interface SetupField {
  key: "apiKey" | "baseUrl" | "accountId" | "apiVersion" | "region" | "project" | "deployment" | "host";
  labelAr: string;
  labelEn: string;
  placeholder: string;
  required?: boolean;
  secret?: boolean;
  helpAr?: string;
  helpEn?: string;
}

export interface SeedProvider {
  id: string;
  name: string;
  baseUrl: string;
  apiType: ApiType;
  env: string[];
  doc?: string;
  keyUrl?: string;
  domain: string;
  icon?: string;
  group: string;
  verified?: boolean;
  apiKeyOptional?: boolean;
  authoritativeUrl?: boolean;
  freeTier?: boolean;
  defaultModel?: string;
  suggestedModels?: string[];
  pausedModels?: Record<string, { messageAr: string; messageEn: string; alternative: string }>;
  setupNoteAr?: string;
  setupNoteEn?: string;
  setupFields?: SetupField[];
  extraHeaders?: Record<string, string>;
}

const KEY = (placeholder = "sk-...", helpAr?: string, helpEn?: string): SetupField[] => [
  { key: "apiKey", labelAr: "مفتاح API", labelEn: "API Key", placeholder, required: true, secret: true, helpAr, helpEn },
];

/**
 * Verified provider registry.
 * Every base URL below was cross-checked against the provider's own documentation
 * and the open-source models.dev registry (Nov 2026 snapshot). Fields marked
 * `authoritativeUrl` are locked to the documented value; all others also accept
 * the live models.dev URL when one exists.
 */
type Row = [
  id: string,
  name: string,
  baseUrl: string,
  apiType: ApiType,
  env: string[],
  group: string,
  domain: string,
  extras?: Partial<SeedProvider>,
];

const ROWS: Row[] = [
  // ── Featured gateways ────────────────────────────────────────────────────
  ["jarvisai", "Jarvis AI", "https://jarvisai.to/v1", "openai-responses", ["JARVIS_API_KEY"], "Featured", "jarvisai.to", {
    authoritativeUrl: true, verified: true, defaultModel: "gpt-6.1-sol",
    suggestedModels: ["gpt-6.1-sol", "gpt-6-astra", "gpt-6.3-astra"],
    doc: "https://jarvisai.to/guide/", keyUrl: "https://jarvisai.to",
    pausedModels: {
      "gpt-6.3-astra": {
        messageAr: "نموذج gpt-6.3-astra موقوف مؤقتًا من Jarvis AI. بدّل إلى gpt-6-astra أو gpt-6.1-sol.",
        messageEn: "gpt-6.3-astra is paused by Jarvis AI. Switch to gpt-6-astra or gpt-6.1-sol.",
        alternative: "gpt-6-astra",
      },
    },
    setupNoteAr: "بروتوكول Responses مع البث الإلزامي. استخدم مفتاح مجموعة Codex(GPT) — النماذج تُجلب تلقائيًا.",
    setupNoteEn: "Streaming Responses API only. Use a Codex(GPT) group key — models load automatically.",
    setupFields: KEY("sk-...", "مفتاح مجموعة Codex (GPT)", "Codex (GPT) group key"),
    extraHeaders: { "User-Agent": "codex_cli_rs/0.177.0", originator: "codex_cli_rs" },
  }],
  ["arena", "Arena AI", "https://api.arena.ai/v1", "openai-chat", ["ARENA_API_KEY"], "Featured", "arena.ai", {
    authoritativeUrl: true, verified: true, freeTier: true, defaultModel: "arena-auto",
    suggestedModels: ["arena-auto", "coding-router-preview", "claude-fable-5-2", "gpt-6.2-astra", "gemini-4-neon", "deepseek-v4p1-flash-1214", "kimi-k3p1-pro"],
    doc: "https://platform.arena.ai/docs/api", keyUrl: "https://platform.arena.ai",
    setupNoteAr: "بوابة Arena الرسمية: Chat Completions و Responses و Anthropic بمفتاح واحد. نموذج arena-auto يختار الأفضل تلقائيًا.",
    setupNoteEn: "Official Arena gateway: Chat Completions, Responses and Anthropic with one key. arena-auto routes for you.",
    setupFields: KEY("ARENA_API_KEY", "يُعرض مرة واحدة عند الإنشاء", "Shown once at creation"),
  }],
  ["openrouter", "OpenRouter", "https://openrouter.ai/api/v1", "openai-chat", ["OPENROUTER_API_KEY"], "Featured", "openrouter.ai", {
    authoritativeUrl: true, verified: true, icon: "openrouter", doc: "https://openrouter.ai/docs", keyUrl: "https://openrouter.ai/keys",
    setupFields: KEY("sk-or-v1-..."), extraHeaders: { "HTTP-Referer": "https://don-ai.local", "X-Title": "Don AI" },
  }],
  ["openai", "OpenAI", "https://api.openai.com/v1", "openai-chat", ["OPENAI_API_KEY"], "Global majors", "openai.com", {
    authoritativeUrl: true, verified: true, icon: "openai", doc: "https://platform.openai.com/docs", keyUrl: "https://platform.openai.com/api-keys",
    suggestedModels: ["gpt-5.5", "gpt-5.4", "gpt-4.1", "o4-mini"], setupFields: KEY("sk-proj-..."),
  }],
  ["anthropic", "Anthropic", "https://api.anthropic.com/v1", "anthropic", ["ANTHROPIC_API_KEY"], "Global majors", "anthropic.com", {
    authoritativeUrl: true, verified: true, icon: "anthropic", doc: "https://docs.anthropic.com", keyUrl: "https://console.anthropic.com/settings/keys",
    suggestedModels: ["claude-opus-5-5", "claude-sonnet-4-5", "claude-haiku-4-5"], setupFields: KEY("sk-ant-..."),
  }],
  ["google-gemini", "Google Gemini", "https://generativelanguage.googleapis.com/v1beta", "gemini", ["GEMINI_API_KEY", "GOOGLE_API_KEY"], "Global majors", "ai.google.dev", {
    authoritativeUrl: true, verified: true, icon: "google-gemini", freeTier: true, doc: "https://ai.google.dev/gemini-api/docs", keyUrl: "https://aistudio.google.com/apikey",
    suggestedModels: ["gemini-3-pro-preview", "gemini-2.5-flash", "gemini-2.5-pro"], setupFields: KEY("AIza..."),
  }],
  ["deepseek", "DeepSeek", "https://api.deepseek.com", "openai-chat", ["DEEPSEEK_API_KEY"], "Global majors", "deepseek.com", {
    authoritativeUrl: true, verified: true, icon: "deepseek", doc: "https://api-docs.deepseek.com", keyUrl: "https://platform.deepseek.com/api_keys",
    suggestedModels: ["deepseek-chat", "deepseek-reasoner"], setupFields: KEY("sk-...", "بدون /v1 في الرابط حسب الوثائق", "No /v1 suffix per official docs"),
  }],
  ["xai", "xAI (Grok)", "https://api.x.ai/v1", "openai-chat", ["XAI_API_KEY"], "Global majors", "x.ai", {
    authoritativeUrl: true, verified: true, icon: "xai", doc: "https://docs.x.ai/docs", keyUrl: "https://console.x.ai", setupFields: KEY("xai-..."),
  }],
  ["mistral", "Mistral AI", "https://api.mistral.ai/v1", "openai-chat", ["MISTRAL_API_KEY"], "Global majors", "mistral.ai", {
    authoritativeUrl: true, verified: true, icon: "mistral", doc: "https://docs.mistral.ai", keyUrl: "https://console.mistral.ai/api-keys", setupFields: KEY(),
  }],
  ["groq", "Groq", "https://api.groq.com/openai/v1", "openai-chat", ["GROQ_API_KEY"], "Global majors", "groq.com", {
    authoritativeUrl: true, verified: true, icon: "groq", freeTier: true, doc: "https://console.groq.com/docs", keyUrl: "https://console.groq.com/keys", setupFields: KEY("gsk_..."),
  }],
  ["cerebras", "Cerebras", "https://api.cerebras.ai/v1", "openai-chat", ["CEREBRAS_API_KEY"], "Global majors", "cerebras.ai", {
    authoritativeUrl: true, verified: true, icon: "cerebras", freeTier: true, doc: "https://inference-docs.cerebras.ai", keyUrl: "https://cloud.cerebras.ai", setupFields: KEY("csk-..."),
  }],
  ["meta", "Meta Llama API", "https://api.llama.com/compat/v1", "openai-chat", ["LLAMA_API_KEY", "META_LLM_API_KEY"], "Global majors", "llama.com", {
    authoritativeUrl: true, verified: true, icon: "meta", freeTier: true, doc: "https://llama.developer.meta.com/docs/features/openai-compatibility", keyUrl: "https://llama.developer.meta.com",
    setupFields: KEY("LLM|..."),
  }],
  ["perplexity", "Perplexity", "https://api.perplexity.ai", "openai-chat", ["PERPLEXITY_API_KEY"], "Global majors", "perplexity.ai", {
    authoritativeUrl: true, verified: true, icon: "perplexity", doc: "https://docs.perplexity.ai", keyUrl: "https://www.perplexity.ai/settings/api",
    suggestedModels: ["sonar-pro", "sonar", "sonar-reasoning-pro", "sonar-deep-research"], setupFields: KEY("pplx-..."),
  }],
  ["cohere", "Cohere", "https://api.cohere.com/compatibility/v1", "openai-chat", ["COHERE_API_KEY"], "Global majors", "cohere.com", {
    authoritativeUrl: true, verified: true, icon: "cohere", doc: "https://docs.cohere.com", keyUrl: "https://dashboard.cohere.com/api-keys", setupFields: KEY(),
  }],
  ["huggingface", "Hugging Face Router", "https://router.huggingface.co/v1", "openai-chat", ["HF_TOKEN", "HUGGINGFACE_API_KEY"], "Global majors", "huggingface.co", {
    authoritativeUrl: true, verified: true, icon: "huggingface", freeTier: true, doc: "https://huggingface.co/docs/inference-providers", keyUrl: "https://huggingface.co/settings/tokens", setupFields: KEY("hf_..."),
  }],
  ["together", "Together AI", "https://api.together.xyz/v1", "openai-chat", ["TOGETHER_API_KEY"], "Global majors", "together.ai", {
    authoritativeUrl: true, verified: true, icon: "together", doc: "https://docs.together.ai", keyUrl: "https://api.together.ai/settings/api-keys", setupFields: KEY(),
  }],
  ["fireworks", "Fireworks AI", "https://api.fireworks.ai/inference/v1", "openai-chat", ["FIREWORKS_API_KEY"], "Global majors", "fireworks.ai", {
    authoritativeUrl: true, verified: true, icon: "fireworks", doc: "https://docs.fireworks.ai", keyUrl: "https://fireworks.ai/account/api-keys", setupFields: KEY("fw_..."),
  }],
  ["deepinfra", "DeepInfra", "https://api.deepinfra.com/v1/openai", "openai-chat", ["DEEPINFRA_API_KEY"], "Global majors", "deepinfra.com", {
    authoritativeUrl: true, verified: true, icon: "deepinfra", doc: "https://deepinfra.com/docs", keyUrl: "https://deepinfra.com/dash/api_keys", setupFields: KEY(),
  }],
  ["nvidia", "NVIDIA NIM", "https://integrate.api.nvidia.com/v1", "openai-chat", ["NVIDIA_API_KEY"], "Global majors", "build.nvidia.com", {
    authoritativeUrl: true, verified: true, icon: "nvidia", freeTier: true, doc: "https://docs.api.nvidia.com", keyUrl: "https://build.nvidia.com", setupFields: KEY("nvapi-..."),
  }],
  ["sambanova", "SambaNova", "https://api.sambanova.ai/v1", "openai-chat", ["SAMBANOVA_API_KEY"], "Global majors", "sambanova.ai", {
    authoritativeUrl: true, verified: true, icon: "sambanova", freeTier: true, doc: "https://docs.sambanova.ai", keyUrl: "https://cloud.sambanova.ai", setupFields: KEY(),
  }],
  ["ai21", "AI21 Labs", "https://api.ai21.com/studio/v1", "openai-chat", ["AI21_API_KEY"], "Global majors", "ai21.com", {
    verified: true, icon: "ai21", doc: "https://docs.ai21.com", keyUrl: "https://studio.ai21.com/account/api-keys", setupFields: KEY(),
  }],
  ["upstage", "Upstage Solar", "https://api.upstage.ai/v1/solar", "openai-chat", ["UPSTAGE_API_KEY"], "Global majors", "upstage.ai", {
    authoritativeUrl: true, verified: true, icon: "upstage", doc: "https://console.upstage.ai/docs", setupFields: KEY("up_..."),
  }],
  ["nebius", "Nebius Token Factory", "https://api.tokenfactory.nebius.com/v1", "openai-chat", ["NEBIUS_API_KEY"], "Global majors", "nebius.com", {
    authoritativeUrl: true, verified: true, doc: "https://docs.tokenfactory.nebius.com", keyUrl: "https://studio.nebius.com", setupFields: KEY(),
  }],
  ["inception", "Inception Labs", "https://api.inceptionlabs.ai/v1", "openai-chat", ["INCEPTION_API_KEY"], "Global majors", "inceptionlabs.ai", { authoritativeUrl: true, setupFields: KEY() }],
  ["crusoe", "Crusoe Cloud", "https://api.inference.crusoecloud.com/v1", "openai-chat", ["CRUSOE_API_KEY"], "Global majors", "crusoe.ai", { authoritativeUrl: true, setupFields: KEY() }],
  ["stackit", "STACKIT", "https://api.openai-compat.model-serving.eu01.onstackit.cloud/v1", "openai-chat", ["STACKIT_API_KEY"], "Europe / MEA", "stackit.cloud", { authoritativeUrl: true, setupFields: KEY() }],
  ["modal", "Modal", "https://inference.us-west.modal.direct/v1", "openai-chat", ["MODAL_TOKEN_ID", "MODAL_TOKEN_SECRET"], "Global majors", "modal.com", { authoritativeUrl: true, setupFields: KEY() }],
  ["oci", "Oracle OCI GenAI", "https://inference.generativeai.us-chicago-1.oci.oraclecloud.com/openai/v1", "openai-chat", ["OCI_API_KEY"], "Cloud platforms", "oraclecloud.com", { authoritativeUrl: true, setupFields: KEY() }],
  ["wandb", "W&B / CoreWeave Inference", "https://api.inference.wandb.ai/v1", "openai-chat", ["WANDB_API_KEY"], "Global majors", "wandb.ai", { authoritativeUrl: true, setupFields: KEY() }],
  ["morph", "Morph LLM", "https://api.morphllm.com/v1", "openai-chat", ["MORPH_API_KEY"], "Global majors", "morphllm.com", { authoritativeUrl: true, setupFields: KEY() }],
  ["baseten", "Baseten", "https://inference.baseten.co/v1", "openai-chat", ["BASETEN_API_KEY"], "Global majors", "baseten.co", { authoritativeUrl: true, icon: "baseten", setupFields: KEY() }],
  ["scaleway", "Scaleway", "https://api.scaleway.ai/v1", "openai-chat", ["SCALEWAY_API_KEY"], "Europe / MEA", "scaleway.com", { authoritativeUrl: true, verified: true, doc: "https://www.scaleway.com/en/docs/ai-data/apis/generative-apis/", setupFields: KEY() }],
  ["ovhcloud", "OVHcloud AI Endpoints", "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1", "openai-chat", ["OVH_AI_ENDPOINTS_ACCESS_TOKEN"], "Europe / MEA", "ovhcloud.com", { authoritativeUrl: true, verified: true, doc: "https://help.ovhcloud.com/csm/en-public-ai-endpoints-getting-started", setupFields: KEY() }],
  ["lambda", "Lambda Inference", "https://api.lambda.ai/v1", "openai-chat", ["LAMBDA_API_KEY"], "Global majors", "lambda.ai", { verified: true, icon: "lambda", doc: "https://docs.lambda.ai", setupFields: KEY("secret_...") }],
  ["friendliai", "FriendliAI", "https://inference.friendli.ai/v1", "openai-chat", ["FRIENDLI_TOKEN"], "Global majors", "friendli.ai", { doc: "https://docs.friendli.ai", setupFields: KEY("flp_...") }],
  ["novita", "Novita AI", "https://api.novita.ai/v3/openai", "openai-chat", ["NOVITA_API_KEY"], "Global majors", "novita.ai", { doc: "https://novita.ai/docs/guides/llm", setupFields: KEY() }],
  ["hyperbolic", "Hyperbolic", "https://api.hyperbolic.xyz/v1", "openai-chat", ["HYPERBOLIC_API_KEY"], "Global majors", "hyperbolic.xyz", { doc: "https://docs.hyperbolic.xyz", setupFields: KEY() }],
  ["chutes", "Chutes", "https://llm.chutes.ai/v1", "openai-chat", ["CHUTES_API_KEY"], "Global majors", "chutes.ai", { authoritativeUrl: true, doc: "https://docs.chutes.ai", setupFields: KEY("cpk_...") }],
  ["featherless", "Featherless AI", "https://api.featherless.ai/v1", "openai-chat", ["FEATHERLESS_API_KEY"], "Global majors", "featherless.ai", { doc: "https://docs.featherless.ai", setupFields: KEY() }],
  ["nscale", "Nscale", "https://api.nscale.com/v1", "openai-chat", ["NSCALE_API_KEY"], "Global majors", "nscale.com", { doc: "https://docs.nscale.com", setupFields: KEY() }],
  ["replicate", "Replicate (OpenAI compat)", "https://openai-proxy.replicate.com/v1", "openai-chat", ["REPLICATE_API_TOKEN"], "Global majors", "replicate.com", { doc: "https://replicate.com/docs/reference/openai", icon: "replicate", setupFields: KEY("r8_...") }],

  // ── China / Asia ─────────────────────────────────────────────────────────
  ["moonshot", "Moonshot AI (Kimi)", "https://api.moonshot.ai/v1", "openai-chat", ["MOONSHOT_API_KEY"], "China / Asia", "moonshot.ai", {
    authoritativeUrl: true, verified: true, icon: "moonshot", doc: "https://platform.kimi.com/docs", suggestedModels: ["kimi-k3.1-pro", "kimi-k2.6", "moonshot-v1-32k"], setupFields: KEY(),
  }],
  ["moonshot-cn", "Moonshot AI (China)", "https://api.moonshot.cn/v1", "openai-chat", ["MOONSHOT_CN_API_KEY"], "China / Asia", "moonshot.cn", { authoritativeUrl: true, icon: "moonshot", setupFields: KEY() }],
  ["zai", "Z.ai (GLM)", "https://api.z.ai/api/paas/v4", "openai-chat", ["ZAI_API_KEY"], "China / Asia", "z.ai", {
    authoritativeUrl: true, verified: true, icon: "zai", freeTier: true, doc: "https://docs.z.ai", suggestedModels: ["glm-5.3", "glm-4.7-flash", "glm-4.5-flash"], setupFields: KEY(),
  }],
  ["zai-coding", "Z.ai GLM Coding Plan", "https://api.z.ai/api/coding/paas/v4", "openai-chat", ["GLM_API_KEY"], "China / Asia", "z.ai", { authoritativeUrl: true, icon: "zai", setupFields: KEY() }],
  ["zhipu", "Zhipu AI (BigModel CN)", "https://open.bigmodel.cn/api/paas/v4", "openai-chat", ["ZHIPU_API_KEY"], "China / Asia", "bigmodel.cn", { authoritativeUrl: true, icon: "zhipu", freeTier: true, setupFields: KEY() }],
  ["alibaba", "Alibaba Model Studio (Qwen)", "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", "openai-chat", ["DASHSCOPE_API_KEY"], "China / Asia", "alibabacloud.com", {
    authoritativeUrl: true, verified: true, icon: "alibaba", doc: "https://www.alibabacloud.com/help/en/model-studio", suggestedModels: ["qwen3-max", "qwen-plus", "qwen-turbo"], setupFields: KEY(),
  }],
  ["alibaba-cn", "Alibaba Bailian (China)", "https://dashscope.aliyuncs.com/compatible-mode/v1", "openai-chat", ["DASHSCOPE_CN_API_KEY"], "China / Asia", "aliyun.com", { authoritativeUrl: true, icon: "alibaba", setupFields: KEY() }],
  ["minimax", "MiniMax", "https://api.minimax.io/v1", "openai-chat", ["MINIMAX_API_KEY"], "China / Asia", "minimax.io", {
    authoritativeUrl: true, verified: true, icon: "minimax", doc: "https://platform.minimax.io/docs", suggestedModels: ["MiniMax-M3", "MiniMax-M2.1", "MiniMax-Text-01"], setupFields: KEY(),
  }],
  ["minimax-cn", "MiniMax (China)", "https://api.minimaxi.com/v1", "openai-chat", ["MINIMAX_CN_API_KEY"], "China / Asia", "minimaxi.com", { authoritativeUrl: true, icon: "minimax", setupFields: KEY() }],
  ["stepfun", "StepFun", "https://api.stepfun.com/v1", "openai-chat", ["STEPFUN_API_KEY"], "China / Asia", "stepfun.com", { authoritativeUrl: true, icon: "stepfun", setupFields: KEY() }],
  ["volcengine", "Volcengine Ark (Doubao)", "https://ark.cn-beijing.volces.com/api/v3", "openai-chat", ["ARK_API_KEY"], "China / Asia", "volcengine.com", { authoritativeUrl: true, icon: "bytedance", doc: "https://www.volcengine.com/docs/82379", setupFields: KEY() }],
  ["baidu", "Baidu Qianfan", "https://qianfan.baidubce.com/v2", "openai-chat", ["QIANFAN_API_KEY"], "China / Asia", "baidubce.com", { authoritativeUrl: true, icon: "baidu", suggestedModels: ["ernie-speed-128k", "ernie-lite-8k", "deepseek-v3"], setupFields: KEY() }],
  ["modelscope", "ModelScope", "https://api-inference.modelscope.cn/v1", "openai-chat", ["MODELSCOPE_API_KEY"], "China / Asia", "modelscope.cn", { authoritativeUrl: true, freeTier: true, suggestedModels: ["Qwen/Qwen2.5-72B-Instruct", "deepseek-ai/DeepSeek-R1"], setupFields: KEY() }],
  ["siliconflow", "SiliconFlow", "https://api.siliconflow.com/v1", "openai-chat", ["SILICONFLOW_API_KEY"], "China / Asia", "siliconflow.com", {
    authoritativeUrl: true, verified: true, icon: "siliconflow", freeTier: true, doc: "https://docs.siliconflow.com", setupFields: KEY(),
  }],
  ["siliconflow-cn", "SiliconFlow (China)", "https://api.siliconflow.cn/v1", "openai-chat", ["SILICONFLOW_CN_API_KEY"], "China / Asia", "siliconflow.cn", { authoritativeUrl: true, icon: "siliconflow", freeTier: true, setupFields: KEY() }],
  ["infiniai", "Infini-AI (无问芯穹)", "https://cloud.infini-ai.com/maas/v1", "openai-chat", ["INFINI_API_KEY"], "China / Asia", "infini-ai.com", { authoritativeUrl: true, suggestedModels: ["deepseek-r1", "deepseek-v3"], setupFields: KEY() }],
  ["xfyun", "iFlytek Spark", "https://spark-api-open.xf-yun.com/v1", "openai-chat", ["XFYUN_API_KEY"], "China / Asia", "xf-yun.com", { authoritativeUrl: true, suggestedModels: ["spark-lite", "spark-pro"], setupFields: KEY() }],
  ["sensenova", "SenseNova", "https://token.sensenova.cn/v1", "openai-chat", ["SENSENOVA_API_KEY"], "China / Asia", "sensenova.cn", { authoritativeUrl: true, setupFields: KEY() }],
  ["tencent", "Tencent Hunyuan", "https://api.hunyuan.cloud.tencent.com/v1", "openai-chat", ["HUNYUAN_API_KEY"], "China / Asia", "tencent.com", { icon: "tencent", doc: "https://cloud.tencent.com/document/product/1729", setupFields: KEY() }],
  ["lingyiwanwu", "Lingyiwanwu (01.AI)", "https://api.lingyiwanwu.com/v1", "openai-chat", ["LINGYI_API_KEY"], "China / Asia", "01.ai", { doc: "https://platform.lingyiwanwu.com/docs", setupFields: KEY() }],
  ["baichuan", "Baichuan", "https://api.baichuan-ai.com/v1", "openai-chat", ["BAICHUAN_API_KEY"], "China / Asia", "baichuan-ai.com", { setupFields: KEY() }],
  ["internlm", "InternLM (浦语)", "https://internlm-chat.intern-ai.org.cn/puyu/api/v1", "openai-chat", ["INTERNLM_API_KEY"], "China / Asia", "internlm.intern-ai.org.cn", { setupFields: KEY() }],
  ["gigachat", "GigaChat", "https://gigachat.devices.sberbank.ru/api/v1", "openai-chat", ["GIGACHAT_API_KEY"], "Europe / MEA", "sberbank.ru", { setupFields: KEY() }],

  // ── Aggregators / routers ────────────────────────────────────────────────
  ["requesty", "Requesty", "https://router.requesty.ai/v1", "openai-chat", ["REQUESTY_API_KEY"], "Aggregators", "requesty.ai", { authoritativeUrl: true, doc: "https://docs.requesty.ai", setupFields: KEY("rqsty-...") }],
  ["opencode", "OpenCode Zen", "https://opencode.ai/inference/openai/v1", "openai-chat", ["OPENCODE_API_KEY"], "Aggregators", "opencode.ai", { authoritativeUrl: true, setupFields: KEY() }],
  ["zenmux", "ZenMux", "https://zenmux.ai/api/v1", "openai-chat", ["ZENMUX_API_KEY"], "Aggregators", "zenmux.ai", { authoritativeUrl: true, setupFields: KEY() }],
  ["synthetic", "Synthetic.new", "https://api.synthetic.new/openai/v1", "openai-chat", ["SYNTHETIC_API_KEY"], "Aggregators", "synthetic.new", { authoritativeUrl: true, setupFields: KEY("syn_...") }],
  ["edenai", "Eden AI", "https://api.edenai.run/v3", "openai-chat", ["EDENAI_API_KEY"], "Aggregators", "edenai.run", { authoritativeUrl: true, setupFields: KEY() }],
  ["302ai", "302.AI", "https://api.302.ai/v1", "openai-chat", ["API_302_KEY"], "Aggregators", "302.ai", { authoritativeUrl: true, setupFields: KEY() }],
  ["aihubmix", "AiHubMix", "https://aihubmix.com/v1", "openai-chat", ["AIHUBMIX_API_KEY"], "Aggregators", "aihubmix.com", { doc: "https://docs.aihubmix.com", setupFields: KEY() }],
  ["nanogpt", "NanoGPT", "https://nano-gpt.com/api/v1", "openai-chat", ["NANOGPT_API_KEY"], "Aggregators", "nano-gpt.com", { doc: "https://docs.nano-gpt.com", setupFields: KEY() }],
  ["cometapi", "CometAPI", "https://api.cometapi.com/v1", "openai-chat", ["COMETAPI_KEY"], "Aggregators", "cometapi.com", { setupFields: KEY() }],
  ["llmgateway", "LLM Gateway", "https://api.llmgateway.io/v1", "openai-chat", ["LLM_GATEWAY_API_KEY"], "Aggregators", "llmgateway.io", { authoritativeUrl: true, setupFields: KEY() }],
  ["notdiamond", "Not Diamond", "https://api.notdiamond.ai/v1", "openai-chat", ["NOT_DIAMOND_API_KEY"], "Aggregators", "notdiamond.ai", { setupFields: KEY() }],
  ["martian", "Martian", "https://api.martian.engineering/v1", "openai-chat", ["MARTIAN_API_KEY"], "Aggregators", "martian.engineering", { setupFields: KEY() }],
  ["openpipe", "OpenPipe", "https://api.openpipe.ai/api/v1", "openai-chat", ["OPENPIPE_API_KEY"], "Aggregators", "openpipe.ai", { setupFields: KEY() }],
  ["predibase", "Predibase", "https://api.predibase.com/v1", "openai-chat", ["PREDIBASE_API_KEY"], "Aggregators", "predibase.com", { setupFields: KEY() }],
  ["anyscale", "Anyscale", "https://api.endpoints.anyscale.com/v1", "openai-chat", ["ANYSCALE_API_KEY"], "Aggregators", "anyscale.com", { setupFields: KEY() }],
  ["runpod", "RunPod", "https://api.runpod.ai/v1", "openai-chat", ["RUNPOD_API_KEY"], "Aggregators", "runpod.io", { setupFields: KEY() }],
  ["lemonade", "Lemonade", "https://api.lemonade-server.ai/v1", "openai-chat", ["LEMONADE_API_KEY"], "Aggregators", "lemonade-server.ai", { setupFields: KEY() }],
  ["gmi", "GMI Cloud", "https://api.gmicloud.ai/v1", "openai-chat", ["GMI_API_KEY"], "Aggregators", "gmicloud.ai", { setupFields: KEY() }],

  // ── Cloud platforms ──────────────────────────────────────────────────────
  ["vercel", "Vercel AI Gateway", "https://ai-gateway.vercel.sh/v1", "openai-chat", ["AI_GATEWAY_API_KEY"], "Cloud platforms", "vercel.com", {
    verified: true, icon: "vercel", doc: "https://vercel.com/docs/ai-gateway", keyUrl: "https://vercel.com/dashboard", setupFields: KEY("vck_..."),
  }],
  ["github", "GitHub Models", "https://models.github.ai/inference", "openai-chat", ["GITHUB_TOKEN"], "Cloud platforms", "github.com", {
    verified: true, icon: "github", freeTier: true, doc: "https://docs.github.com/en/github-models", keyUrl: "https://github.com/settings/tokens",
    setupFields: KEY("ghp_... / github_pat_...", "فعّل صلاحية models:read", "Enable models:read scope"),
  }],
  ["azure-openai", "Azure OpenAI", "https://YOUR-RESOURCE.openai.azure.com/openai", "openai-chat", ["AZURE_OPENAI_API_KEY"], "Cloud platforms", "azure.microsoft.com", {
    authoritativeUrl: true, verified: true, icon: "azure", doc: "https://learn.microsoft.com/azure/ai-services/openai",
    setupNoteAr: "أدخل رابط المورد واسم النشر (Deployment) وإصدار API.",
    setupNoteEn: "Provide the resource endpoint, deployment name and API version.",
    setupFields: [
      { key: "baseUrl", labelAr: "رابط المورد", labelEn: "Resource Endpoint", placeholder: "https://my-resource.openai.azure.com/openai", required: true },
      { key: "apiKey", labelAr: "مفتاح API", labelEn: "API Key", placeholder: "...", required: true, secret: true },
      { key: "deployment", labelAr: "اسم النشر", labelEn: "Deployment Name", placeholder: "gpt-4o", required: true },
      { key: "apiVersion", labelAr: "إصدار API", labelEn: "API Version", placeholder: "2024-10-21" },
    ],
  }],
  ["cloudflare-ai", "Cloudflare Workers AI", "https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/v1", "openai-chat", ["CLOUDFLARE_API_KEY", "CLOUDFLARE_ACCOUNT_ID"], "Cloud platforms", "cloudflare.com", {
    authoritativeUrl: true, verified: true, icon: "cloudflare", doc: "https://developers.cloudflare.com/workers-ai",
    setupNoteAr: "يحتاج Account ID مع API Token.",
    setupNoteEn: "Requires your Account ID plus an API Token.",
    setupFields: [
      { key: "accountId", labelAr: "معرّف الحساب", labelEn: "Account ID", placeholder: "a1b2c3d4...", required: true },
      { key: "apiKey", labelAr: "رمز API", labelEn: "API Token", placeholder: "...", required: true, secret: true },
    ],
  }],
  ["google-vertex", "Google Vertex AI", "https://us-central1-aiplatform.googleapis.com/v1", "gemini", ["GOOGLE_CLOUD_PROJECT"], "Cloud platforms", "cloud.google.com", {
    authoritativeUrl: true, verified: true, icon: "google", doc: "https://cloud.google.com/vertex-ai/docs",
    setupFields: [
      { key: "project", labelAr: "معرّف المشروع", labelEn: "Project ID", placeholder: "my-gcp-project", required: true },
      { key: "region", labelAr: "المنطقة", labelEn: "Region", placeholder: "us-central1" },
      { key: "apiKey", labelAr: "رمز الوصول", labelEn: "Access Token / Key", placeholder: "ya29...", required: true, secret: true },
    ],
  }],
  ["databricks", "Databricks AI Gateway", "https://YOUR-HOST.cloud.databricks.com/ai-gateway/mlflow/v1", "openai-chat", ["DATABRICKS_TOKEN"], "Cloud platforms", "databricks.com", {
    authoritativeUrl: true, icon: "databricks", doc: "https://docs.databricks.com/en/generative-ai/external-models/",
    setupFields: [
      { key: "host", labelAr: "رابط مساحة العمل", labelEn: "Workspace Host", placeholder: "https://adb-123.azuredatabricks.net", required: true },
      { key: "apiKey", labelAr: "Databricks Token", labelEn: "Databricks Token", placeholder: "dapi...", required: true, secret: true },
    ],
  }],
  ["snowflake", "Snowflake Cortex", "https://YOUR-ACCOUNT.snowflakecomputing.com/api/v2/cortex/inference:complete", "openai-chat", ["SNOWFLAKE_TOKEN"], "Cloud platforms", "snowflake.com", { doc: "https://docs.snowflake.com/en/user-guide/snowflake-cortex/cortex-llm-functions", setupFields: KEY() }],
  ["watsonx", "IBM watsonx.ai", "https://us-south.ml.cloud.ibm.com/ml/v1", "openai-chat", ["WATSONX_API_KEY"], "Cloud platforms", "ibm.com", { icon: "ibm", doc: "https://www.ibm.com/docs/en/watsonx", setupFields: KEY() }],
  ["bedrock", "AWS Bedrock (OpenAI-compat)", "https://bedrock-runtime.us-east-1.amazonaws.com/v1", "openai-chat", ["AWS_ACCESS_KEY_ID"], "Cloud platforms", "aws.amazon.com", {
    doc: "https://docs.aws.amazon.com/bedrock/latest/userguide/bedrock-apis.html",
    setupFields: [
      { key: "region", labelAr: "المنطقة (Region)", labelEn: "Region", placeholder: "us-east-1", required: true },
      { key: "apiKey", labelAr: "مفتاح الوصول السري", labelEn: "AWS Secret / Bearer token", placeholder: "...", required: true, secret: true },
    ],
  }],
  ["heroku", "Heroku Inference", "https://us.inference.heroku.com", "openai-chat", ["HEROKU_INFERENCE_KEY"], "Cloud platforms", "heroku.com", { doc: "https://devcenter.heroku.com/articles/inference", setupFields: KEY() }],

  // ── Local / self-hosted ──────────────────────────────────────────────────
  ["ollama", "Ollama", "http://localhost:11434/v1", "openai-chat", ["OLLAMA_API_KEY"], "Self-hosted", "ollama.com", {
    authoritativeUrl: true, verified: true, icon: "ollama", apiKeyOptional: true, freeTier: true, doc: "https://docs.ollama.com/openai",
    setupFields: [
      { key: "baseUrl", labelAr: "رابط الخادم", labelEn: "Server URL", placeholder: "http://localhost:11434/v1", required: true },
      { key: "apiKey", labelAr: "مفتاح (اختياري)", labelEn: "API Key (optional)", placeholder: "ollama", secret: true },
    ],
  }],
  ["ollama-cloud", "Ollama Cloud", "https://ollama.com/v1", "openai-chat", ["OLLAMA_API_KEY"], "Self-hosted", "ollama.com", { authoritativeUrl: true, icon: "ollama", setupFields: KEY() }],
  ["lmstudio", "LM Studio", "http://127.0.0.1:1234/v1", "openai-chat", ["LMSTUDIO_API_KEY"], "Self-hosted", "lmstudio.ai", {
    authoritativeUrl: true, verified: true, icon: "lmstudio", apiKeyOptional: true, freeTier: true, doc: "https://lmstudio.ai/docs/api/server",
    setupFields: [
      { key: "baseUrl", labelAr: "رابط الخادم", labelEn: "Server URL", placeholder: "http://127.0.0.1:1234/v1", required: true },
      { key: "apiKey", labelAr: "مفتاح (اختياري)", labelEn: "API Key (optional)", placeholder: "lm-studio", secret: true },
    ],
  }],
  ["vllm", "vLLM", "http://localhost:8000/v1", "openai-chat", ["VLLM_API_KEY"], "Self-hosted", "vllm.ai", {
    verified: true, icon: "vllm", apiKeyOptional: true, freeTier: true, doc: "https://docs.vllm.ai/en/latest/serving/openai_compatible_server.html",
    setupFields: [
      { key: "baseUrl", labelAr: "رابط الخادم", labelEn: "Server URL", placeholder: "http://localhost:8000/v1", required: true },
      { key: "apiKey", labelAr: "مفتاح (اختياري)", labelEn: "API Key (optional)", placeholder: "EMPTY", secret: true },
    ],
  }],
  ["localai", "LocalAI", "http://localhost:8080/v1", "openai-chat", ["LOCALAI_API_KEY"], "Self-hosted", "localai.io", { apiKeyOptional: true, freeTier: true, doc: "https://localai.io", setupFields: KEY("EMPTY") }],
  ["jan", "Jan", "http://localhost:1337/v1", "openai-chat", ["JAN_API_KEY"], "Self-hosted", "jan.ai", { apiKeyOptional: true, freeTier: true, setupFields: KEY("EMPTY") }],
  ["koboldcpp", "KoboldCpp", "http://localhost:5001/v1", "openai-chat", [], "Self-hosted", "github.com", { apiKeyOptional: true, freeTier: true, setupFields: KEY("EMPTY") }],
  ["llamacpp", "llama.cpp server", "http://localhost:8080/v1", "openai-chat", [], "Self-hosted", "github.com", { apiKeyOptional: true, freeTier: true, setupFields: KEY("EMPTY") }],
  ["xinference", "Xinference", "http://localhost:9997/v1", "openai-chat", ["XINFERENCE_API_KEY"], "Self-hosted", "inference.readthedocs.io", { apiKeyOptional: true, freeTier: true, setupFields: KEY() }],
  ["litellm", "LiteLLM Proxy", "http://localhost:4000/v1", "openai-chat", ["LITELLM_API_KEY"], "Self-hosted", "litellm.ai", {
    apiKeyOptional: true, freeTier: true, doc: "https://docs.litellm.ai", setupFields: KEY("sk-..."),
  }],
  ["oneapi", "One API / New API relay", "http://localhost:3000/v1", "openai-chat", ["ONEAPI_KEY"], "Self-hosted", "github.com", {
    setupFields: [
      { key: "baseUrl", labelAr: "رابط الـ Relay", labelEn: "Relay URL", placeholder: "https://your-relay.com/v1", required: true },
      { key: "apiKey", labelAr: "مفتاح API", labelEn: "API Key", placeholder: "sk-...", required: true, secret: true },
    ],
  }],
];

export const SEED_PROVIDERS: SeedProvider[] = ROWS.map(([id, name, baseUrl, apiType, env, group, domain, extras]) => ({
  id,
  name,
  baseUrl,
  apiType,
  env,
  group,
  domain,
  icon: extras?.icon,
  doc: extras?.doc,
  keyUrl: extras?.keyUrl,
  verified: extras?.verified,
  apiKeyOptional: extras?.apiKeyOptional,
  authoritativeUrl: extras?.authoritativeUrl,
  freeTier: extras?.freeTier,
  defaultModel: extras?.defaultModel,
  suggestedModels: extras?.suggestedModels,
  pausedModels: extras?.pausedModels,
  setupNoteAr: extras?.setupNoteAr,
  setupNoteEn: extras?.setupNoteEn,
  setupFields: extras?.setupFields,
  extraHeaders: extras?.extraHeaders,
}));

export const PROVIDER_GROUP_ORDER = [
  "Featured",
  "Global majors",
  "China / Asia",
  "Europe / MEA",
  "Cloud platforms",
  "Aggregators",
  "Self-hosted",
  "Other",
];

export function seedById(id: string): SeedProvider | undefined {
  return SEED_PROVIDERS.find((p) => p.id === id);
}

export function findSeedForProvider(input: {
  id?: string;
  slug?: string;
  baseUrl?: string;
  domain?: string | null;
}): SeedProvider | undefined {
  if (input.id) {
    const exact = SEED_PROVIDERS.find((p) => p.id === input.id);
    if (exact) return exact;
  }
  if (input.slug) {
    const bySlug = SEED_PROVIDERS.find((p) => p.id === input.slug || p.id === input.slug?.replace(/^litellm-/, "").replace(/^openrouter-/, ""));
    if (bySlug) return bySlug;
  }
  const host = (input.domain ?? input.baseUrl ?? "").toLowerCase();
  if (host) {
    return SEED_PROVIDERS.find((p) => p.domain && host.includes(p.domain.toLowerCase()));
  }
  return undefined;
}

export function resolveBaseUrl(
  seed: SeedProvider | undefined,
  baseUrl: string,
  extra?: Record<string, string>,
): string {
  let out = (baseUrl || seed?.baseUrl || "").trim().replace(/\/+$/, "");
  if (seed?.id === "cloudflare-ai" && extra?.accountId) {
    out = `https://api.cloudflare.com/client/v4/accounts/${extra.accountId.trim()}/ai/v1`;
  }
  if (seed?.id === "databricks" && extra?.host) {
    out = `${extra.host.trim().replace(/\/+$/, "")}/ai-gateway/mlflow/v1`;
  }
  if (seed?.id === "bedrock" && extra?.region) {
    out = `https://bedrock-runtime.${extra.region.trim()}.amazonaws.com/v1`;
  }
  if (seed?.id === "snowflake" && extra?.host) {
    out = `${extra.host.trim().replace(/\/+$/, "")}/api/v2/cortex/inference:complete`;
  }
  return out.replace(/\/v1\/v1$/, "/v1");
}
