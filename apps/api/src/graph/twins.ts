import type { Twin } from "@halfbuilt/shared";

// Signatures are fixed: /api/me and /api/projects/:id call them.

/** Ranked "Your twins" list across all the user's selected projects (best score first, deduped by their project). */
export async function getTwinsForUser(userId: string): Promise<Twin[]> {
  void userId;
  return [];
}

/** Twins of one project (both edge directions). */
export async function getTwinsForProject(projectId: string): Promise<Twin[]> {
  void projectId;
  return [];
}
