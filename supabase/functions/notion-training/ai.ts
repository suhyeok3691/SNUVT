// 노션 훈련 글 → 계획: Claude API로 정리. 키(ANTHROPIC_API_KEY)가 없거나 실패하면 null → index.ts 가 규칙 변환(parse.js)으로
import Anthropic from "npm:@anthropic-ai/sdk@1.21.0";
import { fromAI, toText } from "./parse.js";

const KEY = Deno.env.get("ANTHROPIC_API_KEY") || "";
const MODEL = Deno.env.get("NOTION_AI_MODEL") || "claude-sonnet-5-6";
export const aiOn = () => !!KEY;
export let aiErr = ""; // 마지막 실패 이유(키 값은 안 담김) → 함수 응답 teams[].ai
// deno-lint-ignore no-explicit-any
export let aiUse: any = null; // 마지막 호출의 실제 모델 · 토큰(점검용)
const client = KEY ? new Anthropic({ apiKey: KEY, maxRetries: 1, timeout: 60e3 }) : null;

const str = { type: "string" }, int = { type: "integer" };
const obj = (p: Record<string, unknown>) => ({ type: "object", properties: p, required: Object.keys(p), additionalProperties: false });
const SCHEMA = obj({
  is_training: { type: "boolean" },
  title: str,
  goal: str,
  start: str,
  blocks: { type: "array", items: obj({ title: str, start: str, end: str, minutes: int, drills: { type: "array", items: obj({ name: str, minutes: int, note: str, people: { type: "array", items: str } }) } }) },
});

const SYSTEM = `서울대 배구부 앱의 '훈련 계획'으로 옮길 수 있게, 주장이 노션에 쓴 하루 훈련 글을 정리한다.
- is_training: 실제 훈련 순서가 적혀 있으면 true. 빈 틀 · 공지 · 체크리스트 · 훈련 아닌 글이면 false, blocks는 [].
- blocks: 훈련 순서대로 한 덩어리씩(워밍업, 리시브, 6:6 등). title은 주장 표현 그대로 짧게(시간 괄호 빼고). start/end는 "HH:MM"(24시간, 오후 6시 = 18:00), 모르면 "". minutes는 적혀 있거나 시각으로 계산되면 그 값, 모르면 0.
- drills: 그 덩어리 아래 들여쓴 세부 내용. name은 짧은 이름, minutes는 모르면 0, note는 횟수 · 방식 · 주의점 같은 덧붙인 설명(없으면 "").
- 부원 이름이 나열된 줄(예: "공격: 곽성현, 김도현")은 name = 역할("공격"), people = 이름들(글에 적힌 그대로, 괄호 · 직책 빼고). 이름이 없으면 people는 []. "전원" 같은 말은 note에.
- 주장이 덧붙인 설명 · 사정(예: "코트 늦게 열림", "or 간단 게임")은 버리지 말고 해당 덩어리 drills의 note나 goal에 넣는다. 없는 내용은 지어내지 않는다.
- start: 훈련 시작 시각 "HH:MM"(훈련 시간 줄이나 첫 덩어리 시작), 모르면 "".
- goal: 특이사항 · 훈련 목적을 한두 줄로("·"로 이어서). 없으면 "".
- 참여 인원 · 명단은 넣지 않는다.
- title: 글 제목에서 날짜를 뺀 이름. 그냥 "훈련"이면 "".`;

// deno-lint-ignore no-explicit-any
export async function aiPlan(title: string, src: any[], dateStart: number | null, model = MODEL) {
  if (!client) return null;
  const text = toText(src);
  if (!text.trim()) return null;
  try {
    aiErr = ""; aiUse = null;
    const r = await client.beta.messages.create({
      model,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: `제목: ${title || ""}\n\n${text}` }],
    // deno-lint-ignore no-explicit-any
    } as any);
    aiUse = { model: r.model, in: r.usage?.input_tokens, out: r.usage?.output_tokens };
    if (r.stop_reason !== "end_turn") { aiErr = "stop " + r.stop_reason; return null; }
    // deno-lint-ignore no-explicit-any
    const t = (r.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join("");
    const o = JSON.parse(t);
    if (!o.is_training) return { title: null, goal: null, blocks: [], start: null };
    return fromAI(o, dateStart);
  } catch (e) {
    // deno-lint-ignore no-explicit-any
    const x = e as any; aiErr = `${x.status || ""} ${String(x.message || e).slice(0, 200)}`.trim();
    console.error("notion ai", aiErr);
    return null;
  }
}
