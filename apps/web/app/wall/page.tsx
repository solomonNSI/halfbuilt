import Script from "next/script";
import { WallScreen } from "@/components/wall/WallScreen";

type WallPageProps = {
  searchParams: Promise<{ fixture?: string }>;
};

export default async function WallPage({ searchParams }: WallPageProps) {
  const params = await searchParams;
  const useFixture = params.fixture === "1";
  return (
    <>
      <Script src="/sakuga-vfx/button.js" strategy="afterInteractive" />
      <WallScreen useFixture={useFixture} />
    </>
  );
}