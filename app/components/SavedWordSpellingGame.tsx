"use client";

import React, { useEffect, useState } from "react";
import { ReviewWord } from "../types";
import { CharDiffResult, diffCharacters } from "../utils/quizDiff";

interface SavedWordSpellingGameProps {
  articleWordId: string;
  articleTitle: string;
  savedWordsForArticle: ReviewWord[];
  speakWord: (rawText: string, customVoice?: string, customRate?: string) => void;
  ttsSpeakingText: string | null;
  onBackToCard: () => void;
}

export default function SavedWordSpellingGame({
  articleWordId,
  articleTitle,
  savedWordsForArticle,
  speakWord,
  ttsSpeakingText,
  onBackToCard,
}: SavedWordSpellingGameProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [typedWord, setTypedWord] = useState("");
  const [charDiff, setCharDiff] = useState<CharDiffResult | null>(null);
  const [showReveal, setShowReveal] = useState(false);
  const [showMeaningHint, setShowMeaningHint] = useState(false);
  const [showPronHint, setShowPronHint] = useState(false);
  const [completedIds, setCompletedIds] = useState<string[]>([]);

  // Reset session when switching to a different article
  useEffect(() => {
    setCurrentIdx(0);
    setTypedWord("");
    setCharDiff(null);
    setShowReveal(false);
    setShowMeaningHint(false);
    setShowPronHint(false);
    setCompletedIds([]);
  }, [articleWordId]);

  const safeIdx =
    savedWordsForArticle.length > 0
      ? Math.min(currentIdx, savedWordsForArticle.length - 1)
      : 0;
  const currentWord = savedWordsForArticle[safeIdx] || null;
  const allCompleted =
    savedWordsForArticle.length > 0 &&
    savedWordsForArticle.every((w) => completedIds.includes(w.id));

  const goToWordIndex = (idx: number) => {
    setCurrentIdx(idx);
    setTypedWord("");
    setCharDiff(null);
    setShowReveal(false);
    setShowMeaningHint(false);
    setShowPronHint(false);
  };

  const handleCheck = () => {
    if (!currentWord || !typedWord.trim()) return;
    const result = diffCharacters(typedWord, currentWord.word);
    setCharDiff(result);
    if (result.isPerfect && !completedIds.includes(currentWord.id)) {
      setCompletedIds((prev) => [...prev, currentWord.id]);
    }
  };

  const handleNextWord = () => {
    if (savedWordsForArticle.length <= 1) {
      goToWordIndex(0);
      return;
    }
    // Prefer next uncompleted word if any
    const nextUncompleted = savedWordsForArticle.findIndex(
      (w, idx) => idx > safeIdx && !completedIds.includes(w.id)
    );
    if (nextUncompleted !== -1) {
      goToWordIndex(nextUncompleted);
      return;
    }
    const firstUncompleted = savedWordsForArticle.findIndex(
      (w) => !completedIds.includes(w.id)
    );
    if (firstUncompleted !== -1 && firstUncompleted !== safeIdx) {
      goToWordIndex(firstUncompleted);
      return;
    }
    goToWordIndex((safeIdx + 1) % savedWordsForArticle.length);
  };

  const handleRestart = () => {
    setCompletedIds([]);
    goToWordIndex(0);
  };

  if (savedWordsForArticle.length === 0) {
    return (
      <div className="w-full max-w-3xl bg-white/95 border border-[#E5E0DC] rounded-3xl p-8 text-center flex flex-col items-center gap-3 shadow-sm">
        <span className="text-4xl">✍️</span>
        <h3 className="text-base font-extrabold text-slate-800">
          ยังไม่มีคำศัพท์ที่บันทึกไว้ในหน้าบทความนี้
        </h3>
        <p className="text-xs text-slate-500 max-w-md leading-relaxed">
          เกมนี้จะดึงเฉพาะคำศัพท์ที่คุณแตะเลือกบันทึกเข้าคลังจากหน้าบทความนี้เท่านั้น ลองกลับไปหน้าการ์ดแล้วแตะคำศัพท์ในบทความเพื่อกดบันทึกก่อนนะครับ
        </p>
        <button
          type="button"
          onClick={onBackToCard}
          className="mt-1 px-5 py-2.5 rounded-xl bg-[#A28C89] hover:bg-[#8E7774] text-white text-xs font-extrabold transition shadow-sm cursor-pointer"
        >
          📖 กลับไปหน้าการ์ดบทความ
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl flex flex-col gap-4">
      {/* Header & Progress */}
      <div className="bg-white/95 border border-[#E5E0DC] rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-extrabold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
              ✍️ เขียนคำศัพท์ที่บันทึก ({articleTitle || "บทความนี้"})
            </span>
            <span className="text-[11px] font-bold text-slate-500">
              ผ่านแล้ว <strong className="text-emerald-600">{completedIds.length}</strong> / {savedWordsForArticle.length} คำ
            </span>
          </div>
          <button
            type="button"
            onClick={handleRestart}
            className="text-[11px] font-bold text-slate-500 hover:text-[#A28C89] bg-slate-50 hover:bg-[#F5F1EE] border border-slate-200 px-3 py-1 rounded-xl transition cursor-pointer"
          >
            ↺ เริ่มรอบใหม่
          </button>
        </div>

        {/* Word index pills (click to jump to any saved word in this article) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {savedWordsForArticle.map((w, idx) => {
            const isDone = completedIds.includes(w.id);
            const isCurrent = idx === safeIdx;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => goToWordIndex(idx)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  isCurrent
                    ? "bg-[#A28C89] border-[#A28C89] text-white shadow-xs"
                    : isDone
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                {isDone ? "✓ " : ""}คำที่ {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* All Completed Celebration */}
      {allCompleted && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <span className="text-3xl">🎉</span>
            <div>
              <p className="text-sm font-black text-emerald-800">
                เก่งมาก! เขียนคำศัพท์ที่บันทึกไว้ในบทความนี้ถูกครบทั้ง {savedWordsForArticle.length} คำแล้ว!
              </p>
              <p className="text-xs text-emerald-700">
                สามารถกดเล่นอีกรอบ หรือไปลองเล่นเกมเรียงประโยค / ฟังบทความต่อได้เลยครับ
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRestart}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition cursor-pointer"
            >
              เล่นอีกรอบ
            </button>
            <button
              type="button"
              onClick={onBackToCard}
              className="px-4 py-2 rounded-xl bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-xs font-extrabold transition cursor-pointer"
            >
              กลับหน้าการ์ด
            </button>
          </div>
        </div>
      )}

      {/* Main Spelling Card */}
      {currentWord && (
        <div className="bg-white border border-[#E5E0DC] rounded-3xl p-5 sm:p-7 shadow-sm flex flex-col gap-5">
          {/* Audio & Hints */}
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              คำที่ {safeIdx + 1} จาก {savedWordsForArticle.length} • ประเภทคำ:{" "}
              <span className="text-[#A28C89]">{currentWord.pos || "word"}</span>
            </span>

            <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
              <button
                type="button"
                onClick={() => speakWord(currentWord.word, undefined, "-2%")}
                className={`px-6 py-3 rounded-2xl text-sm font-extrabold transition shadow-sm flex items-center gap-2 cursor-pointer ${
                  ttsSpeakingText === currentWord.word
                    ? "bg-sky-600 text-white animate-pulse"
                    : "bg-gradient-to-r from-sky-500 to-teal-500 hover:from-sky-600 hover:to-teal-600 text-white"
                }`}
              >
                <span>🔊</span>
                <span>{ttsSpeakingText === currentWord.word ? "กำลังอ่าน..." : "ฟังเสียงคำศัพท์"}</span>
              </button>

              <button
                type="button"
                onClick={() => speakWord(currentWord.word, undefined, "-28%")}
                className="px-4 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer"
              >
                <span>🐢</span>
                <span>ฟังช้า</span>
              </button>
            </div>

            {/* Optional Hint Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setShowMeaningHint((p) => !p)}
                className={`px-3 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                  showMeaningHint
                    ? "bg-[#F5F1EE] border-[#A28C89] text-[#8E7774]"
                    : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600"
                }`}
              >
                {showMeaningHint ? "🙈 ซ่อนคำแปล" : "👀 ดูคำแปลไทย"}
              </button>
              {currentWord.thaiPronunciation && (
                <button
                  type="button"
                  onClick={() => setShowPronHint((p) => !p)}
                  className={`px-3 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                    showPronHint
                      ? "bg-[#F5F1EE] border-[#A28C89] text-[#8E7774]"
                      : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600"
                  }`}
                >
                  {showPronHint ? "🙈 ซ่อนคำอ่าน" : "🗣️ ดูคำอ่านไทย"}
                </button>
              )}
            </div>

            {(showMeaningHint || showPronHint) && (
              <div className="bg-[#FAF7F5] border border-[#E5DDD8] rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-700 flex flex-wrap items-center justify-center gap-3">
                {showMeaningHint && <span>📖 แปลว่า: <strong className="text-[#8E7774]">{currentWord.translation}</strong></span>}
                {showPronHint && currentWord.thaiPronunciation && (
                  <span>🗣️ อ่านว่า: <strong className="text-emerald-700">[{currentWord.thaiPronunciation}]</strong></span>
                )}
              </div>
            )}
          </div>

          {/* Typing Input */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={typedWord}
                onChange={(e) => {
                  setTypedWord(e.target.value);
                  if (charDiff) setCharDiff(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (charDiff?.isPerfect) {
                      handleNextWord();
                    } else {
                      handleCheck();
                    }
                  }
                }}
                placeholder="ฟังเสียงแล้วพิมพ์คำศัพท์ภาษาอังกฤษที่นี่... (กด Enter เพื่อตรวจ)"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                className="flex-1 bg-slate-50 border-2 border-slate-200 focus:border-sky-400 focus:bg-white rounded-2xl px-4 py-3 text-base font-bold text-slate-800 tracking-wide outline-none transition placeholder:text-xs placeholder:font-medium placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={handleCheck}
                disabled={!typedWord.trim()}
                className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 text-white font-black text-sm px-6 py-3 rounded-2xl transition shadow-md cursor-pointer whitespace-nowrap"
              >
                ✅ ตรวจคำตอบ
              </button>
            </div>
          </div>

          {/* Letter-by-Letter Diff Feedback */}
          {charDiff && charDiff.isPerfect && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-2xl">✅</span>
                <div>
                  <p className="text-sm font-black text-emerald-800">
                    ถูกต้องเป๊ะ! — <span className="underline">{currentWord.word}</span>
                  </p>
                  <p className="text-xs text-emerald-700 font-medium">
                    {currentWord.thaiPronunciation ? `[${currentWord.thaiPronunciation}] · ` : ""}
                    {currentWord.translation}
                  </p>
                </div>
              </div>
              {savedWordsForArticle.length > 1 && (
                <button
                  type="button"
                  onClick={handleNextWord}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl transition shadow-sm cursor-pointer whitespace-nowrap"
                >
                  คำถัดไป ➔
                </button>
              )}
            </div>
          )}

          {charDiff && !charDiff.isPerfect && (
            <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-black text-rose-900">
                  ❌ ยังสะกดผิดบางตัวอักษร (ถูก {charDiff.correctCount} / {charDiff.totalTarget} ตัวอักษร)
                </span>
                <span className="text-[10px] font-bold text-slate-500">
                  🟢 ถูก • 🔴 ผิด / เกิน • 🟠 ขาดตัวอักษร
                </span>
              </div>

              {/* Letter Tiles */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 bg-white p-3.5 rounded-xl border border-rose-100">
                {charDiff.segments.map((seg, idx) => {
                  if (seg.type === "correct") {
                    return (
                      <span
                        key={idx}
                        className="w-8 h-9 rounded-lg bg-emerald-50 border-2 border-emerald-300 text-emerald-800 font-black text-base flex items-center justify-center"
                      >
                        {seg.char}
                      </span>
                    );
                  }
                  if (seg.type === "wrong") {
                    return (
                      <span
                        key={idx}
                        className="w-8 h-9 rounded-lg bg-rose-100 border-2 border-rose-500 text-rose-700 font-black text-base flex items-center justify-center shadow-2xs"
                        title="ตัวอักษรนี้ผิด"
                      >
                        {seg.userChar}
                      </span>
                    );
                  }
                  if (seg.type === "extra") {
                    return (
                      <span
                        key={idx}
                        className="w-8 h-9 rounded-lg bg-rose-100 border-2 border-rose-400 text-rose-600 line-through font-black text-base flex items-center justify-center"
                        title="พิมพ์เกินมา"
                      >
                        {seg.userChar}
                      </span>
                    );
                  }
                  return (
                    <span
                      key={idx}
                      className="w-8 h-9 rounded-lg bg-amber-50 border-2 border-dashed border-rose-400 text-rose-500 font-black text-base flex items-center justify-center"
                      title="ขาดตัวอักษรตรงตำแหน่งนี้"
                    >
                      _
                    </span>
                  );
                })}
              </div>

              <p className="text-[11px] text-rose-700 text-center font-medium">
                ลองแก้ตัวอักษรสีแดงในช่องด้านบนแล้วกด <strong>ตรวจคำตอบ</strong> ใหม่อีกครั้ง หรือกดดูเฉลยได้ครับ
              </p>
            </div>
          )}

          {/* Bottom Controls: Reveal & Skip */}
          <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowReveal((p) => !p)}
              className="px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-extrabold transition cursor-pointer"
            >
              {showReveal ? "🙈 ซ่อนเฉลย" : "💡 ดูเฉลยคำนี้"}
            </button>

            {savedWordsForArticle.length > 1 && (
              <button
                type="button"
                onClick={handleNextWord}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold transition cursor-pointer"
              >
                ข้ามไปคำถัดไป ➔
              </button>
            )}
          </div>

          {showReveal && (
            <div className="bg-[#FAF7F5] border border-[#E5DDD8] rounded-2xl p-3.5 text-center flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">เฉลยคำศัพท์</span>
              <span className="text-xl font-black text-slate-800 tracking-wider">{currentWord.word}</span>
              <span className="text-xs font-bold text-[#A28C89]">
                {currentWord.thaiPronunciation ? `[${currentWord.thaiPronunciation}] · ` : ""}
                {currentWord.translation}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
