import { EMBEDDING_DIMENSIONS } from "@halfbuilt/shared";
import { callOpenAi, embedModel, getClient, isBreakerOpen, isStubMode, requestOptions } from "./openai";

/** text-embedding-3-small (1536). Null in stub mode, while the breaker is open, or on error. */
export async function embedText(text: string): Promise<number[] | null> {
  const input = text.trim();
  if (!input || isStubMode() || isBreakerOpen()) return null;
  try {
    const response = await callOpenAi(() =>
      getClient().embeddings.create(
        {
          model: embedModel(),
          input: input.slice(0, 8000),
          dimensions: EMBEDDING_DIMENSIONS,
        },
        requestOptions(),
      ),
    );
    const vector = response.data[0]?.embedding;
    if (!vector || vector.length !== EMBEDDING_DIMENSIONS) return null;
    return vector;
  } catch {
    return null;
  }
}
