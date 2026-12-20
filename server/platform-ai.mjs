/** 仅供未来服务端请求处理函数显式导入，不得导入客户端组件。 */
export async function chatCompletion({ messages, maxTokens = 1024, timeoutMs = 30000, signal }) {
  if (typeof window !== "undefined") throw new Error("模型封装仅限服务端调用");
  const baseUrl = process.env.OPENAI_BASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!baseUrl || !apiKey || !model) {
    throw new Error("当前未启用平台 AI；需先配置 OPENAI_BASE_URL、OPENAI_API_KEY 与代理支持的 OPENAI_MODEL");
  }
  const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages, max_tokens: maxTokens }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`平台模型请求失败：${response.status}`);
  const result = await response.json();
  const content = result.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("平台模型返回内容格式不正确");
  return { content };
}
