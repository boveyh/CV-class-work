import type { ReactNode } from 'react'
import { guides, type LessonId } from './learning.ts'

export function LessonGuide({ lesson, action }: { lesson: LessonId; action?: ReactNode }) {
  const guide = guides[lesson]
  return <section className="lesson-guide" aria-label="概念与实验方法">
    <div className="guide-principle">
      <h2>先看原理</h2>
      <p>{guide.concept}</p>
      <div className="formula">{guide.formula}</div>
      <details>
        <summary>展开概念解释</summary>
        <dl>{guide.terms.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
      </details>
    </div>
    <div className="guide-observe">
      <h2>怎么操作</h2>
      <p>{guide.procedure}</p>
      <p><strong>观察结果</strong> {guide.evidence}</p>
      {action}
    </div>
  </section>
}
