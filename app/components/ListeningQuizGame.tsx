"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Word } from "../types";
import { CardData } from "../utils/fallbackGenerator";
import { diffWordLists, isRealGeneratedCard, WordDiffResult } from "../utils/quizDiff";
import WordChipBuilder, { WordChip } from "./WordChipBuilder";

interface ListeningQuizGameProps {
  vocab: Word[];
  cardCache: Record<string, CardData>;
  masteredIds: string[];
  poolType: "unmastered" | "mastered";
  onChangePoolType: (pool: "unmastered" | "mastered") => void;
  speakWord: (rawText: string, customVoice?: string, customRate?: string) => void;
  ttsSpeakingText: string | null;
  onScoreResult?: (isCorrect: boolean) => void;
  onGoToFlashcards: () => void;
  /** Optional: lock initial article to the current flashcard being studied */
  initialWordId?: string | null;
  /** Show dropdown to pick any generated article directly */
  showArticlePicker?: boolean;
}

export default function ListeningQuizGame({
  vocab,
  cardCache,
  masteredIds,
  poolType,
  onChangePoolType,
  speakWord,
  ttsSpeakingText,
  onScoreResult,
  onGoToFlashcards,
  initialWordId = null,
  showArticlePicker = false,
}: ListeningQuizGameProps) {
  const [inputMode, setInputMode] = useState<"typing" | "chips">("typing");
  const [currentWordId, setCurrentWordId] = useState<string | null>(null);
  const [typingAnswer, setTypingAnswer] = useState("");
  const [selectedChips, setSelectedChips] = useState<WordChip[]>([]);
  const [availableChips, setAvailableChips] = useState<WordChip[]>([]);
  const [diffResult, setDiffResult] = useState<WordDiffResult | null>(null);
  const [showAnswerReveal, setShowAnswerReveal] = useState(false);
  const [showThaiHint, setShowThaiHint] = useState(false);
  const [hasScoredThisCard, setHasScoredThisCard] = useState(false);

  // Strictly real AI-generated cards ONLY (never fallback cards!)
  const { masteredGeneratedIds, unmasteredGeneratedIds, allGeneratedIds } = useMemo(() => {
    const masteredSet = new Set(masteredIds);
    const mIds: string[] = [];
    const uIds: string[] = [];
    const allIds: string[] = [];
    for (const key of Object.keys(cardCache)) {
      if (!isRealGeneratedCard(cardCache[key])) continue;
      allIds.push(key);
      if (masteredSet.has(key)) {
        mIds.push(key);
      } else {
        uIds.push(key);
      }
    }
    return { masteredGeneratedIds: mIds, unmasteredGeneratedIds: uIds, allGeneratedIds: allIds };
  }, [cardCache, masteredIds]);

  const activePoolIds = poolType === "mastered" ? masteredGeneratedIds : unmasteredGeneratedIds;
  const hasCurrentCardArticle = Boolean(initialWordId && isRealGeneratedCard(cardCache[initialWordId]));

  const loadArticle = useCallback(
    (wordId: string | null) => {
      setCurrentWordId(wordId);
      setTypingAnswer("");
      setDiffResult(null);
      setShowAnswerReveal(false);
      setShowThaiHint(false);
      setHasScoredThisCard(false);

      if (!wordId || !cardCache[wordId]) {
        setSelectedChips([]);
        setAvailableChips([]);
        return;
      }

      const card = cardCache[wordId];
      const fullEnglish = card.sentences.map((s) => s.sentence.trim()).join(" ");
      const tokens = fullEnglish.split(/\s+/).filter(Boolean);
      const chips: WordChip[] = tokens
        .map((w, idx) => ({
          id: `lchip-${idx}-${Math.random().toString(36).substring(2, 7)}`,
          word: w,
        }))
        .sort(() => 0.5 - Math.random());

      setSelectedChips([]);
      setAvailableChips(chips);
    },
    [cardCache]
  );

  const pickNextArticle = useCallback(() => {
    if (activePoolIds.length === 0) {
      loadArticle(null);
      return;
    }
    const candidates =
      activePoolIds.length > 1
        ? activePoolIds.filter((id) => id !== currentWordId)
        : activePoolIds;
    const nextId = candidates[Math.floor(Math.random() * candidates.length)];
    loadArticle(nextId);
  }, [activePoolIds, currentWordId, loadArticle]);

  // Auto-load initialWordId (when embedded on Grammar Cards) or from active pool
  useEffect(() => {
    if (initialWordId && isRealGeneratedCard(cardCache[initialWordId])) {
      loadArticle(initialWordId);
    } else if (activePoolIds.length === 0) {
      loadArticle(null);
    } else if (!currentWordId || !activePoolIds.includes(currentWordId)) {
      const nextId = activePoolIds[Math.floor(Math.random() * activePoolIds.length)];
      loadArticle(nextId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialWordId, poolType]);

  const currentCard = currentWordId ? cardCache[currentWordId] : null;
  const currentVocabWord = useMemo(
    () => (currentWordId ? vocab.find((w) => w.id === currentWordId) || null : null),
    [vocab, currentWordId]
  );

  const fullEnglishText = useMemo(() => {
    if (!currentCard) return "";
    return currentCard.sentences.map((s) => s.sentence.trim()).join(" ");
  }, [currentCard]);

  const targetTokens = useMemo(
    () => fullEnglishText.split(/\s+/).filter(Boolean),
    [fullEnglishText]
  );

  const fullThaiText = useMemo(() => {
    if (!currentCard) return "";
    return currentCard.fullArticleThai || currentCard.sentences.map((s) => s.translation).join(" ");
  }, [currentCard]);

  const handleCheckAnswer = () => {
    if (!currentCard || targetTokens.length === 0) return;

    const userTokens =
      inputMode === "typing"
        ? typingAnswer.trim().split(/\s+/).filter(Boolean)
        : selectedChips.map((c) => c.word.trim()).filter(Boolean);

    if (userTokens.length === 0) return;

    const result = diffWordLists(userTokens, targetTokens);
    setDiffResult(result);

    if (result.isPerfect && !hasScoredThisCard) {
      setHasScoredThisCard(true);
      onScoreResult?.(true);
    }
  };

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Pool & Mode Selector Header */}
      <div className="bg-white/95 border border-[#E5E0DC] rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">แหล่งบทความที่เคยเจนไว้แล้วเท่านั้น:</span>
            <div className="flex flex-wrap gap-1.5">
              {hasCurrentCardArticle && (
                <button
                  type="button"
                  onClick={() => loadArticle(initialWordId!)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                    currentWordId === initialWordId
                      ? "bg-sky-50 border-sky-400 text-sky-800"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-sky-50"
                  }`}
                >
                  📌 บทความของการ์ดนี้
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onChangePoolType("unmastered");
                  if (unmasteredGeneratedIds.length > 0) {
                    const nextId = unmasteredGeneratedIds[Math.floor(Math.random() * unmasteredGeneratedIds.length)];
                    loadArticle(nextId);
                  } else {
                    loadArticle(null);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                  poolType === "unmastered" && (!hasCurrentCardArticle || currentWordId !== initialWordId)
                    ? "bg-[#F5F1EE] border-[#A28C89] text-[#8E7774]"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                เคยเจนแต่ยังจำไม่ได้ ({unmasteredGeneratedIds.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangePoolType("mastered");
                  if (masteredGeneratedIds.length > 0) {
                    const nextId = masteredGeneratedIds[Math.floor(Math.random() * masteredGeneratedIds.length)];
                    loadArticle(nextId);
                  } else {
                    loadArticle(null);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                  poolType === "mastered" && (!hasCurrentCardArticle || currentWordId !== initialWordId)
                    ? "bg-[#F5F1EE] border-[#A28C89] text-[#8E7774]"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                จำได้แล้ว ({masteredGeneratedIds.length})
              </button>
              {showArticlePicker && allGeneratedIds.length > 0 && (
                <select
                  value={currentWordId || ""}
                  onChange={(e) => {
                    if (e.target.value) loadArticle(e.target.value);
                  }}
                  className="bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-bold rounded-xl px-2.5 py-1.5 focus:outline-none max-w-[180px]"
                  title="เลือกบทความที่เคยเจนไว้แล้ว"
                >
                  {allGeneratedIds.map((id) => {
                    const w = vocab.find((v) => v.id === id);
                    const title = cardCache[id]?.articleTitle || w?.word || id;
                    const isM = masteredIds.includes(id);
                    return (
                      <option key={id} value={id}>
                        {isM ? "✓ " : ""}{w ? `${w.word} — ` : ""}{title}
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">วิธีตอบ:</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setInputMode("typing");
                  setDiffResult(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                  inputMode === "typing"
                    ? "bg-sky-50 border-sky-400 text-sky-800"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                ✍️ พิมพ์เองทั้งหมด
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode("chips");
                  setDiffResult(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                  inputMode === "chips"
                    ? "bg-indigo-50 border-indigo-400 text-indigo-800"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                🧩 เลือกใส่เป็นคำ
              </button>
            </div>
          </div>
        </div>

        {/* Empty State if 0 generated articles in selected pool */}
        {!currentCard ? (
          <div className="py-8 px-4 text-center flex flex-col items-center gap-3">
            <span className="text-3xl">🎧</span>
            <h3 className="text-base font-extrabold text-slate-800">
              ยังไม่มีบทความที่เคยเจนในหมวด &quot;{poolType === "mastered" ? "จำได้แล้ว" : "เคยเจนแต่ยังจำไม่ได้"}&quot;
            </h3>
            <p className="text-xs text-slate-500 max-w-md leading-relaxed">
              เกมนี้ใช้เฉพาะบทความจริงที่คุณเคยเจนไว้ในหน้าการ์ดเท่านั้น (ไม่ใช้ประโยคจำลอง) ลองสลับไปอีกหมวด หรือไปเปิดหน้า Grammar Cards เพื่อเจนบทความเพิ่มก่อนนะครับ
            </p>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => onChangePoolType(poolType === "mastered" ? "unmastered" : "mastered")}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                สลับหมวดบทความ
              </button>
              <button
                type="button"
                onClick={onGoToFlashcards}
                className="px-4 py-2 rounded-xl bg-[#A28C89] hover:bg-[#8E7774] text-white text-xs font-bold transition cursor-pointer shadow-sm"
              >
                ไปหน้า Grammar Cards ➔
              </button>
            </div>
          </div>
        ) : (
          /* Audio Player Panel */
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-teal-700 bg-teal-50 border border-teal-100 px-3 py-1 rounded-full">
                  🎧 {currentCard.articleTitle || "Listening Dictation"}
                </span>
                {currentVocabWord && (
                  <span className="text-[11px] font-bold text-slate-400">
                    ({targetTokens.length} คำ • {currentCard.sentences.length} ประโยค)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={pickNextArticle}
                className="text-[11px] font-bold text-slate-500 hover:text-[#A28C89] bg-slate-50 hover:bg-[#F5F1EE] border border-slate-200 px-3 py-1 rounded-xl transition cursor-pointer"
              >
                🔀 สุ่มบทความอื่น
              </button>
            </div>

            {/* Main Play Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => speakWord(fullEnglishText, undefined, "-2%")}
                className={`flex-1 min-w-[160px] py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold transition shadow-sm flex items-center justify-center gap-2 cursor-pointer ${
                  ttsSpeakingText === fullEnglishText
                    ? "bg-sky-600 text-white animate-pulse"
                    : "bg-gradient-to-r from-sky-500 to-teal-500 hover:from-sky-600 hover:to-teal-600 text-white"
                }`}
              >
                <span>🔊</span>
                <span>{ttsSpeakingText === fullEnglishText ? "กำลังอ่านบทความ..." : "ฟังบทความทั้งเรื่อง"}</span>
              </button>

              <button
                type="button"
                onClick={() => speakWord(fullEnglishText, undefined, "-25%")}
                className="py-3 px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer"
                title="ฟังเสียงแบบช้าลง (0.75x) เพื่อแกะคำง่ายขึ้น"
              >
                <span>🐢</span>
                <span>ฟังช้า (0.75x)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowThaiHint((prev) => !prev)}
                className={`py-3 px-3.5 rounded-2xl border text-xs font-bold transition cursor-pointer ${
                  showThaiHint
                    ? "bg-slate-100 border-slate-300 text-slate-700"
                    : "bg-white hover:bg-slate-50 border-slate-200 text-slate-600"
                }`}
              >
                {showThaiHint ? "🙈 ซ่อนคำแปลไทย" : "👀 แอบดูคำแปลไทย"}
              </button>
            </div>

            {/* Per-Sentence Replay Buttons */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[10.5px] font-bold text-slate-400 mr-1">ฟังทีละประโยค:</span>
              {currentCard.sentences.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => speakWord(s.sentence.trim(), undefined, "-5%")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    ttsSpeakingText === s.sentence.trim()
                      ? "bg-sky-100 border-sky-400 text-sky-800"
                      : "bg-slate-50 hover:bg-sky-50 border-slate-200 text-slate-600 hover:text-sky-700"
                  }`}
                >
                  ▶ ประโยค {idx + 1}
                </button>
              ))}
            </div>

            {/* Optional Thai Hint Box */}
            {showThaiHint && (
              <div className="bg-[#f8faff] border border-sky-100 rounded-2xl p-3.5 text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
                <span className="text-[10px] font-bold text-sky-700 block mb-1">📜 คำแปลภาษาไทย (ตัวช่วย):</span>
                {fullThaiText}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Answer Area (Typing OR Word Chips) */}
      {currentCard && (
        <>
          {inputMode === "typing" ? (
            <div className="bg-white border-2 border-slate-200 rounded-3xl p-4 sm:p-6 flex flex-col gap-3 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-700">✍️ พิมพ์บทความภาษาอังกฤษที่ได้ยิน:</span>
                {typingAnswer.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTypingAnswer("");
                      setDiffResult(null);
                    }}
                    className="text-[10px] font-bold text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    ล้างข้อความ
                  </button>
                )}
              </div>
              <textarea
                value={typingAnswer}
                onChange={(e) => {
                  setTypingAnswer(e.target.value);
                  if (diffResult) setDiffResult(null);
                }}
                rows={4}
                placeholder="ฟังเสียงด้านบนแล้วพิมพ์ประโยคที่ได้ยินลงที่นี่... (ไม่ซีเรียสเรื่องตัวพิมพ์เล็ก-ใหญ่หรือจุดฟูลสต็อป)"
                className="w-full bg-slate-50 border border-slate-200 focus:border-sky-400 focus:bg-white rounded-2xl p-3.5 text-sm text-slate-800 leading-relaxed outline-none transition resize-y placeholder:text-slate-400 font-medium"
              />
            </div>
          ) : (
            <WordChipBuilder
              selectedChips={selectedChips}
              availableChips={availableChips}
              chipCorrectFlags={diffResult ? diffResult.userTokenCorrectFlags : null}
              onChange={(nextSel, nextAvail) => {
                setSelectedChips(nextSel);
                setAvailableChips(nextAvail);
                if (diffResult) setDiffResult(null);
              }}
              boardTitle={`🧩 คำศัพท์ที่คุณเลือกเรียง (${selectedChips.length} / ${targetTokens.length} คำ):`}
            />
          )}

          {/* Check Answer & Reveal Buttons */}
          <div className="bg-white border border-[#E5E0DC] rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCheckAnswer}
                disabled={
                  inputMode === "typing"
                    ? typingAnswer.trim().length === 0
                    : selectedChips.length === 0
                }
                className="flex-1 min-w-[160px] bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 text-white font-black text-sm py-3 px-6 rounded-2xl transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>✅ ตรวจคำตอบ</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAnswerReveal((prev) => !prev)}
                className="py-3 px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-extrabold text-xs transition cursor-pointer"
              >
                {showAnswerReveal ? "🙈 ซ่อนเฉลย" : "💡 ดูเฉลยทั้งหมด"}
              </button>
            </div>

            {/* Result & Word-by-Word Diff Feedback */}
            {diffResult && diffResult.isPerfect && (
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">🎉</span>
                  <div>
                    <p className="text-xs font-black text-emerald-800">
                      สุดยอดมาก! ฟังและตอบถูกต้อง 100% ({diffResult.correctCount}/{diffResult.totalTarget} คำ)
                    </p>
                    <p className="text-xs text-emerald-700 mt-0.5">{fullThaiText}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={pickNextArticle}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl transition shadow-sm whitespace-nowrap cursor-pointer"
                >
                  เล่นบทความถัดไป ➔
                </button>
              </div>
            )}

            {diffResult && !diffResult.isPerfect && (
              <div className="bg-rose-50/70 border border-rose-200 p-4 rounded-2xl flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-black text-rose-900">
                    ❌ ยังมีจุดที่ผิด — ถูก {diffResult.correctCount} / {diffResult.totalTarget} คำ
                  </span>
                  <span className="text-[10px] font-bold text-slate-500">
                    🟢 ถูก • 🔴 ผิด (ขีดฆ่า → คำที่ถูก) • 🟠 ขาดคำ
                  </span>
                </div>

                {/* Color-Coded Word-by-Word Diff */}
                <div className="flex flex-wrap items-center gap-1.5 bg-white p-3.5 rounded-xl border border-rose-100 leading-relaxed text-xs sm:text-sm font-semibold">
                  {diffResult.segments.map((seg, idx) => {
                    if (seg.type === "correct") {
                      return (
                        <span
                          key={idx}
                          className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md"
                        >
                          {seg.word}
                        </span>
                      );
                    }
                    if (seg.type === "wrong") {
                      return (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-md"
                        >
                          <span className="text-rose-600 line-through">{seg.userWord}</span>
                          <span className="text-slate-400 text-[10px]">→</span>
                          <span className="text-emerald-700 font-extrabold">{seg.expectedWord}</span>
                        </span>
                      );
                    }
                    if (seg.type === "missing") {
                      return (
                        <span
                          key={idx}
                          className="text-amber-800 bg-amber-50 border border-dashed border-amber-400 px-1.5 py-0.5 rounded-md"
                          title="คำที่ตกหล่น"
                        >
                          +{seg.expectedWord}
                        </span>
                      );
                    }
                    return (
                      <span
                        key={idx}
                        className="text-rose-600 bg-rose-50 border border-rose-200 line-through px-1.5 py-0.5 rounded-md"
                        title="คำที่เกินมา"
                      >
                        {seg.userWord}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Full Answer Reveal Box */}
            {showAnswerReveal && (
              <div className="bg-[#FAF7F5] border border-[#E5DDD8] p-4 rounded-2xl flex flex-col gap-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-extrabold text-[#8E7774]">💡 เฉลยบทความที่ถูกต้อง:</span>
                  <button
                    type="button"
                    onClick={() => speakWord(fullEnglishText, undefined, "-2%")}
                    className="text-[11px] font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2.5 py-1 rounded-lg transition cursor-pointer"
                  >
                    🔊 ฟังเสียงเฉลย
                  </button>
                </div>
                <p className="text-sm font-bold text-slate-800 leading-relaxed bg-white p-3 rounded-xl border border-[#E5DDD8]">
                  {fullEnglishText}
                </p>
                <p className="text-xs font-medium text-slate-600 leading-relaxed px-1">
                  📜 {fullThaiText}
                </p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
