import { GraphScreen } from "@/components/graph/GraphScreen";

type GraphPageProps = {
  searchParams: Promise<{ fixture?: string }>;
};

export default async function GraphPage({ searchParams }: GraphPageProps) {
  const params = await searchParams;
  const useFixture = params.fixture === "1";
  return <GraphScreen useFixture={useFixture} />;
}