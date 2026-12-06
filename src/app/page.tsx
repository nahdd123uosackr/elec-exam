'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { getStorageStats, subscribeStorage } from '../lib/storage'

interface Stats {
  total?: number
  cycles?: number
  subjects?: number
  subjectsList?: string[]
  cyclesList?: string[]
  error?: string
}

export default function Home() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [storageStats, setStorageStats] = useState({
    totalSolved: 0,
    totalCorrect: 0,
    totalWrong: 0,
    activeWrong: 0,
  })

  useEffect(() => {
    fetch('/api/stats')
      .then(r => r.json())
      .then(setStats)
      .catch(() => {})
  }, [])

  useEffect(() => {
    setStorageStats(getStorageStats())
    return subscribeStorage(() => {
      setStorageStats(getStorageStats())
    })
  }, [])

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50">
      <header className="pt-12 pb-8 px-4 text-center">
        <div className="text-5xl mb-4">⚡</div>
        <h1 className="text-4xl font-bold text-gray-900 mb-3">전기기사 기출문제</h1>
        <p className="text-lg text-gray-600 max-w-xl mx-auto">
          20년 기출문제를 AI와 함께 학습하세요
        </p>
        <section className="mt-8 bg-white/80 border border-gray-200 rounded-2xl p-6 text-left max-w-2xl mx-auto shadow-sm">
          <h2 className="text-xl font-bold text-gray-900 mb-3">시험 전날 딱 30분, 이렇게 써먹기</h2>
          <p className="text-sm text-gray-600 leading-relaxed mb-3">
            전기기사 필기 준비는 막막한데 시간은 없을 때가 많습니다. 이 사이트는 20년치 기출을 과목별·회차별로 정리해 두고, 틀린 문제만 다시 모아서 보여 줍니다. AI 튜터에게 “왜 ②번인지” 물어보면 공식과 숫자까지 짚어서 설명해 줍니다.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl bg-blue-50 border border-blue-100 p-4">
              <div className="text-2xl mb-1">📝</div>
              <strong className="text-gray-900">오답만 모으기</strong>
              <p className="text-xs text-gray-600 mt-1">틀린 문제는 자동 저장되어 취약 파트만 반복할 수 있습니다.</p>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4">
              <div className="text-2xl mb-1">🤖</div>
              <strong className="text-gray-900">AI 해설 질문</strong>
              <p className="text-xs text-gray-600 mt-1">막히는 문제는 바로 질문하고 계산 근거를 확인하세요.</p>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-100 p-4">
              <div className="text-2xl mb-1">🔁</div>
              <strong className="text-gray-900">반복 출제 표시</strong>
              <p className="text-xs text-gray-600 mt-1">자주 나온 문제와 한 번 더 나온 문제를 따로 모아 봅니다.</p>
            </div>
          </div>
        </section>
        {stats && (
          <div className="flex justify-center gap-6 mt-6 text-sm text-gray-500">
            <span>📝 <strong className="text-gray-900">{(stats.total ?? 0).toLocaleString()}</strong>문제</span>
            <span>📅 <strong className="text-gray-900">{stats.cycles ?? 0}</strong>회차</span>
            <span>📚 <strong className="text-gray-900">{stats.subjects ?? 0}</strong>과목</span>
          </div>
        )}
        {process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID && process.env.NEXT_PUBLIC_ADSENSE_SLOT_ID ? (
          <ins
            className="adsbygoogle ad-slot"
            style={{ display: 'block' }}
            data-ad-client={process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID}
            data-ad-slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_ID}
            data-ad-format="auto"
            data-full-width-responsive="true"
          />
        ) : null}
        {storageStats.totalSolved > 0 && (
          <div className="flex justify-center items-center gap-4 mt-3 text-xs text-gray-600">
            <span className="bg-white/80 border border-gray-200 px-3.5 py-1.5 rounded-full shadow-xs">
              내 풀이: <strong className="text-gray-900">{storageStats.totalSolved}</strong>문제 중{' '}
              <strong className="text-emerald-600 font-semibold">{storageStats.totalCorrect}정답</strong> ·{' '}
              <strong className="text-rose-600 font-semibold">{storageStats.activeWrong}오답</strong>
            </span>
          </div>
        )}
        {stats && stats.error && (
          <div className="mt-3 text-xs text-red-400">통계 로드 실패: {stats.error}</div>
        )}
      </header>

      <section className="max-w-4xl mx-auto px-4 pb-16">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Link href="/wrong" className="menu-card group md:col-span-2 border-rose-200 hover:border-rose-400 bg-gradient-to-r from-rose-50/50 via-white to-orange-50/30">
            <div className="text-4xl">📝</div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-gray-900 group-hover:text-rose-600 transition">오답 문제 풀이</h2>
                {storageStats.activeWrong > 0 ? (
                  <span className="bg-rose-600 text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-xs">
                    {storageStats.activeWrong}개 오답 복습
                  </span>
                ) : storageStats.totalSolved > 0 ? (
                  <span className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-2 py-0.5 rounded-full">
                    ✅ 오답 없음
                  </span>
                ) : (
                  <span className="bg-gray-100 text-gray-600 text-xs px-2 py-0.5 rounded-full">
                    오답 자동 수집
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-500 mt-1">이전에 틀렸던 문제만 모아서 집중 복습하고 취약점을 보완하세요</p>
            </div>
          </Link>

          <Link href="/cycle" className="menu-card group">
            <div className="text-4xl">📋</div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 group-hover:text-blue-600 transition">회차별 문제 풀이</h2>
              <p className="text-sm text-gray-500 mt-1">원하는 회차를 선택해서 문제를 풀어보세요</p>
            </div>
          </Link>

          <Link href="/subject" className="menu-card group">
            <div className="text-4xl">📚</div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 group-hover:text-blue-600 transition">과목별 문제 풀이</h2>
              <p className="text-sm text-gray-500 mt-1">전기기기, 전력공학, 전기자기학 등 과목별 학습</p>
            </div>
          </Link>

          <Link href="/dup-high" className="menu-card group">
            <div className="text-4xl">🔁</div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 group-hover:text-blue-600 transition">3회 이상 출제 문제</h2>
              <p className="text-sm text-gray-500 mt-1">자주 출제되는 핵심 문제 집중 공략</p>
            </div>
          </Link>

          <Link href="/dup-two" className="menu-card group">
            <div className="text-4xl">🕑</div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 group-hover:text-blue-600 transition">2회 출제 문제</h2>
              <p className="text-sm text-gray-500 mt-1">딱 한 번 더 출제된 문제로 실력 확인</p>
            </div>
          </Link>
        </div>

        <div className="mt-12 text-center text-sm text-gray-400">
          <p>각 문제 페이지에서 🤖 AI 튜터에게 질문할 수 있습니다</p>
          <p className="mt-1">기출 DB 검색 + 웹 검색 모두 지원합니다</p>
        </div>
      </section>
    </main>
  )
}