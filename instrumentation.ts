export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    process.env.DATABASE_URL
  ) {
    const { getPrisma } = await import("@/lib/prisma");
    void getPrisma().$connect().catch(() => {});
  }
}
