import { QuotaList } from "../usage/quotas/quota-list";

export const metadata = { title: "Shared Quotas" };

export default function SharedQuotasPage({ searchParams }: PageProps<"/shared-quotas">) {
  return <QuotaList searchParams={searchParams} sharedOnly />;
}
