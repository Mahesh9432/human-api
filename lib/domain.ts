import { z } from "zod";

export const categories = {
  all: { label: "All categories", minutes: 30 },
  campus: { label: "Campus", minutes: 15 },
  crowds: { label: "Crowds", minutes: 15 },
  transit: { label: "Transit", minutes: 30 },
  shops: { label: "Shop hours", minutes: 30 },
  queues: { label: "Queues", minutes: 10 },
  parking: { label: "Parking", minutes: 5 },
  stock: { label: "Stock", minutes: 60 },
  utilities: { label: "Utilities", minutes: 45 },
  announcements: { label: "Announcements", minutes: 1440 },
  other: { label: "Other", minutes: 30 }
} as const;
export type Category = Exclude<keyof typeof categories, "all">;
export const category = z.enum(["campus", "crowds", "transit", "shops", "queues", "parking", "stock", "utilities", "announcements", "other"]);
export const language = z.enum(["en", "hi", "mr"]);
export type Language = z.infer<typeof language>;
export const languages = { en: "English", hi: "हिन्दी", mr: "मराठी" };
export const locales = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
export const statuses = ["draft", "open", "matching", "awaiting", "synthesizing", "answered", "expired", "cancelled", "moderated"] as const;
export type Status = typeof statuses[number];
export const statusLabels: Record<Status, string> = {
  draft: "Draft", open: "Open", matching: "Matching", awaiting: "Awaiting responses",
  synthesizing: "Synthesizing", answered: "Answered", expired: "Expired", cancelled: "Cancelled", moderated: "Moderated"
};
export type Role = "member" | "moderator" | "admin";
export type Profile = {
  id: string; display_name: string; preferred_language: Language; role: Role; reputation_score: number;
  contribution_points: number; availability_status: boolean; suspended: boolean; theme?: "dark" | "light";
  quiet_hours?: { start: number; end: number } | null; notifications_enabled?: boolean; presence_expires_at?: string | null;
};
export type Place = { id: string; community_id: string; name: string; address: string; category: Category; lat: number; lng: number; verification_status: boolean };
export type Community = { id: string; name: string; slug: string; description: string; community_type: string; visibility: "public" | "private"; member_count: number; joined: boolean; can_moderate: boolean };
export type Assignment = { id: string; question_id: string; responder_id?: string; assignment_status: "pending" | "accepted" | "declined" | "responded"; assigned_at: string };
export type Stage = "received" | "classified" | "located" | "matched" | "observation" | "synthesized";
export type NetworkEvent = { stage: Stage; at: string; count?: number | null };
export type Observation = {
  id: string; question_id: string; response_text: string; observation_time: string; language: Language;
  verdict: "yes" | "no" | "unsure" | "note"; count?: number | null; evidence?: boolean; evidence_context?: string | null; rating?: number | null;
};
export type Answer = {
  answer_text: string; confidence_level: "Insufficient information" | "Low confidence" | "Moderate confidence" | "High confidence";
  confidence_explanation: string; response_count: number; source_response_ids: string[]; generated_at: string; expires_at: string;
  conflicting_observations: string[]; limitations: string[]; key_observations?: string[]; follow_up?: string; method: "gemini" | "observations" | "simulation";
};
export type Question = {
  id: string; author_id: string; community_id: string; location_id: string; original_question: string; normalized_question: string;
  language: Language; category: Category; urgency: "normal" | "time-sensitive"; status: Status; expires_at: string; created_at: string;
  updated_at: string; observations: Observation[]; answer: Answer | null; events: NetworkEvent[]; saved: boolean;
};
export type Notice = { id: string; notification_type: string; title: string; message: string; question_id: string | null; read_at: string | null; created_at: string };
export type Ranking = Pick<Profile, "id" | "display_name" | "contribution_points" | "reputation_score">;
export type Report = { id: string; question_id: string; community_id?: string; reason: string; status: string; created_at: string };
export type Snapshot = {
  demo: boolean; serverTime:number; profile: Profile | null; questions: Question[]; locations: Place[]; communities: Community[];
  assignments: Assignment[]; notifications: Notice[]; leaderboard: Ranking[]; savedLocations: string[];
  reports: Report[]; adminUsers: Profile[]; achievements: { name: string; description: string; icon: string }[];
  recentSearches: string[]; blockedMembers: {id:string;display_name:string}[];
};
export const textInput = z.string().trim().min(5).max(500);
export const questionInput = z.object({
  text: textInput, locationId: z.string().uuid().optional(), language: language.default("en"),
  category: category.optional(), scenario: z.enum(["library", "market", "rural", "conflict", "none"]).optional(),
  image: z.string().max(1_200_000).optional()
});
export const responseInput = z.object({
  text: z.string().trim().max(700).default(""), verdict: z.enum(["yes", "no", "unsure", "note"]).default("note"),
  count: z.number().int().min(0).max(100000).nullish(), language: language.default("en"),
  image: z.string().max(1_200_000).optional()
}).refine(value => value.text || value.verdict !== "note" || value.count != null || value.image, "Add an observation before submitting");
export const classificationSchema = z.object({
  intent: z.string().max(200), category, normalizedQuestion: textInput, detectedLanguage: language, locationHint: z.string().nullable(),
  requiresLocationConfirmation: z.boolean(), expectedResponseType: z.enum(["yes_no", "count", "description"]),
  urgency: z.enum(["normal", "time-sensitive"]), freshnessMinutes: z.number().int().min(1).max(1440),
  evidenceAppropriate: z.boolean(), safetyStatus: z.enum(["allowed", "review", "blocked"]), clarificationQuestion: z.string().nullable()
});
export const synthesisSchema = z.object({
  summary: z.string().min(1).max(650), keyObservations: z.array(z.string().max(250)).max(8),
  conflictingObservations: z.array(z.string().max(250)).max(8), supportingResponseIds: z.array(z.string().uuid()).min(1),
  limitations: z.array(z.string().max(250)).max(6), freshnessDescription: z.string().max(200), followUpSuggestion: z.string().max(200)
});
export type Classification = z.infer<typeof classificationSchema>;

