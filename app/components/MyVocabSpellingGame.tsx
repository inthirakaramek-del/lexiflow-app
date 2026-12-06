"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ReviewWord } from "../types";
import { CharDiffResult, diffCharacters } from "../utils/quizDiff";
import { CardNoteViewer, hasCardNoteContent } from "./CardNoteEditor";

export type VocabSpellingFilter = "all" | "custom" | "base";

interface MyVocabSpellingGameProps {
  reviewWords: ReviewWord[];
  initialFilter?: VocabSpellingFilter;
  speakWord: (rawText: string, customVoice?: string, customRate?: string) => void;
  ttsSpeakingText: string | null;
  onScoreResult?: (isCorrect: boolean) => void;
  onGoToCustomWords?: () => void;
}

export default function MyVocabSpellingGame({
  reviewWords,
  initialFilter = "all",
  speakWord,
  ttsSpeakingText,
  onScoreResult,
  onGoToCustomWords,
}: MyVocabSpellingGameProps) {
  const [filterType, setFilterType] = useState<VocabSpellingFilter>(initialFilter);
  const [roundLimit, setRoundLimit] = useState<10 | 20 | "all">(10);
  const [autoPlayAudio, setAutoPlayAudio] = useState(true);
  const [isRetryWrongMode, setIsRetryWrongMode] = useState(false);

  const [sessionWords, setSessionWords] = useState<ReviewWord[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [typedWord, setTypedWord] = useState("");
  const [charDiff, setCharDiff] = useState<CharDiffResult | null>(null);
  const [showReveal, setShowReveal] = useState(false);
  const [showMeaningHint, setShowMeaningHint] = useState(false);
  const [showPronHint, setShowPronHint] = useState(false);
  const [showNoteHint, setShowNoteHint] = useState(false);

  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [roundFinished, setRoundFinished] = useState(false);

  const counts = useMemo(() => {
    const custom = reviewWords.filter((rw) => rw.isCustom).length;
    const base = reviewWords.filter((rw) => !rw.isCustom).length;
    return { all: reviewWords.length, custom, base };
  }, [reviewWords]);

  const getFilteredPool = useCallback(
    (filter: VocabSpellingFilter) => {
      if (filter === "custom") return reviewWords.filter((rw) => rw.isCustom);
      if (filter === "base") return reviewWords.filter((rw) => !rw.isCustom);
      return reviewWords;
    },
    [reviewWords]
  );

  const startSession = useCallback(
    (
      overrideFilter?: VocabSpellingFilter,
      overrideLimit?: 10 | 20 | "all",
      shuffle = true,
      customWordSubset?: ReviewWord[]
    ) => {
      const activeFilter = overrideFilter ?? filterType;
      const activeLimit = overrideLimit ?? roundLimit;
      const source = customWordSubset ? [...customWordSubset] : [...getFilteredPool(activeFilter)];
      const ordered = shuffle ? source.sort(() => 0.5 - Math.random()) : source;
      const sliced =
        customWordSubset || activeLimit === "all" ? ordered : ordered.slice(0, activeLimit);

      setIsRetryWrongMode(Boolean(customWordSubset));
      setSessionWords(sliced);
      setCurrentIdx(0);
      setTypedWord("");
      setCharDiff(null);
      setShowReveal(false);
      setShowMeaningHint(false);
      setShowPronHint(false);
      setShowNoteHint(false);
      setCompletedIds([]);
      setWrongIds([]);
      setRoundFinished(false);
    },
    [filterType, roundLimit, getFilteredPool]
  );

  // Sync initialFilter when launched from Review Deck / Custom Words shortcut
  useEffect(() => {
    setFilterType(initialFilter);
    startSession(initialFilter, roundLimit, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFilter]);

  const currentWord = sessionWords[currentIdx] || null;

  // Auto-play audio when moving to a new word (if enabled)
  useEffect(() => {
    if (autoPlayAudio && currentWord && !roundFinished) {
      const timer = setTimeout(() => {
        speakWord(currentWord.word, undefined, "-2%");
      }, 220);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWord?.id, currentIdx, roundFinished]);

  const goToIndex = (idx: number) => {
    setCurrentIdx(idx);
    setTypedWord("");
    setCharDiff(null);
    setShowReveal(false);
    setShowMeaningHint(false);
    setShowPronHint(false);
    setShowNoteHint(false);
  };

  const handleCheck = () => {
    if (!currentWord || !typedWord.trim()) return;
    const result = diffCharacters(typedWord, currentWord.word);
    setCharDiff(result);

    if (result.isPerfect) {
      if (!completedIds.includes(currentWord.id)) {
        setCompletedIds((prev) => [...prev, currentWord.id]);
        onScoreResult?.(true);
      }
    } else {
      if (!wrongIds.includes(currentWord.id)) {
        setWrongIds((prev) => [...prev, currentWord.id]);
      }
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 < sessionWords.length) {
      goToIndex(currentIdx + 1);
    } else {
      setRoundFinished(true);
    }
  };

  const handleRetryWrongWords = () => {
    const wrongList = sessionWords.filter((w) => wrongIds.includes(w.id));
    if (wrongList.length === 0) return;
    startSession(filterType, "all", true, wrongList);
  };

  const wrongWordsObjects = useMemo(
    () => sessionWords.filter((w) => wrongIds.includes(w.id)),
    [sessionWords, wrongIds]
  );

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Filter & Round Settings Header */}
      <div className="bg-white/95 border border-[#E5E0DC] rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">เลือกคลังคำศัพท์ที่คุณบันทึกคำแปลไว้:</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFilterType("all");
                  startSession("all", roundLimit, true);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                  filterType === "all"
                    ? "bg-[#F5F1EE] border-[#A28C89] text-[#8E7774]"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                📚 ทั้งหมด ({counts.all})
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterType("custom");
                  startSession("custom", roundLimit, true);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                  filterType === "custom"
                    ? "bg-amber-50 border-amber-400 text-amber-800"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                ➕ Custom Words ({counts.custom})
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterType("base");
                  startSession("base", roundLimit, true);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                  filterType === "base"
                    ? "bg-sky-50 border-sky-400 text-sky-800"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                📌 Review Deck ({counts.base})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 mr-0.5">จำนวนข้อ:</span>
            {([10, 20, "all"] as const).map((limit) => (
              <button
                key={String(limit)}
                type="button"
                onClick={() => {
                  setRoundLimit(limit);
                  startSession(filterType, limit, true);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                  roundLimit === limit && !isRetryWrongMode
                    ? "bg-[#A28C89] border-[#A28C89] text-white"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                {limit === "all" ? "ทั้งหมด" : `${limit} คำ`}
              </button>
            ))}
          </div>
        </div>

        {/* Auto-play & Shuffle Row */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <label className="flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoPlayAudio}
              onChange={(e) => setAutoPlayAudio(e.target.checked)}
              className="w-4 h-4 rounded accent-[#A28C89] cursor-pointer"
            />
            <span>🔊 อ่านออกเสียงอัตโนมัติเมื่อขึ้นคำใหม่</span>
          </label>

          {sessionWords.length > 0 && (
            <div className="flex items-center gap-2">
              {isRetryWrongMode && (
                <span className="text-[10px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-full">
                  🔁 โหมดทวนคำที่ผิด
                </span>
              )}
              <button
                type="button"
                onClick={() => startSession(filterType, roundLimit, true)}
                className="text-[11px] font-bold text-slate-500 hover:text-[#A28C89] bg-slate-50 hover:bg-[#F5F1EE] border border-slate-200 px-3 py-1 rounded-xl transition cursor-pointer"
              >
                🔀 สุ่มรอบใหม่
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty State */}
      {sessionWords.length === 0 ? (
        <div className="bg-white/95 border border-[#E5E0DC] rounded-3xl p-8 text-center flex flex-col items-center gap-3 shadow-sm">
          <span className="text-4xl">🎧</span>
          <h3 className="text-base font-extrabold text-slate-800">
            ยังไม่มีคำศัพท์ในกลุ่มที่เลือก
          </h3>
          <p className="text-xs text-slate-500 max-w-md leading-relaxed">
            ลองสลับไปเลือกกลุ่ม &quot;ทั้งหมด&quot; หรือไปกดบันทึกคำศัพท์และคำแปลในหน้า Custom Words / Grammar Cards ก่อนเริ่มเล่นนะครับ
          </p>
          <div className="flex items-center gap-2 mt-1">
            {filterType !== "all" && counts.all > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFilterType("all");
                  startSession("all", roundLimit, true);
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                เล่นจากคำทั้งหมด ({counts.all})
              </button>
            )}
            {onGoToCustomWords && (
              <button
                type="button"
                onClick={onGoToCustomWords}
                className="px-4 py-2 rounded-xl bg-[#A28C89] hover:bg-[#8E7774] text-white text-xs font-bold transition cursor-pointer shadow-sm"
              >
                ไปหน้า Custom Words ➔
              </button>
            )}
          </div>
        </div>
      ) : roundFinished ? (
        /* End of Round Summary */
        <div className="bg-white border border-[#E5E0DC] rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col items-center gap-5 text-center">
          <span className="text-5xl">{wrongWordsObjects.length === 0 ? "🏆" : "🎯"}</span>
          <div>
            <h3 className="text-xl font-black text-slate-800">
              {wrongWordsObjects.length === 0
                ? "สุดยอดมาก! สะกดถูกเป๊ะทุกคำ!"
                : "จบรอบการฝึกฟังและเขียนคำศัพท์แล้ว!"}
            </h3>
            <p className="text-sm font-bold text-slate-500 mt-1">
              ผ่านทั้งหมด <strong className="text-emerald-600">{completedIds.length}</strong> / {sessionWords.length} คำ
              {wrongWordsObjects.length > 0 && (
                <> • มีคำที่เคยสะกดผิด <strong className="text-rose-600">{wrongWordsObjects.length}</strong> คำ</>
              )}
            </p>
          </div>

          {wrongWordsObjects.length > 0 && (
            <div className="w-full max-w-lg bg-rose-50/60 border border-rose-200 rounded-2xl p-4 text-left space-y-2">
              <span className="text-xs font-extrabold text-rose-800 block">
                📌 คำที่พิมพ์ผิดในรอบนี้ ({wrongWordsObjects.length} คำ):
              </span>
              <div className="flex flex-wrap gap-2">
                {wrongWordsObjects.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => speakWord(w.word, undefined, "-2%")}
                    className="bg-white border border-rose-200 hover:border-rose-400 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-800 flex items-center gap-1.5 cursor-pointer transition"
                    title="กดเพื่อฟังเสียงคำนี้"
                  >
                    <span>🔊</span>
                    <span>{w.word}</span>
                    <span className="text-[11px] text-[#A28C89] font-semibold">({w.translation})</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {wrongWordsObjects.length > 0 && (
              <button
                type="button"
                onClick={handleRetryWrongWords}
                className="px-5 py-3 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-extrabold transition shadow-md cursor-pointer"
              >
                🔁 เล่นซ้ำเฉพาะคำที่ผิด ({wrongWordsObjects.length} คำ)
              </button>
            )}
            <button
              type="button"
              onClick={() => startSession(filterType, roundLimit, true)}
              className="px-5 py-3 rounded-2xl bg-[#A28C89] hover:bg-[#8E7774] text-white text-xs font-extrabold transition shadow-md cursor-pointer"
            >
              🔄 เริ่มรอบใหม่ทั้งหมด
            </button>
          </div>
        </div>
      ) : (
        /* Main Active Word Card */
        currentWord && (
          <div className="bg-white border border-[#E5E0DC] rounded-3xl p-5 sm:p-7 shadow-sm flex flex-col gap-5">
            {/* Progress bar */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>
                  คำที่ <strong className="text-slate-800">{currentIdx + 1}</strong> / {sessionWords.length}
                  {" • "}
                  <span className="text-[#A28C89]">{currentWord.pos || "word"}</span>
                </span>
                <span>
                  ผ่านแล้ว <strong className="text-emerald-600">{completedIds.length}</strong> คำ
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${Math.round(((currentIdx + 1) / sessionWords.length) * 100)}%` }}
                />
              </div>
            </div>

            {/* Audio Buttons */}
            <div className="flex flex-col items-center gap-3 text-center">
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

              {/* Optional Hint Buttons (Default Closed) */}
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

                {hasCardNoteContent(currentWord.notes) && (
                  <button
                    type="button"
                    onClick={() => setShowNoteHint((p) => !p)}
                    className={`px-3 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                      showNoteHint
                        ? "bg-amber-100 border-amber-300 text-amber-900"
                        : "bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800"
                    }`}
                  >
                    {showNoteHint ? "🙈 ซ่อนโน๊ต" : "📝 ดูโน๊ต / ตาราง"}
                  </button>
                )}
              </div>

              {(showMeaningHint || showPronHint) && (
                <div className="bg-[#FAF7F5] border border-[#E5DDD8] rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-700 flex flex-wrap items-center justify-center gap-3">
                  {showMeaningHint && (
                    <span>
                      📖 แปลว่า: <strong className="text-[#8E7774]">{currentWord.translation}</strong>
                    </span>
                  )}
                  {showPronHint && currentWord.thaiPronunciation && (
                    <span>
                      🗣️ อ่านว่า: <strong className="text-emerald-700">[{currentWord.thaiPronunciation}]</strong>
                    </span>
                  )}
                </div>
              )}

              {showNoteHint && hasCardNoteContent(currentWord.notes) && (
                <div className="w-full max-w-lg">
                  <CardNoteViewer rawValue={currentWord.notes} />
                </div>
              )}
            </div>

            {/* Typing Input */}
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
                      handleNext();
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

            {/* Correct Feedback */}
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
                <button
                  type="button"
                  onClick={handleNext}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl transition shadow-sm cursor-pointer whitespace-nowrap"
                >
                  {currentIdx + 1 < sessionWords.length ? "คำถัดไป ➔" : "ดูสรุปคะแนน 🏆"}
                </button>
              </div>
            )}

            {/* Wrong Feedback with Letter-by-Letter Red Highlight */}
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
              </div>
            )}

            {/* Reveal & Skip */}
            <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowReveal((p) => !p);
                  if (!showReveal && !wrongIds.includes(currentWord.id)) {
                    setWrongIds((prev) => [...prev, currentWord.id]);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-extrabold transition cursor-pointer"
              >
                {showReveal ? "🙈 ซ่อนเฉลย" : "💡 ดูเฉลยคำนี้"}
              </button>

              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold transition cursor-pointer"
              >
                {currentIdx + 1 < sessionWords.length ? "ข้ามไปคำถัดไป ➔" : "จบและดูสรุป 🏆"}
              </button>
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
        )
      )}
    </div>
  );
}
