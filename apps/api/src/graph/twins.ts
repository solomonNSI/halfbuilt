import { and, db, edges, eq, inArray, or, projects, users } from "@halfbuilt/db";
import type { Twin } from "@halfbuilt/shared";
import { projectSummariesByIds, toUserPublic } from "../lib/serialize";

const USER_TWIN_CAP = 30;
const LABEL_CAP = 3;

/** Ranked "Your twins" list across the user's selected projects. Best score first, one row per their project. */
export async function getTwinsForUser(userId: string): Promise<Twin[]> {
  const selected = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.userId, userId), eq(projects.selected, true)));
  if (selected.length === 0) return [];

  const groups = await Promise.all(selected.map((project) => getTwinsForProject(project.id)));
  const best = new Map<string, Twin>();
  for (const twin of groups.flat()) {
    const prev = best.get(twin.theirs.id);
    if (!prev || twin.score > prev.score) best.set(twin.theirs.id, twin);
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, USER_TWIN_CAP);
}

/** Twins of one project, both edge directions, deduped by pair (higher score wins). */
export async function getTwinsForProject(projectId: string): Promise<Twin[]> {
  const edgeRows = await db
    .select()
    .from(edges)
    .where(or(eq(edges.aProjectId, projectId), eq(edges.bProjectId, projectId)));
  if (edgeRows.length === 0) return [];

  const otherIds = [
    ...new Set(edgeRows.map((edge) => (edge.aProjectId === projectId ? edge.bProjectId : edge.aProjectId))),
  ];
  const summaries = await projectSummariesByIds([projectId, ...otherIds]);
  const byId = new Map(summaries.map((summary) => [summary.id, summary]));
  const mine = byId.get(projectId);
  if (!mine) return [];

  const ownerIds = [...new Set(summaries.map((summary) => summary.userId))];
  const ownerRows = ownerIds.length === 0 ? [] : await db.select().from(users).where(inArray(users.id, ownerIds));
  const owners = new Map(ownerRows.map((owner) => [owner.id, toUserPublic(owner)]));

  const best = new Map<string, Twin>();
  for (const edge of edgeRows) {
    const theirsId = edge.aProjectId === projectId ? edge.bProjectId : edge.aProjectId;
    if (theirsId === projectId) continue;
    const theirs = byId.get(theirsId);
    if (!theirs || theirs.userId === mine.userId) continue;
    const theirOwner = owners.get(theirs.userId);
    if (!theirOwner) continue;
    const twin: Twin = {
      edgeId: edge.id,
      label: edge.label,
      whyTalk: edge.whyTalk,
      score: edge.score,
      kind: edge.kind,
      mine,
      theirs,
      theirOwner,
    };
    const prev = best.get(theirsId);
    if (!prev || twin.score > prev.score) best.set(theirsId, twin);
  }

  return [...best.values()].sort((a, b) => b.score - a.score);
}

/** Up to three twin labels per project, highest score first. Used by the wall spotlight. */
export async function twinLabelsForProjects(projectIds: string[]): Promise<Map<string, string[]>> {
  const labels = new Map<string, string[]>();
  for (const projectId of projectIds) labels.set(projectId, []);
  if (projectIds.length === 0) return labels;

  const edgeRows = await db
    .select()
    .from(edges)
    .where(or(inArray(edges.aProjectId, projectIds), inArray(edges.bProjectId, projectIds)));
  const grouped = new Map<string, { label: string; score: number }[]>();
  for (const projectId of projectIds) grouped.set(projectId, []);

  for (const edge of edgeRows) {
    if (edge.kind !== "twin") continue;
    pushLabel(grouped, edge.aProjectId, edge.label, edge.score);
    if (edge.bProjectId !== edge.aProjectId) pushLabel(grouped, edge.bProjectId, edge.label, edge.score);
  }

  for (const [projectId, items] of grouped) {
    items.sort((a, b) => b.score - a.score);
    const unique: string[] = [];
    for (const item of items) {
      if (unique.includes(item.label)) continue;
      unique.push(item.label);
      if (unique.length === LABEL_CAP) break;
    }
    labels.set(projectId, unique);
  }
  return labels;
}

function pushLabel(
  grouped: Map<string, { label: string; score: number }[]>,
  projectId: string,
  label: string,
  score: number,
): void {
  const bucket = grouped.get(projectId);
  if (!bucket) return;
  bucket.push({ label, score });
}
