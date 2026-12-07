"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ReviewWord } from "../types";

type MatchingFilter = "all" | "custom" | "base";

interface VocabMatchingGameProps {
  reviewWords: ReviewWord[];
  speakWord: (rawText: string, customVoice?: string, customRate?: string) => void;
  onScoreResult?: (isCorrect: boolean) => void;
  onGoToCustomWords: () => void;
}

export default function VocabMatchingGame({
  reviewWords,
  speakWord,
  onScoreResult,
  onGoToCustomWords,
}: VocabMatchingGameProps) {
  const [filterType, setFilterType] = useState<MatchingFilter>("all");
  const [pairCount, setPairCount] = useState<5 | 8 | 10>(5);

  const [leftWords, setLeftWords] = useState<ReviewWord[]>([]);
  const [rightWords, setRightWords] = useState<ReviewWord[]>([]);
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [selectedRightId, setSelectedRightId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<{ leftId: string; rightId: string } | null>(null);

  const [mistakes, setMistakes] = useState(0);
  const [startTimeMs, setStartTimeMs] = useState<number>(Date.now());
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const counts = useMemo(() => {
    const custom = reviewWords.filter((rw) => rw.isCustom).length;
    const base = reviewWords.filter((rw) => !rw.isCustom).length;
    return { all: reviewWords.length, custom, base };
  }, [reviewWords]);

  const getFilteredPool = useCallback(
    (filter: MatchingFilter) => {
      if (filter === "custom") return reviewWords.filter((rw) => rw.isCustom);
      if (filter === "base") return reviewWords.filter((rw) => !rw.isCustom);
      return reviewWords;
    },
    [reviewWords]
  );

  const startRound = useCallback(
    (overrideFilter?: MatchingFilter, overridePairs?: 5 | 8 | 10) => {
      const f = overrideFilter ?? filterType;
      const p = overridePairs ?? pairCount;
      const pool = [...getFilteredPool(f)].sort(() => 0.5 - Math.random()).slice(0, p);

      setLeftWords([...pool].sort(() => 0.5 - Math.random()));
      setRightWords([...pool].sort(() => 0.5 - Math.random()));
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setMatchedIds([]);
      setWrongPair(null);
      setMistakes(0);
      setStartTimeMs(Date.now());
      setElapsedSec(0);
    },
    [filterType, pairCount, getFilteredPool]
  );

  useEffect(() => {
    startRound("all", 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isRoundComplete = leftWords.length > 0 && matchedIds.length === leftWords.length;

  // Evaluate pair whenever both left and right are selected
  useEffect(() => {
    if (!selectedLeftId || !selectedRightId) return;

    if (selectedLeftId === selectedRightId) {
      const matchedId = selectedLeftId;
      const nextMatched = [...matchedIds, matchedId];
      setMatchedIds(nextMatched);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setWrongPair(null);
      onScoreResult?.(true);

      if (nextMatched.length === leftWords.length) {
        setElapsedSec(Math.max(1, Math.round((Date.now() - startTimeMs) / 1000)));
      }
    } else {
      setWrongPair({ leftId: selectedLeftId, rightId: selectedRightId });
      setMistakes((m) => m + 1);
      const timer = setTimeout(() => {
        setSelectedLeftId(null);
        setSelectedRightId(null);
        setWrongPair(null);
      }, 550);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLeftId, selectedRightId]);

  const totalAttempts = matchedIds.length + mistakes;
  const accuracyPct =
    totalAttempts > 0 ? Math.round((matchedIds.length / totalAttempts) * 100) : 100;

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Header Filter & Pair Count */}
      <div className="bg-white/95 border border-[#E5E0DC] rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">เลือกคลังคำศัพท์ที่บันทึกไว้:</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFilterType("all");
                  startRound("all", pairCount);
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
                  startRound("custom", pairCount);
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
                  startRound("base", pairCount);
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

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-slate-500">จำนวนคู่:</span>
            {([5, 8, 10] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => {
                  setPairCount(cnt);
                  startRound(filterType, cnt);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                  pairCount === cnt
                    ? "bg-[#A28C89] border-[#A28C89] text-white"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                {cnt} คู่
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-2 text-xs font-bold text-slate-500">
          <span>
            จับคู่ได้แล้ว <strong className="text-emerald-600">{matchedIds.length}</strong> / {leftWords.length} คู่
            {" • "}
            ผิด <strong className="text-rose-500">{mistakes}</strong> ครั้ง
          </span>
          {leftWords.length > 0 && (
            <button
              type="button"
              onClick={() => startRound(filterType, pairCount)}
              className="text-[11px] font-bold text-slate-500 hover:text-[#A28C89] bg-slate-50 hover:bg-[#F5F1EE] border border-slate-200 px-3 py-1 rounded-xl transition cursor-pointer"
            >
              🔀 สุ่มชุดคำใหม่
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {leftWords.length < 2 ? (
        <div className="bg-white/95 border border-[#E5E0DC] rounded-3xl p-8 text-center flex flex-col items-center gap-3 shadow-sm">
          <span className="text-4xl">🔗</span>
          <h3 className="text-base font-extrabold text-slate-800">
            ต้องมีคำศัพท์ที่บันทึกไว้อย่างน้อย 2 คำขึ้นไป
          </h3>
          <p className="text-xs text-slate-500 max-w-md leading-relaxed">
            เกมจับคู่ใช้เฉพาะคำศัพท์ที่คุณเคยบันทึกคำแปลไว้แล้วเท่านั้น ลองสลับไปเลือกกลุ่ม &quot;ทั้งหมด&quot; หรือไปเพิ่มคำศัพท์ในหน้า Custom Words ก่อนนะครับ
          </p>
          <button
            type="button"
            onClick={onGoToCustomWords}
            className="mt-1 px-5 py-2.5 rounded-xl bg-[#A28C89] hover:bg-[#8E7774] text-white text-xs font-extrabold transition shadow-sm cursor-pointer"
          >
            ไปหน้า Custom Words ➔
          </button>
        </div>
      ) : isRoundComplete ? (
        /* Round Complete Celebration */
        <div className="bg-white border border-emerald-200 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col items-center gap-4 text-center">
          <span className="text-5xl">🎉</span>
          <div>
            <h3 className="text-xl font-black text-emerald-800">
              จับคู่ครบทั้งหมด {leftWords.length} คู่แล้ว!
            </h3>
            <p className="text-sm font-bold text-slate-600 mt-1">
              ใช้เวลา <strong className="text-sky-700">{elapsedSec} วินาที</strong>
              {" • "}ความแม่นยำ <strong className="text-emerald-600">{accuracyPct}%</strong>
              {" • "}ผิด <strong className="text-rose-500">{mistakes} ครั้ง</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => startRound(filterType, pairCount)}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white text-xs font-extrabold transition shadow-md cursor-pointer"
          >
            🔁 เล่นรอบถัดไป (สุ่มคำใหม่)
          </button>
        </div>
      ) : (
        /* 2-Column Matching Board */
        <div className="bg-white border border-[#E5E0DC] rounded-3xl p-4 sm:p-6 shadow-sm">
          <p className="text-[11px] font-bold text-slate-400 text-center mb-3">
            💡 แตะคำภาษาอังกฤษฝั่งซ้าย แล้วแตะคำแปลภาษาไทยที่ตรงกันฝั่งขวา
          </p>
          <div className="grid grid-cols-2 gap-3 sm:gap-5">
            {/* Left Column: English Words */}
            <div className="flex flex-col gap-2.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 text-center">
                English Word
              </span>
              {leftWords.map((rw) => {
                const isMatched = matchedIds.includes(rw.id);
                const isSelected = selectedLeftId === rw.id;
                const isWrong = wrongPair?.leftId === rw.id;

                let cls =
                  "bg-white hover:bg-sky-50 border-slate-200 hover:border-sky-300 text-slate-800";
                if (isMatched) {
                  cls = "bg-emerald-50 border-emerald-300 text-emerald-700 opacity-60 cursor-default";
                } else if (isWrong) {
                  cls = "bg-rose-50 border-rose-500 text-rose-700 ring-2 ring-rose-200 animate-shake";
                } else if (isSelected) {
                  cls = "bg-sky-50 border-sky-500 text-sky-900 ring-2 ring-sky-200";
                }

                return (
                  <div
                    key={rw.id}
                    onClick={() => {
                      if (isMatched || wrongPair) return;
                      setSelectedLeftId(isSelected ? null : rw.id);
                    }}
                    className={`min-h-[54px] px-3 py-2.5 rounded-2xl border-2 transition flex items-center justify-between gap-2 select-none cursor-pointer ${cls}`}
                  >
                    <div className="flex flex-col text-left min-w-0">
                      <span className="text-xs sm:text-sm font-extrabold break-words">
                        {isMatched ? "✓ " : ""}{rw.word}
                      </span>
                      {rw.pos && (
                        <span className="text-[10px] font-bold text-slate-400">{rw.pos}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakWord(rw.word, undefined, "-2%");
                      }}
                      className="p-1.5 rounded-lg bg-slate-50 hover:bg-sky-100 text-slate-500 hover:text-sky-700 transition shrink-0 cursor-pointer"
                      title="ฟังเสียงคำศัพท์"
                    >
                      🔊
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Right Column: Thai Translations */}
            <div className="flex flex-col gap-2.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 text-center">
                คำแปลภาษาไทย
              </span>
              {rightWords.map((rw) => {
                const isMatched = matchedIds.includes(rw.id);
                const isSelected = selectedRightId === rw.id;
                const isWrong = wrongPair?.rightId === rw.id;

                let cls =
                  "bg-white hover:bg-amber-50 border-slate-200 hover:border-amber-300 text-slate-700";
                if (isMatched) {
                  cls = "bg-emerald-50 border-emerald-300 text-emerald-700 opacity-60 cursor-default";
                } else if (isWrong) {
                  cls = "bg-rose-50 border-rose-500 text-rose-700 ring-2 ring-rose-200 animate-shake";
                } else if (isSelected) {
                  cls = "bg-amber-50 border-amber-500 text-amber-900 ring-2 ring-amber-200";
                }

                return (
                  <button
                    key={rw.id}
                    type="button"
                    disabled={isMatched}
                    onClick={() => {
                      if (isMatched || wrongPair) return;
                      setSelectedRightId(isSelected ? null : rw.id);
                    }}
                    className={`min-h-[54px] px-3 py-2.5 rounded-2xl border-2 transition flex items-center justify-center text-center text-xs sm:text-sm font-bold break-words cursor-pointer ${cls}`}
                  >
                    {isMatched ? "✓ " : ""}{rw.translation}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
