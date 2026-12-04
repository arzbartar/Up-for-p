import Link from "next/link";
import { Gift, UserPlus, Tv, ArrowRight, MessageCircle, Heart } from "lucide-react";
import { Card } from "@/components/ui/Primitives";

const STEPS = [
  {
    icon: Gift,
    title: "Get an invite code",
    description:
      "Arena Live is invite-only. Ask someone already on the platform for their personal invite code — every member has one.",
  },
  {
    icon: UserPlus,
    title: "Create your account",
    description:
      "Go to the sign-in page, switch to Register, and enter a username, a password, and the invite code you were given.",
  },
  {
    icon: Tv,
    title: "Watch any match",
    description:
      "Once you're signed in, every match on Arena Live is available to you. No payment, no subscription.",
  },
  {
    icon: MessageCircle,
    title: "Chat while you watch",
    description:
      "Set a display name on your Profile page and it'll show next to your messages in the live chat on every match.",
  },
  {
    icon: Gift,
    title: "Invite your friends",
    description:
      "As soon as you register, the platform generates your own invite code. Find it on your Profile page and share it — it's the only way new people can join.",
  },
];

export default function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-10 md:py-16 space-y-10">
      <div>
        <h1 className="font-display text-3xl text-mist-100">How it works</h1>
        <p className="mt-3 text-sm text-mist-500">
          Arena Live is a closed, invite-only community. Here's the whole flow.
        </p>
      </div>

      <div className="space-y-4">
        {STEPS.map(({ icon: Icon, title, description }, i) => (
          <Card key={title} className="flex gap-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ion-500/10 text-ion-500">
              <Icon size={17} strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-sm font-medium text-mist-100">
                {i + 1}. {title}
              </p>
              <p className="mt-1 text-xs text-mist-700">{description}</p>
            </div>
          </Card>
        ))}
      </div>

      <Card className="flex gap-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ion-500/10 text-ion-500">
          <Heart size={17} strokeWidth={1.75} />
        </div>
        <div>
          <p className="text-sm font-medium text-mist-100">Want to support the platform?</p>
          <p className="mt-1 text-xs text-mist-700">
            Arena Live is free for members. Donations are entirely optional and don't unlock anything extra — see
            the <Link href="/donate" className="text-ion-500 hover:text-ion-400">Donate page</Link> if you'd like
            to help cover running costs.
          </p>
        </div>
      </Card>

      <Link href="/matches" className="inline-flex items-center gap-1.5 text-sm text-ion-500 hover:text-ion-400">
        Browse matches <ArrowRight size={14} />
      </Link>
    </div>
  );
}
