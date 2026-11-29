"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Word } from "../types";
import { CardData } from "../utils/fallbackGenerator";
import { diffWordLists, isRealGeneratedCard, WordDiffResult } from "../utils/quizDiff";
import WordChipBuilder, { WordChip } from "./WordChipBuilder";

interface StoryPuzzleGameProps {
  vocab: Word[];
  cardCache: Record<string, CardData>;
  masteredIds: string[];
  poolType: "unmastered" | "mastered";
  onChangePoolType: (pool: "unmastered" | "mastered") => void;
  speakWord: (rawText: string, customVoice?: string, customRate?: string) => void;
  onScoreResult?: (isCorrect: boolean) => void;
  onGoToFlashcards?: () => void;
  /** Optional: lock initial article to the current flashcard being studied */
  initialWordId?: string | null;
  /** Show dropdown to pick any generated article directly */
  showArticlePicker?: boolean;
}

export default function StoryPuzzleGame({
  vocab,
  cardCache,
  masteredIds,
  poolType,
  onChangePoolType,
  speakWord,
  onScoreResult,
  onGoToFlashcards,
  initialWordId = null,
  showArticlePicker = false,
}: StoryPuzzleGameProps) {
  const [currentWordId, setCurrentWordId] = useState<string | null>(null);
  const [selectedChips, setSelectedChips] = useState<WordChip[]>([]);
  const [availableChips, setAvailableChips] = useState<WordChip[]>([]);
  const [feedback, setFeedback] = useState<"none" | "correct" | "incorrect">("none");
  const [diffResult, setDiffResult] = useState<WordDiffResult | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [hasScored, setHasScored] = useState(false);

  const { masteredGeneratedIds, unmasteredGeneratedIds, allGeneratedIds } = useMemo(() => {
    const masteredSet = new Set(masteredIds);
    const mIds: string[] = [];
    const uIds: string[] = [];
    const allIds: string[] = [];
    for (const key of Object.keys(cardCache)) {
      if (!isRealGeneratedCard(cardCache[key])) continue;
      allIds.push(key);
      if (masteredSet.has(key)) mIds.push(key);
      else uIds.push(key);
    }
    return { masteredGeneratedIds: mIds, unmasteredGeneratedIds: uIds, allGeneratedIds: allIds };
  }, [cardCache, masteredIds]);

  const activePoolIds = poolType === "mastered" ? masteredGeneratedIds : unmasteredGeneratedIds;

  const loadArticle = useCallback(
    (wordId: string | null) => {
      setCurrentWordId(wordId);
      setFeedback("none");
      setDiffResult(null);
      setShowAnswer(false);
      setHasScored(false);

      if (!wordId || !isRealGeneratedCard(cardCache[wordId])) {
        setSelectedChips([]);
        setAvailableChips([]);
        return;
      }

      const card = cardCache[wordId];
      const fullEnglish = card.sentences.map((s) => s.sentence.trim()).join(" ");
      const tokens = fullEnglish.split(/\s+/).filter(Boolean);
      const chips: WordChip[] = tokens
        .map((w, idx) => ({
          id: `schip-${idx}-${Math.random().toString(36).substring(2, 7)}`,
          word: w,
        }))
        .sort(() => 0.5 - Math.random());

      setSelectedChips([]);
      setAvailableChips(chips);
    },
    [cardCache]
  );

  // Initialize from initialWordId (when embedded on Grammar Cards) or from active pool
  useEffect(() => {
    if (initialWordId && isRealGeneratedCard(cardCache[initialWordId])) {
      loadArticle(initialWordId);
    } else if (activePoolIds.length > 0) {
      const nextId = activePoolIds[Math.floor(Math.random() * activePoolIds.length)];
      loadArticle(nextId);
    } else {
      loadArticle(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialWordId]);

  const pickRandomFromPool = (overridePool?: "unmastered" | "mastered") => {
    const ids =
      (overridePool || poolType) === "mastered" ? masteredGeneratedIds : unmasteredGeneratedIds;
    if (ids.length === 0) {
      loadArticle(null);
      return;
    }
    const candidates = ids.length > 1 ? ids.filter((id) => id !== currentWordId) : ids;
    const nextId = candidates[Math.floor(Math.random() * candidates.length)];
    loadArticle(nextId);
  };

  const currentCard = currentWordId && isRealGeneratedCard(cardCache[currentWordId]) ? cardCache[currentWordId] : null;
  const fullEnglishText = useMemo(
    () => (currentCard ? currentCard.sentences.map((s) => s.sentence.trim()).join(" ") : ""),
    [currentCard]
  );
  const targetTokens = useMemo(
    () => fullEnglishText.split(/\s+/).filter(Boolean),
    [fullEnglishText]
  );
  const fullThaiText = useMemo(
    () =>
      currentCard
        ? currentCard.fullArticleThai || currentCard.sentences.map((s) => s.translation).join(" ")
        : "",
    [currentCard]
  );

  const handleCheck = () => {
    if (selectedChips.length === 0 || targetTokens.length === 0) return;
    const userWords = selectedChips.map((c) => c.word.trim());
    const diff = diffWordLists(userWords, targetTokens);
    setDiffResult(diff);

    if (diff.isPerfect) {
      setFeedback("correct");
      if (!hasScored) {
        setHasScored(true);
        onScoreResult?.(true);
      }
      speakWord(fullEnglishText);
    } else {
      setFeedback("incorrect");
    }
  };

  const hasCurrentCardArticle = Boolean(initialWordId && isRealGeneratedCard(cardCache[initialWordId]));

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Header: Pool Switcher / Article Picker + Thai Prompt */}
      <div className="bg-white border border-[#E5E0DC] rounded-3xl p-4 sm:p-6 shadow-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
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
                pickRandomFromPool("unmastered");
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
                pickRandomFromPool("mastered");
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                poolType === "mastered" && (!hasCurrentCardArticle || currentWordId !== initialWordId)
                  ? "bg-[#F5F1EE] border-[#A28C89] text-[#8E7774]"
                  : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
              }`}
            >
              จำได้แล้ว ({masteredGeneratedIds.length})
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {showArticlePicker && allGeneratedIds.length > 0 && (
              <select
                value={currentWordId || ""}
                onChange={(e) => {
                  if (e.target.value) loadArticle(e.target.value);
                }}
                className="bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-bold rounded-xl px-2.5 py-1.5 focus:outline-none max-w-[190px]"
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
            {activePoolIds.length > 0 && (
              <button
                type="button"
                onClick={() => pickRandomFromPool()}
                className="text-[11px] font-bold text-slate-500 hover:text-[#A28C89] bg-slate-50 hover:bg-[#F5F1EE] border border-slate-200 px-3 py-1.5 rounded-xl transition cursor-pointer"
              >
                🔀 สุ่มบทความอื่น
              </button>
            )}
          </div>
        </div>

        {!currentCard ? (
          <div className="py-8 px-4 text-center flex flex-col items-center gap-3">
            <span className="text-3xl">📜</span>
            <h3 className="text-base font-extrabold text-slate-800">
              ยังไม่มีบทความที่เคยเจนในหมวดนี้
            </h3>
            <p className="text-xs text-slate-500 max-w-md leading-relaxed">
              เกมนี้ใช้เฉพาะบทความจริงที่เคยเจนไว้ในหน้าการ์ดเท่านั้น ลองสลับไปอีกหมวด หรือรอให้บทความของการ์ดนี้เจนเสร็จก่อนนะครับ
            </p>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => {
                  const nextPool = poolType === "mastered" ? "unmastered" : "mastered";
                  onChangePoolType(nextPool);
                  pickRandomFromPool(nextPool);
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                สลับหมวดบทความ
              </button>
              {onGoToFlashcards && (
                <button
                  type="button"
                  onClick={onGoToFlashcards}
                  className="px-4 py-2 rounded-xl bg-[#A28C89] hover:bg-[#8E7774] text-white text-xs font-bold transition cursor-pointer shadow-sm"
                >
                  กลับหน้าการ์ด ➔
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-sky-700 bg-sky-50 border border-sky-100 px-3 py-1 rounded-full flex items-center gap-1.5">
                <span>📜</span>
                <span>{currentCard.articleTitle || "โจทย์บทความภาษาไทย"}</span>
              </span>
              <span className="text-[11px] font-bold text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
                คำที่เลือกแล้ว: <strong className="text-sky-700">{selectedChips.length}</strong> / {targetTokens.length} คำ
              </span>
            </div>

            <div>
              <p className="text-xs font-bold text-slate-500 mb-1.5">
                อ่านคำแปลภาษาไทยด้านล่าง แล้วเลือกคำศัพท์ภาษาอังกฤษมาต่อเรียงเป็นบทความที่ถูกต้อง:
              </p>
              <p className="text-sm sm:text-base font-semibold text-slate-800 leading-relaxed bg-[#f8faff] p-4 rounded-2xl border border-sky-100">
                {fullThaiText}
              </p>
            </div>
          </>
        )}
      </div>

      {currentCard && (
        <>
          <WordChipBuilder
            selectedChips={selectedChips}
            availableChips={availableChips}
            chipCorrectFlags={diffResult ? diffResult.userTokenCorrectFlags : null}
            onChange={(nextSel, nextAvail) => {
              setSelectedChips(nextSel);
              setAvailableChips(nextAvail);
              setFeedback("none");
              setDiffResult(null);
            }}
          />

          <div className="bg-white border border-[#E5E0DC] rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCheck}
                disabled={selectedChips.length === 0}
                className="flex-1 min-w-[160px] bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 text-white font-black text-sm py-3 px-6 rounded-2xl transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>✅ ตรวจคำตอบ</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAnswer((prev) => !prev)}
                className="py-3 px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-extrabold text-xs transition cursor-pointer"
              >
                {showAnswer ? "🙈 ซ่อนเฉลย" : "💡 ดูเฉลยประโยคที่ถูกต้อง"}
              </button>

              {feedback === "correct" && (
                <button
                  type="button"
                  onClick={() => speakWord(fullEnglishText)}
                  className="bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-bold text-xs py-3 px-4 rounded-2xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <span>🔊 ฟังเสียงบทความ</span>
                </button>
              )}
            </div>

            {feedback === "correct" && (
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left shadow-xs">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">🎉</span>
                  <div>
                    <p className="text-xs font-black text-emerald-800 uppercase tracking-wider">ยอดเยี่ยมมาก! เรียงบทความได้ถูกต้อง 100%</p>
                    <p className="text-xs text-emerald-700 font-medium">คุณเข้าใจโครงสร้างและคำศัพท์บทความนี้ได้อย่างสมบูรณ์แบบ</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => pickRandomFromPool()}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl transition shadow-sm whitespace-nowrap cursor-pointer"
                >
                  เล่นบทความถัดไป ➔
                </button>
              </div>
            )}

            {feedback === "incorrect" && diffResult && (
              <div className="bg-rose-50/70 border border-rose-200 p-4 rounded-2xl flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-black text-rose-900">
                    ❌ ยังเรียงไม่ถูกทั้งหมด — ถูกตำแหน่ง {diffResult.correctCount} / {diffResult.totalTarget} คำ
                  </span>
                  <span className="text-[10px] font-bold text-slate-500">
                    🟢 ถูก • 🔴 ผิด (ขีดฆ่า → คำที่ถูก) • 🟠 คำที่ขาด
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 bg-white p-3.5 rounded-xl border border-rose-100 leading-relaxed text-xs sm:text-sm font-semibold">
                  {diffResult.segments.map((seg, idx) => {
                    if (seg.type === "correct") {
                      return (
                        <span key={idx} className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                          {seg.word}
                        </span>
                      );
                    }
                    if (seg.type === "wrong") {
                      return (
                        <span key={idx} className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-md">
                          <span className="text-rose-600 line-through">{seg.userWord}</span>
                          <span className="text-slate-400 text-[10px]">→</span>
                          <span className="text-emerald-700 font-extrabold">{seg.expectedWord}</span>
                        </span>
                      );
                    }
                    if (seg.type === "missing") {
                      return (
                        <span key={idx} className="text-amber-800 bg-amber-50 border border-dashed border-amber-400 px-1.5 py-0.5 rounded-md">
                          +{seg.expectedWord}
                        </span>
                      );
                    }
                    return (
                      <span key={idx} className="text-rose-600 bg-rose-50 border border-rose-200 line-through px-1.5 py-0.5 rounded-md">
                        {seg.userWord}
                      </span>
                    );
                  })}
                </div>
                <p className="text-[11px] text-rose-700 font-medium">
                  💡 แตะที่ชิปสีแดงด้านบนเพื่อ <strong>เลื่อนซ้าย-ขวา</strong> หรือ <strong>แทรกคำ</strong> แก้เฉพาะจุดที่ผิดได้เลย!
                </p>
              </div>
            )}

            {showAnswer && (
              <div className="bg-[#FAF7F5] border border-[#E5DDD8] p-4 rounded-2xl flex flex-col gap-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-extrabold text-[#8E7774]">💡 เฉลยประโยคภาษาอังกฤษที่ถูกต้อง:</span>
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
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
