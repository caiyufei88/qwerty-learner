import kitten from '@/assets/daily-pet/kitten.webp'
import logo from '@/assets/logo.svg'
import { useAuth } from '@/store/auth'
import { ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react'
import type { FormEvent } from 'react'
import { useState } from 'react'

type AuthMode = 'login' | 'register'

const inputClass =
  'h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-indigo-500 dark:focus:bg-slate-800 dark:focus:ring-indigo-950'

export default function AuthPage() {
  const { login, register } = useAuth()
  const [mode, setMode] = useState<AuthMode>('login')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const isRegistering = mode === 'register'

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setError('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (isRegistering && password !== confirmPassword) {
      setError('两次输入的密码不一致')
      return
    }

    setIsSubmitting(true)
    try {
      await (isRegistering ? register(name, password) : login(name, password))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作没有完成，请再试一次')
      setIsSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#f6f5ff] px-4 py-8 text-slate-900 dark:bg-gray-950 dark:text-white sm:px-6">
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-indigo-200/50 blur-3xl dark:bg-indigo-900/30" />
      <div className="pointer-events-none absolute -bottom-40 -right-32 h-[28rem] w-[28rem] rounded-full bg-violet-200/60 blur-3xl dark:bg-violet-900/20" />

      <main className="relative mx-auto flex min-h-[calc(100vh-4rem)] max-w-5xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-[0_30px_90px_rgba(79,70,229,0.13)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/20 md:grid-cols-[1.05fr_1fr]">
          <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-indigo-500 via-indigo-600 to-violet-700 p-10 text-white md:flex lg:p-12">
            <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full border-[40px] border-white/5" />
            <div className="pointer-events-none absolute -bottom-28 -left-24 h-72 w-72 rounded-full bg-white/5" />

            <div className="relative flex items-center gap-3">
              <img src={logo} className="h-14 w-14 rounded-2xl bg-white/95 p-1" alt="" />
              <div>
                <p className="text-xl font-bold">每天背会儿单词</p>
                <p className="mt-0.5 text-sm text-indigo-100">每天一点，长久记得</p>
              </div>
            </div>

            <div className="relative flex flex-1 flex-col justify-center py-10">
              <h2 className="max-w-sm text-4xl font-bold leading-snug tracking-tight">
                背单词和养猫，
                <br />
                一个都不能耽误哟！
              </h2>
              <img
                src={kitten}
                alt="花园里的小猫"
                draggable={false}
                className="mt-6 h-36 w-36 self-end object-contain drop-shadow-[0_10px_12px_rgba(30,27,75,0.18)]"
              />
            </div>
          </section>

          <section className="flex flex-col justify-center p-6 sm:p-10 lg:p-12">
            <div className="mb-8 flex items-center gap-3 md:hidden">
              <img src={logo} className="h-12 w-12" alt="" />
              <div>
                <p className="text-lg font-bold">每天背会儿单词</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">每天一点，长久记得</p>
              </div>
            </div>

            <div className="mb-8">
              <p className="mb-2 text-sm font-semibold text-indigo-500 dark:text-indigo-400">
                {isRegistering ? '第一次来？' : '继续你的学习'}
              </p>
              <h1 className="text-3xl font-bold tracking-tight">{isRegistering ? '创建你的账户' : '欢迎回来'}</h1>
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {isRegistering ? '一个名字、一个密码，就可以开始。' : '输入你的名字和密码，接着上次继续。'}
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate aria-busy={isSubmitting}>
              <div className="space-y-5">
                <div>
                  <label htmlFor="auth-name" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    用户名
                  </label>
                  <div className="relative">
                    <UserRound
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                      size={18}
                      aria-hidden
                    />
                    <input
                      id="auth-name"
                      className={inputClass}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="给自己起个名字"
                      autoComplete="username"
                      maxLength={20}
                      autoFocus
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-password" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    密码
                  </label>
                  <div className="relative">
                    <LockKeyhole
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                      size={18}
                      aria-hidden
                    />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      className={`${inputClass} pr-12`}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={isRegistering ? '设置 4–64 个字符的密码' : '输入你的密码'}
                      autoComplete={isRegistering ? 'new-password' : 'current-password'}
                      minLength={4}
                      maxLength={64}
                      required
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? '隐藏密码' : '显示密码'}
                      onClick={() => setShowPassword((visible) => !visible)}
                      className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                    </button>
                  </div>
                </div>

                {isRegistering && (
                  <div>
                    <label htmlFor="auth-confirm-password" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                      确认密码
                    </label>
                    <div className="relative">
                      <LockKeyhole
                        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                        size={18}
                        aria-hidden
                      />
                      <input
                        id="auth-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        className={inputClass}
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        placeholder="再输入一次密码"
                        autoComplete="new-password"
                        minLength={4}
                        maxLength={64}
                        required
                      />
                    </div>
                  </div>
                )}
              </div>

              {error && (
                <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-950/50 dark:text-red-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-7 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 font-semibold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-600 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-wait disabled:opacity-60 dark:shadow-none dark:focus:ring-indigo-950"
              >
                {isSubmitting ? '请稍候…' : isRegistering ? '创建账户并进入' : '登录并开始'}
                {!isSubmitting && <ArrowRight size={18} aria-hidden />}
              </button>
            </form>

            <p className="mt-5 text-center text-sm text-slate-500 dark:text-slate-400">
              {isRegistering ? '已经有账户？' : '还没有账户？'}{' '}
              <a
                href={isRegistering ? '#login' : '#create-account'}
                className="font-medium text-indigo-500 underline-offset-4 hover:underline dark:text-indigo-400"
                onClick={(event) => {
                  event.preventDefault()
                  switchMode(isRegistering ? 'login' : 'register')
                }}
              >
                {isRegistering ? '返回登录' : '创建账户'}
              </a>
            </p>

            <p className="mt-6 text-center text-xs leading-5 text-slate-400 dark:text-slate-500">
              账户只保存在当前浏览器，用于标识使用者，不会上传。
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
