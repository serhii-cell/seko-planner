import { redirect } from "next/navigation"

import { Logo } from "@/components/planner/logo"
import { SignIn } from "@/components/planner/sign-in"
import { getMember } from "@/lib/access"

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getMember()) redirect("/")
  const { error } = await searchParams
  return (
    <main className="flex min-h-dvh items-center justify-center bg-sidebar p-4">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-xl bg-background p-6 ring-1 ring-foreground/10">
        <Logo className="text-xl" />
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">Вхід</h1>
          <p className="text-sm text-muted-foreground">Увійди своїм акаунтом Google.</p>
        </div>
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Цей акаунт не має доступу. Спробуй інший.
          </p>
        )}
        <SignIn />
      </div>
    </main>
  )
}
