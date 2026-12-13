import { useState, type ReactNode } from 'react'
import { Avatar, Icon, Mark, Tag } from '@/components/ui'
import './gate.css'

export function GateAside({ kicker, title }: { kicker?: string; title?: string }) {
  return (
    <aside className="gate__aside">
      <div className="gate__brand">
        <Mark />
        Qgents
      </div>
      <div className="gate__stage">
        <div className="gate__pitch">
          {kicker ? <p className="gate__kicker">{kicker}</p> : null}
          <h2 className="gate__statement">
            {title ?? <>和 <span>Agent</span> 一起，<br />把讨论变成代码。</>}
          </h2>
        </div>
        <StudioPreview />
      </div>
    </aside>
  )
}

const steps = [
  {
    title: '发起讨论',
    reply: '收到。我先检查登录表单和按钮的配色。',
    detail: '正在读取 gate.css',
    icon: 'file',
    status: '已接收',
  },
  {
    title: '跟进进度',
    reply: '已调深提示文字，正在检查按钮的不同状态。',
    detail: '检查登录页对比度',
    icon: 'activity',
    status: '运行中',
  },
  {
    title: '查看结果',
    reply: '对比度已调整，测试全部通过。可以预览改动了。',
    detail: 'PR #42 · 优化登录页对比度',
    icon: 'branch',
    status: '已完成',
  },
] as const

function StudioPreview() {
  const [index, setIndex] = useState(0)
  const step = steps[index]
  return (
    <section className="studio" aria-label="话题协作演示">
      <div className="studio__window">
        <div className="studio__bar">
          <Icon name="hash" size={18} />
          <strong>官网改版</strong>
          <span className="meta">协作演示</span>
        </div>
        <div className="studio__message">
          <Avatar name="何悦" />
          <div>
            <p className="studio__name">何悦 <time>10:24</time></p>
            <p><b>@Qgent</b> 帮我调整登录页的对比度，提个 PR。</p>
          </div>
        </div>
        <div className="studio__message">
          <Avatar name="Qgent" type="agent" />
          <div>
            <p className="studio__name">Qgent <Tag tone="agent">Agent</Tag> <time>10:25</time></p>
            <div key={index} className="studio__reply" aria-live="polite">
              <p>{step.reply}</p>
              <div className="studio__progress">
                <Icon name={step.icon} size={17} />
                {step.detail}
                <Tag tone={index === 2 ? 'ok' : 'agent'}>{step.status}</Tag>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="studio__steps">
        {steps.map((item, i) => (
          <button
            key={item.title}
            type="button"
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
          >
            <span>{i + 1}</span>{item.title}
          </button>
        ))}
      </div>
    </section>
  )
}

export function GateForm({ children }: { children: ReactNode }) {
  return (
    <div className="gate__form">
      <div className="gate__card">{children}</div>
    </div>
  )
}

export function Gate({ children }: { children: ReactNode }) {
  return <div className="gate">{children}</div>
}
