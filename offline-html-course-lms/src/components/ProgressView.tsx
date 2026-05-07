import { useMemo, useState, useEffect } from 'react';
import { BarChart3, Clock, BookOpen, CheckCircle2, Star, TrendingUp, Calendar, Award } from 'lucide-react';
import { useStore } from '../lib/store';
import * as db from '../lib/db';
import type { LearningSession } from '../lib/db';

function formatDuration(seconds: number): string {
  if (seconds < 60) return '< 1 min';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' min';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

export default function ProgressView() {
  const { state } = useStore();
  const [sessions, setSessions] = useState<LearningSession[]>([]);

  useEffect(() => {
    db.getAllSessions().then(setSessions);
  }, []);

  const stats = useMemo(() => {
    const courses = state.courses;
    const totalCourses = courses.length;
    const completedCourses = courses.filter(c => c.progress === 100).length;
    const inProgress = courses.filter(c => c.progress > 0 && c.progress < 100).length;
    const totalReadingTime = courses.reduce((s, c) => s + c.totalReadingTime, 0);
    const totalLessonsCompleted = courses.reduce((s, c) => s + c.completedLessons.length, 0);
    const totalLessons = courses.reduce((s, c) => s + c.lessonCount, 0);
    const avgProgress = totalCourses > 0 ? Math.round(courses.reduce((s, c) => s + c.progress, 0) / totalCourses) : 0;
    const avgRating = totalCourses > 0 ? (courses.reduce((s, c) => s + c.rating, 0) / totalCourses).toFixed(1) : '0';

    // Streak calculation
    const today = new Date().toDateString();
    const studiedToday = sessions.some(s => new Date(s.startTime).toDateString() === today);
    void studiedToday;

    // Calculate session dates for the last 30 days
    const last30Days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (29 - i));
      return d.toDateString();
    });

    const activityMap = new Map<string, number>();
    for (const s of sessions) {
      const day = new Date(s.startTime).toDateString();
      activityMap.set(day, (activityMap.get(day) || 0) + s.duration);
    }

    // Streak
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const day = d.toDateString();
      if (sessions.some(s => new Date(s.startTime).toDateString() === day)) {
        streak++;
      } else if (i > 0) {
        break;
      }
    }

    return {
      totalCourses,
      completedCourses,
      inProgress,
      totalReadingTime,
      totalLessonsCompleted,
      totalLessons,
      avgProgress,
      avgRating,
      studiedToday,
      streak,
      last30Days,
      activityMap,
    };
  }, [state.courses, sessions]);

  const topCourses = useMemo(() => {
    return [...state.courses]
      .filter(c => c.totalReadingTime > 0)
      .sort((a, b) => b.totalReadingTime - a.totalReadingTime)
      .slice(0, 5);
  }, [state.courses]);

  const recentActivity = useMemo(() => {
    return [...sessions]
      .sort((a, b) => b.startTime - a.startTime)
      .slice(0, 10);
  }, [sessions]);

  const maxDayActivity = Math.max(...Array.from(stats.activityMap.values()), 1);

  // Achievements
  const achievements = [
    { title: 'First Steps', desc: 'Import your first course', unlocked: stats.totalCourses >= 1, icon: BookOpen },
    { title: 'Bookworm', desc: 'Complete 5 courses', unlocked: stats.completedCourses >= 5, icon: CheckCircle2 },
    { title: 'Scholar', desc: 'Study for 10 hours', unlocked: stats.totalReadingTime >= 36000, icon: Clock },
    { title: 'Dedicated', desc: 'Maintain a 7-day streak', unlocked: stats.streak >= 7, icon: TrendingUp },
    { title: 'Collector', desc: 'Import 10 courses', unlocked: stats.totalCourses >= 10, icon: Star },
    { title: 'Marathon', desc: 'Complete 50 lessons', unlocked: stats.totalLessonsCompleted >= 50, icon: Award },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-surface-0">
      <div className="max-w-4xl mx-auto px-6 py-8">
        <h1 className="text-2xl font-bold text-text-primary tracking-tight mb-1">Learning Progress</h1>
        <p className="text-sm text-text-muted mb-8">Track your learning journey</p>

        {/* Overview Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          {[
            { label: 'Courses', value: stats.totalCourses, sub: `${stats.completedCourses} completed`, icon: BookOpen },
            { label: 'Study Time', value: formatDuration(stats.totalReadingTime), sub: `${stats.streak} day streak`, icon: Clock },
            { label: 'Lessons Done', value: stats.totalLessonsCompleted, sub: `of ${stats.totalLessons} total`, icon: CheckCircle2 },
            { label: 'Avg Progress', value: `${stats.avgProgress}%`, sub: `${stats.inProgress} in progress`, icon: BarChart3 },
          ].map(card => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="bg-surface-1 border border-border-default rounded-xl p-4">
                <Icon size={16} className="text-accent mb-2" />
                <p className="text-xl font-bold text-text-primary">{card.value}</p>
                <p className="text-[11px] text-text-muted mt-0.5">{card.sub}</p>
              </div>
            );
          })}
        </div>

        {/* Activity Heatmap */}
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-3 flex items-center gap-2">
            <Calendar size={14} /> Last 30 Days
          </h2>
          <div className="bg-surface-1 border border-border-default rounded-xl p-4">
            <div className="flex gap-1">
              {stats.last30Days.map(day => {
                const minutes = Math.round((stats.activityMap.get(day) || 0) / 60);
                const intensity = stats.activityMap.has(day) ? Math.max(0.15, (stats.activityMap.get(day) || 0) / maxDayActivity) : 0;
                const d = new Date(day);
                return (
                  <div key={day} className="flex-1 group relative">
                    <div
                      className="aspect-square rounded-sm transition-colors"
                      style={{
                        backgroundColor: intensity > 0 ? `rgba(54, 79, 199, ${intensity})` : 'var(--color-surface-2)',
                      }}
                    />
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-text-primary text-surface-0 text-[9px] rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                      {d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: {minutes} min
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between mt-2">
              <span className="text-[10px] text-text-muted">30 days ago</span>
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-text-muted mr-1">Less</span>
                {[0, 0.2, 0.4, 0.7, 1].map((v, i) => (
                  <div key={i} className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: v > 0 ? `rgba(54, 79, 199, ${v})` : 'var(--color-surface-2)' }} />
                ))}
                <span className="text-[10px] text-text-muted ml-1">More</span>
              </div>
              <span className="text-[10px] text-text-muted">Today</span>
            </div>
          </div>
        </section>

        {/* Top Courses */}
        {topCourses.length > 0 && (
          <section className="mb-8">
            <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-3 flex items-center gap-2">
              <TrendingUp size={14} /> Most Studied
            </h2>
            <div className="bg-surface-1 border border-border-default rounded-xl divide-y divide-border-subtle">
              {topCourses.map((course, i) => (
                <div key={course.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="text-xs font-mono text-text-muted w-5">{i + 1}</span>
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold flex-shrink-0" style={{ backgroundColor: course.coverColor }}>
                    {course.coverInitial}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-text-primary truncate">{course.title}</p>
                    <p className="text-[11px] text-text-muted">{formatDuration(course.totalReadingTime)} studied</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1.5 bg-surface-3 rounded-full overflow-hidden">
                      <div className="h-full bg-accent rounded-full" style={{ width: `${course.progress}%` }} />
                    </div>
                    <span className="text-[10px] text-text-muted w-8 text-right">{course.progress}%</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Achievements */}
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-3 flex items-center gap-2">
            <Award size={14} /> Achievements
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {achievements.map(a => {
              const Icon = a.icon;
              return (
                <div
                  key={a.title}
                  className={`bg-surface-1 border rounded-xl p-4 transition-colors ${
                    a.unlocked ? 'border-accent/30' : 'border-border-default opacity-50'
                  }`}
                >
                  <Icon size={20} className={a.unlocked ? 'text-accent mb-2' : 'text-text-muted mb-2'} />
                  <p className="text-sm font-medium text-text-primary">{a.title}</p>
                  <p className="text-[11px] text-text-muted mt-0.5">{a.desc}</p>
                  {a.unlocked && <p className="text-[10px] text-accent mt-1.5 font-medium">Unlocked</p>}
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Sessions */}
        {recentActivity.length > 0 && (
          <section className="mb-8">
            <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-3 flex items-center gap-2">
              <Clock size={14} /> Recent Sessions
            </h2>
            <div className="bg-surface-1 border border-border-default rounded-xl divide-y divide-border-subtle">
              {recentActivity.map(session => {
                const course = state.courses.find(c => c.id === session.courseId);
                return (
                  <div key={session.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold flex-shrink-0" style={{ backgroundColor: course?.coverColor || '#495057' }}>
                      {course?.coverInitial || '?'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-text-primary truncate">{course?.title || 'Unknown Course'}</p>
                      <p className="text-[11px] text-text-muted">{new Date(session.startTime).toLocaleString()}</p>
                    </div>
                    <span className="text-xs text-text-muted">{formatDuration(session.duration)}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {state.courses.length === 0 && (
          <div className="text-center py-16">
            <BarChart3 size={32} className="text-text-muted mx-auto mb-3" />
            <p className="text-sm text-text-muted">Import courses and start learning to see your progress here</p>
          </div>
        )}
      </div>
    </div>
  );
}
