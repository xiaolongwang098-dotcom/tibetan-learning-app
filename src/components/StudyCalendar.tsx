import { useState } from 'react';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Circle } from 'lucide-react';
import { computeStreak, DAY_ROLLOVER_HOUR, formatDateKey, todayKey } from '../lib/srs';
import type { PersistedProgress } from '../types';

export function StudyCalendar({ history, onBack }: {
  history: PersistedProgress['dailyHistory'];
  onBack: () => void;
}) {
  const today = todayKey();
  const [pickedDate, select] = useState<string | null>(null);
  const selected = pickedDate ?? today;
  const [year, month, day] = selected.split('-').map(Number);
  const prefix = selected.slice(0, 7);
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const count = new Date(year, month, 0).getDate();
  const stats = (key: string) => (key <= today ? history[key] : undefined) ?? { learned: 0, reviewed: 0 };
  const active = (key: string) => stats(key).learned + stats(key).reviewed > 0;
  const dates = Array.from({ length: count }, (_, i) => formatDateKey(new Date(year, month - 1, i + 1)));
  const days = dates.filter(active).length;
  const record = stats(selected);
  const checkedIn = active(selected);
  function move(delta: number) {
    const date = new Date(year, month - 1 + delta, 1);
    const key = formatDateKey(date);
    select(key.slice(0, 7) === today.slice(0, 7) ? null : key);
  }
  return <div className="study-calendar mx-auto w-full max-w-md space-y-3">
    <header className="flex items-center justify-between">
      <button className="flex min-h-11 items-center gap-1 px-1" onClick={onBack}><ArrowLeft size={17}/>返回</button>
      <h2 className="font-bold">打卡日历</h2>
      <button className="min-h-11 px-2 text-app-crimson" onClick={() => select(null)}>今天</button>
    </header>
    <section aria-live="polite" className="calendar-summary rounded-2xl border border-app-warm-border bg-app-surface p-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <strong>{month} 月 {day} 日{selected === today ? ' · 今天' : ''}</strong>
        <span className={`inline-flex items-center gap-1 text-xs ${checkedIn ? 'font-semibold text-app-crimson' : 'text-app-secondary'}`}>
          {checkedIn ? <CheckCircle2 size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />}
          {checkedIn ? '已打卡' : selected === today ? '今天未打卡' : '暂无学习记录'}
        </span>
      </div>
      <div className="mt-2 flex gap-5 text-sm">
        <span>新学 <b className="text-app-crimson">{record.learned}</b> 词</span>
        <span>复习 <b className="text-app-lapis">{record.reviewed}</b> 词</span>
      </div>
    </section>
    <section className="rounded-3xl border border-app-warm-border bg-app-surface p-3">
      <div className="flex items-center justify-between pb-1">
        <button aria-label="上个月" className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-app-subtle" onClick={() => move(-1)}><ChevronLeft size={18}/></button>
        <strong>{year} 年 {month} 月</strong>
        <button aria-label="下个月" className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-app-subtle disabled:opacity-25" disabled={prefix >= today.slice(0, 7)} onClick={() => move(1)}><ChevronRight size={18}/></button>
      </div>
      <div className="grid grid-cols-7 text-center text-sm">
        {Array.from('一二三四五六日', d => <span key={d} className="py-2 text-app-secondary">{d}</span>)}
        {dates.map((key, i) => {
          const picked = selected === key;
          const recorded = active(key);
          const isToday = key === today;
          return <button key={key} style={i ? undefined : { gridColumnStart: offset + 1 }}
            aria-label={key + (recorded ? ' 已打卡' : isToday ? ' 今天未打卡' : '')} aria-pressed={picked}
            aria-current={isToday ? 'date' : undefined} disabled={key > today}
            onClick={() => select(isToday ? null : key)}
            className={`calendar-day relative rounded-xl disabled:opacity-30 ${picked && recorded
              ? 'bg-app-action-crimson text-white font-bold'
              : picked ? 'bg-app-subtle text-app-lapis font-bold ring-1 ring-inset ring-app-lapis/30'
              : recorded ? 'bg-red-50 text-app-crimson font-semibold' : 'enabled:hover:bg-app-subtle'}`}>
            {i + 1}
            {(recorded || isToday) && <span aria-hidden="true"
              className={`absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full ${recorded ? 'bg-current' : 'border border-current'}`} />}
          </button>;
        })}
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-app-subtle-border pt-2 px-1 text-xs text-app-secondary">
        <span>本月打卡 <strong className="text-app-crimson">{days}</strong> 天</span>
        <span>连续打卡 <strong className="text-app-lapis">{computeStreak(history)}</strong> 天</span>
      </div>
    </section>
    <p className="text-center text-xs text-app-secondary">每天凌晨 {DAY_ROLLOVER_HOUR} 点开始新的学习日</p>
  </div>;
}
