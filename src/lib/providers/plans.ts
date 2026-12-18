// Published reference information, independent of a connected account's actual plan.
// Sources were checked on the date below. Prices are USD, excluding taxes.
export interface ProviderPlan {
  id: string;
  name: string;
  price: string;
  limits: [string, string, string?][];
  beyond: string;
}
export interface ProviderPlans {
  scope: string;
  source: string;
  checkedAt: string;
  note: string;
  plans: ProviderPlan[];
}
const checkedAt = "2026-12-18";
const plan = (id: string, name: string, price: string, limits: [string, string, string?][], beyond: string): ProviderPlan => ({ id, name, price, limits, beyond });
const profile = (scope: string, source: string, note: string, plans: ProviderPlan[]): ProviderPlans => ({ scope, source, checkedAt, note, plans });

export const PROVIDER_PLANS: Record<string, ProviderPlans> = {
  supabase: profile("Backend platform", "https://supabase.com/pricing", "Organization subscription plus project compute. Paid plans include $10/month compute credit; extra projects start at $10/month.", [
    plan("free", "Free", "$0/month", [["Auth", "50,000 MAU"], ["API requests", "Unlimited"], ["Database", "500 MB on shared CPU with 500 MB RAM"], ["Support", "Community"], ["File storage", "1 GB"], ["Transfer", "5 GB uncached + 5 GB cached"], ["Projects", "2 active; pause after 1 week idle"]], "Upgrade for higher allowances."),
    plan("pro", "Pro", "From $25/month", [["Support", "Email"], ["Backups and logs", "7 days of history"], ["Auth", "100,000 monthly active users", "$0.00325 per additional user"], ["Database", "8 GB disk per project", "$0.125 per additional GB"], ["File storage", "100 GB", "$0.0213 per additional GB"], ["Outbound transfer", "250 GB", "$0.09 per additional GB"], ["Cached outbound transfer", "250 GB", "$0.03 per additional GB"]], "Additional projects from $10/month. Log drains $60 per drain per project."),
    plan("team", "Team", "From $599/month", [["Allowances", "Pro usage allowances"], ["Backups", "14 days"], ["Logs", "28 days"], ["Access", "Dashboard SSO and scoped roles"], ["Compliance", "SOC 2 and ISO 27001"], ["Support", "Priority email with SLAs"]], "Pro overage rates apply. Additional projects start at $10/month. HIPAA is a paid add-on."),
    plan("enterprise", "Enterprise", "Custom quote", [["Capacity", "Contract-specific"], ["Features", "Team features plus private Slack and account management"], ["Support", "24/7 with uptime SLAs"]], "Contract-specific pricing and limits."),
  ]),
  neon: profile("Serverless Postgres", "https://neon.com/pricing", "Compute is billed in CU-hours; storage is billed separately. Typical spend examples are not minimum subscription fees.", [
    plan("free", "Free", "$0/month", [["Projects", "100"], ["Compute", "100 CU-hours/project/month; up to 2 CU"], ["Database", "1 GB/project"], ["Branches", "10 included/project"], ["Transfer", "5 GB/project"]], "Upgrade when free allowances are exhausted."),
    plan("launch", "Launch", "$0.106/CU-hour", [["Projects", "100"], ["Compute", "Up to 16 CU (64 GB RAM)"], ["Egress", "500 GB per project"]], "Compute is metered. Database storage costs $0.35/GB-month."),
    plan("scale", "Scale", "$0.222/CU-hour", [["Projects", "1,000+"], ["Compute", "Up to 56 CU (224 GB RAM)"], ["Egress", "500 GB per project"]], "Compute is metered. Database storage costs $0.35/GB-month."),
  ]),
  firebase: profile("Firebase services", "https://firebase.google.com/pricing", "Firestore Standard allowances shown. Daily limits reset daily. Rates depend on product and region; phone auth is separate.", [
    plan("spark", "Spark", "$0", [["Database", "1 GiB Firestore"], ["Operations", "50,000 reads + 20,000 writes + 20,000 deletes/day"], ["Transfer", "10 GiB/month Firestore egress"], ["Auth", "50,000 MAU with Identity Platform"]], "Service restrictions at no-cost limits; some services require Blaze."),
    plan("blaze", "Blaze", "Pay as you go", [["Included", "Spark no-cost allowances"], ["Functions", "2 million invocations/month"], ["Function compute", "400,000 GB-seconds and 200,000 CPU-seconds/month"], ["Outbound function traffic", "5 GB/month"]], "Product- and region-specific usage rates; functions $0.40/million beyond invocation allowance, outbound function traffic $0.12/GB beyond 5 GB."),
  ]),
  vercel: profile("Web hosting & functions", "https://vercel.com/pricing", "Usage and team charges can add to the plan price. Other products have separate allowances; the source lists the full breakdown.", [
    plan("hobby", "Hobby", "$0/month", [["Use", "Personal, non-commercial projects"], ["CDN requests", "1 million/month"], ["Transfer", "100 GB/month"]], "Plan limits apply; upgrade for additional capacity."),
    plan("pro", "Pro", "From $20/month", [["Usage credit", "$20 included"], ["CDN", "Flat Rate CDN with traffic spike protection"], ["Team", "Free viewer seats"]], "Metered usage beyond credits; additional deploying seats cost $20/month each."),
    plan("enterprise", "Enterprise", "Custom quote", [["Capacity", "Custom"], ["Availability", "99.99% SLA"], ["Access", "SCIM and directory sync"]], "Contract-specific pricing and limits."),
  ]),
  cloudflare: profile("Workers developer platform", "https://developers.cloudflare.com/workers/platform/pricing/", "Workers plans shown, not website Free/Pro/Business plans. R2 and other products have separate pricing.", [
    plan("free", "Workers Free", "$0", [["Requests", "100,000/day"], ["CPU", "10 ms/invocation"], ["D1", "5M rows read + 100K written/day; 5 GB total"]], "Daily free limits can cause operations to fail."),
    plan("paid", "Workers Paid (Standard)", "From $5/month", [["Requests", "10 million/month"], ["CPU", "30 million ms/month"], ["Bandwidth", "No Workers egress charge"], ["D1", "25B rows read + 50M written/month; 5 GB"]], "Requests $0.30/million; CPU $0.02/million ms; D1 and other products bill separately."),
  ]),
  railway: profile("App hosting", "https://railway.com/pricing", "Minimum paid spend includes usage credits. CPU, RAM, volumes and egress are metered; credits reset monthly.", [
    plan("free", "Free", "$0/month", [["Credit", "$5/month, services wake on request"], ["Compute", "Up to 1 vCPU / 0.5 GB RAM per service"], ["Volume", "0.5 GB"]], "Upgrade for more resources and usage."),
    plan("hobby", "Hobby", "$5/month minimum", [["Credit", "$5/month"], ["Compute", "Up to 48 vCPU / 48 GB RAM per service"], ["Volume", "Up to 5 GB"]], "After credits, service RAM costs $0.00000386/GB-second, CPU $0.00000772/vCPU-second and egress $0.05/GB."),
    plan("pro", "Pro", "$20/month minimum", [["Credit", "$20/month"], ["Compute", "Up to 1,000 vCPU / 1 TB RAM per service"], ["Volume", "Up to 1 TB"]], "After credits, service RAM costs $0.00000386/GB-second, CPU $0.00000772/vCPU-second and egress $0.05/GB."),
    plan("enterprise", "Enterprise", "Custom quote", [["Capacity", "Custom; dedicated VMs available"], ["Logs", "90 days"]], "Negotiated pricing and limits."),
  ]),
  digitalocean: profile("App Platform", "https://www.digitalocean.com/pricing/app-platform", "Representative App Platform tiers. Droplets, managed databases and other DigitalOcean products are priced separately.", [
    plan("free", "Static sites Free", "$0/month", [["Apps", "3 static-site apps"], ["Transfer", "1 GiB/app"]], "Extra static apps $3/month; additional transfer $0.02/GiB."),
    plan("paid", "Containers Paid", "From $5/month/container", [["Entry instance", "1 shared vCPU; 512 MiB RAM"], ["Transfer", "50 GiB on entry instance"], ["Scaling", "Entry size runs one fixed instance"]], "Extra transfer $0.02/GiB; development database $7/month, dedicated egress IP $25/app/month."),
  ]),
  aws: profile("Cloud account billing", "https://aws.amazon.com/free/", "New-customer offer shown; older accounts may have different eligibility. Service quotas vary by region and account.", [
    plan("free", "Free plan", "$0 during eligible trial", [["Credit", "$100 initially; earn up to $100 more"], ["Duration", "Up to 6 months or credit exhaustion"], ["Services", "90+ eligible services"]], "Account closes at trial end or credit exhaustion unless upgraded."),
    plan("paid", "Paid plan", "Pay as you go", [["Services", "Full service catalog"], ["Allowances", "30+ services with monthly free allowances and up to $200 in eligible new-customer credits"]], "Service- and region-specific rates beyond credits and allowances."),
  ]),
  gcp: profile("Cloud account billing", "https://cloud.google.com/free", "Free allowances depend on service, region and eligibility. They are not a universal quota across all Google Cloud services.", [
    plan("free", "Free trial & Free Tier", "$0 within eligibility", [["Trial credit", "$300 for new customers"], ["Compute", "1 e2-micro instance/month in eligible regions"], ["Cloud Storage", "5 GB-months Standard in eligible regions"], ["Cloud Run", "2 million requests/month"], ["BigQuery", "1 TB of queries/month"]], "Trial requires activation of paid billing to continue beyond eligibility; free-tier conditions apply."),
    plan("paid", "Paid billing", "Pay as you go", [["Allowances", "Eligible monthly Free Tier amounts"], ["Capacity", "Service and project quotas"]], "Regional metered rates; commitments can reduce eligible compute costs."),
  ]),
  azure: profile("Cloud account billing", "https://azure.microsoft.com/en-us/pricing/purchase-options/azure-account", "New-customer and service eligibility apply. Subscription and regional quotas still apply to paid usage.", [
    plan("free", "Azure free account", "$0 within trial allowance", [["Trial credit", "$200 for 30 days"], ["Free services", "65+ always-free services with monthly limits, plus 20+ introductory services for 12 months"], ["Azure SQL", "100,000 vCore-seconds/month; 32 GB serverless storage offer"]], "Move to paid billing after 30 days or when trial credit is used."),
    plan("paid", "Pay as you go", "Pay as you go", [["Allowances", "Eligible free monthly service amounts"], ["Capacity", "Service- and subscription-specific"]], "Metered service rates beyond free amounts."),
  ]),
  twilio: profile("Messaging & voice", "https://www.twilio.com/en-us/pricing", "Rates vary by destination, channel, carrier and number type. There is no single monthly SMS allowance across all products.", [
    plan("usage", "Pay as you go", "Product-specific rates", [["SMS", "Advertised starting rate $0.0083/message"], ["WhatsApp", "From $0.005/message; use-case pricing varies"], ["Voice", "From $0.0085/min inbound or $0.014/min outbound"]], "Carrier, phone number and registration fees can apply; consult destination rates."),
    plan("volume", "Volume / negotiated pricing", "Custom quote", [["Capacity", "Product- and contract-specific"], ["Discounts", "Volume pricing where available"]], "Agreed usage rates; messaging throughput and compliance limits still apply."),
  ]),
  resend: profile("Transactional and marketing email", "https://resend.com/pricing", "Transactional plans count sends. Marketing plans count contacts and allow unlimited broadcasts to those contacts.", [
    plan("free", "Transactional Free", "$0/month", [["Sending", "3,000/month, up to 100/day"], ["Domains", "3"], ["History", "30 days"]], "Upgrade to send beyond the free limits."),
    plan("pro", "Transactional Pro", "From $20/month", [["Sending", "50,000/month, no daily cap"], ["Domains", "10"], ["Webhooks", "5 endpoints"]], "$0.90 per additional 1,000 emails. The 100,000-email package costs $35/month."),
    plan("scale", "Transactional Scale", "From $90/month", [["Sending", "100,000/month at the starting price"], ["Domains", "1,000"], ["Support", "Dedicated Slack channel"]], "Starting package overage is $0.90/1,000 emails. Higher packages have lower rates. Optional SSO costs $150/month."),
    plan("marketing-free", "Marketing Free", "$0/month", [["Audience", "1,000 contacts"], ["Segments", "3"]], "Upgrade for a larger audience."),
    plan("marketing-pro", "Marketing Pro", "From $40/month", [["Audience", "5,000 contacts at the starting price"], ["Segments", "Unlimited"], ["Reporting", "Marketing analytics"]], "10,000 contacts cost $80/month. Higher-volume packages are available."),
    plan("enterprise", "Enterprise", "Custom quote", [["Volume", "Custom sending or contact allowance"], ["Access", "SSO"], ["Support", "Priority support"]], "Volume and additional services are priced by agreement."),
  ]),
  sendgrid: profile("Email API", "https://www.twilio.com/en-us/products/email-api/pricing", "Email API tiers shown; Marketing Campaigns is a separate product. Monthly send volume determines the paid package.", [
    plan("trial", "Free Trial", "$0 for 60 days", [["Sending", "100 emails/day"], ["Event webhooks", "1"], ["Email activity", "3 days"]], "Choose a paid plan when the trial ends."),
    plan("essentials", "Essentials", "From $19.95/month", [["Sending", "50,000–100,000/month packages"], ["Event webhooks", "2"], ["Email activity", "3 days"]], "Price depends on selected send volume; additional usage charges may apply."),
    plan("pro", "Pro", "From $89.95/month", [["Sending", "Volume-based packages"], ["Event webhooks", "5"], ["Email activity", "7 days"], ["Features", "Dedicated IPs and subusers"]], "Price depends on send volume and add-ons."),
    plan("premier", "Premier", "Custom quote", [["Sending", "Custom volume"], ["Event webhooks", "5"], ["Email activity", "7 days"]], "Negotiated volume and terms."),
  ]),
};
