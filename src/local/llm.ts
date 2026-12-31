import { getSettingsMap } from './settingsStore';

export type StoryStyle = 'kaoyan_reading' | 'tech_mechanical' | 'popular_science';

export interface StoryPair {
  en: string;
  zh: string;
}

export interface GoldenSentenceDraft {
  en: string;
  zh: string;
  structure: string;
  topic: string;
  why: string;
}

export interface StoryResult {
  title: string;
  content_en: string;
  content_zh: string;
  pairs: StoryPair[];
  notes: string;
  golden_sentences: GoldenSentenceDraft[];
}

export interface WordPromptInput {
  word: string;
  phonetic?: string;
  pos?: string;
  meaning_cn: string;
  mnemonic_book?: string;
  confusables?: string;
}

export function buildMnemonicPrompt(word: WordPromptInput): string {
  return [
    `请为考研英语备考者（理工/机械工程背景）深度解析单词「${word.word}」${word.phonetic ? ` ${word.phonetic}` : ''}（${word.pos ? word.pos + ' ' : ''}${word.meaning_cn}）。`,
    word.mnemonic_book ? `红宝书已有提示：${word.mnemonic_book}` : '',
    word.confusables ? `形近词参考：${word.confusables}` : '',
    '',
    '请严格按以下 4 个小节输出精炼的中文助记（总字数控制在 220 字以内，便于卡片快速阅读）：',
    '### 1. 词根词缀拆解',
    '（拆解前缀 + 词根 + 后缀及本义演变为考研常考义的逻辑；若无明显词根请说明构词/来源）',
    '### 2. 画面与谐音助记',
    '（给出 1 个令人过目不忘的画面联想或谐音梗，尽量精准不牵强）',
    '### 3. 易混词与辨析',
    '（列出 1–2 个拼写或词义极易混淆的考研高频词并一句话对比）',
    '### 4. 考研真题高频搭配 / 熟词僻义',
    '（给出 1–2 个最常考搭配或熟词僻义提示）',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildStoryPrompt(
  words: Array<{ word: string; meaning_cn: string }>,
  style: StoryStyle,
  wordCount = 150
): string {
  const styleDesc: Record<StoryStyle, string> = {
    kaoyan_reading:
      '考研英语一真题阅读理解学术议论文风（如社会观察、科技伦理、教育研究、经济评论，句式自然紧凑，包含适当定语/状语从句与转折逻辑）',
    tech_mechanical:
      '机械工程、智能制造、精密控制与工业科技短文风格（探讨机械结构、自动化系统、可靠性、材料或工程实践）',
    popular_science:
      '自然与人文科普短文风格（类似《科学美国人》或《经济学人》短评，有故事感与洞察力）',
  };

  const wordList = words.map((w) => `- ${w.word}（${w.meaning_cn}）`).join('\n');

  return [
    `请根据以下 ${words.length} 个考研英语易错词，创作一篇约 ${wordCount} 词（130–180词）的英文短文：`,
    wordList,
    '',
    `写作风格：${styleDesc[style] ?? styleDesc.kaoyan_reading}`,
    '硬性要求：',
    '1. 上述每一个目标单词都必须自然嵌入英文短文中，并用 Markdown 加粗标记（例如 **word** 或其自然词形变化 **words**）。',
    '2. 语法地道、语义连贯，难度贴合考研英语阅读（六级至考研真题水平），句子之间衔接严密。',
    '3. 请同时提供逐句中英对照数组 pairs，顺序与 content_en 逐句严格一一对应。',
    '4. 关于 golden_sentences（考研写作拔高金句，严格宁缺毋滥）：',
    '   - 仅当短文中存在真正值得背诵仿写用于考研大作文提分的高水准句型时才收入，每篇最多严选 0–2 句；若没有足够惊艳的句子，直接返回空数组 []，绝不勉强凑数！',
    '   - 入选必须同时满足：(a) 拥有高级句式骨架（如部分倒装、虚拟语气 lest/should、the more...the less... 比较结构、强调句、非限制性定语从句、精准对比/让步结构等）；(b) 包含地道学术动词或高频抽象名词搭配；(c) 抽离具体话题词后，句式模板可直接迁移套用到多类考研写作真题。',
    '5. 请严格返回如下 JSON 格式（不要添加多余说明文字）：',
    '{',
    '  "title": "简短英文标题",',
    '  "content_en": "约150词英文短文，所有目标词用 **word** 加粗",',
    '  "content_zh": "自然流畅的中文全文翻译",',
    '  "pairs": [',
    '    { "en": "第1句英文（保留 **word** 加粗）", "zh": "第1句对应的完整流畅中文翻译" }',
    '  ],',
    '  "notes": "精选 1-2 个文中的长难句或熟词僻义点拨",',
    '  "golden_sentences": [',
    '    {',
    '      "en": "高分原句（去掉 ** 加粗标记的干净英文）",',
    '      "zh": "精准中文译文",',
    '      "structure": "可套用的高分句式模板（如 The paradox is that the more..., the less... 或 Sth must distinguish between A and B, lest...）",',
    '      "topic": "2-6字适用话题（如 科技与理性 / 消费心理 / 个人成长）",',
    '      "why": "1-2句写作拔高点拨与仿写建议"',
    '    }',
    '  ]',
    '}',
  ].join('\n');
}

export function buildGoldenSentencesPrompt(story: {
  title: string;
  content_en: string;
  content_zh: string;
}): string {
  const cleanEn = story.content_en.replace(/\*\*/g, '');
  return [
    '你是一位专门辅导考研英语一、英语二高分作文（20分档拔高）的阅卷级名师。',
    '请审阅下面这篇短文，按照**宁缺毋滥**的高标准，判断其中是否有值得考研学生整句背诵、并能抽象出高分句式骨架迁移到考场作文中的句子。',
    '',
    `短文标题：${story.title}`,
    `英文正文：${cleanEn}`,
    story.content_zh ? `参考译文：${story.content_zh}` : '',
    '',
    '严选门槛（必须同时满足，绝不凑数，最多精选 0–2 句）：',
    '1. 句式结构高级且紧凑（如部分倒装、lest/should 虚拟、the more...the less...、强调句、精准对比让步、独立主格、凝练表语/同位语从句等），明显优于普通模板句；',
    '2. 表达学术地道、用词精准，具备考研评分细则中的「句式丰富与高级表达」得分点；',
    '3. 抽象出可套用模板（structure）后，能轻松迁移到教育成长、科技伦理、社会现象、环保文化等常见考研真题作文中。',
    '如果整篇文章只有平铺直叙或一般表达、达不到拔高标准，请直接返回 { "golden_sentences": [] }。',
    '',
    '请严格返回 JSON（不要输出其他无关文字）：',
    '{',
    '  "golden_sentences": [',
    '    {',
    '      "en": "完整干净的英文原句",',
    '      "zh": "精准流畅的中文译文",',
    '      "structure": "可套用的英文高分句式模板",',
    '      "topic": "2-6字适用作文话题",',
    '      "why": "1-2句提分亮点与考场仿写替换示范"',
    '    }',
    '  ]',
    '}',
  ]
    .filter(Boolean)
    .join('\n');
}

export function hasConfiguredAICredentials(settings = getSettingsMap()): boolean {
  const provider = settings.ai_provider || 'openai_compatible';
  const apiKey = (settings.ai_api_key || '').trim();
  const baseUrl = (settings.ai_base_url || '').trim();
  if (apiKey.length > 0) return true;
  if (provider === 'openai_compatible' && /localhost|127\.0\.0\.1/i.test(baseUrl)) {
    return true;
  }
  return false;
}

export async function callLLM(
  prompt: string,
  systemPrompt?: string,
  timeoutMs = 45_000
): Promise<string> {
  const settings = getSettingsMap();
  const provider = settings.ai_provider || 'openai_compatible';
  const apiKey = (settings.ai_api_key || '').trim();
  const model = (settings.ai_model || 'deepseek-chat').trim();
  const baseUrl = (settings.ai_base_url || 'https://api.deepseek.com/v1').trim().replace(/\/+$/, '');

  if (!hasConfiguredAICredentials(settings)) {
    throw new Error('请先在「设置 → AI 模型配置」填入你的 API Key（仅存本机）');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (provider === 'gemini') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model || 'gemini-2.0-flash'
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: systemPrompt
            ? { parts: [{ text: systemPrompt }] }
            : undefined,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7 },
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Gemini API 错误 (${res.status}): ${errText.slice(0, 220)}`);
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      if (!text.trim()) throw new Error('Gemini 返回内容为空');
      return text.trim();
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const messages: Array<{ role: string; content: string }> = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: prompt });

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.7,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`LLM API 错误 (${res.status}): ${errText.slice(0, 220)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    if (!text.trim()) throw new Error('模型返回内容为空');
    return text.trim();
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('AI 接口请求超时，请检查网络或稍后再试');
    }
    if (err instanceof TypeError) {
      throw new Error(
        `无法直连 AI 接口（可能是离线或浏览器跨域限制）：${err.message}`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function normalizePairs(rawPairs: unknown): StoryPair[] {
  if (!Array.isArray(rawPairs)) return [];
  return rawPairs
    .filter(
      (item): item is { en?: unknown; zh?: unknown } =>
        Boolean(item && typeof item === 'object')
    )
    .map((item) => ({
      en: String(item.en ?? '').trim(),
      zh: String(item.zh ?? '').trim(),
    }))
    .filter((item) => item.en.length > 0 && item.zh.length > 0);
}

function normalizeGoldenList(rawGolden: unknown): GoldenSentenceDraft[] {
  if (!Array.isArray(rawGolden)) return [];
  return rawGolden
    .filter(
      (item): item is Record<string, unknown> => Boolean(item && typeof item === 'object')
    )
    .map((item) => ({
      en: String(item.en ?? '')
        .replace(/\*\*/g, '')
        .trim(),
      zh: String(item.zh ?? '').trim(),
      structure: String(item.structure ?? '').trim(),
      topic: String(item.topic ?? '').trim(),
      why: String(item.why ?? '').trim(),
    }))
    .filter((item) => item.en.length >= 25)
    .slice(0, 2);
}

export function parseStoryResponse(raw: string, fallbackTitle: string): StoryResult {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const jsonStart = cleaned.indexOf('{');
  const jsonEnd = cleaned.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1)) as Partial<StoryResult>;
      if (parsed.content_en && parsed.content_en.trim().length > 20) {
        const pairs = normalizePairs(parsed.pairs);
        return {
          title: (parsed.title || fallbackTitle).trim(),
          content_en: parsed.content_en.trim(),
          content_zh:
            (parsed.content_zh || '').trim() ||
            pairs.map((p) => p.zh).join(''),
          pairs,
          notes: (parsed.notes || '').trim(),
          golden_sentences: normalizeGoldenList(parsed.golden_sentences),
        };
      }
    } catch {
      // fall through
    }
  }

  const parts = raw.split(/(?:中文翻译|译文|翻译|Translation)[:：]?\s*/i);
  const enPart = (parts[0] ?? raw).trim();
  const zhPart = (parts[1] ?? '').trim();
  return {
    title: fallbackTitle,
    content_en: enPart,
    content_zh: zhPart,
    pairs: [],
    notes: '',
    golden_sentences: [],
  };
}

export function parseGoldenSentencesResponse(raw: string): GoldenSentenceDraft[] {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const objStart = cleaned.indexOf('{');
  const objEnd = cleaned.lastIndexOf('}');
  if (objStart !== -1 && objEnd > objStart) {
    try {
      const parsed = JSON.parse(cleaned.slice(objStart, objEnd + 1)) as {
        golden_sentences?: unknown;
        items?: unknown;
      };
      return normalizeGoldenList(parsed.golden_sentences ?? parsed.items);
    } catch {
      // fall through
    }
  }

  const arrStart = cleaned.indexOf('[');
  const arrEnd = cleaned.lastIndexOf(']');
  if (arrStart !== -1 && arrEnd > arrStart) {
    try {
      return normalizeGoldenList(JSON.parse(cleaned.slice(arrStart, arrEnd + 1)));
    } catch {
      return [];
    }
  }
  return [];
}

export async function testLLMConnection(): Promise<{ ok: boolean; reply?: string; error?: string }> {
  try {
    const reply = await callLLM('请回复：连接成功（仅返回这四个字）。', 'You are a helpful assistant.');
    return { ok: true, reply };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
