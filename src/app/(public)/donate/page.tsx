import type { Metadata } from "next";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Support Us",
  description:
    "Support Reloved and help us keep the platform free for donors and recipients across Nigeria.",
  openGraph: {
    title: "Support Us",
    description:
      "Support Reloved and help us keep the platform free for donors and recipients across Nigeria.",
  },
  twitter: {
    title: "Support Us",
    description:
      "Support Reloved and help us keep the platform free for donors and recipients across Nigeria.",
  },
};
import { Card, LinkButton, PageHeader } from "@/components/ui";

export default function DonatePage() {
  return (
    <div className="mx-auto max-w-xl py-10">
      <Card className="space-y-5 p-6 text-center sm:p-8">
        <div className="text-4xl">💛</div>
        <PageHeader
          title={`Support ${BRAND_NAME}`}
          subtitle="Help us keep listing free for donors and cover platform running costs."
        />
        <div className="rounded-lg border border-dashed border-stone-300 bg-stone-50 p-4 text-sm font-semibold text-stone-500">
          Payment options coming soon — bank transfer, card &amp; USSD will be listed here.
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <LinkButton href="/browse" variant="ghost">Back to items</LinkButton>
          <LinkButton href="/list">List an item instead</LinkButton>
        </div>
      </Card>
    </div>
  );
}
