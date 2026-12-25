import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

const steps = ['确认修改范围', '补充测试用例', '运行 npm run check', '复核 Git 差异']

function App() {
  const [done, setDone] = useState<string[]>([])
  return (
    <main>
      <header>☀ SUNMASTER</header>
      <h1>提交前清单</h1>
      <p role="status">已完成 {done.length} / {steps.length}</p>
      <progress value={done.length} max={steps.length} aria-label="清单进度" />
      {steps.map(step => (
        <label key={step}>
          <input type="checkbox" checked={done.includes(step)}
            onChange={() => setDone(items => items.includes(step)
              ? items.filter(item => item !== step) : [...items, step])} />
          <span>{step}</span>
        </label>
      ))}
      <button disabled={!done.length} onClick={() => setDone([])}>重置清单</button>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
