import { KnowledgeEntry } from '../models/Communication.js';

const englishStopWords = new Set([
  'a', 'an', 'and', 'are', 'can', 'do', 'does', 'for', 'how', 'i', 'in', 'is',
  'it', 'me', 'my', 'of', 'on', 'or', 'the', 'to', 'what', 'when', 'where',
  'which', 'who', 'why', 'with', 'you', 'your'
]);

function tokenize(value) {
  return new Set(
    value.normalize('NFKC').toLocaleLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((token) => token.length > 1 && !englishStopWords.has(token)) || []
  );
}

function detectLanguage(message) {
  if (/[\u0600-\u06ff]/u.test(message)) return 'ur';
  if (/\b(kya|kaise|kab|kahan|kitni|hai|hain|mera|meri|mujhe|karna|chahiye|mein)\b/i.test(message)) {
    return 'roman-ur';
  }
  return 'en';
}

function unsupportedAnswer(language) {
  if (language === 'ur') {
    return 'مجھے اس سوال کا جواب مسجد کی منظور شدہ معلومات میں نہیں ملا۔ براہِ کرم انسانی معاونت کے لیے سوال بھیجیں۔';
  }
  if (language === 'roman-ur') {
    return 'Mujhe is sawal ka jawab approved masjid maloomat mein nahi mila. Barah-e-karam insani madad ke liye sawal bhejein.';
  }
  return 'I could not find an answer in mosque-approved information. Please escalate this question to human support.';
}

export async function answerFromApprovedKnowledge(message) {
  const language = detectLanguage(message);
  const queryTokens = tokenize(message);
  const entries = await KnowledgeEntry.find({ isActive: true, language }).lean();
  let best = null;
  let bestScore = 0;
  let bestMatches = 0;

  for (const entry of entries) {
    const questionTokens = tokenize(entry.question);
    const answerTokens = tokenize(entry.answer);
    let questionMatches = 0;
    for (const token of queryTokens) {
      if (questionTokens.has(token)) questionMatches += 1;
    }
    const answerMatches = [...queryTokens].filter((token) => answerTokens.has(token)).length;
    const score = queryTokens.size
      ? (questionMatches + Math.min(answerMatches, 2) * 0.25) / queryTokens.size
      : 0;
    if (score > bestScore) {
      best = entry;
      bestScore = score;
      bestMatches = questionMatches + answerMatches;
    }
  }

  const threshold = queryTokens.size === 1 ? 1 : 0.45;
  if (!best || bestScore < threshold || bestMatches === 0) {
    return { answer: unsupportedAnswer(language), needsEscalation: true, language };
  }
  return { answer: best.answer, needsEscalation: false, language, category: best.category };
}
