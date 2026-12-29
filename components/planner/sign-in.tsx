"use client"

import { createAuthClient } from "better-auth/react"
import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

export const authClient = createAuthClient()

export function SignIn() {
  const [busy, setBusy] = React.useState(false)
  return (
    <Button
      size="lg"
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        const { error } = await authClient.signIn.social({
          provider: "google",
          callbackURL: "/",
          errorCallbackURL: "/login",
        })
        if (error) {
          toast.error("Не вдалося відкрити вхід. Спробуй ще раз.")
          setBusy(false)
        }
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden className="size-4">
        <path fill="#4285F4" d="M23.500 12.270c0-.790-.070-1.540-.200-2.270H12v4.510h6.470a5.530 5.530 0 0 1-2.400 3.630v3h3.880c2.270-2.090 3.550-5.170 3.550-8.870Z" />
        <path fill="#34A853" d="M12 24c3.240 0 5.950-1.080 7.940-2.910l-3.880-3c-1.080.720-2.450 1.160-4.060 1.160-3.130 0-5.780-2.110-6.730-4.960h-4v3.090A12 12 0 0 0 12 24Z" />
        <path fill="#FBBC05" d="M5.270 14.290A7.200 7.200 0 0 1 4.890 12c0-.800.140-1.570.380-2.290V6.620h-4a12 12 0 0 0 0 10.760l4-3.090Z" />
        <path fill="#EA4335" d="M12 4.750c1.770 0 3.350.610 4.600 1.800l3.440-3.440A11.980 11.980 0 0 0 1.270 6.620l4 3.090C6.220 6.860 8.870 4.750 12 4.750Z" />
      </svg>
      Увійти через Google
    </Button>
  )
}
