import "server-only"

import { cookies } from "next/headers"

export const isDark = async () => (await cookies()).get("theme")?.value === "dark"
