import { QuotaList } from "./quota-list";

export const metadata = { title: "Limits & quotas" };

export default function QuotasPage(props: PageProps<"/usage/quotas">) {
  return <QuotaList searchParams={props.searchParams} />;
}
