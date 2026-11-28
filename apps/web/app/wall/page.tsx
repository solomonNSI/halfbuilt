import { WallScreen } from "@/components/wall/WallScreen";

type WallPageProps = {
  searchParams: Promise<{ fixture?: string }>;
};

export default async function WallPage({ searchParams }: WallPageProps) {
  const params = await searchParams;
  const useFixture = params.fixture === "1";
  return <WallScreen useFixture={useFixture} />;
}