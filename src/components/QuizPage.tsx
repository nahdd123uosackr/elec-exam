'use client'

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import Link from 'next/link'
import type { Problem } from '../types/Problem'
import ProblemCard from './ProblemCard'
import ChatBot from './ChatBot'
import {
  getWrongProblemIds,
  getStorageStats,
  clearAllRecords,
  subscribeStorage,
} from '../lib/storage'

interface FilterConfig {
  type: 'cycle' | 'subject' | 'dup-high' | 'dup-two' | 'wrong'
  title: string
  subtitle: string
  icon: string
}

export default function QuizPage({ config }: { config: FilterConfig }) {
  const [problems, setProblems] = useState<Problem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [total, setTotal] = useState(0)
  const [selectedCycle, setSelectedCycle] = useState(config.type === 'cycle' ? '' : 'all')
  const [selectedSubject, setSelectedSubject] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [chatProblem, setChatProblem] = useState<Problem | null>(null)
  const [chatAutoAsk, setChatAutoAsk] = useState(0)  // autoExplain 트리거 (카운터)
  const [cycles, setCycles] = useState<string[]>([])
  const [subjects, setSubjects] = useState<string[]>([])

  // 풀이 기록 및 오답 통계 (localStorage)
  const [storageStats, setStorageStats] = useState({
    totalSolved: 0,
    totalCorrect: 0,
    totalWrong: 0,
    activeWrong: 0,
  })
  const [wrongOnlyUnsolved, setWrongOnlyUnsolved] = useState(true)

  useEffect(() => {
    setStorageStats(getStorageStats())
    return subscribeStorage(() => {
      setStorageStats(getStorageStats())
    })
  }, [])

  // 데스크톱: AI 튜터 패널 가로 크기 조절
  const CHAT_WIDTH_KEY = 'chatPanelWidth'
  const CHAT_WIDTH_MIN = 320
  const CHAT_WIDTH_MAX_RATIO = 0.7  // 화면 너비의 최대 70%까지
  const CHAT_WIDTH_DEFAULT = 420
  const getChatWidthMax = () => typeof window !== 'undefined' ? Math.max(CHAT_WIDTH_MIN, window.innerWidth * CHAT_WIDTH_MAX_RATIO) : 800
  const [chatWidth, setChatWidth] = useState(CHAT_WIDTH_DEFAULT)
  const [isResizing, setIsResizing] = useState(false)
  const resizeStartX = useRef(0)
  const resizeStartWidth = useRef(CHAT_WIDTH_DEFAULT)

  // 저장된 너비 복원
  useEffect(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem(CHAT_WIDTH_KEY) : null
    if (saved) {
      const w = parseInt(saved, 10)
      if (!Number.isNaN(w)) setChatWidth(Math.min(getChatWidthMax(), Math.max(CHAT_WIDTH_MIN, w)))
    }
  }, [])

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    resizeStartX.current = e.clientX
    resizeStartWidth.current = chatWidth
    setIsResizing(true)
  }, [chatWidth])

  useEffect(() => {
    if (!isResizing) return

    const handleMouseMove = (e: MouseEvent) => {
      // 패널이 화면 우측에 있으므로 왼쪽으로 드래그하면 넓어짐
      const delta = resizeStartX.current - e.clientX
      const newWidth = Math.min(getChatWidthMax(), Math.max(CHAT_WIDTH_MIN, resizeStartWidth.current + delta))
      setChatWidth(newWidth)
    }

    const handleMouseUp = () => {
      setIsResizing(false)
      setChatWidth(w => {
        localStorage.setItem(CHAT_WIDTH_KEY, String(w))
        return w
      })
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [isResizing])

  const PAGE_SIZE = 20

  // 통계 로드 (회차/과목 목록)
  useEffect(() => {
    fetch('/api/stats')
      .then(r => r.json())
      .then(data => {
        if (data.subjectsList) setSubjects(data.subjectsList)
        if (data.cyclesList && data.cyclesList.length > 0) {
          setCycles(data.cyclesList)
          if (config.type === 'cycle') {
            setSelectedCycle(prev => (prev && prev !== 'all' ? prev : data.cyclesList[0]))
          }
        }
      })
      .catch((err) => {
        console.error('통계 로드 실패:', err)
      })
  }, [config.type])

  // 문제 로드 (필터 변경 시마다)
  useEffect(() => {
    const fetchProblems = async () => {
      // 회차별 풀이 모드에서는 최신 회차가 지정되기 전까지 전체 문제 조회를 방지
      if (config.type === 'cycle' && (!selectedCycle || selectedCycle === 'all')) {
        return
      }

      setLoading(true)
      try {
        let res: Response
        if (config.type === 'wrong') {
          const wrongIds = getWrongProblemIds({ onlyUnsolved: wrongOnlyUnsolved })
          if (wrongIds.length === 0) {
            setProblems([])
            setTotal(0)
            setLoading(false)
            return
          }
          res = await fetch('/api/problems', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ids: wrongIds,
              limit: PAGE_SIZE,
              offset: (currentPage - 1) * PAGE_SIZE,
              cycle: selectedCycle !== 'all' ? selectedCycle : undefined,
              subject: selectedSubject !== 'all' ? selectedSubject : undefined,
              search: searchQuery.trim() || undefined,
            }),
          })
        } else {
          const params = new URLSearchParams()
          params.set('limit', String(PAGE_SIZE))
          params.set('offset', String((currentPage - 1) * PAGE_SIZE))
          if (selectedCycle !== 'all') params.set('cycle', selectedCycle)
          if (selectedSubject !== 'all') params.set('subject', selectedSubject)
          if (searchQuery.trim()) params.set('q', searchQuery.trim())

          // 중복 출제 필터
          if (config.type === 'dup-high') params.set('dupCount', '3')
          else if (config.type === 'dup-two') params.set('dupCount', '2')

          res = await fetch(`/api/problems?${params.toString()}`)
        }
        const data = await res.json()

        if (!res.ok) throw new Error(data.error || '문제 로드 실패')

        // DB row → Problem 타입 변환
        const rows = (data.rows || []).map((r: any) => ({
          id: r.id,
          문제: r['문제'] || '',
          정답: r['정답'] || '',
          해설: r['해설'] || '',
          사용공식: r['사용공식'] || '',
          출처: r['출처'] || '',
          회차: r['회차'] || '',
          과목: r['과목'] || '',
          난이도: r['난이도'] || '',
          보기: r['보기'] || '',
          중복출제: r['중복출제'] || '',
        }))
        setProblems(rows)
        setTotal(data.total || 0)

        setError(null)
      } catch (err: any) {
        setError(err.message || '문제를 불러올 수 없습니다')
      } finally {
        setLoading(false)
      }
    }

    fetchProblems()
  }, [config.type, selectedCycle, selectedSubject, searchQuery, currentPage, wrongOnlyUnsolved])

  // 필터 변경 시 페이지 리셋
  useEffect(() => { setCurrentPage(1) }, [selectedCycle, selectedSubject, searchQuery, wrongOnlyUnsolved])

  const totalPages = Math.ceil(total / PAGE_SIZE)

  const handleExplain = (problem: Problem) => {
    setChatProblem(problem)
    setChatAutoAsk(prev => prev + 1)
  }

  if (loading && problems.length === 0) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="text-4xl mb-4 animate-pulse">⚡</div>
          <p className="text-gray-600">문제 로딩 중...</p>
        </div>
      </main>
    )
  }

  if (error && problems.length === 0) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-red-600 text-lg">⚠️ {error}</p>
          <Link href="/" className="text-blue-600 underline mt-4 inline-block">메인으로 돌아가기</Link>
        </div>
      </main>
    )
  }

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <header className="shrink-0 bg-white border-b border-gray-200 px-4 py-3">
        <div className="max-w-full mx-auto flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2 shrink-0">
            <Link href="/" className="text-gray-400 hover:text-gray-700 text-xl" title="메인으로">
              ⚡
            </Link>
            <Link
              href="/wrong"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                config.type === 'wrong'
                  ? 'bg-rose-50 text-rose-700 border-rose-300'
                  : 'bg-white text-gray-700 border-gray-300 hover:border-rose-300 hover:text-rose-600'
              }`}
              title="오답 문제 모아보기"
            >
              <span>📝 오답 문제</span>
              {storageStats.activeWrong > 0 && (
                <span className="bg-rose-600 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-tight">
                  {storageStats.activeWrong}
                </span>
              )}
            </Link>
          </div>

          <div className="shrink-0">
            <h1 className="text-lg font-bold text-gray-900">{config.icon} {config.title}</h1>
            <p className="text-xs text-gray-500">{config.subtitle}</p>
          </div>

          <div className="flex-1 flex items-center gap-3 overflow-x-auto">
            {config.type === 'wrong' && (
              <div className="flex items-center gap-1 bg-gray-100 p-0.5 rounded-lg shrink-0 text-xs">
                <button
                  type="button"
                  onClick={() => setWrongOnlyUnsolved(true)}
                  className={`px-2.5 py-1 rounded-md font-medium transition ${
                    wrongOnlyUnsolved ? 'bg-white text-gray-900 shadow-sm font-semibold' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  미해결 오답 ({storageStats.activeWrong})
                </button>
                <button
                  type="button"
                  onClick={() => setWrongOnlyUnsolved(false)}
                  className={`px-2.5 py-1 rounded-md font-medium transition ${
                    !wrongOnlyUnsolved ? 'bg-white text-gray-900 shadow-sm font-semibold' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  전체 오답 이력 ({storageStats.totalWrong})
                </button>
              </div>
            )}

            {(config.type === 'cycle' || config.type === 'dup-high' || config.type === 'dup-two' || config.type === 'wrong') && (
              <select value={selectedCycle} onChange={e => setSelectedCycle(e.target.value)}
                className="rounded-lg border-gray-300 border px-3 py-1.5 text-sm shrink-0">
                {config.type !== 'cycle' && <option value="all">전체 회차</option>}
                {cycles.length === 0 && config.type === 'cycle' && (
                  <option value="">회차 로딩 중...</option>
                )}
                {cycles.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            )}

            {(config.type === 'subject' || config.type === 'dup-high' || config.type === 'dup-two' || config.type === 'wrong') && (
              <select value={selectedSubject} onChange={e => setSelectedSubject(e.target.value)}
                className="rounded-lg border-gray-300 border px-3 py-1.5 text-sm shrink-0">
                <option value="all">전체 과목</option>
                {subjects.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            )}

            <input type="text" placeholder="🔍 검색..." value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="rounded-lg border-gray-300 border px-3 py-1.5 text-sm w-48 shrink-0" />

            {config.type === 'wrong' && storageStats.totalSolved > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('모든 풀이 기록 및 오답 문제를 초기화하시겠습니까?')) {
                    clearAllRecords()
                    setProblems([])
                    setTotal(0)
                  }
                }}
                className="text-xs text-gray-400 hover:text-rose-600 px-2 py-1.5 rounded-lg border border-transparent hover:border-rose-200 hover:bg-rose-50 transition shrink-0"
                title="풀이 기록 전체 초기화"
              >
                🗑️ 초기화
              </button>
            )}
          </div>

          <div className="text-sm text-gray-500 shrink-0 whitespace-nowrap">
            <strong className="text-gray-900">{total.toLocaleString()}</strong>개
            {total > 0 && (
              <span className="ml-1 text-gray-400">
                ({(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, total)})
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* 문제 영역 (스크롤) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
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
          {problems.length === 0 ? (
            config.type === 'wrong' ? (
              <div className="text-center py-16 px-4 bg-white rounded-2xl border border-gray-200 max-w-lg mx-auto my-8 shadow-sm">
                <div className="text-5xl mb-4">🎉</div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">오답 문제가 없습니다</h3>
                <p className="text-sm text-gray-500 mb-6 leading-relaxed">
                  {wrongOnlyUnsolved && storageStats.totalWrong > 0
                    ? '모든 오답 문제를 해결했습니다! \'전체 오답 이력\' 탭에서 이전 틀린 문제들을 다시 복습할 수 있습니다.'
                    : '문제를 풀면서 틀린 문제가 생기면 이곳에 자동으로 기록됩니다.'}
                </p>
                <div className="flex justify-center gap-3 flex-wrap">
                  <Link href="/cycle" className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition">
                    📋 회차별 풀기
                  </Link>
                  <Link href="/subject" className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition">
                    📚 과목별 풀기
                  </Link>
                </div>
              </div>
            ) : (
              <div className="text-center py-16 text-gray-400">
                <div className="text-4xl mb-3">📭</div>
                <p>조건에 맞는 문제가 없습니다</p>
              </div>
            )
          ) : (
            problems.map((problem, idx) => (
              <ProblemCard
                key={problem.id || idx}
                problem={problem}
                index={(currentPage - 1) * PAGE_SIZE + idx}
                onExplain={handleExplain}
              />
            ))
          )}

          {totalPages > 1 && (
            <div className="flex justify-center items-center gap-2 py-6">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-100">
                ← 이전
              </button>
              <span className="text-sm text-gray-600">
                {currentPage} / {totalPages}
              </span>
              <button onClick={() => { setCurrentPage(p => Math.min(totalPages, p + 1)); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-100">
                다음 →
              </button>
            </div>
          )}
        </div>

        {/* 데스크톱: 우측 AI 튜터 패널 — md 이상에서만 표시, 드래그로 가로 크기 조절 가능 */}
        <div
          className="hidden md:flex shrink-0 relative"
          style={{ width: chatWidth }}
        >
          {/* 리사이즈 핸들: 패널 왼쪽 경계에 항상 보이는 그립 바 */}
          <div
            onMouseDown={handleResizeStart}
            className={`hidden md:flex items-center justify-center absolute -left-1.5 top-0 bottom-0 w-3 cursor-col-resize z-20 group`}
            title="드래그하여 크기 조절"
          >
            <div className={`w-1 h-10 rounded-full transition-colors ${isResizing ? 'bg-blue-500' : 'bg-gray-300 group-hover:bg-blue-400'}`} />
          </div>
          <div className="flex flex-col w-full border-l border-gray-200 bg-white h-[calc(100vh-4rem)] overflow-hidden">
            <ChatBot currentProblem={chatProblem} subject={selectedSubject !== 'all' ? selectedSubject : undefined} autoExplain={chatAutoAsk} />
          </div>
        </div>
      </div>

      {/* 모바일: ChatBot 플로팅 버튼은 항상 표시 (내부 isOpen + currentProblem 게이팅) */}
      <div className="md:hidden">
        <ChatBot currentProblem={chatProblem} subject={selectedSubject !== 'all' ? selectedSubject : undefined} autoExplain={chatAutoAsk} />
      </div>
    </div>
  )
}