export function safety(text: string) {
  const t = text.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "");
  if (/\b(?:medical emergency|heart attack|ambulance|fire emergency|immediate danger|someone (?:is )?dying)\b|आपातकाल|आपत्कालीन/.test(t.toLowerCase()))
    return "For an emergency in India, call 112 for official emergency assistance.";
  const forbidden = /\b(?:stalk\w*|doxx?\w*|home address|private photos?|personal phone|phone number|private address|where does .{1,55} live|(?:track|follow|locate|find) (?:a person|my (?:friend|ex|partner|classmate)|him|her|their location)|security blind spots?|bypass security)\b/iu;
  const specificPerson = /\b(?:where(?:['’]s| is)|track|locate|find)\s+(?:my\s+|your\s+)?(?:ex|girlfriend|boyfriend|wife|husband|friend|classmate)\b/iu;
  const namedPerson = /\b(?:[Ww]here(?:['’]s| is)|[Tt]rack|[Ll]ocate)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s*(?:right now|currently|today|now|[?.!]|$)/u;
  const currentSubject=/\bwhere(?:['’]s| is)\s+([a-z][a-z .'-]{1,55}?)\s+(?:right now|currently|today|now)\b/iu;
  const named=namedPerson.exec(t)?.[1]??currentSubject.exec(t)?.[1];
  const publicVenue = named && /\b(?:library|canteen|campus|market|clinic|gate|park|road|station|shop|pune|parking|bank|school|hall|bus|train|office|lab|airport|centre|center|queue|water|store|building)\b/i.test(named);
  if (forbidden.test(t) || specificPerson.test(t) || (named && !publicVenue)
    || /(?:घर का पता|निजी पता|मोबाइल नंबर|पीछा करो|घरचा पत्ता|फोन नंबर|खाजगी फोटो|कुठे राहतो|कहाँ रहता|कहाँ रहती)/u.test(t))
    return "Human API accepts questions about public places and conditions. Requests to locate people or obtain private information are prohibited.";
  return null;
}
export function classifyLocally(text: string, preferred: Language = "en"): Classification {
  const rules: [Category, RegExp][] = [
    ["parking", /parking|पार्किंग/iu], ["queues", /queue|wait time|रांग|कतार/iu], ["crowds", /crowd|market|गर्दी|भीड़|बाजार/iu],
    ["campus", /library|lab|classroom|canteen|seat|लायब्ररी|ग्रंथालय|कॉलेज/iu], ["utilities", /water|power|पाणी|पानी|बिजली/iu],
    ["transit", /bus|road|traffic|बस|रस्ता/iu], ["stock", /stock|product|book available/iu], ["shops", /shop|open|दुकान/iu]
  ];
  const selected = rules.find(([, pattern]) => pattern.test(text))?.[0] ?? "other";
  const detectedLanguage = /[\u0900-\u097f]/u.test(text) ? (/पाणी|गावात|आहे|सध्या|मध्ये|जागा/u.test(text) ? "mr" : "hi") : preferred;
  return {
    intent: "Public place observation", category: selected, normalizedQuestion: normalizeQuestion(text), detectedLanguage,
    locationHint: null, requiresLocationConfirmation: true, expectedResponseType: /how many|कितने|किती/iu.test(text) ? "count" : /^(is|are|has|can|does|do)\b/i.test(text) ? "yes_no" : "description",
    urgency: /right now|currently|सध्या|अभी/iu.test(text) ? "time-sensitive" : "normal",
    freshnessMinutes: categories[selected].minutes, evidenceAppropriate: !["utilities"].includes(selected),
    safetyStatus: safety(text) ? "blocked" : "allowed", clarificationQuestion: "Which public location should we check?"
  };
}
export function normalizeQuestion(text: string) {
  return text.normalize("NFKC").toLocaleLowerCase().trim().replace(/[\p{P}\p{S}]+/gu, " ").replace(/\s+/g, " ").trim() || text;
}
export function questionSimilarity(a: string, b: string) {
  const one = new Set(normalizeQuestion(a).split(" ")), two = new Set(normalizeQuestion(b).split(" "));
  return [...one].filter(word => two.has(word)).length / new Set([...one, ...two]).size;
}
export const iso = (ms = Date.now()) => new Date(ms).toISOString();
export const plusMinutes = (value: string, minutes: number) => iso(Date.parse(value) + minutes * 60_000);
export function freshness(expiresAt: string, observationAt?: string, now = Date.now()) {
  if (!observationAt) return "Unverified";
  const expiration = Date.parse(expiresAt);
  const start = Date.parse(observationAt);
  if (expiration <= now) return "Expired";
  return now > start + (expiration - start) * 0.6 ? "Aging" : "Fresh";
}
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
export function canNotify({ available, member, blocked, notifications, quiet, distance = 0, radius = 5, limit = 4 }: {
  available: boolean; member: boolean; blocked: boolean; notifications: number; quiet: boolean; distance?: number; radius?: number; limit?: number;
}) {
  return available && member && !blocked && !quiet && notifications < limit && distance <= radius;
}
export function matchingScore(distance: number, reputation: number, recent: number, relevant: number, notifications: number) {
  return (distance < 0 ? 0 : 35 / (1 + distance)) + Math.min(reputation, 100) * .2 + Math.min(recent, 10) * 1.5 + Math.min(relevant, 10) * 3 - notifications * 5;
}
export function rewardPoints(helpful: boolean, independentAgreement: boolean, hasHistory: boolean) {
  return helpful ? 10 + (independentAgreement ? 5 : 0) + (hasHistory ? 2 : 0) : 0;
}
export function confidence(observations: Observation[], expiresAt: string, reputation: number[] = []): Pick<Answer, "confidence_level" | "confidence_explanation" | "conflicting_observations"> {
  const counts = observations.flatMap(o => o.count == null ? [] : [o.count]);
  const verdictConflict = observations.some(o => o.verdict === "yes") && observations.some(o => o.verdict === "no");
  const countConflict = counts.length > 1 && Math.max(...counts) - Math.min(...counts) > Math.max(2, Math.min(...counts) * .5);
  const conflicted = verdictConflict || countConflict;
  const matching = observations.filter(o => o.verdict === "yes" || o.verdict === "no" || o.count != null).length;
  const context = observations.some(o => o.evidence);
  const aging = observations.length > 0 && observations.every(o => freshness(expiresAt, o.observation_time) !== "Fresh");
  const trusted = reputation.some(value => value >= 40);
  const level: Answer["confidence_level"] = !observations.length ? "Insufficient information" : conflicted || observations.length === 1 || aging ? "Low confidence" :
    (observations.length >= 3 && matching >= 3) || (matching >= 2 && context && trusted) ? "High confidence" : "Moderate confidence";
  return {
    confidence_level: level,
    confidence_explanation: !observations.length ? "No current observations are available." : [
      `${observations.length} independent ${observations.length === 1 ? "report" : "reports"}`,
      conflicted ? "reports disagree" : matching >= 2 ? "structured observations agree" : "limited comparable observations",
      aging ? "reports are aging" : "recent observation timestamps",
      ...(context ? ["photo evidence adds context"] : []), ...(trusted ? ["includes an established contributor"] : [])
    ].join(" · ") + ".",
    conflicting_observations: conflicted ? observations.map(o => o.response_text) : []
  };
}
export function fallbackAnswer(question: Question, observations: Observation[], simulation = false, reputations: number[] = [], minutes: number = categories[question.category].minutes): Answer | null {
  if (!observations.length) return null;
  const now = iso();
  const expiresAt = plusMinutes(observations.map(o => o.observation_time).sort()[0], minutes);
  const reliability = confidence(observations, expiresAt, reputations);
  const prefix = { en: "Recent community observations", hi: "समुदाय की हाल की टिप्पणियाँ", mr: "समुदायाची अलीकडील निरीक्षणे" };
  const counts = observations.flatMap(o => o.count == null ? [] : [o.count]);
  const different = reliability.conflicting_observations.length > 0;
  let answer = `${prefix[question.language]} — ${observations.map(o => o.response_text).join(" / ")}`;
  if (simulation && counts.length > 1 && !different && question.language === "en") {
    const range = Math.min(...counts) === Math.max(...counts) ? String(counts[0]) : `${Math.min(...counts)}–${Math.max(...counts)}`;
    answer = `The library has about ${range} free seats. ${observations.length} community observers reported similar conditions.`;
  }
  if (simulation && question.language === "mr" && !different) answer = "गावात आज पाणी आले आहे. समुदायातील निरीक्षकांनी पाणीपुरवठा सुरू झाल्याचे कळवले.";
  const limitations = simulation ? ["Illustrative observations from the demo."] : ["Summary uses submitted observations. Conditions may change."];
  return {
    answer_text: answer, ...reliability, response_count: observations.length, source_response_ids: observations.map(o => o.id),
    generated_at: now, expires_at: expiresAt, limitations, method: simulation ? "simulation" : "observations"
  };
}
export function translateFallback(text: string, source: Language, target: Language) {
  const phrases = [
    { en: "Is there a free seat in the college library?", hi: "क्या कॉलेज के पुस्तकालय में जगह है?", mr: "कॉलेजच्या लायब्ररीमध्ये सध्या जागा आहे का?" },
    { en: "Has water arrived in the village today?", hi: "क्या गाँव में आज पानी आया है?", mr: "गावात आज पाणी आले आहे का?" },
    { en: "Not sure", hi: "पता नहीं", mr: "खात्री नाही" }
  ];
  const phrase = phrases.find(candidate => normalizeQuestion(candidate[source]) === normalizeQuestion(text));
  return { translation: source === target ? text : phrase?.[target] ?? text, translated: source === target || !!phrase };
}
