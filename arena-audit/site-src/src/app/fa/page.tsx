import { LandingPage, landingMetadata } from "@/components/landing/LandingPage";

export const revalidate = 300;
export const metadata = landingMetadata("fa");

export default function Page() {
  return <LandingPage locale="fa" />;
}
