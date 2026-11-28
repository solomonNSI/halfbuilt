import { ApiError, SimulateMissResponse, type SimulateMissResponse as SimulatedMiss } from "@halfbuilt/shared";
import { ApiRequestError } from "@/lib/api";

/** POST /api/stakes/:id/simulate-miss. Test-mode rehearsal of a missed deadline. */
export async function simulateMiss(stakeId: string): Promise<SimulatedMiss> {
  const res = await fetch(`/api/stakes/${encodeURIComponent(stakeId)}/simulate-miss`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: "{}",
    cache: "no-store",
  });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = ApiError.safeParse(body);
    if (parsed.success) {
      const error = parsed.data.error;
      throw new ApiRequestError(res.status, error.code, error.message, error.verifyUrl);
    }
    throw new ApiRequestError(res.status, "INTERNAL", `HTTP ${res.status}`);
  }
  return SimulateMissResponse.parse(body);
}
