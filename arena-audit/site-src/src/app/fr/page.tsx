import { LandingPage, landingMetadata } from "@/components/landing/LandingPage";

export const revalidate = 300;
export const metadata = landingMetadata("fr");

export default function Page() {
  return <LandingPage locale="fr" />;
}
