// Signature is fixed: the scan job calls it.

export type PipelineProgress = { processed: number; total: number; message: string };

/**
 * After the scan has stored the user's repos as `projects` rows (scan_status "pending", readme_text + GitHub facts set):
 * review each pending project (OpenAI Reviewer or stub), embed it, pre-select the user's top 3 by halfbuiltScore,
 * clear readme_text, then compute twin edges for the user's projects. Reports progress per project.
 */
export async function reviewAndLinkUser(
  userId: string,
  onProgress: (p: PipelineProgress) => Promise<void> | void,
): Promise<void> {
  void userId;
  await onProgress({ processed: 0, total: 0, message: "reviewer not wired yet" });
}
